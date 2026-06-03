import { chromium } from 'playwright';
import { loadProgress, saveProgress } from '../lib/progress.js';
import { humanDelay } from '../lib/rate-limiter.js';

export async function scrapeGoogleMaps({ branch, location, jobFile, limit = 20 }) {
  const job = loadProgress(jobFile);
  if (job.mapsComplete) {
    console.log(`[Stage 1] Al compleet, ${job.companies.length} bedrijven gevonden. Overgeslagen.`);
    return job.companies;
  }

  console.log(`[Stage 1] Zoeken naar "${branch}" in "${location}" op Google Maps...`);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    locale: 'nl-NL',
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  try {
    const query = `${branch} ${location}`;
    await page.goto(`https://www.google.com/maps/search/${encodeURIComponent(query)}`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });

    // Accept cookie consent
    await page
      .locator('button:has-text("Alles accepteren"), button:has-text("Accept all")')
      .first()
      .click({ timeout: 5000 })
      .catch(() => {});

    await page.waitForTimeout(2000);

    // Wait for results sidebar
    const feed = page.locator('[role="feed"]');
    await feed.waitFor({ timeout: 15000 }).catch(() => {});

    // Scroll sidebar to load all results up to limit
    let prevCount = 0;
    let stableRounds = 0;
    while (stableRounds < 3) {
      const cards = await page.locator('[role="feed"] > div').all();
      if (cards.length >= limit) break;
      if (cards.length === prevCount) {
        stableRounds++;
      } else {
        stableRounds = 0;
        prevCount = cards.length;
      }
      await feed.evaluate((el) => el.scrollBy(0, 3000));
      await humanDelay();
    }

    // Extract businesses from result cards
    const companies = [];
    const resultCards = await page.locator('[role="feed"] a[href*="/maps/place/"]').all();

    for (const card of resultCards.slice(0, limit)) {
      try {
        await card.click();
        await page.waitForTimeout(1500);

        const name = await page
          .locator('h1.DUwDvf, [data-attrid="title"] span, .tAiQdd h1')
          .first()
          .textContent({ timeout: 3000 })
          .catch(() => null);

        const address = await page
          .locator('[data-item-id="address"] .Io6YTe, [aria-label*="adres"] .Io6YTe')
          .first()
          .textContent({ timeout: 3000 })
          .catch(() => null);

        const phone = await page
          .locator('[data-item-id*="phone"] .Io6YTe, [aria-label*="telefoon"] .Io6YTe')
          .first()
          .textContent({ timeout: 3000 })
          .catch(() => null);

        const websiteEl = await page
          .locator('[data-item-id="authority"] a, a[data-item-id="authority"]')
          .first();
        const website = await websiteEl.getAttribute('href', { timeout: 3000 }).catch(() => null);

        if (!name) continue;

        const isValidWebsite =
          website &&
          website.startsWith('http') &&
          !website.includes('facebook.com') &&
          !website.includes('instagram.com') &&
          !website.includes('google.com');

        companies.push({
          name: name.trim(),
          address: address?.trim() || location,
          phone: phone?.trim() || null,
          website: isValidWebsite ? website : null,
          websiteRequired: !isValidWebsite,
          websiteScraped: false,
          demoGenerated: false,
          draftCreated: false,
        });

        console.log(`  ✓ ${name.trim()}${isValidWebsite ? ` — ${website}` : ' (geen website)'}`);
        await humanDelay();
      } catch (err) {
        console.warn(`  ⚠ Fout bij ophalen bedrijfsinfo: ${err.message}`);
      }
    }

    job.companies = companies;
    job.mapsComplete = true;
    saveProgress(jobFile, job);

    console.log(`[Stage 1] Klaar: ${companies.length} bedrijven gevonden.`);
    return companies;
  } finally {
    await browser.close();
  }
}
