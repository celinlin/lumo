import type { RawPosting, SourceConnector } from './types';
import { contractOf, remoteOf } from '../engines/ontology';
import { stripHtml, decodeEntities } from '../security/untrusted';

const UA = 'LumoJobAgent/0.1 (+job-search assistant; respects robots & ToS)';

async function getJSON(url: string, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}
export async function getText(url: string, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, signal: ctrl.signal, redirect: 'follow' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { html: await r.text(), finalUrl: r.url };
  } finally {
    clearTimeout(t);
  }
}

function countryFrom(loc: string) {
  const l = loc.toLowerCase();
  if (/paris|lyon|marseille|lille|bordeaux|nantes|toulouse|france|nice|rennes|strasbourg|montpellier/.test(l)) return 'France';
  if (/london|uk|united kingdom|manchester/.test(l)) return 'United Kingdom';
  if (/berlin|munich|germany|deutschland/.test(l)) return 'Germany';
  if (/madrid|barcelona|spain/.test(l)) return 'Spain';
  if (/new york|san francisco|usa|united states|boston|seattle|austin/.test(l)) return 'United States';
  return null;
}

/** Greenhouse public Job Board API (official, no key needed for reading). */
export const greenhouse: SourceConnector = {
  id: 'greenhouse',
  label: 'Greenhouse',
  enabled: true,
  async fetchBoard(token, companyName) {
    const [board, data] = await Promise.all([
      getJSON(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}`).catch(() => null),
      getJSON(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true`),
    ]);
    const name = companyName || board?.name || token;
    const about = board?.content ? stripHtml(decodeEntities(board.content)).slice(0, 1500) : null;
    return (data.jobs || []).map((j: any): RawPosting => {
      const text = stripHtml(decodeEntities(j.content || ''));
      const loc = j.location?.name || '';
      return {
        source: 'greenhouse', externalId: `${token}:${j.id}`, url: j.absolute_url, applyUrl: j.absolute_url, official: true,
        company: { name, description: about }, title: j.title, location: loc, country: countryFrom(loc),
        contract: contractOf(`${j.title} ${text.slice(0, 2000)}`), remote: remoteOf(`${loc} ${j.title} ${text.slice(0, 3000)}`),
        descriptionText: text, publishedAt: j.first_published || j.updated_at || null, atsType: 'greenhouse',
        atsRef: { board: token, jobId: j.id },
      };
    });
  },
};

/** Lever public Postings API (official, read-only, no key). */
export const lever: SourceConnector = {
  id: 'lever',
  label: 'Lever',
  enabled: true,
  async fetchBoard(token, companyName) {
    const data = await getJSON(`https://api.lever.co/v0/postings/${encodeURIComponent(token)}?mode=json`);
    return (data || []).map((j: any): RawPosting => {
      const lists = (j.lists || []).map((l: any) => `${l.text}\n${stripHtml(l.content)}`).join('\n\n');
      const text = [j.descriptionPlain, lists, j.additionalPlain].filter(Boolean).join('\n\n');
      const loc = j.categories?.location || (j.categories?.allLocations || []).join(', ') || '';
      const commit = j.categories?.commitment || '';
      const sr = j.salaryRange;
      return {
        source: 'lever', externalId: `${token}:${j.id}`, url: j.hostedUrl, applyUrl: j.applyUrl || j.hostedUrl, official: true,
        company: { name: companyName || token }, title: j.text, location: loc, country: j.country || countryFrom(loc),
        contract: contractOf(`${commit} ${j.text}`) || (/full/i.test(commit) ? 'permanent' : null),
        remote: j.workplaceType === 'remote' ? 'remote' : j.workplaceType === 'hybrid' ? 'hybrid' : j.workplaceType === 'onsite' ? 'onsite' : remoteOf(text.slice(0, 2000)),
        salary: sr ? { min: sr.min, max: sr.max, currency: sr.currency, text: null } : null,
        descriptionText: text, publishedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null, atsType: 'lever',
        atsRef: { site: token, postingId: j.id },
      };
    });
  },
};

/** Ashby public Job Board API (official, no key). */
export const ashby: SourceConnector = {
  id: 'ashby',
  label: 'Ashby',
  enabled: true,
  async fetchBoard(token, companyName) {
    const data = await getJSON(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(token)}?includeCompensation=true`);
    return (data.jobs || [])
      .filter((j: any) => j.isListed !== false)
      .map((j: any): RawPosting => {
        const text = j.descriptionPlain || stripHtml(j.descriptionHtml || '');
        const loc = [j.location, ...(j.secondaryLocations || []).map((s: any) => s.location)].filter(Boolean).join(', ');
        const comp = j.compensation?.summaryComponents?.find((c: any) => c.compensationType === 'Salary');
        return {
          source: 'ashby', externalId: `${token}:${j.id}`, url: j.jobUrl, applyUrl: j.applyUrl || j.jobUrl, official: true,
          company: { name: companyName || token }, title: j.title, location: loc, country: j.address?.postalAddress?.addressCountry || countryFrom(loc),
          contract: contractOf(`${j.employmentType || ''} ${j.title}`) || (j.employmentType === 'FullTime' ? 'permanent' : j.employmentType === 'Intern' ? 'internship' : null),
          remote: j.isRemote ? 'remote' : j.workplaceType === 'Hybrid' ? 'hybrid' : j.workplaceType === 'OnSite' ? 'onsite' : remoteOf(text.slice(0, 2000)),
          salary: comp ? { min: comp.minValue ?? null, max: comp.maxValue ?? null, currency: comp.currencyCode ?? null, text: j.compensation?.compensationTierSummary ?? null } : null,
          descriptionText: text, publishedAt: j.publishedAt || null, atsType: 'ashby', atsRef: { org: token, jobId: j.id },
        };
      });
  },
};

/**
 * Sources that require a partnership, an API key or explicit permission.
 * They are listed (so the architecture is visible in the UI) but disabled until configured — nothing is scraped.
 */
export const gatedSources: SourceConnector[] = [
  { id: 'france_travail', label: 'France Travail', enabled: !!process.env.FRANCE_TRAVAIL_CLIENT_ID, requires: 'API Offres d\'emploi v2 — identifiants francetravail.io (FRANCE_TRAVAIL_CLIENT_ID / SECRET)' },
  { id: 'apec', label: 'Apec', enabled: false, requires: 'Partenariat / flux autorisé Apec' },
  { id: 'wttj', label: 'Welcome to the Jungle', enabled: false, requires: 'Partenariat WTTJ (pas d\'API publique de lecture)' },
  { id: 'jobteaser', label: 'JobTeaser', enabled: false, requires: 'Partenariat école / JobTeaser' },
  { id: 'linkedin', label: 'LinkedIn Jobs', enabled: false, requires: 'Programme partenaire LinkedIn Talent Solutions' },
  { id: 'indeed', label: 'Indeed', enabled: false, requires: 'Indeed Publisher / partenariat' },
  { id: 'workday', label: 'Workday', enabled: false, requires: 'Flux CXS autorisé par chaque employeur' },
  { id: 'smartrecruiters', label: 'SmartRecruiters', enabled: false, requires: 'Clé Posting API par employeur' },
  { id: 'teamtailor', label: 'Teamtailor', enabled: false, requires: 'Clé API Teamtailor par employeur' },
  { id: 'successfactors', label: 'SAP SuccessFactors', enabled: false, requires: 'Accès OData autorisé par employeur' },
];

export const boardConnectors: Record<string, SourceConnector> = { greenhouse, lever, ashby };

/** Default public boards scanned by the Scout agent (official employer ATS boards). Editable in Settings. */
export const DEFAULT_BOARDS: { ats: string; token: string; company: string }[] = [
  { ats: 'ashby', token: 'alan', company: 'Alan' },
  { ats: 'ashby', token: 'pennylane', company: 'Pennylane' },
  { ats: 'ashby', token: 'photoroom', company: 'Photoroom' },
  { ats: 'ashby', token: 'dust', company: 'Dust' },
  { ats: 'lever', token: 'swile', company: 'Swile' },
  { ats: 'greenhouse', token: 'datadog', company: 'Datadog' },
  { ats: 'greenhouse', token: 'algolia', company: 'Algolia' },
];
