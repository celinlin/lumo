import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { useSession, applyTheme } from '@/lib/session';
import { Icon } from '@/components/Icon';
import { AgentMark } from '@/components/Agent';
import { Wordmark } from '@/components/AppShell';
import { SwipeDemo } from '@/features/landing/SwipeDemo';
import { PRICING } from '@/features/landing/pricing';
import { BRAND } from '@shared/brand';

/* ───────── helpers ───────── */
function Reveal({ children, delay = 0, className, y = 18 }: { children: ReactNode; delay?: number; className?: string; y?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} initial={reduce ? false : { opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, delay, ease: [0.2, 0.8, 0.2, 1] }}>
      {children}
    </motion.div>
  );
}
function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={clsx('eyebrow mb-4 flex items-center gap-2', className)}><span className="h-px w-6 bg-current opacity-50" />{children}</p>;
}
const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });

/* ───────── header ───────── */
function Header() {
  const { t, locale, setLocale } = useI18n();
  const { me } = useSession();
  const [scrolled, setScrolled] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 8);
    h();
    window.addEventListener('scroll', h, { passive: true });
    return () => window.removeEventListener('scroll', h);
  }, []);
  const toggleTheme = () => {
    applyTheme(dark ? 'light' : 'dark');
    setDark(!dark);
  };
  return (
    <header className={clsx('sticky top-0 z-40 transition-colors duration-300', scrolled ? 'border-b border-line/60 bg-bg/85 backdrop-blur-xl' : 'border-b border-transparent')}>
      <div className="container-x flex h-16 items-center justify-between gap-3">
        <Link to="/" aria-label={BRAND.name}><Wordmark /></Link>
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Sections">
          {[['how', 'navHow'], ['security', 'navSecurity'], ['pricing', 'navPricing'], ['faq', 'navFaq']].map(([id, k]) => (
            <button key={id} onClick={() => scrollTo(id)} className="rounded-full px-3.5 py-2 text-[14px] font-semibold text-muted transition-colors hover:text-ink">{t(`landing.${k}`)}</button>
          ))}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <button onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')} className="h-10 rounded-full px-3 text-[13px] font-bold text-muted hover:text-ink" aria-label={t('common.language')}>
            {locale === 'fr' ? 'EN' : 'FR'}
          </button>
          <button onClick={toggleTheme} className="grid h-10 w-10 place-items-center rounded-full text-muted hover:text-ink" aria-label={t('common.theme')}>
            <Icon name={dark ? 'sun' : 'moon'} size={18} />
          </button>
          {me ? (
            <Link to="/app/discover" className="inline-flex h-10 items-center rounded-full bg-ink px-4 text-[14px] font-semibold text-bg transition hover:opacity-90">{t('landing.openApp')}</Link>
          ) : (
            <>
              <Link to="/login" className="hidden h-10 items-center rounded-full px-3.5 text-[14px] font-semibold hover:bg-ink/5 sm:inline-flex">{t('landing.login')}</Link>
              <Link to="/signup" className="inline-flex h-10 items-center rounded-full bg-iris px-4 text-[14px] font-semibold text-white shadow-[0_8px_24px_-10px_rgb(var(--iris)/0.8)] transition hover:brightness-110">
                <span className="sm:hidden">{t('landing.startShort')}</span>
                <span className="hidden sm:inline">{t('landing.start')}</span>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/* ───────── hero ───────── */
function Hero() {
  const { t } = useI18n();
  const { me } = useSession();
  const reduce = useReducedMotion();
  return (
    <section className="relative overflow-hidden">
      {/* soft shapes */}
      <div aria-hidden className="pointer-events-none absolute -right-32 top-10 h-[520px] w-[520px] rounded-full bg-lavender opacity-80 blur-0 lg:right-[-80px] lg:top-6" style={{ borderRadius: '58% 42% 55% 45% / 48% 56% 44% 52%' }} />
      <div aria-hidden className="pointer-events-none absolute right-[30%] top-[62%] hidden h-24 w-24 rounded-full bg-lime lg:block" />
      <div className="container-x relative grid items-center gap-12 pb-20 pt-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-8 lg:pb-28 lg:pt-16">
        <div>
          <motion.p initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6 inline-flex items-center gap-2 rounded-full bg-surface py-1.5 pl-1.5 pr-3.5 text-[13px] font-semibold ring-1 ring-line">
            <AgentMark state="searching" size={24} label="" />
            {t('landing.heroEyebrow')}
          </motion.p>
          <motion.h1
            initial={reduce ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
            className="display-xl text-[50px] sm:text-[72px] lg:text-[92px] xl:text-[104px]"
          >
            {t('landing.heroA')}{' '}
            <span className="serif-accent text-iris-ink">{t('landing.heroB')}</span>{' '}
            {t('landing.heroC')}
          </motion.h1>
          <motion.p initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25, duration: 0.6 }} className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted sm:text-[19px]">
            {t('landing.heroSub')}
          </motion.p>
          <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link to={me ? '/app/discover' : '/signup'} className="group inline-flex h-14 items-center justify-center gap-2 rounded-full bg-iris px-7 text-base font-semibold text-white shadow-[0_14px_34px_-12px_rgb(var(--iris)/0.9)] transition hover:brightness-110 active:scale-[0.98]">
              {me ? t('landing.openApp') : t('landing.start')}
              <Icon name="arrowRight" size={18} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
            <button onClick={() => scrollTo('how')} className="inline-flex h-14 items-center justify-center gap-2 rounded-full border border-line bg-surface px-6 text-base font-semibold transition hover:border-ink/30">
              {t('landing.how')}
            </button>
          </motion.div>
          <p className="mt-5 flex items-center gap-2 text-[13.5px] text-muted">
            <Icon name="shield" size={16} className="text-forest" /> {t('landing.heroNote')}
          </p>
        </div>
        <motion.div initial={reduce ? false : { opacity: 0, y: 30, rotate: 2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.2, duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} className="relative">
          <FloatingChip className="-left-4 top-24 hidden xl:flex" tone="lime" delay={1.2}>{t('landing.demoStep2')}</FloatingChip>
          <FloatingChip className="-right-6 bottom-40 hidden xl:flex" tone="forest" delay={1.6}>{t('landing.demoSent')}</FloatingChip>
          <SwipeDemo />
        </motion.div>
      </div>
    </section>
  );
}

function FloatingChip({ children, className, tone, delay }: { children: ReactNode; className?: string; tone: 'lime' | 'forest'; delay: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      aria-hidden
      initial={reduce ? false : { opacity: 0, scale: 0.9 }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: [0, -6, 0] }}
      transition={{ delay, y: { duration: 5, repeat: Infinity, ease: 'easeInOut' } }}
      className={clsx('absolute z-10 items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-bold shadow-lift', tone === 'lime' ? 'bg-lime text-lime-ink' : 'bg-surface text-forest ring-1 ring-line', className)}
    >
      <Icon name="check" size={15} strokeWidth={2.6} /> {children}
    </motion.div>
  );
}

/* ───────── promise strip ───────── */
function Promise() {
  const { t } = useI18n();
  return (
    <section className="border-y border-line/70 bg-surface">
      <div className="container-x grid grid-cols-1 divide-y divide-line/70 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {[1, 2, 3].map((n) => (
          <Reveal key={n} delay={n * 0.08} className="flex items-baseline gap-4 py-6 sm:justify-center sm:py-8">
            <span className="font-display text-[13px] font-extrabold text-muted tabular">0{n}</span>
            <span className={clsx('font-display text-[28px] font-extrabold tracking-tight sm:text-[32px]', n === 2 && 'serif-accent !font-normal text-[34px] sm:text-[38px]')}>{t(`landing.promise${n}`)}</span>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ───────── frustrations ───────── */
function Frustrations() {
  const { t } = useI18n();
  return (
    <section className="bg-ink text-bg">
      <div className="container-x py-20 lg:py-28">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <Reveal>
            <Eyebrow className="!text-bg/60">{t('landing.frustEyebrow')}</Eyebrow>
            <h2 className="display-xl text-[42px] sm:text-[56px] lg:text-[64px]">{t('landing.frustTitle')}</h2>
          </Reveal>
          <div className="space-y-1">
            {[1, 2, 3, 4].map((n) => (
              <Reveal key={n} delay={n * 0.08}>
                <p className={clsx('border-b border-bg/15 py-5 font-display text-[22px] font-bold leading-snug sm:text-[26px]', n === 4 ? 'text-coral' : 'text-bg/85')}>{t(`landing.frust${n}`)}</p>
              </Reveal>
            ))}
            <Reveal delay={0.4}>
              <p className="pt-8 font-serif text-[32px] italic leading-tight text-lime sm:text-[40px]">{t('landing.frustTurn')}</p>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────── steps ───────── */
function Steps() {
  const { t } = useI18n();
  const visuals = [
    <div key="1" className="flex items-center gap-3" aria-hidden>
      <span className="grid h-12 w-12 place-items-center rounded-full bg-surface ring-1 ring-line"><Icon name="x" size={20} /></span>
      <span className="grid h-12 w-12 place-items-center rounded-full bg-surface ring-1 ring-line"><Icon name="bookmark" size={18} /></span>
      <span className="grid h-14 w-14 place-items-center rounded-full bg-iris text-white"><Icon name="heart" size={22} filled /></span>
    </div>,
    <div key="2" className="space-y-1.5 text-[12.5px] font-semibold" aria-hidden>
      <p className="w-fit rounded-md bg-lime px-2 py-0.5 text-lime-ink">+ {t('landing.persoTag1')}</p>
      <p className="w-fit rounded-md bg-lavender px-2 py-0.5 text-iris-ink">↑ {t('landing.persoTag2')}</p>
    </div>,
    <div key="3" className="flex items-center gap-2" aria-hidden>
      <span className="grid h-7 w-7 place-items-center rounded-[9px] bg-iris text-white"><Icon name="check" size={14} strokeWidth={3} /></span>
      <span className="h-2 w-16 rounded-full bg-ink/10"><span className="block h-full w-full rounded-full bg-forest" /></span>
      <span className="text-[12.5px] font-bold text-forest">✓</span>
    </div>,
  ];
  return (
    <section id="how" className="scroll-mt-20">
      <div className="container-x py-20 lg:py-28">
        <Reveal className="max-w-2xl">
          <Eyebrow>{t('landing.stepsEyebrow')}</Eyebrow>
          <h2 className="display-xl text-[40px] sm:text-[54px]">{t('landing.stepsTitle')}</h2>
        </Reveal>
        <div className="mt-14 grid gap-5 md:grid-cols-3 md:gap-6">
          {[1, 2, 3].map((n, k) => (
            <Reveal key={n} delay={k * 0.1} className={clsx(k === 1 && 'md:mt-16', k === 2 && 'md:mt-32')}>
              <article className={clsx('group flex h-full flex-col rounded-xl3 p-7 transition-transform duration-300 hover:-translate-y-1', k === 1 ? 'bg-lavender' : 'card')}>
                <span className="font-display text-[64px] font-extrabold leading-none tracking-tighter text-ink/10 tabular">0{n}</span>
                <h3 className="mt-4 font-display text-[26px] font-extrabold">{t(`landing.step${n}T`)}</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-ink/70">{t(`landing.step${n}B`)}</p>
                <div className="mt-8 pt-2">{visuals[k]}</div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────── passport ───────── */
function Passport() {
  const { t } = useI18n();
  return (
    <section className="bg-surface">
      <div className="container-x grid items-center gap-14 py-20 lg:grid-cols-2 lg:py-28">
        <Reveal className="order-2 lg:order-1">
          <div className="relative mx-auto max-w-md" aria-hidden>
            <div className="absolute inset-0 translate-x-4 translate-y-4 rotate-3 rounded-xl3 bg-lime" />
            <div className="relative rounded-xl3 bg-ink p-7 text-bg">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-bg/50">Career Passport</span>
                <AgentMark state="idle" size={26} label="" />
              </div>
              <div className="mt-6 flex items-center gap-4">
                <div className="grid h-16 w-16 place-items-center rounded-2xl bg-lavender font-display text-xl font-extrabold text-iris-ink">CD</div>
                <div>
                  <p className="font-display text-xl font-extrabold">Camille D.</p>
                  <p className="text-[13px] text-bg/60">{t('landing.illustrative')}</p>
                </div>
              </div>
              <div className="mt-6 space-y-2.5">
                {[88, 64, 76].map((w, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <span className="h-2 w-2 rounded-full bg-lime" />
                    <span className="h-2 rounded-full bg-bg/15" style={{ width: `${w}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-7 rounded-2xl bg-bg/10 p-4">
                <div className="flex justify-between text-[12.5px] font-semibold"><span>{t('landing.passCard')}</span><span className="tabular text-lime">82%</span></div>
                <div className="mt-2 h-2 rounded-full bg-bg/15"><motion.div className="h-full rounded-full bg-lime" initial={{ width: 0 }} whileInView={{ width: '82%' }} viewport={{ once: true }} transition={{ duration: 1.2, ease: [0.2, 0.8, 0.2, 1] }} /></div>
              </div>
            </div>
          </div>
        </Reveal>
        <Reveal className="order-1 lg:order-2">
          <Eyebrow>{t('landing.passEyebrow')}</Eyebrow>
          <h2 className="display-xl text-[38px] sm:text-[50px]">{t('landing.passTitle')}</h2>
          <p className="mt-5 max-w-lg text-[16.5px] leading-relaxed text-muted">{t('landing.passBody')}</p>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <li key={n} className="flex items-start gap-3 text-[15px] font-medium">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lavender text-iris-ink"><Icon name="check" size={13} strokeWidth={2.8} /></span>
                {t(`landing.pass${n}`)}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}

/* ───────── personalization diff ───────── */
function Personalization() {
  const { t } = useI18n();
  return (
    <section>
      <div className="container-x py-20 lg:py-28">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <Reveal>
            <Eyebrow>{t('landing.persoEyebrow')}</Eyebrow>
            <h2 className="display-xl text-[38px] sm:text-[50px]">{t('landing.persoTitle')}</h2>
            <p className="mt-5 text-[16.5px] leading-relaxed text-muted">{t('landing.persoBody')}</p>
            <p className="mt-6 flex gap-3 rounded-2xl border border-line p-4 text-[14px] font-medium leading-relaxed">
              <Icon name="shield" size={20} className="shrink-0 text-forest" /> {t('landing.persoNever')}
            </p>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="card overflow-hidden" aria-label={t('landing.illustrative')}>
              <div className="flex items-center justify-between border-b border-line/70 px-5 py-3">
                <span className="text-[12px] font-bold uppercase tracking-wider text-muted">CV · Atelier Nova</span>
                <span className="text-[11.5px] font-semibold text-muted">{t('landing.illustrative')}</span>
              </div>
              <div className="space-y-6 p-5 sm:p-7">
                <div>
                  <p className="eyebrow mb-2">{t('landing.persoBefore')}</p>
                  <p className="text-[15px] text-muted line-through decoration-ink/30">{t('landing.persoLine1')}</p>
                </div>
                <div>
                  <p className="eyebrow mb-2">{t('landing.persoAfter')}</p>
                  <motion.p initial={{ backgroundSize: '0% 100%' }} whileInView={{ backgroundSize: '100% 100%' }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.2 }} className="inline bg-no-repeat text-[16px] font-semibold" style={{ backgroundImage: 'linear-gradient(rgb(var(--lime)), rgb(var(--lime)))' }}>
                    <span className="text-ink">{t('landing.persoLine1b')}</span>
                  </motion.p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-lime/60 px-2.5 py-1 text-[12px] font-bold text-lime-ink">{t('landing.persoTag1')}</span>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-2xl bg-lavender p-4">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-iris text-white"><Icon name="arrowRight" size={13} className="-rotate-90" /></span>
                  <div>
                    <p className="text-[15px] font-semibold">{t('landing.persoLine2')}</p>
                    <p className="mt-1 text-[12.5px] font-bold text-iris-ink">{t('landing.persoTag2')}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-line/70 pt-5">
                  <button tabIndex={-1} aria-hidden className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-bg">✓ {t('common.confirm')}</button>
                  <button tabIndex={-1} aria-hidden className="h-9 rounded-full border border-line px-4 text-[13px] font-semibold">{t('common.cancel')}</button>
                  <span className="ml-auto text-[12px] font-semibold text-forest">✓ {t('landing.persoTag3')}</span>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ───────── sending (interactive checkboxes) ───────── */
function Sending() {
  const { t } = useI18n();
  const items = [
    { co: 'Quartz Santé', role: t('landing.sendItem1'), score: 69 },
    { co: 'Atelier Nova', role: t('landing.sendItem2'), score: 86 },
    { co: 'Helio Mobility', role: t('landing.sendItem3'), score: 74 },
  ];
  const [sel, setSel] = useState<boolean[]>([false, false, false]);
  const [sent, setSent] = useState(false);
  const n = sel.filter(Boolean).length;
  const s = n > 1 ? 's' : '';
  return (
    <section className="bg-lavender/60">
      <div className="container-x grid items-center gap-12 py-20 lg:grid-cols-2 lg:py-28">
        <Reveal>
          <Eyebrow>{t('landing.sendEyebrow')}</Eyebrow>
          <h2 className="display-xl text-[38px] sm:text-[50px]">{t('landing.sendTitle')}</h2>
          <p className="mt-5 max-w-lg text-[16.5px] leading-relaxed text-ink/70">{t('landing.sendBody')}</p>
          <div className="mt-8 flex max-w-lg gap-3 rounded-2xl bg-surface p-4 ring-1 ring-line">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-bg"><Icon name="pause" size={14} /></span>
            <p className="text-[14px] leading-relaxed">{t('landing.sendHonest')}</p>
          </div>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="rounded-xl3 bg-bg p-5 shadow-lift ring-1 ring-line sm:p-6">
            <div className="mb-4 flex items-baseline justify-between">
              <p className="font-display text-lg font-extrabold">{t('landing.sendCard')}</p>
              <p className="text-[12px] font-semibold text-muted">{t('landing.sendTry')}</p>
            </div>
            <ul className="space-y-2">
              {items.map((it, k) => (
                <li key={it.co}>
                  <label className={clsx('flex cursor-pointer items-center gap-4 rounded-2xl p-3.5 transition-colors', sel[k] ? 'bg-lavender' : 'bg-surface hover:bg-raised')}>
                    <button
                      type="button" role="checkbox" aria-checked={sel[k]} aria-label={`${it.co} · ${it.role}`}
                      onClick={() => { setSent(false); setSel(sel.map((v, j) => (j === k ? !v : v))); }}
                      className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-[9px] border-2 transition-all', sel[k] ? 'border-iris bg-iris text-white' : 'border-ink/25 bg-surface')}
                    >
                      {sel[k] && <Icon name="check" size={15} strokeWidth={3} />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-bold">{it.role}</p>
                      <p className="truncate text-[13px] text-muted">{it.co}</p>
                    </div>
                    <span className="rounded-full bg-raised px-2.5 py-1 text-[12px] font-bold tabular">{it.score}</span>
                  </label>
                </li>
              ))}
            </ul>
            <button
              disabled={n === 0}
              onClick={() => setSent(true)}
              className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-iris text-[15px] font-semibold text-white transition hover:brightness-110 disabled:opacity-40"
            >
              <Icon name="send" size={17} />
              {n === 0 ? t('landing.sendNone') : t('landing.sendBtn', { n, s })}
            </button>
            <AnimatePresence>
              {sent && n > 0 && (
                <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 text-center text-[13px] font-semibold text-forest" role="status">
                  {t('landing.sendDone', { n, s })}
                </motion.p>
              )}
            </AnimatePresence>
            <p className="mt-3 text-center text-[11.5px] text-muted">{t('landing.sendFictional')}</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ───────── tracking ───────── */
function Tracking() {
  const { t } = useI18n();
  const rows = [
    { k: 1, d: 0, tone: 'bg-ink/20' },
    { k: 2, d: 0, tone: 'bg-iris' },
    { k: 3, d: 0, tone: 'bg-forest' },
    { k: 4, d: 6, tone: 'bg-lime' },
    { k: 5, d: 6, tone: 'bg-lime' },
  ];
  return (
    <section>
      <div className="container-x grid gap-12 py-20 lg:grid-cols-2 lg:py-28">
        <Reveal>
          <Eyebrow>{t('landing.trackEyebrow')}</Eyebrow>
          <h2 className="display-xl text-[38px] sm:text-[50px]">{t('landing.trackTitle')}</h2>
          <p className="mt-5 max-w-lg text-[16.5px] leading-relaxed text-muted">{t('landing.trackBody')}</p>
        </Reveal>
        <Reveal delay={0.1}>
          <ol className="relative ml-3 border-l-2 border-dashed border-line pl-8" aria-label={t('landing.illustrative')}>
            {rows.map((r, i) => (
              <motion.li key={r.k} initial={{ opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.12 }} className="relative pb-7 last:pb-0">
                <span className={clsx('absolute -left-[42px] top-0.5 h-5 w-5 rounded-full border-4 border-bg', r.tone)} />
                <p className="text-[12px] font-bold uppercase tracking-wider text-muted tabular">{t('landing.trackDays', { n: r.d })}</p>
                <p className={clsx('mt-0.5 font-display text-[19px] font-bold', r.k === 4 && 'text-iris-ink')}>{t(`landing.track${r.k}`)}</p>
              </motion.li>
            ))}
          </ol>
          <p className="mt-6 text-[12px] text-muted">{t('landing.illustrative')}</p>
        </Reveal>
      </div>
    </section>
  );
}

/* ───────── who ───────── */
function Who() {
  const { t } = useI18n();
  return (
    <section className="bg-surface">
      <div className="container-x py-20 lg:py-28">
        <Reveal className="max-w-3xl">
          <Eyebrow>{t('landing.whoEyebrow')}</Eyebrow>
          <h2 className="display-xl text-[38px] sm:text-[54px]">{t('landing.whoTitle')}</h2>
        </Reveal>
        <div className="mt-12 grid gap-5 lg:grid-cols-[1fr_1.15fr]">
          <Reveal>
            <article className="flex h-full flex-col rounded-xl3 bg-lime p-8 text-lime-ink sm:p-10">
              <Icon name="compass" size={30} />
              <h3 className="mt-8 font-display text-[28px] font-extrabold leading-tight">{t('landing.whoStudentT')}</h3>
              <p className="mt-3 text-[15.5px] leading-relaxed opacity-80">{t('landing.whoStudentB')}</p>
              <ul className="mt-8 flex flex-wrap gap-2">{[1, 2, 3].map((n) => <li key={n} className="rounded-full bg-lime-ink/10 px-3 py-1.5 text-[13px] font-bold">{t(`landing.whoStudent${n}`)}</li>)}</ul>
            </article>
          </Reveal>
          <Reveal delay={0.1}>
            <article className="flex h-full flex-col rounded-xl3 bg-ink p-8 text-bg sm:p-10 lg:mt-12">
              <Icon name="briefcase" size={30} />
              <h3 className="mt-8 font-display text-[28px] font-extrabold leading-tight">{t('landing.whoProT')}</h3>
              <p className="mt-3 text-[15.5px] leading-relaxed text-bg/70">{t('landing.whoProB')}</p>
              <ul className="mt-8 flex flex-wrap gap-2">{[1, 2, 3].map((n) => <li key={n} className="rounded-full bg-bg/10 px-3 py-1.5 text-[13px] font-bold">{t(`landing.whoPro${n}`)}</li>)}</ul>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ───────── security ───────── */
function Security() {
  const { t } = useI18n();
  const icons = ['eye', 'pause', 'download', 'lock'];
  return (
    <section id="security" className="scroll-mt-20">
      <div className="container-x py-20 lg:py-28">
        <div className="grid gap-12 lg:grid-cols-[0.75fr_1.25fr]">
          <Reveal>
            <Eyebrow>{t('landing.secEyebrow')}</Eyebrow>
            <h2 className="display-xl text-[38px] sm:text-[50px]">{t('landing.secTitle')}</h2>
            <p className="mt-6 text-[13.5px] leading-relaxed text-muted">{t('landing.secLegal')}</p>
          </Reveal>
          <div className="grid gap-px overflow-hidden rounded-xl3 border border-line bg-line sm:grid-cols-2">
            {[1, 2, 3, 4].map((n, k) => (
              <Reveal key={n} delay={k * 0.06} className="bg-bg p-7">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-lavender text-iris-ink"><Icon name={icons[k]} size={20} /></span>
                <h3 className="mt-5 font-display text-[18px] font-extrabold">{t(`landing.sec${n}T`)}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{t(`landing.sec${n}B`)}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────── pricing (configurable) ───────── */
function Pricing() {
  const { t, locale } = useI18n();
  const fmt = (p: number, cur: string) => new Intl.NumberFormat(locale, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(p);
  return (
    <section id="pricing" className="scroll-mt-20 bg-surface">
      <div className="container-x py-20 lg:py-28">
        <Reveal className="max-w-2xl">
          <Eyebrow>{t('landing.priceEyebrow')}</Eyebrow>
          <h2 className="display-xl text-[38px] sm:text-[50px]">{t('landing.priceTitle')}</h2>
          <p className="mt-4 text-[16.5px] text-muted">{t('landing.priceBody')}</p>
        </Reveal>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {PRICING.map((p, k) => (
            <Reveal key={p.id} delay={k * 0.08}>
              <article className={clsx('flex h-full flex-col rounded-xl3 p-7', p.highlight ? 'bg-ink text-bg' : 'border border-line bg-bg')}>
                <h3 className="font-display text-[20px] font-extrabold">{p.name[locale]}</h3>
                <p className="mt-5 font-display text-[34px] font-extrabold tracking-tight">
                  {p.price === null ? <span className="font-serif text-[30px] font-normal italic">{t('landing.priceSoon')}</span> : p.price === 0 ? t('landing.priceFree') : <>{fmt(p.price, p.currency)}<span className="text-base font-semibold opacity-60"> {t('landing.perMonth')}</span></>}
                </p>
                <ul className="mt-6 flex-1 space-y-3">
                  {p.features.map((f) => (
                    <li key={f.en} className="flex gap-2.5 text-[14.5px]">
                      <Icon name="check" size={17} strokeWidth={2.4} className={p.highlight ? 'text-lime' : 'text-forest'} /> <span className={p.highlight ? 'text-bg/85' : ''}>{f[locale]}</span>
                    </li>
                  ))}
                </ul>
                {p.price === 0 && (
                  <Link to="/signup" className="mt-8 inline-flex h-11 items-center justify-center rounded-full bg-iris px-5 text-[14.5px] font-semibold text-white">{t('landing.priceCta')}</Link>
                )}
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────── FAQ ───────── */
function Faq() {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="scroll-mt-20">
      <div className="container-x grid gap-12 py-20 lg:grid-cols-[0.7fr_1.3fr] lg:py-28">
        <Reveal>
          <Eyebrow>{t('landing.faqEyebrow')}</Eyebrow>
          <h2 className="display-xl text-[38px] sm:text-[50px]">{t('landing.faqTitle')}</h2>
        </Reveal>
        <div className="divide-y divide-line border-y border-line">
          {[1, 2, 3, 4, 5, 6].map((n) => {
            const isOpen = open === n;
            return (
              <div key={n}>
                <h3>
                  <button
                    id={`faq-q-${n}`} aria-expanded={isOpen} aria-controls={`faq-a-${n}`} onClick={() => setOpen(isOpen ? null : n)}
                    className="flex w-full items-center justify-between gap-4 py-5 text-left font-display text-[17px] font-bold sm:text-[19px]"
                  >
                    {t(`landing.faq${n}Q`)}
                    <span className={clsx('grid h-8 w-8 shrink-0 place-items-center rounded-full transition-all', isOpen ? 'rotate-45 bg-ink text-bg' : 'bg-raised')}><Icon name="plus" size={16} /></span>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div id={`faq-a-${n}`} role="region" aria-labelledby={`faq-q-${n}`} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
                      <p className="max-w-2xl pb-6 text-[15.5px] leading-relaxed text-muted">{t(`landing.faq${n}A`)}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ───────── final CTA + footer ───────── */
function FinalCta() {
  const { t } = useI18n();
  const { me } = useSession();
  return (
    <section className="container-x pb-16">
      <Reveal>
        <div className="relative overflow-hidden rounded-[36px] bg-iris px-7 py-16 text-white sm:px-14 sm:py-20">
          <div aria-hidden className="absolute -right-16 -top-16 h-72 w-72 bg-white/10" style={{ borderRadius: '58% 42% 55% 45% / 48% 56% 44% 52%' }} />
          <div aria-hidden className="absolute bottom-10 right-16 hidden h-20 w-20 rounded-full bg-lime sm:block" />
          <div className="relative max-w-3xl">
            <h2 className="display-xl text-[36px] sm:text-[56px]">{t('landing.finalTitle')}</h2>
            <Link to={me ? '/app/discover' : '/signup'} className="mt-10 inline-flex h-14 items-center gap-2 rounded-full bg-white px-7 text-base font-semibold text-ink transition hover:bg-lime">
              {me ? t('landing.openApp') : t('landing.finalCta')} <Icon name="arrowRight" size={18} />
            </Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function Footer() {
  const { t, locale, setLocale } = useI18n();
  return (
    <footer className="border-t border-line/70">
      <div className="container-x flex flex-col gap-6 py-10 text-[13.5px] text-muted md:flex-row md:items-center md:justify-between">
        <div>
          <Wordmark className="text-ink" />
          <p className="mt-2 text-[12px]">{t('landing.footerName')} · {BRAND.tagline[locale]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span>{t('landing.footerLegal')}</span>
          <span>{t('landing.footerPrivacy')}</span>
          <span>{t('landing.footerTerms')}</span>
          <button onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')} className="inline-flex items-center gap-1.5 font-semibold text-ink"><Icon name="globe" size={15} /> {locale === 'fr' ? 'English' : 'Français'}</button>
        </div>
      </div>
    </footer>
  );
}

export default function Landing() {
  return (
    <div className="min-h-dvh overflow-x-clip bg-bg">
      <Header />
      <main>
        <Hero />
        <Promise />
        <Frustrations />
        <Steps />
        <Passport />
        <Personalization />
        <Sending />
        <Tracking />
        <Who />
        <Security />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
