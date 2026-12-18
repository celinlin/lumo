import dns from 'node:dns/promises';
import net from 'node:net';
import type { Context, Next } from 'hono';

/**
 * Server-side protections shared by every route:
 *  - rate limits (per IP, and stricter buckets for expensive or sensitive endpoints)
 *  - login lockout after repeated failures (per account)
 *  - SSRF guard for any URL a user gives us (job import, career site, portfolio)
 *  - extra security headers (HSTS in production, Permissions-Policy, COOP)
 * In-memory: enough for a single node. Behind several nodes, move the buckets to Postgres/Redis.
 */

type Bucket = { n: number; reset: number };
const buckets = new Map<string, Bucket>();
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k); }, 60_000).unref?.();

function hit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { n: 1, reset: now + windowMs }); return { ok: true, retry: 0 }; }
  b.n++;
  return b.n <= limit ? { ok: true, retry: 0 } : { ok: false, retry: Math.ceil((b.reset - now) / 1000) };
}

export const clientIp = (c: Context) => (c.req.header('x-forwarded-for')?.split(',')[0] || c.req.header('x-real-ip') || 'local').trim();

/** Endpoint-specific budgets (method + path prefix). The first match wins; everything else falls back to "default". */
const RULES: { m?: string; p: RegExp; limit: number; windowMs: number; name: string }[] = [
  { m: 'POST', p: /^\/api\/auth\/(login|signup|demo)/, limit: 20, windowMs: 10 * 60_000, name: 'auth' },
  { p: /^\/api\/auth\/linkedin\//, limit: 30, windowMs: 10 * 60_000, name: 'oauth' },
  // Visitor feed (no session): each call ranks every open offer, so a tighter budget than the default.
  { m: 'POST', p: /^\/api\/public\//, limit: 40, windowMs: 10 * 60_000, name: 'public' },
  { m: 'POST', p: /^\/api\/(jobs\/import|import\/)/, limit: 20, windowMs: 10 * 60_000, name: 'import' },
  { m: 'POST', p: /^\/api\/applications\/authorize/, limit: 30, windowMs: 10 * 60_000, name: 'authorize' },
  { m: 'POST', p: /^\/api\/(swipe|jobs\/[^/]+\/prepare)/, limit: 240, windowMs: 10 * 60_000, name: 'swipe' },
  // Cookieless audience: a page view per navigation is plenty; anything above is a script.
  { m: 'POST', p: /^\/api\/metrics\//, limit: 120, windowMs: 10 * 60_000, name: 'metrics' },
  { m: 'POST', p: /^\/api\/admin\//, limit: 60, windowMs: 10 * 60_000, name: 'admin' },
  { p: /^\/api\/documents\/versions\/[^/]+\/export/, limit: 40, windowMs: 10 * 60_000, name: 'export' },
  { p: /^\/api\//, limit: 600, windowMs: 5 * 60_000, name: 'default' },
];

export async function rateLimit(c: Context, next: Next) {
  const path = c.req.path;
  if (!path.startsWith('/api/') || path === '/api/health') return next();
  const rule = RULES.find((r) => (!r.m || r.m === c.req.method) && r.p.test(path))!;
  // Local development drives every page from one IP (HMR, audits, e2e): relax only the general budget there.
  const limit = rule.name === 'default' && process.env.NODE_ENV !== 'production' ? rule.limit * 20 : rule.limit;
  const r = hit(`${rule.name}:${clientIp(c)}`, limit, rule.windowMs);
  if (!r.ok) {
    c.header('Retry-After', String(r.retry));
    return c.json({ error: 'rate_limited', retryAfter: r.retry }, 429);
  }
  return next();
}

/* ───────── Login lockout: 6 failures on one account → 15 minutes ───────── */
const fails = new Map<string, { n: number; until: number }>();
export function loginLocked(email: string) {
  const f = fails.get(email.toLowerCase());
  return !!f && f.until > Date.now();
}
export function loginFailed(email: string) {
  const k = email.toLowerCase();
  const f = fails.get(k) || { n: 0, until: 0 };
  f.n++;
  if (f.n >= 6) { f.until = Date.now() + 15 * 60_000; f.n = 0; }
  fails.set(k, f);
}
export function loginSucceeded(email: string) { fails.delete(email.toLowerCase()); }

/* ───────── SSRF guard ───────── */
function privateIp(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const l = ip.toLowerCase();
  return l === '::1' || l === '::' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80') || l.startsWith('::ffff:127.') || l.startsWith('::ffff:10.') || l.startsWith('::ffff:192.168.');
}

/** Throws 'invalid_url' unless the URL is http(s) on a public host that resolves to public addresses only. */
export async function assertPublicUrl(raw: string) {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error('invalid_url'); }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) throw new Error('invalid_url');
  if (u.port && !['80', '443', ''].includes(u.port)) throw new Error('invalid_url');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(host)) throw new Error('invalid_url');
  if (net.isIP(host)) { if (privateIp(host)) throw new Error('invalid_url'); return u; }
  const addrs = await dns.lookup(host, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) throw new Error('invalid_url');
  return u;
}

/* ───────── Extra headers ───────── */
export function extraHeaders(isProd: boolean) {
  return async (c: Context, next: Next) => {
    await next();
    c.header('Permissions-Policy', 'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)');
    c.header('Cross-Origin-Opener-Policy', 'same-origin');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (isProd) c.header('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    if (c.req.path.startsWith('/api/') && !c.res.headers.get('cache-control')) c.header('Cache-Control', 'no-store');
  };
}
