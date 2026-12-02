import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { useSession } from '@/lib/session';
import { fmtDate } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { Segmented, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot, type Pose } from '@/components/Mascot';
import { SwipeDeck, type DeckHandle } from '@/features/discover/SwipeDeck';
import { ListView } from '@/features/discover/ListView';
import { FavoritesView } from '@/features/discover/Favorites';
import { JobDetailSheet } from '@/features/discover/JobDetailSheet';
import { ImportSheet } from '@/features/discover/ImportSheet';
import { SearchSheet } from '@/features/discover/SearchSheet';
import { LearnedSheet } from '@/features/discover/LearnedSheet';
import { WatchSheet } from '@/features/discover/WatchSheet';
import { DropEmpty, DropEnd, DropError, DropLoading } from '@/features/discover/DropStates';
import { cleanCompany } from '@/features/discover/JobCard';
import { offerFromCard, offerFromDrop, type Card, type DailyDropRaw, type DropItem, type DropProgress, type Offer, type SwipeAction, type SwipeResult } from '@/features/discover/types';

const REASONS = ['not_interested_role', 'location', 'salary', 'company', 'seniority', 'contract', 'other'] as const;
type View = 'cards' | 'list' | 'saved';

function readView(): View {
  try { const v = localStorage.getItem('lumo.discoverView'); return v === 'list' || v === 'saved' ? v : 'cards'; } catch { return 'cards'; }
}

/** Keycap action for the thumb zone: 14–16px corners, a solid edge that flattens when pressed. */
function KeyAction({ label, icon, onClick, tone = 'quiet', disabled, shortcut, text, className }: { label: string; icon: string; onClick: () => void; tone?: 'quiet' | 'pass' | 'save' | 'like'; disabled?: boolean; shortcut?: string; text?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={shortcut ? `${label} (${shortcut})` : label}
      aria-keyshortcuts={shortcut}
      className={clsx(
        'inline-flex shrink-0 select-none items-center justify-center gap-2 font-semibold transition-[transform,box-shadow,background-color,color] duration-120',
        'disabled:cursor-not-allowed disabled:opacity-35 disabled:!translate-y-0 disabled:!shadow-none',
        tone === 'quiet' && 'h-11 w-11 rounded-[12px] text-muted hover:bg-ink/[0.06] hover:text-ink',
        (tone === 'pass' || tone === 'save') && 'h-14 w-14 rounded-[16px] border-[1.5px] border-ink bg-surface text-ink shadow-[0_3px_0_0_rgb(var(--ink))] hover:bg-raised/60 active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(var(--ink))]',
        tone === 'like' && 'h-14 min-w-14 flex-1 rounded-[16px] bg-accent px-4 text-[16px] text-on-accent shadow-[0_3px_0_0_rgb(var(--accent-edge))] hover:brightness-[1.06] active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(var(--accent-edge))]',
        className,
      )}
    >
      <Icon name={icon} size={tone === 'quiet' ? 19 : 22} strokeWidth={2} />
      {text && <span className="hidden min-[360px]:inline">{text}</span>}
    </button>
  );
}

/** One tick per offer of the day, coloured by what was decided. */
function DropMeter({ items, current, label }: { items: DropItem[]; current: string | null; label: string }) {
  const seen = items.filter((i) => i.decision).length;
  return (
    <div className="flex items-center gap-3">
      <div role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={seen} aria-label={label} className="flex min-w-0 flex-1 gap-1">
        {items.map((it) => (
          <span
            key={it.offer.id}
            className={clsx(
              'h-1.5 min-w-0 flex-1 rounded-full transition-colors duration-280',
              it.decision === 'like' ? 'bg-accent' : it.decision === 'save' ? 'bg-butter-ink' : it.decision === 'pass' ? 'bg-ink/45' : !it.available ? 'bg-ink/10' : it.offer.id === current ? 'bg-ink' : 'bg-ink/15',
            )}
          />
        ))}
      </div>
      <span className="shrink-0 font-mono text-[12px] tabular text-muted" aria-hidden>{seen}/{items.length}</span>
    </div>
  );
}

const progressOf = (items: DropItem[]): DropProgress => {
  const n = (a: SwipeAction) => items.filter((i) => i.decision === a).length;
  const seen = items.filter((i) => i.decision).length;
  const open = items.filter((i) => !i.decision && i.available).length;
  return { total: items.length, seen, remaining: open, liked: n('like'), passed: n('pass'), saved: n('save'), done: items.length > 0 && open === 0 };
};

export default function Discover() {
  const { t, locale } = useI18n();
  const { me, refresh: refreshMe } = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const deckRef = useRef<DeckHandle>(null);
  const { data, error, loading, reload } = useAsync(() => api.get<DailyDropRaw>('/api/discover/daily'), []);

  const [view, setView] = useState<View>(readView);
  const [items, setItems] = useState<DropItem[]>([]);
  const [history, setHistory] = useState<{ key: number; offer: Offer; action: SwipeAction; pending: Promise<string | null>; inDrop: boolean }[]>([]);
  const [pinned, setPinned] = useState<string | null>(null);
  const [returning, setReturning] = useState<{ id: string; action: SwipeAction } | null>(null);
  const [detail, setDetail] = useState<{ offer: Offer | null; id: string; decidable: boolean } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [learnedOpen, setLearnedOpen] = useState(false);
  const [watchOpen, setWatchOpen] = useState(false);
  const [search, setSearch] = useState<{ open: boolean; q: string }>({ open: false, q: '' });
  const [searchDraft, setSearchDraft] = useState('');
  const [whyNot, setWhyNot] = useState<string | null>(null);
  const [moment, setMoment] = useState<{ company: string; appId: string | null } | null>(null);
  const [favVersion, setFavVersion] = useState(0);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const deckBox = useRef<HTMLDivElement>(null);
  const undoFlight = useRef<Promise<unknown> | null>(null);
  const headRef = useRef<HTMLElement>(null);
  const [deckH, setDeckH] = useState<number | null>(null);

  const setViewPersist = (v: View) => {
    setView(v);
    try { localStorage.setItem('lumo.discoverView', v); } catch {}
  };

  useEffect(() => {
    if (!data) return;
    setItems(data.items.map((it) => ({ position: it.position, decision: it.decision, decidedAt: it.decidedAt, available: it.available, offer: offerFromDrop(it) })));
  }, [data]);

  const deck = useMemo(() => {
    const open = items.filter((i) => !i.decision && i.available).sort((a, b) => a.position - b.position).map((i) => i.offer);
    if (pinned) { const k = open.findIndex((o) => o.id === pinned); if (k > 0) open.unshift(...open.splice(k, 1)); }
    return open;
  }, [items, pinned]);
  const progress = progressOf(items);
  const top = deck[0] || null;
  const ready = !!data;
  const empty = ready && items.length === 0;
  const finished = ready && progress.done;

  // Mobile: size the deck to the real viewport so the action bar stays in the thumb zone, above the bottom nav.
  useLayoutEffect(() => {
    const fit = () => {
      if (!deckBox.current || window.innerWidth >= 1024) return setDeckH(null);
      const topY = deckBox.current.getBoundingClientRect().top + window.scrollY;
      const nav = window.innerWidth < 768 ? 64 : 0;
      const avail = window.innerHeight - topY - 104 /* action bar + hint */ - nav - 12;
      setDeckH(Math.max(360, Math.min(620, Math.round(avail))));
    };
    fit();
    window.addEventListener('resize', fit);
    const ro = typeof ResizeObserver !== 'undefined' && headRef.current ? new ResizeObserver(fit) : null;
    if (ro && headRef.current) ro.observe(headRef.current);
    return () => { window.removeEventListener('resize', fit); ro?.disconnect(); };
  }, [ready, view, finished, empty]);

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  useEffect(() => { if (!whyNot) return; const tm = setTimeout(() => setWhyNot(null), 7000); return () => clearTimeout(tm); }, [whyNot]);
  useEffect(() => { if (!moment) return; const tm = setTimeout(() => setMoment(null), 6000); return () => clearTimeout(tm); }, [moment]);

  const setDecision = (id: string, d: SwipeAction | null) => setItems((xs) => xs.map((x) => (x.offer.id === id ? { ...x, decision: d, decidedAt: d ? new Date().toISOString() : null } : x)));

  /**
   * Any decision (deck, list, detail, favourites). A like only queues the preparation — the server never sends.
   * Optimistic: the history entry, Lumo's moment and the "why not" prompt appear at once; undo waits for the swipe
   * to be recorded (the server can be busy preparing the previous dossier).
   */
  const decide = useCallback(
    async (offer: Offer, action: SwipeAction): Promise<boolean> => {
      const inDrop = items.some((i) => i.offer.id === offer.id);
      if (inDrop) setDecision(offer.id, action);
      if (pinned === offer.id) setPinned(null);
      setReturning(null);
      setWhyNot(null);
      setMoment(null);
      const company = cleanCompany(offer.company.name);
      const inDeck = view === 'cards' && inDrop;
      if (action === 'like' && inDeck) setMoment({ company, appId: null });
      if (action === 'pass' && inDeck) setWhyNot(offer.id);
      // A decision made while an undo is in flight goes out after it, so the server sees them in order.
      const req = (undoFlight.current || Promise.resolve()).then(() => api.post<SwipeResult>('/api/swipe', { jobId: offer.id, action }));
      const pending = req.then((r) => r.interactionId, () => null);
      const key = Math.random();
      setHistory((h) => [...h.slice(-19), { key, offer, action, pending, inDrop }]);
      try {
        const r = await req;
        if (action === 'like') {
          refreshMe();
          if (inDeck) setMoment((m) => (m && m.company === company ? { company, appId: r.applicationId } : m));
          else toast.push({ title: t('discover.likeMoment', { company }), body: t('discover.likeMomentHint'), tone: 'success', action: { label: t('discover.see'), onClick: () => navigate(r.applicationId ? `/app/apply/${r.applicationId}` : '/app/apply') } });
        } else if (action === 'save') {
          setFavVersion((v) => v + 1);
          toast.push({ title: t('discover.savedToast'), action: { label: t('discover.seeFavorites'), onClick: () => setViewPersist('saved') } });
        }
        return true;
      } catch {
        if (inDrop) setDecision(offer.id, null);
        setHistory((h) => h.filter((x) => x.key !== key));
        setMoment(null);
        setWhyNot(null);
        toast.push({ title: t('discover.swipeError'), body: t('discover.swipeErrorBody'), tone: 'error' });
        return false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, pinned, view, t, toast, refreshMe, navigate],
  );

  const undoing = useRef(false);
  /** Undo is optimistic too: the card comes back at once; if the server refuses, the decision is put back. */
  const undo = useCallback(async () => {
    const last = history[history.length - 1];
    if (!last) return toast.push({ title: t('discover.nothingToUndo') });
    if (undoing.current) return;
    undoing.current = true;
    setWhyNot(null);
    setMoment(null);
    setHistory((h) => h.filter((x) => x.key !== last.key));
    const restore = () => {
      if (!last.inDrop) return;
      setDecision(last.offer.id, null);
      setPinned(last.offer.id);
      setReturning({ id: last.offer.id, action: last.action });
    };
    restore();
    haptic(6);
    let done: () => void = () => {};
    undoFlight.current = new Promise<void>((r) => { done = r; });
    try {
      const interactionId = await last.pending;
      if (!interactionId) return; // the swipe itself failed and was already rolled back
      await api.post('/api/swipe/undo', { interactionId });
      if (last.action === 'save') setFavVersion((v) => v + 1);
      if (last.action === 'like') refreshMe();
      toast.push({ title: t('discover.undone'), body: last.action === 'like' ? t('discover.undoneLike') : undefined });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      if (last.inDrop) { setDecision(last.offer.id, last.action); setPinned(null); setReturning(null); }
      if (code !== 'already_authorized') setHistory([]);
      toast.push({ title: code === 'already_authorized' ? t('discover.undoAuthorized') : code === 'not_last_decision' ? t('discover.undoNotLast') : code === 'nothing_to_undo' ? t('discover.undoExpired') : t('discover.swipeError'), tone: code === 'already_authorized' ? 'error' : undefined });
    } finally {
      undoing.current = false;
      undoFlight.current = null;
      done();
    }
  }, [history, t, toast, refreshMe]);

  const act = useCallback((a: SwipeAction) => {
    if (!top) return;
    if (view === 'cards' && deckRef.current) deckRef.current.decide(a);
    else decide(top, a);
  }, [top, decide, view]);

  const openDetail = (o: Offer, decidable = true) => setDetail({ offer: o, id: o.id, decidable });
  const sheetOpen = !!detail || importOpen || search.open || learnedOpen || watchOpen;

  // Keyboard (cards view): ← pass · → prepare · S save · U / Backspace undo · Enter details.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (view !== 'cards' || sheetOpen) return;
      const el = e.target as HTMLElement;
      if (el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === 'ArrowLeft') { e.preventDefault(); act('pass'); }
      else if (k === 'ArrowRight') { e.preventDefault(); act('like'); }
      else if (k === 's' || k === 'S' || k === 'ArrowUp') { e.preventDefault(); act('save'); }
      else if (k === 'u' || k === 'U' || k === 'Backspace') { e.preventDefault(); undo(); }
      else if (k === 'Enter' && el?.tagName !== 'BUTTON' && el?.tagName !== 'A') { if (top) { e.preventDefault(); openDetail(top); } }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [act, undo, top, sheetOpen, view]);

  const sendReason = async (jobId: string, reason: string) => {
    setWhyNot(null);
    try { await api.post('/api/swipe/reason', { jobId, reason }); toast.push({ title: t('discover.thanks') }); } catch {}
  };

  const onImported = (card: Card, merged: boolean, applicationId?: string | null) => {
    if (applicationId) {
      toast.push({ title: t('discover.alreadyApplying'), action: { label: t('discover.see'), onClick: () => navigate(`/app/apply/${applicationId}`) } });
      return;
    }
    toast.push({ title: t(merged ? 'discover.importMerged' : 'discover.importDone'), tone: 'success' });
    openDetail(offerFromCard(card));
  };

  const onUnsaved = (o: Offer) => {
    setHistory((h) => h.filter((x) => !(x.offer.id === o.id && x.action === 'save')));
    const inDrop = items.some((i) => i.offer.id === o.id && i.decision === 'save');
    if (inDrop) setDecision(o.id, null);
    return inDrop;
  };

  const fromDetail = (a: SwipeAction) => {
    const o = detail?.offer;
    setDetail(null);
    if (!o) return;
    if (view === 'cards' && top?.id === o.id && deckRef.current) setTimeout(() => deckRef.current?.decide(a), reduce ? 0 : 280);
    else decide(o, a);
  };
  const detailDecidable = !!detail?.decidable && !!detail.offer && !items.some((i) => i.offer.id === detail.id && (i.decision || !i.available));

  const name = me?.user.name.split(' ')[0] || '';
  const counts = me?.counts;

  // Lumo's sentence and pose come from the real state of the drop.
  const deckHasMascot = view === 'cards' && (!ready || empty || finished);
  const pose: Pose = loading && !ready ? 'explore' : error && !ready ? 'blocked' : moment ? 'prepare' : empty || finished ? 'rest' : 'idle';
  const headline = (() => {
    if (loading && !ready) return t('discover.lumoLoading');
    if (error && !ready) return t('discover.errorTitle');
    if (empty) return t('discover.lumoEmpty');
    if (finished) return t('discover.lumoFinished', { n: progress.total });
    if (progress.seen === 0) return progress.total === 1 ? t('discover.lumoOne') : t('discover.lumoMany', { n: progress.total });
    return progress.remaining === 1 ? t('discover.lumoOneLeft') : t('discover.lumoLeft', { n: progress.remaining });
  })();
  const criteria = data?.hardCriteria?.length ? t('discover.criteria', { list: data.hardCriteria.join(' · ') }) : null;
  const dateline = `${t('discover.eyebrow')} · ${fmtDate(data?.day ? `${data.day}T12:00:00Z` : new Date().toISOString(), locale, { weekday: 'long', day: 'numeric', month: 'long' })}`;

  const datelineShort = `${t('discover.eyebrow')} · ${fmtDate(data?.day ? `${data.day}T12:00:00Z` : new Date().toISOString(), locale, { day: 'numeric', month: 'short' })}`;
  const chips = counts && (counts.toReview > 0 || counts.actionRequired > 0) ? (
    <div className="flex flex-wrap gap-2">
      {counts.toReview > 0 && <Link to="/app/apply" className="chip !min-h-[44px] !border-ink !bg-ink !text-bg"><Icon name="apply" size={15} />{counts.toReview === 1 ? t('discover.readyOne') : t('discover.ready', { n: counts.toReview })}</Link>}
      {counts.actionRequired > 0 && <Link to="/app/lumo" className="chip !min-h-[44px] !border-accent !text-accent-ink"><span className="h-1.5 w-1.5 rounded-[2px] bg-accent" aria-hidden />{t('discover.needsYou')}</Link>}
    </div>
  ) : null;

  const viewSwitch = (
    <Segmented<View> size="sm" label={t('discover.viewLabel')} value={view} onChange={setViewPersist} options={[{ value: 'cards', label: t('discover.viewCards') }, { value: 'list', label: t('discover.viewList') }, { value: 'saved', label: t('discover.viewSaved') }]} />
  );

  const deckArea = (
    <>
      <div ref={deckBox} style={deckH ? { height: deckH } : undefined} className="relative mx-auto h-[600px] w-full max-w-[440px]" onPointerDownCapture={(e) => { if (whyNot && (e.target as HTMLElement).closest?.('article')) setWhyNot(null); }}>
        {loading && !ready ? (
          <DropLoading />
        ) : error && !ready ? (
          <DropError onRetry={() => reload()} />
        ) : empty ? (
          <DropEmpty searching={!!me?.search?.active} onWatch={() => setWatchOpen(true)} onSearch={() => setSearch({ open: true, q: '' })} />
        ) : finished ? (
          <DropEnd progress={progress} onFavorites={() => setViewPersist('saved')} onList={() => setViewPersist('list')} onWatch={() => setWatchOpen(true)} />
        ) : (
          <SwipeDeck ref={deckRef} offers={deck} density={deckH == null ? 'lg' : deckH < 500 ? 'sm' : deckH < 580 ? 'md' : 'lg'} returning={returning} onDecided={decide} onInfo={(o) => openDetail(o)} />
        )}

        <AnimatePresence>
          {whyNot && (
            <motion.div key="why" initial={{ opacity: 0, y: reduce ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-x-2 bottom-2 z-30 flex items-center gap-1 rounded-[14px] bg-ink py-1.5 pl-3 pr-1 text-bg shadow-lift" role="group" aria-label={t('discover.whyNot')}>
              <p className="shrink-0 text-[12.5px] font-semibold text-bg/80">{t('discover.whyNotShort')}</p>
              <div className="scrollbar-none flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1.5">
                {REASONS.map((r) => <button key={r} onClick={() => sendReason(whyNot, r)} className="min-h-[40px] shrink-0 rounded-[10px] border-[1.5px] border-bg/20 px-3 text-[13px] font-semibold hover:bg-bg/10">{t(`discover.reason_${r}`)}</button>)}
              </div>
              <button onClick={() => setWhyNot(null)} aria-label={t('common.close')} className="grid h-11 w-10 shrink-0 place-items-center rounded-[10px] hover:bg-bg/10"><Icon name="x" size={15} /></button>
            </motion.div>
          )}
          {moment && (
            <motion.div key="moment" role="status" initial={{ opacity: 0, y: reduce ? 0 : 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-x-2 bottom-2 z-30 flex items-center gap-3 rounded-[16px] bg-ink py-3 pl-3 pr-2 text-bg shadow-lift">
              <span aria-hidden className="h-9 w-1 shrink-0 rounded-full bg-paprika" />
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-semibold leading-snug">{t('discover.likeMoment', { company: moment.company })}</p>
                <p className="text-[13px] leading-snug text-bg/75">{t('discover.likeMomentHint')}</p>
              </div>
              <button onClick={() => { const id = moment.appId; setMoment(null); navigate(id ? `/app/apply/${id}` : '/app/apply'); }} className="h-11 shrink-0 rounded-[10px] px-3 text-[14px] font-semibold text-butter hover:bg-bg/10">{t('discover.see')}</button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {ready && !empty && !finished && (
        <div className="mx-auto mt-3 w-full max-w-[440px]">
          <div className="flex items-center gap-2" role="toolbar" aria-label={t('discover.actionsLabel')}>
            <KeyAction label={t('discover.undo')} icon="undo" onClick={undo} shortcut="U" disabled={!history.length} />
            <KeyAction label={t('discover.pass')} icon="x" tone="pass" onClick={() => act('pass')} shortcut="ArrowLeft" disabled={!top} />
            <KeyAction label={t('discover.save')} icon="bookmark" tone="save" onClick={() => act('save')} shortcut="S" disabled={!top} />
            <KeyAction label={t('discover.likeLong')} text={t('discover.like')} icon="file" tone="like" onClick={() => act('like')} shortcut="ArrowRight" disabled={!top} />
            <KeyAction label={t('discover.info')} icon="info" onClick={() => top && openDetail(top)} shortcut="Enter" disabled={!top} />
          </div>
          <p className="mt-2 text-center text-[12.5px] text-muted">{t('discover.noSendHint')}</p>
        </div>
      )}
      {finished && history.length > 0 && (
        <div className="mx-auto mt-3 flex max-w-[440px] justify-center">
          <button onClick={undo} className="inline-flex h-11 items-center gap-1.5 rounded-[12px] px-3 text-[13.5px] font-semibold text-muted hover:bg-ink/[0.06] hover:text-ink"><Icon name="undo" size={16} />{t('discover.undoLast')}</button>
        </div>
      )}
    </>
  );

  const listArea = view === 'list' ? (
    loading && !ready ? <div className="h-[420px]"><DropLoading /></div> : error && !ready ? <DropError onRetry={() => reload()} /> : empty ? <DropEmpty searching={!!me?.search?.active} onWatch={() => setWatchOpen(true)} onSearch={() => setSearch({ open: true, q: '' })} /> : (
      <ListView rows={items.map((i) => ({ offer: i.offer, decision: i.decision, available: i.available }))} onOpen={(o) => openDetail(o)} onDecide={decide} />
    )
  ) : view === 'saved' ? (
    <FavoritesView version={favVersion} onOpen={(o) => openDetail(o, false)} onPrepare={(o) => decide(o, 'like')} onBack={() => setViewPersist('cards')} onRemoved={onUnsaved} />
  ) : null;

  const toolLinks = (
    <ul className="space-y-0.5 text-[14px] font-semibold">
      <li><button onClick={() => setWatchOpen(true)} className="inline-flex min-h-[44px] items-center gap-2 hover:text-accent-ink"><Icon name="eye" size={17} />{t('discover.watchLink')}</button></li>
      <li><button onClick={() => setImportOpen(true)} className="inline-flex min-h-[44px] items-center gap-2 hover:text-accent-ink"><Icon name="plus" size={17} />{t('discover.add')}</button></li>
      <li><button onClick={() => setLearnedOpen(true)} className="inline-flex min-h-[44px] items-center gap-2 hover:text-accent-ink"><Icon name="sparkle" size={17} />{t('discover.learnedLink')}</button></li>
    </ul>
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6 md:pt-8 lg:px-10">
      {!online && (
        <p role="status" className="mb-3 flex items-center gap-2 border-l-[3px] border-cherry py-1.5 pl-3 text-[13.5px] font-medium text-danger">
          <Icon name="info" size={15} />{t('discover.offline')}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-16">
        {/* ── Lumo's editorial column ── */}
        <section ref={headRef} aria-labelledby="drop-title" className="min-w-0 lg:sticky lg:top-8">
          {/* Mobile: one compact line */}
          <div className="flex items-center gap-3 lg:hidden">
            {!deckHasMascot && <Mascot pose={pose} size={52} aura={false} className="-ml-1 shrink-0" />}
            <div className="min-w-0 flex-1">
              <p className="eyebrow truncate">{datelineShort}</p>
              <h1 id="drop-title" className="mt-0.5 font-sans text-[19px] font-medium normal-case leading-tight tracking-[-0.01em]">{headline}</h1>
            </div>
            <div className="-mr-2 flex shrink-0 items-center">
              <button onClick={() => setSearch({ open: true, q: '' })} aria-label={t('discover.search')} title={t('discover.search')} className="grid h-11 w-11 place-items-center rounded-[12px] hover:bg-ink/[0.06]"><Icon name="search" size={19} /></button>
              <button onClick={() => setWatchOpen(true)} aria-label={t('discover.watchLink')} title={t('discover.watchLink')} className="grid h-11 w-11 place-items-center rounded-[12px] hover:bg-ink/[0.06]"><Icon name="eye" size={19} /></button>
            </div>
          </div>

          {/* Desktop: Lumo, the date line, one sentence */}
          <div className="hidden lg:block">
            {!deckHasMascot && <Mascot pose={pose} size={132} className="-ml-3" />}
            <p className={clsx('eyebrow', deckHasMascot ? 'mt-2' : 'mt-5')}>{dateline}</p>
            {name && <p className="mt-3 text-[15px] font-semibold text-muted">{t('discover.hello', { name })}</p>}
            <p aria-hidden className="t-say mt-1 max-w-[16ch] !text-[40px]">{headline}</p>
            {criteria && <p className="mt-4 text-[14.5px] text-ink/80">{criteria}</p>}
            {ready && !empty && !finished && <p className="mt-2 max-w-sm text-[14.5px] leading-relaxed text-muted">{t('discover.lumoHint')}</p>}
          </div>

          {ready && !empty && (
            <div className="mt-3 lg:mt-7 lg:max-w-sm">
              <DropMeter items={items} current={top?.id ?? null} label={t('discover.progressLabel', { x: progress.seen, n: progress.total })} />
            </div>
          )}

          {chips && <div className="mt-6 hidden lg:block">{chips}</div>}

          <div className="mt-10 hidden lg:block">
            <form role="search" onSubmit={(e) => { e.preventDefault(); setSearch({ open: true, q: searchDraft }); }} className="flex max-w-sm items-center border-b-2 border-ink pb-1">
              <Icon name="search" size={19} className="text-ink/60" />
              <label className="sr-only" htmlFor="discover-q">{t('discover.searchLabel')}</label>
              <input id="discover-q" value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} placeholder={t('discover.searchPlaceholder')} className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 text-[16px] outline-none placeholder:text-muted" type="search" />
              <button type="submit" className="min-h-[44px] px-1 text-[14px] font-semibold text-accent-ink hover:underline">{t('discover.search')}</button>
            </form>
            <div className="mt-6">{toolLinks}</div>
            {view === 'cards' && ready && !empty && !finished && <p className="mt-6 max-w-sm font-mono text-[11px] uppercase leading-relaxed tracking-[0.08em] text-muted">{t('discover.keyboardHint')}</p>}
          </div>
        </section>

        {/* ── Deck, list or favourites ── */}
        <section aria-label={t('discover.deckLabel')} className="flex min-w-0 flex-col">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            {viewSwitch}
            {chips && <div className="lg:hidden">{chips}</div>}
          </div>
          {view === 'cards' ? deckArea : listArea}
          <div className="mt-2 flex flex-wrap justify-center gap-x-2 lg:hidden">
            <button onClick={() => setLearnedOpen(true)} className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-[13px] font-semibold text-muted hover:text-accent-ink"><Icon name="sparkle" size={14} />{t('discover.learnedLink')}</button>
            <button onClick={() => setImportOpen(true)} className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-[13px] font-semibold text-muted hover:text-accent-ink"><Icon name="plus" size={14} />{t('discover.add')}</button>
          </div>
        </section>
      </div>

      <SearchSheet open={search.open} mode="search" initialQuery={search.q} onClose={() => setSearch((x) => ({ ...x, open: false }))} onOpenJob={(id) => setDetail({ offer: null, id, decidable: false })} />
      <JobDetailSheet jobId={detail?.id ?? null} preview={detail?.offer} onClose={() => setDetail(null)} onDecide={detailDecidable ? fromDetail : undefined} />
      <ImportSheet open={importOpen} onClose={() => setImportOpen(false)} onImported={onImported} />
      <LearnedSheet open={learnedOpen} onClose={() => setLearnedOpen(false)} onReset={() => undefined} />
      <WatchSheet open={watchOpen} onClose={() => setWatchOpen(false)} />
    </div>
  );
}
