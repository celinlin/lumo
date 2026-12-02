import { useId, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { Icon } from '@/components/Icon';

/**
 * Onboarding answer cards: big, tappable (≥ 56px), keyboard friendly (native buttons, aria-pressed),
 * espresso when picked. Multi- or single-select is the parent's decision.
 */
export function OptionCard({ on, onClick, title, sub, compact }: { on: boolean; onClick: () => void; title: ReactNode; sub?: ReactNode; compact?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={clsx(
        'group flex w-full items-center gap-3 rounded-[14px] border-[1.5px] text-left transition-[background-color,border-color,color,transform] duration-120 active:translate-y-px',
        compact ? 'min-h-[52px] px-3.5 py-2.5' : 'min-h-[64px] px-4 py-3',
        on ? 'border-ink bg-ink text-bg' : 'border-ink/15 bg-surface hover:border-ink/45',
      )}
    >
      <span className="min-w-0 flex-1">
        <span className={clsx('block font-semibold leading-snug', compact ? 'text-[15px]' : 'text-[16px]')}>{title}</span>
        {sub && <span className={clsx('mt-0.5 block text-[13.5px] leading-snug', on ? 'text-bg/75' : 'text-muted')}>{sub}</span>}
      </span>
      <span aria-hidden className={clsx('grid h-6 w-6 shrink-0 place-items-center rounded-[7px] border-[1.5px] transition-colors', on ? 'border-butter bg-butter text-butter-ink' : 'border-ink/25')}>
        {on && <Icon name="check" size={14} strokeWidth={2.8} />}
      </span>
    </button>
  );
}

export function CardGroup({ label, children, cols = 2, className }: { label: string; children: ReactNode; cols?: 1 | 2 | 3; className?: string }) {
  return (
    <div role="group" aria-label={label} className={clsx('grid gap-2', cols === 2 && 'sm:grid-cols-2', cols === 3 && 'grid-cols-2 sm:grid-cols-3', className)}>
      {children}
    </div>
  );
}

/** "Add your own" field: Enter or the button adds it. Scroll margin keeps it above the sticky footer and the mobile keyboard. */
export function AddOwn({ label, placeholder, addLabel, onAdd }: { label: string; placeholder: string; addLabel: string; onAdd: (v: string) => void }) {
  const [v, setV] = useState('');
  const id = useId();
  const add = () => { const x = v.trim(); if (x) onAdd(x); setV(''); };
  return (
    <div className="mt-4">
      <label htmlFor={id} className="label">{label}</label>
      <div className="flex gap-2">
        <input
          id={id}
          className="field scroll-mb-36"
          value={v}
          placeholder={placeholder}
          enterKeyHint="done"
          autoComplete="off"
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        />
        <button type="button" onClick={add} disabled={!v.trim()} className="h-12 shrink-0 rounded-[12px] border-[1.5px] border-ink px-4 text-[14px] font-semibold disabled:opacity-40">{addLabel}</button>
      </div>
    </div>
  );
}
