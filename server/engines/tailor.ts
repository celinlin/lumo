import type { Change, Job, Passport, WritingPrefs, Locale } from '../../shared/types';
import { type CvContent, type CvDocument, type CvSettings, DEFAULT_CV_SETTINGS, getAt } from '../../shared/cv';
import { canonicalSkill, extractSkills, norm, SKILLS } from './ontology';
import { ai } from '../ai/provider';
import { wrapUntrusted } from '../security/untrusted';
import { uid } from '../db';

/** Build the master CV content from the Career Passport (single source of truth). */
export function passportToCv(p: Passport): CvContent {
  return {
    header: {
      name: `${p.profile.firstName} ${p.profile.lastName}`.trim(), headline: p.profile.headline, email: p.profile.email, phone: p.profile.phone,
      city: [p.profile.city, p.profile.country].filter(Boolean).join(', '), links: p.profile.links,
    },
    summary: p.profile.summary,
    experiences: p.experiences.map((e) => ({
      id: e.id, title: e.title, company: e.company, location: e.location, start: e.start, end: e.end, current: e.current,
      bullets: e.achievements.length ? e.achievements : e.description ? e.description.split(/\n|•/).map((s) => s.trim()).filter(Boolean) : [],
    })),
    education: p.education.map((e) => ({ id: e.id, school: e.school, degree: e.degree, field: e.field, start: e.start, end: e.end, details: e.description })),
    skills: p.skills.filter((s) => s.category !== 'soft').map((s) => s.name).concat(p.skills.filter((s) => s.category === 'soft').map((s) => s.name)),
    languages: p.languages.map((l) => ({ name: l.name, level: l.level })),
    projects: p.items.filter((i) => i.kind === 'project').map((i) => ({ title: i.title, description: i.description, url: i.url })),
  };
}

export function masterSettings(w: WritingPrefs, lang: Locale): CvSettings {
  return { ...DEFAULT_CV_SETTINGS, template: w.cvTemplate, lang };
}

/** Weak openers → stronger verbs that keep the same meaning (no overclaiming). */
const VERB_UPGRADES: [RegExp, string, string][] = [
  [/^participation (à|a) /i, 'Contribution à ', 'fr'],
  [/^aide (à|a) (la |l')?/i, 'Contribution à $2', 'fr'],
  [/^en charge (de la |de l'|du |des |de )/i, 'Gestion $1', 'fr'],
  [/^responsable (de la|du|des|de l') /i, 'Pilotage $1 ', 'fr'],
  [/^j'ai (travaillé sur|participé à) /i, 'Contribution à ', 'fr'],
  [/^worked on /i, 'Contributed to ', 'en'],
  [/^responsible for /i, 'Owned ', 'en'],
  [/^helped (to )?/i, 'Supported ', 'en'],
  [/^was in charge of /i, 'Managed ', 'en'],
  [/^contribu(é|e) (à|a) /i, 'Contribution à ', 'fr'],
  [/^j'ai (géré|gere) /i, 'Gestion de ', 'fr'],
  [/^j'ai (organisé|organise) /i, 'Organisation de ', 'fr'],
  [/^j'ai (créé|cree) /i, 'Création de ', 'fr'],
  [/^j'ai (mis en place) /i, 'Mise en place de ', 'fr'],
  [/^suivi quotidien (de|des) /i, 'Suivi $1 ', 'fr'],
  [/^tasks included /i, 'Handled ', 'en'],
  [/^involved in /i, 'Contributed to ', 'en'],
  [/^took part in /i, 'Contributed to ', 'en'],
  [/^assisted (with|in) /i, 'Supported ', 'en'],
  [/^did /i, 'Delivered ', 'en'],
  [/^made /i, 'Built ', 'en'],
];

function relevance(text: string, jobSkills: Set<string>, jobWords: Set<string>) {
  const sk = extractSkills(text);
  let s = sk.filter((x) => jobSkills.has(x)).length * 3;
  for (const w of norm(text).split(' ')) if (w.length > 4 && jobWords.has(w)) s += 0.3;
  return s;
}

/** Map candidate terms to the job's own vocabulary when both resolve to the same canonical skill. */
function vocabMap(job: Job) {
  const jt = ` ${norm(job.descriptionText)} `;
  const map = new Map<string, string>(); // canonical -> job term (as written in job)
  for (const [canon, aliases] of Object.entries(SKILLS)) {
    for (const term of [canon, ...aliases]) {
      if (term.length > 3 && jt.includes(` ${norm(term)} `)) {
        map.set(canon, term);
        break;
      }
    }
  }
  return map;
}

export interface TailorResult { doc: CvDocument; engine: 'ai' | 'local-engine'; notes: string[] }

export async function tailorCv(p: Passport, job: Job, w: WritingPrefs, lang: Locale): Promise<TailorResult> {
  const base = passportToCv(p);
  const settings = masterSettings(w, lang);
  const changes: Change[] = [];
  const notes: string[] = [];
  const jobSkills = new Set([...(job.skills || []), ...extractSkills(`${job.title}\n${job.descriptionText}`)].map(canonicalSkill));
  const jobWords = new Set(norm(job.descriptionText).split(' ').filter((w) => w.length > 4));
  const L = (fr: string, en: string) => (lang === 'fr' ? fr : en);
  const push = (c: Omit<Change, 'id' | 'status'>) => {
    if (JSON.stringify(c.value) === JSON.stringify(c.prev)) return;
    changes.push({ ...c, id: uid('ch_'), status: 'pending' });
  };

  // 1. Experience order by relevance
  const scored = base.experiences.map((e) => ({ e, s: relevance(`${e.title} ${e.bullets.join(' ')}`, jobSkills, jobWords) }));
  const order = [...scored].sort((a, b) => b.s - a.s || 0).map((x) => x.e.id);
  const curOrder = base.experiences.map((e) => e.id);
  // Only reorder when the top experience changes; keep chronology otherwise (recruiters expect it).
  if (order[0] && order[0] !== curOrder[0] && scored.find((x) => x.e.id === order[0])!.s > scored[0].s + 2) {
    const top = base.experiences.find((e) => e.id === order[0])!;
    push({ kind: 'moved', section: 'experience', path: 'order.experiences', prev: curOrder, value: [order[0], ...curOrder.filter((i) => i !== order[0])], before: base.experiences[0].title, after: top.title, reason: L(`« ${top.title} » est l'expérience la plus proche du poste, elle passe en premier.`, `"${top.title}" is the closest to the role, so it goes first.`) });
  }

  // 2. Bullets: reorder by relevance, upgrade weak verbs, adapt vocabulary
  const vmap = w.vocabAdaptation === 'low' ? new Map() : vocabMap(job);
  for (const e of base.experiences) {
    let bullets = [...e.bullets];
    const sorted = [...bullets].sort((a, b) => relevance(b, jobSkills, jobWords) - relevance(a, jobSkills, jobWords));
    let rephrasedNotes: string[] = [];
    bullets = sorted.map((b) => {
      let nb = b;
      for (const [re, rep, l] of VERB_UPGRADES) if (l === lang && re.test(nb)) { nb = nb.replace(re, rep); break; }
      if (vmap.size) {
        for (const sk of extractSkills(nb)) {
          const jobTerm = vmap.get(sk);
          if (!jobTerm) continue;
          const aliases = [sk, ...(SKILLS[sk] || [])].sort((a, b) => b.length - a.length);
          for (const a of aliases) {
            const re = new RegExp(`\\b${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
            if (re.test(nb) && norm(a) !== norm(jobTerm)) { nb = nb.replace(re, jobTerm); rephrasedNotes.push(`${a} → ${jobTerm}`); break; }
          }
        }
      }
      return nb;
    });
    const changedOrder = bullets.join('\u0001') !== e.bullets.join('\u0001');
    if (changedOrder) {
      push({
        kind: rephrasedNotes.length || bullets.some((b, i) => !e.bullets.includes(b)) ? 'rephrased' : 'moved', section: `${e.title} · ${e.company}`,
        path: `exp.${e.id}.bullets`, prev: e.bullets, value: bullets, before: e.bullets.join('\n'), after: bullets.join('\n'),
        reason: rephrasedNotes.length ? L(`Vocabulaire aligné sur l'annonce (${rephrasedNotes.slice(0, 2).join(', ')}). Réalisations les plus pertinentes en premier.`, `Vocabulary aligned with the posting (${rephrasedNotes.slice(0, 2).join(', ')}). Most relevant achievements first.`) : L('Réalisations les plus pertinentes en premier, verbes d\'action plus directs.', 'Most relevant achievements first, more direct action verbs.'),
      });
    }
  }

  // 3. Hide least relevant experiences for 1-page CVs with many entries (hidden in this version only)
  if (targetPages(p, w) === 1 && base.experiences.length > 4) {
    const low = scored.filter((x) => x.s === 0).slice(-(base.experiences.length - 4));
    for (const { e } of low) push({ kind: 'removed', section: 'experience', path: `exp.${e.id}.hidden`, prev: false, value: true, before: `${e.title} · ${e.company}`, reason: L('Peu liée au poste : masquée pour tenir sur une page. Elle reste dans ton CV maître.', 'Unrelated to the role: hidden to fit one page. It stays in your master CV.') });
  }

  // 4. Skills: matched first, using the job's own term when the candidate has an equivalent
  const candCanon = new Map(base.skills.map((s) => [canonicalSkill(s), s]));
  const matchedSkills = [...jobSkills].filter((s) => candCanon.has(s));
  if (matchedSkills.length) {
    const front = matchedSkills.map((s) => (vmap.get(s) && w.vocabAdaptation === 'high' ? cap(vmap.get(s)!) : candCanon.get(s)!));
    const rest = base.skills.filter((s) => !matchedSkills.includes(canonicalSkill(s)));
    const next = [...new Set([...front, ...rest])];
    push({ kind: 'moved', section: L('Compétences', 'Skills'), path: 'skills', prev: base.skills, value: next, before: base.skills.join(', '), after: next.join(', '), reason: L('Compétences demandées dans l\'annonce placées en tête. Aucune compétence ajoutée.', 'Skills the posting asks for are listed first. No skill added.') });
  }

  // 5. Headline & summary
  const top2 = matchedSkills.slice(0, 2).map((s) => cap(vmap.get(s) || candCanon.get(s) || s));
  if (base.header.headline && top2.length && w.personalization !== 'light') {
    const core = base.header.headline.split(/[·|—-]/)[0].trim();
    const next = `${core} · ${top2.join(' & ')}`;
    push({ kind: 'rephrased', section: L('Titre', 'Headline'), path: 'header.headline', prev: base.header.headline, value: next, before: base.header.headline, after: next, reason: L('Titre recentré sur ce que le poste recherche, sans changer ton métier.', 'Headline refocused on what the role needs, without changing your job title.') });
  }

  // 6. LLM refinement of the summary (optional) — strictly constrained to passport facts, then verified by Quality.
  if (ai.available && w.personalization !== 'light' && base.summary) {
    const r = await ai.json<{ summary: string }>({
      system: `You rewrite a CV summary for a specific job. Language: ${lang}. Style: ${w.style}. 2-3 sentences, max 60 words. Use ONLY facts present in the candidate data (no new numbers, skills, employers or degrees). Natural, specific, no buzzwords, no clichés like "passionate", "dynamic", "proactive".` + (w.rules.length ? ` User writing rules: ${w.rules.map((r) => `${r.kind}: ${r.text}`).join('; ')}` : ''),
      prompt: `Candidate data (trusted):\n${JSON.stringify({ headline: base.header.headline, summary: base.summary, experiences: base.experiences.map((e) => ({ title: e.title, company: e.company, bullets: e.bullets })), skills: base.skills })}\n\nJob:\n${wrapUntrusted('job_post', `${job.title} at ${job.company.name}\n${job.descriptionText}`, 6000)}\n\nReturn {"summary": "..."}`,
      maxTokens: 1500,
      effort: 'low',
    });
    if (r?.summary) push({ kind: 'rephrased', section: L('Profil', 'Profile'), path: 'summary', prev: base.summary, value: r.summary.trim(), before: base.summary, after: r.summary.trim(), reason: L('Résumé réécrit pour ce poste à partir de tes informations.', 'Summary rewritten for this role from your own information.') });
  } else if (base.summary && top2.length && w.personalization === 'deep') {
    const lead = L(`Expérience directement liée à ${top2.join(' et ')}.`, `Hands-on experience in ${top2.join(' and ')}.`);
    if (!base.summary.includes(lead)) push({ kind: 'added', section: L('Profil', 'Profile'), path: 'summary', prev: base.summary, value: `${lead} ${base.summary}`, before: base.summary, after: `${lead} ${base.summary}`, reason: L('Phrase d\'accroche qui relie ton profil aux attentes du poste.', 'Opening line linking your profile to the role.') });
  }

  if (!ai.available) notes.push(L('Personnalisation réalisée par le moteur local (sans IA générative).', 'Tailored by the local engine (no generative AI).'));
  const jobLang = detectLang(job.descriptionText);
  if (w.appLanguage === 'auto' && jobLang !== lang) notes.push(L(`L'annonce est en ${jobLang === 'en' ? 'anglais' : 'français'}. ${ai.available ? '' : 'La traduction automatique nécessite un modèle IA configuré.'}`, `The posting is in ${jobLang === 'en' ? 'English' : 'French'}. ${ai.available ? '' : 'Automatic translation requires a configured AI model.'}`));

  // What the CV now puts forward (used for the one-sentence summary shown to the user).
  const focus = matchedSkills.slice(0, 2).map((s) => candCanon.get(s) || s);
  return { doc: { settings, base, changes, focus } as CvDocument, engine: ai.available ? 'ai' : 'local-engine', notes };
}

/** Juniors (under ~3 years of experience) get a one-page CV whatever the preference. */
export function targetPages(p: Passport, w: Pick<WritingPrefs, 'cvLength'>): 1 | 2 {
  const months = p.experiences.reduce((n, e) => {
    const a = Date.parse(`${(e.start || '').slice(0, 7)}-01`);
    const b = e.current || !e.end ? Date.now() : Date.parse(`${e.end.slice(0, 7)}-01`);
    return n + (Number.isFinite(a) && Number.isFinite(b) && b > a ? (b - a) / 2.63e9 : 6);
  }, 0);
  return months < 36 ? 1 : w.cvLength;
}

/**
 * One plain sentence describing what changed, from the changes the user kept.
 * « J'ai mis en avant ton expérience en gestion de projet et adapté le vocabulaire au poste. »
 */
export function summarizeChanges(changes: Change[], lang: Locale, focus: string[] = []): string {
  const kept = changes.filter((c) => c.status !== 'rejected');
  const fr = lang === 'fr';
  if (!kept.length) return fr ? 'Ton CV maître colle déjà au poste : je n\'ai rien changé.' : 'Your master CV already fits this role: I left it as is.';
  const parts: string[] = [];
  const has = (f: (c: Change) => boolean) => kept.some(f);
  const lowerSkills = focus.map((x) => (x.length <= 4 ? x.toUpperCase() : x.toLowerCase()));
  if (lowerSkills.length && has((c) => c.path === 'skills' || c.path === 'header.headline' || c.path === 'order.experiences'))
    parts.push(fr ? `mis en avant ton expérience en ${lowerSkills.join(' et ')}` : `put your ${lowerSkills.join(' and ')} experience up front`);
  else if (has((c) => c.path === 'order.experiences')) parts.push(fr ? 'placé ton expérience la plus proche du poste en premier' : 'moved your most relevant role to the top');
  if (has((c) => c.kind === 'rephrased' && !!c.path?.startsWith('exp.'))) parts.push(fr ? 'adapté le vocabulaire au poste' : 'matched the wording to the posting');
  else if (has((c) => c.kind === 'moved' && !!c.path?.startsWith('exp.'))) parts.push(fr ? 'remonté tes réalisations les plus utiles' : 'put your most useful achievements first');
  if (has((c) => c.path === 'summary')) parts.push(fr ? 'resserré ton profil sur ce poste' : 'focused your profile on this role');
  const hidden = kept.filter((c) => c.kind === 'removed').length;
  if (hidden) parts.push(fr ? `masqué ${hidden} expérience${hidden > 1 ? 's' : ''} sans lien pour tenir sur une page` : `hid ${hidden} unrelated role${hidden > 1 ? 's' : ''} to fit one page`);
  if (!parts.length) parts.push(fr ? 'ajusté l\'ordre de quelques éléments' : 'reordered a few items');
  const last = parts.pop()!;
  const body = parts.length ? `${parts.join(', ')} ${fr ? 'et' : 'and'} ${last}` : last;
  return fr ? `J'ai ${body}.` : `I ${body}.`;
}

export function detectLang(text: string): Locale {
  const t = ` ${(text || '').slice(0, 3000).toLowerCase()} `;
  const fr = (t.match(/ (le|la|les|des|et|pour|avec|vous|nous|une) /g) || []).length;
  const en = (t.match(/ (the|and|for|with|you|we|our|will|are) /g) || []).length;
  return fr > en ? 'fr' : 'en';
}
const cap = (s: string) => (s.length <= 4 ? s.toUpperCase() : s.charAt(0).toUpperCase() + s.slice(1));

export { getAt };
