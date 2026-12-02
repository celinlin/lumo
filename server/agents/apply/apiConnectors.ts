import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { q } from '../../db';
import { env } from '../../env';
import { BlockedError } from '../queue';
import { UA } from '../../sources/http';

/**
 * Official application APIs. Both require an API key that only the EMPLOYER can issue:
 *  - Greenhouse Job Board API: POST /v1/boards/{board}/jobs/{id} (HTTP Basic, key as username)
 *  - Lever Postings API:       POST /v0/postings/{site}/{postingId}/apply?key=…
 * Keys are stored per board, encrypted at rest (AES-256-GCM), and are never shown again after saving.
 * Without a key the connector is "needs_credentials" and the job keeps its other channel (sandbox / assisted / browser form).
 */

const KEY = crypto.createHash('sha256').update(`board-credentials:${env.secret}`).digest();
export function encryptSecret(plain: string) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
}
function decryptSecret(s: string) {
  const [iv, tag, enc] = s.split('.').map((x) => Buffer.from(x, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

export interface ApplyContext {
  firstName: string; lastName: string; email: string; phone: string; city: string; linkedin?: string; website?: string;
  cvPath: string; letterPath?: string | null; letterText?: string | null;
  answers: { key: string; question: string; answer: string | null }[];
  answerFor: (label: string) => string | null;
}
export interface ApiResult { reference: string | null; finalUrl: string; log: string[]; excerpt: string; receipt: any }

export interface ApplyApiConnector {
  id: 'greenhouse-api' | 'lever-api' | 'lba-api';
  label: string;
  /** short name shown to users ("Envoi direct · …") */
  short?: string;
  ats: 'greenhouse' | 'lever' | 'lba';
  requires: string;
  submit(ref: Record<string, any>, apiKey: string, ctx: ApplyContext): Promise<ApiResult>;
}

function fileBlob(p: string, type: string) {
  return new Blob([fs.readFileSync(p)], { type });
}

async function post(url: string, form: FormData, headers: Record<string, string> = {}) {
  const r = await fetch(url, { method: 'POST', body: form, headers: { 'user-agent': UA, ...headers }, signal: AbortSignal.timeout(45000) });
  const text = await r.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
}

export const greenhouseApi: ApplyApiConnector = {
  id: 'greenhouse-api', label: 'Greenhouse — Job Board API', ats: 'greenhouse',
  requires: 'Clé « Job Board API » fournie par l\'employeur (Greenhouse › Configure › Dev Center › API Credential Management).',
  async submit(ref, apiKey, ctx) {
    const { board, jobId } = ref;
    // The job's own question list tells us exactly which fields are required.
    const jr = await fetch(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${jobId}?questions=true`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
    if (jr.status === 404) throw new BlockedError('expired', 'L\'offre n\'est plus en ligne. Rien n\'a été envoyé.');
    const job: any = await jr.json();
    const form = new FormData();
    const log: string[] = [];
    const unknown: string[] = [];
    for (const qn of job.questions || []) {
      for (const f of qn.fields || []) {
        const name: string = f.name;
        let value: string | Blob | null = null;
        if (name === 'first_name') value = ctx.firstName;
        else if (name === 'last_name') value = ctx.lastName;
        else if (name === 'email') value = ctx.email;
        else if (name === 'phone') value = ctx.phone || null;
        else if (name === 'resume') value = fileBlob(ctx.cvPath, 'application/pdf');
        else if (name === 'cover_letter') value = ctx.letterPath ? fileBlob(ctx.letterPath, 'application/pdf') : null;
        else if (name === 'resume_text' || name === 'cover_letter_text') value = name === 'cover_letter_text' ? ctx.letterText || null : null;
        else if (/linkedin/i.test(qn.label)) value = ctx.linkedin || null;
        else if (/website|portfolio/i.test(qn.label)) value = ctx.website || null;
        else {
          const ans = ctx.answerFor(qn.label || '');
          if (ans && (f.type === 'multi_value_single_select' || f.type === 'multi_value_multi_select')) {
            const yes = /^(oui|yes|y|true)\b/i.test(ans) || /autoris|authori[sz]ed|citizen/i.test(ans);
            const opt = (f.values || []).find((v: any) => (yes ? /^(yes|oui)/i : /^(no|non)/i).test(String(v.label)));
            value = opt ? String(opt.value) : null;
          } else value = ans;
        }
        if (value != null && value !== '') {
          if (value instanceof Blob) form.append(name, value, name === 'resume' ? path.basename(ctx.cvPath) : 'cover_letter.pdf');
          else form.append(name, value);
          log.push(`champ ${qn.label || name}`);
        } else if (qn.required && !['resume_text', 'cover_letter_text'].includes(name)) unknown.push(qn.label || name);
      }
    }
    if (unknown.length) throw new BlockedError('unknown_question', `Le formulaire pose ${unknown.length} question(s) obligatoire(s) sans réponse validée : ${unknown.map((l) => `« ${l} »`).join(', ')}.`, { questions: unknown });
    const r = await post(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${jobId}`, form, { authorization: `Basic ${Buffer.from(`${apiKey}:`).toString('base64')}` });
    if (r.status === 401 || r.status === 403) throw new BlockedError('auth_required', 'La clé API de l\'employeur a été refusée. Vérifie-la dans l\'administration.');
    if (r.status >= 400) throw new BlockedError('no_confirmation', `Greenhouse a refusé la candidature (${r.status}${r.json?.error ? ` : ${String(r.json.error).slice(0, 140)}` : ''}). Rien n'est marqué comme envoyé.`);
    if (!r.json?.success && r.status !== 200) throw new BlockedError('no_confirmation', 'Pas de confirmation de Greenhouse. Rien n\'est marqué comme envoyé.');
    return { reference: r.json?.application_id ? String(r.json.application_id) : null, finalUrl: job.absolute_url, log, excerpt: 'Greenhouse Job Board API : candidature acceptée', receipt: { status: r.status, body: r.json ?? r.text.slice(0, 500) } };
  },
};

export const leverApi: ApplyApiConnector = {
  id: 'lever-api', label: 'Lever — Postings API', ats: 'lever',
  requires: 'Clé « Postings API » fournie par l\'employeur (Lever › Settings › Integrations and API › API Credentials).',
  async submit(ref, apiKey, ctx) {
    const { site, postingId } = ref;
    const form = new FormData();
    form.append('name', `${ctx.firstName} ${ctx.lastName}`.trim());
    form.append('email', ctx.email);
    if (ctx.phone) form.append('phone', ctx.phone);
    if (ctx.city) form.append('location', ctx.city);
    form.append('resume', fileBlob(ctx.cvPath, 'application/pdf'), path.basename(ctx.cvPath));
    if (ctx.letterText) form.append('comments', ctx.letterText);
    if (ctx.linkedin) form.append('urls[LinkedIn]', ctx.linkedin);
    if (ctx.website) form.append('urls[Portfolio]', ctx.website);
    form.append('consent[store]', 'true');
    const r = await post(`https://api.lever.co/v0/postings/${site}/${postingId}/apply?key=${encodeURIComponent(apiKey)}`, form);
    if (r.status === 401 || r.status === 403) throw new BlockedError('auth_required', 'La clé API de l\'employeur a été refusée. Vérifie-la dans l\'administration.');
    if (r.status === 404) throw new BlockedError('expired', 'L\'offre n\'est plus en ligne. Rien n\'a été envoyé.');
    if (r.status >= 400 || !r.json?.ok) throw new BlockedError('no_confirmation', `Lever a refusé la candidature (${r.status}${r.json?.error ? ` : ${String(r.json.error).slice(0, 140)}` : ''}). Rien n'est marqué comme envoyé.`);
    return { reference: r.json?.applicationId ? String(r.json.applicationId) : null, finalUrl: `https://jobs.lever.co/${site}/${postingId}`, log: ['nom', 'email', 'CV', ctx.letterText ? 'lettre' : ''].filter(Boolean), excerpt: 'Lever Postings API : candidature acceptée', receipt: { status: r.status, body: r.json } };
  },
};

/**
 * La bonne alternance — official State API that transmits the application (contact details + CV + message)
 * to the recruiter by email. Requires the `applications:write` habilitation on the organisation's key.
 * With a SANDBOX key (LBA_SANDBOX=true), everything goes to LBA's staging: nothing reaches a real employer.
 */
export const lbaApi: ApplyApiConnector = {
  id: 'lba-api', label: 'La bonne alternance — API candidature', short: 'La bonne alternance', ats: 'lba',
  requires: 'Clé API (LBA_API_KEY) avec l\'habilitation « applications:write » (automatique en bac à sable ; en production, à demander à contact-api@labonnealternance.apprentissage.beta.gouv.fr).',
  async submit(ref, apiKey, ctx) {
    if (!ref.recipientId) throw new BlockedError('form_not_found', 'Cette offre ne peut pas recevoir de candidature par La bonne alternance. Utilise le lien officiel.');
    const body = {
      applicant_first_name: ctx.firstName.slice(0, 50),
      applicant_last_name: ctx.lastName.slice(0, 50),
      applicant_email: ctx.email,
      applicant_phone: ctx.phone,
      applicant_attachment_name: path.basename(ctx.cvPath).replace(/[^\w.-]/g, '_').replace(/\.pdf$/i, '') + '.pdf',
      applicant_attachment_content: fs.readFileSync(ctx.cvPath).toString('base64'),
      applicant_message: ctx.letterText || null,
      recipient_id: ref.recipientId,
      applicant_contract_start: (() => { const a = ctx.answerFor('date de début disponibilités'); return a ? [a.slice(0, 80)] : null; })(),
    };
    if (!body.applicant_phone) throw new BlockedError('unknown_question', 'La bonne alternance exige un numéro de téléphone. Ajoute-le à ton profil, puis relance.', { questions: ['Téléphone'] });
    const base = process.env.LBA_BASE_URL || 'https://api.apprentissage.beta.gouv.fr/api';
    const r = await fetch(`${base}/job/v1/apply`, { method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
    const text = await r.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    if (r.status === 401) throw new BlockedError('auth_required', 'La clé La bonne alternance a été refusée. Vérifie-la dans l\'administration.');
    if (r.status === 403) throw new BlockedError('auth_required', 'La clé La bonne alternance n\'a pas l\'habilitation « applications:write ». Elle se demande à contact-api@labonnealternance.apprentissage.beta.gouv.fr.');
    if (r.status === 404) throw new BlockedError('expired', 'L\'offre n\'est plus disponible sur La bonne alternance. Rien n\'a été envoyé.');
    if (r.status === 409) throw new BlockedError('no_confirmation', 'La bonne alternance indique que tu as déjà postulé à cette offre. Rien de nouveau n\'a été envoyé.');
    if (r.status === 419 || r.status === 429) throw new Error('lba_rate_limited'); // retried by the queue with backoff
    if (r.status >= 400 || !json?.id) throw new BlockedError('no_confirmation', `La bonne alternance a refusé la candidature (${r.status}${json?.message ? ` : ${String(json.message).slice(0, 140)}` : ''}). Rien n\'est marqué comme envoyé.`);
    const sandbox = process.env.LBA_SANDBOX === 'true';
    return {
      reference: String(json.id), finalUrl: ref.url || 'https://labonnealternance.apprentissage.beta.gouv.fr',
      log: ['prénom', 'nom', 'email', 'téléphone', 'CV', ctx.letterText ? 'message' : ''].filter(Boolean),
      excerpt: sandbox ? 'La bonne alternance (bac à sable) : candidature acceptée par l\'environnement de test' : 'La bonne alternance : candidature transmise au recruteur',
      receipt: { status: r.status, body: json, environment: sandbox ? 'sandbox' : 'production' },
    };
  },
};

export const APPLY_APIS = [greenhouseApi, leverApi, lbaApi];

/** Board + key for a job, when the employer has provided one. */
export function apiConnectorForJob(jobId: string): { conn: ApplyApiConnector; ref: Record<string, any>; apiKey: string; boardId: string } | null {
  const j = q.get<any>('SELECT ats_type, ats_ref, board_id, apply_url FROM jobs WHERE id=?', [jobId]);
  if (!j) return null;
  let ref: any = {};
  try { ref = JSON.parse(j.ats_ref || '{}'); } catch {}
  // La bonne alternance: platform-wide key, per-offer recipient id.
  if (j.ats_type === 'lba') {
    if (!process.env.LBA_API_KEY || !ref.recipientId) return null;
    return { conn: lbaApi, ref: { ...ref, url: j.apply_url }, apiKey: process.env.LBA_API_KEY, boardId: '' };
  }
  if (!['greenhouse', 'lever'].includes(j.ats_type)) return null;
  const boardId = j.board_id || q.get<any>('SELECT id FROM scout_boards WHERE ats=? AND token=?', [j.ats_type, ref.board || ref.site])?.id;
  if (!boardId) return null;
  const cred = q.get<any>('SELECT kind, secret_enc FROM board_credentials WHERE board_id=?', [boardId]);
  if (!cred) return null;
  const conn = APPLY_APIS.find((a) => a.ats === j.ats_type && a.id === cred.kind);
  if (!conn) return null;
  try {
    return { conn, ref, apiKey: decryptSecret(cred.secret_enc), boardId };
  } catch {
    return null;
  }
}

export function saveBoardCredential(boardId: string, kind: 'greenhouse-api' | 'lever-api', apiKey: string) {
  q.run('INSERT OR REPLACE INTO board_credentials (board_id,kind,secret_enc) VALUES (?,?,?)', [boardId, kind, encryptSecret(apiKey)]);
}
export function deleteBoardCredential(boardId: string) {
  q.run('DELETE FROM board_credentials WHERE board_id=?', [boardId]);
}
