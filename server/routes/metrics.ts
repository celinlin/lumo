import { Hono } from 'hono';
import { z } from 'zod';
import { q } from '../db';

/**
 * First-party audience measurement, without cookies and without any third party.
 * The browser sends POST /api/metrics/pageview on each route change, and POST /api/metrics/step for the steps of the
 * visitor funnel. What is kept: the day (Paris time), the path without its query string (ids collapsed to « :id »),
 * the host of the referring site, a coarse device class read from the user agent. What is never kept: the IP address,
 * the user agent itself, the user id, or anything that could tell two visits apart (no fingerprint).
 * Robots and automated browsers are ignored. Rows older than 13 months are purged (see purgeAudience).
 */
export const metricsRoutes = new Hono();

export const FUNNEL_STEPS = ['feed_shown', 'gate_shown', 'signup_visitor', 'signup_direct'] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

const BOT = /bot|crawl|spider|slurp|scrap|archiver|facebookexternalhit|embedly|preview|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|curl|wget|python|httpclient|okhttp|node-fetch|undici|axios|go-http|java\/|libwww|perl|ruby|phantom|selenium|playwright|puppeteer|electron/i;

export function isBot(ua: string | undefined | null) {
  return !ua || ua.length < 20 || BOT.test(ua);
}

export function deviceOf(ua: string) {
  if (/ipad|tablet|kindle|silk|playbook|(android(?!.*mobile))/i.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return 'mobile';
  return 'desktop';
}

/** Today in Paris, as YYYY-MM-DD. */
export const parisDay = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(d);

/** Path only (no query, no hash), ids collapsed so that no individual record can be pointed at. */
export function normalisePath(raw: string) {
  let p = raw.split(/[?#]/)[0] || '/';
  if (!p.startsWith('/')) return null;
  try { p = decodeURIComponent(p); } catch { return null; }
  p = p.replace(/\/{2,}/g, '/');
  if (p.length > 1) p = p.replace(/\/+$/, '');
  const segs = p.split('/').map((s) => (/^[a-z]{1,4}_[A-Za-z0-9]{6,}$/.test(s) || (s.length >= 12 && /\d/.test(s)) || /^[0-9a-f-]{16,}$/i.test(s) ? ':id' : s));
  p = segs.join('/') || '/';
  return p.length <= 120 && /^[\w\-/:.~]*$/.test(p) ? p : null;
}

/** Host of the referring site, or null for a visit from Lumo itself, an unreadable value or no referrer. */
export function referrerHost(raw: string | undefined, ownHost: string | undefined) {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return null;
    const h = u.hostname.toLowerCase().replace(/^www\./, '');
    const own = (ownHost || '').toLowerCase().split(':')[0].replace(/^www\./, '');
    if (!h || h === own) return null;
    return h.slice(0, 100);
  } catch {
    return null;
  }
}

const MONTHS_KEPT = 13;
let lastPurge = 0;
/** Deletes audience rows older than 13 months. Cheap; runs at most once an hour from the insert path. */
export function purgeAudience(force = false) {
  if (!force && Date.now() - lastPurge < 3600_000) return 0;
  lastPurge = Date.now();
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - MONTHS_KEPT);
  return Number(q.run('DELETE FROM audience_events WHERE day < ?', [parisDay(cutoff)]).changes || 0);
}

export function recordStep(step: FunnelStep, ua?: string) {
  q.run("INSERT INTO audience_events (day, kind, name, device) VALUES (?, 'step', ?, ?)", [parisDay(), step, ua ? deviceOf(ua) : null]);
  purgeAudience();
}

const PageView = z.object({ path: z.string().min(1).max(300), referrer: z.string().max(1000).optional(), entry: z.boolean().optional() });

metricsRoutes.post('/api/metrics/pageview', async (c) => {
  const ua = c.req.header('user-agent');
  if (isBot(ua)) return c.body(null, 204);
  const b = PageView.safeParse(await c.req.json().catch(() => null));
  if (!b.success) return c.body(null, 204);
  const path = normalisePath(b.data.path);
  if (!path) return c.body(null, 204);
  const entry = !!b.data.entry;
  const ref = entry ? referrerHost(b.data.referrer, c.req.header('host')) : null;
  q.run("INSERT INTO audience_events (day, kind, name, referrer, device, entry) VALUES (?, 'view', ?, ?, ?, ?)", [parisDay(), path, ref, deviceOf(ua!), entry ? 1 : 0]);
  purgeAudience();
  return c.body(null, 204);
});

/** Only the client-side steps: signups are recorded by the signup route itself, never on the browser's word. */
metricsRoutes.post('/api/metrics/step', async (c) => {
  const ua = c.req.header('user-agent');
  if (isBot(ua)) return c.body(null, 204);
  const b = z.object({ step: z.enum(['feed_shown', 'gate_shown']) }).safeParse(await c.req.json().catch(() => null));
  if (b.success) recordStep(b.data.step, ua);
  return c.body(null, 204);
});

/** Figures for the admin « Audience » block: the last `days` days, Paris time. */
export function audienceReport(days = 30) {
  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  const from = parisDay(since);
  const rows = q.all<any>("SELECT day, SUM(entry) visits, COUNT(*) views FROM audience_events WHERE kind='view' AND day >= ? GROUP BY day", [from]);
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const series: { day: string; visits: number; views: number }[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    const day = parisDay(d);
    const r = byDay.get(day);
    series.push({ day, visits: Number(r?.visits || 0), views: Number(r?.views || 0) });
  }
  const topPages = q.all<any>("SELECT name AS path, COUNT(*) views FROM audience_events WHERE kind='view' AND day >= ? GROUP BY name ORDER BY views DESC LIMIT 10", [from]);
  const topReferrers = q.all<any>("SELECT referrer AS host, COUNT(*) visits FROM audience_events WHERE kind='view' AND entry=1 AND referrer IS NOT NULL AND day >= ? GROUP BY referrer ORDER BY visits DESC LIMIT 10", [from]);
  const devices = q.all<any>("SELECT device, COUNT(*) visits FROM audience_events WHERE kind='view' AND entry=1 AND day >= ? GROUP BY device ORDER BY visits DESC", [from]);
  const n = (sql: string, p: any[]) => Number(q.get<any>(sql, p)?.n || 0);
  const funnel = {
    landing: n("SELECT COUNT(*) n FROM audience_events WHERE kind='view' AND name='/' AND day >= ?", [from]),
    decouvrir: n("SELECT COUNT(*) n FROM audience_events WHERE kind='view' AND name='/decouvrir' AND day >= ?", [from]),
    feed: n("SELECT COUNT(*) n FROM audience_events WHERE kind='step' AND name='feed_shown' AND day >= ?", [from]),
    gate: n("SELECT COUNT(*) n FROM audience_events WHERE kind='step' AND name='gate_shown' AND day >= ?", [from]),
    signup: n("SELECT COUNT(*) n FROM audience_events WHERE kind='step' AND name='signup_visitor' AND day >= ?", [from]),
  };
  const signupsDirect = n("SELECT COUNT(*) n FROM audience_events WHERE kind='step' AND name='signup_direct' AND day >= ?", [from]);
  return {
    days, from, series,
    totals: { visits: series.reduce((s, d) => s + d.visits, 0), views: series.reduce((s, d) => s + d.views, 0) },
    topPages, topReferrers, devices, funnel, signupsDirect,
  };
}
