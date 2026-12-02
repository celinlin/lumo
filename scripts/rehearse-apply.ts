/**
 * Rehearsal on REAL application forms: fills everything (fictional test candidate), attaches the CV,
 * then stops BEFORE the submit button. Nothing is ever sent. Usage: npx tsx scripts/rehearse-apply.ts <url> [...]
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
process.env.DB_PATH ||= path.join(os.tmpdir(), 'lumo-rehearsal.db');
process.env.APPLY_LIVE_SUBMISSIONS = 'false'; // belt and braces: a rehearsal can never submit
const { formQuestions } = await import('../server/agents/apply/questions');
/** ATS + reference from a hosted posting URL, to read the recruiter's questions the same way the prepare step does. */
function refOf(url: string): { atsType: string; ref: any } {
  const u = new URL(url);
  const parts = u.pathname.split('/').filter(Boolean);
  if (/greenhouse\.io$/.test(u.hostname)) return { atsType: 'greenhouse', ref: { board: parts[0], jobId: parts[2] || u.searchParams.get('gh_jid') } };
  if (u.hostname === 'jobs.lever.co') return { atsType: 'lever', ref: { site: parts[0], postingId: parts[1] } };
  if (u.hostname === 'jobs.ashbyhq.com') return { atsType: 'ashby', ref: { org: parts[0], jobId: parts[1] } };
  return { atsType: 'unknown', ref: {} };
}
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
// Optional extra validated answers for the recruiter's own questions: REHEARSAL_ANSWERS=answers.json ([{question, answer}]).
if (process.env.REHEARSAL_ANSWERS) for (const a of JSON.parse(fs.readFileSync(process.env.REHEARSAL_ANSWERS, 'utf8'))) ctx.answers.push({ key: `custom:${a.question.slice(0, 20)}`, question: a.question, answer: a.answer });
for (const url of process.argv.slice(2)) {
  const { atsType, ref } = refOf(url);
  const qs = await formQuestions({ atsType, applyUrl: url }, ref);
  console.log(`\n${url}\n  recruiter questions read before authorization (${qs.length}): ${qs.map((x) => `${x.required ? '*' : ''}${x.question.slice(0, 70)}`).join(' | ') || '-'}`);
  try {
    await fillAndSubmit(url, ctx as any, out, { rehearsal: true });
    console.log('UNEXPECTED: returned without rehearsal stop', url);
  } catch (e: any) {
    if (e instanceof BlockedError) console.log(`\n${url}\n  → ${e.reason}: ${e.action}\n  filled: ${(e.data?.filled || []).join(' | ')}\n  screenshot: ${e.data?.screenshot || '-'}`);
    else console.log(`\n${url}\n  ERROR ${e.message}`);
  }
}
process.exit(0);
