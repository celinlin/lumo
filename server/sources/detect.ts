import { politeText } from './http';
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

/** Full detection with network: URL → page HTML → JSON-LD. Robots-compliant. */
export async function detectAts(raw: string): Promise<Detected | null> {
  const direct = detectFromUrl(raw);
  if (direct) return direct;
  const url = raw.startsWith('http') ? raw : `https://${raw}`;
  if (!(await allowedByRobots(url))) return null;
  const { body, finalUrl } = await politeText(url, { accept: 'text/html', retries: 1 });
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
  return null;
}
