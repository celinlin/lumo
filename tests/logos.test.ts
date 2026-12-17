import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-logos-'));
process.env.DATA_DIR = dir;
process.env.DB_PATH = path.join(dir, 'l.db');
process.env.DEMO_MODE = 'false';
process.env.WORKER_INLINE = 'false';
delete process.env.LOGO_DEV_TOKEN;

let logos: typeof import('../server/sources/logos');
beforeAll(async () => {
  const http = await import('../server/sources/http');
  http.setHostGuard(async () => {}); // no DNS in unit tests
  logos = await import('../server/sources/logos');
});
afterEach(() => vi.unstubAllGlobals());

/** A PNG header (signature + IHDR) of the given width: enough for imageInfo. */
function png(width: number) {
  const b = Buffer.alloc(33);
  b.writeUInt32BE(0x89504e47, 0);
  b.writeUInt32BE(0x0d0a1a0a, 4);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(width, 20);
  return b;
}
function ico(widths: number[]) {
  const b = Buffer.alloc(6 + 16 * widths.length);
  b.writeUInt16LE(0, 0);
  b.writeUInt16LE(1, 2);
  b.writeUInt16LE(widths.length, 4);
  widths.forEach((w, k) => (b[6 + 16 * k] = w >= 256 ? 0 : w));
  return b;
}

describe('imageInfo', () => {
  it('reads the width of PNG, ICO (largest entry, 0 = 256) and recognises SVG', () => {
    expect(logos.imageInfo(png(180))).toEqual({ type: 'png', width: 180 });
    expect(logos.imageInfo(ico([16, 32, 48]))).toEqual({ type: 'ico', width: 48 });
    expect(logos.imageInfo(ico([16, 256]))).toEqual({ type: 'ico', width: 256 });
    expect(logos.imageInfo(Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>'))?.type).toBe('svg');
  });
  it('flags SVGs that could run code', () => {
    expect(logos.unsafeSvg('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h10v10z"/></svg>')).toBe(false);
    expect(logos.unsafeSvg('<svg><script>alert(1)</script></svg>')).toBe(true);
    expect(logos.unsafeSvg('<svg onload="alert(1)"></svg>')).toBe(true);
    expect(logos.unsafeSvg('<svg><a href="javascript:alert(1)"><path/></a></svg>')).toBe(true);
    expect(logos.unsafeSvg('<svg><use href="https://evil.example/x.svg#a"/></svg>')).toBe(true);
    expect(logos.unsafeSvg('<svg><use href="#shape"/></svg>')).toBe(false);
  });
  it('refuses HTML and unknown bytes', () => {
    expect(logos.imageInfo(Buffer.from('<!doctype html><html></html>'))).toBeNull();
    expect(logos.imageInfo(Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]))).toBeNull();
  });
});

describe('logo lookup', () => {
  const site = `<html><head>
    <link rel="icon" href="/favicon-32.png" sizes="32x32">
    <link rel="apple-touch-icon" href="/apple.png">
    <link rel="icon" type="image/png" sizes="192x192" href="https://cdn.example.com/icon-192.png">
  </head></html>`;
  const serve = (routes: Record<string, () => Response>) =>
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/robots.txt')) return new Response('', { status: 404 });
      const k = Object.keys(routes).filter((r) => u.startsWith(r)).sort((a, b) => b.length - a.length)[0]; // longest prefix wins
      if (k) return routes[k]();
      return new Response('nope', { status: 404 });
    }));

  it('orders candidates: apple-touch-icon and large icons, then Google, then small icons and /favicon.ico', async () => {
    serve({ 'https://acme.fr/': () => new Response(site, { status: 200, headers: { 'content-type': 'text/html' } }) });
    const c = await logos.logoCandidates('acme.fr');
    expect(c).toEqual([
      'https://acme.fr/apple.png',
      'https://cdn.example.com/icon-192.png',
      'https://www.google.com/s2/favicons?domain=acme.fr&sz=256',
      'https://acme.fr/favicon-32.png',
      'https://acme.fr/favicon.ico',
    ]);
  });

  it('falls back to Google when the site cannot be read, prefers 64 px, keeps 32 px as a last resort', async () => {
    serve({
      'https://blocked.io/': () => new Response('denied', { status: 403 }),
      'https://www.google.com/s2/favicons': () => new Response(png(256), { status: 200, headers: { 'content-type': 'image/png' } }),
    });
    const url = await logos.storeLogo('co_test', 'blocked.io');
    expect(url).toMatch(/^\/logos\/co_test\.png\?v=[0-9a-f]{8}$/);
    expect(fs.existsSync(path.join(logos.LOGO_DIR, 'co_test.png'))).toBe(true);

    serve({ 'https://tiny.io/': () => new Response('<link rel="icon" href="/i.png">', { status: 200 }), 'https://tiny.io/i.png': () => new Response(png(16), { status: 200 }) });
    expect(await logos.storeLogo('co_tiny', 'tiny.io')).toBeNull();

    // Nothing of 64 px: the largest icon of at least 32 px is kept.
    serve({ 'https://small.io/': () => new Response('<link rel="icon" href="/a.png"><link rel="icon" href="/b.png">', { status: 200 }), 'https://small.io/a.png': () => new Response(png(32), { status: 200 }), 'https://small.io/b.png': () => new Response(png(48), { status: 200 }) });
    expect(await logos.storeLogo('co_small', 'small.io')).toMatch(/^\/logos\/co_small\.png/);
    expect(logos.imageInfo(fs.readFileSync(path.join(logos.LOGO_DIR, 'co_small.png')))?.width).toBe(48);
  });
});
