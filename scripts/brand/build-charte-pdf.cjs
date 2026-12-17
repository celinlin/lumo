// Charte graphique / DA → brand/charte/lumo-charte-graphique.pdf
// 1) the visual foundations page (brand/presentation) printed as-is, 2) docs/brand/02-identite-visuelle.md typeset,
// 3) mascot sheet. Requires: python3 -m markdown (pip install markdown), pdf-lib not needed (one HTML doc).
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..');
const md = execFileSync('python3', ['-c', 'import sys,markdown;print(markdown.markdown(open(sys.argv[1]).read(),extensions=["tables","fenced_code"]))', path.join(root, 'docs/brand/02-identite-visuelle.md')]).toString();
const img = (p) => 'data:image/png;base64,' + fs.readFileSync(path.join(root, p)).toString('base64');
const svg = (p) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(root, p)).toString('base64');
const doc = `<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><style>
@page{size:A4;margin:18mm 16mm}@page :first{margin:0}
body{font-family:Inter,system-ui,sans-serif;color:#141414;font-size:10pt;line-height:1.5;font-feature-settings:"cv11"}
.cover{height:297mm;width:210mm;display:flex;flex-direction:column;justify-content:space-between;background:#F5F4EE;padding:24mm 20mm;page-break-after:always;box-sizing:border-box;overflow:hidden}
.cover img{height:28mm;align-self:flex-start}
.cover h1{font-size:44pt;font-weight:500;letter-spacing:-.03em;line-height:1;margin:0}
.cover p{margin:0;color:#55544F}
.k{display:inline-block;width:10mm;height:1.2mm;background:#F34225;vertical-align:middle;margin-right:3mm}
h1,h2,h3{letter-spacing:-.02em;font-weight:600;page-break-after:avoid}
h1{font-size:22pt;margin:0 0 6mm}h2{font-size:15pt;margin:9mm 0 3mm;padding-top:3mm;border-top:1px solid #141414}h3{font-size:11.5pt;margin:6mm 0 2mm}
table{border-collapse:collapse;width:100%;font-size:8.5pt;margin:3mm 0;page-break-inside:auto}
th,td{border-bottom:1px solid #DCDBD4;padding:1.6mm 2mm;text-align:left;vertical-align:top}th{font-weight:600;border-bottom:1px solid #141414}
tr{page-break-inside:avoid}code{font-size:8.5pt;background:#E9E8E1;padding:0 1mm;border-radius:1mm}
blockquote{margin:3mm 0;padding:2mm 4mm;border-left:1.2mm solid #F34225;background:#F5F4EE}
.sheet{page-break-before:always}.sheet img{display:block;max-width:100%;max-height:232mm;margin:3mm auto 6mm;border:1px solid #DCDBD4}
.note{color:#55544F;font-size:8.5pt}
</style><body style="margin:0">
<section class="cover"><img src="${svg('brand/logo/c/lumo-c-noir.svg')}" alt="lumo">
<div><p><span class="k"></span>Charte graphique · Direction artistique</p><h1>Ton avenir.<br>À ta façon.</h1></div>
<p>Sprint 1 · Brand Foundations · décembre 2026<br>Document de travail : le logo C et plusieurs règles sont des recommandations en attente de validation (voir journal des décisions). Nom : disponibilité juridique non vérifiée, pas de ®.</p></section>
<section class="sheet" style="page-break-before:auto"><h1>Planches</h1>
<h3>Trois directions de logo</h3><img src="${img('brand/visuels/01-logo-trois-directions.png')}">
<h3>Icônes d'application</h3><img src="${img('brand/visuels/02-app-icons.png')}"></section>
<section class="sheet"><h3>Fondations (1/3)</h3><img src="${img('brand/visuels/03-presentation-fondations-1.png')}"></section>
<section class="sheet"><h3>Fondations (2/3)</h3><img src="${img('brand/visuels/03-presentation-fondations-2.png')}"></section>
<section class="sheet"><h3>Fondations (3/3)</h3><img src="${img('brand/visuels/03-presentation-fondations-3.png')}"></section>
<section class="sheet">${md}</section>
<section class="sheet"><h1>Mascotte</h1><p>Le poulpe en feutrine est conservé, recoloré en vermillon #F34225, accessoires en noir #141414, sans aura ni dégradé (D-016). Présence forte côté étudiants, discrète côté entreprises.</p>
<img src="${img('brand/visuels/08b-poulpe-recolore.png')}">
<h3>Pistes vectorielles en réserve (print, petites tailles, monochrome)</h3>
<img src="${img('brand/visuels/09-poulpe-sheet-evolution.png')}"><img src="${img('brand/visuels/09-poulpe-sheet-point.png')}"></section>
<section class="sheet"><h1>Application dans le produit</h1><img src="${img('brand/visuels/10-produit-accueil-desktop.png')}">
<img src="${img('brand/visuels/11-produit-accueil-mobile.png')}" style="width:45%"><p class="note">Captures du mode démo : les offres affichées sont fictives.</p></section>
</body></html>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent(doc, { waitUntil: 'load' });
  await p.pdf({ path: path.join(root, 'brand/charte/lumo-charte-graphique.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
  await b.close(); console.log('ok');
})();
