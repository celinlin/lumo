// Renders scenes + expressions to e2e/screens/octo-sheet.html for design review: npx tsx scripts/octo-sheet.tsx
import React from 'react';
import fs from 'node:fs';
(globalThis as any).React = React;
const { renderToStaticMarkup } = await import('react-dom/server');
const { OctoSvg } = await import('../src/components/octo/OctoSvg');
const { SCENES, EXPRESSIONS } = await import('../src/components/octo/scenes');
const cell = (svg: string, n: string) => `<figure>${svg}<figcaption>${n}</figcaption></figure>`;
const scenes = Object.entries(SCENES).map(([n, s]: any) => cell(renderToStaticMarkup(<OctoSvg pose={s.pose} back={s.back} front={s.front} size={190} />), n)).join('');
const exprs = Object.entries(EXPRESSIONS).map(([n, p]: any) => cell(renderToStaticMarkup(<OctoSvg pose={p} size={130} />), n)).join('');
fs.mkdirSync('e2e/screens', { recursive: true });
fs.writeFileSync('e2e/screens/octo-sheet.html', `<html><body style="margin:20px;background:#F5EFDF;font:12px system-ui;color:#302B27"><style>figure{margin:0;text-align:center}.g{display:grid;gap:4px}</style>
<div class="g" style="grid-template-columns:repeat(5,1fr)">${scenes}</div><div class="g" style="grid-template-columns:repeat(8,1fr);margin-top:10px">${exprs}</div></body></html>`);
