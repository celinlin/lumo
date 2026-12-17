import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { motion } from 'motion/react';
import clsx from 'clsx';

/*
 * The landing's own copy of the controls it uses, exactly as they were at commit cc8a190 (src/components/ui), so the
 * landing keeps the look of brand/landing/lumo-landing.html while the app follows the charter. Do not import this
 * outside src/features/landing and src/pages/Landing.tsx.
 */

/* ───────── Button — a keycap: 14px corners, a solid edge underneath that flattens on press ───────── */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'ink' | 'lime' | 'danger' | 'outline';
type BtnSize = 'sm' | 'md' | 'lg';
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize; loading?: boolean; icon?: ReactNode; full?: boolean }>(
  ({ variant = 'primary', size = 'md', loading, icon, full, className, children, disabled, ...rest }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-variant={variant}
      className={clsx(
        'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-semibold tracking-[-0.005em]',
        'transition-[transform,box-shadow,background-color,color,border-color,opacity] duration-120 ease-out',
        'disabled:cursor-not-allowed disabled:opacity-45 disabled:!shadow-none disabled:!translate-y-0',
        size === 'sm' && 'h-10 rounded-[12px] px-4 text-[13.5px]',
        size === 'md' && 'h-12 rounded-[14px] px-5 text-[15px]',
        size === 'lg' && 'h-14 rounded-[16px] px-7 text-[16px]',
        // Keycap edge: 3px under filled buttons, collapses to 1px while pressed (the button sinks 2px).
        variant === 'primary' && 'bg-accent text-on-accent shadow-[0_3px_0_0_rgb(var(--accent-edge))] hover:brightness-[1.06] active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(var(--accent-edge))]',
        variant === 'ink' && 'bg-ink text-bg shadow-[0_3px_0_0_rgb(var(--ink)/0.45)] hover:opacity-95 active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(var(--ink)/0.45)]',
        variant === 'lime' && 'bg-butter text-butter-ink shadow-[0_3px_0_0_rgb(var(--butter-text)/0.35)] hover:brightness-[1.03] active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(var(--butter-text)/0.35)]',
        (variant === 'secondary' || variant === 'outline') && 'border-[1.5px] border-ink bg-surface text-ink shadow-[0_3px_0_0_rgb(var(--ink))] hover:bg-raised/60 active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(var(--ink))]',
        variant === 'ghost' && 'text-ink hover:bg-ink/[0.06] active:bg-ink/[0.1]',
        variant === 'danger' && 'border-[1.5px] border-danger/50 bg-transparent text-danger hover:bg-danger/[0.07] active:translate-y-px',
        full && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner className="h-4 w-4" /> : icon}
      {children}
    </button>
  ),
);
Button.displayName = 'Button';


export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={clsx('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".22" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}


export function Checkbox({ checked, onChange, label, disabled, describedBy, className }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; describedBy?: string; className?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx(
        'relative after:absolute after:-inset-2 grid h-7 w-7 shrink-0 place-items-center rounded-[8px] border-[1.5px] transition-colors duration-120 disabled:opacity-40',
        checked ? 'border-ink bg-ink text-bg' : 'border-ink/35 bg-surface hover:border-ink/70',
        className,
      )}
    >
      <motion.svg viewBox="0 0 16 16" className="h-4 w-4" initial={false} animate={{ opacity: checked ? 1 : 0, scale: checked ? 1 : 0.4 }} transition={{ type: 'spring', stiffness: 600, damping: 26 }} aria-hidden>
        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </motion.svg>
    </button>
  );
}


/* ───────── Segmented ───────── */
export function Segmented<T extends string>({ value, onChange, options, label, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; size?: 'sm' | 'md' }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-[14px] border border-line bg-raised/50 p-1 scrollbar-none">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx('relative shrink-0 rounded-[10px] font-semibold transition-colors duration-120 after:absolute after:inset-x-0 after:-inset-y-1', size === 'sm' ? 'h-8 px-3 text-[12.5px]' : 'h-9 px-4 text-[13.5px]', value === o.value ? 'text-bg' : 'text-muted hover:text-ink')}
        >
          {value === o.value && <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-[10px] bg-ink" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

