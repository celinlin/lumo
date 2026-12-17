// Renders review visuals into brand/visuels/ (2x). Run: node scripts/brand/render-visuels.cjs
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const O = 'brand/visuels/', L = 'brand/logo/';
const sv = f => fs.readFileSync(L + f, 'utf8').replace(/<title>.*?<\/title>/, '').replace('<svg', '<svg style="width:100%;height:auto;display:block"');
const css = `<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>body{margin:0;font-family:Inter,sans-serif}</style>`;
(async () => {
  const b = await chromium.launch();
  const pg = async (w, h) => b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  // 1. Three directions
  let p = await pg(1600, 1000);
  const dir = [['a', 'A · Swiss Wordmark', 'Inter Display SemiBold, approche resserrée'], ['b', 'B · Custom Lettering', 'Le u et le m partagent un même fût'], ['c', 'C · Motion Identity (recommandée)', 'Le point devient un disque de la taille du o']];
  await p.setContent(css + `<div style="display:grid;grid-template-rows:repeat(3,1fr);height:1000px;background:#F5F4EE">${dir.map(([k, t, d]) => `
   <div style="display:grid;grid-template-columns:1fr 1fr 220px;border-bottom:1px solid #DCDBD4">
    <div style="padding:48px 64px;display:flex;flex-direction:column;justify-content:space-between"><div style="font-size:15px;color:#55544F"><b style="color:#141414;font-weight:600">${t}</b> · ${d}</div><div style="width:420px">${sv(`${k}/lumo-${k}-noir.svg`)}</div></div>
    <div style="background:#141414;padding:48px 64px;display:flex;align-items:flex-end"><div style="width:420px">${sv(`${k}/lumo-${k}-blanc.svg`)}</div></div>
    <div style="background:#F34225;padding:32px;display:flex;align-items:flex-end"><div style="width:156px">${sv(`${k}/lumo-${k}-mono-noir.svg`)}</div></div></div>`).join('')}</div>`);
  await p.waitForTimeout(800); await p.screenshot({ path: O + '01-logo-trois-directions.png' });
  // 2. Icons
  p = await pg(1600, 520);
  const ic = [['icon-a-wordmark', 'A'], ['icon-b-l-point', 'B'], ['icon-c-o-point', 'C · o●'], ['icon-c-point', 'C · ●']];
  await p.setContent(css + `<div style="background:#F5F4EE;height:520px;display:flex;gap:56px;align-items:center;justify-content:center">${ic.map(([f, t]) => `<div style="text-align:center;font-size:15px;color:#55544F"><div style="width:280px;height:280px;border-radius:62px;overflow:hidden;margin-bottom:20px">${sv('icons/' + f + '.svg').replace('height:auto', 'height:100%')}</div>App icon ${t}</div>`).join('')}</div>`);
  await p.waitForTimeout(500); await p.screenshot({ path: O + '02-app-icons.png' });
  // 3. Presentation + preview
  const shot = async (url, file, w, h, full, wait = 1500, rm = false) => { const q = await pg(w, h); if (rm) await q.emulateMedia({ reducedMotion: 'reduce' }); await q.goto('file://' + path.resolve(url)); await q.waitForTimeout(wait); await q.screenshot({ path: O + file, fullPage: full }); return q; };
  await shot('brand/presentation/index.html', '03-presentation-fondations.png', 1440, 900, true, 2000);
  await shot('brand/preview/index.html', '04-preview-accueil-desktop.png', 1440, 900, false, 2500);
  let q = await shot('brand/preview/index.html#entreprises', '06-preview-espace-entreprise.png', 1440, 1000, false, 600);
  await q.click('#invB'); await q.waitForTimeout(200); await q.screenshot({ path: O + '06-preview-espace-entreprise.png' });
  await q.goto('file://' + path.resolve('brand/preview/index.html') + '#etudiants'); await q.waitForTimeout(500);
  await q.screenshot({ path: O + '05-preview-app-etudiant.png' });
  await shot('brand/preview/index.html', '07-preview-accueil-mobile.png', 390, 844, false, 2500);
  await b.close();
})();
