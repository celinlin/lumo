import clsx from 'clsx';
import { lazy, Suspense, useState } from 'react';

/**
 * Lumo — the felt octopus career companion (see docs/MASCOT.md).
 * Every pose is a studio render (Blender Cycles: real wool fibres, subsurface felt — scripts/blender/) of the shared
 * rig in src/components/octo3d, recoloured to the brand vermillon #F34225 (scripts/brand/recolor-octo.py; props in ink).
 * The glowing aura is off by default: the new identity has no gradients. The live WebGL octopus is opt-in (`live`): it follows
 * the pointer but cannot match the studio renders, so the renders are the default everywhere.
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

export function Mascot({ pose = 'idle', size = 160, className, label, still, live, aura = false }: {
  pose?: Pose; size?: number; className?: string; label?: string; still?: boolean; live?: boolean; aura?: boolean;
  /** @deprecated the aura replaced the sticker blob */ sticker?: boolean;
}) {
  const wantLive = !!live && !still && canWebGL();
  const [ready, setReady] = useState(false);
  return (
    <span
      className={clsx('octo relative inline-grid shrink-0 place-items-center', !still && 'octo-alive', className)}
      style={{ width: size, height: size }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {aura && <span aria-hidden className="octo-aura" style={{ filter: `blur(${Math.max(4, Math.round(size * 0.075))}px)` }} />}
      <img
        src={src(pose, size <= 110)}
        width={size}
        height={size}
        alt=""
        draggable={false}
        decoding="async"
        loading={size >= 200 ? 'eager' : 'lazy'}
        className={clsx('octo-body relative h-full w-full select-none transition-opacity duration-300', ready && 'opacity-0')}
      />
      {wantLive && (
        <Suspense fallback={null}>
          <Live pose={pose} size={size} onReady={() => setReady(true)} />
        </Suspense>
      )}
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
