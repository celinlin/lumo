import clsx from 'clsx';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

/**
 * Lumo — the felt octopus career companion (see docs/MASCOT.md).
 * Every pose is a studio render (Blender Cycles: real wool fibres, subsurface felt — scripts/blender/) of the shared
 * rig in src/components/octo3d, recoloured to the brand vermillon #F34225 (scripts/brand/recolor-octo.py; props in ink).
 * The glowing aura is off by default: the new identity has no gradients. The live WebGL octopus is opt-in (`live`): it follows
 * the pointer but cannot match the studio renders, so the renders are the default everywhere.
 *
 * Lumo can be played with (every mascot of 48 px and more that is not `still`):
 * · hover: he leans towards the pointer;
 * · scratch (rub back and forth over him): he closes his eyes with pleasure (the `wave` render), wiggles and lets
 *   a few points float up above his head (vermillon, and the surrounding text colour: the brand's point);
 * · click or tap: a small squash-and-stretch hop and the `celebrate` render for a second.
 * With reduced motion only the expression changes; nothing moves. Purely decorative: no focus, no announcement.
 */
export type Pose =
  | 'idle' | 'explore' | 'analyze' | 'prepare' | 'write' | 'wait'
  | 'send' | 'response' | 'celebrate' | 'blocked' | 'rest' | 'wave';

const Live = lazy(() => import('./octo3d/Octo3DLive'));
const src = (pose: Pose, small: boolean) => `${import.meta.env.BASE_URL}octo/${pose}${small ? '-s' : ''}.webp`;

function canWebGL() {
  if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

type Mood = 'tickled' | 'boing' | null;
type Speck = { id: number; x: number; dx: number; ink: boolean };

/** Rubbing detector: a stroke is a change of horizontal or vertical direction after a few pixels of travel. */
function usePlay(enabled: boolean) {
  const [mood, setMood] = useState<Mood>(null);
  const [lean, setLean] = useState({ x: 0, y: 0, on: false });
  const [specks, setSpecks] = useState<Speck[]>([]);
  const last = useRef<{ x: number; y: number; dx: number; dy: number; run: number } | null>(null);
  const strokes = useRef<number[]>([]);
  const lastSpeck = useRef(0);
  const timer = useRef<number>();
  const seq = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const calm = useCallback((ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMood(null), ms);
  }, []);

  const puff = useCallback((x: number) => {
    const now = performance.now();
    if (now - lastSpeck.current < 140) return;
    lastSpeck.current = now;
    const id = ++seq.current;
    setSpecks((s) => [...s.slice(-7), { id, x, dx: (Math.random() - 0.5) * 28, ink: id % 3 === 0 }]);
  }, []);

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (!enabled || e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width; // 0..1
    const py = (e.clientY - r.top) / r.height;
    setLean({ x: px - 0.5, y: py - 0.5, on: true });
    const p = last.current;
    if (p) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      const run = p.run + Math.hypot(dx, dy);
      const flipped = (Math.sign(dx) && p.dx && Math.sign(dx) !== Math.sign(p.dx) && Math.abs(dx) > 1) || (Math.sign(dy) && p.dy && Math.sign(dy) !== Math.sign(p.dy) && Math.abs(dy) > 1);
      if (flipped && run > 6) {
        const now = performance.now();
        strokes.current = [...strokes.current.filter((t) => now - t < 700), now];
        last.current = { x: e.clientX, y: e.clientY, dx, dy, run: 0 };
        if (strokes.current.length >= 3) {
          setMood((m) => (m === 'boing' ? m : 'tickled'));
          calm(900);
          puff(px * 100);
        }
        return;
      }
      last.current = { x: e.clientX, y: e.clientY, dx: dx || p.dx, dy: dy || p.dy, run };
    } else {
      last.current = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, run: 0 };
    }
  }, [enabled, calm, puff]);

  const onPointerLeave = useCallback(() => {
    last.current = null;
    strokes.current = [];
    setLean({ x: 0, y: 0, on: false });
  }, []);

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (!enabled || e.button > 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    setMood('boing');
    calm(1100);
    puff(((e.clientX - r.left) / r.width) * 100);
  }, [enabled, calm, puff]);

  const drop = useCallback((id: number) => setSpecks((s) => s.filter((x) => x.id !== id)), []);
  return { mood, lean, specks, drop, handlers: enabled ? { onPointerMove, onPointerLeave, onPointerDown } : {} };
}

export function Mascot({ pose = 'idle', size = 160, className, label, still, live, aura = false }: {
  pose?: Pose; size?: number; className?: string; label?: string; still?: boolean; live?: boolean; aura?: boolean;
  /** @deprecated the aura replaced the sticker blob */ sticker?: boolean;
}) {
  const wantLive = !!live && !still && canWebGL();
  const [ready, setReady] = useState(false);
  const playable = !still && size >= 48;
  const { mood, lean, specks, drop, handlers } = usePlay(playable);
  const shown: Pose = mood === 'tickled' ? 'wave' : mood === 'boing' ? 'celebrate' : pose;
  const small = size <= 110;
  // Warm the two reaction renders the first time the pointer comes near, so the swap never flashes.
  const warmed = useRef(false);
  const warm = () => {
    if (warmed.current || !playable) return;
    warmed.current = true;
    for (const p of ['wave', 'celebrate'] as Pose[]) { const i = new Image(); i.src = src(p, small); }
  };
  const reduce = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const tilt = lean.on && !mood && !reduce ? `translate(${(lean.x * size * 0.05).toFixed(1)}px, ${(lean.y * size * 0.03).toFixed(1)}px) rotate(${(lean.x * 7).toFixed(2)}deg)` : undefined;
  return (
    <span
      className={clsx('octo relative inline-grid shrink-0 place-items-center', !still && 'octo-alive', playable && 'octo-playable', className)}
      style={{ width: size, height: size }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      onPointerEnter={warm}
      {...handlers}
    >
      {aura && <span aria-hidden className="octo-aura" style={{ filter: `blur(${Math.max(4, Math.round(size * 0.075))}px)` }} />}
      <span className="octo-lean relative grid h-full w-full place-items-center" style={tilt ? { transform: tilt } : undefined}>
        <span className={clsx('octo-fx relative grid h-full w-full place-items-center', mood === 'tickled' && 'octo-tickled', mood === 'boing' && 'octo-boing')}>
          <img
            src={src(shown, small)}
            width={size}
            height={size}
            alt=""
            draggable={false}
            decoding="async"
            loading={size >= 200 ? 'eager' : 'lazy'}
            className={clsx('octo-body relative h-full w-full select-none transition-opacity duration-300', ready && !mood && 'opacity-0')}
          />
        </span>
      </span>
      {wantLive && !mood && (
        <Suspense fallback={null}>
          <Live pose={pose} size={size} onReady={() => setReady(true)} />
        </Suspense>
      )}
      {specks.map((k) => (
        <span
          key={k.id}
          aria-hidden
          className={clsx('octo-speck pointer-events-none absolute rounded-full', k.ink ? 'bg-current' : 'bg-vermillon')}
          style={{ left: `${Math.min(72, Math.max(28, k.x))}%`, top: '14%', width: Math.max(5, size * 0.035), height: Math.max(5, size * 0.035), ['--dx' as string]: `${k.dx}px`, ['--rise' as string]: `${-size * 0.3}px` }}
          onAnimationEnd={() => drop(k.id)}
        />
      ))}
    </span>
  );
}

const MOOD: Record<string, Pose> = { dots: 'idle', neutral: 'idle', happy: 'wave', closed: 'rest', wide: 'response' };
export function MascotMark({ size = 28, mood = 'dots', className, label }: { size?: number; mood?: 'dots' | 'happy' | 'closed' | 'wide'; className?: string; label?: string }) {
  return (
    <img
      src={src(MOOD[mood] || 'idle', true)}
      width={size}
      height={size}
      alt={label || ''}
      aria-hidden={label ? undefined : true}
      draggable={false}
      className={clsx('inline-block shrink-0 select-none', className)}
      style={{ width: size, height: size }}
    />
  );
}
