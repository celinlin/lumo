import { forwardRef, useImperativeHandle, useRef } from 'react';
import { motion, useMotionValue, useTransform, animate, useReducedMotion, type PanInfo } from 'motion/react';
import type { DiscoverCard } from '@shared/types';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { JobCardBody, cleanCompany, hueOf } from './JobCard';

export type SwipeAction = 'like' | 'pass' | 'save';
export interface DeckHandle { decide: (a: SwipeAction) => void }

const THRESHOLD = 110;
const VELOCITY = 650;

function Stamp({ label, tone, opacity, className }: { label: string; tone: 'like' | 'pass' | 'save'; opacity: any; className: string }) {
  const color = tone === 'like' ? 'border-forest text-forest bg-surface/90' : tone === 'pass' ? 'border-coral-ink text-coral-ink bg-surface/90' : 'border-iris-ink text-iris-ink bg-surface/90';
  return (
    <motion.span aria-hidden style={{ opacity }} className={`pointer-events-none absolute z-10 rounded-xl border-[3px] px-3 py-1 font-display text-[20px] font-extrabold uppercase tracking-wider ${color} ${className}`}>
      {label}
    </motion.span>
  );
}

const TopCard = forwardRef<DeckHandle, { card: DiscoverCard; dense?: boolean; onDecided: (a: SwipeAction) => void; onInfo: () => void }>(({ card, dense, onDecided, onInfo }, ref) => {
  const t = useT();
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-320, 0, 320], [-13, 0, 13]);
  const likeO = useTransform(x, [30, THRESHOLD], [0, 1]);
  const passO = useTransform(x, [-THRESHOLD, -30], [1, 0]);
  const saveO = useTransform(y, [-THRESHOLD, -30], [1, 0]);
  const busy = useRef(false);
  const moved = useRef(false);

  const fly = (a: SwipeAction, velocity = 0) => {
    if (busy.current) return;
    busy.current = true;
    haptic(a === 'pass' ? 6 : [8, 30, 12]);
    if (reduce) {
      onDecided(a);
      return;
    }
    const w = typeof window !== 'undefined' ? window.innerWidth : 800;
    const opts = { type: 'spring' as const, stiffness: 220, damping: 30, velocity, restDelta: 2 };
    if (a === 'save') {
      animate(y, -window.innerHeight, opts);
      animate(x, x.get() * 0.4, opts).then(() => onDecided(a));
    } else {
      animate(y, y.get() + 60, opts);
      animate(x, (a === 'like' ? 1 : -1) * (w + 200), opts).then(() => onDecided(a));
    }
  };
  useImperativeHandle(ref, () => ({ decide: (a) => fly(a) }));

  const onDragEnd = (_: any, info: PanInfo) => {
    const { offset, velocity } = info;
    if (offset.y < -THRESHOLD && Math.abs(offset.x) < THRESHOLD) return fly('save', velocity.y);
    if (offset.x > THRESHOLD || velocity.x > VELOCITY) return fly('like', velocity.x);
    if (offset.x < -THRESHOLD || velocity.x < -VELOCITY) return fly('pass', velocity.x);
    animate(x, 0, { type: 'spring', stiffness: 500, damping: 32 });
    animate(y, 0, { type: 'spring', stiffness: 500, damping: 32 });
  };

  return (
    <motion.article
      aria-label={t('discover.cardLabel', { title: card.title, company: cleanCompany(card.company.name) })}
      className="absolute inset-0 z-20 cursor-grab touch-none select-none overflow-hidden rounded-[28px] bg-surface shadow-lift ring-1 ring-line/70 active:cursor-grabbing"
      style={{ x, y, rotate }}
      drag={!reduce}
      dragElastic={0.9}
      dragMomentum={false}
      onDragStart={() => (moved.current = true)}
      onDragEnd={onDragEnd}
      onTap={() => {
        if (!moved.current) onInfo();
        moved.current = false;
      }}
      onPointerDown={() => (moved.current = false)}
      initial={reduce ? { opacity: 0 } : { scale: 0.95, y: 14, opacity: 0.9 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
    >
      <Stamp label={t('discover.stampLike')} tone="like" opacity={likeO} className="left-5 top-24 -rotate-12" />
      <Stamp label={t('discover.stampPass')} tone="pass" opacity={passO} className="right-5 top-24 rotate-12" />
      <Stamp label={t('discover.stampSave')} tone="save" opacity={saveO} className="bottom-28 left-1/2 -translate-x-1/2" />
      <JobCardBody card={card} compact={dense} />
    </motion.article>
  );
});
TopCard.displayName = 'TopCard';

/** Stacked deck: the top card is interactive, two cards peek behind it for depth. */
export const SwipeDeck = forwardRef<DeckHandle, { cards: DiscoverCard[]; dense?: boolean; onDecided: (card: DiscoverCard, a: SwipeAction) => void; onInfo: (card: DiscoverCard) => void }>(({ cards, dense, onDecided, onInfo }, ref) => {
  const t = useT();
  const top = cards[0];
  const behind = cards.slice(1, 3);
  return (
    <div className="relative h-full w-full" role="region" aria-label={t('discover.deckLabel')} aria-roledescription="carousel">
      <p className="sr-only" aria-live="polite">{t('discover.remaining', { n: cards.length })}</p>
      {behind
        .map((c, i) => (
          <motion.div
            key={c.id}
            aria-hidden
            className="absolute inset-0 overflow-hidden rounded-[28px] bg-surface ring-1 ring-line/70"
            initial={false}
            animate={{ scale: 1 - (i + 1) * 0.045, y: (i + 1) * 16, opacity: i === 0 ? 1 : 0.7 }}
            transition={{ type: 'spring', stiffness: 260, damping: 30 }}
            style={{ zIndex: 10 - i, boxShadow: '0 12px 32px -18px rgb(var(--ink) / .25)' }}
          >
            {/* Quiet shell: only the company tint peeks out, no competing text */}
            <div className="h-16" style={{ background: `linear-gradient(160deg, hsl(${hueOf(c.company.name)} 80% 62% / .18), transparent)` }} />
          </motion.div>
        ))
        .reverse()}
      {top && <TopCard ref={ref} key={top.id} card={top} dense={dense} onDecided={(a) => onDecided(top, a)} onInfo={() => onInfo(top)} />}
    </div>
  );
});
SwipeDeck.displayName = 'SwipeDeck';
