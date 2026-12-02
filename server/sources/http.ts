/**
 * Polite HTTP for every collector:
 *  - identifies itself (User-Agent with contact page), hard timeouts
 *  - at most 2 concurrent requests per host, small spacing between requests to the same host
 *  - bounded retries with exponential backoff on 429 / 5xx (honours Retry-After), never on 4xx
 *  - conditional requests (ETag / Last-Modified) with an in-memory validator cache: 304 → cached body
 * Nothing here tries to look like a browser or to get around bot protection.
 */
import { assertPublicUrl } from '../security/protect';

export const UA = 'LumoJobAgent/0.3 (+https://github.com/celinlin/lumo; job-search assistant; respects robots.txt)';

/**
 * SSRF guard for every collector request, including each redirect hop: boards and watchlist URLs come from users,
 * so a career site (or its robots.txt sitemap, or a redirect) must never make us call a private address.
 * Verdicts are cached per hostname for 10 minutes. Tests can swap the guard (no DNS in unit tests).
 */
const hostVerdicts = new Map<string, { ok: boolean; at: number }>();
let hostGuard: (url: string) => Promise<void> = async (url) => {
  const h = new URL(url).hostname;
  const v = hostVerdicts.get(h);
  if (v && Date.now() - v.at < 600_000) {
    if (!v.ok) throw new Error('invalid_url');
    return;
  }
  try {
    await assertPublicUrl(url);
    hostVerdicts.set(h, { ok: true, at: Date.now() });
  } catch (e) {
    hostVerdicts.set(h, { ok: false, at: Date.now() });
    throw e;
  }
};
export function setHostGuard(fn: (url: string) => Promise<void>) {
  hostGuard = fn;
}
export const checkHost = (url: string) => hostGuard(url);
const MAX_REDIRECTS = 5;

const active = new Map<string, number>();
const lastHit = new Map<string, number>();
const queues = new Map<string, (() => void)[]>();
const MAX_PER_HOST = 2;
const SPACING_MS = 250;

async function acquire(host: string) {
  while ((active.get(host) || 0) >= MAX_PER_HOST) await new Promise<void>((r) => (queues.get(host) || queues.set(host, []).get(host)!).push(r));
  active.set(host, (active.get(host) || 0) + 1);
  const wait = (lastHit.get(host) || 0) + SPACING_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastHit.set(host, Date.now());
}
function release(host: string) {
  active.set(host, Math.max(0, (active.get(host) || 1) - 1));
  queues.get(host)?.shift()?.();
}

const validators = new Map<string, { etag?: string; lastModified?: string; body: string; status: number }>();

export class HttpError extends Error {
  constructor(public status: number, public url: string) {
    super(`HTTP ${status} for ${url}`);
  }
}

export interface FetchOpts { method?: string; body?: string; headers?: Record<string, string>; timeoutMs?: number; retries?: number; conditional?: boolean; accept?: string }

/** Fetch text politely. Throws HttpError on non-2xx (after retries for 429/5xx). */
export async function politeText(url: string, o: FetchOpts = {}): Promise<{ body: string; status: number; finalUrl: string; notModified: boolean }> {
  const host = new URL(url).host;
  const retries = o.retries ?? 2;
  const cacheKey = `${o.method || 'GET'} ${url} ${o.body || ''}`;
  for (let attempt = 0; ; attempt++) {
    await acquire(host);
    try {
      const headers: Record<string, string> = { 'user-agent': UA, accept: o.accept || 'application/json, application/xml;q=0.9, text/html;q=0.8', ...(o.headers || {}) };
      const prev = o.conditional !== false ? validators.get(cacheKey) : undefined;
      if (prev?.etag) headers['if-none-match'] = prev.etag;
      if (prev?.lastModified) headers['if-modified-since'] = prev.lastModified;
      const signal = AbortSignal.timeout(o.timeoutMs ?? 20000);
      // Follow redirects by hand so that every hop goes through the SSRF guard.
      let current = url;
      let r: Response;
      for (let hop = 0; ; hop++) {
        await hostGuard(current);
        r = await fetch(current, { method: hop ? 'GET' : o.method || 'GET', body: hop ? undefined : o.body, headers, redirect: 'manual', signal });
        const loc = r.status >= 300 && r.status < 400 && r.status !== 304 ? r.headers.get('location') : null;
        if (!loc) break;
        await r.body?.cancel().catch(() => {});
        if (hop >= MAX_REDIRECTS) throw new HttpError(310, url);
        current = new URL(loc, current).toString();
      }
      if (r.status === 304 && prev) return { body: prev.body, status: 200, finalUrl: current, notModified: true };
      if ((r.status === 429 || r.status >= 500) && attempt < retries) {
        const ra = Number(r.headers.get('retry-after'));
        const delay = Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 60000) : 1000 * 2 ** attempt + Math.random() * 400;
        await r.body?.cancel().catch(() => {});
        // The host slot stays held during the back-off (polite to a 429/5xx host); `finally` releases it once.
        await new Promise((res) => setTimeout(res, delay));
        continue;
      }
      if (!r.ok) {
        await r.body?.cancel().catch(() => {});
        throw new HttpError(r.status, url);
      }
      const body = await r.text();
      const etag = r.headers.get('etag') || undefined;
      const lastModified = r.headers.get('last-modified') || undefined;
      if (etag || lastModified) validators.set(cacheKey, { etag, lastModified, body, status: r.status });
      return { body, status: r.status, finalUrl: current, notModified: false };
    } finally {
      release(host);
    }
  }
}

/**
 * Liveness probe for one offer URL (expiry detection of single-URL imports): HEAD first, GET when the server
 * refuses HEAD. Polite (same per-host cap/spacing), SSRF-guarded on every hop, never retried aggressively.
 * Returns the final status, final URL and (for GET) the first 200 kB of the body.
 */
export async function probeUrl(url: string, timeoutMs = 12000): Promise<{ status: number; finalUrl: string; body: string; chain: string[] }> {
  const host = new URL(url).host;
  await acquire(host);
  try {
    const signal = AbortSignal.timeout(timeoutMs);
    const chain: string[] = [url];
    const go = async (method: 'HEAD' | 'GET') => {
      let current = url;
      for (let hop = 0; ; hop++) {
        await hostGuard(current);
        const r = await fetch(current, { method, headers: { 'user-agent': UA, accept: 'text/html,application/json;q=0.9' }, redirect: 'manual', signal });
        const loc = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
        if (!loc || hop >= MAX_REDIRECTS) return { r, current };
        await r.body?.cancel().catch(() => {});
        current = new URL(loc, current).toString();
        if (!chain.includes(current)) chain.push(current);
      }
    };
    let { r, current } = await go('HEAD');
    // Many career sites answer HEAD with 403/405/501, or only render "position filled" in the page: then GET.
    if (r.status === 405 || r.status === 501 || r.status === 403 || r.ok) {
      await r.body?.cancel().catch(() => {});
      ({ r, current } = await go('GET'));
    }
    const body = r.ok ? (await r.text()).slice(0, 200_000) : (await r.body?.cancel().catch(() => {}), '');
    return { status: r.status, finalUrl: current, body, chain };
  } finally {
    release(host);
  }
}

export async function politeJSON<T = any>(url: string, o: FetchOpts = {}): Promise<T> {
  const r = await politeText(url, { accept: 'application/json', ...o });
  return JSON.parse(r.body) as T;
}

/** Run async tasks with a global concurrency cap (per-host caps still apply inside politeText). */
export async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}
