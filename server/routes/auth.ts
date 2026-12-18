import { Hono } from 'hono';
import { z } from 'zod';
import { q, audit } from '../db';
import { createSession, destroySession, newUser, requireAuth, sessionUser, verifyPassword, type AuthEnv } from '../auth';
import { env } from '../env';
import { loginLocked, loginFailed, loginSucceeded } from '../security/protect';
import { getProfile } from '../engines/passport';
import { VisitorPayloadSchema, applyVisitorPayload } from '../engines/visitor';
import { checkSignup, issueFormToken } from '../security/antispam';
import { recordStep } from './metrics';

export const authRoutes = new Hono<AuthEnv>();

// Simple in-memory rate limit for auth endpoints (per IP).
const hits = new Map<string, { n: number; t: number }>();
function limited(ip: string) {
  const now = Date.now();
  const h = hits.get(ip) || { n: 0, t: now };
  if (now - h.t > 10 * 60_000) { h.n = 0; h.t = now; }
  h.n++;
  hits.set(ip, h);
  return h.n > 30;
}
const ipOf = (c: any) => c.req.header('x-forwarded-for')?.split(',')[0] || 'local';

/** Signed timestamp the signup forms ask for when they appear (see security/antispam.ts). */
authRoutes.get('/api/auth/form-token', (c) => c.json({ token: issueFormToken() }));

authRoutes.post('/api/auth/signup', async (c) => {
  if (limited(ipOf(c))) return c.json({ error: 'rate_limited' }, 429);
  const raw = await c.req.json().catch(() => ({}));
  // Robots first, before any lookup: a refused signup says nothing about whether the email already has an account.
  const spam = checkSignup(raw || {});
  if (!spam.ok) {
    console.warn('[antispam] signup refused:', spam.reason);
    return c.json({ error: 'rejected' }, 400);
  }
  const body = z.object({
    email: z.string().email(), password: z.string().min(8).max(200), name: z.string().min(1).max(120), locale: z.enum(['fr', 'en']).default('fr'), consent: z.literal(true),
    /** Coming from the visitor flow (/decouvrir): the 5 answers and the swipes kept in the browser. */
    visitor: VisitorPayloadSchema.optional(),
    website: z.string().max(0).optional(), formToken: z.string().max(80),
  }).safeParse(raw);
  if (!body.success) return c.json({ error: 'invalid', issues: body.error.issues.map((i) => i.path.join('.')) }, 400);
  if (q.get('SELECT 1 FROM users WHERE email=?', [body.data.email.toLowerCase()])) return c.json({ error: 'email_taken' }, 409);
  const id = newUser(body.data.email, body.data.password, body.data.name, body.data.locale);
  audit(id, 'account.created', id, { consent: true, from: body.data.visitor ? 'visitor' : 'signup' });
  const visitor = body.data.visitor ? applyVisitorPayload(id, body.data.visitor) : null;
  recordStep(body.data.visitor ? 'signup_visitor' : 'signup_direct', c.req.header('user-agent'));
  createSession(c, id);
  return c.json({ ok: true, onboardingDone: !!visitor?.prefsApplied, visitor });
});

authRoutes.post('/api/auth/login', async (c) => {
  if (limited(ipOf(c))) return c.json({ error: 'rate_limited' }, 429);
  const body = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(await c.req.json().catch(() => ({})));
  if (!body.success) return c.json({ error: 'invalid' }, 400);
  if (loginLocked(body.data.email)) return c.json({ error: 'rate_limited' }, 429);
  const u = q.get<any>('SELECT id,password_hash FROM users WHERE email=?', [body.data.email.toLowerCase()]);
  if (!u || !verifyPassword(body.data.password, u.password_hash)) {
    loginFailed(body.data.email);
    return c.json({ error: 'bad_credentials' }, 401);
  }
  loginSucceeded(body.data.email);
  createSession(c, u.id);
  audit(u.id, 'auth.login', u.id, null, ipOf(c));
  return c.json({ ok: true });
});

/** Demo login — only when DEMO_MODE is on. Clearly labelled demo data. */
authRoutes.post('/api/auth/demo', async (c) => {
  if (!env.demoMode) return c.json({ error: 'demo_disabled' }, 403);
  const { ensureDemoUser } = await import('../db/seed-demo');
  const id = await ensureDemoUser();
  createSession(c, id);
  return c.json({ ok: true });
});

authRoutes.get('/api/auth/providers', (c) =>
  c.json({
    email: true,
    google: { enabled: env.oauth.google, requires: 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET (OAuth 2.0, scopes: openid email profile)' },
    apple: { enabled: env.oauth.apple, requires: 'APPLE_CLIENT_ID / APPLE_TEAM_ID / APPLE_KEY_ID (Sign in with Apple)' },
    linkedin: { enabled: env.oauth.linkedin, requires: 'LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET (OpenID Connect, scopes: openid profile email; redirect URI: PUBLIC_URL/api/auth/linkedin/callback)' },
    demo: env.demoMode,
  }),
);

authRoutes.post('/api/auth/logout', (c) => {
  destroySession(c);
  return c.json({ ok: true });
});

authRoutes.get('/api/me', (c) => {
  const u = sessionUser(c);
  if (!u) return c.json({ error: 'unauthorized' }, 401);
  const p = getProfile(u.id);
  const count = (sql: string) => q.get<any>(sql, [u.id])?.n || 0;
  const toReview = count("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='pending_review' AND (snoozed_until IS NULL OR snoozed_until < datetime('now'))");
  const actionRequired = count("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='action_required'");
  const preparing = count("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status IN ('preparing')");
  const sending = count("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status IN ('authorized','sending')");
  const interviews = count("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='interview' AND updated_at > datetime('now','-3 days')");
  const scouting = count("SELECT COUNT(*) n FROM agent_tasks WHERE user_id=? AND type='scout' AND status IN ('queued','running')");
  const sentRecent = count("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='sent_confirmed' AND submitted_at > datetime('now','-1 day')");
  const newJobs = q.get<any>(`SELECT COUNT(*) n FROM jobs j WHERE j.status='active' AND (j.owner_user_id IS NULL OR j.owner_user_id=?)
     AND NOT EXISTS (SELECT 1 FROM job_interactions i WHERE i.user_id=? AND i.job_id=j.id) AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.user_id=? AND a.job_id=j.id)`, [u.id, u.id, u.id])?.n || 0;
  const unread = count('SELECT COUNT(*) n FROM notifications WHERE user_id=? AND read_at IS NULL');
  // Offers Lumo scored as a real fit (score ≥ 65 and eligible) that the user has not looked at yet — the honest
  // "new offers for you" number (newJobs counts every unseen active offer, relevant or not).
  const newForYou = q.get<any>(`SELECT COUNT(*) n FROM match_results m JOIN jobs j ON j.id=m.job_id WHERE m.user_id=?1 AND m.score >= 65
     AND json_extract(m.data,'$.eligibility.ok') = 1 AND j.status='active' AND (j.owner_user_id IS NULL OR j.owner_user_id=?1)
     AND NOT EXISTS (SELECT 1 FROM job_interactions i WHERE i.user_id=?1 AND i.job_id=j.id) AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.user_id=?1 AND a.job_id=j.id)`, [u.id])?.n || 0;
  // Recruiter emails Lumo classified that still wait for the user's decision.
  const replies = count('SELECT COUNT(*) n FROM emails WHERE user_id=? AND handled=0');
  // Read-only: is the background search really running? The platform scheduler ticks every 5 min; a run in the last
  // 20 min (and the agent not paused) means "I keep looking" is true. The UI never claims it otherwise.
  const lastRun = q.get<any>("SELECT MAX(started_at) at FROM source_runs")?.at || null;
  const recentRun = !!q.get<any>("SELECT 1 x FROM source_runs WHERE started_at > datetime('now','-20 minutes') LIMIT 1");
  const fr = u.locale !== 'en';
  let state: string = 'idle';
  let text = fr ? 'Lumo veille' : 'Lumo is on watch';
  if (p.agentPaused) { state = 'paused'; text = fr ? 'En pause' : 'Paused'; }
  else if (actionRequired) { state = 'action'; text = fr ? 'J\'ai besoin de toi' : 'I need you'; }
  else if (interviews) { state = 'interview'; text = fr ? 'Un entretien !' : 'An interview!'; }
  else if (sending) { state = 'preparing'; text = fr ? 'J\'envoie tes candidatures' : 'Sending your applications'; }
  else if (preparing) { state = 'preparing'; text = fr ? 'Je prépare tes dossiers' : 'Preparing your dossiers'; }
  else if (toReview) { state = 'waiting'; text = fr ? `${toReview} dossier${toReview > 1 ? 's' : ''} prêt${toReview > 1 ? 's' : ''}` : `${toReview} ready`; }
  else if (scouting) { state = 'searching'; text = fr ? 'Je cherche des offres' : 'Looking for offers'; }
  else if (sentRecent) { state = 'sent'; text = fr ? 'Candidature envoyée' : 'Application sent'; }
  return c.json({
    user: { id: u.id, email: u.email, name: u.name, locale: u.locale, theme: u.theme, isDemo: !!u.is_demo },
    onboardingDone: p.onboardingDone, onboardingStep: p.onboardingStep, demoMode: env.demoMode,
    ai: { provider: env.ai.provider === 'anthropic' && env.ai.apiKey ? 'anthropic' : 'local' }, liveSubmissions: env.apply.liveSubmissions,
    counts: { toReview, actionRequired, newJobs, unread, replies, newForYou },
    agent: { state, text, paused: p.agentPaused },
    search: { active: recentRun && !p.agentPaused, lastRunAt: lastRun },
  });
});

authRoutes.patch('/api/me', requireAuth, async (c) => {
  const u = c.get('user');
  const b = z.object({ name: z.string().min(1).max(120).optional(), locale: z.enum(['fr', 'en']).optional(), theme: z.enum(['system', 'light', 'dark']).optional() }).parse(await c.req.json());
  if (b.name) q.run('UPDATE users SET name=? WHERE id=?', [b.name, u.id]);
  if (b.locale) q.run('UPDATE users SET locale=? WHERE id=?', [b.locale, u.id]);
  if (b.theme) q.run('UPDATE users SET theme=? WHERE id=?', [b.theme, u.id]);
  return c.json({ ok: true });
});
