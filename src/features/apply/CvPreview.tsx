import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import type { CvContent, CvSettings } from '@shared/cv';
import { renderCvHtml, renderLetterHtml } from '@shared/cvHtml';

export const A4_W = 793.7; // 210mm @ 96dpi
export const A4_H = 1122.5; // 297mm @ 96dpi

/**
 * Renders the exact HTML used for PDF export inside a Shadow DOM (style isolation, several previews can coexist),
 * scaled to the container width. Reports the real rendered height so callers can show page overflow.
 */
export function HtmlPage({ html, zoom = 1, onMeasure, className, label }: { html: string; zoom?: number; onMeasure?: (heightPx: number) => void; className?: string; label?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0.5);
  const [h, setH] = useState(A4_H);

  useLayoutEffect(() => {
    if (!host.current) return;
    const root = host.current.shadowRoot || host.current.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>:host{all:initial;display:block}</style>${html}`;
    const art = root.querySelector('article') as HTMLElement | null;
    const height = Math.max(A4_H, art?.scrollHeight || A4_H);
    setH(height);
    onMeasure?.(art?.scrollHeight || A4_H);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);

  useEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver(([e]) => setFit(Math.min(1.4, e.contentRect.width / A4_W)));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  const scale = fit * zoom;
  const pages = Math.max(1, Math.ceil((h - 2) / A4_H));
  return (
    <div ref={wrap} className={clsx('w-full', zoom > 1 && 'overflow-x-auto')} role="img" aria-label={label}>
      <div className="relative mx-auto" style={{ width: A4_W * scale, height: h * scale }}>
        <div className="absolute left-0 top-0 origin-top-left overflow-hidden rounded-[3px] bg-white shadow-[0_30px_80px_-30px_rgba(25,29,36,.35)] ring-1 ring-black/5" style={{ width: A4_W, height: h, transform: `scale(${scale})` }}>
          <div ref={host} />
          {/* page break guides */}
          {Array.from({ length: pages - 1 }).map((_, i) => (
            <div key={i} aria-hidden className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-coral" style={{ top: A4_H * (i + 1) }}>
              <span className="absolute right-2 top-1 rounded bg-coral px-1.5 py-0.5 text-[11px] font-bold text-coral-ink">{i + 2}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CvPreview({ content, settings, highlight, zoom, onMeasure, label }: { content: CvContent; settings: CvSettings; highlight?: Set<string>; zoom?: number; onMeasure?: (h: number) => void; label?: string }) {
  return <HtmlPage html={renderCvHtml(content, settings, { highlight })} zoom={zoom} onMeasure={onMeasure} label={label} />;
}

export function LetterPreview({ text, name, contact }: { text: string; name: string; contact: string }) {
  return <HtmlPage html={renderLetterHtml(text, { name, contact })} />;
}
