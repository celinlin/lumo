import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { q, uid, json, activity, notify, audit } from '../../db';
import { env } from '../../env';
import { registerHandler, onFinalFailure, BlockedError, type Task } from '../queue';
import { getJob, verifyStillOpen } from '../../engines/jobs';
import { getPassport } from '../../engines/passport';
import { buildDossier, dossierHash, transition, currentContent, logEvent } from '../applications';
import { channelFor } from './connectors';
import { apiConnectorForJob } from './apiConnectors';
import { cvPdf, letterPdf, storeFile, browser } from './render';

/** Visual receipt of an API submission (stored as the proof image, like a screenshot of a confirmation page). */
async function receiptPng(out: string, d: { connector: string; company: string; title: string; reference: string | null; at: string; fields: string[]; response: any }) {
  const b = await browser();
  const page = await b.newPage({ viewport: { width: 760, height: 560 } });
  const esc = (x: string) => String(x).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  await page.setContent(`<body style="font-family:system-ui;padding:28px;color:#4A1A0E;background:#F7F3EA"><h2 style="margin:0">Accusé de réception</h2><p>${esc(d.connector)} · ${esc(new Date(d.at).toLocaleString('fr-FR'))}</p><p><b>${esc(d.company)}</b> — ${esc(d.title)}</p><p>Référence : <b>${esc(d.reference || '—')}</b></p><p>Champs transmis : ${esc(d.fields.join(', '))}</p><pre style="white-space:pre-wrap;font-size:11px;background:#fff;padding:12px;border-radius:8px">${esc(JSON.stringify(d.response, null, 2).slice(0, 1500))}</pre></body>`);
  await page.screenshot({ path: out, fullPage: true });
  await page.close();
}
import { resolveCv, type CvDocument } from '../../../shared/cv';
import crypto from 'node:crypto';

/**
 * Apply Agent. Runs server-side, independently of the UI.
 * Hard guarantees (deterministic, no AI in this path):
 *  1. offer still open · 2. no prior submission · 3. valid, unconsumed authorization whose hash == current dossier
 *  4. stops (action_required) on CAPTCHA / extra auth / unknown required question / upload error — never bypasses
 *  5. "sent_confirmed" only after a confirmation is observed on the destination; proof (screenshot + reference) stored.
 */

interface FillContext {
  firstName: string; lastName: string; email: string; phone: string; city: string; linkedin?: string; website?: string;
  cvPath: string; letterPath?: string | null; letterText?: string | null;
  answers: { key: string; question: string; answer: string | null }[];
}

const KEY_HINTS: Record<string, RegExp> = {
  why_company: /(why .*(join|work|company|us)|pourquoi .*(rejoindre|entreprise|nous))/i,
  why_role: /(why .*(role|position|job)|pourquoi .*(poste|ce r[oô]le))/i,
  relevant_experience: /(relevant experience|exp[ée]riences? pertinentes?|tell us about your experience)/i,
  availability: /(start date|available|availability|notice period|disponibilit|date de d[ée]but|pr[ée]avis)/i,
  work_authorization: /(authori[sz]ed to work|eligible to work|right to work|work permit|visa|sponsorship|autorisation de travail|permis de travail|autoris\S*\s+(à|a)\s+travailler)/i,
  salary_expectations: /(salary|compensation|pr[ée]tentions?|r[ée]mun[ée]ration|salaire)/i,
  linkedin: /linkedin/i,
};

function answerFor(label: string, ctx: FillContext): string | null {
  for (const a of ctx.answers) {
    if (!a.answer) continue;
    if (KEY_HINTS[a.key]?.test(label)) return a.answer;
    if (a.question && label.toLowerCase().includes(a.question.toLowerCase().slice(0, 30))) return a.answer;
  }
  return null;
}

async function detectBlockers(page: any) {
  const captcha = await page.locator('iframe[src*="recaptcha"][title*="challenge" i], iframe[src*="hcaptcha"], .h-captcha, #px-captcha, [data-sandbox-captcha]').first().isVisible().catch(() => false);
  if (captcha) throw new BlockedError('captcha', 'Le site demande une vérification humaine (CAPTCHA). Ouvre le lien officiel pour terminer toi-même : tes documents sont prêts.');
  const login = await page.locator('input[type="password"]').first().isVisible().catch(() => false);
  if (login) throw new BlockedError('auth_required', 'Le site demande de se connecter à un compte candidat. Connecte-toi sur le site officiel, puis relance l\'envoi.');
}

/** Generic hosted-form filler (Greenhouse-compatible markup; also used by the sandbox ATS). */
async function fillAndSubmit(url: string, ctx: FillContext, proofDir: string) {
  const b = await browser();
  const context = await b.newContext({ locale: 'fr-FR', userAgent: 'Mozilla/5.0 (LumoApplyAgent; +authorized-by-candidate)' });
  const page = await context.newPage();
  const log: string[] = [];
  let submitted = false;
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(600);
    await detectBlockers(page);
    const form = page.locator('form').filter({ has: page.locator('input[type="file"], input[name*="email" i], #email') }).first();
    if (!(await form.count())) throw new BlockedError('form_not_found', 'Formulaire de candidature introuvable sur la page (site incompatible ou offre fermée).');

    const fillIf = async (sel: string, value: string | undefined | null, name: string) => {
      if (!value) return;
      const el = form.locator(sel).first();
      if ((await el.count()) && (await el.isVisible().catch(() => false))) {
        await el.fill(value);
        log.push(`champ ${name}`);
      }
    };
    await fillIf('#first_name, input[name="first_name"], input[autocomplete="given-name"]', ctx.firstName, 'prénom');
    await fillIf('#last_name, input[name="last_name"], input[autocomplete="family-name"]', ctx.lastName, 'nom');
    await fillIf('#email, input[name="email"], input[type="email"]', ctx.email, 'email');
    await fillIf('#phone, input[name="phone"], input[type="tel"]', ctx.phone, 'téléphone');
    await fillIf('#candidate-location, input[name="location"]', ctx.city, 'ville');

    // Uploads
    const resume = form.locator('#resume, input[type="file"][name*="resume" i], input[type="file"][id*="resume" i]').first();
    if (await resume.count()) {
      await resume.setInputFiles(ctx.cvPath).catch(() => { throw new BlockedError('upload_failed', 'Le site a refusé le téléversement du CV. Réessaie ou envoie-le depuis le lien officiel.'); });
      log.push('CV téléversé');
    } else throw new BlockedError('no_resume_field', 'Aucun champ pour joindre le CV : formulaire non compatible.');
    const cl = form.locator('#cover_letter, input[type="file"][name*="cover" i]').first();
    if (ctx.letterPath && (await cl.count())) {
      await cl.setInputFiles(ctx.letterPath);
      log.push('lettre téléversée');
    } else if (ctx.letterText) {
      const clText = form.locator('textarea[name*="cover" i], #cover_letter_text').first();
      if (await clText.count()) { await clText.fill(ctx.letterText); log.push('lettre collée'); }
    }

    // Custom questions: every visible, empty, labelled control.
    const controls = form.locator('input[type="text"], input[type="url"], input:not([type]), textarea, select');
    const n = await controls.count();
    const unknownRequired: string[] = [];
    for (let i = 0; i < n; i++) {
      const el = controls.nth(i);
      if (!(await el.isVisible().catch(() => false))) continue;
      const id = await el.getAttribute('id');
      const tag = await el.evaluate((e: any) => e.tagName.toLowerCase());
      const current = tag === 'select' ? await el.inputValue().catch(() => '') : await el.inputValue().catch(() => '');
      if (current) continue;
      const label = ((id && (await form.locator(`label[for="${id}"]`).first().textContent().catch(() => ''))) || (await el.getAttribute('aria-label')) || (await el.getAttribute('placeholder')) || '').replace(/\s+/g, ' ').trim();
      const required = (await el.getAttribute('required')) !== null || (await el.getAttribute('aria-required')) === 'true' || /\*\s*$/.test(label);
      if (/linkedin/i.test(label) && ctx.linkedin) { await el.fill(ctx.linkedin); continue; }
      if (/(website|portfolio|site)/i.test(label) && ctx.website) { await el.fill(ctx.website); continue; }
      const ans = answerFor(label, ctx);
      if (ans) {
        if (tag === 'select') {
          const opts: string[] = await el.locator('option').allTextContents();
          const yes = /^(oui|yes|y|true)\b/i.test(ans) || /autoris|authori[sz]ed|citizen|eu/i.test(ans);
          const pick = opts.find((o) => (yes ? /^(oui|yes)/i : /^(non|no)/i).test(o.trim()));
          if (pick) await el.selectOption({ label: pick });
          else if (required) unknownRequired.push(label);
        } else await el.fill(ans);
        log.push(`réponse « ${label.slice(0, 40)} »`);
      } else if (required) unknownRequired.push(label || '(question sans libellé)');
    }
    if (unknownRequired.length) throw new BlockedError('unknown_question', `Le formulaire pose ${unknownRequired.length} question${unknownRequired.length > 1 ? 's' : ''} obligatoire${unknownRequired.length > 1 ? 's' : ''} à laquelle je n'ai pas de réponse validée : ${unknownRequired.map((l) => `« ${l} »`).join(', ')}.`, { questions: unknownRequired });

    // Consent checkboxes that are required (privacy acknowledgement) — the user consented when authorizing.
    const boxes = form.locator('input[type="checkbox"][required]');
    for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).check().catch(() => {});

    await detectBlockers(page);
    const submit = form.locator('button[type="submit"], input[type="submit"], button:has-text("Submit"), button:has-text("Envoyer"), button:has-text("Postuler")').first();
    if (!(await submit.count())) throw new BlockedError('no_submit', 'Bouton d\'envoi introuvable : formulaire non compatible.');
    await Promise.all([page.waitForLoadState('domcontentloaded').catch(() => {}), submit.click()]);
    submitted = true;
    // Confirmation must be observed, otherwise we do NOT claim success.
    const confirmed = await page
      .waitForFunction(() => /thank you for applying|application (has been )?(received|submitted)|candidature (a bien été )?(reçue|envoyée|transmise)|merci pour ta candidature|merci pour votre candidature/i.test(document.body.innerText) || /confirmation|thank/i.test(location.pathname), null, { timeout: 25000 })
      .then(() => true)
      .catch(() => false);
    await detectBlockers(page);
    const shot = path.join(proofDir, `proof-${Date.now()}.png`);
    await page.screenshot({ path: shot, fullPage: true });
    if (!confirmed) {
      const errs = (await page.locator('[role="alert"], .error, .field-error').allTextContents().catch(() => [])).join(' ').trim();
      throw new BlockedError('no_confirmation', `Envoi tenté mais aucune confirmation reçue du site${errs ? ` (message : ${errs.slice(0, 160)})` : ''}. Rien n'est marqué comme envoyé.`, { screenshot: shot });
    }
    const bodyText: string = await page.evaluate(() => document.body.innerText);
    const reference = bodyText.match(/(r[ée]f[ée]rence|reference|confirmation)\s*(n[°o]\.?|#|:)?\s*([A-Z0-9-]{5,})/i)?.[3] || null;
    return { screenshot: shot, reference, finalUrl: page.url(), log, excerpt: bodyText.slice(0, 400) };
  } catch (e) {
    // After the click we can't know for sure whether the site registered it: never retry automatically (no duplicates).
    if (submitted && !(e instanceof BlockedError)) throw new BlockedError('uncertain', 'Le formulaire a été soumis mais la réponse du site n\'a pas pu être lue. Vérifie tes emails avant de relancer : je ne renvoie pas automatiquement pour éviter un doublon.');
    throw e;
  } finally {
    await context.close();
  }
}

async function applyHandler(t: Task) {
  const { applicationId, authorizationId } = t.payload as { applicationId: string; authorizationId: string };
  const app = q.get<any>('SELECT * FROM applications WHERE id=?', [applicationId]);
  if (!app) return { skipped: 'missing' };
  const userId = app.user_id;
  const job = getJob(app.job_id)!;
  const fr = (q.get<any>('SELECT locale FROM users WHERE id=?', [userId])?.locale || 'fr') !== 'en';
  const L = (a: string, b: string) => (fr ? a : b);

  // (2) duplicate guard
  if (q.get('SELECT 1 FROM submissions WHERE application_id=?', [applicationId])) return { skipped: 'already_submitted' };
  // (3) authorization
  const auth = q.get<any>('SELECT * FROM application_authorizations WHERE id=? AND application_id=?', [authorizationId, applicationId]);
  if (!auth || auth.revoked_at || auth.consumed_at) {
    logEvent(applicationId, 'system', 'Tâche d\'envoi annulée : autorisation absente ou révoquée');
    return { skipped: 'no_authorization' };
  }
  if (!['authorized', 'sending'].includes(app.status)) return { skipped: `status:${app.status}` };
  const dossier = buildDossier(applicationId);
  if (dossierHash(dossier) !== auth.dossier_hash) {
    q.run("UPDATE application_authorizations SET revoked_at=datetime('now') WHERE id=?", [auth.id]);
    transition(applicationId, 'pending_review', 'system', L('Le dossier a changé depuis ton autorisation : nouvelle validation nécessaire', 'The dossier changed since you authorized it: new approval needed'));
    return { skipped: 'hash_mismatch' };
  }
  // (1) still open?
  const open = await verifyStillOpen(job);
  if (open === 'expired') throw new BlockedError('expired', L('L\'offre n\'est plus en ligne. Rien n\'a été envoyé.', 'The posting is no longer online. Nothing was sent.'));

  if (app.status === 'authorized') transition(applicationId, 'sending', 'agent', L('Envoi en cours', 'Sending'));
  const act = activity(userId, 'apply', L(`J'envoie ta candidature à ${job.company.name}`, `Sending your application to ${job.company.name}`), { detail: job.title, state: 'running', link: `/app/apply/${applicationId}` });
  q.run('UPDATE agent_tasks SET result=? WHERE id=?', [{ activityId: act }, t.id]);

  const ch = channelFor(job);
  if (ch.channel === 'assisted') throw new BlockedError('assisted', ch.reason);

  const p = getPassport(userId);
  const cvDoc = currentContent<CvDocument>(app.cv_doc_id)!;
  const cv = resolveCv(cvDoc.content);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-apply-'));
  const safe = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').slice(0, 40);
  const cvPath = path.join(tmp, `CV_${safe(p.profile.firstName)}_${safe(p.profile.lastName)}.pdf`);
  const cvBuf = await cvPdf(cv, cvDoc.content.settings);
  fs.writeFileSync(cvPath, cvBuf);
  let letterPath: string | null = null;
  let letterBuf: Buffer | null = null;
  if (dossier.letterText) {
    letterPath = path.join(tmp, `Lettre_${safe(p.profile.lastName)}_${safe(job.company.name)}.pdf`);
    letterBuf = await letterPdf(dossier.letterText, cv.header.name, [cv.header.email, cv.header.phone].filter(Boolean).join(' · '));
    fs.writeFileSync(letterPath, letterBuf);
  }

  const target = job.applyUrl.startsWith('/') ? `http://127.0.0.1:${env.port}${job.applyUrl}` : job.applyUrl;
  const fillCtx: FillContext = {
    firstName: p.profile.firstName, lastName: p.profile.lastName, email: p.profile.email, phone: p.profile.phone, city: p.profile.city,
    linkedin: p.profile.links.find((l) => /linkedin/i.test(l.url))?.url, website: p.profile.links.find((l) => !/linkedin/i.test(l.url))?.url,
    cvPath, letterPath, letterText: dossier.letterText, answers: dossier.answers,
  };
  // ── Official application API (employer key) — tried before any browser path. Same guarantees: confirmation or BlockedError.
  const apiConn = apiConnectorForJob(job.id);
  const result = apiConn
    ? await (async () => {
        const r = await apiConn.conn.submit(apiConn.ref, apiConn.apiKey, { ...fillCtx, answerFor: (label: string) => answerFor(label, fillCtx) });
        const shot = path.join(tmp, `receipt-${Date.now()}.png`);
        await receiptPng(shot, { connector: apiConn.conn.label, company: job.company.name, title: job.title, reference: r.reference, at: new Date().toISOString(), fields: r.log, response: r.receipt });
        return { screenshot: shot, reference: r.reference, finalUrl: r.finalUrl, log: r.log, excerpt: r.excerpt };
      })()
    : await fillAndSubmit(target, fillCtx, tmp);
  // ──

  // Persist exactly what was sent (immutable copies) + proof.
  const sentCv = storeFile(userId, cvBuf, 'pdf');
  const sentLetter = letterBuf ? storeFile(userId, letterBuf, 'pdf') : null;
  const shotBuf = fs.readFileSync(result.screenshot);
  const shot = storeFile(userId, shotBuf, 'png');
  const proofDoc = uid('dc_');
  q.run('INSERT INTO documents (id,user_id,kind,title,application_id) VALUES (?,?,?,?,?)', [proofDoc, userId, 'other', `Preuve d'envoi — ${job.company.name}`, applicationId]);
  const shotVersion = uid('dv_');
  q.run('INSERT INTO document_versions (id,document_id,version,file_path,mime,size,sha256,source) VALUES (?,?,?,?,?,?,?,?)', [shotVersion, proofDoc, 1, shot.path, 'image/png', shotBuf.length, shot.sha, 'agent']);
  const sentDoc = uid('dc_');
  q.run('INSERT INTO documents (id,user_id,kind,title,application_id) VALUES (?,?,?,?,?)', [sentDoc, userId, 'cv_sent', `CV envoyé — ${job.company.name}`, applicationId]);
  const sentCvVersion = uid('dv_');
  q.run('INSERT INTO document_versions (id,document_id,version,file_path,mime,size,sha256,source) VALUES (?,?,?,?,?,?,?,?)', [sentCvVersion, sentDoc, 1, sentCv.path, 'application/pdf', cvBuf.length, sentCv.sha, 'agent']);
  q.run('UPDATE documents SET current_version_id=? WHERE id IN (?,?)', [shotVersion, proofDoc, proofDoc]);
  q.run('UPDATE documents SET current_version_id=? WHERE id=?', [sentCvVersion, sentDoc]);
  let sentLetterVersion: string | null = null;
  if (sentLetter && letterBuf) {
    const ld = uid('dc_');
    sentLetterVersion = uid('dv_');
    q.run('INSERT INTO documents (id,user_id,kind,title,application_id,current_version_id) VALUES (?,?,?,?,?,?)', [ld, userId, 'letter_sent', `Lettre envoyée — ${job.company.name}`, applicationId, sentLetterVersion]);
    q.run('INSERT INTO document_versions (id,document_id,version,file_path,mime,size,sha256,source) VALUES (?,?,?,?,?,?,?,?)', [sentLetterVersion, ld, 1, sentLetter.path, 'application/pdf', letterBuf.length, sentLetter.sha, 'agent']);
  }
  fs.rmSync(tmp, { recursive: true, force: true });

  const confirmation = { kind: ch.channel === 'sandbox' ? 'sandbox' : 'ats', detail: result.reference ? `Référence ${result.reference}` : result.excerpt.slice(0, 160), at: new Date().toISOString(), screenshotVersionId: shotVersion, reference: result.reference, finalUrl: result.finalUrl };
  const manifest = {
    destination: job.applyUrl, connector: ch.connector, cv: { versionId: sentCvVersion, sha256: sentCv.sha }, letter: sentLetterVersion ? { versionId: sentLetterVersion, sha256: sentLetter!.sha } : null,
    answers: dossier.answers.filter((a) => a.answer).map((a) => ({ question: a.question, answer: a.answer })), fields: result.log,
    personalData: ['prénom', 'nom', 'email', 'téléphone', p.profile.city ? 'ville' : null].filter(Boolean),
  };
  q.tx(() => {
    q.run('INSERT INTO submissions (id,application_id,authorization_id,connector,destination,payload_manifest,proof) VALUES (?,?,?,?,?,?,?)', [uid('sb_'), applicationId, auth.id, ch.connector, job.applyUrl, manifest, confirmation]);
    q.run("UPDATE application_authorizations SET consumed_at=datetime('now') WHERE id=?", [auth.id]);
    q.run("UPDATE applications SET submitted_at=datetime('now'), confirmation=?, next_step=? WHERE id=?", [confirmation, L('En attente de réponse du recruteur', 'Waiting for the recruiter'), applicationId]);
  });
  transition(applicationId, 'sent_confirmed', 'agent', L(`Candidature transmise et confirmée par ${ch.channel === 'sandbox' ? 'l\'ATS de test' : job.company.name}`, `Application submitted and confirmed by ${ch.channel === 'sandbox' ? 'the test ATS' : job.company.name}`), { reference: result.reference });
  audit(userId, 'application.submitted', applicationId, { destination: job.applyUrl, connector: ch.connector, hash: auth.dossier_hash });
  q.run("UPDATE activity SET state='done', title=?, detail=? WHERE id=?", [L(`Candidature envoyée à ${job.company.name}`, `Application sent to ${job.company.name}`), `${job.title}${result.reference ? ` · ${result.reference}` : ''}`, act]);
  notify(userId, 'sent', L(`Candidature envoyée à ${job.company.name}`, `Application sent to ${job.company.name}`), job.title, `/app/apply/${applicationId}`);
  q.run("INSERT OR IGNORE INTO badges (user_id,badge) VALUES (?, 'first_sent')", [userId]);
  return { ok: true, reference: result.reference };
}

registerHandler('apply', async (t) => {
  try {
    return await applyHandler(t);
  } catch (e) {
    if (e instanceof BlockedError) {
      const { applicationId } = t.payload;
      const app = q.get<any>('SELECT status,user_id,job_id FROM applications WHERE id=?', [applicationId]);
      if (app && ['authorized', 'sending'].includes(app.status)) {
        transition(applicationId, 'action_required', 'agent', e.action, { reason: e.reason, ...(e.data || {}) });
        q.run('UPDATE applications SET next_step=? WHERE id=?', [e.action, applicationId]);
        if (e.reason === 'unknown_question' && e.data?.questions) {
          q.run('UPDATE applications SET missing=? WHERE id=?', [e.data.questions.map((qq: string) => ({ key: `custom:${crypto.createHash('sha1').update(qq).digest('hex').slice(0, 10)}`, question: qq })), applicationId]);
        }
        const job = getJob(app.job_id)!;
        activity(app.user_id, 'apply', `J'ai besoin de toi · ${job.company.name}`, { detail: e.action, state: 'blocked', link: `/app/apply/${applicationId}` });
        notify(app.user_id, 'action', `J'ai besoin de toi · ${job.company.name}`, e.action, `/app/apply/${applicationId}`);
        const tr = q.get<any>('SELECT result FROM agent_tasks WHERE id=?', [t.id]);
        const actId = json<any>(tr?.result, {})?.activityId;
        if (actId) q.run("UPDATE activity SET state='blocked' WHERE id=?", [actId]);
      }
    }
    throw e;
  }
});

onFinalFailure('apply', (t, err) => {
  const { applicationId } = t.payload;
  const app = q.get<any>('SELECT status,user_id FROM applications WHERE id=?', [applicationId]);
  if (app && ['authorized', 'sending'].includes(app.status)) {
    const msg = `L'envoi a échoué après ${t.max_attempts} tentatives (${err.slice(0, 120)}). Rien n'a été marqué comme envoyé. Tu peux relancer ou envoyer toi-même.`;
    transition(applicationId, 'action_required', 'agent', msg);
    q.run('UPDATE applications SET next_step=? WHERE id=?', [msg, applicationId]);
    activity(app.user_id, 'apply', 'Envoi arrêté', { detail: msg, state: 'blocked', link: `/app/apply/${applicationId}` });
  }
});
