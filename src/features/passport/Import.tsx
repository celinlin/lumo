import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import type { Passport, Experience, Education, Skill, Language, ProfileItem, Profile } from '@shared/types';
import { useT } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { Button, Input, Textarea, Badge, Sheet, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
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
  if (code === 'unzip_first' || code === 'bad_zip') return t('onboarding.unzip');
  if (code === 'no_linkedin_files') return t('onboarding.noLinkedinFiles');
  if (code === 'too_large') return t('onboarding.tooLarge');
  return t('onboarding.readError');
}

/* ───────── Reading: Lumo goes through the CV for real (the request is in flight) ───────── */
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
    <div className="flex flex-col items-center py-8 text-center" role="status" aria-live="polite">
      <div className="relative mb-6 h-44 w-56">
        <div className="absolute left-2 top-0 h-40 w-32 rotate-[-4deg] rounded-[6px] bg-surface shadow-card ring-1 ring-line">
          {[16, 30, 40, 54, 64, 78, 88, 102, 112].map((y, k) => (
            <div key={y} className={clsx('absolute left-3 h-[6px] rounded-full', k === 0 ? 'bg-accent/70' : 'bg-ink/12')} style={{ top: y, width: k === 0 ? 40 : k % 3 === 0 ? 60 : 92 }} />
          ))}
          {!reduce && (
            <motion.div className="absolute inset-x-1.5 h-6 rounded bg-butter/70 mix-blend-multiply" initial={{ top: 8 }} animate={{ top: [8, 112, 8] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }} />
          )}
        </div>
        <Mascot pose="analyze" size={120} className="absolute -bottom-3 right-0" />
      </div>
      <AnimatePresence mode="wait">
        <motion.p key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="font-display text-[20px] font-bold">
          {lines[i]}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

/* ───────── Import panel ───────── */
export function ImportPanel({ onDraft, onManual, onReading }: { onDraft: (d: CvDraft) => void; onManual?: () => void; onReading?: (b: boolean) => void }) {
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

  useEffect(() => { onReading?.(busy); }, [busy]);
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
        className={clsx('relative overflow-hidden rounded-[22px] px-6 py-9 transition-colors', drag ? 'bg-accent text-on-accent' : 'bg-butter text-butter-ink')}
      >
        <svg aria-hidden className="pointer-events-none absolute -right-6 -top-6 h-36 w-36 opacity-40" viewBox="0 0 100 100"><path d="M20 10h44l16 16v64H20z" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M64 10v16h16" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M32 46h36M32 56h36M32 66h24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        <p className="relative font-display text-[26px] font-extrabold leading-tight">{drag ? t('onboarding.dropActive') : t('onboarding.dropTitle')}</p>
        <p className="relative mt-1 text-[14px] opacity-80">{t('onboarding.dropBody')}</p>
        <Button className="relative mt-6" variant="ink" icon={<Icon name="upload" size={17} />} onClick={() => file.current?.click()}>{t('onboarding.browse')}</Button>
        <input ref={file} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" aria-label={t('onboarding.dropTitle')} onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadCv(f); e.target.value = ''; }} />
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-coral/20 px-4 py-3 text-[14px] font-medium text-coral-ink">{error}</p>}

      <p className="eyebrow mb-1 mt-8">{t('onboarding.otherWays')}</p>
      <ul className="border-t border-ink/15">
        {([
          ['linkedin', 'link', t('onboarding.linkedin'), t('onboarding.linkedinShort')],
          ['paste', 'file', t('onboarding.paste'), t('onboarding.pasteShort')],
          ['portfolio', 'globe', t('onboarding.portfolio'), t('onboarding.portfolioShort')],
          ['manual', 'edit', t('onboarding.manual'), t('onboarding.manualShort')],
        ] as const).map(([k, icon, label, hint]) => (
          <li key={k} className="border-b border-ink/10">
            <button onClick={() => (k === 'manual' ? onManual?.() : setMode(k))} className="flex min-h-[60px] w-full items-center gap-3 px-1 py-3 text-left transition hover:bg-ink/[0.04]">
              <Icon name={icon} size={19} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-tight">{label}</span>
                <span className="block text-[13px] text-muted">{hint}</span>
              </span>
              <Icon name="chevron" size={17} className="text-muted" />
            </button>
          </li>
        ))}
      </ul>

      <Sheet open={mode === 'linkedin'} onClose={() => setMode(null)} title={t('onboarding.linkedin')}>
        <p className="text-[14px] text-muted">{t('onboarding.linkedinBody')}</p>
        <p className="mt-3 rounded-[14px] bg-raised p-3.5 text-[13px] leading-relaxed text-ink">{t('onboarding.linkedinHow')}</p>
        <Button className="mt-4" variant="secondary" icon={<Icon name="upload" size={16} />} onClick={() => liFiles.current?.click()}>{t('onboarding.linkedinFiles')}</Button>
        <input
          ref={liFiles}
          type="file"
          multiple
          accept=".csv,.zip,text/csv,application/zip"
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
      <div className="mb-6 grid grid-cols-3 border-y border-ink/15 text-center">
        {[[d.experiences.length, t('onboarding.cntExp')], [d.education.length, t('onboarding.cntEdu')], [d.skills.length, t('onboarding.cntSkills')]].map(([n, l], i) => (
          <div key={i} className={clsx('py-4', i > 0 && 'border-l border-ink/10')}>
            <p className="font-display text-[30px] font-extrabold leading-none tabular">{n}</p>
            <p className="mt-1 text-[12.5px] text-muted">{l}</p>
          </div>
        ))}
      </div>
      <p className="-mt-2 mb-6 text-[14px] text-muted">{t('profile.draftIntro')}</p>

      {/* Contact */}
      <section className="mb-6">
        <h3 className="mb-3 border-b border-ink/10 pb-2 font-display text-[18px] font-extrabold">{t('profile.contact')}</h3>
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
        <h3 className="mb-3 border-b border-ink/10 pb-2 font-display text-[18px] font-extrabold">{t('profile.experiences')}</h3>
        <ul className="space-y-2">
          {d.experiences.map((e, i) => (
            <li key={e.id || i} className="flex items-start gap-3 rounded-[16px] bg-surface p-4 shadow-[0_1px_0_rgb(var(--ink)/0.05)] ring-1 ring-line/70">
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
        <h3 className="mb-3 border-b border-ink/10 pb-2 font-display text-[18px] font-extrabold">{t('profile.education')}</h3>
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
        <h3 className="mb-3 border-b border-ink/10 pb-2 font-display text-[18px] font-extrabold">{t('profile.skills')}</h3>
        <SkillsEditor value={d.skills} onChange={(skills) => set({ skills })} />
      </section>
      <section className="mb-6">
        <h3 className="mb-3 border-b border-ink/10 pb-2 font-display text-[18px] font-extrabold">{t('profile.languages')}</h3>
        <LanguagesEditor value={d.languages} onChange={(languages) => set({ languages })} />
      </section>

      {hasExisting && (
        <section className="mb-4 rounded-[16px] bg-raised p-4">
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
