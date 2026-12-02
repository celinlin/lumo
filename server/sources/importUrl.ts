import type { RawPosting } from './types';
import { getText, boardConnectors } from './connectors';
import { detectFromUrl } from './detect';
import { extractJobPostings, jobPostingToRaw } from './jsonld';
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

  // 1. A known ATS: read the posting through that ATS's official/public connector (exact data + real apply link).
  const det = detectFromUrl(url.toString());
  if (det && boardConnectors[det.ats]?.fetchBoard) {
    try {
      const list = await boardConnectors[det.ats].fetchBoard!(det.token);
      const clean = (s: string) => s.replace(/[?#].*$/, '').replace(/\/(apply|application)\/?$/, '').replace(/\/$/, '');
      const target = clean(url.toString());
      const idInUrl = url.pathname.match(/([0-9a-f-]{36}|\d{5,})/)?.[1];
      const hit = list.find((p) => clean(p.url) === target || clean(p.applyUrl) === target || (idInUrl && p.externalId.endsWith(`:${idInUrl}`)));
      if (hit) return hit;
    } catch {}
  }

  // 2. The employer's page with schema.org JobPosting.
  const { html, finalUrl } = await getText(url.toString());
  const jp = extractJobPostings(html)[0];
  if (jp) {
    const raw = jobPostingToRaw(jp, finalUrl, detectAts(finalUrl, html), 'jsonld');
    if (raw) {
      raw.externalId = crypto.createHash('sha1').update(finalUrl).digest('hex').slice(0, 16);
      return raw;
    }
  }
  // No structured data. Try the LLM on the visible text if available, otherwise ask for a paste.
  const text = stripHtml(html).slice(0, 15000);
  if (ai.available && text.length > 400) {
    const r = await importFromText(text, finalUrl);
    if (r) return r;
  }
  throw new Error('no_structured_data');
}

export function detectAts(u: string, html = '') {
  if (/greenhouse\.io/.test(u) || /grnhse|greenhouse/i.test(html.slice(0, 50000))) return 'greenhouse';
  if (/lever\.co/.test(u)) return 'lever';
  if (/ashbyhq\.com/.test(u)) return 'ashby';
  if (/myworkdayjobs\.com/.test(u)) return 'workday';
  if (/smartrecruiters\.com/.test(u)) return 'smartrecruiters';
  if (/teamtailor\.com/.test(u)) return 'teamtailor';
  if (/recruitee\.com/.test(u)) return 'recruitee';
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
