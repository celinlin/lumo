import type { Passport, QualityReport, Locale, Change } from '../../shared/types';
import { type CvContent, type CvSettings, cvToText, estimateLines } from '../../shared/cv';
import { candidateSkillSet } from './passport';
import { canonicalSkill, extractSkills, norm } from './ontology';
import { CLICHES } from './writer';

/**
 * Quality Agent — deterministic truthfulness & readability checks.
 * Any change introducing a number, skill or employer absent from the passport is auto-rejected.
 */
function numbersIn(t: string) {
  return new Set((t.match(/\d+(?:[.,]\d+)?\s?%?/g) || []).map((x) => x.replace(/\s/g, '').replace(',', '.')));
}

export function passportCorpus(p: Passport) {
  return [
    p.profile.headline, p.profile.summary,
    ...p.experiences.flatMap((e) => [e.title, e.company, e.description || '', ...e.achievements, e.start || '', e.end || '']),
    ...p.education.flatMap((e) => [e.school, e.degree || '', e.field || '', e.description || '', e.start || '', e.end || '']),
    ...p.skills.map((s) => s.name), ...p.languages.map((l) => `${l.name} ${l.level}`), ...p.items.map((i) => `${i.title} ${i.description || ''}`),
  ].join('\n');
}

/* ───────────── Invention guard ─────────────
 * HARD RULE: Lumo never invents skills, experiences or achievements. Every generated claim (CV change, letter
 * sentence, form answer) is checked against the candidate's own facts (Career Passport). Unsupported claims are
 * dropped (CV changes, letter/answer sentences) and reported in plain words. Deterministic, no AI involved.
 */
export interface ProfileFacts { nums: Set<string>; skills: Set<string>; corpus: string; orgs: string[] }
export interface Claim { kind: 'figure' | 'skill' | 'credential' | 'employer'; value: string }

export function profileFacts(p: Passport): ProfileFacts {
  const corpus = passportCorpus(p);
  const skills = new Set([...candidateSkillSet(p), ...extractSkills(corpus)].map(canonicalSkill));
  const orgs = [...p.experiences.map((e) => e.company), ...p.education.map((e) => e.school), ...p.items.map((i) => i.org || '')].filter(Boolean).map(norm);
  return { nums: numbersIn(corpus), skills, corpus: norm(corpus), orgs };
}

const CREDENTIALS = /\b(master|mba|phd|doctorat|doctorate|licence|bachelor|bts|dut|certification|certificate|certified|certifi[ée]e?s?)(?![a-z])/gi;
const FIRST_PERSON = /(^|[\s(])(j['’]|(je|moi|mon|ma|mes|i|i['’]m|i['’]ve|my|me)(?=[\s,.;:!?)]|$))/i;
/** Quoted passages («…», "…", “…”) are citations of the posting or the company, not claims about the candidate. */
const stripQuotes = (t: string) => t.replace(/«[^»]*»|“[^”]*”|"[^"]*"/g, ' ');

/** Claims in a piece of text that the candidate's facts do not support. `extraOrgs`: names allowed in this context (the target company). */
export function unsupportedClaims(text: string, f: ProfileFacts, opts: { extraOrgs?: string[] } = {}): Claim[] {
  // French "j'ai / ai" (lower case) is the verb avoir, not the "AI" skill.
  const t = stripQuotes(text).replace(/(\b[jJ]['’])?\bai\b/g, ' ');
  const out: Claim[] = [];
  for (const n of numbersIn(t)) if (!f.nums.has(n)) out.push({ kind: 'figure', value: n });
  for (const s of extractSkills(t)) if (!f.skills.has(canonicalSkill(s))) out.push({ kind: 'skill', value: s });
  for (const m of t.matchAll(CREDENTIALS)) if (!f.corpus.includes(norm(m[1]))) out.push({ kind: 'credential', value: m[1] });
  const allowed = [...f.orgs, ...(opts.extraOrgs || []).map(norm)];
  for (const m of t.matchAll(/\b(?:chez|at|within|au sein de)\s+((?:[A-Z][\w&'’.-]*)(?:\s+[A-Z][\w&'’.-]*){0,3})/g)) {
    const name = norm(m[1]);
    if (name && !allowed.some((o) => o && (o.includes(name) || name.includes(o)))) out.push({ kind: 'employer', value: m[1] });
  }
  return out;
}

function claimLabel(c: Claim, loc: Locale) {
  const fr = { figure: 'chiffre', skill: 'compétence', credential: 'diplôme ou certification', employer: 'employeur' }[c.kind];
  const en = { figure: 'figure', skill: 'skill', credential: 'degree or certification', employer: 'employer' }[c.kind];
  return `${loc === 'fr' ? fr : en} « ${c.value} »`;
}

/**
 * Sentence-level guard for prose (letters, form answers). Only first-person sentences are claims about the
 * candidate ("J'ai piloté…", "My experience at…"); sentences describing the posting are left alone.
 * Unsupported sentences are removed; what was removed is returned so the UI can say it.
 */
export function guardProse(text: string, f: ProfileFacts, loc: Locale, opts: { extraOrgs?: string[]; allSentences?: boolean } = {}) {
  const dropped: { sentence: string; why: string }[] = [];
  const paragraphs = text.split(/\n/);
  const kept = paragraphs.map((para) => {
    const parts = para.match(/[^.!?]+[.!?]*\s*/g) || [para];
    return parts
      .filter((sent) => {
        if (!opts.allSentences && !FIRST_PERSON.test(stripQuotes(sent))) return true;
        const claims = unsupportedClaims(sent, f, opts);
        if (!claims.length) return true;
        dropped.push({ sentence: sent.trim(), why: claims.map((c) => claimLabel(c, loc)).join(', ') });
        return false;
      })
      .join('')
      .trimEnd();
  });
  return { text: kept.join('\n').replace(/\n{3,}/g, '\n\n').trim(), dropped };
}

/** CV changes: any change whose new text carries an unsupported figure, skill, credential or employer is dropped. */
export function guardChanges(changes: Change[], p: Passport, loc: Locale): { changes: Change[]; rejected: string[] } {
  const f = profileFacts(p);
  const rejected: string[] = [];
  const kept = changes.filter((c) => {
    const after = typeof c.value === 'string' ? c.value : Array.isArray(c.value) && typeof c.value[0] === 'string' && c.path !== 'order.experiences' ? c.value.join('\n') : '';
    if (!after) return true;
    const claims = unsupportedClaims(after, f);
    if (claims.length) {
      rejected.push(loc === 'fr' ? `Modification écartée, ${claims.map((x) => claimLabel(x, loc)).join(', ')} absent de ton profil` : `Change dropped: ${claims.map((x) => claimLabel(x, loc)).join(', ')} not in your profile`);
      return false;
    }
    return true;
  });
  return { changes: kept, rejected };
}

/** Keyword stuffing: a posting term repeated over and over, or a skills list padded with the posting's vocabulary. */
export function stuffing(cvText: string, jobTerms: string[]) {
  const t = ` ${norm(cvText)} `;
  const over: string[] = [];
  for (const term of new Set(jobTerms.map(norm).filter((x) => x.length > 2))) {
    const n = t.split(` ${term} `).length - 1;
    if (n > 4) over.push(`${term} ×${n}`);
  }
  return over;
}

export function qualityReport(opts: {
  cv: CvContent; settings: CvSettings; letter: string | null; letterRequired: boolean; answers: { key: string; answer: string | null; required: boolean; question: string }[];
  p: Passport; loc: Locale; cvLengthPref: 1 | 2; jobTerms?: string[];
}): QualityReport {
  const { cv, settings, letter, p, loc } = opts;
  const L = (fr: string, en: string) => (loc === 'fr' ? fr : en);
  const checks: QualityReport['checks'] = [];
  const text = cvToText(cv, settings);

  checks.push({ key: 'contact', label: L('Coordonnées complètes', 'Contact details complete'), ok: !!(cv.header.email && cv.header.phone && cv.header.name), detail: !cv.header.phone ? L('Téléphone manquant', 'Phone missing') : undefined });

  const corpusNums = numbersIn(passportCorpus(p));
  const unknownNums = [...numbersIn(text)].filter((n) => !corpusNums.has(n) && !/^(19|20)\d\d$/.test(n) && !/^\d{1,2}$/.test(n));
  checks.push({ key: 'truth', label: L('Aucune information inventée', 'No invented information'), ok: unknownNums.length === 0, detail: unknownNums.length ? L(`Chiffres à vérifier : ${unknownNums.join(', ')}`, `Figures to check: ${unknownNums.join(', ')}`) : undefined });

  const lines = estimateLines(cv, settings);
  const maxLines = 64 * opts.cvLengthPref;
  checks.push({ key: 'length', label: L(`Tient sur ${opts.cvLengthPref} page${opts.cvLengthPref > 1 ? 's' : ''}`, `Fits on ${opts.cvLengthPref} page${opts.cvLengthPref > 1 ? 's' : ''}`), ok: lines <= maxLines, detail: lines > maxLines ? L('Le CV dépasse probablement la longueur souhaitée', 'The CV likely exceeds the target length') : undefined });

  // ATS readability: what a parser needs: name + email in plain text, standard sections, enough linear text, no control chars.
  const atsIssues: string[] = [];
  if (!cv.header.email) atsIssues.push(L('email absent', 'no email'));
  if (!cv.experiences.some((e) => !e.hidden) && !cv.education.length) atsIssues.push(L('ni expérience ni formation', 'no experience or education'));
  if (text.length < 200) atsIssues.push(L('texte trop court', 'too little text'));
  if (/[\u0000-\u0008\uFFFD]/.test(text)) atsIssues.push(L('caractères illisibles', 'unreadable characters'));
  if (cv.experiences.some((e) => e.bullets.some((b) => b.length > 320))) atsIssues.push(L('puces très longues', 'very long bullets'));
  checks.push({ key: 'ats', label: L('Lisible par les ATS', 'ATS-readable'), ok: atsIssues.length === 0, detail: atsIssues.length ? atsIssues.join(' · ') : L('Texte linéaire, sections standard, pas de tableaux ni d\'images', 'Linear text, standard sections, no tables or images') });
  if (opts.jobTerms?.length) {
    const over = stuffing(text, opts.jobTerms);
    checks.push({ key: 'stuffing', label: L('Pas de mots-clés répétés à outrance', 'No keyword stuffing'), ok: over.length === 0, detail: over.length ? over.join(', ') : undefined });
  }

  if (opts.letterRequired) checks.push({ key: 'letter', label: L('Lettre de motivation prête', 'Cover letter ready'), ok: !!letter && letter.length > 300 });
  if (letter) {
    const hits = CLICHES.filter((c) => norm(letter).includes(norm(c)));
    checks.push({ key: 'tone', label: L('Pas de formules toutes faites', 'No stock phrases'), ok: hits.length === 0, detail: hits.length ? hits.join(', ') : undefined });
    const letterNums = [...numbersIn(letter)].filter((n) => !corpusNums.has(n) && !/^(19|20)\d\d$/.test(n));
    if (letterNums.length) checks.push({ key: 'letter_truth', label: L('Lettre fidèle à ton profil', 'Letter true to your profile'), ok: false, detail: letterNums.join(', ') });
  }
  const missingReq = opts.answers.filter((a) => a.required && !a.answer);
  checks.push({ key: 'answers', label: L('Réponses obligatoires complètes', 'Required answers complete'), ok: missingReq.length === 0, detail: missingReq.map((a) => a.question).join(' · ') || undefined });

  return { ok: checks.every((c) => c.ok), checks };
}
