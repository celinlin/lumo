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
  'i am writing to', 'excited to apply', 'je vous écris', 'c\'est avec un grand intérêt', 'c\'est avec enthousiasme',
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

  return { text: localLetter(p, job, research, w, lang), engine: 'local-engine', sources: research.facts.map((f) => f.url || f.source) };
}

/* ── Local letter engine ──
 * A real letter, not a template with the company name swapped:
 *  · 2 concrete missions taken from THIS posting,
 *  · each answered with the candidate's most relevant REAL achievement (from the passport),
 *  · 1 verified company fact (official page / posting), quoted as such,
 *  · structure and tone vary with the writing style; 200–280 words; clichés and the user's "avoid" rules removed.
 */
type Ach = { e: Passport['experiences'][number]; a: string; skills: Set<string> };

function achievements(p: Passport): Ach[] {
  return p.experiences.flatMap((e) =>
    (e.achievements.length ? e.achievements : (e.description || '').split(/\n|•/)).map((a) => a.trim()).filter((a) => a.length > 12).map((a) => ({ e, a, skills: new Set(extractSkills(a).map(canonicalSkill)) })),
  );
}
function recencyBonus(e: Passport['experiences'][number], p: Passport) {
  const idx = p.experiences.indexOf(e);
  return e.current ? 1.2 : idx === 0 ? 0.8 : /\b(stage|intern|assistant)/i.test(e.title) ? -0.6 : 0;
}
/** For each mission, the achievement that best answers it (distinct achievements). */
function pairMissions(p: Passport, job: Job, missions: string[]) {
  const all = achievements(p);
  const jobSkills = new Set(extractSkills(`${job.title}\n${job.descriptionText}`).map(canonicalSkill));
  const used = new Set<string>();
  const pairs: { mission: string; ach: Ach | null }[] = [];
  for (const m of missions.slice(0, 2)) {
    const ms = new Set(extractSkills(m).map(canonicalSkill));
    // Stems (5 letters) so "piloter" meets "pilotage", "coordonner" meets "coordination".
    const words = new Set(norm(m).split(' ').filter((x) => x.length > 4).map((x) => x.slice(0, 5)));
    let best: { ach: Ach; s: number } | null = null;
    for (const ach of all) {
      if (used.has(ach.a)) continue;
      let sc = 0;
      for (const k of ach.skills) sc += ms.has(k) ? 3 : jobSkills.has(k) ? 1 : 0;
      for (const w2 of new Set(norm(ach.a).split(' ').filter((x) => x.length > 4).map((x) => x.slice(0, 5)))) if (words.has(w2)) sc += 1.4;
      if (/\d/.test(ach.a)) sc += 0.5;
      sc += recencyBonus(ach.e, p);
      if (!best || sc > best.s) best = { ach, s: sc };
    }
    if (best) used.add(best.ach.a);
    pairs.push({ mission: m, ach: best?.ach ?? null });
  }
  return pairs;
}

const clean = (s: string) => s.replace(/^[•\-*·\s]+/, '').replace(/\s+/g, ' ').replace(/[.;:,\s]+$/, '').trim();
const short = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s);
const firstWord = (s: string) => norm(s).split(' ')[0] || '';
/** "Piloter la refonte…" → "de piloter la refonte…"; "Pilotage de…" → ": pilotage de…" (keeps grammar right). */
function missionClause(m: string, lang: Locale) {
  const c = lowerFirst(clean(m));
  const w = firstWord(c);
  if (lang === 'fr') return /(er|ir|re|oir)$/.test(w) ? `de ${c}` : `: ${c}`;
  return /ing$/.test(w) ? `involves ${c}` : `asks you to ${c}`;
}
/** CV bullets are often nominal ("Pilotage de la refonte…"). In a letter they become first-person sentences. */
const FR_NOUN_VERB: [RegExp, string][] = [
  [/^pilotage/i, "j'ai piloté"], [/^participation/i, "j'ai participé"], [/^coordination/i, "j'ai coordonné"], [/^suivi/i, "j'ai suivi"],
  [/^mise en place/i, "j'ai mis en place"], [/^cr[ée]ation/i, "j'ai créé"], [/^r[ée]daction/i, "j'ai rédigé"], [/^organisation/i, "j'ai organisé"],
  [/^animation/i, "j'ai animé"], [/^gestion/i, "j'ai géré"], [/^migration/i, "j'ai migré"], [/^conception/i, "j'ai conçu"],
  [/^d[ée]veloppement/i, "j'ai développé"], [/^lancement/i, "j'ai lancé"], [/^analyse/i, "j'ai analysé"], [/^refonte/i, "j'ai mené la refonte"],
  [/^en charge/i, "j'étais en charge"], [/^contribution/i, "j'ai contribué"], [/^accompagnement/i, "j'ai accompagné"], [/^formation/i, "j'ai formé"],
  [/^r[ée]alisation/i, "j'ai réalisé"], [/^am[ée]lioration/i, "j'ai amélioré"], [/^d[ée]ploiement/i, "j'ai déployé"], [/^n[ée]gociation/i, "j'ai négocié"],
];
const FR_ART: [RegExp, string][] = [[/^de la /i, 'la '], [/^de l'/i, "l'"], [/^du /i, 'le '], [/^des /i, 'les '], [/^de /i, ''], [/^d'/i, '']];
function firstPerson(a: string, lang: Locale) {
  const t = clean(a);
  if (lang === 'fr') {
    for (const [re, verb] of FR_NOUN_VERB) {
      const m = t.match(re);
      if (!m) continue;
      let rest = t.slice(m[0].length).trim();
      if (verb === "j'ai mené la refonte" || /^(à|aux?) /i.test(rest)) return `${verb} ${rest}`;
      for (const [ar, rep] of FR_ART) if (ar.test(rest)) { rest = rest.replace(ar, rep); break; }
      return `${verb} ${rest}`;
    }
    if (/^j['’]/i.test(t)) return lowerFirst(t);
    return `j'ai travaillé sur ce point : ${lowerFirst(t)}`;
  }
  if (/^(led|built|ran|made|grew|drove|wrote|set|managed|launched|created|designed|shipped|owned|delivered|improved|reduced|increased|coordinated|developed|analysed|analyzed|organised|organized|negotiated|trained|supported|contributed)\b/i.test(t)) return `I ${lowerFirst(t)}`;
  return `I worked on ${lowerFirst(t)}`;
}
function achClause(a: Ach, lang: Locale) {
  return lang === 'fr' ? `chez ${a.e.company}, ${firstPerson(a.a, lang)}` : `at ${a.e.company}, ${firstPerson(a.a, lang)}`;
}
/** Lowercase the first letter only for common words — never a proper noun ("Atelier Nova conçoit…"). */
function softLower(s: string, company: string) {
  if (!s) return s;
  if (company && s.toLowerCase().startsWith(company.toLowerCase())) return s;
  return /^(le|la|les|l'|un|une|nous|notre|nos|on|our|we|the|a|an|it|its)\b/i.test(s) ? lowerFirst(s) : s;
}

const STYLE: Record<string, { fr: { hello: string; bye: string }; en: { hello: string; bye: string } }> = {
  corporate: { fr: { hello: 'Madame, Monsieur,', bye: 'Je serais heureux·se d\'en parler avec vous lors d\'un entretien.' }, en: { hello: 'Dear Hiring Team,', bye: 'I would welcome the chance to discuss the role with you.' } },
  premium: { fr: { hello: 'Madame, Monsieur,', bye: 'Je me tiens à votre disposition pour un échange, à votre convenance.' }, en: { hello: 'Dear Hiring Team,', bye: 'I would be glad to meet at your convenience.' } },
  entrepreneurial: { fr: { hello: 'Bonjour,', bye: 'Si le sujet vous parle autant qu\'à moi, parlons-en.' }, en: { hello: 'Hello,', bye: 'If this resonates, I would love to talk.' } },
  technical: { fr: { hello: 'Bonjour,', bye: 'Je peux détailler ces projets en entretien, chiffres et méthodes à l\'appui.' }, en: { hello: 'Hello,', bye: 'Happy to walk you through these projects in detail.' } },
  creative: { fr: { hello: 'Bonjour,', bye: 'J\'aimerais beaucoup vous montrer ce que je pourrais apporter.' }, en: { hello: 'Hello,', bye: 'I would love to show you what I could bring.' } },
  academic: { fr: { hello: 'Madame, Monsieur,', bye: 'Je reste à votre disposition pour tout complément d\'information.' }, en: { hello: 'Dear Hiring Committee,', bye: 'I remain available for any further information.' } },
};

export function localLetter(p: Passport, job: Job, research: CompanyResearch, w: WritingPrefs, lang: Locale): string {
  const L = (fr: string, en: string) => (lang === 'fr' ? fr : en);
  const name = `${p.profile.firstName} ${p.profile.lastName}`.trim();
  const company = job.company.name.replace(/\s*\((démo|demo)\)\s*$/i, '');
  const missions = (research.missions.length ? research.missions : analyzeJob(job).missions).map(clean).filter((m) => m.length > 10);
  const pairs = pairMissions(p, job, missions);
  const fact = research.facts.find((f) => f.text && f.text.length > 30);
  const factRaw = fact ? clean(fact.text) : '';
  const factText = softLower(factRaw, company.split(' ')[0]);
  const factStartsWithCompany = !!factRaw && factRaw.toLowerCase().startsWith(company.split(' ')[0].toLowerCase());
  const headline = p.profile.headline || p.experiences[0]?.title || '';
  const since = p.experiences.filter((e) => !/\b(stage|intern|alternance|apprenti)/i.test(e.title)).map((e) => e.start).filter(Boolean).sort()[0]?.slice(0, 4);
  const style = STYLE[w.style] ? w.style : 'corporate';

  // 1 — Opening: tied to the company or the role, varies with style.
  const opening: Record<string, string> = {
    corporate: L(`Je vous écris au sujet du poste de ${job.title} chez ${company}. ${headline ? `${headline}${since ? ` depuis ${since}` : ''}, ` : ''}je retrouve dans votre annonce une grande partie de ce que je fais au quotidien.`,
      `I am writing about the ${job.title} role at ${company}. ${headline ? `As a ${headline.toLowerCase()}${since ? ` since ${since}` : ''}, ` : ''}I recognise much of my day-to-day work in your posting.`),
    premium: L(`Je souhaite rejoindre ${company} en tant que ${job.title}. Ce poste prolonge naturellement mon parcours${headline ? ` de ${headline.toLowerCase()}` : ''}.`,
      `I would like to join ${company} as ${job.title}, a role that follows naturally from my work${headline ? ` as a ${headline.toLowerCase()}` : ''}.`),
    entrepreneurial: L(`${factRaw ? `${factStartsWithCompany ? short(factRaw, 130) : `Chez ${company}, ${short(factText, 120)}`}. ` : ''}C'est le genre de projet sur lequel j'aime avancer vite, et le poste de ${job.title} tombe au bon moment.`,
      `${factRaw ? `${factStartsWithCompany ? short(factRaw, 130) : `At ${company}, ${short(factText, 120)}`}. ` : ''}That's the kind of project I like to move fast on, and the ${job.title} role comes at the right time.`),
    technical: L(`Votre annonce pour le poste de ${job.title} décrit des sujets précis. Je vais y répondre point par point.`,
      `Your ${job.title} posting is specific, so I will answer it point by point.`),
    creative: L(`Dans l'annonce de ${company}, une ligne m'a arrêté·e : « ${short(missions[0] || job.title, 110)} ». C'est exactement ce que j'aime faire.`,
      `One line in ${company}'s posting stopped me: "${short(missions[0] || job.title, 110)}". That is exactly what I enjoy doing.`),
    academic: L(`Je vous adresse ma candidature au poste de ${job.title}${p.education[0]?.field ? `, dans la continuité de ma formation en ${p.education[0].field.toLowerCase()}` : ''} et de mes expériences.`,
      `I am applying for the ${job.title} position${p.education[0]?.field ? `, building on my studies in ${p.education[0].field}` : ''} and experience.`),
  };

  // 2 — Two missions of THIS posting, each answered with a real achievement.
  const proof = pairs
    .filter((x) => x.ach)
    .map((x, i) =>
      i === 0
        ? L(`Le poste demande ${missionClause(short(x.mission), lang)}. ${capFirst(achClause(x.ach!, lang))}.`, `The role ${missionClause(short(x.mission), lang)}. ${capFirst(achClause(x.ach!, lang))}.`)
        : L(`Vous cherchez aussi quelqu'un pour ${missionClause(short(x.mission), lang).replace(/^de /, '').replace(/^: /, '')} : ${achClause(x.ach!, lang)}.`, `You also need someone who can handle ${lowerFirst(short(x.mission))}: ${achClause(x.ach!, lang)}.`),
    )
    .join(' ');

  // 3 — One verified company fact, and why it matters to the candidate.
  const why = factText && style !== 'entrepreneurial'
    ? (factStartsWithCompany
      ? L(`Ce qui me donne envie de vous rejoindre : ${short(factRaw, 160)}, et je veux contribuer à ce que ça marche encore mieux.`, `Why ${company}: ${short(factRaw, 160)}, and I want to help make that work even better.`)
      : L(`Ce qui me donne envie de rejoindre ${company} : ${short(factText, 160)}.`, `What draws me to ${company}: ${short(factText, 160)}.`))
    : '';
  const avail = p.profile.availability ? L(`Je suis ${lowerFirst(clean(p.profile.availability))}.`, `I am ${lowerFirst(clean(p.profile.availability))}.`) : '';

  let paras = [STYLE[style][lang].hello, opening[style], proof, [why, avail].filter(Boolean).join(' '), STYLE[style][lang].bye].filter((x) => x && x.trim());

  // Length: 200–280 words. Too short → add more real material (another achievement, the documented skills the posting
  // asks for, education); never filler. Too long → shorten quotes.
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const extras: string[] = [];
  const more = achievements(p).filter((a) => !pairs.some((x) => x.ach?.a === a.a)).sort((a, b) => recencyBonus(b.e, p) - recencyBonus(a.e, p));
  if (more[0]) extras.push(L(`Autre exemple : ${firstPerson(more[0].a, lang)} (${more[0].e.company}).`, `Another example: ${firstPerson(more[0].a, lang)} (${more[0].e.company}).`));
  const jobSkills = new Set(extractSkills(job.descriptionText).map(canonicalSkill));
  const own = [...new Set(p.skills.map((s2) => s2.name).filter((n) => jobSkills.has(canonicalSkill(n))))].slice(0, 4).map((n) => (/^[A-Z0-9]{2,}$/.test(n) ? n : lowerFirst(n)));
  if (own.length > 1) extras.push(L(`Votre annonce cite ${own.slice(0, -1).join(', ')} et ${own[own.length - 1]} : ce sont des outils et des méthodes que j'utilise chaque semaine.`, `Your posting mentions ${own.slice(0, -1).join(', ')} and ${own[own.length - 1]}: tools and methods I use every week.`));
  if (more[1]) extras.push(L(`Chez ${more[1].e.company}, ${firstPerson(more[1].a, lang)}.`, `At ${more[1].e.company}, ${firstPerson(more[1].a, lang)}.`));
  const edu = p.education[0];
  if (edu?.school) extras.push(L(`Ma formation (${[edu.degree, edu.field].filter(Boolean).join(' ')}, ${edu.school}) m'a donné des bases solides que j'ai mises en pratique depuis.`, `My studies (${[edu.degree, edu.field].filter(Boolean).join(' ')}, ${edu.school}) gave me foundations I have applied since.`));
  const body: string[] = [];
  for (const x of extras) {
    if (words([...paras, ...body].join(' ')) >= 200) break;
    if (words([...paras, ...body, x].join(' ')) > 280) break;
    body.push(x);
  }
  if (body.length) paras.splice(3, 0, body.join(' '));
  let text = paras.join('\n\n');
  if (words(text) > 280) text = text.replace(/« ([^»]{60,})»/g, (_, q) => `« ${short(q, 60)} »`);

  // Writing memory + clichés: remove any sentence containing something the user never wants to read.
  const banned = [...CLICHES, ...w.rules.filter((r) => r.kind === 'avoid').map((r) => r.text)].map((x) => norm(x)).filter(Boolean);
  text = text
    .split('\n\n')
    .map((para) => para.split(/(?<=[.!?])\s+/).filter((sentence) => !banned.some((b) => norm(sentence).includes(b))).join(' '))
    .filter(Boolean)
    .join('\n\n');
  return `${text}\n\n${name}`;
}
const capFirst = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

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
  // Whole phrases the user deleted (sentence fragments of 3–8 words) become "avoid" candidates.
  const afterN = norm(after);
  const removedPhrases = before
    .split(/[.!?\n]+/)
    .map((x) => x.trim())
    .filter((x) => x.split(/\s+/).length >= 3 && x.split(/\s+/).length <= 8 && !afterN.includes(norm(x)))
    .slice(0, 3);
  return { removedCliches, removed, removedPhrases };
}
