/**
 * CV extraction — heuristic FR/EN parser + optional LLM refinement.
 * Output is a DRAFT shown to the user for correction; nothing is saved without validation.
 */
import type { Experience, Education, Skill, Language, ProfileItem, Profile } from '../../shared/types';
import { ai } from '../ai/provider';
import { wrapUntrusted } from '../security/untrusted';
import { extractSkills } from './ontology';
import zlib from 'node:zlib';

export interface CvDraft {
  profile: Partial<Profile>;
  experiences: Experience[];
  education: Education[];
  skills: Skill[];
  languages: Language[];
  items: ProfileItem[];
  engine: 'ai' | 'local-engine';
  warnings: string[];
}

const SECTION_PATTERNS: [string, RegExp][] = [
  ['experience', /^(exp[ée]riences?( professionnelles?)?|parcours professionnel|professional experience|work experience|experience|employment( history)?|career)$/i],
  ['education', /^(formations?|[ée]ducation|dipl[oô]mes?|cursus|academic background|studies)$/i],
  ['skills', /^(comp[ée]tences( techniques| cl[ée]s)?|skills|technical skills|hard skills|soft skills|savoir[- ]faire|outils|tools|expertise)$/i],
  ['languages', /^(langues?|languages?)$/i],
  ['projects', /^(projets?( personnels)?|projects?|r[ée]alisations)$/i],
  ['certifications', /^(certifications?|certificats?|licenses? (&|and) certifications)$/i],
  ['summary', /^(profil|r[ée]sum[ée]|[àa] propos|about( me)?|summary|profile|objective|objectif)$/i],
  ['interests', /^(centres? d'int[ée]r[êe]ts?|loisirs|interests|hobbies)$/i],
];

const MONTHS: Record<string, string> = {
  jan: '01', janv: '01', janvier: '01', january: '01', feb: '02', fev: '02', fevr: '02', fevrier: '02', february: '02', mar: '03', mars: '03', march: '03',
  apr: '04', avr: '04', avril: '04', april: '04', may: '05', mai: '05', jun: '06', juin: '06', june: '06', jul: '07', juil: '07', juillet: '07', july: '07',
  aug: '08', aou: '08', aout: '08', august: '08', sep: '09', sept: '09', septembre: '09', september: '09', oct: '10', octobre: '10', october: '10',
  nov: '11', novembre: '11', november: '11', dec: '12', decembre: '12', december: '12',
};
const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const PRESENT = /(aujourd'?hui|present|présent|current|actuel(le)?|now|en cours|ce jour|today)/i;
const MONTH_RE = '(?:janv(?:ier)?|f[ée]v(?:r(?:ier)?)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t?|sept?(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:tember)?|october|november|december)\\.?';
const DATE_TOKEN = `(?:\\d{4}[/-]\\d{1,2}(?!\\d)|\\d{1,2}[/.-]\\d{4}|${MONTH_RE}\\s+\\d{4}|(?:[ée]t[ée]|summer|printemps|spring|automne|fall|autumn|hiver|winter)\\s+\\d{4}|\\d{4})`;
const RANGE_RE = new RegExp(`(${DATE_TOKEN})\\s*(?:[-–—]|à|a|to|au|jusqu'?à)\\s*(${DATE_TOKEN}|aujourd'?hui|present|présent|current|actuel(?:le)?|now|en cours|ce jour|today)`, 'i');
const SINGLE_DATE_RE = new RegExp(`(?:depuis|since)\\s+(${DATE_TOKEN})`, 'i');

export function normDate(tok: string): string {
  const t = strip(tok.trim()).replace(/\./g, '');
  let m = t.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  m = t.match(/^(\d{4})[/-](\d{1,2})$/);
  if (m && Number(m[2]) <= 12) return `${m[1]}-${m[2].padStart(2, '0')}`;
  m = t.match(/^(ete|summer|printemps|spring|automne|fall|autumn|hiver|winter)\s+(\d{4})$/);
  if (m) return `${m[2]}-${({ ete: '07', summer: '07', printemps: '04', spring: '04', automne: '10', fall: '10', autumn: '10', hiver: '01', winter: '01' } as Record<string, string>)[m[1]]}`;
  m = t.match(/^([a-z]+)\s+(\d{4})$/);
  if (m) {
    const key = Object.keys(MONTHS).find((k) => m![1].startsWith(k) && (m![1].length <= k.length + 6));
    const mm = MONTHS[m[1]] || (key ? MONTHS[key] : null);
    return mm ? `${m[2]}-${mm}` : m[2];
  }
  m = t.match(/^(\d{4})$/);
  if (m) return m[1];
  return '';
}

export function parseRange(line: string): { start: string; end: string; current: boolean; rest: string } | null {
  const m = line.match(RANGE_RE);
  if (m) {
    const current = PRESENT.test(m[2]);
    return { start: normDate(m[1]), end: current ? '' : normDate(m[2]), current, rest: line.replace(m[0], ' ').replace(/[()|,·–—-]\s*$/g, '').trim() };
  }
  const s = line.match(SINGLE_DATE_RE);
  if (s) return { start: normDate(s[1]), end: '', current: true, rest: line.replace(s[0], ' ').trim() };
  return null;
}

const id = (p: string) => p + Math.random().toString(36).slice(2, 10);
const isBullet = (l: string) => /^\s*[•·▪●◦\-–*>]\s+/.test(l);
const unbullet = (l: string) => l.replace(/^\s*[•·▪●◦\-–*>]\s+/, '').trim();

function headingOf(line: string): string | null {
  const clean = line.replace(/[:：]\s*$/, '').replace(/[•·|]/g, '').trim();
  if (clean.length > 45 || clean.length < 3) return null;
  for (const [k, re] of SECTION_PATTERNS) if (re.test(clean)) return k;
  return null;
}

/** Split "Title — Company", "Title chez Company", "Title at Company", "Company | Title". */
export function splitTitleCompany(s: string): { title: string; company: string } {
  const t = s.replace(/\s+/g, ' ').trim().replace(/^[,|·–—-]+|[,|·–—-]+$/g, '').trim();
  let m = t.match(/^(.+?)\s+(?:chez|at|@)\s+(.+)$/i);
  if (m) return { title: m[1].trim(), company: m[2].trim() };
  m = t.match(/^(.+?)\s*[—–|·]\s*(.+)$/) || t.match(/^(.+?)\s+-\s+(.+)$/) || t.match(/^(.+?),\s+(.+)$/);
  if (m) return { title: m[1].trim(), company: m[2].trim() };
  return { title: t, company: '' };
}

const TITLE_HINT = /(manager|chef|cheff?e|charg[ée]|engineer|ing[ée]nieur|d[ée]veloppeu|developer|analyst|analyste|consultant|designer|stagiaire|stage|intern|assistant|responsable|directeu|director|lead|head|product|owner|officer|specialist|sp[ée]cialiste|coordinat|commercial|account|alternan|apprenti|business|marketing|data|scientist|associate|juriste|comptable|contr[oô]leu)/i;

function parseExperienceBlock(lines: string[]): Experience[] {
  const out: Experience[] = [];
  let cur: Experience | null = null;
  let pendingHeader: string[] = [];
  const flushHeader = (range: ReturnType<typeof parseRange>) => {
    const headerParts = [...pendingHeader, range?.rest || ''].map((x) => x.trim()).filter(Boolean);
    pendingHeader = [];
    let title = '', company = '', location = '';
    if (headerParts.length === 1) ({ title, company } = splitTitleCompany(headerParts[0]));
    else if (headerParts.length >= 2) {
      const a = splitTitleCompany(headerParts[0]);
      if (a.company) { title = a.title; company = a.company; location = headerParts[1]; }
      else if (TITLE_HINT.test(headerParts[0]) || !TITLE_HINT.test(headerParts[1])) { title = headerParts[0]; const b = splitTitleCompany(headerParts[1]); company = b.title; location = b.company; }
      else { company = headerParts[0]; title = headerParts[1]; }
    }
    const lm = company.match(/^(.*?)[,(]\s*([A-ZÀ-Ü][\wÀ-ÿ' -]+?)\)?$/);
    if (lm && /^(paris|lyon|marseille|lille|bordeaux|nantes|toulouse|london|berlin|remote|t[ée]l[ée]travail|madrid|bruxelles|brussels|gen[eè]ve|new york|rennes|nice|strasbourg|montpellier)/i.test(lm[2])) { company = lm[1].trim(); location = location || lm[2].trim(); }
    cur = { id: id('ex_'), title: title || '', company: company || '', location, start: range?.start || '', end: range?.end || '', current: !!range?.current, description: '', achievements: [], skills: [] };
    out.push(cur);
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const range = !isBullet(line) ? parseRange(line) : null;
    if (range) {
      // the range line may carry the header itself, or close a header seen before
      flushHeader(range);
      continue;
    }
    if (isBullet(line)) {
      if (!cur && pendingHeader.length) flushHeader(null);
      if (cur) (cur as Experience).achievements.push(unbullet(line));
      continue;
    }
    // non-bullet, non-date line.
    // PDFs often lose bullet glyphs: once a header with title AND company is complete, a line without any
    // title/company separator is an achievement, not the start of the next job.
    const looksLikeHeader = /\s[—–|]\s|\s-\s|\bchez\b|\sat\s|@/i.test(line);
    if (cur && (cur as Experience).title && (cur as Experience).company && pendingHeader.length === 0 && !looksLikeHeader) {
      (cur as Experience).achievements.push(line.replace(/\.$/, ''));
      continue;
    }
    if (cur && (cur as Experience).achievements.length === 0 && pendingHeader.length === 0 && line.length > 70) {
      (cur as Experience).description = [(cur as Experience).description, line].filter(Boolean).join(' ');
      continue;
    }
    if (cur && line.length > 70 && !TITLE_HINT.test(line.slice(0, 40))) {
      (cur as Experience).achievements.push(line);
      continue;
    }
    pendingHeader.push(line);
    if (pendingHeader.length > 3) pendingHeader.shift();
  }
  if (pendingHeader.length && !out.length) flushHeader(null);
  for (const e of out) e.skills = extractSkills([e.title, e.description, ...e.achievements].join(' ')).slice(0, 8);
  return out.filter((e) => e.title || e.company);
}

function parseEducationBlock(lines: string[]): Education[] {
  const out: Education[] = [];
  let pending: string[] = [];
  const flush = (r: ReturnType<typeof parseRange> | null, yearOnly?: string) => {
    const parts = [...pending, r?.rest || ''].map((x) => x.trim()).filter(Boolean);
    pending = [];
    if (!parts.length) return;
    const SCHOOL = /(universit|[ée]cole|school|institut|iae|insa|hec|essec|escp|edhec|sciences po|lyc[ée]e|college|coll[eè]ge|business school|polytechnique|ensae|epita|epitech|iut|bts|cnam|kedge|neoma|skema|grenoble|dauphine|sorbonne)/i;
    let school = '', degree = '';
    const joined = parts.join(' — ');
    const sp = splitTitleCompany(parts[0]);
    if (parts.length >= 2) {
      if (SCHOOL.test(parts[0]) && !SCHOOL.test(parts[1])) { school = parts[0]; degree = parts[1]; }
      else { degree = parts[0]; school = parts[1]; }
    } else if (sp.company) {
      if (SCHOOL.test(sp.title) && !SCHOOL.test(sp.company)) { school = sp.title; degree = sp.company; } else { degree = sp.title; school = sp.company; }
    } else if (SCHOOL.test(joined)) school = joined;
    else degree = joined;
    let field = '';
    const fm = degree.match(/^(.*?)\s+(?:en|in|of|de)\s+(.+)$/i);
    if (fm && /(master|licence|bachelor|mba|msc|bsc|bts|dut|doctorat|phd|dipl[oô]me|mast[eè]re|ing[ée]nieur|degree|ma|ba)/i.test(fm[1])) { field = fm[2]; degree = fm[1]; }
    out.push({ id: id('ed_'), school, degree, field, start: r?.start || '', end: r?.end || yearOnly || '', description: '' });
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const r = parseRange(line);
    if (r) { flush(r); continue; }
    const y = line.match(/^(.*?)(?:\s*[(,–—-]\s*)?((?:19|20)\d{2})\)?$/);
    if (y && y[1].length > 3 && !isBullet(line)) { pending.push(y[1]); flush(null, y[2]); continue; }
    if (isBullet(line) && out.length) { out[out.length - 1].description = [out[out.length - 1].description, unbullet(line)].filter(Boolean).join(' · '); continue; }
    pending.push(unbullet(line));
    if (pending.length >= 2 && out.length === 0 && false) flush(null);
  }
  if (pending.length) flush(null);
  return out;
}

const SOFT = /(communication|leadership|autonomie|rigueur|organisation|travail en [ée]quipe|teamwork|adaptabilit|curiosit|cr[ée]ativit|esprit d'analyse|problem solving|n[ée]gociation|management|empathie|écoute|ecoute|gestion du stress|coordination)/i;
const TOOL = /(excel|jira|notion|figma|slack|confluence|trello|asana|looker|tableau|power ?bi|salesforce|hubspot|sap|photoshop|illustrator|canva|google (sheets|analytics|ads)|git|docker|vs ?code|miro)/i;

function parseSkills(lines: string[]): Skill[] {
  const names = new Set<string>();
  for (const raw of lines) {
    const l = unbullet(raw).replace(/^[^:]{2,30}:\s*/, '');
    for (const p of l.split(/[,;•·|/]| - |\t/)) {
      const n = p.replace(/\(.*?\)/g, '').trim().replace(/\.$/, '');
      if (n.length >= 2 && n.length <= 40 && !/^\d+$/.test(n)) names.add(n.charAt(0).toUpperCase() + n.slice(1));
    }
  }
  return [...names].slice(0, 40).map((name) => ({ id: id('sk_'), name, category: SOFT.test(name) ? 'soft' : TOOL.test(name) ? 'tool' : 'hard' }));
}

const LANG_NAMES = /(fran[cç]ais|french|anglais|english|espagnol|spanish|allemand|german|italien|italian|portugais|portuguese|chinois|mandarin|chinese|japonais|japanese|arabe|arabic|russe|russian|n[ée]erlandais|dutch|cor[ée]en|korean)/i;
function parseLanguages(lines: string[]): Language[] {
  const out: Language[] = [];
  for (const raw of lines) {
    for (const p of unbullet(raw).split(/[,;•·|]/)) {
      const m = p.match(LANG_NAMES);
      if (!m) continue;
      const level = p.replace(m[0], '').replace(/^[\s:–—()-]+|[\s()]+$/g, '').trim();
      const name = m[0].charAt(0).toUpperCase() + m[0].slice(1).toLowerCase();
      if (!out.some((x) => x.name.toLowerCase() === name.toLowerCase())) out.push({ id: id('lg_'), name, level });
    }
  }
  return out;
}

export function heuristicParse(textIn: string): CvDraft {
  // LinkedIn « Enregistrer au format PDF »: rebuilt as a plain CV first (sidebar + main column, own date format).
  textIn = fromLinkedInPdf(textIn) ?? textIn;
  // Two-column PDFs: "left text      right text" on one line → split wide gaps into separate lines.
  const text = splitColumns(textIn.replace(/\r/g, '').replace(/ /g, ' ')).replace(/[ \t]+/g, ' ');
  const lines = text.split('\n').map((l) => l.trim());
  const warnings: string[] = [];
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0] || '';
  const phone = text.match(/(?:\+\d{1,3}[\s.]?)?(?:\(?0?\d\)?[\s.-]?)(?:\d{2}[\s.-]?){4}/)?.[0]?.trim() || '';
  const links = [...new Set((text.match(/(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[\w-]+|github\.com\/[\w-]+|behance\.net\/[\w-]+|dribbble\.com\/[\w-]+|[\w-]+\.(?:fr|com|io|dev|me|design)\/?[\w/-]*)/gi) || []).filter((u) => !u.includes('@') && !u.endsWith(email.split('@')[1] || '#')))]
    .slice(0, 5)
    .map((u) => ({ label: /linkedin/i.test(u) ? 'LinkedIn' : /github/i.test(u) ? 'GitHub' : 'Portfolio', url: u.startsWith('http') ? u : `https://${u}` }));

  // Sections
  const sections: Record<string, string[]> = { header: [] };
  let cur = 'header';
  for (const l of lines) {
    const h = headingOf(l);
    if (h) { cur = h; sections[cur] = sections[cur] || []; continue; }
    (sections[cur] = sections[cur] || []).push(l);
  }

  // Name & headline from header lines
  const headerLines = sections.header.filter((l) => l && !l.includes('@') && !/\d{2}[\s.]\d{2}/.test(l) && !/linkedin|github|http/i.test(l));
  const nameLine = headerLines.find((l) => /^[A-ZÀ-Ü][\p{L}'-]+(?:\s+[A-ZÀ-Ü][\p{L}'-]+){1,3}$/u.test(l) && l.length < 40) || headerLines[0] || '';
  const parts = nameLine.split(/\s+/);
  let firstName = parts[0] || '';
  let lastName = parts.slice(1).join(' ');
  if (firstName && firstName === firstName.toUpperCase() && lastName && lastName !== lastName.toUpperCase()) [firstName, lastName] = [lastName, firstName];
  const cap = (s: string) => s.split(/([ -])/).map((w) => (w.length > 1 ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w)).join('');
  const after = headerLines.slice(headerLines.indexOf(nameLine) + 1);
  const headline = after.find((l) => l.length > 3 && l.length < 90 && !LANG_NAMES.test(l)) || '';
  const city = text.match(/\b(Paris|Lyon|Marseille|Lille|Bordeaux|Nantes|Toulouse|Rennes|Nice|Strasbourg|Montpellier|Grenoble|London|Berlin|Bruxelles|Brussels|Genève|Geneva|Madrid|Barcelona)\b/)?.[0] || '';
  const summary = (sections.summary || []).filter(Boolean).join(' ').slice(0, 800) || after.filter((l) => l.length > 80).slice(0, 2).join(' ');

  const experiences = parseExperienceBlock(sections.experience || []);
  const education = parseEducationBlock(sections.education || []);
  let skills = parseSkills(sections.skills || []);
  if (!skills.length) skills = extractSkills(text).slice(0, 15).map((n) => ({ id: id('sk_'), name: n.charAt(0).toUpperCase() + n.slice(1), category: 'hard' as const }));
  let languages = parseLanguages(sections.languages || []);
  if (!languages.length) languages = parseLanguages(lines.filter((l) => LANG_NAMES.test(l) && /(natif|native|maternelle|courant|fluent|bilingue|[ABC][12]|toeic|ielts|interm|notions|scolaire|professional)/i.test(l)));
  const items: ProfileItem[] = [
    ...(sections.projects || []).filter((l) => l && (isBullet(l) || l.length > 6)).slice(0, 8).map((l) => { const s = splitTitleCompany(unbullet(l)); return { id: id('pi_'), kind: 'project' as const, title: s.title, description: s.company }; }),
    ...(sections.certifications || []).filter(Boolean).slice(0, 8).map((l) => { const r = parseRange(l); const t = unbullet(r?.rest || l); const y = t.match(/((?:19|20)\d{2})/)?.[1]; return { id: id('pi_'), kind: 'certification' as const, title: t.replace(/[(,–—-]?\s*(19|20)\d{2}\)?/, '').trim(), date: r?.start || y || '' }; }),
  ];
  if (!experiences.length) warnings.push('no_experience_detected');
  if (!email) warnings.push('no_email_detected');
  return {
    profile: { firstName: cap(firstName), lastName: cap(lastName), email, phone, headline, summary, city, links },
    experiences, education, skills, languages, items, engine: 'local-engine', warnings,
  };
}

/* ───────── LinkedIn profile saved as PDF (« Plus » > « Enregistrer au format PDF ») ───────── */
const LI_SIDE: [string, RegExp][] = [
  ['contact', /^(coordonn[ée]es|contact)$/i],
  ['skills', /^(principales comp[ée]tences|top skills)$/i],
  ['languages', /^(langues|languages)$/i],
  ['certifications', /^certifications$/i],
  ['honors', /^(honors-awards|distinctions)$/i],
  ['publications', /^publications$/i],
  ['patents', /^(patents|brevets)$/i],
];
const LI_MAIN: [string, RegExp][] = [['summary', /^(r[ée]sum[ée]|summary)$/i], ['experience', /^(exp[ée]rience)$/i], ['education', /^(formation|education)$/i]];
const LI_LOCATION = /(,\s*(france|belgique|belgium|suisse|switzerland|luxembourg|royaume-uni|united kingdom|allemagne|germany|espagne|spain|italie|italy|canada|[ée]tats-unis|united states)$)|[îi]le-de-france|auvergne|occitanie|nouvelle-aquitaine|hauts-de-france|grand est|bretagne|normandie|provence|pays de la loire|metropolitan|area$|r[ée]gion/i;
const LI_DURATION = /^\(?\d+\s+(ans?|mois|years?|months?)(\s+\d+\s+(mois|months?))?\)?$/i;

/**
 * Detects a LinkedIn profile PDF and rewrites it as a plain CV the heuristic parser reads well. Its text comes as the
 * sidebar (Coordonnées, Principales compétences, Languages, Certifications) then the main column (name, headline,
 * location, Résumé, Expérience « Company / Title / date - date (durée) / location », Formation « School / Degree,
 * Field · (2019 - 2021) »), with "Page 1 of 2" footers and lines wrapped mid-word or mid-parenthesis.
 * Returns null when the text is not a LinkedIn PDF.
 */
export function fromLinkedInPdf(text: string): string | null {
  const raw = text.replace(/\r/g, '').replace(/ /g, ' ').split('\n').map((l) => l.trim()).filter((l) => l && !/^page \d+ (of|sur|de) \d+$/i.test(l));
  // Re-join wrapped lines: two-line headings, hyphenated URLs, open parentheses.
  const lines: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    let l = raw[i];
    while (i + 1 < raw.length) {
      const n = raw[i + 1];
      const both = `${l} ${n}`;
      if ([...LI_SIDE, ...LI_MAIN].some(([, re]) => re.test(both))) { l = both; i++; continue; }
      if (/linkedin\.com\/in\/[\w-]*-$/i.test(l) || (/linkedin\.com\/in\/[\w-]+$/i.test(l) && /^[\w-]*\s*\(linkedin\)$/i.test(n))) { l = `${l}${n}`; i++; continue; }
      if ((l.match(/\(/g) || []).length > (l.match(/\)/g) || []).length && n.length < 60) { l = both; i++; continue; }
      break;
    }
    lines.push(l);
  }
  const isSide = (l: string) => LI_SIDE.find(([, re]) => re.test(l))?.[0] || null;
  const isMain = (l: string) => LI_MAIN.find(([, re]) => re.test(l))?.[0] || null;
  const looksLinkedIn = lines.some((l) => /\(linkedin\)\s*$/i.test(l)) || (lines.some((l) => isSide(l) === 'contact') && lines.some((l) => isSide(l) === 'skills'));
  const mainStart = lines.findIndex((l) => isMain(l) === 'summary' || isMain(l) === 'experience');
  if (!looksLinkedIn || mainStart < 2) return null;

  // Header just above the first main heading: [name] [headline...] [location].
  let k = mainStart - 1;
  const location = LI_LOCATION.test(lines[k]) ? lines[k--] : '';
  const NAME = /^[A-ZÀ-Ü][\p{L}'’.-]+(?:\s+[A-ZÀ-Ü][\p{L}'’.-]+){1,3}$/u;
  let nameAt = -1;
  for (let j = k; j >= Math.max(0, k - 5); j--) if (NAME.test(lines[j]) && lines[j].length < 40) { nameAt = j; break; }
  if (nameAt < 0) return null;
  const name = lines[nameAt];
  let headline = lines.slice(nameAt + 1, k + 1).join(' ');
  // LinkedIn headlines run up to 220 characters, often « A | B | C »: keep the leading parts a CV headline holds.
  if (headline.length > 89) headline = headline.split(/\s+\|\s+/).reduce((acc, part) => (!acc ? part : (acc + ' | ' + part).length <= 89 ? acc + ' | ' + part : acc), '').slice(0, 89);

  // Sidebar sections (before the name).
  const side: Record<string, string[]> = {};
  let cur = 'contact';
  for (const l of lines.slice(0, nameAt)) {
    const h = isSide(l);
    if (h) { cur = h; side[cur] = side[cur] || []; continue; }
    (side[cur] = side[cur] || []).push(l);
  }
  // Main sections.
  const main: Record<string, string[]> = {};
  cur = '';
  for (const l of lines.slice(mainStart)) {
    const h = isMain(l);
    if (h) { cur = h; main[cur] = main[cur] || []; continue; }
    if (cur) main[cur].push(l);
  }

  // Experience: every date line closes "Company / Title"; a company with several roles shows its total duration.
  const exp = main.experience || [];
  const dateAt = exp.map((l, i) => (parseRange(l) ? i : -1)).filter((i) => i >= 0);
  const jobs: { title: string; company: string; range: string; lines: string[] }[] = [];
  let lastCompany = '';
  dateAt.forEach((d, n) => {
    const prevEnd = n ? dateAt[n - 1] : -1;
    const title = exp[d - 1] || '';
    let company = '';
    let c = d - 2;
    if (c > prevEnd && LI_DURATION.test(exp[c])) c--;
    const cand = c > prevEnd ? exp[c] : '';
    // A long sentence or a location there belongs to the previous role: same company, next role.
    if (cand && cand.length <= 60 && !/[.!?]$/.test(cand) && !LI_LOCATION.test(cand)) company = cand;
    else company = lastCompany;
    lastCompany = company;
    const range = exp[d].replace(/\s*\([^)]*\)\s*$/, '').trim();
    const next = dateAt[n + 1];
    const stop = next === undefined ? exp.length : Math.max(d + 1, next - (LI_DURATION.test(exp[next - 2] || '') ? 3 : 2));
    const body = exp.slice(d + 1, stop).filter((l, i) => !(i === 0 && LI_LOCATION.test(l)));
    jobs.push({ title, company, range, lines: body });
  });

  // Education: "School" then "Degree, Field · (2019 - 2021)".
  const edu: string[] = [];
  const ed = main.education || [];
  for (let i = 0; i < ed.length; i++) {
    const m = ed[i].match(/^(.*?)\s*·?\s*\(([^)]*\d{4}[^)]*)\)\s*$/);
    if (m) {
      const school = edu.length && edu[edu.length - 1] === ed[i - 1] ? '' : ed[i - 1] || '';
      if (school) edu.push(school);
      if (m[1]) edu.push(m[1].replace(/\s*·\s*$/, ''));
      edu.push(m[2].replace(/\s*-\s*/, ' – '));
    } else if (!(ed[i + 1] && /\(\s*[^)]*\d{4}/.test(ed[i + 1]))) edu.push(ed[i]);
  }

  const out: string[] = [name, headline, ...(side.contact || []).filter((l) => /@|linkedin|https?:|www\.|\d{2}[\s.]?\d{2}/i.test(l)).map((l) => l.replace(/\s*\((linkedin|mobile|personal|company|portfolio|other)\)\s*$/i, '')), location, ''];
  if (main.summary?.length) out.push('PROFIL', main.summary.join(' '), '');
  if (jobs.length) {
    out.push('EXPÉRIENCES');
    for (const j of jobs) out.push(j.company ? `${j.title} — ${j.company}` : j.title, j.range, ...j.lines.map((l) => `• ${l}`));
    out.push('');
  }
  if (edu.length) out.push('FORMATION', ...edu, '');
  if (side.skills?.length) out.push('COMPÉTENCES', side.skills.join(', '), '');
  if (side.languages?.length) out.push('LANGUES', ...side.languages, '');
  if (side.certifications?.length) out.push('CERTIFICATIONS', ...side.certifications, '');
  return out.join('\n');
}

/** Optional LLM pass: strict extraction (no inference), falls back to heuristic output. */
export async function parseCv(text: string): Promise<CvDraft> {
  const base = heuristicParse(text);
  if (!ai.available || text.trim().length < 200) return base;
  const r = await ai.json<any>({
    system:
      'Extract a CV into JSON. Copy facts exactly as written; never infer, embellish or translate. Dates as YYYY-MM or YYYY; empty string when absent. Schema: {"profile":{"firstName","lastName","email","phone","headline","summary","city","links":[{"label","url"}]},"experiences":[{"title","company","location","start","end","current":bool,"description","achievements":[string]}],"education":[{"school","degree","field","start","end"}],"skills":[{"name","category":"hard|soft|tool"}],"languages":[{"name","level"}],"items":[{"kind":"project|certification|publication","title","description","date"}]}',
    prompt: wrapUntrusted('cv', text, 20000),
    maxTokens: 8000,
    effort: 'low',
  });
  if (!r || !Array.isArray(r.experiences)) return base;
  return {
    profile: { ...base.profile, ...Object.fromEntries(Object.entries(r.profile || {}).filter(([, v]) => v)) },
    experiences: r.experiences.map((e: any) => ({ id: id('ex_'), title: e.title || '', company: e.company || '', location: e.location || '', start: e.start || '', end: e.end || '', current: !!e.current, description: e.description || '', achievements: Array.isArray(e.achievements) ? e.achievements : [], skills: extractSkills([e.title, e.description, ...(e.achievements || [])].join(' ')).slice(0, 8) })),
    education: (r.education || []).map((e: any) => ({ id: id('ed_'), school: e.school || '', degree: e.degree || '', field: e.field || '', start: e.start || '', end: e.end || '', description: '' })),
    skills: (r.skills || []).map((s: any) => ({ id: id('sk_'), name: s.name, category: ['hard', 'soft', 'tool'].includes(s.category) ? s.category : 'hard' })).filter((s: Skill) => s.name),
    languages: (r.languages || []).map((l: any) => ({ id: id('lg_'), name: l.name, level: l.level || '' })).filter((l: Language) => l.name),
    items: (r.items || []).map((i: any) => ({ id: id('pi_'), kind: ['project', 'certification', 'publication'].includes(i.kind) ? i.kind : 'project', title: i.title || '', description: i.description || '', date: i.date || '' })).filter((i: ProfileItem) => i.title),
    engine: 'ai',
    warnings: base.warnings.filter((w) => w !== 'no_experience_detected' || !r.experiences.length),
  };
}

/* ───────── LinkedIn data export (CSV) ───────── */

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  // LinkedIn exports sometimes start with "Notes:" lines before the header.
  const hi = rows.findIndex((r) => r.length > 1 && r.some((c) => /^(First Name|Company Name|School Name|Name|Title|Email Address|Number)$/i.test(c.trim())));
  const header = (rows[hi >= 0 ? hi : 0] || []).map((h) => h.trim());
  return rows.slice((hi >= 0 ? hi : 0) + 1).filter((r) => r.some((c) => c.trim())).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] || '').trim()])));
}

function liDate(s: string) {
  if (!s) return '';
  const m = s.match(/^([A-Za-zéû]+)\s+(\d{4})$/);
  if (m) return normDate(`${m[1]} ${m[2]}`);
  return normDate(s);
}

export function parseLinkedInExport(files: Record<string, string>): CvDraft {
  const get = (name: string) => {
    const k = Object.keys(files).find((f) => f.toLowerCase().endsWith(name.toLowerCase()));
    return k ? parseCsv(files[k]) : [];
  };
  const prof = get('Profile.csv')[0] || {};
  const experiences: Experience[] = get('Positions.csv').map((p) => ({
    id: id('ex_'), title: p['Title'] || '', company: p['Company Name'] || '', location: p['Location'] || '', start: liDate(p['Started On']), end: liDate(p['Finished On']), current: !p['Finished On'],
    description: p['Description'] || '', achievements: (p['Description'] || '').split(/\n|•/).map((x) => x.trim()).filter((x) => x.length > 15), skills: extractSkills(`${p['Title']} ${p['Description']}`).slice(0, 8),
  }));
  const education: Education[] = get('Education.csv').map((e) => ({ id: id('ed_'), school: e['School Name'] || '', degree: e['Degree Name'] || '', field: e['Notes'] || '', start: liDate(e['Start Date']), end: liDate(e['End Date']), description: e['Activities'] || '' }));
  const skills: Skill[] = get('Skills.csv').map((s) => ({ id: id('sk_'), name: s['Name'], category: SOFT.test(s['Name']) ? 'soft' : TOOL.test(s['Name']) ? 'tool' : 'hard' } as Skill)).filter((s) => s.name);
  const languages: Language[] = get('Languages.csv').map((l) => ({ id: id('lg_'), name: l['Name'], level: l['Proficiency'] || '' })).filter((l) => l.name);
  const items: ProfileItem[] = [
    ...get('Certifications.csv').map((c) => ({ id: id('pi_'), kind: 'certification' as const, title: c['Name'], org: c['Authority'] || '', date: liDate(c['Started On']), url: c['Url'] || '' })),
    ...get('Projects.csv').map((p) => ({ id: id('pi_'), kind: 'project' as const, title: p['Title'], description: p['Description'] || '', url: p['Url'] || '' })),
  ].filter((i) => i.title);
  return {
    profile: { firstName: prof['First Name'] || '', lastName: prof['Last Name'] || '', headline: prof['Headline'] || '', summary: prof['Summary'] || '', city: (prof['Geo Location'] || '').split(',')[0] || '', ...Object.fromEntries(Object.entries(linkedInContacts(files)).filter(([, v]) => v)) },
    experiences, education, skills, languages, items, engine: 'local-engine', warnings: experiences.length ? [] : ['no_experience_detected'],
  };
}


/**
 * Two-column CVs: PDF extraction yields "left text      right text" on one line.
 * Left fragments stay in reading order; right-column fragments (usually a sidebar: skills, languages,
 * contact) are moved to the end so they don't interrupt the main column's sections.
 */
export function splitColumns(text: string) {
  const main: string[] = [];
  const side: string[] = [];
  for (const line of text.split('\n')) {
    const parts = line.split(/\t+| {3,}/).map((p) => p.trim()).filter(Boolean);
    if (parts.length > 1 && parts.every((p) => p.length >= 2)) {
      main.push(parts[0]);
      side.push(...parts.slice(1));
    } else main.push(line);
  }
  return side.length ? [...main, '', ...side].join('\n') : main.join('\n');
}

/* ───────── LinkedIn data export (.zip) — minimal reader, CSV entries only ───────── */

const LI_FILES = /(^|\/)(Profile|Positions|Education|Skills|Languages|Certifications|Projects|Email Addresses|PhoneNumbers|Phone Numbers)\.csv$/i;

/**
 * Reads the zip central directory and inflates the known LinkedIn CSV entries (stored or deflate).
 * No dependency. Skips encrypted entries, zip64 and every other file (media, messages…).
 */
export function readLinkedInZip(buf: Buffer, maxEntryBytes = 5 * 1024 * 1024): Record<string, string> {
  const out: Record<string, string> = {};
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('bad_zip');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad_zip');
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    p += 46 + nameLen + extraLen + commentLen;
    if (!LI_FILES.test(name) || flags & 1 || usize > maxEntryBytes || csize === 0xffffffff) continue;
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + csize);
    let raw: Buffer | null = null;
    if (method === 0) raw = Buffer.from(data);
    else if (method === 8) raw = zlib.inflateRawSync(data, { maxOutputLength: maxEntryBytes });
    if (raw) out[name.split('/').pop()!] = raw.toString('utf8');
  }
  return out;
}

/** Contact details from LinkedIn's extra CSVs, when present. */
export function linkedInContacts(files: Record<string, string>) {
  const pick = (re: RegExp) => Object.keys(files).find((k) => re.test(k));
  const em = pick(/Email Addresses\.csv$/i);
  const ph = pick(/Phone ?Numbers\.csv$/i);
  const emails = em ? parseCsv(files[em]) : [];
  const phones = ph ? parseCsv(files[ph]) : [];
  const primary = emails.find((r) => /yes/i.test(r['Primary'] || '')) || emails[0];
  return { email: primary?.['Email Address'] || '', phone: phones[0]?.['Number'] || '' };
}
