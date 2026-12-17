import { q, uid, activity, notify, json } from '../db';
import { registerHandler } from './queue';
import { boardConnectors, franceTravail, DEFAULT_BOARDS } from '../sources/connectors';
import { lba, adzuna } from '../sources/searchSources';
import { storeLogo } from '../sources/logos';
import { logJobEvent, upsertPosting, expireMissing, rowToJob, normalizeCompany, JOB_SELECT, checkOfferUrl, recordUrlCheck } from '../engines/jobs';
import { computeMatch, RELEVANT_SCORE } from '../engines/matching';
import type { BoardListing } from '../sources/types';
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

export interface BoardRunResult {
  boardId: string; ok: boolean; fetched: number; created: number; updated: number; expired: number; merged: number; reopened: number;
  error?: string; warning?: string; durationMs: number; createdIds: string[]; emptyListing?: boolean;
}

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

/** Logo version 2 = a checked image stored under /logos (see sources/logos.ts). Older rows hold a remote URL. */
const LOGO_V = 2;
const LOGO_RETRY_MS = 30 * 864e5;

async function logoFor(co: { id: string; domain: string | null }, domain?: string | null) {
  const d = co.domain || domain;
  if (!d) return;
  const logo = await storeLogo(co.id, d);
  // A failed lookup keeps the previous logo (if any) and is retried after 30 days.
  q.run('UPDATE companies SET logo_url=COALESCE(?, logo_url), domain=COALESCE(domain, ?), logo_checked_at=?, logo_v=? WHERE id=?', [logo, d, new Date().toISOString(), LOGO_V, co.id]);
}

async function refreshLogo(companyName: string, domain: string | null) {
  const co = q.get<any>('SELECT id, domain, logo_url, logo_checked_at, logo_v FROM companies WHERE normalized=?', [normalizeCompany(companyName)]);
  if (!co) return;
  const fresh = co.logo_checked_at && co.logo_checked_at > new Date(Date.now() - LOGO_RETRY_MS).toISOString();
  if ((co.logo_v || 0) >= LOGO_V && (co.logo_url || fresh)) return;
  await logoFor(co, domain);
}

/** Backfill: companies never handled by the current logo finder, then missing logos due for a retry. Bounded per tick. */
export async function refreshLogos(limit = 25) {
  const cutoff = new Date(Date.now() - LOGO_RETRY_MS).toISOString();
  const rows = q.all<any>(
    `SELECT id, domain FROM companies WHERE COALESCE(domain,'')<>'' AND (COALESCE(logo_v,0) < ? OR (logo_url IS NULL AND (logo_checked_at IS NULL OR logo_checked_at < ?)))
     ORDER BY (SELECT COUNT(*) FROM jobs j WHERE j.company_id=companies.id AND j.status='active') DESC LIMIT ?`,
    [LOGO_V, cutoff, limit],
  );
  await pool(rows, 4, (co) => logoFor(co).catch(() => {}));
  return rows.length;
}

/** Refresh one board now. Safe to call concurrently for different boards. */
export async function runBoard(boardId: string, trigger: 'schedule' | 'manual' | 'user' = 'schedule'): Promise<BoardRunResult> {
  const b = q.get<any>('SELECT * FROM scout_boards WHERE id=?', [boardId]);
  const started = Date.now();
  const runId = uid('sr_');
  q.run('INSERT INTO source_runs (id,board_id,connector,trigger) VALUES (?,?,?,?)', [runId, boardId, b?.ats || '?', trigger]);
  const res: BoardRunResult = { boardId, ok: false, fetched: 0, created: 0, updated: 0, expired: 0, merged: 0, reopened: 0, durationMs: 0, createdIds: [] };
  const firstRun = !b?.last_run_at;
  try {
    const conn = b && boardConnectors[b.ats];
    if (!conn?.fetchBoard || conn.status !== 'active') throw new Error(`connector_unavailable:${b?.ats}`);
    const postings = (await conn.fetchBoard(b.token, b.company_name)) as BoardListing;
    // Every id in the listing counts as seen, including ids whose details were capped out this run.
    const seen = new Set<string>(postings.listedIds || []);
    for (const p of postings) {
      seen.add(p.externalId);
      if (!p.title || !p.descriptionText) continue;
      if (!p.company.domain && b.domain) p.company.domain = b.domain;
      const r = upsertPosting(p, null, b.id);
      res.fetched++;
      if (r.created) {
        res.created++;
        res.createdIds.push(r.jobId);
      } else if (r.mergedInto) res.merged++;
      if (r.updated) res.updated++;
      if (r.reopened) res.reopened++;
    }
    const active = q.get<any>("SELECT COUNT(*) n FROM jobs WHERE board_id=? AND status!='expired'", [b.id])?.n || 0;
    const prevEmpty = !!json<any>(b.last_result, null)?.emptyListing;
    if (postings.complete === false) {
      // Partial view (bounded crawl): absence proves nothing; those offers are re-checked by URL instead.
    } else if (!postings.length && active >= 3 && !prevEmpty) {
      // A board that suddenly lists nothing is more often an outage or a format change than a hiring freeze:
      // expiry waits for a second empty run in a row.
      res.warning = 'empty_listing_held';
      res.emptyListing = true;
    } else {
      res.emptyListing = !postings.length;
      res.expired = expireMissing(conn.id, prefixOf(b.ats, b.token), seen, b.id);
    }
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
      [res.durationMs, res.error ?? null, res.ok, { ok: res.ok, count: res.fetched, created: res.created, updated: res.updated, expired: res.expired, error: res.error, warning: res.warning, emptyListing: res.emptyListing || undefined }, b.id],
    );
    // Watchers are told about offers that appeared after they started watching (not the initial backlog).
    if (res.ok && res.createdIds.length && !firstRun) notifyWatchers(b, res.createdIds);
  }
  return res;
}

/**
 * Users who watch this board get one notification per run listing the NEW offers that pass their hard criteria
 * (contract, location/remote, exclusions, must-have language, strict salary). Soft preferences don't filter here.
 */
export function notifyWatchers(board: { id: string; company_name: string }, createdIds: string[]) {
  const watchers = q.all<any>('SELECT w.id, w.user_id, w.created_at, u.locale FROM watchlist w JOIN users u ON u.id=w.user_id WHERE w.board_id=?', [board.id]);
  const sent: { userId: string; jobs: string[] }[] = [];
  for (const w of watchers) {
    const loc = w.locale === 'en' ? 'en' : 'fr';
    const p = getPassport(w.user_id);
    const prefs = getPreferences(w.user_id);
    const learned = getLearned(w.user_id);
    const ok: { id: string; title: string }[] = [];
    for (const id of createdIds) {
      const r = q.get<any>(`${JOB_SELECT} WHERE j.id=? AND j.status!='expired' AND j.created_at >= ?`, [id, w.created_at]);
      if (!r) continue;
      const job = rowToJob(r);
      const m = computeMatch(job, p, prefs, learned, loc);
      if (!m.eligibility.ok) continue;
      q.run('INSERT OR REPLACE INTO match_results (user_id,job_id,score,data) VALUES (?,?,?,?)', [w.user_id, job.id, m.score, m]);
      ok.push({ id: job.id, title: job.title });
    }
    if (!ok.length) continue;
    const n = ok.length;
    const fr = loc === 'fr';
    const title = fr ? `${n} nouvelle${n > 1 ? 's' : ''} offre${n > 1 ? 's' : ''} chez ${board.company_name}` : `${n} new offer${n > 1 ? 's' : ''} at ${board.company_name}`;
    const body = ok.slice(0, 3).map((o) => o.title).join(' · ') + (n > 3 ? (fr ? ` · et ${n - 3} autre${n - 3 > 1 ? 's' : ''}` : ` · and ${n - 3} more`) : '');
    notify(w.user_id, 'watch', title, body, n === 1 ? `/app/jobs/${ok[0].id}` : '/app/discover');
    q.run("UPDATE watchlist SET notified_count=notified_count+?, last_notified_at=datetime('now') WHERE id=?", [n, w.id]);
    sent.push({ userId: w.user_id, jobs: ok.map((o) => o.id) });
  }
  return sent;
}

/* ───────────── Expiry of offers no full listing vouches for ─────────────
 * Single-URL imports (url / jsonld), ATS offers imported one by one (no board in the catalog) and career-site crawls
 * are re-checked by fetching their own URL: at most once per VERIFY_HOURS, a few per tick, at most PER_HOST per
 * host per tick (on top of http.ts's per-host pacing), robots.txt respected. Search-API offers use the 7-day rule. */
const VERIFY_HOURS = Math.max(6, Number(process.env.VERIFY_INTERVAL_HOURS || 24));
const VERIFY_PER_TICK = Math.max(1, Number(process.env.VERIFY_PER_TICK || 25));
const VERIFY_PER_HOST = 3;
export function jobsDueForVerification(limit = VERIFY_PER_TICK) {
  const rows = q.all<any>(
    `SELECT j.id, j.apply_url, j.check_failures FROM jobs j LEFT JOIN scout_boards b ON b.id=j.board_id
     WHERE j.status!='expired' AND j.is_demo=0 AND j.apply_url LIKE 'http%'
       AND (j.board_id IS NULL OR b.ats='careersite')
       AND NOT EXISTS (SELECT 1 FROM job_sources s WHERE s.job_id=j.id AND s.source IN ('france_travail','lba','adzuna'))
       AND COALESCE(j.last_verify_at, j.last_checked_at) < datetime('now', ?)
     ORDER BY COALESCE(j.last_verify_at, j.last_checked_at) LIMIT ?`,
    [`-${VERIFY_HOURS} hours`, limit * 4],
  );
  const perHost = new Map<string, number>();
  const out: { id: string; url: string }[] = [];
  for (const r of rows) {
    // Back off on offers that keep answering ambiguously (403/5xx): every 2^failures × interval.
    if (r.check_failures > 0 && Math.random() > 1 / 2 ** Math.min(r.check_failures, 4)) continue;
    let host = '';
    try { host = new URL(r.apply_url).host; } catch { continue; }
    if ((perHost.get(host) || 0) >= VERIFY_PER_HOST) continue;
    perHost.set(host, (perHost.get(host) || 0) + 1);
    out.push({ id: r.id, url: r.apply_url });
    if (out.length >= limit) break;
  }
  return out;
}
export async function verifyDueJobs(limit = VERIFY_PER_TICK) {
  const due = jobsDueForVerification(limit);
  const stats = { checked: 0, active: 0, expired: 0, unknown: 0 };
  const runId = uid('sr_');
  const started = Date.now();
  if (due.length) q.run('INSERT INTO source_runs (id,board_id,connector,trigger) VALUES (?,?,?,?)', [runId, null, 'url_check', 'schedule']);
  await pool(due, 3, async (d) => {
    const v = await checkOfferUrl(d.url);
    recordUrlCheck(d.id, v);
    stats.checked++;
    stats[v.verdict]++;
  });
  if (due.length)
    q.run("UPDATE source_runs SET finished_at=datetime('now'), duration_ms=?, fetched=?, expired=?, ok=1, error=? WHERE id=?", [Date.now() - started, stats.checked, stats.expired, stats.unknown ? `${stats.unknown} vérification(s) sans réponse claire` : null, runId]);
  return stats;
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
/** Consecutive failed runs of a search connector → wait interval × 2^n (max ×16) before calling it again. */
export function searchSourceDue(connector: string, now = Date.now()) {
  const runs = q.all<any>('SELECT ok, started_at FROM source_runs WHERE connector=? AND board_id IS NULL ORDER BY started_at DESC, rowid DESC LIMIT 5', [connector]);
  let fails = 0;
  for (const r of runs) {
    if (r.ok === 1) break;
    fails++;
  }
  if (!fails) return true;
  const last = new Date(runs[0].started_at.replace(' ', 'T') + 'Z').getTime();
  return now - last >= INTERVAL_MIN * 60_000 * Math.min(16, 2 ** Math.min(fails, 4));
}
async function runSearchSources(): Promise<number> {
  const conns = SEARCH_SOURCES().filter((c) => c.status === 'active' && c.search && searchSourceDue(c.id));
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
        let created = 0, merged = 0;
        for (const p of list) {
          const r = upsertPosting(p);
          if (r.created) created++;
          else if (r.mergedInto) merged++;
        }
        n += list.length;
        q.run("UPDATE source_runs SET finished_at=datetime('now'), duration_ms=?, fetched=?, created=?, merged=?, ok=1 WHERE id=?", [Date.now() - started, list.length, created, merged, runId]);
      } catch (e) {
        q.run("UPDATE source_runs SET finished_at=datetime('now'), duration_ms=?, ok=0, error=? WHERE id=?", [Date.now() - started, humanError(e), runId]);
      }
    }
  }
  // Search results aren't a full listing: an offer unseen for 7 days (and not listed elsewhere) is considered gone.
  for (const c of conns) {
    const gone = q.all<any>("SELECT id FROM jobs WHERE status!='expired' AND id IN (SELECT job_id FROM job_sources WHERE source=? GROUP BY job_id HAVING MAX(fetched_at) < datetime('now','-7 days')) AND id NOT IN (SELECT job_id FROM job_sources WHERE source!=?)", [c.id, c.id]);
    for (const g of gone) {
      q.run("UPDATE jobs SET status='expired', removed_at=datetime('now') WHERE id=?", [g.id]);
      logJobEvent(g.id, 'expired', null, { via: 'search_unseen_7d', source: c.id });
    }
  }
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
    await verifyDueJobs().catch((e) => console.error('[scout] verify', e));
    await refreshLogos().catch((e) => console.error('[scout] logos', e));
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

/**
 * Platform boards that turned out to be wrong. Each one is disabled and its offers still open are closed.
 * teamtailor/homa is hôma, a Portuguese home-goods retailer (shops in Portugal and Spain), not Homa Games.
 */
export const RETIRED_BOARDS: { ats: string; token: string; reason: string }[] = [
  { ats: 'teamtailor', token: 'homa', reason: 'hôma (retail, Portugal and Spain), not Homa Games' },
];
let started = false;
/** Starts the platform scheduler (runs whether or not anyone is logged in). */
export function startScheduler() {
  if (started) return;
  started = true;
  ensureDefaultBoards(DEFAULT_BOARDS); // platform boards exist in every mode, demo or production
  retireBoards(RETIRED_BOARDS);
  setTimeout(() => schedulerTick().catch((e) => console.error('[scout]', e)), 20_000);
  setInterval(() => schedulerTick().catch((e) => console.error('[scout]', e)), TICK_MS);
}
// The API process schedules when it also runs the worker (WORKER_INLINE, default); `npm run worker` does it otherwise.
if (env.workerInline || /worker\.ts$/.test(process.argv[1] || '')) startScheduler();

/** Kept for back-compat with older imports. */
export const scheduleScout = startScheduler;

export function retireBoards(list: { ats: string; token: string; reason: string }[]) {
  for (const b of list) {
    const board = q.get<any>('SELECT id FROM scout_boards WHERE user_id IS NULL AND ats=? AND token=?', [b.ats, b.token]);
    if (!board) continue;
    q.run('UPDATE scout_boards SET enabled=0 WHERE id=?', [board.id]);
    const open = q.all<any>("SELECT id FROM jobs WHERE board_id=? AND status='active'", [board.id]);
    for (const j of open) {
      q.run("UPDATE jobs SET status='expired', removed_at=datetime('now') WHERE id=?", [j.id]);
      logJobEvent(j.id, 'expired', board.id, { reason: `board retired: ${b.reason}` });
    }
  }
}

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
