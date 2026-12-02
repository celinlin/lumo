/**
 * Profile Consistency Engine — compares the Career Passport with the latest imported CV and LinkedIn data.
 * Deterministic. Suggestions are applied only on user request. LinkedIn is read-only for us:
 * updates there are returned as copyable text, never "synced".
 */
import crypto from 'node:crypto';
import { q, json } from '../db';
import type { Passport, Experience, Locale } from '../../shared/types';
import { getPassport, savePassportSections } from './passport';
import { canonicalSkill, norm, displayTerm } from './ontology';
import type { CvDraft } from './cvParse';

export type IssueKind = 'date_mismatch' | 'missing_experience' | 'title_mismatch' | 'undocumented_skill' | 'stale_current' | 'missing_in_source';
export interface ConsistencyIssue {
  id: string;
  kind: IssueKind;
  source: 'cv' | 'linkedin';
  sourceLabel: string;
  title: string;
  before: string;
  after: string;
  target: 'passport' | 'linkedin' | 'cv';
  applicable: boolean;      // can be applied to the passport automatically
  copyText?: string;        // for targets we can't write to (LinkedIn / external CV)
  data?: any;
}

export function latestImport(userId: string, kind: 'cv_master_file' | 'linkedin_import'): { draft: CvDraft; at: string } | null {
  const r = q.get<any>(
    `SELECT v.content, v.created_at FROM documents d JOIN document_versions v ON v.document_id=d.id WHERE d.user_id=? AND d.kind=? AND v.content IS NOT NULL ORDER BY v.created_at DESC LIMIT 1`,
    [userId, kind],
  );
  const content = json<any>(r?.content, null);
  if (!content) return null;
  return { draft: content.draft || content, at: r.created_at };
}

const key = (e: { company?: string }) => norm(e.company || '').replace(/\b(sas|sa|group|groupe|inc|ltd)\b/g, '').trim();
const ym = (d?: string) => (d || '').slice(0, 7);
const hid = (...p: string[]) => crypto.createHash('sha1').update(p.join('|')).digest('hex').slice(0, 12);
const fmtRange = (e: Partial<Experience>, loc: Locale) => `${e.start || '?'} → ${e.current ? (loc === 'fr' ? "aujourd'hui" : 'present') : e.end || '?'}`;

export function findIssues(userId: string, loc: Locale): ConsistencyIssue[] {
  const p = getPassport(userId);
  const issues: ConsistencyIssue[] = [];
  const L = (fr: string, en: string) => (loc === 'fr' ? fr : en);
  const sources: { s: 'cv' | 'linkedin'; d: CvDraft }[] = [];
  const cv = latestImport(userId, 'cv_master_file');
  const li = latestImport(userId, 'linkedin_import');
  if (cv) sources.push({ s: 'cv', d: cv.draft });
  if (li) sources.push({ s: 'linkedin', d: li.draft });

  for (const { s, d } of sources) {
    const label = s === 'cv' ? L('CV importé', 'Imported CV') : L('Données LinkedIn', 'LinkedIn data');
    for (const se of d.experiences || []) {
      if (!se.company) continue;
      const pe = p.experiences.find((e) => key(e) === key(se) || (key(e) && key(se) && (key(e).includes(key(se)) || key(se).includes(key(e)))));
      if (!pe) {
        issues.push({ id: hid('miss', s, key(se), se.title), kind: 'missing_experience', source: s, sourceLabel: label, target: 'passport', applicable: true,
          title: L(`Expérience absente de ton Passport : ${se.title} · ${se.company}`, `Experience missing from your Passport: ${se.title} · ${se.company}`),
          before: '—', after: `${se.title} · ${se.company} (${fmtRange(se, loc)})`, data: { experience: se } });
        continue;
      }
      if ((ym(se.start) && ym(pe.start) && ym(se.start).slice(0, 4) !== ym(pe.start).slice(0, 4)) || (!se.current && ym(se.end) && ym(pe.end) && ym(se.end).slice(0, 4) !== ym(pe.end).slice(0, 4)) || (!!se.current !== !!pe.current && (se.end || pe.end)))
        issues.push({ id: hid('date', s, pe.id, se.start || '', se.end || ''), kind: 'date_mismatch', source: s, sourceLabel: label, target: 'passport', applicable: true,
          title: L(`Dates différentes pour ${pe.company}`, `Different dates for ${pe.company}`), before: fmtRange(pe, loc), after: fmtRange(se, loc),
          data: { experienceId: pe.id, start: se.start, end: se.end, current: se.current },
          copyText: s === 'linkedin' ? undefined : undefined });
      if (se.title && norm(se.title) !== norm(pe.title))
        issues.push({ id: hid('title', s, pe.id, se.title), kind: 'title_mismatch', source: s, sourceLabel: label, target: 'passport', applicable: true,
          title: L(`Intitulé différent chez ${pe.company}`, `Different title at ${pe.company}`), before: pe.title, after: se.title, data: { experienceId: pe.id, title: se.title } });
    }
    // Passport experiences absent from the source → suggest updating the source (reciprocity)
    for (const pe of p.experiences) {
      if (!(d.experiences || []).some((se) => key(se) === key(pe) || (key(se) && key(pe) && (key(pe).includes(key(se)) || key(se).includes(key(pe)))))) {
        const text = `${pe.title} — ${pe.company}${pe.location ? `, ${pe.location}` : ''}\n${fmtRange(pe, loc)}\n${pe.achievements.map((a) => `• ${a}`).join('\n')}`;
        issues.push({ id: hid('src', s, pe.id), kind: 'missing_in_source', source: s, sourceLabel: label, target: s === 'linkedin' ? 'linkedin' : 'cv', applicable: false,
          title: s === 'linkedin' ? L(`À ajouter sur LinkedIn : ${pe.title} · ${pe.company}`, `Add to LinkedIn: ${pe.title} · ${pe.company}`) : L(`Absente de ton ancien CV : ${pe.title} · ${pe.company}`, `Missing from your old CV: ${pe.title} · ${pe.company}`),
          before: '—', after: `${pe.title} · ${pe.company}`, copyText: text });
      }
    }
    // Skills documented in source but not in passport
    const have = new Set(p.skills.map((x) => canonicalSkill(x.name)));
    const missingSkills = (d.skills || []).map((x) => x.name).filter((n) => n && !have.has(canonicalSkill(n)));
    if (missingSkills.length)
      issues.push({ id: hid('skills', s, missingSkills.join(',')), kind: 'undocumented_skill', source: s, sourceLabel: label, target: 'passport', applicable: true,
        title: L(`${missingSkills.length} compétence(s) présente(s) dans ${s === 'cv' ? 'ton CV' : 'LinkedIn'} mais pas dans ton Passport`, `${missingSkills.length} skill(s) in your ${s === 'cv' ? 'CV' : 'LinkedIn'} but not in your Passport`),
        before: '—', after: missingSkills.slice(0, 12).join(', '), data: { skills: missingSkills.slice(0, 20) } });
  }

  // Stale info: more than one "current" role, or a current role older than a newer ended one
  const currents = p.experiences.filter((e) => e.current);
  const latestEnded = p.experiences.filter((e) => !e.current && e.end).sort((a, b) => (b.end || '').localeCompare(a.end || ''))[0];
  for (const c of currents) {
    if (latestEnded && c.start && latestEnded.start && latestEnded.start > c.start && currents.length > 1)
      issues.push({ id: hid('stale', c.id), kind: 'stale_current', source: 'cv', sourceLabel: L('Ton Passport', 'Your Passport'), target: 'passport', applicable: false,
        title: L(`« ${c.title} » est toujours marqué comme poste actuel`, `"${c.title}" is still marked as your current role`), before: fmtRange(c, loc), after: L('Ajoute une date de fin si ce poste est terminé', 'Add an end date if this role has ended'), data: { experienceId: c.id } });
  }
  // Skills used in experiences but not listed
  const listed = new Set(p.skills.map((x) => canonicalSkill(x.name)));
  // Experience skills are stored as canonical keys; show them in the user's own words (from their experiences).
  const expText = p.experiences.map((e) => [e.title, e.description || '', ...e.achievements].join('\n')).join('\n');
  const rawOf = new Map<string, string>();
  for (const raw of p.experiences.flatMap((e) => e.skills)) if (!rawOf.has(canonicalSkill(raw))) rawOf.set(canonicalSkill(raw), raw);
  const used = [...rawOf.keys()]
    .filter((x) => x && !listed.has(x))
    .map((x) => {
      const inText = displayTerm(x, expText);
      return inText !== x ? inText : rawOf.get(x)!;
    })
    .filter((label) => norm(expText).includes(norm(label)) || !/\s/.test(label));
  if (used.length)
    issues.push({ id: hid('used', used.join(',')), kind: 'undocumented_skill', source: 'cv', sourceLabel: L('Tes expériences', 'Your experiences'), target: 'passport', applicable: true,
      title: L('Compétences utilisées dans tes expériences mais absentes de ta liste', 'Skills used in your experiences but missing from your list'), before: '—', after: used.slice(0, 10).join(', '), data: { skills: used.slice(0, 10) } });
  // de-dup ids
  const seen = new Set<string>();
  return issues.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)));
}

export function applyIssue(userId: string, issue: ConsistencyIssue) {
  const p: Passport = getPassport(userId);
  if (issue.kind === 'missing_experience') {
    const e = issue.data.experience as Experience;
    savePassportSections(userId, { experiences: [...p.experiences, { ...e, id: '' }] });
  } else if (issue.kind === 'date_mismatch' || issue.kind === 'title_mismatch') {
    const ex = p.experiences.map((e) =>
      e.id !== issue.data.experienceId ? e : issue.kind === 'title_mismatch' ? { ...e, title: issue.data.title } : { ...e, start: issue.data.start || e.start, end: issue.data.current ? '' : issue.data.end || e.end, current: !!issue.data.current },
    );
    savePassportSections(userId, { experiences: ex });
  } else if (issue.kind === 'undocumented_skill') {
    const add = (issue.data.skills as string[]).map((n) => ({ id: '', name: n.charAt(0).toUpperCase() + n.slice(1), category: 'hard' as const }));
    savePassportSections(userId, { skills: [...p.skills, ...add] });
  } else throw new Error('not_applicable');
}
