import { Badge } from '@/components/ui';
import { useT } from '@/i18n';
import type { AppStatus } from '@shared/status';
import { STATUS_GROUP } from '@shared/status';

export const STATUS_TONE: Record<string, 'neutral' | 'iris' | 'lime' | 'forest' | 'coral' | 'ink' | 'outline'> = {
  prep: 'neutral', review: 'iris', sending: 'iris', blocked: 'coral', sent: 'forest', process: 'lime', done: 'outline',
};

export function StatusBadge({ status }: { status: AppStatus | string }) {
  const t = useT();
  const g = STATUS_GROUP[status as AppStatus] || 'prep';
  return <Badge tone={status === 'offer' ? 'lime' : STATUS_TONE[g]}>{t(`activity.status_${status}`)}</Badge>;
}

/** Parse SQLite "YYYY-MM-DD HH:MM:SS" (UTC) or ISO. */
export function toDate(s: string | null | undefined) {
  if (!s) return null;
  const d = new Date(s.includes('T') || s.endsWith('Z') ? s : s.replace(' ', 'T') + 'Z');
  return isNaN(+d) ? null : d;
}
/** Interview times are stored as floating local "YYYY-MM-DDTHH:MM:SS". */
export function localDate(s: string | null | undefined) {
  if (!s) return null;
  const d = new Date(s.length <= 19 && !s.endsWith('Z') ? s.replace(' ', 'T') : s);
  return isNaN(+d) ? null : d;
}

export function dayLabel(d: Date, loc: 'fr' | 'en', t: (k: string) => string) {
  const today = new Date();
  const y = new Date(today.getTime() - 864e5);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, today)) return t('common.today');
  if (same(d, y)) return t('common.yesterday');
  return d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' });
}
