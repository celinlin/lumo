import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';

/**
 * A link that looks like the kit's keycap Button (same classes as <Button>), so we never nest a <button> in an <a>.
 * Used for navigation CTAs on the landing (signup, open the app).
 */
export function CtaLink({ to, children, variant = 'primary', size = 'lg', className, icon, 'aria-describedby': describedBy }: {
  to: string; children: ReactNode; variant?: 'primary' | 'secondary'; size?: 'md' | 'lg'; className?: string; icon?: ReactNode; 'aria-describedby'?: string;
}) {
  return (
    <Link
      to={to}
      aria-describedby={describedBy}
      className={clsx(
        'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-semibold tracking-[-0.005em] transition-[transform,box-shadow,background-color] duration-120 ease-out',
        size === 'md' ? 'h-12 rounded-[14px] px-5 text-[15px]' : 'h-14 rounded-[16px] px-7 text-[16px]',
        variant === 'primary'
          ? 'bg-accent text-on-accent shadow-[0_3px_0_0_rgb(var(--accent-edge))] hover:brightness-[1.06] active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(var(--accent-edge))]'
          : 'border-[1.5px] border-ink bg-surface text-ink shadow-[0_3px_0_0_rgb(var(--ink))] hover:bg-raised/60 active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(var(--ink))]',
        className,
      )}
    >
      {children}
      {icon}
    </Link>
  );
}
