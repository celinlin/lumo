import crypto from 'node:crypto';
import { q, uid, json } from '../db';
import type { RawPosting } from '../sources/types';
import type { Job } from '../../shared/types';
import { extractSkills, norm, displayTerm, seniorityOf } from './ontology';
import { analyzeJob } from './writer';
import { normalizeCountry, countryFromLocation } from '../sources/geo';
import { probeUrl } from '../sources/http';
import { allowedByRobots } from '../sources/robots';
import { extractJobPostings } from '../sources/jsonld';

/**
 * Deduplication Engine.
 * Key = normalised company + normalised title + normalised city + contract.
 * Second pass: same company + similar title + ≥0.82 shingle similarity of descriptions → same job.
 * Two postings with different titles or different cities are never merged.
 * Official employer sources win as the "apply" target.
 */
export function normalizeCompany(name: string) {
  return norm(name).replace(/\b(sas|sa|sarl|inc|ltd|gmbh|llc|group|groupe|france)\b/g, '').replace(/\s+/g, ' ').trim();
}
function normTitle(t: string) {
  return norm(t).replace(/\b(h\/f|f\/h|m\/f|f\/m|h f|f h|w\/m\/d|m w d|cdi|cdd|stage|internship)\b/g, '').replace(/[()\-–|]/g, ' ').replace(/\s+/g, ' ').trim();
}
function normCity(l: string) {
  return norm(l.split(/[,;|/]/)[0] || '').replace(/\b(france|ile de france|idf|hybrid|remote)\b/g, '').trim();
}
export function fingerprint(p: Pick<RawPosting, 'company' | 'title' | 'location' | 'contract'>) {
  const key = [normalizeCompany(p.company.name), normTitle(p.title), normCity(p.location), p.contract || ''].join('|');
  return crypto.createHash('sha1').update(key).digest('hex');
}
function shingles(t: string, k = 5) {
  const w = norm(t).split(' ').filter(Boolean);
  const s = new Set<string>();
  for (let i = 0; i + k <= w.length && s.size < 3000; i++) s.add(w.slice(i, i + k).join(' '));
  return s;
}
export function similarity(a: string, b: string) {
  const A = shingles(a), B = shingles(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

export function upsertCompany(c: RawPosting['company']) {
  const n = normalizeCompany(c.name) || norm(c.name);
  const existing = q.get<any>('SELECT * FROM companies WHERE normalized=?', [n]);
  if (existing) {
    q.run('UPDATE companies SET domain=COALESCE(domain,?), logo_url=COALESCE(logo_url,?), description=COALESCE(description,?) WHERE id=?', [c.domain ?? null, c.logoUrl ?? null, c.description ?? null, existing.id]);
    return existing.id as string;
  }
  const id = uid('co_');
  q.run('INSERT INTO companies (id,name,normalized,domain,logo_url,description) VALUES (?,?,?,?,?,?)', [id, c.name, n, c.domain ?? null, c.logoUrl ?? null, c.description ?? null]);
  return id;
}

/** What changes for a candidate when an offer is edited at the source. Volatile fields (dates) excluded. */
export function contentHash(p: Pick<RawPosting, 'title' | 'descriptionText' | 'location' | 'contract' | 'remote' | 'salary' | 'applyUrl'>) {
  const key = [norm(p.title), norm(p.descriptionText).slice(0, 20000), norm(p.location), p.contract || '', p.remote || '', p.salary?.min ?? '', p.salary?.max ?? '', p.salary?.text ?? '', p.applyUrl].join('|');
  return crypto.createHash('sha1').update(key).digest('hex');
}

export function logJobEvent(jobId: string, kind: 'created' | 'updated' | 'expired' | 'reopened' | 'merged', boardId?: string | null, detail?: any) {
  q.run('INSERT INTO job_events (id,job_id,board_id,kind,detail) VALUES (?,?,?,?,?)', [uid('je_'), jobId, boardId ?? null, kind, detail ?? null]);
}

export interface UpsertResult { jobId: string; created: boolean; updated?: boolean; reopened?: boolean; mergedInto?: string }

function missionsOf(p: RawPosting): string[] {
  try {
    return analyzeJob({ descriptionText: p.descriptionText } as Job).missions.slice(0, 6);
  } catch {
    return [];
  }
}

/**
 * Insert or refresh one posting. Detects: new · modified (content hash) · re-opened (was expired) · duplicate of
 * an existing job (merged as an extra source). Never overwrites a field with an empty value from a poorer source.
 */
export function upsertPosting(p: RawPosting, ownerUserId: string | null = null, boardId: string | null = null): UpsertResult {
  // One spelling per country ("FR", "France, Metropolitan", "Paris" → "France"): hard location criteria rely on it.
  p.country = normalizeCountry(p.country) || countryFromLocation(p.location) || null;
  const hash = contentHash(p);
  const seniority = p.seniority || seniorityOf(p.title, p.descriptionText);
  // 1. Same source + external id → refresh, detect modification / re-opening
  const src = q.get<any>('SELECT s.job_id, s.content_hash AS source_hash, j.content_hash, j.status FROM job_sources s JOIN jobs j ON j.id=s.job_id WHERE s.source=? AND s.external_id=?', [p.source, p.externalId]);
  if (src) {
    const reopened = src.status === 'expired';
    // Change detection is per source posting: two postings merged into one job (same offer listed twice on a
    // board) must not flip the job back and forth between their texts on every run.
    const previous = src.source_hash ?? src.content_hash;
    const changed = !!previous && previous !== hash && src.content_hash !== hash;
    if (changed) {
      q.run(
        `UPDATE jobs SET title=?, description=?, location=?, contract=COALESCE(?,contract), remote=COALESCE(?,remote), salary_min=COALESCE(?,salary_min), salary_max=COALESCE(?,salary_max),
         salary_currency=COALESCE(?,salary_currency), salary_text=COALESCE(?,salary_text), apply_url=?, skills=?, missions=?, seniority=?, content_hash=?, updated_at=datetime('now') WHERE id=?`,
        [p.title, p.descriptionText, p.location || '', p.contract ?? null, p.remote ?? null, p.salary?.min ?? null, p.salary?.max ?? null, p.salary?.currency ?? null, p.salary?.text ?? null, p.applyUrl || p.url,
          extractSkills(`${p.title}\n${p.descriptionText}`).slice(0, 20), missionsOf(p), seniority, hash, src.job_id],
      );
      logJobEvent(src.job_id, 'updated', boardId);
    } else if (!src.content_hash) q.run('UPDATE jobs SET content_hash=?, seniority=COALESCE(seniority,?), missions=CASE WHEN missions IS NULL OR missions=\'[]\' THEN ? ELSE missions END WHERE id=?', [hash, seniority, missionsOf(p), src.job_id]);
    q.run("UPDATE jobs SET last_checked_at=datetime('now'), status='active', removed_at=NULL, check_failures=0, board_id=COALESCE(board_id,?), country=COALESCE(?,country) WHERE id=?", [boardId, p.country, src.job_id]);
    q.run("UPDATE job_sources SET fetched_at=datetime('now'), url=?, content_hash=? WHERE source=? AND external_id=?", [p.url || p.applyUrl, hash, p.source, p.externalId]);
    if (reopened) logJobEvent(src.job_id, 'reopened', boardId);
    return { jobId: src.job_id, created: false, updated: !!changed, reopened };
  }
  const fp = fingerprint(p);
  let target = q.get<any>('SELECT id, ats_type FROM jobs WHERE fingerprint=?', [fp]);
  if (!target) {
    // 2. Semantic pass, scoped to same company & same normalised title
    const companyId = q.get<any>('SELECT id FROM companies WHERE normalized=?', [normalizeCompany(p.company.name)])?.id;
    if (companyId) {
      const cands = q.all<any>('SELECT id,title,location,description,ats_type FROM jobs WHERE company_id=?', [companyId]);
      for (const c of cands) {
        if (normTitle(c.title) !== normTitle(p.title)) continue;
        if (normCity(c.location) && normCity(p.location) && normCity(c.location) !== normCity(p.location)) continue;
        if (similarity(c.description, p.descriptionText) >= 0.82) {
          target = c;
          break;
        }
      }
    }
  }
  if (target) {
    q.run('INSERT OR IGNORE INTO job_sources (id,job_id,source,external_id,url,content_hash) VALUES (?,?,?,?,?,?)', [uid('js_'), target.id, p.source, p.externalId, p.url || p.applyUrl, hash]);
    // The employer's own ATS / career site wins as the place to apply.
    if (p.official && (target.ats_type === 'unknown' || !target.ats_type || target.ats_type === 'careersite')) {
      q.run('UPDATE jobs SET apply_url=?, ats_type=?, ats_ref=? WHERE id=?', [p.applyUrl, p.atsType, p.atsRef || {}, target.id]);
    }
    q.run("UPDATE jobs SET last_checked_at=datetime('now'), status='active', removed_at=NULL, check_failures=0 WHERE id=?", [target.id]);
    logJobEvent(target.id, 'merged', boardId, { source: p.source, externalId: p.externalId });
    return { jobId: target.id, created: false, mergedInto: target.id };
  }
  const companyId = upsertCompany(p.company);
  const id = uid('jb_');
  const skills = extractSkills(`${p.title}\n${p.descriptionText}`).slice(0, 20);
  q.run(
    `INSERT INTO jobs (id,fingerprint,company_id,title,location,country,contract,remote,salary_min,salary_max,salary_currency,salary_text,description,skills,published_at,apply_url,ats_type,ats_ref,is_demo,owner_user_id,
       seniority,missions,content_hash,first_seen_at,updated_at,board_id)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'),datetime('now'),?)`,
    [id, fp, companyId, p.title, p.location || '', p.country ?? null, p.contract ?? null, p.remote ?? null, p.salary?.min ?? null, p.salary?.max ?? null, p.salary?.currency ?? null, p.salary?.text ?? null,
      p.descriptionText, skills, p.publishedAt ?? null, p.applyUrl || p.url, p.atsType, p.atsRef || {}, !!p.isDemo, ownerUserId, seniority, missionsOf(p), hash, boardId],
  );
  q.run('INSERT INTO job_sources (id,job_id,source,external_id,url,content_hash) VALUES (?,?,?,?,?,?)', [uid('js_'), id, p.source, p.externalId, p.url || p.applyUrl, hash]);
  logJobEvent(id, 'created', boardId);
  return { jobId: id, created: true };
}

/**
 * Offers that disappeared from an official source are expired (they can re-open later).
 * `seen` must hold every id of the board's FULL listing (incl. ids listed but not detailed this run).
 */
export function expireMissing(source: string, idPrefix: string, seen: Set<string>, boardId: string | null) {
  const rows = q.all<any>("SELECT js.job_id, js.external_id FROM job_sources js JOIN jobs j ON j.id=js.job_id WHERE js.source=? AND js.external_id LIKE ? AND j.status!='expired'", [source, `${idPrefix}%`]);
  let n = 0;
  for (const r of rows) {
    if (seen.has(r.external_id)) continue;
    // Still listed by another active source? Then it isn't gone.
    const other = q.get<any>("SELECT 1 FROM job_sources WHERE job_id=? AND source!=? AND fetched_at > datetime('now','-2 days')", [r.job_id, source]);
    if (other) continue;
    q.run("UPDATE jobs SET status='expired', removed_at=datetime('now'), last_checked_at=datetime('now') WHERE id=?", [r.job_id]);
    logJobEvent(r.job_id, 'expired', boardId);
    n++;
  }
  return n;
}

/** Human names of sources, shown with every offer ("Source : Greenhouse"). */
export const SOURCE_LABELS: Record<string, string> = {
  greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby', smartrecruiters: 'SmartRecruiters', teamtailor: 'Teamtailor', recruitee: 'Recruitee',
  personio: 'Personio', workday: 'Workday', careersite: 'Site carrière', jsonld: 'Site de l\'employeur', url: 'Lien importé', manual: 'Texte collé',
  france_travail: 'France Travail', lba: 'La bonne alternance', adzuna: 'Adzuna', demo: 'Démo', sandbox: 'Démo',
};
/** SQLite "YYYY-MM-DD HH:MM:SS" (UTC) → ISO 8601 with Z, so clients don't read it as local time. */
export const isoUtc = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? `${s.replace(' ', 'T')}Z` : s ?? null);

export function rowToJob(r: any): Job {
  const sources = q.all<any>('SELECT source,url,external_id,fetched_at FROM job_sources WHERE job_id=? ORDER BY fetched_at DESC', [r.id]).map((s) => ({ source: s.source, url: s.url, externalId: s.external_id, fetchedAt: isoUtc(s.fetched_at) as string }));
  const job: Job = {
    id: r.id, title: r.title,
    company: { id: r.company_id, name: r.company_name, logoUrl: r.logo_url, domain: r.domain, description: r.company_description },
    location: r.location, country: r.country, contract: r.contract, remote: r.remote,
    salary: r.salary_min || r.salary_max || r.salary_text ? { min: r.salary_min, max: r.salary_max, currency: r.salary_currency, text: r.salary_text } : null,
    descriptionText: r.description, publishedAt: r.published_at, lastCheckedAt: isoUtc(r.last_checked_at) as string, status: r.status,
    applyUrl: r.apply_url, atsType: r.ats_type, sources, isDemo: !!r.is_demo,
    // Canonical keys are for matching; users see the posting's own wording.
    skills: json<string[]>(r.skills, []).map((s) => displayTerm(s, `${r.title}\n${r.description}`)),
  };
  // Provenance: the primary source = the one that is the apply target (employer's ATS), else the freshest listing.
  const primary = sources.find((s) => s.source === r.ats_type) || sources.find((s) => s.url === r.apply_url) || sources[0];
  // Collector-enriched fields (optional on the shared Job type): missions as written in the posting, level, freshness, provenance.
  return Object.assign(job, {
    missions: json<string[]>(r.missions, []), seniority: r.seniority ?? null, firstSeenAt: isoUtc(r.first_seen_at ?? r.created_at), updatedAt: isoUtc(r.updated_at),
    sourceId: primary?.source ?? null, sourceName: primary ? SOURCE_LABELS[primary.source] || primary.source : null, originalUrl: primary?.url || r.apply_url,
  });
}
export const JOB_SELECT = `SELECT j.*, c.name AS company_name, c.logo_url, c.domain, c.description AS company_description FROM jobs j JOIN companies c ON c.id=j.company_id`;

export function getJob(id: string): Job | null {
  const r = q.get<any>(`${JOB_SELECT} WHERE j.id=?`, [id]);
  return r ? rowToJob(r) : null;
}

/* ───────────── Offer URL verification (expiry of offers no board listing can vouch for) ───────────── */

const GONE_MARKERS = /no longer (accepting|available|open)|this (job|position|posting) (is no longer|has (been )?(closed|expired|filled))|job not found|position has been filled|job (has )?expired|n'est plus (disponible|en ligne|d'actualit)|offre (a été )?pourvue|offre (est )?(expirée|clôturée|fermée)|annonce (a été )?(supprimée|désactivée|expirée)|cette offre n'existe plus|poste (a été )?pourvu/i;

export type UrlVerdict = { verdict: 'active' | 'expired' | 'unknown'; reason: string; httpStatus?: number };

/**
 * Is this offer page still online? robots.txt respected, polite per-host pacing, SSRF-guarded (see probeUrl).
 *  - 404 / 410 → expired · "position filled / plus disponible" in the page → expired
 *  - schema.org JobPosting whose validThrough is past → expired; present and valid → active
 *  - redirect to an error / listing page (Greenhouse ?error=true) → expired
 *  - 2xx otherwise → active · 403 / 429 / 5xx / network / robots → unknown (never expires on doubt)
 */
export async function checkOfferUrl(url: string): Promise<UrlVerdict> {
  if (!/^https?:\/\//.test(url || '')) return { verdict: 'unknown', reason: 'no_url' };
  try {
    if (!(await allowedByRobots(url))) return { verdict: 'unknown', reason: 'robots_disallow' };
    const r = await probeUrl(url);
    if (r.status === 404 || r.status === 410) return { verdict: 'expired', reason: `http_${r.status}`, httpStatus: r.status };
    if (r.status >= 200 && r.status < 300) {
      // Closed ATS postings redirect to the board (Greenhouse: ?error=true, sometimes then on to the employer's site).
      if (r.chain.some((u) => /[?&]error=true\b/.test(u))) return { verdict: 'expired', reason: 'redirected_to_listing', httpStatus: r.status };
      if (redirectedAway(url, r.finalUrl)) return { verdict: 'expired', reason: 'redirected_away', httpStatus: r.status };
      const jp = extractJobPostings(r.body)[0] as any;
      if (jp?.validThrough && !isNaN(Date.parse(jp.validThrough)) && Date.parse(jp.validThrough) < Date.now()) return { verdict: 'expired', reason: 'valid_through_past', httpStatus: r.status };
      if (GONE_MARKERS.test(r.body.replace(/<[^>]+>/g, ' '))) return { verdict: 'expired', reason: 'gone_marker', httpStatus: r.status };
      return { verdict: 'active', reason: jp ? 'jobposting_present' : 'http_ok', httpStatus: r.status };
    }
    return { verdict: 'unknown', reason: `http_${r.status}`, httpStatus: r.status };
  } catch (e: any) {
    return { verdict: 'unknown', reason: String(e?.message || e).slice(0, 80) };
  }
}

/** The offer URL carried a job id, and we landed on a page without it at the root / careers index: the offer is gone. */
function redirectedAway(original: string, final: string) {
  try {
    const a = new URL(original), b = new URL(final);
    const id = (a.pathname + a.search).match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{5,})/i)?.[1];
    if (!id || (b.pathname + b.search).includes(id)) return false;
    return b.pathname.split('/').filter(Boolean).length <= 1;
  } catch {
    return false;
  }
}

/**
 * Store a verification. last_checked_at = last time we CONFIRMED the offer's state (shown to users);
 * last_verify_at = last attempt (scheduling). An uncertain answer never changes the status.
 */
export function recordUrlCheck(jobId: string, v: UrlVerdict) {
  if (v.verdict === 'expired') {
    const was = q.get<any>('SELECT status FROM jobs WHERE id=?', [jobId])?.status;
    q.run("UPDATE jobs SET status='expired', removed_at=COALESCE(removed_at, datetime('now')), last_checked_at=datetime('now'), last_verify_at=datetime('now'), check_failures=0 WHERE id=?", [jobId]);
    if (was !== 'expired') logJobEvent(jobId, 'expired', null, { via: 'url_check', reason: v.reason });
  } else if (v.verdict === 'active') {
    q.run("UPDATE jobs SET status='active', removed_at=NULL, last_checked_at=datetime('now'), last_verify_at=datetime('now'), check_failures=0 WHERE id=?", [jobId]);
  } else {
    q.run("UPDATE jobs SET last_verify_at=datetime('now'), check_failures=COALESCE(check_failures,0)+1 WHERE id=?", [jobId]);
  }
}

/** Re-check a posting is still online. Used before applying (runner) and by the periodic verifier. */
export async function verifyStillOpen(job: Job): Promise<'active' | 'expired' | 'unknown'> {
  if (job.isDemo || job.atsType === 'sandbox') return 'active';
  const v = await checkOfferUrl(job.applyUrl);
  recordUrlCheck(job.id, v);
  return v.verdict;
}
