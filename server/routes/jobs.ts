import { Hono } from 'hono';
import { z } from 'zod';
import { q, uid, json } from '../db';
import { requireAuth, type AuthEnv } from '../auth';
import { env } from '../env';
import { JOB_SELECT, rowToJob, getJob, upsertPosting, SOURCE_LABELS, isoUtc } from '../engines/jobs';
import { computeMatch, cardReason, learnFromSwipe, describeLearned, rankOf, publicFit, STRONG_SCORE, TIERS, hardCriteriaOf, type HybridMatch } from '../engines/matching';
import { ai } from '../ai/provider';
import { wrapUntrusted } from '../security/untrusted';
import { resolveWatch, WatchError } from '../sources/watch';
import { runBoard } from '../agents/scout';
import { getPassport, getPreferences, getLearned, getProfile } from '../engines/passport';
import { titleFamily, norm, seniorityOf } from '../engines/ontology';
import { analyzeJob, researchCompany, type CompanyResearch } from '../engines/writer';
import { importFromUrl, importFromText } from '../sources/importUrl';
import { startApplication, saveForLater } from '../agents/applications';
import { enqueue, cancelTasks } from '../agents/queue';
import { channelFor } from '../agents/apply/connectors';
import type { DiscoverCard, Job, Locale, Match, Passport, Preferences } from '../../shared/types';

export const jobsRoutes = new Hono<AuthEnv>();
jobsRoutes.use('/api/discover/*', requireAuth);
jobsRoutes.use('/api/discover', requireAuth);
jobsRoutes.use('/api/swipe/*', requireAuth);
jobsRoutes.use('/api/swipe', requireAuth);
jobsRoutes.use('/api/jobs/*', requireAuth);
jobsRoutes.use('/api/watch', requireAuth);
jobsRoutes.use('/api/watch/*', requireAuth);

const locOf = (u: { locale: string }): Locale => (u.locale === 'en' ? 'en' : 'fr');

function saveLearned(userId: string, learned: Record<string, number>) {
  q.run("UPDATE preferences SET learned=?, updated_at=datetime('now') WHERE user_id=?", [learned, userId]);
}

/** Cached match (recomputed when older than the passport/preferences would make it stale is out of scope: 12h TTL). */
function matchFor(userId: string, job: Job, p: Passport, prefs: Preferences, learned: Record<string, number>, loc: Locale): Match {
  const cached = q.get<any>("SELECT data FROM match_results WHERE user_id=? AND job_id=? AND computed_at > datetime('now','-12 hours')", [userId, job.id]);
  const m = cached ? json<Match | null>(cached.data, null) : null;
  if (m && m.breakdown && (m as HybridMatch).version === 2) return m;
  const fresh = computeMatch(job, p, prefs, learned, loc);
  q.run("INSERT OR REPLACE INTO match_results (user_id,job_id,score,data,computed_at) VALUES (?,?,?,?,datetime('now'))", [userId, job.id, fresh.score, fresh]);
  return fresh;
}

const CONTRACT_TXT: Record<string, [string, string]> = { permanent: ['CDI', 'Permanent'], fixed_term: ['CDD', 'Fixed-term'], internship: ['Stage', 'Internship'], apprenticeship: ['Alternance', 'Apprenticeship'], vie: ['VIE', 'VIE'], freelance: ['Freelance', 'Freelance'] };
const REMOTE_TXT: Record<string, [string, string]> = { remote: ['Télétravail', 'Remote'], hybrid: ['Hybride', 'Hybrid'], onsite: ['Sur site', 'On-site'] };

/** The user's own criteria this offer satisfies — makes every recommendation explainable at a glance. */
function becauseOf(job: Job, prefs: Preferences, loc: Locale): string[] {
  const i = loc === 'fr' ? 0 : 1;
  const out: string[] = [];
  const fam = titleFamily(job.title);
  const role = prefs.roles.find((r) => norm(job.title).includes(norm(r)) || (fam && titleFamily(r) === fam));
  if (role) out.push(role);
  const where = norm(`${job.location} ${job.country || ''}`);
  const city = prefs.locations.find((l) => l && where.includes(norm(l)));
  if (city) out.push(city);
  else if (job.remote === 'remote' && prefs.locations.some((l) => /remote|t[ée]l[ée]travail/i.test(l))) out.push(REMOTE_TXT.remote[i]);
  if (job.contract && prefs.contracts.includes(job.contract)) out.push(CONTRACT_TXT[job.contract]?.[i] || job.contract);
  if (job.remote && prefs.remote !== 'any' && job.remote === prefs.remote && !out.includes(REMOTE_TXT[job.remote][i])) out.push(REMOTE_TXT[job.remote][i]);
  return out.slice(0, 3);
}

/** Card payload = the job + only what the card needs: 2 missions and 1–2 concrete reasons. */
export type Card = DiscoverCard & { missions: string[]; reasons: string[]; seniority: string };

export const short = (t: string, n = 110) => (t.length > n ? `${t.slice(0, n - 1).replace(/[\s,;:–-]+\S*$/, '')}…` : t).replace(/\.$/, '');

function reasonsOf(job: Job, m: Match, prefs: Preferences | undefined, loc: Locale, discovery: boolean): string[] {
  const fr = loc === 'fr';
  const out: string[] = [];
  const because = prefs ? becauseOf(job, prefs, loc) : [];
  if (because.length) out.push(`${fr ? 'Tu cherches' : 'You want'} : ${because.join(' · ')}`);
  const sk = m.breakdown.find((b) => b.key === 'skills');
  if (sk && sk.score > 0 && sk.note && !/peu de recoupement|little documented/i.test(sk.note)) {
    out.push(`${fr ? 'Tu as déjà fait' : 'You have done'} : ${sk.note.split(',').slice(0, 2).map((x) => x.trim().toLowerCase()).join(', ')}`);
  }
  if (discovery) out.unshift(fr ? 'Un pas de côté, proche de ce que tu sais faire' : 'A step sideways, close to what you do');
  if (!out.length) out.push(cardReason(m, loc));
  return out.slice(0, 2);
}

/** A real mission line, not a heading ("🚀 ABOUT US", "Your role:", "WHAT YOU'LL DO"). */
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F]/gu;
export function cleanMission(x: string) {
  const t = x.replace(EMOJI, '').replace(/^[\s•\-*·–—>:]+/, '').trim();
  if (t.length < 25 || t.length > 260) return null;
  if (/:$/.test(t)) return null;
  const letters = t.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (letters && letters === letters.toUpperCase()) return null; // ALL CAPS heading
  if (/^(about|à propos|a propos|who we are|qui sommes|our mission|notre mission|the role|le poste|your role|ton rôle|votre rôle)\b/i.test(t)) return null;
  // Sentences about the company ("We are a team of 180…", "Majority owned by…") are not missions.
  if (/\b(we|we're|our|us|nous|notre|nos|founded|owned|fondée?|employees|salariés|team of|équipe de \d|benefits|avantages|perks)\b/i.test(t)) return null;
  return t;
}

function toCard(job: Job, m: Match, loc: Locale, discovery = false, prefs?: Preferences): Card {
  const missions = analyzeJob(job).missions.map(cleanMission).filter((x): x is string => !!x).slice(0, 2).map((x) => short(x));
  return {
    ...job, descriptionText: job.descriptionText.slice(0, 600), match: m, reason: cardReason(m, loc), discovery,
    because: prefs ? becauseOf(job, prefs, loc) : undefined,
    simplified: channelFor(job).channel !== 'assisted',
    missions, reasons: reasonsOf(job, m, prefs, loc, discovery), seniority: seniorityOf(job.title, job.descriptionText),
  };
}

/* ───────────── Discover (legacy feed, kept for the current UI; the Daily Drop below is the new contract) ───────────── */
jobsRoutes.get('/api/discover', (c) => {
  const u = c.get('user');
  const loc = locOf(u);
  const limit = Math.max(1, Math.min(40, Number(c.req.query('limit') || 10)));
  const p = getPassport(u.id);
  const prefs = getPreferences(u.id);
  const learned = getLearned(u.id);
  const excluded = new Set(prefs.excludedCompanies.map(norm));

  const rows = q.all<any>(
    `${JOB_SELECT}
     WHERE j.status != 'expired' AND (j.owner_user_id IS NULL OR j.owner_user_id = ?)
       AND NOT EXISTS (SELECT 1 FROM job_interactions i WHERE i.user_id = ? AND i.job_id = j.id AND i.action IN ('pass','like','save'))
       AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.user_id = ? AND a.job_id = j.id)
     ORDER BY ${env.demoMode ? 'j.is_demo DESC,' : ''} COALESCE(j.published_at, j.created_at) DESC
     LIMIT 400`,
    [u.id, u.id, u.id],
  );

  const goal = getProfile(u.id).goal;
  const scored: { job: Job; m: Match; rank: number }[] = [];
  for (const r of rows) {
    const job = rowToJob(r);
    if (excluded.has(norm(job.company.name))) continue;
    const m = matchFor(u.id, job, p, prefs, learned, loc);
    if (!m.eligibility.ok) continue;
    // Relevance first, then freshness and goals; learned taste nudges (bounded ±5) but never buries a strong match.
    scored.push({ job, m, rank: rankOf(m, job, goal, learned) });
  }

  // Demo offers first in demo mode so the full flow is reachable, then by rank.
  const demo = scored.filter((s) => s.job.isDemo).sort((a, b) => b.rank - a.rank);
  const real = scored.filter((s) => !s.job.isDemo).sort((a, b) => b.rank - a.rank);

  // Usual families = user's target roles + experience families.
  const usual = new Set([...prefs.roles, ...p.experiences.map((e) => e.title)].map(titleFamily).filter(Boolean) as string[]);
  const isDiscovery = (j: Job) => {
    const f = titleFamily(j.title);
    return usual.size > 0 && (!f || !usual.has(f));
  };
  const main = real.filter((s) => !isDiscovery(s.job));
  const discov = real.filter((s) => isDiscovery(s.job) && s.m.score >= 40);

  const out: Card[] = [];
  const pushed = new Set<string>();
  const add = (s: { job: Job; m: Match; rank: number }, d = false) => {
    if (pushed.has(s.job.id) || out.length >= limit) return;
    pushed.add(s.job.id);
    out.push(toCard(s.job, s.m, loc, d, prefs));
  };
  // Demo mode: the best demo offer leads (so the full flow is reachable), two more are merged by rank.
  const lead = demo[0] && demo[0].m.score >= 55 ? demo[0] : null;
  if (lead) add(lead);
  const pool = [...main, ...demo.filter((d) => d !== lead).slice(0, 2)].sort((a, b) => b.rank - a.rank);
  let mi = 0, di = 0;
  while (out.length < limit && (mi < pool.length || di < discov.length)) {
    if ((out.length + 1) % 5 === 0 && di < discov.length) add(discov[di++], true);
    else if (mi < pool.length) add(pool[mi++]);
    else if (di < discov.length) add(discov[di++], true);
  }
  for (const s of demo.filter((d) => d.m.score >= 55)) add(s);

  const count = (sql: string, params: any[]) => q.get<any>(sql, params)?.n || 0;
  const newToday = count(
    `SELECT COUNT(*) n FROM jobs j WHERE j.status!='expired' AND (j.owner_user_id IS NULL OR j.owner_user_id=?) AND j.created_at > datetime('now','-1 day')
       AND NOT EXISTS (SELECT 1 FROM job_interactions i WHERE i.user_id=? AND i.job_id=j.id)`,
    [u.id, u.id],
  );
  const toReview = count("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='pending_review' AND (snoozed_until IS NULL OR snoozed_until < datetime('now'))", [u.id]);
  const actionRequired = count("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='action_required'", [u.id]);
  const preparing = count("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='preparing'", [u.id]);
  const swipedToday = count("SELECT COUNT(*) n FROM job_interactions WHERE user_id=? AND action IN ('pass','like','save') AND created_at > datetime('now','start of day')", [u.id]);
  const deadlines = q.all<any>(
    `SELECT iv.id, iv.scheduled_at, iv.kind, iv.application_id, c.name AS company, j.title FROM interviews iv
     JOIN applications a ON a.id=iv.application_id JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id
     WHERE iv.user_id=? AND iv.scheduled_at > datetime('now') ORDER BY iv.scheduled_at LIMIT 3`,
    [u.id],
  ).map((d) => ({ id: d.id, at: d.scheduled_at, kind: d.kind, applicationId: d.application_id, company: d.company, title: d.title }));

  const saved = count("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='saved'", [u.id]);
  const applied = count("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status NOT IN ('saved','discovered','closed')", [u.id]);
  const interviews = count("SELECT COUNT(*) n FROM interviews WHERE user_id=?", [u.id]);
  const prefRow = q.get<any>('SELECT updated_at FROM preferences WHERE user_id=?', [u.id]);
  // Gentle reminder only when criteria are missing or haven't been looked at for 60 days.
  const prefsStale = !prefs.roles.length || (prefRow?.updated_at && prefRow.updated_at < new Date(Date.now() - 60 * 864e5).toISOString().replace('T', ' ').slice(0, 19));

  const prof = getProfile(u.id);
  return c.json({
    firstName: prof.firstName || u.name.split(' ')[0] || '',
    prefsStale: !!prefsStale,
    goal,
    learned: describeLearned(learned, loc),
    criteria: [...prefs.roles.slice(0, 2), ...prefs.locations.slice(0, 2)],
    counts: { available: scored.length, newToday, toReview, actionRequired, preparing, swipedToday, saved, applied, interviews },
    deadlines,
    completeness: p.completeness.score,
    cards: out,
  });
});

/* ───────────── Swipes ─────────────
 * like  = "prepare an application for me": queues the preparation ONLY. Nothing is ever sent from a swipe; sending
 *         needs the explicit authorization of the exact dossier (routes/applications.ts).
 * pass  = not for me (optional reason) · save = favourite, decide later (listed in /api/jobs/saved). */
const SwipeBody = z.object({ jobId: z.string().min(1), action: z.enum(['like', 'pass', 'save']), reason: z.enum(['not_interested_role', 'location', 'salary', 'company', 'seniority', 'contract', 'other']).optional() });

jobsRoutes.post('/api/swipe', async (c) => {
  const u = c.get('user');
  const b = SwipeBody.parse(await c.req.json());
  const job = getJob(b.jobId);
  if (!job) return c.json({ error: 'not_found' }, 404);
  const owner = q.get<any>('SELECT owner_user_id FROM jobs WHERE id=?', [job.id])?.owner_user_id;
  if (owner && owner !== u.id) return c.json({ error: 'not_found' }, 404);

  let applicationId: string | undefined;
  let createdApp = false;
  if (b.action === 'like') {
    const r = startApplication(u.id, job.id); // preparation only — never an authorization
    applicationId = r.id;
    createdApp = r.created;
  } else if (b.action === 'save') {
    const existed = !!q.get('SELECT 1 FROM applications WHERE user_id=? AND job_id=?', [u.id, job.id]);
    applicationId = saveForLater(u.id, job.id);
    createdApp = !existed;
  }
  const interactionId = uid('ji_');
  q.run('INSERT INTO job_interactions (id,user_id,job_id,action,reason) VALUES (?,?,?,?,?)', [interactionId, u.id, job.id, b.action, JSON.stringify({ reason: b.reason ?? null, applicationId: applicationId ?? null, createdApp })]);
  const learned = learnFromSwipe(getLearned(u.id), job, b.action);
  saveLearned(u.id, learned);
  const drop = todaysDrop(u.id);
  if (drop) q.run("UPDATE daily_drop_items SET decision=?, decided_at=datetime('now'), interaction_id=? WHERE drop_id=? AND job_id=?", [b.action, interactionId, drop.id, job.id]);
  return c.json({
    ok: true, applicationId: applicationId ?? null, interactionId,
    // What the swipe did, spelled out for the UI: a right swipe queues preparation, it never sends.
    effect: b.action === 'like' ? 'preparation_queued' : b.action === 'save' ? 'saved' : 'dismissed',
    sends: false,
    progress: drop ? dropProgress(drop.id) : null,
  });
});

/** Add a reason to the last pass (optional, non-blocking UI). */
jobsRoutes.post('/api/swipe/reason', async (c) => {
  const u = c.get('user');
  const b = z.object({ jobId: z.string(), reason: SwipeBody.shape.reason.unwrap() }).parse(await c.req.json());
  const last = q.get<any>("SELECT id, reason FROM job_interactions WHERE user_id=? AND job_id=? AND action='pass' ORDER BY created_at DESC, rowid DESC LIMIT 1", [u.id, b.jobId]);
  if (!last) return c.json({ error: 'not_found' }, 404);
  const meta = json<any>(last.reason, {});
  q.run('UPDATE job_interactions SET reason=? WHERE id=?', [{ ...meta, reason: b.reason }, last.id]);
  return c.json({ ok: true });
});

/**
 * Undo the last decision of the current session: the most recent like / pass / save made in the last
 * UNDO_WINDOW_MIN minutes (default 30). Optional body { interactionId } must then be that same last decision.
 * Undoing a like removes the application only while nothing was authorized; otherwise the decision stays.
 */
const UNDO_WINDOW_MIN = Math.max(1, Number(process.env.UNDO_WINDOW_MIN || 30));
jobsRoutes.post('/api/swipe/undo', async (c) => {
  const u = c.get('user');
  const body = await c.req.json().catch(() => ({}));
  const wanted = z.object({ interactionId: z.string().max(60).optional() }).parse(body || {}).interactionId;
  const last = q.get<any>(
    "SELECT * FROM job_interactions WHERE user_id=? AND action IN ('pass','like','save') AND created_at > datetime('now', ?) ORDER BY created_at DESC, rowid DESC LIMIT 1",
    [u.id, `-${UNDO_WINDOW_MIN} minutes`],
  );
  if (!last) return c.json({ error: 'nothing_to_undo' }, 404);
  if (wanted && wanted !== last.id) return c.json({ error: 'not_last_decision' }, 409);
  const job = getJob(last.job_id);
  const meta = json<any>(last.reason, {});
  let undone = true;
  q.tx(() => {
    if (meta.createdApp && meta.applicationId) {
      const app = q.get<any>('SELECT id,status FROM applications WHERE id=? AND user_id=?', [meta.applicationId, u.id]);
      const authorized = q.get('SELECT 1 FROM application_authorizations WHERE application_id=?', [meta.applicationId]);
      if (app && (authorized || !['preparing', 'pending_review', 'saved'].includes(app.status))) undone = false;
      else if (app) {
        cancelTasks({ userId: u.id, applicationId: app.id });
        q.run('DELETE FROM documents WHERE application_id=? AND user_id=?', [app.id, u.id]);
        q.run('DELETE FROM applications WHERE id=?', [app.id]);
      }
    }
    if (!undone) return;
    q.run('DELETE FROM job_interactions WHERE id=?', [last.id]);
    if (job) saveLearned(u.id, learnFromSwipe(getLearned(u.id), job, last.action === 'pass' ? 'like' : 'pass'));
    q.run('UPDATE daily_drop_items SET decision=NULL, decided_at=NULL, interaction_id=NULL WHERE interaction_id=? OR (job_id=? AND drop_id IN (SELECT id FROM daily_drops WHERE user_id=?) AND decision IS NOT NULL AND interaction_id IS NULL)', [last.id, last.job_id, u.id]);
  });
  if (!undone) return c.json({ error: 'already_authorized' }, 409);
  const drop = todaysDrop(u.id);
  if (!job) return c.json({ ok: true, action: last.action, jobId: last.job_id, card: null, progress: drop ? dropProgress(drop.id) : null });
  const m = matchFor(u.id, job, getPassport(u.id), getPreferences(u.id), getLearned(u.id), locOf(u));
  return c.json({ ok: true, action: last.action, jobId: job.id, card: toCard(job, m, locOf(u)), progress: drop ? dropProgress(drop.id) : null });
});

/** Remove a saved (favourite) offer — only while it is still just "saved" (not being prepared). */
jobsRoutes.delete('/api/jobs/:id/save', (c) => {
  const u = c.get('user');
  const app = q.get<any>("SELECT id FROM applications WHERE user_id=? AND job_id=? AND status='saved'", [u.id, c.req.param('id')]);
  if (!app) return c.json({ error: 'not_saved' }, 404);
  q.tx(() => {
    q.run('DELETE FROM applications WHERE id=?', [app.id]);
    q.run("DELETE FROM job_interactions WHERE user_id=? AND job_id=? AND action='save'", [u.id, c.req.param('id')]);
    q.run("UPDATE daily_drop_items SET decision=NULL, decided_at=NULL, interaction_id=NULL WHERE job_id=? AND decision='save' AND drop_id IN (SELECT id FROM daily_drops WHERE user_id=?)", [c.req.param('id'), u.id]);
  });
  return c.json({ ok: true });
});

/* ───────────── Daily Drop: today's curated, stable selection ─────────────
 * Built once per user and local day (Europe/Paris by default), persisted, then stable all day: same offers, same
 * order, same frozen tier/reasons. Excludes offers already swiped or applied to. Hard-incompatible offers are left
 * out, except at most ONE clearly labelled exploration card when the miss is small. */
const DROP_TZ = process.env.DAILY_DROP_TZ || 'Europe/Paris';
const DROP_SIZE = Math.max(3, Math.min(30, Number(process.env.DAILY_DROP_SIZE || 10)));
export const dayKey = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: DROP_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
function todaysDrop(userId: string) {
  return q.get<any>('SELECT * FROM daily_drops WHERE user_id=? AND day=?', [userId, dayKey()]);
}
function dropProgress(dropId: string) {
  const rows = q.all<any>('SELECT i.decision, j.status FROM daily_drop_items i JOIN jobs j ON j.id=i.job_id WHERE i.drop_id=?', [dropId]);
  const seen = rows.filter((r) => r.decision).length;
  const remaining = rows.filter((r) => !r.decision && r.status !== 'expired').length;
  return { total: rows.length, seen, remaining, liked: rows.filter((r) => r.decision === 'like').length, passed: rows.filter((r) => r.decision === 'pass').length, saved: rows.filter((r) => r.decision === 'save').length, done: remaining === 0 };
}

/** Optional LLM semantic re-rank of the shortlist (one call, 8 s budget). Never required: null → local ranking. */
async function aiSemantic(p: Passport, jobs: Job[]): Promise<Map<string, number> | null> {
  if (!ai.available || !jobs.length) return null;
  const profile = [p.profile.headline, p.profile.summary, ...p.experiences.slice(0, 5).map((e) => `${e.title} — ${e.company}: ${(e.description || '').slice(0, 300)}`)].join('\n');
  const list = jobs.map((j) => `[${j.id}] ${j.title} — ${j.company.name}\n${j.descriptionText.slice(0, 700)}`).join('\n\n');
  const call = ai.json<{ scores: Record<string, number> }>({
    system: 'You compare a candidate\'s documented background with job postings and rate, for each posting, how close its day-to-day work is to what the candidate has actually done (0 = unrelated, 1 = same work). This is not a hiring probability. Use only the given texts.',
    prompt: `${wrapUntrusted('candidate_profile', profile, 3000)}\n\n${wrapUntrusted('job_postings', list, 16000)}\n\nReturn {"scores": {"<posting id>": number}} for every posting id.`,
    maxTokens: 1500, effort: 'low',
  });
  const r = await Promise.race([call, new Promise<null>((res) => setTimeout(() => res(null), 8000))]).catch(() => null);
  if (!r?.scores) return null;
  const out = new Map<string, number>();
  for (const [id, v] of Object.entries(r.scores)) if (typeof v === 'number' && v >= 0 && v <= 1) out.set(id, v);
  return out.size ? out : null;
}

const DROP_BUILDING = new Map<string, Promise<any>>();
export async function buildDailyDrop(userId: string, size = DROP_SIZE, loc: Locale = 'fr') {
  const day = dayKey();
  const existing = q.get<any>('SELECT * FROM daily_drops WHERE user_id=? AND day=?', [userId, day]);
  if (existing) return existing;
  const p = getPassport(userId);
  const prefs = getPreferences(userId);
  const learned = getLearned(userId);
  const goal = getProfile(userId).goal;
  const rows = q.all<any>(
    `${JOB_SELECT}
     WHERE j.status != 'expired' AND (j.owner_user_id IS NULL OR j.owner_user_id = ?) AND (j.is_demo = 0 OR ? = 1)
       AND NOT EXISTS (SELECT 1 FROM job_interactions i WHERE i.user_id = ? AND i.job_id = j.id AND i.action IN ('pass','like','save'))
       AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.user_id = ? AND a.job_id = j.id)
       AND NOT EXISTS (SELECT 1 FROM daily_drop_items di JOIN daily_drops d ON d.id = di.drop_id WHERE d.user_id = ? AND di.job_id = j.id AND d.day >= ?)
     ORDER BY COALESCE(j.published_at, j.created_at) DESC
     LIMIT 800`,
    [userId, env.demoMode ? 1 : 0, userId, userId, userId, dayKey(new Date(Date.now() - 2 * 864e5))],
  );
  type S = { job: Job; m: HybridMatch; rank: number };
  const eligible: S[] = [];
  const explore: S[] = [];
  // One transaction for the match cache writes (hundreds of rows).
  q.tx(() => {
    for (const r of rows) {
      const job = rowToJob(r);
      const m = matchFor(userId, job, p, prefs, learned, loc) as HybridMatch;
      const rank = rankOf(m, job, goal, learned);
      if (m.hard?.ok ?? m.eligibility.ok) {
        if (m.score >= 35) eligible.push({ job, m, rank });
      } else if (m.hard && m.hard.blockers.length && m.hard.blockers.every((b) => b.close) && m.score >= STRONG_SCORE - 6) explore.push({ job, m, rank });
    }
  });
  eligible.sort((a, b) => b.rank - a.rank);
  explore.sort((a, b) => b.rank - a.rank);

  // Semantic layer: LLM re-rank of the shortlist when a key is configured; local TF-IDF is already in the score.
  let semantic: 'local' | 'ai' = 'local';
  const shortlist = eligible.slice(0, size * 2);
  const sem = await aiSemantic(p, shortlist.map((s) => s.job));
  if (sem) {
    semantic = 'ai';
    for (const s of shortlist) if (sem.has(s.job.id)) s.rank += (sem.get(s.job.id)! - 0.5) * 12;
    eligible.sort((a, b) => b.rank - a.rank);
  }

  // Selection: best first, at most 2 offers per company, "stretch" (outside usual job family) at most 2 and not on top.
  const picked: { s: S; exploration: boolean }[] = [];
  const perCompany = new Map<string, number>();
  let stretch = 0;
  const room = explore.length ? size - 1 : size;
  for (const s of eligible) {
    if (picked.length >= room) break;
    const co = s.job.company.id;
    if ((perCompany.get(co) || 0) >= 2) continue;
    if (s.m.tier?.key === 'stretch') {
      // A "step sideways" must stay close to what the person does: real skill overlap AND shared vocabulary.
      if (stretch >= 2 || picked.length < 2 || (s.m.signals?.coreMatched ?? 0) < 1 || (s.m.signals?.skills ?? 0) < 0.35 || (s.m.signals?.semantic ?? 0) < 0.45) continue;
      stretch++;
    }
    perCompany.set(co, (perCompany.get(co) || 0) + 1);
    picked.push({ s, exploration: false });
  }
  if (explore[0] && picked.length < size) picked.push({ s: explore[0], exploration: true });

  const id = uid('dd_');
  try {
    q.tx(() => {
      q.run('INSERT INTO daily_drops (id,user_id,day,size,semantic) VALUES (?,?,?,?,?)', [id, userId, day, size, semantic]);
      picked.forEach(({ s, exploration }, i) =>
        q.run('INSERT INTO daily_drop_items (drop_id,job_id,position,tier,exploration,rank,fit) VALUES (?,?,?,?,?,?,?)', [
          id, s.job.id, i, exploration ? 'stretch' : s.m.tier?.key || 'check', exploration ? 1 : 0, Math.round(s.rank * 100) / 100, { fr: publicFit(s.m, 'fr', exploration), en: publicFit(s.m, 'en', exploration) },
        ]),
      );
    });
  } catch (e: any) {
    // Concurrent build for the same day: the other one won, use it.
    const other = q.get<any>('SELECT * FROM daily_drops WHERE user_id=? AND day=?', [userId, day]);
    if (other) return other;
    throw e;
  }
  return q.get<any>('SELECT * FROM daily_drops WHERE id=?', [id]);
}

/** Public card for the Discover UI: provenance + facts + tier/reasons. No percentage, no score. */
function dropCard(job: Job, item: any, loc: Locale) {
  const fit = json<any>(item.fit, {})[loc] || json<any>(item.fit, {}).fr;
  const missions = analyzeJob(job).missions.map(cleanMission).filter((x): x is string => !!x).slice(0, 2).map((x) => short(x));
  const j = job as Job & { sourceName?: string; originalUrl?: string; sourceId?: string; seniority?: string; firstSeenAt?: string };
  return {
    position: item.position,
    decision: item.decision ?? null,
    decidedAt: isoUtc(item.decided_at),
    available: job.status !== 'expired',
    job: {
      id: job.id, title: job.title, company: { id: job.company.id, name: job.company.name, logoUrl: job.company.logoUrl ?? null, domain: job.company.domain ?? null },
      location: job.location, country: job.country ?? null, contract: job.contract ?? null, remote: job.remote ?? null, salary: job.salary ?? null,
      seniority: j.seniority ?? seniorityOf(job.title, job.descriptionText), publishedAt: job.publishedAt ?? null, firstSeenAt: j.firstSeenAt ?? null,
      excerpt: short(job.descriptionText.replace(/\s+/g, ' '), 280), missions, skills: job.skills.slice(0, 8),
      status: job.status, lastCheckedAt: job.lastCheckedAt, applyUrl: job.applyUrl, atsType: job.atsType,
      source: { id: j.sourceId ?? null, name: j.sourceName ?? null, url: j.originalUrl ?? job.applyUrl },
      sources: job.sources.map((s) => ({ id: s.source, name: SOURCE_LABELS[s.source] || s.source, url: s.url, fetchedAt: s.fetchedAt })),
      simplified: channelFor(job).channel !== 'assisted',
    },
    fit,
  };
}

jobsRoutes.get('/api/discover/daily', async (c) => {
  const u = c.get('user');
  const loc = locOf(u);
  const size = Math.max(3, Math.min(30, Number(c.req.query('size') || DROP_SIZE)));
  const key = `${u.id}:${dayKey()}`;
  let drop = todaysDrop(u.id);
  if (!drop) {
    // One build at a time per user (double-mount / two tabs): others await the same promise.
    if (!DROP_BUILDING.has(key)) DROP_BUILDING.set(key, buildDailyDrop(u.id, size, loc).finally(() => DROP_BUILDING.delete(key)));
    drop = await DROP_BUILDING.get(key);
  }
  const items = q.all<any>('SELECT * FROM daily_drop_items WHERE drop_id=? ORDER BY position', [drop.id]);
  const cards = items.map((it) => { const job = getJob(it.job_id); return job ? dropCard(job, it, loc) : null; }).filter(Boolean);
  return c.json({
    day: drop.day, size: drop.size, generatedAt: isoUtc(drop.created_at), semantic: drop.semantic,
    progress: dropProgress(drop.id),
    hardCriteria: hardCriteriaOf(getPassport(u.id), getPreferences(u.id), loc),
    tiers: Object.values(TIERS).map((t) => ({ key: t.key, label: loc === 'fr' ? t.fr : t.en })),
    items: cards,
  });
});

/* ───────────── Watchlist: follow a company / careers site ───────────── */
const WATCH_MAX = Math.max(1, Number(process.env.WATCH_MAX_PER_USER || 25));
const WATCH_NEW_BOARDS_PER_DAY = 10;
function watchView(w: any, userId: string, loc: Locale) {
  const b = q.get<any>('SELECT * FROM scout_boards WHERE id=?', [w.board_id]);
  const active = q.get<any>("SELECT COUNT(*) n FROM jobs WHERE board_id=? AND status!='expired'", [w.board_id])?.n || 0;
  // Offers of this board that pass the user's hard criteria (scored lazily, cached in match_results).
  const p = getPassport(userId), prefs = getPreferences(userId), learned = getLearned(userId);
  let matching = 0;
  for (const r of q.all<any>(`${JOB_SELECT} WHERE j.board_id=? AND j.status!='expired' LIMIT 400`, [w.board_id])) {
    const m = matchFor(userId, rowToJob(r), p, prefs, learned, loc);
    if (m.eligibility.ok) matching++;
  }
  const last = json<any>(b?.last_result, null);
  return {
    id: w.id, input: w.input_url, label: w.label || b?.company_name, createdAt: isoUtc(w.created_at),
    board: b ? { id: b.id, ats: b.ats, source: SOURCE_LABELS[b.ats] || b.ats, token: b.token, company: b.company_name, enabled: !!b.enabled } : null,
    status: !b ? 'removed' : !b.enabled ? 'disabled' : !b.last_run_at ? 'collecting' : b.last_error ? 'error' : 'ok',
    lastRunAt: isoUtc(b?.last_run_at), lastError: b?.last_error ?? null, lastRun: last ? { fetched: last.count, created: last.created, expired: last.expired } : null,
    activeOffers: active, matchingOffers: matching, notified: w.notified_count, lastNotifiedAt: isoUtc(w.last_notified_at),
  };
}

jobsRoutes.get('/api/watch', (c) => {
  const u = c.get('user');
  const rows = q.all<any>('SELECT * FROM watchlist WHERE user_id=? ORDER BY created_at DESC', [u.id]);
  return c.json({ items: rows.map((w) => watchView(w, u.id, locOf(u))), max: WATCH_MAX });
});

jobsRoutes.post('/api/watch', async (c) => {
  const u = c.get('user');
  const b = z.object({ url: z.string().min(2).max(500), label: z.string().max(120).optional() }).parse(await c.req.json());
  if ((q.get<any>('SELECT COUNT(*) n FROM watchlist WHERE user_id=?', [u.id])?.n || 0) >= WATCH_MAX) return c.json({ error: 'watch_limit', max: WATCH_MAX }, 422);
  let det;
  try {
    det = await resolveWatch(b.url);
  } catch (e: any) {
    if (e instanceof WatchError) return c.json({ error: e.code, detail: e.detail ?? null }, 422);
    return c.json({ error: 'unreachable' }, 422);
  }
  let board = q.get<any>('SELECT * FROM scout_boards WHERE user_id IS NULL AND ats=? AND token=?', [det.ats, det.token]);
  let createdBoard = false;
  if (!board) {
    const recent = q.get<any>("SELECT COUNT(*) n FROM watchlist WHERE user_id=? AND created_board=1 AND created_at > datetime('now','-1 day')", [u.id])?.n || 0;
    if (recent >= WATCH_NEW_BOARDS_PER_DAY) return c.json({ error: 'rate_limited' }, 429);
    const id = uid('sb_');
    const company = (b.label?.trim() || (det.evidence === 'slug-probe' || !det.host ? det.input : null) || det.domain || det.token).slice(0, 120);
    q.run("INSERT INTO scout_boards (id,user_id,ats,token,company_name,domain,origin,created_at) VALUES (?,?,?,?,?,?,'watch',datetime('now'))", [id, null, det.ats, det.token, company, det.domain]);
    board = q.get<any>('SELECT * FROM scout_boards WHERE id=?', [id]);
    createdBoard = true;
  }
  const existing = q.get<any>('SELECT * FROM watchlist WHERE user_id=? AND board_id=?', [u.id, board.id]);
  if (existing) return c.json({ ...watchView(existing, u.id, locOf(u)), created: false });
  const wid = uid('wl_');
  q.run('INSERT INTO watchlist (id,user_id,board_id,input_url,label,created_board) VALUES (?,?,?,?,?,?)', [wid, u.id, board.id, det.input, b.label ?? null, createdBoard ? 1 : 0]);
  // Collect now (bounded wait); the platform scheduler keeps it fresh afterwards.
  if (!board.last_run_at && board.enabled) {
    const res = await Promise.race([runBoard(board.id, 'user').catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 25_000))]);
    // The URL named a board that does not exist (404): nothing to watch — undo instead of keeping a dead entry.
    if (res && !res.ok && createdBoard && /\(404\)/.test(res.error || '')) {
      q.run('DELETE FROM watchlist WHERE id=?', [wid]);
      q.run('DELETE FROM scout_boards WHERE id=? AND NOT EXISTS (SELECT 1 FROM jobs WHERE board_id=?)', [board.id, board.id]);
      return c.json({ error: 'board_unreadable', detail: res.error }, 422);
    }
  }
  const w = q.get<any>('SELECT * FROM watchlist WHERE id=?', [wid]);
  return c.json({ ...watchView(w, u.id, locOf(u)), created: true, detected: { ats: det.ats, token: det.token, evidence: det.evidence } }, 201);
});

jobsRoutes.delete('/api/watch/:id', (c) => {
  const u = c.get('user');
  const w = q.get<any>('SELECT * FROM watchlist WHERE id=? AND user_id=?', [c.req.param('id'), u.id]);
  if (!w) return c.json({ error: 'not_found' }, 404);
  q.run('DELETE FROM watchlist WHERE id=?', [w.id]);
  // A board that exists only because of watches stops being collected when nobody watches it any more.
  const others = q.get<any>('SELECT COUNT(*) n FROM watchlist WHERE board_id=?', [w.board_id])?.n || 0;
  if (!others) q.run("UPDATE scout_boards SET enabled=0 WHERE id=? AND origin='watch'", [w.board_id]);
  return c.json({ ok: true });
});

/* ───────────── Saved / refresh / import ───────────── */
jobsRoutes.get('/api/jobs/saved', (c) => {
  const u = c.get('user');
  const loc = locOf(u);
  const p = getPassport(u.id), prefs = getPreferences(u.id), learned = getLearned(u.id);
  const rows = q.all<any>(`${JOB_SELECT} JOIN applications a ON a.job_id=j.id WHERE a.user_id=? AND a.status='saved' ORDER BY a.created_at DESC`, [u.id]);
  return c.json({ items: rows.map((r) => { const job = rowToJob(r); return toCard(job, matchFor(u.id, job, p, prefs, learned, loc), loc, false, prefs); }) });
});

jobsRoutes.post('/api/jobs/refresh', (c) => {
  const u = c.get('user');
  const slot = Math.floor(Date.now() / 600_000);
  const id = enqueue('scout', u.id, {}, { idempotencyKey: `scout:${u.id}:manual:${slot}` });
  return c.json({ ok: true, taskId: id });
});

jobsRoutes.post('/api/jobs/import', async (c) => {
  const u = c.get('user');
  const loc = locOf(u);
  const b = z.object({ url: z.string().max(2000).optional(), text: z.string().max(60000).optional(), company: z.string().max(200).optional(), title: z.string().max(200).optional() }).parse(await c.req.json());
  let posting;
  try {
    if (b.url && !b.text) posting = await importFromUrl(b.url);
    else if (b.text) {
      posting = await importFromText(b.text, b.url, { company: b.company, title: b.title });
      if (!posting) return c.json({ error: 'text_too_short' }, 422);
    } else return c.json({ error: 'invalid' }, 400);
  } catch (e: any) {
    const code = String(e?.message || '');
    if (code === 'invalid_url') return c.json({ error: 'invalid_url' }, 422);
    if (code === 'no_structured_data') return c.json({ error: 'no_structured_data' }, 422);
    return c.json({ error: 'fetch_failed' }, 422);
  }
  // Tidy heuristic extraction from pasted text (first line only, drop "chez X" from titles).
  posting.company.name = (b.company || posting.company.name).split('\n')[0].trim().slice(0, 120);
  posting.title = (b.title || posting.title).split('\n')[0].replace(/\s+(chez|at|@)\s+.+$/i, '').trim().slice(0, 160);
  const official = posting.official && ['greenhouse', 'lever', 'ashby'].includes(posting.source);
  const r = upsertPosting(posting, official ? null : u.id);
  const job = getJob(r.jobId)!;
  q.run("DELETE FROM job_interactions WHERE user_id=? AND job_id=? AND action='pass'", [u.id, job.id]);
  const m = computeMatch(job, getPassport(u.id), getPreferences(u.id), getLearned(u.id), loc);
  q.run("INSERT OR REPLACE INTO match_results (user_id,job_id,score,data,computed_at) VALUES (?,?,?,?,datetime('now'))", [u.id, job.id, m.score, m]);
  const applied = q.get<any>('SELECT id,status FROM applications WHERE user_id=? AND job_id=?', [u.id, job.id]);
  return c.json({ ok: true, created: r.created, merged: !!r.mergedInto, application: applied ?? null, card: toCard(job, m, loc) });
});

jobsRoutes.post('/api/jobs/:id/prepare', (c) => {
  const u = c.get('user');
  const job = getJob(c.req.param('id'));
  if (!job) return c.json({ error: 'not_found' }, 404);
  const r = startApplication(u.id, job.id);
  return c.json({ ok: true, applicationId: r.id });
});

/* ───────────── What Lumo learned (visible + resettable) ───────────── */
jobsRoutes.get('/api/discover/learned', (c) => {
  const u = c.get('user');
  return c.json(describeLearned(getLearned(u.id), locOf(u)));
});
jobsRoutes.post('/api/discover/learned/reset', (c) => {
  const u = c.get('user');
  saveLearned(u.id, {});
  q.run('DELETE FROM match_results WHERE user_id=?', [u.id]);
  return c.json({ ok: true });
});

/* ───────────── Search with advanced filters (on demand) ───────────── */
jobsRoutes.get('/api/jobs/search', (c) => {
  const u = c.get('user');
  const loc = locOf(u);
  const Q = z.object({
    q: z.string().max(120).default(''),
    contract: z.string().max(30).optional(),
    remote: z.enum(['remote', 'hybrid', 'onsite']).optional(),
    location: z.string().max(80).optional(),
    salary: z.enum(['1']).optional(),
    seniority: z.enum(['intern', 'apprentice', 'junior', 'mid', 'senior', 'lead']).optional(),
    source: z.string().max(30).optional(),
    days: z.coerce.number().int().min(1).max(90).optional(),
  }).parse(c.req.query());
  const terms = norm(Q.q).split(' ').filter((w) => w.length > 1).slice(0, 6);
  const where: string[] = ["j.status != 'expired'", '(j.owner_user_id IS NULL OR j.owner_user_id = ?)'];
  const params: any[] = [u.id];
  for (const w of terms) {
    where.push('(lower(j.title) LIKE ? OR lower(c.name) LIKE ? OR lower(j.description) LIKE ?)');
    params.push(`%${w}%`, `%${w}%`, `%${w}%`);
  }
  if (Q.contract) { where.push('j.contract = ?'); params.push(Q.contract); }
  if (Q.remote) { where.push('j.remote = ?'); params.push(Q.remote); }
  if (Q.location) { where.push('lower(j.location) LIKE ?'); params.push(`%${norm(Q.location)}%`); }
  if (Q.salary) where.push('(j.salary_min IS NOT NULL OR j.salary_max IS NOT NULL)');
  if (Q.source) { where.push('EXISTS (SELECT 1 FROM job_sources s WHERE s.job_id=j.id AND s.source=?)'); params.push(Q.source); }
  if (Q.days) { where.push("COALESCE(j.published_at, j.created_at) >= ?"); params.push(new Date(Date.now() - Q.days * 864e5).toISOString().slice(0, 10)); }
  let rows = q.all<any>(`${JOB_SELECT} WHERE ${where.join(' AND ')} ORDER BY COALESCE(j.published_at, j.created_at) DESC LIMIT 400`, params);
  if (Q.seniority) rows = rows.filter((r) => seniorityOf(r.title, r.description || '') === Q.seniority);
  const total = Q.seniority ? rows.length : q.get<any>(`SELECT COUNT(*) n FROM jobs j JOIN companies c ON c.id=j.company_id WHERE ${where.join(' AND ')}`, params)?.n || 0;
  const p = getPassport(u.id), prefs = getPreferences(u.id), learned = getLearned(u.id);
  const decided = new Map(q.all<any>('SELECT job_id, status FROM applications WHERE user_id=?', [u.id]).map((r) => [r.job_id, r.status]));
  // Title hits rank above description-only hits, then compatibility.
  const items = rows
    .map((r) => { const job = rowToJob(r); const m = matchFor(u.id, job, p, prefs, learned, loc); const inTitle = terms.every((w) => norm(`${job.title} ${job.company.name}`).includes(w)); return { job, m, rank: (inTitle ? 100 : 0) + m.score }; })
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 30)
    .map((x) => ({ ...toCard(x.job, x.m, loc, false, prefs), applicationStatus: decided.get(x.job.id) || null }));
  const sources = q.all<any>("SELECT source, COUNT(DISTINCT job_id) n FROM job_sources GROUP BY source ORDER BY n DESC").map((r) => ({ id: r.source, n: r.n }));
  return c.json({ total, items, sources });
});

/* ───────────── Detail ───────────── */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((res) => setTimeout(() => res(null), ms))]);
}

jobsRoutes.get('/api/jobs/:id', async (c) => {
  const u = c.get('user');
  const loc = locOf(u);
  const id = c.req.param('id');
  const row = q.get<any>('SELECT owner_user_id FROM jobs WHERE id=?', [id]);
  if (!row || (row.owner_user_id && row.owner_user_id !== u.id)) return c.json({ error: 'not_found' }, 404);
  const job = getJob(id)!;
  const p = getPassport(u.id);
  const m = computeMatch(job, p, getPreferences(u.id), getLearned(u.id), loc);
  q.run("INSERT OR REPLACE INTO match_results (user_id,job_id,score,data,computed_at) VALUES (?,?,?,?,datetime('now'))", [u.id, job.id, m.score, m]);
  const analysis = analyzeJob(job);
  const co = q.get<any>('SELECT research, research_at FROM companies WHERE id=?', [job.company.id]);
  let research = json<CompanyResearch | null>(co?.research, null);
  if (!research) research = await withTimeout(researchCompany(job, loc).catch(() => null), 10000);
  const application = q.get<any>('SELECT id, status FROM applications WHERE user_id=? AND job_id=?', [u.id, job.id]) ?? null;
  q.run('INSERT INTO job_interactions (id,user_id,job_id,action) VALUES (?,?,?,?)', [uid('ji_'), u.id, job.id, 'view']);
  return c.json({
    job,
    match: m,
    reason: cardReason(m, loc),
    analysis,
    research,
    application,
    // Provenance labels the UI must show.
    provenance: {
      verified: ['job', 'analysis.missions', 'analysis.mustHaves', 'analysis.niceToHaves', 'research.facts', 'sources'],
      interpretation: ['match', 'research.summary', 'analysis.dealBreakers'],
    },
  });
});
