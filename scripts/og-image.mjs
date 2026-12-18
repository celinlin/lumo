#!/usr/bin/env node
/**
 * Social preview image (Open Graph / Twitter): public/og.png, 1200×630, under ~300 kB.
 * Brand style: cream ground #F5F4EE, ink #141414, the felt octopus (public/octo/idle.webp, soft shadow kept),
 * the wordmark from src/components/brand/logoPaths.ts (vector, vermillon point) and the hero line in Inter
 * (the @fontsource-variable/inter files the app ships).
 *
 * Rendering: headless Chrome or Chromium screenshots an HTML page built here, then ImageMagick (`magick`) strips and
 * recompresses it. Usage: node scripts/og-image.mjs   (CHROME=/path/to/chrome to choose the browser)
 * Regenerate after a change of logo, octopus or hero line, and bump nothing else: the URL stays /og.png.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const out = path.join(root, 'public', 'og.png');
const W = 1200, H = 630;

const logo = fs.readFileSync(path.join(root, 'src/components/brand/logoPaths.ts'), 'utf8');
const pick = (name) => (logo.match(new RegExp(`export const ${name} = '([^']+)'`)) || [])[1];
const [viewBox, word, point] = [pick('LOGO_VIEWBOX'), pick('LOGO_WORD'), pick('LOGO_POINT')];
if (!viewBox || !word || !point) throw new Error('logoPaths.ts: LOGO_VIEWBOX, LOGO_WORD or LOGO_POINT not found');

const font = pathToFileURL(path.join(root, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')).href;
const octo = pathToFileURL(path.join(root, 'public/octo/idle.webp')).href;
const [vx, vy, vw, vh] = viewBox.split(/\s+/).map(Number);
const logoH = 74;

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
@font-face { font-family: Inter; src: url('${font}') format('woff2'); font-weight: 100 900; }
* { margin: 0; box-sizing: border-box; }
html, body { width: ${W}px; height: ${H}px; background: #F5F4EE; color: #141414; font-family: Inter, sans-serif; overflow: hidden; }
.wrap { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr 340px; align-items: center; gap: 24px; padding: 0 56px 0 80px; }
h1 { font-size: 54px; line-height: 1.04; font-weight: 600; letter-spacing: -0.035em; margin-top: 44px; }
h1 span { display: block; white-space: nowrap; }
.foot { margin-top: 36px; font-size: 24px; white-space: nowrap; font-weight: 500; color: #4a4a46; letter-spacing: -0.01em; }
img.octo { width: 340px; height: 340px; object-fit: contain; margin-top: 40px; }
</style></head><body><div class="wrap"><div>
<svg viewBox="${viewBox}" height="${logoH}" width="${Math.round((vw / vh) * logoH)}" role="img" aria-label="Lumo"><path d="${word}" fill="#141414"/><path d="${point}" fill="#F34225"/></svg>
<h1><span>Tu choisis les offres.</span><span>Lumo remplit les formulaires.</span></h1>
<p class="foot">Emploi, stage et alternance. Rien ne part sans ton accord.</p>
</div><img class="octo" src="${octo}" alt=""></div></body></html>`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-og-'));
const page = path.join(dir, 'og.html');
const shot = path.join(dir, 'og-raw.png');
fs.writeFileSync(page, html);

const candidates = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);
const chrome = candidates.find((p) => fs.existsSync(p));
if (!chrome) throw new Error('No Chrome or Chromium found: set CHROME=/path/to/chrome');

execFileSync(chrome, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1',
  `--window-size=${W},${H}`, '--virtual-time-budget=3000', `--screenshot=${shot}`, pathToFileURL(page).href,
], { stdio: 'ignore' });

// Truecolour (a 256-colour palette bands the octopus's soft shadow), no metadata, maximum zlib compression.
execFileSync('magick', [shot, '-crop', `${W}x${H}+0+0`, '+repage', '-strip', '-alpha', 'off', '-define', 'png:compression-level=9', `PNG24:${out}`]);
fs.rmSync(dir, { recursive: true, force: true });
const kb = Math.round(fs.statSync(out).size / 1024);
console.log(`public/og.png ${W}x${H}, ${kb} kB`);
if (kb > 300) process.exitCode = 1;
