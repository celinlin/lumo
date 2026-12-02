import crypto from 'node:crypto';
import type { Context, Next } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { q, uid } from './db';
import { env } from './env';

// In production the __Host- prefix forces Secure + Path=/ + no Domain (no subdomain can overwrite the session).
const COOKIE = env.isProd ? '__Host-lumo_sid' : 'lumo_sid';
const SESSION_DAYS = 30;

export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
export function verifyPassword(pw: string, stored: string | null) {
  if (!stored) return false;
  const [, saltHex, keyHex] = stored.split('$');
  const key = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(key, Buffer.from(keyHex, 'hex'));
}
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export function createSession(c: Context, userId: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  q.run('INSERT INTO sessions (id,user_id,expires_at) VALUES (?,?,?)', [sha(token), userId, expires.toISOString()]);
  setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Lax', secure: env.isProd, path: '/', expires });
}
export function destroySession(c: Context) {
  const t = getCookie(c, COOKIE);
  if (t) q.run('DELETE FROM sessions WHERE id=?', [sha(t)]);
  deleteCookie(c, COOKIE, { path: '/' });
}

export interface SessionUser { id: string; email: string; name: string; locale: string; theme: string; is_demo: number }

export function sessionUser(c: Context): SessionUser | null {
  const t = getCookie(c, COOKIE);
  if (!t) return null;
  const row = q.get<any>(
    `SELECT u.id,u.email,u.name,u.locale,u.theme,u.is_demo,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=?`,
    [sha(t)],
  );
  if (!row || row.expires_at < new Date().toISOString()) return null;
  return row;
}

export type AuthEnv = { Variables: { user: SessionUser } };

export async function requireAuth(c: Context<AuthEnv>, next: Next) {
  const u = sessionUser(c);
  if (!u) return c.json({ error: 'unauthorized' }, 401);
  c.set('user', u);
  await next();
}

/** CSRF guard: state-changing API requests must carry our custom header (not sendable cross-site without CORS). */
export async function csrfGuard(c: Context, next: Next) {
  const m = c.req.method;
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return next();
  if (!c.req.path.startsWith('/api/')) return next();
  if (c.req.path === '/api/digest/unsubscribe') return next(); // RFC 8058 one-click, authenticated by a signed link
  if (c.req.header('x-requested-with') !== 'lumo') return c.json({ error: 'csrf' }, 403);
  return next();
}

export function newUser(email: string, password: string | null, name: string, locale = 'fr', isDemo = false) {
  const id = uid('u_');
  const [first, ...rest] = name.trim().split(/\s+/);
  q.run('INSERT INTO users (id,email,password_hash,name,locale,is_demo) VALUES (?,?,?,?,?,?)', [id, email.trim().toLowerCase(), password ? hashPassword(password) : null, name, locale, isDemo ? 1 : 0]);
  q.run('INSERT INTO candidate_profiles (user_id,email,first_name,last_name) VALUES (?,?,?,?)', [id, email.trim().toLowerCase(), first || '', rest.join(' ')]);
  q.run('INSERT INTO preferences (user_id,data) VALUES (?,?)', [id, '{}']);
  q.run('INSERT INTO writing_preferences (user_id,data) VALUES (?,?)', [id, '{}']);
  return id;
}
