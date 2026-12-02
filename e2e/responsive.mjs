// Responsive audit: every route × widths × light/dark.
// Reports horizontal overflow (px) and the elements that stick out of the viewport.
// Usage: BASE=http://localhost:5201 node e2e/responsive.mjs [--shots DIR] [--only /app/discover]
// Needs a server running with DEMO_MODE=true (demo login via POST /api/auth/demo).
import { chromium } from './pw.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE || 'http://localhost:5201';
const WIDTHS = (process.env.WIDTHS || '320,375,390,430,768,1024,1440').split(',').map(Number);
const SCHEMES = (process.env.SCHEMES || 'light,dark').split(',');
const argv = process.argv.slice(2);
const shotsDir = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null;
if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });

const PUBLIC = ['/', '/login', '/signup'];
// Four spaces (Découvrir · Candidatures · Lumo · Profil) + their sub-views, and the old addresses that must redirect.
const PRIVATE = ['/onboarding', '/app/discover', '/app/apply', '/app/apply/:id', '/app/studio/master', '/app/lumo', '/app/lumo/replies', '/app/lumo/week', '/app/profile', '/app/profile/settings', '/app/admin'];
const REDIRECTS = { '/app/activity': '/app/lumo', '/app/activity?view=progress': '/app/lumo/week', '/app/progress': '/app/lumo/week', '/app/inbox': '/app/lumo/replies', '/app/settings': '/app/profile/settings' };

const browser = await chromium.launch();
const ctx = await browser.newContext({ deviceScaleFactor: 1 });
// Public pages are audited logged out (a signed-in visitor is redirected from /login and /signup).
const anon = await browser.newContext({ deviceScaleFactor: 1 });
const req = ctx.request;
const h = { 'x-requested-with': 'lumo', 'content-type': 'application/json' };

// Demo session (cookie is shared with pages of this context).
const login = await req.post(`${BASE}/api/auth/demo`, { headers: h });
if (!login.ok()) { console.error('demo login failed', login.status(), await login.text()); process.exit(2); }

// An application id for /app/apply/:id — reuse one, or like the first discover card (live submissions stay off in tests).
let appId = (await (await req.get(`${BASE}/api/applications`)).json())?.[0]?.id;
if (!appId) {
  const d = await (await req.get(`${BASE}/api/discover`)).json();
  const job = d?.cards?.[0];
  if (job) appId = (await (await req.post(`${BASE}/api/swipe`, { headers: h, data: { jobId: job.id, action: 'like' } })).json())?.applicationId;
}

let redirectFailures = 0;
if (!appId) { console.error('could not get an application id (rate limited or no jobs?)'); process.exit(2); }

// Old routes land in their new space.
{
  const pg = await ctx.newPage();
  for (const [from, to] of Object.entries(REDIRECTS)) {
    await pg.goto(BASE + from, { waitUntil: 'domcontentloaded' });
    await pg.waitForURL((u) => u.pathname === to, { timeout: 8000 }).catch(() => {});
    const got = new URL(pg.url()).pathname;
    const ok = got === to;
    if (!ok) redirectFailures++;
    console.log(`${ok ? ' ok ' : 'FAIL'} redirect ${from} → ${got}${ok ? '' : ` (expected ${to})`}`);
  }
  await pg.close();
}

const routes = [...PUBLIC, ...PRIVATE].map((r) => r.replace(':id', appId || 'missing')).filter((r) => !only || r === only);

function audit() {
  const vw = document.documentElement.clientWidth;
  const overflow = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - vw;
  // An element is only a problem if no ancestor clips or scrolls it horizontally.
  const clipped = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox !== 'visible') return true;
    }
    return false;
  };
  const offenders = [];
  for (const el of document.body.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.position === 'fixed' && r.right <= vw + 1) continue;
    if ((r.right > vw + 1 || r.left < -1) && !clipped(el)) {
      const name = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 4).join('.') : '');
      offenders.push({ el: name.slice(0, 120), left: Math.round(r.left), right: Math.round(r.right), text: (el.textContent || '').trim().slice(0, 40) });
    }
  }
  // Keep the outermost offenders only (children of an offender are noise).
  const outer = offenders.filter((o, i) => i === 0 || !offenders.slice(0, i).some((p) => p.left <= o.left && p.right >= o.right && p.text.includes(o.text)));
  // Small tap targets (informational).
  const small = [];
  for (const el of document.querySelectorAll('a[href],button,[role=button],input[type=checkbox],input[type=radio],select')) {
    const r = el.getBoundingClientRect();
    // Count an enlarged hit area (::after absolutely positioned with negative insets).
    const a = getComputedStyle(el, '::after');
    const grow = a.content !== 'none' && a.position === 'absolute' ? [-(parseFloat(a.left) || 0) - (parseFloat(a.right) || 0), -(parseFloat(a.top) || 0) - (parseFloat(a.bottom) || 0)] : [0, 0];
    const W = r.width + Math.max(0, grow[0]), H = r.height + Math.max(0, grow[1]);
    if (r.width > 2 && r.height > 2 && W < 32 && H < 32 && !el.closest('[aria-hidden=true]')) small.push(`${el.tagName.toLowerCase()} ${Math.round(r.width)}×${Math.round(r.height)} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}"`);
  }
  // Content never hidden by the mobile bottom nav: the page must reserve at least the nav's height below the content.
  const nav = document.querySelector('nav.fixed.bottom-0');
  const main = document.querySelector('main');
  let navCover = 0;
  if (nav && main && getComputedStyle(nav).display !== 'none') {
    const pb = parseFloat(getComputedStyle(main).paddingBottom) || 0;
    navCover = Math.max(0, Math.round(nav.getBoundingClientRect().height - pb));
  }
  return { vw, overflow, offenders: outer.slice(0, 6), small, navCover };
}

let failures = 0;
const rows = [];
for (const scheme of SCHEMES) {
  for (const w of WIDTHS) {
    const pages = [];
    for (const c of [anon, ctx]) {
      const pg = await c.newPage();
      await pg.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await pg.setViewportSize({ width: w, height: w < 768 ? 800 : 900 });
      pages.push(pg);
    }
    for (const r of routes) {
      const page = PUBLIC.includes(r) ? pages[0] : pages[1];
      try {
        await page.goto(BASE + r, { waitUntil: 'networkidle', timeout: 20000 });
      } catch {
        await page.waitForTimeout(500);
      }
      await page.waitForTimeout(250);
      const res = await page.evaluate(audit);
      const final = new URL(page.url()).pathname;
      // A private route that bounced to /login means the session was lost: that is a failure, not a pass.
      const lost = !PUBLIC.includes(r) && r !== '/onboarding' && final === '/login';
      const bad = res.overflow > 0 || res.offenders.length > 0 || lost || res.navCover > 0;
      if (bad) failures++;
      rows.push({ scheme, w, r, ...res, bad, final });
      console.log(`${bad ? 'FAIL' : ' ok '} ${scheme.padEnd(5)} ${String(w).padStart(4)} ${r.padEnd(30)} overflow=${res.overflow}px${res.navCover ? ` nav-covers=${res.navCover}px` : ''} small-targets=${res.small.length}${rows.at(-1).final !== r.split("?")[0] ? ` → ${rows.at(-1).final}` : ""}`);
      if (process.env.SHOW_TARGETS) for (const x of res.small) console.log(`       · ${x}`);
      if (bad) for (const o of res.offenders) console.log(`       ↳ ${o.el} [${o.left}…${o.right}] "${o.text}"`);
      if (shotsDir && (bad || process.env.ALL_SHOTS)) {
        await page.screenshot({ path: path.join(shotsDir, `${scheme}-${w}-${r.replace(/[^a-z0-9]+/gi, '_')}.png`), fullPage: true });
      }
    }
    for (const pg of pages) await pg.close();
  }
}
await browser.close();
console.log(`\n${rows.length} checks, ${failures} failing (overflow / hidden by nav / lost session), ${redirectFailures} broken redirects.`);
process.exit(failures || redirectFailures ? 1 : 0);
