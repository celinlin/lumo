import { q, uid, activity } from '../db';
import { registerHandler, enqueue } from './queue';
import { boardConnectors } from '../sources/connectors';
import { upsertPosting, rowToJob, JOB_SELECT } from '../engines/jobs';
import { computeMatch, RELEVANT_SCORE } from '../engines/matching';
import { getPassport, getPreferences, getLearned } from '../engines/passport';
import { env } from '../env';

/**
 * Scout Agent: pulls official public boards (platform-wide + user-added), dedupes, then scores new offers for the user.
 * Boards are refreshed at most every 30 minutes regardless of how many users ask.
 */
async function runBoards(userId: string | null) {
  const boards = q.all<any>("SELECT * FROM scout_boards WHERE enabled=1 AND (user_id IS NULL OR user_id=?) AND (last_run_at IS NULL OR last_run_at < datetime('now','-30 minutes'))", [userId]);
  let fetched = 0, created = 0, merged = 0;
  const errors: string[] = [];
  for (const b of boards) {
    const conn = boardConnectors[b.ats];
    if (!conn?.fetchBoard) continue;
    try {
      const postings = await conn.fetchBoard(b.token, b.company_name);
      const seenIds = new Set<string>();
      for (const p of postings) {
        const r = upsertPosting(p);
        seenIds.add(p.externalId);
        fetched++;
        if (r.created) created++;
        else if (r.mergedInto) merged++;
      }
      // Postings that disappeared from an official board are expired.
      const prev = q.all<any>('SELECT js.job_id, js.external_id FROM job_sources js WHERE js.source=? AND js.external_id LIKE ?', [b.ats, `${b.token}:%`]);
      for (const s of prev) if (!seenIds.has(s.external_id)) q.run("UPDATE jobs SET status='expired', last_checked_at=datetime('now') WHERE id=?", [s.job_id]);
      q.run("UPDATE scout_boards SET last_run_at=datetime('now'), last_result=? WHERE id=?", [{ ok: true, count: postings.length }, b.id]);
    } catch (e: any) {
      errors.push(`${b.company_name}: ${e.message}`);
      q.run("UPDATE scout_boards SET last_run_at=datetime('now'), last_result=? WHERE id=?", [{ ok: false, error: String(e.message).slice(0, 200) }, b.id]);
    }
  }
  return { boards: boards.length, fetched, created, merged, errors };
}

registerHandler('scout', async (t) => {
  const userId = t.user_id;
  const res = await runBoards(userId);
  if (!userId) return res;
  const fr = (q.get<any>('SELECT locale FROM users WHERE id=?', [userId])?.locale || 'fr') !== 'en';
  const p = getPassport(userId);
  const prefs = getPreferences(userId);
  const learned = getLearned(userId);
  const rows = q.all<any>(
    `${JOB_SELECT} WHERE j.status!='expired' AND (j.owner_user_id IS NULL OR j.owner_user_id=?) AND NOT EXISTS (SELECT 1 FROM match_results m WHERE m.user_id=? AND m.job_id=j.id)`,
    [userId, userId],
  );
  let relevant = 0;
  for (const r of rows) {
    const job = rowToJob(r);
    const m = computeMatch(job, p, prefs, learned, fr ? 'fr' : 'en');
    q.run('INSERT OR REPLACE INTO match_results (user_id,job_id,score,data) VALUES (?,?,?,?)', [userId, job.id, m.score, m]);
    if (m.score >= RELEVANT_SCORE && m.eligibility.ok) relevant++;
  }
  if (rows.length || res.fetched) {
    activity(userId, 'scout', fr ? `${rows.length} nouvelles offres analysées` : `${rows.length} new offers analysed`, {
      detail: fr
        ? `${res.merged} doublon${res.merged > 1 ? 's' : ''} regroupé${res.merged > 1 ? 's' : ''} · ${relevant} opportunité${relevant > 1 ? 's' : ''} pertinente${relevant > 1 ? 's' : ''}${res.errors.length ? ` · ${res.errors.length} source(s) indisponible(s)` : ''}`
        : `${res.merged} duplicate${res.merged === 1 ? '' : 's'} merged · ${relevant} relevant${res.errors.length ? ` · ${res.errors.length} source(s) unavailable` : ''}`,
      link: '/app/discover',
      data: { ...res, analysed: rows.length, relevant },
    });
  }
  return { ...res, analysed: rows.length, relevant };
});

/** Periodic refresh for users who opened the app recently (agent not paused). */
export function scheduleScout() {
  const tick = () => {
    const users = q.all<any>("SELECT DISTINCT s.user_id FROM sessions s JOIN candidate_profiles p ON p.user_id=s.user_id WHERE s.expires_at > datetime('now') AND p.agent_paused=0 AND p.onboarding_done=1");
    for (const u of users) enqueue('scout', u.user_id, {}, { idempotencyKey: `scout:${u.user_id}:${new Date().toISOString().slice(0, 13)}` });
  };
  setInterval(tick, env.scoutIntervalMin * 60_000);
  setTimeout(tick, 15_000);
}
scheduleScout();

export function ensureDefaultBoards(list: { ats: string; token: string; company: string }[]) {
  for (const b of list) {
    if (q.get('SELECT 1 FROM scout_boards WHERE user_id IS NULL AND ats=? AND token=?', [b.ats, b.token])) continue;
    q.run('INSERT INTO scout_boards (id,user_id,ats,token,company_name) VALUES (?,?,?,?,?)', [uid('sb_'), null, b.ats, b.token, b.company]);
  }
}
