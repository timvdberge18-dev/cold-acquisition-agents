import Anthropic from '@anthropic-ai/sdk';
import { writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as cheerio from 'cheerio';
import { loadProgress, saveProgress } from '../lib/progress.js';
import { buildCssPrompt, buildHeaderPrompt, buildServicesPrompt, buildFooterPrompt } from '../lib/prompt.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEMOS_DIR = join(__dirname, '..', 'data', 'demos');
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

function scoreWebsite(company) {
  const d = company.websiteData;
  if (!d) return 0;
  let score = 0;
  if (d.description?.length > 20) score += 10;
  if (d.h1?.length > 3) score += 10;
  if (d.bodyText?.length > 500) score += 20;
  if (d.bodyText?.length > 1500) score += 10;
  if (d.colors?.length > 2) score += 10;
  if (d.title?.length > 5) score += 5;
  return score;
}

async function fetchHtml(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(15000),
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
      'Accept-Language': 'nl-NL,nl;q=0.9',
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function crawlSite(baseUrl, existingData) {
  const visited = new Set();
  const pages = [];
  const base = new URL(baseUrl);

  async function crawlPage(url) {
    if (visited.size >= 8 || visited.has(url)) return;
    visited.add(url);
    try {
      const html = await fetchHtml(url);
      const $ = cheerio.load(html);
      const bodyText = $('main, article, .content, #content, section, .entry-content')
        .clone().find('script,style,nav,footer').remove().end()
        .text().replace(/\s+/g, ' ').trim().slice(0, 1500);
      const title = $('title').text().trim();
      const h1 = $('h1').first().text().trim();
      const imgs = [];
      $('img').each((_, el) => {
        const src = $(el).attr('src') || $(el).attr('data-src');
        if (src && !src.includes('data:') && !src.includes('pixel')) {
          try { imgs.push({ src: new URL(src, url).href, alt: $(el).attr('alt') || '' }); } catch {}
        }
      });
      if (bodyText.length > 80) pages.push({ url, title, h1, bodyText, images: imgs.slice(0, 4) });

      const links = [];
      $('a[href]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href) return;
        try {
          const abs = href.startsWith('http') ? new URL(href) : new URL(href, url);
          if (abs.hostname === base.hostname && !abs.href.includes('#') && !abs.href.match(/\.(pdf|jpg|png|gif|zip)/i))
            links.push(abs.href);
        } catch {}
      });
      for (const link of [...new Set(links)].slice(0, 6)) await crawlPage(link);
    } catch (err) {
      console.warn(`    ⚠ ${url}: ${err.message}`);
    }
  }

  await crawlPage(baseUrl);

  // Fallback to stage-2 data if crawl failed
  if (pages.length === 0 && existingData) {
    console.log('    ↩ Geen crawl-resultaten — gebruik stage-2 data als fallback');
    pages.push({ url: baseUrl, title: existingData.title, h1: existingData.h1, bodyText: existingData.bodyText, images: [] });
  }

  return pages;
}

async function resolveImageUrl(url) {
  try {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.startsWith('image/')) return null;
    const size = parseInt(res.headers.get('content-length') || '0', 10);
    if (size > 0 && size < 3000) return null;
    return url;
  } catch { return null; }
}

async function streamClaude(prompt, label) {
  let out = '';
  const stream = client.messages.stream({
    model: 'claude-sonnet-4-6',
    max_tokens: 8192,
    messages: [{ role: 'user', content: prompt }],
  });
  for await (const chunk of stream) {
    if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta')
      out += chunk.delta.text;
  }
  const clean = out.replace(/^```[\w]*\n?/i, '').replace(/\n?```$/i, '').trim();
  console.log(`  ✓ ${label} (${Math.round(clean.length / 1024)}KB)`);
  return clean;
}

export async function generateDemos({ jobFile }) {
  const job = loadProgress(jobFile);
  const candidates = job.companies.filter((c) => c.websiteScraped && c.websiteData);
  if (candidates.length === 0) { console.log('[Stage 3] Geen data. Overgeslagen.'); return; }

  const scored = candidates.map((c) => ({ company: c, score: scoreWebsite(c) }));
  scored.sort((a, b) => a.score - b.score);
  const worst = scored[0].company;

  console.log(`\n[Stage 3] Website scores:`);
  scored.forEach(({ company, score }) =>
    console.log(`  ${score.toString().padStart(3)} — ${company.name}${company.name === worst.name ? ' ← slechtste' : ''}`)
  );

  if (worst.demoGenerated) { console.log('\n[Stage 3] Al gegenereerd. Overgeslagen.'); return; }

  console.log(`\n[Stage 3] Rebuilding: ${worst.name}`);
  console.log(`  ⏳ Alle pagina's crawlen...`);

  const pages = await crawlSite(worst.website, worst.websiteData);
  console.log(`  ✓ ${pages.length} pagina('s): ${pages.map(p => p.title || p.url).join(' · ')}`);

  const allImgUrls = [...new Set(pages.flatMap(p => p.images.map(i => i.src)))];
  const validImages = [];
  for (const url of allImgUrls.slice(0, 15)) {
    if (validImages.length >= 8) break;
    const v = await resolveImageUrl(url);
    if (v) validImages.push(v);
  }
  console.log(`  ✓ ${validImages.length} afbeeldingen`);

  const phones = [...new Set(pages.flatMap(p => p.bodyText.match(/(\+31|0)[0-9][0-9\s\-]{6,12}/g) || []))].slice(0, 3);
  const siteData = { pages, images: validImages, phones, emails: worst.emails || [], colors: worst.websiteData?.colors || [] };

  // Pass 1: CSS
  console.log(`  ⏳ [1/4] CSS genereren...`);
  const css = await streamClaude(buildCssPrompt({ company: worst, siteData, branch: job.branch }), 'CSS klaar');

  // Pass 2: Nav + Hero + Over ons  (Claude schrijft GEEN <head> of <style> — dat doen wij)
  console.log(`  ⏳ [2/4] Nav / Hero / Over ons...`);
  const part1 = await streamClaude(buildHeaderPrompt({ company: worst, siteData, branch: job.branch }), 'Header klaar');

  // Pass 3: Diensten / behandelingen
  console.log(`  ⏳ [3/4] Diensten / behandelingen...`);
  const part2 = await streamClaude(buildServicesPrompt({ company: worst, siteData, branch: job.branch }), 'Diensten klaar');

  // Pass 4: Contact + Footer + Scripts
  console.log(`  ⏳ [4/4] Contact / Footer / Scripts...`);
  const part3 = await streamClaude(buildFooterPrompt({ company: worst, siteData, branch: job.branch }), 'Footer klaar');

  // Node.js injects CSS — Claude schrijft het nooit zelf
  const fullHtml = `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${worst.name}</title>
  <style>
${css}
  </style>
</head>
<body>
${part1}
${part2}
${part3}
</body>
</html>`;

  const jobDemosDir = join(DEMOS_DIR, job.slug);
  mkdirSync(jobDemosDir, { recursive: true });
  const filename = worst.name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').slice(0, 60);
  const demoPath = join(jobDemosDir, `${filename}-rebuild.html`);
  writeFileSync(demoPath, fullHtml, 'utf8');

  const idx = job.companies.findIndex((c) => c.name === worst.name);
  job.companies[idx].demoGenerated = true;
  job.companies[idx].demoPath = demoPath;
  job.companies[idx].chosenForDemo = true;
  saveProgress(jobFile, job);

  console.log(`\n  ✅ Rebuild klaar: ${Math.round(fullHtml.length / 1024)}KB`);
  console.log(`  open "${demoPath}"`);
  console.log('\n[Stage 3] Klaar.');
}
