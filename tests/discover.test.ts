import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

/**
 * Hybrid matching (hard criteria, tiers, reasons), Daily Drop (stability, progress, undo, right swipe ≠ send),
 * watchlist (SSRF / gated platforms) and expiry detection (URL checks, partial listings, empty-listing guard).
 * No network: fetch is stubbed where a request would be made.
 */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-disc-'));
process.env.DATA_DIR = dir;
process.env.DB_PATH = path.join(dir, 'd.db');
process.env.DEMO_MODE = 'false';
process.env.WORKER_INLINE = 'false';

let db: typeof import('../server/db');
let jobs: typeof import('../server/engines/jobs');
let matching: typeof import('../server/engines/matching');
let passport: typeof import('../server/engines/passport');
let auth: typeof import('../server/auth');
let routes: typeof import('../server/routes/jobs');
let scout: typeof import('../server/agents/scout');
let http: typeof import('../server/sources/http');
let conns: typeof import('../server/sources/connectors');
let geo: typeof import('../server/sources/geo');
let detect: typeof import('../server/sources/detect');
let app: any;

beforeAll(async () => {
  db = await import('../server/db');
  jobs = await import('../server/engines/jobs');
  matching = await import('../server/engines/matching');
  passport = await import('../server/engines/passport');
  auth = await import('../server/auth');
  routes = await import('../server/routes/jobs');
  scout = await import('../server/agents/scout');
  http = await import('../server/sources/http');
  conns = await import('../server/sources/connectors');
  geo = await import('../server/sources/geo');
  detect = await import('../server/sources/detect');
  const { Hono } = await import('hono');
  app = new Hono();
  app.onError((err: any, c: any) => c.json({ error: err?.name === 'ZodError' ? 'invalid' : 'server_error', message: String(err?.message) }, err?.name === 'ZodError' ? 400 : 500));
  app.route('/', routes.jobsRoutes);
  http.setHostGuard(async () => {}); // no DNS in unit tests (the real guard is exercised through assertPublicUrl below)
});
afterEach(() => vi.unstubAllGlobals());

/* ───────── fixtures ───────── */
const prefsOf = (over: Partial<import('../shared/types').Preferences> = {}) => ({
  roles: ['Chef de projet digital'], sectors: [], contracts: ['permanent'], seniority: '', locations: ['Paris'], remote: 'any' as const, mobility: '', salaryMin: null,
  salaryCurrency: 'EUR', availabilityDate: '', languages: [], preferredCompanies: [], excludedCompanies: [], companySizes: [], environments: [], growthSkills: [], mandatory: ['excludedCompanies'], ...over,
});
const pp = () => ({
  profile: { firstName: 'Léa', lastName: 'M', email: 'l@x.io', phone: '06', headline: 'Chef de projet digital', summary: 'Je pilote des projets web avec les équipes design et tech.', city: 'Paris', country: 'France', links: [], mobility: '', availability: '', workAuthorization: '', goal: null, onboardingStep: 7, onboardingDone: true, agentPaused: false },
  experiences: [{ id: 'e1', title: 'Chef de projet digital', company: 'Agence Nova', start: `${new Date().getFullYear() - 2}-01`, end: '', current: true, description: 'Pilotage de projets web, gestion de projet, Scrum.', achievements: ['Refonte du site avec 8 personnes'], skills: ['Gestion de projet', 'Scrum', 'SQL'] }],
  education: [{ id: 'd1', school: 'IAE', degree: 'Master' }], skills: [{ id: 's1', name: 'Gestion de projet', category: 'hard' }, { id: 's2', name: 'SQL', category: 'hard' }],
  languages: [{ id: 'l1', name: 'Anglais', level: 'C1' }, { id: 'l2', name: 'Français', level: 'natif' }], items: [], completeness: { score: 90, missing: [] },
}) as any;
const jobOf = (over: any = {}) => ({
  id: 'j1', title: 'Chef de projet digital (H/F)', company: { id: 'c', name: 'Atelier Brio' }, location: 'Paris', country: 'France', contract: 'permanent', remote: 'hybrid',
  descriptionText: 'Missions\nTu piloteras des projets web.\nProfil recherché\nExpérience en gestion de projet et Scrum. Figma est indispensable.\n',
  lastCheckedAt: '', status: 'active', applyUrl: 'https://x.example/1', atsType: 'greenhouse', sources: [], isDemo: false, skills: [], publishedAt: new Date().toISOString(), ...over,
}) as any;

describe('hybrid matching — hard criteria', () => {
  it('contract, location, excluded company, strict salary and must-have language are hard', () => {
    const p = pp();
    const ok = matching.computeMatch(jobOf(), p, prefsOf(), {}, 'fr');
    expect(ok.hard.ok).toBe(true);
    expect(matching.computeMatch(jobOf({ contract: 'internship' }), p, prefsOf(), {}, 'fr').hard.blockers.map((b) => b.key)).toEqual(['contract']);
    expect(matching.computeMatch(jobOf({ location: 'Berlin', country: 'Germany' }), p, prefsOf(), {}, 'fr').hard.blockers.map((b) => b.key)).toEqual(['location']);
    expect(matching.computeMatch(jobOf({ location: 'La Défense' }), p, prefsOf(), {}, 'fr').hard.ok).toBe(true); // Paris area
    expect(matching.computeMatch(jobOf(), p, prefsOf({ excludedCompanies: ['atelier brio'] }), {}, 'fr').hard.blockers[0].key).toBe('excluded_company');
    const german = jobOf({ descriptionText: 'Wir suchen eine Projektleitung. Sie sind verantwortlich für die Planung und die Umsetzung mit dem Team. Für diese Rolle sind sehr gute Deutschkenntnisse und Erfahrung mit Scrum wichtig. Wir bieten ein tolles Team, eine gute Kultur und die Möglichkeit, mit uns zu wachsen und Verantwortung zu übernehmen in einem dynamischen Umfeld mit vielen Projekten.' });
    expect(matching.computeMatch(german, p, prefsOf(), {}, 'fr').hard.blockers.map((b) => b.key)).toContain('language');
    // Salary is soft unless marked strict
    const low = jobOf({ salary: { min: 30000, max: 35000, currency: 'EUR' } });
    expect(matching.computeMatch(low, p, prefsOf({ salaryMin: 45000 }), {}, 'fr').hard.ok).toBe(true);
    expect(matching.computeMatch(low, p, prefsOf({ salaryMin: 45000, mandatory: ['excludedCompanies', 'salaryMin'] }), {}, 'fr').hard.blockers.map((b) => b.key)).toEqual(['salary']);
  });
  it('once the user sets must/flexible switches, they are authoritative (contract flexible → soft)', () => {
    const m = matching.computeMatch(jobOf({ contract: 'fixed_term' }), pp(), prefsOf({ mandatory: ['excludedCompanies', 'locations'] }), {}, 'fr');
    expect(m.hard.ok).toBe(true);
    expect(m.breakdown.find((b) => b.key === 'contract')!.score).toBeLessThan(0.5); // still ranked lower
  });
  it('a small miss (CDD instead of CDI, other city in the same country) is marked close; a different country is not', () => {
    const cdd = matching.computeMatch(jobOf({ contract: 'fixed_term' }), pp(), prefsOf(), {}, 'fr');
    expect(cdd.hard.blockers[0]).toMatchObject({ key: 'contract', close: true });
    expect(matching.computeMatch(jobOf({ location: 'Lyon' }), pp(), prefsOf(), {}, 'fr').hard.blockers[0].close).toBe(true);
    expect(matching.computeMatch(jobOf({ location: 'Berlin', country: 'Germany' }), pp(), prefsOf(), {}, 'fr').hard.blockers[0].close).toBe(false);
  });
  it('a remote offer is acceptable from the user\'s country only', () => {
    const p = pp();
    const prefs = prefsOf({ locations: ['Lyon', 'Remote'] });
    expect(matching.computeMatch(jobOf({ location: 'Paris', remote: 'remote' }), p, prefs, {}, 'fr').hard.ok).toBe(true);
    expect(matching.computeMatch(jobOf({ location: 'Remote - United States', country: 'United States', remote: 'remote' }), p, prefs, {}, 'fr').hard.ok).toBe(false);
  });
});

describe('hybrid matching — tiers and concrete reasons, never a percentage', () => {
  it('reasons cite durations and the posting; missing required skill → "check" tier', () => {
    const m = matching.computeMatch(jobOf(), pp(), prefsOf(), {}, 'fr');
    expect(m.tier.key).toBe('check'); // Figma is required and not in the profile
    expect(m.reasons.join(' ')).toMatch(/Tu as \d ans en Gestion de projet, demandé ici/);
    expect(m.reasons.join(' ')).toMatch(/Figma est demandé/);
    const strong = matching.computeMatch(jobOf({ descriptionText: 'Missions\nTu piloteras des projets web.\nProfil recherché\nExpérience en gestion de projet, Scrum et SQL.\n' }), pp(), prefsOf(), {}, 'fr');
    expect(strong.tier).toMatchObject({ key: 'strong', label: 'Très pertinent pour ton profil' });
    const en = matching.computeMatch(jobOf(), pp(), prefsOf(), {}, 'en');
    expect(en.reasons.join(' ')).toMatch(/You have \d years of Gestion de projet, asked for here/);
  });
  it('transferable skills are credited and explained', () => {
    const m = matching.computeMatch(jobOf({ title: 'Product Owner', descriptionText: 'Profil\nExpérience en product management et roadmap exigée.\n' }), pp(), prefsOf({ roles: ['Product Owner'] }), {}, 'fr');
    expect(m.reasons.join(' ')).toMatch(/se transfère vers/);
  });
  it('publicFit exposes tier + reasons, no score', () => {
    const fit = matching.publicFit(matching.computeMatch(jobOf(), pp(), prefsOf(), {}, 'fr'), 'fr');
    expect(Object.keys(fit)).not.toContain('score');
    expect(JSON.stringify(fit)).not.toMatch(/"score"|%/);
    expect(fit.tier.key).toBeDefined();
  });
  it('learned taste decays over time (read-time)', () => {
    const t = Date.now() - 46 * 864e5;
    const d = matching.decayedLearned({ 'fam:project': 4, _t: t });
    expect(d['fam:project']).toBeGreaterThan(0.9);
    expect(d['fam:project']).toBeLessThan(1.1); // two half-lives
  });
});

/* ───────── API: Daily Drop, swipe, undo, watchlist ───────── */
function login() {
  const id = auth.newUser(`u${crypto.randomUUID().slice(0, 8)}@example.com`, null, 'Léa Martin', 'fr');
  const token = crypto.randomBytes(16).toString('hex');
  db.q.run('INSERT INTO sessions (id,user_id,expires_at) VALUES (?,?,?)', [crypto.createHash('sha256').update(token).digest('hex'), id, new Date(Date.now() + 864e5).toISOString()]);
  const p = pp();
  passport.savePassportSections(id, { profile: p.profile, experiences: p.experiences, education: p.education, skills: p.skills, languages: p.languages });
  passport.savePreferences(id, prefsOf());
  return { id, cookie: `lumo_sid=${token}` };
}
const call = (u: { cookie: string }, method: string, url: string, body?: any) =>
  app.request(url, { method, headers: { cookie: u.cookie, 'content-type': 'application/json', 'x-requested-with': 'lumo' }, body: body ? JSON.stringify(body) : undefined });
const posting = (i: number, over: any = {}) => ({
  source: 'greenhouse', externalId: `drop:${i}`, url: `https://boards.greenhouse.io/drop/jobs/${i}`, applyUrl: `https://boards.greenhouse.io/drop/jobs/${i}`, official: true,
  company: { name: `Société ${i}` }, title: 'Chef de projet digital', location: 'Paris', contract: 'permanent', remote: 'hybrid',
  descriptionText: `Missions\nPiloter la refonte web n°${i} avec les équipes.\nProfil recherché\nExpérience en gestion de projet, Scrum et SQL.\n${'Contexte détaillé. '.repeat(10)}`,
  publishedAt: new Date().toISOString(), atsType: 'greenhouse', ...over,
});

describe('Daily Drop API', () => {
  beforeAll(() => {
    for (let i = 0; i < 14; i++) jobs.upsertPosting(posting(i));
    jobs.upsertPosting(posting(100, { title: 'Chef de projet digital', contract: 'fixed_term', company: { name: 'Explora' } })); // close miss
    jobs.upsertPosting(posting(101, { title: 'Chef de projet digital', location: 'Berlin', country: 'Germany', company: { name: 'Fernweh' } })); // far miss
    matching.resetSemanticCache();
  });

  it('is stable during the day, excludes hard-incompatible offers except one labelled exploration, and shows no score', async () => {
    const u = login();
    const a = await (await call(u, 'GET', '/api/discover/daily?size=10')).json();
    const b = await (await call(u, 'GET', '/api/discover/daily')).json();
    expect(a.items.length).toBeGreaterThan(5);
    expect(a.items.length).toBeLessThanOrEqual(10);
    expect(b.items.map((x: any) => x.job.id)).toEqual(a.items.map((x: any) => x.job.id));
    expect(a.progress).toMatchObject({ total: a.items.length, seen: 0, remaining: a.items.length });
    const explorations = a.items.filter((x: any) => x.fit.exploration);
    expect(explorations.length).toBeLessThanOrEqual(1);
    for (const x of a.items) {
      if (!x.fit.exploration) expect(x.fit.outsideCriteria).toEqual([]);
      expect(x.job.company.name).not.toBe('Fernweh');
      expect(x.job.source).toMatchObject({ name: 'Greenhouse' });
      expect(x.job.source.url).toMatch(/^https:\/\//);
      expect(x.job.lastCheckedAt).toMatch(/Z$/);
      expect(['strong', 'check', 'stretch']).toContain(x.fit.tier.key);
    }
    if (explorations[0]) expect(explorations[0].fit.tier.key).toBe('stretch');
    expect(JSON.stringify(a)).not.toMatch(/"score"/);
    expect(a.hardCriteria).toEqual(expect.arrayContaining(['CDI', 'Paris']));
  });

  it('a right swipe only queues preparation (never an authorization); undo reverts it and the progress', async () => {
    const u = login();
    const d = await (await call(u, 'GET', '/api/discover/daily')).json();
    const first = d.items[0].job.id;
    const r = await (await call(u, 'POST', '/api/swipe', { jobId: first, action: 'like' })).json();
    expect(r).toMatchObject({ ok: true, effect: 'preparation_queued', sends: false });
    expect(r.progress).toMatchObject({ seen: 1, liked: 1 });
    expect(db.q.get<any>('SELECT COUNT(*) n FROM application_authorizations a JOIN applications ap ON ap.id=a.application_id WHERE ap.user_id=?', [u.id]).n).toBe(0);
    expect(db.q.get<any>('SELECT status FROM applications WHERE id=?', [r.applicationId]).status).toMatch(/preparing|pending_review/);
    const after = await (await call(u, 'GET', '/api/discover/daily')).json();
    expect(after.items.find((x: any) => x.job.id === first).decision).toBe('like');

    const undo = await (await call(u, 'POST', '/api/swipe/undo', { interactionId: r.interactionId })).json();
    expect(undo).toMatchObject({ ok: true, action: 'like', jobId: first });
    expect(undo.progress).toMatchObject({ seen: 0 });
    expect(db.q.get('SELECT 1 FROM applications WHERE id=?', [r.applicationId])).toBeUndefined();
    const again = await call(u, 'POST', '/api/swipe/undo');
    expect(again.status).toBe(404);
  });

  it('undo is limited to the session window and refuses once the dossier was authorized', async () => {
    const u = login();
    const d = await (await call(u, 'GET', '/api/discover/daily')).json();
    const r = await (await call(u, 'POST', '/api/swipe', { jobId: d.items[1].job.id, action: 'like' })).json();
    db.q.run('INSERT INTO application_authorizations (id,application_id,user_id,dossier_hash,manifest) VALUES (?,?,?,?,?)', ['aa_t', r.applicationId, u.id, 'h', '{}']);
    expect((await call(u, 'POST', '/api/swipe/undo')).status).toBe(409);
    const p = await (await call(u, 'POST', '/api/swipe', { jobId: d.items[2].job.id, action: 'pass' })).json();
    db.q.run("UPDATE job_interactions SET created_at=datetime('now','-2 hours') WHERE id=?", [p.interactionId]);
    db.q.run("UPDATE job_interactions SET created_at=datetime('now','-3 hours') WHERE user_id=? AND id!=?", [u.id, p.interactionId]);
    expect((await call(u, 'POST', '/api/swipe/undo')).status).toBe(404);
  });

  it('save is a favourite that can be removed; swiped offers never come back in a new drop', async () => {
    const u = login();
    const d = await (await call(u, 'GET', '/api/discover/daily')).json();
    const id = d.items[0].job.id;
    const s = await (await call(u, 'POST', '/api/swipe', { jobId: id, action: 'save' })).json();
    expect(s.effect).toBe('saved');
    expect((await (await call(u, 'GET', '/api/jobs/saved')).json()).items.map((x: any) => x.id)).toContain(id);
    expect((await call(u, 'DELETE', `/api/jobs/${id}/save`)).status).toBe(200);
    const pass = d.items[1].job.id;
    await call(u, 'POST', '/api/swipe', { jobId: pass, action: 'pass' });
    db.q.run('DELETE FROM daily_drops WHERE user_id=?', [u.id]); // simulate the next day (and no recent drop to avoid)
    const next = await (await call(u, 'GET', '/api/discover/daily')).json();
    expect(next.items.map((x: any) => x.job.id)).not.toContain(pass);
  });
});

describe('watchlist', () => {
  it('rejects private / internal addresses (SSRF) and gated platforms', async () => {
    const u = login();
    for (const url of ['http://127.0.0.1/careers', 'http://localhost:3000', 'http://169.254.169.254/latest/meta-data', 'http://10.0.0.5/jobs', 'http://[::1]/', 'ftp://example.com']) {
      const r = await call(u, 'POST', '/api/watch', { url });
      expect(r.status, url).toBe(422);
      expect((await r.json()).error).toBe('invalid_url');
    }
    const li = await (await call(u, 'POST', '/api/watch', { url: 'https://www.linkedin.com/company/acme/jobs' })).json();
    expect(li).toMatchObject({ error: 'gated_source', detail: 'linkedin' });
    expect(db.q.get<any>('SELECT COUNT(*) n FROM watchlist WHERE user_id=?', [u.id]).n).toBe(0);
  });
  it('a known ATS URL is added to the catalog, collected, and later new matching offers notify the watcher', async () => {
    const u = login();
    const list = [{ id: 1, title: 'Chef de projet digital', absolute_url: 'https://boards.greenhouse.io/watchco/jobs/1', location: { name: 'Paris, France' }, content: 'Profil : gestion de projet, Scrum. '.repeat(5), metadata: [] }];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).endsWith('/jobs?content=true')) return new Response(JSON.stringify({ jobs: list }), { status: 200 });
      if (String(url).includes('/v1/boards/watchco')) return new Response(JSON.stringify({ name: 'WatchCo' }), { status: 200 });
      return new Response('', { status: 404 });
    }));
    const r = await call(u, 'POST', '/api/watch', { url: 'https://boards.greenhouse.io/watchco', label: 'WatchCo' });
    expect(r.status).toBe(201);
    const w = await r.json();
    expect(w).toMatchObject({ created: true, activeOffers: 1, matchingOffers: 1, board: { ats: 'greenhouse', token: 'watchco' } });
    // A new offer appears on the next run: Paris CDI → notification; Berlin internship → none.
    list.push({ id: 2, title: 'Chef de projet digital confirmé', absolute_url: 'https://boards.greenhouse.io/watchco/jobs/2', location: { name: 'Paris, France' }, content: 'CDI. Profil : gestion de projet. '.repeat(5), metadata: [] });
    list.push({ id: 3, title: 'Stage chef de projet', absolute_url: 'https://boards.greenhouse.io/watchco/jobs/3', location: { name: 'Berlin, Germany' }, content: 'Stage de 6 mois. '.repeat(5), metadata: [] });
    db.q.run("UPDATE watchlist SET created_at=datetime('now','-1 minute') WHERE id=?", [w.id]);
    const res = await scout.runBoard(w.board.id, 'schedule');
    expect(res.created).toBe(2);
    const notes = db.q.all<any>("SELECT * FROM notifications WHERE user_id=? AND kind='watch'", [u.id]);
    expect(notes).toHaveLength(1);
    expect(notes[0].title).toMatch(/1 nouvelle offre chez WatchCo/);
    expect(notes[0].body).toMatch(/confirmé/);
    const listed = await (await call(u, 'GET', '/api/watch')).json();
    expect(listed.items[0]).toMatchObject({ notified: 1, activeOffers: 3 });
    expect((await call(u, 'DELETE', `/api/watch/${w.id}`)).status).toBe(200);
    expect(db.q.get<any>('SELECT enabled FROM scout_boards WHERE id=?', [w.board.id]).enabled).toBe(0);
  });
});

describe('expiry detection', () => {
  const stub = (handler: (url: string, init: any) => Response) => vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => (String(url).endsWith('/robots.txt') ? new Response('', { status: 404 }) : handler(String(url), init))));
  it('URL checks: 404/410, "position filled", Greenhouse ?error=true redirect → expired; 503 → unknown; live page → active', async () => {
    stub(() => new Response('', { status: 404 }));
    expect((await jobs.checkOfferUrl('https://a1.example/jobs/12345')).verdict).toBe('expired');
    stub(() => new Response('<h1>Sorry, this position has been filled.</h1>', { status: 200 }));
    expect((await jobs.checkOfferUrl('https://a2.example/jobs/12345')).verdict).toBe('expired');
    stub((url) => (url.includes('error=true') ? new Response('<html>board</html>', { status: 200 }) : new Response(null, { status: 302, headers: { location: '/acme?error=true' } })));
    expect((await jobs.checkOfferUrl('https://a3.example/acme/jobs/12345'))).toMatchObject({ verdict: 'expired', reason: 'redirected_to_listing' });
    stub(() => new Response('busy', { status: 503 }));
    expect((await jobs.checkOfferUrl('https://a4.example/jobs/12345')).verdict).toBe('unknown');
    stub(() => new Response('<script type="application/ld+json">{"@type":"JobPosting","title":"PM","description":"x"}</script>', { status: 200 }));
    expect((await jobs.checkOfferUrl('https://a5.example/jobs/12345')).verdict).toBe('active');
  });
  it('a single-URL import found gone is expired by the periodic verifier; doubt never expires it', async () => {
    const r = jobs.upsertPosting({ source: 'url', externalId: 'imp1', url: 'https://imp.example/jobs/777', applyUrl: 'https://imp.example/jobs/777', official: false, company: { name: 'Imp' }, title: 'PM', location: 'Paris', descriptionText: 'x'.repeat(200), atsType: 'unknown' } as any, 'someone');
    db.q.run("UPDATE jobs SET last_checked_at=datetime('now','-2 days') WHERE id=?", [r.jobId]);
    stub(() => new Response('busy', { status: 503 }));
    await scout.verifyDueJobs(50);
    expect(jobs.getJob(r.jobId)!.status).toBe('active');
    db.q.run("UPDATE jobs SET last_verify_at=datetime('now','-2 days'), check_failures=0 WHERE id=?", [r.jobId]);
    stub(() => new Response('', { status: 410 }));
    const st = await scout.verifyDueJobs(50);
    expect(st.expired).toBeGreaterThanOrEqual(1);
    expect(jobs.getJob(r.jobId)!.status).toBe('expired');
    expect(db.q.get<any>("SELECT kind FROM job_events WHERE job_id=? ORDER BY rowid DESC LIMIT 1", [r.jobId]).kind).toBe('expired');
  });
  it('board runs: listed-but-not-detailed offers stay; a partial crawl expires nothing; a sudden empty listing waits for a second run', async () => {
    let listingNow: any = [];
    (conns.boardConnectors as any).testats = { id: 'testats', label: 'Test', kind: 'official_api', status: 'active', enabled: true, fetchBoard: async () => listingNow };
    db.q.run("INSERT INTO scout_boards (id,user_id,ats,token,company_name) VALUES ('sb_t',NULL,'testats','tb','TB')");
    const mk = (i: number) => ({ ...posting(i), source: 'testats', externalId: `tb:${i}`, company: { name: 'TB' }, title: `Poste ${i}`, url: `https://tb.example/${i}`, applyUrl: `https://tb.example/${i}` });
    listingNow = [mk(1), mk(2), mk(3), mk(4)];
    expect((await scout.runBoard('sb_t')).created).toBe(4);
    listingNow = Object.assign([mk(1)], { listedIds: ['tb:2'], complete: true }); // 2 listed (details capped), 3 & 4 gone
    expect((await scout.runBoard('sb_t')).expired).toBe(2);
    expect(db.q.get<any>("SELECT status FROM jobs j JOIN job_sources s ON s.job_id=j.id WHERE s.external_id='tb:2'").status).toBe('active');
    listingNow = Object.assign([], { complete: false });
    expect((await scout.runBoard('sb_t')).expired).toBe(0);
    jobs.upsertPosting(mk(5), null, 'sb_t');
    jobs.upsertPosting(mk(6), null, 'sb_t');
    listingNow = [];
    const first = await scout.runBoard('sb_t');
    expect(first).toMatchObject({ expired: 0, warning: 'empty_listing_held' });
    const second = await scout.runBoard('sb_t');
    expect(second.expired).toBeGreaterThanOrEqual(3);
  });
  it('no spurious "updated" when the same offer is listed twice on a board', () => {
    const a = posting(300, { externalId: 'dup:1', company: { name: 'Dupli' }, descriptionText: 'Texte A '.repeat(40) });
    const b = posting(301, { externalId: 'dup:2', company: { name: 'Dupli' }, title: a.title, descriptionText: 'Texte B '.repeat(40) });
    jobs.upsertPosting(a, null, 'bx');
    expect(jobs.upsertPosting(b, null, 'bx').mergedInto).toBeTruthy();
    jobs.upsertPosting(a, null, 'bx');
    jobs.upsertPosting(b, null, 'bx');
    expect(jobs.upsertPosting(a, null, 'bx').updated).toBe(false);
    expect(jobs.upsertPosting(b, null, 'bx').updated).toBe(false);
  });
});

describe('collection helpers', () => {
  it('normalises countries from codes, names and cities', () => {
    expect(geo.normalizeCountry('FR')).toBe('France');
    expect(geo.normalizeCountry('France, Metropolitan')).toBe('France');
    expect(geo.normalizeCountry('Deutschland')).toBe('Germany');
    expect(geo.countryFromLocation('Tokyo, Japan')).toBe('Japan');
    expect(geo.countryFromLocation('Remote - Switzerland')).toBe('Switzerland');
    expect(geo.countryFromLocation('Paris · London')).toBe('France');
    expect(geo.countriesIn('Paris · London')).toEqual(['France', 'United Kingdom']);
    expect(geo.countryFromLocation('Somewhere')).toBeNull();
  });
  it('reads Greenhouse custom fields (contract, pay range) without inventing', () => {
    expect(conns.greenhouseMeta([{ name: 'Employment Type', value: 'Full-time', value_type: 'single_select' }, { name: 'Pay Transparency Range', value: { min_value: '50000', max_value: '60000', unit: 'EUR' }, value_type: 'currency_range' }]))
      .toEqual({ contract: 'permanent', salary: { min: 50000, max: 60000, currency: 'EUR', text: null } });
    expect(conns.greenhouseMeta([{ name: 'Time Type', value: null }])).toEqual({ contract: null, salary: null });
    expect(conns.greenhouseMeta([{ name: 'Employment Type', value: 'Intern' }]).contract).toBe('internship');
  });
  it('slug candidates from a domain or a company name', () => {
    expect(detect.slugCandidates('https://careers.datadoghq.com/')).toEqual(['datadoghq', 'datadog']);
    expect(detect.slugCandidates('Back Market')).toEqual(['backmarket', 'back-market', 'back']);
  });
  it('"Short-Term Contract" titles are fixed-term', async () => {
    const { contractOf } = await import('../server/engines/ontology');
    expect(contractOf('FullTime Treasury Project Manager - Short-Term Contract')).toBe('fixed_term');
  });
});
