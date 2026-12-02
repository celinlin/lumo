import { Hono } from 'hono';
import { z } from 'zod';
import { q, json } from '../db';
import { requireAuth, type AuthEnv } from '../auth';
import { generatePrep, practiceFeedback } from '../engines/interview';
import { passportCorpus } from '../engines/quality';
import { getPassport } from '../engines/passport';
import { signFileUrl } from '../security/signedUrl';
import { buildIcs } from './inbox';
import type { Locale } from '../../shared/types';

export const interviewsRoutes = new Hono<AuthEnv>();
interviewsRoutes.use('/api/interviews', requireAuth);
interviewsRoutes.use('/api/interviews/*', requireAuth);

const loc = (c: any): Locale => (c.get('user').locale === 'en' ? 'en' : 'fr');

const BASE = `SELECT i.*, a.status app_status, a.job_id, c.name company, c.logo_url, j.title, j.location job_location, j.apply_url FROM interviews i JOIN applications a ON a.id=i.application_id JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id`;

function row(r: any, userId: string) {
  const prep = json<any>(r.prep, null);
  if (prep?.sent) {
    if (prep.sent.cvVersionId) prep.sent.cvUrl = signFileUrl(prep.sent.cvVersionId, userId, 600);
    if (prep.sent.letterVersionId) prep.sent.letterUrl = signFileUrl(prep.sent.letterVersionId, userId, 600);
  }
  return {
    id: r.id, applicationId: r.application_id, applicationStatus: r.app_status, company: r.company, logoUrl: r.logo_url, title: r.title, jobLocation: r.job_location,
    scheduledAt: r.scheduled_at, kind: r.kind, location: r.location, notes: r.notes, prep, practice: json<any[]>(r.practice, []), createdAt: r.created_at,
  };
}

interviewsRoutes.get('/api/interviews', (c) => {
  const u = c.get('user');
  const rows = q.all<any>(`${BASE} WHERE i.user_id=? ORDER BY COALESCE(i.scheduled_at,'9999')`, [u.id]);
  return c.json({ items: rows.map((r) => { const x = row(r, u.id); return { ...x, prep: undefined, practice: undefined, hasPrep: !!x.prep, practiceCount: x.practice.length }; }) });
});

interviewsRoutes.get('/api/interviews/:id', async (c) => {
  const u = c.get('user');
  let r = q.get<any>(`${BASE} WHERE i.id=? AND i.user_id=?`, [c.req.param('id'), u.id]);
  if (!r) return c.json({ error: 'not_found' }, 404);
  if (!r.prep) {
    const prep = await generatePrep(r.application_id, loc(c));
    q.run('UPDATE interviews SET prep=? WHERE id=?', [prep, r.id]);
    r = q.get<any>(`${BASE} WHERE i.id=?`, [r.id]);
  }
  return c.json(row(r, u.id));
});

interviewsRoutes.post('/api/interviews/:id/regenerate', async (c) => {
  const u = c.get('user');
  const r = q.get<any>('SELECT id, application_id FROM interviews WHERE id=? AND user_id=?', [c.req.param('id'), u.id]);
  if (!r) return c.json({ error: 'not_found' }, 404);
  const prep = await generatePrep(r.application_id, loc(c));
  q.run('UPDATE interviews SET prep=? WHERE id=?', [prep, r.id]);
  return c.json(row(q.get<any>(`${BASE} WHERE i.id=?`, [r.id]), u.id));
});

interviewsRoutes.patch('/api/interviews/:id', async (c) => {
  const u = c.get('user');
  const b = z.object({ scheduledAt: z.string().max(40).nullable().optional(), kind: z.string().max(60).nullable().optional(), location: z.string().max(300).nullable().optional(), notes: z.string().max(10000).nullable().optional() }).parse(await c.req.json());
  const r = q.get<any>('SELECT * FROM interviews WHERE id=? AND user_id=?', [c.req.param('id'), u.id]);
  if (!r) return c.json({ error: 'not_found' }, 404);
  q.run('UPDATE interviews SET scheduled_at=?, kind=?, location=?, notes=? WHERE id=?', [
    b.scheduledAt !== undefined ? b.scheduledAt : r.scheduled_at, b.kind !== undefined ? b.kind : r.kind, b.location !== undefined ? b.location : r.location, b.notes !== undefined ? b.notes : r.notes, r.id,
  ]);
  return c.json(row(q.get<any>(`${BASE} WHERE i.id=?`, [r.id]), u.id));
});

interviewsRoutes.post('/api/interviews/:id/practice', async (c) => {
  const u = c.get('user');
  const b = z.object({ question: z.string().min(3).max(500), answer: z.string().min(10).max(8000) }).parse(await c.req.json());
  const r = q.get<any>('SELECT id, practice FROM interviews WHERE id=? AND user_id=?', [c.req.param('id'), u.id]);
  if (!r) return c.json({ error: 'not_found' }, 404);
  const fb = await practiceFeedback(b.question, b.answer, passportCorpus(getPassport(u.id)), loc(c));
  const entry = { question: b.question, answer: b.answer, ...fb };
  const practice = [...json<any[]>(r.practice, []), entry].slice(-30);
  q.run('UPDATE interviews SET practice=? WHERE id=?', [practice, r.id]);
  q.run("INSERT OR IGNORE INTO badges (user_id,badge) VALUES (?, 'rehearsed')", [u.id]);
  return c.json(entry);
});

interviewsRoutes.get('/api/interviews/:id/ics', (c) => {
  const u = c.get('user');
  const r = q.get<any>(`${BASE} WHERE i.id=? AND i.user_id=?`, [c.req.param('id'), u.id]);
  if (!r) return c.json({ error: 'not_found' }, 404);
  if (!r.scheduled_at) return c.json({ error: 'no_date' }, 400);
  const fr = loc(c) === 'fr';
  const ics = buildIcs([{ uid: r.id, start: r.scheduled_at, title: `${fr ? 'Entretien' : 'Interview'} · ${r.company}`, description: r.title, location: r.location || '' }]);
  return c.body(ics, 200, { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="entretien-${r.id}.ics"` });
});
