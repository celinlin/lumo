import crypto from 'node:crypto';
import { q, uid, json } from '../db';
import type { RawPosting } from '../sources/types';
import type { Job } from '../../shared/types';
import { extractSkills, norm, displayTerm } from './ontology';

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

export interface UpsertResult { jobId: string; created: boolean; mergedInto?: string }

export function upsertPosting(p: RawPosting, ownerUserId: string | null = null): UpsertResult {
  // 1. Same source + external id → refresh
  const src = q.get<any>('SELECT job_id FROM job_sources WHERE source=? AND external_id=?', [p.source, p.externalId]);
  if (src) {
    q.run("UPDATE jobs SET last_checked_at=datetime('now'), status='active', description=CASE WHEN length(?)>length(description) THEN ? ELSE description END WHERE id=?", [p.descriptionText, p.descriptionText, src.job_id]);
    q.run("UPDATE job_sources SET fetched_at=datetime('now') WHERE source=? AND external_id=?", [p.source, p.externalId]);
    return { jobId: src.job_id, created: false };
  }
  const fp = fingerprint(p);
  let target = q.get<any>('SELECT id, ats_type FROM jobs WHERE fingerprint=?', [fp]);
  if (!target) {
    // 2. Semantic pass, scoped to same company & same normalised title
    const companyId = q.get<any>('SELECT id FROM companies WHERE normalized=?', [normalizeCompany(p.company.name)])?.id;
    if (companyId) {
      const cands = q.all<any>('SELECT id,title,location,description FROM jobs WHERE company_id=?', [companyId]);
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
    q.run('INSERT OR IGNORE INTO job_sources (id,job_id,source,external_id,url) VALUES (?,?,?,?,?)', [uid('js_'), target.id, p.source, p.externalId, p.url || p.applyUrl]);
    if (p.official && (target.ats_type === 'unknown' || !target.ats_type)) {
      q.run('UPDATE jobs SET apply_url=?, ats_type=?, ats_ref=? WHERE id=?', [p.applyUrl, p.atsType, p.atsRef || {}, target.id]);
    }
    q.run("UPDATE jobs SET last_checked_at=datetime('now') WHERE id=?", [target.id]);
    return { jobId: target.id, created: false, mergedInto: target.id };
  }
  const companyId = upsertCompany(p.company);
  const id = uid('jb_');
  const skills = extractSkills(`${p.title}\n${p.descriptionText}`).slice(0, 20);
  q.run(
    `INSERT INTO jobs (id,fingerprint,company_id,title,location,country,contract,remote,salary_min,salary_max,salary_currency,salary_text,description,skills,published_at,apply_url,ats_type,ats_ref,is_demo,owner_user_id)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, fp, companyId, p.title, p.location || '', p.country ?? null, p.contract ?? null, p.remote ?? null, p.salary?.min ?? null, p.salary?.max ?? null, p.salary?.currency ?? null, p.salary?.text ?? null,
      p.descriptionText, skills, p.publishedAt ?? null, p.applyUrl || p.url, p.atsType, p.atsRef || {}, !!p.isDemo, ownerUserId],
  );
  q.run('INSERT INTO job_sources (id,job_id,source,external_id,url) VALUES (?,?,?,?,?)', [uid('js_'), id, p.source, p.externalId, p.url || p.applyUrl]);
  return { jobId: id, created: true };
}

export function rowToJob(r: any): Job {
  const sources = q.all<any>('SELECT source,url,external_id,fetched_at FROM job_sources WHERE job_id=?', [r.id]).map((s) => ({ source: s.source, url: s.url, externalId: s.external_id, fetchedAt: s.fetched_at }));
  return {
    id: r.id, title: r.title,
    company: { id: r.company_id, name: r.company_name, logoUrl: r.logo_url, domain: r.domain, description: r.company_description },
    location: r.location, country: r.country, contract: r.contract, remote: r.remote,
    salary: r.salary_min || r.salary_max || r.salary_text ? { min: r.salary_min, max: r.salary_max, currency: r.salary_currency, text: r.salary_text } : null,
    descriptionText: r.description, publishedAt: r.published_at, lastCheckedAt: r.last_checked_at, status: r.status,
    applyUrl: r.apply_url, atsType: r.ats_type, sources, isDemo: !!r.is_demo,
    // Canonical keys are for matching; users see the posting's own wording.
    skills: json<string[]>(r.skills, []).map((s) => displayTerm(s, `${r.title}\n${r.description}`)),
  };
}
export const JOB_SELECT = `SELECT j.*, c.name AS company_name, c.logo_url, c.domain, c.description AS company_description FROM jobs j JOIN companies c ON c.id=j.company_id`;

export function getJob(id: string): Job | null {
  const r = q.get<any>(`${JOB_SELECT} WHERE j.id=?`, [id]);
  return r ? rowToJob(r) : null;
}

/** Re-check a posting is still online (cheap HEAD/GET). Used before applying. */
export async function verifyStillOpen(job: Job): Promise<'active' | 'expired' | 'unknown'> {
  if (job.isDemo || job.atsType === 'sandbox') return 'active';
  try {
    const r = await fetch(job.applyUrl, { method: 'GET', redirect: 'follow', headers: { 'user-agent': 'LumoJobAgent/0.1' }, signal: AbortSignal.timeout(12000) });
    let status: 'active' | 'expired' | 'unknown' = 'unknown';
    if (r.status === 404 || r.status === 410) status = 'expired';
    else if (r.ok) {
      const body = (await r.text()).slice(0, 200000);
      status = /no longer (accepting|available)|n'est plus disponible|job not found|position has been filled|offre (a été )?pourvue/i.test(body) ? 'expired' : 'active';
    }
    q.run("UPDATE jobs SET status=?, last_checked_at=datetime('now') WHERE id=?", [status === 'unknown' ? job.status : status, job.id]);
    return status;
  } catch {
    return 'unknown';
  }
}
