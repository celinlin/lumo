import { lba, adzuna } from './searchSources';
import type { RawPosting, SourceConnector, BoardListing } from './types';
import { listing } from './types';
import { normalizeCountry, countryFromLocation } from './geo';
import { contractOf, remoteOf } from '../engines/ontology';
import { stripHtml, decodeEntities } from '../security/untrusted';
import { politeJSON, politeText, pool, UA } from './http';
import { allowedByRobots, robotsFor } from './robots';
import { extractJobPostings, jobPostingToRaw } from './jsonld';

/**
 * Job source connectors. Each one is honest about its legal basis:
 *  - official_api : documented public API of the ATS / aggregator
 *  - public_feed  : feed the employer publishes on purpose (RSS / XML / JSON)
 *  - career_site  : the employer's own careers pages, read through schema.org JSON-LD, robots.txt-compliant
 *  - partner      : requires a partnership or a key; never scraped
 * Add a connector = add one object to CONNECTORS. Boards (one employer each) live in the scout_boards table.
 */

/** Back-compat helper (also used by the writer's company research). Polite + robots-checked. */
export async function getText(url: string, timeoutMs = 15000) {
  if (!(await allowedByRobots(url))) throw new Error('robots_disallow');
  const r = await politeText(url, { accept: 'text/html,application/xhtml+xml', timeoutMs, retries: 1 });
  return { html: r.body, finalUrl: r.finalUrl };
}

/**
 * Contract type from the posting's own words, conservatively: the title first, then explicit acronyms in the text
 * (case-sensitive CDI / CDD / VIE so that the French word « vie » is never read as a V.I.E). Unknown → null.
 */
export function guessContract(title: string, text = ''): string | null {
  const fromTitle = contractOf(title);
  if (fromTitle) return fromTitle;
  const head = text.slice(0, 4000);
  if (/\bCDI\b/.test(head)) return 'permanent';
  if (/\bCDD\b/.test(head)) return 'fixed_term';
  if (/\b(V\.I\.E|VIE)\b|volontariat international/.test(head)) return 'vie';
  if (/\b(alternance|apprentissage|apprenticeship)\b/i.test(head)) return 'apprenticeship';
  if (/\b(stage de (fin d'études|\d+ mois)|internship|stagiaire)\b/i.test(head)) return 'internship';
  if (/\b(full[- ]time permanent|permanent contract|contrat à durée indéterminée)\b/i.test(head)) return 'permanent';
  return null;
}

/** Country from a free-text location (canonical English name, or null when it can't be read). See geo.ts. */
export function countryFrom(loc: string) {
  return countryFromLocation(loc);
}
const hostOf = (u?: string | null) => {
  try {
    return u ? new URL(u).hostname.replace(/^(www|careers?|jobs|emplois?|recrutement)\./, '') : null;
  } catch {
    return null;
  }
};
const isAtsHost = (h: string | null) => !h || /greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com|teamtailor\.com|recruitee\.com|personio\.(de|com)|myworkdayjobs\.com|workable\.com/.test(h);
const SENIORITY_MAP: Record<string, string> = { entry_level: 'junior', associate: 'junior', mid_senior_level: 'senior', director: 'lead', executive: 'lead', internship: 'intern', student: 'intern', graduate: 'junior', experienced: 'mid', junior: 'junior', senior: 'senior', lead: 'lead' };

/* ───────────── Greenhouse — official Job Board API ───────────── */
export const greenhouse: SourceConnector = {
  id: 'greenhouse', label: 'Greenhouse', kind: 'official_api', status: 'active', enabled: true,
  requires: 'API publique Job Board (lecture, sans clé). Documentation : developers.greenhouse.io/job-board.html',
  async fetchBoard(token, companyName) {
    const [board, data] = await Promise.all([
      politeJSON(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}`).catch(() => null),
      politeJSON(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true`),
    ]);
    const name = companyName || board?.name || token;
    const about = board?.content ? stripHtml(decodeEntities(board.content)).slice(0, 1500) : null;
    return listing((data.jobs || []).map((j: any): RawPosting => {
      const text = stripHtml(decodeEntities(j.content || ''));
      const loc = j.location?.name || (j.offices || []).map((o: any) => o.name).join(' · ') || '';
      const h = hostOf(j.absolute_url);
      const meta = greenhouseMeta(j.metadata);
      const officeCountry = (j.offices || []).map((o: any) => countryFromLocation(o.location || o.name)).find(Boolean) || null;
      return {
        source: 'greenhouse', externalId: `${token}:${j.id}`, url: j.absolute_url, applyUrl: j.absolute_url, official: true,
        company: { name, description: about, domain: isAtsHost(h) ? null : h }, title: j.title, location: loc, country: countryFrom(loc) || officeCountry,
        contract: guessContract(j.title, text) || meta.contract, remote: remoteOf(`${loc} ${j.title} ${text.slice(0, 3000)}`),
        salary: meta.salary,
        descriptionText: text, publishedAt: j.first_published || j.updated_at || null, atsType: 'greenhouse', atsRef: { board: token, jobId: j.id },
      };
    }), { complete: true });
  },
};

/**
 * Greenhouse custom fields, as the employer filled them: contract ("Employment Type", "Time Type", "Contract Type")
 * and stated pay ranges ("Pay Transparency Range", currency_range). Empty values are ignored, nothing is inferred.
 */
export function greenhouseMeta(metadata: any[] | null | undefined): { contract: string | null; salary: RawPosting['salary'] } {
  let contract: string | null = null;
  let salary: RawPosting['salary'] = null;
  for (const m of metadata || []) {
    if (m?.value == null || m.value === '') continue;
    const name = String(m.name || '');
    if (!contract && /employment|contract|time type|job type|type de contrat|worker type/i.test(name) && typeof m.value === 'string') {
      contract = contractOf(m.value) || (/^full[- ]?time$/i.test(m.value.trim()) && /employment|time type/i.test(name) ? 'permanent' : null);
    }
    if (!salary && m.value_type === 'currency_range' && typeof m.value === 'object') {
      const min = Number(m.value.min_value) || null;
      const max = Number(m.value.max_value) || null;
      if (min || max) salary = { min, max, currency: m.value.unit || null, text: null };
    }
  }
  return { contract, salary };
}

/* ───────────── Lever — official Postings API ───────────── */
export const lever: SourceConnector = {
  id: 'lever', label: 'Lever', kind: 'official_api', status: 'active', enabled: true,
  requires: 'API publique Postings (lecture, sans clé). Documentation : github.com/lever/postings-api',
  async fetchBoard(token, companyName) {
    const data = await politeJSON(`https://api.lever.co/v0/postings/${encodeURIComponent(token)}?mode=json`);
    return listing((data || []).map((j: any): RawPosting => {
      const lists = (j.lists || []).map((l: any) => `${l.text}\n${stripHtml(l.content)}`).join('\n\n');
      const text = [j.descriptionPlain, lists, j.additionalPlain].filter(Boolean).join('\n\n');
      const loc = (j.categories?.allLocations || []).join(' · ') || j.categories?.location || '';
      const commit = j.categories?.commitment || '';
      const sr = j.salaryRange;
      return {
        source: 'lever', externalId: `${token}:${j.id}`, url: j.hostedUrl, applyUrl: j.applyUrl || j.hostedUrl, official: true,
        company: { name: companyName || token }, title: j.text, location: loc, country: normalizeCountry(j.country) || countryFrom(loc),
        contract: contractOf(`${commit} ${j.text}`) || (/full/i.test(commit) ? 'permanent' : null),
        remote: j.workplaceType === 'remote' ? 'remote' : j.workplaceType === 'hybrid' ? 'hybrid' : j.workplaceType === 'onsite' ? 'onsite' : remoteOf(text.slice(0, 2000)),
        salary: sr && (sr.min || sr.max) ? { min: sr.min ?? null, max: sr.max ?? null, currency: sr.currency ?? null, text: null } : null,
        descriptionText: text, publishedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null, atsType: 'lever', atsRef: { site: token, postingId: j.id },
      };
    }), { complete: true });
  },
};

/* ───────────── Ashby — official Job Board API ───────────── */
export const ashby: SourceConnector = {
  id: 'ashby', label: 'Ashby', kind: 'official_api', status: 'active', enabled: true,
  requires: 'API publique Job Board (lecture, sans clé). Documentation : developers.ashbyhq.com',
  async fetchBoard(token, companyName) {
    const data = await politeJSON(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(token)}?includeCompensation=true`);
    return listing((data.jobs || [])
      .filter((j: any) => j.isListed !== false)
      .map((j: any): RawPosting => {
        const text = j.descriptionPlain || stripHtml(j.descriptionHtml || '');
        const loc = [j.location, ...(j.secondaryLocations || []).map((s: any) => s.location)].filter(Boolean).join(' · ');
        const comp = j.compensation?.summaryComponents?.find((c: any) => c.compensationType === 'Salary');
        return {
          source: 'ashby', externalId: `${token}:${j.id}`, url: j.jobUrl, applyUrl: j.applyUrl || j.jobUrl, official: true,
          company: { name: companyName || token }, title: j.title, location: loc, country: normalizeCountry(j.address?.postalAddress?.addressCountry) || countryFrom(loc),
          contract: contractOf(`${j.employmentType || ''} ${j.title}`) || (j.employmentType === 'FullTime' ? 'permanent' : j.employmentType === 'Intern' ? 'internship' : j.employmentType === 'Contract' ? 'fixed_term' : null),
          remote: j.isRemote ? 'remote' : j.workplaceType === 'Hybrid' ? 'hybrid' : j.workplaceType === 'OnSite' ? 'onsite' : remoteOf(text.slice(0, 2000)),
          salary: comp ? { min: comp.minValue ?? null, max: comp.maxValue ?? null, currency: comp.currencyCode ?? null, text: j.compensation?.compensationTierSummary ?? null } : null,
          descriptionText: text, publishedAt: j.publishedAt || null, atsType: 'ashby', atsRef: { org: token, jobId: j.id },
        };
      }), { complete: true });
  },
};

/* ───────────── SmartRecruiters — official public Posting API ───────────── */
const SR_MAX_DETAILS = 120;
export const smartrecruiters: SourceConnector = {
  id: 'smartrecruiters', label: 'SmartRecruiters', kind: 'official_api', status: 'active', enabled: true,
  requires: 'Posting API publique et documentée (lecture, sans clé) — developers.smartrecruiters.com. Leur robots.txt vise les robots d\'indexation, pas cette API.',
  async fetchBoard(token, companyName) {
    const list: any[] = [];
    let total = 0;
    for (let offset = 0; offset < 400; offset += 100) {
      const page = await politeJSON(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(token)}/postings?limit=100&offset=${offset}`);
      total = page.totalFound || 0;
      list.push(...(page.content || []));
      if (!page.content?.length || list.length >= page.totalFound) break;
    }
    list.sort((a, b) => String(b.releasedDate).localeCompare(String(a.releasedDate)));
    const details = await pool(list.slice(0, SR_MAX_DETAILS), 2, (p) => politeJSON(p.ref || `https://api.smartrecruiters.com/v1/companies/${token}/postings/${p.id}`).catch(() => null));
    // Details are volume-capped: every posting in the listing still counts as "seen" (not expired).
    return listing(details.filter(Boolean).map((d: any): RawPosting => {
      const s = d.jobAd?.sections || {};
      const text = stripHtml(decodeEntities([s.companyDescription?.text, s.jobDescription?.text, s.qualifications?.text, s.additionalInformation?.text].filter(Boolean).join('<br><br>')));
      const loc = d.location?.fullLocation?.replace(/,\s*,/g, ',') || [d.location?.city, d.location?.country?.toUpperCase()].filter(Boolean).join(', ');
      const type = d.typeOfEmployment?.label || '';
      return {
        source: 'smartrecruiters', externalId: `${token}:${d.id}`, url: d.postingUrl || `https://jobs.smartrecruiters.com/${token}/${d.id}`, applyUrl: d.applyUrl || d.postingUrl || `https://jobs.smartrecruiters.com/${token}/${d.id}`, official: true,
        company: { name: companyName || d.company?.name || token, description: s.companyDescription?.text ? stripHtml(s.companyDescription.text).slice(0, 1500) : null },
        title: d.name, location: loc || '', country: normalizeCountry(d.location?.country) || countryFrom(loc || ''),
        contract: contractOf(`${type} ${d.name}`) || (/full/i.test(type) ? 'permanent' : null),
        remote: d.location?.remote ? 'remote' : d.location?.hybrid ? 'hybrid' : remoteOf(text.slice(0, 2000)),
        seniority: SENIORITY_MAP[d.experienceLevel?.id] || null,
        descriptionText: text, publishedAt: d.releasedDate || null, atsType: 'smartrecruiters', atsRef: { company: token, postingId: d.id },
      };
    }), { listedIds: list.map((p) => `${token}:${p.id}`), complete: list.length >= total });
  },
};

/* ───────────── Teamtailor — public RSS feed of the career site ───────────── */
const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1]?.replace(/^<!\[CDATA\[|\]\]>$/g, '').trim() || '';
export const teamtailor: SourceConnector = {
  id: 'teamtailor', label: 'Teamtailor', kind: 'public_feed', status: 'active', enabled: true,
  requires: 'Flux RSS public du site carrière (/jobs.rss), conforme au robots.txt du site.',
  async fetchBoard(token, companyName) {
    const url = token.includes('.') ? `https://${token}/jobs.rss` : `https://${token}.teamtailor.com/jobs.rss`;
    if (!(await allowedByRobots(url))) throw new Error('robots_disallow');
    const { body } = await politeText(url, { accept: 'application/rss+xml, application/xml' });
    const channel = decodeEntities(tag(body, 'title'));
    return listing([...body.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]): RawPosting => {
      const text = stripHtml(decodeEntities(tag(it, 'description')));
      const cities = [...it.matchAll(/<tt:city>([^<]*)<\/tt:city>/g)].map((m) => m[1]);
      const countries = [...it.matchAll(/<tt:country>([^<]*)<\/tt:country>/g)].map((m) => m[1]);
      const loc = [...new Set(cities)].join(' · ');
      const rs = tag(it, 'remoteStatus');
      const link = tag(it, 'link');
      const title = decodeEntities(tag(it, 'title'));
      const h = hostOf(link);
      return {
        source: 'teamtailor', externalId: `${token}:${tag(it, 'guid') || link}`, url: link, applyUrl: link, official: true,
        company: { name: companyName || channel || token, domain: isAtsHost(h) ? null : h }, title, location: loc, country: normalizeCountry(countries[0]) || countryFrom(loc),
        contract: guessContract(title, text), remote: rs === 'fully' ? 'remote' : rs === 'hybrid' ? 'hybrid' : rs === 'none' ? 'onsite' : remoteOf(text.slice(0, 2000)),
        descriptionText: text, publishedAt: tag(it, 'pubDate') ? new Date(tag(it, 'pubDate')).toISOString() : null, atsType: 'teamtailor', atsRef: { site: token },
      };
    }), { complete: true });
  },
};

/* ───────────── Recruitee — public Careers Site API ───────────── */
export const recruitee: SourceConnector = {
  id: 'recruitee', label: 'Recruitee', kind: 'public_feed', status: 'active', enabled: true,
  requires: 'API publique du site carrière (/api/offers), documentée par Recruitee.',
  async fetchBoard(token, companyName) {
    const data = await politeJSON(`https://${encodeURIComponent(token)}.recruitee.com/api/offers/`);
    return listing((data.offers || []).filter((o: any) => o.status === 'published' || !o.status).map((o: any): RawPosting => {
      const text = stripHtml(decodeEntities(`${o.description || ''}<br><br>${o.requirements || ''}`));
      const loc = (o.locations || []).map((l: any) => l.city || l.name).filter(Boolean).join(' · ') || o.city || o.location || '';
      const sal = o.salary && (o.salary.min || o.salary.max) && o.salary.period === 'year' ? { min: Number(o.salary.min) || null, max: Number(o.salary.max) || null, currency: o.salary.currency || null, text: null } : null;
      const h = hostOf(o.careers_url);
      return {
        source: 'recruitee', externalId: `${token}:${o.id}`, url: o.careers_url, applyUrl: o.careers_apply_url || o.careers_url, official: true,
        company: { name: companyName || o.company_name || token, domain: isAtsHost(h) ? null : h }, title: o.title, location: loc, country: normalizeCountry(o.country_code || o.country) || countryFrom(loc),
        contract: contractOf(`${o.employment_type_code || ''} ${o.title}`) || (/permanent|fulltime/.test(o.employment_type_code || '') ? 'permanent' : /intern/.test(o.employment_type_code || '') ? 'internship' : null),
        remote: o.remote ? 'remote' : o.hybrid ? 'hybrid' : o.on_site ? 'onsite' : null,
        seniority: SENIORITY_MAP[o.experience_code] || null,
        salary: sal, descriptionText: text, publishedAt: o.published_at ? new Date(o.published_at.replace(' UTC', 'Z').replace(' ', 'T')).toISOString() : null,
        atsType: 'recruitee', atsRef: { company: token, offerId: o.id },
      };
    }), { complete: true });
  },
};

/* ───────────── Personio — public XML feed ───────────── */
export const personio: SourceConnector = {
  id: 'personio', label: 'Personio', kind: 'public_feed', status: 'active', enabled: true,
  requires: 'Flux XML public du site carrière (/xml), conforme au robots.txt.',
  async fetchBoard(token, companyName) {
    const host = token.includes('.') ? token : `${token}.jobs.personio.de`;
    const url = `https://${host}/xml`;
    if (!(await allowedByRobots(url))) throw new Error('robots_disallow');
    const { body } = await politeText(url, { accept: 'application/xml' });
    return listing([...body.matchAll(/<position>([\s\S]*?)<\/position>/g)].map(([, p]): RawPosting => {
      const id = tag(p, 'id');
      const sections = [...p.matchAll(/<jobDescription>([\s\S]*?)<\/jobDescription>/g)].map(([, d]) => `${tag(d, 'name')}\n${stripHtml(decodeEntities(tag(d, 'value')))}`);
      const text = sections.join('\n\n');
      // <office>Munich</office><additionalOffices><office>Berlin</office></additionalOffices> (older feeds: <additionalOffice>)
      const extra = tag(p, 'additionalOffices');
      const others = [...extra.matchAll(/<office>([^<]*)<\/office>/g), ...p.matchAll(/<additionalOffice>([^<]*)<\/additionalOffice>/g)].map((m) => decodeEntities(m[1]));
      const main = decodeEntities(tag(p.replace(/<additionalOffices>[\s\S]*?<\/additionalOffices>/, ''), 'office'));
      const loc = [...new Set([main, ...others].filter(Boolean))].join(' · ');
      const link = `https://${host}/job/${id}`;
      return {
        source: 'personio', externalId: `${token}:${id}`, url: link, applyUrl: link, official: true,
        company: { name: companyName || token }, title: decodeEntities(tag(p, 'name')), location: loc, country: countryFrom(loc),
        contract: contractOf(`${tag(p, 'employmentType')} ${tag(p, 'recruitingCategory')} ${tag(p, 'name')}`) || (/permanent/i.test(tag(p, 'employmentType')) ? 'permanent' : /intern/i.test(tag(p, 'employmentType')) ? 'internship' : null),
        remote: remoteOf(`${tag(p, 'name')} ${text.slice(0, 1500)}`), seniority: SENIORITY_MAP[(tag(p, 'seniority') || '').toLowerCase()] || null,
        descriptionText: text, publishedAt: tag(p, 'createdAt') || null, atsType: 'personio', atsRef: { host, id },
      };
    }), { complete: true });
  },
};

/* ───────────── Workday — the public CXS endpoint used by the career site itself ───────────── */
const WD_MAX_LIST = 200;
const WD_MAX_DETAILS = 60;
export const workday: SourceConnector = {
  id: 'workday', label: 'Workday', kind: 'career_site', status: 'active', enabled: true,
  requires: 'Endpoint public du site carrière Workday, uniquement si le robots.txt du site l\'autorise ; volume limité par passage. Token : tenant.wdN/site[?q=mots-clés]',
  async fetchBoard(token, companyName) {
    const [hostPart, rest] = token.split('/');
    const [site, query] = (rest || '').split('?q=');
    const tenant = hostPart.split('.')[0];
    const base = `https://${hostPart}.myworkdayjobs.com`;
    const listUrl = `${base}/wday/cxs/${tenant}/${site}/jobs`;
    if (!(await allowedByRobots(listUrl))) throw new Error('robots_disallow');
    const posts: any[] = [];
    let total = 0;
    for (let offset = 0; offset < WD_MAX_LIST; offset += 20) {
      const r = JSON.parse((await politeText(listUrl, { method: 'POST', body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText: decodeURIComponent(query || '') }), headers: { 'content-type': 'application/json' }, conditional: false })).body);
      if (offset === 0) total = r.total || 0; // Workday only reports the total on the first page
      posts.push(...(r.jobPostings || []).filter((p: any) => p.externalPath));
      if (!r.jobPostings?.length || offset + 20 >= total) break;
    }
    const details = await pool(posts.slice(0, WD_MAX_DETAILS), 1, (p) => politeJSON(`${base}/wday/cxs/${tenant}/${site}${p.externalPath}`).catch(() => null));
    const ok = posts.map((p, i) => ({ p, d: details[i] })).filter((x) => x.d);
    // Postings listed but not detailed this run (volume cap / transient error) are still "seen": keyed by their
    // requisition id (bulletFields[0] on Workday lists), which is also what the detail exposes as jobReqId.
    const listedIds = posts.map((p) => `${tenant}:${(p.bulletFields || [])[0] || p.externalPath}`);
    return listing(ok.map(({ p, d }): RawPosting => {
      const info = d.jobPostingInfo || {};
      const text = stripHtml(decodeEntities(info.jobDescription || ''));
      const loc = [info.location, ...(info.additionalLocations || [])].filter(Boolean).join(' · ');
      const url = info.externalUrl || `${base}/${site}${p.externalPath}`;
      return {
        source: 'workday', externalId: `${tenant}:${info.jobReqId || info.id || p.externalPath}`, url, applyUrl: url, official: true,
        company: { name: companyName || d.hiringOrganization?.name || tenant }, title: info.title, location: loc, country: normalizeCountry(info.country?.descriptor) || countryFrom(loc),
        contract: contractOf(`${info.timeType || ''} ${info.title}`) || (/full/i.test(info.timeType || '') ? 'permanent' : null),
        remote: remoteOf(`${info.remoteType || ''} ${text.slice(0, 2000)}`), descriptionText: text, publishedAt: info.startDate || null,
        atsType: 'workday', atsRef: { tenant, site, path: p.externalPath },
      };
    }), { listedIds, complete: posts.length >= total });
  },
};

/* ───────────── Company career site — schema.org JobPosting, robots.txt-compliant ───────────── */
const CS_MAX_PAGES = 40;
const JOB_LINK = /(\/jobs?\/|\/offres?[-/]|\/careers?\/[^/]+|\/postes?\/|\/emplois?\/|\/position|\/vacanc|\/opportunit|\/job-|\/o\/)/i;
export const careersite: SourceConnector = {
  id: 'careersite', label: 'Site carrière (JSON-LD)', kind: 'career_site', status: 'active', enabled: true,
  requires: 'Pages publiques du site carrière de l\'entreprise ; données schema.org JobPosting publiées pour Google for Jobs. Respect du robots.txt, même domaine uniquement, 40 pages max par passage.',
  async fetchBoard(token, companyName) {
    const start = token.startsWith('http') ? token : `https://${token}`;
    const origin = new URL(start).origin;
    if (!(await allowedByRobots(start))) throw new Error('robots_disallow');
    const seen = new Set<string>();
    const queue: string[] = [start];
    // Sitemaps announced in robots.txt are the employer's own list of pages.
    const rules = await robotsFor(origin);
    if (typeof rules === 'object') {
      for (const sm of rules.sitemaps.slice(0, 3)) {
        // Only the site's own sitemaps (a robots.txt could point anywhere).
        if (!sm.startsWith(origin)) continue;
        try {
          const { body } = await politeText(sm, { accept: 'application/xml', retries: 0 });
          for (const m of body.matchAll(/<loc>([^<]+)<\/loc>/g)) if (JOB_LINK.test(m[1]) && m[1].startsWith(origin)) queue.push(m[1].trim());
        } catch {}
      }
    }
    const out = new Map<string, RawPosting>();
    while (queue.length && seen.size < CS_MAX_PAGES) {
      const url = queue.shift()!;
      if (seen.has(url)) continue;
      seen.add(url);
      if (!(await allowedByRobots(url))) continue;
      let html = '';
      try {
        html = (await politeText(url, { accept: 'text/html', retries: 0, timeoutMs: 15000 })).body;
      } catch {
        continue;
      }
      for (const jp of extractJobPostings(html)) {
        const raw = jobPostingToRaw(jp, url, 'careersite', 'careersite');
        if (raw) {
          raw.company.name = companyName || raw.company.name;
          raw.externalId = `${new URL(origin).host}:${raw.externalId}`;
          out.set(raw.externalId, raw);
        }
      }
      if (url === start || seen.size < 4) {
        for (const m of html.matchAll(/href=["']([^"'#]+)["']/g)) {
          try {
            const abs = new URL(decodeEntities(m[1]), url).toString();
            if (abs.startsWith(origin) && JOB_LINK.test(abs) && !seen.has(abs)) queue.push(abs);
          } catch {}
        }
      }
    }
    // A bounded crawl is never a full listing: absence here proves nothing. Expiry of these offers is decided by
    // re-checking each offer's own URL (see verifyDueJobs in agents/scout.ts).
    return listing([...out.values()], { complete: false });
  },
};

/* ───────────── France Travail — official API "Offres d'emploi v2" ───────────── */
let ftToken: { value: string; exp: number } | null = null;
async function franceTravailToken() {
  if (ftToken && ftToken.exp > Date.now() + 30_000) return ftToken.value;
  const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: process.env.FRANCE_TRAVAIL_CLIENT_ID || '', client_secret: process.env.FRANCE_TRAVAIL_CLIENT_SECRET || '', scope: 'api_offresdemploiv2 o2dsoffre' });
  const r = await fetch('https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA }, body, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`france_travail_auth_${r.status}`);
  const j: any = await r.json();
  ftToken = { value: j.access_token, exp: Date.now() + (j.expires_in || 1200) * 1000 };
  return ftToken.value;
}
const FT_CONTRACT: Record<string, string> = { permanent: 'CDI', fixed_term: 'CDD', internship: 'MIS', apprenticeship: 'CDD', freelance: 'LIB' };
export const franceTravail: SourceConnector = {
  id: 'france_travail', label: 'France Travail', kind: 'official_api',
  status: process.env.FRANCE_TRAVAIL_CLIENT_ID && process.env.FRANCE_TRAVAIL_CLIENT_SECRET ? 'active' : 'needs_credentials',
  enabled: !!(process.env.FRANCE_TRAVAIL_CLIENT_ID && process.env.FRANCE_TRAVAIL_CLIENT_SECRET),
  requires: 'API officielle « Offres d\'emploi v2 » : créer une application sur francetravail.io, puis définir FRANCE_TRAVAIL_CLIENT_ID et FRANCE_TRAVAIL_CLIENT_SECRET.',
  async search(q) {
    const token = await franceTravailToken();
    const params = new URLSearchParams({ range: '0-149', sort: '1' });
    if (q.keywords) params.set('motsCles', q.keywords.slice(0, 100));
    const ct = (q.contracts || []).map((c) => FT_CONTRACT[c]).filter(Boolean);
    if (ct.length) params.set('typeContrat', [...new Set(ct)].join(','));
    if (q.location && /^\d{5}$/.test(q.location)) params.set('commune', q.location);
    const r = await fetch(`https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search?${params}`, { headers: { authorization: `Bearer ${token}`, accept: 'application/json', 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
    if (r.status === 204) return [];
    if (!r.ok) throw new Error(`france_travail_${r.status}`);
    const data: any = await r.json();
    return (data.resultats || []).map((o: any): RawPosting => {
      const apply = o.origineOffre?.urlOrigine || o.contact?.urlPostulation || `https://candidat.francetravail.fr/offres/recherche/detail/${o.id}`;
      const partner = (o.origineOffre?.partenaires || [])[0];
      return {
        source: 'france_travail', externalId: String(o.id), url: `https://candidat.francetravail.fr/offres/recherche/detail/${o.id}`, applyUrl: apply,
        official: !partner, company: { name: o.entreprise?.nom || 'Entreprise non communiquée', description: o.entreprise?.description || null, logoUrl: o.entreprise?.logo || null },
        title: o.intitule, location: o.lieuTravail?.libelle?.replace(/^\d+\s*-\s*/, '') || '', country: 'France',
        contract: o.typeContrat === 'CDI' ? 'permanent' : o.typeContrat === 'CDD' ? 'fixed_term' : o.typeContrat === 'MIS' ? 'fixed_term' : contractOf(`${o.typeContratLibelle} ${o.intitule}`),
        remote: remoteOf(o.description || ''), salary: o.salaire?.libelle ? { min: null, max: null, currency: 'EUR', text: o.salaire.libelle } : null,
        descriptionText: o.description || '', publishedAt: o.dateCreation || null, atsType: 'unknown', atsRef: { ftId: o.id },
      };
    });
  },
};

/* ───────────── Platforms we do NOT collect from (no API we may use; terms forbid scraping) ───────────── */
const partner = (id: string, label: string, requires: string, status: 'needs_partnership' | 'not_allowed' = 'needs_partnership'): SourceConnector => ({ id, label, kind: 'partner', status, enabled: false, requires });
export const gatedSources: SourceConnector[] = [
  partner('linkedin', 'LinkedIn Jobs', 'Programme partenaire LinkedIn Talent Solutions. Les conditions d\'utilisation interdisent la collecte automatisée.'),
  partner('indeed', 'Indeed', 'Partenariat Indeed (le programme Publisher est fermé). Collecte automatisée interdite par les conditions d\'utilisation.'),
  partner('wttj', 'Welcome to the Jungle', 'Partenariat WTTJ / Welcome Kit (clé API côté recruteur). Pas d\'API publique de lecture.'),
  partner('jobteaser', 'JobTeaser', 'Partenariat avec JobTeaser ou avec l\'école de l\'utilisateur. Accès réservé aux comptes étudiants.'),
  partner('apec', 'Apec', 'Partenariat / flux autorisé par l\'Apec. Pas d\'API publique de lecture.'),
  partner('successfactors', 'SAP SuccessFactors', 'Flux autorisé par chaque employeur (pas d\'API publique commune). Les offres publiées en JSON-LD sont lues via « Site carrière ».'),
  franceTravail,
].filter((c) => c.status !== 'active');

export const CONNECTORS: SourceConnector[] = [greenhouse, lever, ashby, smartrecruiters, teamtailor, recruitee, personio, workday, careersite, franceTravail, lba, adzuna, ...gatedSources.filter((g) => !['france_travail', 'lba', 'adzuna'].includes(g.id))];
/** Board-based connectors by id (back-compat export). */
export const boardConnectors: Record<string, SourceConnector> = Object.fromEntries(CONNECTORS.filter((c) => c.fetchBoard).map((c) => [c.id, c]));

/**
 * Default public boards: official ATS boards of employers hiring in France, each verified live
 * (December 2026). `domain` is the employer's official site, used only to fetch its logo.
 */
export const DEFAULT_BOARDS: { ats: string; token: string; company: string; domain?: string }[] = [
  { ats: 'ashby', token: 'alan', company: 'Alan', domain: 'alan.com' },
  { ats: 'ashby', token: 'qonto', company: 'Qonto', domain: 'qonto.com' },
  { ats: 'ashby', token: 'pennylane', company: 'Pennylane', domain: 'pennylane.com' },
  { ats: 'ashby', token: 'doctolib', company: 'Doctolib', domain: 'doctolib.fr' },
  { ats: 'ashby', token: 'backmarket', company: 'Back Market', domain: 'backmarket.fr' },
  { ats: 'ashby', token: 'ledger', company: 'Ledger', domain: 'ledger.com' },
  { ats: 'ashby', token: 'alma', company: 'Alma', domain: 'getalma.eu' },
  { ats: 'ashby', token: 'owkin', company: 'Owkin', domain: 'owkin.com' },
  { ats: 'ashby', token: 'photoroom', company: 'Photoroom', domain: 'photoroom.com' },
  { ats: 'ashby', token: 'dust', company: 'Dust', domain: 'dust.tt' },
  { ats: 'ashby', token: 'lemlist', company: 'lemlist', domain: 'lemlist.com' },
  { ats: 'ashby', token: 'voodoo', company: 'Voodoo', domain: 'voodoo.io' },
  { ats: 'ashby', token: 'sorare', company: 'Sorare', domain: 'sorare.com' },
  { ats: 'greenhouse', token: 'mirakl', company: 'Mirakl', domain: 'mirakl.com' },
  { ats: 'greenhouse', token: 'dataiku', company: 'Dataiku', domain: 'dataiku.com' },
  { ats: 'greenhouse', token: 'algolia', company: 'Algolia', domain: 'algolia.com' },
  { ats: 'greenhouse', token: 'datadog', company: 'Datadog', domain: 'datadoghq.com' },
  { ats: 'greenhouse', token: 'shifttechnology', company: 'Shift Technology', domain: 'shift-technology.com' },
  { ats: 'greenhouse', token: 'ivalua', company: 'Ivalua', domain: 'ivalua.com' },
  { ats: 'greenhouse', token: 'artefact', company: 'Artefact', domain: 'artefact.com' },
  { ats: 'greenhouse', token: 'sumup', company: 'SumUp', domain: 'sumup.com' },
  { ats: 'lever', token: 'swile', company: 'Swile', domain: 'swile.co' },
  { ats: 'lever', token: 'blablacar', company: 'BlaBlaCar', domain: 'blablacar.com' },
  { ats: 'lever', token: 'contentsquare', company: 'Contentsquare', domain: 'contentsquare.com' },
  { ats: 'lever', token: 'malt', company: 'Malt', domain: 'malt.com' },
  { ats: 'lever', token: 'agicap', company: 'Agicap', domain: 'agicap.com' },
  { ats: 'lever', token: 'brevo', company: 'Brevo', domain: 'brevo.com' },
  { ats: 'lever', token: 'pigment', company: 'Pigment', domain: 'pigment.com' },
  { ats: 'teamtailor', token: 'payfit', company: 'PayFit', domain: 'payfit.com' },
  { ats: 'teamtailor', token: 'deezer', company: 'Deezer', domain: 'deezer.com' },
  { ats: 'teamtailor', token: 'yousign', company: 'Yousign', domain: 'yousign.com' },
  { ats: 'teamtailor', token: 'ornikar', company: 'Ornikar', domain: 'ornikar.com' },
  { ats: 'teamtailor', token: 'skello', company: 'Skello', domain: 'skello.io' },
  { ats: 'teamtailor', token: 'botify', company: 'Botify', domain: 'botify.com' },
  { ats: 'teamtailor', token: 'shine', company: 'Shine', domain: 'shine.fr' },
  { ats: 'teamtailor', token: 'indy', company: 'Indy', domain: 'indy.fr' },
  { ats: 'teamtailor', token: 'homa', company: 'Homa', domain: 'homagames.com' },
  { ats: 'recruitee', token: 'livestorm', company: 'Livestorm', domain: 'livestorm.co' },
  { ats: 'smartrecruiters', token: 'believe', company: 'Believe', domain: 'believe.com' },
  // Workday: France-based roles only (keyword filter of the public career site), volume-capped per run.
  { ats: 'workday', token: 'nvidia.wd5/NVIDIAExternalCareerSite?q=France', company: 'NVIDIA', domain: 'nvidia.com' },
];
