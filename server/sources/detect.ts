import { politeText, politeJSON } from './http';
import { allowedByRobots } from './robots';
import { extractJobPostings } from './jsonld';

/**
 * ATS auto-detection: from a careers URL (or a bare domain), find which public source can read it.
 * 1. URL patterns of known ATS hosts · 2. markers in the careers page HTML (embeds, links, scripts)
 * 3. schema.org JobPosting on the page → generic career-site connector.
 */
export interface Detected { ats: string; token: string; evidence: string }

export function detectFromUrl(raw: string): Detected | null {
  let u: URL;
  try {
    u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const h = u.hostname.toLowerCase();
  const seg = u.pathname.split('/').filter(Boolean);
  if (/(^|\.)greenhouse\.io$/.test(h)) {
    const t = h.startsWith('boards-api.') ? seg[2] : u.searchParams.get('for') || seg[0];
    if (t && t !== 'embed') return { ats: 'greenhouse', token: t, evidence: 'url' };
  }
  if (h === 'jobs.lever.co' || h === 'jobs.eu.lever.co') return seg[0] ? { ats: 'lever', token: seg[0], evidence: 'url' } : null;
  if (h === 'api.lever.co' && seg[2]) return { ats: 'lever', token: seg[2], evidence: 'url' };
  if (h === 'jobs.ashbyhq.com' && seg[0]) return { ats: 'ashby', token: seg[0], evidence: 'url' };
  if ((h === 'jobs.smartrecruiters.com' || h === 'careers.smartrecruiters.com') && seg[0]) return { ats: 'smartrecruiters', token: seg[0], evidence: 'url' };
  if (h.endsWith('.teamtailor.com') && !h.startsWith('app.')) return { ats: 'teamtailor', token: h.replace('.teamtailor.com', ''), evidence: 'url' };
  if (h.endsWith('.recruitee.com')) return { ats: 'recruitee', token: h.replace('.recruitee.com', ''), evidence: 'url' };
  if (/\.jobs\.personio\.(de|com)$/.test(h)) return { ats: 'personio', token: h, evidence: 'url' };
  const wd = h.match(/^([\w-]+)\.(wd\d+)\.myworkdayjobs\.com$/);
  if (wd) {
    const site = seg.find((s) => !/^[a-z]{2}-[A-Z]{2}$/.test(s));
    const kw = u.searchParams.get('q');
    if (site) return { ats: 'workday', token: `${wd[1]}.${wd[2]}/${site}${kw ? `?q=${encodeURIComponent(kw)}` : ''}`, evidence: 'url' };
  }
  return null;
}

export function detectFromHtml(html: string, pageUrl?: string): Detected | null {
  const m = (re: RegExp) => html.match(re);
  let x;
  // Teamtailor career sites on the employer's own domain: assets come from teamtailor-cdn; the feed is <host>/jobs.rss.
  if (pageUrl && /teamtailor-cdn\.com/.test(html)) return { ats: 'teamtailor', token: new URL(pageUrl).host, evidence: 'html' };
  if ((x = m(/boards(?:-api)?\.greenhouse\.io\/(?:embed\/job_board(?:\/js)?\?for=|v1\/boards\/)?([\w-]+)/i)) && x[1] !== 'embed') return { ats: 'greenhouse', token: x[1], evidence: 'html' };
  if ((x = m(/jobs\.(?:eu\.)?lever\.co\/([\w-]+)/i))) return { ats: 'lever', token: x[1], evidence: 'html' };
  if ((x = m(/jobs\.ashbyhq\.com\/([\w.-]+)/i))) return { ats: 'ashby', token: x[1], evidence: 'html' };
  if ((x = m(/(?:jobs|careers)\.smartrecruiters\.com\/([\w-]+)/i))) return { ats: 'smartrecruiters', token: x[1], evidence: 'html' };
  if ((x = m(/\b(?!www\.|app\.|assets|images|career\.)([\w-]+)\.teamtailor\.com/i))) return { ats: 'teamtailor', token: x[1], evidence: 'html' };
  if ((x = m(/([\w-]+)\.recruitee\.com/i)) && x[1] !== 'app') return { ats: 'recruitee', token: x[1], evidence: 'html' };
  if ((x = m(/([\w-]+\.jobs\.personio\.(?:de|com))/i))) return { ats: 'personio', token: x[1], evidence: 'html' };
  if ((x = m(/([\w-]+)\.(wd\d+)\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?([\w-]+)/i))) return { ats: 'workday', token: `${x[1]}.${x[2]}/${x[3]}`, evidence: 'html' };
  return null;
}

/**
 * Candidate board slugs for a company, from its domain or name: "careers.datadoghq.com" → datadoghq, datadog;
 * "Back Market" → backmarket, back-market. Used only to query official public ATS APIs.
 */
export function slugCandidates(input: string): string[] {
  const out: string[] = [];
  const add = (x: string) => {
    const v = x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '');
    if (v.length >= 2 && v.length <= 40 && !out.includes(v)) out.push(v);
  };
  let host = '';
  try {
    if (/[./]/.test(input) && !/\s/.test(input.trim())) host = new URL(input.startsWith('http') ? input : `https://${input}`).hostname;
  } catch {}
  if (host) {
    const labels = host.replace(/^(www|careers?|jobs|emplois?|recrutement|join|work|talent)\./, '').split('.');
    const core = labels.length > 1 ? labels[labels.length - 2] : labels[0];
    add(core);
    add(core.replace(/(hq|app|group|groupe|careers|jobs)$/, ''));
    add(core.replace(/-/g, ''));
  } else {
    const words = input.trim().split(/\s+/).slice(0, 4);
    add(words.join(''));
    add(words.join('-'));
    add(words[0]);
  }
  return out.slice(0, 3);
}

/**
 * Ask the official public board APIs whether a slug exists and lists at least one offer. Many career pages render
 * their ATS board client-side (nothing to read in the HTML), so this is how "datadoghq.com" resolves to
 * Greenhouse « datadog ». Only documented read endpoints are called; a slug is accepted only with ≥ 1 live offer.
 */
export async function probeSlugs(input: string): Promise<Detected | null> {
  const enc = encodeURIComponent;
  const opts = { retries: 0, timeoutMs: 8000 };
  // Each probe returns the board's own words (board name, titles, descriptions — never its URLs) or null when empty.
  const probes: { ats: string; read: (s: string) => Promise<string | null> }[] = [
    { ats: 'greenhouse', read: async (s) => {
      const jobs = (await politeJSON(`https://boards-api.greenhouse.io/v1/boards/${enc(s)}/jobs?content=true`, opts)).jobs || [];
      if (!jobs.length) return null;
      const board = await politeJSON(`https://boards-api.greenhouse.io/v1/boards/${enc(s)}`, opts).catch(() => null);
      return [board?.name, ...jobs.slice(0, 5).flatMap((j: any) => [j.company_name, j.title, String(j.content || '').slice(0, 3000)])].join(' ');
    } },
    { ats: 'lever', read: async (s) => {
      const list = (await politeJSON(`https://api.lever.co/v0/postings/${enc(s)}?mode=json&limit=5`, opts)) || [];
      return list.length ? list.map((j: any) => `${j.text} ${j.descriptionPlain || ''} ${j.additionalPlain || ''}`).join(' ') : null;
    } },
    { ats: 'ashby', read: async (s) => {
      const jobs = (await politeJSON(`https://api.ashbyhq.com/posting-api/job-board/${enc(s)}`, opts)).jobs || [];
      return jobs.length ? jobs.slice(0, 5).map((j: any) => `${j.title} ${String(j.descriptionPlain || '').slice(0, 3000)}`).join(' ') : null;
    } },
    { ats: 'smartrecruiters', read: async (s) => {
      const r = await politeJSON(`https://api.smartrecruiters.com/v1/companies/${enc(s)}/postings?limit=5`, opts);
      return (r.content || []).length ? (r.content || []).map((p: any) => `${p.company?.name || ''} ${p.name}`).join(' ') : null;
    } },
    { ats: 'recruitee', read: async (s) => {
      const offers = (await politeJSON(`https://${enc(s)}.recruitee.com/api/offers/`, opts)).offers || [];
      return offers.length ? offers.slice(0, 5).map((o: any) => `${o.company_name || ''} ${o.title} ${String(o.description || '').slice(0, 2000)}`).join(' ') : null;
    } },
    { ats: 'teamtailor', read: async (s) => {
      const body = (await politeText(`https://${enc(s)}.teamtailor.com/jobs.rss`, { ...opts, accept: 'application/rss+xml' })).body;
      return /<item>/.test(body) ? body.replace(/<link>[^<]*<\/link>|<guid>[^<]*<\/guid>/g, ' ').slice(0, 20000) : null;
    } },
  ];
  const compact = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  for (const slug of slugCandidates(input)) {
    const needle = compact(slug);
    for (const p of probes) {
      try {
        const words = await p.read(slug);
        // The board must name the company itself: a slug alone is not proof ("example" on Greenhouse is a demo company).
        if (words && needle.length >= 3 && compact(words).includes(needle)) return { ats: p.ats, token: slug, evidence: 'slug-probe' };
      } catch {}
    }
  }
  return null;
}

/**
 * Full detection with network: URL → page HTML → JSON-LD → conventional careers paths → official-API slug probe.
 * Robots-compliant; every request goes through the SSRF guard of http.ts. A bare company name ("Doctolib") only
 * runs the slug probe.
 */
export async function detectAts(raw: string): Promise<Detected | null> {
  const direct = detectFromUrl(raw);
  if (direct) return direct;
  if (/\s/.test(raw.trim()) || !/\./.test(raw)) return probeSlugs(raw);
  const url = raw.startsWith('http') ? raw : `https://${raw}`;
  if (!(await allowedByRobots(url))) return probeSlugs(url);
  let body = '';
  let finalUrl = url;
  try {
    ({ body, finalUrl } = await politeText(url, { accept: 'text/html', retries: 1 }));
  } catch (e) {
    const viaApi = await probeSlugs(url);
    if (viaApi) return viaApi;
    throw e;
  }
  const fromFinal = detectFromUrl(finalUrl);
  if (fromFinal) return fromFinal;
  const fromHtml = detectFromHtml(body, finalUrl);
  if (fromHtml) return fromHtml;
  if (extractJobPostings(body).length) return { ats: 'careersite', token: finalUrl, evidence: 'json-ld' };
  // Try a few conventional careers paths on the same host.
  const origin = new URL(finalUrl).origin;
  for (const p of ['/careers', '/jobs', '/carrieres', '/recrutement', '/en/careers']) {
    try {
      if (!(await allowedByRobots(origin + p))) continue;
      const r = await politeText(origin + p, { accept: 'text/html', retries: 0, timeoutMs: 10000 });
      const d = detectFromUrl(r.finalUrl) || detectFromHtml(r.body, r.finalUrl);
      if (d) return d;
      if (extractJobPostings(r.body).length) return { ats: 'careersite', token: r.finalUrl, evidence: 'json-ld' };
    } catch {}
  }
  return probeSlugs(finalUrl);
}
