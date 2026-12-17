/** Score from which an offer counts as "pertinente" in the feed and recap (internal: ranking / counters only). */
export const RELEVANT_SCORE = 65;
import type { Job, Match, MatchBreakdown, Passport, Preferences, Locale } from '../../shared/types';
import { canonicalSkill, extractSkills, norm, seniorityOf, titleFamily, displayTerm, TRANSFERABLE, sectorsOf, canonicalSector, postingLanguage, requiredLanguages } from './ontology';
import { candidateSkillSet } from './passport';
import { countryFromLocation, countriesIn } from '../sources/geo';
import { q } from '../db';
import { screenEligibility, type EligibilityVerdict } from './eligibility';

/**
 * Hybrid Matching Engine — deterministic, explainable, never a hiring probability.
 *
 *  1. HARD criteria (the user's "must"): excluded companies / sectors, contract type, location & remote acceptance,
 *     a language the posting requires and the candidate doesn't document, minimum salary when marked strict, expired.
 *     A hard-incompatible offer is never recommended — except at most one clearly labelled "exploration" card per
 *     Daily Drop when the miss is small (see `close`).
 *  2. SOFT signals → internal score (sorting only): required/mentioned skills incl. transferable skills (ontology),
 *     experience family, seniority, semantic similarity (local TF-IDF; an LLM re-rank may be layered on top by the
 *     Daily Drop when a key is configured), location, contract, salary, recency, sector wishes, swipe history (decaying).
 *  3. OUTPUT for people: a qualitative tier + short concrete reasons tied to data. The number never leaves the server
 *     through the Daily Drop API (`publicFit`).
 */
const L = (loc: Locale, fr: string, en: string) => (loc === 'fr' ? fr : en);

const CONTRACT_FR: Record<string, [string, string]> = { permanent: ['CDI', 'Permanent'], fixed_term: ['CDD', 'Fixed-term'], internship: ['Stage', 'Internship'], apprenticeship: ['Alternance', 'Apprenticeship'], vie: ['VIE', 'VIE'], freelance: ['Freelance', 'Freelance'], graduate: ['Graduate', 'Graduate'] };
const REMOTE_FR: Record<string, [string, string]> = { remote: ['télétravail', 'remote'], hybrid: ['hybride', 'hybrid'], onsite: ['sur site', 'on-site'] };
const LANG_FR: Record<string, [string, string]> = { english: ['anglais', 'English'], french: ['français', 'French'], spanish: ['espagnol', 'Spanish'], german: ['allemand', 'German'], italian: ['italien', 'Italian'], portuguese: ['portugais', 'Portuguese'], dutch: ['néerlandais', 'Dutch'] };
const lbl = (m: Record<string, [string, string]>, v: string | null | undefined, loc: Locale) => (v && m[v] ? m[v][loc === 'fr' ? 0 : 1] : v || '');

const SENIORITY_RANK = { intern: 0, apprentice: 0, junior: 1, mid: 2, senior: 3, lead: 4 } as const;
const GENERIC_SKILLS = new Set(['sales', 'marketing', 'finance', 'hr', 'legal', 'communication', 'leadership', 'research', 'writing', 'strategy', 'consulting', 'customer success', 'stakeholder management', 'problem solving', 'negotiation', 'event management', 'supply chain', 'digital transformation', 'accounting', 'machine learning', 'cloud']);
const ACRONYMS = new Set(['sql', 'seo', 'crm', 'ux', 'ui', 'ai', 'ia', 'hr', 'rh', 'bi', 'po', 'pm', 'ml', 'qa', 'erp', 'sap', 'aws', 'gcp', 'kpi', 'b2b', 'saas']);
const cap = (x: string) => (ACRONYMS.has(x.toLowerCase()) ? x.toUpperCase() : x.charAt(0).toUpperCase() + x.slice(1));

/* ───────────── Tiers (what the UI shows instead of a percentage) ───────────── */
export type TierKey = 'strong' | 'check' | 'stretch';
export const TIERS: Record<TierKey, { key: TierKey; fr: string; en: string }> = {
  strong: { key: 'strong', fr: 'Très pertinent pour ton profil', en: 'Highly relevant to your profile' },
  check: { key: 'check', fr: 'Une compétence à vérifier', en: 'One skill to double-check' },
  stretch: { key: 'stretch', fr: 'Une opportunité en dehors de tes critères habituels', en: 'An opportunity outside your usual criteria' },
};
export const STRONG_SCORE = 66;

export type HardKey = 'excluded_company' | 'excluded_sector' | 'contract' | 'location' | 'remote' | 'language' | 'salary' | 'expired' | 'eligibility';
export interface HardBlocker { key: HardKey; text: string; /** small miss: may be offered once as a labelled exploration card */ close: boolean }
export interface HybridMatch extends Match {
  tier: { key: TierKey; fr: string; en: string; label: string };
  /** 1–3 short, concrete sentences tied to the profile and the posting. */
  reasons: string[];
  hard: { ok: boolean; blockers: HardBlocker[]; criteria: string[] };
  /** Internal signals in [0,1] (debug/admin; never shown as a percentage). */
  signals: Record<string, number>;
  version: 2;
}

/* ───────────── Candidate facts ───────────── */
function monthsOf(e: Passport['experiences'][number]) {
  const s = e.start ? new Date(e.start.length === 4 ? `${e.start}-01-01` : e.start) : null;
  const en = e.current || !e.end ? new Date() : new Date(e.end.length === 4 ? `${e.end}-12-31` : e.end);
  if (!s || isNaN(+s) || isNaN(+en)) return 0;
  return Math.max(0, (en.getTime() - s.getTime()) / (30.44 * 864e5));
}
function candidateSeniority(p: Passport): number {
  const months = p.experiences.reduce((s, e) => s + monthsOf(e), 0);
  const y = months / 12;
  if (y < 1) return 0.5;
  if (y < 3) return 1;
  if (y < 6) return 2;
  if (y < 10) return 3;
  return 4;
}
/** Months of documented practice per canonical skill (from experiences), capped by the whole career length. */
export function skillMonths(p: Passport): Map<string, number> {
  const total = p.experiences.reduce((s, e) => s + monthsOf(e), 0);
  const out = new Map<string, number>();
  for (const e of p.experiences) {
    const m = monthsOf(e);
    if (!m) continue;
    const skills = new Set([...e.skills.map(canonicalSkill), ...extractSkills([e.title, e.description || '', ...e.achievements].join('\n'))]);
    for (const s of skills) out.set(s, Math.min(total, (out.get(s) || 0) + m));
  }
  return out;
}
const duration = (months: number, loc: Locale) => {
  if (months < 12) {
    const m = Math.max(1, Math.round(months));
    return L(loc, `${m} mois`, `${m} month${m > 1 ? 's' : ''}`);
  }
  const y = Math.round(months / 12);
  return L(loc, `${y} an${y > 1 ? 's' : ''}`, `${y} year${y > 1 ? 's' : ''}`);
};

const factsCache = new WeakMap<Passport, { candRaw: string[]; candText: string; cand: Set<string>; months: Map<string, number>; speaks: Set<string>; seniority: number }>();
/** Candidate-side facts, computed once per passport object (matching runs over hundreds of offers). */
function candidateFacts(p: Passport) {
  let f = factsCache.get(p);
  if (!f) {
    const candRaw = candidateSkillSet(p);
    const candText = [p.profile.headline, p.profile.summary, ...p.experiences.flatMap((e) => [e.title, e.description || '', ...e.achievements])].join('\n');
    f = { candRaw, candText, cand: new Set([...candRaw.map(canonicalSkill), ...extractSkills(candText)]), months: skillMonths(p), speaks: candidateLanguages(p), seniority: candidateSeniority(p) };
    factsCache.set(p, f);
  }
  return f;
}

/** Languages the candidate can work in: documented ones + the language their own passport is written in. */
function candidateLanguages(p: Passport): Set<string> {
  const out = new Set(p.languages.map((l) => canonicalSkill(l.name)));
  const own = postingLanguage([p.profile.summary, ...p.experiences.flatMap((e) => [e.description || '', ...e.achievements])].join('\n'));
  if (own) out.add(own);
  return out;
}

/* ───────────── Required vs mentioned skills ───────────── */
const REQ_HEAD = /(profil|profile|requirements?|required|qualifications?|must[- ]haves?|what (we're|we are) looking for|what you('ll)? (need|bring)|you have|you are|ce que (nous recherchons|tu apportes|vous apportez)|compétences (requises|attendues)|vous (avez|êtes)|tu (as|es)|who you are|about you|ton profil|votre profil|skills)/i;
const OTHER_HEAD = /(nice to have|bonus|a plus|un plus|serait un plus|apprécié|benefits|avantages|perks|why join|pourquoi nous rejoindre|about us|à propos|qui sommes|missions?|responsibilities|what you('ll)? do|ce que tu feras|tes missions|vos missions)/i;
/** Skills listed in the posting's requirement section (falls back to all skills when there is no such section). */
export function requiredSkillsOf(job: Job): { required: string[]; mentioned: string[] } {
  const text = `${job.title}\n${job.descriptionText}`;
  const all = [...new Set([...(job.skills || []).map(canonicalSkill), ...extractSkills(text)])];
  const lines = (job.descriptionText || '').split(/\n+/);
  let inReq = false;
  const req: string[] = [];
  for (const line of lines) {
    const short = line.trim().length < 70;
    if (short && REQ_HEAD.test(line) && !/nice to have|bonus|un plus/i.test(line)) { inReq = true; continue; }
    if (short && OTHER_HEAD.test(line)) { inReq = false; continue; }
    if (inReq) req.push(line);
  }
  if (req.join(' ').length < 40) return { required: all, mentioned: [] };
  const required = new Set([...extractSkills(`${job.title}\n${req.join('\n')}`)]);
  // Languages are judged by the language rule, not as skills.
  return { required: all.filter((s) => required.has(s)), mentioned: all.filter((s) => !required.has(s)) };
}

/* ───────────── Job-side facts (computed once per Job object) ─────────────
 * Everything computeMatch / hardCheck derive from the posting alone. Pure cache, same results: a feed that keeps its
 * Job objects (the public visitor feed ranks every open offer per request) pays the text analysis once. */
interface JobFacts {
  text: string; required: string[]; mentioned: string[]; titleSkills: Set<string>; fam: string | null; sen: ReturnType<typeof seniorityOf>;
  reqLangs: string[]; written: string | null; elig: Map<string, EligibilityVerdict[]>; labels: Map<string, string>; vector?: { at: number; v: Map<string, number> };
}
const jobFactsCache = new WeakMap<Job, JobFacts>();
function jobFacts(job: Job): JobFacts {
  let f = jobFactsCache.get(job);
  if (!f) {
    const { required, mentioned } = requiredSkillsOf(job);
    f = {
      text: `${job.title}\n${job.descriptionText}`, required, mentioned, titleSkills: new Set(extractSkills(job.title)), fam: titleFamily(job.title),
      sen: seniorityOf(job.title, job.descriptionText), reqLangs: requiredLanguages(job.descriptionText), written: postingLanguage(job.descriptionText),
      elig: new Map(), labels: new Map(),
    };
    jobFactsCache.set(job, f);
  }
  return f;
}
function jobEligibility(job: Job, auth: string): EligibilityVerdict[] {
  const f = jobFacts(job);
  let v = f.elig.get(auth);
  if (!v) { v = job.descriptionText ? screenEligibility(job.descriptionText, auth) : []; f.elig.set(auth, v); }
  return v;
}
function jobLabel(job: Job, canon: string): string {
  const f = jobFacts(job);
  let l = f.labels.get(canon);
  if (l === undefined) { l = displayTerm(canon, f.text); f.labels.set(canon, l); }
  return l;
}

/* ───────────── Semantic similarity (local TF-IDF; never needs a key) ───────────── */
const STOPWORDS = new Set(('le la les des de du un une et ou en au aux pour par avec sur dans que qui est sont nous vous tu ton ta tes votre vos notre nos ce cette ces son sa ses leur leurs plus tres afin ainsi etre avoir fait faire '
  + 'the and or of to in on for with by at from as is are be we you our your their this that these will can an a it its into about over within who what how all any more most such other').split(' '));
function tokens(text: string): string[] {
  const out: string[] = [];
  for (const w of norm(text).split(' ')) if (w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w)) out.push(w);
  return out;
}
let idfCache: { at: number; n: number; df: Map<string, number> } | null = null;
/** Document frequencies over the live offer corpus (refreshed every 6 h). Empty corpus → plain TF cosine. */
function idf(): { at: number; n: number; df: Map<string, number> } {
  if (idfCache && Date.now() - idfCache.at < 6 * 3600_000) return idfCache;
  const df = new Map<string, number>();
  let n = 0;
  try {
    for (const r of q.all<any>("SELECT title, substr(description,1,2500) d FROM jobs WHERE status!='expired' LIMIT 6000")) {
      n++;
      for (const t of new Set(tokens(`${r.title} ${r.d}`))) df.set(t, (df.get(t) || 0) + 1);
    }
  } catch {}
  idfCache = { at: Date.now(), n, df };
  return idfCache;
}
export function resetSemanticCache() {
  idfCache = null;
}
function vectorOf(text: string, extra: string[] = []): Map<string, number> {
  const { n, df } = idf();
  const tf = new Map<string, number>();
  for (const t of [...tokens(text), ...extra.flatMap((s) => [`sk:${s}`, `sk:${s}`])]) tf.set(t, (tf.get(t) || 0) + 1);
  const v = new Map<string, number>();
  for (const [t, f] of tf) v.set(t, (1 + Math.log(f)) * (n ? Math.log((n + 1) / ((df.get(t) || 0) + 1)) + 1 : 1));
  return v;
}
function cosine(a: Map<string, number>, b: Map<string, number>) {
  let dot = 0, na = 0, nb = 0;
  for (const [, x] of a) na += x * x;
  for (const [, x] of b) nb += x * x;
  for (const [t, x] of a) { const y = b.get(t); if (y) dot += x * y; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}
const candVectors = new WeakMap<Passport, Map<string, number>>();
/** Profile ↔ posting similarity in [0,1] (cosine of TF-IDF vectors with canonical skills as extra terms, rescaled). */
export function semanticSimilarity(job: Job, p: Passport, cand?: Set<string>): number {
  let cv = candVectors.get(p);
  if (!cv) {
    const text = [p.profile.headline, p.profile.headline, p.profile.summary, ...p.experiences.flatMap((e) => [e.title, e.title, e.description || '', ...e.achievements]), ...p.skills.map((s) => s.name)].join('\n');
    cv = vectorOf(text, [...(cand || [])]);
    candVectors.set(p, cv);
  }
  const jf = jobFacts(job);
  const at = idf().at;
  if (jf.vector?.at !== at) jf.vector = { at, v: vectorOf(`${job.title}\n${job.title}\n${job.descriptionText.slice(0, 6000)}`, extractSkills(`${job.title}\n${job.descriptionText}`)) };
  const jv = jf.vector.v;
  // CV ↔ posting cosines live in ~[0, 0.35]; 0.25 is already a very close pair.
  return Math.max(0, Math.min(1, cosine(cv, jv) / 0.25));
}

/* ───────────── Hard criteria ───────────── */
const ELIG_FR = { citizenship: 'Nationalité exigée', work_permit: 'Autorisation de travail exigée', no_sponsorship: 'Pas de parrainage de visa', clearance: 'Habilitation demandée' } as const;
const ELIG_EN = { citizenship: 'Citizenship required', work_permit: 'Work authorization required', no_sponsorship: 'No visa sponsorship', clearance: 'Security clearance asked' } as const;
const PARIS_AREA = ['paris', 'ile de france', 'idf', 'la defense', 'boulogne', 'issy', 'levallois', 'neuilly', 'puteaux', 'courbevoie', 'nanterre', 'saint denis', 'montrouge', 'clichy', 'saint ouen', 'vincennes', 'massy', 'saclay', 'rueil', 'suresnes', 'gennevilliers', 'ivry', 'montreuil', 'pantin', 'velizy', 'guyancourt', 'saint cloud', 'malakoff', 'vanves', 'cergy', 'marne la vallee', 'noisy le grand'];
const REMOTE_WORD = /remote|t[ée]l[ée]travail|teletravail|[àa] distance|full remote|anywhere/i;
const CLOSE_CONTRACTS: [string, string][] = [['permanent', 'fixed_term'], ['internship', 'apprenticeship'], ['fixed_term', 'freelance'], ['permanent', 'graduate'], ['internship', 'vie']];

/**
 * Which of the user's criteria are hard. Excluded companies/sectors are always hard. When the user never touched
 * the "must / flexible" switches (mandatory = default), contract, location and work mode are hard as soon as they
 * are set (product default). Once the user sets switches, their switches are authoritative.
 */
export function hardKeys(prefs: Preferences): Set<string> {
  const customised = (prefs.mandatory || []).some((k) => k !== 'excludedCompanies');
  const keys = new Set<string>(['excludedCompanies', 'excludedSectors', 'languages:required']);
  if (customised) for (const k of prefs.mandatory) keys.add(k);
  else {
    if (prefs.contracts.length) keys.add('contracts');
    if (prefs.locations.length) keys.add('locations');
    if (prefs.remote && prefs.remote !== 'any') keys.add('remote');
  }
  return keys;
}

function locationFit(job: Job, prefs: Preferences): { ok: boolean | null; close: boolean; viaRemote: boolean } {
  const wantsRemote = prefs.remote === 'remote' || prefs.locations.some((l) => REMOTE_WORD.test(l));
  const places = prefs.locations.filter((l) => l && !REMOTE_WORD.test(l));
  if (!places.length && !wantsRemote) return { ok: null, close: false, viaRemote: false };
  const where = ` ${norm(`${job.location} ${job.country || ''}`)} `;
  const jobCountries = new Set([...countriesIn(job.location), ...(job.country ? [job.country] : [])]);
  const placeCountries = new Set(places.map((p) => countryFromLocation(p)).filter(Boolean) as string[]);
  const hit = places.some((pl) => {
    const n = norm(pl);
    if (!n) return false;
    if (where.includes(` ${n} `) || where.includes(` ${n}`)) return true;
    if (n === 'paris' || n === 'ile de france' || n === 'idf') return PARIS_AREA.some((a) => where.includes(` ${a} `));
    // A whole country typed as a location ("France") accepts any city in it.
    const asCountry = countryFromLocation(pl);
    return !!asCountry && norm(asCountry) === n && jobCountries.has(asCountry);
  });
  if (hit) return { ok: true, close: false, viaRemote: false };
  const remoteJob = job.remote === 'remote' || /\bremote\b|t[ée]l[ée]travail/i.test(job.location || '');
  if (remoteJob && (wantsRemote || prefs.remote !== 'onsite')) {
    // Remote, but tied to a country: only acceptable from the user's countries (or when unknown).
    const ok = !jobCountries.size || !placeCountries.size || [...jobCountries].some((c) => placeCountries.has(c));
    return { ok, close: false, viaRemote: ok };
  }
  if (!job.location?.trim() && !job.country) return { ok: null, close: false, viaRemote: false };
  if (!places.length) return { ok: false, close: job.remote === 'hybrid', viaRemote: false };
  // Same country, other city → a small miss (exploration candidate).
  const sameCountry = [...jobCountries].some((c) => placeCountries.has(c));
  return { ok: false, close: sameCountry, viaRemote: false };
}

function workModeFit(job: Job, prefs: Preferences): { ok: boolean | null; close: boolean } {
  if (!job.remote || prefs.remote === 'any') return { ok: null, close: false };
  if (prefs.remote === 'remote') return job.remote === 'remote' ? { ok: true, close: false } : { ok: false, close: job.remote === 'hybrid' };
  if (prefs.remote === 'hybrid') return job.remote === 'onsite' ? { ok: false, close: true } : { ok: true, close: false };
  return job.remote === 'remote' ? { ok: false, close: true } : { ok: true, close: false }; // prefers on-site
}

export function hardCheck(job: Job, p: Passport, prefs: Preferences, loc: Locale = 'fr'): { ok: boolean; blockers: HardBlocker[]; criteria: string[]; notes: { location: ReturnType<typeof locationFit>; mode: ReturnType<typeof workModeFit>; contractOk: boolean | null; langMissing: string[]; eligibility: EligibilityVerdict[] } } {
  const keys = hardKeys(prefs);
  const blockers: HardBlocker[] = [];
  const criteria: string[] = [];
  const add = (key: HardKey, text: string, close = false) => blockers.push({ key, text, close });

  // Excluded companies (always hard)
  const co = norm(job.company.name);
  if (prefs.excludedCompanies.some((x) => { const n = norm(x); return n && (co === n || co.startsWith(`${n} `) || co.endsWith(` ${n}`)); }))
    add('excluded_company', L(loc, 'Entreprise que tu as exclue', 'A company you excluded'));
  // Excluded sectors (always hard) — optional preference `excludedSectors`
  const excludedSectors: string[] = ((prefs as any).excludedSectors || []).map(canonicalSector);
  if (excludedSectors.length) {
    const sectors = sectorsOf(`${job.company.description || ''}\n${job.title}\n${job.descriptionText.slice(0, 5000)}`);
    const hit = sectors.find((s) => excludedSectors.includes(s));
    if (hit) add('excluded_sector', L(loc, 'Secteur que tu as exclu', 'A sector you excluded'));
    criteria.push(L(loc, 'secteurs exclus', 'excluded sectors'));
  }
  // Contract
  const contractOk = !prefs.contracts.length || !job.contract ? null : prefs.contracts.includes(job.contract) || (prefs.contracts.includes('graduate') && job.contract === 'permanent' && ['junior', 'intern'].includes(jobFacts(job).sen));
  if (keys.has('contracts') && prefs.contracts.length) {
    criteria.push(prefs.contracts.map((c) => lbl(CONTRACT_FR, c, loc)).join(' / '));
    if (contractOk === false) {
      const close = prefs.contracts.some((c) => CLOSE_CONTRACTS.some(([a, b]) => (a === c && b === job.contract) || (b === c && a === job.contract)));
      add('contract', L(loc, `${lbl(CONTRACT_FR, job.contract, loc)} au lieu de ${prefs.contracts.map((c) => lbl(CONTRACT_FR, c, loc)).join(' / ')}`, `${lbl(CONTRACT_FR, job.contract, loc)} instead of ${prefs.contracts.map((c) => lbl(CONTRACT_FR, c, loc)).join(' / ')}`), close);
    }
  }
  // Location & remote acceptance
  const location = locationFit(job, prefs);
  if (keys.has('locations') && prefs.locations.length) {
    criteria.push(prefs.locations.slice(0, 3).join(' / '));
    const where = (job.location || job.country || '').split(/[·;|]/)[0].replace(/\s+/g, ' ').trim();
    if (location.ok === false) add('location', L(loc, `basé à ${where}, hors de tes lieux (${prefs.locations.slice(0, 3).join(', ')})`, `based in ${where}, outside your locations (${prefs.locations.slice(0, 3).join(', ')})`), location.close);
  }
  const mode = workModeFit(job, prefs);
  if (keys.has('remote') && prefs.remote !== 'any') {
    criteria.push(lbl(REMOTE_FR, prefs.remote, loc));
    if (mode.ok === false && !location.viaRemote) add('remote', L(loc, `Poste ${lbl(REMOTE_FR, job.remote, loc)}, tu cherches ${lbl(REMOTE_FR, prefs.remote, loc)}`, `${lbl(REMOTE_FR, job.remote, loc)} role, you want ${lbl(REMOTE_FR, prefs.remote, loc)}`), mode.close);
  }
  // Must-have language: required by the posting (explicitly, or by being written in it) and absent from the profile.
  const speaks = candidateFacts(p).speaks;
  const jf = jobFacts(job);
  const required = new Set(jf.reqLangs);
  const written = jf.written;
  if (written && written !== 'english' && written !== 'french') required.add(written);
  const langMissing = speaks.size ? [...required].filter((l) => !speaks.has(l)) : [];
  if (langMissing.length && (keys.has('languages:required') || keys.has('languages')))
    add('language', L(loc, `Demande ${langMissing.map((l) => lbl(LANG_FR, l, loc)).join(', ')}, absent de ton profil`, `Requires ${langMissing.map((l) => lbl(LANG_FR, l, loc)).join(', ')}, not in your profile`));
  // Minimum salary — hard only when marked strict, and only when the posting states a salary.
  const top = job.salary?.max || job.salary?.min || 0;
  if (keys.has('salaryMin') && prefs.salaryMin) {
    criteria.push(L(loc, `≥ ${Math.round(prefs.salaryMin / 1000)} k€`, `≥ ${Math.round(prefs.salaryMin / 1000)}k`));
    if (top && top < prefs.salaryMin) add('salary', L(loc, 'Salaire affiché sous ton minimum', 'Stated salary below your minimum'), top >= prefs.salaryMin * 0.85);
  }
  // Right to work (always hard when the posting excludes the user's stated status; quoted so the user can check it).
  const eligibility = jobEligibility(job, p.profile.workAuthorization || '');
  for (const e of eligibility.filter((x) => x.verdict === 'excluded'))
    add('eligibility', L(loc, `${ELIG_FR[e.kind]} : « ${e.quote} »`, `${ELIG_EN[e.kind]}: "${e.quote}"`));
  if (job.status === 'expired') add('expired', L(loc, 'Offre expirée', 'Offer expired'));
  return { ok: blockers.length === 0, blockers, criteria, notes: { location, mode, contractOk, langMissing, eligibility } };
}

/** The user's hard criteria in words ("CDI", "Paris / Lyon", "hybride"), for the Daily Drop header. */
export function hardCriteriaOf(p: Passport, prefs: Preferences, loc: Locale = 'fr') {
  const blank: Job = { id: '_', title: '', company: { id: '_', name: '' }, location: '', descriptionText: '', lastCheckedAt: '', status: 'active', applyUrl: '', atsType: '', sources: [], isDemo: false, skills: [] };
  return hardCheck(blank, p, prefs, loc).criteria;
}

/* ───────────── Learning from swipes (decays over time) ───────────── */
const HALF_LIFE_DAILY = 0.97; // ≈ 23-day half-life
/** Learned facets as they weigh *today*: decayed since the last swipe, without mutating storage. */
export function decayedLearned(learned: Record<string, number>, now = Date.now()): Record<string, number> {
  const days = learned._t ? Math.max(0, (now - learned._t) / 864e5) : 0;
  if (days < 0.25) return learned;
  const f = Math.pow(HALF_LIFE_DAILY, days);
  const out: Record<string, number> = { _t: learned._t };
  for (const [k, v] of Object.entries(learned)) if (k !== '_t' && Math.abs(v * f) >= 0.15) out[k] = Math.round(v * f * 100) / 100;
  return out;
}

/** Job families next to each other (a step sideways from one to the other is credible). */
export const ADJACENT: Record<string, string[]> = { project: ['product', 'consulting', 'operations'], product: ['project', 'design', 'data'], data: ['product', 'finance', 'engineering'], consulting: ['project', 'finance', 'operations'], marketing: ['sales', 'customer'], sales: ['customer', 'marketing'], customer: ['sales', 'operations'], design: ['product'], operations: ['project', 'consulting', 'industry'], finance: ['consulting', 'data'], engineering: ['data'], people: ['operations'], legal: ['consulting', 'finance'], industry: ['operations', 'project'] };

/* ───────────── The match ───────────── */
export function computeMatch(job: Job, p: Passport, prefs: Preferences, learned: Record<string, number> = {}, loc: Locale = 'fr'): HybridMatch {
  const jf = jobFacts(job);
  const { required, mentioned } = jf;
  const jobSkills = [...required, ...mentioned].filter((s) => !LANG_FR[s]);
  const { candRaw, candText, cand, months } = candidateFacts(p);

  // Own wording for skills the candidate has, the posting's wording for the ones they lack.
  const candLabel = new Map<string, string>();
  for (const r of candRaw) if (!candLabel.has(canonicalSkill(r))) candLabel.set(canonicalSkill(r), r);
  const label = (s: string, own: boolean) => (own ? candLabel.get(s) || displayTerm(s, candText) : jobLabel(job, s));

  const reqSet = new Set(required);
  const matchedKeys = jobSkills.filter((s) => cand.has(s));
  const transfer = new Map<string, string>(); // job skill → candidate skill it transfers from
  for (const s of jobSkills) {
    if (cand.has(s)) continue;
    const from = [...cand].find((c) => TRANSFERABLE[c]?.includes(s));
    if (from) transfer.set(s, from);
  }
  const missingKeys = jobSkills.filter((s) => !cand.has(s) && !transfer.has(s));
  // Function words ("work with Sales", "report to Finance") are often team names, not skills asked of the candidate:
  // they only count as a missing requirement when the title itself names them.
  const titleSkills = jf.titleSkills;
  const missingRequired = missingKeys.filter((s) => reqSet.has(s) && (!GENERIC_SKILLS.has(s) || titleSkills.has(s)));
  const matched = matchedKeys.map((s) => label(s, true));
  const missingSkills = missingKeys.map((s) => label(s, false));
  // Required skills weigh 1, merely mentioned ones 0.4; transferable skills earn half credit.
  const w = (s: string) => (reqSet.has(s) ? 1 : 0.4);
  const totalW = jobSkills.reduce((t, s) => t + w(s), 0);
  const gotW = jobSkills.reduce((t, s) => t + (cand.has(s) ? w(s) : transfer.has(s) ? w(s) * 0.5 : 0), 0);
  const skillScore = totalW ? gotW / totalW : 0.3;

  // Experience relevance: title family alignment (recent, non-internship experience defines the family)
  const jobFam = jf.fam;
  const recentCutoff = `${new Date().getFullYear() - 6}`;
  const coreExps = p.experiences.filter((e) => !/\b(stage|stagiaire|intern|internship|alternance)\b/i.test(e.title) && (e.current || !e.end || e.end >= recentCutoff));
  const expFams = (coreExps.length ? coreExps : p.experiences).map((e) => titleFamily(e.title)).filter(Boolean);
  const wantedFams = prefs.roles.map(titleFamily).filter(Boolean);
  const famHit = !!jobFam && (expFams.includes(jobFam) || wantedFams.includes(jobFam));
  const transferable = !famHit && matched.length + transfer.size >= 2;
  const expScore = famHit ? 1 : transferable ? 0.6 : jobFam ? 0.25 : 0.5;

  // Seniority
  const jobSen = jf.sen;
  const js = SENIORITY_RANK[jobSen];
  const cs = candidateFacts(p).seniority;
  const diff = js - cs;
  const senScore = diff <= 0.5 && diff >= -1.5 ? 1 : diff > 0.5 ? Math.max(0, 1 - diff * 0.35) : 0.7;
  // "mid" is the default when a title states no level: only a stated senior/lead level, or two levels apart, is a gap.
  const seniorityGap = diff > 1.5 || (diff > 0.5 && (jobSen === 'senior' || jobSen === 'lead'));

  // Hard criteria (and the facts the soft signals reuse)
  const hard = hardCheck(job, p, prefs, loc);
  const { location, mode, contractOk, langMissing } = hard.notes;

  const locScore = (location.ok === false ? 0.1 : location.ok === null ? 0.5 : 0.7) + (mode.ok === false ? 0 : 0.3);
  const contractScore = contractOk === false ? 0.1 : 1;

  // Salary — only if the offer states one. Never inferred.
  let salScore = 0.7;
  let salNote = L(loc, 'Salaire non communiqué dans l\'annonce', 'Salary not stated in the posting');
  const top = job.salary?.max || job.salary?.min || 0;
  if (top) {
    if (prefs.salaryMin) {
      salScore = top >= prefs.salaryMin ? 1 : Math.max(0, top / prefs.salaryMin - 0.3);
      salNote = top >= prefs.salaryMin ? L(loc, 'Dans ta fourchette', 'Within your range') : L(loc, 'En dessous de ton minimum', 'Below your minimum');
    } else salNote = L(loc, 'Salaire indiqué', 'Salary stated');
  }

  const langScore = langMissing.length ? 0 : 1;
  const eduScore = p.education.length ? 1 : 0.6;
  const semantic = semanticSimilarity(job, p, cand);
  const ageDays = job.publishedAt ? (Date.now() - new Date(job.publishedAt).getTime()) / 864e5 : 20;
  const recency = ageDays <= 3 ? 1 : ageDays <= 7 ? 0.85 : ageDays <= 21 ? 0.6 : ageDays <= 45 ? 0.35 : 0.15;
  const wantedSectors = (prefs.sectors || []).map(canonicalSector);
  const jobSectors = wantedSectors.length ? sectorsOf(`${job.company.description || ''}\n${job.descriptionText.slice(0, 5000)}`) : [];
  const sectorHit = jobSectors.find((s) => wantedSectors.includes(s));

  const nudge = affinity(job, learned) * 0.6; // learned taste: small, bounded, decaying

  const breakdown: MatchBreakdown[] = [
    { key: 'skills', label: L(loc, 'Compétences', 'Skills'), score: skillScore, weight: 0.28, note: matched.length ? matched.slice(0, 4).join(', ') : L(loc, 'Peu de recoupement documenté', 'Little documented overlap') },
    { key: 'experience', label: L(loc, 'Expérience', 'Experience'), score: expScore, weight: 0.2, note: famHit ? L(loc, 'Même famille de métier', 'Same job family') : transferable ? L(loc, 'Compétences transférables', 'Transferable skills') : L(loc, 'Métier différent', 'Different job family') },
    { key: 'semantic', label: L(loc, 'Proximité du parcours', 'Background similarity'), score: semantic, weight: 0.1, note: semantic >= 0.6 ? L(loc, 'Vocabulaire très proche de ton parcours', 'Wording very close to your background') : semantic >= 0.3 ? L(loc, 'Parcours voisin', 'Related background') : L(loc, 'Peu de vocabulaire commun', 'Little shared vocabulary') },
    { key: 'seniority', label: L(loc, 'Séniorité', 'Seniority'), score: senScore, weight: 0.1, note: seniorityGap ? L(loc, 'Poste plus senior que ton parcours', 'More senior than your track record') : L(loc, 'Niveau cohérent', 'Level fits') },
    { key: 'location', label: L(loc, 'Lieu & télétravail', 'Location & remote'), score: locScore, weight: 0.1, note: `${job.location || '—'}${job.remote ? ` · ${lbl(REMOTE_FR, job.remote, loc)}` : ''}` },
    { key: 'contract', label: L(loc, 'Contrat', 'Contract'), score: contractScore, weight: 0.07, note: job.contract ? lbl(CONTRACT_FR, job.contract, loc) : L(loc, 'Non précisé', 'Not specified') },
    { key: 'salary', label: L(loc, 'Salaire', 'Salary'), score: salScore, weight: 0.05, note: salNote },
    { key: 'recency', label: L(loc, 'Fraîcheur', 'Freshness'), score: recency, weight: 0.04, note: job.publishedAt ? L(loc, `Publiée il y a ${Math.max(0, Math.round(ageDays))} j`, `Posted ${Math.max(0, Math.round(ageDays))} d ago`) : L(loc, 'Date non communiquée', 'Date not stated') },
    { key: 'languages', label: L(loc, 'Langues', 'Languages'), score: langScore, weight: 0.04, note: langMissing.length ? langMissing.map((l) => lbl(LANG_FR, l, loc)).join(', ') : L(loc, 'OK', 'OK') },
    { key: 'education', label: L(loc, 'Formation', 'Education'), score: eduScore, weight: 0.02, note: p.education[0]?.degree || p.education[0]?.school || '—' },
  ];
  // Job-family alignment gates the whole score: a strong location/contract fit must not lift an unrelated role.
  const adjacent = !!jobFam && [...expFams, ...wantedFams].some((f) => ADJACENT[f as string]?.includes(jobFam));
  const familyFactor = famHit ? 1 : transferable ? 0.85 : adjacent ? 0.8 : jobFam ? 0.55 : 0.8;
  const raw = breakdown.reduce((s, b) => s + b.score * b.weight, 0) * familyFactor + nudge + (sectorHit ? 0.03 : 0);
  const score = Math.round(Math.max(0, Math.min(1, raw)) * 100);

  /* ── Concrete reasons (each tied to a fact of the profile or the posting), strongest first ── */
  const facts: { p: number; text: string }[] = [];
  const skillReason = (s: string) => {
    const m = months.get(s);
    const name = label(s, true);
    const asked = reqSet.has(s) ? L(loc, 'demandé ici', 'asked for here') : L(loc, 'mentionné dans l\'annonce', 'mentioned in the posting');
    return m && m >= 3 ? L(loc, `Tu as ${duration(m, loc)} en ${name}, ${asked}`, `You have ${duration(m, loc)} of ${name}, ${asked}`) : L(loc, `${cap(name)} figure dans ton profil, ${asked}`, `${cap(name)} is in your profile, ${asked}`);
  };
  // A requested skill practised a year or more beats a short internship; generic team words count less.
  const weight = (s: string) => (reqSet.has(s) ? 1 : 0.6) * ((months.get(s) || 0) >= 12 ? 3 + Math.min(months.get(s)!, 120) / 120 : 1.5) * (GENERIC_SKILLS.has(s) && !titleSkills.has(s) ? 0.6 : 1);
  for (const sk of [...matchedKeys].sort((a, b) => weight(b) - weight(a)).slice(0, 2)) facts.push({ p: weight(sk), text: skillReason(sk) });
  const relevantExp = p.experiences.find((e) => jobFam && titleFamily(e.title) === jobFam);
  if (relevantExp) facts.push({ p: 2.9, text: L(loc, `Ton poste de ${relevantExp.title} chez ${relevantExp.company} est le même métier`, `Your ${relevantExp.title} role at ${relevantExp.company} is the same line of work`) });
  const firstTransfer = [...transfer.entries()].sort((a, b) => Number(reqSet.has(b[0])) - Number(reqSet.has(a[0])) || (months.get(b[1]) || 0) - (months.get(a[1]) || 0))[0];
  if (firstTransfer) facts.push({ p: reqSet.has(firstTransfer[0]) ? 2.6 : 1.6, text: L(loc, `Ton expérience en ${label(firstTransfer[1], true)} se transfère vers ${cap(label(firstTransfer[0], false))}, demandé ici`, `Your ${label(firstTransfer[1], true)} experience transfers to ${cap(label(firstTransfer[0], false))}, asked for here`) });
  const crit: string[] = [];
  if (job.contract && contractOk) crit.push(lbl(CONTRACT_FR, job.contract, loc));
  if (location.ok && !location.viaRemote && job.location) crit.push(L(loc, `à ${job.location.split(/[,·]/)[0].trim()}`, `in ${job.location.split(/[,·]/)[0].trim()}`));
  if (location.viaRemote || (job.remote === 'remote' && mode.ok)) crit.push(L(loc, 'en télétravail', 'remote'));
  if (crit.length) facts.push({ p: location.viaRemote ? 3.05 : 2, text: cap(L(loc, `${crit.join(' ')}, comme tu le cherches`, `${crit.join(' ')}, as you asked`)) });
  if (top && prefs.salaryMin && top >= prefs.salaryMin) facts.push({ p: 1.8, text: L(loc, 'Salaire affiché au-dessus de ton minimum', 'Stated salary above your minimum') });
  if (sectorHit) facts.push({ p: 1.2, text: L(loc, 'Dans un secteur que tu as choisi', 'In a sector you picked') });
  const strengths = facts.sort((a, b) => b.p - a.p).map((f) => f.text);

  const gaps = missingRequired.slice(0, 3).map((s) => L(loc, `${cap(label(s, false))} est demandé et n'apparaît pas encore dans ton profil`, `${cap(label(s, false))} is required and isn't in your profile yet`));
  for (const s of missingKeys.filter((x) => !reqSet.has(x) && !GENERIC_SKILLS.has(x)).slice(0, Math.max(0, 2 - gaps.length))) gaps.push(L(loc, `${cap(label(s, false))} est mentionné, pas encore dans ton profil`, `${cap(label(s, false))} is mentioned, not in your profile yet`));
  if (seniorityGap) gaps.push(L(loc, 'Le poste demande plus d\'expérience que ton parcours actuel', 'The role asks for more experience than your track record'));
  // Right-to-work requirements Lumo can't settle from the profile: shown first, with the posting's words.
  for (const e of hard.notes.eligibility.filter((x) => x.verdict === 'check').slice(0, 1))
    gaps.unshift(L(loc, `${ELIG_FR[e.kind]}, à vérifier : « ${e.quote} »`, `${ELIG_EN[e.kind]}, to check: "${e.quote}"`));
  if (langMissing.length && !hard.blockers.some((b) => b.key === 'language')) gaps.push(L(loc, `Demande ${langMissing.map((l) => lbl(LANG_FR, l, loc)).join(', ')}`, `Requires ${langMissing.map((l) => lbl(LANG_FR, l, loc)).join(', ')}`));

  /* ── Tier ── */
  const usual = new Set([...wantedFams, ...expFams]);
  const outsideFamily = usual.size > 0 && (!jobFam || !usual.has(jobFam));
  const tierKey: TierKey = !hard.ok || outsideFamily ? 'stretch' : score >= STRONG_SCORE && !missingRequired.length && !seniorityGap ? 'strong' : 'check';
  const reasons: string[] = [];
  if (tierKey === 'stretch') {
    const b = hard.blockers[0];
    reasons.push(b ? L(loc, `Hors de tes critères : ${b.text}`, `Outside your criteria: ${b.text}`) : L(loc, 'Un métier voisin du tien, à explorer', 'A role next to yours, worth exploring'));
    reasons.push(...strengths.slice(0, 2));
  } else if (tierKey === 'check') {
    reasons.push(...strengths.slice(0, 2));
    if (gaps[0]) reasons.push(gaps[0]);
  } else reasons.push(...strengths.slice(0, 3));
  if (!reasons.length) reasons.push(L(loc, 'Peu de points communs documentés : à regarder si le métier t\'attire', 'Few documented points in common: worth a look if the field appeals to you'));

  let explanation: string;
  if (matched.length && missingSkills.length)
    explanation = L(loc, `Cette offre correspond à ton expérience en ${matched.slice(0, 2).join(' et ')}. Elle demande aussi ${missingSkills[0]}, que ton profil ne documente pas encore.`, `This role matches your experience in ${matched.slice(0, 2).join(' and ')}. It also asks for ${missingSkills[0]}, which your profile doesn't document yet.`);
  else if (matched.length) explanation = L(loc, `Cette offre s'appuie sur ce que tu sais déjà faire : ${matched.slice(0, 3).join(', ')}.`, `This role builds on what you already do: ${matched.slice(0, 3).join(', ')}.`);
  else explanation = L(loc, 'Peu de compétences en commun documentées. À explorer si le métier t\'attire.', 'Few documented skills in common. Worth exploring if the field appeals to you.');

  const tier = { ...TIERS[tierKey], label: loc === 'fr' ? TIERS[tierKey].fr : TIERS[tierKey].en };
  return {
    score, breakdown, explanation, strengths, gaps,
    eligibility: { ok: hard.ok, blockers: hard.blockers.map((b) => b.text) },
    tier, reasons: reasons.slice(0, 3), hard: { ok: hard.ok, blockers: hard.blockers, criteria: hard.criteria },
    signals: { coreMatched: matchedKeys.filter((k) => !GENERIC_SKILLS.has(k)).length, skills: round(skillScore), experience: expScore, semantic: round(semantic), seniority: round(senScore), location: round(locScore), contract: contractScore, salary: round(salScore), recency, learned: round(nudge) },
    version: 2,
  };
}
const round = (x: number) => Math.round(x * 100) / 100;

/** What leaves the server for the Discover UI: tier + reasons, never the number. */
export function publicFit(m: HybridMatch | Match, loc: Locale, exploration = false) {
  const h = m as HybridMatch;
  const key: TierKey = exploration ? 'stretch' : h.tier?.key || (m.score >= STRONG_SCORE ? 'strong' : 'check');
  return {
    tier: { key, label: loc === 'fr' ? TIERS[key].fr : TIERS[key].en, fr: TIERS[key].fr, en: TIERS[key].en },
    reasons: h.reasons || [m.explanation],
    gaps: m.gaps.slice(0, 3),
    exploration,
    outsideCriteria: (h.hard?.blockers || []).map((b) => ({ key: b.key, text: b.text })),
  };
}

/** One-line card reason, short and human. */
export function cardReason(m: Match, loc: Locale) {
  const h = m as HybridMatch;
  if (!m.eligibility.ok) return m.eligibility.blockers[0];
  if (h.reasons?.length) return h.reasons[0];
  const top = [...m.breakdown].sort((a, b) => b.score * b.weight - a.score * a.weight)[0];
  if (top.key === 'skills' && top.note) return L(loc, `Recoupe ${top.note}`, `Overlaps ${top.note}`);
  return m.strengths[0] || m.explanation;
}

/** Ranking key (internal): relevance + freshness + goal + learned taste (bounded). Higher first. */
export function rankOf(m: Match, job: Job, goal: string | null, learned: Record<string, number>) {
  return m.score + freshness(job) + goalBonus(job, goal) + affinity(job, learned) * 60;
}
/** Freshness: new offers float up, stale ones sink gently. */
export function freshness(job: Job) {
  const d = job.publishedAt ? (Date.now() - new Date(job.publishedAt).getTime()) / 864e5 : 20;
  return d <= 3 ? 6 : d <= 7 ? 3 : d <= 21 ? 0 : d <= 45 ? -3 : -6;
}
/** Goal alignment from onboarding ("Trouver un stage" → internships first…). */
export function goalBonus(job: Job, goal: string | null) {
  const c = job.contract;
  const sen = seniorityOf(job.title, job.descriptionText);
  switch (goal) {
    case 'internship': return c === 'internship' || sen === 'intern' ? 10 : c === 'permanent' ? -6 : 0;
    case 'apprenticeship': return c === 'apprenticeship' || sen === 'apprentice' ? 10 : c === 'permanent' ? -4 : 0;
    case 'first_job': return sen === 'junior' ? 6 : sen === 'senior' || sen === 'lead' ? -6 : 0;
    case 'grow': return sen === 'senior' || sen === 'lead' ? 4 : sen === 'intern' ? -8 : 0;
    case 'switch_company': return sen === 'intern' || c === 'internship' ? -8 : 0;
    default: return 0;
  }
}

/* ───────────── Learning from swipes ─────────────
 * Bounded counters per facet (job family, company, contract, city, seniority, work mode, salary stated),
 * decaying ~3%/day so old habits fade — on write (learnFromSwipe) AND on read (affinity uses decayedLearned),
 * so taste fades even when the user stops swiping. Influence on ranking is capped (see affinity) so a strong,
 * eligible match is never hidden by past swipes. Fully resettable by the user. `_t` = last update timestamp. */
const CAP = 4;
function decay(learned: Record<string, number>) {
  const now = Date.now();
  const last = learned._t || now;
  const days = (now - last) / 864e5;
  if (days > 0.25) {
    const f = Math.pow(HALF_LIFE_DAILY, days);
    for (const k of Object.keys(learned)) {
      if (k === '_t') continue;
      const v = Math.round(learned[k] * f * 100) / 100;
      if (Math.abs(v) < 0.15) delete learned[k];
      else learned[k] = v;
    }
  }
  learned._t = now;
}

export function facetsOf(job: Job): string[] {
  const out = [`fam:${titleFamily(job.title) || 'other'}`, `co:${norm(job.company.name)}`];
  if (job.contract) out.push(`ct:${job.contract}`);
  const city = norm((job.location || '').split(/[,;|/(]/)[0]);
  if (city) out.push(`loc:${city}`);
  out.push(`sen:${seniorityOf(job.title, job.descriptionText)}`);
  if (job.remote) out.push(`rm:${job.remote}`);
  if (job.salary?.min || job.salary?.max) out.push('sal:stated');
  return out;
}

export function learnFromSwipe(learned: Record<string, number>, job: Job, action: 'like' | 'pass' | 'save') {
  decay(learned);
  const d = action === 'pass' ? -1 : action === 'save' ? 0.6 : 1;
  for (const k of facetsOf(job)) learned[k] = Math.max(-CAP, Math.min(CAP, Math.round(((learned[k] || 0) + d) * 100) / 100));
  return learned;
}

const WEIGHT: Record<string, number> = { fam: 0.02, co: 0.018, ct: 0.012, loc: 0.01, sen: 0.01, rm: 0.008, sal: 0.006 };
/** Affinity in [-0.08, 0.08] from learned facets, as they weigh today (time-decayed). */
export function affinity(job: Job, learned: Record<string, number>) {
  const l = decayedLearned(learned);
  let a = 0;
  for (const k of facetsOf(job)) a += (l[k] || 0) * (WEIGHT[k.split(':')[0]] || 0);
  return Math.max(-0.08, Math.min(0.08, a));
}

const FAM_LABEL: Record<string, [string, string]> = {
  product: ['produit', 'product'], project: ['gestion de projet', 'project management'], data: ['data', 'data'], engineering: ['développement', 'engineering'],
  design: ['design', 'design'], marketing: ['marketing', 'marketing'], sales: ['vente', 'sales'], customer: ['relation client', 'customer success'],
  finance: ['finance', 'finance'], consulting: ['conseil', 'consulting'], operations: ['opérations', 'operations'], people: ['RH', 'HR'],
  legal: ['juridique', 'legal'], industry: ['industrie', 'industry'],
};
const CT_LABEL: Record<string, [string, string]> = { permanent: ['CDI', 'permanent roles'], fixed_term: ['CDD', 'fixed-term'], internship: ['stages', 'internships'], apprenticeship: ['alternances', 'apprenticeships'], vie: ['VIE', 'VIE'], freelance: ['freelance', 'freelance'] };
const SEN_LABEL: Record<string, [string, string]> = { intern: ['postes de stagiaire', 'intern roles'], apprentice: ['alternance', 'work-study'], junior: ['postes juniors', 'junior roles'], mid: ['postes confirmés', 'mid-level roles'], senior: ['postes seniors', 'senior roles'], lead: ['postes de lead', 'lead roles'] };
const RM_LABEL: Record<string, [string, string]> = { remote: ['le télétravail', 'remote work'], hybrid: ['l\'hybride', 'hybrid'], onsite: ['le présentiel', 'on-site'] };

/** Human summary of what was learned: "Tu sembles aimer : produit, Paris, CDI" (as it weighs today). */
export function describeLearned(learned: Record<string, number>, loc: Locale) {
  const i = loc === 'fr' ? 0 : 1;
  const label = (k: string) => {
    const [f, ...rest] = k.split(':');
    const v = rest.join(':');
    if (f === 'fam') return FAM_LABEL[v]?.[i] || null;
    if (f === 'co') return v.replace(/\b\w/g, (c) => c.toUpperCase());
    if (f === 'ct') return CT_LABEL[v]?.[i] || v;
    if (f === 'loc') return v.replace(/\b\w/g, (c) => c.toUpperCase());
    if (f === 'sen') return SEN_LABEL[v]?.[i] || null;
    if (f === 'rm') return RM_LABEL[v]?.[i] || null;
    if (f === 'sal') return loc === 'fr' ? 'les offres avec salaire affiché' : 'offers with a stated salary';
    return null;
  };
  const entries = Object.entries(decayedLearned(learned)).filter(([k]) => k !== '_t' && k !== 'fam:other');
  const pick = (sign: 1 | -1) => entries.filter(([, v]) => v * sign >= 1).sort((a, b) => b[1] * sign - a[1] * sign).map(([k]) => label(k)).filter(Boolean).slice(0, 5) as string[];
  return { likes: pick(1), dislikes: pick(-1), signals: entries.length };
}
