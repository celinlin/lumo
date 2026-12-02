import { useState } from 'react';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { EmptyState, Skeleton, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { OfferRow, RowAction } from './ListView';
import { offerFromCard, type Card, type Offer } from './types';

/** Offers kept for later. Two moves per row: prepare the application, or take it off the list. */
export function FavoritesView({ version, onOpen, onPrepare, onBack, onRemoved }: { version: number; onOpen: (o: Offer) => void; onPrepare: (o: Offer) => Promise<boolean>; onBack: () => void; onRemoved?: (o: Offer) => boolean }) {
  const { t } = useI18n();
  const toast = useToast();
  const { data, loading, error, reload, setData } = useAsync(() => api.get<{ items: Card[] }>('/api/jobs/saved'), [version]);
  const [busy, setBusy] = useState<string | null>(null);
  const items = (data?.items || []).map(offerFromCard);

  const drop = (id: string) => setData((d) => (d ? { items: d.items.filter((x) => x.id !== id) } : d));
  const remove = async (o: Offer) => {
    setBusy(o.id);
    try {
      await api.del(`/api/jobs/${o.id}/save`);
      drop(o.id);
      // The server puts a removed favourite from today's drop back into the selection.
      const back = onRemoved?.(o);
      toast.push({ title: t('discover.unsaved'), body: back ? t('discover.unsavedBack') : undefined });
    } catch {
      toast.push({ title: t('discover.swipeError'), tone: 'error' });
    } finally { setBusy(null); }
  };
  const prepare = async (o: Offer) => {
    setBusy(o.id);
    if (await onPrepare(o)) drop(o.id);
    setBusy(null);
  };

  return (
    <section aria-label={t('discover.savedListTitle')}>
      <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
        <p className="t-label">{data ? t('discover.savedCount', { n: items.length }) : t('discover.savedListTitle')}</p>
      </div>
      {loading && !data ? (
        <div className="space-y-5 pt-4">{[0, 1, 2].map((i) => <div key={i} className="space-y-2"><Skeleton className="h-3 w-1/3" /><Skeleton className="h-5 w-2/3" /><Skeleton className="h-3 w-1/2" /></div>)}</div>
      ) : error && !data ? (
        <p className="py-6 text-[14.5px] text-muted">{t('discover.errorLine')} <button className="link" onClick={() => reload()}>{t('discover.retry')}</button></p>
      ) : items.length === 0 ? (
        <EmptyState pose="rest" title={t('discover.savedEmpty')} body={t('discover.savedEmptyBody')} action={<button className="link text-[14px]" onClick={onBack}>{t('discover.backToDeck')}</button>} />
      ) : (
        <ul>
          {items.map((o) => (
            <OfferRow
              key={o.id}
              offer={o}
              onOpen={() => onOpen(o)}
              trail={
                <div className="flex items-center gap-1">
                  <RowAction label={t('discover.unsave')} icon="trash" onClick={() => remove(o)} disabled={busy === o.id} />
                  <button onClick={() => prepare(o)} disabled={busy === o.id} aria-label={t('discover.likeLong')} className="inline-flex h-11 items-center gap-1.5 rounded-[12px] bg-accent px-3.5 text-[13.5px] font-semibold text-on-accent shadow-[0_3px_0_0_rgb(var(--accent-edge))] transition active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(var(--accent-edge))] disabled:opacity-50">
                    <Icon name="file" size={16} />{t('discover.like')}
                  </button>
                </div>
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}
