import crypto from 'node:crypto';
import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { q, audit } from '../db';
import { createSession, newUser, type AuthEnv } from '../auth';
import { env } from '../env';
import { recordStep } from './metrics';

/**
 * « Continuer avec LinkedIn »: OpenID Connect, authorization code flow, scopes `openid profile email`.
 *
 * Endpoints come from LinkedIn's discovery document (fetched once a day). The fallback values below are the ones that
 * document published when this was written (checked 2026-12-17), used only if it cannot be fetched.
 * The anti-CSRF `state` and the `nonce` live in a short-lived httpOnly cookie; the callback compares them in constant
 * time. The identity is read from the userinfo endpoint with the access token obtained server to server (client
 * secret), so it never comes from the browser. The email must be verified by LinkedIn:
 *  - a LinkedIn identity already linked → that account;
 *  - otherwise an account with the same (verified) email → that account, and the identity is linked to it;
 *  - otherwise a new account, only if the person ticked the consent box before leaving for LinkedIn.
 */
export const linkedinRoutes = new Hono<AuthEnv>();

const DISCOVERY = 'https://www.linkedin.com/oauth/.well-known/openid-configuration';
const FALLBACK = {
  issuer: 'https://www.linkedin.com/oauth',
  authorization_endpoint: 'https://www.linkedin.com/oauth/v2/authorization',
  token_endpoint: 'https://www.linkedin.com/oauth/v2/accessToken',
  userinfo_endpoint: 'https://api.linkedin.com/v2/userinfo',
};
type Discovery = typeof FALLBACK;
let discovery: { at: number; doc: Discovery } | null = null;

async function endpoints(): Promise<Discovery> {
  if (discovery && Date.now() - discovery.at < 24 * 3600_000) return discovery.doc;
  try {
    const r = await fetch(DISCOVERY, { signal: AbortSignal.timeout(5000) });
    const d = (await r.json()) as Partial<Discovery>;
    const https = (u?: string) => !!u && /^https:\/\/[a-z0-9.-]+\.linkedin\.com\//.test(u);
    if (r.ok && https(d.authorization_endpoint) && https(d.token_endpoint) && https(d.userinfo_endpoint)) {
      discovery = { at: Date.now(), doc: { ...FALLBACK, ...d } as Discovery };
      return discovery.doc;
    }
  } catch {}
  return FALLBACK;
}

const COOKIE = env.isProd ? '__Host-lumo_oidc' : 'lumo_oidc';
const redirectUri = () => `${env.publicUrl.replace(/\/$/, '')}/api/auth/linkedin/callback`;
/** Only a path of this site: never an absolute URL (open redirect). */
const safeNext = (n: string | undefined) => (n && /^\/(?!\/)[\w\-/?=&.%]*$/.test(n) ? n : '/app/discover');
const b64 = (s: string) => Buffer.from(s).toString('base64url');

linkedinRoutes.get('/api/auth/linkedin/start', async (c) => {
  if (!env.oauth.linkedin) return c.json({ error: 'linkedin_disabled', requires: 'LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET' }, 404);
  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('base64url');
  const consent = c.req.query('consent') === '1';
  const next = safeNext(c.req.query('next'));
  const locale = c.req.query('locale') === 'en' ? 'en' : 'fr';
  setCookie(c, COOKIE, b64(JSON.stringify({ state, nonce, consent, next, locale })), { httpOnly: true, sameSite: 'Lax', secure: env.isProd, path: '/', maxAge: 600 });
  const e = await endpoints();
  const url = new URL(e.authorization_endpoint);
  url.search = new URLSearchParams({ response_type: 'code', client_id: process.env.LINKEDIN_CLIENT_ID!, redirect_uri: redirectUri(), scope: 'openid profile email', state, nonce }).toString();
  return c.redirect(url.toString(), 302);
});

linkedinRoutes.get('/api/auth/linkedin/callback', async (c) => {
  const back = (reason: string, next = '/login') => c.redirect(`${next.split('?')[0]}?linkedin=${reason}`, 302);
  if (!env.oauth.linkedin) return back('disabled');
  const raw = getCookie(c, COOKIE);
  deleteCookie(c, COOKIE, { path: '/', secure: env.isProd });
  let saved: { state: string; nonce: string; consent: boolean; next: string; locale: 'fr' | 'en' } | null = null;
  try { saved = raw ? JSON.parse(Buffer.from(raw, 'base64url').toString()) : null; } catch {}
  const state = c.req.query('state') || '';
  if (!saved || !state || state.length !== saved.state.length || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(saved.state))) return back('state');
  const from = saved.next.startsWith('/decouvrir') ? '/decouvrir' : '/login';
  if (c.req.query('error')) return back(c.req.query('error') === 'user_cancelled_login' || c.req.query('error') === 'user_cancelled_authorize' ? 'cancelled' : 'error', from);
  const code = c.req.query('code');
  if (!code) return back('error', from);

  const e = await endpoints();
  let info: { sub?: string; email?: string; email_verified?: boolean | string; name?: string; given_name?: string; family_name?: string };
  try {
    const tok = await fetch(e.token_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), client_id: process.env.LINKEDIN_CLIENT_ID!, client_secret: process.env.LINKEDIN_CLIENT_SECRET! }),
      signal: AbortSignal.timeout(10_000),
    });
    const t = (await tok.json().catch(() => ({}))) as { access_token?: string };
    if (!tok.ok || !t.access_token) {
      console.warn('[linkedin] token exchange failed', tok.status);
      return back('error', from);
    }
    const ui = await fetch(e.userinfo_endpoint, { headers: { authorization: `Bearer ${t.access_token}` }, signal: AbortSignal.timeout(10_000) });
    if (!ui.ok) {
      console.warn('[linkedin] userinfo failed', ui.status);
      return back('error', from);
    }
    info = (await ui.json()) as typeof info;
  } catch (err: any) {
    console.warn('[linkedin] request failed', err?.name || 'error');
    return back('error', from);
  }
  const email = (info.email || '').trim().toLowerCase();
  const verified = info.email_verified === true || info.email_verified === 'true';
  if (!info.sub || !email || !verified) return back('email', from);

  let userId = q.get<any>("SELECT user_id FROM user_identities WHERE provider='linkedin' AND subject=?", [info.sub])?.user_id as string | undefined;
  let created = false;
  if (!userId) {
    userId = q.get<any>('SELECT id FROM users WHERE email=?', [email])?.id;
    if (!userId) {
      if (!saved.consent) return back('consent', from);
      const name = info.name || [info.given_name, info.family_name].filter(Boolean).join(' ') || email.split('@')[0];
      userId = newUser(email, null, name.slice(0, 120), saved.locale);
      created = true;
      audit(userId, 'account.created', userId, { consent: true, provider: 'linkedin' });
      recordStep(from === '/decouvrir' ? 'signup_visitor' : 'signup_direct', c.req.header('user-agent'));
    }
    q.run("INSERT OR IGNORE INTO user_identities (provider,subject,user_id,email) VALUES ('linkedin',?,?,?)", [info.sub, userId, email]);
  }
  createSession(c, userId);
  audit(userId, 'auth.login', userId, { provider: 'linkedin', created });
  const next = safeNext(saved.next);
  return c.redirect(`${next}${next.includes('?') ? '&' : '?'}linkedin=${created ? 'created' : 'ok'}`, 302);
});
