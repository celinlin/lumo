import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { Icon } from '@/components/Icon';
import { Mascot, type Pose } from '@/components/Mascot';
import { POSE_OF } from '@/components/Agent';
import { Button, Segmented, Skeleton, useToast } from '@/components/ui';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { useSession } from '@/lib/session';
import { fmtDate } from '@/lib/format';
import { dayLabel, localDate, toDate } from '@/features/activity/status';
import { ProgressView } from '@/features/progress/ProgressView';

interface Overview {
  paused: boolean; lastActivity: string | null; voice: 'quiet' | 'chatty';
  week: { analysed: number; merged: number; relevant: number; prepared: number; sent: number; responses: number };
  blocked: { id: string; company: string; title: string; action: string | null; link: string }[];
  upcoming: { id: string; scheduledAt: string | null; kind: string | null; company: string; title: string }[];
  replies: number; toReview: number;
}
interface Item { id: string; kind: string; title: string; detail: string | null; state: 'running' | 'done' | 'blocked' | 'info'; link: string | null; createdAt: string }

const KIND_ICON: Record<string, string> = {
  scout: 'search', prepare: 'file', apply: 'send', inbox: 'mail', email: 'mail', interview: 'calendar', import: 'upload', cv: 'upload', profile: 'profile',
};
const clean = (s: string) => s.replace(/\s*\(d[ée]mo\)/gi, '');
/** "_1" / "_n" keys: real singular/plural instead of "dossier(s)". */
const pl = (t: (k: string, v?: any) => string, key: string, n: number, v: Record<string, any> = {}) => t(`activity.${key}_${n === 1 ? '1' : 'n'}`, { n, ...v });

export default function Activity() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'progress' ? 'progress' : 'feed';
  const { me, refresh } = useSession();
  const toast = useToast();
  const ov = useAsync(() => api.get<Overview>('/api/activity/overview'), [], { pollMs: 20000 });
  const o = ov.data;
  const [busy, setBusy] = useState(false);

  const paused = o?.paused ?? me?.agent.paused ?? false;
  const state = me?.agent.state ?? 'idle';
  const pose: Pose = paused ? 'rest' : o && !o.lastActivity ? 'wave' : POSE_OF[state];

  const line = useMemo(() => {
    if (!o) return '';
    if (paused) return t('activity.linePaused');
    if (o.blocked.length) return pl(t, 'lineNeedYou', o.blocked.length);
    if (!o.lastActivity) return t('activity.lineFirst');
    const w = o.week;
    if (!w.analysed && !w.prepared && !w.sent) return t('activity.lineQuiet');
    const parts = [
      w.analysed ? pl(t, 'lAnalysed', w.analysed) : null,
      w.prepared ? pl(t, 'lPrepared', w.prepared) : null,
      w.sent ? pl(t, 'lSent', w.sent) : null,
    ].filter(Boolean) as string[];
    const joined = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ${t('activity.and')} ${parts[parts.length - 1]}` : parts[0];
    return `${t('activity.lineLead')} ${joined}.`;
  }, [o, paused, t]);

  const togglePause = async () => {
    setBusy(true);
    try {
      await api.post('/api/agent/pause', { paused: !paused });
      toast.push({ title: paused ? t('activity.resumedToast') : t('activity.pausedToast'), body: paused ? undefined : t('activity.pausedHint'), tone: 'success' });
      await Promise.all([ov.reload(true), refresh()]);
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 md:pt-10 lg:px-10">
      {/* ── Header: Lumo + one sentence ── */}
      <header className="grid grid-cols-[1fr_auto] items-end gap-4 border-b border-line pb-6 md:pb-8">
        <div className="min-w-0">
          <p className="eyebrow mb-3">{t('activity.eyebrow')}</p>
          {o ? (
            <h1 className="max-w-[18ch] font-display text-[28px] font-extrabold leading-[1.05] tracking-[-0.005em] md:max-w-[22ch] md:text-[46px]" aria-live="polite">{line}</h1>
          ) : (
            <div className="space-y-2"><Skeleton className="h-8 w-3/4 md:h-12" /><Skeleton className="h-8 w-1/2 md:h-12" /></div>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Segmented
              label={t('activity.eyebrow')}
              value={view}
              onChange={(v) => setParams(v === 'progress' ? { view: 'progress' } : {}, { replace: true })}
              options={[{ value: 'feed', label: t('activity.viewFeed') }, { value: 'progress', label: t('activity.viewWeek') }]}
            />
            <Button variant={paused ? 'primary' : 'ghost'} size="sm" loading={busy} onClick={togglePause} icon={<Icon name={paused ? 'play' : 'pause'} size={15} />}>
              {paused ? t('activity.resume') : t('activity.pause')}
            </Button>
          </div>
        </div>
        <Mascot pose={pose} size={112} className="hidden translate-y-2 sm:block md:h-[150px] md:w-[150px]" label={me?.agent.text} />
        <Mascot pose={pose} size={84} className="translate-y-1 sm:hidden" label={me?.agent.text} />
      </header>

      {view === 'progress' ? (
        <div className="pt-10"><ProgressView /></div>
      ) : (
        <div className="grid gap-10 pt-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-16">
          <div className="min-w-0 space-y-10">
            {o && o.blocked.length > 0 && <NeedYou items={o.blocked} />}
            {o && o.toReview > 0 && <div className="lg:hidden"><ReadyCta n={o.toReview} /></div>}
            {o && <WeekStrip w={o.week} />}
            <Feed first={!!o && !o.lastActivity} />
          </div>
          <aside className="space-y-9 lg:sticky lg:top-10 lg:self-start">
            {o ? <Side o={o} onVoice={() => ov.reload(true)} /> : <Skeleton className="h-64" />}
          </aside>
        </div>
      )}
    </div>
  );
}

/* ── « J'ai besoin de toi » ── */
function NeedYou({ items }: { items: Overview['blocked'] }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="need-h" className="-mx-4 bg-plum px-5 py-6 text-on-plum sm:mx-0 sm:rounded-[22px] md:px-8 md:py-7">
      <div className="flex items-center gap-3">
        <Mascot pose="blocked" size={56} still />
        <h2 id="need-h" className="font-display text-[22px] font-extrabold tracking-tight">{t('activity.needYou')}</h2>
      </div>
      <ul className="mt-4 divide-y divide-on-plum/15">
        {items.map((b) => (
          <li key={b.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold">{clean(b.company)} <span className="font-normal opacity-70">· {b.title}</span></p>
              <p className="mt-1 text-[14px] leading-relaxed opacity-85">{b.action || t('activity.needDefault')}</p>
            </div>
            <Link to={b.link} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 self-start rounded-full bg-accent px-4 text-[14px] font-semibold text-on-accent transition hover:brightness-105 sm:self-auto">
              {t('activity.resolve')} <Icon name="arrowRight" size={15} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── 7 days in numbers: a typographic strip, not tiles ── */
function WeekStrip({ w }: { w: Overview['week'] }) {
  const { t } = useI18n();
  const cells = [
    { n: w.analysed, l: t('activity.wAnalysed') },
    { n: w.merged, l: t('activity.wMerged') },
    { n: w.prepared, l: t('activity.wPrepared') },
    { n: w.sent, l: t('activity.wSent') },
    { n: w.responses, l: t('activity.wResponses') },
  ];
  return (
    <section aria-label={t('activity.last7')}>
      <p className="eyebrow mb-3">{t('activity.last7')}</p>
      <dl className="scrollbar-none -mx-4 flex gap-0 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {cells.map((c, i) => (
          <div key={c.l} className={clsx('min-w-[104px] flex-1 py-1 pr-4', i > 0 && 'border-l border-line pl-4')}>
            <dd className="font-display text-[34px] font-extrabold leading-none tracking-[-0.005em] tabular md:text-[40px]">{c.n}</dd>
            <dt className="mt-1.5 text-[12.5px] leading-tight text-muted">{c.l}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ── The feed: grouped by day, quiet rows ── */
function Feed({ first }: { first: boolean }) {
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const [items, setItems] = useState<Item[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(false);

  const load = async (before?: string | null) => {
    try {
      const r = await api.get<{ items: Item[]; nextBefore: string | null }>(`/api/activity?limit=30${before ? `&before=${encodeURIComponent(before)}` : ''}`);
      setItems((x) => (before ? [...x, ...r.items] : r.items));
      setNext(r.nextBefore);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setMore(false);
    }
  };
  useEffect(() => {
    load();
    const id = setInterval(() => load(), 20000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const groups = useMemo(() => {
    const out: { label: string; items: Item[] }[] = [];
    for (const it of items) {
      const d = toDate(it.createdAt);
      const label = d ? dayLabel(d, locale, t) : '';
      const g = out[out.length - 1];
      if (g && g.label === label) g.items.push(it);
      else out.push({ label, items: [it] });
    }
    return out;
  }, [items, locale, t]);

  return (
    <section aria-labelledby="feed-h">
      <h2 id="feed-h" className="font-display text-[22px] font-extrabold tracking-tight">{t('activity.feed')}</h2>
      {loading ? (
        <div className="mt-6 flex items-center gap-4"><Mascot pose="explore" size={72} /><div className="flex-1 space-y-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-3/5" /></div></div>
      ) : error && !items.length ? (
        <div className="mt-6 flex items-center gap-4">
          <Mascot pose="blocked" size={80} />
          <div><p className="font-semibold">{t('common.error')}</p><Button variant="secondary" size="sm" className="mt-2" onClick={() => load()}>{t('common.retry')}</Button></div>
        </div>
      ) : !items.length ? (
        <div className="mt-6 flex items-center gap-5">
          <Mascot pose="rest" size={96} />
          <p className="max-w-xs text-[15px] text-muted">{first ? t('activity.feedEmptyFirst') : t('activity.feedEmpty')}</p>
        </div>
      ) : (
        <div className="mt-5 space-y-7">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted first-letter:uppercase">{g.label}</p>
              <ul className="divide-y divide-line/80">
                <AnimatePresence initial={false}>
                  {g.items.map((it) => {
                    const time = toDate(it.createdAt)?.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
                    const row = (
                      <>
                        <span className={clsx('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full', it.state === 'blocked' ? 'bg-accent-tint text-accent-ink' : 'bg-raised text-ink/70')}>
                          <Icon name={KIND_ICON[it.kind] || 'activity'} size={15} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-medium leading-snug">{clean(it.title)}</span>
                          {it.detail && <span className="mt-0.5 block text-[13.5px] leading-snug text-muted">{clean(it.detail)}</span>}
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1 pt-0.5">
                          <span className="text-[12px] tabular text-muted">{time}</span>
                          {it.state === 'running' && <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-muted"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ochre" />{t('activity.running')}</span>}
                          {it.state === 'blocked' && <span className="text-[11.5px] font-semibold text-accent-ink">{t('activity.blockedTag')}</span>}
                        </span>
                      </>
                    );
                    return (
                      <motion.li key={it.id} initial={reduce ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                        {it.link ? <Link to={it.link} className="-mx-2 flex items-start gap-3.5 rounded-xl px-2 py-3 transition hover:bg-raised/60">{row}</Link> : <div className="flex items-start gap-3.5 py-3">{row}</div>}
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            </div>
          ))}
          {next && <Button variant="ghost" size="sm" loading={more} onClick={() => { setMore(true); load(next); }}>{t('activity.loadMore')}</Button>}
        </div>
      )}
    </section>
  );
}

function ReadyCta({ n }: { n: number }) {
  const { t } = useI18n();
  return (
    <Link to="/app/apply" className="group block rounded-[18px] bg-accent p-5 text-on-accent transition hover:brightness-105">
      <p className="font-display text-[20px] font-extrabold leading-tight">{pl(t, 'toReview', n)}</p>
      <p className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-semibold">{t('activity.toReviewCta')}<Icon name="arrowRight" size={15} className="transition group-hover:translate-x-0.5" /></p>
    </Link>
  );
}

/* ── Side column: what's next, interviews, replies, Lumo's voice ── */
function Side({ o, onVoice }: { o: Overview; onVoice: () => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const setVoice = async (v: 'quiet' | 'chatty') => {
    try {
      await api.put('/api/lumo/voice', { voice: v });
      toast.push({ title: t('activity.voiceSaved'), tone: 'success' });
      onVoice();
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    }
  };
  return (
    <>
      {o.toReview > 0 && <div className="hidden lg:block"><ReadyCta n={o.toReview} /></div>}

      <section aria-labelledby="iv-h">
        <h2 id="iv-h" className="eyebrow mb-2">{t('activity.upcoming')}</h2>
        {o.upcoming.length === 0 ? (
          <p className="border-t border-line pt-3 text-[14px] text-muted">{t('activity.upcomingEmpty')}</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {o.upcoming.map((i) => {
              const d = localDate(i.scheduledAt);
              return (
                <li key={i.id}>
                  <Link to={`/app/interviews/${i.id}`} className="group flex items-center gap-3 py-3">
                    <span className="w-12 shrink-0 text-center leading-none">
                      {d ? <><span className="block font-display text-[22px] font-extrabold tabular">{d.getDate()}</span><span className="block text-[11px] uppercase tracking-wide text-muted">{d.toLocaleDateString(locale, { month: 'short' })}</span></> : <Icon name="calendar" size={18} className="mx-auto text-muted" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-semibold">{clean(i.company)}</span>
                      <span className="block truncate text-[12.5px] text-muted">{d ? d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : t('activity.noDate')} · {i.title}</span>
                    </span>
                    <span className="text-[13px] font-semibold text-accent-ink">{t('activity.prepare')}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="rep-h">
        <h2 id="rep-h" className="eyebrow mb-2">{t('activity.replies')}</h2>
        <div className="border-t border-line pt-3">
          {o.replies > 0 && <p className="mb-1 text-[14.5px] font-semibold">{pl(t, 'repliesNew', o.replies)}</p>}
          <p className="text-[14px] leading-relaxed text-muted">{t('activity.repliesBody')}</p>
          <Link to="/app/inbox" className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-semibold text-accent-ink hover:underline">{t('activity.repliesCta')}<Icon name="arrowRight" size={15} /></Link>
        </div>
      </section>

      <section aria-labelledby="voice-h">
        <h2 id="voice-h" className="eyebrow mb-2">{t('activity.voice')}</h2>
        <div className="border-t border-line pt-3">
          <Segmented size="sm" label={t('activity.voice')} value={o.voice} onChange={(v) => setVoice(v as 'quiet' | 'chatty')} options={[{ value: 'quiet', label: t('activity.voiceQuiet') }, { value: 'chatty', label: t('activity.voiceChatty') }]} />
          <p className="mt-2 text-[12.5px] text-muted">{t('activity.voiceHint')}</p>
        </div>
      </section>
      <p className="sr-only">{fmtDate(o.lastActivity, locale)}</p>
    </>
  );
}
