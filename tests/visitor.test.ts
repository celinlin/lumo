import { describe, it, expect, beforeAll } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

/**
 * Visitor path (/decouvrir): answers → synthetic passport/preferences, public ranking through the real engine
 * (gate at 8, honest count, company diversity, no score leaked), signup with the answers and swipes, landing showcase.
 */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-visit-'));
process.env.DATA_DIR = dir;
process.env.DB_PATH = path.join(dir, 'v.db');
process.env.DEMO_MODE = 'false';
process.env.WORKER_INLINE = 'false';

let db: typeof import('../server/db');
let jobs: typeof import('../server/engines/jobs');
let visitor: typeof import('../server/engines/visitor');
let passport: typeof import('../server/engines/passport');
let onto: typeof import('../server/engines/ontology');
let app: any;
const H = { 'content-type': 'application/json', 'x-requested-with': 'lumo' };

const DATA = ['Data Analyst', 'Data Scientist', 'Business Data Analyst', 'Analytics Engineer', 'Data Analyst Marketing', 'Data Scientist NLP'];
const MISSIONS = 'Missions\n- Construire des tableaux de bord avec SQL et Python pour les équipes produit\n- Analyser les données clients et présenter tes recommandations\n- Automatiser le reporting hebdomadaire avec dbt\nProfil recherché\n- Formation en statistiques, data ou école d\'ingénieur\n- SQL, Python, Power BI\n';

function seed() {
  let n = 0;
  const add = (over: Partial<import('../server/sources/types').RawPosting> & { title: string; company: { name: string; logoUrl?: string | null; domain?: string | null } }) =>
    jobs.upsertPosting({
      source: 'greenhouse', externalId: `x${++n}`, url: `https://boards.example/${n}`, applyUrl: `https://boards.example/${n}/apply`, official: true,
      location: 'Paris', country: 'France', contract: 'internship', remote: 'hybrid', atsType: 'greenhouse', publishedAt: new Date(Date.now() - n * 3600_000).toISOString(),
      descriptionText: `${over.title}\n${'Rejoins une équipe data de 12 personnes qui travaille avec toutes les équipes du groupe. '.repeat(6)}\n${MISSIONS}`,
      ...over,
    });
  // 14 companies × 2 data internships in Paris (one company has 4): plenty of relevant offers.
  for (let c = 0; c < 14; c++) {
    const company = { name: `Entreprise ${String.fromCharCode(65 + c)}`, domain: `e${c}.example`, logoUrl: c % 2 ? `https://e${c}.example/logo.png` : null };
    for (let k = 0; k < (c === 0 ? 4 : 2); k++) add({ title: `${DATA[(c + k) % DATA.length]} - Stage`, company, salary: c === 3 ? { min: 1400, max: 1600, currency: 'EUR' } : null });
  }
  // Noise the visitor must not see: wrong field, wrong contract, wrong city, senior.
  add({ title: 'Account Executive', company: { name: 'Vente SA' }, contract: 'permanent', descriptionText: 'Vendre notre logiciel aux PME. '.repeat(20) });
  add({ title: 'Senior Data Scientist', company: { name: 'Senior Co' }, contract: 'internship' });
  add({ title: 'Data Analyst - Stage', company: { name: 'Berlin GmbH' }, location: 'Berlin', country: 'Germany' });
  add({ title: 'Data Analyst', company: { name: 'CDI Corp' }, contract: 'permanent' });
}

beforeAll(async () => {
  db = await import('../server/db');
  jobs = await import('../server/engines/jobs');
  visitor = await import('../server/engines/visitor');
  passport = await import('../server/engines/passport');
  onto = await import('../server/engines/ontology');
  const { authRoutes } = await import('../server/routes/auth');
  const { publicRoutes } = await import('../server/routes/public');
  const { csrfGuard } = await import('../server/auth');
  const { Hono } = await import('hono');
  const { issueFormToken } = await import('../server/security/antispam');
  tok = () => issueFormToken(Date.now() - 5000);
  app = new Hono();
  app.use('*', csrfGuard);
  app.route('/', authRoutes);
  app.route('/', publicRoutes);
  seed();
  visitor.resetVisitorCorpus();
});

/** Anti-spam token issued 5 s ago (the forms ask for it when they appear; see server/security/antispam.ts). */
let tok: () => string;
const answers = (over: any = {}) => visitor.VisitorAnswersSchema.parse({ looking: ['internship'], domains: ['data'], places: ['paris'], level: 'master', priorities: [], ...over });

describe('answers → what the engine reads', () => {
  it('maps contracts, places, remote, goal and sizes', () => {
    const p = visitor.prefsFromAnswers(answers({ looking: ['first_job', 'fixed_term'], places: ['lyon', 'remote'], priorities: ['startup', 'training'] }));
    expect(p.contracts).toEqual(['permanent', 'graduate', 'fixed_term']);
    expect(p.locations).toEqual(['Lyon', 'Télétravail']);
    expect(p.remote).toBe('any');
    expect(p.companySizes).toEqual(['startup', 'scaleup']);
    expect(p.environments).toEqual(['learning']);
    expect(visitor.prefsFromAnswers(answers({ places: ['remote'] })).remote).toBe('remote');
    expect(visitor.prefsFromAnswers(answers({ places: ['anywhere', 'paris'] })).locations).toEqual(['France']);
    expect(visitor.goalFromAnswers(answers({ looking: ['apprenticeship'] }))).toBe('apprenticeship');
    expect(visitor.goalFromAnswers(answers({ looking: ['internship', 'first_job'] }))).toBe('first_job');
  });

  it('every domain role resolves to one of its job families, so the ranking really changes', () => {
    for (const [key, d] of Object.entries(visitor.DOMAINS)) {
      for (const r of d.roles) expect(d.fams, `${key}: ${r}`).toContain(onto.titleFamily(r));
    }
  });

  it('the synthetic passport claims no experience and no language (nothing is invented about the person)', () => {
    const P = visitor.passportFromAnswers(answers({ domains: ['data', 'finance'] }));
    expect(P.experiences).toEqual([]);
    expect(P.languages).toEqual([]);
    expect(P.profile.summary).toBe('');
    expect(P.skills.map((s) => s.name)).toContain('sql');
  });

  it('rejects malformed answers', () => {
    expect(visitor.VisitorAnswersSchema.safeParse({ looking: [], domains: ['data'], places: ['paris'], level: 'master' }).success).toBe(false);
    expect(visitor.VisitorAnswersSchema.safeParse({ looking: ['internship'], domains: ['data', 'tech', 'hr', 'legal'], places: ['paris'], level: 'master' }).success).toBe(false);
    expect(visitor.VisitorAnswersSchema.safeParse({ looking: ['internship'], domains: ['data'], places: ['paris'], level: 'master', priorities: ['salary', 'remote', 'impact'] }).success).toBe(false);
  });
});

describe('public ranking', () => {
  it('8 cards at most, the rest only as a count, no repeated company, nothing outside the answers', () => {
    const r = visitor.rankForVisitor(answers(), 'fr');
    expect(r.picks).toHaveLength(8);
    expect(r.total).toBe(30);
    expect(r.more).toBe(22);
    expect(new Set(r.picks.map((p) => p.job.company.id)).size).toBe(8);
    for (const p of r.picks) {
      expect(p.relevant).toBe(true);
      expect(p.job.contract).toBe('internship');
      expect(p.job.location).toBe('Paris');
      expect(p.job.title).not.toMatch(/Senior/);
    }
    // Attractiveness: the offer with a stated salary leads among equals, offers with a logo come before those without.
    expect(r.picks[0].job.company.name).toBe('Entreprise D');
    expect(r.picks.filter((p) => p.job.company.logoUrl).length).toBeGreaterThanOrEqual(6);
  });

  it('POST /api/public/feed: CSRF header required, zod validation, no score in the payload', async () => {
    const body = JSON.stringify({ answers: answers(), locale: 'fr' });
    expect((await app.request('/api/public/feed', { method: 'POST', headers: { 'content-type': 'application/json' }, body })).status).toBe(403);
    expect((await app.request('/api/public/feed', { method: 'POST', headers: H, body: JSON.stringify({ answers: { looking: ['x'] } }) })).status).toBe(400);
    const res = await app.request('/api/public/feed', { method: 'POST', headers: H, body });
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.items).toHaveLength(8);
    expect(j.more).toBe(22);
    const text = JSON.stringify(j);
    expect(text).not.toMatch(/"score"|"rank"|"breakdown"|"signals"/);
    expect(j.items[0].fit.tier.key).toBe('strong');
    expect(j.items[0].fit.reasons[0]).toBe('Stage à Paris, comme tu le cherches');
    expect(j.items[0].detail.missions.length).toBeGreaterThan(0);
  });

  it('completes with a step sideways when the strict answers find too little, and says so', () => {
    const r = visitor.rankForVisitor(answers({ places: ['lyon'] }), 'fr');
    expect(r.total).toBe(0);
    expect(r.more).toBe(0);
    expect(r.picks.length).toBeGreaterThan(0);
    const fit = visitor.visitorFit(r.picks[0], answers({ places: ['lyon'] }), 'fr');
    expect(fit.tier.key).toBe('stretch');
    expect(fit.outsideCriteria[0].key).toBe('place');
  });

  it('showcase: one offer per company, real offers only', async () => {
    const j = await (await app.request('/api/public/showcase')).json();
    expect(j.items.length).toBeGreaterThan(5);
    expect(new Set(j.items.map((x: any) => x.company.name)).size).toBe(j.items.length);
    expect(j.items.some((x: any) => /Senior/.test(x.title))).toBe(false);
  });
});

describe('signup from the visitor flow', () => {
  it('saves the answers as preferences, records the swipes, keeps likes in favourites and skips onboarding', async () => {
    const a = answers({ priorities: ['training'] });
    const feed = visitor.rankForVisitor(a, 'fr').picks;
    const [liked, passed, saved] = feed;
    const res = await app.request('/api/auth/signup', {
      method: 'POST', headers: H,
      body: JSON.stringify({
        email: 'visiteur@example.test', password: 'test-pass-1234', name: 'Camille Test', locale: 'fr', consent: true, formToken: tok(),
        visitor: { answers: a, decisions: [{ jobId: liked.job.id, action: 'like' }, { jobId: passed.job.id, action: 'pass' }, { jobId: saved.job.id, action: 'save' }, { jobId: 'nope', action: 'like' }] },
      }),
    });
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out.onboardingDone).toBe(true);
    expect(out.visitor.decisions).toBe(3);
    const u = db.q.get<any>('SELECT id FROM users WHERE email=?', ['visiteur@example.test']);
    const prefs = passport.getPreferences(u.id);
    expect(prefs.contracts).toEqual(['internship']);
    expect(prefs.locations).toEqual(['Paris']);
    expect(prefs.roles).toEqual(['Data analyst', 'Data scientist']);
    expect(prefs.environments).toEqual(['learning']);
    const profile = passport.getProfile(u.id);
    expect(profile.onboardingDone).toBe(true);
    expect(profile.goal).toBe('internship');
    const inter = db.q.all<any>('SELECT job_id, action FROM job_interactions WHERE user_id=? ORDER BY action', [u.id]);
    expect(inter.map((x) => x.action)).toEqual(['like', 'pass', 'save']);
    // A visitor's right swipe keeps the offer, it never starts preparing an application.
    const apps = db.q.all<any>('SELECT job_id, status FROM applications WHERE user_id=?', [u.id]);
    expect(apps.map((x) => x.status)).toEqual(['saved', 'saved']);
    expect(db.q.get<any>("SELECT COUNT(*) n FROM agent_tasks WHERE user_id=? AND type='prepare_application'", [u.id]).n).toBe(0);
    // Learned from the swipes.
    expect(Object.keys(passport.getLearned(u.id)).length).toBeGreaterThan(0);
    // No invented skill or experience on the profile.
    expect(passport.getPassport(u.id).skills).toEqual([]);
    expect(passport.getPassport(u.id).experiences).toEqual([]);
  });

  it('plain signup still works and leaves onboarding to do', async () => {
    const res = await app.request('/api/auth/signup', { method: 'POST', headers: H, body: JSON.stringify({ email: 'simple@example.test', password: 'test-pass-1234', name: 'Sam', consent: true, formToken: tok() }) });
    expect(res.status).toBe(200);
    expect((await res.json()).onboardingDone).toBe(false);
  });

  it('LinkedIn is hidden until configured, and the providers endpoint says what it needs', async () => {
    const j = await (await app.request('/api/auth/providers')).json();
    expect(j.linkedin.enabled).toBe(false);
    expect(j.linkedin.requires).toMatch(/LINKEDIN_CLIENT_ID/);
  });
});
