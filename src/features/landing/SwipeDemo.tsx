import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useTransform, animate, useReducedMotion, type PanInfo } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { Icon } from '@/components/Icon';
import { AgentMark } from '@/components/Agent';
import { CompanyLogo, MatchRing } from '@/components/ui';
import { haptic } from '@/lib/haptics';

/** Illustrative cards — fictional companies, clearly labelled as examples. */
const CARDS = {
  fr: [
    { company: 'Atelier Nova', title: 'Chef·fe de projet digital', place: 'Paris · Hybride', contract: 'CDI', salary: '45–52 k€', score: 86, skills: ['Gestion de projet', 'Agile', 'SQL'], reason: 'Recoupe ton expérience de refonte de parcours.' },
    { company: 'Helio Mobility', title: 'Product Analyst', place: 'Lyon · Hybride', contract: 'CDI', salary: null, score: 74, skills: ['SQL', 'Power BI', 'Produit'], reason: 'Tes tableaux de bord de conversion comptent ici.' },
    { company: 'Quartz Santé', title: 'Product Owner', place: 'Télétravail', contract: 'CDI', salary: '55–62 k€', score: 69, skills: ['Backlog', 'Recherche utilisateur', 'Scrum'], reason: 'Compétences transférables depuis la gestion de projet.' },
    { company: 'Brindille', title: 'Stage — Business Ops', place: 'Paris · Hybride', contract: 'Stage', salary: '1 400 € / mois', score: 61, skills: ['Excel', 'Logistique', 'Analyse'], reason: 'Une piste de découverte, hors de tes habitudes.' },
  ],
  en: [
    { company: 'Atelier Nova', title: 'Digital Project Manager', place: 'Paris · Hybrid', contract: 'Permanent', salary: '€45–52k', score: 86, skills: ['Project management', 'Agile', 'SQL'], reason: 'Overlaps your journey-redesign experience.' },
    { company: 'Helio Mobility', title: 'Product Analyst', place: 'Lyon · Hybrid', contract: 'Permanent', salary: null, score: 74, skills: ['SQL', 'Power BI', 'Product'], reason: 'Your conversion dashboards count here.' },
    { company: 'Quartz Health', title: 'Product Owner', place: 'Remote', contract: 'Permanent', salary: '€55–62k', score: 69, skills: ['Backlog', 'User research', 'Scrum'], reason: 'Transferable skills from project management.' },
    { company: 'Brindille', title: 'Internship — Business Ops', place: 'Paris · Hybrid', contract: 'Internship', salary: '€1,400 / month', score: 61, skills: ['Excel', 'Logistics', 'Analysis'], reason: 'A discovery pick, outside your usual path.' },
  ],
};

type Phase = 'deck' | 'preparing' | 'ready' | 'sending' | 'sent' | 'done';

export function SwipeDemo() {
  const { t, locale } = useI18n();
  const cards = CARDS[locale];
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<Phase>('deck');
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState(false);
  const reduce = useReducedMotion();

  // Preparation sequence after a like.
  useEffect(() => {
    if (phase !== 'preparing') return;
    setStep(0);
    setChecked(false);
    const timers = [1, 2, 3, 4].map((n) => setTimeout(() => setStep(n), reduce ? 50 * n : 650 * n));
    const done = setTimeout(() => { setPhase('ready'); setChecked(true); haptic(10); }, reduce ? 300 : 3000);
    return () => { timers.forEach(clearTimeout); clearTimeout(done); };
  }, [phase, reduce]);

  useEffect(() => {
    if (phase !== 'sending') return;
    const tm = setTimeout(() => { setPhase('sent'); haptic([10, 40, 10]); }, reduce ? 200 : 1300);
    return () => clearTimeout(tm);
  }, [phase, reduce]);

  const next = () => {
    if (i + 1 >= cards.length) setPhase('done');
    else { setI(i + 1); setPhase('deck'); }
  };
  const decide = (d: 'like' | 'pass') => {
    haptic(8);
    if (d === 'pass') next();
    else setPhase('preparing');
  };
  const reset = () => { setI(0); setPhase('deck'); };

  return (
    <div className="relative mx-auto w-[300px] sm:w-[318px]">
      {/* Phone frame */}
      <div className="relative rounded-[52px] bg-[#111318] p-[10px] shadow-[0_50px_100px_-30px_rgba(25,29,36,.55),0_0_0_1px_rgba(255,255,255,.06)_inset]">
        <div className="absolute left-1/2 top-[18px] z-20 h-[26px] w-[92px] -translate-x-1/2 rounded-full bg-black" aria-hidden />
        <div className="relative h-[600px] overflow-hidden rounded-[42px] bg-bg sm:h-[628px]" data-theme-scope>
          {/* status bar */}
          <div className="flex items-center justify-between px-7 pt-[18px] text-[11px] font-semibold tabular">
            <span>9:41</span>
            <span className="flex items-center gap-1" aria-hidden>
              <span className="h-2 w-3 rounded-[2px] bg-ink/80" />
              <span className="h-2.5 w-5 rounded-[3px] border border-ink/60 p-[1.5px]"><span className="block h-full w-3/4 rounded-[1px] bg-ink/80" /></span>
            </span>
          </div>
          {/* app header */}
          <div className="mt-5 flex items-center justify-between px-5">
            <div className="flex items-center gap-2">
              <AgentMark state={phase === 'preparing' ? 'preparing' : phase === 'ready' ? 'waiting' : phase === 'sent' ? 'sent' : 'searching'} size={26} />
              <span className="font-display text-[15px] font-extrabold">Daily Drop</span>
            </div>
            <span className="rounded-full bg-lavender px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-iris-ink">{t('landing.demoExample')}</span>
          </div>
          <p className="mt-2 px-5 text-[12.5px] leading-snug text-muted">{t('landing.demoDaily')}</p>
          {/* progress dots */}
          <div className="mt-3 flex gap-1 px-5" aria-hidden>
            {cards.map((_, k) => <span key={k} className={clsx('h-1 flex-1 rounded-full transition-colors', k < i || (k === i && phase !== 'deck') || phase === 'done' ? 'bg-lime' : k === i ? 'bg-ink/40' : 'bg-ink/10')} />)}
          </div>

          <div className="relative mx-4 mt-4 h-[356px] sm:h-[382px]">
            <AnimatePresence mode="popLayout">
              {phase === 'deck' && (
                <>
                  {cards.slice(i + 1, i + 3).reverse().map((c, k, arr) => {
                    const depth = arr.length - k;
                    return (
                      <motion.div key={`bg-${i + depth}`} className="absolute inset-0 rounded-[26px] border border-line bg-surface" initial={false} animate={{ scale: 1 - depth * 0.045, y: depth * 12, opacity: 1 - depth * 0.25 }} transition={{ type: 'spring', stiffness: 300, damping: 30 }} aria-hidden>
                        <div className="p-5 opacity-50"><CompanyLogo name={c.company} size={40} /></div>
                      </motion.div>
                    );
                  })}
                  <DemoCard key={`c-${i}`} card={cards[i]} onDecide={decide} />
                </>
              )}
              {(phase === 'preparing' || phase === 'ready' || phase === 'sending' || phase === 'sent') && (
                <PrepPanel key={`prep-${i}`} card={cards[i]} phase={phase} step={step} checked={checked} onCheck={setChecked} onAuthorize={() => setPhase('sending')} onNext={next} />
              )}
              {phase === 'done' && (
                <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="absolute inset-0 flex flex-col items-center justify-center rounded-[26px] bg-lavender p-6 text-center">
                  <AgentMark state="sent" size={56} />
                  <p className="mt-5 font-display text-xl font-extrabold">{t('landing.demoDone')}</p>
                  <p className="mt-2 text-[13px] text-ink/70">{t('landing.demoDoneSub')}</p>
                  <button onClick={reset} className="mt-6 inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-semibold text-bg">
                    <Icon name="refresh" size={16} /> {t('landing.demoReset')}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* action bar */}
          <div className={clsx('absolute inset-x-0 bottom-3 flex items-center justify-center gap-5 transition-opacity', phase !== 'deck' && 'pointer-events-none opacity-0')}>
            <button aria-label={t('landing.demoPass')} onClick={() => decide('pass')} className="grid h-12 w-12 place-items-center rounded-full bg-surface text-ink shadow-card ring-1 ring-line transition hover:scale-105 active:scale-95">
              <Icon name="x" size={24} strokeWidth={2.2} />
            </button>
            <button aria-label={t('landing.demoLike')} onClick={() => decide('like')} className="grid h-14 w-14 place-items-center rounded-full bg-iris text-white shadow-[0_14px_30px_-10px_rgb(var(--iris)/.9)] transition hover:scale-105 active:scale-95">
              <Icon name="heart" size={26} strokeWidth={2.2} filled />
            </button>
          </div>
        </div>
      </div>
      <p className="mt-4 text-center text-[12px] text-muted">
        <span className="font-semibold text-ink">{t('landing.demoLabel')}</span> · {t('landing.demoHint')}
      </p>
    </div>
  );
}

function DemoCard({ card, onDecide }: { card: (typeof CARDS)['fr'][number]; onDecide: (d: 'like' | 'pass') => void }) {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-14, 14]);
  const likeO = useTransform(x, [20, 110], [0, 1]);
  const passO = useTransform(x, [-110, -20], [1, 0]);
  const [exitX, setExitX] = useState(0);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const dir = info.offset.x > 100 || info.velocity.x > 600 ? 1 : info.offset.x < -100 || info.velocity.x < -600 ? -1 : 0;
    if (dir === 0) {
      animate(x, 0, { type: 'spring', stiffness: 500, damping: 30 });
      return;
    }
    setExitX(dir * 420);
    onDecide(dir > 0 ? 'like' : 'pass');
  };

  return (
    <motion.div
      className="absolute inset-0 cursor-grab touch-pan-y select-none rounded-[26px] border border-line bg-surface p-5 pb-12 shadow-card active:cursor-grabbing"
      style={{ x, rotate }}
      drag={reduce ? false : 'x'}
      dragElastic={0.9}
      dragConstraints={{ left: 0, right: 0 }}
      onDragEnd={onDragEnd}
      initial={{ scale: 0.95, y: 12, opacity: 0 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      exit={{ x: exitX || 0, opacity: 0, rotate: exitX > 0 ? 18 : exitX < 0 ? -18 : 0, transition: { duration: 0.32 } }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
    >
      <motion.span style={{ opacity: likeO }} className="absolute right-4 top-4 rotate-6 rounded-lg border-2 border-forest px-2 py-0.5 text-[12px] font-extrabold uppercase tracking-wider text-forest">✓ {t('landing.demoLike').split(' ')[0]}</motion.span>
      <motion.span style={{ opacity: passO }} className="absolute left-4 top-4 -rotate-6 rounded-lg border-2 border-ink/40 px-2 py-0.5 text-[12px] font-extrabold uppercase tracking-wider text-muted">{t('landing.demoPass')}</motion.span>
      <div className="flex items-start justify-between">
        <CompanyLogo name={card.company} size={42} />
        <MatchRing score={card.score} size={46} label={`${card.score}% ${t('landing.demoMatch')}`} />
      </div>
      <p className="mt-3 text-[12.5px] font-semibold text-muted">{card.company}</p>
      <h3 className="mt-0.5 font-display text-[20px] font-extrabold leading-[1.1] tracking-tight">{card.title}</h3>
      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
        <span className="rounded-full bg-raised px-2.5 py-1">{card.place}</span>
        <span className="rounded-full bg-raised px-2.5 py-1">{card.contract}</span>
        {card.salary && <span className="rounded-full bg-raised px-2.5 py-1">{card.salary}</span>}
      </div>
      <div className="mt-3 border-t border-line/70 pt-3">
        <div className="flex flex-wrap gap-1.5">
          {card.skills.map((s) => <span key={s} className="rounded-full bg-lavender px-2.5 py-1 text-[11.5px] font-semibold text-iris-ink">{s}</span>)}
        </div>
        <p className="mt-2.5 flex gap-2 text-[12.5px] leading-snug text-ink/80">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-lime ring-2 ring-lime/40" />
          {card.reason}
        </p>
      </div>
    </motion.div>
  );
}

function PrepPanel({ card, phase, step, checked, onCheck, onAuthorize, onNext }: { card: (typeof CARDS)['fr'][number]; phase: Phase; step: number; checked: boolean; onCheck: (v: boolean) => void; onAuthorize: () => void; onNext: () => void }) {
  const { t } = useI18n();
  const steps = useMemo(() => [t('landing.demoStep1'), t('landing.demoStep2'), t('landing.demoStep3'), t('landing.demoStep4')], [t]);
  const ready = phase !== 'preparing';
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="absolute inset-0 flex flex-col rounded-[26px] border border-line bg-surface p-5 shadow-card">
      <div className="flex items-center gap-3">
        <CompanyLogo name={card.company} size={40} />
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold text-muted">{card.company}</p>
          <p className="truncate font-display text-[15px] font-extrabold">{card.title}</p>
        </div>
      </div>
      <ul className="mt-5 space-y-2.5">
        {steps.map((s, k) => {
          const done = step > k || ready;
          const active = step === k && !ready;
          return (
            <motion.li key={s} initial={{ opacity: 0, x: -6 }} animate={{ opacity: done || active ? 1 : 0.35, x: 0 }} transition={{ delay: k * 0.05 }} className="flex items-center gap-3 text-[13px] font-semibold">
              <span className={clsx('grid h-6 w-6 shrink-0 place-items-center rounded-full transition-colors', done ? 'bg-lime text-lime-ink' : 'bg-raised text-muted')}>
                {done ? <Icon name="check" size={14} strokeWidth={2.6} /> : active ? <span className="h-2 w-2 animate-pulse rounded-full bg-iris" /> : <span className="h-1.5 w-1.5 rounded-full bg-ink/25" />}
              </span>
              {s}
            </motion.li>
          );
        })}
      </ul>

      <div className="mt-auto">
        <AnimatePresence mode="wait">
          {phase === 'sent' ? (
            <motion.div key="sent" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} className="rounded-2xl bg-forest/10 p-4">
              <p className="flex items-center gap-2 font-display text-[15px] font-extrabold text-forest">
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }} className="grid h-7 w-7 place-items-center rounded-full bg-forest text-white">
                  <Icon name="check" size={16} strokeWidth={2.8} />
                </motion.span>
                {t('landing.demoSent')}
              </p>
              <button onClick={onNext} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[12.5px] font-semibold text-bg">
                {t('common.next')} <Icon name="arrowRight" size={14} />
              </button>
            </motion.div>
          ) : (
            <motion.div key="auth" initial={{ opacity: 0 }} animate={{ opacity: ready ? 1 : 0.4 }}>
              <label className="flex items-center gap-3 rounded-2xl bg-raised p-3">
                <button
                  type="button" role="checkbox" aria-checked={checked} disabled={!ready} onClick={() => onCheck(!checked)}
                  aria-label={card.title}
                  className={clsx('grid h-6 w-6 shrink-0 place-items-center rounded-[8px] border-2 transition', checked ? 'border-iris bg-iris text-white' : 'border-ink/30 bg-surface')}
                >
                  {checked && <Icon name="check" size={13} strokeWidth={3} />}
                </button>
                <span className="text-[12.5px] font-semibold">{card.company} · {card.title}</span>
              </label>
              <button
                disabled={!ready || !checked || phase === 'sending'}
                onClick={onAuthorize}
                className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-iris text-[13.5px] font-semibold text-white transition disabled:opacity-40"
              >
                {phase === 'sending' ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <Icon name="send" size={16} />}
                {t('landing.demoAuthorize')}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
