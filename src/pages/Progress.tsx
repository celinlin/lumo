import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { Page } from '@/components/AppShell';
import { Icon } from '@/components/Icon';
import { Button, ErrorState, IconButton, Loading, ProgressBar, Skeleton } from '@/components/ui';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { fmtDate } from '@/lib/format';

interface ProgressResp {
  completeness: { score: number; missing: string[] };
  milestones: { key: string; at: string | null; progress?: number }[];
  missions: { key: string; link: string; meta?: Record<string, string | number> }[];
  badges: { key: string; earnedAt: string | null }[];
}
interface Recap {
  week: string; start: string; end: string; current: string;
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

export default function Progress() {
  const { t } = useI18n();
  const prog = useAsync(() => api.get<ProgressResp>('/api/progress'), []);
  return (
    <Page eyebrow={t('progress.eyebrow')} title={t('progress.title')} intro={t('progress.intro')}>
      {prog.error && !prog.data ? <ErrorState onRetry={() => prog.reload()} /> : !prog.data ? <Loading /> : (
        <div className="space-y-10">
          <Journey data={prog.data} />
          <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            <Missions data={prog.data} />
            <Badges data={prog.data} />
          </div>
        </div>
      )}
      <div className="mt-12"><WeeklyRecap /></div>
    </Page>
  );
}

function Journey({ data }: { data: ProgressResp }) {
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const reachedCount = data.milestones.filter((m) => m.at).length;
  return (
    <section aria-labelledby="journey-h">
      <h2 id="journey-h" className="mb-4 font-display text-[22px] font-extrabold">{t('progress.journey')}</h2>
      <ol className="relative grid gap-0 md:grid-cols-6">
        {data.milestones.map((m, i) => {
          const done = !!m.at;
          const isNext = !done && i === reachedCount;
          return (
            <motion.li key={m.key} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="relative flex gap-4 pb-6 md:flex-col md:gap-3 md:pb-0 md:pr-3">
              {/* connector */}
              {i < data.milestones.length - 1 && (
                <span aria-hidden className={clsx('absolute left-[19px] top-10 h-[calc(100%-28px)] w-0.5 md:left-10 md:top-[19px] md:h-0.5 md:w-[calc(100%-40px)]', done ? 'bg-iris' : 'bg-line')} />
              )}
              <span className={clsx('relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full font-display text-[14px] font-extrabold', done ? 'bg-iris text-white' : isNext ? 'bg-lime text-lime-ink ring-4 ring-lime/30' : 'bg-raised text-muted')}>
                {done ? <Icon name="check" size={18} strokeWidth={2.4} /> : i + 1}
              </span>
              <div className="min-w-0">
                <p className={clsx('text-[14px] font-bold leading-snug', !done && !isNext && 'text-muted')}>{t(`progress.m_${m.key}`)}</p>
                <p className="mt-0.5 text-[12px] text-muted">
                  {done ? t('progress.reachedOn', { d: fmtDate(m.at, locale, { day: 'numeric', month: 'short', year: 'numeric' }) }) : m.key === 'profile' && m.progress != null ? t('progress.profilePct', { n: m.progress }) : t('progress.upcomingStep')}
                </p>
                {m.key === 'profile' && !done && m.progress != null && <ProgressBar value={m.progress} className="mt-2 max-w-[140px]" tone="lime" label={t('progress.m_profile')} />}
              </div>
            </motion.li>
          );
        })}
      </ol>
    </section>
  );
}

function Missions({ data }: { data: ProgressResp }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="missions-h" className="card p-5 md:p-6">
      <h2 id="missions-h" className="font-display text-[20px] font-extrabold">{t('progress.missions')}</h2>
      {data.missions.length === 0 ? <p className="mt-3 text-[14px] text-muted">{t('progress.missionsEmpty')}</p> : (
        <ul className="mt-4 space-y-2.5">
          {data.missions.map((m) => (
            <li key={m.key}>
              <Link to={m.link} className="group flex items-center gap-3 rounded-2xl bg-raised/60 p-3.5 transition hover:bg-lavender">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface text-iris-ink"><Icon name={MISSION_ICON[m.key] || 'target'} size={17} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-bold">{t(`progress.mi_${m.key}`)}</span>
                  <span className="block text-[13px] text-muted">{t(`progress.mi_${m.key}_d`, (m.meta as any) || {})}</span>
                </span>
                <Icon name="arrowRight" size={16} className="text-muted transition group-hover:translate-x-0.5 group-hover:text-ink" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
const MISSION_ICON: Record<string, string> = { complete_profile: 'profile', add_achievement: 'plus', improve_cv: 'file', explore_sector: 'compass', prepare_interview: 'mic', answer_question: 'edit', refresh_availability: 'calendar' };

function Badges({ data }: { data: ProgressResp }) {
  const { t, locale } = useI18n();
  return (
    <section aria-labelledby="badges-h" className="card p-5 md:p-6">
      <h2 id="badges-h" className="font-display text-[20px] font-extrabold">{t('progress.badges')}</h2>
      <p className="mt-1 text-[13px] text-muted">{t('progress.badgesHint')}</p>
      <ul className="mt-4 grid grid-cols-3 gap-3">
        {data.badges.map((b, i) => {
          const on = !!b.earnedAt;
          return (
            <li key={b.key} className="text-center" title={`${t(`progress.b_${b.key}`)} — ${t(`progress.b_${b.key}_d`)}`}>
              <BadgeArt index={i} earned={on} />
              <p className={clsx('mt-2 text-[12.5px] font-bold leading-tight', !on && 'text-muted')}>{t(`progress.b_${b.key}`)}</p>
              <p className="text-[11px] leading-tight text-muted">{on ? fmtDate(b.earnedAt, locale) : t('progress.locked')}</p>
              <span className="sr-only">{t(`progress.b_${b.key}_d`)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Abstract, elegant badge marks — geometric, no trophies or cartoon icons. */
function BadgeArt({ index, earned }: { index: number; earned: boolean }) {
  const reduce = useReducedMotion();
  const fills = ['rgb(var(--iris))', 'rgb(var(--lime))', 'rgb(var(--forest))', 'rgb(var(--coral))'];
  const f = fills[index % fills.length];
  const shapes = [
    <circle key="c" cx="32" cy="32" r="14" />,
    <rect key="r" x="19" y="19" width="26" height="26" rx="8" transform="rotate(45 32 32)" />,
    <path key="p" d="M32 16l14 24H18z" />,
    <path key="s" d="M32 17c4 8 7 11 15 15-8 4-11 7-15 15-4-8-7-11-15-15 8-4 11-7 15-15z" />,
  ];
  return (
    <motion.svg viewBox="0 0 64 64" className="mx-auto h-16 w-16" initial={reduce || !earned ? false : { scale: 0.6, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: index * 0.05 }} aria-hidden>
      <circle cx="32" cy="32" r="30" fill={earned ? 'rgb(var(--ink))' : 'rgb(var(--raised))'} />
      <circle cx="32" cy="32" r="25" fill="none" stroke={earned ? f : 'rgb(var(--line))'} strokeWidth="1.5" strokeDasharray={earned ? undefined : '3 4'} />
      <g fill={earned ? f : 'rgb(var(--ink) / .12)'}>{shapes[index % shapes.length]}</g>
    </motion.svg>
  );
}

function fmtMinutes(min: number, t: (k: string, v?: any) => string) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? t('progress.hours', { h, m: String(m).padStart(2, '0') }) : t('progress.minutes', { m });
}

function WeeklyRecap() {
  const { t, locale } = useI18n();
  const [week, setWeek] = useState<string | null>(null);
  const recap = useAsync(() => api.get<Recap>(`/api/recap${week ? `?week=${week}` : ''}`), [week]);
  const hist = useAsync(() => api.get<Hist>('/api/recap/history'), []);
  const r = recap.data;
  const reduce = useReducedMotion();
  const panel = (cls: string, children: React.ReactNode, i: number) => (
    <motion.div initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: i * 0.04, ease: [0.2, 0.8, 0.2, 1] }} className={clsx('relative overflow-hidden rounded-xl3 p-7 md:p-10', cls)}>
      {children}
    </motion.div>
  );
  const quiet = r && r.prepared + r.sentConfirmed + r.sentDeclared + r.responses + r.discovered === 0;

  return (
    <section aria-labelledby="recap-h">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow mb-1">{r ? t('progress.recapOf', { d: fmtDate(r.start, locale, { day: 'numeric', month: 'long' }) }) : ' '}</p>
          <h2 id="recap-h" className="font-display text-[28px] font-extrabold leading-none md:text-[36px]">{t('progress.recap')}</h2>
        </div>
        <div className="flex gap-1">
          <IconButton label={t('progress.prevWeek')} onClick={() => r && setWeek(shiftWeek(r.week, -1))} className="ring-1 ring-line"><Icon name="arrowLeft" size={18} /></IconButton>
          <IconButton label={t('progress.nextWeek')} disabled={!r || r.week === r.current} onClick={() => r && setWeek(shiftWeek(r.week, 1))} className="ring-1 ring-line disabled:opacity-30"><Icon name="arrowRight" size={18} /></IconButton>
        </div>
      </div>

      {recap.error && !r ? <ErrorState onRetry={() => recap.reload()} /> : !r ? <div className="space-y-3"><Skeleton className="h-48" /><Skeleton className="h-48" /></div> : (
        <div className="space-y-3">
          {panel('bg-iris text-white', (
            <>
              <BigNum n={r.discovered} />
              <p className="mt-2 max-w-md font-display text-xl font-bold md:text-2xl">{t('progress.r_discovered')}</p>
              {quiet && <p className="mt-4 max-w-md text-[15px] text-white/80">{t('progress.r_quiet')}</p>}
              <Deco className="text-white/15" />
            </>
          ), 0)}
          <div className="grid gap-3 md:grid-cols-2">
            {panel('bg-lime text-lime-ink', (
              <>
                <BigNum n={r.prepared} />
                <p className="mt-2 font-display text-xl font-bold">{t('progress.r_prepared')}</p>
              </>
            ), 1)}
            {panel('bg-lavender text-ink', (
              <>
                <BigNum n={r.sentConfirmed + r.sentDeclared} />
                <p className="mt-2 font-display text-xl font-bold">{t('progress.r_sent')}</p>
                <p className="mt-2 text-[13.5px] text-muted">{t('progress.r_sentSplit', { c: r.sentConfirmed, d: r.sentDeclared })}</p>
              </>
            ), 2)}
          </div>
          {panel('bg-ink text-bg', (
            <div className="grid gap-8 md:grid-cols-3">
              <div><BigNum n={r.responses} /><p className="mt-1 font-display text-lg font-bold">{t('progress.r_responses')}</p></div>
              <div><BigNum n={r.interviews} /><p className="mt-1 font-display text-lg font-bold">{t('progress.r_interviews')}</p></div>
              <div>
                <p className="font-display text-5xl font-extrabold tracking-tight tabular md:text-6xl">≈ {fmtMinutes(r.timeSaved.minutes, t)}</p>
                <p className="mt-1 font-display text-lg font-bold">{t('progress.r_time')} <span className="ml-1 rounded-full bg-bg/15 px-2 py-0.5 align-middle text-[11px] font-semibold uppercase tracking-wide">{t('common.estimate')}</span></p>
                <p className="mt-2 text-[12.5px] text-bg/60">{t('progress.r_timeEstimate', { a: r.timeSaved.formula.perDossier, b: r.timeSaved.formula.perSubmission, c: r.timeSaved.formula.perScreened })}</p>
              </div>
            </div>
          ), 3)}
          <div className="grid gap-3 md:grid-cols-[1fr_1.3fr]">
            {panel('card', (
              <>
                <p className="eyebrow">{t('progress.r_sectors')}</p>
                {r.sectors.length ? (
                  <div className="mt-3 flex flex-wrap gap-2">{r.sectors.map((s) => <span key={s} className="rounded-full bg-raised px-3 py-1.5 text-[13.5px] font-semibold">{t(`progress.fam_${s}`)}</span>)}</div>
                ) : <p className="mt-3 text-[14px] text-muted">{t('progress.r_noSectors')}</p>}
                <p className="eyebrow mt-6">{t('progress.r_next')}</p>
                <ul className="mt-2 space-y-1.5">
                  {r.next.map((n) => (
                    <li key={n.key}><Link to={n.link} className="inline-flex items-center gap-2 text-[14.5px] font-semibold hover:underline"><Icon name="arrowRight" size={15} className="text-iris-ink" />{t(`progress.n_${n.key}`)}</Link></li>
                  ))}
                </ul>
              </>
            ), 4)}
            {panel('card', hist.data ? <Evolution weeks={hist.data.weeks} /> : <Skeleton className="h-40" />, 5)}
          </div>
        </div>
      )}
    </section>
  );
}

function BigNum({ n }: { n: number }) {
  return <p className="font-display text-[72px] font-extrabold leading-none tracking-[-0.05em] tabular md:text-[104px]">{n}</p>;
}
function Deco({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 200 200" className={clsx('pointer-events-none absolute -right-10 -top-10 h-64 w-64', className)}>
      <circle cx="100" cy="100" r="90" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="100" cy="100" r="60" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="100" cy="100" r="30" fill="currentColor" />
    </svg>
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
    { k: 'prepared' as const, c: 'rgb(var(--iris))', l: t('progress.legendPrepared') },
    { k: 'sent' as const, c: 'rgb(var(--forest))', l: t('progress.legendSent') },
    { k: 'responses' as const, c: 'rgb(var(--coral))', l: t('progress.legendResponses') },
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
