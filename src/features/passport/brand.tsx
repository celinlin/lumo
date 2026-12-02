import { useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Mascot, type Pose } from '@/components/Mascot';
import { Icon } from '@/components/Icon';

/**
 * Lumo talks — one short line, first person, never more than one bubble on screen.
 * The bubble is a piece of paper with a little tail, not a chat UI.
 */
export function LumoSays({ pose = 'idle', size = 84, children, className, tone = 'paper', sticker, align = 'left' }: {
  pose?: Pose; size?: number; children: ReactNode; className?: string; tone?: 'paper' | 'plum'; sticker?: boolean; align?: 'left' | 'center';
}) {
  const reduce = useReducedMotion();
  return (
    <div className={clsx('flex items-end gap-3', align === 'center' && 'flex-col items-center text-center', className)}>
      <Mascot pose={pose} size={size} sticker={sticker} className="shrink-0" />
      <AnimatePresence mode="wait">
        <motion.p
          key={typeof children === 'string' ? children : pose}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          aria-live="polite"
          className={clsx(
            'relative mb-3 max-w-[30ch] rounded-[18px] px-4 py-3 text-[15px] font-medium leading-snug',
            tone === 'paper' ? 'border border-line bg-surface text-ink' : 'bg-on-cherry/10 text-on-cherry ring-1 ring-on-cherry/15',
            align === 'center' ? 'mb-0 mt-1' : 'rounded-bl-[6px]',
          )}
        >
          {children}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

/** Magazine section header: a small number, a title, an optional action, a hairline. */
export function SectionHead({ n, title, action, id, kicker }: { n?: string; title: ReactNode; action?: ReactNode; id?: string; kicker?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 border-b border-line pb-3">
      <div className="min-w-0">
        {(n || kicker) && (
          <p className="t-label mb-1.5 flex items-center gap-2">
            {n && <span className="tabular text-accent-ink">{n}</span>}
            {kicker}
          </p>
        )}
        <h2 id={id} className="t-h2">{title}</h2>
      </div>
      {action}
    </div>
  );
}

/** Quiet text action used in section headers ("Modifier", "Ajouter"). */
export function TextAction({ icon = 'edit', children, onClick }: { icon?: string; children: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-[13.5px] font-semibold text-accent-ink transition-colors hover:bg-accent-tint">
      <Icon name={icon} size={15} /> {children}
    </button>
  );
}

/** Progressive disclosure: advanced options folded away. */
export function Fold({ label, children, defaultOpen = false }: { label: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mt-2 border-t border-line">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between py-4 text-left text-[14px] font-semibold">
        {label}
        <Icon name="chevronDown" size={18} className={clsx('transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="pb-2">{children}</div>}
    </div>
  );
}

/** Step progress as small paper tabs, not a generic bar. */
export function StepDots({ step, total, label }: { step: number; total: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step} aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={clsx('h-1.5 rounded-full transition-all duration-500', i + 1 < step ? 'w-5 bg-ink' : i + 1 === step ? 'w-9 bg-accent' : 'w-5 bg-ink/15')} />
      ))}
    </div>
  );
}

/** A label/value list with hairlines (used for contact, practical info). */
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 py-2.5 text-[14px]">
          <dt className="shrink-0 text-muted">{k}</dt>
          <dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{v || <span className="text-muted/70">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
