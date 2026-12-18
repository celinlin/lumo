import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { secureHeaders } from 'hono/secure-headers';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './env';
import './db';
import { csrfGuard } from './auth';
import { bodyLimit } from 'hono/body-limit';
import { rateLimit, extraHeaders } from './security/protect';
import { authRoutes } from './routes/auth';
import { profileRoutes } from './routes/profile';
import { jobsRoutes } from './routes/jobs';
import { applicationsRoutes } from './routes/applications';
import { activityRoutes } from './routes/activity';
import { progressRoutes } from './routes/progress';
import { inboxRoutes } from './routes/inbox';
import { interviewsRoutes } from './routes/interviews';
import { filesRoutes } from './routes/files';
import { sandboxRoutes } from './routes/sandbox';
import { digestRoutes, startDigestScheduler } from './agents/digest';
import { adminRoutes } from './routes/admin';
import { publicRoutes, warmPublic } from './routes/public';
import { linkedinRoutes } from './routes/linkedin';
import { metricsRoutes } from './routes/metrics';
import { seoRoutes } from './routes/seo';
import { fallbackStatus } from './spa';
import { startRetention } from './retention';
import { startWorker } from './agents/queue';
import './agents/applications';
import './agents/apply/runner';
import './agents/scout';

const app = new Hono();

app.use('*', secureHeaders({
  contentSecurityPolicy: env.isProd ? {
    defaultSrc: ["'self'"], scriptSrc: ["'self'", "'unsafe-inline'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:', 'https:'], connectSrc: ["'self'"], frameAncestors: ["'none'"],
  } : undefined,
  crossOriginResourcePolicy: false,
  // Same values as extraHeaders (this middleware runs last and would otherwise put back its own defaults).
  strictTransportSecurity: 'max-age=63072000; includeSubDomains',
  referrerPolicy: 'strict-origin-when-cross-origin',
}));
app.use('*', extraHeaders(env.isProd));
app.use('*', rateLimit);
// Request size caps: JSON bodies are small; uploads (CV, documents) up to 12 MB.
app.use('/api/*', bodyLimit({ maxSize: 12 * 1024 * 1024, onError: (c) => c.json({ error: 'payload_too_large' }, 413) }));
app.use('*', csrfGuard);
app.onError((err, c) => {
  console.error('[api]', c.req.method, c.req.path, err);
  const msg = String((err as any)?.message || '');
  if ((err as any)?.name === 'ZodError') return c.json({ error: 'invalid', issues: (err as any).issues }, 400);
  if (msg.startsWith('invalid_transition')) return c.json({ error: msg }, 409);
  if (msg === 'not_found') return c.json({ error: 'not_found' }, 404);
  return c.json({ error: 'server_error' }, 500);
});

app.get('/api/health', (c) => c.json({ ok: true, ai: env.ai.provider, demo: env.demoMode }));
for (const r of [seoRoutes, metricsRoutes, authRoutes, linkedinRoutes, publicRoutes, profileRoutes, jobsRoutes, applicationsRoutes, activityRoutes, progressRoutes, inboxRoutes, interviewsRoutes, filesRoutes, sandboxRoutes, adminRoutes, digestRoutes]) app.route('/', r as any);

// SERVE_DIST=true lets a demo deployment serve the built UI without switching to production (which disables demo mode).
if (env.isProd || process.env.SERVE_DIST === 'true') {
  // Public build files only (never /files/, /logos/ or the API, which set their own rules). Files under /assets/ carry a
  // content hash in their name: a year, immutable. Images and icons of public/: a day. HTML and sw.js: always revalidate.
  app.use('/*', async (c, next) => {
    await next();
    const p = c.req.path;
    if (c.req.method !== 'GET' || c.res.status !== 200 || c.res.headers.get('cache-control')) return;
    if (p.startsWith('/assets/')) c.header('Cache-Control', 'public, max-age=31536000, immutable');
    else if (p.startsWith('/octo/') || /^\/[\w.-]+\.(png|ico|svg|webp|webmanifest)$/.test(p)) c.header('Cache-Control', 'public, max-age=86400');
    else if (p === '/' || p === '/index.html' || p === '/sw.js') c.header('Cache-Control', 'no-cache');
  });
  app.use('/*', serveStatic({ root: './dist' }));
  const indexHtml = fs.existsSync(path.join('dist', 'index.html')) ? fs.readFileSync(path.join('dist', 'index.html'), 'utf8') : '';
  // Known app routes get index.html with 200; anything else gets the same page (the app shows its 404) with a real 404.
  app.get('*', (c) => {
    if (c.req.path.startsWith('/api/')) return c.json({ error: 'not_found' }, 404);
    c.header('Cache-Control', 'no-cache');
    return c.html(indexHtml, fallbackStatus(c.req.path));
  });
}

serve({ fetch: app.fetch, port: env.port }, (i) => {
  console.log(`[lumo] api on http://localhost:${i.port} · ai=${env.ai.provider} · demo=${env.demoMode} · liveSubmissions=${env.apply.liveSubmissions}`);
});

if (env.workerInline) { startWorker(); startDigestScheduler(); }
warmPublic();
startRetention();
if (env.demoMode) import('./db/seed-demo').then((m) => m.seedPlatform()).catch((e) => console.error('[seed]', e));
