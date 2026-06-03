import pLimit from 'p-limit';

export const mapsLimit = pLimit(1);
export const websiteLimit = pLimit(3);
export const claudeLimit = pLimit(2);
export const gmailLimit = pLimit(1);

export const delay = (ms) => new Promise((r) => setTimeout(r, ms));
export const humanDelay = () => delay(800 + Math.random() * 1200);
