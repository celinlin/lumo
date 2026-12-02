import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { CompanyLogo } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { relTime, salaryText } from '@/lib/format';
import { Compat, cleanCompany, metaLine } from './JobCard';
import type { Card, SwipeAction } from './types';

/**
 * Editorial list: numbered rows separated by hairlines (no stacked cards), same data as the deck.
 * Each row keeps the three decisions within reach.
 */
export function OfferRow({ card, index, onOpen, onDecide, busy }: { card: Card; index?: number; onOpen: () => void; onDecide?: (a: SwipeAction) => void; busy?: boolean }) {
  const { t, locale } = useI18n();
  const company = cleanCompany(card.company.name);
  const salary = salaryText(card.salary, locale);
  const reason = (card.reasons?.length ? card.reasons : [card.reason])[0];
  const status = card.applicationStatus;
  return (
    <li className="group grid grid-cols-[auto_1fr_auto] gap-x-4 gap-y-2 py-5">
      {index != null ? (
        <span className="pt-1 font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink tabular">{String(index + 1).padStart(2, '0')}</span>
      ) : (
        <CompanyLogo name={company} url={card.company.logoUrl} size={40} className="!rounded-[12px]" />
      )}
      <button onClick={onOpen} className="min-w-0 text-left">
        <p className="truncate text-[13px] font-semibold text-muted">
          {company}
          <span className="font-normal"> · {relTime(card.publishedAt || card.lastCheckedAt, locale)}</span>
          {card.isDemo && <span className="ml-2 rounded-full border border-ink/25 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider">{t('discover.demo')}</span>}
        </p>
        <p className="mt-0.5 font-display text-[19px] font-extrabold leading-tight tracking-[-0.005em] group-hover:text-accent-ink">{card.title}</p>
        <p className="mt-1 truncate text-[13px] text-ink/70">
          {metaLine(card, locale)}
          {salary && <span className="font-semibold text-ink"> · {salary}</span>}
        </p>
        {reason && <p className="mt-1.5 line-clamp-1 font-serif text-[14.5px] italic">{reason}</p>}
      </button>
      <div className="row-span-2 flex flex-col items-end justify-between gap-3">
        <Compat score={card.match.score} size="sm" />
        {status ? (
          <span className="max-w-[110px] text-right text-[11.5px] font-semibold text-forest">{t('discover.alreadyIn')}</span>
        ) : onDecide ? (
          <div className="flex items-center gap-1">
            <button aria-label={t('discover.pass')} onClick={() => onDecide('pass')} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink"><Icon name="x" size={17} /></button>
            <button aria-label={t('discover.save')} onClick={() => onDecide('save')} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink"><Icon name="bookmark" size={16} /></button>
            <button onClick={() => onDecide('like')} disabled={busy} className={clsx('h-9 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-on-accent transition hover:brightness-105', busy && 'opacity-60')}>{t('discover.like')}</button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function ListView({ cards, onOpen, onDecide }: { cards: Card[]; onOpen: (c: Card) => void; onDecide: (c: Card, a: SwipeAction) => void }) {
  const { t } = useI18n();
  return (
    <section aria-label={t('discover.deckLabel')}>
      <p className="border-b border-ink/15 pb-3 text-[12.5px] font-semibold uppercase tracking-[0.14em] text-muted">{cards.length === 1 ? t('discover.listCountOne') : t('discover.listCount', { n: cards.length })}</p>
      <ul className="divide-y divide-ink/10">
        {cards.map((c, i) => <OfferRow key={c.id} card={c} index={i} onOpen={() => onOpen(c)} onDecide={(a) => onDecide(c, a)} />)}
      </ul>
    </section>
  );
}
