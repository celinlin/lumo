import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { useSession, applyTheme } from '@/lib/session';
import { Button, Checkbox } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { Wordmark } from '@/components/AppShell';
import { SwipeDemo } from '@/features/landing/SwipeDemo';
import { PRICING } from '@/features/landing/pricing';
import { BRAND } from '@shared/brand';

/**
 * Landing — quiet, editorial, fast. One big symbol (Lumo), a two-tone headline, numbered rows with hairlines,
 * lots of air. Motion: a short fade/rise once per block, nothing when the user prefers less motion.
 */
function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} initial={reduce ? false : { opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.45, delay, ease: [0.2, 0.8, 0.2, 1] }}>
      {children}
    </motion.div>
  );
}

const WRAP = 'mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8';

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
    <header className={clsx('sticky top-0 z-40 transition-[background-color,border-color] duration-200', scrolled ? 'border-b border-ink/10 bg-bg/85 backdrop-blur-md' : 'border-b border-transparent bg-bg')}>
      <div className={clsx(WRAP, 'flex h-14 items-center justify-between gap-2')}>
        <Link to="/" aria-label={BRAND.name} className="shrink-0"><Wordmark className="!text-[22px]" /></Link>
        <nav className="hidden items-center gap-6 text-[14px] text-ink/70 md:flex" aria-label="Sections">
          <a href="#how" className="hover:text-ink">{t('landing.navHow')}</a>
          <a href="#offers" className="hover:text-ink">{t('landing.navOffers')}</a>
          <a href="#trust" className="hover:text-ink">{t('landing.navTrust')}</a>
          <a href="#pricing" className="hover:text-ink">{t('landing.navPricing')}</a>
          <a href="#faq" className="hover:text-ink">{t('landing.navFaq')}</a>
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <button onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')} className="grid h-11 min-w-11 place-items-center rounded-full px-2 text-[13px] font-semibold text-ink/70 hover:text-ink" aria-label={t('landing.switchLang')}>{locale === 'fr' ? 'EN' : 'FR'}</button>
          <button onClick={toggleTheme} className="grid h-11 w-11 place-items-center rounded-full text-ink/70 hover:text-ink" aria-label={t('landing.themeToggle')}><Icon name="moon" size={17} /></button>
          {me ? (
            <Link to="/app/discover" className="inline-flex h-9 items-center rounded-[10px] bg-ink px-3.5 text-[14px] font-semibold text-bg hover:opacity-90">{t('landing.openApp')}</Link>
          ) : (
            <>
              <Link to="/login" className="hidden h-9 items-center rounded-[10px] border border-ink/15 bg-surface px-3.5 text-[14px] font-semibold hover:border-ink/30 sm:inline-flex">{t('landing.login')}</Link>
              <Link to="/signup" className="inline-flex h-9 items-center rounded-[10px] bg-ink px-3.5 text-[14px] font-semibold text-bg hover:opacity-90">{t('landing.start')}</Link>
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
  return (
    <section className={clsx(WRAP, 'flex flex-col items-center pb-20 pt-10 text-center sm:pt-16 md:pb-28')}>
      <div className="relative">
        <Mascot pose="wave" size={260} className="max-w-[72vw] [&_svg]:h-auto [&_svg]:max-w-full" label="Lumo" />
      </div>
      <h1 className="mt-6 font-wordmark text-[56px] leading-none tracking-[-0.01em] sm:text-[72px]">{BRAND.name.toUpperCase()}</h1>
      <p className="mt-5 max-w-[620px] font-display text-[24px] font-bold leading-[1.15] tracking-[-0.005em] text-balance sm:text-[30px]">{t('landing.heroTitle')}</p>
      <p className="mt-3 max-w-[480px] text-[16.5px] leading-relaxed text-muted">{t('landing.heroLine')}</p>
      <div className="mt-8">
        {me ? <Link to="/app/discover"><Button size="lg">{t('landing.openApp')}</Button></Link> : <Link to="/signup"><Button size="lg">{t('landing.heroCta')}</Button></Link>}
      </div>
      <p className="mt-3 text-[12.5px] text-muted">{t('landing.heroNote')}</p>
    </section>
  );
}

/** Numbered rows with hairlines: number (mono) · title · description. Stacks on small screens. */
function Rows({ items }: { items: { n: string; title: string; body: string }[] }) {
  return (
    <ol className="border-t border-ink/12">
      {items.map((it, i) => (
        <Reveal key={it.n} delay={i * 0.04}>
          <li className="grid grid-cols-[2.5rem_1fr] gap-x-4 gap-y-1.5 border-b border-ink/12 py-6 md:grid-cols-[1fr_1fr_1.1fr] md:py-8">
            <span className="font-mono text-[13px] text-muted">{it.n}</span>
            <h3 className="text-[16px] font-semibold">{it.title}</h3>
            <p className="col-start-2 text-[15px] leading-relaxed text-muted md:col-start-auto">{it.body}</p>
          </li>
        </Reveal>
      ))}
    </ol>
  );
}

function TwoTone({ a, b, className }: { a: string; b: string; className?: string }) {
  return (
    <h2 className={clsx('max-w-[880px] font-display text-[34px] font-extrabold leading-[1.04] tracking-[-0.005em] text-balance sm:text-[46px] lg:text-[56px]', className)}>
      <span className="text-ink/40">{a}</span> <span>{b}</span>
    </h2>
  );
}

function How() {
  const { t } = useI18n();
  return (
    <section id="how" className={clsx(WRAP, 'scroll-mt-16 py-16 md:py-24')}>
      <Reveal><TwoTone a={t('landing.howA')} b={t('landing.howB')} className="mb-10 md:mb-14" /></Reveal>
      <Rows items={[1, 2, 3, 4].map((n) => ({ n: `0${n}`, title: t(`landing.step${n}`), body: t(`landing.step${n}d`) }))} />
    </section>
  );
}

function Statement() {
  const { t } = useI18n();
  return (
    <section className={clsx(WRAP, 'grid items-center gap-10 py-16 md:grid-cols-[1.2fr_1fr] md:py-24')}>
      <Reveal>
        <TwoTone a={t('landing.statementA')} b={t('landing.statementB')} />
        <p className="mt-6 max-w-[520px] text-[16px] leading-relaxed text-muted">{t('landing.statementBody')}</p>
      </Reveal>
      <Reveal delay={0.05} className="flex justify-center md:justify-end">
        <div className="w-full max-w-[380px] rounded-[18px] border border-ink/12 bg-surface p-5 sm:p-6">
          <p className="font-mono text-[12px] text-muted">CV · {t('landing.consentExample')}</p>
          <div className="mt-4 space-y-3 text-[14px] leading-snug">
            <p className="text-ink/45 line-through decoration-ink/40">Participation à la refonte du site</p>
            <p className="rounded-[8px] bg-butter/60 px-2 py-1">Pilotage de la refonte du parcours d'inscription</p>
            <p className="text-ink/45 line-through decoration-ink/40">Bonne maîtrise des outils</p>
            <p className="rounded-[8px] bg-butter/60 px-2 py-1">SQL, Looker, Jira (repris de l'annonce)</p>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function Demo() {
  const { t } = useI18n();
  return (
    <section className="border-y border-ink/10 bg-surface/60">
      <div className={clsx(WRAP, 'grid items-center gap-10 py-16 md:grid-cols-2 md:py-24')}>
        <Reveal>
          <p className="font-mono text-[13px] text-muted">05</p>
          <h2 className="mt-3 font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.005em] sm:text-[40px]">{t('landing.demoTitle')}</h2>
          <p className="mt-3 max-w-[420px] text-[16px] leading-relaxed text-muted">{t('landing.demoIntro')}</p>
        </Reveal>
        <Reveal delay={0.05} className="flex justify-center"><SwipeDemo /></Reveal>
      </div>
    </section>
  );
}

function Consent() {
  const { t } = useI18n();
  const rows = [t('landing.consentRow1'), t('landing.consentRow2'), t('landing.consentRow3')];
  const [sel, setSel] = useState<boolean[]>([false, false, false]);
  const n = sel.filter(Boolean).length;
  const label = n === 0 ? t('landing.consentCtaNone') : n === 1 ? t('landing.consentCtaOne') : t('landing.consentCtaN', { n });
  return (
    <section className={clsx(WRAP, 'grid gap-10 py-16 md:grid-cols-2 md:py-24')}>
      <Reveal>
        <h2 className="font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.005em] sm:text-[40px]">{t('landing.consentTitle')}</h2>
        <p className="mt-4 max-w-[460px] text-[16px] leading-relaxed text-muted">{t('landing.consentBody')}</p>
      </Reveal>
      <Reveal delay={0.05}>
        <div className="rounded-[18px] border border-ink/12 bg-surface">
          <p className="border-b border-ink/10 px-5 py-3 font-mono text-[12px] text-muted">{t('landing.consentExample')}</p>
          <ul>
            {rows.map((r, i) => (
              <li key={r} className="flex min-h-[56px] items-center gap-3 border-b border-ink/10 px-5 last:border-b-0">
                <Checkbox checked={sel[i]} onChange={(v) => setSel((s) => s.map((x, k) => (k === i ? v : x)))} label={r} />
                <span className="text-[15px]">{r}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-ink/10 p-4">
            <Button full disabled={!n}>{label}</Button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function Offers() {
  const { t } = useI18n();
  const items = [
    { k: t('landing.offersOn'), v: t('landing.offersOnList'), dot: 'bg-forest' },
    { k: t('landing.offersKey'), v: t('landing.offersKeyList'), dot: 'bg-butter' },
    { k: t('landing.offersPartner'), v: t('landing.offersPartnerList'), dot: 'bg-ink/25' },
  ];
  return (
    <section id="offers" className={clsx(WRAP, 'scroll-mt-16 py-16 md:py-24')}>
      <Reveal>
        <h2 className="font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.005em] sm:text-[40px]">{t('landing.offersTitle')}</h2>
        <p className="mt-3 max-w-[560px] text-[16px] leading-relaxed text-muted">{t('landing.offersIntro')}</p>
      </Reveal>
      <dl className="mt-10 border-t border-ink/12">
        {items.map((it) => (
          <div key={it.k} className="grid gap-1.5 border-b border-ink/12 py-5 md:grid-cols-[1fr_2.1fr] md:py-6">
            <dt className="flex items-center gap-2 text-[15px] font-semibold"><span className={clsx('h-2 w-2 rounded-full', it.dot)} aria-hidden />{it.k}</dt>
            <dd className="text-[15px] leading-relaxed text-muted">{it.v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Trust() {
  const { t } = useI18n();
  return (
    <section id="trust" className="scroll-mt-16 bg-plum text-on-plum">
      <div className={clsx(WRAP, 'py-16 md:py-24')}>
        <Reveal><h2 className="max-w-[700px] font-display text-[34px] font-extrabold leading-[1.04] tracking-[-0.005em] sm:text-[46px]">{t('landing.trustTitle')}</h2></Reveal>
        <ol className="mt-10 border-t border-on-plum/20">
          {[1, 2, 3].map((n) => (
            <li key={n} className="grid grid-cols-[2.5rem_1fr] gap-x-4 gap-y-1.5 border-b border-on-plum/20 py-6 md:grid-cols-[1fr_1fr_1.1fr]">
              <span className="font-mono text-[13px] opacity-60">0{n}</span>
              <h3 className="text-[16px] font-semibold">{t(`landing.trust${n}`)}</h3>
              <p className="col-start-2 text-[15px] leading-relaxed opacity-75 md:col-start-auto">{t(`landing.trust${n}d`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Pricing() {
  const { t, locale } = useI18n();
  const fmt = (p: number | null, cur: string) => (p === null ? t('landing.priceSoon') : p === 0 ? t('landing.priceFree') : `${new Intl.NumberFormat(locale, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(p)} ${t('landing.perMonth')}`);
  return (
    <section id="pricing" className={clsx(WRAP, 'scroll-mt-16 py-16 md:py-24')}>
      <Reveal>
        <h2 className="font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.005em] sm:text-[40px]">{t('landing.pricingTitle')}</h2>
        <p className="mt-3 text-[16px] text-muted">{t('landing.pricingIntro')}</p>
      </Reveal>
      <div className="mt-10 grid border-t border-ink/12 md:grid-cols-3 md:border-l">
        {PRICING.map((p) => (
          <div key={p.id} className={clsx('border-b border-ink/12 p-6 md:border-r', p.highlight && 'bg-surface')}>
            <p className="text-[15px] font-semibold">{p.name[locale]}</p>
            <p className="mt-2 font-display text-[26px] font-extrabold tracking-[-0.005em]">{fmt(p.price, p.currency)}</p>
            <ul className="mt-4 space-y-2 text-[14.5px] text-muted">
              {p.features.map((f) => <li key={f.fr} className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-forest" />{f[locale]}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function Faq() {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className={clsx(WRAP, 'scroll-mt-16 py-16 md:py-24')}>
      <div className="grid gap-10 md:grid-cols-[1fr_2fr]">
        <h2 className="font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.005em] sm:text-[40px]">{t('landing.faqTitle')}</h2>
        <div className="border-t border-ink/12">
          {[1, 2, 3, 4, 5].map((n, i) => {
            const isOpen = open === i;
            return (
              <div key={n} className="border-b border-ink/12">
                <h3>
                  <button className="flex min-h-[56px] w-full items-center justify-between gap-4 py-4 text-left text-[16px] font-semibold" aria-expanded={isOpen} aria-controls={`faq-${n}`} id={`faq-q-${n}`} onClick={() => setOpen(isOpen ? null : i)}>
                    {t(`landing.q${n}`)}
                    <Icon name="plus" size={18} className={clsx('shrink-0 text-muted transition-transform duration-200', isOpen && 'rotate-45')} />
                  </button>
                </h3>
                <div id={`faq-${n}`} role="region" aria-labelledby={`faq-q-${n}`} hidden={!isOpen} className="pb-5 pr-8 text-[15px] leading-relaxed text-muted">{t(`landing.a${n}`)}</div>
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
  return (
    <section className={clsx(WRAP, 'flex flex-col items-center py-20 text-center md:py-28')}>
      <Mascot pose="rest" size={150} />
      <h2 className="mt-6 max-w-[640px] font-display text-[30px] font-extrabold leading-[1.06] tracking-[-0.005em] text-balance sm:text-[40px]">{t('landing.finalTitle')}</h2>
      <Link to="/signup" className="mt-8"><Button size="lg">{t('landing.finalCta')}</Button></Link>
    </section>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-ink/12">
      <div className={clsx(WRAP, 'flex flex-col gap-3 py-8 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between')}>
        <Wordmark className="!text-[20px]" />
        <p>{t('landing.footerLegal')}</p>
        <p>{t('landing.footerMade')}</p>
      </div>
    </footer>
  );
}

export default function Landing() {
  return (
    <div className="min-h-dvh overflow-x-clip">
      <Header />
      <main>
        <Hero />
        <How />
        <Statement />
        <Demo />
        <Consent />
        <Offers />
        <Trust />
        <Pricing />
        <Faq />
        <Final />
      </main>
      <Footer />
    </div>
  );
}
