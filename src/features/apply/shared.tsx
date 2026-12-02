import clsx from 'clsx';
import type { ApplicationSummary, Change, QualityReport } from '@shared/types';
import type { CvContent, CvDocument } from '@shared/cv';
import { Badge, Button, Tooltip } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useT } from '@/i18n';

export interface AppDetail extends ApplicationSummary {
  cv: { docId: string; versionId: string; version: number; source: string; note: string | null; document: CvDocument; resolved: CvContent } | null;
  letter: { docId: string; versionId: string; version: number; engine: string; text: string; sources: string[] } | null;
  answers: { key: string; question: string; answer: string | null; source: string; required: boolean }[];
  research: {
    summary: string; facts: { text: string; source: string; url?: string }[]; missions: string[]; vocabulary: string[]; mustHaves: string[]; niceToHaves: string[]; dealBreakers: string[]; engine: string;
  } | null;
  events: { id: string; from_status: string | null; to_status: string | null; actor: string; message: string; data: any; created_at: string }[];
  authorization: { active: { id: string; dossier_hash: string; manifest: any; authorized_at: string } | null; history: any[] };
  submission: null | {
    at: string; connector: string; destination: string; reference: string | null; detail: string | null; cvUrl: string | null; letterUrl: string | null; proofUrl: string | null;
    manifest: { answers: { question: string; answer: string }[]; personalData: string[]; fields: string[] };
  };
  channelReason: string;
  officialUrl: string;
}

export const COMPLETE = (a: ApplicationSummary) => a.status === 'pending_review' && a.missing.length === 0;

export function ChannelBadge({ channel, withHelp }: { channel: ApplicationSummary['channel']; withHelp?: boolean }) {
  const t = useT();
  const tone = channel === 'auto' ? 'forest' : channel === 'sandbox' ? 'lime' : 'outline';
  const b = (
    <Badge tone={tone as any} icon={<Icon name={channel === 'assisted' ? 'external' : 'send'} size={12} strokeWidth={2.2} />}>
      {t(`apply.channel_${channel}`)}
    </Badge>
  );
  return withHelp ? <Tooltip content={t(`apply.channelHelp_${channel}`)}>{b}</Tooltip> : b;
}

const STATUS_TONE: Record<string, 'neutral' | 'iris' | 'lime' | 'forest' | 'coral' | 'ink' | 'outline'> = {
  preparing: 'neutral', pending_review: 'iris', authorized: 'iris', sending: 'iris', sent_confirmed: 'forest', sent_declared: 'forest', action_required: 'coral',
  awaiting_response: 'outline', interview: 'lime', assessment: 'lime', rejected: 'neutral', offer: 'lime', closed: 'outline', discovered: 'outline', saved: 'outline',
};
export function StatusBadge({ status }: { status: string }) {
  const t = useT();
  return <Badge tone={STATUS_TONE[status] || 'neutral'}>{t(`apply.status_${status}`)}</Badge>;
}

export function QualityDot({ q }: { q?: QualityReport | null }) {
  const t = useT();
  if (!q) return null;
  return (
    <Tooltip content={q.ok ? t('apply.qcOk') : `${t('apply.qcWarn')} : ${q.checks.filter((c) => !c.ok).map((c) => c.label).join(', ')}`}>
      <span className={clsx('inline-block h-2.5 w-2.5 rounded-full', q.ok ? 'bg-forest' : 'bg-coral')} aria-label={q.ok ? t('apply.qcOk') : t('apply.qcWarn')} role="img" />
    </Tooltip>
  );
}

export function QualityList({ q }: { q: QualityReport }) {
  return (
    <ul className="space-y-2">
      {q.checks.map((c) => (
        <li key={c.key} className="flex items-start gap-3">
          <span className={clsx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full', c.ok ? 'bg-forest/15 text-forest' : 'bg-coral/30 text-coral-ink')}>
            <Icon name={c.ok ? 'check' : 'info'} size={12} strokeWidth={2.6} />
          </span>
          <span className="min-w-0 text-[14px]">
            <span className="font-medium">{c.label}</span>
            {c.detail && <span className="block text-[12.5px] text-muted">{c.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

const KIND_STYLE: Record<Change['kind'], { tone: string; bar: string }> = {
  added: { tone: 'bg-lime text-lime-ink', bar: 'bg-lime' },
  rephrased: { tone: 'bg-lavender text-iris-ink', bar: 'bg-iris' },
  moved: { tone: 'bg-lavender/70 text-ink', bar: 'bg-lavender' },
  removed: { tone: 'bg-coral/25 text-coral-ink', bar: 'bg-coral' },
};

/** Visual "track changes", one card per change, with per-change decision. */
export function ChangeList({ changes, onDecide, onBulk, busy, readOnly }: { changes: Change[]; onDecide: (id: string, status: Change['status']) => void; onBulk?: (s: Change['status']) => void; busy?: boolean; readOnly?: boolean }) {
  const t = useT();
  if (!changes.length) return <p className="rounded-xl2 bg-raised p-4 text-[14px] text-muted">{t('apply.noChanges')}</p>;
  return (
    <div>
      {onBulk && !readOnly && (
        <div className="mb-3 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => onBulk('accepted')} disabled={busy} icon={<Icon name="check" size={15} />}>{t('apply.acceptAll')}</Button>
          <Button size="sm" variant="ghost" onClick={() => onBulk('rejected')} disabled={busy}>{t('apply.rejectAll')}</Button>
        </div>
      )}
      <ol className="space-y-2.5">
        {changes.map((c) => {
          const st = KIND_STYLE[c.kind];
          const rejected = c.status === 'rejected';
          return (
            <li key={c.id} className={clsx('relative overflow-hidden rounded-xl2 border border-line/80 bg-surface p-4 pl-5 transition-opacity', rejected && 'opacity-60')}>
              <span className={clsx('absolute inset-y-0 left-0 w-1', st.bar)} aria-hidden />
              <div className="flex flex-wrap items-center gap-2">
                <span className={clsx('rounded-full px-2 py-0.5 text-[11.5px] font-bold', st.tone)}>{t(`apply.kind_${c.kind}`)}</span>
                <span className="text-[13px] font-semibold text-muted">{c.section}</span>
                {c.status !== 'pending' && <Badge tone={c.status === 'accepted' ? 'forest' : 'outline'}>{t(`apply.${c.status}`)}</Badge>}
              </div>
              <p className="mt-2 text-[13.5px] text-ink/80">{c.reason}</p>
              {(c.before || c.after) && (
                <div className="mt-3 grid gap-2 text-[13px] leading-relaxed sm:grid-cols-2">
                  {c.before && (
                    <div className="rounded-xl bg-raised/70 p-3">
                      <p className="eyebrow mb-1">{t('apply.before')}</p>
                      <p className={clsx('whitespace-pre-line', c.kind === 'removed' && 'line-through decoration-coral-ink/60')}>{c.before}</p>
                    </div>
                  )}
                  {c.after && (
                    <div className={clsx('rounded-xl p-3', c.kind === 'added' ? 'bg-lime/40' : 'bg-lavender/60')}>
                      <p className="eyebrow mb-1">{t('apply.after')}</p>
                      <p className="whitespace-pre-line">{c.after}</p>
                    </div>
                  )}
                </div>
              )}
              {!readOnly && (
                <div className="mt-3 flex gap-2">
                  {c.status === 'pending' ? (
                    <>
                      <Button size="sm" variant="ink" disabled={busy} onClick={() => onDecide(c.id, 'accepted')} icon={<Icon name="check" size={14} />}>{t('apply.accept')}</Button>
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => onDecide(c.id, 'rejected')}>{t('apply.reject')}</Button>
                    </>
                  ) : (
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => onDecide(c.id, 'pending')} icon={<Icon name="undo" size={14} />}>{t('apply.undo')}</Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Paths of non-rejected changes → highlighted in the preview. */
export function changedPaths(changes: Change[]) {
  return new Set(changes.filter((c) => c.status !== 'rejected' && c.path && c.kind !== 'removed' && c.path !== 'order.experiences').map((c) => c.path!));
}

export function plural(t: (k: string, v?: any) => string, n: number, one: string, many: string) {
  return n === 1 ? t(one, { n }) : t(many, { n });
}
