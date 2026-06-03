import { google } from 'googleapis';
import { readFileSync } from 'fs';
import { loadProgress, saveProgress } from '../lib/progress.js';
import { getAuthClient } from '../lib/google-auth.js';
import { gmailLimit, delay } from '../lib/rate-limiter.js';
import { buildEmailBody } from '../lib/prompt.js';

function buildRawEmail({ to, subject, htmlBody, demoHtml, demoFilename }) {
  const boundary = `boundary_${Date.now()}`;
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`;
  const demoBase64 = Buffer.from(demoHtml, 'utf8').toString('base64');

  const raw =
    `To: ${to}\r\n` +
    `Subject: ${encodedSubject}\r\n` +
    `MIME-Version: 1.0\r\n` +
    `Content-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/html; charset=UTF-8\r\n\r\n` +
    `${htmlBody}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/html; name="${demoFilename}"\r\n` +
    `Content-Disposition: attachment; filename="${demoFilename}"\r\n` +
    `Content-Transfer-Encoding: base64\r\n\r\n` +
    `${demoBase64}\r\n` +
    `--${boundary}--`;

  return Buffer.from(raw).toString('base64url');
}

export async function createDrafts({ jobFile }) {
  const job = loadProgress(jobFile);
  const toProcess = job.companies.filter((c) =>
    c.demoGenerated && !c.draftCreated && c.emails?.length > 0 &&
    (c.demoPath || c.demoSiteDir)
  );

  if (toProcess.length === 0) {
    const noEmail = job.companies.filter((c) => c.demoGenerated && !c.emails?.length);
    if (noEmail.length > 0) {
      console.log(
        `[Stage 4] ${noEmail.length} bedrijven hebben een demo maar geen e-mailadres — drafts overgeslagen.`
      );
    } else {
      console.log('[Stage 4] Alle drafts al aangemaakt. Overgeslagen.');
    }
    return;
  }

  console.log(`[Stage 4] ${toProcess.length} Gmail drafts aanmaken...`);

  const auth = getAuthClient();
  const gmail = google.gmail({ version: 'v1', auth });

  await Promise.all(
    toProcess.map((company) =>
      gmailLimit(async () => {
        try {
          const attachPath = company.demoSiteDir
            ? `${company.demoSiteDir}/index.html`
            : company.demoPath;
          const demoHtml = readFileSync(attachPath, 'utf8');
          const demoFilename = 'verbeterde-website-demo.html';
          const to = company.emails[0];
          const subject = 'Uw website kan beter — gratis demo bijgesloten';
          const htmlBody = buildEmailBody({ company, branch: job.branch, demoUrl: company.demoUrl });

          const raw = buildRawEmail({ to, subject, htmlBody, demoHtml, demoFilename });

          const res = await gmail.users.drafts.create({
            userId: 'me',
            requestBody: { message: { raw } },
          });

          const idx = job.companies.findIndex((c) => c.name === company.name);
          job.companies[idx].draftCreated = true;
          job.companies[idx].gmailDraftId = res.data.id;
          saveProgress(jobFile, job);

          console.log(`  ✓ Draft aangemaakt voor ${company.name} → ${to}`);
          await delay(500);
        } catch (err) {
          console.warn(`  ⚠ Draft mislukt voor ${company.name}: ${err.message}`);
        }
      })
    )
  );

  console.log('[Stage 4] Klaar. Controleer je Gmail Drafts.');
}
