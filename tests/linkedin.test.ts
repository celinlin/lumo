import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

/**
 * « Continuer avec LinkedIn » (OpenID Connect): state cookie, code exchange, verified email, account linking.
 * LinkedIn itself is replaced by a fake fetch; the discovery document, token and userinfo shapes follow LinkedIn's.
 */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-li-'));
process.env.DATA_DIR = dir;
process.env.DB_PATH = path.join(dir, 'li.db');
process.env.DEMO_MODE = 'false';
process.env.WORKER_INLINE = 'false';
process.env.PUBLIC_URL = 'http://localhost:8787';
process.env.LINKEDIN_CLIENT_ID = 'test-client';
process.env.LINKEDIN_CLIENT_SECRET = 'test-secret';

let app: any;
let db: typeof import('../server/db');
const realFetch = globalThis.fetch;

/** Fake LinkedIn: discovery, token and userinfo; records what Lumo sent. */
function fakeLinkedIn(user: Record<string, unknown>, opts: { tokenStatus?: number } = {}) {
  const sent: { url: string; body?: string; auth?: string }[] = [];
  vi.stubGlobal('fetch', async (input: any, init?: any) => {
    const url = String(input);
    sent.push({ url, body: init?.body ? String(init.body) : undefined, auth: init?.headers?.authorization });
    if (url.endsWith('/.well-known/openid-configuration'))
      return new Response(JSON.stringify({ issuer: 'https://www.linkedin.com/oauth', authorization_endpoint: 'https://www.linkedin.com/oauth/v2/authorization', token_endpoint: 'https://www.linkedin.com/oauth/v2/accessToken', userinfo_endpoint: 'https://api.linkedin.com/v2/userinfo' }), { status: 200 });
    if (url === 'https://www.linkedin.com/oauth/v2/accessToken') return new Response(JSON.stringify({ access_token: 'at-123', expires_in: 3600, id_token: 'x' }), { status: opts.tokenStatus ?? 200 });
    if (url === 'https://api.linkedin.com/v2/userinfo') return new Response(JSON.stringify(user), { status: 200 });
    return realFetch(input, init);
  });
  return sent;
}

/** Runs /start then /callback like a browser would, carrying the state cookie. */
async function roundTrip(query: string, cbExtra = '') {
  const start = await app.request(`/api/auth/linkedin/start?${query}`);
  expect(start.status).toBe(302);
  const loc = new URL(start.headers.get('location')!);
  const cookie = start.headers.get('set-cookie')!.split(';')[0];
  const state = loc.searchParams.get('state')!;
  const cb = await app.request(`/api/auth/linkedin/callback?code=abc&state=${cbExtra || state}`, { headers: { cookie } });
  return { start, loc, cookie, cb, location: cb.headers.get('location') || '', setCookie: cb.headers.get('set-cookie') || '' };
}

beforeAll(async () => {
  db = await import('../server/db');
  const { linkedinRoutes } = await import('../server/routes/linkedin');
  const { authRoutes } = await import('../server/routes/auth');
  const { Hono } = await import('hono');
  app = new Hono();
  app.route('/', authRoutes);
  app.route('/', linkedinRoutes);
});
afterEach(() => vi.unstubAllGlobals());

describe('LinkedIn sign-in', () => {
  it('is enabled by the two variables and sends the right authorization request', async () => {
    fakeLinkedIn({});
    const p = await (await app.request('/api/auth/providers')).json();
    expect(p.linkedin.enabled).toBe(true);
    const start = await app.request('/api/auth/linkedin/start?consent=1&next=/decouvrir?from=linkedin');
    const loc = new URL(start.headers.get('location')!);
    expect(loc.origin + loc.pathname).toBe('https://www.linkedin.com/oauth/v2/authorization');
    expect(Object.fromEntries(loc.searchParams)).toMatchObject({ response_type: 'code', client_id: 'test-client', redirect_uri: 'http://localhost:8787/api/auth/linkedin/callback', scope: 'openid profile email' });
    expect(loc.searchParams.get('state')!.length).toBeGreaterThan(20);
    expect(loc.searchParams.get('nonce')!.length).toBeGreaterThan(20);
    const sc = start.headers.get('set-cookie')!;
    expect(sc).toMatch(/^lumo_oidc=/);
    expect(sc).toMatch(/HttpOnly/i);
    expect(sc).toMatch(/Max-Age=600/);
    expect(sc).not.toContain(loc.searchParams.get('state')); // encoded, not a bare copy readable as a query value
  });

  it('creates an account when the person consented, then logs it in', async () => {
    const sent = fakeLinkedIn({ sub: 'li-sub-1', email: 'Nina.Li@Example.com', email_verified: true, name: 'Nina Li', locale: 'fr_FR' });
    const r = await roundTrip('consent=1&next=/decouvrir?from=linkedin');
    expect(r.location).toBe('/decouvrir?from=linkedin&linkedin=created');
    expect(r.setCookie).toMatch(/lumo_sid=/);
    const tokenCall = sent.find((s) => s.url.endsWith('/accessToken'))!;
    expect(new URLSearchParams(tokenCall.body)).toEqual(new URLSearchParams({ grant_type: 'authorization_code', code: 'abc', redirect_uri: 'http://localhost:8787/api/auth/linkedin/callback', client_id: 'test-client', client_secret: 'test-secret' }));
    expect(sent.find((s) => s.url.endsWith('/userinfo'))!.auth).toBe('Bearer at-123');
    const u = db.q.get<any>("SELECT id, name, password_hash FROM users WHERE email='nina.li@example.com'");
    expect(u.name).toBe('Nina Li');
    expect(u.password_hash).toBeFalsy();
    expect(db.q.get<any>("SELECT user_id FROM user_identities WHERE provider='linkedin' AND subject='li-sub-1'").user_id).toBe(u.id);
    // The same LinkedIn identity logs into the same account next time, without consent needed.
    const again = await roundTrip('next=/app/discover');
    expect(again.location).toBe('/app/discover?linkedin=ok');
    expect(db.q.get<any>("SELECT count(*) n FROM users WHERE email='nina.li@example.com'").n).toBe(1);
  });

  it('links an existing email account instead of creating a second one', async () => {
    const res = await app.request('/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'lumo' }, body: JSON.stringify({ name: 'Omar', email: 'omar@example.com', password: 'motdepasse-solide-42', consent: true, formToken: (await import('../server/security/antispam')).issueFormToken(Date.now() - 5000) }) });
    expect(res.status).toBe(200);
    fakeLinkedIn({ sub: 'li-sub-2', email: 'omar@example.com', email_verified: true, name: 'Omar B' });
    const r = await roundTrip('next=/app/discover');
    expect(r.location).toBe('/app/discover?linkedin=ok');
    const id = db.q.get<any>("SELECT id FROM users WHERE email='omar@example.com'").id;
    expect(db.q.get<any>("SELECT user_id FROM user_identities WHERE subject='li-sub-2'").user_id).toBe(id);
  });

  it('refuses a wrong state, an unverified email, a new account without consent, and an outside redirect', async () => {
    fakeLinkedIn({ sub: 'li-sub-3', email: 'new@example.com', email_verified: true });
    expect((await roundTrip('consent=1', 'forged-state-value-of-any-length')).location).toBe('/login?linkedin=state');
    expect((await app.request('/api/auth/linkedin/callback?code=abc&state=x')).headers.get('location')).toBe('/login?linkedin=state');
    expect((await roundTrip('next=/decouvrir?from=linkedin')).location).toBe('/decouvrir?linkedin=consent');
    expect(db.q.get<any>("SELECT count(*) n FROM users WHERE email='new@example.com'").n).toBe(0);
    vi.unstubAllGlobals();
    fakeLinkedIn({ sub: 'li-sub-4', email: 'unverified@example.com', email_verified: false });
    expect((await roundTrip('consent=1')).location).toBe('/login?linkedin=email');
    vi.unstubAllGlobals();
    fakeLinkedIn({ sub: 'li-sub-5', email: 'evil@example.com', email_verified: true }, {});
    expect((await roundTrip('consent=1&next=//evil.example/x')).location).toBe('/app/discover?linkedin=created');
    vi.unstubAllGlobals();
    fakeLinkedIn({ sub: 'li-sub-6', email: 'x@example.com', email_verified: true }, { tokenStatus: 400 });
    expect((await roundTrip('consent=1')).location).toBe('/login?linkedin=error');
  });
});
