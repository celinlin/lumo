import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-coll-'));
process.env.DATA_DIR = dir;
process.env.DB_PATH = path.join(dir, 'c.db');
process.env.DEMO_MODE = 'false';
process.env.WORKER_INLINE = 'false';

let robots: typeof import('../server/sources/robots');
let jsonld: typeof import('../server/sources/jsonld');
let detect: typeof import('../server/sources/detect');
let jobs: typeof import('../server/engines/jobs');
let conns: typeof import('../server/sources/connectors');
let db: typeof import('../server/db');
beforeAll(async () => {
  robots = await import('../server/sources/robots');
  jsonld = await import('../server/sources/jsonld');
  detect = await import('../server/sources/detect');
  jobs = await import('../server/engines/jobs');
  conns = await import('../server/sources/connectors');
  db = await import('../server/db');
});
afterEach(() => vi.unstubAllGlobals());

describe('robots.txt', () => {
  const txt = `User-agent: LinkedInBot\nAllow: /v1/\n\nUser-agent: *\nDisallow: /private\nAllow: /private/jobs$\nDisallow: /*.pdf$\nSitemap: https://x.com/sitemap.xml`;
  it('applies the * group, longest match wins, $ anchors', () => {
    const r = robots.parseRobots(txt);
    expect(r.sitemaps).toEqual(['https://x.com/sitemap.xml']);
    expect(robots.isAllowed(r, '/jobs/1')).toBe(true);
    expect(robots.isAllowed(r, '/private/x')).toBe(false);
    expect(robots.isAllowed(r, '/private/jobs')).toBe(true);
    expect(robots.isAllowed(r, '/doc.pdf')).toBe(false);
  });
  it('a disallow-all for * blocks us even if another bot is allowed', () => {
    const r = robots.parseRobots('User-agent: LinkedInBot\nAllow: /\n\nUser-agent: *\nDisallow: /');
    expect(robots.isAllowed(r, '/v1/companies/x')).toBe(false);
  });
  it('empty Disallow means everything is allowed', () => {
    expect(robots.isAllowed(robots.parseRobots('User-agent: *\nDisallow:'), '/anything')).toBe(true);
  });
});

describe('JSON-LD JobPosting', () => {
  const html = `<html><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"X"},{"@type":"JobPosting","title":"Chef de projet digital (H/F)","description":"<p>Tu piloteras la refonte du site avec l'équipe produit, design et data, en CDI.</p><ul><li>Gestion de projet</li></ul>","datePosted":"2026-11-20","employmentType":"FULL_TIME","hiringOrganization":{"name":"Atelier Nova","sameAs":"https://www.ateliernova.fr","logo":"https://www.ateliernova.fr/logo.png"},"jobLocation":{"address":{"addressLocality":"Paris","addressCountry":"FR"}},"baseSalary":{"currency":"EUR","value":{"minValue":45000,"maxValue":52000}},"identifier":{"value":"AN-42"}}]}</script></html>`;
  it('extracts and normalises exactly what the employer published', () => {
    const [jp] = jsonld.extractJobPostings(html);
    const raw = jsonld.jobPostingToRaw(jp, 'https://careers.ateliernova.fr/jobs/42')!;
    expect(raw.title).toBe('Chef de projet digital (H/F)');
    expect(raw.company).toMatchObject({ name: 'Atelier Nova', domain: 'ateliernova.fr', logoUrl: 'https://www.ateliernova.fr/logo.png' });
    expect(raw.location).toBe('Paris');
    expect(raw.contract).toBe('permanent');
    expect(raw.salary).toMatchObject({ min: 45000, max: 52000, currency: 'EUR' });
    expect(raw.externalId).toBe('AN-42');
  });
  it('never fills missing fields (no salary → null)', () => {
    const raw = jsonld.jobPostingToRaw({ '@type': 'JobPosting', title: 'Data Analyst', description: 'x'.repeat(120) }, 'https://a.b/c')!;
    expect(raw.salary).toBeNull();
    expect(raw.contract).toBeNull();
  });
});

describe('ATS detection', () => {
  it('from URLs', () => {
    expect(detect.detectFromUrl('https://boards.greenhouse.io/datadog')).toMatchObject({ ats: 'greenhouse', token: 'datadog' });
    expect(detect.detectFromUrl('https://boards-api.greenhouse.io/v1/boards/algolia/jobs')).toMatchObject({ ats: 'greenhouse', token: 'algolia' });
    expect(detect.detectFromUrl('https://jobs.lever.co/swile/abc')).toMatchObject({ ats: 'lever', token: 'swile' });
    expect(detect.detectFromUrl('https://jobs.ashbyhq.com/alan')).toMatchObject({ ats: 'ashby', token: 'alan' });
    expect(detect.detectFromUrl('https://jobs.smartrecruiters.com/Believe/744000')).toMatchObject({ ats: 'smartrecruiters', token: 'Believe' });
    expect(detect.detectFromUrl('https://payfit.teamtailor.com/jobs')).toMatchObject({ ats: 'teamtailor', token: 'payfit' });
    expect(detect.detectFromUrl('https://livestorm.recruitee.com/')).toMatchObject({ ats: 'recruitee', token: 'livestorm' });
    expect(detect.detectFromUrl('https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite?q=France')).toMatchObject({ ats: 'workday', token: 'nvidia.wd5/NVIDIAExternalCareerSite?q=France' });
    expect(detect.detectFromUrl('https://www.example.com/careers')).toBeNull();
  });
  it('from careers-page HTML', () => {
    expect(detect.detectFromHtml('<script src="https://boards.greenhouse.io/embed/job_board/js?for=mirakl"></script>')).toMatchObject({ ats: 'greenhouse', token: 'mirakl' });
    expect(detect.detectFromHtml('<a href="https://jobs.lever.co/malt">jobs</a>')).toMatchObject({ ats: 'lever', token: 'malt' });
    expect(detect.detectFromHtml('<img src="https://images.teamtailor-cdn.com/x.jpg">', 'https://careers.payfit.com/')).toMatchObject({ ats: 'teamtailor', token: 'careers.payfit.com' });
    expect(detect.detectFromHtml('<a href="https://www.teamtailor.com">Powered by</a>')).toBeNull();
  });
});

describe('contract detection is conservative', () => {
  it('does not read the French word « vie » as a VIE', () => {
    expect(conns.guessContract('Account Executive', 'Une culture où il fait bon vivre : la vie au bureau…')).toBeNull();
    expect(conns.guessContract('Business Developer', 'Mission en VIE à Singapour')).toBe('vie');
    expect(conns.guessContract('Stage — Data Analyst')).toBe('internship');
    expect(conns.guessContract('Product Owner', 'Poste en CDI basé à Paris')).toBe('permanent');
  });
});

const base = (over: Partial<import('../server/sources/types').RawPosting> = {}) => ({
  source: 'greenhouse', externalId: 'acme:1', url: 'https://boards.greenhouse.io/acme/jobs/1', applyUrl: 'https://boards.greenhouse.io/acme/jobs/1', official: true,
  company: { name: 'Acme SAS' }, title: 'Product Manager (H/F)', location: 'Paris, France', contract: 'permanent', remote: 'hybrid',
  descriptionText: 'Tu piloteras la roadmap produit avec les équipes design et tech. '.repeat(20), publishedAt: '2026-11-01', atsType: 'greenhouse', ...over,
});

describe('change detection', () => {
  it('created → unchanged → updated → expired → reopened, each logged once', () => {
    const a = jobs.upsertPosting(base(), null, 'board1');
    expect(a.created).toBe(true);
    const same = jobs.upsertPosting(base(), null, 'board1');
    expect(same).toMatchObject({ created: false, updated: false });
    const mod = jobs.upsertPosting(base({ descriptionText: base().descriptionText + ' Salaire 55k.' }), null, 'board1');
    expect(mod.updated).toBe(true);
    const n = jobs.expireMissing('greenhouse', 'acme:', new Set(), 'board1');
    expect(n).toBe(1);
    expect(jobs.getJob(a.jobId)!.status).toBe('expired');
    const back = jobs.upsertPosting(base({ descriptionText: base().descriptionText + ' Salaire 55k.' }), null, 'board1');
    expect(back.reopened).toBe(true);
    const kinds = db.q.all<any>('SELECT kind FROM job_events WHERE job_id=? ORDER BY rowid', [a.jobId]).map((r) => r.kind);
    expect(kinds).toEqual(['created', 'updated', 'expired', 'reopened']);
  });
});

describe('dedup across sources', () => {
  it('the same offer on the career site and on its ATS is one job; the ATS stays the place to apply', () => {
    const viaSite = jobs.upsertPosting(base({ source: 'careersite', externalId: 'brio.fr:99', company: { name: 'Brio' }, title: 'Product Manager', url: 'https://brio.fr/jobs/99', applyUrl: 'https://brio.fr/jobs/99', atsType: 'careersite' }));
    const viaAts = jobs.upsertPosting(base({ externalId: 'brio:2', company: { name: 'Brio SAS' }, title: 'Product Manager - H/F', url: 'https://boards.greenhouse.io/brio/jobs/2', applyUrl: 'https://boards.greenhouse.io/brio/jobs/2' }));
    expect(viaAts.jobId).toBe(viaSite.jobId);
    const j = jobs.getJob(viaSite.jobId)!;
    expect(j.sources.map((s) => s.source).sort()).toEqual(['careersite', 'greenhouse']);
    expect(j.applyUrl).toContain('greenhouse.io');
  });
  it('two genuinely different posts (other city) are never merged', () => {
    const a = jobs.upsertPosting(base({ externalId: 'acme:10', title: 'Data Analyst', location: 'Paris' }));
    const b = jobs.upsertPosting(base({ externalId: 'acme:11', title: 'Data Analyst', location: 'Lyon' }));
    expect(a.jobId).not.toBe(b.jobId);
  });
});

describe('official apply API (Greenhouse) — never claims success without confirmation', () => {
  const ctx = (answers: any[] = []) => ({
    firstName: 'Léa', lastName: 'Martin', email: 'lea@example.com', phone: '0600000000', city: 'Lyon',
    cvPath: (() => { const p = path.join(dir, 'cv.pdf'); fs.writeFileSync(p, '%PDF-1.4 test'); return p; })(),
    answers, answerFor: (label: string) => (/disponibilit/i.test(label) ? 'Dans 1 mois' : null),
  });
  const questions = (extra: any[] = []) => ({
    absolute_url: 'https://boards.greenhouse.io/acme/jobs/1',
    questions: [
      { label: 'First Name', required: true, fields: [{ name: 'first_name', type: 'input_text' }] },
      { label: 'Last Name', required: true, fields: [{ name: 'last_name', type: 'input_text' }] },
      { label: 'Email', required: true, fields: [{ name: 'email', type: 'input_text' }] },
      { label: 'Resume/CV', required: true, fields: [{ name: 'resume', type: 'input_file' }, { name: 'resume_text', type: 'textarea' }] },
      { label: 'Disponibilité ?', required: true, fields: [{ name: 'question_1', type: 'input_text' }] },
      ...extra,
    ],
  });
  it('stops on an unknown required question', async () => {
    const { greenhouseApi } = await import('../server/agents/apply/apiConnectors');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(questions([{ label: 'Pourquoi nous ?', required: true, fields: [{ name: 'question_2', type: 'textarea' }] }])), { status: 200 })));
    await expect(greenhouseApi.submit({ board: 'acme', jobId: 1 }, 'key', ctx() as any)).rejects.toMatchObject({ reason: 'unknown_question' });
  });
  it('sends multipart with Basic auth and returns the application id', async () => {
    const { greenhouseApi } = await import('../server/agents/apply/apiConnectors');
    const calls: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      calls.push({ url, init });
      return init?.method === 'POST' ? new Response(JSON.stringify({ success: 'Candidate saved successfully', application_id: 987 }), { status: 200 }) : new Response(JSON.stringify(questions()), { status: 200 });
    }));
    const r = await greenhouseApi.submit({ board: 'acme', jobId: 1 }, 'secret-key', ctx() as any);
    expect(r.reference).toBe('987');
    const post = calls.find((c) => c.init?.method === 'POST');
    expect(post.init.headers.authorization).toBe(`Basic ${Buffer.from('secret-key:').toString('base64')}`);
    expect((post.init.body as FormData).get('question_1')).toBe('Dans 1 mois');
  });
  it('a refused submission is a blocker, not a success', async () => {
    const { greenhouseApi } = await import('../server/agents/apply/apiConnectors');
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: any) => (init?.method === 'POST' ? new Response('{"error":"Invalid attributes"}', { status: 422 }) : new Response(JSON.stringify(questions()), { status: 200 }))));
    await expect(greenhouseApi.submit({ board: 'acme', jobId: 1 }, 'k', ctx() as any)).rejects.toMatchObject({ reason: 'no_confirmation' });
  });
  it('credentials are encrypted at rest', async () => {
    const { encryptSecret } = await import('../server/agents/apply/apiConnectors');
    const enc = encryptSecret('my-employer-key');
    expect(enc).not.toContain('my-employer-key');
    expect(enc.split('.')).toHaveLength(3);
  });
});
