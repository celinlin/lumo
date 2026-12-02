import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import clsx from 'clsx';
import { Page } from '@/components/AppShell';
import { AgentMark } from '@/components/Agent';
import { Icon } from '@/components/Icon';
import { Button, ErrorState, Loading, Segmented, Skeleton, useToast, Badge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { useSession } from '@/lib/session';
import { relTime } from '@/lib/format';
import { Tracker } from '@/features/activity/Tracker';
import { dayLabel, localDate, toDate } from '@/features/activity/status';

interface AgentStatusResp {
  paused: boolean;
  running: { id: string; type: string; state: string; label: string; company: string | null; title: string | null; link: string | null; retrying: boolean }[];
  blocked: { id: string; company: string; title: string; action: string; link: string; updatedAt: string }[];
  done: { id: string; title: string; detail: string | null; link: string | null; createdAt: string }[];
  upcoming: { id: string; scheduledAt: string | null; kind: string | null; company: string; title: string }[];
}
interface FeedItem { id: string; kind: string; title: string; detail: string | null; state: 'running' | 'done' | 'blocked' | 'info'; link: string | null; createdAt: string }

export default function Activity() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'tracker' ? 'tracker' : 'agent';
  return (
    <Page
      eyebrow={t('activity.eyebrow')}
      title={t('activity.title')}
      actions={<Segmented label="activity-tab" value={tab} onChange={(v) => setParams(v === 'tracker' ? { tab: 'tracker' } : {}, { replace: true })} options={[{ value: 'agent', label: t('activity.tabAgent') }, { value: 'tracker', label: t('activity.tabTracker') }]} />}
      wide={tab === 'tracker'}
    >
      {tab === 'agent' ? <AgentView /> : <Tracker />}
    </Page>
  );
}

function AgentView() {
  const { t, locale } = useI18n();
  const { me, refresh } = useSession();
  const toast = useToast();
  const status = useAsync(() => api.get<AgentStatusResp>('/api/agent/status'), [], { pollMs: 6000 });
  const [feed, setFeed] = useState<FeedItem[] | null>(null);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const feedQ = useAsync(async () => {
    const r = await api.get<{ items: FeedItem[]; nextBefore: string | null }>('/api/activity?limit=30');
    setFeed(r.items);
    setNextBefore(r.nextBefore);
    return r;
  }, [], { pollMs: 10000 });
  const [busy, setBusy] = useState(false);
  const paused = status.data?.paused ?? me?.agent.paused ?? false;

  const togglePause = async () => {
    setBusy(true);
    try {
      await api.post('/api/agent/pause', { paused: !paused });
      toast.push({ title: !paused ? t('activity.pausedToast') : t('activity.resumedToast'), tone: 'success' });
      await Promise.all([status.reload(true), refresh()]);
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const loadMore = async () => {
    if (!nextBefore) return;
    const r = await api.get<{ items: FeedItem[]; nextBefore: string | null }>(`/api/activity?limit=30&before=${encodeURIComponent(nextBefore)}`);
    setFeed((f) => [...(f || []), ...r.items]);
    setNextBefore(r.nextBefore);
  };

  const s = status.data;
  const agentState = paused ? 'paused' : me?.agent.state || 'idle';

  // group feed by day
  const groups: { label: string; items: FeedItem[] }[] = [];
  for (const it of feed || []) {
    const d = toDate(it.createdAt) || new Date();
    const label = dayLabel(d, locale, t);
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.items.push(it);
    else groups.push({ label, items: [it] });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-6">
        {/* Agent hero */}
        <section className={clsx('relative overflow-hidden rounded-xl3 p-6 md:p-8', paused ? 'bg-raised' : 'bg-ink text-bg')} aria-live="polite">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <AgentMark state={agentState as any} size={72} />
            <div className="min-w-0 flex-1">
              <p className={clsx('eyebrow', !paused && '!text-bg/60')}>{me?.agent.text}</p>
              <h2 className="mt-1 font-display text-2xl font-extrabold leading-tight md:text-[28px]">{paused ? t('activity.pausedTitle') : me?.agent.text || t('common.agentIdle')}</h2>
              <p className={clsx('mt-1.5 max-w-lg text-[14.5px]', paused ? 'text-muted' : 'text-bg/70')}>{paused ? t('activity.pausedBody') : t('activity.activeBody')}</p>
            </div>
            <Button variant={paused ? 'primary' : 'lime'} onClick={togglePause} loading={busy} icon={<Icon name={paused ? 'play' : 'pause'} size={16} />}>
              {paused ? t('activity.resume') : t('activity.pause')}
            </Button>
          </div>
        </section>

        {status.error && !s ? (
          <ErrorState onRetry={() => status.reload()} />
        ) : !s ? (
          <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36" />)}</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            <Column title={t('activity.running')} tone="iris" count={s.running.length} empty={t('activity.runningEmpty')}>
              {s.running.map((r) => (
                <li key={r.id} className="flex items-start gap-3">
                  <AgentMark state="preparing" size={22} label="" />
                  <div className="min-w-0 text-[13.5px]">
                    <p className="font-semibold">{r.label}</p>
                    {r.company && <p className="truncate text-muted">{r.company}{r.title ? ` · ${r.title}` : ''}</p>}
                    {r.retrying && <Badge tone="outline" className="mt-1">{t('activity.retrying')}</Badge>}
                  </div>
                </li>
              ))}
            </Column>
            <Column title={t('activity.blocked')} tone="coral" count={s.blocked.length} empty={t('activity.blockedEmpty')}>
              {s.blocked.map((b) => (
                <li key={b.id} className="rounded-xl bg-coral/15 p-3">
                  <p className="text-[13.5px] font-semibold">{b.company.replace(/\s*\(d[ée]mo\)/i, '')} · <span className="font-medium text-muted">{b.title}</span></p>
                  <p className="mt-1 text-[13px] leading-snug text-coral-ink">{b.action}</p>
                  <Link to={b.link} className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-ink underline underline-offset-4">{t('activity.resolve')} <Icon name="arrowRight" size={14} /></Link>
                </li>
              ))}
            </Column>
            <Column title={t('activity.done')} tone="forest" count={s.done.length} empty={t('activity.doneEmpty')}>
              {s.done.map((d) => (
                <li key={d.id} className="flex items-start gap-2.5 text-[13.5px]">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-forest/15 text-forest"><Icon name="check" size={13} strokeWidth={2.4} /></span>
                  <div className="min-w-0">
                    {d.link ? <Link to={d.link} className="font-semibold hover:underline">{d.title}</Link> : <p className="font-semibold">{d.title}</p>}
                    <p className="text-[12px] text-muted">{relTime(d.createdAt, locale)}</p>
                  </div>
                </li>
              ))}
            </Column>
          </div>
        )}

        {/* Feed */}
        <section aria-labelledby="feed-h">
          <h2 id="feed-h" className="mb-3 font-display text-[22px] font-extrabold">{t('activity.feed')}</h2>
          {feedQ.error && !feed ? (
            <ErrorState onRetry={() => feedQ.reload()} />
          ) : !feed ? (
            <Loading />
          ) : feed.length === 0 ? (
            <div className="card p-6 text-[14.5px] text-muted">{t('activity.feedEmpty')} <Link to="/app/discover" className="link">{t('common.discover')}</Link></div>
          ) : (
            <div className="space-y-6">
              {groups.map((g) => (
                <div key={g.label}>
                  <p className="eyebrow mb-2 first-letter:uppercase">{g.label}</p>
                  <ol className="card divide-y divide-line/70">
                    <AnimatePresence initial={false}>
                      {g.items.map((it) => (
                        <motion.li key={it.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-3 p-4">
                          <FeedDot state={it.state} />
                          <div className="min-w-0 flex-1">
                            <p className="text-[14.5px] font-semibold leading-snug">{it.link ? <Link to={it.link} className="hover:underline">{it.title}</Link> : it.title}</p>
                            {it.detail && <p className="mt-0.5 text-[13.5px] leading-snug text-muted">{it.detail}</p>}
                          </div>
                          <time className="shrink-0 pt-0.5 text-[12px] text-muted tabular">{toDate(it.createdAt)?.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</time>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ol>
                </div>
              ))}
              {nextBefore && <Button variant="secondary" size="sm" onClick={loadMore}>{t('activity.loadMore')}</Button>}
            </div>
          )}
        </section>
      </div>

      {/* Side column */}
      <aside className="space-y-4">
        <section className="card p-5" aria-labelledby="up-h">
          <h2 id="up-h" className="font-display text-lg font-extrabold">{t('activity.upcoming')}</h2>
          {!s ? <Skeleton className="mt-3 h-16" /> : s.upcoming.length === 0 ? (
            <p className="mt-2 text-[13.5px] text-muted">—</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {s.upcoming.map((i) => {
                const d = localDate(i.scheduledAt);
                return (
                  <li key={i.id}>
                    <Link to={`/app/interviews/${i.id}`} className="flex items-center gap-3 rounded-2xl bg-lime/60 p-3 text-lime-ink transition hover:bg-lime">
                      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-surface/70 text-center leading-none text-ink">
                        {d ? (<span><span className="block font-display text-lg font-extrabold">{d.getDate()}</span><span className="text-[10px] font-semibold uppercase">{d.toLocaleDateString(locale, { month: 'short' })}</span></span>) : <Icon name="calendar" size={18} />}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-bold">{i.company.replace(/\s*\(d[ée]mo\)/i, '')}</p>
                        <p className="truncate text-[12.5px] opacity-80">{d ? d.toLocaleString(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : t('activity.noDate')} · {i.title}</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <Link to="/app/inbox" className="card group block p-5 transition hover:border-ink/25">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-lavender text-iris-ink"><Icon name="mail" size={19} /></span>
            <p className="font-display text-[15.5px] font-bold">{t('activity.inboxLink')}</p>
          </div>
          <p className="mt-2 text-[13.5px] text-muted">{t('activity.inboxHint')}</p>
        </Link>
      </aside>
    </div>
  );
}

function FeedDot({ state }: { state: FeedItem['state'] }) {
  return (
    <span className={clsx('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', state === 'done' && 'bg-forest', state === 'blocked' && 'bg-coral', state === 'running' && 'animate-pulse bg-iris', state === 'info' && 'bg-muted')} aria-hidden />
  );
}

function Column({ title, tone, count, empty, children }: { title: string; tone: 'iris' | 'coral' | 'forest'; count: number; empty: string; children: React.ReactNode }) {
  return (
    <section className="card p-4" aria-label={title}>
      <div className="mb-3 flex items-center gap-2">
        <span className={clsx('h-2 w-2 rounded-full', tone === 'iris' && 'bg-iris', tone === 'coral' && 'bg-coral', tone === 'forest' && 'bg-forest')} />
        <h3 className="font-display text-[15px] font-extrabold">{title}</h3>
        <span className="ml-auto text-[12px] font-semibold text-muted tabular">{count}</span>
      </div>
      {count === 0 ? <p className="text-[13px] leading-snug text-muted">{empty}</p> : <ul className="space-y-3">{children}</ul>}
    </section>
  );
}
