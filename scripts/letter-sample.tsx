// Prints the local-engine letter for the demo profile against each demo offer: npx tsx scripts/letter-sample.tsx
process.env.DB_PATH = process.env.DB_PATH || '/tmp/claude-0/letter.db';
process.env.DATA_DIR = process.env.DATA_DIR || '/tmp/claude-0/letterdata';
process.env.WORKER_INLINE = 'false';
const { ensureDemoUser } = await import('../server/db/seed-demo');
const { q } = await import('../server/db');
const { getPassport, getWriting } = await import('../server/engines/passport');
const { rowToJob, JOB_SELECT } = await import('../server/engines/jobs');
const { researchCompany, localLetter } = await import('../server/engines/writer');
const uid = await ensureDemoUser();
const p = getPassport(uid);
const rows = q.all<any>(`${JOB_SELECT} WHERE j.is_demo=1 LIMIT 3`);
for (const style of ['corporate', 'entrepreneurial'] as const) {
  for (const r of rows.slice(0, style === 'corporate' ? 2 : 1)) {
    const job = rowToJob(r);
    const res = await researchCompany(job, 'fr');
    const t = localLetter(p, job, res, { ...getWriting(uid), style }, 'fr');
    console.log(`\n===== ${style} · ${job.company.name} · ${t.split(/\s+/).length} mots =====\n${t}`);
  }
}
process.exit(0);
