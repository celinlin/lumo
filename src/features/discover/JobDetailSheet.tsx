import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import type { Job, Match } from '@shared/types';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { Button, CompanyLogo, ProgressBar, Sheet, Skeleton, Tooltip } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { fmtDate, relTime, salaryText } from '@/lib/format';
import { Compat, cleanCompany, metaLine, paperOf } from './JobCard';
import type { Card, SwipeAction } from './types';

interface Detail {
  job: Job;
  match: Match;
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
      <span className={clsx('inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.12em]', kind === 'posting' ? 'text-forest' : 'text-accent-ink')}>
        {kind === 'posting' ? <Icon name="file" size={12} /> : <Icon name="eye" size={12} />}
        {t(kind === 'posting' ? 'discover.fromPosting' : 'discover.myTake')}
      </span>
    </Tooltip>
  );
}

function Section({ n, title, prov, children }: { n: string; title: string; prov?: 'posting' | 'mine'; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[28px_1fr] gap-x-3 border-t border-ink/10 py-6">
      <span className="pt-0.5 font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink tabular">{n}</span>
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-[19px] font-extrabold tracking-[-0.005em]">{title}</h3>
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
      <li key={i} className="flex gap-3"><span className="mt-[10px] h-[5px] w-[5px] shrink-0 rounded-full bg-ink/40" aria-hidden />{m}</li>
    ))}
  </ul>
);

export function JobDetailSheet({ jobId, onClose, onDecide, preview }: { jobId: string | null; onClose: () => void; onDecide?: (a: SwipeAction) => void; preview?: Card | null }) {
  const { t, locale } = useI18n();
  const { data, error, loading, reload } = useAsync<Detail | null>(() => (jobId ? api.get<Detail>(`/api/jobs/${jobId}`) : Promise.resolve(null)), [jobId]);
  const [full, setFull] = useState(false);
  const d = data && data.job.id === jobId ? data : null;
  const job = d?.job;
  const company = job ? cleanCompany(job.company.name) : preview ? cleanCompany(preview.company.name) : '';

  const footer = d && onDecide && !d.application ? (
    <div className="flex gap-2">
      <Button variant="secondary" className="flex-1" onClick={() => onDecide('pass')} icon={<Icon name="x" size={18} />}>{t('discover.pass')}</Button>
      <Button variant="secondary" onClick={() => onDecide('save')} aria-label={t('discover.save')} icon={<Icon name="bookmark" size={18} />} />
      <Button className="flex-[1.4]" onClick={() => onDecide('like')} icon={<Icon name="check" size={18} />}>{t('discover.like')}</Button>
    </div>
  ) : d?.application ? (
    <Link to={`/app/apply/${d.application.id}`} className="block"><Button full variant="ink">{t('discover.openApplication')}</Button></Link>
  ) : undefined;

  const reasons = preview?.reasons?.length ? preview.reasons : d ? [d.reason] : [];

  return (
    <Sheet open={!!jobId} onClose={onClose} title={company || t('discover.detailTitle')} footer={footer} wide>
      {loading && !d && (
        <div className="space-y-4 py-2" role="status" aria-label={t('discover.loadingLine')}>
          <Skeleton className="h-24 w-full !rounded-[18px]" /><Skeleton className="h-10 w-3/4" /><Skeleton className="h-5 w-1/2" /><Skeleton className="h-32 w-full" />
        </div>
      )}
      {error && !d && (
        <div className="flex flex-col items-center py-10 text-center">
          <Mascot pose="blocked" size={110} />
          <p className="mt-3 font-display text-[18px] font-bold">{t('discover.detailError')}</p>
          <Button size="sm" variant="secondary" className="mt-4" onClick={() => reload()}>{t('discover.retry')}</Button>
        </div>
      )}
      {d && job && (
        <article>
          {/* 1 · In short */}
          <header className="-mx-1 rounded-[20px] px-5 pb-5 pt-5" style={{ background: paperOf(company).bg }}>
            <div className="flex items-start gap-3">
              <CompanyLogo name={company} url={job.company.logoUrl} size={44} className="!rounded-[12px] ring-0" />
              <div className="min-w-0 flex-1 text-[12.5px] text-ink/70">
                <p className="text-[15px] font-semibold text-ink">{company}</p>
                <p>{job.publishedAt ? t('discover.published', { when: relTime(job.publishedAt, locale) }) : t('discover.checked', { when: relTime(job.lastCheckedAt, locale) })}</p>
              </div>
              <Compat score={d.match.score} />
            </div>
            <h2 className="mt-4 font-display text-[28px] font-extrabold leading-[1.03] tracking-[-0.005em]" style={{ textWrap: 'balance' as any }}>{job.title}</h2>
            <p className="mt-2 text-[14px] text-ink/80">
              {metaLine(preview || ({ ...job } as any), locale)}
              <span className="mx-1.5 text-ink/30">/</span>
              <span className={job.salary ? 'font-semibold' : 'text-ink/60'}>{salaryText(job.salary, locale) || t('discover.salaryNot')}</span>
            </p>
            {reasons.length > 0 && (
              <ul className="mt-4 space-y-1 border-t border-dashed border-ink/20 pt-3">
                {reasons.map((r, i) => <li key={i} className="font-serif text-[16px] italic leading-snug">{r}</li>)}
              </ul>
            )}
            {job.isDemo && <p className="mt-3 text-[12px] font-semibold text-ink/70">{t('common.demoBadge')}</p>}
          </header>

          {d.application && (
            <p className="mt-4 rounded-[14px] bg-lavender px-4 py-3 text-[14px] font-medium text-accent-ink">{t('discover.alreadyApplying')}</p>
          )}

          {/* 2 · Missions */}
          {d.analysis.missions.length > 0 && (
            <Section n="01" title={t('discover.missions')} prov="posting"><Lines items={d.analysis.missions} /></Section>
          )}

          {/* 3 · Requirements */}
          {(d.analysis.mustHaves.length > 0 || d.analysis.niceToHaves.length > 0) && (
            <Section n="02" title={t('discover.requirements')} prov="posting">
              {d.analysis.mustHaves.length > 0 && <Lines items={d.analysis.mustHaves} />}
              {d.analysis.niceToHaves.length > 0 && (
                <>
                  <p className="mb-2 mt-5 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-muted">{t('discover.nice')}</p>
                  <Lines items={d.analysis.niceToHaves} />
                </>
              )}
            </Section>
          )}

          {/* 4 · Company */}
          {(d.research?.facts?.length || job.company.description) && (
            <Section n="03" title={t('discover.company')} prov="posting">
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

          {/* 5 · Why it fits (Lumo's take) */}
          <Section n="04" title={t('discover.whyFits')} prov="mine">
            <p className="text-[15px] leading-relaxed">{d.match.explanation}</p>
            <p className="mt-1.5 text-[12.5px] text-muted">{t('discover.compatTip')}</p>
            {(d.match.strengths.length > 0 || d.match.gaps.length > 0) && (
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {d.match.strengths.length > 0 && (
                  <div>
                    <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-forest">{t('discover.strengths')}</p>
                    <Lines items={d.match.strengths} />
                  </div>
                )}
                {d.match.gaps.length > 0 && (
                  <div>
                    <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-accent-ink">{t('discover.gaps')}</p>
                    <Lines items={d.match.gaps} />
                  </div>
                )}
              </div>
            )}
            <p className="mt-5 flex items-center gap-2 text-[14px]">
              {d.match.eligibility.ok ? <><Icon name="check" size={17} className="text-forest" />{t('discover.eligibleOk')}</> : <span className="text-coral-ink">{d.match.eligibility.blockers.join(' · ')}</span>}
            </p>
            <details className="group mt-4">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[13.5px] font-semibold text-accent-ink">
                <Icon name="chevronDown" size={16} className="transition-transform group-open:rotate-180" />{t('discover.breakdown')}
              </summary>
              <ul className="mt-3 space-y-3">
                {d.match.breakdown.map((b) => (
                  <li key={b.key}>
                    <div className="mb-1 flex justify-between gap-3 text-[13px]">
                      <span className="font-semibold">{b.label}</span>
                      <span className="truncate text-muted">{b.note}</span>
                    </div>
                    <ProgressBar value={b.score * 100} label={b.label} tone={b.score >= 0.75 ? 'forest' : 'iris'} />
                  </li>
                ))}
              </ul>
              {d.analysis.dealBreakers.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-muted">{t('discover.dealBreakers')}</p>
                  <Lines items={d.analysis.dealBreakers} />
                </div>
              )}
            </details>
          </Section>

          {/* 6 · Sources & dates */}
          <Section n="05" title={t('discover.sources')} prov="posting">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13.5px]">
              <dt className="text-muted">{t('discover.publishedOn')}</dt><dd>{job.publishedAt ? fmtDate(job.publishedAt, locale, { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</dd>
              <dt className="text-muted">{t('discover.checkedOn')}</dt><dd>{relTime(job.lastCheckedAt, locale)}</dd>
            </dl>
            <p className="mb-2 mt-4 text-[13px] text-muted">{t('discover.sourceCount', { n: job.sources.length })}</p>
            <ul className="divide-y divide-ink/10 border-y border-ink/10">
              {job.sources.map((s) => (
                <li key={`${s.source}-${s.externalId}`} className="flex items-center justify-between gap-3 py-2.5 text-[13.5px]">
                  <span className="font-semibold capitalize">{s.source === 'demo' ? t('discover.demo') : s.source}</span>
                  <span className="text-muted">{fmtDate(s.fetchedAt, locale)}</span>
                </li>
              ))}
            </ul>
            {job.applyUrl && (
              <a href={job.applyUrl} target="_blank" rel="noreferrer noopener" className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-accent-ink">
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
