import crypto from 'node:crypto';
import { env } from '../env';

/** Short-lived signed URLs for private documents (default 5 minutes). */
export function signFileUrl(versionId: string, userId: string, ttlSec = 300, download = false) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const sig = crypto.createHmac('sha256', env.secret).update(`${versionId}.${userId}.${exp}`).digest('base64url');
  return `/files/${versionId}?u=${userId}&e=${exp}&s=${sig}${download ? '&dl=1' : ''}`;
}
export function verifyFileSig(versionId: string, userId: string, exp: string, sig: string) {
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const want = crypto.createHmac('sha256', env.secret).update(`${versionId}.${userId}.${exp}`).digest('base64url');
  return want.length === sig.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig));
}
