// node scripts/octo3d/closeup.mjs pose out.png [size] — one large render on oatmeal (review finishes)
import { build } from 'esbuild';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [pose = 'idle', out = '/tmp/claude-0/close.png', size = '900'] = process.argv.slice(2);
const r = await build({ entryPoints: ['scripts/octo3d/entry.ts'], bundle: true, write: false, format: 'iife' });
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +size, height: +size } });
p.on('pageerror', (e) => console.error(e.message));
await p.setContent('<body style="margin:0;background:#F5EFDF"></body>');
await p.addScriptTag({ content: r.outputFiles[0].text });
await p.evaluate(([n, s]) => { const i = new Image(); i.src = window.renderPose(n, s); i.style.display = 'block'; document.body.appendChild(i); }, [pose, +size]);
await p.waitForTimeout(300);
await p.screenshot({ path: out });
await b.close();
