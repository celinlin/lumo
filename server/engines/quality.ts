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

/* ───────────── Bullet source tracing ─────────────
 * Every tailored bullet must come from the candidate's own bullets (Career Passport). Ported from the MIT-licensed
 * AutoInternshipClaude `compare_bullets.py`: a bullet is unchanged, reworded from one master bullet, merged from
 * two, or has no source (an invented achievement, even without any figure, skill or employer).
 */
const STOP = new Set(('a an and the of for to in on with by from at as into using via over per was were is are be this that its it my our their which who while also more than ' +
  'le la les l un une des de du d et ou en au aux a pour par sur dans avec sans ce cet cette ces son sa ses leur leurs mon ma mes qui que dont est sont ete etait plus j je il elle nous').split(' '));
const flat = (s: string) => norm(s).replace(/[^a-z0-9+#%.]+/g, ' ').trim();
export function bulletWords(s: string) {
  return new Set(flat(s).split(' ').map((w) => w.replace(/^\.+|\.+$/g, '')).filter((w) => w && !STOP.has(w)));
}
const cover = (t: Set<string>, m: Set<string>) => (t.size ? [...t].filter((w) => m.has(w)).length / t.size : 0);

/** Similarity ratio like Python's difflib.SequenceMatcher.ratio(): 2·LCS / (|a|+|b|), on characters. */
export function seqRatio(a: string, b: string) {
  if (!a.length && !b.length) return 1;
  if (!a.length || !b.length) return 0;
  let prev = new Uint16Array(b.length + 1);
  let cur = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    [prev, cur] = [cur, prev];
  }
  return (2 * prev[b.length]) / (a.length + b.length);
}

export type BulletVerdict = 'unchanged' | 'reworded' | 'merged' | 'no_source';
export interface BulletTrace { verdict: BulletVerdict; source?: string; second?: string }

/** Closest master bullet(s) for a tailored bullet, with the same thresholds as compare_bullets.py. */
export function traceBullet(bullet: string, master: string[]): BulletTrace {
  if (!master.length) return { verdict: 'no_source' };
  const tw = bulletWords(bullet);
  const ft = flat(bullet);
  const scored = master.map((m) => ({ m, w: bulletWords(m), c: 0, r: 0 }));
  for (const x of scored) { x.c = cover(tw, x.w); x.r = seqRatio(ft, flat(x.m)); }
  scored.sort((a, b) => b.c - a.c || b.r - a.r);
  const [best, second] = scored;
  const one = best.c;
  const two = second ? cover(tw, new Set([...best.w, ...second.w])) : one;
  if (best.r >= 0.95) return { verdict: 'unchanged', source: best.m };
  if (second && two >= 0.65 && two - one >= 0.2) return { verdict: 'merged', source: best.m, second: second.m };
  if (one >= 0.5 || best.r >= 0.6) return { verdict: 'reworded', source: best.m };
  return { verdict: 'no_source', source: best.m };
}

/* Scope upgrades: a supporting role in the master ("participé", "helped") must not become ownership ("piloté", "led"). */
const WEAK_ROLE = /\b(contribu\w*|particip\w*|aid\w*|helped|helping|help|assist\w*|accompagn\w*|soutenu|soutien|supported|supporting|took part|involved)\b/;
const STRONG_ROLE = /\b(led|lead|leading|managed|manage|owned|own|built|build|created|create|spearheaded|headed|pilot\w*|dirig\w*|manag\w*|encadr\w*|cree|creee|creation|concu|concue|conception|mene|menee|responsable de)\b/;

export function scopeUpgrade(source: string, tailored: string): { from: string; to: string } | null {
  const s = ` ${norm(source)} `, t = ` ${norm(tailored)} `;
  const weak = s.match(WEAK_ROLE);
  const strong = t.match(STRONG_ROLE);
  if (!weak || !strong) return null;
  if (STRONG_ROLE.test(s) && s.includes(strong[1])) return null; // the master already claims it
  return { from: weak[1], to: strong[1] };
}

/** Master bullets of the candidate: achievements and descriptions of experiences, descriptions of items. */
export function masterBullets(p: Passport): { entry: string; text: string }[] {
  const split = (t?: string) => (t || '').split(/\n|•/).map((x) => x.trim()).filter((x) => x.length > 3);
  return [
    ...p.experiences.flatMap((e) => [...e.achievements, ...split(e.description)].map((text) => ({ entry: e.id, text }))),
    ...p.items.flatMap((i) => split(i.description).map((text) => ({ entry: (i as any).id || i.title, text }))),
  ];
}

/** Trace each new bullet of a change; returns the first reason to refuse it, or null. */
function bulletProblem(bullets: string[], entryId: string | null, prev: string[], master: { entry: string; text: string }[], loc: Locale): string | null {
  const own = entryId ? master.filter((m) => m.entry === entryId).map((m) => m.text) : [];
  const pool = own.length ? own : master.map((m) => m.text); // unknown entry: trace against every bullet
  for (const b of bullets) {
    if (prev.includes(b)) continue;
    const tr = traceBullet(b, pool);
    if (tr.verdict === 'no_source')
      return loc === 'fr' ? `Puce écartée : rien dans ton profil ne correspond (« ${b.slice(0, 70)} »)` : `Bullet dropped: nothing in your profile matches ("${b.slice(0, 70)}")`;
    for (const src of [tr.source, tr.second]) {
      const up = src && scopeUpgrade(src, b);
      if (up) return loc === 'fr' ? `Puce écartée : ton rôle était « ${up.from} », pas « ${up.to} »` : `Bullet dropped: your role was "${up.from}", not "${up.to}"`;
    }
  }
  return null;
}

/** CV changes: any change whose new text carries an unsupported figure, skill, credential or employer is dropped. */
export function guardChanges(changes: Change[], p: Passport, loc: Locale): { changes: Change[]; rejected: string[] } {
  const f = profileFacts(p);
  const master = masterBullets(p);
  const rejected: string[] = [];
  const kept = changes.filter((c) => {
    const bm = c.path?.match(/^exp\.([^.]+)\.bullets(?:\.(\d+))?$/);
    if (bm && master.length) {
      const bullets: string[] = Array.isArray(c.value) ? c.value.filter((x: any) => typeof x === 'string') : typeof c.value === 'string' ? [c.value] : [];
      const prev: string[] = Array.isArray(c.prev) ? c.prev : typeof c.prev === 'string' ? [c.prev] : [];
      const entry = p.experiences.some((e) => e.id === bm[1]) ? bm[1] : null;
      const why = bulletProblem(bullets, entry, prev, master, loc);
      if (why) { rejected.push(why); return false; }
    }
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
  // Tailoring depth and lone bullets (AutoInternshipClaude's compare_bullets): advisory, never blocks the dossier.
  const master = masterBullets(p).map((m) => m.text);
  const shown = cv.experiences.filter((e) => !e.hidden).flatMap((e) => e.bullets);
  if (master.length >= 4 && shown.length) {
    const traces = shown.map((b) => ({ b, t: traceBullet(b, master) }));
    const same = traces.filter((x) => x.t.verdict === 'unchanged').length;
    const share = same / shown.length;
    checks.push({ key: 'tailored', label: L('CV vraiment adapté au poste', 'CV really tailored to the role'), ok: share <= 0.5, detail: L(`${Math.round(share * 100)} % des puces reprises mot pour mot de ton CV maître`, `${Math.round(share * 100)}% of bullets word for word from your master CV`) });
    const ups = traces.map((x) => x.t.source && scopeUpgrade(x.t.source, x.b)).filter(Boolean) as { from: string; to: string }[];
    if (ups.length) checks.push({ key: 'scope', label: L('Rôle fidèle à ce que tu as fait', 'Role true to what you did'), ok: false, detail: ups.map((u) => L(`« ${u.from} » devenu « ${u.to} »`, `"${u.from}" became "${u.to}"`)).join(' · ') });
  }
  const lone = cv.experiences.filter((e) => !e.hidden && e.bullets.length === 1 && (p.experiences.find((x) => x.id === e.id)?.achievements.length || 0) >= 2);
  if (lone.length) checks.push({ key: 'lone', label: L('Au moins deux puces par expérience', 'At least two bullets per role'), ok: false, detail: lone.map((e) => e.title).join(' · ') });

  const missingReq = opts.answers.filter((a) => a.required && !a.answer);
  checks.push({ key: 'answers', label: L('Réponses obligatoires complètes', 'Required answers complete'), ok: missingReq.length === 0, detail: missingReq.map((a) => a.question).join(' · ') || undefined });

  const ADVISORY = new Set(['tailored']);
  return { ok: checks.every((c) => c.ok || ADVISORY.has(c.key)), checks };
}
