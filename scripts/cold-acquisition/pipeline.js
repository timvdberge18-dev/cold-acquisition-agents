import { program } from 'commander';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

dotenv.config({ path: join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.env') });

import { scrapeGoogleMaps } from './stages/1-maps-scraper.js';
import { scrapeWebsites } from './stages/2-website-scraper.js';
import { createDrafts } from './stages/4-gmail-drafter.js';
import { deployDemos } from './stages/5-deploy.js';
import { createJobFile, loadProgress } from './lib/progress.js';

program
  .name('cold-acquisition')
  .description("Koude acquisitie pipeline — stage 3 (website bouwen) draait via Claude Code agents")
  .option('--branch <branch>', 'Branche, bijv. "loodgieter"')
  .option('--location <location>', 'Locatie, bijv. "Amsterdam"')
  .option('--limit <n>', 'Max aantal bedrijven', '20')
  .option('--resume <jobFile>', 'Hervat vanuit bestaand job-bestand')
  .option('--stage <n>', 'Stage: 1=Maps, 2=Scrape, 4=Gmail, 5=Deploy naar Netlify (3=agents via Claude Code)')
  .parse();

const opts = program.opts();

if (!opts.resume && (!opts.branch || !opts.location)) {
  console.error('Gebruik: --branch <branche> --location <locatie>  of  --resume <job.json>');
  process.exit(1);
}

const jobFile = opts.resume || createJobFile(opts.branch, opts.location);
const limit = parseInt(opts.limit, 10);
const onlyStage = opts.stage ? parseInt(opts.stage, 10) : null;

console.log(`\n=== Cold Acquisition Pipeline ===`);
console.log(`Job: ${jobFile}\n`);

if (!onlyStage || onlyStage === 1) {
  const job = loadProgress(jobFile);
  await scrapeGoogleMaps({
    branch: opts.branch || job.branch,
    location: opts.location || job.location,
    jobFile,
    limit,
  });
}

if (!onlyStage || onlyStage === 2) await scrapeWebsites({ jobFile });

if (onlyStage === 3) {
  console.log('Stage 3 = Claude Code agent keten.');
  console.log('Geef dit job-bestand door aan Claude Code:\n');
  console.log(`  ${jobFile}\n`);
  console.log('Zeg tegen Claude: "Bouw de website voor dit job-bestand: <pad>"');
  process.exit(0);
}

if (!onlyStage || onlyStage === 4) await createDrafts({ jobFile });

if (onlyStage === 5) {
  await deployDemos({ jobFile });
  console.log('\n=== Klaar ===');
  console.log(`Job: ${jobFile}`);
  process.exit(0);
}

console.log('\n=== Klaar ===');
console.log(`Job: ${jobFile}`);
