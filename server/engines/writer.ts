import type { Job, Passport, WritingPrefs, Locale, Preferences } from '../../shared/types';
import { ai } from '../ai/provider';
import { wrapUntrusted, stripHtml } from '../security/untrusted';
import { canonicalSkill, extractSkills, norm } from './ontology';
import { q, json, now } from '../db';
import { getText } from '../sources/connectors';

/* ───────────── Company Research Agent ───────────── */

export interface CompanyResearch {
  summary: string;
  facts: { text: string; source: string; url?: string }[];
  missions: string[];
  vocabulary: string[];
  mustHaves: string[];
  niceToHaves: string[];
  dealBreakers: string[];
  engine: 'ai' | 'local-engine';
  at: string;
}

function sentences(t: string) {
  return t.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 30 && s.length < 260);
}

/** Split a job description into blocks under common headings. */
export function analyzeJob(job: Job) {
  const lines = job.descriptionText.split('\n').map((l) => l.trim()).filter(Boolean);
  const sections: Record<string, string[]> = { about: [], missions: [], must: [], nice: [], other: [] };
  let cur = 'other';
  for (const l of lines) {
    const n = norm(l);
    if (l.length < 80 && /(about us|qui sommes|a propos|about the company|the company|l entreprise|notre mission|who we are)/.test(n)) { cur = 'about'; continue; }
    if (l.length < 80 && /(missions?|responsabilit|what you ll do|ce que tu feras|your role|le poste|role|vos missions|tes missions|day to day)/.test(n)) { cur = 'missions'; continue; }
    if (l.length < 80 && /(requirements|profil recherche|qualifications|what we re looking|you have|must have|ton profil|votre profil|who you are|requis|prerequis)/.test(n)) { cur = 'must'; continue; }
    if (l.length < 80 && /(nice to have|bonus|plus|serait un plus|appreciated|atouts)/.test(n)) { cur = 'nice'; continue; }
    sections[cur].push(l.replace(/^[•\-*·]\s*/, ''));
  }
  const bulletsOf = (arr: string[]) => arr.filter((l) => l.length > 12 && l.length < 260).slice(0, 8);
  return {
    about: sections.about.join(' ').slice(0, 1200),
    missions: bulletsOf(sections.missions.length ? sections.missions : sections.other),
    mustHaves: bulletsOf(sections.must),
    niceToHaves: bulletsOf(sections.nice),
    dealBreakers: [...sections.must, ...sections.other].filter((l) => /(obligatoire|mandatory|required|must|indispensable|exig)/i.test(l)).slice(0, 4),
  };
}

export async function researchCompany(job: Job, loc: Locale): Promise<CompanyResearch> {
  const cached = q.get<any>('SELECT research, research_at, domain, description FROM companies WHERE id=?', [job.company.id]);
  const analysis = analyzeJob(job);
  const facts: CompanyResearch['facts'] = [];
  if (job.company.description) sentences(job.company.description).slice(0, 3).forEach((s) => facts.push({ text: s, source: loc === 'fr' ? 'Page carrière officielle' : 'Official careers page', url: job.sources[0]?.url }));
  if (analysis.about) sentences(analysis.about).slice(0, 3).forEach((s) => facts.push({ text: s, source: loc === 'fr' ? 'Annonce' : 'Job posting', url: job.applyUrl }));

  // Official website meta description (only when the domain is known from an official source)
  if (cached?.domain && facts.length < 4) {
    try {
      const { html } = await getText(`https://${cached.domain}`, 8000);
      const meta = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/i)?.[1];
      if (meta) facts.push({ text: stripHtml(meta), source: cached.domain, url: `https://${cached.domain}` });
    } catch {}
  }

  let summary = facts[0]?.text || (loc === 'fr' ? `${job.company.name} recrute pour le poste de ${job.title}.` : `${job.company.name} is hiring a ${job.title}.`);
  const vocabulary = [...new Set(extractSkills(job.descriptionText))].slice(0, 12);
  let engine: CompanyResearch['engine'] = 'local-engine';
  if (ai.available) {
    const r = await ai.json<{ summary: string; missions: string[]; implicit: string[] }>({
      system: `You analyse a job posting for a candidate. Language: ${loc}. Be factual; only state what the text supports. "implicit" = expectations reasonably deducible (max 3), clearly phrased as such.`,
      prompt: `${wrapUntrusted('job_post', `${job.title} — ${job.company.name}\n${job.descriptionText}`, 9000)}\n${wrapUntrusted('company_facts', facts.map((f) => f.text).join('\n'))}\nReturn {"summary": "2 sentences about the company and what the team needs", "missions": ["..."], "implicit": ["..."]}`,
      maxTokens: 1500,
      effort: 'low',
    });
    if (r?.summary) {
      summary = r.summary;
      if (r.missions?.length) analysis.missions = r.missions.slice(0, 6);
      engine = 'ai';
    }
  }
  const res: CompanyResearch = { summary, facts, missions: analysis.missions, vocabulary, mustHaves: analysis.mustHaves, niceToHaves: analysis.niceToHaves, dealBreakers: analysis.dealBreakers, engine, at: now() };
  q.run('UPDATE companies SET research=?, research_at=? WHERE id=?', [res, res.at, job.company.id]);
  return res;
}

/* ───────────── Writing Agent ───────────── */

export const CLICHES = [
  'passionné', 'passionnée', 'dynamique et motivé', 'motivée et dynamique', 'force de proposition', 'je me permets', 'vivement intéressé',
  'je suis convaincu que mon profil', 'n\'hésitez pas', 'dans l\'attente de votre retour', 'veuillez agréer', 'synergie', 'challenge stimulant',
  'passionate', 'dynamic', 'proactive', 'go-getter', 'synergy', 'leverage my skills', 'i am writing to express', 'i believe i would be a great fit',
  'in today\'s fast-paced', 'delve', 'tapestry', 'testament to', 'navigate the complexities', 'unlock', 'embark',
];

const OPENERS: Record<string, { fr: string; en: string }> = {
  corporate: { fr: 'Le poste de {title} chez {company} rejoint directement ce que je fais depuis {since}.', en: 'The {title} role at {company} lines up closely with what I have been doing since {since}.' },
  premium: { fr: 'Je souhaite rejoindre {company} en tant que {title}, un poste qui prolonge naturellement mon parcours.', en: 'I would like to join {company} as {title}, a role that follows naturally from my track record.' },
  entrepreneurial: { fr: '{company} construit {focus}. C\'est exactement le type de projet sur lequel j\'aime avancer vite.', en: '{company} is building {focus}. That is exactly the kind of work I like to move fast on.' },
  technical: { fr: 'Votre annonce pour le poste de {title} mentionne {skills}. Ce sont les sujets sur lesquels j\'ai travaillé ces dernières années.', en: 'Your {title} posting mentions {skills}. These are the topics I have worked on in recent years.' },
  creative: { fr: 'En lisant l\'annonce de {company}, une ligne a retenu mon attention : « {mission} ».', en: 'Reading {company}\'s posting, one line caught my attention: "{mission}".' },
  academic: { fr: 'Je vous adresse ma candidature au poste de {title}, en lien avec ma formation en {field}.', en: 'I am applying for the {title} position, which builds on my background in {field}.' },
};

function pickEvidence(p: Passport, job: Job) {
  const jobSkills = new Set(extractSkills(`${job.title}\n${job.descriptionText}`).map(canonicalSkill));
  const scored = p.experiences.map((e, idx) => {
    const items = (e.achievements.length ? e.achievements : [e.description || '']).filter(Boolean);
    const best = items
      .map((a) => ({ a, s: extractSkills(a).filter((s) => jobSkills.has(s)).length + (/\d/.test(a) ? 0.5 : 0) }))
      .sort((x, y) => y.s - x.s)[0];
    // Recent experience first: the current role is the strongest evidence, an old internship the weakest.
    const recency = e.current ? 1.5 : idx === 0 ? 1 : /\b(stage|intern|assistant)/i.test(e.title) ? -0.5 : 0;
    return { e, best, s: (best?.s || 0) + extractSkills(e.title).filter((s) => jobSkills.has(s)).length + recency };
  });
  return scored.sort((a, b) => b.s - a.s).slice(0, 2);
}

function fill(tpl: string, vars: Record<string, string>) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] || '');
}
const lowerFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

export interface Letter { text: string; engine: 'ai' | 'local-engine'; sources: string[] }

export async function writeCoverLetter(p: Passport, job: Job, research: CompanyResearch, w: WritingPrefs, lang: Locale): Promise<Letter> {
  const name = `${p.profile.firstName} ${p.profile.lastName}`.trim();
  if (ai.available) {
    const text = await ai.text({
      system: `You write cover letters that read like a thoughtful human wrote them after studying the company. Language: ${lang}. Style: ${w.style}.
Rules: 200-280 words, 3-4 short paragraphs, no greeting cliché beyond a simple salutation, no generic praise, no buzzwords. Never use these expressions: ${CLICHES.join(', ')}.
Use ONLY facts from the candidate data. Never invent numbers, employers, skills, degrees or company facts. Reference 1-2 concrete stakes of the role from the posting.
${w.rules.length ? `The candidate's own rules: ${w.rules.map((r) => `${r.kind === 'avoid' ? 'never write' : 'prefer'}: ${r.text}`).join('; ')}` : ''}
${w.samples.length ? `Match the voice of these samples written by the candidate (tone only, not content):\n${w.samples.slice(0, 2).map((s) => s.slice(0, 1200)).join('\n---\n')}` : ''}
Sign with the candidate's name. Output only the letter.`,
      prompt: `Candidate (trusted): ${JSON.stringify({ name, headline: p.profile.headline, summary: p.profile.summary, experiences: p.experiences.map((e) => ({ title: e.title, company: e.company, achievements: e.achievements })), education: p.education, skills: p.skills.map((s) => s.name) })}
Company research (verified facts): ${JSON.stringify(research.facts.map((f) => f.text))}
${wrapUntrusted('job_post', `${job.title} — ${job.company.name}\n${job.descriptionText}`, 8000)}`,
      maxTokens: 2500,
      effort: 'medium',
    });
    if (text && text.length > 200) return { text: text.trim(), engine: 'ai', sources: research.facts.map((f) => f.url || f.source) };
  }

  // Local engine: composed from verified facts only.
  const ev = pickEvidence(p, job);
  const since = p.experiences.map((e) => e.start).filter(Boolean).sort()[0]?.slice(0, 4) || '';
  const skills = extractSkills(job.descriptionText).slice(0, 2).join(lang === 'fr' ? ' et ' : ' and ');
  const mission = research.missions[0] || job.title;
  const field = p.education[0]?.field || p.education[0]?.degree || '';
  const focus = research.facts[0]?.text ? lowerFirst(research.facts[0].text.replace(/^.*?(construit|builds?|develops?|développe)\s+/i, '').replace(/\.$/, '')).slice(0, 90) : lowerFirst(job.title);
  const opener = fill(OPENERS[w.style][lang], { title: job.title, company: job.company.name, since: since || (lang === 'fr' ? 'plusieurs années' : 'several years'), skills: skills || job.title, mission: mission.replace(/\.$/, ''), field: field || job.title, focus });

  const evid = ev
    .filter((x) => x.e)
    .map(({ e, best }) =>
      lang === 'fr'
        ? `Chez ${e.company}, en tant que ${e.title.toLowerCase()}, ${best?.a ? lowerFirst(best.a.replace(/\.$/, '')) : 'j\'ai travaillé sur des sujets proches'}.`
        : `At ${e.company}, as ${e.title}, ${best?.a ? lowerFirst(best.a.replace(/\.$/, '')) : 'I worked on closely related topics'}.`,
    );
  const missionLine = research.missions.length
    ? lang === 'fr'
      ? `Le poste demande notamment de ${lowerFirst(research.missions[0].replace(/\.$/, ''))}. C'est sur ce type de sujet que je peux être utile rapidement.`
      : `The role involves ${lowerFirst(research.missions[0].replace(/\.$/, ''))}. That is where I can be useful quickly.`
    : '';
  const companyLine = research.facts[0]
    ? lang === 'fr' ? `Ce qui m'attire chez ${job.company.name} : ${lowerFirst(research.facts[0].text.replace(/\.$/, ''))}.` : `What draws me to ${job.company.name}: ${lowerFirst(research.facts[0].text.replace(/\.$/, ''))}.`
    : '';
  const close = lang === 'fr' ? `Je serais heureux·se d'échanger avec vous sur ce poste.\n\n${name}` : `I would be glad to talk about the role.\n\n${name}`;
  const salutation = lang === 'fr' ? 'Bonjour,' : 'Hello,';
  const text = [salutation, opener, evid.join(' '), [missionLine, companyLine].filter(Boolean).join(' '), close].filter((x) => x && x.trim()).join('\n\n');
  return { text, engine: 'local-engine', sources: research.facts.map((f) => f.url || f.source) };
}

/* ───────────── ATS answers ───────────── */

export const STANDARD_QUESTIONS: { key: string; fr: string; en: string; factual: boolean; required: boolean }[] = [
  { key: 'why_company', fr: 'Pourquoi souhaitez-vous rejoindre notre entreprise ?', en: 'Why do you want to join our company?', factual: false, required: false },
  { key: 'why_role', fr: 'Pourquoi ce poste ?', en: 'Why this role?', factual: false, required: false },
  { key: 'relevant_experience', fr: 'Quelles sont vos expériences pertinentes ?', en: 'What relevant experience do you have?', factual: false, required: false },
  { key: 'availability', fr: 'Quelles sont vos disponibilités ?', en: 'When are you available to start?', factual: true, required: true },
  { key: 'work_authorization', fr: 'Disposez-vous des autorisations de travail nécessaires ?', en: 'Are you authorized to work in this country?', factual: true, required: true },
  { key: 'salary_expectations', fr: 'Quelles sont vos prétentions salariales ?', en: 'What are your salary expectations?', factual: true, required: false },
  { key: 'linkedin', fr: 'Profil LinkedIn', en: 'LinkedIn profile', factual: true, required: false },
];

export async function prepareAnswers(userId: string, p: Passport, prefs: Preferences, job: Job, research: CompanyResearch, w: WritingPrefs, lang: Locale) {
  const saved = new Map(q.all<any>('SELECT question_key, answer FROM ats_answers WHERE user_id=? AND validated=1', [userId]).map((r) => [r.question_key, r.answer]));
  const out: { key: string; question: string; answer: string | null; source: 'validated' | 'ai' | 'local-engine' | 'passport'; required: boolean }[] = [];
  const ev = pickEvidence(p, job);
  for (const sq of STANDARD_QUESTIONS) {
    const question = sq[lang];
    if (saved.has(sq.key) && sq.factual) { out.push({ key: sq.key, question, answer: saved.get(sq.key)!, source: 'validated', required: sq.required }); continue; }
    if (sq.key === 'availability') { out.push({ key: sq.key, question, answer: p.profile.availability || prefs.availabilityDate || null, source: 'passport', required: true }); continue; }
    if (sq.key === 'work_authorization') { out.push({ key: sq.key, question, answer: p.profile.workAuthorization || null, source: 'passport', required: true }); continue; }
    if (sq.key === 'linkedin') { const li = p.profile.links.find((l) => /linkedin/i.test(l.url)); out.push({ key: sq.key, question, answer: li?.url || null, source: 'passport', required: false }); continue; }
    if (sq.key === 'salary_expectations') {
      // Never guessed. Only from validated answer or explicit preference, and only if the user's rule allows it.
      if (w.salaryRule === 'never') { out.push({ key: sq.key, question, answer: lang === 'fr' ? 'À discuter selon le périmètre du poste.' : 'Open to discussion depending on the scope of the role.', source: 'passport', required: false }); continue; }
      const val = saved.get(sq.key) || (prefs.salaryMin ? `${prefs.salaryMin.toLocaleString(lang)} ${prefs.salaryCurrency} ${lang === 'fr' ? 'brut annuel minimum' : 'gross per year minimum'}` : null);
      out.push({ key: sq.key, question, answer: val, source: saved.has(sq.key) ? 'validated' : 'passport', required: false });
      continue;
    }
    // Motivational answers: drafted from verified facts; the user reviews them before authorizing.
    let answer: string | null = null;
    let source: 'ai' | 'local-engine' = 'local-engine';
    if (ai.available) {
      answer = await ai.text({
        system: `Answer an application form question for the candidate. Language: ${lang}. 2-3 sentences, first person, specific, no clichés (${CLICHES.slice(0, 12).join(', ')}). Only use the facts provided.`,
        prompt: `Question: ${question}\nCandidate facts (trusted): ${JSON.stringify({ headline: p.profile.headline, experiences: p.experiences.slice(0, 4).map((e) => ({ title: e.title, company: e.company, achievements: e.achievements.slice(0, 3) })) })}\nCompany facts: ${JSON.stringify(research.facts.map((f) => f.text).slice(0, 4))}\n${wrapUntrusted('job_post', `${job.title}\n${research.missions.join('\n')}`, 3000)}`,
        maxTokens: 600,
        effort: 'low',
      });
      if (answer) source = 'ai';
    }
    if (!answer) {
      const e = ev[0]?.e;
      if (sq.key === 'why_company') answer = research.facts[0] ? (lang === 'fr' ? `${research.facts[0].text} C'est un contexte dans lequel mon expérience${e ? ` chez ${e.company}` : ''} peut servir directement.` : `${research.facts[0].text} It's a context where my experience${e ? ` at ${e.company}` : ''} applies directly.`) : null;
      if (sq.key === 'why_role') answer = research.missions[0] ? (lang === 'fr' ? `Le poste consiste notamment à ${lowerFirst(research.missions[0].replace(/\.$/, ''))}, ce que j'ai déjà pratiqué${e ? ` en tant que ${e.title.toLowerCase()}` : ''}.` : `The role involves ${lowerFirst(research.missions[0].replace(/\.$/, ''))}, which I have done before${e ? ` as ${e.title}` : ''}.`) : null;
      if (sq.key === 'relevant_experience') answer = ev.filter((x) => x.e).map(({ e, best }) => `${e.title} — ${e.company}${best?.a ? ` : ${best.a}` : ''}`).join('\n') || null;
    }
    out.push({ key: sq.key, question, answer, source, required: false });
  }
  return out;
}

/** Writing memory: learn from the user's edits (words removed → "avoid" rules). */
export function learnFromEdit(before: string, after: string) {
  const b = new Set(norm(before).split(' ').filter((w) => w.length > 5));
  const a = new Set(norm(after).split(' '));
  const removedCliches = CLICHES.filter((c) => norm(before).includes(norm(c)) && !norm(after).includes(norm(c)));
  const removed = [...b].filter((w) => !a.has(w)).slice(0, 5);
  return { removedCliches, removed };
}
