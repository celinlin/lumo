import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import type { DiscoverCard } from '@shared/types';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { useSession } from '@/lib/session';
import { fmtDate } from '@/lib/format';
import { Button, EmptyState, ErrorState, ProgressBar, Skeleton, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { AgentMark } from '@/components/Agent';
import { SwipeDeck, type DeckHandle, type SwipeAction } from '@/features/discover/SwipeDeck';
import { JobDetailSheet } from '@/features/discover/JobDetailSheet';
import { ImportSheet } from '@/features/discover/ImportSheet';
import { SearchSheet } from '@/features/discover/SearchSheet';

interface DiscoverData {
  firstName: string;
  prefsStale: boolean;
  criteria: string[];
  counts: { available: number; newToday: number; toReview: number; actionRequired: number; preparing: number; swipedToday: number; saved: number; applied: number; interviews: number };
  deadlines: { id: string; at: string; kind: string | null; applicationId: string; company: string; title: string }[];
  completeness: number;
  cards: DiscoverCard[];
}

const LIMIT = 12;
const REASONS = ['not_interested_role', 'location', 'salary', 'company', 'seniority', 'contract', 'other'] as const;

function RoundAction({ label, onClick, size = 'md', tone = 'plain', icon, shortcut, disabled }: { label: string; onClick: () => void; size?: 'sm' | 'md' | 'lg'; tone?: 'plain' | 'pass' | 'like' | 'save'; icon: string; shortcut?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-keyshortcuts={shortcut}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        'grid shrink-0 place-items-center rounded-full transition-all duration-200 ease-out active:scale-90 disabled:opacity-35 disabled:active:scale-100',
        size === 'sm' && 'h-11 w-11',
        size === 'md' && 'h-[52px] w-[52px]',
        size === 'lg' && 'h-16 w-16',
        tone === 'plain' && 'bg-surface text-ink/70 ring-1 ring-line hover:text-ink hover:ring-ink/25',
        tone === 'save' && 'bg-surface text-iris-ink ring-1 ring-line hover:bg-lavender',
        tone === 'pass' && 'bg-surface text-coral-ink shadow-card ring-1 ring-line hover:bg-coral/15',
        tone === 'like' && 'bg-iris text-white shadow-[0_14px_30px_-12px_rgb(var(--iris)/0.9)] hover:brightness-110',
      )}
    >
      <Icon name={icon} size={size === 'lg' ? 26 : size === 'md' ? 22 : 19} strokeWidth={tone === 'pass' || tone === 'like' ? 2.3 : 1.9} filled={tone === 'like'} />
    </button>
  );
}

function DeckSkeleton() {
  return (
    <div className="relative h-full w-full" role="status" aria-busy="true">
      <div className="absolute inset-0 translate-y-8 scale-[.91] rounded-[28px] bg-surface/70 ring-1 ring-line/60" />
      <div className="absolute inset-0 translate-y-4 scale-[.955] rounded-[28px] bg-surface/80 ring-1 ring-line/60" />
      <div className="absolute inset-0 overflow-hidden rounded-[28px] bg-surface p-6 ring-1 ring-line/70">
        <div className="flex gap-3"><Skeleton className="h-12 w-12 !rounded-[14px]" /><div className="flex-1 space-y-2 pt-1"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-1/3" /></div></div>
        <Skeleton className="mt-8 h-8 w-5/6" /><Skeleton className="mt-2 h-8 w-2/3" />
        <Skeleton className="mt-5 h-4 w-3/4" />
        <Skeleton className="absolute inset-x-6 bottom-6 h-20" />
      </div>
    </div>
  );
}

export default function Discover() {
  const { t, locale } = useI18n();
  const { me, refresh: refreshMe } = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const deckRef = useRef<DeckHandle>(null);
  const { data, error, loading, reload } = useAsync(() => api.get<DiscoverData>(`/api/discover?limit=${LIMIT}`), []);

  const [cards, setCards] = useState<DiscoverCard[]>([]);
  const [dropSize, setDropSize] = useState(0);
  const [swiped, setSwiped] = useState(0);
  const [history, setHistory] = useState<{ card: DiscoverCard; action: SwipeAction }[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [search, setSearch] = useState<{ open: boolean; mode: 'search' | 'saved'; q: string }>({ open: false, mode: 'search', q: '' });
  const [searchDraft, setSearchDraft] = useState('');
  const openSearch = (q = '') => setSearch({ open: true, mode: 'search', q });
  const [whyNot, setWhyNot] = useState<string | null>(null);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [refreshing, setRefreshing] = useState(false);
  const fetchingMore = useRef(false);
  const deckBox = useRef<HTMLDivElement>(null);
  const [deckH, setDeckH] = useState<number | null>(null);

  // Mobile: size the deck to the real viewport so the action bar stays in the thumb zone above the bottom nav.
  useLayoutEffect(() => {
    const fit = () => {
      if (!deckBox.current || window.innerWidth >= 1024) return setDeckH(null);
      const top = deckBox.current.getBoundingClientRect().top + window.scrollY;
      const avail = window.innerHeight - top - 84 /* action bar */ - 88 /* bottom nav */;
      setDeckH(Math.max(340, Math.min(580, avail)));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [loading, !!data]);

  useEffect(() => {
    if (!data) return;
    setCards(data.cards);
    setDropSize((n) => n || data.cards.length);
    setSwiped(data.counts.swipedToday);
  }, [data]);

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  useEffect(() => {
    if (!whyNot) return;
    const tm = setTimeout(() => setWhyNot(null), 7000);
    return () => clearTimeout(tm);
  }, [whyNot]);

  // Top up quietly when the stack runs low.
  useEffect(() => {
    if (loading || !data || cards.length > 2 || fetchingMore.current) return;
    fetchingMore.current = true;
    api.get<DiscoverData>(`/api/discover?limit=${LIMIT}`)
      .then((d) => setCards((cur) => [...cur, ...d.cards.filter((c) => !cur.some((x) => x.id === c.id) && !history.some((h) => h.card.id === c.id))]))
      .catch(() => {})
      .finally(() => { setTimeout(() => (fetchingMore.current = false), 4000); });
  }, [cards.length, loading, data, history]);

  const decide = useCallback(
    async (card: DiscoverCard, action: SwipeAction) => {
      setCards((cs) => cs.filter((c) => c.id !== card.id));
      setHistory((h) => [...h.slice(-19), { card, action }]);
      setSwiped((n) => n + 1);
      setWhyNot(action === 'pass' ? card.id : null);
      try {
        const r = await api.post<{ applicationId: string | null }>('/api/swipe', { jobId: card.id, action });
        if (action === 'like') {
          toast.push({ title: t('discover.likedTitle'), body: t('discover.likedBody'), tone: 'success', action: { label: t('discover.see'), onClick: () => navigate(r.applicationId ? `/app/apply/${r.applicationId}` : '/app/apply') } });
          refreshMe();
        } else if (action === 'save') toast.push({ title: t('discover.savedTitle') });
      } catch {
        setCards((cs) => [card, ...cs.filter((c) => c.id !== card.id)]);
        setHistory((h) => h.filter((x) => x.card.id !== card.id));
        setSwiped((n) => Math.max(0, n - 1));
        setWhyNot(null);
        toast.push({ title: t('discover.swipeError'), tone: 'error' });
      }
    },
    [t, toast, navigate, refreshMe],
  );

  const undo = useCallback(async () => {
    const last = history[history.length - 1];
    if (!last) {
      toast.push({ title: t('discover.nothingToUndo') });
      return;
    }
    try {
      const r = await api.post<{ card: DiscoverCard | null }>('/api/swipe/undo');
      const card = r.card || last.card;
      setHistory((h) => h.slice(0, -1));
      setCards((cs) => [card, ...cs.filter((c) => c.id !== card.id)]);
      setSwiped((n) => Math.max(0, n - 1));
      setWhyNot(null);
      toast.push({ title: t('discover.undone') });
      if (last.action === 'like') refreshMe();
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setHistory([]);
      toast.push({ title: t('discover.nothingToUndo') });
    }
  }, [history, t, toast, refreshMe]);

  const act = useCallback((a: SwipeAction) => {
    const top = cards[0];
    if (!top) return;
    if (deckRef.current) deckRef.current.decide(a);
    else decide(top, a);
  }, [cards, decide]);

  // Keyboard: ← pass · → prepare · ↑ save · Enter details · Backspace undo
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (detailId || importOpen || search.open) return;
      const el = e.target as HTMLElement;
      if (el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); act('pass'); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); act('like'); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); act('save'); }
      else if (e.key === 'Enter' && el?.tagName !== 'BUTTON' && el?.tagName !== 'A') { if (cards[0]) { e.preventDefault(); setDetailId(cards[0].id); } }
      else if (e.key === 'Backspace') { e.preventDefault(); undo(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [act, undo, cards, detailId, importOpen, search.open]);

  const sendReason = async (jobId: string, reason: string) => {
    setWhyNot(null);
    try { await api.post('/api/swipe/reason', { jobId, reason }); toast.push({ title: t('discover.thanks') }); } catch {}
  };

  const doRefresh = async () => {
    setRefreshing(true);
    try {
      await api.post('/api/jobs/refresh');
      toast.push({ title: t('discover.refreshing'), body: t('discover.refreshBody') });
      setTimeout(() => { reload(true); setRefreshing(false); }, 6000);
    } catch {
      setRefreshing(false);
      toast.push({ title: t('common.error'), tone: 'error' });
    }
  };

  const onImported = (card: DiscoverCard, merged: boolean, applicationId?: string | null) => {
    if (applicationId) {
      toast.push({ title: t('discover.alreadyApplying'), action: { label: t('discover.see'), onClick: () => navigate(`/app/apply/${applicationId}`) } });
      return;
    }
    setCards((cs) => [card, ...cs.filter((c) => c.id !== card.id)]);
    toast.push({ title: t(merged ? 'discover.importMerged' : 'discover.importDone'), tone: 'success' });
  };

  const fromDetail = (a: SwipeAction) => {
    const id = detailId;
    setDetailId(null);
    const card = cards.find((c) => c.id === id);
    if (!card) return;
    if (cards[0]?.id === id && deckRef.current) setTimeout(() => deckRef.current?.decide(a), 260);
    else decide(card, a);
  };

  const counts = data?.counts;
  const name = data?.firstName || me?.user.name.split(' ')[0] || '';
  const n = dropSize;
  const sessionN = Math.max(LIMIT, Math.min(swiped, 99));
  const sessionPct = Math.min(100, (swiped / sessionN) * 100);
  const deadline = data?.deadlines[0];

  const headlineNum = n === 0 ? t('discover.headlineNone') : n === 1 ? t('discover.headlineOne') : t('discover.headlineMany', { n });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 md:pt-10 lg:px-10">
      {!online && <p role="status" className="mb-3 rounded-full bg-coral/25 px-4 py-2 text-center text-[13px] font-medium text-coral-ink">{t('discover.offline')}</p>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-16">
        {/* ── Editorial greeting ── */}
        <section aria-labelledby="drop-title" className="lg:sticky lg:top-10 lg:pt-6">
          <p className="eyebrow mb-2 flex items-center gap-2 lg:mb-5">
            <span className="h-1.5 w-1.5 rounded-full bg-iris" aria-hidden />
            {t('discover.eyebrow')} · {fmtDate(new Date().toISOString(), locale, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          {loading && !data ? (
            <div className="space-y-3"><Skeleton className="h-8 w-2/3 lg:h-14" /><Skeleton className="h-8 w-1/2 lg:h-14" /></div>
          ) : (
            <h1 id="drop-title" className="font-display text-[22px] font-extrabold leading-[1.1] tracking-[-0.025em] sm:text-[32px] lg:text-[60px] lg:leading-[0.98] lg:tracking-[-0.03em]">
              <span className="text-muted">{name ? t('discover.hello', { name }) : t('discover.helloNoName')}</span>{' '}
              <span className="serif-accent text-iris-ink">{headlineNum}</span>{' '}
              <span>{n === 0 ? t('discover.headlineNoneRest') : t('discover.headlineRest')}</span>
            </h1>
          )}

          {counts && (counts.toReview > 0 || counts.actionRequired > 0 || counts.preparing > 0 || deadline || data?.prefsStale) && (
            <div className="scrollbar-none -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:mt-8 lg:flex-wrap lg:px-0">
              {counts.toReview > 0 && (
                <Link to="/app/apply" className="chip shrink-0 !border-transparent !bg-lavender !text-iris-ink">
                  <Icon name="apply" size={15} strokeWidth={2.2} />{t('discover.toReview', { n: counts.toReview })}
                </Link>
              )}
              {counts.actionRequired > 0 && (
                <Link to="/app/activity" className="chip shrink-0 !border-transparent !bg-coral/25 !text-coral-ink">
                  <span className="h-1.5 w-1.5 rounded-full bg-coral-ink" aria-hidden />{t('discover.actions', { n: counts.actionRequired, s: counts.actionRequired > 1 ? 's' : '' })}
                </Link>
              )}
              {counts.preparing > 0 && (
                <Link to="/app/apply" className="chip shrink-0">
                  <AgentMark state="preparing" size={16} label="" />{t('discover.preparing', { n: counts.preparing })}
                </Link>
              )}
              {data?.prefsStale && (
                <Link to="/app/settings" className="chip shrink-0 !border-dashed" title={t('discover.prefsReminder')}>
                  <Icon name="target" size={15} />{t('discover.prefsReminderCta')} · <span className="max-w-[180px] truncate font-normal text-muted lg:max-w-none">{t('discover.prefsReminder')}</span>
                </Link>
              )}
              {deadline && (
                <Link to={`/app/interviews/${deadline.id}`} className="chip shrink-0 !border-transparent !bg-lime !text-lime-ink">
                  <Icon name="calendar" size={15} />{deadline.company} · {fmtDate(deadline.at, locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </Link>
              )}
            </div>
          )}

          {/* Desktop: search is the n°1 action, always one keystroke away */}
          <form
            role="search"
            onSubmit={(e) => { e.preventDefault(); openSearch(searchDraft); }}
            className="mt-10 hidden max-w-md lg:flex"
          >
            <label className="field flex flex-1 items-center gap-2 !rounded-r-none !py-2.5">
              <Icon name="discover" size={18} className="text-muted" />
              <span className="sr-only">{t('discover.searchLabel')}</span>
              <input value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} placeholder={t('discover.searchPlaceholder')} className="min-w-0 flex-1 bg-transparent outline-none" type="search" />
            </label>
            <Button type="submit" variant="ink" className="!h-auto !rounded-l-none !rounded-r-xl">{t('discover.searchCta')}</Button>
          </form>

          {counts && (
            <div className="mt-6 hidden max-w-md lg:block">
              <p className="eyebrow mb-2.5">{t('discover.spaceTitle')}</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { n: counts.saved, label: t('discover.spaceSaved'), empty: t('discover.spaceSavedEmpty'), onClick: () => setSearch({ open: true, mode: 'saved', q: '' }) },
                  { n: counts.applied, label: t('discover.spaceApplied'), empty: t('discover.spaceAppliedEmpty'), to: '/app/apply' },
                  { n: counts.interviews, label: t('discover.spaceInterviews'), empty: t('discover.spaceInterviewsEmpty'), to: '/app/activity' },
                ].map((x) => {
                  const inner = x.n > 0
                    ? <><span className="block font-display text-[22px] font-extrabold tabular leading-none">{x.n}</span><span className="mt-1 block text-[12px] text-muted">{x.label}</span></>
                    : <span className="block text-[12.5px] font-medium leading-snug text-ink/80">{x.empty} <Icon name="arrowRight" size={13} className="inline" /></span>;
                  const cls = clsx('block min-h-[72px] rounded-2xl p-3 text-left ring-1 ring-line/70 transition hover:ring-ink/25', x.n > 0 ? 'bg-surface' : 'bg-transparent');
                  return x.to ? <Link key={x.label} to={x.to} className={cls}>{inner}</Link> : <button key={x.label} onClick={x.onClick} className={cls}>{inner}</button>;
                })}
              </div>
            </div>
          )}

          {/* Desktop-only secondary block: calm session progress + tools */}
          <div className="mt-8 hidden max-w-md lg:block">
            <div className="flex items-baseline justify-between">
              <p className="text-[13px] font-semibold">{t('discover.session')}</p>
              <p className="font-display text-[13px] font-bold tabular text-muted">{t('discover.sessionProgress', { x: Math.min(swiped, sessionN), n: sessionN })}</p>
            </div>
            <ProgressBar value={sessionPct} tone="lime" className="mt-2 !h-1.5" label={t('discover.session')} />
            {swiped >= sessionN && <p className="mt-2 text-[13px] text-muted">{t('discover.sessionDone')}</p>}
            <div className="mt-8 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" icon={<Icon name="plus" size={16} />} onClick={() => setImportOpen(true)}>{t('discover.addOffer')}</Button>
              <Button variant="ghost" size="sm" loading={refreshing} icon={<Icon name="refresh" size={16} />} onClick={doRefresh}>{t('discover.refresh')}</Button>
            </div>
            <p className="mt-8 text-[12px] leading-relaxed text-muted">{t('discover.keyboardHint')}</p>
          </div>
        </section>

        {/* ── Deck ── */}
        <section aria-label={t('discover.deckLabel')} className="flex flex-col">
          <div className="mb-2.5 flex items-center gap-3 lg:hidden">
            <ProgressBar value={sessionPct} tone="lime" className="!h-1" label={t('discover.session')} />
            <span className="shrink-0 font-display text-[12px] font-bold tabular text-muted">{t('discover.sessionProgress', { x: Math.min(swiped, sessionN), n: sessionN })}</span>
            <button onClick={() => openSearch()} aria-label={t('discover.searchOpen')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 ring-line"><Icon name="discover" size={17} /></button>
            <button onClick={() => setSearch({ open: true, mode: 'saved', q: '' })} aria-label={t('discover.savedListTitle')} className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 ring-line">
              <Icon name="bookmark" size={16} />
              {!!counts?.saved && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-iris px-1 text-[10px] font-bold text-white">{counts.saved}</span>}
            </button>
            <button onClick={() => setImportOpen(true)} aria-label={t('discover.addOffer')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 ring-line"><Icon name="plus" size={17} /></button>
          </div>

          <div ref={deckBox} style={deckH ? { height: deckH } : undefined} className="relative mx-auto h-[460px] w-full max-w-[440px] lg:h-[600px]">
            {error && !data ? (
              <div className="grid h-full place-items-center"><ErrorState onRetry={() => reload()} /></div>
            ) : loading && !data ? (
              <DeckSkeleton />
            ) : cards.length === 0 ? (
              <div className="grid h-full place-items-center rounded-[28px] border border-dashed border-line">
                <EmptyState
                  title={t('discover.emptyTitle')}
                  body={t('discover.emptyBody')}
                  art={<AgentMark state="searching" size={56} />}
                  action={
                    <div className="flex flex-col items-center gap-2">
                      <div className="flex flex-wrap justify-center gap-2">
                        <Button size="sm" loading={refreshing} icon={<Icon name="refresh" size={16} />} onClick={doRefresh}>{t('discover.refresh')}</Button>
                        <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onClick={() => setImportOpen(true)}>{t('discover.addOffer')}</Button>
                      </div>
                      <Link to="/app/settings" className="link mt-2 text-[13.5px]">{t('discover.editPrefs')}</Link>
                    </div>
                  }
                />
              </div>
            ) : (
              <SwipeDeck ref={deckRef} cards={cards} dense={!!deckH && deckH < 450} onDecided={decide} onInfo={(c) => setDetailId(c.id)} />
            )}

            <AnimatePresence>
              {whyNot && (
                <motion.div
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="absolute inset-x-3 bottom-3 z-30 rounded-2xl bg-ink/95 p-3 text-bg shadow-lift backdrop-blur"
                  role="group"
                  aria-label={t('discover.whyNot')}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-[12.5px] font-semibold opacity-80">{t('discover.whyNot')}</p>
                    <button onClick={() => setWhyNot(null)} aria-label={t('common.close')} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white/10"><Icon name="x" size={14} /></button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {REASONS.map((r) => (
                      <button key={r} onClick={() => sendReason(whyNot, r)} className="rounded-full bg-white/10 px-3 py-1.5 text-[12.5px] font-semibold hover:bg-white/20">{t(`discover.reason_${r}`)}</button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Thumb-zone action bar */}
          <div className="mx-auto mt-4 flex w-full max-w-[440px] items-center justify-between px-1 sm:justify-center sm:gap-4" role="toolbar" aria-label={t('discover.deckLabel')}>
            <RoundAction label={t('discover.undo')} icon="undo" size="sm" onClick={undo} shortcut="Backspace" disabled={!history.length} />
            <RoundAction label={t('discover.pass')} icon="x" size="lg" tone="pass" onClick={() => act('pass')} shortcut="ArrowLeft" disabled={!cards.length} />
            <RoundAction label={t('discover.save')} icon="bookmark" size="md" tone="save" onClick={() => act('save')} shortcut="ArrowUp" disabled={!cards.length} />
            <RoundAction label={t('discover.likeLong')} icon="heart" size="lg" tone="like" onClick={() => act('like')} shortcut="ArrowRight" disabled={!cards.length} />
            <RoundAction label={t('discover.info')} icon="info" size="sm" onClick={() => cards[0] && setDetailId(cards[0].id)} shortcut="Enter" disabled={!cards.length} />
          </div>
        </section>
      </div>

      <SearchSheet open={search.open} mode={search.mode} initialQuery={search.q} onClose={() => { setSearch((x) => ({ ...x, open: false })); reload(); }} onOpenJob={(id) => setDetailId(id)} />
      <JobDetailSheet jobId={detailId} onClose={() => setDetailId(null)} onDecide={cards.some((c) => c.id === detailId) ? fromDetail : undefined} />
      <ImportSheet open={importOpen} onClose={() => setImportOpen(false)} onImported={onImported} />
    </div>
  );
}
