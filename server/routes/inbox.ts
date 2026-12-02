import { Hono } from 'hono';
import { z } from 'zod';
import { q, uid, json, audit, activity } from '../db';
import { requireAuth, type AuthEnv } from '../auth';
import { env } from '../env';
import { analyzeEmail, draftReply, followUpDraft, type EmailClass } from '../engines/inbox';
import { getProfile } from '../engines/passport';
import { canTransition, type AppStatus } from '../../shared/status';
import type { Locale } from '../../shared/types';

export const inboxRoutes = new Hono<AuthEnv>();
for (const p of ['/api/inbox', '/api/inbox/*', '/api/calendar.ics']) inboxRoutes.use(p, requireAuth);

const loc = (c: any): Locale => (c.get('user').locale === 'en' ? 'en' : 'fr');

inboxRoutes.get('/api/inbox/providers', (c) =>
  c.json({
    providers: [
      { id: 'gmail', label: 'Gmail', enabled: false, requires: env.oauth.google ? 'GOOGLE_CLIENT_ID configuré — scope gmail.readonly à faire valider par Google (vérification OAuth restreinte)' : 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET + scope gmail.readonly (vérification OAuth Google requise)' },
      { id: 'outlook', label: 'Outlook / Microsoft 365', enabled: false, requires: 'Application Microsoft Entra + permission déléguée Mail.Read (Microsoft Graph)' },
      { id: 'forward', label: 'Coller / transférer un email', enabled: true, requires: null },
    ],
  }),
);

function emailRow(r: any) {
  const ex = json<any>(r.extracted, {});
  const app = r.application_id ? q.get<any>('SELECT a.id, a.status, c.name company, j.title FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE a.id=?', [r.application_id]) : null;
  return {
    id: r.id, from: r.sender, subject: r.subject, receivedAt: r.received_at, classification: r.classification as EmailClass, summary: r.summary,
    application: app ? { id: app.id, status: app.status, company: app.company, title: app.title } : null,
    date: ex.date || null, deadline: ex.deadline || null, suggestedStatus: ex.suggestedStatus || null, canApply: ex.suggestedStatus && app ? canTransition(app.status, ex.suggestedStatus) : false,
    flagged: ex.flagged || [], engine: ex.engine || 'local-engine', reply: r.suggested_reply, handled: !!r.handled, handledAction: ex.handledAction || null,
  };
}

inboxRoutes.get('/api/inbox', (c) => {
  const u = c.get('user');
  const rows = q.all<any>('SELECT * FROM emails WHERE user_id=? ORDER BY received_at DESC LIMIT 100', [u.id]);
  return c.json({ items: rows.map(emailRow) });
});

inboxRoutes.post('/api/inbox/analyze', async (c) => {
  const u = c.get('user');
  const { raw } = z.object({ raw: z.string().min(20).max(60000) }).parse(await c.req.json());
  const l = loc(c);
  const a = await analyzeEmail(u.id, raw, l);
  const p = getProfile(u.id);
  const reply = draftReply(a.classification, l, { name: `${p.firstName} ${p.lastName}`.trim(), company: a.link?.company?.replace(/\s*\(d[ée]mo\)/i, ''), dateText: a.date?.text || null });
  const id = uid('em_');
  q.run('INSERT INTO emails (id,user_id,sender,subject,body,classification,summary,application_id,extracted,suggested_reply) VALUES (?,?,?,?,?,?,?,?,?,?)', [
    id, u.id, a.parsed.from, a.parsed.subject, a.parsed.body.slice(0, 20000), a.classification, a.summary, a.link?.id ?? null,
    { date: a.date?.iso ?? null, dateText: a.date?.text ?? null, deadline: a.deadline?.iso ?? null, suggestedStatus: a.suggestedStatus, flagged: a.flagged, engine: a.engine },
    reply,
  ]);
  audit(u.id, 'inbox.email_analyzed', id, { classification: a.classification, linked: a.link?.id ?? null });
  return c.json(emailRow(q.get('SELECT * FROM emails WHERE id=?', [id])));
});

/** Explicit user confirmation required: apply the suggested status (and create the interview space). */
inboxRoutes.post('/api/inbox/:id/apply-suggestion', async (c) => {
  const u = c.get('user');
  const b = z.object({ applicationId: z.string().optional(), status: z.string().optional(), scheduledAt: z.string().nullable().optional() }).parse(await c.req.json().catch(() => ({})));
  const r = q.get<any>('SELECT * FROM emails WHERE id=? AND user_id=?', [c.req.param('id'), u.id]);
  if (!r) return c.json({ error: 'not_found' }, 404);
  const ex = json<any>(r.extracted, {});
  const appId = b.applicationId || r.application_id;
  const status = (b.status || ex.suggestedStatus) as AppStatus | null;
  if (!appId || !status) return c.json({ error: 'nothing_to_apply' }, 400);
  const app = q.get<any>('SELECT id,status FROM applications WHERE id=? AND user_id=?', [appId, u.id]);
  if (!app) return c.json({ error: 'not_found' }, 404);
  const fr = loc(c) === 'fr';
  const { transition } = await import('../agents/applications');
  if (app.status !== status) {
    if (!canTransition(app.status, status)) return c.json({ error: `invalid_transition:${app.status}->${status}` }, 409);
    transition(app.id, status, 'inbox', fr ? `Mis à jour depuis un email (« ${(r.subject || '').slice(0, 80)} »), confirmé par toi` : `Updated from an email ("${(r.subject || '').slice(0, 80)}"), confirmed by you`, { emailId: r.id });
  }
  let interviewId: string | null = null;
  if (status === 'interview') {
    const { ensureInterview } = await import('../engines/interview');
    interviewId = ensureInterview(app.id, { scheduledAt: b.scheduledAt !== undefined ? b.scheduledAt : ex.date || null });
  }
  if (status === 'assessment' && ex.deadline) q.run('UPDATE applications SET next_step=? WHERE id=?', [fr ? `Exercice à rendre avant le ${ex.dateText || ex.deadline}` : `Exercise due by ${ex.dateText || ex.deadline}`, app.id]);
  q.run('UPDATE emails SET handled=1, application_id=?, extracted=? WHERE id=?', [app.id, { ...ex, handledAction: status }, r.id]);
  const company = q.get<any>('SELECT c.name FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE a.id=?', [app.id])?.name;
  activity(u.id, 'inbox', fr ? `Réponse de recruteur détectée · ${company}` : `Recruiter reply detected · ${company}`, { detail: r.subject || '', link: interviewId ? `/app/interviews/${interviewId}` : `/app/apply/${app.id}` });
  audit(u.id, 'inbox.suggestion_applied', r.id, { applicationId: app.id, status });
  return c.json({ ok: true, interviewId });
});

inboxRoutes.post('/api/inbox/:id/dismiss', (c) => {
  const u = c.get('user');
  const r = q.get<any>('SELECT extracted FROM emails WHERE id=? AND user_id=?', [c.req.param('id'), u.id]);
  if (!r) return c.json({ error: 'not_found' }, 404);
  q.run('UPDATE emails SET handled=1, extracted=? WHERE id=?', [{ ...json<any>(r.extracted, {}), handledAction: 'dismissed' }, c.req.param('id')]);
  return c.json({ ok: true });
});

inboxRoutes.delete('/api/inbox/:id', (c) => {
  const u = c.get('user');
  q.run('DELETE FROM emails WHERE id=? AND user_id=?', [c.req.param('id'), u.id]);
  return c.json({ ok: true });
});

inboxRoutes.get('/api/inbox/followups', (c) => {
  const u = c.get('user');
  const l = loc(c);
  const p = getProfile(u.id);
  const rows = q.all<any>(
    "SELECT a.id, a.status, a.submitted_at, a.updated_at, c.name company, j.title, j.apply_url FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE a.user_id=? AND a.status IN ('sent_confirmed','sent_declared','awaiting_response') AND COALESCE(a.submitted_at, a.updated_at) < datetime('now','-10 days') ORDER BY COALESCE(a.submitted_at, a.updated_at)",
    [u.id],
  );
  return c.json({
    items: rows.map((r) => {
      const sentAt = r.submitted_at || r.updated_at;
      const days = Math.floor((Date.now() - new Date(sentAt.replace(' ', 'T') + 'Z').getTime()) / 864e5);
      return { applicationId: r.id, company: r.company, title: r.title, sentAt, days, draft: followUpDraft(l, { name: `${p.firstName} ${p.lastName}`.trim(), company: r.company, title: r.title, sentAt }), subject: l === 'fr' ? `Candidature — ${r.title}` : `Application — ${r.title}` };
    }),
  });
});

/* ───────── Calendar export ───────── */

function icsDate(s: string) {
  // stored as local "YYYY-MM-DDTHH:MM:SS" (floating time) → ICS floating local time
  const d = s.replace(/[-:]/g, '').replace(' ', 'T').slice(0, 15);
  return d.length === 8 ? `${d}T090000` : d;
}
const icsEsc = (s: string) => (s || '').replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');

export function buildIcs(events: { uid: string; start: string; title: string; description?: string; location?: string; minutes?: number }[]) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lumo//Job agent//FR', 'CALSCALE:GREGORIAN'];
  for (const e of events) {
    const start = icsDate(e.start);
    const sd = new Date(`${start.slice(0, 4)}-${start.slice(4, 6)}-${start.slice(6, 8)}T${start.slice(9, 11)}:${start.slice(11, 13)}:00`);
    const ed = new Date(sd.getTime() + (e.minutes ?? 60) * 60000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const end = `${ed.getFullYear()}${pad(ed.getMonth() + 1)}${pad(ed.getDate())}T${pad(ed.getHours())}${pad(ed.getMinutes())}00`;
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@lumo`, `DTSTAMP:${stamp}`, `DTSTART:${start}`, `DTEND:${end}`, `SUMMARY:${icsEsc(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${icsEsc(e.description)}`);
    if (e.location) lines.push(`LOCATION:${icsEsc(e.location)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

inboxRoutes.get('/api/calendar.ics', (c) => {
  const u = c.get('user');
  const fr = loc(c) === 'fr';
  const ivs = q.all<any>("SELECT i.id, i.scheduled_at, i.location, i.kind, c.name company, j.title FROM interviews i JOIN applications a ON a.id=i.application_id JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE i.user_id=? AND i.scheduled_at IS NOT NULL", [u.id]);
  const deadlines = q.all<any>("SELECT e.id, e.extracted, e.subject FROM emails e WHERE e.user_id=? AND e.classification='assessment'", [u.id]).map((e) => ({ ...e, ex: json<any>(e.extracted, {}) })).filter((e) => e.ex.deadline);
  const ics = buildIcs([
    ...ivs.map((i) => ({ uid: i.id, start: i.scheduled_at, title: `${fr ? 'Entretien' : 'Interview'} · ${i.company}`, description: i.title, location: i.location || '' })),
    ...deadlines.map((d) => ({ uid: d.id, start: d.ex.deadline, title: `${fr ? 'Échéance' : 'Deadline'} · ${d.subject || ''}`, minutes: 30 })),
  ]);
  return c.body(ics, 200, { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="lumo.ics"' });
});
