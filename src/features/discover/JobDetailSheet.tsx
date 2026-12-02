import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import type { Job, Match } from '@shared/types';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { Button, CompanyLogo, Sheet, Skeleton, Tooltip } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { fmtDate, relTime, salaryText } from '@/lib/format';
import { FitLines, Provenance, TIER_STYLE, cleanCompany, metaLine, tierLabel } from './JobCard';
import { offerFromCard, type Card, type Fit, type Offer, type SwipeAction } from './types';

interface Detail {
  job: Job & { sourceName?: string; originalUrl?: string };
  match: Card['match'];
  reason: string;
  analysis: { about: string; missions: string[]; mustHaves: string[]; niceToHaves: string[]; dealBreakers: string[] };
  research: null | { summary: string; facts: { text: string; source: string; url?: string }[]; missions: string[]; engine: string };
  application: null | { id: string; status: string };
}

/** Provenance, in plain words: what the posting says vs. what Lumo thinks. */
function Prov({ kind }: { kind: 'posting' | 'mine' }) {
  const { t } = useI18n();
  return (
    <Tooltip content={t(kind === 'posting' ? 'discover.fromPostingTip' : 'discover.myTakeTip')}>
      <span className={clsx('inline-flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-[0.12em]', kind === 'posting' ? 'text-success' : 'text-accent-ink')}>
        <Icon name={kind === 'posting' ? 'file' : 'eye'} size={12} />
        {t(kind === 'posting' ? 'discover.fromPosting' : 'discover.myTake')}
      </span>
    </Tooltip>
  );
}

function Section({ n, title, prov, children }: { n: string; title: string; prov?: 'posting' | 'mine'; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[26px_minmax(0,1fr)] gap-x-3 border-t border-line py-6">
      <span className="pt-1 font-mono text-[11.5px] tracking-[0.08em] text-accent-ink tabular">{n}</span>
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="t-h3">{title}</h3>
          {prov && <Prov kind={prov} />}
        </div>
        {children}
      </div>
    </section>
  );
}

const Lines = ({ items }: { items: string[] }) => (
  <ul className="space-y-2.5 text-[14.5px] leading-relaxed">
    {items.map((m, i) => (
      <li key={i} className="flex gap-3"><span className="mt-[10px] h-[5px] w-[5px] shrink-0 rounded-[1px] bg-ink/45" aria-hidden />{m}</li>
    ))}
  </ul>
);

/** The full offer: what the posting says first, then Lumo's take (tier + reasons, never a number), then provenance. */
export function JobDetailSheet({ jobId, onClose, onDecide, preview }: { jobId: string | null; onClose: () => void; onDecide?: (a: SwipeAction) => void; preview?: Offer | null }) {
  const { t, locale } = useI18n();
  const { data, error, loading, reload } = useAsync<Detail | null>(() => (jobId ? api.get<Detail>(`/api/jobs/${jobId}`) : Promise.resolve(null)), [jobId]);
  const [full, setFull] = useState(false);
  const d = data && data.job.id === jobId ? data : null;
  const job = d?.job;
  const fromDetail: Offer | null = d ? offerFromCard({ ...(d.job as any), match: d.match as Match & Card['match'], reason: d.reason, missions: d.analysis.missions, sourceName: d.job.sourceName, originalUrl: d.job.originalUrl }) : null;
  const offer: Offer | null = preview && preview.id === jobId ? { ...(fromDetail || preview), fit: preview.fit, source: preview.source } : fromDetail;
  const fit: Fit | null = offer?.fit ?? null;
  const company = offer ? cleanCompany(offer.company.name) : '';
  const s = fit ? TIER_STYLE[fit.tier.key] || TIER_STYLE.check : TIER_STYLE.check;

  const footer = d && onDecide && !d.application ? (
    <div>
      <div className="flex gap-2">
        <Button variant="secondary" className="min-w-0 flex-1 !px-2.5" onClick={() => onDecide('pass')} icon={<Icon name="x" size={18} className="hidden min-[360px]:block" />}>{t('discover.pass')}</Button>
        <Button variant="secondary" className="w-12 shrink-0 !px-0" onClick={() => onDecide('save')} aria-label={t('discover.save')} title={t('discover.save')} icon={<Icon name="bookmark" size={18} />} />
        <Button className="min-w-0 flex-[1.3] !px-2.5" onClick={() => onDecide('like')} aria-label={t('discover.likeLong')} icon={<Icon name="file" size={18} className="hidden min-[360px]:block" />}>{t('discover.like')}</Button>
      </div>
      <p className="mt-2 text-center text-[12.5px] text-muted">{t('discover.likeMomentHint')}</p>
    </div>
  ) : d?.application ? (
    <Link to={`/app/apply/${d.application.id}`} className="block"><Button full variant="ink">{t('discover.openApplication')}</Button></Link>
  ) : undefined;

  return (
    <Sheet open={!!jobId} onClose={onClose} title={company || t('discover.detailTitle')} footer={footer} wide>
      {loading && !d && (
        <div className="space-y-4 py-2" role="status" aria-label={t('discover.detailLoading')}>
          <Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-3/4" /><Skeleton className="h-5 w-1/2" /><Skeleton className="h-32 w-full" />
        </div>
      )}
      {error && !d && (
        <div className="flex flex-col items-center py-10 text-center">
          <Mascot pose="blocked" size={110} />
          <p className="mt-3 t-h3">{t('discover.detailError')}</p>
          <Button size="sm" variant="secondary" className="mt-4" onClick={() => reload()}>{t('discover.retry')}</Button>
        </div>
      )}
      {d && job && offer && fit && (
        <article>
          <header className="-mx-1 overflow-hidden rounded-[20px] border border-line bg-surface">
            <div className={clsx('flex items-center gap-3 px-5 py-2.5', fit.exploration ? 'bg-ink text-bg' : s.band)}>
              {fit.exploration && <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-butter">{t('discover.exploration')}</span>}
              <span className="text-[13px] font-semibold leading-snug">{tierLabel(fit, t)}</span>
            </div>
            <div className="px-5 pb-5 pt-4">
              <div className="flex items-center gap-3">
                <CompanyLogo name={company} url={offer.company.logoUrl} domain={offer.company.domain} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{company}</p>
                  <p className="text-[12.5px] text-muted">{job.publishedAt ? t('discover.published', { when: relTime(job.publishedAt, locale) }) : t('discover.publishedUnknown')}</p>
                </div>
              </div>
              <h2 className="mt-4 font-display text-[28px] font-bold uppercase leading-[1] sm:text-[32px]" style={{ textWrap: 'balance' as any }}>{job.title}</h2>
              <p className="mt-2 text-[14px] text-ink/80">
                {metaLine(offer, locale, true)}
                <span className="mx-1.5 text-ink/30">·</span>
                <span className={job.salary ? 'font-semibold text-ink' : 'text-muted'}>{salaryText(job.salary, locale) || t('discover.salaryNot')}</span>
              </p>
              <Provenance offer={offer} link className="mt-3" />
            </div>
          </header>

          {d.application && (
            <p className="mt-4 border-l-[3px] border-accent bg-accent-tint px-4 py-3 text-[14px] font-medium text-accent-ink">{t('discover.alreadyApplying')}</p>
          )}

          <Section n="01" title={t('discover.whyFits')} prov="mine">
            <FitLines fit={fit} max={3} gapMax={3} />
            {fit.exploration && fit.outsideCriteria.length > 0 && <p className="mt-3 text-[13.5px] text-muted">{t('discover.explorationWhy')}</p>}
            <p className="mt-4 flex items-start gap-2 text-[14px]">
              {d.match.eligibility?.ok ? <><Icon name="check" size={17} className="mt-[1px] shrink-0 text-success" />{t('discover.eligibleOk')}</> : <span className="text-danger">{(d.match.eligibility?.blockers || []).join(' · ')}</span>}
            </p>
            <p className="mt-3 text-[12.5px] text-muted">{t('discover.tierTip')}</p>
            {d.analysis.dealBreakers.length > 0 && (
              <div className="mt-5">
                <p className="t-label mb-2">{t('discover.dealBreakers')}</p>
                <Lines items={d.analysis.dealBreakers} />
              </div>
            )}
          </Section>

          {d.analysis.missions.length > 0 && (
            <Section n="02" title={t('discover.missions')} prov="posting"><Lines items={d.analysis.missions} /></Section>
          )}

          {(d.analysis.mustHaves.length > 0 || d.analysis.niceToHaves.length > 0) && (
            <Section n="03" title={t('discover.requirements')} prov="posting">
              {d.analysis.mustHaves.length > 0 && <Lines items={d.analysis.mustHaves} />}
              {d.analysis.niceToHaves.length > 0 && (
                <>
                  <p className="t-label mb-2 mt-5">{t('discover.nice')}</p>
                  <Lines items={d.analysis.niceToHaves} />
                </>
              )}
            </Section>
          )}

          {(d.research?.facts?.length || job.company.description) && (
            <Section n="04" title={t('discover.company')} prov="posting">
              {d.research?.facts?.length ? (
                <ul className="space-y-3">
                  {d.research.facts.slice(0, 4).map((f, i) => (
                    <li key={i} className="text-[14.5px] leading-relaxed">
                      {f.text}
                      <span className="ml-1.5 text-[12px] text-muted">— {f.url && /^https?:/.test(f.url) ? <a className="link" href={f.url} target="_blank" rel="noreferrer noopener">{f.source}</a> : f.source}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[14.5px] leading-relaxed">{job.company.description}</p>
              )}
            </Section>
          )}

          <Section n="05" title={t('discover.sources')} prov="posting">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-[13.5px]">
              <dt className="text-muted">{t('discover.publishedOn')}</dt><dd>{job.publishedAt ? fmtDate(job.publishedAt, locale, { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</dd>
              <dt className="text-muted">{t('discover.checkedOn')}</dt><dd>{relTime(job.lastCheckedAt, locale)}</dd>
            </dl>
            <p className="mb-2 mt-4 text-[13px] text-muted">{t('discover.sourceCount', { n: job.sources.length })}</p>
            <ul className="border-t border-line">
              {job.sources.map((src) => (
                <li key={`${src.source}-${src.externalId}`} className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-[13.5px]">
                  <span className="font-semibold capitalize">{src.source === 'demo' ? t('discover.demoSource') : src.source}</span>
                  <span className="text-muted">{fmtDate(src.fetchedAt, locale)}</span>
                </li>
              ))}
            </ul>
            {job.applyUrl && /^https?:/.test(offer.source.url || job.applyUrl) && (
              <a href={offer.source.url || job.applyUrl} target="_blank" rel="noreferrer noopener" className="link mt-4 inline-flex items-center gap-1.5 text-[14px]">
                {t('discover.officialLink')} <Icon name="external" size={15} />
              </a>
            )}
            <div className="mt-5">
              <button className="text-[13.5px] font-semibold text-accent-ink" onClick={() => setFull((f) => !f)} aria-expanded={full}>{full ? t('discover.readLess') : t('discover.fullText')}</button>
              {full && <p className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-ink/85">{job.descriptionText}</p>}
            </div>
          </Section>
        </article>
      )}
    </Sheet>
  );
}
