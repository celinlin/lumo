/** Character sheets for the two octopus directions → brand/mascot/. Run: npx tsx scripts/brand/mascot-sheets.ts && node scripts/brand/mascot-png.cjs */
import fs from 'fs';
import { drawOcto, drawSilhouette, POSES, MASCOT_COLORS as C, type Variant } from '../../src/components/mascot/draw';
const OUT = 'brand/mascot/';
const V: { id: Variant; name: string; idea: string }[] = [
  { id: 'evolution', name: 'Proposition 1 · Évolution', idea: 'Le poulpe existant, mûri : vecteur plat vermillon, la mèche, huit bras enroulés, lunettes rondes (deux « o » du wordmark).' },
  { id: 'point', name: 'Proposition 2 · Le point', idea: 'Lecture suisse radicale : la tête est le point vermillon de « lumo● », les bras sont tracés avec les fûts et les arcs des lettres.' },
];
const lab = (t: string, s = '') => `<p class="l"><b>${t}</b>${s ? ` · ${s}` : ''}</p>`;
const box = (svg: string, bg = C.blancCasse, label = '', w = 220) => `<figure style="width:${w}px"><div class="b" style="background:${bg}">${svg}</div>${label ? `<figcaption>${label}</figcaption>` : ''}</figure>`;
const css = `<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>
body{margin:0;background:${C.blancCasse};color:${C.noir};font:15px/1.45 Inter,sans-serif}.s{padding:48px 56px}
h1{font-size:44px;font-weight:500;letter-spacing:-.035em;margin:0 0 8px}h2{font-size:15px;font-weight:600;margin:36px 0 14px}
.l{color:#55544F;margin:0 0 4px}.l b{color:${C.noir};font-weight:600}.row{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-end}
figure{margin:0}.b{border-radius:4px;display:grid;place-items:center;padding:6px}.b svg{width:100%;height:auto;display:block}
figcaption{font-size:13px;color:#55544F;margin-top:6px}.sw{display:flex;gap:0}.sw div{width:110px;height:70px;padding:8px;font-size:12px;display:flex;align-items:flex-end}
</style>`;
for (const v of V) {
  const views = (['front', 'threeQuarter', 'profile', 'back'] as const).map((w, i) => box(drawOcto({ variant: v.id, view: w, bare: true }), C.blancCasse, ['Face', 'Trois-quarts', 'Profil', 'Dos'][i]));
  const prop = `<svg viewBox="0 0 200 200">${drawOcto({ variant: v.id, bare: true }).replace(/^<svg[^>]*>|<\/svg>$/g, '')}
    <g stroke="${C.vermillon}" stroke-width="0.8" fill="none" stroke-dasharray="3 3">${v.id === 'point' ? '<circle cx="100" cy="74" r="54"/><line x1="46" y1="74" x2="154" y2="74"/><line x1="100" y1="20" x2="100" y2="150"/>' : '<line x1="20" y1="30" x2="180" y2="30"/><line x1="20" y1="116" x2="180" y2="116"/><line x1="20" y1="150" x2="180" y2="150"/><line x1="100" y1="20" x2="100" y2="170"/>'}</g></svg>`;
  const exprs = (['open', 'happy', 'closed', 'wide', 'worried'] as const).map((e, i) => box(drawOcto({ variant: v.id, expr: e, bare: true }), C.blancCasse, ['Attentif', 'Content', 'Repos', 'Surpris', 'Inquiet'][i], 150));
  const html = `${css}<div class="s"><h1>${v.name}</h1>${lab('Idée', v.idea)}
  <h2>Turnaround</h2><div class="row">${views.join('')}${box(drawSilhouette(v.id), C.blancCasse, 'Silhouette (test de reconnaissance)')}</div>
  <h2>Proportions, palette, déclinaisons</h2><div class="row">${box(prop, C.blanc, v.id === 'point' ? 'Tête = disque r 54 · bras : graisse 8, arcs du logo' : 'Mantelet 2 unités · bras 1 unité · yeux sur la ligne médiane')}
   ${box(drawOcto({ variant: v.id, tone: 'dark', bare: true }), C.noir, 'Sur fond noir')}${box(drawOcto({ variant: v.id, tone: 'mono', bare: true }), C.blanc, 'Monochrome')}
   <div><div class="sw"><div style="background:${C.vermillon}">Vermillon #F34225</div><div style="background:${C.noir};color:${C.blancCasse}">Noir #141414</div><div style="background:${C.blanc};box-shadow:inset 0 0 0 1px #DCDBD4">Blanc · accessoires</div></div><figcaption>Palette : uniquement les couleurs de marque</figcaption></div></div>
  <h2>Expressions</h2><div class="row">${exprs.join('')}</div>
  <h2>Petites tailles · avatar · favicon</h2><div class="row">
   ${[96, 48, 32, 16].map((s) => `<figure><div style="width:${s}px">${drawOcto({ variant: v.id, bare: true })}</div><figcaption>${s} px</figcaption></figure>`).join('')}
   <figure><div style="width:120px;height:120px;border-radius:50%;background:${C.noir};overflow:hidden;display:grid;place-items:center"><div style="width:100px;margin-top:14px">${drawOcto({ variant: v.id, tone: 'dark', bare: true })}</div></div><figcaption>Avatar réseaux</figcaption></figure>
   <figure><div style="width:64px;height:64px;border-radius:14px;background:${C.noir};display:grid;place-items:center"><div style="width:56px">${drawOcto({ variant: v.id, tone: 'dark', bare: true })}</div></div><figcaption>Favicon / icône</figcaption></figure></div></div>`;
  fs.writeFileSync(`${OUT}sheet-${v.id}.html`, html);
  // situations
  const sit = POSES.map((p) => `<figure style="width:250px"><div class="b" style="background:${C.blanc}">${drawOcto({ variant: v.id, pose: p.id })}</div><figcaption><b style="color:${C.noir}">${p.fr}</b><br>${p.moment}</figcaption></figure>`).join('');
  fs.writeFileSync(`${OUT}situations-${v.id}.html`, `${css}<div class="s"><h1>${v.name} · situations</h1>${lab('Règle', 'chaque pose est liée à un état réel du produit ; « Candidature confirmée » seulement après confirmation du site')}<div class="row" style="margin-top:28px">${sit}</div></div>`);
  // individual SVG files
  fs.mkdirSync(`${OUT}${v.id}`, { recursive: true });
  for (const p of POSES) for (const t of ['light', 'dark'] as const)
    fs.writeFileSync(`${OUT}${v.id}/lumo-octo-${v.id}-${p.id}${t === 'dark' ? '-sombre' : ''}.svg`, drawOcto({ variant: v.id, pose: p.id, tone: t, title: `Lumo · ${p.fr}` }) + '\n');
}
console.log('ok');
