import { useEffect, useState } from 'react';
import type { Experience, Education, Language, ProfileItem, Skill } from '@shared/types';
import { useT } from '@/i18n';
import { Input, Textarea, TagInput, Toggle, Button, Sheet } from '@/components/ui';
import { Icon } from '@/components/Icon';

const blankExp = (): Experience => ({ id: '', title: '', company: '', location: '', start: '', end: '', current: false, description: '', achievements: [], skills: [] });
const blankEdu = (): Education => ({ id: '', school: '', degree: '', field: '', start: '', end: '', description: '' });

/** Month input value helpers: passport dates are "YYYY" or "YYYY-MM". */
function DateField({ label, value, onChange, disabled }: { label: string; value?: string; onChange: (v: string) => void; disabled?: boolean }) {
  return <Input label={label} type="month" value={value && value.length === 4 ? `${value}-01` : value || ''} onChange={(e) => onChange(e.target.value)} disabled={disabled} />;
}

export function ExperienceFields({ value: e, onChange }: { value: Experience; onChange: (e: Experience) => void }) {
  const t = useT();
  const set = (p: Partial<Experience>) => onChange({ ...e, ...p });
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label={t('profile.jobTitle')} value={e.title} onChange={(x) => set({ title: x.target.value })} />
        <Input label={t('profile.company')} value={e.company} onChange={(x) => set({ company: x.target.value })} />
      </div>
      <Input label={t('profile.location')} value={e.location || ''} onChange={(x) => set({ location: x.target.value })} />
      <div className="grid grid-cols-2 gap-3">
        <DateField label={t('profile.start')} value={e.start} onChange={(start) => set({ start })} />
        <DateField label={t('profile.end')} value={e.current ? '' : e.end} onChange={(end) => set({ end })} disabled={e.current} />
      </div>
      <label className="flex items-center justify-between gap-3 rounded-xl bg-raised px-4 py-3">
        <span className="text-[14px] font-medium">{t('profile.current')}</span>
        <Toggle label={t('profile.current')} checked={!!e.current} onChange={(current) => set({ current, end: current ? '' : e.end })} />
      </label>
      <Textarea
        label={t('profile.achievements')}
        hint={t('profile.achievementsHint')}
        value={e.achievements.join('\n')}
        onChange={(x) => set({ achievements: x.target.value.split('\n').map((s) => s.replace(/^\s*[•\-–]\s*/, '')) })}
        onBlur={() => set({ achievements: e.achievements.map((a) => a.trim()).filter(Boolean) })}
      />
      <TagInput label={t('profile.expSkills')} value={e.skills} onChange={(skills) => set({ skills })} />
    </div>
  );
}

export function EducationFields({ value: e, onChange }: { value: Education; onChange: (e: Education) => void }) {
  const t = useT();
  const set = (p: Partial<Education>) => onChange({ ...e, ...p });
  return (
    <div className="space-y-4">
      <Input label={t('profile.school')} value={e.school} onChange={(x) => set({ school: x.target.value })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label={t('profile.degree')} value={e.degree || ''} onChange={(x) => set({ degree: x.target.value })} />
        <Input label={t('profile.field')} value={e.field || ''} onChange={(x) => set({ field: x.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input label={t('profile.start')} value={e.start || ''} placeholder="2018" onChange={(x) => set({ start: x.target.value })} />
        <Input label={t('profile.end')} value={e.end || ''} placeholder="2020" onChange={(x) => set({ end: x.target.value })} />
      </div>
      <Textarea label={t('profile.description')} value={e.description || ''} onChange={(x) => set({ description: x.target.value })} className="[&_textarea]:min-h-[80px]" />
    </div>
  );
}

export function ItemFields({ value: it, onChange }: { value: ProfileItem; onChange: (e: ProfileItem) => void }) {
  const t = useT();
  const set = (p: Partial<ProfileItem>) => onChange({ ...it, ...p });
  return (
    <div className="space-y-4">
      <div>
        <p className="label">{t('profile.kind')}</p>
        <div className="flex flex-wrap gap-2">
          {(['project', 'certification', 'publication', 'link'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={it.kind === k} className="chip" onClick={() => set({ kind: k })}>{t(`profile.kind.${k}`)}</button>
          ))}
        </div>
      </div>
      <Input label={t('profile.docTitle')} value={it.title} onChange={(x) => set({ title: x.target.value })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label={t('profile.org')} value={it.org || ''} onChange={(x) => set({ org: x.target.value })} />
        <Input label={t('profile.date')} value={it.date || ''} onChange={(x) => set({ date: x.target.value })} />
      </div>
      <Input label={t('profile.url')} type="url" value={it.url || ''} onChange={(x) => set({ url: x.target.value })} />
      <Textarea label={t('profile.description')} value={it.description || ''} onChange={(x) => set({ description: x.target.value })} className="[&_textarea]:min-h-[80px]" />
    </div>
  );
}

/** Generic edit sheet with local draft + save/delete. */
export function EditSheet<T>({ open, title, initial, onClose, onSave, onDelete, render, canSave }: {
  open: boolean; title: string; initial: T | null; onClose: () => void; onSave: (v: T) => Promise<void> | void; onDelete?: () => Promise<void> | void;
  render: (v: T, set: (v: T) => void) => React.ReactNode; canSave?: (v: T) => boolean;
}) {
  const t = useT();
  const [v, setV] = useState<T | null>(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => setV(initial), [initial, open]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex items-center gap-2">
          {onDelete && (
            <Button variant="danger" size="md" icon={<Icon name="trash" size={16} />} onClick={async () => { setBusy(true); await onDelete(); setBusy(false); }}>
              {t('common.delete')}
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button loading={busy} disabled={!v || (canSave ? !canSave(v) : false)} onClick={async () => { if (!v) return; setBusy(true); try { await onSave(v); } finally { setBusy(false); } }}>
            {t('common.save')}
          </Button>
        </div>
      }
    >
      {v && render(v, setV)}
    </Sheet>
  );
}

export { blankExp, blankEdu };

/** Language rows editor (name + level). */
export function LanguagesEditor({ value, onChange }: { value: Language[]; onChange: (v: Language[]) => void }) {
  const t = useT();
  return (
    <div className="space-y-2">
      {value.map((l, i) => (
        <div key={l.id || i} className="flex items-end gap-2">
          <Input className="flex-1" label={i === 0 ? t('profile.languageName') : undefined} aria-label={t('profile.languageName')} value={l.name} onChange={(e) => onChange(value.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} />
          <Input className="w-[42%]" label={i === 0 ? t('profile.level') : undefined} aria-label={t('profile.level')} value={l.level} placeholder="C1" onChange={(e) => onChange(value.map((x, k) => (k === i ? { ...x, level: e.target.value } : x)))} />
          <button aria-label={t('common.remove')} onClick={() => onChange(value.filter((_, k) => k !== i))} className="mb-1 grid h-11 w-11 shrink-0 place-items-center rounded-[4px] text-muted hover:bg-ink/5 hover:text-ink">
            <Icon name="x" size={16} />
          </button>
        </div>
      ))}
      <Button size="sm" variant="ghost" icon={<Icon name="plus" size={16} />} onClick={() => onChange([...value, { id: '', name: '', level: '' }])}>{t('profile.addLanguage')}</Button>
    </div>
  );
}

/** Skills split by category as tag inputs. */
export function SkillsEditor({ value, onChange }: { value: Skill[]; onChange: (v: Skill[]) => void }) {
  const t = useT();
  const cats: Skill['category'][] = ['hard', 'tool', 'soft'];
  return (
    <div className="space-y-4">
      {cats.map((c) => (
        <TagInput
          key={c}
          label={t(`profile.${c}`)}
          value={value.filter((s) => s.category === c).map((s) => s.name)}
          onChange={(names) => onChange([...value.filter((s) => s.category !== c), ...names.map((name) => value.find((s) => s.name === name && s.category === c) || { id: '', name, category: c })])}
        />
      ))}
    </div>
  );
}
