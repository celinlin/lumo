import clsx from 'clsx';
import type { DiscoverCard } from '@shared/types';
import { useI18n } from '@/i18n';
import { Badge, CompanyLogo, MatchRing, Tooltip } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { CONTRACT_LABEL, REMOTE_LABEL, relTime, salaryText } from '@/lib/format';

export const hueOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

/** Shown skills: posting skills the user documents first, then the rest. */
export function keySkills(card: DiscoverCard, n = 3) {
  const fromMatch = card.match.breakdown.find((b) => b.key === 'skills')?.note?.split(',').map((s) => s.trim()).filter((s) => s && s.length < 40 && !/\s{2}/.test(s)) || [];
  const all = [...new Set([...fromMatch.filter((s) => card.skills.includes(s)), ...card.skills])];
  return all.slice(0, n);
}

/** A calm 2–3 line teaser from the posting itself (verified text, never generated). */
export function teaser(text: string) {
  const lines = (text || '').split('\n').map((l) => l.replace(/^[•\-*·]\s*/, '').trim());
  const body = lines.filter((l) => l.length > 45 && !/^(à propos|about|tes missions|ton profil|cette offre est fictive)/i.test(l));
  return body.slice(0, 2).join(' ');
}

export function cleanCompany(name: string) {
  return name.replace(/\s*\((démo|demo)\)\s*$/i, '');
}

export function JobCardBody({ card, compact }: { card: DiscoverCard; compact?: boolean }) {
  const { t, locale } = useI18n();
  const hue = hueOf(card.company.name);
  const salary = salaryText(card.salary, locale);
  const skills = keySkills(card);
  const contract = card.contract ? CONTRACT_LABEL[card.contract]?.[locale] ?? card.contract : null;
  const remote = card.remote ? REMOTE_LABEL[card.remote]?.[locale] ?? card.remote : null;
  const company = cleanCompany(card.company.name);

  return (
    <div className="flex h-full flex-col">
      {/* Tinted editorial header, derived from the company — no stock imagery */}
      <div className={clsx('relative shrink-0 overflow-hidden px-5 sm:px-6', compact ? 'py-3.5' : 'py-5')} style={{ background: `linear-gradient(160deg, hsl(${hue} 80% 62% / .22), hsl(${(hue + 40) % 360} 80% 70% / .08) 70%)` }}>
        <svg aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 opacity-[.35]" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="46" fill="none" stroke={`hsl(${hue} 60% 50% / .45)`} strokeWidth="0.6" />
          <circle cx="50" cy="50" r="32" fill="none" stroke={`hsl(${hue} 60% 50% / .35)`} strokeWidth="0.6" />
          <circle cx="50" cy="50" r="18" fill={`hsl(${hue} 80% 60% / .25)`} />
        </svg>
        <div className="relative flex items-start gap-3">
          <CompanyLogo name={company} url={card.company.logoUrl} size={48} />
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="truncate text-[15px] font-semibold">{company}</p>
            <p className="mt-0.5 truncate text-[12.5px] text-muted">
              {card.publishedAt ? t('discover.published', { when: relTime(card.publishedAt, locale) }) : t('discover.checked', { when: relTime(card.lastCheckedAt, locale) })}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            {card.isDemo && <Badge tone="outline">{t('discover.demo')}</Badge>}
            {card.simplified && (
              <Tooltip content={t('discover.simplifiedTip')}>
                <Badge tone="lime" icon={<Icon name="send" size={11} />}>{t('discover.simplified')}</Badge>
              </Tooltip>
            )}
            {card.discovery && (
              <Tooltip content={t('discover.discoveryTip')}>
                <Badge tone="iris" icon={<Icon name="compass" size={12} />}>{t('discover.discovery')}</Badge>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      <div className={clsx('flex min-h-0 flex-1 flex-col overflow-hidden px-5 sm:px-6', compact ? 'pb-4 pt-3' : 'pb-5 pt-4')}>
        <h3 className={clsx('font-display font-extrabold leading-[1.06] tracking-[-0.025em] text-balance', compact ? 'text-[22px]' : 'text-[26px] sm:text-[30px]')} style={{ textWrap: 'balance' as any }}>
          {card.title}
        </h3>

        <ul className="mt-3 flex shrink-0 flex-wrap gap-x-3.5 gap-y-1.5 text-[13.5px] text-ink/80">
          {card.location && <li className="inline-flex items-center gap-1"><Icon name="pin" size={15} className="text-muted" />{card.location}</li>}
          {contract && <li className="inline-flex items-center gap-1"><Icon name="briefcase" size={15} className="text-muted" />{contract}</li>}
          {remote && <li className="inline-flex items-center gap-1"><Icon name="home" size={15} className="text-muted" />{remote}</li>}
          <li className={clsx('inline-flex items-center gap-1', !salary && 'text-muted')}><Icon name="euro" size={15} className="text-muted" />{salary || t('discover.salaryNot')}</li>
        </ul>

        {teaser(card.descriptionText) && (
          <p className={clsx('min-h-0 shrink overflow-hidden border-l-2 border-line pl-3 leading-relaxed text-muted', compact ? 'mt-3 line-clamp-2 text-[13px]' : 'mt-4 line-clamp-4 text-[14px]')}>{teaser(card.descriptionText)}</p>
        )}

        <div className={clsx('mt-auto shrink-0', compact ? 'pt-3' : 'pt-5')}>
          <div className="flex items-center gap-3.5 rounded-2xl bg-raised/70 p-3">
            <MatchRing score={card.match.score} size={54} label={`${card.match.score}% ${t('discover.compat')}`} />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t('discover.compat')}</p>
              <p className="mt-0.5 line-clamp-2 font-serif text-[17px] italic leading-snug">{card.reason}</p>
            </div>
          </div>
          {!!card.because?.length && (
            <p className="mt-2 flex items-center gap-1.5 truncate px-1 text-[12.5px] text-muted"><Icon name="target" size={14} className="shrink-0" />{t('discover.because', { what: card.because.join(' · ') })}</p>
          )}
          {skills.length > 0 && !compact && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {skills.map((s) => (
                <span key={s} className="rounded-full border border-line bg-surface px-2.5 py-1 text-[12.5px] font-medium first-letter:uppercase">{s}</span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
