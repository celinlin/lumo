import crypto from 'node:crypto';
import { q, uid, json, activity, notify, audit, now } from '../db';
import type { ApplicationSummary, Locale, Change } from '../../shared/types';
import { canTransition, type AppStatus } from '../../shared/status';
import { type CvDocument, resolveCv, cvToText } from '../../shared/cv';
import { getJob } from '../engines/jobs';
import { getPassport, getPreferences, getWriting, getLearned } from '../engines/passport';
import { computeMatch, publicFit } from '../engines/matching';
import { tailorCv, targetPages, summarizeChanges } from '../engines/tailor';
import { researchCompany, writeCoverLetter, prepareAnswers, type CompanyResearch } from '../engines/writer';
import { guardChanges, guardProse, profileFacts, qualityReport } from '../engines/quality';
import { enqueue, cancelTasks, registerHandler, BlockedError, type Task } from './queue';
import { channelFor, destinationOf } from './apply/connectors';
import { formQuestions, familyOf, CONSENT } from './apply/questions';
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

export async function prepareHandler(t: Task) {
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
  const facts = profileFacts(p);
  const guardNotes: string[] = [...guarded.rejected];
  let letterDocId = app.letter_doc_id;
  let letterText: string | null = null;
  if (w.coverLetter !== 'never' && (letterRequired || w.coverLetter === 'always' || w.personalization === 'deep')) {
    const letter = await writeCoverLetter(p, job, research, w, lang);
    // Invention guard on the letter: first-person sentences with a claim absent from the profile are removed.
    const g = guardProse(letter.text, facts, loc, { extraOrgs: [job.company.name] });
    for (const d of g.dropped) guardNotes.push(L(`Phrase retirée de la lettre (${d.why})`, `Sentence removed from the letter (${d.why})`));
    letter.text = g.text;
    letterText = letter.text;
    if (!letterDocId) {
      letterDocId = uid('dc_');
      q.run('INSERT INTO documents (id,user_id,kind,title,application_id) VALUES (?,?,?,?,?)', [letterDocId, userId, 'cover_letter', `Lettre — ${job.company.name}`, appId]);
    }
    newVersion(letterDocId, { text: letter.text, lang, sources: letter.sources }, letter.engine);
  }

  const answers: { key: string; question: string; answer: string | null; source: string; required: boolean }[] = await prepareAnswers(userId, p, prefs, job, research, w, lang);
  for (const a of answers) {
    if (!a.answer || a.source === 'validated' || a.source === 'passport') continue;
    const g = guardProse(a.answer, facts, loc, { extraOrgs: [job.company.name] });
    for (const d of g.dropped) guardNotes.push(L(`Phrase retirée d'une réponse (${d.why})`, `Sentence removed from an answer (${d.why})`));
    a.answer = g.text || null;
  }
  // The recruiter's own questions, read from the official form before you validate anything.
  const jobRow = q.get<any>('SELECT ats_ref FROM jobs WHERE id=?', [job.id]);
  const saved = new Map(q.all<any>('SELECT question_key, answer FROM ats_answers WHERE user_id=? AND validated=1', [userId]).map((r) => [r.question_key, r.answer]));
  for (const f of await formQuestions(job, json(jobRow?.ats_ref, {}))) {
    if (f.type === 'file') continue;
    const fam = familyOf(f.question);
    const std = fam ? answers.find((a) => a.key === fam) : null;
    if (std) { if (f.required) std.required = true; continue; } // the standard answer is reused (and shown) for it
    if (answers.some((a) => a.key === f.key)) continue;
    if (CONSENT.test(f.question)) {
      const yes = (f.options || []).find((o) => /^(yes|oui|i (agree|accept|confirm)|j['’]accepte)/i.test(o)) || (lang === 'fr' ? 'Oui' : 'Yes');
      answers.push({ key: f.key, question: f.question, answer: yes, source: 'consent', required: f.required });
      continue;
    }
    const ans = saved.get(f.key) ?? null;
    answers.push({ key: f.key, question: f.question, answer: ans, source: ans ? 'validated' : 'form', required: f.required });
  }
  q.run('DELETE FROM application_answers WHERE application_id=?', [appId]);
  for (const a of answers) q.run('INSERT INTO application_answers (id,application_id,field_key,question,answer,source,required) VALUES (?,?,?,?,?,?,?)', [uid('aa_'), appId, a.key, a.question, a.answer, a.source, a.required]);
  const missing = answers.filter((a) => a.required && !a.answer).map((a) => ({ key: a.key, question: a.question }));

  const cv = resolveCv(tailored.doc);
  const quality = qualityReport({ cv, settings: tailored.doc.settings, letter: letterText, letterRequired, answers, p, loc, cvLengthPref: targetPages(p, w), jobTerms: research.vocabulary });
  if (guardNotes.length) quality.checks.push({ key: 'guard', label: L('Rien d\'inventé : j\'ai retiré ce que ton profil ne prouve pas', 'Nothing invented: I removed what your profile does not support'), ok: true, detail: guardNotes.join(' · ') });

  const match = computeMatch(job, p, prefs, getLearned(userId), loc);
  q.run('INSERT OR REPLACE INTO match_results (user_id,job_id,score,data) VALUES (?,?,?,?)', [userId, job.id, match.score, match]);
  q.run("UPDATE applications SET cv_doc_id=?, letter_doc_id=?, quality=?, missing=?, research=?, changes=?, updated_at=datetime('now') WHERE id=?", [cvDocId, letterDocId, quality, missing, research, tailored.doc.changes.length, appId]);
  const summary = summarizeChanges(tailored.doc.changes, loc, (tailored.doc as any).focus || []);
  transition(appId, 'pending_review', 'agent', missing.length === 1 ? L('Ton dossier est prêt. Il me manque juste une information.', 'Your dossier is ready. I just need one more detail.') : missing.length ? L(`Ton dossier est prêt. Il me manque ${missing.length} informations.`, `Your dossier is ready. I need ${missing.length} more details.`) : L('Ton dossier est prêt. Tu veux que je postule ?', 'Your dossier is ready. Want me to apply?'), { summary });
  q.run("UPDATE activity SET state='done', title=?, detail=? WHERE id=?", [L(`Ton dossier pour ${job.company.name} est prêt.`, `Your dossier for ${job.company.name} is ready.`), summary, act]);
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

/** The exact version the user authorized, kept with the authorization forever (even after an edit revokes it). */
export interface DossierSnapshot {
  hash: string; at: string; company: string; title: string; destination: string; connector: string;
  cv: { versionId: string | null; document: CvDocument | null; text: string };
  letter: { versionId: string | null; text: string } | null;
  answers: { key: string; question: string; answer: string | null }[];
}
function snapshotOf(appId: string, d: Dossier, hash: string): DossierSnapshot {
  const app = q.get<any>('SELECT cv_doc_id FROM applications WHERE id=?', [appId]);
  const job = getJob(d.jobId)!;
  return {
    hash, at: now(), company: job.company.name, title: job.title, destination: d.destination, connector: d.connector,
    cv: { versionId: d.cvVersionId, document: currentContent<CvDocument>(app.cv_doc_id)?.content ?? null, text: d.cvText },
    letter: d.letterText ? { versionId: d.letterVersionId, text: d.letterText } : null,
    answers: d.answers,
  };
}

export function activeAuthorization(appId: string) {
  return q.get<any>('SELECT * FROM application_authorizations WHERE application_id=? AND revoked_at IS NULL AND consumed_at IS NULL ORDER BY authorized_at DESC LIMIT 1', [appId]);
}

/** Called whenever the user edits a dossier after authorizing: revoke if content changed. */
export function invalidateIfChanged(appId: string, userId: string) {
  const auth = activeAuthorization(appId);
  if (!auth) return false;
  if (auth.submit_started_at) return false; // already being submitted: edits are refused upstream (status "sending")
  const h = dossierHash(buildDossier(appId));
  if (h !== auth.dossier_hash) {
    q.run("UPDATE application_authorizations SET revoked_at=datetime('now') WHERE id=?", [auth.id]);
    cancelTasks({ userId, type: 'apply', applicationId: appId });
    const app = q.get<any>('SELECT status FROM applications WHERE id=?', [appId]);
    if (app.status === 'authorized') transition(appId, 'pending_review', 'system', 'Tu as modifié le dossier après ton accord : il faut le revalider avant que je l\'envoie.');
    audit(userId, 'authorization.revoked_by_edit', appId, { authorizedHash: auth.dossier_hash, newHash: h });
    return true;
  }
  return false;
}

const normTitle = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\((h\/f|f\/h|m\/f|f\/m|h\/f\/x)\)|[^a-z0-9]+/g, ' ').trim();

/**
 * Already applied? Ledger of real submissions (same destination URL) + the user's own declared/confirmed sends for
 * the same company and title (the same offer seen on two sources). Returns the earlier application, if any.
 */
export function alreadyApplied(userId: string, job: { id: string; applyUrl: string; title: string; company: { name: string } }, exceptAppId?: string): { applicationId: string; at: string } | null {
  const byUrl = q.get<any>(
    `SELECT s.application_id, s.created_at FROM submissions s JOIN applications a ON a.id=s.application_id
     WHERE a.user_id=? AND s.destination=? AND s.application_id<>?`, [userId, job.applyUrl, exceptAppId ?? ''],
  );
  if (byUrl) return { applicationId: byUrl.application_id, at: byUrl.created_at };
  const sent = q.all<any>(
    `SELECT a.id, a.submitted_at, a.job_id FROM applications a WHERE a.user_id=? AND a.id<>? AND a.submitted_at IS NOT NULL
     AND a.status IN ('sent_confirmed','sent_declared','awaiting_response','interview','assessment','rejected','offer')`, [userId, exceptAppId ?? ''],
  );
  const key = `${normTitle(job.company.name)}|${normTitle(job.title)}`;
  for (const r of sent) {
    const j = r.job_id === job.id ? job : getJob(r.job_id);
    if (j && (j.id === job.id || j.applyUrl === job.applyUrl || `${normTitle(j.company.name)}|${normTitle(j.title)}` === key)) return { applicationId: r.id, at: r.submitted_at };
  }
  return null;
}

export type AuthItem = { id: string; hash?: string | null; checked?: boolean };
export type AuthResult = { id: string; ok: boolean; error?: 'not_checked' | 'hash_required' | 'not_found' | 'incomplete' | 'hash_mismatch' | 'already_applied' | string; skipped?: boolean };

/**
 * Batch authorization ("Autoriser l'envoi de mes 3 candidatures").
 * Server-side default is UNCHECKED: an item is authorized only if it says `checked: true` explicitly, and only for
 * the exact dossier the user looked at (`hash`). A swipe never reaches this function.
 */
export const COMPANY_DAILY_MAX = 2;
/**
 * When the next send to this company may go out: null = now. Counts this user's live authorizations for the same
 * company (by their planned send time) and finds the first moment with fewer than COMPANY_DAILY_MAX sends within 24 h.
 */
export function companySlot(userId: string, company: string, now = Date.now()): Date | null {
  const key = normTitle(company);
  const DAY = 864e5;
  const times = q.all<{ authorized_at: string; manifest: string }>(
    "SELECT authorized_at, manifest FROM application_authorizations WHERE user_id=? AND revoked_at IS NULL AND authorized_at > datetime('now','-14 days')", [userId])
    .map((r) => ({ m: json<any>(r.manifest, {}), at: r.authorized_at }))
    .filter((r) => normTitle(r.m.company || '') === key)
    .map((r) => (r.m.sendAfter ? Date.parse(r.m.sendAfter) : Date.parse(`${r.at.replace(' ', 'T')}Z`)))
    .filter((t) => Number.isFinite(t) && t > now - DAY);
  return nextSlot(times, now);
}

/** First moment ≥ now with fewer than COMPANY_DAILY_MAX planned sends within 24 h of it. */
export function nextSlot(times: number[], now = Date.now(), max = COMPANY_DAILY_MAX): Date | null {
  const DAY = 864e5;
  let s = now;
  for (let i = 0; i < 60; i++) {
    const near = times.filter((t) => Math.abs(t - s) < DAY).sort((a, b) => a - b);
    if (near.length < max) break;
    s = near[near.length - max] + DAY;
  }
  return s > now ? new Date(s) : null;
}

export function authorizeBatch(userId: string, items: AuthItem[], ua: string, loc: Locale) {
  const batchId = uid('ab_');
  const results: AuthResult[] = [];
  const fr = loc === 'fr';
  const seen = new Set<string>();
  for (const it of items) {
    const id = it.id;
    if (seen.has(id)) continue;
    seen.add(id);
    if (it.checked !== true) { results.push({ id, ok: false, error: 'not_checked', skipped: true }); continue; }
    if (!it.hash) { results.push({ id, ok: false, error: 'hash_required' }); continue; }
    const app = q.get<any>('SELECT * FROM applications WHERE id=? AND user_id=?', [id, userId]);
    if (!app) { results.push({ id, ok: false, error: 'not_found' }); continue; }
    if (app.status !== 'pending_review') { results.push({ id, ok: false, error: `bad_status:${app.status}` }); continue; }
    if (json<any[]>(app.missing, []).length) { results.push({ id, ok: false, error: 'incomplete' }); continue; }
    const job = getJob(app.job_id)!;
    const d = buildDossier(id);
    const hash = dossierHash(d);
    if (hash !== it.hash) { results.push({ id, ok: false, error: 'hash_mismatch' }); continue; }
    const prior = alreadyApplied(userId, job, id);
    if (prior) { results.push({ id, ok: false, error: 'already_applied' }); continue; }
    const manifest = {
      company: job.company.name, title: job.title, destination: d.destination, connector: d.connector,
      documents: [d.cvVersionId && { kind: 'cv', versionId: d.cvVersionId }, d.letterVersionId && { kind: 'cover_letter', versionId: d.letterVersionId }].filter(Boolean),
      answers: d.answers.filter((a) => a.answer).map((a) => a.key),
    };
    const authId = uid('az_');
    // Company pacing: at most two sends to one company in any 24 h, so a recruiter never sees a flood from you.
    const sendAfter = companySlot(userId, job.company.name);
    if (sendAfter) (manifest as any).sendAfter = sendAfter.toISOString();
    q.tx(() => {
      q.run("UPDATE application_authorizations SET revoked_at=datetime('now') WHERE application_id=? AND revoked_at IS NULL AND consumed_at IS NULL", [id]);
      q.run('INSERT INTO application_authorizations (id,application_id,user_id,dossier_hash,manifest,user_agent,snapshot,batch_id) VALUES (?,?,?,?,?,?,?,?)', [authId, id, userId, hash, manifest, ua.slice(0, 300), snapshotOf(id, d, hash), batchId]);
    });
    transition(id, 'authorized', 'user', fr ? 'Tu as autorisé l\'envoi.' : 'You authorized sending.', { authorizationId: authId, hash, batchId });
    audit(userId, 'authorization.granted', id, { hash, manifest, batchId });
    const ch = channelFor(job);
    if (ch.channel === 'assisted') {
      // Nothing can be submitted automatically for this destination: be explicit about it.
      transition(id, 'action_required', 'agent', fr ? 'Ce site ne permet pas l\'envoi automatique : ton dossier est prêt, envoie-le depuis le lien officiel.' : 'This site does not allow automatic sending: your dossier is ready, send it from the official link.', { reason: ch.reason });
      q.run('UPDATE applications SET next_step=? WHERE id=?', [ch.reason, id]);
      activity(userId, 'apply', fr ? `À envoyer toi-même · ${job.company.name}` : `Send it yourself · ${job.company.name}`, { detail: ch.reason, state: 'blocked', link: `/app/apply/${id}` });
    } else {
      const delaySec = sendAfter ? Math.max(0, Math.round((sendAfter.getTime() - Date.now()) / 1000)) : 0;
      if (delaySec) {
        const when = sendAfter!.toLocaleString(fr ? 'fr-FR' : 'en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
        q.run('INSERT INTO application_events (id,application_id,from_status,to_status,actor,message,data) VALUES (?,?,?,?,?,?,?)', [uid('ev_'), id, 'authorized', 'authorized', 'agent',
          fr ? `Déjà deux envois à ${job.company.name} sur 24 h : je l'envoie ${when}, pour ne pas inonder le recruteur.` : `Already two sends to ${job.company.name} within 24 h: I'll send it ${when}, so the recruiter isn't flooded.`, JSON.stringify({ sendAfter })]);
      }
      enqueue('apply', userId, { applicationId: id, authorizationId: authId }, { idempotencyKey: `apply:${authId}`, maxAttempts: 3, delaySec });
    }
    results.push({ id, ok: true });
  }
  return { batchId, authorized: results.filter((r) => r.ok).length, results };
}

/* ─────────── Read model ─────────── */

export type ApplicationRow = ApplicationSummary & {
  /** One plain sentence: what Lumo changed for this offer. */
  summary: string | null;
  /** Where it goes and how: ATS name, official API / official form / test ATS / assisted, host. */
  destinationInfo: ReturnType<typeof destinationOf>;
};

/** Qualitative fit for the UI (tier + reasons), never the number. Additive: `match` stays for back-compat. */
function fitOf(data: unknown, loc: Locale): ApplicationSummary['fit'] {
  const m = json<any>(data as any, null);
  if (!m || !Array.isArray(m.gaps)) return null;
  const f = publicFit(m, loc);
  return { tier: { key: f.tier.key, label: f.tier.label }, reasons: f.reasons.slice(0, 3) };
}

export function applicationSummary(appRow: any, loc: Locale): ApplicationRow {
  const job = getJob(appRow.job_id)!;
  const m = q.get<any>('SELECT data FROM match_results WHERE user_id=? AND job_id=?', [appRow.user_id, appRow.job_id]);
  const cv = currentContent<CvDocument & { focus?: string[] }>(appRow.cv_doc_id);
  const letter = currentContent(appRow.letter_doc_id);
  const auth = activeAuthorization(appRow.id);
  const ch = channelFor(job);
  let dossierHashNow: string | null = null;
  if (['pending_review', 'authorized', 'action_required'].includes(appRow.status)) dossierHashNow = dossierHash(buildDossier(appRow.id));
  const conf = json<any>(appRow.confirmation, null);
  if (conf?.screenshotVersionId) conf.screenshotUrl = signFileUrl(conf.screenshotVersionId, appRow.user_id, 600);
  return {
    id: appRow.id, status: appRow.status, job, match: json(m?.data, null), fit: fitOf(m?.data, loc), createdAt: appRow.created_at, updatedAt: appRow.updated_at,
    cvDocId: appRow.cv_doc_id, cvVersionId: cv?.versionId ?? null, letterDocId: appRow.letter_doc_id, letterVersionId: letter?.versionId ?? null,
    missing: json(appRow.missing, []), quality: json(appRow.quality, null), changesCount: cv ? (cv.content.changes || []).filter((c: Change) => c.status !== 'rejected').length : 0,
    channel: ch.channel, channelLabel: ch.label[loc], dossierHash: dossierHashNow, authorizedHash: auth?.dossier_hash ?? null,
    submittedAt: appRow.submitted_at, confirmation: conf, snoozedUntil: appRow.snoozed_until, nextStep: appRow.next_step,
    summary: cv ? summarizeChanges([...((cv.content as any).folded || []), ...(cv.content.changes || [])], loc, cv.content.focus || []) + ((cv.content as any).userEdited ? (loc === 'fr' ? ' Tu as aussi retouché le CV toi-même.' : ' You also edited the CV yourself.') : '') : null,
    destinationInfo: destinationOf(job),
  };
}

export { notify, now };
