import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { politeText, checkHost, UA } from './http';
import { allowedByRobots } from './robots';
import { decodeEntities } from '../security/untrusted';
import { env } from '../env';

/**
 * Official logo of a company, by its domain. Candidates, best first:
 *  1. logo.dev when LOGO_DEV_TOKEN is set (clean square brand logos);
 *  2. the company's own website: apple-touch-icon, then the largest <link rel=icon> (an SVG icon counts as large);
 *  3. Google's public favicon service at 256 px (it answers 404 for a domain it does not know, never a default globe);
 *  4. the small icons of the website, then /favicon.ico.
 * Each candidate is downloaded (SSRF-guarded on every hop, 512 kB cap) and kept only if it really is an image of at
 * least 64 px (or an SVG); when none is, the largest of at least 32 px. The chosen one is stored under DATA_DIR/files/logos and served by /logos/:file,
 * so visitors' browsers never call a third party. Nothing found → null, and the UI shows a monogram: never a guess.
 */

export const LOGO_DIR = path.join(env.filesDir, 'logos');
const MIN_PX = 64;
/** Last resort when a company publishes nothing of 64 px: its best icon of at least 32 px (a monogram below that). */
const FALLBACK_PX = 32;
const MAX_BYTES = 512 * 1024;
const MAX_REDIRECTS = 5;

export type ImageType = 'png' | 'jpg' | 'gif' | 'webp' | 'ico' | 'svg';
export const IMAGE_MIME: Record<ImageType, string> = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', svg: 'image/svg+xml' };

export function cleanDomain(domain: string) {
  return domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/^www\./, '');
}

/** Type and width of an image from its bytes (largest entry for an ICO). SVG has no pixel size: width = Infinity. */
export function imageInfo(buf: Uint8Array): { type: ImageType; width: number } | null {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) return { type: 'png', width: b.readUInt32BE(16) };
  if (b.length >= 10 && b.toString('ascii', 0, 3) === 'GIF') return { type: 'gif', width: b.readUInt16LE(6) };
  if (b.length >= 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = b.toString('ascii', 12, 16);
    if (chunk === 'VP8X') return { type: 'webp', width: 1 + b.readUIntLE(24, 3) };
    if (chunk === 'VP8L') return { type: 'webp', width: 1 + (b.readUInt16LE(21) & 0x3fff) };
    if (chunk === 'VP8 ') return { type: 'webp', width: b.readUInt16LE(26) & 0x3fff };
    return null;
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { type: 'jpg', width: b.readUInt16BE(i + 7) };
      i += 2 + len;
    }
    return null;
  }
  if (b.length >= 6 && b.readUInt16LE(0) === 0 && b.readUInt16LE(2) === 1) {
    const n = b.readUInt16LE(4);
    if (!n || b.length < 6 + 16 * n) return null;
    let width = 0;
    for (let k = 0; k < n; k++) width = Math.max(width, b[6 + 16 * k] || 256);
    return { type: 'ico', width };
  }
  const head = b.toString('utf8', 0, Math.min(b.length, 1024)).replace(/^﻿/, '').trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return { type: 'svg', width: Infinity };
  return null;
}

/** An SVG logo must be a plain drawing: no script, event handler, javascript: link, embedded document or external reference. */
export function unsafeSvg(svg: string) {
  return /<script|<foreignObject|<iframe|<embed|<object|\bon[a-z]+\s*=|javascript:|data:text\/html|<use[^>]+href=["'](?!#)/i.test(svg);
}

/** Ordered candidate URLs for a domain (see the header comment). */
export async function logoCandidates(domain: string): Promise<string[]> {
  const clean = cleanDomain(domain);
  if (!clean) return [];
  const out: string[] = [];
  if (process.env.LOGO_DEV_TOKEN) out.push(`https://img.logo.dev/${encodeURIComponent(clean)}?token=${encodeURIComponent(process.env.LOGO_DEV_TOKEN)}&size=256&format=png&retina=true`);
  const google = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(clean)}&sz=256`;
  const small: string[] = [];
  const origin = `https://${domain.trim().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '')}`;
  try {
    if (await allowedByRobots(`${origin}/`)) {
      const { body, finalUrl } = await politeText(`${origin}/`, { accept: 'text/html', retries: 0, timeoutMs: 10000 });
      const links = [...body.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
      const icons = links
        .map((l) => {
          const rel = (l.match(/rel=["']([^"']+)["']/i)?.[1] || '').toLowerCase();
          const href = l.match(/href=["']([^"']+)["']/i)?.[1];
          const svg = /type=["']image\/svg/i.test(l) || /\.svg(\?|$)/i.test(href || '');
          const size = svg ? 512 : Number(l.match(/sizes=["'](\d+)x\d+["']/i)?.[1] || 0);
          return { rel, href, size, apple: /apple-touch-icon/.test(rel) };
        })
        .filter((x) => x.href && (x.apple || /(^|\s)icon(\s|$)/.test(x.rel)));
      const abs = (h: string) => {
        try {
          return new URL(decodeEntities(h), finalUrl).toString();
        } catch {
          return null;
        }
      };
      const large = icons.filter((x) => x.size >= 120 || (x.apple && !x.size)).sort((a, b) => Number(b.apple) - Number(a.apple) || b.size - a.size);
      for (const x of large) { const u = abs(x.href!); if (u) out.push(u); }
      for (const x of icons.filter((i) => !large.includes(i)).sort((a, b) => b.size - a.size)) { const u = abs(x.href!); if (u) small.push(u); }
      small.push(`${new URL(finalUrl).origin}/favicon.ico`);
    }
  } catch {
    /* the website could not be read: Google's service may still know the domain */
  }
  out.push(google, ...small);
  return [...new Set(out)];
}

/** Download one image: public hosts only (checked on every redirect), 10 s, 512 kB cap. */
export async function downloadImage(url: string, minPx = MIN_PX): Promise<{ buf: Uint8Array; type: ImageType; width: number } | null> {
  try {
    const signal = AbortSignal.timeout(10000);
    let current = url;
    let r: Response;
    for (let hop = 0; ; hop++) {
      await checkHost(current);
      r = await fetch(current, { headers: { 'user-agent': UA, accept: 'image/*' }, redirect: 'manual', signal });
      const loc = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
      if (!loc) break;
      await r.body?.cancel().catch(() => {});
      if (hop >= MAX_REDIRECTS) return null;
      current = new URL(loc, current).toString();
    }
    if (!r.ok || !r.body) {
      await r.body?.cancel().catch(() => {});
      return null;
    }
    if (Number(r.headers.get('content-length') || 0) > MAX_BYTES) {
      await r.body.cancel().catch(() => {});
      return null;
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of r.body as any as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > MAX_BYTES) return null;
      chunks.push(chunk);
    }
    const buf = new Uint8Array(Buffer.concat(chunks));
    const info = imageInfo(buf);
    if (!info || info.width < minPx) return null;
    if (info.type === 'svg' && unsafeSvg(Buffer.from(buf).toString('utf8'))) return null;
    return { buf, ...info };
  } catch {
    return null;
  }
}

/** Find, download and store the logo of a company. Returns the local URL (/logos/<id>.<ext>?v=<hash>) or null. */
export async function storeLogo(companyId: string, domain: string): Promise<string | null> {
  if (!/^[\w-]+$/.test(companyId)) return null;
  let best: { buf: Uint8Array; type: ImageType; width: number } | null = null;
  for (const url of await logoCandidates(domain)) {
    const img = await downloadImage(url, FALLBACK_PX);
    if (!img) continue;
    if (!best || img.width > best.width) best = img;
    if (img.width >= MIN_PX) break;
  }
  if (best) {
    fs.mkdirSync(LOGO_DIR, { recursive: true });
    for (const f of fs.readdirSync(LOGO_DIR)) if (f.startsWith(`${companyId}.`)) fs.rmSync(path.join(LOGO_DIR, f), { force: true });
    const file = `${companyId}.${best.type}`;
    fs.writeFileSync(path.join(LOGO_DIR, file), best.buf);
    return `/logos/${file}?v=${crypto.createHash('sha1').update(best.buf).digest('hex').slice(0, 8)}`;
  }
  return null;
}
