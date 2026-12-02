/**
 * Rehearsal on REAL application forms: fills everything (fictional test candidate), attaches the CV,
 * then stops BEFORE the submit button. Nothing is ever sent. Usage: npx tsx scripts/rehearse-apply.ts <url> [...]
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
process.env.DB_PATH ||= path.join(os.tmpdir(), 'lumo-rehearsal.db');
const { fillAndSubmit } = await import('../server/agents/apply/runner');
const { BlockedError } = await import('../server/agents/queue');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rehearsal-'));
const ctx = {
  firstName: 'Léa', lastName: 'Martin', email: 'lea.martin@example.com', phone: '+33 6 12 34 56 78', city: 'Paris', country: 'France',
  linkedin: 'https://www.linkedin.com/in/lea-martin-example', currentCompany: 'Groupe Altitude', currentTitle: 'Chargée de projet digital',
  cvPath: path.resolve('e2e/cv-lea.pdf'), letterText: null, letterPath: null,
  answers: [
    { key: 'availability', question: 'Disponibilités', answer: 'Disponible sous 1 mois' },
    { key: 'work_authorization', question: 'Autorisation de travail', answer: 'Oui — nationalité française' },
  ],
};
for (const url of process.argv.slice(2)) {
  try {
    await fillAndSubmit(url, ctx as any, out, { rehearsal: true });
    console.log('UNEXPECTED: returned without rehearsal stop', url);
  } catch (e: any) {
    if (e instanceof BlockedError) console.log(`\n${url}\n  → ${e.reason}: ${e.action}\n  filled: ${(e.data?.filled || []).join(' | ')}\n  screenshot: ${e.data?.screenshot || '-'}`);
    else console.log(`\n${url}\n  ERROR ${e.message}`);
  }
}
process.exit(0);
