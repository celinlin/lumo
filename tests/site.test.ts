import { describe, it, expect, beforeAll, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

/**
 * Public site before launch: cookieless audience endpoint, signup anti-spam, robots/sitemap, 404 behaviour, legal pages.
 */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-site-'));
process.env.DATA_DIR = dir;
process.env.DB_PATH = path.join(dir, 's.db');
process.env.DEMO_MODE = 'false';
process.env.WORKER_INLINE = 'false';
process.env.PUBLIC_URL = 'https://lumo-app.fly.dev';

let db: typeof import('../server/db');
let metrics: typeof import('../server/routes/metrics');
let antispam: typeof import('../server/security/antispam');
let spa: typeof import('../server/spa');
let seo: typeof import('../server/routes/seo');
let app: any;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const H = { 'content-type': 'application/json', 'x-requested-with': 'lumo', 'user-agent': UA };
const post = (url: string, body: any, headers: Record<string, string> = {}) => app.request(url, { method: 'POST', headers: { ...H, ...headers }, body: JSON.stringify(body) });

beforeAll(async () => {
  db = await import('../server/db');
  metrics = await import('../server/routes/metrics');
  antispam = await import('../server/security/antispam');
  spa = await import('../server/spa');
  seo = await import('../server/routes/seo');
  const { authRoutes } = await import('../server/routes/auth');
  const { csrfGuard } = await import('../server/auth');
  const { rateLimit } = await import('../server/security/protect');
  const { Hono } = await import('hono');
  app = new Hono();
  app.use('*', rateLimit);
  app.use('*', csrfGuard);
  app.route('/', seo.seoRoutes);
  app.route('/', metrics.metricsRoutes);
  app.route('/', authRoutes);
});

const rows = () => db.q.all<any>('SELECT * FROM audience_events ORDER BY id');

describe('cookieless audience', () => {
  it('records the path without query, the referring host and a device class, and nothing that identifies anyone', async () => {
    const res = await post('/api/metrics/pageview', { path: '/decouvrir?utm_source=x&email=a@b.c#top', referrer: 'https://www.google.com/search?q=lumo', entry: true }, { 'x-forwarded-for': '198.51.100.23', host: 'lumo-app.fly.dev' });
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toBeNull();
    const r = rows().at(-1);
    expect(r).toMatchObject({ kind: 'view', name: '/decouvrir', referrer: 'google.com', device: 'mobile', entry: 1 });
    // No column can hold an IP, a user id or the user agent, and none of them leaked into a value.
    const cols = (db.db.prepare('PRAGMA table_info(audience_events)').all() as { name: string }[]).map((c) => c.name);
    expect(cols.sort()).toEqual(['day', 'device', 'entry', 'id', 'kind', 'name', 'referrer']);
    expect(JSON.stringify(rows())).not.toMatch(/198\.51\.100\.23|iPhone|a@b\.c/);
  });

  it('collapses ids in paths and ignores the referrer of a navigation inside the app', async () => {
    await post('/api/metrics/pageview', { path: '/app/apply/ap_8f3k2l9d0q1w2e3r4t5y', referrer: 'https://news.example.org/x', entry: false });
    expect(rows().at(-1)).toMatchObject({ name: '/app/apply/:id', referrer: null, entry: 0 });
    await post('/api/metrics/pageview', { path: '/', referrer: 'https://lumo-app.fly.dev/cgu', entry: true }, { host: 'lumo-app.fly.dev' });
    expect(rows().at(-1)).toMatchObject({ name: '/', referrer: null });
  });

  it('ignores robots, automated browsers and requests without a user agent', async () => {
    const before = rows().length;
    for (const ua of ['Googlebot/2.1 (+http://www.google.com/bot.html)', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0 Safari/537.36', 'curl/8.4.0', 'facebookexternalhit/1.1', ''])
      expect((await post('/api/metrics/pageview', { path: '/', entry: true }, { 'user-agent': ua })).status).toBe(204);
    expect(rows().length).toBe(before);
    expect(metrics.isBot(UA)).toBe(false);
  });

  it('needs the CSRF header like every other state-changing route', async () => {
    const res = await app.request('/api/metrics/pageview', { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA }, body: JSON.stringify({ path: '/' }) });
    expect(res.status).toBe(403);
  });

  it('accepts only the client-side funnel steps (signups are recorded by the server)', async () => {
    await post('/api/metrics/step', { step: 'gate_shown' });
    expect(rows().at(-1)).toMatchObject({ kind: 'step', name: 'gate_shown' });
    const before = rows().length;
    await post('/api/metrics/step', { step: 'signup_visitor' });
    expect(rows().length).toBe(before);
  });

  it('is rate-limited per IP', async () => {
    let last = 204;
    for (let i = 0; i < 121; i++) last = (await post('/api/metrics/pageview', { path: '/cgu' }, { 'x-forwarded-for': '203.0.113.77' })).status;
    expect(last).toBe(429);
    expect((await post('/api/metrics/pageview', { path: '/cgu' }, { 'x-forwarded-for': '203.0.113.78' })).status).toBe(204);
  });

  it('purges rows older than 13 months and reports the funnel', () => {
    db.q.run("INSERT INTO audience_events (day, kind, name) VALUES ('2020-01-01', 'view', '/')");
    expect(metrics.purgeAudience(true)).toBe(1);
    const r = metrics.audienceReport(30);
    expect(r.series).toHaveLength(30);
    expect(r.funnel.decouvrir).toBeGreaterThanOrEqual(1);
    expect(r.funnel.gate).toBe(1);
    expect(r.topReferrers).toEqual([{ host: 'google.com', visits: 1 }]);
  });
});

describe('signup anti-spam', () => {
  const body = (over: any = {}) => ({ email: `p${Math.random().toString(36).slice(2)}@example.test`, password: 'motdepasse-solide-42', name: 'Pat Test', consent: true, formToken: antispam.issueFormToken(Date.now() - 5000), ...over });

  it('accepts a normal signup and records it as an anonymous funnel step', async () => {
    const res = await post('/api/auth/signup', body());
    expect(res.status).toBe(200);
    expect(rows().at(-1)).toMatchObject({ kind: 'step', name: 'signup_direct' });
  });

  it('refuses a filled honeypot with a generic error, before looking at the email', async () => {
    await post('/api/auth/signup', body({ email: 'taken@example.test' }));
    const res = await post('/api/auth/signup', body({ email: 'taken@example.test', website: 'https://spam.example' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'rejected' }); // not « email_taken »: a robot learns nothing
  });

  it('refuses a form sent less than 2 seconds after it appeared, a missing or forged token, and an expired one', async () => {
    for (const formToken of [antispam.issueFormToken(Date.now() - 500), undefined, `${Date.now() - 5000}.${'x'.repeat(32)}`, antispam.issueFormToken(Date.now() - 25 * 3600_000)]) {
      const res = await post('/api/auth/signup', body({ formToken }));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('rejected');
    }
    expect(antispam.checkSignup({ formToken: antispam.issueFormToken(Date.now() - 1999) })).toEqual({ ok: false, reason: 'too_fast' });
  });

  it('hands out a token the server accepts once 2 seconds have passed', async () => {
    const { token } = await (await app.request('/api/auth/form-token')).json();
    expect(antispam.checkSignup({ formToken: token }).ok).toBe(false);
    expect(antispam.checkSignup({ formToken: token }, Date.now() + 2100).ok).toBe(true);
  });
});

describe('robots.txt and sitemap.xml', () => {
  it('lists the public pages only, on the PUBLIC_URL host', async () => {
    const xml = await (await app.request('/sitemap.xml')).text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual(['/', '/decouvrir', '/login', '/signup', '/cgu', '/confidentialite', '/mentions-legales'].map((p) => `https://lumo-app.fly.dev${p}`));
    expect(xml).not.toMatch(/\/app|\/api|\/files/);
    const robots = await (await app.request('/robots.txt')).text();
    expect(robots).toContain('Sitemap: https://lumo-app.fly.dev/sitemap.xml');
    expect(robots).toContain('Disallow: /app/');
  });
});

describe('404', () => {
  it('answers 200 for app routes (deep links included) and 404 for anything else', () => {
    for (const p of ['/', '/decouvrir', '/login', '/signup', '/cgu', '/confidentialite', '/mentions-legales', '/onboarding', '/app', '/app/discover', '/app/apply/ap_123', '/app/studio/doc_9', '/decouvrir/']) expect(spa.fallbackStatus(p), p).toBe(200);
    for (const p of ['/nimporte-quoi', '/assets/missing-abc.js', '/wp-login.php', '/applications', '/decouvrir/x', '/.env']) expect(spa.fallbackStatus(p), p).toBe(404);
  });

  it('every public page of the server list is a route of the app, and the app sends unknown paths to its 404 page', () => {
    const appTsx = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
    for (const p of spa.PUBLIC_PAGES) expect(appTsx, p).toContain(`path="${p}"`);
    expect(appTsx).toMatch(/<Route path="\*" element={<NotFound \/>} \/>/);
    expect(appTsx).not.toMatch(/path="\*" element={<Navigate/);
  });
});

describe('legal pages', () => {
  it('render in French with the contact, the hosting place and the visible placeholders', async () => {
    vi.stubGlobal('navigator', { language: 'fr-FR' }); // the i18n picks French from the browser language
    const { MemoryRouter } = await import('react-router-dom');
    const { I18nProvider } = await import('../src/i18n');
    const { SessionProvider } = await import('../src/lib/session');
    const { default: Legal } = await import('../src/pages/Legal');
    const html = (doc: 'privacy' | 'terms' | 'notice') => renderToString(createElement(I18nProvider, null, createElement(SessionProvider, null, createElement(MemoryRouter, null, createElement(Legal, { doc })))));
    const privacy = html('privacy');
    expect(privacy).toContain('Politique de confidentialité');
    expect(privacy).toContain('lumoapp68@gmail.com');
    expect(privacy).toContain('Francfort');
    expect(privacy).toContain('id="cookies"');
    expect(privacy).toContain('__Host-lumo_sid');
    expect(privacy).toContain('à compléter');
    expect(html('terms')).toContain('Conditions générales d&#x27;utilisation');
    const notice = html('notice');
    expect(notice).toContain('Fly.io, Inc.');
    expect(notice).toContain('Mentions légales');
    vi.stubGlobal('navigator', { language: 'en-GB' });
    expect(html('privacy')).toContain('Privacy policy');
    vi.unstubAllGlobals();
  });

  it('the legal texts carry no em dash and no middle dot used as a separator', async () => {
    const { LEGAL_DOCS } = await import('../src/features/legal/content');
    const all = JSON.stringify(LEGAL_DOCS);
    expect(all).not.toMatch(/—/);
    expect(all).not.toMatch(/ · /);
  });
});
