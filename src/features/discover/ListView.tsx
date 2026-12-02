import { useMemo, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { CompanyLogo, Segmented } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { relTime, salaryText } from '@/lib/format';
import { TierLabel, cleanCompany, metaLine } from './JobCard';
import type { Offer, SwipeAction } from './types';

/** Small square action, 44px target. */
export function RowAction({ label, icon, onClick, disabled, tone }: { label: string; icon: string; onClick: () => void; disabled?: boolean; tone?: 'quiet' | 'primary' }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        'grid h-11 w-11 shrink-0 place-items-center rounded-[12px] transition-colors duration-120 disabled:opacity-40',
        tone === 'primary' ? 'bg-accent text-on-accent hover:brightness-105' : 'text-muted hover:bg-ink/[0.06] hover:text-ink',
      )}
    >
      <Icon name={icon} size={18} />
    </button>
  );
}

/**
 * One offer as a hairline row: company + date, title, facts, tier, first reason.
 * `trail` replaces the decision buttons (status, remove…).
 */
export function OfferRow({ offer, index, onOpen, onDecide, busy, trail, muted }: { offer: Offer; index?: number; onOpen: () => void; onDecide?: (a: SwipeAction) => void; busy?: boolean; trail?: ReactNode; muted?: boolean }) {
  const { t, locale } = useI18n();
  const company = cleanCompany(offer.company.name);
  const salary = salaryText(offer.salary, locale);
  const reason = offer.fit.reasons.find((r) => !offer.fit.gaps.includes(r)) || offer.fit.reasons[0];
  return (
    <li className={clsx('grid grid-cols-[40px_minmax(0,1fr)] gap-x-3.5 border-b border-line py-4 sm:grid-cols-[40px_minmax(0,1fr)_auto] sm:gap-x-4')}>
      <div className={clsx('relative', muted && 'opacity-50 grayscale')}>
        <CompanyLogo name={company} url={offer.company.logoUrl} domain={offer.company.domain} size={40} />
        {index != null && <span className="absolute -left-1 -top-1.5 grid h-5 min-w-5 place-items-center rounded-[6px] bg-bg px-1 font-mono text-[10.5px] text-accent-ink tabular ring-1 ring-line">{String(index + 1).padStart(2, '0')}</span>}
      </div>
      <button onClick={onOpen} className="group min-w-0 text-left">
        <p className="truncate text-[13px] text-muted">
          <span className="font-semibold text-ink/80">{company}</span>
          {(offer.publishedAt || offer.lastCheckedAt) && <span> · {relTime(offer.publishedAt || offer.lastCheckedAt, locale)}</span>}
          {offer.fit.exploration && <span className="ml-2 rounded-[6px] bg-ink px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-bg">{t('discover.exploration')}</span>}
        </p>
        <p className="mt-0.5 font-display text-[19px] font-bold uppercase leading-[1.05] group-hover:text-accent-ink">{offer.title}</p>
        <p className="mt-1 truncate text-[13px] text-ink/75">
          {metaLine(offer, locale)}
          {salary && <span className="font-semibold text-ink"> · {salary}</span>}
        </p>
        <TierLabel fit={offer.fit} className="mt-2" />
        {reason && <p className="mt-0.5 line-clamp-1 pl-4 text-[13.5px] text-ink/75">{reason}</p>}
      </button>
      <div className="col-start-2 mt-2 flex items-center gap-1 sm:col-start-3 sm:row-start-1 sm:mt-0 sm:flex-col sm:items-end sm:justify-between">
        {trail ?? (onDecide ? (
          <div className="flex items-center gap-1">
            <RowAction label={t('discover.pass')} icon="x" onClick={() => onDecide('pass')} disabled={busy} />
            <RowAction label={t('discover.save')} icon="bookmark" onClick={() => onDecide('save')} disabled={busy} />
            <button onClick={() => onDecide('like')} disabled={busy} className="inline-flex h-11 items-center gap-1.5 rounded-[12px] bg-accent px-3.5 text-[13.5px] font-semibold text-on-accent shadow-[0_3px_0_0_rgb(var(--accent-edge))] transition active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(var(--accent-edge))] disabled:opacity-50" aria-label={t('discover.likeLong')}>
              <Icon name="file" size={16} />{t('discover.like')}
            </button>
          </div>
        ) : null)}
      </div>
    </li>
  );
}

type Row = { offer: Offer; decision: SwipeAction | null; available: boolean };
type Sort = 'relevance' | 'date';

const STATUS: Record<SwipeAction, { key: string; cls: string }> = {
  like: { key: 'discover.statusLike', cls: 'text-accent-ink' },
  save: { key: 'discover.statusSave', cls: 'text-butter-ink' },
  pass: { key: 'discover.statusPass', cls: 'text-muted' },
};

/** Today's selection as a list: same data as the deck, sortable by relevance (Lumo's order) or date. */
export function ListView({ rows, onOpen, onDecide }: { rows: Row[]; onOpen: (o: Offer) => void; onDecide: (o: Offer, a: SwipeAction) => void }) {
  const { t } = useI18n();
  const [sort, setSort] = useState<Sort>(() => { try { return localStorage.getItem('lumo.discoverSort') === 'date' ? 'date' : 'relevance'; } catch { return 'relevance'; } });
  const setSortPersist = (s: Sort) => { setSort(s); try { localStorage.setItem('lumo.discoverSort', s); } catch {} };
  const sorted = useMemo(() => {
    const xs = [...rows];
    if (sort === 'date') xs.sort((a, b) => +new Date(b.offer.publishedAt || 0) - +new Date(a.offer.publishedAt || 0));
    else xs.sort((a, b) => (a.offer.position ?? 99) - (b.offer.position ?? 99));
    // Undecided first, decided ones stay below as today's recap.
    return [...xs.filter((r) => !r.decision && r.available), ...xs.filter((r) => r.decision || !r.available)];
  }, [rows, sort]);
  const open = rows.filter((r) => !r.decision && r.available).length;
  return (
    <section aria-label={t('discover.listLabel')}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <p className="t-label">{open === 1 ? t('discover.listCountOne') : t('discover.listCount', { n: open })}</p>
        <Segmented<Sort> size="sm" label={t('discover.sortLabel')} value={sort} onChange={setSortPersist} options={[{ value: 'relevance', label: t('discover.sortRelevance') }, { value: 'date', label: t('discover.sortDate') }]} />
      </div>
      <ul>
        {sorted.map((r) => (
          <OfferRow
            key={r.offer.id}
            offer={r.offer}
            index={r.offer.position ?? undefined}
            muted={!!r.decision || !r.available}
            onOpen={() => onOpen(r.offer)}
            onDecide={r.decision || !r.available ? undefined : (a) => onDecide(r.offer, a)}
            trail={!r.available ? <span className="text-[12.5px] font-semibold text-muted">{t('discover.expired')}</span> : r.decision ? <span className={clsx('text-[12.5px] font-semibold', STATUS[r.decision].cls)}>{t(STATUS[r.decision].key)}</span> : undefined}
          />
        ))}
      </ul>
    </section>
  );
}
