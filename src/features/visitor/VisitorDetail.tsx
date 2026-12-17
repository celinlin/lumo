import type { ReactNode } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { Button, CompanyLogo, Sheet } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { relTime, salaryText } from '@/lib/format';
import { FitLines, Provenance, TIER_STYLE, cleanCompany, metaLine, tierLabel } from '@/features/discover/JobCard';
import type { Offer, SwipeAction } from '@/features/discover/types';
import type { VisitorItem } from './store';

const Lines = ({ items }: { items: string[] }) => (
  <ul className="space-y-2.5 text-[14px] leading-relaxed">
    {items.map((m, i) => (
      <li key={i} className="flex gap-3"><span className="mt-[10px] h-[5px] w-[5px] shrink-0 rounded-[1px] bg-ink/45" aria-hidden />{m}</li>
    ))}
  </ul>
);

function Section({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[26px_minmax(0,1fr)] gap-x-3 border-t border-line py-6">
      <span className="pt-1 text-[12px] tracking-[0.005em] text-accent-ink tabular">{n}</span>
      <div className="min-w-0">
        <h3 className="t-h3 mb-3">{title}</h3>
        {children}
      </div>
    </section>
  );
}

/**
 * The offer for a visitor: the same header as the app's detail sheet, then what the server sent with the card
 * (missions, profile, company, an excerpt). Read-only: no session, so no research, no application, nothing fetched.
 */
export function VisitorDetail({ item, offer, onClose, onDecide }: { item: VisitorItem | null; offer: Offer | null; onClose: () => void; onDecide: (a: SwipeAction) => void }) {
  const { t, locale } = useI18n();
  const open = !!item && !!offer;
  const company = offer ? cleanCompany(offer.company.name) : '';
  const fit = offer?.fit;
  const s = fit ? TIER_STYLE[fit.tier.key] || TIER_STYLE.check : TIER_STYLE.check;
  const footer = open ? (
    <div className="flex gap-2">
      <Button variant="secondary" className="min-w-0 flex-1 !px-2.5" onClick={() => onDecide('pass')} icon={<Icon name="x" size={18} className="hidden min-[360px]:block" />}>{t('visitor.pass')}</Button>
      <Button variant="secondary" className="w-12 shrink-0 !px-0" onClick={() => onDecide('save')} aria-label={t('visitor.save')} title={t('visitor.save')} icon={<Icon name="bookmark" size={18} />} />
      <Button className="min-w-0 flex-[1.3] !px-2.5" onClick={() => onDecide('like')}>{t('visitor.like')}</Button>
    </div>
  ) : undefined;
  return (
    <Sheet open={open} onClose={onClose} title={company || t('visitor.info')} footer={footer} wide>
      {item && offer && fit && (
        <article>
          <header className="-mx-1 overflow-hidden rounded-[12px] border border-line bg-surface">
            <div className={clsx('flex items-center gap-3 px-5 py-2.5', fit.exploration ? 'bg-ink text-bg' : s.band)}>
              <span className="text-[13px] font-semibold leading-snug">{tierLabel(fit, t)}</span>
            </div>
            <div className="px-5 pb-5 pt-4">
              <div className="flex items-center gap-3">
                <CompanyLogo name={company} url={offer.company.logoUrl} domain={offer.company.domain} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold">{company}</p>
                  <p className="text-[13px] text-muted">{offer.publishedAt ? t('discover.published', { when: relTime(offer.publishedAt, locale) }) : t('discover.publishedUnknown')}</p>
                </div>
              </div>
              <h2 className="mt-4 font-display text-[28px] font-medium leading-[1] sm:text-[32px]" style={{ textWrap: 'balance' as any }}>{offer.title}</h2>
              <p className="mt-2 text-[14px] text-ink/80">{metaLine(offer, locale, true)}</p>
              <p className={clsx('mt-0.5 text-[14px]', offer.salary ? 'font-semibold text-ink' : 'text-muted')}>{salaryText(offer.salary, locale) || t('discover.salaryNot')}</p>
              <Provenance offer={offer} className="mt-3" />
            </div>
          </header>

          <Section n="01" title={t('visitor.detailWhy')}>
            <FitLines fit={fit} max={3} gapMax={3} />
          </Section>
          {item.detail.missions.length > 0 && <Section n="02" title={t('visitor.detailMissions')}><Lines items={item.detail.missions} /></Section>}
          {item.detail.mustHaves.length > 0 && <Section n="03" title={t('visitor.detailProfile')}><Lines items={item.detail.mustHaves} /></Section>}
          {item.detail.about ? (
            <Section n="04" title={t('visitor.detailAbout')}><p className="text-[14px] leading-relaxed">{item.detail.about}</p></Section>
          ) : !item.detail.missions.length && item.detail.excerpt ? (
            <Section n="04" title={t('visitor.detailExcerpt')}><p className="text-[14px] leading-relaxed">{item.detail.excerpt}</p></Section>
          ) : null}
          <div className="border-t border-line pt-5">
            {offer.source.url && /^https?:/.test(offer.source.url) && (
              <a href={offer.source.url} target="_blank" rel="noreferrer noopener" className="link inline-flex items-center gap-1.5 text-[14px]">
                {t('visitor.detailSource')} <Icon name="external" size={15} />
              </a>
            )}
            <p className="mt-3 text-[13px] text-muted">{t('visitor.detailSignup')}</p>
          </div>
        </article>
      )}
    </Sheet>
  );
}
