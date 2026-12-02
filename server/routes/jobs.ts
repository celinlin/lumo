import { Hono } from 'hono';
import { z } from 'zod';
import { q, uid, json } from '../db';
import { requireAuth, type AuthEnv } from '../auth';
import { env } from '../env';
import { JOB_SELECT, rowToJob, getJob, upsertPosting } from '../engines/jobs';
import { computeMatch, cardReason, learnFromSwipe } from '../engines/matching';
import { getPassport, getPreferences, getLearned, getProfile } from '../engines/passport';
import { titleFamily, norm } from '../engines/ontology';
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

const locOf = (u: { locale: string }): Locale => (u.locale === 'en' ? 'en' : 'fr');

function saveLearned(userId: string, learned: Record<string, number>) {
  q.run("UPDATE preferences SET learned=?, updated_at=datetime('now') WHERE user_id=?", [learned, userId]);
}

/** Cached match (recomputed when older than the passport/preferences would make it stale is out of scope: 12h TTL). */
function matchFor(userId: string, job: Job, p: Passport, prefs: Preferences, learned: Record<string, number>, loc: Locale): Match {
  const cached = q.get<any>("SELECT data FROM match_results WHERE user_id=? AND job_id=? AND computed_at > datetime('now','-12 hours')", [userId, job.id]);
  const m = cached ? json<Match | null>(cached.data, null) : null;
  if (m && m.breakdown) return m;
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

function toCard(job: Job, m: Match, loc: Locale, discovery = false, prefs?: Preferences): DiscoverCard {
  return {
    ...job, descriptionText: job.descriptionText.slice(0, 600), match: m, reason: cardReason(m, loc), discovery,
    because: prefs ? becauseOf(job, prefs, loc) : undefined,
    simplified: channelFor(job).channel !== 'assisted',
  };
}

/* ───────────── Daily Drop ───────────── */
jobsRoutes.get('/api/discover', (c) => {
  const u = c.get('user');
  const loc = locOf(u);
  const limit = Math.max(1, Math.min(40, Number(c.req.query('limit') || 12)));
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

  const scored: { job: Job; m: Match }[] = [];
  for (const r of rows) {
    const job = rowToJob(r);
    if (excluded.has(norm(job.company.name))) continue;
    const m = matchFor(u.id, job, p, prefs, learned, loc);
    if (!m.eligibility.ok) continue;
    scored.push({ job, m });
  }

  // Demo offers first in demo mode so the full flow is reachable, then by compatibility.
  const demo = scored.filter((s) => s.job.isDemo).sort((a, b) => b.m.score - a.m.score);
  const real = scored.filter((s) => !s.job.isDemo).sort((a, b) => b.m.score - a.m.score);

  // Usual families = user's target roles + experience families.
  const usual = new Set([...prefs.roles, ...p.experiences.map((e) => e.title)].map(titleFamily).filter(Boolean) as string[]);
  const isDiscovery = (j: Job) => {
    const f = titleFamily(j.title);
    return usual.size > 0 && (!f || !usual.has(f));
  };
  const main = real.filter((s) => !isDiscovery(s.job));
  const discov = real.filter((s) => isDiscovery(s.job) && s.m.score >= 40);

  const out: DiscoverCard[] = [];
  const pushed = new Set<string>();
  const add = (s: { job: Job; m: Match }, d = false) => {
    if (pushed.has(s.job.id) || out.length >= limit) return;
    pushed.add(s.job.id);
    out.push(toCard(s.job, s.m, loc, d, prefs));
  };
  for (const s of demo.slice(0, Math.min(demo.length, Math.ceil(limit / 2)))) add(s);
  let mi = 0, di = 0;
  while (out.length < limit && (mi < main.length || di < discov.length)) {
    if ((out.length + 1) % 6 === 0 && di < discov.length) add(discov[di++], true);
    else if (mi < main.length) add(main[mi++]);
    else if (di < discov.length) add(discov[di++], true);
  }
  for (const s of demo) add(s);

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
    criteria: [...prefs.roles.slice(0, 2), ...prefs.locations.slice(0, 2)],
    counts: { available: scored.length, newToday, toReview, actionRequired, preparing, swipedToday, saved, applied, interviews },
    deadlines,
    completeness: p.completeness.score,
    cards: out,
  });
});

/* ───────────── Swipes ───────────── */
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
    const r = startApplication(u.id, job.id);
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
  return c.json({ ok: true, applicationId: applicationId ?? null, interactionId });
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

jobsRoutes.post('/api/swipe/undo', (c) => {
  const u = c.get('user');
  const last = q.get<any>("SELECT * FROM job_interactions WHERE user_id=? AND action IN ('pass','like','save') ORDER BY created_at DESC, rowid DESC LIMIT 1", [u.id]);
  if (!last) return c.json({ error: 'nothing_to_undo' }, 404);
  const job = getJob(last.job_id);
  const meta = json<any>(last.reason, {});
  q.tx(() => {
    q.run('DELETE FROM job_interactions WHERE id=?', [last.id]);
    if (job) saveLearned(u.id, learnFromSwipe(getLearned(u.id), job, last.action === 'pass' ? 'like' : 'pass'));
    if (meta.createdApp && meta.applicationId) {
      const app = q.get<any>('SELECT id,status FROM applications WHERE id=? AND user_id=?', [meta.applicationId, u.id]);
      const authorized = q.get('SELECT 1 FROM application_authorizations WHERE application_id=?', [meta.applicationId]);
      if (app && ['preparing', 'pending_review', 'saved'].includes(app.status) && !authorized) {
        cancelTasks({ userId: u.id, applicationId: app.id });
        q.run('DELETE FROM documents WHERE application_id=? AND user_id=?', [app.id, u.id]);
        q.run('DELETE FROM applications WHERE id=?', [app.id]);
      }
    }
  });
  if (!job) return c.json({ ok: true, card: null });
  const m = matchFor(u.id, job, getPassport(u.id), getPreferences(u.id), getLearned(u.id), locOf(u));
  return c.json({ ok: true, action: last.action, card: toCard(job, m, locOf(u)) });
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

/* ───────────── Search (the n°1 student action) ───────────── */
jobsRoutes.get('/api/jobs/search', (c) => {
  const u = c.get('user');
  const loc = locOf(u);
  const Q = z.object({ q: z.string().max(120).default(''), contract: z.string().max(30).optional(), remote: z.enum(['remote', 'hybrid', 'onsite']).optional(), location: z.string().max(80).optional() }).parse(c.req.query());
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
  const total = q.get<any>(`SELECT COUNT(*) n FROM jobs j JOIN companies c ON c.id=j.company_id WHERE ${where.join(' AND ')}`, params)?.n || 0;
  const rows = q.all<any>(`${JOB_SELECT} WHERE ${where.join(' AND ')} ORDER BY COALESCE(j.published_at, j.created_at) DESC LIMIT 200`, params);
  const p = getPassport(u.id), prefs = getPreferences(u.id), learned = getLearned(u.id);
  const decided = new Map(q.all<any>("SELECT job_id, status FROM applications WHERE user_id=?", [u.id]).map((r) => [r.job_id, r.status]));
  // Title hits rank above description-only hits, then compatibility.
  const items = rows
    .map((r) => { const job = rowToJob(r); const m = matchFor(u.id, job, p, prefs, learned, loc); const inTitle = terms.every((w) => norm(`${job.title} ${job.company.name}`).includes(w)); return { card: toCard(job, m, loc, false, prefs), rank: (inTitle ? 100 : 0) + m.score }; })
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 30)
    .map((x) => ({ ...x.card, applicationStatus: decided.get(x.card.id) || null }));
  return c.json({ total, items });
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
