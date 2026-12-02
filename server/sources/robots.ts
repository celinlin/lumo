/**
 * Minimal robots.txt support (RFC 9309): groups by user-agent, Allow/Disallow with `*` and `$`,
 * longest-match wins, Allow wins ties. Cached per origin for 6 hours.
 * Unreachable robots.txt: 4xx → everything allowed (per RFC); 5xx / 429 / network error → nothing allowed.
 */
import { UA, politeText, HttpError } from './http';

export interface RobotsRules { groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[]; sitemaps: string[]; crawlDelay?: number }

export function parseRobots(txt: string): RobotsRules {
  const groups: RobotsRules['groups'] = [];
  const sitemaps: string[] = [];
  let cur: RobotsRules['groups'][number] | null = null;
  let lastWasAgent = false;
  let crawlDelay: number | undefined;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === 'sitemap') { sitemaps.push(val); continue; }
    if (!cur) continue;
    if (key === 'allow' || key === 'disallow') {
      if (key === 'disallow' && val === '') continue; // empty Disallow = allow all
      cur.rules.push({ allow: key === 'allow', path: val });
    }
    if (key === 'crawl-delay' && Number(val) > 0) crawlDelay = Number(val);
  }
  return { groups, sitemaps, crawlDelay };
}

function pathMatches(pattern: string, path: string) {
  const anchored = pattern.endsWith('$');
  const p = anchored ? pattern.slice(0, -1) : pattern;
  const re = new RegExp('^' + p.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (anchored ? '$' : ''));
  return re.test(path);
}

/** Is `path` allowed for our agent token ("lumojobagent"), falling back to the `*` group. */
export function isAllowed(rules: RobotsRules, path: string, agentToken = 'lumojobagent') {
  const specific = rules.groups.filter((g) => g.agents.some((a) => a !== '*' && agentToken.startsWith(a)));
  const groups = specific.length ? specific : rules.groups.filter((g) => g.agents.includes('*'));
  let best: { allow: boolean; len: number } | null = null;
  for (const g of groups)
    for (const r of g.rules)
      if (pathMatches(r.path, path)) {
        const len = r.path.replace(/[*$]/g, '').length;
        if (!best || len > best.len || (len === best.len && r.allow)) best = { allow: r.allow, len };
      }
  return best ? best.allow : true;
}

const cache = new Map<string, { at: number; rules: RobotsRules | 'all' | 'none' }>();
const TTL = 6 * 3600_000;

export async function robotsFor(origin: string): Promise<RobotsRules | 'all' | 'none'> {
  const c = cache.get(origin);
  if (c && Date.now() - c.at < TTL) return c.rules;
  let rules: RobotsRules | 'all' | 'none';
  try {
    const r = await politeText(`${origin}/robots.txt`, { accept: 'text/plain', retries: 0, timeoutMs: 10000, conditional: false });
    rules = parseRobots(r.body);
  } catch (e) {
    rules = e instanceof HttpError && e.status >= 400 && e.status < 500 && e.status !== 429 ? 'all' : 'none';
  }
  cache.set(origin, { at: Date.now(), rules });
  return rules;
}

export async function allowedByRobots(url: string): Promise<boolean> {
  const u = new URL(url);
  const r = await robotsFor(u.origin);
  if (r === 'all') return true;
  if (r === 'none') return false;
  return isAllowed(r, u.pathname + u.search);
}

export { UA };
