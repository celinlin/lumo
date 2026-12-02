import { assertPublicUrl } from '../security/protect';
import { detectAts, detectFromUrl, type Detected } from './detect';
import { boardConnectors } from './connectors';

/**
 * Watchlist input → a public board we may read. Accepts a careers URL, a bare domain or a company name.
 *  - Platforms that forbid automated collection (LinkedIn, Indeed, WTTJ, JobTeaser, Apec) are refused explicitly:
 *    we never scrape or work around them.
 *  - Any URL goes through the SSRF guard (public host resolving to public IPs only) before the first request, and
 *    every collector request re-checks each redirect hop (sources/http.ts).
 */
export const GATED_HOSTS: [RegExp, string][] = [
  [/(^|\.)linkedin\.com$/i, 'linkedin'],
  [/(^|\.)indeed\.[a-z.]+$/i, 'indeed'],
  [/(^|\.)welcometothejungle\.(com|co)$/i, 'wttj'],
  [/(^|\.)jobteaser\.com$/i, 'jobteaser'],
  [/(^|\.)apec\.fr$/i, 'apec'],
];

export class WatchError extends Error {
  constructor(public code: 'invalid_url' | 'gated_source' | 'not_detected' | 'connector_unavailable' | 'unreachable', public detail?: string) {
    super(code);
  }
}

export interface ResolvedWatch extends Detected { input: string; host: string | null; domain: string | null }

const ATS_HOST = /greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com|teamtailor\.com|recruitee\.com|personio\.(de|com)|myworkdayjobs\.com/;

export function looksLikeUrl(input: string) {
  const s = input.trim();
  return /^https?:\/\//i.test(s) || (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s) && !/\s/.test(s));
}

export async function resolveWatch(input: string): Promise<ResolvedWatch> {
  const raw = input.trim();
  if (!raw || raw.length > 500) throw new WatchError('invalid_url');
  let host: string | null = null;
  if (looksLikeUrl(raw)) {
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      throw new WatchError('invalid_url');
    }
    host = u.hostname.toLowerCase();
    const gated = GATED_HOSTS.find(([re]) => re.test(host!));
    if (gated) throw new WatchError('gated_source', gated[1]);
    try {
      await assertPublicUrl(url);
    } catch {
      throw new WatchError('invalid_url');
    }
  } else if (!/^[\p{L}\p{N}][\p{L}\p{N} .&'’-]{1,80}$/u.test(raw)) throw new WatchError('invalid_url');

  let det: Detected | null;
  try {
    det = detectFromUrl(raw) || (await detectAts(raw));
  } catch (e: any) {
    if (String(e?.message) === 'invalid_url') throw new WatchError('invalid_url');
    throw new WatchError('unreachable', String(e?.message || e).slice(0, 160));
  }
  if (!det) throw new WatchError('not_detected');
  const conn = boardConnectors[det.ats];
  if (!conn?.fetchBoard || conn.status !== 'active') throw new WatchError('connector_unavailable', det.ats);
  const domain = host && !ATS_HOST.test(host) ? host.replace(/^(www|careers?|jobs|emplois?|recrutement|join)\./, '') : null;
  return { ...det, input: raw, host, domain };
}
