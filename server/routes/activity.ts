import { Hono } from 'hono';
import { z } from 'zod';
import { q, json, audit } from '../db';
import { requireAuth, type AuthEnv } from '../auth';
import { applicationSummary } from '../agents/applications';
import { APP_STATUSES } from '../../shared/status';
import type { Locale } from '../../shared/types';
import { norm } from '../engines/ontology';

export const activityRoutes = new Hono<AuthEnv>();
activityRoutes.use('/api/activity/*', requireAuth);
activityRoutes.use('/api/activity', requireAuth);
activityRoutes.use('/api/agent/*', requireAuth);
activityRoutes.use('/api/tracker', requireAuth);
activityRoutes.use('/api/notifications', requireAuth);
activityRoutes.use('/api/notifications/*', requireAuth);
activityRoutes.use('/api/lumo/*', requireAuth);

const loc = (c: any): Locale => (c.get('user').locale === 'en' ? 'en' : 'fr');

activityRoutes.get('/api/activity', (c) => {
  const u = c.get('user');
  const limit = Math.min(100, Number(c.req.query('limit') || 40));
  const before = c.req.query('before') || null;
  const rows = q.all<any>(
    `SELECT id,kind,title,detail,state,link,created_at FROM activity WHERE user_id=? AND (? IS NULL OR created_at < ?) ORDER BY created_at DESC, rowid DESC LIMIT ?`,
    [u.id, before, before, limit + 1],
  );
  const items = rows.slice(0, limit).map((r) => ({ id: r.id, kind: r.kind, title: r.title, detail: r.detail, state: r.state, link: r.link, createdAt: r.created_at }));
  return c.json({ items, nextBefore: rows.length > limit ? items[items.length - 1].createdAt : null });
});


/**
 * Overview for the Activité header: one plain sentence worth of numbers for the last 7 days,
 * what needs the user, and what's coming. Everything is counted from real events.
 */
activityRoutes.get('/api/activity/overview', (c) => {
  const u = c.get('user');
  const n = (sql: string, params: any[] = []) => q.get<any>(sql, [u.id, ...params])?.n || 0;
  const scouts = q.all<any>("SELECT data FROM activity WHERE user_id=? AND kind='scout' AND created_at > datetime('now','-7 days')", [u.id]);
  let analysed = 0, merged = 0, relevant = 0;
  for (const r of scouts) {
    const d = json<any>(r.data, {});
    analysed += d.analysed || 0;
    merged += d.merged || 0;
    relevant += d.relevant || 0;
  }
  const ev = (statuses: string[]) => n(`SELECT COUNT(DISTINCT e.application_id) n FROM application_events e JOIN applications a ON a.id=e.application_id WHERE a.user_id=? AND e.to_status IN (${statuses.map(() => '?').join(',')}) AND e.created_at > datetime('now','-7 days')`, statuses);
  const paused = !!q.get<any>('SELECT agent_paused FROM candidate_profiles WHERE user_id=?', [u.id])?.agent_paused;
  const lastActivity = q.get<any>('SELECT MAX(created_at) at FROM activity WHERE user_id=?', [u.id])?.at || null;
  const blocked = q.all<any>("SELECT a.id, a.next_step, a.missing, c.name company, j.title FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE a.user_id=? AND a.status='action_required' ORDER BY a.updated_at DESC", [u.id]).map((a) => ({
    id: a.id, company: a.company, title: a.title, action: a.next_step || json<any[]>(a.missing, []).map((m) => m.question).join(' · ') || null, link: `/app/apply/${a.id}`,
  }));
  const upcoming = q.all<any>(
    "SELECT i.id, i.scheduled_at, i.kind, c.name company, j.title FROM interviews i JOIN applications a ON a.id=i.application_id JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE i.user_id=? AND (i.scheduled_at IS NULL OR i.scheduled_at >= datetime('now','-1 day')) ORDER BY COALESCE(i.scheduled_at,'9999') LIMIT 5",
    [u.id],
  ).map((i) => ({ id: i.id, scheduledAt: i.scheduled_at, kind: i.kind, company: i.company, title: i.title }));
  const replies = n("SELECT COUNT(*) n FROM emails WHERE user_id=? AND handled=0");
  const toReview = n("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='pending_review'");
  return c.json({
    paused, lastActivity, voice: lumoVoice(u.id),
    week: { analysed, merged, relevant, prepared: ev(['pending_review']), sent: ev(['sent_confirmed', 'sent_declared']), responses: ev(['interview', 'assessment', 'rejected', 'offer']) },
    blocked, upcoming, replies, toReview,
  });
});

/** How often Lumo talks: 'quiet' (only what matters) or 'chatty' (small comments). Stored with writing prefs. */
function lumoVoice(userId: string): 'quiet' | 'chatty' {
  const r = q.get<any>('SELECT data FROM writing_preferences WHERE user_id=?', [userId]);
  return json<any>(r?.data, {}).lumoVoice === 'chatty' ? 'chatty' : 'quiet';
}
activityRoutes.get('/api/lumo/voice', (c) => c.json({ voice: lumoVoice(c.get('user').id) }));
activityRoutes.put('/api/lumo/voice', async (c) => {
  const u = c.get('user');
  const { voice } = z.object({ voice: z.enum(['quiet', 'chatty']) }).parse(await c.req.json());
  const r = q.get<any>('SELECT data FROM writing_preferences WHERE user_id=?', [u.id]);
  const data = { ...json<any>(r?.data, {}), lumoVoice: voice };
  if (r) q.run("UPDATE writing_preferences SET data=?, updated_at=datetime('now') WHERE user_id=?", [data, u.id]);
  else q.run('INSERT INTO writing_preferences (user_id,data) VALUES (?,?)', [u.id, data]);
  return c.json({ ok: true, voice });
});

const TASK_LABEL: Record<string, { fr: string; en: string }> = {
  scout: { fr: 'Recherche de nouvelles offres', en: 'Looking for new offers' },
  prepare_application: { fr: 'Personnalisation d\'une candidature', en: 'Tailoring an application' },
  apply: { fr: 'Envoi d\'une candidature', en: 'Sending an application' },
  company_research: { fr: 'Recherche sur une entreprise', en: 'Researching a company' },
  refresh_jobs: { fr: 'Vérification des offres', en: 'Checking offers' },
  inbox_analyze: { fr: 'Lecture d\'un email', en: 'Reading an email' },
};

activityRoutes.get('/api/agent/status', (c) => {
  const u = c.get('user');
  const l = loc(c);
  const paused = !!q.get<any>('SELECT agent_paused FROM candidate_profiles WHERE user_id=?', [u.id])?.agent_paused;
  const tasks = q.all<any>("SELECT id,type,status,payload,last_error,result,attempts,updated_at FROM agent_tasks WHERE user_id=? AND status IN ('queued','running') ORDER BY created_at DESC LIMIT 20", [u.id]);
  const withCompany = (payload: any) => {
    const appId = json<any>(payload, {}).applicationId;
    if (!appId) return null;
    return q.get<any>('SELECT a.id, c.name company, j.title FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE a.id=?', [appId]) || null;
  };
  const running = tasks.map((t) => {
    const app = withCompany(t.payload);
    return { id: t.id, type: t.type, state: t.status, label: TASK_LABEL[t.type]?.[l] || t.type, company: app?.company || null, title: app?.title || null, link: app ? `/app/apply/${app.id}` : null, retrying: t.attempts > 1 && t.status === 'queued', updatedAt: t.updated_at };
  });
  // Blocked = applications needing the user (the source of truth for "action required").
  const blocked = q.all<any>("SELECT a.id, a.next_step, a.missing, a.updated_at, c.name company, j.title FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE a.user_id=? AND a.status='action_required' ORDER BY a.updated_at DESC", [u.id]).map((a) => ({
    id: a.id, company: a.company, title: a.title, action: a.next_step || json<any[]>(a.missing, []).map((m) => m.question).join(' · ') || (l === 'fr' ? 'Une information est nécessaire.' : 'Some information is needed.'), link: `/app/apply/${a.id}`, updatedAt: a.updated_at,
  }));
  const done = q.all<any>("SELECT id,title,detail,link,created_at FROM activity WHERE user_id=? AND state='done' ORDER BY created_at DESC LIMIT 6", [u.id]).map((r) => ({ id: r.id, title: r.title, detail: r.detail, link: r.link, createdAt: r.created_at }));
  const upcoming = q.all<any>(
    "SELECT i.id, i.scheduled_at, i.kind, c.name company, j.title FROM interviews i JOIN applications a ON a.id=i.application_id JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE i.user_id=? AND (i.scheduled_at IS NULL OR i.scheduled_at >= datetime('now','-1 day')) ORDER BY COALESCE(i.scheduled_at,'9999') LIMIT 5",
    [u.id],
  ).map((i) => ({ id: i.id, scheduledAt: i.scheduled_at, kind: i.kind, company: i.company, title: i.title }));
  return c.json({ paused, running, blocked, done, upcoming });
});

activityRoutes.post('/api/agent/pause', async (c) => {
  const u = c.get('user');
  const { paused } = z.object({ paused: z.boolean() }).parse(await c.req.json());
  q.run("UPDATE candidate_profiles SET agent_paused=?, updated_at=updated_at WHERE user_id=?", [paused ? 1 : 0, u.id]);
  audit(u.id, paused ? 'agent.paused' : 'agent.resumed', u.id);
  if (!paused) (await import('../agents/queue')).kick();
  return c.json({ ok: true, paused });
});

activityRoutes.get('/api/tracker', (c) => {
  const u = c.get('user');
  const l = loc(c);
  const { status, company, role, from, to } = c.req.query();
  const statuses = status ? status.split(',').filter((s) => (APP_STATUSES as readonly string[]).includes(s)) : [];
  const rows = q.all<any>(
    `SELECT a.*, c.name company, j.title FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE a.user_id=? ${statuses.length ? `AND a.status IN (${statuses.map(() => '?').join(',')})` : ''} AND (? IS NULL OR a.created_at >= ?) AND (? IS NULL OR a.created_at <= ?) ORDER BY a.updated_at DESC`,
    [u.id, ...statuses, from || null, from || null, to ? `${to} 23:59:59` : null, to ? `${to} 23:59:59` : null],
  ).filter((r) => (!company || norm(r.company).includes(norm(company))) && (!role || norm(r.title).includes(norm(role))));
  const items = rows.map((r) => {
    const s = applicationSummary(r, l);
    const events = q.all<any>('SELECT id, from_status, to_status, actor, message, created_at FROM application_events WHERE application_id=? ORDER BY created_at, rowid', [r.id]).map((e) => ({ id: e.id, from: e.from_status, to: e.to_status, actor: e.actor, message: e.message, at: e.created_at }));
    const interview = q.get<any>('SELECT id, scheduled_at FROM interviews WHERE application_id=?', [r.id]);
    return { ...s, job: { ...s.job, descriptionText: '' }, events, interview: interview ? { id: interview.id, scheduledAt: interview.scheduled_at } : null };
  });
  return c.json({ items });
});

activityRoutes.get('/api/notifications', (c) => {
  const u = c.get('user');
  const items = q.all<any>('SELECT id,kind,title,body,link,read_at,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50', [u.id]).map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, read: !!n.read_at, createdAt: n.created_at }));
  return c.json({ items });
});
activityRoutes.post('/api/notifications/read', async (c) => {
  const u = c.get('user');
  const b = z.object({ ids: z.array(z.string()).optional() }).parse(await c.req.json().catch(() => ({})));
  if (b.ids?.length) q.run(`UPDATE notifications SET read_at=datetime('now') WHERE user_id=? AND read_at IS NULL AND id IN (${b.ids.map(() => '?').join(',')})`, [u.id, ...b.ids]);
  else q.run("UPDATE notifications SET read_at=datetime('now') WHERE user_id=? AND read_at IS NULL", [u.id]);
  return c.json({ ok: true });
});

/** Tracker quick status update (user-declared events: interview, rejection, offer…). Deterministic transitions only. */
activityRoutes.use('/api/tracker/*', requireAuth);
activityRoutes.post('/api/tracker/:id/status', async (c) => {
  const u = c.get('user');
  const b = z.object({ status: z.enum(APP_STATUSES), note: z.string().max(500).optional(), scheduledAt: z.string().max(40).optional() }).parse(await c.req.json());
  const app = q.get<any>('SELECT id,status FROM applications WHERE id=? AND user_id=?', [c.req.param('id'), u.id]);
  if (!app) return c.json({ error: 'not_found' }, 404);
  // The agent owns sending states; the user can't declare "confirmed" or "sending" by hand.
  if (['authorized', 'sending', 'sent_confirmed', 'preparing', 'pending_review'].includes(b.status)) return c.json({ error: 'not_user_settable' }, 400);
  const { transition } = await import('../agents/applications');
  const fr = u.locale !== 'en';
  transition(app.id, b.status, 'user', b.note || (fr ? 'Statut mis à jour par toi' : 'Status updated by you'));
  let interviewId: string | null = null;
  if (b.status === 'interview') {
    const { ensureInterview } = await import('../engines/interview');
    interviewId = ensureInterview(app.id, { scheduledAt: b.scheduledAt || null });
  }
  return c.json({ ok: true, interviewId });
});
