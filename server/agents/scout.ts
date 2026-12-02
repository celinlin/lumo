import { q, uid, activity } from '../db';
import { registerHandler } from './queue';
import { boardConnectors, franceTravail, DEFAULT_BOARDS } from '../sources/connectors';
import { lba, adzuna } from '../sources/searchSources';
import { findLogo } from '../sources/logos';
import { upsertPosting, expireMissing, rowToJob, normalizeCompany, JOB_SELECT } from '../engines/jobs';
import { computeMatch, RELEVANT_SCORE } from '../engines/matching';
import { getPassport, getPreferences, getLearned } from '../engines/passport';
import { pool } from '../sources/http';
import { env } from '../env';

/**
 * Scout Agent — the collection engine's orchestrator.
 *  · Platform scheduler (independent of any user session): every few minutes it picks the boards that are due
 *    (interval SCOUT_INTERVAL_MIN with jitter, exponential back-off after failures) and refreshes them.
 *  · Each board run is recorded in source_runs; each offer change in job_events (created/updated/expired/reopened/merged).
 *  · After collection, new offers are scored for every active user (not paused) and summarised in their feed.
 *  · A user can trigger a refresh ("scout" task); it reuses fresh data and only re-runs boards that are due.
 */

const INTERVAL_MIN = Math.max(15, Number(process.env.SCOUT_INTERVAL_MIN || 60));
const TICK_MS = 5 * 60_000;
const BOARDS_PER_TICK = 8;

export interface BoardRunResult { boardId: string; ok: boolean; fetched: number; created: number; updated: number; expired: number; merged: number; reopened: number; error?: string; durationMs: number }

function prefixOf(ats: string, token: string) {
  if (ats === 'careersite') {
    try {
      return `${new URL(token.startsWith('http') ? token : `https://${token}`).host}:`;
    } catch {
      return `${token}:`;
    }
  }
  if (ats === 'workday') return `${token.split('.')[0]}:`;
  return `${token}:`;
}

function humanError(e: any): string {
  const m = String(e?.message || e);
  if (m === 'robots_disallow') return 'Le robots.txt du site n\'autorise pas cette lecture.';
  const h = m.match(/HTTP (\d{3})/);
  if (h) return h[1] === '404' ? 'Board introuvable (404) : l\'entreprise a peut-être changé d\'outil.' : h[1] === '429' ? 'Le site limite les requêtes (429). Nouvel essai plus tard.' : `Le site a répondu ${h[1]}.`;
  if (/timeout|aborted/i.test(m)) return 'Délai dépassé.';
  return m.slice(0, 200);
}

async function refreshLogo(companyName: string, domain: string | null) {
  if (!domain) return;
  const co = q.get<any>("SELECT id, logo_url, logo_checked_at FROM companies WHERE normalized=?", [normalizeCompany(companyName)]);
  if (!co || co.logo_url || (co.logo_checked_at && co.logo_checked_at > new Date(Date.now() - 30 * 864e5).toISOString())) return;
  const logo = await findLogo(domain);
  q.run("UPDATE companies SET logo_url=COALESCE(logo_url,?), domain=COALESCE(domain,?), logo_checked_at=? WHERE id=?", [logo, domain, new Date().toISOString(), co.id]);
}

/** Refresh one board now. Safe to call concurrently for different boards. */
export async function runBoard(boardId: string, trigger: 'schedule' | 'manual' | 'user' = 'schedule'): Promise<BoardRunResult> {
  const b = q.get<any>('SELECT * FROM scout_boards WHERE id=?', [boardId]);
  const started = Date.now();
  const runId = uid('sr_');
  q.run('INSERT INTO source_runs (id,board_id,connector,trigger) VALUES (?,?,?,?)', [runId, boardId, b?.ats || '?', trigger]);
  const res: BoardRunResult = { boardId, ok: false, fetched: 0, created: 0, updated: 0, expired: 0, merged: 0, reopened: 0, durationMs: 0 };
  try {
    const conn = b && boardConnectors[b.ats];
    if (!conn?.fetchBoard || conn.status !== 'active') throw new Error(`connector_unavailable:${b?.ats}`);
    const postings = await conn.fetchBoard(b.token, b.company_name);
    const seen = new Set<string>();
    for (const p of postings) {
      if (!p.title || !p.descriptionText) continue;
      if (!p.company.domain && b.domain) p.company.domain = b.domain;
      const r = upsertPosting(p, null, b.id);
      seen.add(p.externalId);
      res.fetched++;
      if (r.created) res.created++;
      else if (r.mergedInto) res.merged++;
      if (r.updated) res.updated++;
      if (r.reopened) res.reopened++;
    }
    // A board that answers but lists nothing legitimately expires everything it used to list.
    res.expired = expireMissing(conn.id, prefixOf(b.ats, b.token), seen, b.id);
    res.ok = true;
    await refreshLogo(b.company_name, b.domain).catch(() => {});
  } catch (e) {
    res.error = humanError(e);
  }
  res.durationMs = Date.now() - started;
  q.run(
    "UPDATE source_runs SET finished_at=datetime('now'), duration_ms=?, fetched=?, created=?, updated=?, expired=?, merged=?, ok=?, error=? WHERE id=?",
    [res.durationMs, res.fetched, res.created, res.updated, res.expired, res.merged, res.ok, res.error ?? null, runId],
  );
  if (b) {
    q.run(
      "UPDATE scout_boards SET last_run_at=datetime('now'), last_duration_ms=?, last_error=?, failures=CASE WHEN ? THEN 0 ELSE failures+1 END, last_result=? WHERE id=?",
      [res.durationMs, res.error ?? null, res.ok, { ok: res.ok, count: res.fetched, created: res.created, updated: res.updated, expired: res.expired, error: res.error }, b.id],
    );
  }
  return res;
}

/** Boards whose next run is due: interval × 2^failures (capped), with ±10 % jitter so runs don't align. */
export function dueBoards(limit = BOARDS_PER_TICK, userId?: string | null) {
  const rows = q.all<any>(
    `SELECT id, last_run_at, failures FROM scout_boards WHERE enabled=1 ${userId !== undefined ? 'AND (user_id IS NULL OR user_id=?)' : ''} ORDER BY last_run_at IS NOT NULL, last_run_at`,
    userId !== undefined ? [userId] : [],
  );
  const now = Date.now();
  return rows
    .filter((r) => {
      if (!r.last_run_at) return true;
      const last = new Date(r.last_run_at.replace(' ', 'T') + 'Z').getTime();
      const wait = INTERVAL_MIN * 60_000 * Math.min(16, 2 ** Math.min(r.failures || 0, 4)) * (0.9 + Math.random() * 0.2);
      return now - last >= wait;
    })
    .slice(0, limit)
    .map((r) => r.id as string);
}

/**
 * Search-based official APIs (France Travail, La bonne alternance, Adzuna): one query per distinct set of
 * active users' criteria, only for connectors whose credentials are configured.
 */
const SEARCH_SOURCES = () => [franceTravail, lba, adzuna];
async function runSearchSources(): Promise<number> {
  const conns = SEARCH_SOURCES().filter((c) => c.status === 'active' && c.search);
  if (!conns.length) return 0;
  const users = activeUsers();
  const done = new Set<string>();
  let n = 0;
  for (const u of users) {
    const prefs = getPreferences(u);
    if (!prefs.roles.length) continue;
    for (const c of conns) {
      // La bonne alternance only lists apprenticeships: query it when the user is open to them.
      if (c.id === 'lba' && prefs.contracts.length && !prefs.contracts.includes('apprenticeship')) continue;
      const key = `${c.id}|${prefs.roles.slice(0, 2).join(',')}|${prefs.locations[0] || ''}|${prefs.contracts.join(',')}`;
      if (done.has(key)) continue;
      done.add(key);
      const runId = uid('sr_');
      const started = Date.now();
      q.run('INSERT INTO source_runs (id,board_id,connector,trigger) VALUES (?,?,?,?)', [runId, null, c.id, 'schedule']);
      try {
        const list = await c.search!({ keywords: prefs.roles[0], location: prefs.locations.find((l) => !/remote|t[ée]l[ée]travail/i.test(l)), contracts: prefs.contracts, roles: prefs.roles, locations: prefs.locations } as any);
        let created = 0;
        for (const p of list) if (upsertPosting(p).created) created++;
        n += list.length;
        q.run("UPDATE source_runs SET finished_at=datetime('now'), duration_ms=?, fetched=?, created=?, ok=1 WHERE id=?", [Date.now() - started, list.length, created, runId]);
      } catch (e) {
        q.run("UPDATE source_runs SET finished_at=datetime('now'), duration_ms=?, ok=0, error=? WHERE id=?", [Date.now() - started, humanError(e), runId]);
      }
    }
  }
  // Search results aren't a full listing: an offer unseen for 7 days (and not listed elsewhere) is considered gone.
  for (const c of conns)
    q.run("UPDATE jobs SET status='expired', removed_at=datetime('now') WHERE status!='expired' AND id IN (SELECT job_id FROM job_sources WHERE source=? GROUP BY job_id HAVING MAX(fetched_at) < datetime('now','-7 days')) AND id NOT IN (SELECT job_id FROM job_sources WHERE source!=?)", [c.id, c.id]);
  return n;
}

function activeUsers(): string[] {
  return q
    .all<any>(
      `SELECT DISTINCT p.user_id FROM candidate_profiles p JOIN sessions s ON s.user_id=p.user_id
       WHERE p.agent_paused=0 AND p.onboarding_done=1 AND s.created_at > datetime('now','-30 days')`,
    )
    .map((r) => r.user_id);
}

/** Score unscored offers for a user and write one human line in their feed when something new is relevant. */
export function matchNewForUser(userId: string, stats?: { merged?: number; errors?: number }) {
  const fr = (q.get<any>('SELECT locale FROM users WHERE id=?', [userId])?.locale || 'fr') !== 'en';
  const p = getPassport(userId);
  const prefs = getPreferences(userId);
  const learned = getLearned(userId);
  const rows = q.all<any>(
    `${JOB_SELECT} WHERE j.status!='expired' AND (j.owner_user_id IS NULL OR j.owner_user_id=?) AND NOT EXISTS (SELECT 1 FROM match_results m WHERE m.user_id=? AND m.job_id=j.id) LIMIT 1500`,
    [userId, userId],
  );
  let relevant = 0;
  for (const r of rows) {
    const job = rowToJob(r);
    const m = computeMatch(job, p, prefs, learned, fr ? 'fr' : 'en');
    q.run('INSERT OR REPLACE INTO match_results (user_id,job_id,score,data) VALUES (?,?,?,?)', [userId, job.id, m.score, m]);
    if (m.score >= RELEVANT_SCORE && m.eligibility.ok) relevant++;
  }
  if (rows.length) {
    const merged = stats?.merged || 0;
    activity(userId, 'scout', fr ? (relevant ? `J'ai repéré ${relevant} offre${relevant > 1 ? 's' : ''} pour toi` : `${rows.length} nouvelles offres lues`) : relevant ? `I found ${relevant} offer${relevant > 1 ? 's' : ''} for you` : `${rows.length} new offers read`, {
      detail: fr
        ? `${rows.length} offre${rows.length > 1 ? 's' : ''} lue${rows.length > 1 ? 's' : ''}${merged ? ` · ${merged} doublon${merged > 1 ? 's' : ''} regroupé${merged > 1 ? 's' : ''}` : ''}`
        : `${rows.length} offer${rows.length > 1 ? 's' : ''} read${merged ? ` · ${merged} duplicate${merged > 1 ? 's' : ''} merged` : ''}`,
      link: '/app/discover',
      data: { analysed: rows.length, relevant, merged },
    });
  }
  return { analysed: rows.length, relevant };
}

let ticking = false;
/** One scheduler tick: refresh due boards (2 at a time), France Travail, then match for active users. */
export async function schedulerTick() {
  if (ticking) return;
  ticking = true;
  try {
    const due = dueBoards();
    const results = await pool(due, 2, (id) => runBoard(id, 'schedule'));
    await runSearchSources().catch(() => 0);
    const created = results.reduce((s, r) => s + r.created, 0);
    const merged = results.reduce((s, r) => s + r.merged, 0);
    if (created || results.some((r) => r.updated || r.reopened)) for (const u of activeUsers()) matchNewForUser(u, { merged });
  } finally {
    ticking = false;
  }
}

registerHandler('scout', async (t) => {
  const userId = t.user_id;
  // User-triggered refresh: run what is due among the platform's + this user's boards (bounded), then score.
  const due = dueBoards(userId ? 6 : BOARDS_PER_TICK, userId ?? undefined);
  const results = await pool(due, 2, (id) => runBoard(id, userId ? 'user' : 'schedule'));
  const merged = results.reduce((s, r) => s + r.merged, 0);
  if (!userId) return { boards: results.length };
  return { boards: results.length, ...matchNewForUser(userId, { merged }) };
});

let started = false;
/** Starts the platform scheduler (runs whether or not anyone is logged in). */
export function startScheduler() {
  if (started) return;
  started = true;
  ensureDefaultBoards(DEFAULT_BOARDS); // platform boards exist in every mode, demo or production
  setTimeout(() => schedulerTick().catch((e) => console.error('[scout]', e)), 20_000);
  setInterval(() => schedulerTick().catch((e) => console.error('[scout]', e)), TICK_MS);
}
// The API process schedules when it also runs the worker (WORKER_INLINE, default); `npm run worker` does it otherwise.
if (env.workerInline || /worker\.ts$/.test(process.argv[1] || '')) startScheduler();

/** Kept for back-compat with older imports. */
export const scheduleScout = startScheduler;

export function ensureDefaultBoards(list: { ats: string; token: string; company: string; domain?: string }[]) {
  for (const b of list) {
    const ex = q.get<any>('SELECT id FROM scout_boards WHERE user_id IS NULL AND ats=? AND token=?', [b.ats, b.token]);
    if (ex) {
      if (b.domain) q.run('UPDATE scout_boards SET domain=COALESCE(domain,?) WHERE id=?', [b.domain, ex.id]);
      continue;
    }
    q.run("INSERT INTO scout_boards (id,user_id,ats,token,company_name,domain,created_at) VALUES (?,?,?,?,?,?,datetime('now'))", [uid('sb_'), null, b.ats, b.token, b.company, b.domain ?? null]);
  }
}
