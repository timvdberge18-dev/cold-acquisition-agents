import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const JOBS_DIR = join(__dirname, '..', 'data', 'jobs');

export function createJobFile(branch, location) {
  mkdirSync(JOBS_DIR, { recursive: true });
  const slug = `${branch}-${location}-${Date.now()}`.replace(/\s+/g, '-').toLowerCase();
  const path = join(JOBS_DIR, `${slug}.json`);
  const initial = {
    branch,
    location,
    slug,
    createdAt: new Date().toISOString(),
    mapsComplete: false,
    companies: [],
  };
  writeFileSync(path, JSON.stringify(initial, null, 2));
  return path;
}

export function loadProgress(jobFile) {
  return JSON.parse(readFileSync(jobFile, 'utf8'));
}

export function saveProgress(jobFile, state) {
  writeFileSync(jobFile, JSON.stringify(state, null, 2));
}
