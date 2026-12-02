// Regenerates public/icon.svg + PNG icons from the Lumo mark: npx tsx scripts/pwa-icons.tsx
import React from 'react';
import fs from 'node:fs';
import { createRequire } from 'node:module';
(globalThis as any).React = React;
const { renderToStaticMarkup } = await import('react-dom/server');
const { MascotMark } = await import('../src/components/Mascot');
// Standalone SVG: CSS variables don't exist outside the app, so resolve them to the brand colours.
const raw = renderToStaticMarkup(<MascotMark size={64} />).replace(/rgb\(var\(--ink\)\)/g, '#4A1A0E').replace(/rgb\(var\(--iris\)\)/g, '#D33A0F');
const inner = raw.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${inner}</svg>`;
fs.writeFileSync('public/icon.svg', icon);
const tile = (pad: number) => `<html><body style="margin:0"><div style="width:512px;height:512px;background:#D33A0F;display:grid;place-items:center"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${512 - pad * 2}" height="${512 - pad * 2}">${inner}</svg></div></body></html>`;
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 512, height: 512 } });
for (const [file, pad, size] of [['public/icon-512.png', 70, 512], ['public/maskable-512.png', 120, 512], ['public/icon-192.png', 70, 512]] as const) {
  await p.setContent(tile(pad));
  const buf = await p.screenshot({ clip: { x: 0, y: 0, width: 512, height: 512 } });
  if (file.includes('192')) {
    const q = await b.newPage({ viewport: { width: 192, height: 192 } });
    await q.setContent(`<img src="data:image/png;base64,${buf.toString('base64')}" width="192" height="192" style="display:block">`);
    fs.writeFileSync(file, await q.screenshot({ clip: { x: 0, y: 0, width: 192, height: 192 } }));
    await q.close();
  } else fs.writeFileSync(file, buf);
}
await b.close();
console.log('icons written');
