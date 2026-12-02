// Regenerates the app icons from the octopus mark: npx tsx scripts/pwa-icons.tsx
// icon.svg (favicon, flat vector) · icon-192/512.png and maskable-512.png (felt, on an oatmeal tile).
import React from 'react';
import fs from 'node:fs';
import { createRequire } from 'node:module';
(globalThis as any).React = React;
const { renderToStaticMarkup } = await import('react-dom/server');
const { OctoSvg } = await import('../src/components/octo/OctoSvg');
const { SCENES } = await import('../src/components/octo/scenes');
const { chromium } = createRequire(import.meta.url)('playwright');

const pose = structuredClone(SCENES.neutral.pose);
pose.face.eyeScale = 1.2;
const svg = (material: 'flat' | 'felt', size: number) =>
  renderToStaticMarkup(<OctoSvg pose={pose} size={size} material={material} groundShadow={false} />).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');

fs.writeFileSync('public/icon.svg', svg('flat', 64));

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 512, height: 512 } });
const tile = (pad: number) => `<html><body style="margin:0"><div style="width:512px;height:512px;background:#F5EFDF;display:grid;place-items:center">${svg('felt', 512 - pad * 2)}</div></body></html>`;
for (const [name, pad, size] of [['icon-512.png', 40, 512], ['icon-192.png', 40, 192], ['maskable-512.png', 96, 512]] as const) {
  await page.setContent(tile(pad));
  const buf = await page.screenshot({ type: 'png' });
  if (size === 512) fs.writeFileSync(`public/${name}`, buf);
  else {
    const p2 = await b.newPage({ viewport: { width: size, height: size } });
    await p2.setContent(`<html><body style="margin:0"><img src="data:image/png;base64,${buf.toString('base64')}" width="${size}" height="${size}"></body></html>`);
    fs.writeFileSync(`public/${name}`, await p2.screenshot({ type: 'png' }));
    await p2.close();
  }
}
await b.close();
console.log('icons written');
