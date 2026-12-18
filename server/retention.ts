import { q } from './db';
import { purgeAudience } from './routes/metrics';

/**
 * Retention rules the code enforces (the privacy policy, /confidentialite, describes exactly these):
 *  - audience rows: 13 months;
 *  - expired sessions: deleted (a session lasts 30 days);
 *  - IP address of a sign-in in the security log: erased after 12 months (the log line itself stays with the account
 *    and goes when the account is deleted).
 * Runs at startup and every 6 hours, whether or not the scheduler of the agents runs in this process.
 */
export function runRetention() {
  const audience = purgeAudience(true);
  const sessions = Number(q.run("DELETE FROM sessions WHERE expires_at < ?", [new Date().toISOString()]).changes || 0);
  const ips = Number(q.run("UPDATE audit_logs SET ip=NULL WHERE ip IS NOT NULL AND created_at < datetime('now','-12 months')").changes || 0);
  return { audience, sessions, ips };
}

export function startRetention() {
  try { runRetention(); } catch (e) { console.error('[retention]', e); }
  setInterval(() => { try { runRetention(); } catch (e) { console.error('[retention]', e); } }, 6 * 3600_000).unref?.();
}
