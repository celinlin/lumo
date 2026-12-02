/** Score from which an offer counts as "pertinente" in the feed and recap. */
export const RELEVANT_SCORE = 65;
import type { Job, Match, MatchBreakdown, Passport, Preferences, Locale } from '../../shared/types';
import { canonicalSkill, extractSkills, norm, seniorityOf, titleFamily, displayTerm } from './ontology';
import { candidateSkillSet } from './passport';

/**
 * Smart Matching Engine — deterministic & explainable.
 * Score = compatibility with the OFFER (not a probability of being hired).
 * Eligibility (hard criteria) and ATS readability are reported separately.
 */
const L = (loc: Locale, fr: string, en: string) => (loc === 'fr' ? fr : en);

const CONTRACT_FR: Record<string, [string, string]> = { permanent: ['CDI', 'Permanent'], fixed_term: ['CDD', 'Fixed-term'], internship: ['Stage', 'Internship'], apprenticeship: ['Alternance', 'Apprenticeship'], vie: ['VIE', 'VIE'], freelance: ['Freelance', 'Freelance'] };
const REMOTE_FR: Record<string, [string, string]> = { remote: ['télétravail', 'remote'], hybrid: ['hybride', 'hybrid'], onsite: ['sur site', 'on-site'] };
const lbl = (m: Record<string, [string, string]>, v: string | null | undefined, loc: Locale) => (v && m[v] ? m[v][loc === 'fr' ? 0 : 1] : v || '');

const SENIORITY_RANK = { intern: 0, apprentice: 0, junior: 1, mid: 2, senior: 3, lead: 4 } as const;

function candidateSeniority(p: Passport): number {
  let months = 0;
  for (const e of p.experiences) {
    const s = e.start ? new Date(e.start.length === 4 ? `${e.start}-01-01` : e.start) : null;
    const en = e.current || !e.end ? new Date() : new Date(e.end.length === 4 ? `${e.end}-12-31` : e.end);
    if (s && !isNaN(+s) && !isNaN(+en)) months += Math.max(0, (en.getTime() - s.getTime()) / (30 * 864e5));
  }
  const y = months / 12;
  if (y < 1) return 0.5;
  if (y < 3) return 1;
  if (y < 6) return 2;
  if (y < 10) return 3;
  return 4;
}

export function computeMatch(job: Job, p: Passport, prefs: Preferences, learned: Record<string, number> = {}, loc: Locale = 'fr'): Match {
  const jobText = `${job.title}\n${job.descriptionText}`;
  const jobSkills = [...new Set([...(job.skills || []).map(canonicalSkill), ...extractSkills(jobText)])];
  const candRaw = candidateSkillSet(p);
  const candText = [p.profile.headline, p.profile.summary, ...p.experiences.flatMap((e) => [e.title, e.description || '', ...e.achievements])].join('\n');
  const cand = new Set([...candRaw.map(canonicalSkill), ...extractSkills(candText)]);

  // Show the candidate's own wording for skills they have, the posting's wording for the ones they lack.
  const candLabel = new Map<string, string>();
  for (const r of candRaw) if (!candLabel.has(canonicalSkill(r))) candLabel.set(canonicalSkill(r), r);
  const label = (s: string, own: boolean) => (own ? candLabel.get(s) || displayTerm(s, candText) : displayTerm(s, jobText));
  const matched = jobSkills.filter((s) => cand.has(s)).map((s) => label(s, true));
  const missingSkills = jobSkills.filter((s) => !cand.has(s)).map((s) => label(s, false));
  const skillScore = jobSkills.length ? matched.length / jobSkills.length : 0.3;

  // Experience relevance: title family alignment + domain overlap
  const jobFam = titleFamily(job.title);
  // Only recent, non-internship experience defines the candidate's job family (an old internship shouldn't).
  const recentCutoff = `${new Date().getFullYear() - 6}`;
  const coreExps = p.experiences.filter((e) => !/\b(stage|stagiaire|intern|internship|alternance)\b/i.test(e.title) && (e.current || !e.end || e.end >= recentCutoff));
  const expFams = (coreExps.length ? coreExps : p.experiences).map((e) => titleFamily(e.title)).filter(Boolean);
  const wantedFams = prefs.roles.map(titleFamily).filter(Boolean);
  const famHit = jobFam && (expFams.includes(jobFam) || wantedFams.includes(jobFam));
  const transferable = !famHit && matched.length >= 2;
  const expScore = famHit ? 1 : transferable ? 0.6 : jobFam ? 0.25 : 0.5;

  // Seniority
  const js = SENIORITY_RANK[seniorityOf(job.title, job.descriptionText)];
  const cs = candidateSeniority(p);
  const diff = js - cs;
  const senScore = diff <= 0.5 && diff >= -1.5 ? 1 : diff > 0.5 ? Math.max(0, 1 - diff * 0.35) : 0.7;

  // Location / remote
  const locs = prefs.locations.map(norm);
  const jl = norm(`${job.location} ${job.country || ''}`);
  const locHit = !locs.length || locs.some((l) => l && jl.includes(l)) || (job.remote === 'remote' && prefs.remote !== 'onsite');
  const remoteOk = prefs.remote === 'any' || !job.remote || job.remote === prefs.remote || (prefs.remote === 'hybrid' && job.remote === 'remote');
  const locScore = (locHit ? 0.7 : 0.1) + (remoteOk ? 0.3 : 0);

  // Contract
  const contractOk = !prefs.contracts.length || !job.contract || prefs.contracts.includes(job.contract);
  const contractScore = contractOk ? 1 : 0.1;

  // Salary — only if the offer states one. Never inferred.
  let salScore = 0.7;
  let salNote = L(loc, 'Salaire non communiqué dans l\'annonce', 'Salary not stated in the posting');
  if (job.salary?.max || job.salary?.min) {
    const top = job.salary.max || job.salary.min || 0;
    if (prefs.salaryMin) {
      salScore = top >= prefs.salaryMin ? 1 : Math.max(0, top / prefs.salaryMin - 0.3);
      salNote = top >= prefs.salaryMin ? L(loc, 'Dans ta fourchette', 'Within your range') : L(loc, 'En dessous de ton minimum', 'Below your minimum');
    } else salNote = L(loc, 'Salaire indiqué', 'Salary stated');
  }

  // Languages required
  const reqLangs = jobSkills.filter((s) => ['english', 'french', 'spanish', 'german'].includes(s));
  const candLangs = new Set(p.languages.map((l) => canonicalSkill(l.name)));
  const langMissing = reqLangs.filter((l) => !candLangs.has(l));
  const langScore = reqLangs.length ? 1 - langMissing.length / reqLangs.length : 1;

  // Education (light signal)
  const eduScore = p.education.length ? 1 : 0.6;

  // Learned preferences (from swipes) — small nudge, capped
  const fam = jobFam || 'other';
  const nudge = Math.max(-0.08, Math.min(0.08, (learned[`fam:${fam}`] || 0) * 0.02 + (learned[`co:${norm(job.company.name)}`] || 0) * 0.02));

  const breakdown: MatchBreakdown[] = [
    { key: 'skills', label: L(loc, 'Compétences', 'Skills'), score: skillScore, weight: 0.32, note: matched.length ? matched.slice(0, 4).join(', ') : L(loc, 'Peu de recoupement documenté', 'Little documented overlap') },
    { key: 'experience', label: L(loc, 'Expérience', 'Experience'), score: expScore, weight: 0.22, note: famHit ? L(loc, 'Même famille de métier', 'Same job family') : transferable ? L(loc, 'Compétences transférables', 'Transferable skills') : L(loc, 'Métier différent', 'Different job family') },
    { key: 'seniority', label: L(loc, 'Séniorité', 'Seniority'), score: senScore, weight: 0.12, note: diff > 0.5 ? L(loc, 'Poste plus senior que ton parcours', 'More senior than your track record') : L(loc, 'Niveau cohérent', 'Level fits') },
    { key: 'location', label: L(loc, 'Lieu & télétravail', 'Location & remote'), score: locScore, weight: 0.12, note: `${job.location || '—'}${job.remote ? ` · ${lbl(REMOTE_FR, job.remote, loc)}` : ''}` },
    { key: 'contract', label: L(loc, 'Contrat', 'Contract'), score: contractScore, weight: 0.08, note: job.contract ? lbl(CONTRACT_FR, job.contract, loc) : L(loc, 'Non précisé', 'Not specified') },
    { key: 'salary', label: L(loc, 'Salaire', 'Salary'), score: salScore, weight: 0.06, note: salNote },
    { key: 'languages', label: L(loc, 'Langues', 'Languages'), score: langScore, weight: 0.05, note: langMissing.length ? langMissing.join(', ') : L(loc, 'OK', 'OK') },
    { key: 'education', label: L(loc, 'Formation', 'Education'), score: eduScore, weight: 0.03, note: p.education[0]?.degree || p.education[0]?.school || '—' },
  ];
  // Job-family alignment gates the whole score: a strong location/contract fit must not lift an unrelated role.
  const ADJACENT: Record<string, string[]> = { project: ['product', 'consulting', 'operations'], product: ['project', 'design', 'data'], data: ['product', 'finance', 'engineering'], consulting: ['project', 'finance', 'operations'], marketing: ['sales', 'customer'], sales: ['customer', 'marketing'], customer: ['sales', 'operations'], design: ['product'], operations: ['project', 'consulting'], finance: ['consulting', 'data'] };
  const adjacent = !!jobFam && [...expFams, ...wantedFams].some((f) => ADJACENT[f as string]?.includes(jobFam));
  const familyFactor = famHit ? 1 : transferable ? 0.85 : adjacent ? 0.8 : jobFam ? 0.55 : 0.8;
  const raw = breakdown.reduce((s, b) => s + b.score * b.weight, 0) * familyFactor + nudge;
  const score = Math.round(Math.max(0, Math.min(1, raw)) * 100);

  // Eligibility (mandatory criteria)
  const blockers: string[] = [];
  const excluded = prefs.excludedCompanies.map(norm);
  if (excluded.includes(norm(job.company.name))) blockers.push(L(loc, 'Entreprise exclue', 'Excluded company'));
  if (prefs.mandatory.includes('contracts') && !contractOk) blockers.push(L(loc, 'Type de contrat hors critères', 'Contract type outside your criteria'));
  if (prefs.mandatory.includes('locations') && !locHit) blockers.push(L(loc, 'Lieu hors critères', 'Location outside your criteria'));
  if (prefs.mandatory.includes('remote') && !remoteOk) blockers.push(L(loc, 'Mode de travail hors critères', 'Work mode outside your criteria'));
  if (prefs.mandatory.includes('salaryMin') && prefs.salaryMin && (job.salary?.max || job.salary?.min) && (job.salary!.max || job.salary!.min)! < prefs.salaryMin)
    blockers.push(L(loc, 'Salaire sous ton minimum', 'Salary below your minimum'));
  if (prefs.mandatory.includes('languages') && langMissing.length) blockers.push(L(loc, 'Langue requise non documentée', 'Required language not documented'));
  if (job.status === 'expired') blockers.push(L(loc, 'Offre expirée', 'Offer expired'));

  const strengths: string[] = [];
  if (matched.length) strengths.push(L(loc, `Tu documentes ${matched.slice(0, 3).join(', ')}`, `You document ${matched.slice(0, 3).join(', ')}`));
  if (famHit) strengths.push(L(loc, 'Ton parcours est dans la même famille de métier', 'Your background is in the same job family'));
  if (transferable) strengths.push(L(loc, 'Tes compétences sont transférables à ce poste', 'Your skills transfer to this role'));
  const relevantExp = p.experiences.find((e) => titleFamily(e.title) === jobFam);
  if (relevantExp) strengths.push(L(loc, `Expérience pertinente : ${relevantExp.title} chez ${relevantExp.company}`, `Relevant experience: ${relevantExp.title} at ${relevantExp.company}`));

  const gaps = missingSkills.slice(0, 4).map((s) => L(loc, `${s} n'est pas encore documenté dans ton profil`, `${s} isn't documented in your profile yet`));
  if (diff > 0.5) gaps.push(L(loc, 'Le poste demande plus d\'expérience que ton parcours actuel', 'The role asks for more experience than your track record'));

  let explanation: string;
  if (matched.length && missingSkills.length)
    explanation = L(loc, `Cette offre correspond à ton expérience en ${matched.slice(0, 2).join(' et ')}. Elle demande aussi ${missingSkills[0]}, que ton profil ne documente pas encore.`, `This role matches your experience in ${matched.slice(0, 2).join(' and ')}. It also asks for ${missingSkills[0]}, which your profile doesn't document yet.`);
  else if (matched.length) explanation = L(loc, `Cette offre s'appuie sur ce que tu sais déjà faire : ${matched.slice(0, 3).join(', ')}.`, `This role builds on what you already do: ${matched.slice(0, 3).join(', ')}.`);
  else explanation = L(loc, 'Peu de compétences en commun documentées. À explorer si le métier t\'attire.', 'Few documented skills in common. Worth exploring if the field appeals to you.');

  return { score, breakdown, explanation, strengths, gaps, eligibility: { ok: blockers.length === 0, blockers } };
}

/** One-line card reason, short and human. */
export function cardReason(m: Match, loc: Locale) {
  const top = [...m.breakdown].sort((a, b) => b.score * b.weight - a.score * a.weight)[0];
  if (!m.eligibility.ok) return m.eligibility.blockers[0];
  if (top.key === 'skills' && top.note) return L(loc, `Recoupe ${top.note}`, `Overlaps ${top.note}`);
  return m.strengths[0] || m.explanation;
}

/** Learning from swipes: bounded counters per job family / company. Resettable. */
export function learnFromSwipe(learned: Record<string, number>, job: Job, action: 'like' | 'pass' | 'save') {
  const d = action === 'pass' ? -1 : 1;
  const fam = `fam:${titleFamily(job.title) || 'other'}`;
  const co = `co:${norm(job.company.name)}`;
  learned[fam] = Math.max(-4, Math.min(4, (learned[fam] || 0) + d));
  learned[co] = Math.max(-4, Math.min(4, (learned[co] || 0) + d));
  if (job.contract) learned[`ct:${job.contract}`] = Math.max(-4, Math.min(4, (learned[`ct:${job.contract}`] || 0) + d));
  return learned;
}
