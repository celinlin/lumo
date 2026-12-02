import { forwardRef, useEffect, useId, useRef, useState, createContext, useContext, useCallback, type ButtonHTMLAttributes, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes, type HTMLAttributes } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useT } from '@/i18n';
import { initials } from '@/lib/format';
import { Link as RouterLinkShim } from 'react-router-dom';
import { Mascot, type Pose } from '@/components/Mascot';

/*
 * Lumo UI kit — « Warm Intelligence » (docs/BRAND.md).
 * Oat paper, espresso type, one action colour (Paprika Deep). Hairlines instead of cards, hard edges instead of
 * blurry shadows, text before badges. Buttons are keycaps: a solid edge underneath that flattens when pressed.
 * Lumo (the mascot) only shows up in empty / error / waiting moments.
 * All exports and props are backward-compatible with the previous kit; new props are optional.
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

export function IconButton({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button aria-label={label} title={label} className={clsx('inline-flex h-11 w-11 items-center justify-center rounded-[12px] text-ink transition-colors duration-120 hover:bg-ink/[0.06] active:bg-ink/[0.1]', className)} {...rest}>
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={clsx('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".22" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/* ───────── Badge — a quiet printed label, not a sticker. Only for real states (2 per element max). ───────── */
export function Badge({ tone = 'neutral', children, className, icon }: { tone?: 'neutral' | 'iris' | 'lime' | 'forest' | 'coral' | 'ink' | 'outline'; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-[6px] px-1.5 py-[3px] text-[11.5px] font-medium leading-none',
        tone === 'neutral' && 'bg-ink/[0.06] text-ink/80',
        tone === 'iris' && 'bg-accent-tint text-accent-ink',
        tone === 'lime' && 'bg-butter/70 text-butter-ink',
        tone === 'forest' && 'bg-pistachio/45 text-success',
        tone === 'coral' && 'bg-cherry/10 text-danger',
        tone === 'ink' && 'bg-ink text-bg',
        tone === 'outline' && 'border border-line text-muted',
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/* ───────── Checkbox ───────── */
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

/* ───────── Toggle ───────── */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={clsx('relative h-7 w-12 shrink-0 rounded-full border-[1.5px] transition-colors duration-180 after:absolute after:-inset-2', checked ? 'border-accent bg-accent' : 'border-ink/25 bg-ink/[0.08]')}>
      <span className={clsx('absolute top-[3px] h-[18px] w-[18px] rounded-full bg-surface transition-[left] duration-180 ease-out', checked ? 'left-[23px]' : 'left-[3px]')} />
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

/* ───────── Fields ───────── */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; error?: string }>(({ label, hint, error, id, className, ...rest }, ref) => {
  const auto = useId();
  const fid = id || auto;
  return (
    <div className={className}>
      {label && <label htmlFor={fid} className="label">{label}</label>}
      <input ref={ref} id={fid} aria-invalid={!!error || undefined} aria-describedby={hint || error ? `${fid}-h` : undefined} className="field" {...rest} />
      {(hint || error) && <p id={`${fid}-h`} className={clsx('mt-1.5 text-[12.5px]', error ? 'font-medium text-danger' : 'text-muted')}>{error || hint}</p>}
    </div>
  );
});
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: string }>(({ label, hint, id, className, ...rest }, ref) => {
  const auto = useId();
  const fid = id || auto;
  return (
    <div className={className}>
      {label && <label htmlFor={fid} className="label">{label}</label>}
      <textarea ref={ref} id={fid} className="field min-h-[120px] resize-y leading-relaxed" {...rest} />
      {hint && <p className="mt-1.5 text-[12.5px] text-muted">{hint}</p>}
    </div>
  );
});
Textarea.displayName = 'Textarea';

/** Free-form tag input (Enter or comma to add). */
export function TagInput({ value, onChange, label, placeholder, suggestions = [] }: { value: string[]; onChange: (v: string[]) => void; label: string; placeholder?: string; suggestions?: string[] }) {
  const [draft, setDraft] = useState('');
  const id = useId();
  const add = (s: string) => {
    const v = s.trim();
    if (v && !value.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...value, v]);
    setDraft('');
  };
  const sug = suggestions.filter((s) => !value.includes(s)).slice(0, 8);
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="field flex flex-wrap items-center gap-1.5 !py-2">
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-[8px] bg-ink py-1 pl-2.5 pr-1 text-[13px] font-medium text-bg">
            {v}
            <button type="button" aria-label={`× ${v}`} onClick={() => onChange(value.filter((x) => x !== v))} className="relative after:absolute after:-inset-2 grid h-5 w-5 place-items-center rounded-[6px] hover:bg-bg/15">×</button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          placeholder={value.length ? '' : placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(draft); }
            if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => draft && add(draft)}
          className="min-w-[120px] flex-1 bg-transparent py-1 outline-none"
        />
      </div>
      {sug.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {sug.map((s) => (
            <button type="button" key={s} onClick={() => add(s)} className="chip !py-1 text-[12.5px]">+ {s}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────── Progress ───────── */
export function ProgressBar({ value, label, tone = 'iris', className }: { value: number; label?: string; tone?: 'iris' | 'lime' | 'forest'; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={clsx('h-2 w-full overflow-hidden rounded-full bg-ink/[0.08]', className)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <motion.div className={clsx('h-full rounded-full', tone === 'iris' && 'bg-accent', tone === 'lime' && 'bg-ochre', tone === 'forest' && 'bg-forest')} initial={{ width: 0 }} animate={{ width: `${v}%` }} transition={{ type: 'spring', stiffness: 110, damping: 22 }} />
    </div>
  );
}

/** Compatibility ring — "compatibilité", never "chances d'être recruté·e". */
export function MatchRing({ score, size = 56, label }: { score: number; size?: number; label?: string }) {
  const sw = Math.max(3, size * 0.075);
  const r = size / 2 - sw;
  const c = 2 * Math.PI * r;
  const tone = score >= 70 ? 'rgb(var(--iris))' : score >= 50 ? 'rgb(var(--ink) / .75)' : 'rgb(var(--muted))';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label || `${score}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgb(var(--ink) / 0.1)" strokeWidth={sw} fill="none" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={tone} strokeWidth={sw} fill="none" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - score / 100) }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-display font-extrabold tabular tracking-tight" style={{ fontSize: size * 0.3 }}>{score}</span>
    </div>
  );
}

/* ───────── Skeleton / Loading / Empty / Error ───────── */
export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('skeleton rounded-[10px]', className)} aria-hidden />;
}
/** Loading looks like the list it is about to become: hairline rows, not grey boxes. */
export function Loading({ label, rows = 4 }: { label?: string; rows?: number }) {
  const t = useT();
  return (
    <div className="py-4" role="status" aria-live="polite">
      <span className="sr-only">{label || t('common.loading')}</span>
      <Skeleton className="mb-5 h-5 w-40" />
      <div className="rows">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="row" aria-hidden>
            <Skeleton className="h-9 w-9 shrink-0 rounded-[10px]" />
            <div className="flex-1 space-y-2"><Skeleton className="h-3.5" /><Skeleton className="h-3 w-2/5" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Empty states are Lumo moments: one pose, one short line, one action. No cards. */
export function EmptyState({ title, body, action, art, pose = 'rest', align = 'center' }: { title: string; body?: string; action?: ReactNode; art?: ReactNode; pose?: Pose; align?: 'center' | 'start' }) {
  return (
    <div className={clsx('flex px-2 py-10', align === 'center' ? 'flex-col items-center text-center' : 'items-center gap-5 text-left')}>
      <div className={clsx('shrink-0', align === 'center' && 'mb-4')}>{art ?? <Mascot pose={pose} size={align === 'center' ? 120 : 88} />}</div>
      <div className="min-w-0">
        <h3 className="t-h3 normal-case">{title}</h3>
        {body && <p className={clsx('mt-2 max-w-sm text-[15px] leading-relaxed text-muted', align === 'center' && 'mx-auto')}>{body}</p>}
        {action && <div className="mt-6">{action}</div>}
      </div>
    </div>
  );
}
/** Errors speak in cherry, keep a straight face, and always offer the way back. */
export function ErrorState({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  const t = useT();
  return (
    <div role="alert" className="flex items-center gap-4 border-l-[3px] border-cherry py-2 pl-4">
      <Mascot pose="blocked" size={72} aura={false} className="shrink-0" />
      <div className="min-w-0">
        <p className="text-[16px] font-semibold">{t('common.error')}</p>
        <p className="mt-0.5 text-[14px] text-muted">{message || t('common.errorHint')}</p>
        {onRetry && <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>{t('common.retry')}</Button>}
      </div>
    </div>
  );
}

/* ───────── List row — the default way to show a collection (hairlines, not cards) ───────── */
export function ListRow({ lead, title, meta, trail, to, onClick, href, chevron = true, tone, className }: {
  lead?: ReactNode; title: ReactNode; meta?: ReactNode; trail?: ReactNode; to?: string; onClick?: () => void; href?: string; chevron?: boolean;
  tone?: 'attention' | 'quiet'; className?: string;
}) {
  const inner = (
    <>
      {tone === 'attention' && <span aria-hidden className="absolute -left-3 top-3 bottom-3 w-[3px] rounded-full bg-accent md:-left-4" />}
      {lead && <span className="shrink-0">{lead}</span>}
      <span className="min-w-0 flex-1">
        <span className={clsx('block text-[15.5px] font-medium leading-snug', tone === 'quiet' && 'text-muted')}>{title}</span>
        {meta && <span className="mt-0.5 block text-[13.5px] leading-snug text-muted">{meta}</span>}
      </span>
      {trail && <span className="shrink-0 text-[13px] text-muted">{trail}</span>}
      {(to || href || onClick) && chevron && <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted transition-transform duration-120 group-hover:translate-x-0.5"><path d="M9 6l6 6-6 6" /></svg>}
    </>
  );
  const cls = clsx('row group relative', (to || href || onClick) && 'transition-colors duration-120 hover:bg-raised/40', className);
  if (to) return <RouterLinkShim to={to} className={cls}>{inner}</RouterLinkShim>;
  if (href) return <a href={href} className={cls}>{inner}</a>;
  if (onClick) return <button type="button" onClick={onClick} className={clsx(cls, 'w-full text-left')}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

/* ───────── Sheet (bottom sheet on mobile, side panel on desktop) & Modal ───────── */
function useLockScroll(open: boolean) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);
}
function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
}
function useFocusTrap(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !ref.current) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const f = () => el.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input,textarea,select,[tabindex]:not([tabindex="-1"])');
    setTimeout(() => (f()[0] || el).focus(), 30);
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = [...f()];
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    el.addEventListener('keydown', h);
    return () => { el.removeEventListener('keydown', h); prev?.focus?.(); };
  }, [open]);
  return ref;
}

const CloseX = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>;

export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const t = useT();
  const reduce = useReducedMotion();
  useLockScroll(open);
  useEscape(open, onClose);
  const ref = useFocusTrap(open);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div className="absolute inset-0 bg-ink/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            className={clsx(
              'absolute flex flex-col bg-bg outline-none',
              'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[24px] border-t border-line',
              'md:inset-y-0 md:right-0 md:left-auto md:bottom-0 md:max-h-none md:rounded-none md:border-l md:border-t-0 md:border-line md:shadow-lift',
              wide ? 'md:w-[720px]' : 'md:w-[520px]',
            )}
            initial={reduce ? { opacity: 0 } : { y: '100%' }}
            animate={reduce ? { opacity: 1 } : { y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            drag={reduce ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 140 || i.velocity.y > 600) onClose(); }}
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-ink/25 md:hidden" aria-hidden />
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 pb-3 pt-2 md:px-8 md:pb-4 md:pt-6">
              <h2 className="t-h2 truncate !text-[22px]">{title}</h2>
              <IconButton label={t('common.close')} onClick={onClose} className="-mr-2"><CloseX /></IconButton>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-4 md:px-8">{children}</div>
            {footer && <div className="safe-bottom border-t border-line bg-bg px-5 py-3 md:px-8">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useLockScroll(open);
  useEscape(open, onClose);
  const ref = useFocusTrap(open);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-end p-3 sm:place-items-center">
          <motion.div className="absolute inset-0 bg-ink/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="relative w-full max-w-lg rounded-[24px] border border-line bg-bg p-6 shadow-lift outline-none sm:p-7" initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
            <h2 className="t-h2">{title}</h2>
            <div className="mt-3">{children}</div>
            {footer && <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ───────── Tooltip ───────── */
export function Tooltip({ content, children }: { content: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      <span aria-describedby={id}>{children}</span>
      <AnimatePresence>
        {open && (
          <motion.span id={id} role="tooltip" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[240px] -translate-x-1/2 rounded-[8px] bg-ink px-2.5 py-1.5 text-[12.5px] font-medium leading-snug text-bg">
            {content}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

export function InfoDot({ text }: { text: string }) {
  return (
    <Tooltip content={text}>
      <button type="button" aria-label={text} className="relative after:absolute after:-inset-2 grid h-5 w-5 place-items-center rounded-full border border-ink/25 font-mono text-[11px] text-muted hover:text-ink">i</button>
    </Tooltip>
  );
}

/* ───────── Toasts — an espresso slip above the thumb zone (mobile) / bottom-left (desktop) ───────── */
type Toast = { id: number; title: string; body?: string; tone?: 'neutral' | 'success' | 'error'; action?: { label: string; onClick: () => void } };
const ToastCtx = createContext<{ push: (t: Omit<Toast, 'id'>) => void } | null>(null);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const reduce = useReducedMotion();
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-2), { ...t, id }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), t.action ? 6000 : 3800);
  }, []);
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(80px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:left-auto md:right-6 md:items-end" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div key={t.id} layout initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduce ? 0 : 8 }} transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-[16px] bg-ink py-3 pl-3 pr-3.5 text-bg shadow-lift">
              <span aria-hidden className={clsx('h-8 w-1 shrink-0 rounded-full', t.tone === 'error' ? 'bg-paprika' : t.tone === 'success' ? 'bg-pistachio' : 'bg-butter')} />
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-semibold leading-snug">{t.title}</p>
                {t.body && <p className="text-[13px] leading-snug opacity-75">{t.body}</p>}
              </div>
              {t.action && <button onClick={t.action.onClick} className="h-10 shrink-0 rounded-[10px] px-3 text-[13.5px] font-semibold text-butter hover:bg-bg/10">{t.action.label}</button>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx)!;

/* ───────── Company logo (official logo when known, warm monogram otherwise) ───────── */
const MONO = [
  { bg: 'rgb(var(--lavender))', fg: 'rgb(var(--iris-ink))' },
  { bg: 'rgb(var(--lime))', fg: 'rgb(var(--lime-ink))' },
  { bg: 'rgb(var(--pistachio) / .6)', fg: 'rgb(var(--ink))' },
  { bg: 'rgb(var(--raised))', fg: 'rgb(var(--cherry))' },
  { bg: 'rgb(var(--ink))', fg: 'rgb(var(--bg))' },
];
export function CompanyLogo({ name, url, domain, size = 44, className }: { name: string; url?: string | null; domain?: string | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = url || null;
  const k = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) % MONO.length;
  if (src && !failed)
    return <img src={src} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} className={clsx('shrink-0 rounded-[10px] bg-white object-contain p-1.5 ring-1 ring-line', className)} style={{ width: size, height: size }} />;
  return (
    <div aria-hidden className={clsx('grid shrink-0 place-items-center rounded-[10px] font-display font-bold uppercase', className)} style={{ width: size, height: size, fontSize: size * 0.36, background: MONO[k].bg, color: MONO[k].fg }}>
      {initials(name)}
    </div>
  );
}

/* ───────── Stat — an editorial number ───────── */
export function Stat({ value, label, hint, tone }: { value: ReactNode; label: string; hint?: string; tone?: 'lime' | 'lavender' | 'plain' }) {
  return (
    <div className={clsx('border-t-2 pt-3', tone === 'lime' ? 'border-butter' : tone === 'lavender' ? 'border-accent' : 'border-ink')}>
      <p className="font-display text-[34px] font-bold leading-none tabular">{value}</p>
      <p className="mt-1.5 text-[13px] font-medium opacity-80">{label}</p>
      {hint && <p className="mt-0.5 text-[11.5px] opacity-60">{hint}</p>}
    </div>
  );
}

/* ───────── Section header ───────── */
export function SectionTitle({ eyebrow, title, action, id }: { eyebrow?: string; title: string; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <Kicker className="mb-1.5">{eyebrow}</Kicker>}
        <h2 id={id} className="t-h2">{title}</h2>
      </div>
      {action}
    </div>
  );
}

/* ───────── Editorial primitives ───────── */

/** Small-caps label above titles and sections. */
export function Kicker({ children, className, tone = 'muted' }: { children: ReactNode; className?: string; tone?: 'muted' | 'accent' | 'ink' }) {
  return <p className={clsx('font-mono text-[11px] uppercase tracking-[0.12em]', tone === 'accent' ? 'text-accent-ink' : tone === 'ink' ? 'text-ink' : 'text-muted', className)}>{children}</p>;
}

/** Hairline divider, optionally numbered like a magazine section ("01 — Découvrir"). */
export function Rule({ label, index, className }: { label?: ReactNode; index?: number | string; className?: string }) {
  if (!label && index == null) return <hr className={clsx('border-0 border-t border-line', className)} />;
  return (
    <div className={clsx('flex items-center gap-3', className)} role="separator">
      {index != null && <span className="font-mono text-[11px] tabular text-accent-ink">{typeof index === 'number' ? String(index).padStart(2, '0') : index}</span>}
      {label && <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">{label}</span>}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

/** A paper fiche with a hairline — for documents, recaps, confirmations. Not for everything (prefer rows). */
export function PaperCard({ children, className, tone = 'paper', ...rest }: HTMLAttributes<HTMLDivElement> & { tone?: 'paper' | 'plum' | 'butter' | 'accent' }) {
  return (
    <div
      className={clsx(
        'rounded-[18px] border',
        tone === 'paper' && 'border-line bg-surface',
        tone === 'plum' && 'border-transparent bg-plum text-on-plum',
        tone === 'butter' && 'border-transparent bg-butter text-butter-ink',
        tone === 'accent' && 'border-transparent bg-accent text-on-accent',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/** Butter marker highlight behind a word or two. */
export function Highlight({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={clsx('marker', className)}>{children}</span>;
}

/* ───────── Engine label: says who wrote it, without "AI" buzzwords ───────── */
export function EngineTag({ engine }: { engine?: string | null }) {
  const t = useT();
  if (!engine) return null;
  return <Badge tone="outline">{engine === 'ai' ? t('common.aiEngine') : t('common.localEngine')}</Badge>;
}
