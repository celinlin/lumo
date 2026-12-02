import crypto from 'node:crypto';
import { q, uid, json, activity, notify, audit, now } from '../db';
import type { ApplicationSummary, Locale, Change } from '../../shared/types';
import { canTransition, type AppStatus } from '../../shared/status';
import { type CvDocument, resolveCv, cvToText } from '../../shared/cv';
import { getJob } from '../engines/jobs';
import { getPassport, getPreferences, getWriting, getLearned } from '../engines/passport';
import { computeMatch } from '../engines/matching';
import { tailorCv } from '../engines/tailor';
import { researchCompany, writeCoverLetter, prepareAnswers, type CompanyResearch } from '../engines/writer';
import { guardChanges, qualityReport } from '../engines/quality';
import { enqueue, registerHandler, BlockedError, type Task } from './queue';
import { channelFor } from './apply/connectors';
import { signFileUrl } from '../security/signedUrl';

/* ─────────── Status transitions (deterministic) ─────────── */

export function transition(appId: string, to: AppStatus, actor: 'user' | 'agent' | 'system' | 'inbox', message: string, data?: any) {
  const app = q.get<any>('SELECT id,status,user_id FROM applications WHERE id=?', [appId]);
  if (!app) throw new Error('not_found');
  if (app.status === to) return;
  if (!canTransition(app.status, to)) throw new Error(`invalid_transition:${app.status}->${to}`);
  q.run("UPDATE applications SET status=?, updated_at=datetime('now') WHERE id=?", [to, appId]);
  q.run('INSERT INTO application_events (id,application_id,from_status,to_status,actor,message,data) VALUES (?,?,?,?,?,?,?)', [uid('ev_'), appId, app.status, to, actor, message, data ?? null]);
}

export function logEvent(appId: string, actor: string, message: string, data?: any) {
  const app = q.get<any>('SELECT status FROM applications WHERE id=?', [appId]);
  q.run('INSERT INTO application_events (id,application_id,from_status,to_status,actor,message,data) VALUES (?,?,?,?,?,?,?)', [uid('ev_'), appId, app?.status, app?.status, actor, message, data ?? null]);
}

/* ─────────── Documents ─────────── */

export function newVersion(docId: string, content: any, source: string, note?: string) {
  const v = (q.get<any>('SELECT MAX(version) m FROM document_versions WHERE document_id=?', [docId])?.m || 0) + 1;
  const id = uid('dv_');
  const str = JSON.stringify(content);
  q.run('INSERT INTO document_versions (id,document_id,version,content,mime,size,sha256,source,note) VALUES (?,?,?,?,?,?,?,?,?)', [id, docId, v, str, 'application/json', str.length, crypto.createHash('sha256').update(str).digest('hex'), source, note ?? null]);
  q.run('UPDATE documents SET current_version_id=? WHERE id=?', [id, docId]);
  return id;
}
export function currentContent<T = any>(docId: string | null): { versionId: string; version: number; content: T; source: string } | null {
  if (!docId) return null;
  const r = q.get<any>('SELECT v.id, v.version, v.content, v.source FROM documents d JOIN document_versions v ON v.id=d.current_version_id WHERE d.id=?', [docId]);
  return r ? { versionId: r.id, version: r.version, content: json<T>(r.content, null as any), source: r.source } : null;
}

/* ─────────── Swipe right → create + prepare ─────────── */

export function startApplication(userId: string, jobId: string): { id: string; created: boolean } {
  const ex = q.get<any>('SELECT id,status FROM applications WHERE user_id=? AND job_id=?', [userId, jobId]);
  if (ex) {
    if (ex.status === 'discovered' || ex.status === 'saved') {
      transition(ex.id, 'preparing', 'user', 'Sélectionnée pour candidature');
      enqueue('prepare_application', userId, { applicationId: ex.id }, { idempotencyKey: `prep:${ex.id}:${Date.now()}` });
    }
    return { id: ex.id, created: false };
  }
  const job = getJob(jobId);
  if (!job) throw new Error('job_not_found');
  const id = uid('ap_');
  q.run('INSERT INTO applications (id,user_id,job_id,status,channel) VALUES (?,?,?,?,?)', [id, userId, jobId, 'preparing', channelFor(job).channel]);
  q.run('INSERT INTO application_events (id,application_id,from_status,to_status,actor,message) VALUES (?,?,?,?,?,?)', [uid('ev_'), id, null, 'preparing', 'user', 'Offre sélectionnée — préparation demandée']);
  enqueue('prepare_application', userId, { applicationId: id }, { idempotencyKey: `prep:${id}` });
  return { id, created: true };
}

export function saveForLater(userId: string, jobId: string) {
  const ex = q.get<any>('SELECT id FROM applications WHERE user_id=? AND job_id=?', [userId, jobId]);
  if (ex) return ex.id;
  const job = getJob(jobId)!;
  const id = uid('ap_');
  q.run('INSERT INTO applications (id,user_id,job_id,status,channel) VALUES (?,?,?,?,?)', [id, userId, jobId, 'saved', channelFor(job).channel]);
  q.run('INSERT INTO application_events (id,application_id,from_status,to_status,actor,message) VALUES (?,?,?,?,?,?)', [uid('ev_'), id, null, 'saved', 'user', 'Offre sauvegardée']);
  return id;
}

/* ─────────── Prepare (Company research → Resume → Writing → Quality) ─────────── */

async function prepareHandler(t: Task) {
  const appId = t.payload.applicationId as string;
  const app = q.get<any>('SELECT * FROM applications WHERE id=?', [appId]);
  if (!app || app.status !== 'preparing') return { skipped: true };
  const userId = app.user_id;
  const user = q.get<any>('SELECT locale FROM users WHERE id=?', [userId]);
  const loc: Locale = user?.locale === 'en' ? 'en' : 'fr';
  const job = getJob(app.job_id)!;
  const p = getPassport(userId);
  const prefs = getPreferences(userId);
  const w = getWriting(userId);
  const L = (fr: string, en: string) => (loc === 'fr' ? fr : en);
  const lang: Locale = w.appLanguage === 'auto' ? (await import('../engines/tailor')).detectLang(job.descriptionText) : w.appLanguage;

  const act = activity(userId, 'prepare', L(`Je prépare ton dossier pour ${job.company.name}`, `Preparing your dossier for ${job.company.name}`), { detail: job.title, state: 'running', link: `/app/apply/${appId}` });

  if (!p.experiences.length && !p.profile.summary) {
    q.run("UPDATE activity SET state='blocked', detail=? WHERE id=?", [L('Ton profil est vide. Importe ton CV et je m\'occupe du reste.', 'Your profile is empty. Import your CV and I\'ll handle the rest.'), act]);
    q.run('UPDATE applications SET missing=? WHERE id=?', [[{ key: 'passport', question: L('Importer ton CV ou compléter ton profil', 'Import your CV or complete your profile') }], appId]);
    transition(appId, 'action_required', 'agent', L('Il me faut ton CV pour adapter ce dossier', 'I need your CV to tailor this dossier'));
    return { blocked: 'passport' };
  }

  const research: CompanyResearch = await researchCompany(job, lang);
  const tailored = await tailorCv(p, job, w, lang);
  const guarded = guardChanges(tailored.doc.changes, p, loc);
  tailored.doc.changes = guarded.changes;

  // Documents: tailored CV is a NEW document linked to the application (master untouched).
  let cvDocId = app.cv_doc_id;
  if (!cvDocId) {
    cvDocId = uid('dc_');
    q.run('INSERT INTO documents (id,user_id,kind,title,application_id) VALUES (?,?,?,?,?)', [cvDocId, userId, 'cv_tailored', `CV — ${job.company.name} · ${job.title}`, appId]);
  }
  newVersion(cvDocId, tailored.doc, tailored.engine, tailored.notes.join(' '));

  const letterRequired = w.coverLetter === 'always' || (w.coverLetter === 'when_required' && /(lettre de motivation|cover letter|motivation letter)/i.test(job.descriptionText));
  let letterDocId = app.letter_doc_id;
  let letterText: string | null = null;
  if (w.coverLetter !== 'never' && (letterRequired || w.coverLetter === 'always' || w.personalization === 'deep')) {
    const letter = await writeCoverLetter(p, job, research, w, lang);
    letterText = letter.text;
    if (!letterDocId) {
      letterDocId = uid('dc_');
      q.run('INSERT INTO documents (id,user_id,kind,title,application_id) VALUES (?,?,?,?,?)', [letterDocId, userId, 'cover_letter', `Lettre — ${job.company.name}`, appId]);
    }
    newVersion(letterDocId, { text: letter.text, lang, sources: letter.sources }, letter.engine);
  }

  const answers = await prepareAnswers(userId, p, prefs, job, research, w, lang);
  q.run('DELETE FROM application_answers WHERE application_id=?', [appId]);
  for (const a of answers) q.run('INSERT INTO application_answers (id,application_id,field_key,question,answer,source,required) VALUES (?,?,?,?,?,?,?)', [uid('aa_'), appId, a.key, a.question, a.answer, a.source, a.required]);
  const missing = answers.filter((a) => a.required && !a.answer).map((a) => ({ key: a.key, question: a.question }));

  const cv = resolveCv(tailored.doc);
  const quality = qualityReport({ cv, settings: tailored.doc.settings, letter: letterText, letterRequired, answers, p, loc, cvLengthPref: w.cvLength });
  if (guarded.rejected.length) quality.checks.push({ key: 'guard', label: L('Garde-fou véracité', 'Truthfulness guard'), ok: true, detail: guarded.rejected.join(' · ') });

  const match = computeMatch(job, p, prefs, getLearned(userId), loc);
  q.run('INSERT OR REPLACE INTO match_results (user_id,job_id,score,data) VALUES (?,?,?,?)', [userId, job.id, match.score, match]);
  q.run("UPDATE applications SET cv_doc_id=?, letter_doc_id=?, quality=?, missing=?, research=?, changes=?, updated_at=datetime('now') WHERE id=?", [cvDocId, letterDocId, quality, missing, research, tailored.doc.changes.length, appId]);
  transition(appId, 'pending_review', 'agent', L(`Dossier prêt · ${tailored.doc.changes.length} changement${tailored.doc.changes.length > 1 ? 's' : ''} proposé${tailored.doc.changes.length > 1 ? 's' : ''}`, `Dossier ready · ${tailored.doc.changes.length} suggested change${tailored.doc.changes.length === 1 ? '' : 's'}`));
  q.run("UPDATE activity SET state='done', title=?, detail=? WHERE id=?", [L(`Dossier prêt pour ${job.company.name}`, `Dossier ready for ${job.company.name}`), `${job.title} · ${L('CV adapté', 'tailored CV')}`, act]);
  return { ok: true };
}

registerHandler('prepare_application', prepareHandler);

/* ─────────── Dossier & authorization ─────────── */

export interface Dossier {
  applicationId: string; jobId: string; destination: string; connector: string;
  cvVersionId: string | null; cvText: string; letterVersionId: string | null; letterText: string | null;
  answers: { key: string; question: string; answer: string | null }[];
}

export function buildDossier(appId: string): Dossier {
  const app = q.get<any>('SELECT * FROM applications WHERE id=?', [appId]);
  const job = getJob(app.job_id)!;
  const cv = currentContent<CvDocument>(app.cv_doc_id);
  const letter = currentContent<{ text: string }>(app.letter_doc_id);
  const answers = q.all<any>('SELECT field_key, question, answer FROM application_answers WHERE application_id=? ORDER BY rowid', [appId]).map((a) => ({ key: a.field_key, question: a.question, answer: a.answer }));
  return {
    applicationId: appId, jobId: job.id, destination: job.applyUrl, connector: channelFor(job).connector,
    cvVersionId: cv?.versionId ?? null, cvText: cv ? cvToText(resolveCv(cv.content), cv.content.settings) : '',
    letterVersionId: letter?.versionId ?? null, letterText: letter?.content?.text ?? null, answers,
  };
}

/** Hash of exactly what would be transmitted. Any substantive edit changes it and voids the authorization. */
export function dossierHash(d: Dossier) {
  const canon = JSON.stringify({ dest: d.destination, cv: d.cvText, letter: d.letterText, answers: d.answers.map((a) => [a.key, a.answer]) });
  return crypto.createHash('sha256').update(canon).digest('hex');
}

export function activeAuthorization(appId: string) {
  return q.get<any>('SELECT * FROM application_authorizations WHERE application_id=? AND revoked_at IS NULL AND consumed_at IS NULL ORDER BY authorized_at DESC LIMIT 1', [appId]);
}

/** Called whenever the user edits a dossier after authorizing: revoke if content changed. */
export function invalidateIfChanged(appId: string, userId: string) {
  const auth = activeAuthorization(appId);
  if (!auth) return false;
  const h = dossierHash(buildDossier(appId));
  if (h !== auth.dossier_hash) {
    q.run("UPDATE application_authorizations SET revoked_at=datetime('now') WHERE id=?", [auth.id]);
    const app = q.get<any>('SELECT status FROM applications WHERE id=?', [appId]);
    if (app.status === 'authorized') transition(appId, 'pending_review', 'system', 'Dossier modifié après autorisation — nouvelle validation nécessaire');
    audit(userId, 'authorization.revoked_by_edit', appId);
    return true;
  }
  return false;
}

export function authorize(userId: string, appIds: string[], ua: string, loc: Locale) {
  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const id of appIds) {
    const app = q.get<any>('SELECT * FROM applications WHERE id=? AND user_id=?', [id, userId]);
    if (!app) { results.push({ id, ok: false, error: 'not_found' }); continue; }
    if (app.status !== 'pending_review') { results.push({ id, ok: false, error: `bad_status:${app.status}` }); continue; }
    const missing = json<any[]>(app.missing, []);
    if (missing.length) { results.push({ id, ok: false, error: 'incomplete' }); continue; }
    const job = getJob(app.job_id)!;
    const d = buildDossier(id);
    const hash = dossierHash(d);
    const manifest = {
      company: job.company.name, title: job.title, destination: d.destination, connector: d.connector,
      documents: [d.cvVersionId && { kind: 'cv', versionId: d.cvVersionId }, d.letterVersionId && { kind: 'cover_letter', versionId: d.letterVersionId }].filter(Boolean),
      answers: d.answers.filter((a) => a.answer).map((a) => a.key),
    };
    const authId = uid('az_');
    q.tx(() => {
      q.run("UPDATE application_authorizations SET revoked_at=datetime('now') WHERE application_id=? AND revoked_at IS NULL AND consumed_at IS NULL", [id]);
      q.run('INSERT INTO application_authorizations (id,application_id,user_id,dossier_hash,manifest,user_agent) VALUES (?,?,?,?,?,?)', [authId, id, userId, hash, manifest, ua.slice(0, 300)]);
    });
    transition(id, 'authorized', 'user', loc === 'fr' ? 'Envoi autorisé par toi' : 'Sending authorized by you', { authorizationId: authId, hash });
    audit(userId, 'authorization.granted', id, { hash, manifest });
    const ch = channelFor(job);
    if (ch.channel === 'assisted') {
      // Nothing can be submitted automatically for this destination: be explicit about it.
      transition(id, 'action_required', 'agent', loc === 'fr' ? 'Envoi automatique indisponible pour ce site — dossier prêt pour un envoi assisté' : 'Automatic sending unavailable for this site — dossier ready for assisted sending', { reason: ch.reason });
      q.run('UPDATE applications SET next_step=? WHERE id=?', [ch.reason, id]);
      activity(userId, 'apply', loc === 'fr' ? `À envoyer toi-même · ${job.company.name}` : `Send it yourself · ${job.company.name}`, { detail: ch.reason, state: 'blocked', link: `/app/apply/${id}` });
    } else {
      enqueue('apply', userId, { applicationId: id, authorizationId: authId }, { idempotencyKey: `apply:${authId}`, maxAttempts: 3 });
    }
    results.push({ id, ok: true });
  }
  return results;
}

/* ─────────── Read model ─────────── */

export function applicationSummary(appRow: any, loc: Locale): ApplicationSummary {
  const job = getJob(appRow.job_id)!;
  const m = q.get<any>('SELECT data FROM match_results WHERE user_id=? AND job_id=?', [appRow.user_id, appRow.job_id]);
  const cv = currentContent<CvDocument>(appRow.cv_doc_id);
  const letter = currentContent(appRow.letter_doc_id);
  const auth = activeAuthorization(appRow.id);
  const ch = channelFor(job);
  let dossierHashNow: string | null = null;
  if (['pending_review', 'authorized'].includes(appRow.status)) dossierHashNow = dossierHash(buildDossier(appRow.id));
  const conf = json<any>(appRow.confirmation, null);
  if (conf?.screenshotVersionId) conf.screenshotUrl = signFileUrl(conf.screenshotVersionId, appRow.user_id, 600);
  return {
    id: appRow.id, status: appRow.status, job, match: json(m?.data, null), createdAt: appRow.created_at, updatedAt: appRow.updated_at,
    cvDocId: appRow.cv_doc_id, cvVersionId: cv?.versionId ?? null, letterDocId: appRow.letter_doc_id, letterVersionId: letter?.versionId ?? null,
    missing: json(appRow.missing, []), quality: json(appRow.quality, null), changesCount: cv ? (cv.content.changes || []).filter((c: Change) => c.status !== 'rejected').length : 0,
    channel: ch.channel, channelLabel: ch.label[loc], dossierHash: dossierHashNow, authorizedHash: auth?.dossier_hash ?? null,
    submittedAt: appRow.submitted_at, confirmation: conf, snoozedUntil: appRow.snoozed_until, nextStep: appRow.next_step,
  };
}

export { notify, now };
