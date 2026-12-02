import type { RawPosting } from './types';
import { getText, greenhouse, lever, ashby } from './connectors';
import { stripHtml, decodeEntities } from '../security/untrusted';
import { contractOf, remoteOf } from '../engines/ontology';
import { ai } from '../ai/provider';
import { wrapUntrusted } from '../security/untrusted';
import crypto from 'node:crypto';

/**
 * Import a single offer from a URL the user pasted.
 * 1. Known official ATS (Greenhouse / Lever / Ashby): use their public API.
 * 2. Otherwise: fetch the page and read schema.org JobPosting JSON-LD (what employers publish for Google Jobs).
 * 3. Otherwise: fail with an explicit message, and the user can paste the text instead.
 */
export async function importFromUrl(rawUrl: string): Promise<RawPosting> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new Error('invalid_url');
  }
  if (!/^https?:$/.test(url.protocol)) throw new Error('invalid_url');
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(url.hostname) || url.hostname.endsWith('.internal')) throw new Error('invalid_url'); // SSRF guard

  const h = url.hostname;
  // Greenhouse: boards.greenhouse.io/{token}/jobs/{id} | job-boards.greenhouse.io/{token}/jobs/{id} | ?gh_jid=
  let m = url.pathname.match(/^\/([^/]+)\/jobs\/(\d+)/);
  if (/greenhouse\.io$/.test(h) && m) {
    const list = await greenhouse.fetchBoard!(m[1]);
    const hit = list.find((p) => p.externalId === `${m![1]}:${m![2]}`);
    if (hit) return hit;
  }
  m = url.pathname.match(/^\/([^/]+)\/([0-9a-f-]{36})/);
  if (h === 'jobs.lever.co' && m) {
    const list = await lever.fetchBoard!(m[1]);
    const hit = list.find((p) => p.externalId === `${m![1]}:${m![2]}`);
    if (hit) return hit;
  }
  if (h === 'jobs.ashbyhq.com' && m) {
    const list = await ashby.fetchBoard!(m[1]);
    const hit = list.find((p) => p.externalId === `${m![1]}:${m![2]}`);
    if (hit) return hit;
  }

  const { html, finalUrl } = await getText(url.toString());
  const blocks = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((x) => x[1]);
  for (const b of blocks) {
    let data: any;
    try {
      data = JSON.parse(b.trim());
    } catch {
      continue;
    }
    const nodes = Array.isArray(data) ? data : data['@graph'] ? data['@graph'] : [data];
    const jp = nodes.find((n: any) => (Array.isArray(n['@type']) ? n['@type'].includes('JobPosting') : n['@type'] === 'JobPosting'));
    if (!jp) continue;
    const org = jp.hiringOrganization || {};
    const addr = (Array.isArray(jp.jobLocation) ? jp.jobLocation[0] : jp.jobLocation)?.address || {};
    const loc = [addr.addressLocality, addr.addressRegion].filter(Boolean).join(', ');
    const text = stripHtml(decodeEntities(jp.description || ''));
    const bs = jp.baseSalary?.value;
    const et = Array.isArray(jp.employmentType) ? jp.employmentType.join(' ') : jp.employmentType || '';
    return {
      source: 'jsonld', externalId: crypto.createHash('sha1').update(finalUrl).digest('hex').slice(0, 16), url: finalUrl,
      applyUrl: jp.directApply === false && jp.url ? jp.url : finalUrl, official: true,
      company: { name: org.name || h.replace(/^www\./, ''), domain: org.sameAs ? safeHost(org.sameAs) : null, logoUrl: typeof org.logo === 'string' ? org.logo : org.logo?.url || null },
      title: decodeEntities(jp.title || ''), location: loc || (jp.jobLocationType === 'TELECOMMUTE' ? 'Remote' : ''), country: addr.addressCountry?.name || addr.addressCountry || null,
      contract: contractOf(`${et} ${jp.title}`) || (/FULL_TIME/.test(et) ? 'permanent' : /INTERN/.test(et) ? 'internship' : /CONTRACT|TEMPORARY/.test(et) ? 'fixed_term' : null),
      remote: jp.jobLocationType === 'TELECOMMUTE' ? 'remote' : remoteOf(text.slice(0, 2000)),
      salary: bs ? { min: bs.minValue ?? bs.value ?? null, max: bs.maxValue ?? null, currency: jp.baseSalary.currency ?? null, text: null } : null,
      descriptionText: text, publishedAt: jp.datePosted || null, atsType: detectAts(finalUrl, html), atsRef: { url: finalUrl },
    };
  }
  // No structured data. Try the LLM on the visible text if available, otherwise ask for a paste.
  const text = stripHtml(html).slice(0, 15000);
  if (ai.available && text.length > 400) {
    const r = await importFromText(text, finalUrl);
    if (r) return r;
  }
  throw new Error('no_structured_data');
}

function safeHost(u: string) {
  try {
    return new URL(Array.isArray(u) ? u[0] : u).hostname;
  } catch {
    return null;
  }
}
export function detectAts(u: string, html = '') {
  if (/greenhouse\.io/.test(u) || /grnhse|greenhouse/i.test(html.slice(0, 50000))) return 'greenhouse';
  if (/lever\.co/.test(u)) return 'lever';
  if (/ashbyhq\.com/.test(u)) return 'ashby';
  if (/myworkdayjobs\.com/.test(u)) return 'workday';
  if (/smartrecruiters\.com/.test(u)) return 'smartrecruiters';
  if (/teamtailor\.com/.test(u)) return 'teamtailor';
  if (/successfactors/.test(u)) return 'successfactors';
  return 'unknown';
}

/** Parse a pasted offer. LLM if available; otherwise a careful heuristic (first lines = title / company). */
export async function importFromText(text: string, url?: string, hint?: { company?: string; title?: string }): Promise<RawPosting | null> {
  const clean = text.trim();
  if (clean.length < 80) return null;
  let title = hint?.title || '';
  let company = hint?.company || '';
  let location = '';
  if (ai.available && (!title || !company)) {
    const r = await ai.json<{ title: string; company: string; location: string }>({
      system: 'Extract the job title, hiring company and location from a job posting. Use empty strings for anything not explicitly stated.',
      prompt: wrapUntrusted('job_post', clean.slice(0, 8000)),
      maxTokens: 400,
      effort: 'low',
    });
    if (r) {
      title ||= r.title;
      company ||= r.company;
      location = r.location || '';
    }
  }
  const firstLine = clean.split('\n').map((l) => l.trim()).find((l) => l.length > 3 && l.length < 120) || '';
  // "Product Manager chez Alan" / "Data Analyst at Qonto" / "Alan — Product Manager"
  const inline = firstLine.match(/^(.+?)\s+(?:chez|at|@)\s+(.+)$/i) || firstLine.match(/^(.+?)\s+[—–|]\s+(.+)$/);
  if (!title) title = (inline ? inline[1] : firstLine).replace(/\s*\((h\/f|f\/h|m\/f|f\/m)\)\s*/i, ' ').trim() || 'Offre importée';
  if (!company) {
    if (inline && /chez|at|@/i.test(firstLine)) company = inline[2].trim();
    const m = !company && clean.match(/(?:chez|at|rejoindre|join)\s+([A-Z][\w&'.-]+(?:\s[A-Z][\w&'.-]+){0,2})/);
    company ||= (m && m[1]) || 'Entreprise non précisée';
  }
  if (!location) location = clean.match(/\b(Paris|Lyon|Marseille|Lille|Bordeaux|Nantes|Toulouse|Remote|Télétravail|London|Berlin)\b/i)?.[0] || '';
  return {
    source: url ? 'url' : 'manual', externalId: crypto.createHash('sha1').update(url || clean.slice(0, 2000)).digest('hex').slice(0, 16), url: url || '', applyUrl: url || '',
    official: false, company: { name: company }, title, location, contract: contractOf(clean.slice(0, 3000)), remote: remoteOf(clean.slice(0, 3000)),
    descriptionText: clean, publishedAt: null, atsType: url ? detectAts(url) : 'unknown', atsRef: url ? { url } : {},
  };
}
