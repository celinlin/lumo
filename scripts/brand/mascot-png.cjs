// Render brand/mascot/*.html sheets → brand/visuels/*.png (2x). Run after mascot-sheets.ts
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch();
  for (const f of fs.readdirSync('brand/mascot').filter((f) => f.endsWith('.html'))) {
    const p = await b.newPage({ viewport: { width: 1480, height: 800 }, deviceScaleFactor: 2 });
    await p.goto('file://' + path.resolve('brand/mascot', f)); await p.waitForTimeout(600);
    await p.screenshot({ path: 'brand/visuels/09-poulpe-' + f.replace('.html', '.png'), fullPage: true }); }
  await b.close(); })();
