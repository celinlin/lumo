import clsx from 'clsx';
import { Icon } from '@/components/Icon';

/** Deck action button (pass, save, like, undo, info), shared by Discover and the visitor feed. */
export function KeyAction({ label, icon, onClick, tone = 'quiet', disabled, shortcut, text, className }: { label: string; icon: string; onClick: () => void; tone?: 'quiet' | 'pass' | 'save' | 'like'; disabled?: boolean; shortcut?: string; text?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={shortcut ? `${label} (${shortcut})` : label}
      aria-keyshortcuts={shortcut}
      className={clsx(
        'inline-flex shrink-0 select-none items-center justify-center gap-2 font-semibold transition-[transform,box-shadow,background-color,color] duration-120',
        'disabled:cursor-not-allowed disabled:opacity-35 disabled:!translate-y-0 disabled:!shadow-none',
        tone === 'quiet' && 'h-11 w-11 rounded-[4px] text-muted hover:bg-ink/[0.06] hover:text-ink',
        (tone === 'pass' || tone === 'save') && 'h-14 w-14 rounded-[4px] border border-ink bg-surface text-ink hover:bg-raised/60 active:translate-y-[2px] ',
        tone === 'like' && 'h-14 min-w-14 flex-1 rounded-[4px] bg-accent px-4 text-[16px] text-on-accent hover:brightness-[1.06] active:translate-y-[2px] ',
        className,
      )}
    >
      <Icon name={icon} size={tone === 'quiet' ? 19 : 22} strokeWidth={2} />
      {text && <span className="hidden whitespace-nowrap min-[360px]:inline">{text}</span>}
    </button>
  );
}
