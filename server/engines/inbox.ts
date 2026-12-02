/**
 * Smart Inbox engine. Emails are UNTRUSTED data: classified deterministically first, optionally summarised by an LLM
 * inside <untrusted_email> tags. Nothing in an email can trigger an action: every suggestion needs user confirmation.
 */
import { q } from '../db';
import { scrubUntrusted, wrapUntrusted, stripHtml } from '../security/untrusted';
import { ai } from '../ai/provider';
import { norm } from './ontology';
import type { Locale } from '../../shared/types';
import type { AppStatus } from '../../shared/status';

export type EmailClass = 'confirmation' | 'rejection' | 'interview' | 'assessment' | 'offer' | 'info_request' | 'other';

const RULES: { cls: EmailClass; re: RegExp }[] = [
  { cls: 'offer', re: /(promesse d'embauche|proposition d'embauche|offre d'emploi (ferme|officielle)|heureux de vous proposer le poste|pleased to offer you|job offer|offer letter)/i },
  { cls: 'rejection', re: /(ne pas donner suite|pas retenu|pas été retenue?|ne correspond(ent)? pas|autres? candidat|regret(tons)? de vous informer|malheureusement|unfortunately|not (to )?move forward|other candidates|not been selected|decided not to)/i },
  { cls: 'interview', re: /(entretien|rencontrer|échange (téléphonique|visio)|disponibilités pour (un|une)|interview|schedule a (call|chat|meeting)|meet with|phone screen)/i },
  { cls: 'assessment', re: /(test technique|étude de cas|cas pratique|exercice|assessment|take[- ]home|coding challenge|case study|hackerrank|codingame|test en ligne)/i },
  { cls: 'info_request', re: /(pourriez-vous (nous )?(transmettre|envoyer|préciser)|merci de (nous )?(transmettre|compléter)|could you (please )?(send|provide|share)|we need (some )?additional)/i },
  { cls: 'confirmation', re: /(bien reçu|bonne réception|accusé de réception|candidature a été (reçue|enregistrée|transmise)|thank you for (applying|your application)|application (has been )?received|we have received your application)/i },
];

const SUGGEST: Record<EmailClass, AppStatus | null> = {
  confirmation: 'awaiting_response', rejection: 'rejected', interview: 'interview', assessment: 'assessment', offer: 'offer', info_request: null, other: null,
};

export function parseEmail(raw: string) {
  const text = raw.replace(/\r/g, '');
  const head = text.split(/\n\s*\n/)[0];
  const hdr = (k: string) => head.match(new RegExp(`^(?:${k})\\s*:\\s*(.+)$`, 'im'))?.[1]?.trim() || null;
  const from = hdr('From|De|Expéditeur');
  const subject = hdr('Subject|Objet|Sujet');
  const date = hdr('Date|Envoyé');
  const hasHeaders = !!(from || subject);
  let body = hasHeaders ? text.slice(head.length).trim() : text.trim();
  if (/<\w+[^>]*>/.test(body)) body = stripHtml(body);
  return { from, subject, date, body };
}

const MONTHS: Record<string, number> = {
  janvier: 0, janv: 0, jan: 0, january: 0, fevrier: 1, fev: 1, feb: 1, february: 1, mars: 2, mar: 2, march: 2, avril: 3, avr: 3, apr: 3, april: 3, mai: 4, may: 4,
  juin: 5, jun: 5, june: 5, juillet: 6, juil: 6, jul: 6, july: 6, aout: 7, aug: 7, august: 7, septembre: 8, sept: 8, sep: 8, september: 8, octobre: 9, oct: 9, october: 9,
  novembre: 10, nov: 10, november: 10, decembre: 11, dec: 11, december: 11,
};

/** Extract the first date/time mentioned (FR/EN). Returns ISO (local time assumed Europe/Paris-ish, no TZ shift) or null. */
export function extractDate(text: string, ref = new Date()): { iso: string; text: string; textEn: string } | null {
  const t = norm(text).replace(/\b1er\b/g, '1');
  const m = t.match(/(\d{1,2})\s+(janvier|janv|fevrier|fev|mars|avril|avr|mai|juin|juillet|juil|aout|septembre|sept|octobre|oct|novembre|nov|decembre|dec|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep)\w*(?:\s+(\d{4}))?(?:\D{1,12}?(\d{1,2})\s*(?:h|:)\s*(\d{2})?\s*(am|pm)?)?/)
    || null;
  const m2 = !m ? t.match(/(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\w*\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?(?:\D{1,12}?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?/) : null;
  const m3 = !m && !m2 ? t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\D{1,8}?(\d{1,2})\s*(?:h|:)\s*(\d{2})?)?/) : null;
  let day: number, month: number, year: number | undefined, hour: number | undefined, min = 0, ampm: string | undefined;
  if (m) { day = +m[1]; month = MONTHS[m[2]]; year = m[3] ? +m[3] : undefined; hour = m[4] ? +m[4] : undefined; min = m[5] ? +m[5] : 0; ampm = m[6]; }
  else if (m2) { month = MONTHS[m2[1]]; day = +m2[2]; year = m2[3] ? +m2[3] : undefined; hour = m2[4] ? +m2[4] : undefined; min = m2[5] ? +m2[5] : 0; ampm = m2[6]; }
  else if (m3) { day = +m3[1]; month = +m3[2] - 1; year = m3[3] ? +(m3[3].length === 2 ? `20${m3[3]}` : m3[3]) : undefined; hour = m3[4] ? +m3[4] : undefined; min = m3[5] ? +m3[5] : 0; }
  else return null;
  if (month === undefined || isNaN(day) || day > 31 || month > 11) return null;
  if (hour !== undefined && ampm === 'pm' && hour < 12) hour += 12;
  if (hour !== undefined && ampm === 'am' && hour === 12) hour = 0;
  let y = year ?? ref.getFullYear();
  let d = new Date(y, month, day, hour ?? 9, min);
  if (!year && d.getTime() < ref.getTime() - 7 * 864e5) d = new Date(++y, month, day, hour ?? 9, min);
  const pad = (n: number) => String(n).padStart(2, '0');
  const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
  const hasTime = hour !== undefined;
  const fmt = (loc: string) => d.toLocaleString(loc, { weekday: 'long', day: 'numeric', month: 'long', ...(hasTime ? { hour: '2-digit', minute: '2-digit' } : {}) });
  return { iso, text: fmt('fr-FR'), textEn: fmt('en-GB') };
}

export function classify(subject: string, body: string): EmailClass {
  const t = `${subject}\n${body}`;
  // Order matters: an interview invite that also says "thank you for your application" is an interview.
  for (const r of RULES) if (r.re.test(t)) return r.cls;
  return 'other';
}

/** Fuzzy link to one of the user's applications by company name, then title. */
export function linkApplication(userId: string, from: string | null, subject: string, body: string) {
  const apps = q.all<any>('SELECT a.id, a.status, j.title, c.name company, c.domain FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE a.user_id=?', [userId]);
  const hay = norm(`${from || ''} ${subject} ${body.slice(0, 4000)}`);
  let best: { id: string; score: number; company: string; title: string; status: string } | null = null;
  for (const a of apps) {
    const cname = norm(a.company.replace(/\(d[ée]mo\)/i, ''));
    let score = 0;
    if (cname && hay.includes(cname)) score += 3;
    else {
      const first = cname.split(' ')[0];
      if (first && first.length > 3 && hay.includes(first)) score += 2;
    }
    if (a.domain && from && from.toLowerCase().includes(a.domain.toLowerCase())) score += 3;
    const tt = norm(a.title).split(' ').filter((w) => w.length > 4);
    score += tt.filter((w) => hay.includes(w)).length * 0.5;
    if (score >= 2 && (!best || score > best.score)) best = { id: a.id, score, company: a.company, title: a.title, status: a.status };
  }
  return best;
}

export function draftReply(cls: EmailClass, loc: Locale, ctx: { name: string; company?: string; dateText?: string | null }) {
  const sig = ctx.name || '';
  const co = ctx.company ? ` ${ctx.company}` : '';
  if (loc === 'fr') {
    switch (cls) {
      case 'interview': return `Bonjour,\n\nMerci pour votre message. Je suis disponible${ctx.dateText ? ` le ${ctx.dateText}` : ' aux créneaux proposés'} et je confirme avec plaisir cet entretien.\n\nBien à vous,\n${sig}`;
      case 'assessment': return `Bonjour,\n\nMerci pour l'envoi de l'exercice. Je vous le retourne dans le délai indiqué. Pourriez-vous me confirmer le format attendu ?\n\nBien à vous,\n${sig}`;
      case 'rejection': return `Bonjour,\n\nMerci pour votre retour et pour le temps consacré à ma candidature. Si cela est possible, je serais preneur·se de quelques éléments pour progresser.\n\nBonne continuation à l'équipe${co},\n${sig}`;
      case 'offer': return `Bonjour,\n\nMerci beaucoup pour cette proposition, qui me fait très plaisir. Je reviens vers vous rapidement après l'avoir étudiée en détail.\n\nBien à vous,\n${sig}`;
      case 'info_request': return `Bonjour,\n\nMerci pour votre message. Vous trouverez ci-joint les éléments demandés.\n\nBien à vous,\n${sig}`;
      default: return `Bonjour,\n\nMerci pour votre message.\n\nBien à vous,\n${sig}`;
    }
  }
  switch (cls) {
    case 'interview': return `Hello,\n\nThank you for your message. I am available${ctx.dateText ? ` on ${ctx.dateText}` : ' at the proposed times'} and happy to confirm the interview.\n\nBest regards,\n${sig}`;
    case 'assessment': return `Hello,\n\nThank you for sending the exercise. I will return it within the given timeframe. Could you confirm the expected format?\n\nBest regards,\n${sig}`;
    case 'rejection': return `Hello,\n\nThank you for letting me know and for the time spent on my application. If possible, I would welcome any feedback.\n\nAll the best to the${co} team,\n${sig}`;
    case 'offer': return `Hello,\n\nThank you very much for the offer — I'm delighted. I will get back to you shortly after reviewing it in detail.\n\nBest regards,\n${sig}`;
    case 'info_request': return `Hello,\n\nThank you for your message. Please find the requested information attached.\n\nBest regards,\n${sig}`;
    default: return `Hello,\n\nThank you for your message.\n\nBest regards,\n${sig}`;
  }
}

export function followUpDraft(loc: Locale, ctx: { name: string; company: string; title: string; sentAt: string }) {
  const d = new Date(ctx.sentAt.includes('T') ? ctx.sentAt : ctx.sentAt.replace(' ', 'T') + 'Z').toLocaleDateString(loc, { day: 'numeric', month: 'long' });
  return loc === 'fr'
    ? `Bonjour,\n\nJe me permets de revenir vers vous au sujet de ma candidature au poste de ${ctx.title}, envoyée le ${d}. Le poste m'intéresse toujours beaucoup et je reste disponible pour un échange.\n\nBien à vous,\n${ctx.name}`
    : `Hello,\n\nI'm following up on my application for the ${ctx.title} role, sent on ${d}. I'm still very interested and available for a conversation.\n\nBest regards,\n${ctx.name}`;
}

export async function analyzeEmail(userId: string, raw: string, loc: Locale) {
  const parsed = parseEmail(raw);
  const { text: clean, flagged } = scrubUntrusted(parsed.body, 20000);
  const subject = parsed.subject || '';
  const cls = classify(subject, clean);
  const date = cls === 'interview' || cls === 'assessment' ? extractDate(`${subject}\n${clean}`) : null;
  const link = linkApplication(userId, parsed.from, subject, clean);
  const firstLines = clean.split('\n').map((l) => l.trim()).filter((l) => l.length > 25).slice(0, 2).join(' ');
  let summary = firstLines.slice(0, 260);
  let engine: 'ai' | 'local-engine' = 'local-engine';
  if (ai.available) {
    const r = await ai.json<{ summary: string }>({ system: `Summarise a recruiting email in ${loc} in one or two plain sentences. Report only what it says.`, prompt: wrapUntrusted('email', `Subject: ${subject}\n\n${clean}`, 8000), maxTokens: 400, effort: 'low' });
    if (r?.summary) { summary = r.summary; engine = 'ai'; }
  }
  if (date && loc === 'en') date.text = date.textEn;
  const suggested = SUGGEST[cls];
  return { parsed: { ...parsed, body: clean }, classification: cls, summary, date, deadline: cls === 'assessment' ? date : null, link, suggestedStatus: suggested, flagged, engine };
}
