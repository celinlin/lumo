/**
 * Interview Agent. ensureInterview() is called whenever an application moves to the "interview" status
 * (manual tracker update, Smart Inbox confirmation). Idempotent; generates the prep pack once
 * (and regenerates on demand). Only verified facts are used: passport, job posting, company research, submission manifest.
 */
import { q, uid, json, now } from '../db';
import { getJob } from './jobs';
import { getPassport } from './passport';
import { extractSkills } from './ontology';
import { ai } from '../ai/provider';
import { wrapUntrusted } from '../security/untrusted';
import type { Locale } from '../../shared/types';

export interface InterviewPrep {
  company: { name: string; summary: string; facts: { text: string; source: string; url?: string }[] };
  role: { title: string; location: string; contract?: string | null; missions: string[]; skills: string[] };
  sent: { at: string | null; destination: string | null; cvVersionId: string | null; letterVersionId: string | null; answers: { question: string; answer: string }[]; declared: boolean } | null;
  news: { text: string; source: string; url?: string }[];
  questions: { id: string; kind: 'behavioral' | 'technical' | 'motivation'; question: string; star?: { s: string; t: string; a: string; r: string; from: string } | null; tip: string }[];
  ask: string[];
  strengths: string[];
  engine: 'ai' | 'local-engine';
  at: string;
}

const BEHAVIORAL: Record<Locale, string[]> = {
  fr: [
    'Parlez-moi d\'un projet dont vous êtes particulièrement fier·e.',
    'Racontez une situation où vous avez dû gérer un désaccord dans une équipe.',
    'Décrivez un moment où un projet ne s\'est pas passé comme prévu. Qu\'avez-vous fait ?',
    'Comment priorisez-vous quand tout semble urgent ?',
    'Donnez un exemple où vous avez convaincu quelqu\'un sans autorité hiérarchique.',
  ],
  en: [
    'Tell me about a project you are particularly proud of.',
    'Describe a time you had to handle a disagreement within a team.',
    'Tell me about a time a project did not go as planned. What did you do?',
    'How do you prioritise when everything feels urgent?',
    'Give an example of convincing someone without formal authority.',
  ],
};
const MOTIVATION: Record<Locale, string[]> = {
  fr: ['Pourquoi souhaitez-vous rejoindre {company} ?', 'Qu\'est-ce qui vous attire dans ce poste de {title} ?', 'Où vous voyez-vous dans deux ou trois ans ?'],
  en: ['Why do you want to join {company}?', 'What draws you to this {title} role?', 'Where do you see yourself in two or three years?'],
};
const TECH: Record<Locale, (s: string) => string> = {
  fr: (s) => `Racontez une situation où vous avez dû vous appuyer sur ${s}. Qu'avez-vous fait, et quel a été le résultat ?`,
  en: (s) => `Tell me about a time you had to rely on ${s}. What did you do, and what was the result?`,
};
const ASK: Record<Locale, string[]> = {
  fr: [
    'À quoi ressemblerait une réussite sur ce poste dans six mois ?',
    'Quels sont les principaux défis de l\'équipe en ce moment ?',
    'Comment l\'équipe prend-elle ses décisions de priorisation ?',
    'Quelles sont les prochaines étapes du processus de recrutement ?',
  ],
  en: [
    'What would success look like in this role after six months?',
    'What are the team\'s main challenges right now?',
    'How does the team make prioritisation decisions?',
    'What are the next steps in the hiring process?',
  ],
};

function starFrom(achievement: string, exp: { title: string; company: string }, loc: Locale) {
  const hasNumber = /\d/.test(achievement);
  return loc === 'fr'
    ? { s: `Chez ${exp.company}, en tant que ${exp.title.toLowerCase()}.`, t: 'Quel était l\'enjeu ou l\'objectif ? (à préciser avec tes mots)', a: achievement, r: hasNumber ? 'Reprends le résultat chiffré ci-dessus et ce qu\'il a changé.' : 'Quel a été le résultat concret ? Ajoute-le à ton Career Passport s\'il est mesurable.', from: `${exp.title} · ${exp.company}` }
    : { s: `At ${exp.company}, as ${exp.title}.`, t: 'What was the goal or stake? (in your own words)', a: achievement, r: hasNumber ? 'Restate the figure above and what it changed.' : 'What was the concrete result? Add it to your Career Passport if measurable.', from: `${exp.title} · ${exp.company}` };
}

export async function generatePrep(applicationId: string, loc: Locale): Promise<InterviewPrep> {
  const app = q.get<any>('SELECT * FROM applications WHERE id=?', [applicationId]);
  if (!app) throw new Error('not_found');
  const job = getJob(app.job_id)!;
  const p = getPassport(app.user_id);
  const research = json<any>(app.research, null) || json<any>(q.get<any>('SELECT research FROM companies WHERE id=?', [job.company.id])?.research, null);
  const sub = q.get<any>('SELECT * FROM submissions WHERE application_id=?', [applicationId]);
  const manifest = json<any>(sub?.payload_manifest, null);
  const letterDoc = q.get<any>("SELECT current_version_id v FROM documents WHERE application_id=? AND kind IN ('letter_sent')", [applicationId]);
  const cvSent = q.get<any>("SELECT current_version_id v FROM documents WHERE application_id=? AND kind='cv_sent'", [applicationId]);
  const answersRows = q.all<any>('SELECT question, answer FROM application_answers WHERE application_id=? AND answer IS NOT NULL', [applicationId]);

  const skills = [...new Set([...(job.skills || []), ...extractSkills(job.descriptionText)])].slice(0, 6);
  const missions: string[] = research?.missions?.length ? research.missions : job.descriptionText.split('\n').filter((l) => /^•/.test(l.trim())).map((l) => l.replace(/^•\s*/, '')).slice(0, 5);

  // Rank achievements by overlap with job skills
  const ach = p.experiences.flatMap((e) => e.achievements.map((a) => ({ a, e, s: extractSkills(a).filter((x) => skills.includes(x)).length + (/\d/.test(a) ? 0.5 : 0) }))).sort((x, y) => y.s - x.s);
  const fill = (s: string) => s.replace('{company}', job.company.name.replace(/\s*\(d[ée]mo\)/i, '')).replace('{title}', job.title);

  const questions: InterviewPrep['questions'] = [];
  MOTIVATION[loc].forEach((qq, i) => questions.push({ id: `m${i}`, kind: 'motivation', question: fill(qq), star: null, tip: loc === 'fr' ? 'Appuie-toi sur un fait précis sur l\'entreprise et sur une mission du poste.' : 'Anchor your answer in one specific company fact and one mission of the role.' }));
  BEHAVIORAL[loc].forEach((qq, i) => {
    const a = ach[i];
    questions.push({ id: `b${i}`, kind: 'behavioral', question: qq, star: a ? starFrom(a.a, a.e, loc) : null, tip: loc === 'fr' ? 'Méthode STAR : Situation, Tâche, Action, Résultat. 90 secondes maximum.' : 'STAR method: Situation, Task, Action, Result. 90 seconds max.' });
  });
  skills.slice(0, 4).forEach((s, i) => {
    const a = ach.find((x) => extractSkills(x.a).includes(s));
    questions.push({ id: `t${i}`, kind: 'technical', question: TECH[loc](s), star: a ? starFrom(a.a, a.e, loc) : null, tip: a ? (loc === 'fr' ? 'Tu as une réalisation documentée sur ce sujet : utilise-la.' : 'You have a documented achievement on this: use it.') : loc === 'fr' ? 'Ton profil ne documente pas encore cette compétence : sois honnête et parle de ce que tu sais faire d\'approchant.' : 'Your profile doesn\'t document this skill yet: be honest and talk about related experience.' });
  });

  let engine: InterviewPrep['engine'] = 'local-engine';
  if (ai.available) {
    const r = await ai.json<{ questions: { kind: 'behavioral' | 'technical' | 'motivation'; question: string }[] }>({
      system: `You prepare a candidate for a job interview. Language: ${loc}. Propose 4 additional likely questions specific to this role. Only base them on the posting.`,
      prompt: `${wrapUntrusted('job_post', `${job.title} — ${job.company.name}\n${job.descriptionText}`, 6000)}\nReturn {"questions":[{"kind":"technical|behavioral|motivation","question":"..."}]}`,
      maxTokens: 1200,
      effort: 'low',
    });
    if (r?.questions?.length) {
      engine = 'ai';
      r.questions.slice(0, 4).forEach((qq, i) => questions.push({ id: `x${i}`, kind: qq.kind || 'technical', question: qq.question, star: null, tip: loc === 'fr' ? 'Question suggérée par l\'IA à partir de l\'annonce.' : 'AI-suggested question based on the posting.' }));
    }
  }

  const strengths: string[] = [];
  const match = json<any>(q.get<any>('SELECT data FROM match_results WHERE user_id=? AND job_id=?', [app.user_id, app.job_id])?.data, null);
  if (match?.strengths) strengths.push(...match.strengths);
  ach.slice(0, 2).forEach((a) => a.s > 0 && strengths.push(a.a));

  return {
    company: { name: job.company.name, summary: research?.summary || job.company.description || '', facts: ((research?.facts || []) as any[]).filter((f, i, a) => a.findIndex((x) => x.text === f.text) === i && f.text !== research?.summary) },
    role: { title: job.title, location: job.location, contract: job.contract, missions, skills },
    sent: sub || app.status === 'sent_declared' || answersRows.length
      ? { at: app.submitted_at || sub?.created_at || null, destination: sub?.destination || job.applyUrl, cvVersionId: cvSent?.v || null, letterVersionId: letterDoc?.v || manifest?.letter?.versionId || null, answers: (manifest?.answers || answersRows).map((a: any) => ({ question: a.question, answer: a.answer })), declared: !sub }
      : null,
    news: (research?.facts || []).filter((f: any) => f.url),
    questions,
    ask: ASK[loc],
    strengths: [...new Set(strengths)].slice(0, 5),
    engine,
    at: now(),
  };
}

export function ensureInterview(applicationId: string, data: { scheduledAt?: string | null; kind?: string | null; location?: string | null } = {}): string {
  const ex = q.get<any>('SELECT id FROM interviews WHERE application_id=?', [applicationId]);
  if (ex) {
    if (data.scheduledAt || data.kind || data.location)
      q.run('UPDATE interviews SET scheduled_at=COALESCE(?,scheduled_at), kind=COALESCE(?,kind), location=COALESCE(?,location) WHERE id=?', [data.scheduledAt ?? null, data.kind ?? null, data.location ?? null, ex.id]);
    return ex.id;
  }
  const app = q.get<any>('SELECT user_id FROM applications WHERE id=?', [applicationId]);
  if (!app) throw new Error('not_found');
  const id = uid('iv_');
  q.run('INSERT INTO interviews (id,user_id,application_id,scheduled_at,kind,location) VALUES (?,?,?,?,?,?)', [id, app.user_id, applicationId, data.scheduledAt ?? null, data.kind ?? null, data.location ?? null]);
  q.run("INSERT OR IGNORE INTO badges (user_id,badge) VALUES (?, 'first_interview')", [app.user_id]);
  const loc: Locale = (q.get<any>('SELECT locale FROM users WHERE id=?', [app.user_id])?.locale || 'fr') === 'en' ? 'en' : 'fr';
  // Prep generation is async (may call the LLM); stored when ready.
  generatePrep(applicationId, loc)
    .then((prep) => q.run('UPDATE interviews SET prep=? WHERE id=?', [prep, id]))
    .catch((e) => console.warn('[interview] prep failed', e?.message));
  return id;
}

/* ───────── Mock interview feedback (deterministic rubric + optional LLM) ───────── */

const FILLERS = ['euh', 'du coup', 'en fait', 'genre', 'voilà', 'um', 'uh', 'like', 'you know', 'basically', 'actually'];

export async function practiceFeedback(question: string, answer: string, passportText: string, loc: Locale) {
  const words = answer.trim().split(/\s+/).filter(Boolean);
  const lower = ` ${answer.toLowerCase()} `;
  const L = (fr: string, en: string) => (loc === 'fr' ? fr : en);
  const checks: { key: string; label: string; ok: boolean; tip: string }[] = [];
  const hasSituation = /(chez|quand|lors|en \d{4}|at |when |while |during )/i.test(answer);
  const hasAction = /(j'ai|je |nous avons|i |we )/i.test(answer);
  const hasResult = /(résultat|ce qui a|permis|abouti|result|led to|which|so that|increase|reduc|augment|baiss)/i.test(answer);
  checks.push({ key: 'star', label: L('Structure STAR', 'STAR structure'), ok: hasSituation && hasAction && hasResult, tip: L('Pose le contexte, dis ce que TU as fait, termine par le résultat.', 'Set the context, say what YOU did, end with the result.') });
  checks.push({ key: 'length', label: L('Longueur adaptée', 'Right length'), ok: words.length >= 60 && words.length <= 260, tip: words.length < 60 ? L('Un peu court : développe l\'action et le résultat.', 'A bit short: expand on action and result.') : L('Un peu long : vise 90 secondes à l\'oral (~200 mots).', 'A bit long: aim for 90 seconds spoken (~200 words).') });
  const nums = answer.match(/\d+(?:[.,]\d+)?\s?%?/g) || [];
  const verified = nums.filter((n) => passportText.includes(n.replace(/\s/g, '')));
  checks.push({ key: 'result', label: L('Résultat concret', 'Concrete result'), ok: nums.length > 0, tip: nums.length && verified.length < nums.length ? L('Vérifie que les chiffres cités sont exacts : certains ne figurent pas dans ton profil.', 'Check your figures: some aren\'t in your profile.') : L('Un chiffre ou un fait précis rend la réponse mémorable.', 'A figure or precise fact makes the answer memorable.') });
  const fillers = FILLERS.filter((f) => lower.includes(` ${f} `));
  checks.push({ key: 'fillers', label: L('Peu de mots de remplissage', 'Few filler words'), ok: fillers.length === 0, tip: fillers.length ? L(`À limiter : ${fillers.join(', ')}`, `Reduce: ${fillers.join(', ')}`) : L('Langage net.', 'Clean language.') });
  checks.push({ key: 'first_person', label: L('Tu parles de ton rôle', 'You speak about your role'), ok: hasAction, tip: L('Utilise « j\'ai » plutôt que « on » pour montrer ta contribution.', 'Use "I" rather than "we" to show your contribution.') });
  let coach: string | null = null;
  let engine: 'ai' | 'local-engine' = 'local-engine';
  if (ai.available) {
    coach = await ai.text({ system: `You are a kind, precise interview coach. Language: ${loc}. 3 short bullet points: what works, what to improve, one rewritten opening sentence. Never invent facts about the candidate.`, prompt: `Question: ${question}\nAnswer: ${answer.slice(0, 3000)}`, maxTokens: 600, effort: 'low' });
    if (coach) engine = 'ai';
  }
  const score = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  return { score, checks, coach, engine, at: now() };
}
