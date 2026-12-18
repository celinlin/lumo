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
import { usePageMeta } from '@/lib/head';
import { LegalLinks } from '@/features/legal/LegalLinks';
import '@/features/landing/landing.css';

/**
 * Landing — one story in five short chapters, Lumo as the main character:
 * hero → « avant / avec Lumo » → live demo → three steps → what Lumo does → your control → questions.
 * Swiss and plain: no eyebrows, no 01/02 counters, one colour per headline, the octopus only in the hero and the closing block. Motion: one fade/rise per block, none with reduced motion.
 * Works on the static GitHub Pages build: signup/login links land on the PreviewGate there.
 */
const WRAP = 'mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-10';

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
    <header className={clsx('sticky top-0 z-40 bg-bg transition-[border-color] duration-180', scrolled ? 'border-b border-line' : 'border-b border-transparent')} style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-[10px] focus:bg-ink focus:px-3 focus:py-2 focus:text-bg">{t('landing.skip')}</a>
      <div className={clsx(WRAP, 'flex h-16 items-center justify-between gap-2')}>
        <Link to="/" aria-label={BRAND.name} className="shrink-0"><Wordmark className="!text-[22px]" /></Link>
        <nav className="hidden items-center gap-7 text-[14px] text-muted lg:flex" aria-label={t('landing.navHow')}>
          <a href="#demo" className="hover:text-ink">{t('landing.navDemo')}</a>
          <a href="#how" className="hover:text-ink">{t('landing.navHow')}</a>
          <a href="#control" className="hover:text-ink">{t('landing.navTrust')}</a>
          <a href="#faq" className="hover:text-ink">{t('landing.navFaq')}</a>
        </nav>
        <div className="flex items-center gap-0.5 sm:gap-1.5">
          <button onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')} className="grid h-11 min-w-11 place-items-center rounded-[10px] px-2 font-mono text-[12px] text-muted hover:text-ink" aria-label={t('landing.switchLang')} lang={locale === 'fr' ? 'en' : 'fr'}>{locale === 'fr' ? 'EN' : 'FR'}</button>
          <button onClick={toggleTheme} className="grid h-11 w-11 place-items-center rounded-[10px] text-muted hover:text-ink" aria-label={t('landing.themeToggle')}><Icon name="moon" size={17} /></button>
          {me ? (
            <Link to="/app/discover" className="ml-1 inline-flex h-11 items-center rounded-[12px] bg-ink px-4 text-[14px] font-semibold text-bg hover:opacity-90">{t('landing.openApp')}</Link>
          ) : (
            <>
              <Link to="/login" className="hidden h-11 items-center rounded-[12px] px-3 text-[14px] font-semibold hover:bg-ink/[0.06] sm:inline-flex">{t('landing.login')}</Link>
              <Link to="/signup" className="ml-1 inline-flex h-11 items-center rounded-[12px] bg-ink px-4 text-[14px] font-semibold text-bg hover:opacity-90">{t('landing.start')}</Link>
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
    <section className="relative">
      <div className={clsx(WRAP, 'grid items-center gap-6 pb-12 pt-6 sm:pt-10 md:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] md:gap-10 md:pb-20 md:pt-16')}>
        {/* Lumo — on mobile a compact intro row, on desktop the big character on the right */}
        <div className="flex items-end gap-3 md:order-2 md:flex-col md:items-center md:gap-0">
          <motion.div {...enter} className="shrink-0">
            <span className="md:hidden"><Mascot pose="wave" size={128} label={t('landing.heroOctoAlt')} /></span>
            <span className="hidden md:block lg:hidden"><Mascot pose="wave" size={260} label={t('landing.heroOctoAlt')} /></span>
            <span className="hidden lg:block xl:hidden"><Mascot pose="wave" size={320} label={t('landing.heroOctoAlt')} /></span>
            <span className="hidden xl:block"><Mascot pose="wave" size={400} label={t('landing.heroOctoAlt')} /></span>
          </motion.div>
        </div>

        <div className="md:order-1">
          <h1 className="t-hero text-balance">
            <span className="block">{t('landing.heroTitleA')}</span>
            <span className="block">{t('landing.heroTitleB')}</span>
          </h1>
          <p className="mt-6 max-w-[46ch] text-[17px] leading-[1.5] text-muted sm:text-[19px]">{t('landing.heroSub')}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-start">
            {me ? (
              <CtaLink to="/app/discover" icon={<Icon name="arrowRight" size={18} />}>{t('landing.openApp')}</CtaLink>
            ) : (
              <div className="flex flex-col items-stretch sm:items-start">
                <CtaLink to="/decouvrir" icon={<Icon name="arrowRight" size={18} />} className="sm:px-9" aria-describedby="hero-cta-hint">{t('landing.heroCta')}</CtaLink>
                <p id="hero-cta-hint" className="mt-2 text-center text-[13.5px] text-muted sm:text-left">{t('landing.heroCtaHint')}</p>
              </div>
            )}
            <button type="button" onClick={() => scrollToDemo(reduce)} className="inline-flex h-14 items-center justify-center gap-2 whitespace-nowrap rounded-[16px] px-5 text-[16px] font-semibold text-ink underline decoration-ink/25 decoration-2 underline-offset-[6px] hover:decoration-accent">
              {t('landing.heroDemo')} <Icon name="chevronDown" size={18} />
            </button>
          </div>
          <p className="mt-4 text-[13.5px] text-muted">{t('landing.heroNote')}</p>
        </div>
      </div>
      <OfferFlow />
    </section>
  );
}

function Chapter({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={clsx(WRAP, 'scroll-mt-20 py-16 md:py-28', className)}>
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
    <section id="demo" className="scroll-mt-20 border-y border-line bg-raised/50" aria-labelledby="demo-title">
      <div className={clsx(WRAP, 'py-16 md:py-24')}>
        <div className="grid gap-4 md:grid-cols-[1fr_1fr] md:items-end">
          <div>
            <h2 id="demo-title" tabIndex={-1} className="t-h1 outline-none">{t('landing.demoTitle')}</h2>
          </div>
          <p className="max-w-[44ch] text-[16px] leading-relaxed text-muted md:justify-self-end">{t('landing.demoIntro')}</p>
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
      <ol className="mt-10 border-t-[1.5px] border-ink md:mt-14">
        {[1, 2, 3].map((n, i) => (
          <Reveal key={n} delay={i * 0.05}>
            <li className="grid items-baseline gap-x-10 gap-y-2 border-b border-line py-6 md:grid-cols-[1.1fr_1fr] md:py-9">
              <h3 className="font-sans text-[21px] font-semibold normal-case leading-tight tracking-[-0.01em] sm:text-[26px]">{t(`landing.step${n}`)}</h3>
              <p className="max-w-[44ch] text-[15.5px] leading-relaxed text-muted">{t(`landing.step${n}d`)}</p>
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
      <div className="grid gap-10 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:gap-16">
        <div className="md:sticky md:top-28 md:self-start">
          <Reveal><h2 className="t-h1 max-w-[14ch] text-balance">{t('landing.featTitle')}</h2></Reveal>
        </div>
        <dl className="border-t border-line">
          {[1, 2, 3, 4, 5].map((n) => (
            <Reveal key={n}>
              <div className="border-b border-line py-6 md:py-7">
                <div>
                  <dt className="text-[18px] font-semibold leading-snug">{t(`landing.f${n}`)}</dt>
                  <dd className="mt-1.5 max-w-[52ch] text-[15.5px] leading-relaxed text-muted">{t(`landing.f${n}d`)}</dd>
                  {n === 3 && <dd className="mt-3 max-w-[60ch] text-[13.5px] leading-relaxed text-muted">{t('landing.f3src')}</dd>}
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
    <section id="control" className="scroll-mt-16 bg-cherry text-on-cherry">
      <div className={clsx(WRAP, 'py-16 md:py-28')}>
        <Reveal><h2 className="t-h1 max-w-[16ch] text-balance">{t('landing.ctrlTitle')}</h2></Reveal>
        <ol className="mt-10 border-t border-on-cherry/25 md:mt-14">
          {[1, 2, 3].map((n) => (
            <li key={n} className="grid gap-y-1.5 border-b border-on-cherry/25 py-6 md:grid-cols-[1fr_1.3fr] md:gap-x-8">
              <h3 className="font-sans text-[18px] font-semibold normal-case leading-snug tracking-normal">{t(`landing.c${n}`)}</h3>
              <p className="text-[15.5px] leading-relaxed opacity-85">{t(`landing.c${n}d`)}</p>
            </li>
          ))}
        </ol>
        <div className="mt-14 grid gap-6 md:grid-cols-[1fr_1.3fr] md:gap-8">
          <h3 className="t-h2">{t('landing.privTitle')}</h3>
          <div>
            <ul className="space-y-2.5 border-t border-on-cherry/25 pt-3">
              {[1, 2, 3].map((n) => (
                <li key={n} className="text-[16px]">{t(`landing.p${n}`)}</li>
              ))}
            </ul>
            <p className="mt-5 text-[13px] opacity-75">{t('landing.privNote')} <Link to="/confidentialite" className="font-semibold underline decoration-2 underline-offset-[5px]">{t('landing.privLink')}</Link></p>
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
    <section id="faq" className={clsx(WRAP, 'scroll-mt-20 py-16 md:py-28')}>
      <div className="grid gap-8 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:gap-16">
        <h2 className="t-h1">{t('landing.faqTitle')}</h2>
        <div className="border-t border-line">
          {items.map((n) => {
            const isOpen = open === n;
            return (
              <div key={n} className="border-b border-line">
                <h3 className="font-sans normal-case">
                  <button type="button" className="flex min-h-[60px] w-full items-center justify-between gap-4 py-4 text-left text-[16.5px] font-semibold tracking-normal" aria-expanded={isOpen} aria-controls={`faq-a-${n}`} id={`faq-q-${n}`} onClick={() => setOpen(isOpen ? null : n)}>
                    {t(`landing.q${n}`)}
                    <Icon name="plus" size={18} className={clsx('shrink-0 text-muted transition-transform duration-180', isOpen && 'rotate-45')} />
                  </button>
                </h3>
                <div id={`faq-a-${n}`} role="region" aria-labelledby={`faq-q-${n}`} hidden={!isOpen} className="max-w-[60ch] pb-5 pr-8 text-[15.5px] leading-relaxed text-muted">{t(`landing.a${n}`)}</div>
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
      <div className={clsx(WRAP, 'grid items-center gap-8 py-16 md:grid-cols-[auto_1fr] md:gap-14 md:py-24')}>
        <Mascot pose="send" size={180} className="mx-auto md:mx-0" />
        <div className="text-center md:text-left">
          <h2 className="t-h1 text-balance"><span className="block">{t('landing.finalTitleA')}</span><span className="block">{t('landing.finalTitleB')}</span></h2>
          <div className="mt-8">
            {/* Same main action as the hero: one call to action on the whole page. */}
            {me ? <CtaLink to="/app/discover" icon={<Icon name="arrowRight" size={18} />}>{t('landing.openApp')}</CtaLink> : <CtaLink to="/decouvrir" icon={<Icon name="arrowRight" size={18} />}>{t('landing.heroCta')}</CtaLink>}
          </div>
          <p className="mt-4 text-[13.5px] text-muted">{me ? t('landing.heroNote') : t('landing.heroCtaHint')}</p>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-line">
      <div className={clsx(WRAP, 'flex flex-col gap-3 py-8 text-[13px] text-muted md:flex-row md:items-center md:justify-between')} style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}>
        <Wordmark className="!text-[20px]" />
        <LegalLinks />
        <p>{t('landing.footerMade')}</p>
      </div>
    </footer>
  );
}

export default function Landing() {
  usePageMeta('home');
  // .lumo-landing scopes the landing's own tokens and utilities (src/features/landing/landing.css): the landing keeps
  // the look of brand/landing/lumo-landing.html while the app follows the charter.
  return (
    <div className="lumo-landing">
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
    </div>
  );
}
