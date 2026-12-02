import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { Icon } from '@/components/Icon';
import { ErrorState, IconButton, Skeleton } from '@/components/ui';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { fmtDate } from '@/lib/format';
import { useSession } from '@/lib/session';

export interface ProgressResp {
  completeness: { score: number; missing: string[] };
  milestones: { key: string; at: string | null; progress?: number }[];
  missions: { key: string; link: string; meta?: Record<string, string | number> }[];
  badges: { key: string; earnedAt: string | null }[];
}
interface Recap {
  week: string; start: string; end: string; current: string; quiet?: boolean;
  discovered: number; screened: number; prepared: number; sentConfirmed: number; sentDeclared: number; responses: number; interviews: number; sectors: string[];
  timeSaved: { minutes: number; estimate: true; formula: { perDossier: number; perSubmission: number; perScreened: number } };
  next: { key: string; link: string }[];
}
interface Hist { weeks: { week: string; prepared: number; sent: number; responses: number; interviews: number; minutes: number }[] }

function shiftWeek(week: string, delta: number) {
  const m = week.match(/^(\d{4})-W(\d{2})$/)!;
  const y = +m[1], w = +m[2];
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const monday = new Date(jan4.getTime() + (-(jan4.getUTCDay() || 7) + 1 + (w - 1 + delta) * 7) * 864e5);
  const t = new Date(monday.getTime() + 3 * 864e5);
  const yy = t.getUTCFullYear();
  const ww = Math.ceil(((t.getTime() - Date.UTC(yy, 0, 1)) / 864e5 + 1) / 7);
  return `${yy}-W${String(ww).padStart(2, '0')}`;
}

/* ───────────── Journey: a path, not a checklist ───────────── */
export function Journey({ data }: { data: ProgressResp }) {
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const reached = data.milestones.filter((m) => m.at).length;
  return (
    <section aria-labelledby="journey-h">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="journey-h" className="t-h2">{t('progress.journey')}</h2>
        <p className="hidden text-[13px] text-muted sm:block">{t('progress.journeyHint')}</p>
      </div>
      <ol className="relative mt-6 grid gap-0 md:grid-cols-6">
        {/* the path */}
        <span aria-hidden className="absolute left-[15px] top-2 h-[calc(100%-16px)] border-l-2 border-dashed border-line md:left-4 md:right-4 md:top-[15px] md:h-0 md:border-l-0 md:border-t-2" />
        {data.milestones.map((m, i) => {
          const done = !!m.at;
          const next = !done && i === reached;
          return (
            <motion.li key={m.key} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="relative flex items-start gap-4 pb-6 md:flex-col md:gap-3 md:pb-0 md:pr-4">
              <span className={clsx('relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-bold',
                done ? 'bg-ink text-bg' : next ? 'bg-bg text-accent-ink ring-2 ring-accent' : 'bg-bg text-muted ring-1 ring-line')}>
                {done ? <Icon name="check" size={16} strokeWidth={2.6} /> : i + 1}
              </span>
              <div className="min-w-0 pt-1 md:pt-0">
                <p className={clsx('text-[15px] font-semibold leading-snug', !done && !next && 'text-muted')}>{t(`progress.m_${m.key}`)}</p>
                <p className={clsx('mt-0.5 text-[12.5px]', next ? 'font-medium text-accent-ink' : 'text-muted')}>
                  {done ? t('progress.reachedOn', { d: fmtDate(m.at, locale, { day: 'numeric', month: 'short' }) })
                    : m.key === 'profile' && m.progress != null ? t('progress.profilePct', { n: m.progress })
                    : next ? t('progress.nextStep') : t('progress.upcomingStep')}
                </p>
              </div>
            </motion.li>
          );
        })}
      </ol>
    </section>
  );
}

/* ───────────── Missions: three numbered lines ───────────── */
export function Missions({ data }: { data: ProgressResp }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="missions-h">
      <h2 id="missions-h" className="t-h2">{t('progress.missions')}</h2>
      {data.missions.length === 0 ? (
        <p className="mt-3 text-[14.5px] text-muted">{t('progress.missionsEmpty')}</p>
      ) : (
        <ol className="mt-3 divide-y divide-line border-y border-line">
          {data.missions.map((m, i) => (
            <li key={m.key}>
              <Link to={m.link} className="group flex items-center gap-4 py-3.5">
                <span className="w-6 shrink-0 font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink tabular">{String(i + 1).padStart(2, '0')}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{t(`progress.mi_${m.key}`, (m.meta as any) || {})}</span>
                  <span className="block text-[13px] text-muted">{t(`progress.mi_${m.key}_d`, (m.meta as any) || {})}</span>
                </span>
                <Icon name="arrowRight" size={17} className="shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink" />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/* ───────────── Étapes: rare, quiet marks ───────────── */
export function Steps({ data }: { data: ProgressResp }) {
  const { t, locale } = useI18n();
  return (
    <section aria-labelledby="steps-h">
      <h2 id="steps-h" className="t-h2">{t('progress.badges')}</h2>
      <p className="mt-1 text-[13px] text-muted">{t('progress.badgesHint')}</p>
      <ul className="mt-4 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        {data.badges.map((b) => {
          const on = !!b.earnedAt;
          return (
            <li key={b.key} className="flex items-center gap-3 border-b border-line py-2.5">
              <span aria-hidden className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-full', on ? 'bg-butter text-butter-ink' : 'border border-dashed border-line text-muted/60')}>
                {on ? <Icon name="check" size={14} strokeWidth={2.6} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={clsx('block text-[14px] font-semibold', !on && 'text-muted')}>{t(`progress.b_${b.key}`)}</span>
                <span className="block truncate text-[12px] text-muted">{t(`progress.b_${b.key}_d`)}</span>
              </span>
              <span className="shrink-0 text-[12px] text-muted">{on ? fmtDate(b.earnedAt, locale) : t('progress.locked')}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ───────────── Weekly recap: an editorial story ───────────── */
function fmtMinutes(min: number, t: (k: string, v?: any) => string) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? t('progress.hours', { h, m: String(m).padStart(2, '0') }) : t('progress.minutes', { m });
}
const plr = (t: (k: string) => string, key: string, n: number) => t(`progress.${key}_${n === 1 ? '1' : 'n'}`);
const Big = ({ n, className }: { n: React.ReactNode; className?: string }) => (
  <p className={clsx('font-display text-[80px] font-bold leading-[0.85] tabular text-paprika md:text-[120px]', className)}>{n}</p>
);

export function RecapStory() {
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const [week, setWeek] = useState<string | null>(null);
  const recap = useAsync(() => api.get<Recap>(`/api/recap${week ? `?week=${week}` : ''}`), [week]);
  const hist = useAsync(() => api.get<Hist>('/api/recap/history'), []);
  const r = recap.data;
  const searching = !!useSession().me?.search?.active;
  const quiet = !!r && (r.quiet ?? r.prepared + r.sentConfirmed + r.sentDeclared + r.responses + r.screened === 0);
  const block = (cls: string, children: React.ReactNode, i: number) => (
    <motion.div initial={reduce ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.45, delay: i * 0.03 }}
      className={clsx('relative', cls)}>
      {children}
    </motion.div>
  );

  return (
    <section aria-labelledby="recap-h">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow mb-1.5">{r ? t('progress.recapOf', { d: fmtDate(r.start, locale, { day: 'numeric', month: 'long' }) }) : ' '}</p>
          <h2 id="recap-h" className="t-h1">{t('progress.recap')}</h2>
        </div>
        <div className="flex gap-1">
          <IconButton label={t('progress.prevWeek')} onClick={() => r && setWeek(shiftWeek(r.week, -1))} className="border border-line"><Icon name="arrowLeft" size={18} /></IconButton>
          <IconButton label={t('progress.nextWeek')} disabled={!r || r.week === r.current} onClick={() => r && setWeek(shiftWeek(r.week, 1))} className="border border-line disabled:opacity-30"><Icon name="arrowRight" size={18} /></IconButton>
        </div>
      </div>

      {recap.error && !r ? (
        <ErrorState onRetry={() => recap.reload()} />
      ) : !r ? (
        <div className="space-y-3"><Skeleton className="h-56" /><Skeleton className="h-40" /></div>
      ) : (
        <div className="space-y-10">
          {/* 1 — the opening: one sentence and one number. A quiet week is said kindly, never as a failure. */}
          {block('', quiet ? (
            <div className="flex flex-col gap-6 md:flex-row md:items-center">
              <div>
                <p className="t-say">{t('progress.r_quiet')}</p>
                <p className="mt-3 max-w-md text-[15px] text-muted">{searching ? t('progress.r_quietBody') : t('progress.r_quietBodyIdle')}</p>
              </div>
            </div>
          ) : (
            <div>
              <div>
                <p className="text-[15px] text-muted">{t('progress.r_lead')}</p>
                <Big n={r.discovered} className="mt-3" />
                <p className="mt-3 max-w-sm text-[20px] font-medium leading-snug">{plr(t, 'r_discovered', r.discovered)}</p>
              </div>
            </div>
          ), 0)}

          {!quiet && (
            /* 2 — the work done for you, in a hairline table. Sent applications are a fact, not a score: small type. */
            <dl className="grid border-y border-line sm:grid-cols-3">
              <div className="border-b border-line py-5 sm:border-b-0 sm:border-r sm:pr-6">
                <dd className="font-display text-[56px] font-bold leading-none tabular">{r.prepared}</dd>
                <dt className="mt-2 text-[15px]">{plr(t, 'r_prepared', r.prepared)}</dt>
                <p className="mt-1 text-[13px] text-muted">{t('progress.r_sentLine', { n: r.sentConfirmed + r.sentDeclared })}</p>
              </div>
              <div className="border-b border-line py-5 sm:border-b-0 sm:border-r sm:px-6">
                <dd className="font-display text-[56px] font-bold leading-none tabular">{r.responses}</dd>
                <dt className="mt-2 text-[15px]">{plr(t, 'r_responses', r.responses)}{r.interviews ? ` · ${r.interviews} ${plr(t, 'r_interviews', r.interviews)}` : ''}</dt>
              </div>
              <div className="py-5 sm:pl-6">
                <dd className="font-display text-[56px] font-bold leading-none tabular">{fmtMinutes(r.timeSaved.minutes, t)}</dd>
                <dt className="mt-2 text-[15px]">{t('progress.r_time')} <span className="ml-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">{t('common.estimate')}</span></dt>
                <p className="mt-1 text-[12.5px] leading-snug text-muted">{t('progress.r_timeEstimate', { a: r.timeSaved.formula.perDossier, b: r.timeSaved.formula.perSubmission, c: r.timeSaved.formula.perScreened })}</p>
              </div>
            </dl>
          )}

          {/* 4 — paper: fields explored, next, evolution */}
          <div className="grid gap-8 md:grid-cols-[1fr_1.2fr]">
            <div>
              <p className="eyebrow">{t('progress.r_sectors')}</p>
              {r.sectors.length ? (
                <p className="mt-2 text-[19px] font-medium leading-snug">{r.sectors.map((s) => t(`progress.fam_${s}`)).join(' · ')}</p>
              ) : <p className="mt-2 text-[14px] text-muted">{t('progress.r_noSectors')}</p>}
              <p className="eyebrow mt-7">{t('progress.r_next')}</p>
              <ul className="mt-2 space-y-2">
                {r.next.map((n) => (
                  <li key={n.key}><Link to={n.link} className="group inline-flex items-center gap-2 text-[15px] font-semibold"><Icon name="arrowRight" size={15} className="text-accent-ink transition group-hover:translate-x-0.5" />{t(`progress.n_${n.key}`)}</Link></li>
                ))}
              </ul>
            </div>
            {hist.data ? <Evolution weeks={hist.data.weeks} /> : <Skeleton className="h-40" />}
          </div>
        </div>
      )}
    </section>
  );
}

function Evolution({ weeks }: { weeks: Hist['weeks'] }) {
  const { t } = useI18n();
  const W = 320, H = 140, pad = 18;
  const max = Math.max(1, ...weeks.flatMap((w) => [w.prepared, w.sent, w.responses]));
  const x = (i: number) => pad + (i * (W - pad * 2)) / Math.max(1, weeks.length - 1);
  const y = (v: number) => H - pad - (v / max) * (H - pad * 2);
  const line = (k: 'prepared' | 'sent' | 'responses') => weeks.map((w, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(w[k]).toFixed(1)}`).join(' ');
  const series = [
    { k: 'prepared' as const, c: 'rgb(var(--ochre))', l: t('progress.legendPrepared') },
    { k: 'sent' as const, c: 'rgb(var(--iris))', l: t('progress.legendSent') },
    { k: 'responses' as const, c: 'rgb(var(--success))', l: t('progress.legendResponses') },
  ];
  return (
    <figure>
      <figcaption className="eyebrow">{t('progress.evolution')}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-auto w-full" role="img" aria-label={`${t('progress.evolutionLabel')}: ${weeks.map((w) => `${w.week} ${w.prepared}/${w.sent}/${w.responses}`).join(', ')}`}>
        {[0, 0.5, 1].map((p) => <line key={p} x1={pad} x2={W - pad} y1={y(max * p)} y2={y(max * p)} stroke="rgb(var(--line))" strokeDasharray="2 4" />)}
        {series.map((s) => (
          <g key={s.k}>
            <path d={line(s.k)} fill="none" stroke={s.c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            {weeks.map((w, i) => <circle key={i} cx={x(i)} cy={y(w[s.k])} r="3" fill={s.c} />)}
          </g>
        ))}
        {weeks.map((w, i) => (i % 2 === weeks.length % 2 ? null : <text key={w.week} x={x(i)} y={H - 2} textAnchor="middle" fontSize="9" fill="rgb(var(--muted))">{w.week.slice(6)}</text>))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-3 text-[12px] font-medium text-muted">
        {series.map((s) => <span key={s.k} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: s.c }} />{s.l}</span>)}
      </div>
    </figure>
  );
}

/** Whole « Ta semaine » view: path, recap story, missions and milestones. */
export function ProgressView() {
  const prog = useAsync(() => api.get<ProgressResp>('/api/progress'), []);
  return (
    <div className="space-y-14">
      {prog.error && !prog.data ? <ErrorState onRetry={() => prog.reload()} /> : !prog.data ? <Skeleton className="h-28" /> : <Journey data={prog.data} />}
      <RecapStory />
      {prog.data && (
        <div className="grid gap-12 lg:grid-cols-2">
          <Missions data={prog.data} />
          <Steps data={prog.data} />
        </div>
      )}
    </div>
  );
}
