import { assertPublicUrl } from '../security/protect';
import { Hono } from 'hono';
import { z } from 'zod';
import { q, uid, json, audit } from '../db';
import { requireAuth, type AuthEnv } from '../auth';
import { env } from '../env';
import { CONNECTORS, boardConnectors } from '../sources/connectors';
import { detectAts } from '../sources/detect';
import { runBoard, schedulerTick } from '../agents/scout';
import { APPLY_APIS, saveBoardCredential, deleteBoardCredential } from '../agents/apply/apiConnectors';
import { audienceReport } from './metrics';

/**
 * Admin space: sources, boards, collection runs and apply connectors.
 * Access is enforced here (never only in the UI): emails listed in ADMIN_EMAILS, plus the demo account in DEMO_MODE.
 */
export const adminRoutes = new Hono<AuthEnv>();

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
export function isAdmin(u: { email: string; is_demo: number }) {
  return ADMIN_EMAILS.includes(u.email.toLowerCase()) || (env.demoMode && !!u.is_demo);
}

adminRoutes.use('/api/admin/*', requireAuth);
adminRoutes.get('/api/admin/me', (c) => c.json({ admin: isAdmin(c.get('user')) }));
adminRoutes.use('/api/admin/*', async (c, next) => {
  if (c.req.path === '/api/admin/me') return next();
  if (!isAdmin(c.get('user'))) return c.json({ error: 'forbidden' }, 403);
  await next();
});

const n = (sql: string, p: any[] = []) => q.get<any>(sql, p)?.n || 0;

adminRoutes.get('/api/admin/overview', (c) => {
  const events = Object.fromEntries(q.all<any>("SELECT kind, COUNT(*) n FROM job_events WHERE created_at > datetime('now','-1 day') GROUP BY kind").map((r) => [r.kind, r.n]));
  const bySource = q.all<any>("SELECT js.source, COUNT(DISTINCT js.job_id) n FROM job_sources js JOIN jobs j ON j.id=js.job_id WHERE j.status!='expired' GROUP BY js.source ORDER BY n DESC");
  const lastRun = q.get<any>('SELECT MAX(started_at) at FROM source_runs')?.at || null;
  return c.json({
    activeOffers: n("SELECT COUNT(*) n FROM jobs WHERE status!='expired' AND is_demo=0"),
    expiredOffers: n("SELECT COUNT(*) n FROM jobs WHERE status='expired'"),
    demoOffers: n('SELECT COUNT(*) n FROM jobs WHERE is_demo=1'),
    companies: n('SELECT COUNT(DISTINCT company_id) n FROM jobs WHERE is_demo=0'),
    withLogo: n("SELECT COUNT(*) n FROM companies WHERE logo_url IS NOT NULL"),
    withSalary: n("SELECT COUNT(*) n FROM jobs WHERE status!='expired' AND is_demo=0 AND (salary_min IS NOT NULL OR salary_text IS NOT NULL)"),
    duplicatesMerged: n('SELECT COUNT(*) n FROM job_sources') - n('SELECT COUNT(*) n FROM jobs'),
    boards: { total: n('SELECT COUNT(*) n FROM scout_boards'), enabled: n('SELECT COUNT(*) n FROM scout_boards WHERE enabled=1'), failing: n("SELECT COUNT(*) n FROM scout_boards WHERE enabled=1 AND last_error IS NOT NULL") },
    last24h: { created: events.created || 0, updated: events.updated || 0, expired: events.expired || 0, reopened: events.reopened || 0, merged: events.merged || 0 },
    bySource, lastRun, intervalMin: Math.max(15, Number(process.env.SCOUT_INTERVAL_MIN || 60)),
  });
});

/** Cookieless audience of the last 30 days (see routes/metrics.ts): visits, pages, referrers, visitor funnel. */
adminRoutes.get('/api/admin/audience', (c) => c.json(audienceReport(30)));

adminRoutes.get('/api/admin/connectors', (c) => {
  const used = Object.fromEntries(q.all<any>("SELECT ats, COUNT(*) n FROM scout_boards GROUP BY ats").map((r) => [r.ats, r.n]));
  const sources = CONNECTORS.map((s) => ({ id: s.id, label: s.label, kind: s.kind, status: s.status, requires: s.requires || null, boards: used[s.id] || 0, mode: s.fetchBoard ? 'board' : s.search ? 'search' : 'none' }));
  const creds = Object.fromEntries(q.all<any>('SELECT kind, COUNT(*) n FROM board_credentials GROUP BY kind').map((r) => [r.kind, r.n]));
  const apply = [
    { id: 'sandbox-ats', label: 'ATS de test (démo)', status: env.demoMode ? 'active' : 'not_allowed', requires: 'Offres de démonstration uniquement (DEMO_MODE).', configured: env.demoMode ? 1 : 0 },
    ...APPLY_APIS.map((a) => {
      const on = a.id === 'lba-api' ? !!process.env.LBA_API_KEY : !!creds[a.id];
      return { id: a.id, label: a.label + (a.id === 'lba-api' && process.env.LBA_SANDBOX === 'true' ? ' (bac à sable)' : ''), status: on ? 'active' : 'needs_credentials', requires: a.requires, configured: a.id === 'lba-api' ? (on ? 1 : 0) : creds[a.id] || 0 };
    }),
    { id: 'hosted-forms', label: 'Formulaires officiels Greenhouse · Lever · Ashby (navigateur)', status: env.apply.liveSubmissions ? 'active' : 'disabled', requires: 'Actif par défaut (APPLY_LIVE_SUBMISSIONS=false = répétition). S\'arrête sur CAPTCHA, connexion ou question inconnue.', configured: env.apply.liveSubmissions ? 1 : 0 },
    { id: 'assisted', label: 'Envoi assisté (tous les autres sites)', status: 'active', requires: 'Dossier prêt + lien officiel ; statut « envoyée par toi ».', configured: 1 },
  ];
  const services = [
    { id: 'email', label: 'Mot du matin — envoi d\'emails (Resend)', status: process.env.RESEND_API_KEY && process.env.EMAIL_FROM ? 'active' : 'needs_credentials', requires: 'RESEND_API_KEY + EMAIL_FROM (domaine vérifié sur resend.com).', configured: process.env.RESEND_API_KEY ? 1 : 0 },
    { id: 'logo-dev', label: 'Logos d\'entreprises (logo.dev)', status: process.env.LOGO_DEV_TOKEN ? 'active' : 'needs_credentials', requires: 'LOGO_DEV_TOKEN (clé publiable gratuite sur logo.dev). Sinon : logo lu sur le site officiel.', configured: process.env.LOGO_DEV_TOKEN ? 1 : 0 },
  ];
  return c.json({ sources, apply: [...apply, ...services] });
});

/** Compact list used by Settings: every connector with its status and how many boards use it. */
adminRoutes.get('/api/admin/sources', (c) => {
  const used = Object.fromEntries(q.all<any>("SELECT ats, COUNT(*) n, SUM(enabled) e FROM scout_boards GROUP BY ats").map((r) => [r.ats, { boards: r.n, enabled: r.e || 0 }]));
  const active = Object.fromEntries(q.all<any>("SELECT js.source, COUNT(DISTINCT js.job_id) n FROM job_sources js JOIN jobs j ON j.id=js.job_id WHERE j.status!='expired' GROUP BY js.source").map((r) => [r.source, r.n]));
  return c.json(CONNECTORS.map((s) => ({ id: s.id, label: s.label, kind: s.kind, status: s.status, requires: s.requires || null, boards: used[s.id]?.boards || 0, enabledBoards: used[s.id]?.enabled || 0, activeOffers: active[s.id] || 0 })));
});

adminRoutes.get('/api/admin/boards', (c) => {
  const rows = q.all<any>(
    `SELECT b.*, (SELECT COUNT(*) FROM jobs j WHERE j.board_id=b.id AND j.status!='expired') AS active,
       (SELECT COUNT(*) FROM job_events e WHERE e.board_id=b.id AND e.kind='created' AND e.created_at > datetime('now','-1 day')) AS new24,
       (SELECT COUNT(*) FROM job_events e WHERE e.board_id=b.id AND e.kind='updated' AND e.created_at > datetime('now','-1 day')) AS upd24,
       (SELECT COUNT(*) FROM job_events e WHERE e.board_id=b.id AND e.kind='expired' AND e.created_at > datetime('now','-1 day')) AS exp24,
       (SELECT kind FROM board_credentials bc WHERE bc.board_id=b.id) AS credential,
       (SELECT c.logo_url FROM jobs j JOIN companies c ON c.id=j.company_id WHERE j.board_id=b.id AND c.logo_url IS NOT NULL LIMIT 1) AS logo
     FROM scout_boards b ORDER BY b.enabled DESC, b.company_name COLLATE NOCASE`,
  );
  return c.json(rows.map((r) => ({
    id: r.id, ats: r.ats, token: r.token, company: r.company_name, domain: r.domain, enabled: !!r.enabled, platform: !r.user_id, origin: r.origin || 'platform',
    lastRunAt: r.last_run_at, durationMs: r.last_duration_ms, lastError: r.last_error, failures: r.failures || 0,
    logo: r.logo || null, active: r.active, new24: r.new24, updated24: r.upd24, expired24: r.exp24, credential: r.credential || null, lastResult: json(r.last_result, null),
  })));
});

/**
 * Connector monitoring: per source, its last run, success rate, offers found / new / expired and last error,
 * over a window (default 7 days). Board sources aggregate their boards; search APIs and URL checks have their own rows.
 */
adminRoutes.get('/api/admin/monitoring', (c) => {
  const days = Math.max(1, Math.min(90, Number(c.req.query('days') || 7)));
  const since = `-${days} days`;
  const iso = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2} /.test(s) ? `${s.replace(' ', 'T')}Z` : s);
  const runs = Object.fromEntries(q.all<any>(
    `SELECT connector, COUNT(*) runs, SUM(ok=1) ok, SUM(ok=0) failed, SUM(COALESCE(created,0)) created, SUM(COALESCE(expired,0)) expired, SUM(COALESCE(merged,0)) merged,
            SUM(COALESCE(updated,0)) updated, MAX(started_at) last_run, MAX(CASE WHEN ok=1 THEN started_at END) last_ok, AVG(duration_ms) avg_ms
     FROM source_runs WHERE started_at > datetime('now', ?) AND finished_at IS NOT NULL GROUP BY connector`, [since]).map((r) => [r.connector, r]));
  const lastErr = Object.fromEntries(q.all<any>(
    `SELECT r.connector, r.error, r.started_at, b.company_name FROM source_runs r LEFT JOIN scout_boards b ON b.id=r.board_id
     WHERE r.ok=0 AND r.rowid IN (SELECT MAX(rowid) FROM source_runs WHERE ok=0 GROUP BY connector)`).map((r) => [r.connector, r]));
  // "Offers found" = what each board listed on its latest run (not a sum over runs).
  const found = Object.fromEntries(q.all<any>(
    `SELECT r.connector, SUM(r.fetched) n FROM source_runs r WHERE r.board_id IS NOT NULL AND r.finished_at IS NOT NULL
       AND r.rowid IN (SELECT MAX(rowid) FROM source_runs WHERE board_id IS NOT NULL AND finished_at IS NOT NULL GROUP BY board_id) GROUP BY r.connector`).map((r) => [r.connector, r.n]));
  const lastSearch = Object.fromEntries(q.all<any>(
    `SELECT connector, fetched FROM source_runs WHERE board_id IS NULL AND finished_at IS NOT NULL AND rowid IN (SELECT MAX(rowid) FROM source_runs WHERE board_id IS NULL AND finished_at IS NOT NULL GROUP BY connector)`).map((r) => [r.connector, r.fetched]));
  const boards = Object.fromEntries(q.all<any>("SELECT ats, COUNT(*) total, SUM(enabled) enabled, SUM(enabled=1 AND last_error IS NOT NULL) failing, SUM(origin='watch') watched FROM scout_boards GROUP BY ats").map((r) => [r.ats, r]));
  const active = Object.fromEntries(q.all<any>("SELECT js.source, COUNT(DISTINCT js.job_id) n FROM job_sources js JOIN jobs j ON j.id=js.job_id WHERE j.status!='expired' GROUP BY js.source").map((r) => [r.source, r.n]));
  const row = (id: string, label: string, kind: string, status: string) => {
    const r = runs[id];
    const e = lastErr[id];
    return {
      id, label, kind, status,
      boards: boards[id] ? { total: boards[id].total, enabled: boards[id].enabled || 0, failing: boards[id].failing || 0, watched: boards[id].watched || 0 } : null,
      lastRunAt: iso(r?.last_run ?? null), lastSuccessAt: iso(r?.last_ok ?? null),
      runs: r?.runs || 0, failedRuns: r?.failed || 0, successRate: r?.runs ? Math.round(((r.ok || 0) / r.runs) * 1000) / 10 : null,
      avgDurationMs: r?.avg_ms ? Math.round(r.avg_ms) : null,
      offersFound: found[id] ?? lastSearch[id] ?? 0, activeOffers: active[id] || 0,
      new: r?.created || 0, updated: r?.updated || 0, expired: r?.expired || 0, merged: r?.merged || 0,
      lastError: e ? { at: iso(e.started_at), board: e.company_name || null, message: e.error } : null,
    };
  };
  const sources = CONNECTORS.map((s) => row(s.id, s.label, s.kind, s.status));
  const urlChecks = row('url_check', 'Vérification des liens d\'offres', 'verification', 'active');
  const failingBoards = q.all<any>("SELECT id, ats, company_name, last_error, failures, last_run_at FROM scout_boards WHERE enabled=1 AND last_error IS NOT NULL ORDER BY failures DESC LIMIT 50")
    .map((b) => ({ id: b.id, ats: b.ats, company: b.company_name, error: b.last_error, failures: b.failures, lastRunAt: iso(b.last_run_at) }));
  return c.json({ windowDays: days, generatedAt: new Date().toISOString(), sources, urlChecks, failingBoards });
});

adminRoutes.get('/api/admin/runs', (c) => {
  const limit = Math.min(200, Number(c.req.query('limit') || 60));
  return c.json(q.all<any>(
    `SELECT r.*, b.company_name AS company, b.ats FROM source_runs r LEFT JOIN scout_boards b ON b.id=r.board_id ORDER BY r.started_at DESC LIMIT ?`,
    [limit],
  ).map((r) => ({ id: r.id, boardId: r.board_id, company: r.company, connector: r.connector, trigger: r.trigger, startedAt: r.started_at, durationMs: r.duration_ms, fetched: r.fetched, created: r.created, updated: r.updated, expired: r.expired, merged: r.merged, ok: r.ok == null ? null : !!r.ok, error: r.error })));
});

/** Add a company from any careers URL: detect the ATS, validate by reading it once, then schedule it. */
adminRoutes.post('/api/admin/boards', async (c) => {
  const u = c.get('user');
  const b = z.object({ url: z.string().min(3).max(500), company: z.string().max(120).optional(), domain: z.string().max(120).optional() }).parse(await c.req.json());
  let det;
  try {
    await assertPublicUrl(b.url.trim().startsWith('http') ? b.url.trim() : `https://${b.url.trim()}`);
    det = await detectAts(b.url.trim());
  } catch (e: any) {
    return c.json({ error: 'unreachable', detail: String(e.message).slice(0, 160) }, 422);
  }
  if (!det) return c.json({ error: 'not_detected' }, 422);
  const conn = boardConnectors[det.ats];
  if (!conn || conn.status !== 'active') return c.json({ error: 'connector_unavailable', ats: det.ats }, 422);
  if (q.get('SELECT 1 FROM scout_boards WHERE ats=? AND token=? AND user_id IS NULL', [det.ats, det.token])) return c.json({ error: 'exists', ...det }, 409);
  let count = 0;
  let company = b.company?.trim();
  try {
    const list = await conn.fetchBoard!(det.token, company);
    count = list.length;
    company ||= list[0]?.company.name || det.token;
  } catch (e: any) {
    return c.json({ error: 'board_unreadable', ...det, detail: String(e.message).slice(0, 160) }, 422);
  }
  let domain = b.domain?.trim() || null;
  if (!domain) {
    try {
      const h = new URL(b.url.startsWith('http') ? b.url : `https://${b.url}`).hostname.replace(/^(www|careers?|jobs|emplois?|recrutement)\./, '');
      if (!/greenhouse|lever|ashbyhq|smartrecruiters|teamtailor|recruitee|personio|myworkdayjobs/.test(h)) domain = h;
    } catch {}
  }
  const id = uid('sb_');
  q.run("INSERT INTO scout_boards (id,user_id,ats,token,company_name,domain,created_at) VALUES (?,?,?,?,?,?,datetime('now'))", [id, null, det.ats, det.token, company, domain]);
  audit(u.id, 'admin.board.added', id, { ...det, company, count });
  runBoard(id, 'manual').catch(() => {});
  return c.json({ id, ...det, company, count });
});

adminRoutes.post('/api/admin/boards/:id/toggle', (c) => {
  const r = q.get<any>('SELECT id, enabled FROM scout_boards WHERE id=?', [c.req.param('id')]);
  if (!r) return c.json({ error: 'not_found' }, 404);
  q.run('UPDATE scout_boards SET enabled=? WHERE id=?', [r.enabled ? 0 : 1, r.id]);
  audit(c.get('user').id, 'admin.board.toggled', r.id, { enabled: !r.enabled });
  return c.json({ enabled: !r.enabled });
});

adminRoutes.post('/api/admin/boards/:id/run', async (c) => {
  if (!q.get('SELECT 1 FROM scout_boards WHERE id=?', [c.req.param('id')])) return c.json({ error: 'not_found' }, 404);
  const res = await runBoard(c.req.param('id'), 'manual');
  return c.json(res);
});

adminRoutes.put('/api/admin/boards/:id/credential', async (c) => {
  const b = q.get<any>('SELECT id, ats FROM scout_boards WHERE id=?', [c.req.param('id')]);
  if (!b) return c.json({ error: 'not_found' }, 404);
  const body = z.object({ apiKey: z.string().min(8).max(300) }).parse(await c.req.json());
  const kind = b.ats === 'greenhouse' ? 'greenhouse-api' : b.ats === 'lever' ? 'lever-api' : null;
  if (!kind) return c.json({ error: 'no_apply_api_for_ats' }, 422);
  saveBoardCredential(b.id, kind, body.apiKey.trim());
  audit(c.get('user').id, 'admin.credential.saved', b.id, { kind }); // the key itself is never logged
  return c.json({ ok: true, kind });
});
adminRoutes.delete('/api/admin/boards/:id/credential', (c) => {
  deleteBoardCredential(c.req.param('id'));
  audit(c.get('user').id, 'admin.credential.revoked', c.req.param('id'));
  return c.json({ ok: true });
});

adminRoutes.post('/api/admin/run', (c) => {
  schedulerTick().catch(() => {});
  return c.json({ ok: true, started: true });
});
