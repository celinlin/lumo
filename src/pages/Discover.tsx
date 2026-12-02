import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { useSession } from '@/lib/session';
import { fmtDate } from '@/lib/format';
import { Button, Segmented, Skeleton, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot, type Pose } from '@/components/Mascot';
import { SwipeDeck, type DeckHandle } from '@/features/discover/SwipeDeck';
import { ListView } from '@/features/discover/ListView';
import { JobDetailSheet } from '@/features/discover/JobDetailSheet';
import { ImportSheet } from '@/features/discover/ImportSheet';
import { SearchSheet } from '@/features/discover/SearchSheet';
import { LearnedSheet } from '@/features/discover/LearnedSheet';
import { cleanCompany } from '@/features/discover/JobCard';
import type { Card, DiscoverData, SwipeAction } from '@/features/discover/types';

const LIMIT = 10;
const REASONS = ['not_interested_role', 'location', 'salary', 'company', 'seniority', 'contract', 'other'] as const;
type View = 'cards' | 'list';

function readView(): View {
  try { return localStorage.getItem('lumo.discoverView') === 'list' ? 'list' : 'cards'; } catch { return 'cards'; }
}

/** Round, tactile action buttons for the thumb zone. */
function RoundAction({ label, icon, onClick, size = 'md', tone, disabled, shortcut, text }: { label: string; icon: string; onClick: () => void; size?: 'sm' | 'md' | 'lg'; tone?: 'like' | 'pass' | 'save'; disabled?: boolean; shortcut?: string; text?: string }) {
  return (
    <motion.button
      whileTap={{ scale: 0.9 }}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-keyshortcuts={shortcut}
      className={clsx(
        'grid shrink-0 place-items-center rounded-full transition-colors disabled:opacity-35',
        size === 'sm' && 'h-11 w-11 text-muted hover:text-ink',
        size === 'md' && 'h-14 w-14 border border-ink/15 bg-surface',
        size === 'lg' && !text && 'h-[68px] w-[68px]',
        text && 'h-[60px] px-6',
        tone === 'pass' && 'border border-ink/20 bg-surface text-ink hover:border-ink/50',
        tone === 'save' && 'text-ochre hover:border-ochre/60',
        tone === 'like' && 'bg-accent text-on-accent shadow-[0_14px_28px_-14px_rgb(var(--iris))] hover:brightness-105',
      )}
    >
      <span className="inline-flex items-center gap-2">
        <Icon name={icon} size={size === 'lg' || text ? 26 : size === 'md' ? 22 : 19} strokeWidth={2} />
        {text && <span className="text-[16px] font-semibold">{text}</span>}
      </span>
    </motion.button>
  );
}

function DeckSkeleton({ line }: { line: string }) {
  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden rounded-[26px] bg-surface ring-1 ring-ink/10" role="status" aria-label={line}>
      <div className="h-28 bg-raised" />
      <div className="flex-1 space-y-3 p-6"><Skeleton className="h-8 w-5/6" /><Skeleton className="h-8 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
      <div className="flex items-center gap-3 p-6 pt-0"><Mascot pose="explore" size={64} /><p className="font-serif text-[16px] italic text-muted">{line}</p></div>
    </div>
  );
}

export default function Discover() {
  const { t, locale } = useI18n();
  const { me, refresh: refreshMe } = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const deckRef = useRef<DeckHandle>(null);
  const { data, error, loading, reload } = useAsync(() => api.get<DiscoverData>(`/api/discover?limit=${LIMIT}`), []);

  const [view, setView] = useState<View>(readView);
  const [cards, setCards] = useState<Card[]>([]);
  const [dropSize, setDropSize] = useState(0);
  const [done, setDone] = useState(0);
  const [history, setHistory] = useState<{ card: Card; action: SwipeAction }[]>([]);
  const [detail, setDetail] = useState<{ id: string; card: Card | null } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [learnedOpen, setLearnedOpen] = useState(false);
  const [search, setSearch] = useState<{ open: boolean; mode: 'search' | 'saved'; q: string }>({ open: false, mode: 'search', q: '' });
  const [searchDraft, setSearchDraft] = useState('');
  const [whyNot, setWhyNot] = useState<string | null>(null);
  const [moment, setMoment] = useState<{ company: string; appId: string | null } | null>(null);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [refreshing, setRefreshing] = useState(false);
  const deckBox = useRef<HTMLDivElement>(null);
  const [deckH, setDeckH] = useState<number | null>(null);

  const setViewPersist = (v: View) => {
    setView(v);
    try { localStorage.setItem('lumo.discoverView', v); } catch {}
  };

  // Mobile: size the deck to the real viewport so the action bar stays in the thumb zone above the bottom nav.
  useLayoutEffect(() => {
    const fit = () => {
      if (!deckBox.current || window.innerWidth >= 1024) return setDeckH(null);
      const top = deckBox.current.getBoundingClientRect().top + window.scrollY;
      const avail = window.innerHeight - top - 92 /* action bar */ - 84 /* bottom nav */;
      setDeckH(Math.max(360, Math.min(560, avail)));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [loading, !!data, view]);

  useEffect(() => {
    if (!data) return;
    setCards(data.cards);
    setDropSize(data.cards.length);
    setDone(0);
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
  useEffect(() => {
    if (!moment) return;
    const tm = setTimeout(() => setMoment(null), 5000);
    return () => clearTimeout(tm);
  }, [moment]);

  const decide = useCallback(
    async (card: Card, action: SwipeAction) => {
      setCards((cs) => cs.filter((c) => c.id !== card.id));
      setHistory((h) => [...h.slice(-19), { card, action }]);
      setDone((n) => n + 1);
      setWhyNot(action === 'pass' ? card.id : null);
      if (action === 'like') setMoment({ company: cleanCompany(card.company.name), appId: null });
      try {
        const r = await api.post<{ applicationId: string | null }>('/api/swipe', { jobId: card.id, action });
        if (action === 'like') {
          setMoment({ company: cleanCompany(card.company.name), appId: r.applicationId });
          refreshMe();
        } else if (action === 'save') toast.push({ title: t('discover.savedToast') });
      } catch {
        setCards((cs) => [card, ...cs.filter((c) => c.id !== card.id)]);
        setHistory((h) => h.filter((x) => x.card.id !== card.id));
        setDone((n) => Math.max(0, n - 1));
        setWhyNot(null);
        setMoment(null);
        toast.push({ title: t('discover.swipeError'), tone: 'error' });
      }
    },
    [t, toast, refreshMe],
  );

  const undo = useCallback(async () => {
    const last = history[history.length - 1];
    if (!last) return toast.push({ title: t('discover.nothingToUndo') });
    try {
      const r = await api.post<{ card: Card | null }>('/api/swipe/undo');
      const card = r.card || last.card;
      setHistory((h) => h.slice(0, -1));
      setCards((cs) => [card, ...cs.filter((c) => c.id !== card.id)]);
      setDone((n) => Math.max(0, n - 1));
      setWhyNot(null);
      setMoment(null);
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
    if (view === 'cards' && deckRef.current) deckRef.current.decide(a);
    else decide(top, a);
  }, [cards, decide, view]);

  // Keyboard (cards view): ← pass · → apply · ↑ save · Enter details · Backspace undo
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (view !== 'cards' || detail || importOpen || search.open || learnedOpen) return;
      const el = e.target as HTMLElement;
      if (el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); act('pass'); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); act('like'); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); act('save'); }
      else if (e.key === 'Enter' && el?.tagName !== 'BUTTON' && el?.tagName !== 'A') { if (cards[0]) { e.preventDefault(); setDetail({ id: cards[0].id, card: cards[0] }); } }
      else if (e.key === 'Backspace') { e.preventDefault(); undo(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [act, undo, cards, detail, importOpen, search.open, learnedOpen, view]);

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

  const onImported = (card: Card, merged: boolean, applicationId?: string | null) => {
    if (applicationId) {
      toast.push({ title: t('discover.alreadyApplying'), action: { label: t('discover.see'), onClick: () => navigate(`/app/apply/${applicationId}`) } });
      return;
    }
    setCards((cs) => [card, ...cs.filter((c) => c.id !== card.id)]);
    toast.push({ title: t(merged ? 'discover.importMerged' : 'discover.importDone'), tone: 'success' });
  };

  const fromDetail = (a: SwipeAction) => {
    const id = detail?.id;
    setDetail(null);
    const card = cards.find((c) => c.id === id);
    if (!card) return;
    if (view === 'cards' && cards[0]?.id === id && deckRef.current) setTimeout(() => deckRef.current?.decide(a), 260);
    else decide(card, a);
  };

  const counts = data?.counts;
  const name = data?.firstName || me?.user.name.split(' ')[0] || '';
  const remaining = cards.length;
  const sessionDone = !!data && remaining === 0 && done > 0;
  const nothing = !!data && remaining === 0 && done === 0;

  // Lumo's line and pose for the header.
  const pose: Pose = loading && !data ? 'explore' : error && !data ? 'blocked' : nothing ? 'rest' : sessionDone ? 'wave' : 'idle';
  const headline = (big: boolean) => {
    if (loading && !data) return <span className="text-muted">{t('discover.loadingLine')}</span>;
    if (error && !data) return <span>{t('discover.errorLine')}</span>;
    if (nothing) return <span>{t('discover.lumoNone')}</span>;
    if (sessionDone) return <span>{t('discover.lumoDone')}</span>;
    if (remaining === 1 && done > 0) return <span>{t('discover.lumoOneLeft')}</span>;
    const n = dropSize || remaining;
    return (
      <>
        {t('discover.lumoPre')}{' '}
        <span className={clsx('font-serif font-normal italic text-accent-ink', big && 'tracking-[-0.01em]')}>{n === 1 ? t('discover.lumoAccentOne') : t('discover.lumoAccent', { n })}</span>{' '}
        {t('discover.lumoPost')}
      </>
    );
  };

  const statusChips = counts && (
    <>
      {counts.toReview > 0 && (
        <Link to="/app/apply" className="chip shrink-0 !border-transparent !bg-ink !text-bg"><Icon name="apply" size={15} />{counts.toReview === 1 ? t('discover.readyOne') : t('discover.ready', { n: counts.toReview })}</Link>
      )}
      {counts.actionRequired > 0 && (
        <Link to="/app/activity" className="chip shrink-0 !border-accent !text-accent-ink"><span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />{t('discover.needsYou')}</Link>
      )}
      {counts.preparing > 0 && (
        <Link to="/app/apply" className="chip shrink-0"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ochre" aria-hidden />{counts.preparing === 1 ? t('discover.preparingOne') : t('discover.preparing', { n: counts.preparing })}</Link>
      )}
      {data?.deadlines[0] && (
        <Link to={`/app/interviews/${data.deadlines[0].id}`} className="chip shrink-0 !border-transparent !bg-butter !text-butter-ink">
          <Icon name="calendar" size={15} />{data.deadlines[0].company} · {fmtDate(data.deadlines[0].at, locale, { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </Link>
      )}
      {data?.prefsStale && (
        <Link to="/app/profile" className="chip shrink-0 !border-dashed"><Icon name="target" size={15} />{t('discover.prefsNudge')}</Link>
      )}
    </>
  );
  const hasChips = !!counts && (counts.toReview > 0 || counts.actionRequired > 0 || counts.preparing > 0 || !!data?.deadlines[0] || !!data?.prefsStale);

  const tools = (
    <div className="flex items-center gap-1.5">
      <Segmented<View> size="sm" label={t('discover.viewLabel')} value={view} onChange={setViewPersist} options={[{ value: 'cards', label: t('discover.viewCards') }, { value: 'list', label: t('discover.viewList') }]} />
      <span className="mx-0.5 h-5 w-px bg-ink/15" aria-hidden />
      <button onClick={() => setSearch({ open: true, mode: 'search', q: '' })} aria-label={t('discover.search')} title={t('discover.search')} className="grid h-9 w-9 place-items-center rounded-full ring-1 ring-ink/15 hover:ring-ink/40"><Icon name="search" size={17} /></button>
      <button onClick={() => setSearch({ open: true, mode: 'saved', q: '' })} aria-label={t('discover.saved')} title={t('discover.saved')} className="relative grid h-9 w-9 place-items-center rounded-full ring-1 ring-ink/15 hover:ring-ink/40">
        <Icon name="bookmark" size={16} />
        {!!counts?.saved && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-on-accent">{counts.saved}</span>}
      </button>
      <button onClick={() => setImportOpen(true)} aria-label={t('discover.add')} title={t('discover.add')} className="grid h-9 w-9 place-items-center rounded-full ring-1 ring-ink/15 hover:ring-ink/40"><Icon name="plus" size={17} /></button>
    </div>
  );

  const emptyBlock = (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <Mascot pose={sessionDone ? 'wave' : error ? 'blocked' : 'rest'} size={150} />
      <p className="mt-4 font-display text-[22px] font-extrabold tracking-[-0.005em]">{error ? t('discover.errorLine') : sessionDone ? t('discover.lumoDone') : t('discover.emptyTitle')}</p>
      <p className="mt-2 max-w-xs text-[14.5px] leading-relaxed text-muted">{error ? '' : sessionDone ? t('discover.lumoDoneHint') : t('discover.emptyBody')}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {error ? (
          <Button size="sm" onClick={() => reload()}>{t('discover.retry')}</Button>
        ) : (
          <>
            <Button size="sm" onClick={() => reload()} icon={<Icon name="refresh" size={16} />}>{t('discover.moreOffers')}</Button>
            <Button size="sm" variant="secondary" onClick={() => setSearch({ open: true, mode: 'search', q: '' })} icon={<Icon name="search" size={16} />}>{t('discover.search')}</Button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6 md:pt-8 lg:px-10">
      {!online && (
        <p role="status" className="mb-3 flex items-center justify-center gap-2 rounded-full bg-coral/30 px-4 py-2 text-center text-[13px] font-medium text-coral-ink">
          <Icon name="info" size={15} />{t('discover.offline')}
        </p>
      )}

      <div className={clsx('grid items-start gap-4', view === 'cards' ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,450px)] lg:gap-16' : 'lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-14')}>
        {/* ── Lumo's editorial column ── */}
        <section aria-labelledby="drop-title" className="lg:sticky lg:top-8">
          {/* Mobile: compact line with a small Lumo */}
          <div className="flex items-center gap-3 lg:hidden">
            <Mascot pose={pose} size={58} className="-ml-1 shrink-0" />
            <div className="min-w-0">
              <p className="eyebrow">{name ? t('discover.hello', { name }) : t('discover.helloNoName')}</p>
              <h1 id="drop-title" className="mt-0.5 font-display text-[21px] font-extrabold leading-[1.1] tracking-[-0.005em]">{headline(false)}</h1>
            </div>
          </div>

          {/* Desktop: Lumo on its sticker, headline set like a magazine cover line */}
          <div className="hidden lg:block">
            <Mascot pose={pose} size={176} sticker className="-ml-3" />
            <p className="eyebrow mt-6">{t('discover.eyebrow')} · {fmtDate(new Date().toISOString(), locale, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <p className="mt-3 text-[15px] font-semibold text-muted">{name ? t('discover.hello', { name }) : t('discover.helloNoName')}</p>
            <h1 aria-hidden className={clsx('mt-1 font-display font-extrabold leading-[0.98] tracking-[-0.005em]', view === 'cards' ? 'text-[54px]' : 'text-[40px]')}>{headline(true)}</h1>
            {!nothing && !sessionDone && !error && data && <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-ink/75">{t('discover.lumoHint')}</p>}
          </div>

          {hasChips && (
            <div className="scrollbar-none -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:mt-7 lg:flex-wrap lg:px-0">{statusChips}</div>
          )}

          {/* Desktop search + tools */}
          <div className="mt-8 hidden lg:block">
            <form role="search" onSubmit={(e) => { e.preventDefault(); setSearch({ open: true, mode: 'search', q: searchDraft }); }} className="flex max-w-md border-b-2 border-ink pb-1.5">
              <Icon name="search" size={19} className="mt-2 text-ink/60" />
              <label className="sr-only" htmlFor="discover-q">{t('discover.searchLabel')}</label>
              <input id="discover-q" value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} placeholder={t('discover.searchPlaceholder')} className="min-w-0 flex-1 bg-transparent px-3 py-1.5 text-[16px] outline-none placeholder:text-muted" type="search" />
              <button type="submit" className="text-[14px] font-semibold text-accent-ink hover:underline">{t('discover.search')}</button>
            </form>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13.5px] font-semibold">
              <button onClick={doRefresh} disabled={refreshing} className="inline-flex items-center gap-1.5 hover:text-accent-ink disabled:opacity-50"><Icon name="refresh" size={15} className={refreshing ? 'animate-spin' : ''} />{t('discover.refresh')}</button>
              <button onClick={() => setLearnedOpen(true)} className="inline-flex items-center gap-1.5 hover:text-accent-ink"><Icon name="eye" size={15} />{t('discover.learnedLink')}</button>
            </div>
            {view === 'cards' && <p className="mt-8 text-[12px] leading-relaxed text-muted">{t('discover.keyboardHint')}</p>}
          </div>
        </section>

        {/* ── Deck or list ── */}
        <section aria-label={t('discover.deckLabel')} className="flex min-w-0 flex-col">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="font-display text-[13px] font-bold tabular text-muted" aria-live="polite">
              {dropSize > 0 ? t('discover.sessionProgress', { x: Math.min(done, dropSize), n: dropSize }) : ''}
            </p>
            {tools}
          </div>

          {view === 'list' ? (
            loading && !data ? (
              <div className="space-y-6 pt-4">{[0, 1, 2, 3].map((i) => <div key={i} className="space-y-2"><Skeleton className="h-3 w-1/3" /><Skeleton className="h-6 w-2/3" /><Skeleton className="h-3 w-1/2" /></div>)}</div>
            ) : remaining === 0 ? (
              <div className="py-10">{emptyBlock}</div>
            ) : (
              <ListView cards={cards} onOpen={(c) => setDetail({ id: c.id, card: c })} onDecide={decide} />
            )
          ) : (
            <>
              <div ref={deckBox} style={deckH ? { height: deckH } : undefined} className="relative mx-auto h-[470px] w-full max-w-[450px] lg:h-[600px]">
                {loading && !data ? (
                  <DeckSkeleton line={t('discover.loadingLine')} />
                ) : remaining === 0 || (error && !data) ? (
                  <div className="h-full rounded-[26px] border border-dashed border-ink/20">{emptyBlock}</div>
                ) : (
                  <SwipeDeck ref={deckRef} cards={cards} dense={!!deckH && deckH < 470} onDecided={decide} onInfo={(c) => setDetail({ id: c.id, card: c })} />
                )}

                <AnimatePresence>
                  {whyNot && (
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      className="absolute inset-x-3 bottom-3 z-30 rounded-[18px] bg-ink p-3 text-bg"
                      role="group"
                      aria-label={t('discover.whyNot')}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-[12.5px] font-semibold opacity-80">{t('discover.whyNot')}</p>
                        <button onClick={() => setWhyNot(null)} aria-label={t('common.close')} className="grid h-7 w-7 place-items-center rounded-full hover:bg-bg/10"><Icon name="x" size={14} /></button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {REASONS.map((r) => (
                          <button key={r} onClick={() => sendReason(whyNot, r)} className="rounded-full bg-bg/10 px-3 py-1.5 text-[12.5px] font-semibold hover:bg-bg/20">{t(`discover.reason_${r}`)}</button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Thumb-zone action bar */}
              <div className="mx-auto mt-4 flex w-full max-w-[450px] items-center justify-between px-1 sm:justify-center sm:gap-4" role="toolbar" aria-label={t('discover.deckLabel')}>
                <RoundAction label={t('discover.undo')} icon="undo" size="sm" onClick={undo} shortcut="Backspace" disabled={!history.length} />
                <RoundAction label={t('discover.pass')} icon="x" size="lg" tone="pass" onClick={() => act('pass')} shortcut="ArrowLeft" disabled={!remaining} />
                <RoundAction label={t('discover.save')} icon="bookmark" size="md" tone="save" onClick={() => act('save')} shortcut="ArrowUp" disabled={!remaining} />
                <RoundAction label={t('discover.likeLong')} icon="check" size="lg" tone="like" onClick={() => act('like')} shortcut="ArrowRight" disabled={!remaining} />
                <RoundAction label={t('discover.info')} icon="info" size="sm" onClick={() => cards[0] && setDetail({ id: cards[0].id, card: cards[0] })} shortcut="Enter" disabled={!remaining} />
              </div>
              <button onClick={() => setLearnedOpen(true)} className="mx-auto mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted hover:text-accent-ink lg:hidden">
                <Icon name="eye" size={14} />{t('discover.learnedLink')}
              </button>
            </>
          )}
        </section>
      </div>

      {/* Lumo moment after "Je postule" — short, never blocking */}
      <AnimatePresence>
        {moment && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="fixed inset-x-4 top-[calc(64px+env(safe-area-inset-top))] z-40 mx-auto flex max-w-md items-center gap-3 rounded-[20px] bg-surface p-2.5 pr-3 ring-1 ring-ink/10 shadow-lift md:bottom-8 md:left-auto md:right-8 md:top-auto md:mx-0"
          >
            <Mascot pose="prepare" size={64} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-semibold leading-snug">{t('discover.likeMoment', { company: moment.company })}</p>
              <p className="text-[12.5px] text-muted">{t('discover.likeMomentHint')}</p>
            </div>
            <Button size="sm" variant="ink" onClick={() => { const id = moment.appId; setMoment(null); navigate(id ? `/app/apply/${id}` : '/app/apply'); }}>{t('discover.see')}</Button>
          </motion.div>
        )}
      </AnimatePresence>

      <SearchSheet open={search.open} mode={search.mode} initialQuery={search.q} onClose={() => { setSearch((x) => ({ ...x, open: false })); }} onOpenJob={(id) => setDetail({ id, card: null })} />
      <JobDetailSheet jobId={detail?.id ?? null} preview={detail?.card} onClose={() => setDetail(null)} onDecide={detail && cards.some((c) => c.id === detail.id) ? fromDetail : undefined} />
      <ImportSheet open={importOpen} onClose={() => setImportOpen(false)} onImported={onImported} />
      <LearnedSheet open={learnedOpen} onClose={() => setLearnedOpen(false)} onReset={() => reload(true)} />
    </div>
  );
}
