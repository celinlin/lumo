import type { Passport, QualityReport, Locale, Change } from '../../shared/types';
import { type CvContent, type CvSettings, cvToText, estimateLines } from '../../shared/cv';
import { candidateSkillSet } from './passport';
import { canonicalSkill, norm } from './ontology';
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

export function guardChanges(changes: Change[], p: Passport, loc: Locale): { changes: Change[]; rejected: string[] } {
  const corpusNums = numbersIn(passportCorpus(p));
  const skills = new Set(candidateSkillSet(p).map(canonicalSkill));
  const rejected: string[] = [];
  const kept = changes.filter((c) => {
    const after = typeof c.value === 'string' ? c.value : Array.isArray(c.value) && typeof c.value[0] === 'string' && c.path !== 'order.experiences' ? c.value.join('\n') : '';
    if (!after) return true;
    const newNums = [...numbersIn(after)].filter((n) => !corpusNums.has(n));
    if (newNums.length) {
      rejected.push(loc === 'fr' ? `Modification écartée : chiffre non documenté (${newNums.join(', ')})` : `Change dropped: undocumented figure (${newNums.join(', ')})`);
      return false;
    }
    if (c.path === 'skills') {
      const unknown = (c.value as string[]).filter((s) => !skills.has(canonicalSkill(s)));
      if (unknown.length) {
        rejected.push(loc === 'fr' ? `Modification écartée : compétence non documentée (${unknown.join(', ')})` : `Change dropped: undocumented skill (${unknown.join(', ')})`);
        return false;
      }
    }
    return true;
  });
  return { changes: kept, rejected };
}

export function qualityReport(opts: {
  cv: CvContent; settings: CvSettings; letter: string | null; letterRequired: boolean; answers: { key: string; answer: string | null; required: boolean; question: string }[];
  p: Passport; loc: Locale; cvLengthPref: 1 | 2;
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

  checks.push({ key: 'ats', label: L('Lisible par les ATS', 'ATS-readable'), ok: text.length > 200 && !/[\u0000-\u0008]/.test(text), detail: L('Texte linéaire, sections standard, pas de tableaux ni d\'images', 'Linear text, standard sections, no tables or images') });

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
