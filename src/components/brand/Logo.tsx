import clsx from 'clsx';
import { BRAND } from '../../../shared/brand';
import { LOGO_POINT, LOGO_VIEWBOX, LOGO_WORD } from './logoPaths';

/**
 * The Lumo wordmark, outlined (no font needed). Letters follow the text colour (currentColor), the point stays vermillon
 * unless `mono`. On a vermillon ground use `mono` (the point would vanish). Min width 72px — below, use <LogoPoint/>.
 */
export function Logo({ className, height = 24, mono, title = BRAND.name }: { className?: string; height?: number; mono?: boolean; title?: string }) {
  return (
    <svg viewBox={LOGO_VIEWBOX} height={height} className={clsx('inline-block w-auto shrink-0', className)} role="img" aria-label={title}>
      <path d={LOGO_WORD} fill="currentColor" />
      <path d={LOGO_POINT} fill={mono ? 'currentColor' : '#F34225'} />
    </svg>
  );
}

/** The point alone: favicon-sized signature, selection marker. */
export function LogoPoint({ size = 12, className }: { size?: number; className?: string }) {
  return <span aria-hidden className={clsx('inline-block shrink-0 rounded-full bg-vermillon', className)} style={{ width: size, height: size }} />;
}
