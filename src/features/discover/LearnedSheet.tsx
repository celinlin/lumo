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
        <p className="border-t border-line pt-5 text-[15.5px] text-ink/80">{t('discover.learnedNone')}</p>
      ) : data ? (
        <div className="space-y-6 border-t border-line pt-5">
          {data.likes.length > 0 && (
            <div>
              <p className="mb-2.5 t-label !text-success">{t('discover.learnedLikes')}</p>
              <div className="flex flex-wrap gap-2">{data.likes.map((x) => <span key={x} className="rounded-[10px] bg-butter/60 px-3 py-1.5 text-[13.5px] font-medium text-butter-ink">{x}</span>)}</div>
            </div>
          )}
          {data.dislikes.length > 0 && (
            <div>
              <p className="mb-2.5 t-label">{t('discover.learnedDislikes')}</p>
              <div className="flex flex-wrap gap-2">{data.dislikes.map((x) => <span key={x} className="rounded-[10px] border-[1.5px] border-ink/15 px-3 py-1.5 text-[13.5px] text-ink/80">{x}</span>)}</div>
            </div>
          )}
        </div>
      ) : null}
    </Sheet>
  );
}
