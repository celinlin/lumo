import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { q, uid, json, activity, notify, audit } from '../../db';
import { env } from '../../env';
import { registerHandler, onFinalFailure, BlockedError, type Task } from '../queue';
import { getJob, verifyStillOpen } from '../../engines/jobs';
import { getPassport } from '../../engines/passport';
import { buildDossier, dossierHash, transition, currentContent, logEvent, alreadyApplied } from '../applications';
import { channelFor } from './connectors';
import { apiConnectorForJob } from './apiConnectors';
import { cvPdf, letterPdf, storeFile, browser } from './render';
import { KEY_HINTS, mentionsOtherCountry } from './questions';
import { classifyCheckbox, factSupported, sortAgreed, type Agreed, type CandidateFacts } from './agreements';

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

export interface FillContext {
  firstName: string; lastName: string; email: string; phone: string; city: string; country?: string;
  linkedin?: string; website?: string; currentCompany?: string; currentTitle?: string;
  cvPath: string; letterPath?: string | null; letterText?: string | null;
  answers: { key: string; question: string; answer: string | null }[];
  /** What the profile says, to answer checkboxes that state a fact ("I am authorized to work…"). */
  facts?: CandidateFacts;
}



const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

function answerFor(label: string, ctx: FillContext): string | null {
  const l = norm(label);
  // 1. exact question match (answers the user gave for this very form, remembered on retry)
  for (const a of ctx.answers) if (a.answer && a.question && norm(a.question).slice(0, 40) && l.includes(norm(a.question).slice(0, 40))) return a.answer;
  // 2. known question families
  for (const a of ctx.answers) {
    if (!a.answer || !KEY_HINTS[a.key]?.test(label)) continue;
    // Work authorization is country-specific: a validated answer about France/EU never answers "…to work in the UK/US…".
    if (a.key === 'work_authorization' && mentionsOtherCountry(label)) continue;
    // Visa sponsorship is a different question from authorization: never infer it.
    if (a.key === 'work_authorization' && /sponsor/i.test(label)) continue;
    return a.answer;
  }
  return null;
}

/** Identity fields, recognised by their label in FR/EN (incl. "legal"/"preferred" variants). */
function identityFor(label: string, ctx: FillContext): string | null {
  const l = norm(label).replace(/\*/g, '');
  const full = `${ctx.firstName} ${ctx.lastName}`.trim();
  if (/(first|given|preferred first|legal first) ?name|^prenom|prenom/.test(l)) return ctx.firstName || null;
  if (/(last|family|sur|legal last) ?name|^nom de famille|^nom$|^nom /.test(l)) return ctx.lastName || null;
  if (/^(full )?name$|nom complet|^nom et prenom|^name |_systemfield_name/.test(l)) return full || null;
  if (/e-?mail|courriel/.test(l)) return ctx.email || null;
  if (/phone|telephone|mobile|portable/.test(l)) return ctx.phone || null;
  if (/linkedin/.test(l)) return ctx.linkedin || null;
  if (/(website|portfolio|site web|personal site|github)/.test(l)) return ctx.website || null;
  if (/(current|present|actuel(le)?) (company|employer|entreprise|employeur)|^(company|organisation|organization)$/.test(l)) return ctx.currentCompany || null;
  if (/(current|actuel) (title|role|poste)/.test(l)) return ctx.currentTitle || null;
  if (/^country|^pays/.test(l)) return ctx.country || null;
  if (/(location|city|ville|localisation|ou habites|where are you based)/.test(l) && !/relocat/.test(l)) return ctx.city || null;
  return null;
}

async function detectBlockers(page: any) {
  const captcha = await page.locator('iframe[src*="recaptcha"][title*="challenge" i], iframe[src*="hcaptcha"][title*="challenge" i], iframe[title*="hCaptcha challenge" i], #px-captcha, [data-sandbox-captcha]').first().isVisible().catch(() => false);
  if (captcha) throw new BlockedError('captcha', 'Le site demande une vérification humaine (CAPTCHA). Je te laisse la main : ouvre le lien officiel, tes documents sont prêts.');
  const login = await page.locator('input[type="password"]').first().isVisible().catch(() => false);
  if (login) throw new BlockedError('auth_required', 'Le site demande de se connecter à un compte candidat. Connecte-toi sur le site officiel, puis relance l\'envoi.');
}

/** Where the application form lives for each hosted ATS (posting URL → form URL). */
export function formUrlFor(url: string) {
  try {
    const u = new URL(url);
    if (u.hostname === 'jobs.lever.co' && !/\/apply\/?$/.test(u.pathname)) u.pathname = u.pathname.replace(/\/$/, '') + '/apply';
    if (u.hostname === 'jobs.ashbyhq.com' && !/\/application\/?$/.test(u.pathname)) u.pathname = u.pathname.replace(/\/$/, '') + '/application';
    // Greenhouse boards often redirect to the employer's careers page, where the form sits in an iframe:
    // the official embed URL serves the same form directly.
    const gh = /^(job-boards|boards)(\.eu)?\.greenhouse\.io$/.test(u.hostname) && u.pathname.match(/^\/([^/]+)\/jobs\/(\d+)/);
    if (gh) return `https://${u.hostname.replace(/^boards/, 'job-boards')}/embed/job_app?for=${gh[1]}&token=${gh[2]}`;
    return u.toString();
  } catch {
    return url;
  }
}

/** Label of a form control: <label for>, aria-labelledby, aria-label, wrapping label, or the nearest question container. */
/**
 * Label reader injected into every page as plain JS (addInitScript). Inline arrow functions given to
 * evaluate() get wrapped by the TS toolchain with helpers that don't exist in the page, so the logic lives here.
 */
const LABEL_SCRIPT = String.raw`window.__lumoLabel = function (e) {
  function t(n) { return ((n && (n.innerText || n.textContent)) || '').replace(/\s+/g, ' ').trim(); }
  if (e.id) { var l = document.querySelector('label[for="' + CSS.escape(e.id) + '"]'); if (l && t(l)) return t(l); }
  var by = e.getAttribute('aria-labelledby');
  if (by) { var s = by.split(' ').map(function (id) { return t(document.getElementById(id)); }).join(' ').trim(); if (s) return s; }
  if (e.getAttribute('aria-label')) return e.getAttribute('aria-label');
  var wrap = e.closest('label'); if (wrap && t(wrap)) return t(wrap);
  var box = e.closest('fieldset, [role="group"], .field, .application-question, .select__container, [class*="Field"], [class*="field-entry"], [class*="question" i]');
  var lg = box && box.querySelector('legend, label, [class*="label" i], [class*="title" i]');
  if (lg && t(lg)) return t(lg);
  return e.getAttribute('placeholder') || e.getAttribute('name') || '';
};`;

async function labelOf(el: any): Promise<string> {
  // A plain arrow with no inner named function survives the toolchain; the real logic is the injected script.
  return ((await el.evaluate((e: any) => ((window as any).__lumoLabel ? (window as any).__lumoLabel(e) : ''), undefined, { timeout: 3000 }).catch(() => '')) as string) || '';
}

/** What an ATS confirmation page says once an application is registered (FR/EN). */
export const CONFIRM_RE = /thank you for (applying|your application|your interest)|application (has been |was )?(received|submitted)|we('ve| have) received your application|your application (has been|was) (sent|submitted|received)|candidature (a bien été |a été )?(reçue|envoyée|transmise|enregistrée)|merci pour (ta|votre) candidature/i;

export interface SubmitResult {
  screenshot: string; reference: string | null; finalUrl: string; log: string[]; excerpt: string;
  /** Text of the confirmation observed on the page (form path). */
  confirmText?: string | null; urlChanged?: boolean;
  /** Raw official API response (API path). */
  receipt?: { status: number; body: any } | null;
  /** Checkboxes Lumo ticked for the user because they agree / acknowledge / certify (legal ones flagged). */
  agreed?: Agreed[];
}
export interface ConfirmationProof { kind: 'page' | 'api'; text: string; reference: string | null; finalUrl: string }

/**
 * "sent_confirmed" requires a proof, never an assumption: either the ATS page showed a confirmation message,
 * or the official API answered 2xx with an application id / success flag. Anything else → null (not confirmed).
 */
export function confirmationProof(r: SubmitResult): ConfirmationProof | null {
  if (r.receipt) {
    const b = r.receipt.body || {};
    const id = b.id ?? b.application_id ?? b.applicationId ?? null;
    if (r.receipt.status >= 200 && r.receipt.status < 300 && (id != null || b.success === true || b.ok === true))
      return { kind: 'api', text: `HTTP ${r.receipt.status}${id != null ? ` · id ${id}` : ''}`, reference: r.reference ?? (id != null ? String(id) : null), finalUrl: r.finalUrl };
    return null;
  }
  if (r.confirmText && CONFIRM_RE.test(r.confirmText)) return { kind: 'page', text: r.confirmText, reference: r.reference, finalUrl: r.finalUrl };
  let pathName = '';
  try { pathName = new URL(r.finalUrl).pathname; } catch {}
  if (r.urlChanged && /(confirm|thank|success|merci|submitted)/i.test(pathName)) return { kind: 'page', text: `URL ${pathName}`, reference: r.reference, finalUrl: r.finalUrl };
  return null;
}

/**
 * Generic hosted-form filler for official ATS application forms (Greenhouse, Lever, Ashby, sandbox) and
 * similar. Fills only from validated data; unknown required questions → BlockedError (the user answers once,
 * it's remembered). In rehearsal mode (APPLY_LIVE_SUBMISSIONS=false) it fills everything and stops before submit.
 */
export async function fillAndSubmit(url: string, ctx: FillContext, proofDir: string, opts: { rehearsal?: boolean; beforeSubmit?: () => void | Promise<void> } = {}) {
  const rehearsal = opts.rehearsal ?? !env.apply.liveSubmissions;
  const b = await browser();
  const context = await b.newContext({ locale: 'fr-FR', userAgent: 'Mozilla/5.0 (X11; Linux x86_64) LumoApplyAgent/1.0 (+applying-on-behalf-of-candidate)' });
  await context.addInitScript(LABEL_SCRIPT);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const log: string[] = [];
  let submitted = false;
  try {
    await page.goto(formUrlFor(url), { waitUntil: 'domcontentloaded', timeout: 40000 });
    // Some boards show the posting first and the form behind an "Apply" button.
    if (!(await page.locator('input[type="file"]').count())) {
      const applyBtn = page.locator('a:has-text("Apply for this job"), a:has-text("Apply"), button:has-text("Apply"), a:has-text("Postuler"), button:has-text("Postuler")').first();
      if (await applyBtn.count()) await applyBtn.click().catch(() => {});
    }
    await page.waitForSelector('input[type="file"]', { state: 'attached', timeout: 20000 }).catch(() => {});
    // Form embedded from the official ATS (Greenhouse/Lever/Ashby iframe on the employer's site): open it directly.
    if (!(await page.locator('input[type="file"]').count())) {
      const src = await page.locator('iframe[src*="greenhouse.io"], iframe[src*="lever.co"], iframe[src*="ashbyhq.com"]').first().getAttribute('src').catch(() => null);
      if (src) {
        await page.goto(new URL(src, page.url()).toString(), { waitUntil: 'domcontentloaded', timeout: 40000 });
        await page.waitForSelector('input[type="file"]', { state: 'attached', timeout: 20000 }).catch(() => {});
      }
    }
    await page.waitForTimeout(800);
    await detectBlockers(page);
    // Pin the form by position NOW: some ATS replace the file input once a CV is attached (Greenhouse),
    // so a locator defined by "the form that has a file input" would stop matching after the upload.
    const formIdx: number = await page.evaluate(() => Array.from(document.forms).findIndex((f) => !!f.querySelector('input[type="file"]')));
    const scope = formIdx >= 0 ? page.locator('form').nth(formIdx) : page.locator('body');
    if (!(await scope.locator('input[type="file"]').count())) throw new BlockedError('form_not_found', 'Je ne trouve pas le formulaire de candidature sur la page (site incompatible ou offre fermée).');

    // 1. CV upload — the file input labelled resume/CV, else the first one.
    const files = scope.locator('input[type="file"]');
    let resumeIdx = 0;
    for (let i = 0; i < (await files.count()); i++) {
      const f = files.nth(i);
      const hint = norm(`${await f.getAttribute('id')} ${await f.getAttribute('name')} ${await labelOf(f)}`);
      if (/resume|cv|curriculum|_systemfield_resume/.test(hint)) { resumeIdx = i; break; }
    }
    await files.nth(resumeIdx).setInputFiles(ctx.cvPath).catch(() => { throw new BlockedError('upload_failed', 'Le site a refusé le téléversement du CV. Réessaie ou envoie-le depuis le lien officiel.'); });
    log.push('CV joint');
    // Some ATS parse the CV right after upload and rewrite fields: wait until they're done before filling.
    for (let w = 0; w < 15; w++) {
      const busy = await page.getByText(/analy[sz]ing (your )?resume|parsing|analyse (du|de ton) cv|uploading/i).first().isVisible().catch(() => false);
      if (!busy && w >= 2) break;
      await page.waitForTimeout(800);
    }
    for (let i = 0; i < (await files.count()); i++) {
      if (i === resumeIdx) continue;
      const f = files.nth(i);
      const hint = norm(`${await f.getAttribute('id')} ${await f.getAttribute('name')} ${await labelOf(f)}`);
      if (/cover|motivation|lettre/.test(hint) && ctx.letterPath) { await f.setInputFiles(ctx.letterPath).catch(() => {}); log.push('lettre jointe'); }
    }

    // 2. Every visible text-like control, native select and combobox.
    const unknownRequired: string[] = [];
    const filled: { el: any; value: string; label: string }[] = [];
    const controls = scope.locator('input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="search"]), textarea, select');
    const n = await controls.count();
    for (let i = 0; i < n; i++) {
      try {
      const el = controls.nth(i);
      if (!(await el.count())) continue; // the form re-rendered and this control is gone
      // Technical proxies (react-select "requiredInput", honeypots) are aria-hidden / out of the tab order.
      if ((await el.getAttribute('aria-hidden')) === 'true' || (await el.getAttribute('tabindex')) === '-1') continue;
      const tag = await el.evaluate((e: any) => e.tagName.toLowerCase());
      const role = (await el.getAttribute('role')) || '';
      const isCombo = role === 'combobox' || (await el.getAttribute('aria-autocomplete')) !== null || (await el.getAttribute('aria-haspopup')) === 'listbox';
      // Combobox inputs can be 2–3px wide (the visible part is their container): check the box exists instead.
      const shown = isCombo ? !!(await el.boundingBox().catch(() => null)) : await el.isVisible().catch(() => false);
      if (process.env.LUMO_APPLY_DEBUG) console.log('[fill]', i, tag, role, 'shown=', shown, 'val=', await el.inputValue().catch(() => '?'), 'label=', (await labelOf(el)).slice(0, 50));
      if (!shown) continue;
      const prefilled = !isCombo && tag !== 'select' ? await el.inputValue().catch(() => '') : '';
      const rawLabel = (await labelOf(el)).slice(0, 200);
      const label = rawLabel || (await el.getAttribute('name')) || (await el.getAttribute('id')) || '';
      const required = (await el.getAttribute('required')) !== null || (await el.getAttribute('aria-required')) === 'true' || /\*/.test(label);
      let value = identityFor(label, ctx) ?? identityFor(`${await el.getAttribute('name') || ''}`.replace(/^_systemfield_/, '').replace(/^urls\[(.+)\]$/, '$1'), ctx) ?? answerFor(label, ctx);
      if (!value && /cover letter|lettre de motivation|additional information|informations? compl/i.test(label) && ctx.letterText && tag === 'textarea') value = ctx.letterText;
      // Some ATS pre-fill fields by parsing the CV. Only validated data is sent: a pre-filled value is replaced by
      // the validated one, cleared when optional, and treated as an open question when required.
      if (prefilled && value && prefilled.trim() === value.trim()) continue;
      if (prefilled && !value) {
        if (required) unknownRequired.push(label || '(question sans libellé)');
        else await el.fill('').catch(() => {});
        continue;
      }
      if (!value) { if (required) unknownRequired.push(label || '(question sans libellé)'); continue; }
      try {
        if (tag === 'select') {
          const opts: string[] = (await el.locator('option').allTextContents()).map((o: string) => o.trim());
          // Location dropdowns are often country lists: fall back to the candidate's country.
          const pick = pickOption(opts, value) ?? (ctx.country && /location|country|pays|where/i.test(label) ? pickOption(opts, ctx.country) : null);
          if (pick) await el.selectOption({ label: pick }); else if (required) unknownRequired.push(label);
        } else if (isCombo) {
          await el.click();
          await el.fill(shortForCombo(value));
          await page.waitForTimeout(900);
          const options = page.locator('[role="option"]');
          const texts: string[] = (await options.allTextContents()).map((o: string) => o.trim());
          const pick = pickOption(texts, value);
          if (pick) await options.nth(texts.indexOf(pick)).click();
          else if (texts.length === 1) await options.first().click();
          else { await el.fill(''); if (required) unknownRequired.push(label); continue; }
        } else {
          await el.fill(value);
          filled.push({ el, value, label });
        }
        log.push(`« ${label.replace(/\*/g, '').slice(0, 50)} »`);
      } catch {
        if (required) unknownRequired.push(label);
      }
      } catch { /* control detached mid-render: skip it, the required check below still runs on visible fields */ }
    }

    // 3. Radio groups (yes/no questions) — only from validated answers.
    const groups = await scope.locator('fieldset:has(input[type="radio"]), [role="radiogroup"]').all();
    for (const g of groups) {
      if (!(await g.isVisible().catch(() => false))) continue;
      if (await g.locator('input[type="radio"]:checked').count()) continue;
      const label = ((await g.locator('legend, [class*="label" i]').first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
      const value = answerFor(label, ctx);
      const radios = g.locator('label:has(input[type="radio"]), [role="radio"]');
      const texts: string[] = (await radios.allTextContents()).map((t: string) => t.trim());
      const pick = value ? pickOption(texts, value) : null;
      if (pick) { await radios.nth(texts.indexOf(pick)).click(); log.push(`« ${label.slice(0, 50)} »`); }
      else if (/\*/.test(label) || (await g.locator('input[required]').count())) unknownRequired.push(label || '(question à choix)');
    }

    // 4. Checkboxes, read one by one (agreements.ts). Required agreements are ticked (the user gave them by
    //    authorizing) and recorded; a box stating a fact is ticked only when the profile or a validated answer says
    //    it is true; a fee pauses the send; marketing opt-ins and other choices are never ticked from a guess.
    const agreed: Agreed[] = [];
    let fee: string | null = null;
    const contradicted: string[] = [];
    const boxes = scope.locator('input[type="checkbox"]');
    for (let i = 0; i < (await boxes.count()); i++) {
      try {
        const box = boxes.nth(i);
        if ((await box.getAttribute('aria-hidden')) === 'true') continue;
        if (await box.isChecked().catch(() => false)) continue;
        const shown = await box.evaluate((e: any) => !!(e.offsetParent || (e.closest('label') && e.closest('label').offsetParent) || e.getClientRects().length)).catch(() => false);
        if (!shown) continue;
        const raw = (await labelOf(box)).replace(/\s+/g, ' ').trim().slice(0, 300);
        const label = raw.replace(/\s*\*\s*$/, '').trim();
        const required = (await box.getAttribute('required')) !== null || (await box.getAttribute('aria-required')) === 'true' || /\*\s*$/.test(raw);
        const c = classifyCheckbox(label);
        if (c.kind === 'paid') { if (required) fee = label || 'frais'; continue; }
        if (c.kind === 'optin') continue;
        if (c.kind === 'fact') {
          const v = answerFor(label, ctx);
          let yes: boolean | null = v ? (/^(oui|yes|true|vrai)\b/.test(norm(v)) ? true : /^(non|no|false|faux)\b/.test(norm(v)) ? false : null) : null;
          if (yes === null) yes = factSupported(label, ctx.facts || {});
          if (yes === true) { await box.check({ force: true }); log.push(`« ${label.slice(0, 50)} »`); }
          else if (required && yes === false) contradicted.push(label);
          else if (required) unknownRequired.push(label || '(case à cocher)');
          continue;
        }
        if (c.kind === 'agreement') {
          if (!required) continue; // optional agreements stay the user's choice
          await box.check({ force: true });
          agreed.push({ label: label || '(accord sans libellé)', legal: c.legal });
          continue;
        }
        if (required) unknownRequired.push(label || '(case à cocher)');
      } catch { /* box re-rendered: the required check on submit still applies */ }
    }
    if (fee) throw new BlockedError('paid', `Le formulaire demande un paiement (« ${fee.slice(0, 120)} »). Lumo ne paie jamais rien : envoie-la toi-même si tu le souhaites.`, { filled: log });
    if (contradicted.length) throw new BlockedError('fact_false', `Le formulaire exige de cocher ${contradicted.map((l) => `« ${l.slice(0, 120)} »`).join(', ')}, et ton profil dit le contraire. Je ne coche pas une affirmation fausse : vérifie ton profil ou envoie toi-même.`, { questions: contradicted, filled: log });
    log.push(...sortAgreed(agreed).map((a) => `accepté pour toi${a.legal ? ' (juridique)' : ''} : « ${a.label.slice(0, 60)} »`));

    if (unknownRequired.length) {
      const uniq = [...new Set(unknownRequired.map((l) => l.replace(/\s*\*\s*$/, '').trim()))];
      throw new BlockedError('unknown_question', `Le formulaire pose ${uniq.length} question${uniq.length > 1 ? 's' : ''} obligatoire${uniq.length > 1 ? 's' : ''} à laquelle je n'ai pas encore de réponse : ${uniq.map((l) => `« ${l} »`).join(', ')}. Réponds une fois, je m'en souviendrai.`, { questions: uniq, filled: log });
    }

    // Verify: a late script (CV parsing, re-render) must not have emptied what we typed.
    await page.waitForTimeout(600);
    for (const f of filled) {
      const v = await f.el.inputValue().catch(() => null);
      if (v === '') await f.el.fill(f.value).catch(() => {});
    }

    await detectBlockers(page);
    // Submit buttons are not always type=submit nor inside the <form> (Ashby, Lever): find them by their accessible name.
    let submit = page.getByRole('button', { name: /submit( your)? application|envoyer (ma|la) candidature|soumettre|^submit$|^envoyer$|^postuler$/i }).last();
    if (!(await submit.count())) submit = scope.locator('button[type="submit"], input[type="submit"]').last();
    if (!(await submit.count())) throw new BlockedError('no_submit', 'Je ne trouve pas le bouton d\'envoi : formulaire non compatible.');

    if (rehearsal) {
      const shot = path.join(proofDir, `rehearsal-${Date.now()}.png`);
      await page.screenshot({ path: shot, fullPage: true });
      throw new BlockedError('rehearsal', 'Répétition : j\'ai rempli le formulaire officiel mais je n\'ai rien envoyé (l\'envoi réel est désactivé sur ce serveur).', { screenshot: shot, filled: log, agreed: sortAgreed(agreed) });
    }

    // Last gate, right before the click: authorization still valid for this exact dossier, and a persistent
    // "submit started" marker so that a crash or a retry can never produce a second submission.
    await opts.beforeSubmit?.();
    const startUrl = page.url();
    await Promise.all([page.waitForLoadState('domcontentloaded').catch(() => {}), submit.click()]);
    submitted = true;
    // Confirmation must be observed, otherwise we do NOT claim success.
    const confirmed = await page
      .waitForFunction((re: string) => new RegExp(re, 'i').test(document.body.innerText) || /confirmation|thank/i.test(location.pathname), CONFIRM_RE.source, { timeout: 30000 })
      .then(() => true)
      .catch(() => false);
    await detectBlockers(page);
    const shot = path.join(proofDir, `proof-${Date.now()}.png`);
    await page.screenshot({ path: shot, fullPage: true });
    if (!confirmed) {
      const errs = (await page.locator('[role="alert"], .error, .field-error, [class*="error" i]').allTextContents().catch(() => [])).join(' ').replace(/\s+/g, ' ').trim();
      throw new BlockedError('no_confirmation', `J'ai cliqué sur Envoyer mais le site n'a pas confirmé${errs ? ` (message : ${errs.slice(0, 160)})` : ''}. Rien n'est marqué comme envoyé.`, { screenshot: shot });
    }
    const bodyText: string = await page.evaluate(() => document.body.innerText);
    const reference = bodyText.match(/(r[ée]f[ée]rence|reference|confirmation)\s*(n[°o]\.?|#|:)?\s*([A-Z0-9-]{5,})/i)?.[3] || null;
    const confirmText = bodyText.match(CONFIRM_RE)?.[0] || null;
    const finalUrl = page.url();
    return { screenshot: shot, reference, finalUrl, log, excerpt: bodyText.slice(0, 400), confirmText, urlChanged: finalUrl !== startUrl, receipt: null as any, agreed: sortAgreed(agreed) };
  } catch (e) {
    // After the click we can't know for sure whether the site registered it: never retry automatically (no duplicates).
    if (submitted && !(e instanceof BlockedError)) throw new BlockedError('uncertain', 'Le formulaire a été soumis mais la réponse du site n\'a pas pu être lue. Vérifie tes emails avant de relancer : je ne renvoie pas automatiquement pour éviter un doublon.');
    throw e;
  } finally {
    await context.close();
  }
}

/** Pick the option matching a validated answer: yes/no semantics first, then text containment. */
function pickOption(options: string[], value: string): string | null {
  const v = norm(value);
  const clean = options.filter((o) => o && !/^(select|choisir|sélectionner|please select|--)/i.test(o));
  const yes = /^(oui|yes|y|true)\b/.test(v) || /(autoris|authori[sz]ed|citoyen|citizen|nationalite)/.test(v);
  const no = /^(non|no|n|false)\b/.test(v);
  if (yes || no) {
    const hit = clean.find((o) => (yes ? /^(oui|yes)\b/i : /^(non|no)\b/i).test(o.trim()));
    if (hit) return hit;
  }
  return clean.find((o) => norm(o) === v) || clean.find((o) => norm(o).includes(v) || v.includes(norm(o))) || null;
}
const shortForCombo = (v: string) => v.split(/[,(—-]/)[0].trim().slice(0, 40);

/**
 * Gate right before the irreversible step. Re-reads the authorization (the user may have revoked it or edited the
 * dossier while the form was being filled) and records, atomically, that submission has started.
 */
export function markSubmitStarted(applicationId: string, authId: string, hash: string, L: (a: string, b: string) => string) {
  q.tx(() => {
    const a = q.get<any>('SELECT revoked_at, consumed_at, submit_started_at FROM application_authorizations WHERE id=?', [authId]);
    if (!a || a.revoked_at || a.consumed_at) throw new BlockedError('revoked', L('Ton autorisation a été retirée pendant la préparation de l\'envoi. Rien n\'est parti.', 'Your authorization was withdrawn while I was getting ready. Nothing was sent.'));
    if (a.submit_started_at) throw new BlockedError('uncertain', L('Un envoi est déjà en cours pour ce dossier. Je ne clique pas une deuxième fois.', 'A submission is already under way for this dossier. I will not click twice.'));
    if (dossierHash(buildDossier(applicationId)) !== hash) throw new BlockedError('hash_mismatch', L('Le dossier a changé depuis ton accord. Rien n\'est parti : revalide-le.', 'The dossier changed since you approved it. Nothing was sent: approve it again.'));
    q.run("UPDATE application_authorizations SET submit_started_at=datetime('now') WHERE id=?", [authId]);
  });
}

export async function applyHandler(t: Task) {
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
  // (2b) a previous attempt already clicked "submit" (crash, timeout, retry): never click again automatically.
  if (auth.submit_started_at) throw new BlockedError('uncertain', L('Une tentative d\'envoi a déjà eu lieu pour ce dossier et je n\'ai pas pu lire la réponse du site. Regarde tes emails : si tu n\'as rien reçu, relance l\'envoi toi-même. Je ne renvoie jamais seul, pour éviter un doublon.', 'A sending attempt already happened for this dossier and I could not read the site\'s answer. Check your emails: if nothing arrived, retry yourself. I never resend on my own, to avoid a duplicate.'));
  // (2c) already applied to this offer (same URL in the ledger, or the same offer seen on another source)
  const prior = alreadyApplied(userId, job, applicationId);
  if (prior) throw new BlockedError('already_applied', L(`Tu as déjà postulé à cette offre (envoi du ${prior.at.slice(0, 10)}). Je n'envoie rien de plus.`, `You already applied to this offer (sent on ${prior.at.slice(0, 10)}). I am not sending anything more.`), { applicationId: prior.applicationId });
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
  // The CV attached is the AUTHORIZED version (snapshot taken at authorization; its hash equals the current one).
  const snap = json<any>(auth.snapshot, null);
  const cvContent: CvDocument = snap?.cv?.document || currentContent<CvDocument>(app.cv_doc_id)!.content;
  const cvDoc = { content: cvContent };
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
    facts: {
      workAuthorization: p.profile.workAuthorization,
      corpus: [...p.skills.map((s) => s.name), ...p.items.map((i: any) => `${i.title} ${i.description || ''}`), ...p.experiences.flatMap((e) => [e.description || '', ...e.achievements])].join('\n'),
    },
  };
  // ── Official application API (employer key) — tried before any browser path. Same guarantees: confirmation or BlockedError.
  const beforeSubmit = () => markSubmitStarted(applicationId, auth.id, auth.dossier_hash, L);
  const apiConn = apiConnectorForJob(job.id);
  const result: SubmitResult = apiConn
    ? await (async () => {
        beforeSubmit();
        let r;
        try {
          r = await apiConn.conn.submit(apiConn.ref, apiConn.apiKey, { ...fillCtx, answerFor: (label: string) => answerFor(label, fillCtx) });
        } catch (e) {
          if (e instanceof BlockedError) throw e;
          // The request may have reached the API: same rule as a clicked form, no automatic resend.
          throw new BlockedError('uncertain', L('La demande d\'envoi est partie mais la réponse de l\'API n\'a pas pu être lue. Vérifie tes emails avant de relancer : je ne renvoie pas seul.', 'The request went out but the API answer could not be read. Check your emails before retrying: I never resend on my own.'));
        }
        const shot = path.join(tmp, `receipt-${Date.now()}.png`);
        await receiptPng(shot, { connector: apiConn.conn.label, company: job.company.name, title: job.title, reference: r.reference, at: new Date().toISOString(), fields: r.log, response: r.receipt });
        return { screenshot: shot, reference: r.reference, finalUrl: r.finalUrl, log: r.log, excerpt: r.excerpt, receipt: r.receipt };
      })()
    : await fillAndSubmit(target, fillCtx, tmp, { rehearsal: ch.channel === 'sandbox' ? false : undefined, beforeSubmit }); // the test ATS is ours: always a real submit
  const proof = confirmationProof(result);
  if (!proof) throw new BlockedError('no_confirmation', L('J\'ai envoyé le formulaire mais le site n\'a montré aucune confirmation. Rien n\'est marqué comme envoyé. Vérifie tes emails avant de relancer.', 'I submitted the form but the site showed no confirmation. Nothing is marked as sent. Check your emails before retrying.'), { screenshot: result.screenshot });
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

  const confirmation = { kind: ch.channel === 'sandbox' ? 'sandbox' : proof.kind === 'api' ? 'api' : 'ats', detail: result.reference ? `Référence ${result.reference}` : proof.text.slice(0, 160), at: new Date().toISOString(), screenshotVersionId: shotVersion, reference: result.reference, finalUrl: result.finalUrl, proof };
  const manifest = {
    destination: job.applyUrl, connector: ch.connector, cv: { versionId: sentCvVersion, sha256: sentCv.sha }, letter: sentLetterVersion ? { versionId: sentLetterVersion, sha256: sentLetter!.sha } : null,
    answers: dossier.answers.filter((a) => a.answer).map((a) => ({ question: a.question, answer: a.answer })), fields: result.log,
    // Everything accepted on the user's behalf, legal agreements (arbitration, background check, non-compete…) first.
    agreed: sortAgreed([
      ...(result.agreed || []),
      ...dossier.answers.filter((a) => a.answer && /^(oui|yes|i (agree|accept)|j'accepte)/i.test(a.answer) && classifyCheckbox(a.question).kind === 'agreement').map((a) => ({ label: a.question, legal: classifyCheckbox(a.question).legal })),
    ]),
    letterText: dossier.letterText, dossierHash: auth.dossier_hash, authorizationId: auth.id,
    personalData: ['prénom', 'nom', 'email', 'téléphone', p.profile.city ? 'ville' : null].filter(Boolean),
  };
  q.tx(() => {
    q.run('INSERT INTO submissions (id,application_id,authorization_id,connector,destination,payload_manifest,proof) VALUES (?,?,?,?,?,?,?)', [uid('sb_'), applicationId, auth.id, ch.connector, job.applyUrl, manifest, confirmation]);
    q.run("UPDATE application_authorizations SET consumed_at=datetime('now') WHERE id=?", [auth.id]);
    q.run("UPDATE applications SET submitted_at=datetime('now'), confirmation=?, next_step=? WHERE id=?", [confirmation, L('En attente de réponse du recruteur', 'Waiting for the recruiter'), applicationId]);
  });
  transition(applicationId, 'sent_confirmed', 'agent', L(`C'est envoyé. ${ch.channel === 'sandbox' ? 'L\'ATS de test' : job.company.name} a confirmé la réception.`, `Sent. ${ch.channel === 'sandbox' ? 'The test ATS' : job.company.name} confirmed receipt.`), { reference: result.reference, proof });
  audit(userId, 'application.submitted', applicationId, { destination: job.applyUrl, connector: ch.connector, hash: auth.dossier_hash });
  q.run("UPDATE activity SET state='done', title=?, detail=? WHERE id=?", [L(`C'est envoyé à ${job.company.name}.`, `Sent to ${job.company.name}.`), `${job.title}${result.reference ? ` · ${result.reference}` : ''}`, act]);
  notify(userId, 'sent', L(`C'est envoyé à ${job.company.name}.`, `Sent to ${job.company.name}.`), job.title, `/app/apply/${applicationId}`);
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
