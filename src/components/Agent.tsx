import clsx from 'clsx';
import { useT } from '@/i18n';

/**
 * The agent's identity: a small organic "lumen" — a soft morphing shape with a bright core.
 * No robot, no face. It changes subtly with activity:
 *  idle · searching (orbiting spark) · preparing (lime core, faster morph) · waiting (iris halo pulse)
 *  sent (forest core) · action (coral spark) · interview (lime halo) · paused (still, desaturated)
 */
export type AgentState = 'idle' | 'searching' | 'preparing' | 'waiting' | 'sent' | 'action' | 'interview' | 'paused';

const CORE: Record<AgentState, string> = {
  idle: 'rgb(var(--iris))',
  searching: 'rgb(var(--iris))',
  preparing: 'rgb(var(--lime))',
  waiting: 'rgb(var(--iris))',
  sent: 'rgb(var(--forest))',
  action: 'rgb(var(--coral))',
  interview: 'rgb(var(--lime))',
  paused: 'rgb(var(--muted))',
};

export function AgentMark({ state = 'idle', size = 36, className, label }: { state?: AgentState; size?: number; className?: string; label?: string }) {
  const t = useT();
  const text = label ?? t(`common.agent${state.charAt(0).toUpperCase()}${state.slice(1)}`);
  const still = state === 'paused';
  return (
    <span className={clsx('relative inline-grid shrink-0 place-items-center', className)} style={{ width: size, height: size }} role="img" aria-label={text}>
      {(state === 'waiting' || state === 'interview') && <span className="lumo-pulse absolute inset-0 rounded-full" style={{ background: CORE[state], opacity: 0.35 }} />}
      <span
        className={clsx('absolute', !still && 'lumo-blob')}
        data-state={state}
        style={{
          inset: size * 0.08,
          borderRadius: '58% 42% 55% 45% / 48% 56% 44% 52%',
          background: still ? 'rgb(var(--ink) / .18)' : 'rgb(var(--ink))',
        }}
      />
      <span
        className="absolute rounded-full transition-colors duration-500"
        style={{ width: size * 0.34, height: size * 0.34, background: CORE[state], boxShadow: still ? 'none' : `0 0 ${size * 0.35}px ${CORE[state]}` }}
      />
      {state === 'searching' && (
        <span className="lumo-orbit absolute inset-0">
          <span className="absolute left-1/2 top-0 -translate-x-1/2 rounded-full bg-lime" style={{ width: size * 0.16, height: size * 0.16 }} />
        </span>
      )}
      {state === 'action' && <span className="absolute -right-0.5 -top-0.5 rounded-full border-2 border-bg bg-coral" style={{ width: size * 0.3, height: size * 0.3 }} />}
    </span>
  );
}

/** Compact pill: agent mark + live status line. */
export function AgentStatus({ state, text, className }: { state: AgentState; text?: string; className?: string }) {
  const t = useT();
  return (
    <div className={clsx('inline-flex items-center gap-2.5 rounded-full bg-surface py-1.5 pl-1.5 pr-4 ring-1 ring-line', className)} aria-live="polite">
      <AgentMark state={state} size={28} label="" />
      <span className="text-[13px] font-semibold">{text ?? t(`common.agent${state.charAt(0).toUpperCase()}${state.slice(1)}`)}</span>
    </div>
  );
}
