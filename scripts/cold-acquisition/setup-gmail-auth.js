/**
 * Eenmalige Gmail OAuth2 setup.
 *
 * Vereisten:
 * 1. Google Cloud Console: nieuw project aanmaken
 * 2. Gmail API inschakelen
 * 3. OAuth2 credentials aanmaken (type: Desktop app), redirect URI: http://localhost:3333
 * 4. credentials.json downloaden → opslaan als:
 *    scripts/cold-acquisition/data/tokens/gmail-credentials.json
 *
 * Daarna: node scripts/cold-acquisition/setup-gmail-auth.js
 */

import { google } from 'googleapis';
import http from 'http';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TOKENS_DIR = join(__dirname, 'data', 'tokens');
const CREDENTIALS_PATH = join(TOKENS_DIR, 'gmail-credentials.json');
const TOKEN_PATH = join(TOKENS_DIR, 'gmail-token.json');

mkdirSync(TOKENS_DIR, { recursive: true });

let credentials;
try {
  credentials = JSON.parse(readFileSync(CREDENTIALS_PATH, 'utf8'));
} catch {
  console.error(`Fout: Kan ${CREDENTIALS_PATH} niet lezen.`);
  console.error('Download je OAuth2 credentials van Google Cloud Console en sla op als:');
  console.error(`  ${CREDENTIALS_PATH}`);
  process.exit(1);
}

const { client_secret, client_id } = credentials.installed;
const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, 'http://localhost:3333');

const SCOPES = ['https://www.googleapis.com/auth/gmail.compose'];

const authUrl = oAuth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: SCOPES,
  prompt: 'consent',
});

console.log('\nOpen deze URL in je browser om toegang te verlenen:\n');
console.log(authUrl);
console.log('\nWachten op callback op http://localhost:3333 ...\n');

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost:3333');
    const code = url.searchParams.get('code');

    if (!code) {
      res.end('Geen code ontvangen. Probeer opnieuw.');
      return;
    }

    const { tokens } = await oAuth2Client.getToken(code);
    writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));

    res.end('<h2>Autorisatie geslaagd! Je kunt dit tabblad sluiten.</h2>');
    console.log(`✓ Token opgeslagen in ${TOKEN_PATH}`);
    console.log('\nJe kunt nu de pipeline uitvoeren:');
    console.log('  node scripts/cold-acquisition/pipeline.js --branch "loodgieter" --location "Amsterdam"\n');
    server.close();
  } catch (err) {
    res.end(`Fout: ${err.message}`);
    console.error('OAuth fout:', err);
    server.close();
  }
});

server.listen(3333);
