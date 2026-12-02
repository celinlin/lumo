import { forwardRef, useEffect, useId, useRef, useState, createContext, useContext, useCallback, type ButtonHTMLAttributes, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes, type HTMLAttributes } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useT } from '@/i18n';
import { initials } from '@/lib/format';
import { Mascot, MascotMark, type Pose } from '@/components/Mascot';

/*
 * Lumo UI kit — "ember" identity (docs/BRAND.md).
 * Paper, ink and one action colour. Crisp edges instead of blurry shadows, text before badges,
 * Lumo (the mascot) only in empty / error / waiting moments.
 * All exports and props are backward-compatible with the previous kit; new props are optional.
 */

/* ───────── Button ───────── */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'ink' | 'lime' | 'danger' | 'outline';
type BtnSize = 'sm' | 'md' | 'lg';
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize; loading?: boolean; icon?: ReactNode; full?: boolean }>(
  ({ variant = 'primary', size = 'md', loading, icon, full, className, children, disabled, ...rest }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(
        'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold tracking-[-0.005em] transition-[transform,background-color,box-shadow,color,opacity] duration-150 ease-out',
        'active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:translate-y-0',
        size === 'sm' && 'h-9 px-4 text-[13px]',
        size === 'md' && 'h-11 px-5 text-[15px]',
        size === 'lg' && 'h-[54px] px-7 text-[16px]',
        // Tactile: a pressed-paper bottom edge that flattens on press.
        variant === 'primary' && 'bg-accent text-on-accent shadow-[inset_0_-3px_0_rgb(0_0_0/0.16)] hover:brightness-[1.05] active:shadow-[inset_0_-1px_0_rgb(0_0_0/0.16)]',
        variant === 'ink' && 'bg-ink text-bg shadow-[inset_0_-3px_0_rgb(0_0_0/0.25)] hover:opacity-95 active:shadow-none',
        variant === 'lime' && 'bg-butter text-butter-ink shadow-[inset_0_-3px_0_rgb(0_0_0/0.08)] hover:brightness-[1.03]',
        (variant === 'secondary' || variant === 'outline') && 'border-[1.5px] border-ink/80 bg-transparent text-ink hover:bg-ink/[0.05]',
        variant === 'ghost' && 'text-ink hover:bg-ink/[0.06]',
        variant === 'danger' && 'border-[1.5px] border-clay-ink/40 bg-clay/15 text-clay-ink hover:bg-clay/25',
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
    <button aria-label={label} title={label} className={clsx('inline-flex h-11 w-11 items-center justify-center rounded-full text-ink transition hover:bg-ink/[0.06] active:translate-y-[1px]', className)} {...rest}>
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

/* ───────── Badge — small, text-first. Use sparingly (2 per element max). ───────── */
export function Badge({ tone = 'neutral', children, className, icon }: { tone?: 'neutral' | 'iris' | 'lime' | 'forest' | 'coral' | 'ink' | 'outline'; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-[3px] text-[11.5px] font-semibold leading-none tracking-[0.01em]',
        tone === 'neutral' && 'bg-ink/[0.06] text-ink/80',
        tone === 'iris' && 'bg-accent-tint text-accent-ink',
        tone === 'lime' && 'bg-butter text-butter-ink',
        tone === 'forest' && 'bg-forest/10 text-forest',
        tone === 'coral' && 'bg-clay/30 text-clay-ink',
        tone === 'ink' && 'bg-ink text-bg',
        tone === 'outline' && 'border border-ink/20 text-muted',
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
        'relative after:absolute after:-inset-2 grid h-7 w-7 shrink-0 place-items-center rounded-[9px] border-[1.5px] transition-all duration-150 disabled:opacity-40',
        checked ? 'border-accent bg-accent text-on-accent shadow-[inset_0_-2px_0_rgb(0_0_0/0.15)]' : 'border-ink/35 bg-surface hover:border-ink/70',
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
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={clsx('relative h-7 w-12 shrink-0 rounded-full border-[1.5px] transition-colors', checked ? 'border-accent bg-accent' : 'border-ink/25 bg-ink/[0.08]')}>
      <span className={clsx('absolute top-[3px] h-[18px] w-[18px] rounded-full bg-surface shadow-[0_1px_0_rgb(0_0_0/0.15)] transition-all', checked ? 'left-[23px]' : 'left-[3px]')} />
    </button>
  );
}

/* ───────── Segmented ───────── */
export function Segmented<T extends string>({ value, onChange, options, label, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; size?: 'sm' | 'md' }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-ink/12 bg-ink/[0.04] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx('relative rounded-full font-semibold transition-colors', size === 'sm' ? 'h-8 px-3 text-[12px]' : 'h-9 px-4 text-[13px]', value === o.value ? 'text-bg' : 'text-muted hover:text-ink')}
        >
          {value === o.value && <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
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
      <input ref={ref} id={fid} aria-invalid={!!error || undefined} aria-describedby={hint || error ? `${fid}-h` : undefined} className={clsx('field', error && '!border-clay-ink')} {...rest} />
      {(hint || error) && <p id={`${fid}-h`} className={clsx('mt-1.5 text-[12.5px]', error ? 'text-clay-ink' : 'text-muted')}>{error || hint}</p>}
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
          <span key={v} className="inline-flex items-center gap-1 rounded-full bg-ink py-1 pl-2.5 pr-1 text-[13px] font-medium text-bg">
            {v}
            <button type="button" aria-label={`× ${v}`} onClick={() => onChange(value.filter((x) => x !== v))} className="relative after:absolute after:-inset-2 grid h-5 w-5 place-items-center rounded-full hover:bg-bg/15">×</button>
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

/* ───────── Skeleton / Empty / Error ───────── */
export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('skeleton rounded-xl', className)} aria-hidden />;
}
export function Loading({ label }: { label?: string }) {
  const t = useT();
  return (
    <div className="space-y-3 py-6" role="status" aria-live="polite">
      <span className="sr-only">{label || t('common.loading')}</span>
      <Skeleton className="h-6 w-1/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

/** Empty states are Lumo moments: one pose, one short line, one action. */
export function EmptyState({ title, body, action, art, pose = 'rest' }: { title: string; body?: string; action?: ReactNode; art?: ReactNode; pose?: Pose }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4">{art ?? <Mascot pose={pose} size={132} />}</div>
      <h3 className="font-display text-[22px] font-extrabold tracking-[-0.005em]">{title}</h3>
      {body && <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
export function ErrorState({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  const t = useT();
  return (
    <div role="alert" className="flex items-center gap-4 rounded-[18px] border border-ink/12 bg-surface p-5">
      <Mascot pose="blocked" size={84} className="shrink-0" />
      <div className="min-w-0">
        <p className="font-display text-[18px] font-extrabold tracking-[-0.01em]">{t('common.error')}</p>
        <p className="mt-1 text-[14px] text-muted">{message || t('common.errorHint')}</p>
        {onRetry && <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>{t('common.retry')}</Button>}
      </div>
    </div>
  );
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
          <motion.div className="absolute inset-0 bg-ink/35" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            className={clsx(
              'paper absolute flex flex-col bg-bg outline-none',
              'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[26px] border-t border-ink/15',
              'md:inset-y-3 md:right-3 md:left-auto md:bottom-3 md:max-h-none md:rounded-[22px] md:border md:border-ink/15 md:shadow-[6px_6px_0_rgb(var(--ink)/0.08)]',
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
            <div className="mx-auto mt-2.5 h-1.5 w-11 rounded-full bg-ink/20 md:hidden" aria-hidden />
            <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-5 pb-3 pt-3 md:px-7 md:pt-5">
              <h2 className="truncate font-display text-[19px] font-extrabold tracking-[-0.015em]">{title}</h2>
              <IconButton label={t('common.close')} onClick={onClose} className="-mr-2"><CloseX /></IconButton>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-4 md:px-7">{children}</div>
            {footer && <div className="safe-bottom border-t border-ink/10 bg-bg px-5 py-3 md:rounded-b-[22px] md:px-7">{footer}</div>}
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
          <motion.div className="absolute inset-0 bg-ink/35" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="paper relative w-full max-w-lg rounded-[22px] border border-ink/15 bg-bg p-6 shadow-[6px_6px_0_rgb(var(--ink)/0.1)] outline-none sm:p-7" initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
            <h2 className="font-display text-[22px] font-extrabold tracking-[-0.005em]">{title}</h2>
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
          <motion.span id={id} role="tooltip" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[240px] -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-[12px] font-medium leading-snug text-bg">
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

/* ───────── Toasts — a bordeaux slip with Lumo's mark ───────── */
type Toast = { id: number; title: string; body?: string; tone?: 'neutral' | 'success' | 'error'; action?: { label: string; onClick: () => void } };
const ToastCtx = createContext<{ push: (t: Omit<Toast, 'id'>) => void } | null>(null);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-2), { ...t, id }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), t.action ? 6000 : 3800);
  }, []);
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[calc(62px+env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:top-auto" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: -12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }} className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-[18px] bg-plum px-3.5 py-3 text-on-plum shadow-[4px_4px_0_rgb(var(--ink)/0.18)]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-bg/10">
                <MascotMark size={26} mood={t.tone === 'error' ? 'wide' : t.tone === 'success' ? 'happy' : 'dots'} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{t.title}</p>
                {t.body && <p className="text-[13px] opacity-75">{t.body}</p>}
              </div>
              {t.action && <button onClick={t.action.onClick} className="rounded-full bg-bg/10 px-3 py-1.5 text-[13px] font-semibold text-butter hover:bg-bg/20">{t.action.label}</button>}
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
  { bg: 'rgb(var(--sky) / .55)', fg: 'rgb(var(--ink))' },
  { bg: 'rgb(var(--coral) / .45)', fg: 'rgb(var(--coral-ink))' },
  { bg: 'rgb(var(--ink))', fg: 'rgb(var(--bg))' },
];
export function CompanyLogo({ name, url, domain, size = 44, className }: { name: string; url?: string | null; domain?: string | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = url || null;
  const k = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) % MONO.length;
  if (src && !failed)
    return <img src={src} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} className={clsx('shrink-0 rounded-[12px] bg-white object-contain p-1.5 ring-1 ring-ink/10', className)} style={{ width: size, height: size }} />;
  return (
    <div aria-hidden className={clsx('grid shrink-0 place-items-center rounded-[12px] font-display font-extrabold tracking-tight', className)} style={{ width: size, height: size, fontSize: size * 0.36, background: MONO[k].bg, color: MONO[k].fg }}>
      {initials(name)}
    </div>
  );
}

/* ───────── Stat — an editorial number ───────── */
export function Stat({ value, label, hint, tone }: { value: ReactNode; label: string; hint?: string; tone?: 'lime' | 'lavender' | 'plain' }) {
  return (
    <div className={clsx('rounded-[18px] p-4', tone === 'lime' ? 'bg-butter text-butter-ink' : tone === 'lavender' ? 'bg-accent-tint text-ink' : 'border-t-2 border-ink !rounded-none px-0 pt-3')}>
      <p className="font-display text-[34px] font-extrabold leading-none tracking-[-0.005em] tabular">{value}</p>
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
        <h2 id={id} className="font-display text-[24px] font-extrabold leading-tight tracking-[-0.005em]">{title}</h2>
      </div>
      {action}
    </div>
  );
}

/* ───────── Editorial primitives ───────── */

/** Small-caps label above titles and sections. */
export function Kicker({ children, className, tone = 'muted' }: { children: ReactNode; className?: string; tone?: 'muted' | 'accent' | 'ink' }) {
  return <p className={clsx('text-[11px] font-bold uppercase tracking-[0.16em]', tone === 'accent' ? 'text-accent-ink' : tone === 'ink' ? 'text-ink' : 'text-muted', className)}>{children}</p>;
}

/** Hairline divider, optionally numbered like a magazine section ("01 — Découvrir"). */
export function Rule({ label, index, className }: { label?: ReactNode; index?: number | string; className?: string }) {
  if (!label && index == null) return <hr className={clsx('border-0 border-t border-ink/15', className)} />;
  return (
    <div className={clsx('flex items-center gap-3', className)} role="separator">
      {index != null && <span className="font-display text-[13px] font-extrabold tabular text-accent-ink">{typeof index === 'number' ? String(index).padStart(2, '0') : index}</span>}
      {label && <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{label}</span>}
      <span className="h-px flex-1 bg-ink/15" />
    </div>
  );
}

/** A paper fiche with a crisp stamp shadow — for documents, recaps, confirmations. Not for everything. */
export function PaperCard({ children, className, tone = 'paper', ...rest }: HTMLAttributes<HTMLDivElement> & { tone?: 'paper' | 'plum' | 'butter' | 'accent' }) {
  return (
    <div
      className={clsx(
        'rounded-[18px] border',
        tone === 'paper' && 'border-ink/15 bg-surface shadow-[4px_4px_0_rgb(var(--ink)/0.09)]',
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

/** Caramel marker highlight behind a word or two. */
export function Highlight({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={clsx('marker', className)}>{children}</span>;
}

/* ───────── Engine label: says who wrote it, without "AI" buzzwords ───────── */
export function EngineTag({ engine }: { engine?: string | null }) {
  const t = useT();
  if (!engine) return null;
  return <Badge tone="outline">{engine === 'ai' ? t('common.aiEngine') : t('common.localEngine')}</Badge>;
}
