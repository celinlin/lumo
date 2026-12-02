import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, animate, type PanInfo } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { MatchRing } from '@/components/ui';

/** Illustrative cards only — fictional companies, always labelled « Exemple ». */
const CARDS = [
  { company: 'Atelier Nova', title: { fr: 'Chef de projet digital', en: 'Digital Project Manager' }, meta: { fr: 'Paris · CDI · Hybride', en: 'Paris · Permanent · Hybrid' }, pay: '45–52 k€', mission: { fr: 'Piloter la refonte de l\'inscription des commerçants, de la discovery au lancement.', en: 'Lead the merchant sign-up redesign, from discovery to launch.' }, score: 88, why: { fr: 'Tu as déjà piloté une refonte de parcours.', en: 'You\'ve already led a journey redesign.' }, tone: 'bg-accent-tint' },
  { company: 'Helio', title: { fr: 'Data Analyst', en: 'Data Analyst' }, meta: { fr: 'Lyon · CDI', en: 'Lyon · Permanent' }, pay: null, mission: { fr: 'Construire les tableaux de bord de la flotte de vélos et guider les choix produit.', en: 'Build the bike-fleet dashboards and guide product decisions.' }, score: 74, why: { fr: 'SQL et tableaux de bord : c\'est ton quotidien.', en: 'SQL and dashboards: your daily bread.' }, tone: 'bg-butter/70' },
  { company: 'Studio Pivot', title: { fr: 'Product Designer', en: 'Product Designer' }, meta: { fr: 'Bordeaux · CDI · Hybride', en: 'Bordeaux · Permanent · Hybrid' }, pay: '42–50 k€', mission: { fr: 'Concevoir des applis pour des marques culturelles et sportives.', en: 'Design apps for cultural and sports brands.' }, score: 69, why: { fr: 'Une piste à explorer, hors de tes habitudes.', en: 'Worth exploring, a bit off your usual path.' }, tone: 'bg-sky/50' },
];

function Card({ i, top, onDecide }: { i: number; top: boolean; onDecide: (d: 'like' | 'pass') => void }) {
  const { t, locale } = useI18n();
  const c = CARDS[i];
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-12, 12]);
  const like = useTransform(x, [30, 120], [0, 1]);
  const pass = useTransform(x, [-120, -30], [1, 0]);
  const end = (_: unknown, info: PanInfo) => {
    const v = info.offset.x + info.velocity.x * 0.2;
    if (Math.abs(v) > 110) {
      animate(x, Math.sign(v) * 520, { type: 'spring', stiffness: 260, damping: 30 });
      setTimeout(() => onDecide(v > 0 ? 'like' : 'pass'), 160);
    } else animate(x, 0, { type: 'spring', stiffness: 500, damping: 32 });
  };
  return (
    <motion.article
      style={{ x, rotate }}
      drag={top ? 'x' : false}
      dragElastic={0.9}
      onDragEnd={end}
      initial={{ scale: 0.95, y: 14, opacity: 0 }}
      animate={{ scale: top ? 1 : 0.95, y: top ? 0 : 14, opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      className={clsx('absolute inset-0 flex cursor-grab touch-pan-y select-none flex-col overflow-hidden rounded-[26px] border border-ink/15 bg-surface shadow-[5px_5px_0_rgb(var(--ink)/0.1)] active:cursor-grabbing', !top && 'pointer-events-none')}
      aria-hidden={!top}
    >
      <div className={clsx('relative px-5 pb-4 pt-5', c.tone)}>
        <div className="flex items-center justify-between">
          <span className="text-[14px] font-semibold">{c.company}</span>
          <span className="rounded-full border border-ink/20 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-ink/70">{t('landing.demoLabel')}</span>
        </div>
        <h3 className="mt-6 font-display text-[27px] font-extrabold leading-[1.02] tracking-[-0.005em]">{c.title[locale]}</h3>
        <p className="mt-2 text-[13.5px] text-ink/75">{c.meta[locale]}{c.pay ? ` · ${c.pay}` : ''}</p>
        <motion.span style={{ opacity: like }} className="absolute right-4 top-14 rotate-[8deg] rounded-[10px] border-2 border-accent px-2.5 py-1 font-display text-[15px] font-extrabold uppercase text-accent-ink">{t('landing.demoLike')}</motion.span>
        <motion.span style={{ opacity: pass }} className="absolute left-4 top-14 -rotate-[8deg] rounded-[10px] border-2 border-ink/60 px-2.5 py-1 font-display text-[15px] font-extrabold uppercase text-ink/70">{t('landing.demoPass')}</motion.span>
      </div>
      <p className="px-5 pt-4 text-[14px] leading-relaxed text-ink/75"><span className="mr-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{locale === 'fr' ? 'Mission' : 'Role'}</span>{c.mission[locale]}</p>
      <div className="mt-auto flex items-center gap-3 px-5 pb-5 pt-4">
        <MatchRing score={c.score} size={50} label={`${c.score}% ${t('landing.demoMatch')}`} />
        <p className="font-serif text-[16px] italic leading-snug">{c.why[locale]}</p>
      </div>
    </motion.article>
  );
}

export function SwipeDemo() {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const [idx, setIdx] = useState(0);
  const [prep, setPrep] = useState<{ company: string; step: number } | null>(null);

  useEffect(() => {
    if (!prep || prep.step >= 3) return;
    const id = setTimeout(() => setPrep((p) => (p ? { ...p, step: p.step + 1 } : p)), reduce ? 300 : 900);
    return () => clearTimeout(id);
  }, [prep, reduce]);

  const decide = (d: 'like' | 'pass') => {
    if (idx >= CARDS.length) return;
    if (d === 'like') setPrep({ company: CARDS[idx].company, step: 0 });
    setIdx((i) => i + 1);
  };
  const done = idx >= CARDS.length;
  const steps = [t('landing.demoStep1'), t('landing.demoStep2'), t('landing.demoStep3')];

  return (
    <div className="w-full max-w-[360px]">
      <div className="relative h-[330px]">
        <AnimatePresence>
          {!done && CARDS.slice(idx, idx + 2).reverse().map((_, k, arr) => {
            const i = idx + (arr.length - 1 - k);
            return <Card key={i} i={i} top={i === idx} onDecide={decide} />;
          })}
        </AnimatePresence>
        {done && (
          <div className="absolute inset-0 grid place-items-center rounded-[26px] border border-dashed border-ink/25 text-center">
            <div className="px-6">
              <Mascot pose="write" size={110} className="mx-auto" />
              <p className="mt-2 text-[14.5px] font-semibold">{t('landing.demoDone')}</p>
              <button onClick={() => { setIdx(0); setPrep(null); }} className="link mt-3 text-[13.5px]">{t('landing.demoAgain')}</button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-5 flex items-center justify-center gap-4">
        <button onClick={() => decide('pass')} disabled={done} aria-label={t('landing.demoPass')} className="grid h-14 w-14 place-items-center rounded-full border-[1.5px] border-ink/70 bg-surface transition active:translate-y-[1px] disabled:opacity-40">
          <Icon name="x" size={22} strokeWidth={2.2} />
        </button>
        <button onClick={() => decide('like')} disabled={done} aria-label={t('landing.demoLike')} className="grid h-16 w-16 place-items-center rounded-full bg-accent text-on-accent shadow-[inset_0_-3px_0_rgb(0_0_0/0.18)] transition active:translate-y-[1px] disabled:opacity-40">
          <Icon name="heart" size={25} filled />
        </button>
      </div>
      <p className="mt-3 text-center text-[12.5px] text-muted">{t('landing.demoHint')}</p>

      {/* What Lumo does after a right swipe */}
      <div className="mt-4 min-h-[52px]" aria-live="polite">
        <AnimatePresence mode="wait">
          {prep && (
            <motion.div key={prep.company} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-3 rounded-[14px] bg-ink px-3.5 py-2.5 text-bg">
              <span className="font-wordmark text-[14px] leading-none text-butter">lumo</span>
              <span className="text-[13px] font-medium">{prep.company} · {steps[Math.min(prep.step, 2)]}</span>
              <span className="ml-auto flex gap-1">{[0, 1, 2].map((k) => <span key={k} className={clsx('h-1.5 w-4 rounded-full', k <= prep.step - 1 || prep.step >= 3 ? 'bg-butter' : 'bg-bg/20')} />)}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
