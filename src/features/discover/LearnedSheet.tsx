import { useState } from 'react';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { Button, Sheet, Skeleton, useToast } from '@/components/ui';
import { Mascot } from '@/components/Mascot';
import type { Learned } from './types';

/** "Ce que j'ai appris": the learned taste, readable and resettable. */
export function LearnedSheet({ open, onClose, onReset }: { open: boolean; onClose: () => void; onReset: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const { data, loading, reload } = useAsync<Learned | null>(() => (open ? api.get<Learned>('/api/discover/learned') : Promise.resolve(null)), [open]);
  const [busy, setBusy] = useState(false);
  const reset = async () => {
    setBusy(true);
    try {
      await api.post('/api/discover/learned/reset');
      toast.push({ title: t('discover.learnedResetDone') });
      reload();
      onReset();
    } catch {
      toast.push({ title: t('discover.swipeError'), tone: 'error' });
    } finally { setBusy(false); }
  };
  const empty = data && !data.likes.length && !data.dislikes.length;
  return (
    <Sheet open={open} onClose={onClose} title={t('discover.learnedTitle')}
      footer={data && !empty ? <Button variant="secondary" full loading={busy} onClick={reset}>{t('discover.learnedReset')}</Button> : undefined}>
      <div className="flex items-start gap-4 pb-2">
        <Mascot pose="analyze" size={84} className="shrink-0" />
        <p className="pt-2 text-[14.5px] leading-relaxed text-ink/80">{t('discover.learnedIntro')}</p>
      </div>
      {loading && !data ? (
        <div className="space-y-3 pt-4"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-8 w-full" /></div>
      ) : empty ? (
        <p className="border-t border-ink/10 pt-5 font-serif text-[17px] italic">{t('discover.learnedNone')}</p>
      ) : data ? (
        <div className="space-y-6 border-t border-ink/10 pt-5">
          {data.likes.length > 0 && (
            <div>
              <p className="mb-2.5 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-forest">{t('discover.learnedLikes')}</p>
              <div className="flex flex-wrap gap-2">{data.likes.map((x) => <span key={x} className="rounded-full bg-butter/70 px-3 py-1.5 text-[13.5px] font-medium text-butter-ink">{x}</span>)}</div>
            </div>
          )}
          {data.dislikes.length > 0 && (
            <div>
              <p className="mb-2.5 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-muted">{t('discover.learnedDislikes')}</p>
              <div className="flex flex-wrap gap-2">{data.dislikes.map((x) => <span key={x} className="rounded-full border border-ink/20 px-3 py-1.5 text-[13.5px] text-ink/75">{x}</span>)}</div>
            </div>
          )}
        </div>
      ) : null}
    </Sheet>
  );
}
