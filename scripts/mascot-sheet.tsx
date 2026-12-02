// Renders every mascot pose on one page for design review: npx tsx scripts/mascot-sheet.tsx
import React from 'react';
import fs from 'node:fs';
(globalThis as any).React = React; // classic JSX runtime under tsx
const { renderToStaticMarkup } = await import('react-dom/server');
const { Mascot, MascotMark } = await import('../src/components/Mascot');
const poses = ['idle', 'wave', 'explore', 'analyze', 'prepare', 'write', 'wait', 'send', 'response', 'celebrate', 'blocked', 'rest'] as const;
const cells = poses.map((p) => `<figure>${renderToStaticMarkup(<Mascot pose={p} size={170} still />)}<figcaption>${p}</figcaption></figure>`).join('');
const marks = [16, 24, 32, 48].map((s) => renderToStaticMarkup(<MascotMark size={s} />)).join('') + renderToStaticMarkup(<Mascot pose="idle" size={120} sticker still />);
const html = `<html><head><link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@1,600&display=swap" rel="stylesheet"><style>
:root{--ink:74 26 14;--iris:211 58 15;--sky:183 201 242;--ochre:156 114 51}
body{background:#F7F3EA;font-family:system-ui;margin:24px;color:#4A1A0E}
.g{display:grid;grid-template-columns:repeat(6,1fr);gap:8px}figure{margin:0;text-align:center}figcaption{font-size:13px}
.m{display:flex;gap:18px;align-items:center;margin-top:16px}.dark{background:#1E120E;padding:12px;border-radius:12px;display:flex;gap:12px}
</style></head><body><div class="g">${cells}</div><div class="m">${marks}<div class="dark">${renderToStaticMarkup(<MascotMark size={32} />)}${renderToStaticMarkup(<Mascot pose="celebrate" size={90} still />)}</div></div></body></html>`;
fs.mkdirSync('e2e/screens', { recursive: true });
fs.writeFileSync('e2e/screens/mascot-sheet.html', html);
console.log('e2e/screens/mascot-sheet.html');
