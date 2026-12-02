// Runs every platform board once and prints a live report: DB_PATH=... npx tsx scripts/collect-once.ts
process.env.DB_PATH = process.env.DB_PATH || 'data/lumo.db'; process.env.DEMO_MODE = 'false'; process.env.WORKER_INLINE = 'false';
const { q } = await import('../server/db/index.ts');
const scout = await import('../server/agents/scout.ts');
const { DEFAULT_BOARDS } = await import('../server/sources/connectors.ts');
scout.ensureDefaultBoards(DEFAULT_BOARDS);
const ids = q.all<any>('SELECT id, ats, token FROM scout_boards').map((r: any) => r);
const { pool } = await import('../server/sources/http.ts');
const t0 = Date.now();
const res = await pool(ids, 4, async (b: any) => ({ b, r: await scout.runBoard(b.id, 'manual') }));
for (const { b, r } of res) console.log(`${b.ats.padEnd(15)} ${b.token.padEnd(20)} ${r.ok ? 'ok ' : 'ERR'} fetched=${r.fetched} created=${r.created} merged=${r.merged} ${r.durationMs}ms ${r.error || ''}`);
console.log('total active jobs', q.get<any>("SELECT COUNT(*) n FROM jobs WHERE status='active'").n, 'companies with logo', q.get<any>("SELECT COUNT(*) n FROM companies WHERE logo_url IS NOT NULL").n, `${Math.round((Date.now() - t0) / 1000)}s`);
process.exit(0);
