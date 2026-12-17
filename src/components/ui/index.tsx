import { forwardRef, useEffect, useId, useRef, useState, createContext, useContext, useCallback, type ButtonHTMLAttributes, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes, type HTMLAttributes } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useT } from '@/i18n';
import { initials } from '@/lib/format';
import { Link as RouterLinkShim } from 'react-router-dom';
import { Mascot, type Pose } from '@/components/Mascot';

/*
 * Lumo UI kit, charte graphique v0.1 (docs/BRAND.md, docs/brand/02-identite-visuelle.md).
 * Blanc cassé ground, noir type, vermillon as the one signature (selection, focus, the point, one primary action per
 * screen). Rules instead of shadows, 4 px controls, 12 px cards, full rounding only for point-shaped things.
 * Labels in sentence case, Inter 400 / 500 / 600 only. Lumo (the mascot) only shows up in empty / error / waiting moments.
 * All exports and props are backward-compatible with the previous kit; new props are optional.
 */

/* ───────── Button — flat, 4 px corners, Medium 16. Text on vermillon is always noir. No shadow, no keycap edge. ───────── */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'ink' | 'lime' | 'danger' | 'outline';
type BtnSize = 'sm' | 'md' | 'lg';
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize; loading?: boolean; icon?: ReactNode; full?: boolean }>(
  // Vermillon is rare (charter § 3: at most one vermillon fill per screen): the default is the vermillon primary for
  // md/lg buttons (the screen's main action) and noir for small in-context actions. Pass `variant` to override.
  ({ variant: v, size = 'md', loading, icon, full, className, children, disabled, ...rest }, ref) => { const variant: BtnVariant = v ?? (size === 'sm' ? 'ink' : 'primary'); return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-variant={variant}
      className={clsx(
        'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[4px] font-medium leading-none tracking-normal',
        'transition-[transform,background-color,color,border-color,opacity] duration-120 ease-out active:translate-y-px',
        'disabled:cursor-not-allowed disabled:!translate-y-0 disabled:border-transparent disabled:bg-raised disabled:text-disabled',
        size === 'sm' && 'h-10 px-4 text-[14px]',
        size === 'md' && 'h-12 px-5 text-[16px]',
        size === 'lg' && 'h-14 px-7 text-[16px]',
        variant === 'primary' && 'bg-accent text-on-accent hover:bg-ink hover:text-bg',
        variant === 'ink' && 'bg-ink text-bg hover:bg-ink/85',
        variant === 'lime' && 'bg-raised text-ink hover:bg-ink hover:text-bg',
        (variant === 'secondary' || variant === 'outline') && 'border border-ink bg-transparent text-ink hover:bg-ink hover:text-bg',
        variant === 'ghost' && 'text-ink hover:bg-ink/[0.06] active:bg-ink/[0.1]',
        variant === 'danger' && 'border border-danger bg-transparent text-danger hover:bg-danger/[0.06]',
        full && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner className="h-4 w-4" /> : icon}
      {children}
    </button>
  ); },
);
Button.displayName = 'Button';

export function IconButton({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button aria-label={label} title={label} className={clsx('inline-flex h-11 w-11 items-center justify-center rounded-[4px] text-ink transition-colors duration-120 hover:bg-ink/[0.06] active:bg-ink/[0.1]', className)} {...rest}>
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

/* ───────── Badge — a label for a real state (2 per element max). 4 px, sentence case, never a vermillon fill. ───────── */
export function Badge({ tone = 'neutral', children, className, icon }: { tone?: 'neutral' | 'iris' | 'lime' | 'forest' | 'coral' | 'ink' | 'outline'; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-[4px] px-1.5 py-1 text-[12px] font-medium leading-none tracking-[0.005em]',
        tone === 'neutral' && 'bg-raised text-ink',
        tone === 'iris' && 'border border-ink text-ink',
        tone === 'lime' && 'bg-raised text-ink',
        tone === 'forest' && 'border border-success/50 text-success',
        tone === 'coral' && 'border border-danger/50 text-danger',
        tone === 'ink' && 'bg-ink text-bg',
        tone === 'outline' && 'border border-line-strong text-muted',
        className,
      )}
    >
      {tone === 'iris' && !icon && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-vermillon" />}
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
        'relative after:absolute after:-inset-2 grid h-6 w-6 shrink-0 place-items-center rounded-[4px] border transition-colors duration-120 disabled:opacity-40',
        checked ? 'border-ink bg-ink text-bg' : 'border-ink/45 bg-surface hover:border-ink',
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
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={clsx('relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-180 after:absolute after:-inset-2', checked ? 'border-ink bg-ink' : 'border-line-strong bg-raised')}>
      <span className={clsx('absolute top-[3px] h-[20px] w-[20px] rounded-full transition-[left,background-color] duration-180 ease-out', checked ? 'left-[23px] bg-vermillon' : 'left-[3px] bg-surface ring-1 ring-line-strong')} />
    </button>
  );
}

/* ───────── Segmented ───────── */
export function Segmented<T extends string>({ value, onChange, options, label, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; size?: 'sm' | 'md' }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-[4px] border border-line-strong p-[3px] scrollbar-none">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx('relative shrink-0 rounded-[2px] font-medium tracking-[0.005em] transition-colors duration-120 after:absolute after:inset-x-0 after:-inset-y-1', size === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-9 px-4 text-[13px]', value === o.value ? 'text-bg' : 'text-muted hover:text-ink')}
        >
          {value === o.value && <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-[2px] bg-ink" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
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
      {(hint || error) && <p id={`${fid}-h`} className={clsx('mt-1.5 text-[13px]', error ? 'font-medium text-danger' : 'text-muted')}>{error || hint}</p>}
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
      {hint && <p className="mt-1.5 text-[13px] text-muted">{hint}</p>}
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
          <span key={v} className="inline-flex items-center gap-1 rounded-[4px] bg-ink py-1 pl-2.5 pr-1 text-[13px] font-medium text-bg">
            {v}
            <button type="button" aria-label={`× ${v}`} onClick={() => onChange(value.filter((x) => x !== v))} className="relative after:absolute after:-inset-2 grid h-5 w-5 place-items-center rounded-[2px] hover:bg-bg/15">×</button>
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
            <button type="button" key={s} onClick={() => add(s)} className="chip !py-1">+ {s}</button>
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
    <div className={clsx('h-1 w-full overflow-hidden bg-ink/[0.1]', className)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <motion.div className={clsx('h-full', tone === 'iris' && 'bg-accent', tone === 'lime' && 'bg-ink', tone === 'forest' && 'bg-success')} initial={{ width: 0 }} animate={{ width: `${v}%` }} transition={{ type: 'spring', stiffness: 110, damping: 22 }} />
    </div>
  );
}

/** Compatibility ring — "compatibilité", never "chances d'être recruté·e". */
export function MatchRing({ score, size = 56, label }: { score: number; size?: number; label?: string }) {
  const sw = Math.max(3, size * 0.075);
  const r = size / 2 - sw;
  const c = 2 * Math.PI * r;
  const tone = score >= 70 ? 'rgb(var(--accent))' : score >= 50 ? 'rgb(var(--ink))' : 'rgb(var(--muted))';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label || `${score}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgb(var(--ink) / 0.1)" strokeWidth={sw} fill="none" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={tone} strokeWidth={sw} fill="none" strokeLinecap="butt" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - score / 100) }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-sans font-medium tabular tracking-[-0.02em]" style={{ fontSize: size * 0.3 }}>{score}</span>
    </div>
  );
}

/* ───────── Skeleton / Loading / Empty / Error ───────── */
export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('skeleton rounded-[4px]', className)} aria-hidden />;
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
            <Skeleton className="h-9 w-9 shrink-0" />
            <div className="flex-1 space-y-2"><Skeleton className="h-3.5" /><Skeleton className="h-3 w-2/5" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Empty states are Lumo moments: one pose, one short line, one action. No cards. Flush left (the charter centres
 * nothing but the landing hero): `center` stacks the pose above the text, `start` puts it beside. */
export function EmptyState({ title, body, action, art, pose = 'rest', align = 'center' }: { title: string; body?: string; action?: ReactNode; art?: ReactNode; pose?: Pose; align?: 'center' | 'start' }) {
  return (
    <div className={clsx('flex py-10 text-left', align === 'center' ? 'flex-col items-start' : 'items-center gap-5')}>
      <div className={clsx('shrink-0', align === 'center' && 'mb-4')}>{art ?? <Mascot pose={pose} size={align === 'center' ? 120 : 88} />}</div>
      <div className="min-w-0">
        <h3 className="t-h4">{title}</h3>
        {body && <p className="mt-2 max-w-md text-[16px] leading-[1.55] text-muted">{body}</p>}
        {action && <div className="mt-6">{action}</div>}
      </div>
    </div>
  );
}
/** Errors speak in carmine (never vermillon), with an icon and a label, and always offer the way back. */
export function ErrorState({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  const t = useT();
  return (
    <div role="alert" className="flex items-center gap-4 border-l-2 border-danger py-2 pl-4">
      <Mascot pose="blocked" size={72} aura={false} className="shrink-0" />
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[16px] font-semibold text-danger"><svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5v.01" /></svg>{t('common.error')}</p>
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
      {tone === 'attention' && <span aria-hidden className="absolute -left-3.5 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-vermillon md:-left-5" />}
      {lead && <span className="shrink-0">{lead}</span>}
      <span className="min-w-0 flex-1">
        <span className={clsx('block text-[16px] font-medium leading-snug', tone === 'quiet' && 'text-muted')}>{title}</span>
        {meta && <span className="mt-0.5 block text-[14px] leading-snug text-muted">{meta}</span>}
      </span>
      {trail && <span className="shrink-0 text-[13px] text-muted">{trail}</span>}
      {(to || href || onClick) && chevron && <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted transition-transform duration-120 group-hover:translate-x-0.5"><path d="M9 6l6 6-6 6" /></svg>}
    </>
  );
  const cls = clsx('row group relative', (to || href || onClick) && 'transition-colors duration-120 hover:bg-raised/60', className);
  if (to) return <RouterLinkShim to={to} className={cls}>{inner}</RouterLinkShim>;
  if (href) return <a href={href} className={cls}>{inner}</a>;
  if (onClick) return <button type="button" onClick={onClick} className={clsx(cls, 'w-full text-left')}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

/* ───────── Sheet (bottom sheet on mobile, side panel on desktop) & Modal ───────── */
export function useLockScroll(open: boolean) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);
}
export function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
}
export function useFocusTrap(open: boolean) {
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
              'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[12px] border-t border-line',
              'md:inset-y-0 md:right-0 md:left-auto md:bottom-0 md:max-h-none md:rounded-none md:border-l md:border-t-0 md:border-line',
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
            <div className="mx-auto mt-2.5 h-1 w-10 bg-ink/25 md:hidden" aria-hidden />
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 pb-3 pt-2 md:px-8 md:pb-4 md:pt-6">
              <h2 className="t-h3 truncate">{title}</h2>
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
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="relative w-full max-w-lg rounded-[12px] border border-line bg-bg p-6 outline-none sm:p-8" initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
            <h2 className="t-h3">{title}</h2>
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
          <motion.span id={id} role="tooltip" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[240px] -translate-x-1/2 rounded-[4px] bg-ink px-2.5 py-1.5 text-[13px] font-medium leading-snug text-bg">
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
      <button type="button" aria-label={text} className="relative after:absolute after:-inset-2 grid h-5 w-5 place-items-center rounded-full border border-ink/30 text-[12px] font-medium text-muted hover:text-ink">i</button>
    </Tooltip>
  );
}

/* ───────── Toasts — a noir slip above the thumb zone (mobile) / bottom-right (desktop), in both themes ───────── */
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
              className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-[4px] bg-noir py-3 pl-4 pr-3.5 text-blanc-casse ring-1 ring-grey-700">
              {/* Semantic colours in their dark variants (charter § 3): the slip is always noir. */}
              <span aria-hidden className={clsx('h-2 w-2 shrink-0 rounded-full', t.tone === 'error' ? 'bg-[#FF7A8A]' : t.tone === 'success' ? 'bg-[#5CC28C]' : 'bg-vermillon')} />
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-medium leading-snug">{t.title}</p>
                {t.body && <p className="text-[13px] leading-snug text-grey-400">{t.body}</p>}
              </div>
              {t.action && <button onClick={t.action.onClick} className="h-10 shrink-0 rounded-[4px] px-3 text-[14px] font-medium text-vermillon hover:bg-blanc-casse/10">{t.action.label}</button>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx)!;

/* ───────── Company logo (official logo when known, monogram otherwise: noir or grey, never a colour) ───────── */
const MONO = [
  { bg: 'rgb(var(--raised))', fg: 'rgb(var(--ink))' },
  { bg: 'rgb(var(--ink))', fg: 'rgb(var(--bg))' },
];
export function CompanyLogo({ name, url, domain, size = 44, className }: { name: string; url?: string | null; domain?: string | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = url || null;
  const k = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) % MONO.length;
  if (src && !failed)
    return <img src={src} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} className={clsx('shrink-0 rounded-[4px] bg-white object-contain p-1.5 ring-1 ring-line', className)} style={{ width: size, height: size }} />;
  return (
    <div aria-hidden className={clsx('grid shrink-0 place-items-center rounded-[4px] font-sans font-medium tracking-[-0.02em]', className)} style={{ width: size, height: size, fontSize: size * 0.36, background: MONO[k].bg, color: MONO[k].fg }}>
      {initials(name)}
    </div>
  );
}

/* ───────── Stat — an editorial number ───────── */
export function Stat({ value, label, hint, tone }: { value: ReactNode; label: string; hint?: string; tone?: 'lime' | 'lavender' | 'plain' }) {
  return (
    <div className={clsx('border-t pt-3', tone === 'lavender' ? 'border-accent' : 'border-ink')}>
      <p className="t-data">{value}</p>
      <p className="mt-2 text-[13px] font-medium tracking-[0.005em]">{label}</p>
      {hint && <p className="mt-0.5 text-[12px] text-subtle">{hint}</p>}
    </div>
  );
}

/* ───────── Section header ───────── */
export function SectionTitle({ eyebrow, title, action, id }: { eyebrow?: string; title: string; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <Kicker className="mb-1.5">{eyebrow}</Kicker>}
        <h2 id={id} className="t-h3">{title}</h2>
      </div>
      {action}
    </div>
  );
}

/* ───────── Editorial primitives ───────── */

/** Label above titles and sections: a small vermillon point, then the label in sentence case (charter: Label 13 Medium). */
export function Kicker({ children, className, tone = 'muted' }: { children: ReactNode; className?: string; tone?: 'muted' | 'accent' | 'ink' }) {
  return (
    <p className={clsx('flex items-center gap-2 text-[13px] font-medium leading-[1.2] tracking-[0.005em]', tone === 'muted' ? 'text-muted' : 'text-ink', className)}>
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-vermillon" />
      <span>{children}</span>
    </p>
  );
}

/** Hairline divider, optionally numbered like a magazine section ("01 — Découvrir"). */
export function Rule({ label, index, className }: { label?: ReactNode; index?: number | string; className?: string }) {
  if (!label && index == null) return <hr className={clsx('border-0 border-t border-line', className)} />;
  return (
    <div className={clsx('flex items-center gap-3', className)} role="separator">
      {index != null && <span className="text-[12px] font-medium tabular text-ink">{typeof index === 'number' ? String(index).padStart(2, '0') : index}</span>}
      {label && <span className="text-[13px] font-medium tracking-[0.005em] text-muted">{label}</span>}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

/** A card with a 1 px rule (12 px corners), for documents, recaps, confirmations. Not for everything (prefer rows). */
export function PaperCard({ children, className, tone = 'paper', ...rest }: HTMLAttributes<HTMLDivElement> & { tone?: 'paper' | 'plum' | 'butter' | 'accent' }) {
  return (
    <div
      className={clsx(
        'rounded-[12px] border',
        tone === 'paper' && 'border-line bg-surface',
        tone === 'plum' && 'border-transparent bg-ink text-bg',
        tone === 'butter' && 'border-transparent bg-raised text-ink',
        tone === 'accent' && 'border-transparent bg-accent text-on-accent',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/** The filet: a 2 px vermillon rule under a word or two. */
export function Highlight({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={clsx('marker', className)}>{children}</span>;
}

/* ───────── Engine label: says who wrote it, without "AI" buzzwords ───────── */
export function EngineTag({ engine }: { engine?: string | null }) {
  const t = useT();
  if (!engine) return null;
  return <Badge tone="outline">{engine === 'ai' ? t('common.aiEngine') : t('common.localEngine')}</Badge>;
}
