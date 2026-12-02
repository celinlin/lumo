import { Hono } from 'hono';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../env';

/**
 * Sandbox ATS — a local, clearly-labelled TEST employer career site.
 * Its markup mirrors Greenhouse hosted forms (#first_name, #last_name, #email, #phone, #resume, labelled questions),
 * so the very same Apply Agent code path that targets real ATS forms runs end-to-end here.
 * Submissions are stored in data/sandbox/ and never leave this server.
 */
export const sandboxRoutes = new Hono();

export interface SandboxJob { slug: string; company: string; title: string; questions: { id: string; label: string; type: 'text' | 'textarea' | 'select'; required: boolean; options?: string[] }[]; captcha?: boolean }

export const SANDBOX_JOBS: Record<string, SandboxJob> = {};
export function registerSandboxJob(j: SandboxJob) {
  SANDBOX_JOBS[j.slug] = j;
}

const dir = path.join(env.dataDir, 'sandbox');
fs.mkdirSync(dir, { recursive: true });
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const shell = (title: string, body: string) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;background:#f4f5f7;color:#1d2330;margin:0}main{max-width:640px;margin:0 auto;padding:32px 20px}
.bar{background:#fff3c4;color:#5c4a00;padding:10px 16px;font-size:13px;text-align:center;font-weight:600}.card{background:#fff;border-radius:14px;padding:28px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
label{display:block;font-weight:600;font-size:14px;margin:18px 0 6px}input,textarea,select{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #cfd4dc;border-radius:8px;font:inherit}
textarea{min-height:90px}button{margin-top:24px;background:#1d2330;color:#fff;border:0;border-radius:8px;padding:13px 20px;font-weight:700;font-size:15px;cursor:pointer}.muted{color:#5a6372;font-size:14px}</style></head>
<body><div class="bar">ATS DE TEST — environnement de démonstration. Aucune candidature n'est transmise à une vraie entreprise.</div><main>${body}</main></body></html>`;

sandboxRoutes.get('/sandbox/ats/:slug', (c) => {
  const j = SANDBOX_JOBS[c.req.param('slug')];
  if (!j) return c.html(shell('Offre introuvable', '<div class="card"><h1>Cette offre n\'est plus disponible</h1></div>'), 404);
  const q = j.questions
    .map((qq) => {
      const req = qq.required ? ' required aria-required="true"' : '';
      const star = qq.required ? ' *' : '';
      if (qq.type === 'textarea') return `<label for="${qq.id}">${esc(qq.label)}${star}</label><textarea id="${qq.id}" name="${qq.id}"${req}></textarea>`;
      if (qq.type === 'select') return `<label for="${qq.id}">${esc(qq.label)}${star}</label><select id="${qq.id}" name="${qq.id}"${req}><option value="">Sélectionner…</option>${(qq.options || []).map((o) => `<option>${esc(o)}</option>`).join('')}</select>`;
      return `<label for="${qq.id}">${esc(qq.label)}${star}</label><input type="text" id="${qq.id}" name="${qq.id}"${req}>`;
    })
    .join('');
  return c.html(
    shell(
      `${j.title} — ${j.company}`,
      `<div class="card"><p class="muted">${esc(j.company)} · Carrières</p><h1>${esc(j.title)}</h1>
      <form id="application_form" method="post" enctype="multipart/form-data" action="/sandbox/ats/${j.slug}">
      <label for="first_name">Prénom *</label><input id="first_name" name="first_name" required autocomplete="given-name">
      <label for="last_name">Nom *</label><input id="last_name" name="last_name" required autocomplete="family-name">
      <label for="email">Email *</label><input id="email" name="email" type="email" required>
      <label for="phone">Téléphone</label><input id="phone" name="phone" type="tel">
      <label for="resume">CV (PDF) *</label><input id="resume" name="resume" type="file" accept=".pdf,.doc,.docx" required>
      <label for="cover_letter">Lettre de motivation</label><input id="cover_letter" name="cover_letter" type="file" accept=".pdf,.doc,.docx">
      ${q}
      ${j.captcha ? '<div data-sandbox-captcha style="margin-top:20px;padding:16px;border:1px dashed #999;border-radius:8px">Vérification humaine requise (simulation de CAPTCHA)</div>' : ''}
      <label style="font-weight:400"><input type="checkbox" name="consent" required style="width:auto"> J'accepte la politique de confidentialité du recrutement *</label>
      <button type="submit">Envoyer ma candidature</button></form></div>`,
    ),
  );
});

sandboxRoutes.post('/sandbox/ats/:slug', async (c) => {
  const j = SANDBOX_JOBS[c.req.param('slug')];
  if (!j) return c.text('not found', 404);
  const form = await c.req.parseBody({ all: true });
  const missing = ['first_name', 'last_name', 'email'].filter((k) => !form[k]);
  const resume = form.resume as File | undefined;
  if (!resume || typeof resume === 'string' || resume.size === 0) missing.push('resume');
  for (const qq of j.questions) if (qq.required && !form[qq.id]) missing.push(qq.id);
  if (missing.length) return c.html(shell('Erreur', `<div class="card"><div role="alert" class="error">Champs manquants : ${missing.join(', ')}</div></div>`), 422);
  const ref = `SBX-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const record: any = { ref, slug: j.slug, at: new Date().toISOString(), fields: {}, files: {} };
  for (const [k, v] of Object.entries(form)) {
    if (v instanceof File) {
      const buf = Buffer.from(await v.arrayBuffer());
      const f = path.join(dir, `${ref}-${k}-${v.name.replace(/[^\w.-]/g, '_')}`);
      fs.writeFileSync(f, buf);
      record.files[k] = { name: v.name, size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
    } else record.fields[k] = v;
  }
  fs.writeFileSync(path.join(dir, `${ref}.json`), JSON.stringify(record, null, 2));
  return c.html(shell('Candidature reçue', `<div class="card"><h1>Merci pour votre candidature !</h1><p>Votre candidature au poste <strong>${esc(j.title)}</strong> a bien été reçue.</p><p>Référence : <strong>${ref}</strong></p><p class="muted">Ceci est un ATS de test. Rien n'a été transmis à une entreprise réelle.</p></div>`));
});

/** Read-back for tests & for the demo "what the employer received" view. */
sandboxRoutes.get('/sandbox/received/:ref', (c) => {
  const f = path.join(dir, `${c.req.param('ref').replace(/[^\w-]/g, '')}.json`);
  if (!fs.existsSync(f)) return c.json({ error: 'not_found' }, 404);
  return c.json(JSON.parse(fs.readFileSync(f, 'utf8')));
});
