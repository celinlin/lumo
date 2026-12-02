// Pre-renders the 3D felt octopus (src/components/octo3d) into public/octo/*.webp and regenerates the app icons.
//   node scripts/render-octo3d.mjs
// Software WebGL (SwiftShader) is enough: renders are deterministic and take a few seconds.
import { build } from 'esbuild';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const POSES = ['idle', 'wave', 'explore', 'analyze', 'prepare', 'write', 'wait', 'send', 'response', 'celebrate', 'blocked', 'rest'];
const r = await build({ entryPoints: ['scripts/octo3d/entry.ts'], bundle: true, write: false, format: 'iife', target: 'es2020' });
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
p.on('pageerror', (e) => { console.error(e.message); process.exit(1); });
await p.setContent('<html><body></body></html>');
await p.addScriptTag({ content: r.outputFiles[0].text });
fs.mkdirSync('public/octo', { recursive: true });
const save = (file, dataUrl) => fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
for (const n of POSES) {
  save(`public/octo/${n}.webp`, await p.evaluate((n) => window.renderPose(n, 560, 'image/webp'), n));
  save(`public/octo/${n}-s.webp`, await p.evaluate((n) => window.renderPose(n, 200, 'image/webp'), n));
}
// App icons: the octopus over its orange aura on an oatmeal tile.
const tile = async (size, inset) => {
  const img = await p.evaluate(() => window.renderPose('idle', 1024));
  return p.evaluate(async ({ img, size, inset }) => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#F5EFDF'; g.fillRect(0, 0, size, size);
    const gr = g.createRadialGradient(size / 2, size * 0.5, 0, size / 2, size * 0.5, size * 0.46);
    gr.addColorStop(0, 'rgba(255,196,120,0.9)'); gr.addColorStop(0.6, 'rgba(255,160,90,0.35)'); gr.addColorStop(1, 'rgba(255,150,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    const im = new Image(); im.src = img; await im.decode();
    const s = size - inset * 2;
    g.drawImage(im, inset, inset + size * 0.02, s, s);
    return c.toDataURL('image/png');
  }, { img, size, inset });
};
save('public/icon-512.png', await tile(512, 18));
save('public/icon-192.png', await tile(192, 7));
save('public/maskable-512.png', await tile(512, 80));
save('public/apple-touch-icon.png', await tile(180, 8));
await b.close();
console.log('octo renders + icons written');
