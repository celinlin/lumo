import { forwardRef, useEffect, useId, useRef, useState, createContext, useContext, useCallback, type ButtonHTMLAttributes, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useT } from '@/i18n';
import { initials } from '@/lib/format';

/* ───────── Button ───────── */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'ink' | 'lime' | 'danger';
type BtnSize = 'sm' | 'md' | 'lg';
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize; loading?: boolean; icon?: ReactNode; full?: boolean }>(
  ({ variant = 'primary', size = 'md', loading, icon, full, className, children, disabled, ...rest }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(
        'relative inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100',
        size === 'sm' && 'h-9 px-3.5 text-[13px]',
        size === 'md' && 'h-11 px-5 text-[15px]',
        size === 'lg' && 'h-14 px-7 text-base',
        variant === 'primary' && 'bg-accent text-on-accent shadow-[0_10px_24px_-12px_rgb(var(--iris)/0.9)] hover:brightness-[1.06]',
        variant === 'ink' && 'bg-ink text-bg hover:opacity-90',
        variant === 'lime' && 'bg-lime text-lime-ink hover:brightness-[1.03]',
        variant === 'secondary' && 'border border-line bg-surface text-ink hover:border-ink/30',
        variant === 'ghost' && 'text-ink hover:bg-ink/5',
        variant === 'danger' && 'bg-coral/25 text-coral-ink hover:bg-coral/35',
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
    <button aria-label={label} title={label} className={clsx('inline-flex h-11 w-11 items-center justify-center rounded-full text-ink transition hover:bg-ink/5 active:scale-95', className)} {...rest}>
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={clsx('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/* ───────── Badge ───────── */
export function Badge({ tone = 'neutral', children, className, icon }: { tone?: 'neutral' | 'iris' | 'lime' | 'forest' | 'coral' | 'ink' | 'outline'; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold leading-none',
        tone === 'neutral' && 'bg-raised text-ink/80',
        tone === 'iris' && 'bg-lavender text-iris-ink',
        tone === 'lime' && 'bg-lime text-lime-ink',
        tone === 'forest' && 'bg-forest/12 text-forest',
        tone === 'coral' && 'bg-coral/25 text-coral-ink',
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
        'grid h-7 w-7 shrink-0 place-items-center rounded-[9px] border-2 transition-all duration-200 disabled:opacity-40',
        checked ? 'border-accent bg-accent text-on-accent' : 'border-ink/25 bg-surface hover:border-ink/50',
        className,
      )}
    >
      <motion.svg viewBox="0 0 16 16" className="h-4 w-4" initial={false} animate={{ opacity: checked ? 1 : 0, scale: checked ? 1 : 0.5 }} aria-hidden>
        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </motion.svg>
    </button>
  );
}

/* ───────── Toggle ───────── */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={clsx('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-accent' : 'bg-ink/15')}>
      <span className={clsx('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-6' : 'left-1')} />
    </button>
  );
}

/* ───────── Segmented ───────── */
export function Segmented<T extends string>({ value, onChange, options, label, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; size?: 'sm' | 'md' }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-raised p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx('relative rounded-full font-semibold transition-colors', size === 'sm' ? 'h-8 px-3 text-[12px]' : 'h-9 px-4 text-[13px]', value === o.value ? 'text-ink' : 'text-muted hover:text-ink')}
        >
          {value === o.value && <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-full bg-surface shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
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
      <input ref={ref} id={fid} aria-invalid={!!error || undefined} aria-describedby={hint || error ? `${fid}-h` : undefined} className={clsx('field', error && 'border-coral-ink')} {...rest} />
      {(hint || error) && <p id={`${fid}-h`} className={clsx('mt-1.5 text-[12.5px]', error ? 'text-coral-ink' : 'text-muted')}>{error || hint}</p>}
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
          <span key={v} className="inline-flex items-center gap-1 rounded-full bg-lavender py-1 pl-2.5 pr-1 text-[13px] font-medium text-iris-ink">
            {v}
            <button type="button" aria-label={`× ${v}`} onClick={() => onChange(value.filter((x) => x !== v))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-iris/15">×</button>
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
    <div className={clsx('h-2 w-full overflow-hidden rounded-full bg-ink/8', className)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <motion.div className={clsx('h-full rounded-full', tone === 'iris' && 'bg-iris', tone === 'lime' && 'bg-lime', tone === 'forest' && 'bg-forest')} initial={{ width: 0 }} animate={{ width: `${v}%` }} transition={{ type: 'spring', stiffness: 120, damping: 22 }} />
    </div>
  );
}

/** Compatibility ring — "compatibility", never "chance of being hired". */
export function MatchRing({ score, size = 56, label }: { score: number; size?: number; label?: string }) {
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  const tone = score >= 75 ? 'rgb(var(--forest))' : score >= 55 ? 'rgb(var(--iris))' : 'rgb(var(--muted))';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label || `${score}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgb(var(--ink) / 0.08)" strokeWidth="4" fill="none" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={tone} strokeWidth="4" fill="none" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - score / 100) }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-display text-[15px] font-bold tabular" style={{ fontSize: size * 0.27 }}>{score}</span>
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
export function EmptyState({ title, body, action, art }: { title: string; body?: string; action?: ReactNode; art?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-5">{art ?? <EmptyArt />}</div>
      <h3 className="font-display text-xl font-bold">{title}</h3>
      {body && <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
function EmptyArt() {
  return (
    <svg width="88" height="64" viewBox="0 0 88 64" aria-hidden>
      <rect x="14" y="10" width="54" height="44" rx="12" fill="rgb(var(--lavender))" transform="rotate(-8 41 32)" />
      <rect x="22" y="12" width="54" height="44" rx="12" fill="rgb(var(--surface))" stroke="rgb(var(--line))" />
      <circle cx="38" cy="30" r="6" fill="rgb(var(--lime))" />
      <rect x="48" y="26" width="20" height="4" rx="2" fill="rgb(var(--ink) / .15)" />
      <rect x="48" y="34" width="14" height="4" rx="2" fill="rgb(var(--ink) / .1)" />
    </svg>
  );
}
export function ErrorState({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  const t = useT();
  return (
    <div role="alert" className="card flex flex-col items-start gap-3 p-6">
      <Badge tone="coral">!</Badge>
      <div>
        <p className="font-display text-lg font-bold">{t('common.error')}</p>
        <p className="mt-1 text-[14px] text-muted">{message || t('common.errorHint')}</p>
      </div>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>{t('common.retry')}</Button>}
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
          <motion.div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            className={clsx(
              'absolute flex flex-col bg-bg shadow-lift outline-none',
              'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[28px]',
              'md:inset-y-3 md:right-3 md:left-auto md:bottom-3 md:max-h-none md:rounded-[28px]',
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
            <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-ink/15 md:hidden" aria-hidden />
            <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3 md:px-7 md:pt-6">
              <h2 className="truncate font-display text-lg font-bold">{title}</h2>
              <IconButton label={t('common.close')} onClick={onClose} className="-mr-2">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </IconButton>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6 md:px-7">{children}</div>
            {footer && <div className="safe-bottom border-t border-line/70 bg-bg px-5 py-3 md:rounded-b-[28px] md:px-7">{footer}</div>}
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
          <motion.div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="relative w-full max-w-lg rounded-[28px] bg-bg p-6 shadow-lift outline-none sm:p-7" initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
            <h2 className="font-display text-xl font-bold">{title}</h2>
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
          <motion.span id={id} role="tooltip" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[240px] -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-[12px] font-medium leading-snug text-bg shadow-lg">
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
      <button type="button" aria-label={text} className="grid h-5 w-5 place-items-center rounded-full border border-line text-[11px] font-bold text-muted hover:text-ink">i</button>
    </Tooltip>
  );
}

/* ───────── Toasts ───────── */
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
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }} className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-bg shadow-lift">
              <span className={clsx('h-2 w-2 shrink-0 rounded-full', t.tone === 'success' ? 'bg-lime' : t.tone === 'error' ? 'bg-coral' : 'bg-iris')} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{t.title}</p>
                {t.body && <p className="text-[13px] opacity-70">{t.body}</p>}
              </div>
              {t.action && <button onClick={t.action.onClick} className="rounded-full px-3 py-1.5 text-[13px] font-semibold text-lime hover:bg-white/10">{t.action.label}</button>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx)!;

/* ───────── Company logo (official logo when known, monogram otherwise) ───────── */
export function CompanyLogo({ name, url, domain, size = 44, className }: { name: string; url?: string | null; domain?: string | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = url || null;
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  if (src && !failed)
    return <img src={src} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} className={clsx('shrink-0 rounded-[14px] bg-white object-contain p-1.5 ring-1 ring-line', className)} style={{ width: size, height: size }} />;
  return (
    <div aria-hidden className={clsx('grid shrink-0 place-items-center rounded-[14px] font-display font-extrabold', className)} style={{ width: size, height: size, fontSize: size * 0.36, background: `hsl(${hue} 70% 92%)`, color: `hsl(${hue} 45% 28%)` }}>
      {initials(name)}
    </div>
  );
}

/* ───────── Stat card ───────── */
export function Stat({ value, label, hint, tone }: { value: ReactNode; label: string; hint?: string; tone?: 'lime' | 'lavender' | 'plain' }) {
  return (
    <div className={clsx('rounded-xl2 p-4', tone === 'lime' ? 'bg-lime text-lime-ink' : tone === 'lavender' ? 'bg-lavender text-ink' : 'card')}>
      <p className="font-display text-3xl font-extrabold tracking-tight tabular">{value}</p>
      <p className="mt-1 text-[13px] font-medium opacity-80">{label}</p>
      {hint && <p className="mt-0.5 text-[11.5px] opacity-60">{hint}</p>}
    </div>
  );
}

/* ───────── Section header ───────── */
export function SectionTitle({ eyebrow, title, action, id }: { eyebrow?: string; title: string; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h2 id={id} className="font-display text-[22px] font-extrabold leading-tight">{title}</h2>
      </div>
      {action}
    </div>
  );
}

/* ───────── Engine label: makes AI vs local engine vs verified explicit ───────── */
export function EngineTag({ engine }: { engine?: string | null }) {
  const t = useT();
  if (!engine) return null;
  return engine === 'ai' ? <Badge tone="iris">{t('common.aiEngine')}</Badge> : <Badge tone="outline">{t('common.localEngine')}</Badge>;
}
