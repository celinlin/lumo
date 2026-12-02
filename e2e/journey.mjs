/**
 * End-to-end critical journey, in a real browser, against a running app (npm run dev):
 * Signup → onboarding with CV import → Discover → swipe right → personalization → preview → checkbox → authorization
 * → real submission (sandbox ATS) → confirmation → tracking. Plus the blocked paths (CAPTCHA, unknown question).
 * Usage: BASE=http://localhost:5173 npm run e2e
 */
import { chromium } from './pw.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:5173';
const H = { 'x-requested-with': 'lumo' };
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) failures++; };
fs.mkdirSync('e2e/screens', { recursive: true });
if (!fs.existsSync('e2e/cv-lea.pdf')) await import('./make-cv.mjs');

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n) => page.screenshot({ path: `e2e/screens/${n}.png` });
const apps = async () => { const r = await page.request.get(`${BASE}/api/applications`, { headers: H }); const j = await r.json(); return j.items || j; };
const waitFor = async (pred, s = 60) => { for (let i = 0; i < s; i++) { const a = await apps(); if (pred(a)) return a; await page.waitForTimeout(1000); } return apps(); };

// 1. Landing → signup
await page.goto(`${BASE}/`);
const h1 = page.getByRole('heading', { level: 1 }).first();
await h1.waitFor({ state: 'visible', timeout: 10000 });
ok(true, `landing hero visible (“${(await h1.innerText()).replace(/\s+/g, ' ')}”)`);
await page.getByRole('link', { name: /Commencer gratuitement/i }).first().click();
await page.getByLabel('Prénom et nom').fill('Léa Martin');
await page.getByLabel('Email').fill(`lea${Date.now()}@example.com`);
await page.getByLabel('Mot de passe', { exact: true }).fill('motdepasse-solide-42');
await page.getByRole('checkbox').first().click();
await page.getByRole('button', { name: 'Créer mon compte' }).click();
await page.waitForURL('**/onboarding', { timeout: 15000 });
ok(true, 'signup → onboarding');

// 2. Onboarding with CV import
await page.getByRole('button', { name: "C'est parti" }).click();
await page.getByText("Changer d'entreprise").first().click();
await page.getByRole('button', { name: /^Continuer/ }).last().click();
await page.locator('input[type=file]').first().setInputFiles('e2e/cv-lea.pdf');
await page.getByRole('button', { name: 'Valider et enregistrer' }).waitFor({ timeout: 20000 });
ok(await page.getByText('Groupe Altitude').first().isVisible(), 'CV extracted (experience detected)');
await shot('j-import');
await page.getByRole('button', { name: 'Valider et enregistrer' }).click();
await page.waitForTimeout(1200);
for (let i = 0; i < 8 && !page.url().includes('/app/'); i++) {
  const btn = page.getByRole('button', { name: /^(Continuer|Voir mes offres|Découvrir|Terminer|C'est parti|Commencer)/ }).last();
  await (await btn.count() ? btn : page.getByRole('button', { name: /Passer/ }).last()).click({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1500);
}
await page.waitForURL('**/app/discover', { timeout: 15000 });
ok(true, 'onboarding → discover');

// 3. Discover: swipe right with a real drag gesture
await page.getByText('Chef de projet digital').first().waitFor({ timeout: 20000 });
await shot('j-discover');
const card = page.locator('[aria-roledescription="carousel"] [aria-label*="Atelier"]').first();
const box = await card.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + box.width / 2 + i * 25, box.y + box.height / 2 + i * 2, { steps: 2 });
await page.mouse.up();
let a = await waitFor((x) => x.some((y) => y.status === 'pending_review'), 40);
ok(a.some((y) => y.status === 'pending_review'), 'swipe right → dossier prepared (pending_review), nothing sent');
ok(!a.some((y) => /sent/.test(y.status)), 'liking never sends');

// 4. Review: fill missing info, preview CV
await page.goto(`${BASE}/app/apply`);
await page.getByText('Chef de projet digital').first().click();
const inputs = page.locator('main input[type=text], main textarea');
await page.waitForTimeout(1200);
if (await inputs.count()) {
  await inputs.nth(0).fill('Disponible sous 1 mois');
  if ((await inputs.count()) > 1) await inputs.nth(1).fill('Oui — nationalité française');
  await page.getByRole('button', { name: 'Enregistrer' }).first().click();
  await page.waitForTimeout(1500);
}
await page.getByRole('tab', { name: 'CV' }).or(page.getByRole('button', { name: 'CV', exact: true })).first().click();
await page.waitForTimeout(800);
await shot('j-review-cv');

// 5. Checkbox (unchecked by default) → authorize → confirmation sheet
await page.goto(`${BASE}/app/apply`);
const cb = page.getByRole('checkbox').first();
ok((await cb.getAttribute('aria-checked')) === 'false', 'checkbox unchecked by default');
await cb.click();
await page.getByRole('button', { name: /Autoriser l'envoi de 1 candidature/ }).click();
await page.locator('[role="dialog"]').getByText('Atelier Nova').first().waitFor();
await shot('j-confirm');
await page.locator('[role="dialog"]').getByRole('button', { name: /autoriser l'envoi/i }).last().click();

// 6. Real execution on the sandbox ATS → confirmation with reference
a = await waitFor((x) => x.some((y) => ['sent_confirmed', 'action_required'].includes(y.status)), 90);
const sent = a.find((y) => y.status === 'sent_confirmed');
ok(!!sent, `application submitted & confirmed (${sent?.confirmation?.detail || a.map((y) => y.status)})`);
const ref = sent?.confirmation?.detail?.match(/SBX-\w+/)?.[0];
if (ref) {
  const rec = await (await page.request.get(`${BASE}/sandbox/received/${ref}`)).json();
  ok(rec.files?.resume?.size > 10000, `employer side received the tailored CV PDF (${rec.files?.resume?.size} bytes)`);
  ok(rec.fields?.question_start === 'Disponible sous 1 mois', 'employer side received the validated answers');
}

// 7. Tracking
await page.goto(`${BASE}/app/activity`);
await page.getByText(/Candidature transmise/).first().waitFor({ timeout: 10000 });
ok(true, 'activity feed shows the confirmed submission');
await shot('j-activity');

// 8. Blocked paths: CAPTCHA and an unknown required question must stop, never "sent"
const disc = await (await page.request.get(`${BASE}/api/discover?limit=40`, { headers: H })).json();
const find = (re) => (disc.cards || []).find((c) => re.test(c.company.name));
for (const [re, label] of [[/Quartz/, 'CAPTCHA'], [/Maison Or/, 'unknown question']]) {
  const c = find(re);
  if (!c) { ok(false, `${label}: demo card not found`); continue; }
  const sw = await (await page.request.post(`${BASE}/api/swipe`, { headers: H, data: { jobId: c.id, action: 'like' } })).json();
  const appId = sw.applicationId;
  await waitFor((x) => x.some((y) => y.id === appId && y.status === 'pending_review'), 40);
  await page.request.put(`${BASE}/api/applications/${appId}/answers`, { headers: H, data: { answers: [{ key: 'availability', answer: 'Disponible sous 1 mois' }, { key: 'work_authorization', answer: 'Oui' }] } });
  await page.request.post(`${BASE}/api/applications/authorize`, { headers: H, data: { ids: [appId] } });
  const fin = await waitFor((x) => x.some((y) => y.id === appId && ['action_required', 'sent_confirmed'].includes(y.status)), 90);
  const app = fin.find((y) => y.id === appId);
  ok(app?.status === 'action_required', `${label} → paused with "action required": ${app?.nextStep?.slice(0, 90)}`);
}

ok(errors.length === 0, `no uncaught page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await b.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
