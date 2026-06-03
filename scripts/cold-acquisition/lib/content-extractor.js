import * as cheerio from 'cheerio';

const EMAIL_RE = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
const PHONE_RE = /(?:\+31|0)[0-9][0-9\s\-]{6,12}/g;
const COLOR_RE = /#([0-9A-Fa-f]{6})\b/g;

const SKIP_EMAIL = ['example', 'placeholder', 'sentry', 'noreply', '.png', '.jpg'];
const SKIP_IMG   = ['pixel', 'tracking', 'logo', 'icon', 'sprite', 'svg', 'blank', '1x1', 'placeholder'];

export function extractColors(htmlArr) {
  const counts = {};
  for (const html of htmlArr) {
    for (const [, hex] of html.matchAll(COLOR_RE)) {
      const h = '#' + hex.toLowerCase();
      // Skip near-white and near-black
      const r = parseInt(hex.slice(0,2),16), g = parseInt(hex.slice(2,4),16), b = parseInt(hex.slice(4,6),16);
      const brightness = (r*299 + g*587 + b*114) / 1000;
      if (brightness > 30 && brightness < 220) counts[h] = (counts[h] || 0) + 1;
    }
  }
  return Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([c])=>c);
}

export function extractStructured(pages) {
  const all = pages.map(p => p.rawHtml || '').join('\n');

  const emails = [...new Set((all + pages.map(p=>p.bodyText).join(' ')).match(EMAIL_RE) || [])]
    .filter(e => !SKIP_EMAIL.some(s => e.toLowerCase().includes(s)));

  const phones = [...new Set((pages.map(p=>p.bodyText).join(' ')).match(PHONE_RE) || [])]
    .map(p => p.replace(/\s+/g,'').trim())
    .filter(p => p.length >= 9)
    .slice(0, 4);

  // Extract address-like strings
  const addressRe = /[A-Z][a-z]+(straat|weg|laan|plein|dreef|kade|dijk|pad|hoek|gracht)[^,\n.]{0,50}/g;
  const addresses = [...new Set(pages.map(p=>p.bodyText).join(' ').match(addressRe) || [])].slice(0,3);

  // Opening hours
  const hoursRe = /(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)[^\n.]{0,60}/gi;
  const hours = [...new Set(pages.map(p=>p.bodyText).join(' ').match(hoursRe) || [])].slice(0,7);

  // Colors from CSS
  const colors = extractColors(pages.map(p=>p.rawHtml||''));

  // Images: collect all unique images across all pages, score by size hint
  const imgMap = {};
  for (const page of pages) {
    for (const img of (page.images || [])) {
      if (!img.src || SKIP_IMG.some(s => img.src.toLowerCase().includes(s))) continue;
      if (!imgMap[img.src]) imgMap[img.src] = { ...img, score: 0 };
      imgMap[img.src].score += 1;
    }
  }
  const images = Object.values(imgMap).sort((a,b)=>b.score-a.score).map(i=>i.src);

  // Build page manifest: each crawled page becomes a nav item + section
  const navPages = pages.map(p => ({
    slug:    slugify(p.title || p.url),
    title:   cleanTitle(p.title || p.url),
    h1:      p.h1 || p.title || '',
    body:    p.bodyText || '',
    url:     p.url,
    image:   (p.images||[]).find(i=>!SKIP_IMG.some(s=>i.src.toLowerCase().includes(s)))?.src || '',
  })).filter(p => p.body.length > 60);

  return { emails, phones, addresses, hours, colors, images, navPages };
}

function cleanTitle(t) {
  return t.replace(/[\|–\-].*$/, '').replace(/\s+/g,' ').trim();
}

function slugify(t) {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g,'').slice(0, 40);
}
