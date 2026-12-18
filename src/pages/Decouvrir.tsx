import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { haptic } from '@/lib/haptics';
import { Button } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { Wordmark } from '@/components/AppShell';
import { StepDots } from '@/features/passport/brand';
import { OptionCard, CardGroup } from '@/features/onboarding/Cards';
import { SwipeDeck, type DeckHandle } from '@/features/discover/SwipeDeck';
import { KeyAction } from '@/features/discover/KeyAction';
import { offerFromDrop, type Offer, type SwipeAction } from '@/features/discover/types';
import { VisitorDetail } from '@/features/visitor/VisitorDetail';
import { Gate } from '@/features/visitor/Gate';
import { usePageMeta } from '@/lib/head';
import { trackStep } from '@/lib/metrics';
import { CvStep } from '@/features/visitor/CvStep';
import {
  CITY_LABEL, DOMAINS, LEVELS, LOOKING, PLACES, PRIORITIES, answersComplete, answersKey, clearVisitor, payloadOf, useVisitorState,
  type Answers, type Feed,
} from '@/features/visitor/store';

/**
 * /decouvrir: the visitor path. Five questions (one per screen), then the 8 offers the engine ranks first for those
 * answers, as swipeable cards. After the 8th, a gate: signup (or LinkedIn) to see the rest, which the server only
 * counted. Then the CV, optional, and the app. Everything the visitor does is kept in localStorage until signup.
 */
const TOTAL = 5;
const MAX_DOMAINS = 3;
const MAX_PRIORITIES = 2;

export default function Decouvrir() {
  const { t, locale, setLocale } = useI18n();
  const { me, loading: sessionLoading, refresh } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const reduce = useReducedMotion();
  const [state, patch] = useVisitorState();
  usePageMeta('decouvrir');
  const { phase, step, answers, feed, decisions } = state;
  const [dir, setDir] = useState(1);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [feedError, setFeedError] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const [gateOpen, setGateOpen] = useState(false);
  const [linkedin, setLinkedin] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const deckRef = useRef<DeckHandle>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    api.get<{ linkedin?: { enabled: boolean } }>('/api/auth/providers').then((p) => setLinkedin(!!p.linkedin?.enabled)).catch(() => {});
  }, []);

  /* Coming back from LinkedIn or from the login page: errors go to the gate, a session claims the answers and swipes. */
  const from = params.get('from');
  const liResult = params.get('linkedin');
  useEffect(() => {
    if (liResult && !['ok', 'created'].includes(liResult)) {
      setNotice(t(`visitor.liErr.${['state', 'email', 'consent', 'cancelled', 'disabled'].includes(liResult) ? liResult : 'error'}`));
      setGateOpen(true);
      setParams({}, { replace: true });
    }
  }, [liResult]);
  useEffect(() => {
    if (sessionLoading || !me || !from || claiming) return;
    setClaiming(true);
    (async () => {
      try {
        if (answersComplete(answers) && !state.claimed) await api.post('/api/visitor/claim', payloadOf(state));
      } catch {}
      await refresh();
      if (from === 'linkedin' && liResult === 'created') {
        patch({ phase: 'cv', claimed: true });
        setParams({}, { replace: true });
        setClaiming(false);
      } else {
        clearVisitor();
        navigate('/app/discover', { replace: true });
      }
    })();
  }, [sessionLoading, !!me, from]);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [step, phase]);

  /* ───── Questionnaire ───── */
  const set = (p: Partial<Answers>) => patch((s) => ({ answers: { ...s.answers, ...p } }));
  const toggle = (list: string[], v: string, max = Infinity) => (list.includes(v) ? list.filter((x) => x !== v) : list.length >= max ? list : [...list, v]);
  const valid = step === 1 ? answers.looking.length > 0 : step === 2 ? answers.domains.length > 0 : step === 3 ? answers.places.length > 0 : step === 4 ? !!answers.level : true;
  const go = (n: number) => { setDir(n > step ? 1 : -1); patch({ step: n }); };

  const loadFeed = useCallback(async () => {
    setLoadingFeed(true);
    setFeedError(false);
    const key = answersKey(answers);
    try {
      const r = await api.post<Omit<Feed, 'key'>>('/api/public/feed', { answers, locale });
      patch((s) => ({ feed: { ...r, key }, decisions: s.feed?.key === key ? s.decisions : [], phase: 'feed' }));
    } catch {
      setFeedError(true);
    } finally {
      setLoadingFeed(false);
    }
  }, [answers, locale, patch]);

  const next = () => {
    if (!valid) return;
    haptic(6);
    if (step < TOTAL) return go(step + 1);
    if (feed && feed.key === answersKey(answers)) return patch({ phase: 'feed' });
    patch({ phase: 'feed', feed: null });
    loadFeed();
  };
  useEffect(() => {
    if (phase === 'feed' && !feed && !loadingFeed && !feedError) loadFeed();
  }, [phase]);

  /* ───── Feed ───── */
  const items = feed?.items || [];
  const decided = useMemo(() => new Set(decisions.map((d) => d.jobId)), [decisions]);
  const offers: Offer[] = useMemo(() => items.filter((i) => !decided.has(i.job.id)).map(offerFromDrop), [items, decided]);
  const top = offers[0] || null;
  const finished = !!feed && items.length > 0 && offers.length === 0;
  const kept = decisions.filter((d) => d.action !== 'pass').length;

  const decide = useCallback((o: Offer, a: SwipeAction) => {
    patch((s) => ({ decisions: [...s.decisions.filter((d) => d.jobId !== o.id), { jobId: o.id, action: a }] }));
    setDetail(null);
  }, [patch]);
  const act = (a: SwipeAction) => {
    if (!top) return;
    if (deckRef.current) deckRef.current.decide(a);
    else decide(top, a);
  };
  const undo = () => patch((s) => ({ decisions: s.decisions.slice(0, -1) }));
  useEffect(() => {
    if (finished) setGateOpen(true);
  }, [finished]);
  // Visitor funnel (cookieless, anonymous): offers shown, then the signup gate. Counted once per page load.
  useEffect(() => {
    if (phase === 'feed' && items.length > 0) trackStep('feed_shown');
  }, [phase, items.length]);
  useEffect(() => {
    if (gateOpen) trackStep('gate_shown');
  }, [gateOpen]);

  useEffect(() => {
    if (phase !== 'feed') return;
    const h = (e: KeyboardEvent) => {
      if (detail || gateOpen) return;
      const el = e.target as HTMLElement;
      if (el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); act('pass'); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); act('like'); }
      else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowUp') { e.preventDefault(); act('save'); }
      else if (e.key === 'u' || e.key === 'U' || e.key === 'Backspace') { e.preventDefault(); undo(); }
      else if (e.key === 'Enter' && el?.tagName !== 'BUTTON' && el?.tagName !== 'A' && top) { e.preventDefault(); setDetail(top.id); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const signup = async (f: { name: string; email: string; password: string; website: string; formToken: string }) => {
    await api.post('/api/auth/signup', { ...f, locale, consent: true, visitor: payloadOf(state) });
    patch({ phase: 'cv', claimed: true });
    setGateOpen(false);
    await refresh();
  };
  const toApp = async () => {
    clearVisitor();
    await refresh();
    navigate('/app/discover', { replace: true });
  };

  // Signed in already (and not in the middle of this flow): the app is the place.
  if (!sessionLoading && me && phase !== 'cv' && !from) return <Navigate to="/app/discover" replace />;

  const variants = {
    enter: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * 28 }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * -28 }),
  };
  const title = (text: string, sub?: string) => (
    <>
      <h1 ref={headingRef} tabIndex={-1} id="q-title" className="t-h1 outline-none">{text}</h1>
      {sub && <p className="mt-3 max-w-[48ch] text-[16px] leading-relaxed text-muted">{sub}</p>}
    </>
  );
  const more = feed?.more ?? 0;

  /* ───── Header ───── */
  const header = (
    <header className="sticky top-0 z-20 border-b border-line bg-bg" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="mx-auto flex h-14 max-w-xl items-center gap-2 px-4">
        {phase === 'quiz' && step > 1 ? (
          <button type="button" aria-label={t('visitor.back')} onClick={() => go(step - 1)} className="-ml-2 grid h-11 w-11 place-items-center rounded-[4px] hover:bg-ink/5"><Icon name="arrowLeft" size={20} /></button>
        ) : phase === 'feed' ? (
          <button type="button" aria-label={t('visitor.editAnswers')} title={t('visitor.editAnswers')} onClick={() => { setDir(-1); patch({ phase: 'quiz', step: 1 }); }} className="-ml-2 grid h-11 w-11 place-items-center rounded-[4px] hover:bg-ink/5"><Icon name="arrowLeft" size={20} /></button>
        ) : (
          <Link to="/" aria-label={t('visitor.home')}><Wordmark className="!text-[20px]" /></Link>
        )}
        <div className="flex flex-1 justify-center">
          {phase === 'quiz' && <StepDots step={step} total={TOTAL} label={t('visitor.step', { n: step, total: TOTAL })} />}
          {phase === 'feed' && feed && items.length > 0 && (
            <p className="text-[13px] font-semibold tabular text-muted" aria-live="polite">{t('visitor.feedCount', { n: Math.min(items.length, decisions.length + 1), total: items.length })}</p>
          )}
        </div>
        <button type="button" onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')} lang={locale === 'fr' ? 'en' : 'fr'} className="-mr-2 grid h-11 min-w-11 place-items-center rounded-[4px] px-2 text-[12px] text-muted hover:text-ink" aria-label={locale === 'fr' ? 'Switch to English' : 'Passer en français'}>{locale === 'fr' ? 'EN' : 'FR'}</button>
      </div>
    </header>
  );

  /* ───── Questionnaire screens ───── */
  const quiz = (
    <>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-32 pt-6 sm:pt-10">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.section key={step} custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }} aria-labelledby="q-title">
            {step === 1 && (
              <div>
                {title(t('visitor.q1Title'), t('visitor.q1Sub'))}
                <CardGroup label={t('visitor.q1Title')} className="mt-6" cols={1}>
                  {LOOKING.map((k) => <OptionCard key={k} on={answers.looking.includes(k)} onClick={() => set({ looking: toggle(answers.looking, k) })} title={t(`visitor.looking.${k}`)} sub={t(`visitor.looking.${k}.d`)} />)}
                </CardGroup>
              </div>
            )}
            {step === 2 && (
              <div>
                {title(t('visitor.q2Title'), t('visitor.q2Sub'))}
                <CardGroup label={t('visitor.q2Title')} className="mt-6">
                  {DOMAINS.map((k) => {
                    const on = answers.domains.includes(k);
                    return <OptionCard key={k} compact on={on} onClick={() => set({ domains: toggle(answers.domains, k, MAX_DOMAINS) })} title={t(`visitor.domain.${k}`)} />;
                  })}
                </CardGroup>
                <p className={clsx('mt-3 min-h-[20px] text-[13px]', answers.domains.length >= MAX_DOMAINS ? 'text-muted' : 'invisible')} aria-live="polite">{answers.domains.length >= MAX_DOMAINS ? t('visitor.q2Max') : ''}</p>
              </div>
            )}
            {step === 3 && (
              <div>
                {title(t('visitor.q3Title'), t('visitor.q3Sub'))}
                <CardGroup label={t('visitor.q3Title')} className="mt-6">
                  {PLACES.map((k) => {
                    const on = answers.places.includes(k);
                    // « Partout en France » covers every city: picking it clears the cities, picking a city clears it.
                    const onClick = () => set({ places: k === 'anywhere' ? (on ? [] : ['anywhere', ...answers.places.filter((p) => p === 'remote')]) : toggle(answers.places.filter((p) => p !== 'anywhere' || k === 'remote'), k) });
                    return <OptionCard key={k} compact on={on} onClick={onClick} title={CITY_LABEL[k] || t(`visitor.place.${k}`)} />;
                  })}
                </CardGroup>
              </div>
            )}
            {step === 4 && (
              <div>
                {title(t('visitor.q4Title'))}
                <CardGroup label={t('visitor.q4Title')} className="mt-6" cols={1}>
                  {LEVELS.map((k) => <OptionCard key={k} on={answers.level === k} onClick={() => set({ level: k })} title={t(`visitor.level.${k}`)} sub={t(`visitor.level.${k}.d`)} />)}
                </CardGroup>
              </div>
            )}
            {step === 5 && (
              <div>
                {title(t('visitor.q5Title'), t('visitor.q5Sub'))}
                <CardGroup label={t('visitor.q5Title')} className="mt-6">
                  {PRIORITIES.map((k) => <OptionCard key={k} compact on={answers.priorities.includes(k)} onClick={() => set({ priorities: toggle(answers.priorities, k, MAX_PRIORITIES) })} title={t(`visitor.prio.${k}`)} />)}
                </CardGroup>
                <p className={clsx('mt-3 min-h-[20px] text-[13px]', answers.priorities.length >= MAX_PRIORITIES ? 'text-muted' : 'invisible')} aria-live="polite">{answers.priorities.length >= MAX_PRIORITIES ? t('visitor.q5Max') : ''}</p>
              </div>
            )}
          </motion.section>
        </AnimatePresence>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 backdrop-blur-sm" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto max-w-xl px-4 py-3">
          <Button full size="lg" onClick={next} disabled={!valid} aria-describedby={!valid ? 'q-need' : undefined} icon={<Icon name="arrowRight" size={18} />}>
            {step < TOTAL ? t('visitor.continue') : t('visitor.seeOffers')}
          </Button>
          {!valid && <p id="q-need" className="sr-only">{t('visitor.pickOne')}</p>}
        </div>
      </div>
    </>
  );

  /* ───── Feed ───── */
  const feedView = (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-8 pt-5">
      {loadingFeed || (!feed && !feedError) ? (
        <div className="flex flex-col items-center py-16 text-center" role="status" aria-live="polite">
          <Mascot pose="explore" size={150} />
          <h1 ref={headingRef} tabIndex={-1} className="mt-6 t-h3 outline-none">{t('visitor.loadingTitle')}</h1>
          <p className="mt-2 text-[14px] text-muted">{t('visitor.loadingSub')}</p>
        </div>
      ) : feedError ? (
        <div className="flex flex-col items-start py-12">
          <Mascot pose="blocked" size={110} />
          <h1 ref={headingRef} tabIndex={-1} className="mt-4 t-h3 outline-none">{t('visitor.feedError')}</h1>
          <Button className="mt-5" variant="secondary" onClick={() => loadFeed()}>{t('visitor.retry')}</Button>
        </div>
      ) : feed && items.length === 0 ? (
        <div className="flex flex-col items-start py-12">
          <Mascot pose="explore" size={110} />
          <h1 ref={headingRef} tabIndex={-1} className="mt-4 t-h3 outline-none">{t('visitor.empty')}</h1>
          <Button className="mt-5" variant="secondary" onClick={() => { setDir(-1); patch({ phase: 'quiz', step: 3 }); }}>{t('visitor.editAnswers')}</Button>
        </div>
      ) : (
        <>
          <div className="mx-auto mb-4 w-full max-w-[440px]">
            <h1 ref={headingRef} tabIndex={-1} className="t-h2 outline-none">{t('visitor.feedTitle')}</h1>
            {more > 0 && (
              <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-[14px]">
                <span className="font-semibold text-accent-ink">{more === 1 ? t('visitor.feedMoreOne') : t('visitor.feedMore', { n: more })}</span>
                <span className="text-muted">{t('visitor.feedMoreHint')}</span>
              </p>
            )}
          </div>
          <div className="relative mx-auto w-full max-w-[440px]" style={{ height: 'clamp(400px, calc(100dvh - 330px), 580px)' }}>
            {finished ? (
              <div className="flex h-full flex-col items-center justify-center rounded-[12px] border border-line bg-surface p-6 text-center">
                <Mascot pose="celebrate" size={120} />
                <p className="mt-4 t-h3">{t('visitor.gateBar', { n: items.length })}</p>
                <Button className="mt-5" onClick={() => setGateOpen(true)}>{t('visitor.gateBarCta')}</Button>
              </div>
            ) : (
              <SwipeDeck
                ref={deckRef}
                offers={offers}
                density="md"
                help={t('visitor.deckHelp')}
                stamps={{ like: t('visitor.stampLike'), pass: t('visitor.stampPass'), save: t('visitor.stampSave') }}
                onDecided={decide}
                onInfo={(o) => setDetail(o.id)}
              />
            )}
          </div>
          {!finished && (
            <div className="mx-auto mt-3 w-full max-w-[440px]">
              <div className="flex items-center gap-2" role="toolbar" aria-label={t('visitor.actionsLabel')}>
                <KeyAction label={t('visitor.undo')} icon="undo" onClick={undo} shortcut="U" disabled={!decisions.length} />
                <KeyAction label={t('visitor.pass')} icon="x" tone="pass" onClick={() => act('pass')} shortcut="ArrowLeft" disabled={!top} />
                <KeyAction label={t('visitor.save')} icon="bookmark" tone="save" onClick={() => act('save')} shortcut="S" disabled={!top} />
                <KeyAction label={t('visitor.like')} text={t('visitor.likeShort')} icon="check" tone="like" className="px-3 max-[419px]:[&>svg]:hidden" onClick={() => act('like')} shortcut="ArrowRight" disabled={!top} />
                <KeyAction label={t('visitor.info')} icon="info" onClick={() => top && setDetail(top.id)} shortcut="Enter" disabled={!top} />
              </div>
              <p className="mt-2 text-center text-[13px] text-muted">{t('visitor.noSend')}</p>
            </div>
          )}
          {finished && decisions.length > 0 && (
            <div className="mt-3 flex justify-center">
              <button onClick={undo} className="inline-flex h-11 items-center gap-1.5 rounded-[4px] px-3 text-[14px] font-semibold text-muted hover:bg-ink/[0.06] hover:text-ink"><Icon name="undo" size={16} />{t('visitor.undo')}</button>
            </div>
          )}
        </>
      )}
    </main>
  );

  /* ───── After signup: the CV ───── */
  const cvView = (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-12 pt-6 sm:pt-10">
      <p className="mb-3 inline-flex items-center gap-2 text-[14px] font-semibold text-success"><Icon name="check" size={16} />{t('visitor.cvWelcome')}</p>
      <h1 ref={headingRef} tabIndex={-1} className="t-h1 outline-none">{t('visitor.cvTitle')}</h1>
      <p className="mt-3 max-w-[52ch] text-[16px] leading-relaxed text-muted">{t('visitor.cvSub')}</p>
      <div className="mt-6"><CvStep onDone={toApp} /></div>
    </main>
  );

  const detailItem = detail ? items.find((i) => i.job.id === detail) || null : null;
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      {header}
      {phase === 'quiz' ? quiz : phase === 'feed' ? feedView : cvView}
      <VisitorDetail item={detailItem} offer={detailItem ? offerFromDrop(detailItem) : null} onClose={() => setDetail(null)} onDecide={(a) => { const o = offers.find((x) => x.id === detail); if (o) { if (top?.id === o.id && deckRef.current) { setDetail(null); setTimeout(() => deckRef.current?.decide(a), reduce ? 0 : 280); } else decide(o, a); } }} />
      {phase === 'feed' && (
        <Gate
          open={gateOpen}
          more={more}
          kept={kept}
          linkedin={linkedin}
          notice={notice}
          onMinimise={() => setGateOpen(false)}
          onSignup={signup}
        />
      )}
    </div>
  );
}
