// Visual tour: demo account, every main screen at 375px (overflow check) + 390px & 1440px screenshots.
import { chromium } from './pw.mjs';
const BASE = process.env.BASE || 'http://localhost:5173';
const b = await chromium.launch();
const routes = ['/app/discover', '/app/apply', '/app/activity', '/app/progress', '/app/profile', '/app/settings', '/app/inbox', '/app/studio/master'];
for (const [w, h, tag, scale] of [[375, 812, 'm375', 1], [390, 844, 'm', 2], [1440, 900, 'd', 1]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, locale: 'fr-FR' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/login'); await page.request.post(BASE + '/api/auth/demo', { headers: { 'x-requested-with': 'lumo' } });
  for (const r of routes) {
    await page.goto(BASE + r); await page.waitForTimeout(2200);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (tag === 'm375') console.log(`${r.padEnd(20)} overflow=${over}px`);
    else await page.screenshot({ path: `e2e/screens/tour-${tag}-${r.split('/').pop()}.png` });
  }
  if (errs.length) console.log(tag, 'PAGE ERRORS', errs.slice(0, 3));
  await ctx.close();
}
await b.close();
