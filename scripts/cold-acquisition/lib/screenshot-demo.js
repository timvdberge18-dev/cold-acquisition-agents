#!/usr/bin/env node
/**
 * Neemt een screenshot van een lokaal HTML-bestand via Playwright.
 * Gebruik: node screenshot-demo.js <outputPath> <agentName>
 */
import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'fs';
import { dirname, basename, join } from 'path';
import { fileURLToPath } from 'url';

const [, , outputPath, agentName = 'unknown'] = process.argv;
if (!outputPath) { console.error('Gebruik: node screenshot-demo.js <outputPath> <agentName>'); process.exit(1); }
if (!existsSync(outputPath)) { console.error(`Bestand niet gevonden: ${outputPath}`); process.exit(1); }

const screenshotsDir = join(dirname(outputPath), '_screenshots');
mkdirSync(screenshotsDir, { recursive: true });

const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const screenshotPath = join(screenshotsDir, `${agentName}-${timestamp}.png`);

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`file://${outputPath}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: screenshotPath, fullPage: false });
await browser.close();

console.log(`📸 Screenshot opgeslagen: ${screenshotPath}`);
