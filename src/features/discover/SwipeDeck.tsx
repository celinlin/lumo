import { forwardRef, useImperativeHandle, useRef } from 'react';
import { motion, useMotionValue, useTransform, animate, useReducedMotion, type PanInfo } from 'motion/react';
import clsx from 'clsx';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { JobCardBody, cleanCompany, paperOf } from './JobCard';
import type { Card, SwipeAction } from './types';

export type { SwipeAction } from './types';
export interface DeckHandle { decide: (a: SwipeAction) => void }

const THRESHOLD = 105;
const VELOCITY = 620;
const PAPER_SHADOW = '0 1px 0 rgb(var(--ink) / .07), 0 22px 44px -30px rgb(var(--ink) / .55)';

/** Rubber stamps, in the brand's chunky lettering. */
function Stamp({ label, tone, opacity, className }: { label: string; tone: SwipeAction; opacity: any; className: string }) {
  const color = tone === 'like' ? 'border-accent text-accent-ink' : tone === 'pass' ? 'border-ink text-ink' : 'border-ochre text-ochre';
  return (
    <motion.span aria-hidden style={{ opacity }} className={clsx('pointer-events-none absolute z-10 rounded-[14px] border-[3px] bg-surface/90 px-3.5 pb-1.5 pt-1 font-wordmark text-[26px] leading-none', color, className)}>
      {label}
    </motion.span>
  );
}

const TopCard = forwardRef<DeckHandle, { card: Card; dense?: boolean; onDecided: (a: SwipeAction) => void; onInfo: () => void }>(({ card, dense, onDecided, onInfo }, ref) => {
  const t = useT();
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-320, 0, 320], [-12, 0, 12]);
  const likeO = useTransform(x, [24, THRESHOLD], [0, 1]);
  const passO = useTransform(x, [-THRESHOLD, -24], [1, 0]);
  const saveO = useTransform(y, [-THRESHOLD, -24], [1, 0]);
  const busy = useRef(false);
  const moved = useRef(false);

  const fly = (a: SwipeAction, velocity = 0) => {
    if (busy.current) return;
    busy.current = true;
    haptic(a === 'pass' ? 6 : [8, 30, 12]);
    if (reduce) return onDecided(a);
    const w = typeof window !== 'undefined' ? window.innerWidth : 800;
    // Physical throw: keeps the release velocity, settles with a soft spring.
    const opts = { type: 'spring' as const, stiffness: 200, damping: 28, velocity, restDelta: 2 };
    if (a === 'save') {
      animate(y, -window.innerHeight, opts);
      animate(x, x.get() * 0.3, opts).then(() => onDecided(a));
    } else {
      animate(y, y.get() + 40, opts);
      animate(x, (a === 'like' ? 1 : -1) * (w + 240), opts).then(() => onDecided(a));
    }
  };
  useImperativeHandle(ref, () => ({ decide: (a) => fly(a) }));

  const onDragEnd = (_: any, info: PanInfo) => {
    const { offset, velocity } = info;
    if (offset.y < -THRESHOLD && Math.abs(offset.x) < THRESHOLD) return fly('save', velocity.y);
    if (offset.x > THRESHOLD || velocity.x > VELOCITY) return fly('like', velocity.x);
    if (offset.x < -THRESHOLD || velocity.x < -VELOCITY) return fly('pass', velocity.x);
    animate(x, 0, { type: 'spring', stiffness: 480, damping: 30 });
    animate(y, 0, { type: 'spring', stiffness: 480, damping: 30 });
  };

  return (
    <motion.article
      aria-label={t('discover.cardLabel', { title: card.title, company: cleanCompany(card.company.name) })}
      className="absolute inset-0 z-20 cursor-grab touch-none select-none overflow-hidden rounded-[26px] bg-surface ring-1 ring-ink/10 active:cursor-grabbing"
      style={{ x, y, rotate, boxShadow: PAPER_SHADOW }}
      drag={!reduce}
      dragElastic={0.85}
      dragMomentum={false}
      onDragStart={() => (moved.current = true)}
      onDragEnd={onDragEnd}
      onTap={() => {
        if (!moved.current) onInfo();
        moved.current = false;
      }}
      onPointerDown={() => (moved.current = false)}
      initial={reduce ? { opacity: 0 } : { scale: 0.96, y: 12, rotate: -1.5, opacity: 0.95 }}
      animate={{ scale: 1, y: 0, rotate: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 280, damping: 28 }}
    >
      <Stamp label={t('discover.stampLike')} tone="like" opacity={likeO} className="left-5 top-[42%] -rotate-[14deg]" />
      <Stamp label={t('discover.stampPass')} tone="pass" opacity={passO} className="right-5 top-[42%] rotate-[12deg]" />
      <Stamp label={t('discover.stampSave')} tone="save" opacity={saveO} className="bottom-24 left-1/2 -translate-x-1/2 -rotate-3" />
      <JobCardBody card={card} dense={dense} />
    </motion.article>
  );
});
TopCard.displayName = 'TopCard';

/** A loose stack of paper: two sheets peek behind, slightly askew. */
export const SwipeDeck = forwardRef<DeckHandle, { cards: Card[]; dense?: boolean; onDecided: (card: Card, a: SwipeAction) => void; onInfo: (card: Card) => void }>(({ cards, dense, onDecided, onInfo }, ref) => {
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
            className="absolute inset-0 overflow-hidden rounded-[26px] bg-surface ring-1 ring-ink/10"
            initial={false}
            animate={{ scale: 1 - (i + 1) * 0.035, y: (i + 1) * 12, rotate: i === 0 ? 2.2 : -2.6 }}
            transition={{ type: 'spring', stiffness: 240, damping: 28 }}
            style={{ zIndex: 10 - i, boxShadow: PAPER_SHADOW }}
          >
            <div className="h-20" style={{ background: paperOf(cleanCompany(c.company.name)).bg }} />
          </motion.div>
        ))
        .reverse()}
      {top && <TopCard ref={ref} key={top.id} card={top} dense={dense} onDecided={(a) => onDecided(top, a)} onInfo={() => onInfo(top)} />}
    </div>
  );
});
SwipeDeck.displayName = 'SwipeDeck';
