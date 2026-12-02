import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Job, Match } from '@shared/types';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { Badge, Button, CompanyLogo, ErrorState, MatchRing, ProgressBar, Sheet, Skeleton, Tooltip, EngineTag } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { CONTRACT_LABEL, REMOTE_LABEL, fmtDate, relTime, salaryText } from '@/lib/format';
import { cleanCompany } from './JobCard';
import type { SwipeAction } from './SwipeDeck';

interface Detail {
  job: Job;
  match: Match;
  reason: string;
  analysis: { about: string; missions: string[]; mustHaves: string[]; niceToHaves: string[]; dealBreakers: string[] };
  research: null | { summary: string; facts: { text: string; source: string; url?: string }[]; missions: string[]; engine: string };
  application: null | { id: string; status: string };
}

function Prov({ kind }: { kind: 'verified' | 'interpretation' }) {
  const { t } = useI18n();
  return (
    <Tooltip content={t(kind === 'verified' ? 'discover.verifiedTip' : 'discover.interpretationTip')}>
      {kind === 'verified' ? (
        <Badge tone="forest" icon={<Icon name="check" size={12} strokeWidth={2.4} />}>{t('discover.verified')}</Badge>
      ) : (
        <Badge tone="iris" icon={<Icon name="sparkle" size={12} />}>{t('discover.interpretation')}</Badge>
      )}
    </Tooltip>
  );
}

function Block({ title, prov, children }: { title: string; prov?: 'verified' | 'interpretation'; children: ReactNode }) {
  return (
    <section className="border-t border-line/70 py-5 first:border-t-0 first:pt-2">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-display text-[16px] font-bold">{title}</h3>
        {prov && <Prov kind={prov} />}
      </div>
      {children}
    </section>
  );
}

const Bullets = ({ items }: { items: string[] }) => (
  <ul className="space-y-2 text-[14.5px] leading-relaxed">
    {items.map((m, i) => (
      <li key={i} className="flex gap-2.5"><span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-iris" aria-hidden />{m}</li>
    ))}
  </ul>
);

export function JobDetailSheet({ jobId, onClose, onDecide }: { jobId: string | null; onClose: () => void; onDecide?: (a: SwipeAction) => void }) {
  const { t, locale } = useI18n();
  const { data, error, loading, reload } = useAsync<Detail | null>(() => (jobId ? api.get<Detail>(`/api/jobs/${jobId}`) : Promise.resolve(null)), [jobId]);
  const [full, setFull] = useState(false);
  const d = data && data.job.id === jobId ? data : null;
  const job = d?.job;

  const footer = d && onDecide && !d.application ? (
    <div className="flex gap-2">
      <Button variant="secondary" className="flex-1" onClick={() => onDecide('pass')} icon={<Icon name="x" size={18} />}>{t('discover.pass')}</Button>
      <Button variant="secondary" onClick={() => onDecide('save')} aria-label={t('discover.save')} icon={<Icon name="bookmark" size={18} />} />
      <Button className="flex-[1.4]" onClick={() => onDecide('like')} icon={<Icon name="heart" size={18} />}>{t('discover.like')}</Button>
    </div>
  ) : d?.application ? (
    <Link to={`/app/apply/${d.application.id}`} className="block"><Button full variant="ink">{t('discover.openApplication')}</Button></Link>
  ) : undefined;

  return (
    <Sheet open={!!jobId} onClose={onClose} title={job ? cleanCompany(job.company.name) : t('discover.detailTitle')} footer={footer} wide>
      {loading && !d && (
        <div className="space-y-4 py-2" role="status" aria-label={t('common.loading')}>
          <Skeleton className="h-10 w-3/4" /><Skeleton className="h-5 w-1/2" /><Skeleton className="h-28 w-full" /><Skeleton className="h-40 w-full" />
        </div>
      )}
      {error && !d && <ErrorState onRetry={() => reload()} message={t('discover.detailError')} />}
      {d && job && (
        <div>
          <header className="pb-4">
            <div className="flex items-center gap-3">
              <CompanyLogo name={cleanCompany(job.company.name)} url={job.company.logoUrl} size={44} />
              <div className="min-w-0 text-[13px] text-muted">
                {job.publishedAt && <p>{t('discover.published', { when: relTime(job.publishedAt, locale) })}</p>}
                <p>{t('discover.checked', { when: relTime(job.lastCheckedAt, locale) })}</p>
              </div>
              {job.isDemo && <Badge tone="lime" className="ml-auto">{t('common.demoBadge')}</Badge>}
            </div>
            <h2 className="mt-4 font-display text-[28px] font-extrabold leading-[1.05] tracking-[-0.025em]">{job.title}</h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {job.location && <Badge icon={<Icon name="pin" size={12} />}>{job.location}</Badge>}
              {job.contract && <Badge>{CONTRACT_LABEL[job.contract]?.[locale] ?? job.contract}</Badge>}
              {job.remote && <Badge>{REMOTE_LABEL[job.remote]?.[locale] ?? job.remote}</Badge>}
              <Badge tone={job.salary ? 'neutral' : 'outline'}>{salaryText(job.salary, locale) || t('discover.salaryNot')}</Badge>
            </div>
            {d.application && (
              <p className="mt-4 rounded-2xl bg-lavender px-4 py-3 text-[14px] font-medium text-iris-ink">{t('discover.alreadyApplying')}</p>
            )}
          </header>

          <Block title={t('discover.whyMatch')} prov="interpretation">
            <div className="flex items-start gap-4">
              <MatchRing score={d.match.score} size={64} label={`${d.match.score}% ${t('discover.compat')}`} />
              <div>
                <p className="text-[15px] leading-relaxed">{d.match.explanation}</p>
                <p className="mt-1.5 text-[12.5px] text-muted">{t('discover.compatTip')}</p>
              </div>
            </div>
            <details className="group mt-4">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[13.5px] font-semibold text-iris-ink">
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
            </details>
            {(d.match.strengths.length > 0 || d.match.gaps.length > 0) && (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {d.match.strengths.length > 0 && (
                  <div className="rounded-2xl bg-forest/10 p-4">
                    <p className="mb-2 text-[12px] font-bold uppercase tracking-wider text-forest">{t('discover.strengths')}</p>
                    <ul className="space-y-1.5 text-[14px]">{d.match.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
                  </div>
                )}
                {d.match.gaps.length > 0 && (
                  <div className="rounded-2xl bg-coral/15 p-4">
                    <p className="mb-2 text-[12px] font-bold uppercase tracking-wider text-coral-ink">{t('discover.gaps')}</p>
                    <ul className="space-y-1.5 text-[14px]">{d.match.gaps.map((s, i) => <li key={i}>{s}</li>)}</ul>
                  </div>
                )}
              </div>
            )}
          </Block>

          {d.analysis.missions.length > 0 && (
            <Block title={t('discover.missions')} prov="verified"><Bullets items={d.analysis.missions} /></Block>
          )}

          {(d.analysis.mustHaves.length > 0 || d.analysis.niceToHaves.length > 0) && (
            <Block title={t('discover.must')} prov="verified">
              {d.analysis.mustHaves.length > 0 && <Bullets items={d.analysis.mustHaves} />}
              {d.analysis.niceToHaves.length > 0 && (
                <>
                  <p className="mb-2 mt-4 text-[12px] font-bold uppercase tracking-wider text-muted">{t('discover.nice')}</p>
                  <Bullets items={d.analysis.niceToHaves} />
                </>
              )}
            </Block>
          )}

          <Block title={t('discover.eligibility')}>
            {d.match.eligibility.ok ? (
              <p className="flex items-center gap-2 text-[14.5px]"><Icon name="check" size={18} className="text-forest" />{t('discover.eligibleOk')}</p>
            ) : (
              <ul className="space-y-1.5 text-[14.5px] text-coral-ink">{d.match.eligibility.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
            )}
            {d.analysis.dealBreakers.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 flex items-center gap-2"><p className="text-[12px] font-bold uppercase tracking-wider text-muted">{t('discover.dealBreakers')}</p><Prov kind="interpretation" /></div>
                <Bullets items={d.analysis.dealBreakers} />
              </div>
            )}
          </Block>

          {(d.research || job.company.description) && (
            <Block title={t('discover.company')} prov="verified">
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
              {d.research?.engine === 'ai' && d.research.summary && (
                <div className="mt-4 rounded-2xl bg-lavender/60 p-4">
                  <div className="mb-1.5 flex items-center gap-2"><Prov kind="interpretation" /><EngineTag engine="ai" /></div>
                  <p className="text-[14px] leading-relaxed">{d.research.summary}</p>
                </div>
              )}
            </Block>
          )}

          <Block title={t('discover.summary')} prov="verified">
            <div className={full ? '' : 'relative max-h-48 overflow-hidden'}>
              <p className="whitespace-pre-line text-[14px] leading-relaxed text-ink/85">{job.descriptionText}</p>
              {!full && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-bg to-transparent" />}
            </div>
            <button className="mt-2 text-[13.5px] font-semibold text-iris-ink" onClick={() => setFull((f) => !f)}>{full ? t('discover.readLess') : t('discover.readMore')}</button>
          </Block>

          <Block title={t('discover.sources')} prov="verified">
            <p className="mb-3 text-[13px] text-muted">{t('discover.sourceCount', { n: job.sources.length, s: job.sources.length > 1 ? 's' : '' })}</p>
            <ul className="divide-y divide-line/70 rounded-2xl border border-line/70">
              {job.sources.map((s) => (
                <li key={`${s.source}-${s.externalId}`} className="flex items-center justify-between gap-3 px-4 py-3 text-[13.5px]">
                  <span className="font-semibold capitalize">{s.source === 'demo' ? t('discover.demo') : s.source}</span>
                  <span className="text-muted">{fmtDate(s.fetchedAt, locale)}</span>
                </li>
              ))}
            </ul>
            {job.applyUrl && (
              <a href={job.applyUrl} target="_blank" rel="noreferrer noopener" className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-semibold text-iris-ink">
                {t('discover.officialLink')} <Icon name="external" size={15} />
              </a>
            )}
          </Block>
        </div>
      )}
    </Sheet>
  );
}
