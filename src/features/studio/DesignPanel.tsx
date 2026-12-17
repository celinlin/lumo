import { Reorder, useDragControls } from 'motion/react';
import clsx from 'clsx';
import type { CvSectionKey, CvSettings } from '@shared/cv';
import { Segmented } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useT } from '@/i18n';

/** Quiet, print-safe accents. One colour at most on a CV. */
const ACCENTS = ['#9A3A1D', '#1D1A17', '#3F5A3A', '#2E4A6B', '#6B3B5A'];

function SectionItem({ k, hidden, onToggle, onUp, onDown, first, last, readOnly }: { k: CvSectionKey; hidden: boolean; onToggle: () => void; onUp: () => void; onDown: () => void; first: boolean; last: boolean; readOnly?: boolean }) {
  const t = useT();
  const controls = useDragControls();
  return (
    <Reorder.Item value={k} dragListener={false} dragControls={controls} className={clsx('flex items-center gap-2 rounded-xl border border-line/80 bg-surface p-1.5 pl-2', hidden && 'opacity-55')}>
      <button type="button" aria-hidden tabIndex={-1} onPointerDown={(e) => !readOnly && controls.start(e)} className="grid h-9 w-7 cursor-grab touch-none place-items-center text-muted active:cursor-grabbing">
        <svg width="12" height="16" viewBox="0 0 12 16" fill="currentColor"><circle cx="3" cy="3" r="1.4" /><circle cx="9" cy="3" r="1.4" /><circle cx="3" cy="8" r="1.4" /><circle cx="9" cy="8" r="1.4" /><circle cx="3" cy="13" r="1.4" /><circle cx="9" cy="13" r="1.4" /></svg>
      </button>
      <span className="flex-1 text-[14px] font-semibold">{t(`studio.${k}`)}</span>
      <button type="button" disabled={readOnly} onClick={onToggle} className="rounded-[4px] px-2.5 py-1.5 text-[12px] font-semibold text-muted hover:bg-ink/5" aria-pressed={!hidden}>{hidden ? t('studio.show') : t('studio.hide')}</button>
      <button type="button" disabled={first || readOnly} onClick={onUp} aria-label={`${t('studio.moveUp')} ${t(`studio.${k}`)}`} className="grid h-9 w-9 place-items-center rounded-[4px] text-muted hover:bg-ink/5 disabled:opacity-30"><Icon name="chevronDown" size={16} className="rotate-180" /></button>
      <button type="button" disabled={last || readOnly} onClick={onDown} aria-label={`${t('studio.moveDown')} ${t(`studio.${k}`)}`} className="grid h-9 w-9 place-items-center rounded-[4px] text-muted hover:bg-ink/5 disabled:opacity-30"><Icon name="chevronDown" size={16} /></button>
    </Reorder.Item>
  );
}

export function DesignPanel({ value, onChange, readOnly }: { value: CvSettings; onChange: (s: CvSettings) => void; readOnly?: boolean }) {
  const t = useT();
  const set = (p: Partial<CvSettings>) => !readOnly && onChange({ ...value, ...p });
  const move = (i: number, d: number) => {
    const o = [...value.order];
    const j = i + d;
    if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    set({ order: o });
  };
  return (
    <div className="space-y-6 py-4">
      <div>
        <p className="label">{t('studio.template')}</p>
        <div className="grid grid-cols-3 gap-2">
          {(['editorial', 'classic', 'compact'] as const).map((tpl) => (
            <button key={tpl} type="button" disabled={readOnly} aria-pressed={value.template === tpl} onClick={() => set({ template: tpl })} className={clsx('rounded-[12px] border-2 p-2 text-left transition', value.template === tpl ? 'border-accent bg-accent-tint/50' : 'border-line hover:border-ink/30')}>
              <TemplateThumb tpl={tpl} accent={value.accent} />
              <span className="mt-1.5 block text-[13px] font-semibold">{t(`studio.tpl_${tpl}`)}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="label">{t('studio.font')}</p>
        <Segmented label={t('studio.font')} value={value.font} onChange={(font) => set({ font })} options={(['inter', 'manrope', 'serif'] as const).map((f) => ({ value: f, label: t(`studio.font_${f}`) }))} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Range label={t('studio.fontSize')} min={9} max={12} step={0.5} value={value.fontSize} unit="pt" onChange={(fontSize) => set({ fontSize })} disabled={readOnly} />
        <Range label={t('studio.margins')} min={10} max={25} step={1} value={value.margins} unit="mm" onChange={(margins) => set({ margins })} disabled={readOnly} />
      </div>
      <div>
        <p className="label">{t('studio.accent')}</p>
        <div className="flex gap-2" role="radiogroup" aria-label={t('studio.accent')}>
          {ACCENTS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={(value.accent || '').toUpperCase() === c || (c === '#9A3A1D' && (value.accent || '').toUpperCase() === '#6055F5')} aria-label={c} disabled={readOnly} onClick={() => set({ accent: c })} className={clsx('h-9 w-9 rounded-full ring-offset-2 ring-offset-bg transition', (value.accent || '').toUpperCase() === c || (c === '#9A3A1D' && (value.accent || '').toUpperCase() === '#6055F5') ? 'ring-2 ring-ink' : 'hover:scale-105')} style={{ background: c }} />
          ))}
        </div>
      </div>
      <div>
        <p className="label">{t('studio.language')}</p>
        <Segmented label={t('studio.language')} value={value.lang} onChange={(lang) => set({ lang })} options={[{ value: 'fr', label: 'FR' }, { value: 'en', label: 'EN' }]} size="sm" />
      </div>
      <div>
        <p className="label">{t('studio.sections')}</p>
        <p className="mb-2 text-[13px] text-muted">{t('studio.sectionsHint')}</p>
        <Reorder.Group axis="y" values={value.order} onReorder={(order) => set({ order })} className="space-y-1.5">
          {value.order.map((k, i) => (
            <SectionItem
              key={k}
              k={k}
              readOnly={readOnly}
              hidden={value.hiddenSections.includes(k)}
              first={i === 0}
              last={i === value.order.length - 1}
              onUp={() => move(i, -1)}
              onDown={() => move(i, 1)}
              onToggle={() => set({ hiddenSections: value.hiddenSections.includes(k) ? value.hiddenSections.filter((x) => x !== k) : [...value.hiddenSections, k] })}
            />
          ))}
        </Reorder.Group>
      </div>
    </div>
  );
}

function Range({ label, min, max, step, value, unit, onChange, disabled }: { label: string; min: number; max: number; step: number; value: number; unit: string; onChange: (v: number) => void; disabled?: boolean }) {
  return (
    <label className="block">
      <span className="label flex justify-between">{label}<span className="tabular text-muted">{value} {unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[rgb(var(--iris))]" />
    </label>
  );
}

function TemplateThumb({ tpl, accent }: { tpl: CvSettings['template']; accent: string }) {
  const a = !accent || accent.toUpperCase() === '#6055F5' ? '#9A3A1D' : accent;
  const ink = '#1D1A17';
  const line = '#dcd6cf';
  const centered = tpl === 'classic';
  const x = (w: number) => (centered ? 30 - w / 2 : 6);
  return (
    <svg viewBox="0 0 60 78" className="w-full rounded-[4px] bg-white ring-1 ring-black/5" aria-hidden>
      {tpl === 'compact' ? (
        <>
          <rect x="6" y="6" width="22" height="4" rx="1" fill={ink} />
          <rect x="6" y="11.5" width="15" height="1.8" rx=".9" fill={a} />
          <rect x="36" y="7" width="18" height="1.4" rx=".7" fill={line} />
          <rect x="40" y="10" width="14" height="1.4" rx=".7" fill={line} />
          <rect x="6" y="15.5" width="48" height=".7" fill={ink} />
        </>
      ) : (
        <>
          <rect x={x(32)} y="6" width="32" height="5" rx="1" fill={ink} />
          <rect x={x(22)} y="13" width="22" height="2.2" rx="1" fill={tpl === 'editorial' ? a : '#8a837c'} />
          <rect x={x(36)} y="17" width="36" height="1.3" rx=".6" fill={line} />
          {tpl === 'editorial' && <rect x="6" y="21" width="48" height="1.2" fill={a} />}
        </>
      )}
      {[0, 1, 2].map((i) => {
        const top = (tpl === 'compact' ? 20 : 25) + i * (tpl === 'compact' ? 18 : 17);
        return (
          <g key={i} transform={`translate(0 ${top})`}>
            {tpl === 'editorial' && <rect x="6" y=".4" width="4" height="1.1" fill={a} />}
            <rect x={tpl === 'editorial' ? 12 : 6} y="0" width="14" height="2" rx="1" fill={ink} />
            {tpl === 'classic' && <rect x="6" y="3" width="48" height=".5" fill={line} />}
            <rect x="6" y="5.5" width="44" height="1.5" rx=".75" fill={line} />
            <rect x="6" y="9" width="38" height="1.5" rx=".75" fill={line} />
            <rect x="6" y="12.5" width="41" height="1.5" rx=".75" fill={line} />
          </g>
        );
      })}
    </svg>
  );
}
