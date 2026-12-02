import { Hono } from 'hono';
import { z } from 'zod';
import crypto from 'node:crypto';
import { q, uid, json, audit, activity } from '../db';
import { requireAuth, type AuthEnv } from '../auth';
import type { Locale, Change } from '../../shared/types';
import { type CvDocument, type CvContent, type CvSettings, resolveCv } from '../../shared/cv';
import {
  transition, logEvent, newVersion, currentContent, authorizeBatch, invalidateIfChanged, applicationSummary, activeAuthorization,
} from '../agents/applications';
import { enqueue, cancelTasks } from '../agents/queue';
import { ensureInterview } from '../engines/interview';
import { getJob } from '../engines/jobs';
import { getPassport, getWriting, saveWriting } from '../engines/passport';
import { passportToCv, masterSettings, targetPages } from '../engines/tailor';
import { learnFromEdit, researchCompany, writeCoverLetter, STANDARD_QUESTIONS } from '../engines/writer';
import { qualityReport } from '../engines/quality';
import { signFileUrl } from '../security/signedUrl';
import { channelFor } from '../agents/apply/connectors';

export const applicationsRoutes = new Hono<AuthEnv>();
applicationsRoutes.use('/api/applications/*', requireAuth);
applicationsRoutes.use('/api/applications', requireAuth);
applicationsRoutes.use('/api/documents/*', requireAuth);

const locOf = (u: { locale: string }): Locale => (u.locale === 'en' ? 'en' : 'fr');

function ownApp(userId: string, id: string) {
  const a = q.get<any>('SELECT * FROM applications WHERE id=? AND user_id=?', [id, userId]);
  if (!a) throw new Error('not_found');
  return a;
}

const SENT = ['sent_confirmed', 'sent_declared', 'awaiting_response', 'interview', 'assessment', 'rejected', 'offer'];

/* ───────── List ───────── */
applicationsRoutes.get('/api/applications', (c) => {
  const u = c.get('user');
  const { status, q: search } = c.req.query();
  let rows = q.all<any>('SELECT * FROM applications WHERE user_id=? ORDER BY updated_at DESC', [u.id]);
  if (status) {
    const set = status.split(',');
    rows = rows.filter((r) => set.includes(r.status));
  }
  let items = rows.map((r) => {
    const cv = r.cv_doc_id ? currentContent<CvDocument>(r.cv_doc_id) : null;
    return {
      ...applicationSummary(r, locOf(u)),
      cvVersion: cv?.version ?? null,
      answersCount: q.get<any>('SELECT COUNT(*) n FROM application_answers WHERE application_id=? AND answer IS NOT NULL', [r.id])?.n || 0,
      hasLetter: !!r.letter_doc_id,
      interviewId: q.get<any>('SELECT id FROM interviews WHERE application_id=?', [r.id])?.id ?? null,
      // Thumbnail of the tailored CV, only where the user is about to decide (keeps the payload small).
      cvPreview: cv && r.status === 'pending_review' ? { content: resolveCv(cv.content), settings: cv.content.settings, original: (cv.content as any).origin || cv.content.base } : null,
      // The validation centre shows the whole dossier at a glance, documents expandable.
      dossier: r.status === 'pending_review' ? reviewPayload(r, cv) : null,
    };
  });
  if (search) {
    const s = search.toLowerCase();
    items = items.filter((i) => `${i.job.company.name} ${i.job.title}`.toLowerCase().includes(s));
  }
  return c.json(items);
});

/** What the user needs to decide on a prepared dossier without opening it: changes, letter, answers. */
function reviewPayload(r: any, cv: { content: CvDocument } | null) {
  const letter = currentContent<{ text: string }>(r.letter_doc_id);
  return {
    changes: (cv?.content.changes || []).filter((x: Change) => x.status !== 'rejected').map((x: Change) => ({ id: x.id, kind: x.kind, section: x.section, before: x.before ?? null, after: x.after ?? null, path: x.path ?? null, reason: x.reason })),
    letterText: letter?.content?.text ?? null,
    answers: q.all<any>('SELECT field_key, question, answer, required, source FROM application_answers WHERE application_id=? ORDER BY rowid', [r.id]).map((a) => ({ key: a.field_key, question: a.question, answer: a.answer, required: !!a.required, source: a.source })),
  };
}

/* ───────── Detail ───────── */
function detail(appId: string, userId: string, loc: Locale) {
  const app = ownApp(userId, appId);
  const summary = applicationSummary(app, loc);
  const cv = currentContent<CvDocument>(app.cv_doc_id);
  const cvMeta = app.cv_doc_id ? q.get<any>('SELECT v.version, v.source, v.note FROM documents d JOIN document_versions v ON v.id=d.current_version_id WHERE d.id=?', [app.cv_doc_id]) : null;
  const letter = currentContent<{ text: string; lang?: string; sources?: string[] }>(app.letter_doc_id);
  const answers = q.all<any>('SELECT field_key, question, answer, source, required FROM application_answers WHERE application_id=? ORDER BY rowid', [appId]).map((a) => ({ key: a.field_key, question: a.question, answer: a.answer, source: a.source, required: !!a.required }));
  const events = q.all<any>('SELECT id, from_status, to_status, actor, message, data, created_at FROM application_events WHERE application_id=? ORDER BY created_at ASC, rowid ASC', [appId]).map((e) => ({ ...e, data: json(e.data, null) }));
  const auths = q.all<any>('SELECT id, dossier_hash, manifest, authorized_at, revoked_at, consumed_at, submit_started_at, batch_id FROM application_authorizations WHERE application_id=? ORDER BY authorized_at DESC, rowid DESC', [appId]).map((a) => ({ ...a, manifest: json(a.manifest, null) }));
  // The last version the user authorized (kept even when an edit revoked it), to show what changed since.
  const lastSnap = q.get<any>('SELECT snapshot, authorized_at, revoked_at FROM application_authorizations WHERE application_id=? AND snapshot IS NOT NULL ORDER BY authorized_at DESC, rowid DESC LIMIT 1', [appId]);
  const snap = json<any>(lastSnap?.snapshot, null);
  const sub = q.get<any>('SELECT * FROM submissions WHERE application_id=?', [appId]);
  let submission: any = null;
  if (sub) {
    const manifest = json<any>(sub.payload_manifest, {});
    const proof = json<any>(sub.proof, {});
    submission = {
      at: sub.created_at, connector: sub.connector, destination: sub.destination, manifest, reference: proof.reference || null, detail: proof.detail || null,
      cvUrl: manifest.cv?.versionId ? signFileUrl(manifest.cv.versionId, userId, 600) : null,
      letterUrl: manifest.letter?.versionId ? signFileUrl(manifest.letter.versionId, userId, 600) : null,
      proofUrl: proof.screenshotVersionId ? signFileUrl(proof.screenshotVersionId, userId, 600) : null,
    };
  }
  const job = summary.job;
  const ch = channelFor(job);
  return {
    ...summary,
    cv: cv ? { docId: app.cv_doc_id, versionId: cv.versionId, version: cv.version, source: cv.source, note: cvMeta?.note || null, document: cv.content, resolved: resolveCv(cv.content), original: (cv.content as any).origin || cv.content.base, userEdited: !!(cv.content as any).userEdited } : null,
    letter: letter ? { docId: app.letter_doc_id, versionId: letter.versionId, version: letter.version, engine: letter.source, text: letter.content?.text || '', sources: letter.content?.sources || [] } : null,
    answers,
    research: json(app.research, null),
    events,
    authorization: {
      active: auths.find((a) => !a.revoked_at && !a.consumed_at) || null, history: auths,
      lastAuthorized: snap ? { at: lastSnap.authorized_at, revoked: !!lastSnap.revoked_at, hash: snap.hash, letterText: snap.letter?.text ?? null, answers: snap.answers, cv: snap.cv?.document ? resolveCv(snap.cv.document) : null } : null,
    },
    submission,
    channelReason: ch.reason,
    officialUrl: job.applyUrl,
  };
}

applicationsRoutes.get('/api/applications/:id', (c) => {
  const u = c.get('user');
  return c.json(detail(c.req.param('id'), u.id, locOf(u)));
});

/* ───────── helpers ───────── */
function editable(app: any) {
  if (['sending', ...SENT, 'closed'].includes(app.status)) throw new Error(`invalid_transition:${app.status}->edit`);
}

function recomputeQuality(appId: string, userId: string, loc: Locale) {
  const app = q.get<any>('SELECT * FROM applications WHERE id=?', [appId]);
  const cv = currentContent<CvDocument>(app.cv_doc_id);
  if (!cv) return;
  const letter = currentContent<{ text: string }>(app.letter_doc_id);
  const answers = q.all<any>('SELECT field_key, question, answer, required FROM application_answers WHERE application_id=?', [appId]).map((a) => ({ key: a.field_key, question: a.question, answer: a.answer, required: !!a.required }));
  const w = getWriting(userId);
  const job = getJob(app.job_id)!;
  const letterRequired = w.coverLetter === 'always' || (w.coverLetter === 'when_required' && /(lettre de motivation|cover letter|motivation letter)/i.test(job.descriptionText));
  const p = getPassport(userId);
  const research = json<any>(app.research, null);
  const quality = qualityReport({ cv: resolveCv(cv.content), settings: cv.content.settings, letter: letter?.content?.text ?? null, letterRequired, answers, p, loc, cvLengthPref: targetPages(p, w), jobTerms: research?.vocabulary || [] });
  const prevGuard = json<any>(app.quality, null)?.checks?.find((x: any) => x.key === 'guard');
  if (prevGuard) quality.checks.push(prevGuard);
  // Keep custom-question gaps from the apply agent until they're answered.
  const prevMissing = json<any[]>(app.missing, []);
  const custom = prevMissing.filter((m) => String(m.key).startsWith('custom:') && !answers.find((a) => a.key === m.key && a.answer));
  const missing = [...answers.filter((a) => a.required && !a.answer).map((a) => ({ key: a.key, question: a.question })), ...custom];
  const changes = (cv.content.changes || []).filter((x: Change) => x.status !== 'rejected').length;
  q.run("UPDATE applications SET quality=?, missing=?, changes=?, updated_at=datetime('now') WHERE id=?", [quality, missing, changes, appId]);
}

function learn(userId: string, before: string, after: string) {
  if (!before || before === after) return;
  const { removedCliches, removedPhrases } = learnFromEdit(before, after);
  const learned = [...removedCliches, ...removedPhrases];
  if (!learned.length) return;
  const w = getWriting(userId);
  let rules = [...w.rules];
  for (const cl of learned) if (!rules.some((r) => r.kind === 'avoid' && r.text.toLowerCase() === cl.toLowerCase())) rules.push({ id: uid('wr_'), kind: 'avoid', text: cl, createdAt: new Date().toISOString() });
  // Writing memory stays small and reviewable in Profil → Réglages (newest 40 rules).
  rules = rules.slice(-40);
  saveWriting(userId, { rules });
}

/**
 * A direct edit replaces the base with what the user sees (accepted changes folded in). We keep the original
 * master snapshot (`origin`) so the before/after comparison survives edits, and the folded changes (`folded`)
 * so the plain-language summary still says what Lumo changed.
 */
function foldEdit(doc: CvDocument & { origin?: CvContent; folded?: Change[]; userEdited?: boolean }, next: CvContent) {
  if (!doc.origin) doc.origin = doc.base;
  doc.folded = [...(doc.folded || []), ...(doc.changes || []).filter((x) => x.status !== 'rejected')];
  doc.base = next;
  doc.changes = []; // non-rejected changes are folded into the edited base; rejected ones are discarded
  doc.userEdited = true;
}

/* ───────── CV changes ───────── */
applicationsRoutes.post('/api/applications/:id/changes', async (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  editable(app);
  const b = z.object({ changeId: z.string(), status: z.enum(['accepted', 'rejected', 'pending']) }).parse(await c.req.json());
  const cv = currentContent<CvDocument>(app.cv_doc_id);
  if (!cv) return c.json({ error: 'no_cv' }, 400);
  const doc = cv.content;
  const ch = doc.changes.find((x) => x.id === b.changeId);
  if (!ch) return c.json({ error: 'not_found' }, 404);
  ch.status = b.status;
  newVersion(app.cv_doc_id, doc, 'user', `change ${b.status}`);
  recomputeQuality(app.id, u.id, locOf(u));
  const revoked = invalidateIfChanged(app.id, u.id);
  return c.json({ ok: true, revoked, ...detail(app.id, u.id, locOf(u)) });
});

applicationsRoutes.post('/api/applications/:id/changes/bulk', async (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  editable(app);
  const b = z.object({ status: z.enum(['accepted', 'rejected', 'pending']) }).parse(await c.req.json());
  const cv = currentContent<CvDocument>(app.cv_doc_id);
  if (!cv) return c.json({ error: 'no_cv' }, 400);
  const doc = cv.content;
  doc.changes.forEach((x) => (x.status = b.status));
  newVersion(app.cv_doc_id, doc, 'user', `all changes ${b.status}`);
  recomputeQuality(app.id, u.id, locOf(u));
  const revoked = invalidateIfChanged(app.id, u.id);
  return c.json({ ok: true, revoked, ...detail(app.id, u.id, locOf(u)) });
});

/* ───────── CV direct edits ───────── */
const ContentSchema = z.any();
applicationsRoutes.put('/api/applications/:id/cv', async (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  editable(app);
  const b = z.object({ content: ContentSchema.optional(), settings: z.any().optional() }).parse(await c.req.json());
  const cv = currentContent<CvDocument>(app.cv_doc_id);
  if (!cv) return c.json({ error: 'no_cv' }, 400);
  const doc = cv.content;
  if (b.content) {
    // Direct edits are applied on the resolved document: accepted changes are folded into the new base.
    const before = resolveCv(doc);
    const next = b.content as CvContent;
    const txt = (x: CvContent) => [x.summary, ...x.experiences.flatMap((e) => e.bullets)].join('\n');
    learn(u.id, txt(before), txt(next));
    foldEdit(doc, next);
  }
  if (b.settings) doc.settings = { ...doc.settings, ...(b.settings as Partial<CvSettings>) };
  const vid = newVersion(app.cv_doc_id, doc, 'user', b.content ? 'manual edit' : 'layout');
  recomputeQuality(app.id, u.id, locOf(u));
  const revoked = invalidateIfChanged(app.id, u.id);
  return c.json({ ok: true, versionId: vid, revoked });
});

/* ───────── Letter ───────── */
applicationsRoutes.put('/api/applications/:id/letter', async (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  editable(app);
  const b = z.object({ text: z.string().max(12000) }).parse(await c.req.json());
  let docId = app.letter_doc_id;
  const prev = currentContent<{ text: string; lang?: string; sources?: string[] }>(docId);
  if (!docId) {
    const job = getJob(app.job_id)!;
    docId = uid('dc_');
    q.run('INSERT INTO documents (id,user_id,kind,title,application_id) VALUES (?,?,?,?,?)', [docId, u.id, 'cover_letter', `Lettre — ${job.company.name}`, app.id]);
    q.run('UPDATE applications SET letter_doc_id=? WHERE id=?', [docId, app.id]);
  }
  learn(u.id, prev?.content?.text || '', b.text);
  const vid = newVersion(docId, { ...(prev?.content || {}), text: b.text }, 'user', 'manual edit');
  recomputeQuality(app.id, u.id, locOf(u));
  const revoked = invalidateIfChanged(app.id, u.id);
  return c.json({ ok: true, versionId: vid, revoked });
});

applicationsRoutes.post('/api/applications/:id/letter/generate', async (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  editable(app);
  const loc = locOf(u);
  const job = getJob(app.job_id)!;
  const research = json<any>(app.research, null) || (await researchCompany(job, loc));
  const letter = await writeCoverLetter(getPassport(u.id), job, research, getWriting(u.id), loc);
  let docId = app.letter_doc_id;
  if (!docId) {
    docId = uid('dc_');
    q.run('INSERT INTO documents (id,user_id,kind,title,application_id) VALUES (?,?,?,?,?)', [docId, u.id, 'cover_letter', `Lettre — ${job.company.name}`, app.id]);
    q.run('UPDATE applications SET letter_doc_id=? WHERE id=?', [docId, app.id]);
  }
  newVersion(docId, { text: letter.text, lang: loc, sources: letter.sources }, letter.engine);
  recomputeQuality(app.id, u.id, loc);
  const revoked = invalidateIfChanged(app.id, u.id);
  return c.json({ ok: true, revoked, ...detail(app.id, u.id, loc) });
});

applicationsRoutes.delete('/api/applications/:id/letter', (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  editable(app);
  if (app.letter_doc_id) {
    q.run('UPDATE applications SET letter_doc_id=NULL WHERE id=?', [app.id]);
    q.run('DELETE FROM documents WHERE id=?', [app.letter_doc_id]);
  }
  recomputeQuality(app.id, u.id, locOf(u));
  const revoked = invalidateIfChanged(app.id, u.id);
  return c.json({ ok: true, revoked });
});

/* ───────── Answers ───────── */
applicationsRoutes.put('/api/applications/:id/answers', async (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  if (['sending', ...SENT, 'closed'].includes(app.status)) throw new Error(`invalid_transition:${app.status}->edit`);
  const b = z.object({ answers: z.array(z.object({ key: z.string(), answer: z.string().max(6000).nullable(), question: z.string().optional(), remember: z.boolean().optional() })) }).parse(await c.req.json());
  for (const a of b.answers) {
    const ex = q.get<any>('SELECT id, question FROM application_answers WHERE application_id=? AND field_key=?', [app.id, a.key]);
    const answer = a.answer?.trim() || null;
    if (ex) q.run("UPDATE application_answers SET answer=?, source='user' WHERE id=?", [answer, ex.id]);
    else {
      // Custom question reported by the apply agent (e.g. "custom:xxx") — becomes a required answer of the dossier.
      const miss = json<any[]>(app.missing, []).find((m) => m.key === a.key);
      q.run('INSERT INTO application_answers (id,application_id,field_key,question,answer,source,required) VALUES (?,?,?,?,?,?,?)', [uid('aa_'), app.id, a.key, a.question || miss?.question || a.key, answer, 'user', 1]);
    }
    if (a.remember && answer) {
      const question = ex?.question || a.question || STANDARD_QUESTIONS.find((s) => s.key === a.key)?.[locOf(u)] || a.key;
      q.run(
        `INSERT INTO ats_answers (id,user_id,question_key,question,answer,validated) VALUES (?,?,?,?,?,1)
         ON CONFLICT(user_id,question_key) DO UPDATE SET answer=excluded.answer, question=excluded.question, validated=1, updated_at=datetime('now')`,
        [uid('qa_'), u.id, a.key, question, answer],
      );
    }
  }
  recomputeQuality(app.id, u.id, locOf(u));
  const revoked = invalidateIfChanged(app.id, u.id);
  return c.json({ ok: true, revoked, ...detail(app.id, u.id, locOf(u)) });
});

/* ───────── Lifecycle ───────── */
applicationsRoutes.post('/api/applications/:id/regenerate', (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  if (!['pending_review', 'action_required', 'authorized'].includes(app.status)) return c.json({ error: `bad_status:${app.status}` }, 409);
  const auth = activeAuthorization(app.id);
  if (auth) q.run("UPDATE application_authorizations SET revoked_at=datetime('now') WHERE id=?", [auth.id]);
  cancelTasks({ userId: u.id, type: 'apply', applicationId: app.id });
  if (app.status === 'authorized') transition(app.id, 'pending_review', 'user', locOf(u) === 'fr' ? 'Autorisation retirée pour régénérer' : 'Authorization withdrawn to regenerate');
  transition(app.id, 'preparing', 'user', locOf(u) === 'fr' ? 'Nouvelle personnalisation demandée' : 'New tailoring requested');
  enqueue('prepare_application', u.id, { applicationId: app.id }, { idempotencyKey: `prep:${app.id}:${Date.now()}` });
  return c.json({ ok: true });
});

/**
 * Batch authorization. Each item is bound to the dossier hash the user was shown; `checked` defaults to false
 * server-side, so an item that is not explicitly ticked is never authorized. An empty list authorizes nothing.
 */
applicationsRoutes.post('/api/applications/authorize', async (c) => {
  const u = c.get('user');
  const b = z.object({
    items: z.array(z.object({ id: z.string(), hash: z.string().regex(/^[a-f0-9]{64}$/).nullable().optional(), checked: z.boolean().optional().default(false) })).max(50).default([]),
  }).parse(await c.req.json());
  const r = authorizeBatch(u.id, b.items, c.req.header('user-agent') || '', locOf(u));
  return c.json(r);
});

applicationsRoutes.post('/api/applications/:id/revoke', (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  const auth = activeAuthorization(app.id);
  if (!auth) return c.json({ error: 'no_authorization' }, 409);
  if (app.status === 'sending') return c.json({ error: 'already_sending' }, 409);
  q.run("UPDATE application_authorizations SET revoked_at=datetime('now') WHERE id=?", [auth.id]);
  cancelTasks({ userId: u.id, type: 'apply', applicationId: app.id });
  const fr = locOf(u) === 'fr';
  if (app.status === 'authorized' || app.status === 'action_required') transition(app.id, 'pending_review', 'user', fr ? 'Autorisation révoquée par toi' : 'Authorization revoked by you');
  audit(u.id, 'authorization.revoked', app.id);
  return c.json({ ok: true });
});

applicationsRoutes.post('/api/applications/:id/snooze', async (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  const b = z.object({ days: z.number().int().min(0).max(60) }).parse(await c.req.json());
  q.run("UPDATE applications SET snoozed_until=CASE WHEN ?=0 THEN NULL ELSE datetime('now', ?) END WHERE id=?", [b.days, `+${b.days} days`, app.id]);
  logEvent(app.id, 'user', b.days ? (locOf(u) === 'fr' ? `Reportée de ${b.days} jour${b.days > 1 ? 's' : ''}` : `Snoozed for ${b.days} day${b.days > 1 ? 's' : ''}`) : locOf(u) === 'fr' ? 'Report annulé' : 'Snooze cleared');
  return c.json({ ok: true });
});

applicationsRoutes.delete('/api/applications/:id', (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  if (app.status === 'sending') return c.json({ error: 'already_sending' }, 409);
  const everSent = q.get('SELECT 1 FROM submissions WHERE application_id=?', [app.id]) || SENT.includes(app.status);
  cancelTasks({ userId: u.id, applicationId: app.id });
  if (everSent) {
    if (app.status !== 'closed') transition(app.id, 'closed', 'user', locOf(u) === 'fr' ? 'Suivi clôturé' : 'Tracking closed');
    return c.json({ ok: true, closed: true });
  }
  q.tx(() => {
    q.run("DELETE FROM documents WHERE application_id=? AND kind IN ('cv_tailored','cover_letter')", [app.id]);
    q.run('DELETE FROM applications WHERE id=?', [app.id]);
  });
  audit(u.id, 'application.deleted', app.id);
  return c.json({ ok: true, deleted: true });
});

applicationsRoutes.post('/api/applications/:id/declare-sent', (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  const job = getJob(app.job_id)!;
  // Assisted channel, or a blocked automated attempt (CAPTCHA, login…) the user finished on the official site.
  if (channelFor(job).channel !== 'assisted' && app.status !== 'action_required') return c.json({ error: 'not_assisted' }, 409);
  if (!['pending_review', 'action_required'].includes(app.status)) return c.json({ error: `bad_status:${app.status}` }, 409);
  const fr = locOf(u) === 'fr';
  const auth = activeAuthorization(app.id);
  if (auth) q.run("UPDATE application_authorizations SET consumed_at=datetime('now') WHERE id=?", [auth.id]);
  q.run("UPDATE applications SET submitted_at=datetime('now'), next_step=? WHERE id=?", [fr ? 'En attente de réponse (envoi déclaré par toi)' : 'Waiting for a reply (sent by you)', app.id]);
  transition(app.id, 'sent_declared', 'user', fr ? 'Envoyée par toi depuis le site officiel (non confirmée par le site)' : 'Sent by you on the official site (not confirmed by the site)');
  activity(u.id, 'apply', fr ? `Envoi déclaré · ${job.company.name}` : `Marked as sent · ${job.company.name}`, { detail: job.title, link: `/app/apply/${app.id}` });
  audit(u.id, 'application.declared_sent', app.id);
  q.run("INSERT OR IGNORE INTO badges (user_id,badge) VALUES (?, 'first_sent')", [u.id]);
  return c.json({ ok: true });
});

applicationsRoutes.post('/api/applications/:id/retry', async (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  const fr = locOf(u) === 'fr';
  if (app.status !== 'action_required') return c.json({ error: `bad_status:${app.status}` }, 409);
  const missing = json<any[]>(app.missing, []);
  if (missing.some((m) => m.key === 'passport')) {
    const p = getPassport(u.id);
    if (!p.experiences.length && !p.profile.summary) return c.json({ ok: false, reason: fr ? 'Ton Career Passport est encore vide.' : 'Your Career Passport is still empty.' });
    q.run("UPDATE applications SET missing='[]' WHERE id=?", [app.id]);
    transition(app.id, 'preparing', 'user', fr ? 'Relance de la préparation' : 'Preparation restarted');
    enqueue('prepare_application', u.id, { applicationId: app.id }, { idempotencyKey: `prep:${app.id}:${Date.now()}` });
    return c.json({ ok: true, next: 'preparing' });
  }
  if (missing.length) return c.json({ ok: false, reason: fr ? 'Il reste des informations à compléter.' : 'Some information is still missing.', missing });
  const job = getJob(app.job_id)!;
  if (channelFor(job).channel === 'assisted') return c.json({ ok: false, reason: channelFor(job).reason });
  // A previous attempt clicked "submit" without a readable answer: the site may have the application already.
  // Going back to review is only allowed once the user says they checked and nothing arrived.
  const started = q.get<any>('SELECT submit_started_at FROM application_authorizations WHERE application_id=? AND submit_started_at IS NOT NULL ORDER BY submit_started_at DESC LIMIT 1', [app.id]);
  const body = await c.req.json().catch(() => ({}));
  if (started && body?.confirmNotReceived !== true) return c.json({ ok: false, needsConfirm: true, reason: fr ? 'Une tentative d\'envoi a déjà eu lieu. Vérifie tes emails : si tu n\'as reçu aucune confirmation, confirme et je te redemanderai ton accord.' : 'A sending attempt already happened. Check your emails: if you got no confirmation, confirm and I will ask for your approval again.' });
  if (started) logEvent(app.id, 'user', fr ? 'Tu as vérifié : aucune confirmation reçue pour la tentative précédente.' : 'You checked: no confirmation received for the previous attempt.');
  // Back to review: a new explicit authorization is needed for the new attempt.
  const auth = activeAuthorization(app.id);
  if (auth) q.run("UPDATE application_authorizations SET revoked_at=datetime('now') WHERE id=?", [auth.id]);
  recomputeQuality(app.id, u.id, locOf(u));
  transition(app.id, 'pending_review', 'user', fr ? 'Prête pour une nouvelle autorisation' : 'Ready for a new authorization');
  q.run('UPDATE applications SET next_step=NULL WHERE id=?', [app.id]);
  return c.json({ ok: true, next: 'pending_review' });
});

applicationsRoutes.post('/api/applications/:id/status', async (c) => {
  const u = c.get('user');
  const app = ownApp(u.id, c.req.param('id'));
  const b = z.object({ to: z.enum(['awaiting_response', 'interview', 'assessment', 'rejected', 'offer', 'closed']), note: z.string().max(500).optional() }).parse(await c.req.json());
  const fr = locOf(u) === 'fr';
  const labels: Record<string, [string, string]> = {
    awaiting_response: ['En attente de réponse', 'Waiting for a reply'], interview: ['Entretien obtenu', 'Interview scheduled'], assessment: ['Test de recrutement', 'Assessment'],
    rejected: ['Refus reçu', 'Rejection received'], offer: ['Offre reçue', 'Offer received'], closed: ['Processus terminé', 'Process closed'],
  };
  transition(app.id, b.to, 'user', `${labels[b.to][fr ? 0 : 1]}${b.note ? ` — ${b.note}` : ''}`);
  let interviewId: string | null = null;
  if (b.to === 'interview') {
    interviewId = ensureInterview(app.id);
    q.run("INSERT OR IGNORE INTO badges (user_id,badge) VALUES (?, 'first_interview')", [u.id]);
  }
  if (b.to === 'offer') q.run("INSERT OR IGNORE INTO badges (user_id,badge) VALUES (?, 'offer')", [u.id]);
  return c.json({ ok: true, interviewId });
});

/* ───────── Documents: master CV + versions ───────── */
function masterDoc(userId: string, loc: Locale) {
  let d = q.get<any>("SELECT * FROM documents WHERE user_id=? AND kind='cv_master' ORDER BY created_at LIMIT 1", [userId]);
  const p = getPassport(userId);
  const fromPassport = passportToCv(p);
  const fp = crypto.createHash('sha1').update(JSON.stringify(fromPassport)).digest('hex');
  if (!d) {
    const id = uid('dc_');
    q.run('INSERT INTO documents (id,user_id,kind,title) VALUES (?,?,?,?)', [id, userId, 'cv_master', loc === 'fr' ? 'CV maître' : 'Master CV']);
    newVersion(id, { settings: masterSettings(getWriting(userId), loc), base: fromPassport, changes: [], passportFp: fp }, 'passport', 'Créé depuis le Career Passport');
    d = q.get<any>('SELECT * FROM documents WHERE id=?', [id]);
  } else {
    const cur = currentContent<any>(d.id);
    if (cur && cur.content.passportFp !== fp && cur.content.lastPassportFp !== fp) {
      // Passport changed since last sync → append a version rebuilt from the passport, keeping layout settings.
      newVersion(d.id, { settings: cur.content.settings, base: fromPassport, changes: [], passportFp: fp }, 'passport', 'Synchronisé avec le Career Passport');
    }
  }
  return d.id as string;
}

function docPayload(docId: string, userId: string) {
  const d = q.get<any>('SELECT * FROM documents WHERE id=? AND user_id=?', [docId, userId]);
  if (!d) throw new Error('not_found');
  const cur = currentContent<any>(docId);
  const app = d.application_id ? q.get<any>('SELECT id, status, job_id FROM applications WHERE id=?', [d.application_id]) : null;
  const job = app ? getJob(app.job_id) : null;
  return {
    id: d.id, kind: d.kind, title: d.title, applicationId: d.application_id, applicationStatus: app?.status ?? null,
    job: job ? { title: job.title, company: job.company.name } : null,
    versionId: cur?.versionId ?? null, version: cur?.version ?? 0, source: cur?.source ?? null, document: cur?.content ?? null,
  };
}

applicationsRoutes.get('/api/documents/master', (c) => {
  const u = c.get('user');
  const id = masterDoc(u.id, locOf(u));
  return c.json(docPayload(id, u.id));
});

applicationsRoutes.put('/api/documents/master', async (c) => {
  const u = c.get('user');
  const b = z.object({ content: z.any().optional(), settings: z.any().optional() }).parse(await c.req.json());
  const id = masterDoc(u.id, locOf(u));
  const cur = currentContent<any>(id)!;
  const next = { ...cur.content, base: b.content ?? cur.content.base, settings: { ...cur.content.settings, ...(b.settings || {}) }, changes: [] };
  // Remember which passport state the manual edits are based on, so we don't overwrite them on next open.
  next.lastPassportFp = cur.content.passportFp;
  const vid = newVersion(id, next, 'user', b.content ? 'manual edit' : 'layout');
  return c.json({ ok: true, versionId: vid });
});

applicationsRoutes.get('/api/documents/:docId', (c) => {
  const u = c.get('user');
  const docId = c.req.param('docId') === 'master' ? masterDoc(u.id, locOf(u)) : c.req.param('docId');
  return c.json(docPayload(docId, u.id));
});

applicationsRoutes.put('/api/documents/:docId', async (c) => {
  // Generic save for a tailored CV document (delegates to the application route semantics).
  const u = c.get('user');
  const d = q.get<any>('SELECT * FROM documents WHERE id=? AND user_id=?', [c.req.param('docId'), u.id]);
  if (!d) return c.json({ error: 'not_found' }, 404);
  if (d.kind === 'cv_master') return c.json({ error: 'use_master_route' }, 400);
  if (!d.application_id) return c.json({ error: 'not_editable' }, 400);
  const app = ownApp(u.id, d.application_id);
  editable(app);
  const b = z.object({ content: z.any().optional(), settings: z.any().optional(), changes: z.any().optional() }).parse(await c.req.json());
  const cur = currentContent<CvDocument>(d.id)!;
  const doc = cur.content;
  if (b.content) {
    const before = resolveCv(doc);
    const txt = (x: CvContent) => [x.summary, ...x.experiences.flatMap((e) => e.bullets)].join('\n');
    learn(u.id, txt(before), txt(b.content));
    foldEdit(doc, b.content);
  }
  if (b.changes) doc.changes = b.changes;
  if (b.settings) doc.settings = { ...doc.settings, ...b.settings };
  const vid = newVersion(d.id, doc, 'user', b.content ? 'manual edit' : 'layout');
  recomputeQuality(app.id, u.id, locOf(u));
  const revoked = invalidateIfChanged(app.id, u.id);
  return c.json({ ok: true, versionId: vid, revoked });
});

applicationsRoutes.get('/api/documents/:docId/versions', (c) => {
  const u = c.get('user');
  const docId = c.req.param('docId') === 'master' ? masterDoc(u.id, locOf(u)) : c.req.param('docId');
  const d = q.get<any>('SELECT current_version_id FROM documents WHERE id=? AND user_id=?', [docId, u.id]);
  if (!d) return c.json({ error: 'not_found' }, 404);
  const rows = q.all<any>('SELECT id, version, source, note, created_at FROM document_versions WHERE document_id=? ORDER BY version DESC', [docId]);
  return c.json(rows.map((r) => ({ ...r, current: r.id === d.current_version_id })));
});

applicationsRoutes.get('/api/documents/:docId/versions/:vid', (c) => {
  const u = c.get('user');
  const docId = c.req.param('docId') === 'master' ? masterDoc(u.id, locOf(u)) : c.req.param('docId');
  const v = q.get<any>('SELECT v.* FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=? AND d.id=? AND d.user_id=?', [c.req.param('vid'), docId, u.id]);
  if (!v) return c.json({ error: 'not_found' }, 404);
  return c.json({ id: v.id, version: v.version, source: v.source, note: v.note, createdAt: v.created_at, document: json(v.content, null) });
});

applicationsRoutes.post('/api/documents/:docId/versions/:vid/restore', (c) => {
  const u = c.get('user');
  const docId = c.req.param('docId') === 'master' ? masterDoc(u.id, locOf(u)) : c.req.param('docId');
  const d = q.get<any>('SELECT * FROM documents WHERE id=? AND user_id=?', [docId, u.id]);
  const v = q.get<any>('SELECT * FROM document_versions WHERE id=? AND document_id=?', [c.req.param('vid'), docId]);
  if (!d || !v || !v.content) return c.json({ error: 'not_found' }, 404);
  if (d.application_id) editable(ownApp(u.id, d.application_id));
  const content = json<any>(v.content, null);
  if (d.kind === 'cv_master') content.lastPassportFp = currentContent<any>(docId)?.content?.passportFp ?? content.passportFp;
  const vid = newVersion(docId, content, 'user', `Restauration de la version ${v.version}`);
  let revoked = false;
  if (d.application_id) {
    recomputeQuality(d.application_id, u.id, locOf(u));
    revoked = invalidateIfChanged(d.application_id, u.id);
  }
  return c.json({ ok: true, versionId: vid, revoked });
});
