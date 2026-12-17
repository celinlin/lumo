import clsx from 'clsx';
import type { ReactNode } from 'react';
import type { ApplicationSummary, Change, QualityReport } from '@shared/types';
import type { CvContent, CvDocument, CvSettings } from '@shared/cv';
import { Button } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot, type Pose } from '@/components/Mascot';
import { useT } from '@/i18n';

/** Fields the server adds to every application summary (validation centre). */
export interface SummaryExtras {
  /** One plain sentence: what Lumo changed for this offer. */
  summary?: string | null;
  destinationInfo?: { ats: string; host: string; method: 'api' | 'form' | 'sandbox' | 'assisted' };
}

export interface AppDetail extends ApplicationSummary, SummaryExtras {
  cv: { docId: string; versionId: string; version: number; source: string; note: string | null; document: CvDocument; resolved: CvContent; original: CvContent; userEdited: boolean } | null;
  letter: { docId: string; versionId: string; version: number; engine: string; text: string; sources: string[] } | null;
  answers: { key: string; question: string; answer: string | null; source: string; required: boolean }[];
  research: {
    summary: string; facts: { text: string; source: string; url?: string }[]; missions: string[]; vocabulary: string[]; mustHaves: string[]; niceToHaves: string[]; dealBreakers: string[]; engine: string;
  } | null;
  events: { id: string; from_status: string | null; to_status: string | null; actor: string; message: string; data: any; created_at: string }[];
  authorization: {
    active: { id: string; dossier_hash: string; manifest: any; authorized_at: string; submit_started_at?: string | null } | null; history: any[];
    lastAuthorized: { at: string; revoked: boolean; hash: string; letterText: string | null; answers: { key: string; question: string; answer: string | null }[]; cv: CvContent | null } | null;
  };
  submission: null | {
    at: string; connector: string; destination: string; reference: string | null; detail: string | null; cvUrl: string | null; letterUrl: string | null; proofUrl: string | null;
    manifest: { answers: { question: string; answer: string }[]; personalData: string[]; fields: string[]; agreed?: { label: string; legal: boolean }[] };
  };
  channelReason: string;
  officialUrl: string;
}

/** Row shape of GET /api/applications. */
export type Row = ApplicationSummary & SummaryExtras & {
  cvVersion?: number | null; answersCount?: number; hasLetter?: boolean; interviewId?: string | null;
  cvPreview?: { content: CvContent; settings: CvSettings; original?: CvContent } | null;
  /** The dossier at a glance (only for dossiers ready to send). */
  dossier?: {
    changes: { id: string; kind: Change['kind']; section: string; before: string | null; after: string | null; path: string | null; reason: string }[];
    letterText: string | null;
    answers: { key: string; question: string; answer: string | null; required: boolean; source: string }[];
  } | null;
};

/** "Greenhouse · formulaire officiel", "ATS de test · …", "Workday · tu l'envoies toi-même". */
export function destinationText(t: (k: string, v?: any) => string, a: SummaryExtras & { channelLabel?: string }) {
  const d = a.destinationInfo;
  if (!d) return a.channelLabel || '';
  return t('apply.destLine', { ats: d.ats, method: t(`apply.method_${d.method}`) });
}

export const COMPLETE = (a: ApplicationSummary) => a.status === 'pending_review' && a.missing.length === 0;
export const SENT_STATUSES = ['sent_confirmed', 'sent_declared', 'awaiting_response', 'interview', 'assessment', 'rejected', 'offer', 'closed'];
export const cleanCompany = (s: string) => s.replace(/\s*\((démo|demo)\)\s*$/i, '');

/** Where the dossier goes, in plain words: "Envoi par Lumo", "Envoi assisté · Workday", "ATS de test". */
export function Destination({ a, className }: { a: ApplicationSummary & SummaryExtras; className?: string }) {
  const t = useT();
  const icon = a.channel === 'assisted' ? 'external' : 'send';
  const label = a.destinationInfo ? destinationText(t, a) : a.channel === 'sandbox' ? t('apply.dest_sandbox') : a.channel === 'auto' ? t('apply.dest_auto') : a.channelLabel || t('apply.dest_assisted');
  return (
    <span className={clsx('inline-flex items-center gap-1.5 text-[13px] font-medium', a.channel === 'assisted' ? 'text-muted' : 'text-ink/80', className)}>
      <Icon name={icon} size={13} strokeWidth={2} />
      {label}
    </span>
  );
}

const STATUS_STYLE: Record<string, string> = {
  preparing: 'text-muted', pending_review: 'text-accent-ink', authorized: 'text-accent-ink', sending: 'text-accent-ink',
  sent_confirmed: 'text-forest', sent_declared: 'text-forest', awaiting_response: 'text-ink/70', action_required: 'text-accent-ink',
  interview: 'text-ink', assessment: 'text-ink', offer: 'text-forest', rejected: 'text-muted', closed: 'text-muted', discovered: 'text-muted', saved: 'text-muted',
};
const STATUS_DOT: Record<string, string> = {
  pending_review: 'bg-accent', authorized: 'bg-accent', sending: 'bg-accent animate-pulse', action_required: 'bg-accent',
  sent_confirmed: 'bg-forest', sent_declared: 'bg-forest', interview: 'bg-butter ring-1 ring-ochre', assessment: 'bg-butter ring-1 ring-ochre', offer: 'bg-forest',
  preparing: 'bg-ochre animate-pulse', awaiting_response: 'bg-ink/30', rejected: 'bg-ink/20', closed: 'bg-ink/20',
};
/** Status in plain words with a small dot — no pill soup. */
export function StatusLabel({ status, className }: { status: string; className?: string }) {
  const t = useT();
  return (
    <span className={clsx('inline-flex items-center gap-1.5 text-[13px] font-semibold', STATUS_STYLE[status] || 'text-muted', className)}>
      <span className={clsx('h-2 w-2 shrink-0 rounded-full', STATUS_DOT[status] || 'bg-ink/20')} aria-hidden />
      {t(`apply.st_${status}`)}
    </span>
  );
}
/** Back-compat alias. */
export const StatusBadge = StatusLabel;

/** Lumo with one short line. Used sparingly: section intros and key moments. */
export function MascotSays({ pose, children, size = 76, className }: { pose: Pose; children: ReactNode; size?: number; className?: string }) {
  return (
    <div className={clsx('flex items-end gap-3', className)}>
      <Mascot pose={pose} size={size} className="-mb-1 shrink-0" />
      <p className="relative mb-3 rounded-[12px] rounded-bl-[4px] bg-surface px-4 py-2.5 text-[14px] font-medium leading-snug shadow-card ring-1 ring-line/80">{children}</p>
    </div>
  );
}

export function QualityList({ q }: { q: QualityReport }) {
  return (
    <ul className="divide-y divide-line/70">
      {q.checks.map((c) => (
        <li key={c.key} className="flex items-start gap-3 py-2.5">
          <span className={clsx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full', c.ok ? 'bg-forest/15 text-forest' : 'bg-accent/15 text-accent-ink')}>
            <Icon name={c.ok ? 'check' : 'info'} size={12} strokeWidth={2.6} />
          </span>
          <span className="min-w-0 text-[14px]">
            <span className="font-medium">{c.label}</span>
            {c.detail && <span className="block text-[13px] text-muted">{c.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

const KIND_MARK: Record<Change['kind'], string> = { added: 'bg-success', rephrased: 'bg-accent', moved: 'bg-ink/40', removed: 'bg-ink/20 ring-1 ring-ink/40' };

/** The agent's changes, one per line, each acceptable or refusable. Before/after shown as a simple diff. */
export function ChangeList({ changes, onDecide, onBulk, busy, readOnly }: { changes: Change[]; onDecide: (id: string, status: Change['status']) => void; onBulk?: (s: Change['status']) => void; busy?: boolean; readOnly?: boolean }) {
  const t = useT();
  if (!changes.length) return <p className="border-y border-line/70 py-4 text-[14px] text-muted">{t('apply.noChanges')}</p>;
  const pending = changes.filter((c) => c.status === 'pending').length;
  return (
    <div>
      {onBulk && !readOnly && (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ink" onClick={() => onBulk('accepted')} disabled={busy || !pending} icon={<Icon name="check" size={15} />}>{t('apply.acceptAll')}</Button>
          <Button size="sm" variant="ghost" onClick={() => onBulk('rejected')} disabled={busy}>{t('apply.rejectAll')}</Button>
          <span className="ml-auto text-[13px] text-muted">{pending ? t('apply.pendingChanges', { n: pending }) : t('apply.allDecided')}</span>
        </div>
      )}
      <ol className="divide-y divide-line/70 border-y border-line/70">
        {changes.map((c) => {
          const rejected = c.status === 'rejected';
          return (
            <li key={c.id} className={clsx('py-4 transition-opacity', rejected && 'opacity-55')}>
              <div className="flex items-start gap-3">
                <span className={clsx('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', KIND_MARK[c.kind])} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold tracking-[0.005em] text-muted">{t(`apply.kind_${c.kind}`)} · {c.section}</p>
                  <p className="mt-1 text-[14px] leading-relaxed">{c.reason}</p>
                  {(c.before || c.after) && (
                    <div className="mt-2.5 space-y-1.5 text-[13px] leading-relaxed">
                      {c.before && <p className="whitespace-pre-line rounded-lg bg-raised/70 px-3 py-2 text-ink/70"><span className="mr-1.5 font-semibold text-muted">{t('apply.before')}</span><span className={clsx(c.kind !== 'moved' && 'line-through decoration-clay-ink/50')}>{c.before}</span></p>}
                      {c.after && <p className="whitespace-pre-line rounded-lg bg-accent-tint/70 px-3 py-2"><span className="mr-1.5 font-semibold text-accent-ink">{t('apply.after')}</span>{c.after}</p>}
                    </div>
                  )}
                  {!readOnly && (
                    <div className="mt-3 flex gap-2">
                      {c.status === 'pending' ? (
                        <>
                          <Button size="sm" variant="secondary" disabled={busy} onClick={() => onDecide(c.id, 'accepted')} icon={<Icon name="check" size={14} />}>{t('apply.accept')}</Button>
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onDecide(c.id, 'rejected')}>{t('apply.reject')}</Button>
                        </>
                      ) : (
                        <span className="flex items-center gap-2 text-[13px] font-semibold text-muted">
                          {c.status === 'accepted' ? t('apply.accepted') : t('apply.rejected')}
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onDecide(c.id, 'pending')} icon={<Icon name="undo" size={14} />}>{t('apply.undo')}</Button>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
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

/** "Il me manque ta date de disponibilité" instead of echoing the ATS question. Falls back to the question itself. */
export function needText(t: (k: string, v?: any) => string, m: { key: string; question: string }) {
  const k = `apply.need_${m.key}`;
  const s = t(k);
  return s === k ? `« ${m.question} »` : s;
}
