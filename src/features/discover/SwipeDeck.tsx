import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { motion, useMotionValue, useTransform, animate, useReducedMotion, type MotionValue, type PanInfo } from 'motion/react';
import clsx from 'clsx';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { JobCardBody, cleanCompany, tierLabel, type Density } from './JobCard';
import type { Offer, SwipeAction } from './types';

export type { SwipeAction } from './types';
export interface DeckHandle { decide: (a: SwipeAction) => void }

/** Card sheet: hairline + a crisp printed edge (no blur), plus a soft lift while held. */
const EDGE = '0 1px 0 rgb(var(--ink) / .08), 0 3px 0 -1px rgb(var(--line))';
const HELD = '0 1px 0 rgb(var(--ink) / .08), 0 26px 40px -28px rgb(var(--ink) / .45)';

/** Rubber band: 1:1 up to `free`, then each extra pixel moves less (the card resists, it never sticks). */
const rubber = (d: number, free: number, k = 0.55) => {
  const a = Math.abs(d);
  return Math.sign(d) * (a <= free ? a : free + (a - free) * k);
};

function Stamp({ label, tone, opacity, className }: { label: string; tone: SwipeAction; opacity: MotionValue<number>; className: string }) {
  const color = tone === 'like' ? 'border-accent text-accent' : tone === 'pass' ? 'border-ink text-ink' : 'border-butter-ink text-butter-ink';
  return (
    <motion.span aria-hidden style={{ opacity }} className={clsx('pointer-events-none absolute z-10 whitespace-nowrap rounded-[12px] border-[3px] bg-surface/95 px-3 pb-1 pt-1.5 font-display text-[24px] font-medium leading-none tracking-[0.01em]', color, className)}>
      {label}
    </motion.span>
  );
}

/** Stamp words shown while dragging; the visitor feed uses its own (« Ça m'intéresse ») since nothing is prepared there. */
export type Stamps = Partial<Record<SwipeAction, string>>;
type TopProps = { offer: Offer; density?: Density; lift: MotionValue<number>; enterFrom?: SwipeAction | null; first?: boolean; stamps?: Stamps; onDecided: (a: SwipeAction) => void; onInfo: () => void };

const TopCard = forwardRef<DeckHandle, TopProps>(({ offer, density, lift, enterFrom, first, stamps, onDecided, onInfo }, ref) => {
  const t = useT();
  const reduce = useReducedMotion();
  const el = useRef<HTMLElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const opacity = useMotionValue(1);
  const pivot = useRef(1); // grabbed in the lower half → the card tilts the other way, like a real sheet
  const rotate = useTransform(x, (v) => (reduce ? 0 : Math.max(-16, Math.min(16, (v / 22) * pivot.current))));
  const likeO = useTransform(x, [28, 110], [0, 1]);
  const passO = useTransform(x, [-110, -28], [1, 0]);
  const saveO = useTransform(y, [-70, -18], [1, 0]);
  const shadow = useMotionValue(EDGE);
  const busy = useRef(false);
  const down = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const width = () => el.current?.offsetWidth || 360;
  const far = () => (typeof window !== 'undefined' ? window.innerWidth : 1000) * 0.6 + width();

  // Undo: the card comes back from the side it left.
  useEffect(() => {
    lift.set(0);
    if (!enterFrom || reduce) return;
    if (enterFrom === 'save') y.set(-500);
    else x.set((enterFrom === 'like' ? 1 : -1) * far());
    animate(x, 0, { type: 'spring', stiffness: 320, damping: 32 });
    animate(y, 0, { type: 'spring', stiffness: 320, damping: 32 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fly = (a: SwipeAction, velocity = 0) => {
    if (busy.current) return;
    busy.current = true;
    haptic(a === 'pass' ? 6 : [8, 30, 12]);
    if (reduce) {
      animate(opacity, 0, { duration: 0.16 }).then(() => onDecided(a));
      return;
    }
    animate(lift, 1, { duration: 0.22, ease: [0.2, 0.8, 0.2, 1] });
    if (a === 'save') {
      const dist = Math.abs(-560 - y.get());
      const duration = Math.max(0.2, Math.min(0.36, dist / Math.max(1400, Math.abs(velocity))));
      animate(x, x.get() * 0.4, { duration });
      animate(y, -560, { duration, ease: [0.4, 0, 0.9, 0.6] }).then(() => onDecided(a));
      animate(opacity, 0, { duration, ease: 'easeIn' });
      return;
    }
    const dir = a === 'like' ? 1 : -1;
    const target = dir * far();
    // Velocity-based fling: a fast flick leaves fast, a slow push glides out.
    const v = Math.abs(velocity) > 200 && Math.sign(velocity) === dir ? Math.abs(velocity) : 1500;
    const duration = Math.max(0.18, Math.min(0.42, Math.abs(target - x.get()) / v));
    animate(y, y.get() + 50, { duration });
    animate(x, target, { duration, ease: [0.25, 0.6, 0.4, 1] }).then(() => onDecided(a));
  };
  useImperativeHandle(ref, () => ({ decide: (a) => fly(a) }));

  const onPan = (_: unknown, info: PanInfo) => {
    if (busy.current) return;
    const w = width();
    const ox = rubber(info.offset.x, w * 0.5);
    const oy = info.offset.y < 0 ? info.offset.y * 0.5 : info.offset.y * 0.2;
    x.set(ox);
    y.set(oy);
    lift.set(Math.min(1, Math.max(Math.abs(ox), Math.abs(oy) * 1.4) / (w * 0.6)));
  };
  const onPanEnd = (_: unknown, info: PanInfo) => {
    if (busy.current) return;
    shadow.set(EDGE);
    const w = width();
    const th = Math.max(90, w * 0.28);
    const { offset: o, velocity: v } = info;
    if (o.y < -th && Math.abs(o.x) < th * 0.9) return fly('save', v.y);
    if (o.x > th || (v.x > 550 && o.x > 30)) return fly('like', v.x);
    if (o.x < -th || (v.x < -550 && o.x < -30)) return fly('pass', v.x);
    // Not far enough: springs back, carrying the release velocity.
    animate(x, 0, { type: 'spring', stiffness: 520, damping: 30, velocity: v.x });
    animate(y, 0, { type: 'spring', stiffness: 520, damping: 34, velocity: v.y });
    animate(lift, 0, { duration: 0.2 });
  };

  const company = cleanCompany(offer.company.name);
  return (
    <motion.article
      ref={el}
      tabIndex={0}
      aria-roledescription={t('discover.cardRole')}
      aria-label={t('discover.cardLabel', { title: offer.title, company, tier: tierLabel(offer.fit, t) })}
      aria-describedby="deck-help"
      data-offer-id={offer.id}
      className="absolute inset-0 z-20 cursor-grab touch-none select-none overflow-hidden rounded-[12px] border border-line bg-surface outline-offset-4 active:cursor-grabbing"
      style={{ x, y, rotate, opacity, boxShadow: shadow }}
      onPointerDown={(e) => {
        down.current = { x: e.clientX, y: e.clientY, moved: false };
        const r = el.current?.getBoundingClientRect();
        pivot.current = r && e.clientY > r.top + r.height * 0.55 ? -1 : 1;
      }}
      onPointerUp={(e) => {
        const d = down.current;
        down.current = null;
        if (d && !d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8 && !busy.current) onInfo();
      }}
      onPanStart={() => { if (down.current) down.current.moved = true; shadow.set(HELD); }}
      onPan={onPan}
      onPanEnd={onPanEnd}
      initial={reduce ? { opacity: 0 } : first ? { scale: 0.96, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={reduce ? { duration: 0.18 } : { type: 'spring', stiffness: 300, damping: 30 }}
    >
      <Stamp label={stamps?.like ?? t('discover.stampLike')} tone="like" opacity={likeO} className="left-4 top-[38%] -rotate-[12deg]" />
      <Stamp label={stamps?.pass ?? t('discover.stampPass')} tone="pass" opacity={passO} className="right-4 top-[38%] rotate-[10deg]" />
      <Stamp label={stamps?.save ?? t('discover.stampSave')} tone="save" opacity={saveO} className="bottom-20 left-1/2 -translate-x-1/2 -rotate-3" />
      <JobCardBody offer={offer} density={density} />
    </motion.article>
  );
});
TopCard.displayName = 'TopCard';

/** Two sheets peek behind the top card; the next one rises as you push the top one away. */
export const SwipeDeck = forwardRef<DeckHandle, { offers: Offer[]; density?: Density; returning?: { id: string; action: SwipeAction } | null; stamps?: Stamps; help?: string; onDecided: (o: Offer, a: SwipeAction) => void; onInfo: (o: Offer) => void }>(
  ({ offers, density, returning, stamps, help, onDecided, onInfo }, ref) => {
    const t = useT();
    const reduce = useReducedMotion();
    const lift = useMotionValue(0);
    const nextScale = useTransform(lift, [0, 1], [0.955, 1]);
    const nextY = useTransform(lift, [0, 1], [12, 0]);
    const nextRot = useTransform(lift, [0, 1], [1.6, 0]);
    const mounted = useRef(false);
    useEffect(() => { mounted.current = true; }, []);
    const top = offers[0];
    const behind = offers.slice(1, 3);
    return (
      <div className="relative h-full w-full" role="region" aria-label={t('discover.deckLabel')} aria-roledescription="carousel">
        <p id="deck-help" className="sr-only">{help ?? t('discover.deckHelp')}</p>
        {behind
          .map((o, i) => (
            <motion.div
              key={o.id}
              aria-hidden
              className="absolute inset-0 overflow-hidden rounded-[12px] border border-line bg-surface"
              style={i === 0 && !reduce ? { scale: nextScale, y: nextY, rotate: nextRot, zIndex: 10, boxShadow: EDGE } : { zIndex: 9, scale: 0.91, y: 24, rotate: reduce ? 0 : -1.8, boxShadow: EDGE }}
            >
              {i === 0 ? <JobCardBody offer={o} density={density} /> : null}
            </motion.div>
          ))
          .reverse()}
        {top && (
          <TopCard
            ref={ref}
            key={top.id}
            offer={top}
            density={density}
            lift={lift}
            first={!mounted.current}
            enterFrom={returning?.id === top.id ? returning.action : null}
            stamps={stamps}
            onDecided={(a) => onDecided(top, a)}
            onInfo={() => onInfo(top)}
          />
        )}
      </div>
    );
  },
);
SwipeDeck.displayName = 'SwipeDeck';
