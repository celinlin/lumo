import { useState } from 'react';
import clsx from 'clsx';
import type { CvContent, CvExperience } from '@shared/cv';
import { Input, TagInput, Textarea, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useT } from '@/i18n';

const rid = () => Math.random().toString(36).slice(2, 10);

function Group({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-line/70 py-4 last:border-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between text-left">
        <h3 className="font-display text-[16px] font-medium">{title}</h3>
        <Icon name="chevronDown" size={18} className={clsx('text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="mt-3 space-y-3">{children}</div>}
    </section>
  );
}

function MoveButtons({ onUp, onDown, first, last }: { onUp: () => void; onDown: () => void; first: boolean; last: boolean }) {
  const t = useT();
  return (
    <span className="flex">
      <button type="button" disabled={first} onClick={onUp} aria-label={t('studio.moveUp')} className="grid h-9 w-9 place-items-center rounded-[4px] text-muted hover:bg-ink/5 disabled:opacity-30"><Icon name="chevronDown" size={16} className="rotate-180" /></button>
      <button type="button" disabled={last} onClick={onDown} aria-label={t('studio.moveDown')} className="grid h-9 w-9 place-items-center rounded-[4px] text-muted hover:bg-ink/5 disabled:opacity-30"><Icon name="chevronDown" size={16} /></button>
    </span>
  );
}

function move<T>(arr: T[], i: number, d: number) {
  const x = [...arr];
  const j = i + d;
  if (j < 0 || j >= x.length) return x;
  [x[i], x[j]] = [x[j], x[i]];
  return x;
}

export function ContentEditor({ value, onChange, readOnly, tailored }: { value: CvContent; onChange: (c: CvContent) => void; readOnly?: boolean; tailored?: boolean }) {
  const t = useT();
  const set = (patch: Partial<CvContent>) => onChange({ ...value, ...patch });
  const setExp = (i: number, patch: Partial<CvExperience>) => set({ experiences: value.experiences.map((e, k) => (k === i ? { ...e, ...patch } : e)) });
  return (
    <fieldset disabled={readOnly} className="min-w-0">
      <Group title={t('studio.header')}>
        <Input label={t('studio.name')} value={value.header.name} onChange={(e) => set({ header: { ...value.header, name: e.target.value } })} />
        <Input label={t('studio.headline')} value={value.header.headline} onChange={(e) => set({ header: { ...value.header, headline: e.target.value } })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={t('studio.email')} type="email" value={value.header.email} onChange={(e) => set({ header: { ...value.header, email: e.target.value } })} />
          <Input label={t('studio.phone')} value={value.header.phone} onChange={(e) => set({ header: { ...value.header, phone: e.target.value } })} />
        </div>
        <Input label={t('studio.city')} value={value.header.city} onChange={(e) => set({ header: { ...value.header, city: e.target.value } })} />
      </Group>
      <Group title={t('studio.summary')}>
        <Textarea aria-label={t('studio.summary')} value={value.summary} onChange={(e) => set({ summary: e.target.value })} />
      </Group>
      <Group title={t('studio.experience')}>
        {value.experiences.map((e, i) => (
          <div key={e.id} className={clsx('rounded-[12px] border border-line/80 p-3.5', e.hidden && 'opacity-60')}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-[14px] font-semibold">{e.title || '—'} <span className="font-normal text-muted">· {e.company}</span></p>
              <MoveButtons first={i === 0} last={i === value.experiences.length - 1} onUp={() => set({ experiences: move(value.experiences, i, -1) })} onDown={() => set({ experiences: move(value.experiences, i, 1) })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label={t('studio.role')} value={e.title} onChange={(ev) => setExp(i, { title: ev.target.value })} />
              <Input label={t('studio.company')} value={e.company} onChange={(ev) => setExp(i, { company: ev.target.value })} />
              <Input label={t('studio.start')} value={e.start || ''} onChange={(ev) => setExp(i, { start: ev.target.value })} />
              <Input label={t('studio.end')} value={e.end || ''} disabled={e.current} onChange={(ev) => setExp(i, { end: ev.target.value })} />
            </div>
            <Textarea className="mt-3" label={t('studio.bullets')} value={e.bullets.join('\n')} onChange={(ev) => setExp(i, { bullets: ev.target.value.split('\n') })} onBlur={() => setExp(i, { bullets: e.bullets.map((b) => b.trim()).filter(Boolean) })} />
            <div className="mt-3 flex items-center justify-between">
              <label className="flex items-center gap-2 text-[13px] text-muted">
                <Toggle checked={!e.hidden} onChange={(v) => setExp(i, { hidden: !v })} label={t('studio.hideInVersion')} />
                {e.hidden ? t('studio.hideInVersion') : t('studio.showInVersion')}
              </label>
              {!tailored && (
                <button type="button" className="text-[13px] font-semibold text-accent-ink hover:underline" onClick={() => set({ experiences: value.experiences.filter((_, k) => k !== i) })}>{t('common.remove')}</button>
              )}
            </div>
          </div>
        ))}
        {!tailored && (
          <button type="button" className="chip" onClick={() => set({ experiences: [...value.experiences, { id: `x_${rid()}`, title: '', company: '', bullets: [] }] })}><Icon name="plus" size={14} />{t('studio.addExperience')}</button>
        )}
      </Group>
      <Group title={t('studio.education')} defaultOpen={false}>
        {value.education.map((e, i) => (
          <div key={e.id} className="rounded-[12px] border border-line/80 p-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label={t('studio.school')} value={e.school} onChange={(ev) => set({ education: value.education.map((x, k) => (k === i ? { ...x, school: ev.target.value } : x)) })} />
              <Input label={t('studio.degree')} value={e.degree || ''} onChange={(ev) => set({ education: value.education.map((x, k) => (k === i ? { ...x, degree: ev.target.value } : x)) })} />
              <Input label={t('studio.field')} value={e.field || ''} onChange={(ev) => set({ education: value.education.map((x, k) => (k === i ? { ...x, field: ev.target.value } : x)) })} />
              <div className="grid grid-cols-2 gap-2">
                <Input label={t('studio.start')} value={e.start || ''} onChange={(ev) => set({ education: value.education.map((x, k) => (k === i ? { ...x, start: ev.target.value } : x)) })} />
                <Input label={t('studio.end')} value={e.end || ''} onChange={(ev) => set({ education: value.education.map((x, k) => (k === i ? { ...x, end: ev.target.value } : x)) })} />
              </div>
            </div>
            {!tailored && <button type="button" className="mt-2 text-[13px] font-semibold text-accent-ink hover:underline" onClick={() => set({ education: value.education.filter((_, k) => k !== i) })}>{t('common.remove')}</button>}
          </div>
        ))}
        {!tailored && <button type="button" className="chip" onClick={() => set({ education: [...value.education, { id: `e_${rid()}`, school: '' }] })}><Icon name="plus" size={14} />{t('studio.addEducation')}</button>}
      </Group>
      <Group title={t('studio.skills')} defaultOpen={false}>
        <TagInput label={t('studio.skills')} value={value.skills} onChange={(skills) => set({ skills })} />
      </Group>
      <Group title={t('studio.languages')} defaultOpen={false}>
        {value.languages.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <Input label={t('studio.langName')} value={l.name} onChange={(ev) => set({ languages: value.languages.map((x, k) => (k === i ? { ...x, name: ev.target.value } : x)) })} />
            <Input label={t('studio.langLevel')} value={l.level} onChange={(ev) => set({ languages: value.languages.map((x, k) => (k === i ? { ...x, level: ev.target.value } : x)) })} />
            <button type="button" aria-label={t('common.remove')} onClick={() => set({ languages: value.languages.filter((_, k) => k !== i) })} className="mb-1 grid h-10 w-10 place-items-center rounded-[4px] text-muted hover:bg-ink/5"><Icon name="x" size={16} /></button>
          </div>
        ))}
        <button type="button" className="chip" onClick={() => set({ languages: [...value.languages, { name: '', level: '' }] })}><Icon name="plus" size={14} />{t('studio.addLanguage')}</button>
      </Group>
    </fieldset>
  );
}
