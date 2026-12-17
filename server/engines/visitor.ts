import { z } from 'zod';
import { q, uid, audit } from '../db';
import { env } from '../env';
import type { Job, Locale, Passport, Preferences, Goal } from '../../shared/types';
import { JOB_SELECT, rowToJob, getJob, isoUtc } from './jobs';
import { computeMatch, hardCheck, rankOf, learnFromSwipe, ADJACENT, type HybridMatch } from './matching';
import { titleFamily, seniorityOf, sectorsOf, norm } from './ontology';
import { DEFAULT_PREFS, getLearned, getPreferences, getProfile, savePreferences } from './passport';
import { analyzeJob } from './writer';
import { saveForLater } from '../agents/applications';

/**
 * Visitor feed: offers ranked for someone who has no account yet, from five quick answers.
 *
 * The answers become a synthetic Passport + Preferences, and every open offer goes through the same deterministic
 * engine as the app (hardCheck → computeMatch → rankOf). On top of that relevance ranking, attractiveness decides
 * which of the relevant offers lead ("les plus belles") — a known company with a logo, a stated salary, a recent and
 * well written posting — and the first cards never repeat a company. The synthetic passport only exists for ranking:
 * it is never stored, and the reasons shown to the visitor quote their answers and the posting, never a skill they
 * did not claim.
 */

export const LOOKING = ['internship', 'apprenticeship', 'first_job', 'fixed_term'] as const;
export const DOMAIN_KEYS = ['tech', 'data', 'product', 'marketing', 'sales', 'finance', 'consulting', 'hr', 'legal', 'design', 'industry', 'supply'] as const;
export const PLACES = ['paris', 'lyon', 'lille', 'bordeaux', 'marseille', 'nantes', 'toulouse', 'remote', 'anywhere'] as const;
export const LEVELS = ['bac3', 'master', 'graduate'] as const;
export const PRIORITIES = ['big_company', 'startup', 'salary', 'remote', 'impact', 'training'] as const;
export type DomainKey = (typeof DOMAIN_KEYS)[number];

const uniq = <T,>(xs: T[]) => [...new Set(xs)];
export const VisitorAnswersSchema = z.object({
  looking: z.array(z.enum(LOOKING)).min(1).max(LOOKING.length).transform(uniq),
  domains: z.array(z.enum(DOMAIN_KEYS)).min(1).max(3).transform(uniq),
  places: z.array(z.enum(PLACES)).min(1).max(PLACES.length).transform(uniq),
  level: z.enum(LEVELS),
  priorities: z.array(z.enum(PRIORITIES)).max(2).default([]).transform(uniq),
});
export type VisitorAnswers = z.infer<typeof VisitorAnswersSchema>;

/**
 * Domain → what the engine understands. `fams` are job families of ontology.ts (titleFamily), `roles` are written so
 * that titleFamily resolves them to those families (they become the user's target roles at signup), `skills` are
 * canonical skills and `words` the vocabulary of the field (both feed the semantic and skill signals of computeMatch).
 */
export const DOMAINS: Record<DomainKey, { fams: string[]; roles: string[]; skills: string[]; words: string; fr: string; en: string }> = {
  tech: { fams: ['engineering'], roles: ['Développeur', 'Software engineer'], skills: ['javascript', 'typescript', 'react', 'python', 'cloud', 'devops'], words: 'développeur développement logiciel software engineer developer web mobile backend frontend full stack api cloud', fr: 'tech et développement', en: 'tech and software' },
  data: { fams: ['data'], roles: ['Data analyst', 'Data scientist'], skills: ['data analysis', 'sql', 'python', 'machine learning', 'power bi'], words: 'data analyst data scientist analyse de données analytics machine learning intelligence artificielle statistiques dashboards', fr: 'data et IA', en: 'data and AI' },
  product: { fams: ['product', 'project'], roles: ['Product manager', 'Chef de projet'], skills: ['product management', 'project management', 'agile'], words: 'product manager product owner chef de projet gestion de projet roadmap agile', fr: 'produit et gestion de projet', en: 'product and project management' },
  marketing: { fams: ['marketing'], roles: ['Marketing', 'Communication'], skills: ['marketing', 'content marketing', 'social media', 'seo', 'communication'], words: 'marketing communication growth brand contenu réseaux sociaux acquisition campagnes', fr: 'marketing et communication', en: 'marketing and communications' },
  sales: { fams: ['sales', 'customer'], roles: ['Commercial', 'Business developer', 'Customer success'], skills: ['sales', 'negotiation', 'crm', 'customer success'], words: 'commercial vente business development account manager relation client customer success prospection', fr: 'commerce et vente', en: 'sales' },
  finance: { fams: ['finance'], roles: ['Contrôleur de gestion', 'Financial analyst', 'Audit'], skills: ['finance', 'accounting', 'financial modeling', 'excel'], words: 'finance contrôle de gestion audit comptabilité analyse financière reporting fp&a', fr: 'finance et audit', en: 'finance and audit' },
  consulting: { fams: ['consulting'], roles: ['Consultant'], skills: ['consulting', 'strategy', 'problem solving'], words: 'conseil consultant consulting stratégie transformation business analyst', fr: 'conseil', en: 'consulting' },
  hr: { fams: ['people'], roles: ['Recruteur', 'RH'], skills: ['hr'], words: 'ressources humaines rh recrutement talent acquisition people', fr: 'RH', en: 'HR' },
  legal: { fams: ['legal'], roles: ['Juriste', 'Legal counsel'], skills: ['legal'], words: 'juriste juridique droit legal counsel compliance conformité contrats', fr: 'droit', en: 'law' },
  design: { fams: ['design'], roles: ['Product designer', 'UX designer'], skills: ['ux design', 'ui design', 'figma', 'user research'], words: 'design ux ui product designer figma recherche utilisateur interface', fr: 'design et UX', en: 'design and UX' },
  industry: { fams: ['industry'], roles: ['Ingénieur production', 'Ingénieur méthodes'], skills: ['project management'], words: 'ingénieur production méthodes qualité industrialisation process manufacturing maintenance usine', fr: 'ingénierie et industrie', en: 'engineering and industry' },
  supply: { fams: ['operations'], roles: ['Supply chain', 'Acheteur'], skills: ['supply chain', 'negotiation', 'excel'], words: 'supply chain logistique achats approvisionnement procurement opérations', fr: 'supply chain et achats', en: 'supply chain and purchasing' },
};

const CITY: Record<string, string> = { paris: 'Paris', lyon: 'Lyon', lille: 'Lille', bordeaux: 'Bordeaux', marseille: 'Marseille', nantes: 'Nantes', toulouse: 'Toulouse' };
const CONTRACTS: Record<(typeof LOOKING)[number], string[]> = { internship: ['internship'], apprenticeship: ['apprenticeship'], first_job: ['permanent', 'graduate'], fixed_term: ['fixed_term'] };

/* ───────────── Answers → the engine's inputs ───────────── */

export function prefsFromAnswers(a: VisitorAnswers): Preferences {
  const cities = a.places.filter((p) => CITY[p]).map((p) => CITY[p]);
  const anywhere = a.places.includes('anywhere');
  const remote = a.places.includes('remote');
  // "Télétravail" alone = remote offers from France; with cities = those cities, plus remote offers from France.
  const locations = anywhere ? ['France'] : cities.length ? [...cities, ...(remote ? ['Télétravail'] : [])] : ['France'];
  const sizes = [...(a.priorities.includes('big_company') ? ['large'] : []), ...(a.priorities.includes('startup') ? ['startup', 'scaleup'] : [])];
  const envs = [...(a.priorities.includes('impact') ? ['mission'] : []), ...(a.priorities.includes('training') ? ['learning'] : []), ...(a.priorities.includes('remote') ? ['flex'] : [])];
  return {
    ...DEFAULT_PREFS,
    roles: uniq(a.domains.flatMap((d) => DOMAINS[d].roles)),
    contracts: uniq(a.looking.flatMap((l) => CONTRACTS[l])),
    locations,
    remote: remote && !cities.length && !anywhere ? 'remote' : 'any',
    seniority: a.level === 'graduate' ? 'junior' : a.level === 'master' ? 'intern' : 'intern',
    companySizes: sizes,
    environments: envs,
  };
}

export function goalFromAnswers(a: VisitorAnswers): Goal {
  if (a.looking.includes('first_job')) return 'first_job';
  if (a.looking.length === 1 && a.looking[0] === 'internship') return 'internship';
  if (a.looking.length === 1 && a.looking[0] === 'apprenticeship') return 'apprenticeship';
  return 'explore';
}

/**
 * The synthetic passport used for ranking only (never saved). Field vocabulary sits in the headline and skill names:
 * the semantic signal reads them, while the summary stays empty so no language is assumed (a must-have language is
 * only enforced against languages a real profile documents).
 */
export function passportFromAnswers(a: VisitorAnswers): Passport {
  const d = a.domains.map((k) => DOMAINS[k]);
  const city = a.places.map((p) => CITY[p]).find(Boolean) || '';
  return {
    profile: { firstName: '', lastName: '', email: '', phone: '', headline: d.map((x) => x.words).join(' '), summary: '', city, country: 'France', links: [], mobility: '', availability: '', workAuthorization: '', goal: goalFromAnswers(a), onboardingStep: 0, onboardingDone: false, agentPaused: false },
    experiences: [],
    education: [{ id: 'ed_visitor', school: '', degree: a.level === 'bac3' ? 'Bac+3' : a.level === 'master' ? 'Master' : 'Master', field: '' }],
    skills: uniq(d.flatMap((x) => x.skills)).map((name, i) => ({ id: `sk_v${i}`, name, category: 'hard' as const })),
    languages: [],
    items: [],
    completeness: { score: 0, missing: [] },
  };
}

/* ───────────── The corpus: every open public offer, Job objects kept between requests ───────────── */
interface Corpus { checkedAt: number; sig: string; jobs: Job[]; byId: Map<string, { job: Job; key: string }>; perCompany: Map<string, number> }
let corpus: Corpus | null = null;
const CORPUS_WHERE = "j.status != 'expired' AND j.owner_user_id IS NULL AND (j.is_demo = 0 OR ? = 1)";

/**
 * Loaded once, then checked at most every 30 s against a cheap signature (count, last update, last insert). A change
 * reloads the rows but reuses the Job objects of unchanged offers, so their text analysis (cached per Job object in
 * matching.ts) is not redone.
 */
export function visitorCorpus(): Corpus {
  const now = Date.now();
  if (corpus && now - corpus.checkedAt < 30_000) return corpus;
  const demo = env.demoMode ? 1 : 0;
  const s = q.get<any>(`SELECT COUNT(*) n, MAX(COALESCE(j.updated_at,'')) u, MAX(j.rowid) r, MAX(j.last_checked_at) c FROM jobs j WHERE ${CORPUS_WHERE}`, [demo]);
  const sig = `${s?.n}|${s?.u}|${s?.r}`;
  if (corpus && corpus.sig === sig) {
    corpus.checkedAt = now;
    return corpus;
  }
  const rows = q.all<any>(`${JOB_SELECT} WHERE ${CORPUS_WHERE} ORDER BY COALESCE(j.published_at, j.created_at) DESC`, [demo]);
  const byId = new Map<string, { job: Job; key: string }>();
  const jobs: Job[] = [];
  const perCompany = new Map<string, number>();
  for (const r of rows) {
    const key = `${r.content_hash || ''}|${r.updated_at || ''}|${r.status}`;
    const prev = corpus?.byId.get(r.id);
    let job: Job;
    if (prev && prev.key === key) {
      job = prev.job;
      job.lastCheckedAt = isoUtc(r.last_checked_at) as string;
    } else job = rowToJob(r);
    byId.set(r.id, { job, key });
    jobs.push(job);
    perCompany.set(job.company.id, (perCompany.get(job.company.id) || 0) + 1);
  }
  corpus = { checkedAt: now, sig, jobs, byId, perCompany };
  return corpus;
}
export function resetVisitorCorpus() {
  corpus = null;
}

/* ───────────── Attractiveness and the visitor's priorities (soft boosts only) ───────────── */
const STARTUP = /\b(start-?up|scale-?up|jeune pousse|series [abc]|s[ée]rie [abc]|lev[ée]e de fonds)\b/i;
const TRAINING = /\b(mentor|mentorat|tutorat|tuteur|tutrice|formation|parcours d'int[ée]gration|onboarding|graduate program|accompagnement)\b/i;
const IMPACT_WORDS = /\b(impact|[ée]conomie sociale|ess|rse|d[ée]veloppement durable|transition [ée]cologique|climat|climate|sustainab\w*|mission sociale|b corp)\b/i;
const IMPACT_SECTORS = ['health', 'energy', 'education', 'nonprofit', 'public'];

/** How "beautiful" an offer is, whoever looks at it: logo, salary, a real description with missions and a profile. */
export function attractiveness(job: Job): { score: number; parts: Record<string, number> } {
  const len = (job.descriptionText || '').length;
  const missions = ((job as any).missions as string[] | undefined)?.length ?? analyzeJob(job).missions.length;
  const parts: Record<string, number> = {
    logo: job.company.logoUrl ? 4 : job.company.domain ? 1 : 0,
    salary: job.salary?.min || job.salary?.max ? 4 : job.salary?.text ? 2 : 0,
    text: len >= 800 && len <= 12000 ? 1.5 : len >= 400 ? 0.5 : -2,
    missions: missions >= 3 ? 1.5 : missions >= 1 ? 0.5 : 0,
    title: job.title.length <= 80 && job.title !== job.title.toUpperCase() ? 0.5 : -1,
  };
  return { score: Object.values(parts).reduce((s, x) => s + x, 0), parts };
}

function levelBonus(a: VisitorAnswers, sen: string): number {
  const early = sen === 'intern' || sen === 'apprentice';
  if (a.level === 'bac3') return early ? 6 : sen === 'junior' ? 2 : -4;
  if (a.level === 'master') return early ? 4 : sen === 'junior' ? 4 : -2;
  return sen === 'junior' ? 6 : early && !a.looking.some((l) => l === 'internship' || l === 'apprenticeship') ? -6 : 0;
}

type Boost = { key: string; pts: number; fr: string; en: string };
function priorityBoosts(a: VisitorAnswers, job: Job, companyOffers: number): Boost[] {
  const out: Boost[] = [];
  const text = `${job.company.description || ''}\n${job.descriptionText.slice(0, 5000)}`;
  for (const p of a.priorities) {
    if (p === 'salary' && (job.salary?.min || job.salary?.max)) out.push({ key: p, pts: 5, fr: 'Salaire affiché dans l\'annonce, ce qui compte pour toi', en: 'Salary stated in the posting, which matters to you' });
    if (p === 'remote' && (job.remote === 'remote' || job.remote === 'hybrid')) out.push({ key: p, pts: job.remote === 'remote' ? 5 : 3, fr: job.remote === 'remote' ? 'Poste en télétravail, ce qui compte pour toi' : 'Télétravail en partie, ce qui compte pour toi', en: job.remote === 'remote' ? 'Remote role, which matters to you' : 'Partly remote, which matters to you' });
    if (p === 'big_company' && companyOffers >= 15) out.push({ key: p, pts: companyOffers >= 50 ? 4 : 2, fr: `Une grande structure : ${companyOffers} offres ouvertes en ce moment`, en: `A large employer: ${companyOffers} open offers right now` });
    if (p === 'startup' && STARTUP.test(text)) out.push({ key: p, pts: 3, fr: 'Une startup, comme tu le souhaites', en: 'A startup, as you wished' });
    if (p === 'impact') {
      const sector = sectorsOf(text).find((s) => IMPACT_SECTORS.includes(s));
      if (sector || IMPACT_WORDS.test(text)) out.push({ key: p, pts: 4, fr: 'Une entreprise tournée vers l\'impact', en: 'An impact-driven company' });
    }
    if (p === 'training' && TRAINING.test(text)) out.push({ key: p, pts: 3, fr: 'Formation et accompagnement mentionnés dans l\'annonce', en: 'Training and mentoring mentioned in the posting' });
  }
  return out;
}

/* ───────────── Ranking ───────────── */
export type VisitorTier = 'strong' | 'check' | 'stretch';
export interface VisitorPick {
  job: Job; m: HybridMatch; rank: number; tier: VisitorTier; inDomain: boolean; relevant: boolean; boosts: Boost[]; attract: number;
  /** Why a step-sideways card is not a strict match: another field, another place, another contract. */
  relaxed: 'field' | 'place' | 'contract' | null;
}
export const FEED_SIZE = 8;
/** Below this internal score an in-domain offer is not counted as « pour toi » (same scale as RELEVANT_SCORE). */
export const VISITOR_MIN_SCORE = 50;

/** Titles that never suit a student or a first job, whatever seniority the posting declares. */
const TOO_SENIOR = /\b(engineering manager|head of|director|directeur|directrice|vp|vice president|principal|staff|chief|cto|ceo|cfo|coo|managing)\b/i;
const EXPERIENCED = /\b(experienced|exp[ée]riment[ée]e?|confirm[ée]e?|manager|responsable)\b/i;
const EARLY_TITLE = /\b(stage|stagiaire|intern|internship|alternance|alternant|apprenti|apprentice|work study|junior|graduate|d[ée]butant)\b/i;

/**
 * One pass of the engine over the corpus with the given preferences. `relax` marks the passes that loosen a criterion
 * because the strict one found too little: their offers are shown as a step sideways, with what differs.
 */
function scorePass(a: VisitorAnswers, P: Passport, prefs: Preferences, loc: Locale, exclude: Set<string>, relax: 'place' | 'contract' | null) {
  const c = visitorCorpus();
  const goal = goalFromAnswers(a);
  const fams = new Set(a.domains.flatMap((d) => DOMAINS[d].fams));
  const near = new Set([...fams].flatMap((f) => ADJACENT[f] || []));
  const onlyEarly = a.looking.every((l) => l === 'internship' || l === 'apprenticeship');
  const picks: VisitorPick[] = [];
  let hardOk = 0;
  for (const job of c.jobs) {
    if (exclude.has(job.id)) continue;
    // Hard criteria first (cheap): contract, place, work mode, excluded companies, expiry.
    if (!hardCheck(job, P, prefs, loc).ok) continue;
    hardOk++;
    const sen = ((job as any).seniority as string | null) || seniorityOf(job.title, job.descriptionText);
    // Students and first jobs only: senior, lead and management offers are never shown to a visitor.
    if (sen === 'senior' || sen === 'lead' || TOO_SENIOR.test(job.title)) continue;
    // Looking for a stage or an alternance: an offer with no stated contract only counts when it reads like one.
    if (onlyEarly && !job.contract && sen !== 'intern' && sen !== 'apprentice' && !EARLY_TITLE.test(job.title)) continue;
    const m = computeMatch(job, P, prefs, {}, loc);
    const fam = titleFamily(job.title);
    const inDomain = !!fam && fams.has(fam);
    // Family unknown from the title: only when the posting really speaks the field's language.
    const closeText = !fam && (m.signals.semantic ?? 0) >= 0.35 && (m.signals.coreMatched ?? 0) >= 1;
    const fits = (inDomain || closeText) && m.score >= VISITOR_MIN_SCORE;
    const relevant = fits && !relax;
    const adjacent = !fits && !!fam && near.has(fam) && m.score >= VISITOR_MIN_SCORE - 5;
    if (!fits && !adjacent) continue;
    const attract = attractiveness(job).score;
    const boosts = priorityBoosts(a, job, c.perCompany.get(job.company.id) || 0);
    const contractBonus = job.contract ? 3 : -3;
    const seniorPenalty = EXPERIENCED.test(job.title) && !EARLY_TITLE.test(job.title) ? -8 : 0;
    const rank = rankOf(m, job, goal, {}) + levelBonus(a, sen) + contractBonus + seniorPenalty + attract * 1.2 + boosts.reduce((s, b) => s + b.pts, 0) - (relax ? 30 : 0) - (fits ? 0 : 15);
    const tier: VisitorTier = !relevant ? 'stretch' : inDomain && job.contract ? 'strong' : 'check';
    picks.push({ job, m, rank, tier, inDomain, relevant, boosts, attract, relaxed: relax ?? (fits ? null : 'field') });
  }
  return { picks, hardOk };
}

export function rankForVisitor(a: VisitorAnswers, loc: Locale = 'fr') {
  const t0 = performance.now();
  const c = visitorCorpus();
  const tLoad = performance.now() - t0;
  const P = passportFromAnswers(a);
  const prefs = prefsFromAnswers(a);
  const strict = scorePass(a, P, prefs, loc, new Set(), null);
  const relevant = strict.picks.filter((p) => p.relevant).sort((x, y) => y.rank - x.rank);
  const shown = diversify(relevant, FEED_SIZE);
  // Too few offers for these exact answers: complete, clearly labelled, first with a neighbouring field, then
  // elsewhere in France, then with another contract. The count « pour toi » only ever counts the strict matches.
  const fill = (pool: VisitorPick[]) => {
    if (shown.length >= FEED_SIZE) return;
    const sorted = pool.filter((p) => !shown.includes(p)).sort((x, y) => y.rank - x.rank);
    shown.push(...diversify(sorted, FEED_SIZE - shown.length, new Set(shown.map((s) => s.job.company.id))));
  };
  fill(strict.picks.filter((p) => !p.relevant));
  let passes = 1;
  if (shown.length < FEED_SIZE && !a.places.includes('anywhere')) {
    passes++;
    fill(scorePass(a, P, { ...prefs, locations: ['France'], remote: 'any' }, loc, new Set(shown.map((s) => s.job.id)), 'place').picks);
  }
  if (shown.length < FEED_SIZE) {
    passes++;
    fill(scorePass(a, P, { ...prefs, contracts: [] }, loc, new Set(shown.map((s) => s.job.id)), 'contract').picks);
  }
  const shownRelevant = shown.filter((s) => s.relevant).length;
  return {
    picks: shown,
    total: relevant.length,
    more: Math.max(0, relevant.length - shownRelevant),
    stats: { corpus: c.jobs.length, hardOk: strict.hardOk, scored: strict.picks.length, passes, ms: Math.round(performance.now() - t0), loadMs: Math.round(tLoad) },
  };
}

/** Best first, one card per company as long as other companies are left; then the rest by rank. */
export function diversify<T extends { job: Job }>(sorted: T[], n: number, taken = new Set<string>()): T[] {
  const out: T[] = [];
  const used = new Set(taken);
  for (const s of sorted) {
    if (out.length >= n) break;
    if (used.has(s.job.company.id)) continue;
    used.add(s.job.company.id);
    out.push(s);
  }
  for (const s of sorted) {
    if (out.length >= n) break;
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

/* ───────────── What the visitor sees: tier + reasons from their answers, never a number ───────────── */
const CONTRACT_TXT: Record<string, [string, string]> = { permanent: ['CDI', 'Permanent role'], fixed_term: ['CDD', 'Fixed-term role'], internship: ['Stage', 'Internship'], apprenticeship: ['Alternance', 'Apprenticeship'], vie: ['VIE', 'VIE'], freelance: ['Freelance', 'Freelance'] };
export const VISITOR_TIERS: Record<VisitorTier, [string, string]> = {
  strong: ['Correspond à tes réponses', 'Matches your answers'],
  check: ['Proche de ce que tu cherches', 'Close to what you are looking for'],
  stretch: ['Un pas de côté, dans un métier voisin', 'A step sideways, in a related field'],
};

export function visitorFit(p: VisitorPick, a: VisitorAnswers, loc: Locale) {
  const fr = loc === 'fr';
  const job = p.job;
  const reasons: string[] = [];
  const outside: { key: string; text: string }[] = [];
  // 1. Their own criteria this offer meets: contract and place, in one sentence.
  const contractOk = !!job.contract && a.looking.some((l) => CONTRACTS[l].includes(job.contract as string));
  const where = norm(`${job.location} ${job.country || ''}`);
  const city = a.places.map((x) => CITY[x]).find((c) => c && (where.includes(norm(c)) || (c === 'Paris' && /ile de france|la defense|boulogne|issy|levallois|neuilly/.test(where))));
  const wantsRemote = a.places.includes('remote');
  const crit: string[] = [];
  if (contractOk) crit.push(CONTRACT_TXT[job.contract as string][fr ? 0 : 1]);
  if (city) crit.push(fr ? `à ${city}` : `in ${city}`);
  else if (job.remote === 'remote' && wantsRemote) crit.push(fr ? 'en télétravail' : 'remote');
  else if (a.places.includes('anywhere') && job.location) {
    const place = job.location.split(/[,;·(]/)[0].trim();
    crit.push(fr ? `à ${place}` : `in ${place}`);
  }
  if (crit.length) reasons.push(fr ? `${crit.join(' ')}, comme tu le cherches` : `${crit.join(' ')}, as you asked`);
  if (!city && job.remote === 'remote' && !wantsRemote && !a.places.includes('anywhere')) reasons.push(fr ? 'Poste en télétravail, donc accessible depuis chez toi' : 'Remote role, so open from where you live');
  // 2. Their field.
  const fam = titleFamily(job.title);
  const dom = a.domains.find((d) => fam && DOMAINS[d].fams.includes(fam));
  if (p.relaxed === 'field') reasons.push(fr ? 'Un métier voisin de ceux que tu as choisis' : 'A role next to the fields you picked');
  else if (dom) reasons.push(fr ? `Un poste en ${DOMAINS[dom].fr}, le domaine que tu as choisi` : `A role in ${DOMAINS[dom].en}, the field you picked`);
  else reasons.push(fr ? 'Une annonce proche du domaine que tu as choisi' : 'A posting close to the field you picked');
  // 3. What matters to them, then facts that make the offer attractive.
  for (const b of p.boosts) reasons.push(fr ? b.fr : b.en);
  const top = job.salary?.max || job.salary?.min;
  if (top && !p.boosts.some((b) => b.key === 'salary')) reasons.push(fr ? 'Salaire affiché dans l\'annonce' : 'Salary stated in the posting');
  // What differs from their answers, said plainly.
  if (p.relaxed === 'place') outside.push({ key: 'place', text: fr ? `Ailleurs en France${job.location ? ` (${job.location.split(/[,;·(]/)[0].trim()})` : ''}, car il y a peu d'offres là où tu cherches` : `Elsewhere in France${job.location ? ` (${job.location.split(/[,;·(]/)[0].trim()})` : ''}, as there are few offers where you are looking` });
  if (p.relaxed === 'contract' && job.contract && CONTRACT_TXT[job.contract]) outside.push({ key: 'contract', text: fr ? `Un autre contrat que celui que tu cherches : ${CONTRACT_TXT[job.contract][0]}` : `Another contract than the one you want: ${CONTRACT_TXT[job.contract][1]}` });
  const gaps: string[] = [];
  if (!job.contract) gaps.push(fr ? 'Le type de contrat n\'est pas précisé dans l\'annonce' : 'The posting does not state the contract type');
  return {
    tier: { key: p.tier, label: VISITOR_TIERS[p.tier][fr ? 0 : 1] },
    reasons: uniq(reasons).slice(0, 3),
    gaps,
    exploration: p.tier === 'stretch',
    outsideCriteria: outside,
  };
}

/* ───────────── Signup: the visitor's answers and swipes become the new account's starting point ───────────── */
export const VisitorDecisionSchema = z.object({ jobId: z.string().min(1).max(60), action: z.enum(['like', 'pass', 'save']) });
export const VisitorPayloadSchema = z.object({ answers: VisitorAnswersSchema, decisions: z.array(VisitorDecisionSchema).max(20).default([]) });
export type VisitorPayload = z.infer<typeof VisitorPayloadSchema>;

/**
 * Applies the questionnaire and the swipes to an account.
 *  - Preferences (roles, contracts, places, work mode, company sizes, environments), goal and city: only while the
 *    account has not finished onboarding (a new account), so an existing user's settings are never overwritten.
 *    Onboarding is then marked done: the questionnaire asked everything the onboarding needs before showing offers
 *    (goal, roles, place, contract); the CV is offered right after, in the same flow, and stays optional as it is there.
 *  - Swipes: recorded as decisions (they leave the feed) and learned from (learnFromSwipe). A right swipe of a visitor
 *    means « ça m'intéresse »: the offer is kept in Favourites, no application is prepared without the user asking.
 * Never stores the synthetic passport: no skill or experience is written to the profile.
 */
export function applyVisitorPayload(userId: string, payload: VisitorPayload) {
  const a = payload.answers;
  const profile = getProfile(userId);
  const applyPrefs = !profile.onboardingDone;
  let recorded = 0;
  q.tx(() => {
    if (applyPrefs) {
      const p = prefsFromAnswers(a);
      const current = getPreferences(userId);
      savePreferences(userId, {
        roles: uniq([...current.roles, ...p.roles]), contracts: p.contracts, locations: p.locations, remote: p.remote, seniority: p.seniority,
        companySizes: uniq([...current.companySizes, ...p.companySizes]), environments: uniq([...current.environments, ...p.environments]),
      });
      const city = a.places.map((x) => CITY[x]).find(Boolean) || null;
      q.run('UPDATE candidate_profiles SET goal=?, city=COALESCE(NULLIF(city,\'\'), ?), onboarding_step=MAX(onboarding_step, 7), onboarding_done=1 WHERE user_id=?', [goalFromAnswers(a), city, userId]);
      q.run("INSERT OR IGNORE INTO badges (user_id,badge) VALUES (?, 'onboarded')", [userId]);
    }
    let learned = getLearned(userId);
    const seen = new Set<string>();
    for (const d of payload.decisions) {
      if (seen.has(d.jobId)) continue;
      seen.add(d.jobId);
      const row = q.get<any>('SELECT owner_user_id, status FROM jobs WHERE id=?', [d.jobId]);
      if (!row || row.owner_user_id || row.status === 'expired') continue;
      if (q.get('SELECT 1 FROM job_interactions WHERE user_id=? AND job_id=? AND action IN (\'like\',\'pass\',\'save\')', [userId, d.jobId])) continue;
      const job = getJob(d.jobId);
      if (!job) continue;
      let applicationId: string | null = null;
      let createdApp = false;
      if (d.action !== 'pass') {
        createdApp = !q.get('SELECT 1 FROM applications WHERE user_id=? AND job_id=?', [userId, job.id]);
        applicationId = saveForLater(userId, job.id);
      }
      q.run('INSERT INTO job_interactions (id,user_id,job_id,action,reason) VALUES (?,?,?,?,?)', [uid('ji_'), userId, job.id, d.action, JSON.stringify({ reason: null, applicationId, createdApp, source: 'visitor' })]);
      learned = learnFromSwipe(learned, job, d.action);
      recorded++;
    }
    if (recorded) q.run("UPDATE preferences SET learned=?, updated_at=datetime('now') WHERE user_id=?", [learned, userId]);
  });
  audit(userId, 'visitor.applied', userId, { prefs: applyPrefs, decisions: recorded });
  return { prefsApplied: applyPrefs, decisions: recorded };
}

/** Background warm-up: loads the corpus and analyses every offer once, in small slices so the server stays responsive. */
export async function warmVisitorFeed() {
  const c = visitorCorpus();
  const sample = VisitorAnswersSchema.parse({ looking: ['internship'], domains: ['data'], places: ['paris'], level: 'master' });
  const P = passportFromAnswers(sample);
  const prefs = prefsFromAnswers(sample);
  for (let i = 0; i < c.jobs.length; i += 150) {
    for (const job of c.jobs.slice(i, i + 150)) computeMatch(job, P, prefs, {}, 'fr');
    await new Promise((r) => setImmediate(r));
  }
}
