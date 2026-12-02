import { useLayoutEffect, useRef } from 'react';
import clsx from 'clsx';
import type { CvContent, CvSettings } from '@shared/cv';
import { renderCvHtml } from '@shared/cvHtml';
import { A4_H, A4_W } from './CvPreview';

/** A tiny, real render of the tailored CV (same HTML as the PDF), like a sheet of paper on the desk. */
export function CvThumb({ content, settings, width = 64, className, label }: { content: CvContent; settings: CvSettings; width?: number; className?: string; label?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const scale = width / A4_W;
  useLayoutEffect(() => {
    if (!host.current) return;
    const root = host.current.shadowRoot || host.current.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>:host{all:initial;display:block}</style>${renderCvHtml(content, settings)}`;
  }, [content, settings]);
  return (
    <div
      role="img"
      aria-label={label}
      className={clsx('relative shrink-0 overflow-hidden rounded-[3px] bg-white shadow-[0_1px_0_rgb(var(--ink)/.08),0_10px_18px_-12px_rgb(var(--ink)/.45)] ring-1 ring-ink/10', className)}
      style={{ width, height: A4_H * scale }}
    >
      <div className="pointer-events-none absolute left-0 top-0 origin-top-left" style={{ width: A4_W, height: A4_H, transform: `scale(${scale})` }} aria-hidden>
        <div ref={host} />
      </div>
    </div>
  );
}
