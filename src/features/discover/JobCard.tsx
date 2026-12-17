import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { CompanyLogo } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { CONTRACT_LABEL, REMOTE_LABEL, relTime, salaryText } from '@/lib/format';
import type { Fit, Offer, TierKey } from './types';

export function cleanCompany(name: string) {
  return name.replace(/\s*\((démo|demo)\)\s*$/i, '');
}

/** "Paris, France · London, UK · Berlin…" → "Paris, France · London, UK +5": the card stays readable. */
export function shortLocation(loc: string) {
  const parts = (loc || '').split(/\s+·\s+|\s*;\s*|\s+\/\s+/).filter(Boolean);
  return parts.length > 2 ? `${parts.slice(0, 2).join(' · ')} +${parts.length - 2}` : loc;
}

export function metaLine(o: Pick<Offer, 'location' | 'contract' | 'remote'>, locale: 'fr' | 'en', full = false) {
  const contract = o.contract ? CONTRACT_LABEL[o.contract]?.[locale] ?? o.contract : null;
  let remote = o.remote ? REMOTE_LABEL[o.remote]?.[locale] ?? o.remote : null;
  // "Remote (France) · Télétravail" says the same thing twice.
  if (remote && o.remote === 'remote' && /remote|t[ée]l[ée]travail|distance/i.test(o.location || '')) remote = null;
  return [full ? o.location : shortLocation(o.location), contract, remote].filter(Boolean).join(' · ');
}

/** Tier → one quiet cue on a grey band (charter grammar): a filled point when it fits (success), a warning point when
 * something is to check, an open circle (« une possibilité encore ouverte ») when it is a stretch. */
export const TIER_STYLE: Record<TierKey, { band: string; dot: string; text: string }> = {
  strong: { band: 'bg-raised', dot: 'bg-success', text: 'text-success' },
  check: { band: 'bg-raised', dot: 'bg-warning', text: 'text-warning' },
  stretch: { band: 'bg-raised', dot: 'border-[1.5px] border-ink bg-transparent', text: 'text-ink' },
};

export function tierLabel(fit: Fit, t: (k: string) => string) {
  return fit.tier.label || t(`discover.tier_${fit.tier.key}`);
}

/** The tier as a sentence with a small printed square. Never a number. */
export function TierLabel({ fit, className }: { fit: Fit; className?: string }) {
  const { t } = useI18n();
  const s = TIER_STYLE[fit.tier.key] || TIER_STYLE.check;
  return (
    <span className={clsx('inline-flex items-start gap-2 text-[13px] font-semibold leading-snug', className)}>
      <span aria-hidden className={clsx('mt-[5px] h-2 w-2 shrink-0 rounded-full', s.dot)} />
      <span>{tierLabel(fit, t)}</span>
    </span>
  );
}

/** Where the offer comes from and when Lumo last confirmed it — discreet, always there. */
export function Provenance({ offer, className, link }: { offer: Offer; className?: string; link?: boolean }) {
  const { t, locale } = useI18n();
  const src = offer.isDemo ? t('discover.demoSource') : offer.source.name;
  const checked = offer.lastCheckedAt ? t('discover.checked', { when: relTime(offer.lastCheckedAt, locale) }) : null;
  const text = [src, checked].filter(Boolean).join(' · ');
  if (!text) return null;
  const canLink = link && offer.source.url && /^https?:/.test(offer.source.url);
  return (
    <p className={clsx('flex min-w-0 items-center gap-1.5 text-[12px] text-muted', className)}>
      <Icon name="shield" size={13} className="shrink-0 opacity-70" />
      {canLink ? (
        <a href={offer.source.url!} target="_blank" rel="noreferrer noopener" className="truncate underline decoration-ink/20 underline-offset-2 hover:text-ink" onClick={(e) => e.stopPropagation()}>{text}</a>
      ) : (
        <span className="truncate">{text}</span>
      )}
    </p>
  );
}

/** Reasons tied to facts, gaps to double-check, and what's outside the usual criteria (exploration). */
export function FitLines({ fit, max = 2, gapMax = 1, className }: { fit: Fit; max?: number; gapMax?: number; className?: string }) {
  const { t } = useI18n();
  // Gaps are often repeated inside reasons ("X est demandé et n'apparaît pas…"): show them once, as a gap.
  const gaps = fit.gaps.slice(0, gapMax);
  const reasons = fit.reasons.filter((r) => !fit.gaps.includes(r) && !/^Hors de tes critères|^Outside your criteria/i.test(r)).slice(0, max);
  const outside = fit.outsideCriteria.slice(0, 2);
  return (
    <ul className={clsx('space-y-1.5 text-[14px] leading-snug', className)}>
      {reasons.map((r, i) => (
        <li key={`r${i}`} className="flex gap-2.5">
          <Icon name="check" size={16} strokeWidth={2.2} className="mt-[1px] shrink-0 text-success" />
          <span className="line-clamp-2">{r}</span>
        </li>
      ))}
      {outside.map((o, i) => (
        <li key={`o${i}`} className="flex gap-2.5">
          <Icon name="compass" size={16} className="mt-[1px] shrink-0 text-accent-ink" />
          <span className="line-clamp-2"><span className="font-semibold">{t('discover.outside')}</span> {o.text}</span>
        </li>
      ))}
      {gaps.map((g, i) => (
        <li key={`g${i}`} className="flex gap-2.5 text-ink/80">
          <span aria-hidden className="mt-[1px] grid h-4 w-4 shrink-0 place-items-center rounded-full border border-butter-ink text-[12px] font-semibold text-butter-ink">?</span>
          <span className="line-clamp-2"><span className="sr-only">{t('discover.toCheck')} </span>{g}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The offer as a small printed page. Top: the tier on a coloured band (exploration gets an espresso band).
 * Then the company, the exact title as headline, one dateline, 2 missions, the concrete reasons, and provenance.
 */
export type Density = 'sm' | 'md' | 'lg';

export function JobCardBody({ offer, density = 'md' }: { offer: Offer; density?: Density }) {
  const dense = density === 'sm';
  const n = density === 'lg' ? 3 : density === 'md' ? 2 : 1;
  const { t, locale } = useI18n();
  const company = cleanCompany(offer.company.name);
  const salary = salaryText(offer.salary, locale);
  const missions = offer.missions.slice(0, n);
  const fit = offer.fit;
  const s = TIER_STYLE[fit.tier.key] || TIER_STYLE.check;
  const explore = fit.exploration;

  return (
    <div className="flex h-full flex-col">
      {/* Tier band */}
      <div className={clsx('flex shrink-0 items-center gap-3 px-5 sm:px-6', dense ? 'min-h-[40px] py-2' : 'min-h-[46px] py-2.5', explore ? 'bg-ink text-bg' : s.band)}>
        {explore && <span className="shrink-0 text-[12px] font-medium tracking-[0.005em] text-bg/70">{t('discover.exploration')}</span>}
        {explore && <span aria-hidden className="h-3.5 w-px bg-bg/30" />}
        <span className={clsx('min-w-0 text-[13px] font-semibold leading-snug', !explore && 'flex items-start gap-2')}>
          {!explore && <span aria-hidden className={clsx('mt-[5px] h-2 w-2 shrink-0 rounded-full', s.dot)} />}
          <span className="line-clamp-2">{tierLabel(fit, t)}</span>
        </span>
      </div>

      <div className={clsx('flex min-h-0 flex-1 flex-col px-5 sm:px-6', dense ? 'pt-3.5' : 'pt-5')}>
        <div className="flex shrink-0 items-center gap-3">
          <CompanyLogo name={company} url={offer.company.logoUrl} domain={offer.company.domain} size={dense ? 36 : 42} className="!rounded-[4px]" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-semibold leading-tight">{company}</p>
            <p className="mt-0.5 truncate text-[13px] text-muted">
              {offer.publishedAt ? t('discover.published', { when: relTime(offer.publishedAt, locale) }) : t('discover.publishedUnknown')}
            </p>
          </div>
        </div>

        <h3 className={clsx('mt-3 shrink-0 font-display font-medium leading-[0.98] tracking-[-0.003em] line-clamp-3', dense ? 'text-[22px]' : 'text-[28px] sm:text-[28px]')} style={{ textWrap: 'balance' as any }}>
          {offer.title}
        </h3>
        <p className="mt-2 shrink-0 text-[14px] leading-snug text-ink/80 line-clamp-2">
          {metaLine(offer, locale)}
          {salary && <><span className="mx-1.5 text-ink/30">·</span><span className="font-semibold text-ink">{salary}</span></>}
        </p>

        {missions.length > 0 && (
          <div className={clsx('min-h-0 overflow-hidden border-t border-line', dense ? 'mt-3 pt-2.5' : 'mt-4 pt-3.5')}>
            <p className="t-label mb-2">{t('discover.whatYoudDo')}</p>
            <ol className="space-y-1.5">
              {missions.map((m, i) => (
                <li key={i} className="flex gap-3 text-[14px] leading-snug">
                  <span className="shrink-0 pt-[2px] text-[12px] tracking-[0.005em] text-accent-ink tabular">0{i + 1}</span>
                  <span className="line-clamp-2">{m}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <div className={clsx('shrink-0 border-t border-dashed border-ink/20', dense ? 'mt-2.5 pt-2.5' : 'mt-4 pt-3.5')}>
          <p className="t-label mb-2">{t('discover.whyYou')}</p>
          <FitLines fit={fit} max={n} gapMax={fit.tier.key === 'check' ? 1 : 0} />
        </div>
        <Provenance offer={offer} className={clsx('mt-auto shrink-0', dense ? 'pb-3 pt-2.5' : 'pb-4 pt-3.5')} />
      </div>
    </div>
  );
}
