import clsx from 'clsx';
import { Octo, OctoMark, type OctoState } from './octo/Octo';
import type { SceneName } from './octo/scenes';

/**
 * Lumo — the octopus career companion (see docs/MASCOT.md and /marque).
 * This module keeps the historical <Mascot pose> / <MascotMark> API used across the app and maps every
 * pose onto the octopus' state machine, so screens don't need to know about the rig.
 */
export type Pose =
  | 'idle' | 'explore' | 'analyze' | 'prepare' | 'write' | 'wait'
  | 'send' | 'response' | 'celebrate' | 'blocked' | 'rest' | 'wave';

const MAP: Record<Pose, { state: OctoState; scene?: SceneName }> = {
  idle: { state: 'idle' },
  wave: { state: 'welcome' },
  explore: { state: 'searching' },
  analyze: { state: 'searching', scene: 'explorer' },
  prepare: { state: 'preparing' },
  write: { state: 'preparing', scene: 'writer' },
  wait: { state: 'waiting' },
  send: { state: 'success' },
  response: { state: 'interview', scene: 'messenger' },
  celebrate: { state: 'goal' },
  blocked: { state: 'action' },
  rest: { state: 'resting' },
};

export function Mascot({ pose = 'idle', size = 160, className, label, still, sticker }: { pose?: Pose; size?: number; className?: string; label?: string; still?: boolean; sticker?: boolean }) {
  const m = MAP[pose];
  return (
    <span className={clsx('relative inline-grid place-items-center', className)} style={{ width: size, height: size }}>
      {/* sticker: a soft hand-cut sage blob behind the character, for editorial moments */}
      {sticker && (
        <svg aria-hidden viewBox="0 0 200 200" width={size} height={size} className="absolute inset-0">
          <path d="M18 112 C10 62 52 20 104 22 C156 24 188 62 182 112 C176 160 134 186 92 182 C46 178 24 152 18 112 Z" fill="#B9C1A0" opacity="0.55" />
        </svg>
      )}
      <Octo state={m.state} scene={m.scene} size={size} still={still} title={label} className="relative" />
    </span>
  );
}

export function MascotMark({ size = 28, mood = 'dots', className, label }: { size?: number; mood?: 'dots' | 'happy' | 'closed' | 'wide'; className?: string; label?: string }) {
  return <OctoMark size={size} mood={mood === 'dots' ? 'neutral' : mood} className={className} label={label} />;
}
