import { google } from 'googleapis';
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TOKENS_DIR = join(__dirname, '..', 'data', 'tokens');
const CREDENTIALS_PATH = join(TOKENS_DIR, 'gmail-credentials.json');
const TOKEN_PATH = join(TOKENS_DIR, 'gmail-token.json');

export function getAuthClient() {
  const credentials = JSON.parse(readFileSync(CREDENTIALS_PATH, 'utf8'));
  const { client_secret, client_id } = credentials.installed;
  const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, 'http://localhost:3333');

  const token = JSON.parse(readFileSync(TOKEN_PATH, 'utf8'));
  oAuth2Client.setCredentials(token);

  oAuth2Client.on('tokens', (tokens) => {
    const current = JSON.parse(readFileSync(TOKEN_PATH, 'utf8'));
    writeFileSync(TOKEN_PATH, JSON.stringify({ ...current, ...tokens }, null, 2));
  });

  return oAuth2Client;
}

export { CREDENTIALS_PATH, TOKEN_PATH };
