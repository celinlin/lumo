import crypto from 'node:crypto';
import type { Job } from '../../../shared/types';
import { UA } from '../../sources/http';
import { SANDBOX_JOBS } from '../../routes/sandbox';
import { classifyCheckbox } from './agreements';

/**
 * The recruiter's own questions, read BEFORE authorization from the official form, so the dossier the user
 * validates already contains every answer that will be sent (no surprise question at submit time).
 * Greenhouse: public Job Board API (?questions=true) · Lever: hosted form HTML · Ashby: public posting GraphQL ·
 * sandbox: the local test ATS. Best effort: on any failure we return [] and the runner still pauses on unknown questions.
 */
export interface FormQuestion { key: string; question: string; required: boolean; type: 'text' | 'textarea' | 'select' | 'yes_no' | 'file' | 'other'; options?: string[] }

/** Question families Lumo can answer from the user's validated answers (shared with the runner). */
export const KEY_HINTS: Record<string, RegExp> = {
  why_company: /(why .*(join|work|company|us)|pourquoi .*(rejoindre|entreprise|nous))/i,
  why_role: /(why .*(role|position|job)|pourquoi .*(poste|ce r[oô]le))/i,
  relevant_experience: /(relevant experience|exp[ée]riences? pertinentes?|tell us about your experience)/i,
  availability: /(start date|can you start|when (could|can|would) you (start|join)|available|availability|notice period|disponibilit|date de d[ée]but|pr[ée]avis|commencer)/i,
  work_authorization: /(authori[sz]ed to work|eligible to work|right to work|work permit|autorisation de travail|permis de travail|autoris\S*\s+(à|a)\s+travailler)/i,
  salary_expectations: /(salary|compensation|pr[ée]tentions?|r[ée]mun[ée]ration|salaire)/i,
  linkedin: /linkedin/i,
};

/** Same key scheme as the runner uses for questions discovered at submit time, so answers line up. */
export const customKey = (label: string) => `custom:${crypto.createHash('sha1').update(label.replace(/\s*\*\s*$/, '').trim()).digest('hex').slice(0, 10)}`;

/** Identity / document fields filled from the profile, never asked to the user as "questions". */
const IDENTITY = /^(preferred |legal )?(first |last |full |given |family )?name$|current location|^(pr[ée]nom|nom)( de famille)?$|e-?mail|phone|t[ée]l[ée]phone|resume|^cv\b|cover letter|lettre de motivation|linkedin|website|portfolio|github|^location$|^city$|^ville$|current (company|employer)|^name$/i;

const OTHER_COUNTRIES = /\b(uk|u\.k\.|united kingdom|england|britain|us|u\.s\.|usa|united states|america|canada|australia|ireland|germany|deutschland|netherlands|spain|italy|switzerland|singapore|india|japan|brazil|mexico|israel|uae|dubai|royaume-uni|etats-unis|états-unis|allemagne|pays-bas|espagne|italie|suisse)\b/i;
/** Work authorization is country-specific: an answer about France/EU never answers "…to work in the UK/US…". */
export function mentionsOtherCountry(label: string) {
  return OTHER_COUNTRIES.test(label) && !/\b(france|french|fran[cç]ais|eu|european union|union europ[ée]enne)\b/i.test(label);
}

/** Family of a question whose validated standard answer may be reused, or null when it must be asked as such. */
/**
 * Acknowledgements ("I certify the information is accurate", "J'accepte…"): the user gives them by authorizing; shown in
 * the dossier as such, legal ones (arbitration, background check, non-compete…) flagged. A box that states a fact about
 * the candidate ("I am authorized to work…", "I am 18 or older"), a fee or a marketing opt-in is NOT a consent: it stays
 * a question for the user (see agreements.ts).
 */
export const CONSENT = { test: (label: string) => classifyCheckbox(label).kind === 'agreement' };

export function familyOf(label: string): string | null {
  if (KEY_HINTS.work_authorization.test(label) && (mentionsOtherCountry(label) || /sponsor/i.test(label))) return null;
  for (const [k, re] of Object.entries(KEY_HINTS)) if (re.test(label)) return k;
  return null;
}

async function getJson(url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { 'user-agent': UA, accept: 'application/json', ...(init.headers || {}) }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`http_${r.status}`);
  return r.json();
}

async function greenhouse(ref: any): Promise<FormQuestion[]> {
  const j: any = await getJson(`https://boards-api.greenhouse.io/v1/boards/${ref.board}/jobs/${ref.jobId}?questions=true`);
  const out: FormQuestion[] = [];
  for (const q of j.questions || []) {
    const f = (q.fields || [])[0];
    if (!f || ['first_name', 'last_name', 'email', 'phone', 'resume', 'resume_text', 'cover_letter', 'cover_letter_text'].includes(f.name)) continue;
    const label = String(q.label || '').trim();
    if (!label || IDENTITY.test(label)) continue;
    const type = f.type === 'input_file' ? 'file' : f.type === 'textarea' ? 'textarea' : /multi_value/.test(f.type) ? ((f.values || []).length === 2 && (f.values || []).every((v: any) => /^(yes|no|oui|non)$/i.test(v.label)) ? 'yes_no' : 'select') : 'text';
    out.push({ key: customKey(label), question: label, required: !!q.required, type, options: (f.values || []).map((v: any) => String(v.label)) });
  }
  // EEO / demographic questions are voluntary and never answered by Lumo.
  return out;
}

async function lever(ref: any, applyUrl: string): Promise<FormQuestion[]> {
  const url = applyUrl.replace(/\/$/, '').replace(/\/apply$/, '') + '/apply';
  const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`http_${r.status}`);
  const html = await r.text();
  const out: FormQuestion[] = [];
  for (const m of html.matchAll(/<li class="application-question[^"]*"[\s\S]*?<\/li>/g)) {
    const block = m[0];
    const raw = block.match(/<div class="application-label[^"]*">([\s\S]*?)<\/div>\s*<div class="application-field/)?.[1] || '';
    const label = raw.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/[✱*]/g, '').replace(/\s+/g, ' ').trim();
    if (!label || IDENTITY.test(label)) continue;
    const required = /required|✱/.test(block);
    const type = /<textarea/.test(block) ? 'textarea' : /<select/.test(block) ? 'select' : /type="radio"/.test(block) ? 'yes_no' : /type="file"/.test(block) ? 'file' : 'text';
    out.push({ key: customKey(label), question: label, required, type });
  }
  void ref;
  return out;
}

async function ashby(ref: any): Promise<FormQuestion[]> {
  const body = {
    operationName: 'ApiJobPosting',
    variables: { organizationHostedJobsPageName: ref.org, jobPostingId: ref.jobId },
    query: 'query ApiJobPosting($organizationHostedJobsPageName: String!, $jobPostingId: String!) { jobPosting(organizationHostedJobsPageName: $organizationHostedJobsPageName, jobPostingId: $jobPostingId) { applicationForm { sections { fieldEntries { ... on FormFieldEntry { isRequired field } } } } } }',
  };
  const j: any = await getJson('https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobPosting', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const out: FormQuestion[] = [];
  for (const s of j?.data?.jobPosting?.applicationForm?.sections || []) {
    for (const e of s.fieldEntries || []) {
      const f = e.field || {};
      const label = String(f.title || '').trim();
      if (!label || /^_systemfield_/.test(f.path || '') || IDENTITY.test(label)) continue;
      const type = f.type === 'LongText' ? 'textarea' : f.type === 'Boolean' ? 'yes_no' : f.type === 'ValueSelect' || f.type === 'MultiValueSelect' ? 'select' : f.type === 'File' ? 'file' : 'text';
      out.push({ key: customKey(label), question: label, required: !!e.isRequired, type, options: (f.selectableValues || []).map((v: any) => String(v.label)) });
    }
  }
  return out;
}

export async function formQuestions(job: Pick<Job, 'atsType' | 'applyUrl'> & { atsRef?: any }, ref: any): Promise<FormQuestion[]> {
  try {
    if (job.atsType === 'sandbox') {
      const slug = ref?.slug || job.applyUrl.split('/').pop();
      const sj = SANDBOX_JOBS[slug];
      return (sj?.questions || []).map((q) => ({ key: customKey(q.label), question: q.label, required: q.required, type: q.type, options: q.options }));
    }
    if (job.atsType === 'greenhouse' && ref?.board && ref?.jobId) return await greenhouse(ref);
    if (job.atsType === 'lever' && /jobs\.lever\.co/.test(job.applyUrl)) return await lever(ref, job.applyUrl);
    if (job.atsType === 'ashby' && ref?.org && ref?.jobId) return await ashby(ref);
  } catch {
    /* unreachable form: the runner still stops on any unknown question */
  }
  return [];
}
