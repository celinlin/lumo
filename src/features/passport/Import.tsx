import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import type { Passport, Experience, Education, Skill, Language, ProfileItem, Profile } from '@shared/types';
import { useT } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { Button, Input, Textarea, Badge, Sheet, useToast, EngineTag } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { AgentMark } from '@/components/Agent';
import { haptic } from '@/lib/haptics';
import { ExperienceFields, EducationFields, SkillsEditor, LanguagesEditor } from './Editors';

export interface CvDraft {
  profile: Partial<Profile>;
  experiences: Experience[];
  education: Education[];
  skills: Skill[];
  languages: Language[];
  items: ProfileItem[];
  engine: 'ai' | 'local-engine';
  warnings: string[];
}

function errText(t: (k: string) => string, e: unknown) {
  const code = e instanceof ApiError ? e.code : '';
  if (code === 'no_text') return t('onboarding.readErrorScanned');
  if (code === 'unsupported_file') return t('onboarding.unsupported');
  if (code === 'unzip_first') return t('onboarding.unzip');
  return t('onboarding.readError');
}

/* ───────── Reading animation ───────── */
export function Reading() {
  const t = useT();
  const [i, setI] = useState(0);
  const reduce = useReducedMotion();
  const lines = [t('onboarding.reading'), t('onboarding.reading2'), t('onboarding.reading3')];
  useEffect(() => {
    const id = setInterval(() => setI((x) => (x + 1) % lines.length), 1300);
    return () => clearInterval(id);
  }, [lines.length]);
  return (
    <div className="flex flex-col items-center py-10 text-center" role="status" aria-live="polite">
      <div className="relative mb-6 h-40 w-32">
        <div className="absolute inset-0 rounded-2xl bg-surface shadow-card ring-1 ring-line">
          {[18, 34, 46, 62, 74, 90, 102, 118].map((y, k) => (
            <div key={y} className="absolute left-4 h-2 rounded-full bg-ink/10" style={{ top: y, width: k % 3 === 0 ? 56 : 84 }} />
          ))}
        </div>
        {!reduce && (
          <motion.div className="absolute inset-x-2 h-8 rounded-lg bg-lime/60 mix-blend-multiply" initial={{ top: 8 }} animate={{ top: [8, 120, 8] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }} />
        )}
        <AgentMark state="preparing" size={40} className="absolute -bottom-4 -right-4" label="" />
      </div>
      <AnimatePresence mode="wait">
        <motion.p key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="font-display text-lg font-bold">
          {lines[i]}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

/* ───────── Import panel ───────── */
export function ImportPanel({ onDraft, onManual }: { onDraft: (d: CvDraft) => void; onManual?: () => void }) {
  const t = useT();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<null | 'linkedin' | 'paste' | 'portfolio'>(null);
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const liFiles = useRef<HTMLInputElement>(null);

  const run = async (fn: () => Promise<{ draft: CvDraft }>) => {
    setBusy(true);
    setError(null);
    const started = Date.now();
    try {
      const r = await fn();
      await new Promise((res) => setTimeout(res, Math.max(0, 1400 - (Date.now() - started))));
      haptic(12);
      setMode(null);
      onDraft(r.draft);
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setBusy(false);
    }
  };
  const uploadCv = (f: File) => {
    const fd = new FormData();
    fd.append('file', f);
    run(() => api.upload('/api/import/cv', fd));
  };

  if (busy) return <Reading />;

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f) uploadCv(f); }}
        className={clsx('relative flex flex-col items-center rounded-xl3 border-2 border-dashed px-6 py-10 text-center transition-colors', drag ? 'border-iris bg-lavender' : 'border-ink/15 bg-surface')}
      >
        <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-lime text-lime-ink">
          <Icon name="upload" size={26} strokeWidth={2} />
        </div>
        <p className="font-display text-xl font-bold">{drag ? t('onboarding.dropActive') : t('onboarding.dropTitle')}</p>
        <p className="mt-1 text-[14px] text-muted">{t('onboarding.dropBody')}</p>
        <Button className="mt-5" variant="ink" onClick={() => file.current?.click()}>{t('onboarding.browse')}</Button>
        <input ref={file} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" aria-label={t('onboarding.dropTitle')} onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadCv(f); e.target.value = ''; }} />
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-coral/20 px-4 py-3 text-[14px] font-medium text-coral-ink">{error}</p>}

      <p className="eyebrow mb-3 mt-7">{t('onboarding.otherWays')}</p>
      <div className="grid grid-cols-2 gap-2.5">
        {([
          ['linkedin', 'link', t('onboarding.linkedin')],
          ['paste', 'file', t('onboarding.paste')],
          ['portfolio', 'globe', t('onboarding.portfolio')],
          ['manual', 'edit', t('onboarding.manual')],
        ] as const).map(([k, icon, label]) => (
          <button key={k} onClick={() => (k === 'manual' ? onManual?.() : setMode(k))} className="flex min-h-[64px] items-center gap-3 rounded-xl2 bg-surface p-3.5 text-left ring-1 ring-line/70 transition hover:ring-ink/25 active:scale-[0.98]">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-raised"><Icon name={icon} size={18} /></span>
            <span className="text-[14px] font-semibold leading-tight">{label}</span>
          </button>
        ))}
      </div>

      <Sheet open={mode === 'linkedin'} onClose={() => setMode(null)} title={t('onboarding.linkedin')}>
        <p className="text-[14px] text-muted">{t('onboarding.linkedinBody')}</p>
        <p className="mt-3 rounded-xl bg-lavender p-3.5 text-[13px] leading-relaxed text-ink">{t('onboarding.linkedinHow')}</p>
        <Button className="mt-4" variant="secondary" icon={<Icon name="upload" size={16} />} onClick={() => liFiles.current?.click()}>{t('onboarding.linkedinFiles')}</Button>
        <input
          ref={liFiles}
          type="file"
          multiple
          accept=".csv,text/csv"
          className="sr-only"
          aria-label={t('onboarding.linkedinFiles')}
          onChange={(e) => {
            const fs = [...(e.target.files || [])];
            if (!fs.length) return;
            const fd = new FormData();
            fs.forEach((f) => fd.append('files', f));
            run(() => api.upload('/api/import/linkedin', fd));
            e.target.value = '';
          }}
        />
        <Textarea className="mt-5" label={t('onboarding.linkedinPaste')} value={text} onChange={(e) => setText(e.target.value)} />
        <Button className="mt-3" disabled={text.trim().length < 60} onClick={() => run(() => api.post('/api/import/linkedin', { text }))}>{t('onboarding.analyse')}</Button>
        {error && <p role="alert" className="mt-3 text-[13px] font-medium text-coral-ink">{error}</p>}
      </Sheet>

      <Sheet open={mode === 'paste'} onClose={() => setMode(null)} title={t('onboarding.paste')}>
        <Textarea label={t('onboarding.pasteBody')} value={text} onChange={(e) => setText(e.target.value)} className="[&_textarea]:min-h-[260px]" />
        <Button className="mt-3" disabled={text.trim().length < 60} onClick={() => run(() => api.post('/api/import/text', { text }))}>{t('onboarding.analyse')}</Button>
      </Sheet>

      <Sheet open={mode === 'portfolio'} onClose={() => setMode(null)} title={t('onboarding.portfolio')}>
        <p className="mb-3 text-[14px] text-muted">{t('onboarding.portfolioBody')}</p>
        <Input label="URL" type="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        <Button
          className="mt-3"
          disabled={!/^https?:\/\/.+\..+/.test(url)}
          onClick={async () => {
            try {
              const r = await api.post<{ title: string }>('/api/import/portfolio', { url });
              toast.push({ title: t('onboarding.portfolioAdded', { title: r.title }), tone: 'success' });
              setMode(null);
              setUrl('');
            } catch {
              toast.push({ title: t('common.error'), tone: 'error' });
            }
          }}
        >
          {t('common.add')}
        </Button>
      </Sheet>
    </div>
  );
}

/* ───────── Merge helper ───────── */
const k = (s?: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

export function mergeDraft(p: Passport | null, d: CvDraft, mode: 'merge' | 'replace'): Partial<Passport> {
  if (!p || mode === 'replace') {
    return {
      profile: { ...(p?.profile || {}), ...Object.fromEntries(Object.entries(d.profile).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length))) } as Profile,
      experiences: d.experiences, education: d.education, skills: d.skills, languages: d.languages, items: [...(p?.items || []).filter((i) => i.kind === 'link'), ...d.items],
    };
  }
  const prof: any = { ...p.profile };
  for (const [key, v] of Object.entries(d.profile)) {
    if (key === 'links') prof.links = [...p.profile.links, ...((v as any[]) || []).filter((l) => !p.profile.links.some((x) => x.url === l.url))];
    else if (!prof[key] && v) prof[key] = v;
  }
  return {
    profile: prof,
    experiences: [...p.experiences, ...d.experiences.filter((e) => !p.experiences.some((x) => k(x.company) === k(e.company) && k(x.title) === k(e.title)))],
    education: [...p.education, ...d.education.filter((e) => !p.education.some((x) => k(x.school) === k(e.school) && k(x.degree) === k(e.degree)))],
    skills: [...p.skills, ...d.skills.filter((s) => !p.skills.some((x) => k(x.name) === k(s.name)))],
    languages: [...p.languages, ...d.languages.filter((s) => !p.languages.some((x) => k(x.name) === k(s.name)))],
    items: [...p.items, ...d.items.filter((s) => !p.items.some((x) => k(x.title) === k(s.title)))],
  };
}

/* ───────── Draft review ───────── */
export function DraftReview({ draft: initial, passport, onSaved, onCancel, compact }: { draft: CvDraft; passport: Passport | null; onSaved: (p: Passport) => void; onCancel?: () => void; compact?: boolean }) {
  const t = useT();
  const toast = useToast();
  const [d, setD] = useState<CvDraft>(initial);
  const [open, setOpen] = useState<number | null>(null);
  const [openEdu, setOpenEdu] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const hasExisting = !!passport && (passport.experiences.length > 0 || passport.skills.length > 0);
  const [mode, setMode] = useState<'merge' | 'replace'>(hasExisting ? 'merge' : 'replace');
  const set = (p: Partial<CvDraft>) => setD((x) => ({ ...x, ...p }));
  const setProfile = (p: Partial<Profile>) => setD((x) => ({ ...x, profile: { ...x.profile, ...p } }));

  const save = async () => {
    setBusy(true);
    try {
      const body = mergeDraft(passport, d, mode);
      const p = await api.put<Passport>('/api/passport', body);
      haptic([8, 40, 12]);
      toast.push({ title: t('profile.saved'), tone: 'success' });
      onSaved(p);
    } catch {
      toast.push({ title: t('common.error'), body: t('common.errorHint'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-5 flex items-start gap-3 rounded-xl2 bg-lime/60 p-4 text-lime-ink">
        <Icon name="sparkle" size={20} className="mt-0.5 shrink-0" />
        <div className="flex-1">
          <p className="text-[14.5px] font-semibold">{t('onboarding.found', { exp: d.experiences.length, edu: d.education.length, skills: d.skills.length })}</p>
          <p className="mt-0.5 text-[13px] opacity-80">{t('profile.draftIntro')}</p>
        </div>
        <EngineTag engine={d.engine} />
      </div>

      {/* Contact */}
      <section className="mb-6">
        <h3 className="mb-3 font-display text-[17px] font-bold">{t('profile.contact')}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={t('profile.firstName')} value={d.profile.firstName || ''} onChange={(e) => setProfile({ firstName: e.target.value })} />
          <Input label={t('profile.lastName')} value={d.profile.lastName || ''} onChange={(e) => setProfile({ lastName: e.target.value })} />
          <Input label={t('profile.email')} type="email" value={d.profile.email || ''} onChange={(e) => setProfile({ email: e.target.value })} />
          <Input label={t('profile.phone')} type="tel" value={d.profile.phone || ''} onChange={(e) => setProfile({ phone: e.target.value })} />
          <Input label={t('profile.headline')} value={d.profile.headline || ''} onChange={(e) => setProfile({ headline: e.target.value })} />
          <Input label={t('profile.city')} value={d.profile.city || ''} onChange={(e) => setProfile({ city: e.target.value })} />
        </div>
        {!compact && <Textarea className="mt-3" label={t('profile.summary')} value={d.profile.summary || ''} onChange={(e) => setProfile({ summary: e.target.value })} />}
      </section>

      {/* Experiences */}
      <section className="mb-6">
        <h3 className="mb-3 font-display text-[17px] font-bold">{t('profile.experiences')}</h3>
        <ul className="space-y-2">
          {d.experiences.map((e, i) => (
            <li key={e.id || i} className="flex items-start gap-3 rounded-xl2 bg-surface p-4 ring-1 ring-line/70">
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-snug">{e.title || '—'} <span className="font-medium text-muted">· {e.company || '—'}</span></p>
                <p className="mt-0.5 text-[12.5px] text-muted tabular">{e.start || '?'} → {e.current ? t('profile.present') : e.end || '?'}{e.location ? ` · ${e.location}` : ''}</p>
                {e.achievements.length > 0 && <p className="mt-1.5 line-clamp-2 text-[13px] text-ink/75">{e.achievements[0]}</p>}
                {(!e.title || !e.company || !e.start) && <Badge tone="coral" className="mt-2">{t('common.edit')}</Badge>}
              </div>
              <button aria-label={t('common.edit')} onClick={() => setOpen(i)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-ink/5"><Icon name="edit" size={18} /></button>
              <button aria-label={t('common.remove')} onClick={() => set({ experiences: d.experiences.filter((_, k2) => k2 !== i) })} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink"><Icon name="x" size={18} /></button>
            </li>
          ))}
        </ul>
        <Button className="mt-2" size="sm" variant="ghost" icon={<Icon name="plus" size={16} />} onClick={() => { set({ experiences: [...d.experiences, { id: '', title: '', company: '', start: '', end: '', achievements: [], skills: [] }] }); setOpen(d.experiences.length); }}>{t('profile.addExperience')}</Button>
      </section>

      {/* Education */}
      <section className="mb-6">
        <h3 className="mb-3 font-display text-[17px] font-bold">{t('profile.education')}</h3>
        <ul className="space-y-2">
          {d.education.map((e, i) => (
            <li key={e.id || i} className="flex items-center gap-3 rounded-xl2 bg-surface p-4 ring-1 ring-line/70">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{[e.degree, e.field].filter(Boolean).join(', ') || e.school}</p>
                <p className="text-[12.5px] text-muted">{e.school} {e.end ? `· ${e.end}` : ''}</p>
              </div>
              <button aria-label={t('common.edit')} onClick={() => setOpenEdu(i)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-ink/5"><Icon name="edit" size={18} /></button>
              <button aria-label={t('common.remove')} onClick={() => set({ education: d.education.filter((_, k2) => k2 !== i) })} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/5"><Icon name="x" size={18} /></button>
            </li>
          ))}
        </ul>
        <Button className="mt-2" size="sm" variant="ghost" icon={<Icon name="plus" size={16} />} onClick={() => { set({ education: [...d.education, { id: '', school: '' }] }); setOpenEdu(d.education.length); }}>{t('profile.addEducation')}</Button>
      </section>

      <section className="mb-6">
        <h3 className="mb-3 font-display text-[17px] font-bold">{t('profile.skills')}</h3>
        <SkillsEditor value={d.skills} onChange={(skills) => set({ skills })} />
      </section>
      <section className="mb-6">
        <h3 className="mb-3 font-display text-[17px] font-bold">{t('profile.languages')}</h3>
        <LanguagesEditor value={d.languages} onChange={(languages) => set({ languages })} />
      </section>

      {hasExisting && (
        <section className="mb-4 rounded-xl2 bg-raised p-4">
          <p className="mb-2 text-[14px] font-semibold">{t('profile.mergeMode')}</p>
          <div className="flex flex-wrap gap-2">
            {(['merge', 'replace'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} className="chip" onClick={() => setMode(m)}>{t(`profile.${m}`)}</button>
            ))}
          </div>
        </section>
      )}

      <div className="sticky bottom-0 -mx-1 flex gap-2 bg-gradient-to-t from-bg via-bg to-bg/0 px-1 pb-1 pt-4">
        {onCancel && <Button variant="secondary" onClick={onCancel}>{t('common.back')}</Button>}
        <Button full size="lg" loading={busy} onClick={save}>{t('profile.validate')}</Button>
      </div>

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={t('profile.editExperience')} footer={<Button full onClick={() => setOpen(null)}>{t('common.done')}</Button>}>
        {open !== null && d.experiences[open] && <ExperienceFields value={d.experiences[open]} onChange={(e) => set({ experiences: d.experiences.map((x, i) => (i === open ? e : x)) })} />}
      </Sheet>
      <Sheet open={openEdu !== null} onClose={() => setOpenEdu(null)} title={t('profile.education')} footer={<Button full onClick={() => setOpenEdu(null)}>{t('common.done')}</Button>}>
        {openEdu !== null && d.education[openEdu] && <EducationFields value={d.education[openEdu]} onChange={(e) => set({ education: d.education.map((x, i) => (i === openEdu ? e : x)) })} />}
      </Sheet>
    </div>
  );
}
