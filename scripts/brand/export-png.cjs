// Rasterise brand/logo/**/*.svg → same path .png (transparent unless the SVG draws a ground). Run: node scripts/brand/export-png.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const walk = d => fs.readdirSync(d).flatMap(f => { const p = path.join(d, f); return fs.statSync(p).isDirectory() ? walk(p) : p.endsWith('.svg') && !p.includes('anime') ? [p] : []; });
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage();
  for (const f of walk('brand/logo')) {
    const svg = fs.readFileSync(f, 'utf8'); const [, , , w, h] = svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/).map(Number);
    const W = f.includes('icons') ? 1024 : 2400, H = Math.round(W * h / w);
    await pg.setViewportSize({ width: W, height: H });
    await pg.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg.replace('<svg', `<svg width="${W}" height="${H}"`)}`);
    await pg.screenshot({ path: f.replace(/\.svg$/, '.png'), omitBackground: true });
  }
  await b.close();
})();
