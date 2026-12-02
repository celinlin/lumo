import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';

/**
 * Application pipeline: batch authorization bound to dossier hashes, invalidation on edit, idempotent submission,
 * proof-based confirmation, invention guard, and a real end-to-end submission on the local sandbox ATS.
 */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-apply-'));
process.env.DATA_DIR = dir;
process.env.DB_PATH = path.join(dir, 't.db');
process.env.DEMO_MODE = 'false';
process.env.APPLY_LIVE_SUBMISSIONS = 'false';
const PORT = 18000 + Math.floor(Math.random() * 1500);
process.env.PORT = String(PORT);

let m: any;
let db: any;
let server: any;
let hasBrowser = false;
try {
  createRequire(import.meta.url)('playwright');
  hasBrowser = true;
} catch {}

const SANDBOX = { slug: 'test-nova-pm', company: 'Test Nova', title: 'Chef de projet digital', questions: [
  { id: 'question_why', label: 'Pourquoi souhaitez-vous rejoindre notre entreprise ?', type: 'textarea' as const, required: true },
  { id: 'question_start', label: 'Quelles sont vos disponibilités (date de début) ?', type: 'text' as const, required: true },
  { id: 'question_auth', label: 'Êtes-vous autorisé·e à travailler en France ?', type: 'select' as const, required: true, options: ['Oui', 'Non'] },
] };

function makeUser(email: string, paused: boolean) {
  const id = db.uid('us_');
  db.q.run('INSERT INTO users (id,email,name,locale) VALUES (?,?,?,?)', [id, email, 'Ada Lovelace', 'fr']);
  db.q.run(
    'INSERT INTO candidate_profiles (user_id,first_name,last_name,email,phone,headline,summary,city,country,availability,work_authorization,agent_paused,onboarding_done) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1)',
    [id, 'Ada', 'Lovelace', email, '+33 6 00 00 00 00', 'Chef de projet digital', 'Pilotage de projets web et suivi des indicateurs.', 'Paris', 'France', 'Disponible sous 1 mois', 'Oui', paused ? 1 : 0],
  );
  db.q.run('INSERT INTO experiences (id,user_id,title,company,start,current,achievements,skills,sort) VALUES (?,?,?,?,?,?,?,?,0)', [db.uid('ex_'), id, 'Chef de projet digital', 'Acme', '2019-01', 1, JSON.stringify(['Pilotage de la refonte du site avec 8 personnes', 'Suivi des KPI en SQL chaque semaine', 'Responsable de la gestion de projet agile']), JSON.stringify(['gestion de projet', 'sql'])]);
  for (const s of ['Scrum', 'SQL', 'Gestion de projet', 'Jira', 'Figma']) db.q.run('INSERT INTO skills (id,user_id,name,category) VALUES (?,?,?,?)', [db.uid('sk_'), id, s, 'hard']);
  db.q.run('INSERT INTO languages (id,user_id,name,level) VALUES (?,?,?,?)', [db.uid('la_'), id, 'Anglais', 'C1']);
  db.q.run('INSERT INTO education (id,user_id,school,degree,field) VALUES (?,?,?,?,?)', [db.uid('ed_'), id, 'IAE Paris', 'Master', 'Management']);
  return id;
}

function makeJob(slug: string, extra: Partial<typeof SANDBOX> & { captcha?: boolean } = {}) {
  const j = { ...SANDBOX, company: `${SANDBOX.company} ${slug}`, slug, ...extra };
  m.sandbox.registerSandboxJob({ slug: j.slug, company: j.company, title: j.title, questions: j.questions, captcha: extra.captcha });
  const r = m.jobs.upsertPosting({
    source: 'demo', externalId: slug, url: `/sandbox/ats/${slug}`, applyUrl: `/sandbox/ats/${slug}`, official: true,
    company: { name: j.company, description: 'Test Nova construit des outils de paiement pour les indépendants.' }, title: j.title, location: 'Paris', country: 'France', contract: 'permanent',
    descriptionText: `${j.title}\nTes missions\n• Piloter la gestion de projet du site\n• Suivre les KPI avec SQL et Jira\nTon profil\n• Méthodes agiles (Scrum)\n• Figma est un plus`,
    atsType: 'sandbox', atsRef: { slug }, isDemo: true,
  });
  return r.jobId as string;
}

async function prepared(userId: string, jobId: string) {
  const { id } = m.apps.startApplication(userId, jobId);
  await m.apps.prepareHandler({ id: 't', user_id: userId, type: 'prepare_application', payload: { applicationId: id }, attempts: 1, max_attempts: 3 });
  return id as string;
}
const status = (id: string) => db.q.get('SELECT status FROM applications WHERE id=?', [id]).status;
const hashOf = (id: string) => m.apps.dossierHash(m.apps.buildDossier(id));

beforeAll(async () => {
  db = await import('../server/db');
  m = {
    apps: await import('../server/agents/applications'),
    runner: await import('../server/agents/apply/runner'),
    queue: await import('../server/agents/queue'),
    quality: await import('../server/engines/quality'),
    tailor: await import('../server/engines/tailor'),
    jobs: await import('../server/engines/jobs'),
    sandbox: await import('../server/routes/sandbox'),
    passport: await import('../server/engines/passport'),
  };
  const { serve } = await import('@hono/node-server');
  server = serve({ fetch: m.sandbox.sandboxRoutes.fetch, port: PORT, hostname: '127.0.0.1' });
});
afterAll(async () => {
  server?.close();
  if (hasBrowser) {
    const { browser } = await import('../server/agents/apply/render');
    await (await browser()).close().catch(() => {});
  }
});

describe('batch authorization (Prêtes à envoyer)', () => {
  it('is unchecked by default server-side: nothing is authorized unless an item says checked:true', async () => {
    const u = makeUser('a1@example.com', true);
    const id = await prepared(u, makeJob('auth-default'));
    expect(status(id)).toBe('pending_review');
    const r = m.apps.authorizeBatch(u, [{ id, hash: hashOf(id) }], 'test', 'fr');
    expect(r.authorized).toBe(0);
    expect(r.results[0]).toMatchObject({ ok: false, error: 'not_checked' });
    expect(m.apps.authorizeBatch(u, [], 'test', 'fr').authorized).toBe(0);
    expect(status(id)).toBe('pending_review');
    expect(db.q.get('SELECT COUNT(*) n FROM application_authorizations WHERE application_id=?', [id]).n).toBe(0);
    expect(db.q.get("SELECT COUNT(*) n FROM agent_tasks WHERE type='apply'").n).toBe(0);
  });

  it('authorizes only checked items, each bound to the exact dossier hash the user saw', async () => {
    const u = makeUser('a2@example.com', true);
    const a = await prepared(u, makeJob('auth-a'));
    const b = await prepared(u, makeJob('auth-b'));
    const c = await prepared(u, makeJob('auth-c'));
    const r = m.apps.authorizeBatch(u, [
      { id: a, hash: hashOf(a), checked: true },
      { id: b, hash: 'f'.repeat(64), checked: true }, // stale view of the dossier
      { id: c, hash: hashOf(c), checked: false },
    ], 'test', 'fr');
    expect(r.authorized).toBe(1);
    expect(r.results.find((x: any) => x.id === b).error).toBe('hash_mismatch');
    expect([status(a), status(b), status(c)]).toEqual(['authorized', 'pending_review', 'pending_review']);
    const auth = db.q.get('SELECT * FROM application_authorizations WHERE application_id=?', [a]);
    expect(auth.dossier_hash).toBe(hashOf(a));
    expect(auth.batch_id).toBe(r.batchId);
    const snap = JSON.parse(auth.snapshot);
    expect(snap.hash).toBe(auth.dossier_hash);
    expect(snap.cv.document.base.header.name).toBe('Ada Lovelace');
  });

  it('a swipe only prepares: no authorization, no apply task', async () => {
    const u = makeUser('a3@example.com', true);
    const { id } = m.apps.startApplication(u, makeJob('swipe-only'));
    expect(status(id)).toBe('preparing');
    expect(db.q.get('SELECT COUNT(*) n FROM application_authorizations WHERE application_id=?', [id]).n).toBe(0);
    expect(db.q.get("SELECT COUNT(*) n FROM agent_tasks WHERE type='apply' AND user_id=?", [u]).n).toBe(0);
  });
});

describe('edits after authorization', () => {
  it('a substantial edit changes the hash, revokes the authorization and requires re-validation; the authorized snapshot is kept', async () => {
    const u = makeUser('e1@example.com', true);
    const id = await prepared(u, makeJob('edit-after'));
    const h1 = hashOf(id);
    expect(m.apps.authorizeBatch(u, [{ id, hash: h1, checked: true }], 'test', 'fr').authorized).toBe(1);
    expect(m.apps.invalidateIfChanged(id, u)).toBe(false); // nothing changed yet
    db.q.run("UPDATE application_answers SET answer='Disponible dans 3 mois' WHERE application_id=? AND field_key='availability'", [id]);
    expect(hashOf(id)).not.toBe(h1);
    expect(m.apps.invalidateIfChanged(id, u)).toBe(true);
    expect(status(id)).toBe('pending_review');
    const auth = db.q.get('SELECT * FROM application_authorizations WHERE application_id=?', [id]);
    expect(auth.revoked_at).toBeTruthy();
    expect(JSON.parse(auth.snapshot).hash).toBe(h1);
    expect(m.apps.activeAuthorization(id)).toBeFalsy();
    // re-validating the new version with the OLD hash is refused
    expect(m.apps.authorizeBatch(u, [{ id, hash: h1, checked: true }], 'test', 'fr').results[0].error).toBe('hash_mismatch');
    expect(m.apps.authorizeBatch(u, [{ id, hash: hashOf(id), checked: true }], 'test', 'fr').authorized).toBe(1);
  });
});

describe('idempotent submission', () => {
  it('never clicks twice: a started submission blocks any retry, and a recorded one is skipped', async () => {
    const u = makeUser('i1@example.com', true);
    const id = await prepared(u, makeJob('idem'));
    m.apps.authorizeBatch(u, [{ id, hash: hashOf(id), checked: true }], 'test', 'fr');
    const auth = m.apps.activeAuthorization(id);
    const L = (a: string) => a;
    m.runner.markSubmitStarted(id, auth.id, auth.dossier_hash, L);
    expect(() => m.runner.markSubmitStarted(id, auth.id, auth.dossier_hash, L)).toThrow(m.queue.BlockedError);
    const task = { id: 'tk', user_id: u, type: 'apply', payload: { applicationId: id, authorizationId: auth.id }, attempts: 2, max_attempts: 3 };
    await expect(m.runner.applyHandler(task)).rejects.toMatchObject({ reason: 'uncertain' });
    expect(db.q.get('SELECT COUNT(*) n FROM submissions WHERE application_id=?', [id]).n).toBe(0);
    // once a submission exists in the ledger, the task is a no-op
    db.q.run('INSERT INTO submissions (id,application_id,authorization_id,connector,destination,payload_manifest) VALUES (?,?,?,?,?,?)', ['sb_x', id, auth.id, 'sandbox-ats', '/x', '{}']);
    expect(await m.runner.applyHandler(task)).toEqual({ skipped: 'already_submitted' });
  });

  it('refuses to submit when the authorization was revoked or the dossier changed right before the click', async () => {
    const u = makeUser('i2@example.com', true);
    const id = await prepared(u, makeJob('idem-revoked'));
    m.apps.authorizeBatch(u, [{ id, hash: hashOf(id), checked: true }], 'test', 'fr');
    const auth = m.apps.activeAuthorization(id);
    db.q.run("UPDATE application_answers SET answer='Autre réponse' WHERE application_id=? AND field_key='availability'", [id]);
    const reason = () => { try { m.runner.markSubmitStarted(id, auth.id, auth.dossier_hash, (a: string) => a); return null; } catch (e: any) { return e.reason; } };
    expect(reason()).toBe('hash_mismatch');
    db.q.run("UPDATE application_authorizations SET revoked_at=datetime('now') WHERE id=?", [auth.id]);
    expect(reason()).toBe('revoked');
    expect(db.q.get('SELECT submit_started_at FROM application_authorizations WHERE id=?', [auth.id]).submit_started_at).toBeNull();
  });

  it('detects an offer already applied to (same URL in the ledger)', async () => {
    const u = makeUser('i3@example.com', true);
    const jobId = makeJob('dup-url');
    const id = await prepared(u, jobId);
    const other = db.uid('ap_');
    const job2 = makeJob('dup-url-2');
    db.q.run("INSERT INTO applications (id,user_id,job_id,status,submitted_at) VALUES (?,?,?,'sent_confirmed',datetime('now'))", [other, u, job2]);
    db.q.run("INSERT INTO application_authorizations (id,application_id,user_id,dossier_hash,manifest) VALUES ('az_dup',?,?,'h','{}')", [other, u]);
    db.q.run("INSERT INTO submissions (id,application_id,authorization_id,connector,destination,payload_manifest) VALUES ('sb_dup',?,'az_dup','sandbox-ats','/sandbox/ats/dup-url','{}')", [other]);
    const r = m.apps.authorizeBatch(u, [{ id, hash: hashOf(id), checked: true }], 'test', 'fr');
    expect(r.results[0].error).toBe('already_applied');
  });
});

describe('no "sent_confirmed" without proof', () => {
  const base = { screenshot: 'x.png', reference: null, finalUrl: 'https://boards.greenhouse.io/acme/jobs/1', log: [], excerpt: '' };
  it('requires an observed confirmation text, a confirmation URL, or a 2xx API answer with an id', () => {
    const P = m.runner.confirmationProof;
    expect(P({ ...base, confirmText: null, urlChanged: false })).toBeNull();
    expect(P({ ...base, confirmText: 'Submit application', urlChanged: true })).toBeNull();
    expect(P({ ...base, confirmText: 'Merci pour votre candidature' })).toMatchObject({ kind: 'page' });
    expect(P({ ...base, finalUrl: 'https://jobs.lever.co/acme/1/thanks', urlChanged: true })).toMatchObject({ kind: 'page' });
    expect(P({ ...base, finalUrl: 'https://jobs.lever.co/acme/1/thanks', urlChanged: false })).toBeNull();
    expect(P({ ...base, receipt: { status: 500, body: { error: 'x' } } })).toBeNull();
    expect(P({ ...base, receipt: { status: 200, body: {} } })).toBeNull();
    expect(P({ ...base, receipt: { status: 200, body: { application_id: 42 } } })).toMatchObject({ kind: 'api', reference: '42' });
    expect(P({ ...base, receipt: { status: 201, body: { ok: true } } })).toMatchObject({ kind: 'api' });
  });
});

describe('invention guard', () => {
  const p = () => m.passport.getPassport(makeUser(`g${Math.random()}@example.com`, true));
  it('flags figures, skills, credentials and employers absent from the profile', () => {
    const f = m.quality.profileFacts(p());
    expect(m.quality.unsupportedClaims('Pilotage de la refonte du site avec 8 personnes', f)).toEqual([]);
    const kinds = (t: string) => m.quality.unsupportedClaims(t, f).map((c: any) => c.kind);
    expect(kinds('Hausse de 40 % du trafic')).toContain('figure');
    expect(kinds('Déploiement sur Kubernetes')).toContain('skill');
    expect(kinds('Titulaire d\'un MBA')).toContain('credential');
    expect(kinds('Master en management')).toEqual([]);
    expect(kinds('Trois ans chez Google')).toContain('employer');
    expect(kinds('Trois ans chez Acme')).toEqual([]);
  });
  it('drops unsupported CV changes and keeps supported ones', () => {
    const pp = p();
    const ch = (id: string, path: string, value: any) => ({ id, kind: 'rephrased', section: 's', path, value, prev: '', reason: '', status: 'pending' });
    const r = m.quality.guardChanges([
      ch('ok', 'exp.x.bullets', ['Pilotage de la refonte du site avec 8 personnes', 'Suivi des KPI en SQL']),
      ch('num', 'summary', 'Pilotage de 12 projets'),
      ch('skill', 'exp.x.bullets', ['Automatisation des tests en Python']),
      ch('skills', 'skills', ['SQL', 'Kubernetes']),
      ch('degree', 'header.headline', 'Chef de projet certifié PMP'),
    ], pp, 'fr');
    expect(r.changes.map((c: any) => c.id)).toEqual(['ok']);
    expect(r.rejected).toHaveLength(4);
  });
  it('removes first-person sentences with invented claims from prose, keeps quotes of the posting', () => {
    const f = m.quality.profileFacts(p());
    const letter = 'Votre annonce cite « 5 ans de Python ». J\'ai piloté la refonte du site avec 8 personnes. J\'ai aussi augmenté le chiffre d\'affaires de 30 %. Je maîtrise Kubernetes.\n\nAda Lovelace';
    const g = m.quality.guardProse(letter, f, 'fr', { extraOrgs: ['Test Nova'] });
    expect(g.text).toContain('8 personnes');
    expect(g.text).toContain('« 5 ans de Python »');
    expect(g.text).not.toContain('30 %');
    expect(g.text).not.toContain('Kubernetes');
    expect(g.text).toContain('Ada Lovelace');
    expect(g.dropped).toHaveLength(2);
  });
  it('a prepared dossier contains no unsupported claim and says what changed in one sentence', async () => {
    const u = makeUser('g-prep@example.com', true);
    const id = await prepared(u, makeJob('guard-prep'));
    const pp = m.passport.getPassport(u);
    const f = m.quality.profileFacts(pp);
    const app = db.q.get('SELECT cv_doc_id FROM applications WHERE id=?', [id]);
    const doc = m.apps.currentContent(app.cv_doc_id).content;
    for (const c of doc.changes) {
      const txt = typeof c.value === 'string' ? c.value : Array.isArray(c.value) && typeof c.value[0] === 'string' && c.path !== 'order.experiences' ? c.value.join('\n') : '';
      expect(m.quality.unsupportedClaims(txt, f)).toEqual([]);
    }
    const row = m.apps.applicationSummary(db.q.get('SELECT * FROM applications WHERE id=?', [id]), 'fr');
    expect(row.summary).toMatch(/^J'ai .+\.$/);
    expect(row.destinationInfo).toMatchObject({ method: 'sandbox' });
  });
  it('summarizes changes in plain words', () => {
    const S = m.tailor.summarizeChanges;
    expect(S([], 'fr')).toMatch(/rien changé/);
    const c = (path: string, kind = 'moved') => ({ id: path, kind, section: '', path, reason: '', status: 'accepted' });
    expect(S([c('skills'), c('exp.e1.bullets', 'rephrased')], 'fr', ['gestion de projet'])).toBe('J\'ai mis en avant ton expérience en gestion de projet et adapté le vocabulaire au poste.');
    expect(S([{ ...c('skills'), status: 'rejected' }], 'fr', ['sql'])).toMatch(/rien changé/);
  });
});

describe.skipIf(!hasBrowser)('end-to-end on the sandbox ATS (real browser, real submit to the local test ATS)', () => {
  const waitStatus = async (id: string, want: string[], s = 120) => {
    for (let i = 0; i < s * 4; i++) {
      if (want.includes(status(id))) return status(id);
      await new Promise((r) => setTimeout(r, 250));
    }
    return status(id);
  };

  it('authorize → fill → attach the authorized CV PDF → submit → confirmation proof → archived; a retry sends nothing more', async () => {
    const u = makeUser('e2e@example.com', false);
    const id = await prepared(u, makeJob('e2e-ok'));
    const row = db.q.get('SELECT missing FROM applications WHERE id=?', [id]);
    expect(JSON.parse(row.missing)).toEqual([]);
    const r = m.apps.authorizeBatch(u, [{ id, hash: hashOf(id), checked: true }], 'test', 'fr');
    expect(r.authorized).toBe(1);
    expect(await waitStatus(id, ['sent_confirmed', 'action_required'])).toBe('sent_confirmed');
    const app = db.q.get('SELECT * FROM applications WHERE id=?', [id]);
    const conf = JSON.parse(app.confirmation);
    expect(conf.proof.kind).toBe('page');
    expect(conf.reference).toMatch(/^SBX-/);
    const sub = db.q.get('SELECT * FROM submissions WHERE application_id=?', [id]);
    const manifest = JSON.parse(sub.payload_manifest);
    const received = JSON.parse(fs.readFileSync(path.join(dir, 'sandbox', `${conf.reference}.json`), 'utf8'));
    // the employer received exactly the archived CV PDF, and the validated answers
    expect(received.files.resume.sha256).toBe(manifest.cv.sha256);
    expect(received.fields.question_start).toBe('Disponible sous 1 mois');
    expect(received.fields.question_auth).toBe('Oui');
    const archived = db.q.get('SELECT file_path FROM document_versions WHERE id=?', [manifest.cv.versionId]);
    expect(fs.existsSync(archived.file_path)).toBe(true);
    expect(manifest.dossierHash).toBe(JSON.parse(db.q.get('SELECT snapshot FROM application_authorizations WHERE id=?', [sub.authorization_id]).snapshot).hash);
    // a retried task (crash/replay) never submits a second time
    const auth = db.q.get('SELECT * FROM application_authorizations WHERE id=?', [sub.authorization_id]);
    expect(await m.runner.applyHandler({ id: 'tk2', user_id: u, type: 'apply', payload: { applicationId: id, authorizationId: auth.id }, attempts: 1, max_attempts: 3 })).toEqual({ skipped: 'already_submitted' });
    expect(fs.readdirSync(path.join(dir, 'sandbox')).filter((f) => f.endsWith('.json')).length).toBe(1);
  }, 180_000);

  it('pauses with a clear message on a CAPTCHA and never marks it sent', async () => {
    const u = makeUser('e2e-captcha@example.com', false);
    const id = await prepared(u, makeJob('e2e-captcha', { company: 'Test Quartz', captcha: true }));
    m.apps.authorizeBatch(u, [{ id, hash: hashOf(id), checked: true }], 'test', 'fr');
    expect(await waitStatus(id, ['sent_confirmed', 'action_required'])).toBe('action_required');
    expect(db.q.get('SELECT next_step FROM applications WHERE id=?', [id]).next_step).toMatch(/CAPTCHA/);
    expect(db.q.get('SELECT COUNT(*) n FROM submissions WHERE application_id=?', [id]).n).toBe(0);
  }, 180_000);
});
