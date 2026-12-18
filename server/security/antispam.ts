import crypto from 'node:crypto';
import { env } from '../env';

/**
 * Signup anti-spam, without any third-party CAPTCHA:
 *  - a honeypot: a field named `website`, hidden from people (off-screen, out of the tab order, hidden from screen
 *    readers), that robots filling every input tend to fill;
 *  - a minimum fill time measured by the server: the form asks for a signed token when it appears
 *    (GET /api/auth/form-token) and sends it back; a signup posted less than 2 seconds after the token was issued,
 *    or without a valid token, is refused.
 * Refusals get the same generic error as any other failure (no hint for the robot), and the existing rate limit stays.
 */
export const MIN_FILL_MS = 2000;
const MAX_AGE_MS = 24 * 3600_000;

const sign = (ts: number) => crypto.createHmac('sha256', env.secret).update(`signup-form:${ts}`).digest('base64url').slice(0, 32);

export function issueFormToken(now = Date.now()) {
  return `${now}.${sign(now)}`;
}

export type SpamVerdict = { ok: true } | { ok: false; reason: 'honeypot' | 'token' | 'too_fast' | 'expired' };

export function checkSignup(body: { website?: unknown; formToken?: unknown }, now = Date.now()): SpamVerdict {
  if (typeof body.website === 'string' && body.website.trim() !== '') return { ok: false, reason: 'honeypot' };
  const tok = typeof body.formToken === 'string' ? body.formToken : '';
  const m = /^(\d{10,16})\.([\w-]{32})$/.exec(tok);
  if (!m) return { ok: false, reason: 'token' };
  const ts = Number(m[1]);
  const expected = sign(ts);
  if (!crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(expected))) return { ok: false, reason: 'token' };
  if (now - ts < MIN_FILL_MS) return { ok: false, reason: 'too_fast' };
  if (now - ts > MAX_AGE_MS) return { ok: false, reason: 'expired' };
  return { ok: true };
}
