import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { useSession, applyTheme } from '@/lib/session';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { Wordmark } from '@/components/AppShell';
import { SwipeDemo } from '@/features/landing/SwipeDemo';
import { BeforeAfter } from '@/features/landing/BeforeAfter';
import { OfferFlow } from '@/features/landing/OfferFlow';
import { CtaLink } from '@/features/landing/CtaLink';
import { BRAND } from '@shared/brand';

/**
 * Landing — one story in five short chapters, Lumo as the main character:
 * hero → « avant / avec Lumo » → live demo → three steps → what Lumo does → your control → questions.
 * Swiss and plain: no eyebrows, no 01/02 counters, one colour per headline, the octopus only in the hero and the closing block.
 * Charte graphique v0.1: the header and the hero are always noir (whatever the theme), the rest is blanc cassé with
 * rules, asymmetric columns (title on the left, text on the right, an empty column between) and one vermillon fill
 * per screen (the primary CTA). Motion: one fade/rise per block, none with reduced motion.
 * Works on the static GitHub Pages build: signup/login links land on the PreviewGate there.
 */
// Grid (charter § 5): margins 20 / 32 / 64, content max 1312 px.
const WRAP = 'mx-auto w-full max-w-[1440px] px-5 md:px-8 xl:px-16';

function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.42, delay, ease: [0.2, 0.8, 0.2, 1] }}>
      {children}
    </motion.div>
  );
}


function scrollToDemo(reduce: boolean | null) {
  const el = document.getElementById('demo');
  el?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  document.getElementById('demo-title')?.focus({ preventScroll: true });
}

function Header() {
  const { t, locale, setLocale } = useI18n();
  const { me } = useSession();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const toggleTheme = () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  return (
    <header className={clsx('sticky top-0 z-40 bg-noir text-blanc-casse transition-[border-color] duration-180', scrolled ? 'border-b border-grey-700' : 'border-b border-transparent')} style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-[4px] focus:bg-blanc-casse focus:px-3 focus:py-2 focus:text-noir">{t('landing.skip')}</a>
      <div className={clsx(WRAP, 'flex h-16 items-center justify-between gap-2')}>
        <Link to="/" aria-label={BRAND.name} className="shrink-0 text-blanc-casse"><Wordmark className="!text-blanc-casse" /></Link>
        <nav className="hidden items-center gap-7 text-[14px] font-medium text-grey-400 lg:flex" aria-label={t('landing.navHow')}>
          <a href="#demo" className="hover:text-blanc-casse">{t('landing.navDemo')}</a>
          <a href="#how" className="hover:text-blanc-casse">{t('landing.navHow')}</a>
          <a href="#control" className="hover:text-blanc-casse">{t('landing.navTrust')}</a>
          <a href="#faq" className="hover:text-blanc-casse">{t('landing.navFaq')}</a>
        </nav>
        <div className="flex items-center gap-0.5 sm:gap-1.5">
          <button onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')} className="grid h-11 min-w-11 place-items-center rounded-[4px] px-2 text-[13px] font-medium text-grey-400 hover:text-blanc-casse" aria-label={t('landing.switchLang')} lang={locale === 'fr' ? 'en' : 'fr'}>{locale === 'fr' ? 'EN' : 'FR'}</button>
          <button onClick={toggleTheme} className="grid h-11 w-11 place-items-center rounded-[4px] text-grey-400 hover:text-blanc-casse" aria-label={t('landing.themeToggle')}><Icon name="moon" size={17} /></button>
          {me ? (
            <Link to="/app/discover" className="ml-1 inline-flex h-11 items-center rounded-[4px] bg-blanc-casse px-4 text-[14px] font-medium text-noir hover:bg-blanc">{t('landing.openApp')}</Link>
          ) : (
            <>
              <Link to="/login" className="hidden h-11 items-center rounded-[4px] px-3 text-[14px] font-medium hover:bg-blanc-casse/10 sm:inline-flex">{t('landing.login')}</Link>
              <Link to="/signup" className="ml-1 inline-flex h-11 items-center rounded-[4px] bg-blanc-casse px-4 text-[14px] font-medium text-noir hover:bg-blanc">{t('landing.start')}</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function Hero() {
  const { t } = useI18n();
  const { me } = useSession();
  const reduce = useReducedMotion();
  const enter = reduce ? {} : { initial: { opacity: 0, y: 28, rotate: -8, scale: 0.88 }, animate: { opacity: 1, y: 0, rotate: 0, scale: 1 }, transition: { type: 'spring' as const, stiffness: 170, damping: 16, delay: 0.1 } };
  return (
    // The landing hero is always noir, whatever the theme (charter § 3).
    <section className="relative bg-noir text-blanc-casse">
      <div className={clsx(WRAP, 'grid items-center gap-8 pb-14 pt-8 md:grid-cols-12 md:gap-6 md:pb-24 md:pt-20')}>
        {/* Lumo: on mobile a compact intro row, on desktop the character on the right (columns 9 to 12). */}
        <div className="md:order-2 md:col-span-4 md:col-start-9">
          <motion.div {...enter} className="shrink-0">
            <span className="md:hidden"><Mascot pose="wave" size={120} label="Lumo" /></span>
            <span className="hidden md:block lg:hidden"><Mascot pose="wave" size={240} label="Lumo" /></span>
            <span className="hidden lg:block xl:hidden"><Mascot pose="wave" size={300} label="Lumo" /></span>
            <span className="hidden xl:block"><Mascot pose="wave" size={360} label="Lumo" /></span>
          </motion.div>
        </div>

        {/* Title on 7 columns, an empty column, Lumo on 4 (asymmetry by default, charter § 5). */}
        <div className="md:order-1 md:col-span-7">
          <h1 className="t-display-l text-balance">
            <span className="block">{t('landing.heroTitleA')}</span>
            <span className="block">{t('landing.heroTitleB')}</span>
          </h1>
          <p className="t-body-l mt-6 max-w-[46ch] text-grey-400">{t('landing.heroSub')}</p>
          <div className="mt-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
            {me ? <CtaLink to="/app/discover" onDark icon={<Icon name="arrowRight" size={18} />}>{t('landing.openApp')}</CtaLink> : <CtaLink to="/signup" onDark icon={<Icon name="arrowRight" size={18} />}>{t('landing.heroCta')}</CtaLink>}
            <button type="button" onClick={() => scrollToDemo(reduce)} className="inline-flex h-14 items-center gap-2 self-start whitespace-nowrap text-[16px] font-medium text-blanc-casse underline decoration-vermillon decoration-2 underline-offset-[6px] hover:decoration-blanc-casse sm:self-auto">
              {t('landing.heroDemo')} <Icon name="chevronDown" size={18} />
            </button>
          </div>
          <p className="mt-5 text-[14px] text-grey-400">{t('landing.heroNote')}</p>
        </div>
      </div>
      <p className={clsx(WRAP, 't-baseline border-t border-grey-700 py-4 text-grey-400')} aria-hidden>{BRAND.baseline}</p>
      {/* Example offers on a slow curve, on the light ground under the noir hero. */}
      <div className="bg-bg text-ink"><OfferFlow /></div>
    </section>
  );
}

function Chapter({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={clsx(WRAP, 'scroll-mt-20 py-16 md:py-32', className)}>
      {children}
    </section>
  );
}

function Story() {
  const { t } = useI18n();
  return (
    <Chapter>
      <Reveal>
        <h2 className="t-h1 max-w-[18ch] text-balance">{t('landing.baTitleA')} {t('landing.baTitleB')}</h2>
      </Reveal>
      <Reveal delay={0.05} className="mt-10 md:mt-14"><BeforeAfter /></Reveal>
    </Chapter>
  );
}

function Demo() {
  const { t } = useI18n();
  return (
    <section id="demo" className="scroll-mt-20 border-y border-line bg-surface" aria-labelledby="demo-title">
      <div className={clsx(WRAP, 'py-16 md:py-28')}>
        <div className="grid gap-6 md:grid-cols-12 md:items-end">
          <div className="md:col-span-7">
            <h2 id="demo-title" tabIndex={-1} className="t-h1 outline-none">{t('landing.demoTitle')}</h2>
          </div>
          <p className="t-body max-w-[44ch] text-muted md:col-span-4 md:col-start-9">{t('landing.demoIntro')}</p>
        </div>
        <div className="mt-8 md:mt-12"><SwipeDemo /></div>
      </div>
    </section>
  );
}

function How() {
  const { t } = useI18n();
  return (
    <Chapter id="how">
      <Reveal><h2 className="t-h1 max-w-[16ch]">{t('landing.howTitle')}</h2></Reveal>
      <ol className="mt-10 border-t border-ink md:mt-16">
        {[1, 2, 3].map((n, i) => (
          <Reveal key={n} delay={i * 0.05}>
            <li className="grid items-baseline gap-y-2 border-b border-line py-6 md:grid-cols-12 md:gap-x-6 md:py-10">
              <h3 className="t-h3 md:col-span-7">{t(`landing.step${n}`)}</h3>
              <p className="t-body max-w-[44ch] text-muted md:col-span-4 md:col-start-9">{t(`landing.step${n}d`)}</p>
            </li>
          </Reveal>
        ))}
      </ol>
    </Chapter>
  );
}

function Features() {
  const { t } = useI18n();
  return (
    <Chapter className="!pt-4 md:!pt-8">
      <div className="grid gap-10 md:grid-cols-12 md:gap-6">
        <div className="md:sticky md:top-28 md:col-span-5 md:self-start">
          <Reveal><h2 className="t-h1 max-w-[14ch] text-balance">{t('landing.featTitle')}</h2></Reveal>
        </div>
        <dl className="border-t border-ink md:col-span-6 md:col-start-7">
          {[1, 2, 3, 4, 5].map((n) => (
            <Reveal key={n}>
              <div className="border-b border-line py-6 md:py-7">
                <div>
                  <dt className="t-h4">{t(`landing.f${n}`)}</dt>
                  <dd className="t-body mt-2 max-w-[52ch] text-muted">{t(`landing.f${n}d`)}</dd>
                  {n === 3 && <dd className="t-small mt-3 max-w-[60ch]">{t('landing.f3src')}</dd>}
                </div>
              </div>
            </Reveal>
          ))}
        </dl>
      </div>
    </Chapter>
  );
}

function Control() {
  const { t } = useI18n();
  return (
    <section id="control" className="scroll-mt-16 bg-noir text-blanc-casse dark:bg-grey-800">
      <div className={clsx(WRAP, 'py-16 md:py-32')}>
        <Reveal><h2 className="t-h1 max-w-[16ch] text-balance">{t('landing.ctrlTitle')}</h2></Reveal>
        <ol className="mt-10 border-t border-grey-700 md:mt-16">
          {[1, 2, 3].map((n) => (
            <li key={n} className="grid gap-y-1.5 border-b border-grey-700 py-6 md:grid-cols-12 md:gap-x-6">
              <h3 className="t-h4 md:col-span-6">{t(`landing.c${n}`)}</h3>
              <p className="t-body text-grey-400 md:col-span-5 md:col-start-8">{t(`landing.c${n}d`)}</p>
            </li>
          ))}
        </ol>
        <div className="mt-16 grid gap-6 md:grid-cols-12 md:gap-6">
          <h3 className="t-h2 md:col-span-6">{t('landing.privTitle')}</h3>
          <div className="md:col-span-5 md:col-start-8">
            <ul className="space-y-3 border-t border-grey-700 pt-4">
              {[1, 2, 3].map((n) => (
                <li key={n} className="text-[16px]">{t(`landing.p${n}`)}</li>
              ))}
            </ul>
            <p className="mt-5 text-[12px] text-grey-400">{t('landing.privNote')}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(0);
  const items = [1, 2, 3, 4, 5, 6, 7];
  return (
    <section id="faq" className={clsx(WRAP, 'scroll-mt-20 py-16 md:py-32')}>
      <div className="grid gap-8 md:grid-cols-12 md:gap-6">
        <h2 className="t-h1 md:col-span-5">{t('landing.faqTitle')}</h2>
        <div className="border-t border-ink md:col-span-6 md:col-start-7">
          {items.map((n) => {
            const isOpen = open === n;
            return (
              <div key={n} className="border-b border-line">
                <h3 className="font-sans normal-case">
                  <button type="button" className="flex min-h-[60px] w-full items-center justify-between gap-4 py-5 text-left text-[18px] font-medium leading-snug tracking-[-0.005em]" aria-expanded={isOpen} aria-controls={`faq-a-${n}`} id={`faq-q-${n}`} onClick={() => setOpen(isOpen ? null : n)}>
                    {t(`landing.q${n}`)}
                    <Icon name="plus" size={18} className={clsx('shrink-0 text-muted transition-transform duration-180', isOpen && 'rotate-45')} />
                  </button>
                </h3>
                <div id={`faq-a-${n}`} role="region" aria-labelledby={`faq-q-${n}`} hidden={!isOpen} className="t-body max-w-[60ch] pb-6 pr-8 text-muted">{t(`landing.a${n}`)}</div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Final() {
  const { t } = useI18n();
  const { me } = useSession();
  return (
    <section className="border-t border-line">
      <div className={clsx(WRAP, 'grid items-end gap-8 py-16 md:grid-cols-12 md:gap-6 md:py-32')}>
        <div className="md:col-span-8">
          {/* Manual line break in titles (charter § 4): « Ton avenir. ⏎ À ta façon. » */}
          <h2 className="t-display-l"><span className="block">{t('landing.finalTitleA')}</span><span className="block">{t('landing.finalTitleB')}</span></h2>
          <div className="mt-10">
            {me ? <CtaLink to="/app/discover" icon={<Icon name="arrowRight" size={18} />}>{t('landing.openApp')}</CtaLink> : <CtaLink to="/signup" icon={<Icon name="arrowRight" size={18} />}>{t('landing.finalCta')}</CtaLink>}
          </div>
          <p className="mt-5 text-[14px] text-muted">{t('landing.heroNote')}</p>
        </div>
        <Mascot pose="send" size={180} className="md:col-span-3 md:col-start-10" />
      </div>
    </section>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-line">
      <div className={clsx(WRAP, 'flex flex-col gap-3 py-8 text-[12px] text-muted sm:flex-row sm:items-center sm:justify-between')} style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}>
        <Wordmark mark={false} />
        <p className="t-baseline !text-[12px] text-ink" aria-hidden>{BRAND.baseline}</p>
        <p>{t('landing.footerLegal')}</p>
        <p>{t('landing.footerMade')}</p>
      </div>
    </footer>
  );
}

export default function Landing() {
  return (
    <div className="min-h-dvh overflow-x-clip bg-bg">
      <Header />
      <main id="main">
        <Hero />
        <Story />
        <Demo />
        <How />
        <Features />
        <Control />
        <Faq />
        <Final />
      </main>
      <Footer />
    </div>
  );
}
