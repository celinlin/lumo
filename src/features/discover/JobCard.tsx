import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { CompanyLogo, Tooltip } from '@/components/ui';
import { CONTRACT_LABEL, REMOTE_LABEL, relTime, salaryText } from '@/lib/format';
import type { Card } from './types';

export function cleanCompany(name: string) {
  return name.replace(/\s*\((démo|demo)\)\s*$/i, '');
}

/** Each company gets one of the brand's warm papers — never a random hue. */
const PAPERS = [
  { bg: 'rgb(var(--lime) / .55)', ink: 'rgb(var(--lime-ink))' },
  { bg: 'rgb(var(--lavender))', ink: 'rgb(var(--iris-ink))' },
  { bg: 'rgb(var(--sky) / .5)', ink: 'rgb(var(--ink))' },
  { bg: 'rgb(var(--coral) / .45)', ink: 'rgb(var(--coral-ink))' },
  { bg: 'rgb(var(--ochre) / .22)', ink: 'rgb(var(--ink))' },
];
export const paperOf = (s: string) => PAPERS[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7) % PAPERS.length];

export function metaLine(card: Card, locale: 'fr' | 'en') {
  const contract = card.contract ? CONTRACT_LABEL[card.contract]?.[locale] ?? card.contract : null;
  let remote = card.remote ? REMOTE_LABEL[card.remote]?.[locale] ?? card.remote : null;
  // "Remote (France) · Télétravail" says the same thing twice.
  if (remote && card.remote === 'remote' && /remote|t[ée]l[ée]travail|distance/i.test(card.location || '')) remote = null;
  return [card.location, contract, remote].filter(Boolean).join(' · ');
}

/** Compatibility as an editorial numeral, not a gauge. */
export function Compat({ score, size = 'md' }: { score: number; size?: 'sm' | 'md' | 'lg' }) {
  const { t } = useI18n();
  const tone = score >= 75 ? 'text-forest' : score >= 55 ? 'text-accent-ink' : 'text-muted';
  return (
    <Tooltip content={t('discover.compatTip')}>
      <span className="inline-flex flex-col items-end leading-none" aria-label={`${score}% ${t('discover.compat')}`}>
        <span className={clsx('font-display font-extrabold tabular tracking-[-0.005em]', tone, size === 'lg' ? 'text-[44px]' : size === 'md' ? 'text-[34px]' : 'text-[22px]')}>
          {score}<span className={clsx('align-top font-bold', size === 'sm' ? 'text-[11px]' : 'text-[15px]')}>%</span>
        </span>
        <span className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">{t('discover.compat')}</span>
      </span>
    </Tooltip>
  );
}

/**
 * The offer as a small magazine page: a warm paper band with the company, the exact title as headline,
 * a one-line dateline, two missions numbered like a table of contents, and "why you" in italic.
 * At most two small badges.
 */
export function JobCardBody({ card, dense }: { card: Card; dense?: boolean }) {
  const { t, locale } = useI18n();
  const company = cleanCompany(card.company.name);
  const paper = paperOf(company);
  const salary = salaryText(card.salary, locale);
  const missions = (card.missions || []).slice(0, dense ? 1 : 2);
  const reasons = (card.reasons?.length ? card.reasons : [card.reason]).slice(0, dense ? 1 : 2);
  const badges = [card.isDemo && { k: 'demo', label: t('discover.demo'), cls: 'border border-ink/25 text-ink/70' }, card.simplified && { k: 's', label: t('discover.simplified'), cls: 'bg-ink text-bg', tip: t('discover.simplifiedTip') }].filter(Boolean).slice(0, 2) as { k: string; label: string; cls: string; tip?: string }[];

  return (
    <div className="flex h-full flex-col">
      {/* Paper band */}
      <div className={clsx('relative shrink-0 px-6', dense ? 'pb-3 pt-4' : 'pb-4 pt-5')} style={{ background: paper.bg }}>
        <div className="flex items-start gap-3">
          <CompanyLogo name={company} url={card.company.logoUrl} size={dense ? 40 : 46} className="!rounded-[12px] ring-0" />
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="truncate text-[15px] font-semibold" style={{ color: paper.ink }}>{company}</p>
            <p className="mt-0.5 truncate text-[12px] text-ink/65">
              {card.publishedAt ? t('discover.published', { when: relTime(card.publishedAt, locale) }) : t('discover.checked', { when: relTime(card.lastCheckedAt, locale) })}
            </p>
          </div>
          <Compat score={card.match.score} size={dense ? 'sm' : 'md'} />
        </div>
        {(badges.length > 0 || card.discovery) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {card.discovery && <span className="rounded-full bg-surface/80 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.1em]">{t('discover.discovery')}</span>}
            {badges.map((b) =>
              b.tip ? (
                <Tooltip key={b.k} content={b.tip}><span className={clsx('rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.1em]', b.cls)}>{b.label}</span></Tooltip>
              ) : (
                <span key={b.k} className={clsx('rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.1em]', b.cls)}>{b.label}</span>
              ),
            )}
          </div>
        )}
        {/* torn-paper edge */}
        <svg aria-hidden className="absolute inset-x-0 -bottom-[5px] h-[6px] w-full" preserveAspectRatio="none" viewBox="0 0 100 6">
          <path d="M0 0 L100 0 L100 2 Q95 5 90 2.6 T80 3 T70 2.2 T60 3.4 T50 2.4 T40 3.2 T30 2.4 T20 3.4 T10 2.6 T0 3 Z" fill={paper.bg} />
        </svg>
      </div>

      <div className={clsx('flex min-h-0 flex-1 flex-col px-6', dense ? 'pt-4' : 'pt-6')}>
        <h3 className={clsx('font-display font-extrabold leading-[1.02] tracking-[-0.005em]', dense ? 'text-[23px]' : 'text-[28px] sm:text-[30px]')} style={{ textWrap: 'balance' as any }}>
          {card.title}
        </h3>
        <p className="mt-2.5 text-[13.5px] text-ink/75">
          {metaLine(card, locale)}
          <span className="mx-1.5 text-ink/30">/</span>
          <span className={salary ? 'font-semibold text-ink' : 'text-muted'}>{salary || t('discover.salaryNot')}</span>
        </p>

        {missions.length > 0 && (
          <div className={clsx('min-h-0 overflow-hidden', dense ? 'mt-3' : 'mt-5')}>
            <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">{t('discover.whatYoudDo')}</p>
            <ol className="space-y-2">
              {missions.map((m, i) => (
                <li key={i} className="flex gap-3 text-[14px] leading-snug">
                  <span className="shrink-0 font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink tabular">0{i + 1}</span>
                  <span className="line-clamp-2">{m}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <div className={clsx('mt-auto border-t border-dashed border-ink/20', dense ? 'pb-4 pt-3' : 'pb-6 pt-4')}>
          <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">{t('discover.whyYou')}</p>
          <ul className="space-y-1">
            {reasons.map((r, i) => (
              <li key={i} className="font-serif text-[16px] italic leading-snug text-ink line-clamp-2">{r}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
