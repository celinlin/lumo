import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { useSession, applyTheme } from '@/lib/session';
import { Button, Checkbox, Highlight, Kicker, Rule } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot, type Pose } from '@/components/Mascot';
import { Wordmark } from '@/components/AppShell';
import { SwipeDemo } from '@/features/landing/SwipeDemo';
import { PRICING } from '@/features/landing/pricing';
import { BRAND } from '@shared/brand';

/** Scroll reveal — once, short, and off when the user prefers less motion. */
function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} initial={reduce ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.55, delay, ease: [0.2, 0.8, 0.2, 1] }}>
      {children}
    </motion.div>
  );
}

function Header() {
  const { t, locale, setLocale } = useI18n();
  const { me } = useSession();
  const toggleTheme = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    applyTheme(dark ? 'light' : 'dark');
  };
  return (
    <header className="sticky top-0 z-40 border-b border-ink/10 bg-bg/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
        <Link to="/" aria-label={BRAND.name}><Wordmark /></Link>
        <nav className="hidden items-center gap-7 text-[14px] font-semibold text-ink/75 lg:flex" aria-label="Sections">
          <a href="#how" className="hover:text-ink">{t('landing.navHow')}</a>
          <a href="#offers" className="hover:text-ink">{t('landing.navOffers')}</a>
          <a href="#trust" className="hover:text-ink">{t('landing.navTrust')}</a>
          <a href="#faq" className="hover:text-ink">{t('landing.navFaq')}</a>
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <button onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')} className="h-9 rounded-full px-2.5 text-[13px] font-bold text-ink/70 hover:text-ink" aria-label={t('landing.switchLang')}>{locale === 'fr' ? 'EN' : 'FR'}</button>
          <button onClick={toggleTheme} className="grid h-9 w-9 place-items-center rounded-full text-ink/70 hover:text-ink" aria-label={t('landing.themeToggle')}><Icon name="moon" size={17} /></button>
          {me ? (
            <Link to="/app/discover"><Button size="sm">{t('landing.openApp')}</Button></Link>
          ) : (
            <>
              <Link to="/login" className="hidden h-9 items-center rounded-full px-3 text-[14px] font-semibold hover:bg-ink/[0.05] sm:inline-flex">{t('landing.login')}</Link>
              <Link to="/signup"><Button size="sm">{t('landing.start')}</Button></Link>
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
    <section className="relative mx-auto max-w-[1240px] px-4 pb-16 pt-10 sm:px-6 md:pt-16 lg:grid lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-14 lg:px-10 lg:pb-24">
      <div>
        <Kicker tone="accent">{t('landing.heroKicker')}</Kicker>
        <h1 className="mt-5 font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.045em] text-ink sm:text-[64px] lg:text-[84px]">
          {t('landing.heroA')} <span className="font-serif font-medium italic tracking-[-0.03em] text-accent-ink"><Highlight>{t('landing.heroB')}</Highlight></span>
        </h1>
        <p className="mt-6 max-w-xl text-[19px] leading-snug text-ink/85 sm:text-[22px]">{t('landing.heroSub')}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link to={me ? '/app/discover' : '/signup'}><Button size="lg" full className="sm:w-auto" icon={<Icon name="arrowRight" size={18} />}>{me ? t('landing.openApp') : t('landing.heroCta')}</Button></Link>
          <a href="#how"><Button size="lg" variant="ghost" full className="sm:w-auto">{t('landing.heroCta2')}</Button></a>
        </div>
        <p className="mt-5 flex items-center gap-2 text-[13.5px] font-medium text-muted"><Icon name="shield" size={16} /> {t('landing.heroNote')}</p>
      </div>

      {/* Lumo + the live demo, like objects on a desk */}
      <div className="relative mt-14 flex flex-col items-center lg:mt-0">
        <div className="absolute -left-2 -top-10 z-10 flex items-end gap-2 sm:-left-8 lg:-left-20 lg:-top-14">
          <Mascot pose="wave" size={112} sticker />
          <p className="mb-14 max-w-[170px] rounded-[16px] rounded-bl-[4px] border border-ink/15 bg-surface px-3 py-2 text-[13px] font-medium leading-snug shadow-[3px_3px_0_rgb(var(--ink)/0.08)]">{t('landing.lumoSays')}</p>
        </div>
        <div className="mt-16 w-full max-w-[360px] lg:mt-10"><SwipeDemo /></div>
      </div>
    </section>
  );
}

function Band() {
  const { t } = useI18n();
  return (
    <section className="relative overflow-hidden bg-accent text-on-accent">
      <div className="mx-auto grid max-w-[1240px] items-center gap-8 px-4 py-16 sm:px-6 md:grid-cols-[1.2fr_0.8fr] lg:px-10 lg:py-24">
        <Reveal>
          <p className="font-wordmark text-[88px] leading-[0.8] tracking-[-0.02em] sm:text-[140px] lg:text-[190px]" aria-hidden>{BRAND.name.toLowerCase()}</p>
          <h2 className="mt-6 font-display text-[30px] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[40px]">
            {t('landing.bandA')} <span className="font-serif font-medium italic">{t('landing.bandB')}</span>
          </h2>
          <p className="mt-4 max-w-lg text-[16px] leading-relaxed opacity-90">{t('landing.bandBody')}</p>
        </Reveal>
        <Reveal delay={0.1} className="flex justify-center md:justify-end">
          <div className="rounded-full bg-bg/15 p-6"><Mascot pose="explore" size={220} /></div>
        </Reveal>
      </div>
    </section>
  );
}

function How() {
  const { t } = useI18n();
  const steps: { n: number; pose: Pose; title: string; body: string }[] = [
    { n: 1, pose: 'explore', title: t('landing.how1T'), body: t('landing.how1B') },
    { n: 2, pose: 'write', title: t('landing.how2T'), body: t('landing.how2B') },
    { n: 3, pose: 'wait', title: t('landing.how3T'), body: t('landing.how3B') },
    { n: 4, pose: 'send', title: t('landing.how4T'), body: t('landing.how4B') },
  ];
  return (
    <section id="how" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
      <Reveal className="max-w-3xl">
        <Kicker>{t('landing.howKicker')}</Kicker>
        <h2 className="mt-3 font-display text-[36px] font-extrabold leading-[1] tracking-[-0.035em] sm:text-[52px]">{t('landing.howTitle')}</h2>
      </Reveal>
      <ol className="mt-14 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, k) => (
          <Reveal key={s.n} delay={k * 0.06}>
            <li className="list-none">
              <Rule index={s.n} />
              <Mascot pose={s.pose} size={118} className="mt-5" />
              <h3 className="mt-3 font-display text-[26px] font-extrabold tracking-[-0.03em]">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink/75">{s.body}</p>
            </li>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}

function Tailoring() {
  const { t } = useI18n();
  return (
    <section className="border-y border-ink/10 bg-surface/60">
      <div className="mx-auto grid max-w-[1240px] gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:px-10 lg:py-28">
        <Reveal>
          <Kicker>{t('landing.cvKicker')}</Kicker>
          <h2 className="mt-3 font-display text-[36px] font-extrabold leading-[1] tracking-[-0.035em] sm:text-[52px]">{t('landing.cvTitle')}</h2>
          <p className="mt-5 max-w-md text-[16.5px] leading-relaxed text-ink/80">{t('landing.cvBody')}</p>
          <p className="mt-5 flex items-center gap-2 text-[14px] font-semibold"><Icon name="check" size={17} className="text-accent-ink" />{t('landing.cvNote')}</p>
        </Reveal>
        <Reveal delay={0.1}>
          {/* A paper page with a tracked change */}
          <div className="relative mx-auto max-w-[520px] rotate-[-1.2deg] rounded-[6px] border border-ink/15 bg-[#FFFDF8] p-7 text-[#2A1A14] shadow-[8px_8px_0_rgb(var(--ink)/0.1)] sm:p-9">
            <div className="h-3 w-28 rounded-full bg-[#2A1A14]/80" />
            <div className="mt-2 h-2 w-44 rounded-full bg-[#2A1A14]/25" />
            <div className="mt-7 text-[11px] font-bold uppercase tracking-[0.16em] text-[#B22E0A]">{t('landing.cvBefore')}</div>
            <p className="mt-1.5 text-[15px] leading-snug text-[#2A1A14]/55 line-through decoration-[#B22E0A]/60">{t('landing.cvLineBefore')}</p>
            <div className="mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#4A6538]">{t('landing.cvAfter')}</div>
            <p className="mt-1.5 text-[16px] font-medium leading-snug"><span className="marker">{t('landing.cvLineAfter')}</span></p>
            <div className="mt-6 space-y-2">{[90, 76, 84].map((w) => <div key={w} className="h-2 rounded-full bg-[#2A1A14]/12" style={{ width: `${w}%` }} />)}</div>
            <div className="mt-7 flex flex-wrap gap-1.5">
              {[t('landing.cvTag1'), t('landing.cvTag2'), t('landing.cvTag3')].map((x) => <span key={x} className="rounded-full border border-[#2A1A14]/20 px-2.5 py-1 text-[11.5px] font-semibold">{x}</span>)}
            </div>
            <div className="absolute -bottom-10 -right-4 sm:-right-10"><Mascot pose="prepare" size={110} /></div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Authorize() {
  const { t } = useI18n();
  const items = [t('landing.authItem1'), t('landing.authItem2'), t('landing.authItem3')];
  const [checked, setChecked] = useState<boolean[]>([false, false, false]);
  const [sent, setSent] = useState(false);
  const n = checked.filter(Boolean).length;
  const label = n === 0 ? t('landing.authBtnNone') : n === 1 ? t('landing.authBtnOne') : t('landing.authBtn', { n });
  return (
    <section className="bg-plum text-on-plum">
      <div className="mx-auto grid max-w-[1240px] gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:items-center lg:px-10 lg:py-28">
        <Reveal>
          <Kicker className="!text-butter">{t('landing.authKicker')}</Kicker>
          <h2 className="mt-3 font-display text-[36px] font-extrabold leading-[1] tracking-[-0.035em] sm:text-[52px]">{t('landing.authTitle')}</h2>
          <p className="mt-5 max-w-md text-[16.5px] leading-relaxed opacity-85">{t('landing.authBody')}</p>
          <p className="mt-6 max-w-md border-l-2 border-butter/60 pl-4 text-[14.5px] leading-relaxed opacity-80">{t('landing.authBlocked')}</p>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="rounded-[22px] bg-bg p-5 text-ink sm:p-6">
            <div className="mb-3 flex items-center justify-between">
              <Kicker>{t('landing.authExample')}</Kicker>
              {sent && <Mascot pose="send" size={56} />}
            </div>
            {!sent ? (
              <>
                <ul className="divide-y divide-ink/10">
                  {items.map((it, k) => (
                    <li key={it} className="flex items-center gap-3 py-3.5">
                      <Checkbox checked={checked[k]} onChange={(v) => setChecked((c) => c.map((x, j) => (j === k ? v : x)))} label={it} />
                      <span className="text-[15px] font-semibold">{it}</span>
                    </li>
                  ))}
                </ul>
                <Button full size="lg" className="mt-4" disabled={n === 0} onClick={() => setSent(true)}>{label}</Button>
              </>
            ) : (
              <div className="py-6 text-center">
                <Mascot pose="send" size={120} className="mx-auto" />
                <p className="mt-3 text-[16px] font-semibold">{t('landing.authSent')}</p>
                <button className="link mt-3 text-[13.5px]" onClick={() => { setSent(false); setChecked([false, false, false]); }}>{t('landing.demoAgain')}</button>
              </div>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Sources() {
  const { t } = useI18n();
  return (
    <section id="offers" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
      <div className="grid gap-12 lg:grid-cols-[0.95fr_1.05fr]">
        <Reveal>
          <Kicker>{t('landing.srcKicker')}</Kicker>
          <h2 className="mt-3 font-display text-[36px] font-extrabold leading-[1] tracking-[-0.035em] sm:text-[48px]">{t('landing.srcTitle')}</h2>
          <p className="mt-5 max-w-md text-[16.5px] leading-relaxed text-ink/80">{t('landing.srcBody')}</p>
          <Mascot pose="analyze" size={130} className="mt-8 hidden lg:block" />
        </Reveal>
        <Reveal delay={0.1} className="space-y-8">
          <div>
            <p className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.14em] text-forest"><span className="h-2 w-2 rounded-full bg-forest" />{t('landing.srcOn')}</p>
            <p className="mt-3 text-[18px] leading-relaxed">{t('landing.srcOnList')}</p>
          </div>
          <Rule />
          <div>
            <p className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.14em] text-muted"><span className="h-2 w-2 rounded-full border border-muted" />{t('landing.srcSoon')}</p>
            <p className="mt-3 text-[18px] leading-relaxed text-ink/80">{t('landing.srcSoonList')}</p>
          </div>
          <Rule />
          <p className="font-serif text-[22px] italic leading-snug text-accent-ink">{t('landing.srcNever')}</p>
        </Reveal>
      </div>
    </section>
  );
}

function Trust() {
  const { t } = useI18n();
  const rows = [1, 2, 3, 4].map((k) => ({ title: t(`landing.trust${k}T`), body: t(`landing.trust${k}B`) }));
  return (
    <section id="trust" className="scroll-mt-20 border-t border-ink/10">
      <div className="mx-auto max-w-[1240px] px-4 py-20 sm:px-6 lg:px-10 lg:py-24">
        <Reveal className="flex items-end justify-between gap-6">
          <div>
            <Kicker>{t('landing.trustKicker')}</Kicker>
            <h2 className="mt-3 font-display text-[36px] font-extrabold leading-[1] tracking-[-0.035em] sm:text-[52px]">{t('landing.trustTitle')}</h2>
          </div>
          <Mascot pose="idle" size={96} className="hidden sm:block" />
        </Reveal>
        <dl className="mt-12 grid gap-x-10 sm:grid-cols-2">
          {rows.map((r, k) => (
            <Reveal key={r.title} delay={k * 0.05}>
              <div className="flex gap-5 border-t border-ink/15 py-6">
                <span className="font-display text-[15px] font-extrabold tabular text-accent-ink">{String(k + 1).padStart(2, '0')}</span>
                <div>
                  <dt className="font-display text-[22px] font-extrabold tracking-[-0.02em]">{r.title}</dt>
                  <dd className="mt-1.5 text-[15px] leading-relaxed text-ink/75">{r.body}</dd>
                </div>
              </div>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Pricing() {
  const { t, locale } = useI18n();
  return (
    <section className="bg-butter/45">
      <div className="mx-auto max-w-[1240px] px-4 py-20 sm:px-6 lg:px-10 lg:py-24">
        <Reveal>
          <Kicker>{t('landing.priceKicker')}</Kicker>
          <h2 className="mt-3 font-display text-[36px] font-extrabold leading-[1] tracking-[-0.035em] sm:text-[48px]">{t('landing.priceTitle')}</h2>
          <p className="mt-3 text-[15px] text-ink/75">{t('landing.priceNote')}</p>
        </Reveal>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {PRICING.map((p, k) => (
            <Reveal key={p.id} delay={k * 0.06}>
              <div className={clsx('flex h-full flex-col rounded-[22px] p-6', p.highlight ? 'bg-ink text-bg' : 'border border-ink/15 bg-bg')}>
                <h3 className="font-display text-[22px] font-extrabold tracking-[-0.02em]">{p.name[locale]}</h3>
                <p className="mt-4 font-display text-[30px] font-extrabold tracking-[-0.03em]">
                  {p.price === null ? <span className="font-serif text-[24px] font-medium italic">{t('landing.priceSoon')}</span> : p.price === 0 ? t('landing.priceFree') : <>{p.price} € <span className="text-[14px] font-semibold opacity-70">{t('landing.perMonth')}</span></>}
                </p>
                <ul className="mt-5 space-y-2.5 text-[14.5px]">
                  {p.features.map((f) => <li key={f.fr} className="flex gap-2.5"><Icon name="check" size={17} className={clsx('mt-0.5 shrink-0', p.highlight ? 'text-butter' : 'text-accent-ink')} />{f[locale]}</li>)}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(1);
  return (
    <section id="faq" className="mx-auto max-w-[900px] scroll-mt-20 px-4 py-20 sm:px-6 lg:py-28">
      <Reveal>
        <Kicker>{t('landing.faqKicker')}</Kicker>
        <h2 className="mt-3 font-display text-[36px] font-extrabold leading-[1] tracking-[-0.035em] sm:text-[48px]">{t('landing.faqTitle')}</h2>
      </Reveal>
      <div className="mt-10 border-b border-ink/15">
        {[1, 2, 3, 4, 5].map((k) => {
          const isOpen = open === k;
          return (
            <div key={k} className="border-t border-ink/15">
              <h3>
                <button onClick={() => setOpen(isOpen ? null : k)} aria-expanded={isOpen} aria-controls={`faq-${k}`} className="flex w-full items-center justify-between gap-4 py-5 text-left font-display text-[19px] font-bold tracking-[-0.015em] sm:text-[21px]">
                  {t(`landing.q${k}`)}
                  <span className={clsx('grid h-8 w-8 shrink-0 place-items-center rounded-full border border-ink/20 transition-transform', isOpen && 'rotate-45 bg-ink text-bg')}><Icon name="plus" size={16} /></span>
                </button>
              </h3>
              <div id={`faq-${k}`} hidden={!isOpen} className="pb-6 pr-12 text-[15.5px] leading-relaxed text-ink/80">{t(`landing.a${k}`)}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Final() {
  const { t } = useI18n();
  const { me } = useSession();
  return (
    <section className="px-4 pb-10 sm:px-6 lg:px-10">
      <div className="relative mx-auto max-w-[1240px] overflow-hidden rounded-[30px] bg-ink px-6 py-16 text-bg sm:px-12 lg:py-20">
        <div className="relative z-10 max-w-2xl">
          <h2 className="font-display text-[40px] font-extrabold leading-[0.98] tracking-[-0.04em] sm:text-[64px]">
            {t('landing.finalA')} <span className="font-serif font-medium italic text-butter">{t('landing.finalB')}</span>
          </h2>
          <Link to={me ? '/app/discover' : '/signup'} className="mt-8 inline-block"><Button size="lg" icon={<Icon name="arrowRight" size={18} />}>{me ? t('landing.openApp') : t('landing.finalCta')}</Button></Link>
        </div>
        <div className="mt-10 flex justify-end sm:absolute sm:bottom-6 sm:right-10 sm:mt-0"><Mascot pose="celebrate" size={170} /></div>
      </div>
    </section>
  );
}

function Footer() {
  const { t, locale, setLocale } = useI18n();
  return (
    <footer className="mx-auto max-w-[1240px] px-4 pb-12 pt-6 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-6 border-t border-ink/15 pt-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Wordmark />
          <p className="mt-2 text-[13px] text-muted">{BRAND.tagline[locale]} · {t('landing.footMade')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-muted">
          <span>{t('landing.footLegal')}</span>
          <span>{t('landing.footPrivacy')}</span>
          <span>{t('landing.footTerms')}</span>
          <button onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')} className="font-semibold text-ink">{t('landing.switchLang')}</button>
        </div>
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
        <Band />
        <How />
        <Tailoring />
        <Authorize />
        <Sources />
        <Trust />
        <Pricing />
        <Faq />
        <Final />
      </main>
      <Footer />
    </div>
  );
}
