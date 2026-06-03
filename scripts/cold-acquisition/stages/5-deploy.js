import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, relative, extname } from 'path';
import { loadProgress, saveProgress } from '../lib/progress.js';

const NETLIFY_API = 'https://api.netlify.com/api/v1';

async function netlifyRequest(path, method = 'GET', body = null) {
  const token = process.env.NETLIFY_TOKEN;
  if (!token) throw new Error('NETLIFY_TOKEN ontbreekt in .env');

  const res = await fetch(`${NETLIFY_API}${path}`, {
    method,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Netlify API fout (${res.status}): ${err}`);
  }
  return res.json();
}

async function uploadFile(siteId, filePath, content) {
  const token = process.env.NETLIFY_TOKEN;
  const res = await fetch(`${NETLIFY_API}/deploys/${siteId}/files/${filePath}`, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/octet-stream',
    },
    body: content,
  });
  if (!res.ok) throw new Error(`Upload mislukt voor ${filePath}: ${res.status}`);
  return res.json();
}

function collectFiles(dir, base = dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    if (entry.startsWith('_') || entry.startsWith('.')) continue; // skip _screenshots etc.
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      files.push(...collectFiles(full, base));
    } else if (['.html', '.css', '.js', '.png', '.jpg', '.svg', '.ico', '.webp'].includes(extname(entry))) {
      files.push({ full, rel: '/' + relative(base, full).replace(/\\/g, '/') });
    }
  }
  return files;
}

async function deployToNetlify(siteDir, slug) {
  console.log(`  Deployen naar Netlify: ${siteDir}`);

  // Maak of hergebruik een Netlify-site op basis van slug
  const siteName = `demo-${slug}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 60);

  // Zoek bestaande site
  const sites = await netlifyRequest('/sites?per_page=100');
  let site = sites.find(s => s.name === siteName);

  if (!site) {
    console.log(`  Nieuwe Netlify site aanmaken: ${siteName}`);
    site = await netlifyRequest('/sites', 'POST', { name: siteName });
  } else {
    console.log(`  Bestaande site hergebruiken: ${site.url}`);
  }

  // Maak een deploy
  const deploy = await netlifyRequest(`/sites/${site.id}/deploys`, 'POST', {
    title: `Demo ${slug}`,
    files: {},
  });

  // Upload alle bestanden
  const files = collectFiles(siteDir);
  console.log(`  ${files.length} bestanden uploaden...`);

  for (const { full, rel } of files) {
    const content = readFileSync(full);
    await uploadFile(deploy.id, rel, content);
    process.stdout.write('.');
  }
  console.log('');

  // Wacht tot deploy klaar is
  let deployed = deploy;
  for (let i = 0; i < 20; i++) {
    deployed = await netlifyRequest(`/deploys/${deploy.id}`);
    if (deployed.state === 'ready') break;
    await new Promise(r => setTimeout(r, 2000));
  }

  return `https://${site.name}.netlify.app`;
}

export async function deployDemos({ jobFile }) {
  const job = loadProgress(jobFile);

  // Zoek bedrijven met een gebouwde demo die nog niet deployed zijn
  const toDeploy = job.companies.filter(c =>
    c.demoGenerated && c.demoSiteDir && existsSync(c.demoSiteDir) && !c.demoUrl
  );

  if (toDeploy.length === 0) {
    console.log('[Stage 5] Geen demo\'s klaar voor deploy, of al deployed.');

    // Toon status van wat al deployed is
    const deployed = job.companies.filter(c => c.demoUrl);
    if (deployed.length > 0) {
      console.log('\nAl live:');
      deployed.forEach(c => console.log(`  ${c.name}: ${c.demoUrl}`));
    }
    return;
  }

  console.log(`[Stage 5] ${toDeploy.length} demo(s) deployen naar Netlify...\n`);

  for (const company of toDeploy) {
    try {
      const slug = company.name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').slice(0, 40);
      const url = await deployToNetlify(company.demoSiteDir, slug);

      const idx = job.companies.findIndex(c => c.name === company.name);
      job.companies[idx].demoUrl = url;
      saveProgress(jobFile, job);

      console.log(`  ✓ ${company.name} → ${url}`);
    } catch (err) {
      console.error(`  ✗ ${company.name}: ${err.message}`);
    }
  }

  console.log('\n[Stage 5] Klaar. Draai nu --stage 4 voor de Gmail drafts.');
}
