/**
 * Structured CV document + change-set model shared by server (tailoring) and client (Resume Studio).
 * A tailored CV = base (snapshot of the master) + a list of reviewable changes.
 * Rejecting a change restores its `before` value. The master is never overwritten.
 */
import type { Change } from './types';

export interface CvExperience { id: string; title: string; company: string; location?: string; start?: string; end?: string; current?: boolean; bullets: string[]; hidden?: boolean }
export interface CvEducation { id: string; school: string; degree?: string; field?: string; start?: string; end?: string; details?: string }
export interface CvSettings {
  template: 'editorial' | 'classic' | 'compact';
  font: 'inter' | 'manrope' | 'serif';
  fontSize: number;        // pt, 9–12
  margins: number;         // mm, 10–25
  accent: string;          // hex
  lang: 'fr' | 'en';
  order: CvSectionKey[];
  hiddenSections: CvSectionKey[];
}
export type CvSectionKey = 'summary' | 'experience' | 'education' | 'skills' | 'languages' | 'projects';
export interface CvContent {
  header: { name: string; headline: string; email: string; phone: string; city: string; links: { label: string; url: string }[] };
  summary: string;
  experiences: CvExperience[];
  education: CvEducation[];
  skills: string[];
  languages: { name: string; level: string }[];
  projects: { title: string; description?: string; url?: string }[];
}
export interface CvDocument { settings: CvSettings; base: CvContent; changes: Change[] }

export const DEFAULT_CV_SETTINGS: CvSettings = {
  template: 'editorial', font: 'inter', fontSize: 10, margins: 16, accent: '#683D46', lang: 'fr',
  order: ['summary', 'experience', 'education', 'skills', 'languages', 'projects'], hiddenSections: [],
};

/** Change paths: "header.headline" | "summary" | "skills" | "order.experiences" | "exp.<id>.bullets" | "exp.<id>.hidden" | "exp.<id>.title" */
export function getAt(c: CvContent, path: string): any {
  if (path === 'header.headline') return c.header.headline;
  if (path === 'summary') return c.summary;
  if (path === 'skills') return c.skills;
  if (path === 'order.experiences') return c.experiences.map((e) => e.id);
  const m = path.match(/^exp\.([^.]+)\.(bullets|hidden|title)$/);
  if (m) {
    const e = c.experiences.find((x) => x.id === m[1]);
    return e ? (e as any)[m[2]] : undefined;
  }
  return undefined;
}

export function setAt(c: CvContent, path: string, value: any) {
  if (value === undefined) return;
  if (path === 'header.headline') c.header.headline = value;
  else if (path === 'summary') c.summary = value;
  else if (path === 'skills') c.skills = value;
  else if (path === 'order.experiences') {
    const byId = new Map(c.experiences.map((e) => [e.id, e]));
    const ordered = (value as string[]).map((id) => byId.get(id)).filter(Boolean) as CvExperience[];
    const rest = c.experiences.filter((e) => !(value as string[]).includes(e.id));
    c.experiences = [...ordered, ...rest];
  } else {
    const m = path.match(/^exp\.([^.]+)\.(bullets|hidden|title)$/);
    if (m) {
      const e = c.experiences.find((x) => x.id === m[1]);
      if (e) (e as any)[m[2]] = value;
    }
  }
}

export function resolveCv(doc: CvDocument): CvContent {
  const c: CvContent = JSON.parse(JSON.stringify(doc.base));
  for (const ch of doc.changes || []) {
    if (ch.status === 'rejected') continue;
    const anyCh = ch as Change & { path?: string; value?: any };
    if (anyCh.path) setAt(c, anyCh.path, anyCh.value);
  }
  return c;
}

/** Plain text exactly as an ATS parser would read it (what we show in "ATS preview"). */
export function cvToText(c: CvContent, s: CvSettings, labels = s.lang === 'fr' ? FR_LABELS : EN_LABELS): string {
  const out: string[] = [];
  out.push(c.header.name, c.header.headline, [c.header.email, c.header.phone, c.header.city].filter(Boolean).join(' | '));
  if (c.header.links.length) out.push(c.header.links.map((l) => l.url).join(' | '));
  for (const k of s.order) {
    if (s.hiddenSections.includes(k)) continue;
    if (k === 'summary' && c.summary) out.push('', labels.summary.toUpperCase(), c.summary);
    if (k === 'experience') {
      const ex = c.experiences.filter((e) => !e.hidden);
      if (ex.length) out.push('', labels.experience.toUpperCase());
      for (const e of ex) {
        out.push(`${e.title} — ${e.company}${e.location ? `, ${e.location}` : ''}`, `${fmtDate(e.start)} – ${e.current ? labels.present : fmtDate(e.end)}`);
        e.bullets.forEach((b) => out.push(`• ${b}`));
      }
    }
    if (k === 'education' && c.education.length) {
      out.push('', labels.education.toUpperCase());
      c.education.forEach((e) => out.push(`${[e.degree, e.field].filter(Boolean).join(', ')} — ${e.school}`, `${fmtDate(e.start)} – ${fmtDate(e.end)}`));
    }
    if (k === 'skills' && c.skills.length) out.push('', labels.skills.toUpperCase(), c.skills.join(', '));
    if (k === 'languages' && c.languages.length) out.push('', labels.languages.toUpperCase(), c.languages.map((l) => `${l.name}${l.level ? ` (${l.level})` : ''}`).join(', '));
    if (k === 'projects' && c.projects.length) {
      out.push('', labels.projects.toUpperCase());
      c.projects.forEach((p) => out.push(`${p.title}${p.description ? ` — ${p.description}` : ''}`));
    }
  }
  return out.filter((x) => x !== undefined && x !== null).join('\n');
}

export const FR_LABELS = { summary: 'Profil', experience: 'Expérience', education: 'Formation', skills: 'Compétences', languages: 'Langues', projects: 'Projets', present: 'aujourd\'hui' };
export const EN_LABELS = { summary: 'Profile', experience: 'Experience', education: 'Education', skills: 'Skills', languages: 'Languages', projects: 'Projects', present: 'present' };

export function fmtDate(d?: string) {
  if (!d) return '';
  const m = d.match(/^(\d{4})-(\d{2})/);
  return m ? `${m[2]}/${m[1]}` : d;
}

/** Rough page estimation (A4) used for the overflow indicator; the client also measures real layout. */
export function estimateLines(c: CvContent, s: CvSettings) {
  const text = cvToText(c, s);
  const charsPerLine = Math.round(95 * (10 / s.fontSize) * ((210 - 2 * s.margins) / 178));
  return text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / charsPerLine)), 0);
}
