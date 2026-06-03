import * as cheerio from 'cheerio';
import { chromium } from 'playwright';
import { loadProgress, saveProgress } from '../lib/progress.js';
import { websiteLimit, delay } from '../lib/rate-limiter.js';

const EMAIL_REGEX = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
const SKIP_EMAIL_PATTERNS = ['example', 'placeholder', 'sentry', '.png', '.jpg', '.gif', 'noreply'];

function extractEmails(text) {
  const matches = text.match(EMAIL_REGEX) || [];
  return [...new Set(matches)].filter(
    (e) => !SKIP_EMAIL_PATTERNS.some((p) => e.toLowerCase().includes(p))
  );
}

function extractColors(html) {
  const colorRegex = /#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})\b/g;
  const matches = html.match(colorRegex) || [];
  return [...new Set(matches)].slice(0, 5);
}

function parseContent($, html, url) {
  const bodyText = $('body')
    .clone()
    .find('script, style, nav, footer, noscript')
    .remove()
    .end()
    .text()
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3000);

  return {
    title: $('title').text().trim(),
    description:
      $('meta[name="description"]').attr('content') ||
      $('meta[property="og:description"]').attr('content') ||
      '',
    h1: $('h1').first().text().trim(),
    bodyText,
    emails: extractEmails(html + ' ' + bodyText),
    colors: extractColors(html),
    rawHtml: html.slice(0, 80000), // bewaar voor agent color/image extractie
  };
}

async function scrapeWithFetch(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
      'Accept-Language': 'nl-NL,nl;q=0.9',
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  return parseContent($, html, url);
}

async function scrapeWithPlaywright(url) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(2000);
    const html = await page.content();
    const $ = cheerio.load(html);
    return parseContent($, html, url);
  } finally {
    await browser.close();
  }
}

async function scrapeOne(company) {
  if (!company.website) return null;

  try {
    const data = await scrapeWithFetch(company.website);
    console.log(`  ✓ ${company.name} — ${data.emails.length} email(s) gevonden`);
    return data;
  } catch {
    try {
      const data = await scrapeWithPlaywright(company.website);
      console.log(`  ✓ ${company.name} (via browser) — ${data.emails.length} email(s) gevonden`);
      return data;
    } catch (err) {
      console.warn(`  ⚠ Kon website niet laden voor ${company.name}: ${err.message}`);
      return null;
    }
  }
}

export async function scrapeWebsites({ jobFile }) {
  const job = loadProgress(jobFile);
  const toScrape = job.companies.filter((c) => c.website && !c.websiteScraped);

  if (toScrape.length === 0) {
    console.log('[Stage 2] Alle websites al gescraped. Overgeslagen.');
    return;
  }

  console.log(`[Stage 2] ${toScrape.length} websites scrapen...`);

  await Promise.all(
    toScrape.map((company) =>
      websiteLimit(async () => {
        const data = await scrapeOne(company);
        const idx = job.companies.findIndex((c) => c.name === company.name);
        job.companies[idx].websiteScraped = true;
        job.companies[idx].emails = data?.emails || [];
        job.companies[idx].websiteData = data || null;
        saveProgress(jobFile, job);
        await delay(300);
      })
    )
  );

  console.log('[Stage 2] Klaar.');
}
