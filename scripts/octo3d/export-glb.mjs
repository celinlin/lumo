// node scripts/octo3d/export-glb.mjs <outDir> [poses] — one GLB per pose from the shared three.js rig
import { build } from 'esbuild';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const out = process.argv[2];
const poses = (process.argv[3] || 'idle,wave,explore,analyze,prepare,write,wait,send,response,celebrate,blocked,rest').split(',');
fs.mkdirSync(out, { recursive: true });
const r = await build({ entryPoints: ['scripts/octo3d/export-entry.ts'], bundle: true, write: false, format: 'iife' });
const b = await pw.chromium.launch();
const p = await b.newPage();
p.on('pageerror', (e) => { console.error(e.message); process.exit(1); });
await p.setContent('<html><body></body></html>');
await p.addScriptTag({ content: r.outputFiles[0].text });
for (const n of poses) fs.writeFileSync(`${out}/${n}.glb`, Buffer.from(await p.evaluate((n) => window.exportPose(n), n), 'base64'));
await b.close();
console.log('exported', poses.length);
