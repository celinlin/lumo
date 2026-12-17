import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';

/**
 * A link that looks like the kit's Button (same classes as <Button>), so we never nest a <button> in an <a>.
 * Used for navigation CTAs on the landing (signup, open the app). `onDark` for the noir hero: the hover inverts to
 * blanc cassé instead of noir.
 */
export function CtaLink({ to, children, variant = 'primary', size = 'lg', className, icon, onDark }: {
  to: string; children: ReactNode; variant?: 'primary' | 'secondary'; size?: 'md' | 'lg'; className?: string; icon?: ReactNode; onDark?: boolean;
}) {
  return (
    <Link
      to={to}
      className={clsx(
        'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[4px] font-medium leading-none transition-[transform,background-color,color] duration-120 ease-out active:translate-y-px',
        size === 'md' ? 'h-12 px-5 text-[16px]' : 'h-14 px-7 text-[16px]',
        variant === 'primary'
          ? clsx('bg-accent text-on-accent', onDark ? 'hover:bg-blanc-casse hover:text-noir' : 'hover:bg-ink hover:text-bg')
          : 'border border-ink bg-transparent text-ink hover:bg-ink hover:text-bg',
        className,
      )}
    >
      {children}
      {icon}
    </Link>
  );
}
