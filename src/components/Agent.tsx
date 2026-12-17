import clsx from 'clsx';
import { useT } from '@/i18n';
import { Mascot, MascotMark, type Pose } from './Mascot';

/**
 * The agent IS the mascot (Lumo). AgentState is the app's activity; it maps to a pose (large) or a mood (small).
 */
export type AgentState = 'idle' | 'searching' | 'preparing' | 'waiting' | 'sent' | 'action' | 'interview' | 'paused';

export const POSE_OF: Record<AgentState, Pose> = {
  idle: 'idle', searching: 'explore', preparing: 'write', waiting: 'wait', sent: 'send', action: 'blocked', interview: 'celebrate', paused: 'rest',
};
const MOOD_OF: Record<AgentState, 'dots' | 'happy' | 'closed' | 'wide'> = {
  idle: 'dots', searching: 'dots', preparing: 'dots', waiting: 'dots', sent: 'happy', action: 'wide', interview: 'happy', paused: 'closed',
};
// The point (charter § 6): « ici, maintenant ». Vermillon while Lumo works or waits for the person, success green once sent.
const DOT: Partial<Record<AgentState, string>> = { searching: 'bg-vermillon', preparing: 'bg-vermillon', waiting: 'bg-vermillon', action: 'bg-vermillon', interview: 'bg-vermillon', sent: 'bg-success' };

/** Small: head mark + a status dot. Large (≥ 56px): the full pose. */
export function AgentMark({ state = 'idle', size = 36, className, label }: { state?: AgentState; size?: number; className?: string; label?: string }) {
  const t = useT();
  const text = label ?? t(`common.agent${state.charAt(0).toUpperCase()}${state.slice(1)}`);
  if (size >= 56) return <Mascot pose={POSE_OF[state]} size={size} className={className} label={text || undefined} />;
  const dot = DOT[state];
  return (
    <span className={clsx('relative inline-grid shrink-0 place-items-center', className)} style={{ width: size, height: size }} role={text ? 'img' : undefined} aria-label={text || undefined}>
      <MascotMark size={size} mood={MOOD_OF[state]} />
      {dot && (
        <span className={clsx('absolute -right-0.5 -top-0.5 rounded-full border-2 border-bg', dot, state === 'searching' || state === 'preparing' ? 'animate-pulse' : '')} style={{ width: Math.max(8, size * 0.3), height: Math.max(8, size * 0.3) }} />
      )}
    </span>
  );
}

/** Compact status: mark + live status line. */
export function AgentStatus({ state, text, className }: { state: AgentState; text?: string; className?: string }) {
  const t = useT();
  return (
    <div className={clsx('inline-flex items-center gap-2.5 rounded-[4px] bg-surface py-1.5 pl-1.5 pr-4 ring-1 ring-line', className)} aria-live="polite">
      <AgentMark state={state} size={28} label="" />
      <span className="text-[13px] font-medium">{text ?? t(`common.agent${state.charAt(0).toUpperCase()}${state.slice(1)}`)}</span>
    </div>
  );
}
