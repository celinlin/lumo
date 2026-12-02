import { useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import type { Preferences, WritingPrefs, WritingStyle } from '@shared/types';
import { useT } from '@/i18n';
import { TagInput, Segmented, Input, Textarea, Button, useToast, Badge } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { api } from '@/lib/api';

/* ───────── Small building blocks ───────── */

export function FieldRow({ label, hint, children, aside }: { label: string; hint?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="py-4">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <p className="text-[14px] font-semibold">{label}</p>
          {hint && <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{hint}</p>}
        </div>
        {aside}
      </div>
      <div className="[&_.label]:sr-only">{children}</div>
    </div>
  );
}

export function ChipGroup<T extends string>({ options, value, onChange, label, multi = true }: { options: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void; label: string; multi?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            className="chip min-h-[40px]"
            onClick={() => onChange(multi ? (on ? value.filter((v) => v !== o.value) : [...value, o.value]) : [o.value])}
          >
            {on && <Icon name="check" size={14} strokeWidth={2.4} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** "Required / Preference" switch for a criterion. */
export function MandatoryPill({ k, prefs, onChange }: { k: string; prefs: Preferences; onChange: (p: Partial<Preferences>) => void }) {
  const t = useT();
  const on = prefs.mandatory.includes(k);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange({ mandatory: on ? prefs.mandatory.filter((m) => m !== k) : [...prefs.mandatory, k] })}
      className={clsx('shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors', on ? 'bg-accent text-on-accent' : 'bg-raised text-muted hover:text-ink')}
    >
      {on ? t('settings.pref.mandatory') : t('settings.pref.flexible')}
    </button>
  );
}

/* ───────── Job preferences ───────── */

const CONTRACTS = ['permanent', 'fixed_term', 'internship', 'apprenticeship', 'vie', 'graduate', 'freelance'] as const;
const SIZES = ['startup', 'scaleup', 'sme', 'large', 'public', 'nonprofit'];
const ENVS = ['international', 'mission', 'learning', 'flex', 'fast', 'stable'];
const SENIORITY = ['', 'student', 'junior', 'mid', 'senior', 'lead'];

/** part: 'essentials' (onboarding first screen), 'more' (folded advanced), or 'all' (settings). */
export function PreferencesForm({ value: p, onChange, compact, part = 'all' }: { value: Preferences; onChange: (patch: Partial<Preferences>) => void; compact?: boolean; part?: 'all' | 'essentials' | 'more' }) {
  const t = useT();
  const ess = part !== 'more';
  const more = part !== 'essentials';
  return (
    <div className="divide-y divide-ink/10">
      {part === 'all' && <p className="pb-3 text-[13px] leading-snug text-muted">{t('settings.pref.mandatoryHint')}</p>}
      {ess && <>
      <FieldRow label={t('settings.pref.roles')} aside={<MandatoryPill k="roles" prefs={p} onChange={onChange} />}>
        <TagInput label={t('settings.pref.roles')} value={p.roles} onChange={(roles) => onChange({ roles })} placeholder={t('settings.pref.rolesPh')} />
      </FieldRow>
      <FieldRow label={t('settings.pref.contracts')} aside={<MandatoryPill k="contracts" prefs={p} onChange={onChange} />}>
        <ChipGroup label={t('settings.pref.contracts')} value={p.contracts} onChange={(contracts) => onChange({ contracts })} options={CONTRACTS.map((c) => ({ value: c, label: t(`settings.contract.${c}`) }))} />
      </FieldRow>
      <FieldRow label={t('settings.pref.locations')} aside={<MandatoryPill k="locations" prefs={p} onChange={onChange} />}>
        <TagInput label={t('settings.pref.locations')} value={p.locations} onChange={(locations) => onChange({ locations })} placeholder={t('settings.pref.locationsPh')} suggestions={['Paris', 'Lyon', 'Lille', 'Bordeaux', 'Nantes', 'Marseille', 'Toulouse', 'Remote']} />
      </FieldRow>
      <FieldRow label={t('settings.pref.remote')} aside={<MandatoryPill k="remote" prefs={p} onChange={onChange} />}>
        <div className="overflow-x-auto scrollbar-none">
          <Segmented label={t('settings.pref.remote')} value={p.remote} onChange={(remote) => onChange({ remote })} options={(['any', 'onsite', 'hybrid', 'remote'] as const).map((r) => ({ value: r, label: t(`settings.remote.${r}`) }))} size="sm" />
        </div>
      </FieldRow>
      </>}
      {more && <>
      <FieldRow label={t('settings.pref.salary')} hint={t('settings.pref.salaryHint')} aside={<MandatoryPill k="salaryMin" prefs={p} onChange={onChange} />}>
        <div className="flex items-center gap-2">
          <input
            aria-label={t('settings.pref.salary')}
            inputMode="numeric"
            className="field max-w-[200px] tabular"
            value={p.salaryMin ?? ''}
            placeholder="45000"
            onChange={(e) => {
              const n = Number(e.target.value.replace(/\D/g, ''));
              onChange({ salaryMin: e.target.value.trim() === '' ? null : n });
            }}
          />
          <span className="text-[14px] font-semibold text-muted">{p.salaryCurrency || 'EUR'}</span>
        </div>
      </FieldRow>
      <FieldRow label={t('settings.pref.languages')} aside={<MandatoryPill k="languages" prefs={p} onChange={onChange} />}>
        <TagInput label={t('settings.pref.languages')} value={p.languages} onChange={(languages) => onChange({ languages })} suggestions={['Français', 'Anglais', 'Espagnol', 'Allemand']} />
      </FieldRow>
      <FieldRow label={t('settings.pref.seniority')}>
        <ChipGroup multi={false} label={t('settings.pref.seniority')} value={[p.seniority]} onChange={([seniority]) => onChange({ seniority })} options={SENIORITY.map((s) => ({ value: s, label: t(`settings.sen.${s}`) }))} />
      </FieldRow>
      <FieldRow label={t('settings.pref.sectors')}>
        <TagInput label={t('settings.pref.sectors')} value={p.sectors} onChange={(sectors) => onChange({ sectors })} suggestions={['Fintech', 'Santé', 'Mobilité', 'Énergie', 'Retail', 'Luxe', 'Conseil', 'Tech', 'Secteur public', 'Industrie']} />
      </FieldRow>
      {!compact && part === 'all' && (
        <>
          <FieldRow label={t('settings.pref.mobility')}>
            <Input aria-label={t('settings.pref.mobility')} value={p.mobility} onChange={(e) => onChange({ mobility: e.target.value })} placeholder={t('settings.pref.mobilityPh')} />
          </FieldRow>
          <FieldRow label={t('settings.pref.availability')}>
            <Input aria-label={t('settings.pref.availability')} value={p.availabilityDate} onChange={(e) => onChange({ availabilityDate: e.target.value })} placeholder={t('settings.pref.availabilityPh')} />
          </FieldRow>
        </>
      )}
      <FieldRow label={t('settings.pref.excluded')} aside={<Badge tone="ink">{t('settings.pref.mandatory')}</Badge>}>
        <TagInput label={t('settings.pref.excluded')} value={p.excludedCompanies} onChange={(excludedCompanies) => onChange({ excludedCompanies })} />
      </FieldRow>
      {!compact && (
        <>
          <FieldRow label={t('settings.pref.preferred')}>
            <TagInput label={t('settings.pref.preferred')} value={p.preferredCompanies} onChange={(preferredCompanies) => onChange({ preferredCompanies })} />
          </FieldRow>
          <FieldRow label={t('settings.pref.sizes')}>
            <ChipGroup label={t('settings.pref.sizes')} value={p.companySizes} onChange={(companySizes) => onChange({ companySizes })} options={SIZES.map((s) => ({ value: s, label: t(`settings.size.${s}`) }))} />
          </FieldRow>
          <FieldRow label={t('settings.pref.environments')}>
            <ChipGroup label={t('settings.pref.environments')} value={p.environments} onChange={(environments) => onChange({ environments })} options={ENVS.map((s) => ({ value: s, label: t(`settings.env.${s}`) }))} />
          </FieldRow>
          <FieldRow label={t('settings.pref.growth')}>
            <TagInput label={t('settings.pref.growth')} value={p.growthSkills} onChange={(growthSkills) => onChange({ growthSkills })} />
          </FieldRow>
        </>
      )}
      </>}
    </div>
  );
}

/* ───────── Writing style ───────── */

export const STYLES: WritingStyle[] = ['corporate', 'premium', 'entrepreneurial', 'technical', 'creative', 'academic'];
export function StyleCards({ value, onChange }: { value: WritingStyle; onChange: (s: WritingStyle) => void }) {
  const t = useT();
  return (
    <div role="radiogroup" aria-label={t('onboarding.styleTitle')} className="border-t border-ink/15">
      {STYLES.map((s) => {
        const on = value === s;
        return (
          <button
            key={s}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(s)}
            className={clsx('relative flex w-full items-start gap-4 border-b border-ink/10 px-2 py-4 text-left transition-colors', on ? 'bg-accent-tint' : 'hover:bg-ink/[0.04]')}
          >
            <span className={clsx('mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2', on ? 'border-accent bg-accent text-on-accent' : 'border-ink/25')}>
              {on && <Icon name="check" size={13} strokeWidth={2.8} />}
            </span>
            <span className="min-w-0">
              <span className="block font-display text-[17px] font-bold leading-tight">{t(`settings.style.${s}`)}</span>
              <span className="mt-1 block font-serif text-[16px] italic leading-snug text-ink/75">{t(`settings.style.${s}.s`)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function SamplesEditor({ samples, onSaved }: { samples: string[]; onSaved: (w: WritingPrefs) => void }) {
  const t = useT();
  const toast = useToast();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const add = async (body: any, isForm = false) => {
    setBusy(true);
    try {
      const w = isForm ? await api.upload<WritingPrefs>('/api/writing/samples', body) : await api.post<WritingPrefs>('/api/writing/samples', body);
      onSaved(w);
      setDraft('');
      toast.push({ title: t('settings.sampleAdded'), tone: 'success' });
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <p className="text-[14px] font-semibold">{t('settings.samples')}</p>
      <p className="mb-3 mt-0.5 text-[12.5px] text-muted">{t('settings.samplesHint')}</p>
      {samples.length > 0 && (
        <ul className="mb-3 space-y-2">
          {samples.map((s, i) => (
            <li key={i} className="flex items-start gap-3 rounded-[14px] bg-raised p-3">
              <Icon name="file" size={18} className="mt-0.5 shrink-0 text-muted" />
              <p className="line-clamp-2 flex-1 text-[13px] text-ink/80">{s}</p>
              <button
                aria-label={t('common.remove')}
                onClick={async () => onSaved(await api.del<WritingPrefs>(`/api/writing/samples/${i}`))}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink"
              >
                <Icon name="x" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Textarea aria-label={t('settings.samples')} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('settings.samplePh')} className="[&_textarea]:min-h-[96px]" />
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={draft.trim().length < 40} loading={busy} onClick={() => add({ text: draft })}>{t('settings.addSample')}</Button>
        <Button size="sm" variant="ghost" icon={<Icon name="upload" size={16} />} onClick={() => file.current?.click()}>{t('settings.uploadSample')}</Button>
        <input
          ref={file}
          type="file"
          accept=".pdf,.docx,.txt"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const fd = new FormData();
            fd.append('file', f);
            add(fd, true);
            e.target.value = '';
          }}
        />
      </div>
    </div>
  );
}

/* ───────── Application preferences ───────── */

export function AppPrefsForm({ value: w, onChange, part = 'all' }: { value: WritingPrefs; onChange: (patch: Partial<WritingPrefs>) => void; part?: 'all' | 'essentials' | 'more' }) {
  const t = useT();
  const ess = part !== 'more';
  const more = part !== 'essentials';
  return (
    <div className="divide-y divide-ink/10">
      {ess && <>
      <FieldRow label={t('settings.app.cvLength')}>
        <Segmented label={t('settings.app.cvLength')} size="sm" value={String(w.cvLength) as '1' | '2'} onChange={(v) => onChange({ cvLength: Number(v) as 1 | 2 })} options={[{ value: '1', label: t('settings.app.onePage') }, { value: '2', label: t('settings.app.twoPages') }]} />
      </FieldRow>
      <FieldRow label={t('settings.app.letter')}>
        <Segmented label={t('settings.app.letter')} size="sm" value={w.coverLetter} onChange={(coverLetter) => onChange({ coverLetter })} options={(['when_required', 'always', 'never'] as const).map((l) => ({ value: l, label: t(`settings.letter.${l}`) }))} />
      </FieldRow>
      <FieldRow label={t('settings.app.salaryRule')}>
        <ChipGroup multi={false} label={t('settings.app.salaryRule')} value={[w.salaryRule]} onChange={([salaryRule]) => onChange({ salaryRule })} options={(['never', 'if_required', 'always'] as const).map((l) => ({ value: l, label: t(`settings.salary.${l}`) }))} />
      </FieldRow>
      </>}
      {more && <>
      <FieldRow label={t('settings.app.template')}>
        <div className="grid grid-cols-3 gap-2">
          {(['editorial', 'classic', 'compact'] as const).map((tpl) => (
            <button key={tpl} type="button" aria-pressed={w.cvTemplate === tpl} onClick={() => onChange({ cvTemplate: tpl })} className={clsx('rounded-xl border-2 p-2 text-left transition', w.cvTemplate === tpl ? 'border-accent' : 'border-line/70 hover:border-ink/25')}>
              <TemplateThumb kind={tpl} />
              <p className="mt-1.5 text-[12.5px] font-semibold">{t(`settings.tpl.${tpl}`)}</p>
            </button>
          ))}
        </div>
      </FieldRow>
      <FieldRow label={t('settings.app.language')}>
        <Segmented label={t('settings.app.language')} size="sm" value={w.appLanguage} onChange={(appLanguage) => onChange({ appLanguage })} options={(['auto', 'fr', 'en'] as const).map((l) => ({ value: l, label: t(`settings.lang.${l}`) }))} />
      </FieldRow>
      <FieldRow label={t('settings.app.personalization')} hint={t(`settings.pers.${w.personalization}.d`)}>
        <Segmented label={t('settings.app.personalization')} size="sm" value={w.personalization} onChange={(personalization) => onChange({ personalization })} options={(['light', 'balanced', 'deep'] as const).map((l) => ({ value: l, label: t(`settings.pers.${l}`) }))} />
      </FieldRow>
      <FieldRow label={t('settings.app.vocab')}>
        <Segmented label={t('settings.app.vocab')} size="sm" value={w.vocabAdaptation} onChange={(vocabAdaptation) => onChange({ vocabAdaptation })} options={(['low', 'medium', 'high'] as const).map((l) => ({ value: l, label: t(`settings.vocab.${l}`) }))} />
      </FieldRow>
      <FieldRow label={t('settings.app.neverShare')}>
        <TagInput label={t('settings.app.neverShare')} value={w.neverShare} onChange={(neverShare) => onChange({ neverShare })} placeholder={t('settings.app.neverSharePh')} />
      </FieldRow>
      <FieldRow label={t('settings.app.allowedDocs')}>
        <ChipGroup label={t('settings.app.allowedDocs')} value={w.allowedDocs} onChange={(allowedDocs) => onChange({ allowedDocs })} options={['cv', 'cover_letter', 'portfolio', 'diploma', 'certification'].map((d) => ({ value: d, label: t(`settings.doc.${d}`) }))} />
      </FieldRow>
      </>}
    </div>
  );
}

function TemplateThumb({ kind }: { kind: 'editorial' | 'classic' | 'compact' }) {
  const accent = kind === 'editorial' ? '#D33A0F' : '#4A1A0E';
  const gap = kind === 'compact' ? 3 : 5;
  return (
    <svg viewBox="0 0 60 78" className="w-full rounded-md bg-white ring-1 ring-line" aria-hidden>
      <rect x="7" y="7" width="28" height="5" rx="1.5" fill="#4A1A0E" />
      <rect x="7" y="15" width="20" height="2.5" rx="1" fill={accent} />
      <rect x="7" y="21" width="46" height={kind === 'editorial' ? 1.2 : 0.6} fill={accent} />
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} transform={`translate(0 ${27 + i * (gap + 7)})`}>
          <rect x="7" y="0" width="16" height="2" rx="1" fill={accent} opacity=".9" />
          <rect x="7" y="3.5" width="44" height="1.5" rx=".75" fill="#15181d" opacity=".25" />
          <rect x="7" y="6.5" width="36" height="1.5" rx=".75" fill="#15181d" opacity=".18" />
        </g>
      ))}
    </svg>
  );
}
