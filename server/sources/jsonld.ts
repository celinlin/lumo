import crypto from 'node:crypto';
import type { RawPosting } from './types';
import { stripHtml, decodeEntities } from '../security/untrusted';
import { contractOf, remoteOf } from '../engines/ontology';

/**
 * schema.org/JobPosting extraction — the structured data employers publish for Google for Jobs.
 * Only what the employer states is kept; nothing is inferred except contract/remote keywords from their own text.
 */
export function extractJobPostings(html: string): any[] {
  const out: any[] = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: any;
    try {
      data = JSON.parse(m[1].trim().replace(/^<!--|-->$/g, ''));
    } catch {
      continue;
    }
    const nodes = Array.isArray(data) ? data : data['@graph'] ? data['@graph'] : [data];
    for (const n of nodes) {
      const t = n?.['@type'];
      if (t === 'JobPosting' || (Array.isArray(t) && t.includes('JobPosting'))) out.push(n);
    }
  }
  return out;
}

const safeHost = (u: any) => {
  try {
    return new URL(Array.isArray(u) ? u[0] : u).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
};

export function jobPostingToRaw(jp: any, pageUrl: string, atsType = 'unknown', source = 'careersite'): RawPosting | null {
  const title = decodeEntities(String(jp.title || '')).trim();
  const text = stripHtml(decodeEntities(String(jp.description || '')));
  if (!title || text.length < 80) return null;
  const org = jp.hiringOrganization || {};
  const locs = (Array.isArray(jp.jobLocation) ? jp.jobLocation : jp.jobLocation ? [jp.jobLocation] : []).map((l: any) => l?.address || {});
  const loc = [...new Set(locs.map((a: any) => [a.addressLocality, a.addressRegion].filter(Boolean).join(', ')).filter(Boolean))].join(' · ');
  const country = locs[0]?.addressCountry?.name || locs[0]?.addressCountry || null;
  const bs = jp.baseSalary?.value;
  const et = Array.isArray(jp.employmentType) ? jp.employmentType.join(' ') : String(jp.employmentType || '');
  const remote = jp.jobLocationType === 'TELECOMMUTE' ? 'remote' : remoteOf(text.slice(0, 3000));
  const ident = typeof jp.identifier === 'object' ? jp.identifier?.value : jp.identifier;
  return {
    source,
    externalId: String(ident || crypto.createHash('sha1').update(pageUrl).digest('hex').slice(0, 16)),
    url: pageUrl,
    applyUrl: (jp.directApply === false && jp.url) || jp.url || pageUrl,
    official: true,
    company: { name: decodeEntities(org.name || safeHost(pageUrl) || ''), domain: safeHost(org.sameAs || org.url) || null, logoUrl: typeof org.logo === 'string' ? org.logo : org.logo?.url || null },
    title,
    location: loc || (remote === 'remote' ? 'Remote' : ''),
    country: typeof country === 'string' ? country : null,
    contract: contractOf(`${et} ${title}`) || (/FULL_TIME/.test(et) ? 'permanent' : /INTERN/.test(et) ? 'internship' : /CONTRACTOR|TEMPORARY/.test(et) ? 'fixed_term' : null),
    remote,
    seniority: null,
    salary: bs ? { min: bs.minValue ?? bs.value ?? null, max: bs.maxValue ?? null, currency: jp.baseSalary?.currency ?? null, text: null } : null,
    descriptionText: text,
    publishedAt: jp.datePosted || null,
    atsType,
    atsRef: { url: pageUrl, validThrough: jp.validThrough || null },
  };
}
