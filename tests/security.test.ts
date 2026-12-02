import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { assertPublicUrl, rateLimit, loginFailed, loginLocked, loginSucceeded } from '../server/security/protect';

describe('SSRF guard', () => {
  it('refuses internal, loopback, link-local and odd-port targets', async () => {
    for (const u of ['http://localhost/x', 'http://127.0.0.1/', 'http://10.0.0.5/', 'http://169.254.169.254/latest/meta-data', 'http://192.168.1.1', 'http://[::1]/', 'ftp://example.com', 'http://user:pw@example.com', 'http://example.com:6379/', 'http://foo.internal/']) {
      await expect(assertPublicUrl(u), u).rejects.toThrow('invalid_url');
    }
  });
  it('accepts a public https URL', async () => {
    await expect(assertPublicUrl('https://jobs.lever.co/swile')).resolves.toBeInstanceOf(URL);
  });
});

describe('rate limit', () => {
  it('returns 429 with Retry-After once the auth budget is spent', async () => {
    const app = new Hono();
    app.use('*', rateLimit);
    app.post('/api/auth/login', (c) => c.json({ ok: true }));
    let last = 200;
    for (let i = 0; i < 21; i++) last = (await app.request('/api/auth/login', { method: 'POST', headers: { 'x-forwarded-for': '203.0.113.9' } })).status;
    expect(last).toBe(429);
    const other = await app.request('/api/auth/login', { method: 'POST', headers: { 'x-forwarded-for': '203.0.113.10' } });
    expect(other.status).toBe(200); // per-IP buckets
  });
});

describe('login lockout', () => {
  it('locks an account after 6 failures and clears on success', () => {
    const e = 'victim@example.com';
    for (let i = 0; i < 5; i++) loginFailed(e);
    expect(loginLocked(e)).toBe(false);
    loginFailed(e);
    expect(loginLocked(e)).toBe(true);
    loginSucceeded(e);
    expect(loginLocked(e)).toBe(false);
  });
});
