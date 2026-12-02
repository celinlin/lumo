import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';

/**
 * « Avant / Avec Lumo » told with pictures, not paragraphs:
 * before = a pile of browser tabs and a to-do list that never ends; with Lumo = three rows and one approval.
 * Purely illustrative (fictional companies, marked « Exemple »).
 */
const TILT = [-3, 2, -1.5, 3, -2.5, 1, -1, 2.5];

export function BeforeAfter() {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const tabs = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => t(`landing.tab${n}`));
  const tasks = [1, 2, 3, 4, 5].map((n) => t(`landing.task${n}`));
  const rows = [
    { c: 'Atelier Nova', r: 'Chef·fe de projet digital', i: 'N' },
    { c: 'Helio', r: 'Data analyst produit', i: 'H' },
    { c: 'Studio Pivot', r: 'Product designer', i: 'P' },
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-6 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-4 lg:gap-8">
      {/* Before */}
      <figure className="flex min-w-0 flex-col">
        <p className="t-label mb-3 flex items-center gap-2"><span aria-hidden className="h-[3px] w-5 bg-ink/40" />{t('landing.before')}</p>
        <div className="relative flex-1 overflow-hidden rounded-[20px] border border-line bg-raised p-4 sm:p-5" aria-hidden>
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((tab, i) => (
              <motion.span
                key={tab}
                initial={reduce ? false : { opacity: 0, y: -8, rotate: 0 }}
                whileInView={reduce ? undefined : { opacity: 1, y: 0, rotate: TILT[i] }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ delay: reduce ? 0 : i * 0.06, type: 'spring', stiffness: 380, damping: 22 }}
                style={reduce ? { rotate: TILT[i] } : undefined}
                className={clsx('inline-flex max-w-full items-center gap-2 rounded-t-[10px] rounded-b-[4px] border border-ink/15 bg-surface px-2.5 py-1.5 text-[12.5px] text-ink/80', i === 6 && 'text-muted line-through')}
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-ink/20" />
                <span className="truncate">{tab}</span>
                <span className="text-ink/35">×</span>
              </motion.span>
            ))}
          </div>
          <div className="mt-5 rotate-[-1.5deg] rounded-[4px] bg-butter px-4 py-3 text-butter-ink sm:ml-auto sm:max-w-[290px]">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.12em]">{t('landing.todo')}</p>
            <ul className="mt-2 space-y-1.5 text-[14px] font-medium">
              {tasks.map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 shrink-0 rounded-[3px] border-[1.5px] border-butter-ink/60" />
                  {x}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <figcaption className="mt-3 max-w-[42ch] text-[15px] leading-snug text-muted">{t('landing.beforeCaption')}</figcaption>
      </figure>

      {/* Hinge */}
      <div className="flex items-center justify-center" aria-hidden>
        <span className="grid h-12 w-12 place-items-center rounded-full border-[1.5px] border-ink bg-bg">
          <Icon name="arrowRight" size={20} className="rotate-90 md:rotate-0" />
        </span>
      </div>

      {/* With Lumo */}
      <figure className="flex min-w-0 flex-col">
        <p className="t-label mb-3 flex items-center gap-2 !text-accent-ink"><span aria-hidden className="h-[3px] w-5 bg-paprika" />{t('landing.after')}</p>
        <div className="relative flex flex-1 flex-col rounded-[20px] border-[1.5px] border-ink bg-surface p-4 sm:p-5" aria-hidden>
          <p className="t-label !text-[10px]">{t('landing.example')}</p>
          <ul className="mt-2">
            {rows.map((r) => (
              <li key={r.c} className="flex min-h-[56px] items-center gap-3 border-b border-line py-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-ink font-display text-[15px] font-bold text-bg">{r.i}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-semibold">{r.r}</span>
                  <span className="block text-[12.5px] text-muted">{r.c}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-[6px] bg-pistachio/45 px-1.5 py-[3px] text-[11.5px] font-medium text-success">
                  <Icon name="check" size={12} strokeWidth={2.6} />{t('landing.afterReady')}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-auto flex items-end justify-between gap-3 pt-5">
            <span className="inline-flex h-12 items-center rounded-[14px] bg-accent px-5 text-[15px] font-semibold text-on-accent shadow-[0_3px_0_0_rgb(var(--accent-edge))]">{t('landing.afterCta')}</span>
            <span className="flex items-end gap-1">
              <span className="mb-6 hidden rounded-[14px] rounded-br-[4px] border border-line bg-bg px-3 py-2 text-[13px] font-medium sm:block">{t('landing.afterSays')}</span>
              <Mascot pose="prepare" size={84} />
            </span>
          </div>
        </div>
        <figcaption className="mt-3 max-w-[42ch] text-[15px] leading-snug text-ink">{t('landing.afterCaption')}</figcaption>
      </figure>
    </div>
  );
}
