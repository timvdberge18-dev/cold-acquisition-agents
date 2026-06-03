/**
 * Stage 3 orchestrator — draait NIET als CLI.
 * Wordt aangeroepen vanuit Claude Code via de Agent tool.
 * Geeft de context terug die elke agent nodig heeft.
 */

import { mkdirSync, writeFileSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as cheerio from 'cheerio';
import { chromium } from 'playwright';
import Anthropic from '@anthropic-ai/sdk';
import { loadProgress, saveProgress } from '../lib/progress.js';
import { extractStructured } from '../lib/content-extractor.js';
import { researchBrief, builderBrief, qaBrief, cssBrief, conversionBrief, contentVerifyBrief, seoBrief } from '../lib/agent-briefs.js';

async function crawlAllPages(baseUrl, existingData) {
  const visited = new Set();
  const pages = [];
  const base = new URL(baseUrl);

  async function crawl(url) {
    if (visited.size >= 10 || visited.has(url)) return;
    visited.add(url);
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(15000),
        headers: { 'User-Agent': 'Mozilla/5.0 Chrome/120', 'Accept-Language': 'nl-NL' },
      });
      if (!res.ok) return;
      const html = await res.text();
      const $ = cheerio.load(html);

      const bodyText = $('main, article, .content, #content, section, .entry-content')
        .clone().find('script,style,nav,footer').remove().end()
        .text().replace(/\s+/g, ' ').trim().slice(0, 2000);

      const imgs = [];
      $('img').each((_, el) => {
        const src = $(el).attr('src') || $(el).attr('data-src') || $(el).attr('data-lazy-src');
        if (src && !src.includes('data:')) {
          try { imgs.push({ src: new URL(src, url).href, alt: $(el).attr('alt') || '' }); } catch {}
        }
      });

      if (bodyText.length > 80) {
        pages.push({
          url,
          title: $('title').text().replace(/[\|–\-].*$/, '').trim(),
          h1: $('h1').first().text().trim(),
          bodyText,
          rawHtml: html.slice(0, 60000),
          images: imgs,
        });
      }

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
      for (const link of [...new Set(links)].slice(0, 8)) await crawl(link);
    } catch {}
  }

  await crawl(baseUrl);

  if (pages.length === 0 && existingData) {
    pages.push({ url: baseUrl, title: existingData.title, h1: existingData.h1,
      bodyText: existingData.bodyText, rawHtml: existingData.rawHtml || '', images: [] });
  }

  return pages;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEMOS_DIR = join(__dirname, '..', 'data', 'demos');

function scoreWebsite(company) {
  const d = company.websiteData;
  if (!d || !d.rawHtml) return 0;
  const html = d.rawHtml.toLowerCase();
  const css  = html.match(/<style[^>]*>([\s\S]*?)<\/style>/gi)?.join('') || '';
  const raw  = d.rawHtml; // case-sensitive voor tags

  let score = 0;
  const reasons = [];

  // ── HARDE UITSLUITERS (professionele/moderne site → grote aftrek) ──────────
  const BUILDERS = ['elementor', 'divi', 'wp-bakery', 'wpbakery', 'beaver builder',
    'wix.com', 'wixstatic', 'squarespace', 'webflow.com', 'shopify',
    'siteground', 'lightspeed', 'jimdo'];
  const MODERN_CSS = ['--primary', '--accent', '--color', 'tailwind', 'bootstrap',
    '@keyframes', 'cubic-bezier', 'swiper', 'gsap', 'aos.js', 'locomotive'];
  const TRUST_WIDGETS = ['werkspot', 'trustpilot', 'kiyoh', 'feedback company', 'reviews.io'];

  // Klasse-namen die moderne frameworks verraden (zelfs zonder inline CSS)
  const FRAMEWORK_CLASSES = ['et_pb_', 'wp-block-', 'elementor-', 'fl-builder',
    'vc_row', 'wpb_', 'fusion-', 'av-', 'sow-', 'uagb-'];
  for (const s of FRAMEWORK_CLASSES) { if (html.includes(s)) { score -= 35; reasons.push('class:'+s); } }

  // Externe CSS-bestanden: veel externe stylesheets = professioneel gebouwd
  const externalCssCount = (raw.match(/<link[^>]+\.css[^>]*>/gi) || []).length;
  if (externalCssCount > 3) { score -= externalCssCount * 5; reasons.push(`${externalCssCount}ext-css`); }

  // Externe JS-bestanden: veel JS-bundles = moderne build pipeline
  const externalJsCount = (raw.match(/<script[^>]+src=[^>]+\.js[^>]*>/gi) || []).length;
  if (externalJsCount > 5) { score -= 20; reasons.push(`${externalJsCount}ext-js`); }

  for (const s of BUILDERS)      { if (html.includes(s)) { score -= 40; reasons.push(`builder:${s}`); } }
  for (const s of MODERN_CSS)    { if (html.includes(s)) { score -= 15; reasons.push(`modern-css:${s}`); } }
  for (const s of TRUST_WIDGETS) { if (html.includes(s)) { score -= 20; reasons.push(`trust:${s}`); } }

  // Responsive images = moderne developer heeft eraan gedacht
  if (html.includes('srcset') || html.includes('<picture'))   { score -= 15; reasons.push('srcset'); }
  // Veel afbeeldingen = professioneel ingericht
  const imgCount = (raw.match(/<img/gi) || []).length;
  if (imgCount > 8) { score -= 15; reasons.push(`${imgCount} imgs`); }

  // ── POSITIEVE SIGNALEN (slechte site → punten erbij) ──────────────────────

  // Geen SSL (http:// URL) = verouderd
  if (company.website?.startsWith('http://'))               { score += 25; reasons.push('no-ssl'); }

  // Geen viewport meta = niet responsive
  if (!html.includes('name="viewport"') && !html.includes("name='viewport'"))
                                                             { score += 30; reasons.push('no-viewport'); }

  // Geen semantische HTML5 elementen
  if (!html.includes('<nav') && !html.includes('<header') && !html.includes('<section'))
                                                             { score += 25; reasons.push('no-semantic-html'); }

  // Geen media queries in CSS = niet responsive
  if (css && !css.includes('@media'))                        { score += 25; reasons.push('no-media-query'); }

  // Geen flexbox of grid
  if (css && !css.includes('flex') && !css.includes('grid')){ score += 20; reasons.push('no-flex-grid'); }

  // Tabel-layout (niet data-tabellen)
  if (html.includes('<td') && html.includes('cellpadding'))  { score += 30; reasons.push('table-layout'); }
  if (raw.includes('<font '))                                 { score += 30; reasons.push('<font>'); }
  if (raw.includes('<center'))                                { score += 20; reasons.push('<center>'); }

  // Nauwelijks afbeeldingen = kale site
  if (imgCount < 3)                                          { score += 20; reasons.push('few-imgs'); }

  // Heel weinig CSS = bijna geen styling
  if (css.length < 1500 && css.length > 0)                  { score += 20; reasons.push('tiny-css'); }
  if (css.length === 0)                                      { score += 15; reasons.push('no-inline-css'); }

  // Geen h2/h3 structuur = platte pagina
  if (!html.includes('<h2') && !html.includes('<h3'))        { score += 15; reasons.push('no-headings'); }

  // Geen meta description = SEO verwaarloosd
  if (!d.description || d.description.length < 20)           { score += 15; reasons.push('no-description'); }

  // Heel kleine HTML = placeholder of één-pager met niets
  if (d.rawHtml.length < 8000)                               { score += 20; reasons.push('tiny-html'); }

  company._scoreReasons = reasons;
  return Math.max(score, 0);
}

async function screenshotCandidates(candidates, screenshotsDir) {
  mkdirSync(screenshotsDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const results = [];
  for (const { company, score, reasons } of candidates) {
    const slug = company.name.toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 40);
    const screenshotPath = join(screenshotsDir, `${slug}.png`);
    try {
      const page = await browser.newPage();
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(company.website, { waitUntil: 'domcontentloaded', timeout: 12000 });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: screenshotPath, fullPage: false });
      await page.close();
      results.push({ company, score, reasons, screenshotPath });
      console.log(`  📸 ${company.name} → ${screenshotPath}`);
    } catch (err) {
      console.warn(`  ⚠ Screenshot mislukt voor ${company.name}: ${err.message}`);
      results.push({ company, score, reasons, screenshotPath: null });
    }
  }
  await browser.close();
  return results;
}

async function scoreVisually(previews) {
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const results = [];

  for (const preview of previews) {
    if (!preview.screenshotPath) { results.push({ ...preview, visualScore: 0 }); continue; }
    try {
      const imgData = readFileSync(preview.screenshotPath).toString('base64');
      const msg = await anthropic.messages.create({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 100,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: imgData } },
            { type: 'text', text: 'Rate this Dutch business website\'s visual design. Score 1-10 where: 1=table layout/rainbow/clip-art/WordArt/very basic 2005-style, 3=old WordPress with default theme, 5=functional but dated, 7=clean modern design, 9-10=very professional/premium. Be strict and precise — most small business sites score 3-6. Reply with ONLY a single digit number.' }
          ]
        }]
      });
      const visualScore = parseInt(msg.content[0].text.trim()) || 5;
      results.push({ ...preview, visualScore });
      console.log(`  👁  ${preview.company.name}: visuele score ${visualScore}/10`);
    } catch {
      results.push({ ...preview, visualScore: 5 });
    }
  }
  return results;
}

export async function prepareAgentContext(jobFile, { skipScreenshots = false, chosenCompanyName = null } = {}) {
  const job = loadProgress(jobFile);
  const candidates = job.companies.filter(c => c.websiteScraped && c.websiteData);

  if (candidates.length === 0) throw new Error('Geen gescrapede websites gevonden. Run eerst stage 2.');

  const scored = candidates.map(c => ({ company: c, score: scoreWebsite(c), reasons: c._scoreReasons || [] }));
  scored.sort((a, b) => b.score - a.score); // hoogste score = slechtste website = onze keuze

  // Top 5 kandidaten screenshotten + visueel beoordelen met Claude vision
  const top5 = scored.slice(0, 5);
  let chosenEntry = scored[0];

  if (!skipScreenshots && !chosenCompanyName) {
    const screenshotsDir = join(DEMOS_DIR, job.slug, '_previews');
    console.log(`\n  📷 Screenshots maken van top ${top5.length} kandidaten...`);
    const previews = await screenshotCandidates(top5, screenshotsDir);

    console.log('  👁  Visuele kwaliteit beoordelen via Claude...');
    const rated = await scoreVisually(previews);

    // Combineer HTML-score (hoog = slecht) met visuele score (laag = slecht)
    // Eindscore = HTML-score + (10 - visualScore) * 8  →  hoog = meest baat bij nieuwe site
    rated.forEach(r => {
      r.finalScore = (r.score || 0) + (10 - (r.visualScore || 5)) * 8;
    });
    rated.sort((a, b) => b.finalScore - a.finalScore);

    console.log('\n  ┌─ KANDIDATEN (slechtste website eerst) ──────────────────────');
    rated.forEach((p, i) => {
      console.log(`  │ ${i + 1}. ${p.company.name}`);
      console.log(`  │    HTML-score: ${p.score} | Visueel: ${p.visualScore}/10 | Eindscore: ${p.finalScore}`);
      console.log(`  │    Website: ${p.company.website}`);
      if (p.screenshotPath) console.log(`  │    Screenshot: ${p.screenshotPath}`);
    });
    console.log('  └─────────────────────────────────────────────────────────────');
    console.log(`\n  → Gekozen: ${rated[0].company.name} (eindscore: ${rated[0].finalScore})\n`);

    chosenEntry = rated[0];
  }

  // Gebruik de handmatig gekozen company indien opgegeven
  if (chosenCompanyName) {
    chosenEntry = scored.find(s => s.company.name === chosenCompanyName);
    if (!chosenEntry) throw new Error(`Bedrijf "${chosenCompanyName}" niet gevonden in kandidaten.`);
  }

  const worst = chosenEntry.company;

  // Crawl alle pagina's van de site
  console.log(`  Crawlen: ${worst.website}...`);
  const pages = await crawlAllPages(worst.website, worst.websiteData);
  console.log(`  ${pages.length} pagina('s) gecrawld: ${pages.map(p => p.title).join(' · ')}`);
  const structured = extractStructured(pages);

  // Voeg emails uit job toe
  if (worst.emails?.length) structured.emails = worst.emails;

  // Output pad
  const jobDemosDir = join(DEMOS_DIR, job.slug);
  mkdirSync(jobDemosDir, { recursive: true });
  const filename = worst.name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').slice(0, 60);
  const outputPath = join(jobDemosDir, `${filename}-FINAL.html`);

  const companyCtx = {
    name: worst.name,
    branch: job.branch,
    address: worst.address,
    website: worst.website,
  };

  const researchReportPath = outputPath.replace('-FINAL.html', '-research-report.md');
  const siteDir = outputPath.replace('-FINAL.html', '-site');

  return {
    worst,
    structured,
    outputPath,
    researchReportPath,
    siteDir,
    jobFile,
    scored,
    pages,
    briefs: {
      research:      researchBrief({ company: companyCtx, structured, outputPath, pages }),
      builder:       builderBrief({ company: companyCtx, structured, jobFile, outputPath, researchReportPath }),
      qa:            qaBrief({ siteDir, company: companyCtx }),
      css:           cssBrief({ siteDir, company: companyCtx }),
      conversion:    conversionBrief({ siteDir, company: companyCtx }),
      contentVerify: contentVerifyBrief({ siteDir, company: companyCtx, pages }),
      seo:           seoBrief({ siteDir, company: companyCtx, pages }),
    },
  };
}

export function markDemoComplete(jobFile, companyName, demoPath, demoSiteDir) {
  const job = loadProgress(jobFile);
  const idx = job.companies.findIndex(c => c.name === companyName);
  if (idx >= 0) {
    job.companies[idx].demoGenerated = true;
    job.companies[idx].demoPath = demoPath;
    job.companies[idx].chosenForDemo = true;
    if (demoSiteDir) job.companies[idx].demoSiteDir = demoSiteDir;
    saveProgress(jobFile, job);
  }
}
