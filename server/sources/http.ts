/**
 * Polite HTTP for every collector:
 *  - identifies itself (User-Agent with contact page), hard timeouts
 *  - at most 2 concurrent requests per host, small spacing between requests to the same host
 *  - bounded retries with exponential backoff on 429 / 5xx (honours Retry-After), never on 4xx
 *  - conditional requests (ETag / Last-Modified) with an in-memory validator cache: 304 → cached body
 * Nothing here tries to look like a browser or to get around bot protection.
 */
export const UA = 'LumoJobAgent/0.3 (+https://github.com/celinlin/lumo; job-search assistant; respects robots.txt)';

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
      const r = await fetch(url, { method: o.method || 'GET', body: o.body, headers, redirect: 'follow', signal: AbortSignal.timeout(o.timeoutMs ?? 20000) });
      if (r.status === 304 && prev) return { body: prev.body, status: 200, finalUrl: url, notModified: true };
      if ((r.status === 429 || r.status >= 500) && attempt < retries) {
        const ra = Number(r.headers.get('retry-after'));
        const delay = Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 60000) : 1000 * 2 ** attempt + Math.random() * 400;
        await r.body?.cancel().catch(() => {});
        release(host);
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
      return { body, status: r.status, finalUrl: r.url || url, notModified: false };
    } finally {
      release(host);
    }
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
