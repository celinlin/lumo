import type { Locale } from '@shared/types';

export function relTime(iso: string | null | undefined, loc: Locale) {
  if (!iso) return '';
  const d = new Date(iso.includes('T') || iso.endsWith('Z') ? iso : iso.replace(' ', 'T') + 'Z');
  const s = (Date.now() - d.getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(loc, { numeric: 'auto' });
  if (s < 60) return rtf.format(-Math.round(s), 'second');
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  if (s < 86400 * 30) return rtf.format(-Math.round(s / 86400), 'day');
  return d.toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' });
}
export function fmtDate(iso: string | null | undefined, loc: Locale, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  if (!iso) return '';
  const d = new Date(iso.includes('T') || iso.endsWith('Z') ? iso : iso.replace(' ', 'T') + 'Z');
  return isNaN(+d) ? iso : d.toLocaleDateString(loc, opts);
}
export function money(n: number | null | undefined, cur: string | null | undefined, loc: Locale) {
  if (n == null) return '';
  try {
    return new Intl.NumberFormat(loc, { style: 'currency', currency: cur || 'EUR', maximumFractionDigits: 0 }).format(n);
  } catch {
    return `${n} ${cur || ''}`;
  }
}
export function salaryText(s: { min?: number | null; max?: number | null; currency?: string | null; text?: string | null } | null | undefined, loc: Locale) {
  if (!s) return null;
  if (s.min && s.max) return `${money(s.min, s.currency, loc)} – ${money(s.max, s.currency, loc)}`;
  if (s.min || s.max) return money(s.min || s.max, s.currency, loc);
  return s.text || null;
}
export const CONTRACT_LABEL: Record<string, { fr: string; en: string }> = {
  permanent: { fr: 'CDI', en: 'Permanent' }, fixed_term: { fr: 'CDD', en: 'Fixed-term' }, internship: { fr: 'Stage', en: 'Internship' },
  apprenticeship: { fr: 'Alternance', en: 'Apprenticeship' }, vie: { fr: 'VIE', en: 'VIE' }, freelance: { fr: 'Freelance', en: 'Freelance' }, graduate: { fr: 'Graduate program', en: 'Graduate program' },
};
export const REMOTE_LABEL: Record<string, { fr: string; en: string }> = {
  remote: { fr: 'Télétravail', en: 'Remote' }, hybrid: { fr: 'Hybride', en: 'Hybrid' }, onsite: { fr: 'Sur site', en: 'On-site' },
};
export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '·';
}
