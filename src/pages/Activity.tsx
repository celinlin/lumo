import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { Icon } from '@/components/Icon';
import { Mascot, type Pose } from '@/components/Mascot';
import { POSE_OF } from '@/components/Agent';
import { Button, ErrorState, ListRow, Segmented, Skeleton, useToast } from '@/components/ui';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { useSession } from '@/lib/session';
import { relTime } from '@/lib/format';
import { dayLabel, localDate, toDate } from '@/features/activity/status';
import { ProgressView, type ProgressResp } from '@/features/progress/ProgressView';
import { InboxView } from '@/pages/Inbox';

/**
 * « Lumo » — the companion's space. Not a dashboard: one sentence about the real state, then only what needs the
 * user (blocked dossiers, recruiter replies, dossiers to validate, new offers, interviews, one question), then a short
 * weekly note and the journal. Sub-views: /app/lumo/replies (recruiter emails) and /app/lumo/week (weekly recap).
 */
interface Overview {
  paused: boolean; lastActivity: string | null; voice: 'quiet' | 'chatty';
  week: { analysed: number; merged: number; relevant: number; prepared: number; sent: number; responses: number };
  blocked: { id: string; company: string; title: string; action: string | null; link: string }[];
  upcoming: { id: string; scheduledAt: string | null; kind: string | null; company: string; title: string }[];
  replies: number; toReview: number;
}
interface Recap { discovered: number; prepared: number; quiet?: boolean; timeSaved: { minutes: number } ; sentConfirmed: number; sentDeclared: number; responses: number; screened: number }
interface Item { id: string; kind: string; title: string; detail: string | null; state: 'running' | 'done' | 'blocked' | 'info'; link: string | null; createdAt: string }

const KIND_ICON: Record<string, string> = {
  scout: 'search', prepare: 'file', apply: 'send', inbox: 'mail', email: 'mail', interview: 'calendar', import: 'upload', cv: 'upload', profile: 'profile',
};
const clean = (s: string) => s.replace(/\s*\(d[ée]mo\)/gi, '');
/** "_1" / "_n" keys: real singular/plural instead of "dossier(s)". */
const pl = (t: (k: string, v?: any) => string, key: string, n: number, v: Record<string, any> = {}) => t(`activity.${key}_${n === 1 ? '1' : 'n'}`, { n, ...v });
const VIEWS = ['now', 'replies', 'week'] as const;
type View = (typeof VIEWS)[number];
const SOON_MS = 3 * 864e5;

export default function LumoSpace() {
  const { t, locale } = useI18n();
  const params = useParams();
  const view: View = VIEWS.includes(params.view as View) ? (params.view as View) : 'now';
  const { me, refresh } = useSession();
  const toast = useToast();
  const ov = useAsync(() => api.get<Overview>('/api/activity/overview'), [], { pollMs: 20000 });
  const o = ov.data;
  const [busy, setBusy] = useState(false);

  const paused = o?.paused ?? me?.agent.paused ?? false;
  const searching = !!me?.search?.active;
  const replies = o?.replies ?? me?.counts.replies ?? 0;
  const ready = o?.toReview ?? me?.counts.toReview ?? 0;
  const newForYou = me?.counts.newForYou ?? 0;
  const soon = o?.upcoming.find((i) => { const d = localDate(i.scheduledAt); return d && d.getTime() - Date.now() < SOON_MS; });

  // One sentence, from real data, by priority. Lumo never claims to be searching when the scheduler is not running.
  const say = useMemo(() => {
    if (!o) return null;
    if (paused) return { text: t('activity.say_paused'), pose: 'rest' as Pose };
    if (o.blocked.length) return { text: pl(t, 'say_need', o.blocked.length), pose: 'blocked' as Pose };
    if (replies) return { text: pl(t, 'say_replies', replies), pose: 'response' as Pose };
    if (ready) return { text: pl(t, 'say_ready', ready), pose: 'wait' as Pose };
    if (soon) return { text: t('activity.say_interview', { company: clean(soon.company) }), pose: 'celebrate' as Pose };
    if (newForYou) return { text: pl(t, 'say_new', newForYou), pose: 'explore' as Pose };
    if (!o.lastActivity) return { text: searching ? t('activity.say_first_active') : t('activity.say_first_idle'), pose: 'wave' as Pose };
    return { text: searching ? t('activity.say_clear_active') : t('activity.say_clear_idle'), pose: (searching ? 'explore' : 'idle') as Pose };
  }, [o, paused, replies, ready, soon, newForYou, searching, t]);

  const sub = paused
    ? t('activity.sub_paused')
    : searching
      ? t('activity.sub_searching', { when: relTime(me?.search?.lastRunAt, locale) })
      : me?.search ? t('activity.sub_stopped') : '';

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

  const pose: Pose = say?.pose ?? POSE_OF[me?.agent.state ?? 'idle'];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6 md:pt-10 lg:px-10">
      {/* ── Lumo speaks once ── */}
      <header className="flex items-start gap-4 md:items-center md:gap-7">
        <Mascot pose={pose} size={76} className="mt-1 md:hidden" still={paused} label={me?.agent.text} />
        <Mascot pose={pose} size={132} className="hidden md:inline-grid" still={paused} label={me?.agent.text} />
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-2 flex items-center gap-2">
            <span className={clsx('h-1.5 w-1.5 rounded-full', paused ? 'bg-muted' : searching ? 'bg-pistachio' : 'bg-line')} aria-hidden />
            {paused ? t('activity.statePaused') : searching ? t('activity.stateSearching') : t('activity.stateIdle')}
          </p>
          {say ? (
            <h1 className="t-say max-w-[24ch] text-balance" aria-live="polite">{say.text}</h1>
          ) : ov.error ? (
            <h1 className="t-say">{t('common.error')}</h1>
          ) : (
            <div className="space-y-2"><Skeleton className="h-8 w-4/5 md:h-10" /><Skeleton className="h-8 w-1/2 md:h-10" /></div>
          )}
          {sub && <p className="mt-2 text-[14px] text-muted">{sub}</p>}
        </div>
      </header>

      {/* ── The three views of the space ── */}
      <nav aria-label={t('activity.views')} className="mt-6 flex gap-6 border-b border-line md:mt-9">
        <Tab to="/app/lumo" end label={t('activity.tabNow')} />
        <Tab to="/app/lumo/replies" label={t('activity.tabReplies')} count={replies} />
        <Tab to="/app/lumo/week" label={t('activity.tabWeek')} />
      </nav>

      <div className="pt-7 md:pt-9">
        {view === 'replies' ? (
          <InboxView />
        ) : view === 'week' ? (
          <ProgressView />
        ) : (
          <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-16">
            <div className="min-w-0 space-y-12">
              {ov.error && !o ? <ErrorState onRetry={() => ov.reload()} /> : <Todo o={o} replies={replies} ready={ready} newForYou={newForYou} paused={paused} searching={searching} />}
              <WeekNote />
              <Journal first={!!o && !o.lastActivity} />
            </div>
            <aside className="space-y-9 lg:sticky lg:top-10 lg:self-start">
              <Controls paused={paused} searching={searching} busy={busy} onToggle={togglePause} voice={o?.voice} onVoice={() => ov.reload(true)} />
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

function Tab({ to, label, count, end }: { to: string; label: string; count?: number; end?: boolean }) {
  return (
    <NavLink to={to} end={end} replace className={({ isActive }) => clsx('relative -mb-px flex min-h-[44px] items-center gap-1.5 border-b-2 text-[15px] transition-colors duration-120', isActive ? 'border-paprika font-semibold text-ink' : 'border-transparent font-medium text-muted hover:text-ink')}>
      {label}
      {count ? <span className="font-mono text-[11px] text-accent-ink tabular">{count}</span> : null}
    </NavLink>
  );
}

/* ── What needs the user, and nothing else ── */
function Todo({ o, replies, ready, newForYou, paused, searching }: { o?: Overview | null; replies: number; ready: number; newForYou: number; paused: boolean; searching: boolean }) {
  const { t, locale } = useI18n();
  const progress = useAsync(() => api.get<ProgressResp>('/api/progress'), []);
  if (!o) return <div className="space-y-3"><Skeleton className="h-4 w-32" /><Skeleton className="h-14" /><Skeleton className="h-14" /></div>;
  const question = progress.data?.completeness.missing[0];
  const rows: ReactNode[] = [];
  const lead = (icon: string, attention?: boolean) => (
    <span className={clsx('grid h-10 w-10 place-items-center rounded-[10px]', attention ? 'bg-accent-tint text-accent-ink' : 'bg-raised text-ink/75')}><Icon name={icon} size={18} /></span>
  );
  for (const b of o.blocked) rows.push(<ListRow key={b.id} to={b.link} tone="attention" lead={lead('flag', true)} title={t('activity.todo_need', { company: clean(b.company) })} meta={b.action || t('activity.needDefault')} trail={<span className="font-semibold text-accent-ink">{t('activity.resolve')}</span>} />);
  if (replies) rows.push(<ListRow key="replies" to="/app/lumo/replies" tone="attention" lead={lead('mail', true)} title={pl(t, 'todo_replies', replies)} meta={t('activity.todo_replies_d')} />);
  if (ready) rows.push(<ListRow key="ready" to="/app/apply" lead={lead('apply')} title={pl(t, 'todo_ready', ready)} meta={t('activity.todo_ready_d')} />);
  for (const i of o.upcoming) {
    const d = localDate(i.scheduledAt);
    rows.push(<ListRow key={i.id} to={`/app/interviews/${i.id}`} lead={lead('calendar')} title={t('activity.todo_interview', { company: clean(i.company) })}
      meta={`${d ? d.toLocaleString(locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : t('activity.noDate')} · ${i.title}`} trail={t('activity.prepare')} />);
  }
  if (newForYou) rows.push(<ListRow key="new" to="/app/discover" lead={lead('discover')} title={pl(t, 'todo_new', newForYou)} meta={t('activity.todo_new_d')} />);
  if (question) rows.push(<ListRow key="q" to="/app/profile" lead={lead('profile')} title={t(`profile.ask.${question}`)} meta={t('activity.todo_question_d')} />);

  if (!rows.length) {
    return (
      <section aria-label={t('activity.todoTitle')} className="border-y border-line py-6">
        <p className="text-[17px] font-medium">{paused ? t('activity.clear_paused') : searching ? t('activity.say_clear_active') : t('activity.say_clear_idle')}</p>
        <p className="mt-1 text-[14px] text-muted">{paused ? t('activity.clear_paused_d') : searching ? t('activity.clear_active_d') : t('activity.clear_idle_d')}</p>
      </section>
    );
  }
  return (
    <section aria-labelledby="todo-h">
      <h2 id="todo-h" className="t-label mb-3">{t('activity.todoTitle')}</h2>
      <div className="rows">{rows}</div>
    </section>
  );
}

/* ── This week, in one paragraph — no leaderboard, no score, no guilt ── */
function fmtMinutes(min: number, t: (k: string, v?: any) => string) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? t('progress.hours', { h, m: String(m).padStart(2, '0') }) : t('progress.minutes', { m });
}
function WeekNote() {
  const { t } = useI18n();
  const recap = useAsync(() => api.get<Recap>('/api/recap'), []);
  const r = recap.data;
  if (recap.error && !r) return null;
  const quiet = !!r && (r.quiet ?? r.prepared + r.discovered + r.responses === 0);
  return (
    <section aria-labelledby="week-h">
      <h2 id="week-h" className="t-label mb-3">{t('activity.weekTitle')}</h2>
      {!r ? <Skeleton className="h-20" /> : (
        <div className="border-l-[3px] border-butter pl-4">
          <p className="text-[17px] leading-relaxed">
            {quiet ? t('activity.week_quiet') : [r.discovered ? pl(t, 'wk_found', r.discovered) : null, r.prepared ? pl(t, 'wk_prepared', r.prepared) : null, r.responses ? pl(t, 'wk_replies', r.responses) : null].filter(Boolean).join(' · ')}
          </p>
          {!quiet && r.timeSaved.minutes > 0 && (
            <p className="mt-1 text-[14px] text-muted">{t('activity.week_time', { time: fmtMinutes(r.timeSaved.minutes, t) })}</p>
          )}
          <Link to="/app/lumo/week" className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-[14.5px] font-semibold text-accent-ink hover:underline">
            {t('activity.week_read')}<Icon name="arrowRight" size={15} />
          </Link>
        </div>
      )}
    </section>
  );
}

/* ── Journal: what Lumo did, grouped by day, quiet rows ── */
function Journal({ first }: { first: boolean }) {
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const [items, setItems] = useState<Item[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(false);

  const load = async (before?: string | null) => {
    try {
      const r = await api.get<{ items: Item[]; nextBefore: string | null }>(`/api/activity?limit=20${before ? `&before=${encodeURIComponent(before)}` : ''}`);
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
      <h2 id="feed-h" className="t-label mb-3">{t('activity.feed')}</h2>
      {loading ? (
        <div className="space-y-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-3/5" /></div>
      ) : error && !items.length ? (
        <ErrorState onRetry={() => load()} />
      ) : !items.length ? (
        <p className="border-t border-line pt-4 text-[15px] text-muted">{first ? t('activity.feedEmptyFirst') : t('activity.feedEmpty')}</p>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-1 text-[13px] font-semibold text-ink/70 first-letter:uppercase">{g.label}</p>
              <ul className="border-t border-line">
                <AnimatePresence initial={false}>
                  {g.items.map((it) => {
                    const time = toDate(it.createdAt)?.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
                    const row = (
                      <>
                        <Icon name={KIND_ICON[it.kind] || 'activity'} size={16} className={clsx('mt-1 shrink-0', it.state === 'blocked' ? 'text-accent-ink' : 'text-muted')} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] leading-snug">{clean(it.title)}</span>
                          {it.detail && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{clean(it.detail)}</span>}
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1 pt-0.5">
                          <span className="font-mono text-[11px] tabular text-muted">{time}</span>
                          {it.state === 'running' && <span className="inline-flex items-center gap-1 text-[11.5px] text-muted"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ochre" />{t('activity.running')}</span>}
                          {it.state === 'blocked' && <span className="text-[11.5px] font-semibold text-accent-ink">{t('activity.blockedTag')}</span>}
                        </span>
                      </>
                    );
                    return (
                      <motion.li key={it.id} className="border-b border-line" initial={reduce ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                        {it.link ? <Link to={it.link} className="flex min-h-[52px] items-start gap-3 py-3 transition-colors hover:bg-raised/40">{row}</Link> : <div className="flex min-h-[52px] items-start gap-3 py-3">{row}</div>}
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

/* ── Controls: pause/resume the search, how chatty Lumo is ── */
function Controls({ paused, searching, busy, onToggle, voice, onVoice }: { paused: boolean; searching: boolean; busy: boolean; onToggle: () => void; voice?: 'quiet' | 'chatty'; onVoice: () => void }) {
  const { t } = useI18n();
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
      <section aria-labelledby="ctl-h">
        <h2 id="ctl-h" className="t-label mb-3">{t('activity.searchTitle')}</h2>
        <div className="border-t border-line pt-3">
          <p className="text-[15px] font-medium">{paused ? t('activity.searchPaused') : searching ? t('activity.searchOn') : t('activity.searchOff')}</p>
          <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{paused ? t('activity.pausedHint') : t('activity.searchHint')}</p>
          <Button className="mt-4" variant={paused ? 'primary' : 'secondary'} size="sm" loading={busy} onClick={onToggle} icon={<Icon name={paused ? 'play' : 'pause'} size={15} />}>
            {paused ? t('activity.resume') : t('activity.pause')}
          </Button>
        </div>
      </section>
      {voice && (
        <section aria-labelledby="voice-h">
          <h2 id="voice-h" className="t-label mb-3">{t('activity.voice')}</h2>
          <div className="border-t border-line pt-3">
            <Segmented size="sm" label={t('activity.voice')} value={voice} onChange={(v) => setVoice(v as 'quiet' | 'chatty')} options={[{ value: 'quiet', label: t('activity.voiceQuiet') }, { value: 'chatty', label: t('activity.voiceChatty') }]} />
            <p className="mt-2 text-[13px] text-muted">{t('activity.voiceHint')}</p>
          </div>
        </section>
      )}
    </>
  );
}
