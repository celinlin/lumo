import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { Icon } from '@/components/Icon';

export interface MenuItem { label: string; icon?: string; onClick: () => void; danger?: boolean }

/** Small accessible overflow menu (Escape / outside click to close, arrow keys to move). */
export function Menu({ label, items, trigger }: { label: string; items: MenuItem[]; trigger?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    setTimeout(() => listRef.current?.querySelector<HTMLButtonElement>('button')?.focus(), 10);
    return () => {
      document.removeEventListener('mousedown', h);
      document.removeEventListener('keydown', k);
    };
  }, [open]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const btns = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button') || [])];
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    btns[(i + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length]?.focus();
  };
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }} className="grid h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-ink/5 hover:text-ink">
        {trigger ?? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div ref={listRef} role="menu" onKeyDown={onKey} initial={{ opacity: 0, scale: 0.96, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.14 }} className="absolute right-0 top-11 z-40 min-w-[220px] origin-top-right rounded-2xl border border-line/80 bg-surface p-1.5 shadow-lift">
            {items.map((it) => (
              <button key={it.label} role="menuitem" type="button" onClick={(e) => { e.stopPropagation(); setOpen(false); it.onClick(); }} className={clsx('flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[14px] font-medium outline-none transition hover:bg-ink/5 focus-visible:bg-ink/5', it.danger && 'text-coral-ink')}>
                {it.icon && <Icon name={it.icon} size={16} />}
                {it.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
