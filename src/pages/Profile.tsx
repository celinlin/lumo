import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import type { Passport, Experience, Education, ProfileItem, Profile as P } from '@shared/types';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { Badge, Button, ErrorState, Input, Loading, MatchRing, Sheet, Textarea, useToast, EmptyState } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { ExperienceFields, EducationFields, ItemFields, SkillsEditor, LanguagesEditor, EditSheet, blankExp, blankEdu } from '@/features/passport/Editors';
import { ImportPanel, DraftReview, type CvDraft } from '@/features/passport/Import';
import { DocumentsVault, ConsistencyPanel, AtsAnswers } from '@/features/passport/Vault';

function Block({ title, onEdit, children, className, editLabel }: { title: string; onEdit?: () => void; children: ReactNode; className?: string; editLabel?: string }) {
  const { t } = useI18n();
  return (
    <section className={clsx('py-6', className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-[19px] font-extrabold tracking-tight">{title}</h2>
        {onEdit && (
          <button onClick={onEdit} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-iris-ink hover:bg-lavender">
            <Icon name="edit" size={15} /> {editLabel || t('common.edit')}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

const fmt = (d?: string) => (!d ? '' : d.length >= 7 ? `${d.slice(5, 7)}/${d.slice(0, 4)}` : d);

export default function Profile() {
  const { t } = useI18n();
  const toast = useToast();
  const { data: p, error, loading, reload, setData } = useAsync(() => api.get<Passport>('/api/passport'), []);
  const [sheet, setSheet] = useState<null | 'contact' | 'skills' | 'languages' | 'practical' | 'import'>(null);
  const [exp, setExp] = useState<{ i: number; v: Experience } | null>(null);
  const [edu, setEdu] = useState<{ i: number; v: Education } | null>(null);
  const [item, setItem] = useState<{ i: number; v: ProfileItem } | null>(null);
  const [draft, setDraft] = useState<CvDraft | null>(null);
  const [consKey, setConsKey] = useState(0);

  if (loading && !p) return <div className="mx-auto max-w-5xl px-4 pt-10"><Loading /></div>;
  if (error || !p) return <div className="mx-auto max-w-5xl px-4 pt-10"><ErrorState onRetry={reload} /></div>;

  const save = async (body: Partial<Passport>) => {
    try {
      const next = await api.put<Passport>('/api/passport', body);
      setData(next);
      toast.push({ title: t('profile.saved'), tone: 'success' });
      setConsKey((k) => k + 1);
      return true;
    } catch {
      toast.push({ title: t('common.error'), body: t('common.errorHint'), tone: 'error' });
      return false;
    }
  };
  const pr = p.profile;
  const name = `${pr.firstName} ${pr.lastName}`.trim() || '—';
  const missingAction: Record<string, () => void> = {
    headline: () => setSheet('contact'), summary: () => setSheet('contact'), phone: () => setSheet('contact'), city: () => setSheet('contact'),
    experiences: () => setExp({ i: -1, v: blankExp() }), achievements: () => p.experiences[0] && setExp({ i: 0, v: p.experiences[0] }), education: () => setEdu({ i: -1, v: blankEdu() }),
    skills: () => setSheet('skills'), languages: () => setSheet('languages'), workAuthorization: () => setSheet('practical'), availability: () => setSheet('practical'),
  };
  const skillsBy = (c: string) => p.skills.filter((s) => s.category === c);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 md:pt-10 lg:px-10">
      {/* Hero — editorial, asymmetric */}
      <header className="grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
        <div className="min-w-0">
          <p className="eyebrow mb-3">{t('profile.eyebrow')}</p>
          <h1 className="display-xl break-words text-[42px] sm:text-[60px]">{name}</h1>
          <p className="mt-2 font-serif text-[22px] italic text-muted sm:text-[26px]">{pr.headline || t('profile.headlineHint')}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/app/studio/master"><Button icon={<Icon name="file" size={17} />}>{t('profile.openStudio')}</Button></Link>
            <Button variant="secondary" icon={<Icon name="upload" size={17} />} onClick={() => setSheet('import')}>{t('profile.reimport')}</Button>
            <Link to="/app/settings"><Button variant="ghost" icon={<Icon name="settings" size={17} />}>{t('profile.settings')}</Button></Link>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-xl3 bg-surface p-4 ring-1 ring-line/70 md:w-[320px] md:flex-col md:items-start">
          <div className="flex items-center gap-3">
            <MatchRing score={p.completeness.score} size={64} label={`${t('profile.completeness')} ${p.completeness.score}%`} />
            <div>
              <p className="font-display text-[15px] font-bold">{t('profile.completeness')}</p>
              {p.completeness.missing.length > 0 && <p className="text-[12.5px] text-muted">{t('profile.missingTitle')}</p>}
            </div>
          </div>
          {p.completeness.missing.length > 0 && (
            <ul className="flex flex-1 flex-wrap gap-1.5 md:flex-none">
              {p.completeness.missing.slice(0, 3).map((m) => (
                <li key={m}>
                  <button onClick={missingAction[m]} className="inline-flex items-center gap-1 rounded-full bg-lavender px-3 py-1.5 text-left text-[12.5px] font-semibold text-iris-ink hover:brightness-95">
                    <Icon name="plus" size={13} strokeWidth={2.4} /> {t(`profile.missing.${m}`)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>
      <p className="mt-6 max-w-2xl text-[14.5px] text-muted">{t('profile.intro')}</p>

      <div className="mt-4 grid gap-x-12 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* Main column */}
        <div className="divide-y divide-line/70">
          <Block title={t('profile.summary')} onEdit={() => setSheet('contact')}>
            {pr.summary ? <p className="max-w-prose text-[16px] leading-relaxed">{pr.summary}</p> : <p className="text-[14px] text-muted">{t('profile.summaryHint')}</p>}
          </Block>

          <Block title={t('profile.experiences')} onEdit={() => setExp({ i: -1, v: blankExp() })} editLabel={t('profile.addExperience')}>
            {!p.experiences.length ? (
              <EmptyState title={t('profile.emptyExperiences')} action={<Button size="sm" onClick={() => setSheet('import')}>{t('profile.import')}</Button>} />
            ) : (
              <ol className="relative space-y-1 border-l-2 border-line/80 pl-5">
                {p.experiences.map((e, i) => (
                  <li key={e.id} className="relative">
                    <span className={clsx('absolute -left-[27px] top-5 h-3 w-3 rounded-full ring-4 ring-bg', e.current ? 'bg-lime' : 'bg-ink/25')} />
                    <button onClick={() => setExp({ i, v: e })} className="w-full rounded-xl2 p-3 text-left transition hover:bg-surface hover:ring-1 hover:ring-line/70">
                      <p className="text-[12px] font-semibold uppercase tracking-wider text-muted tabular">{fmt(e.start)} — {e.current ? t('profile.present') : fmt(e.end)}{e.location ? ` · ${e.location}` : ''}</p>
                      <p className="mt-1 font-display text-[17px] font-bold leading-snug">{e.title} <span className="font-semibold text-muted">· {e.company}</span></p>
                      {e.achievements.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {e.achievements.slice(0, 3).map((a, k) => <li key={k} className="flex gap-2 text-[14px] leading-snug text-ink/80"><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-ink/40" />{a}</li>)}
                          {e.achievements.length > 3 && <li className="text-[12.5px] font-semibold text-muted">+{e.achievements.length - 3}</li>}
                        </ul>
                      )}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </Block>

          <Block title={t('profile.education')} onEdit={() => setEdu({ i: -1, v: blankEdu() })} editLabel={t('profile.addEducation')}>
            <ul className="grid gap-2 sm:grid-cols-2">
              {p.education.map((e, i) => (
                <li key={e.id}>
                  <button onClick={() => setEdu({ i, v: e })} className="h-full w-full rounded-xl2 bg-surface p-4 text-left ring-1 ring-line/70 transition hover:ring-ink/25">
                    <p className="font-semibold leading-snug">{[e.degree, e.field].filter(Boolean).join(' · ') || e.school}</p>
                    <p className="mt-1 text-[13px] text-muted">{e.school}{e.end ? ` · ${e.end}` : ''}</p>
                  </button>
                </li>
              ))}
            </ul>
          </Block>

          <Block title={t('profile.items')} onEdit={() => setItem({ i: -1, v: { id: '', kind: 'project', title: '' } })} editLabel={t('profile.addItem')}>
            {p.items.length ? (
              <ul className="flex flex-wrap gap-2">
                {p.items.map((it, i) => (
                  <li key={it.id}>
                    <button onClick={() => setItem({ i, v: it })} className="inline-flex items-center gap-2 rounded-full bg-surface py-2 pl-2 pr-4 text-[13.5px] font-semibold ring-1 ring-line/70 hover:ring-ink/25">
                      <Badge tone={it.kind === 'certification' ? 'lime' : it.kind === 'project' ? 'iris' : 'neutral'}>{t(`profile.kind.${it.kind}`)}</Badge>
                      {it.title}
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-[14px] text-muted">—</p>}
          </Block>
        </div>

        {/* Side rail */}
        <aside className="divide-y divide-line/70">
          <Block title={t('profile.contact')} onEdit={() => setSheet('contact')}>
            <dl className="space-y-2 text-[14px]">
              {[[t('profile.email'), pr.email], [t('profile.phone'), pr.phone], [t('profile.city'), [pr.city, pr.country].filter(Boolean).join(', ')]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="min-w-0 truncate text-right font-medium">{v || '—'}</dd></div>
              ))}
            </dl>
            {pr.links.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {pr.links.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer noopener" className="chip !py-1 text-[12.5px]"><Icon name="link" size={13} /> {l.label}</a></li>)}
              </ul>
            )}
          </Block>

          <Block title={t('profile.skills')} onEdit={() => setSheet('skills')}>
            {(['hard', 'tool', 'soft'] as const).map((c) =>
              skillsBy(c).length ? (
                <div key={c} className="mb-3">
                  <p className="eyebrow mb-1.5">{t(`profile.${c}`)}</p>
                  <div className="flex flex-wrap gap-1.5">{skillsBy(c).map((s) => <span key={s.id} className={clsx('rounded-full px-3 py-1 text-[13px] font-medium', c === 'hard' ? 'bg-ink text-bg' : c === 'tool' ? 'bg-lavender text-iris-ink' : 'bg-raised')}>{s.name}</span>)}</div>
                </div>
              ) : null,
            )}
            {!p.skills.length && <p className="text-[14px] text-muted">{t('profile.missing.skills')}</p>}
          </Block>

          <Block title={t('profile.languages')} onEdit={() => setSheet('languages')}>
            <ul className="space-y-1.5 text-[14px]">
              {p.languages.map((l) => <li key={l.id} className="flex justify-between"><span className="font-medium">{l.name}</span><span className="text-muted">{l.level}</span></li>)}
              {!p.languages.length && <li className="text-muted">—</li>}
            </ul>
          </Block>

          <Block title={t('profile.practical')} onEdit={() => setSheet('practical')}>
            <dl className="space-y-2 text-[14px]">
              {[[t('profile.mobility'), pr.mobility], [t('profile.availability'), pr.availability], [t('profile.workAuthorization'), pr.workAuthorization]].map(([k, v]) => (
                <div key={k}><dt className="text-[12px] text-muted">{k}</dt><dd className="font-medium">{v || '—'}</dd></div>
              ))}
            </dl>
          </Block>
        </aside>
      </div>

      <div className="mt-6 grid gap-12 border-t border-line/70 pt-10 lg:grid-cols-2">
        <ConsistencyPanel key={consKey} onApplied={() => reload(true)} />
        <AtsAnswers />
      </div>
      <div className="mt-12 border-t border-line/70 pb-6 pt-10">
        <DocumentsVault />
      </div>

      {/* ── Sheets ── */}
      <EditSheet<P>
        open={sheet === 'contact'}
        title={t('profile.contact')}
        initial={sheet === 'contact' ? pr : null}
        onClose={() => setSheet(null)}
        onSave={async (v) => { if (await save({ profile: v })) setSheet(null); }}
        render={(v, set) => (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label={t('profile.firstName')} value={v.firstName} onChange={(e) => set({ ...v, firstName: e.target.value })} autoComplete="given-name" />
              <Input label={t('profile.lastName')} value={v.lastName} onChange={(e) => set({ ...v, lastName: e.target.value })} autoComplete="family-name" />
            </div>
            <Input label={t('profile.headline')} hint={t('profile.headlineHint')} value={v.headline} onChange={(e) => set({ ...v, headline: e.target.value })} />
            <Textarea label={t('profile.summary')} hint={t('profile.summaryHint')} value={v.summary} onChange={(e) => set({ ...v, summary: e.target.value })} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label={t('profile.email')} type="email" value={v.email} onChange={(e) => set({ ...v, email: e.target.value })} autoComplete="email" />
              <Input label={t('profile.phone')} type="tel" value={v.phone} onChange={(e) => set({ ...v, phone: e.target.value })} autoComplete="tel" />
              <Input label={t('profile.city')} value={v.city} onChange={(e) => set({ ...v, city: e.target.value })} />
              <Input label={t('profile.country')} value={v.country} onChange={(e) => set({ ...v, country: e.target.value })} />
            </div>
            <div>
              <p className="label">{t('profile.links')}</p>
              <div className="space-y-2">
                {v.links.map((l, i) => (
                  <div key={i} className="flex gap-2">
                    <input aria-label={t('profile.linkLabel')} className="field w-[34%]" value={l.label} onChange={(e) => set({ ...v, links: v.links.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) })} />
                    <input aria-label={t('profile.linkUrl')} className="field flex-1" type="url" value={l.url} onChange={(e) => set({ ...v, links: v.links.map((x, k) => (k === i ? { ...x, url: e.target.value } : x)) })} />
                    <button aria-label={t('common.remove')} className="grid h-12 w-10 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/5" onClick={() => set({ ...v, links: v.links.filter((_, k) => k !== i) })}><Icon name="x" size={16} /></button>
                  </div>
                ))}
                <Button size="sm" variant="ghost" icon={<Icon name="plus" size={15} />} onClick={() => set({ ...v, links: [...v.links, { label: 'LinkedIn', url: '' }] })}>{t('profile.addLink')}</Button>
              </div>
            </div>
          </div>
        )}
      />

      <EditSheet<P>
        open={sheet === 'practical'}
        title={t('profile.practical')}
        initial={sheet === 'practical' ? pr : null}
        onClose={() => setSheet(null)}
        onSave={async (v) => { if (await save({ profile: v })) setSheet(null); }}
        render={(v, set) => (
          <div className="space-y-4">
            <Input label={t('profile.mobility')} value={v.mobility} onChange={(e) => set({ ...v, mobility: e.target.value })} />
            <Input label={t('profile.availability')} value={v.availability} onChange={(e) => set({ ...v, availability: e.target.value })} />
            <Input label={t('profile.workAuthorization')} hint={t('profile.workAuthHint')} value={v.workAuthorization} onChange={(e) => set({ ...v, workAuthorization: e.target.value })} />
          </div>
        )}
      />

      <EditSheet open={sheet === 'skills'} title={t('profile.skills')} initial={sheet === 'skills' ? p.skills : null} onClose={() => setSheet(null)} onSave={async (v) => { if (await save({ skills: v })) setSheet(null); }} render={(v, set) => <SkillsEditor value={v} onChange={set} />} />
      <EditSheet open={sheet === 'languages'} title={t('profile.languages')} initial={sheet === 'languages' ? p.languages : null} onClose={() => setSheet(null)} onSave={async (v) => { if (await save({ languages: v.filter((l) => l.name.trim()) })) setSheet(null); }} render={(v, set) => <LanguagesEditor value={v} onChange={set} />} />

      <EditSheet<Experience>
        open={!!exp}
        title={exp?.i === -1 ? t('profile.addExperience') : t('profile.editExperience')}
        initial={exp?.v ?? null}
        onClose={() => setExp(null)}
        canSave={(v) => !!v.title.trim() && !!v.company.trim()}
        onSave={async (v) => {
          const clean = { ...v, achievements: v.achievements.map((a) => a.trim()).filter(Boolean) };
          const list = exp!.i === -1 ? [clean, ...p.experiences] : p.experiences.map((x, k) => (k === exp!.i ? clean : x));
          if (await save({ experiences: list })) setExp(null);
        }}
        onDelete={exp && exp.i >= 0 ? async () => { if (await save({ experiences: p.experiences.filter((_, k) => k !== exp.i) })) setExp(null); } : undefined}
        render={(v, set) => <ExperienceFields value={v} onChange={set} />}
      />
      <EditSheet<Education>
        open={!!edu}
        title={t('profile.education')}
        initial={edu?.v ?? null}
        onClose={() => setEdu(null)}
        canSave={(v) => !!v.school.trim()}
        onSave={async (v) => { const list = edu!.i === -1 ? [...p.education, v] : p.education.map((x, k) => (k === edu!.i ? v : x)); if (await save({ education: list })) setEdu(null); }}
        onDelete={edu && edu.i >= 0 ? async () => { if (await save({ education: p.education.filter((_, k) => k !== edu.i) })) setEdu(null); } : undefined}
        render={(v, set) => <EducationFields value={v} onChange={set} />}
      />
      <EditSheet<ProfileItem>
        open={!!item}
        title={t('profile.items')}
        initial={item?.v ?? null}
        onClose={() => setItem(null)}
        canSave={(v) => !!v.title.trim()}
        onSave={async (v) => { const list = item!.i === -1 ? [...p.items, v] : p.items.map((x, k) => (k === item!.i ? v : x)); if (await save({ items: list })) setItem(null); }}
        onDelete={item && item.i >= 0 ? async () => { if (await save({ items: p.items.filter((_, k) => k !== item.i) })) setItem(null); } : undefined}
        render={(v, set) => <ItemFields value={v} onChange={set} />}
      />

      <Sheet open={sheet === 'import'} onClose={() => { setSheet(null); setDraft(null); }} title={draft ? t('profile.draftTitle') : t('profile.reimport')} wide>
        {draft ? (
          <DraftReview draft={draft} passport={p} onCancel={() => setDraft(null)} onSaved={(next) => { setData(next); setDraft(null); setSheet(null); setConsKey((k) => k + 1); }} />
        ) : (
          <ImportPanel onDraft={(d) => { setDraft(d); setConsKey((k) => k + 1); }} onManual={() => { setSheet(null); setExp({ i: -1, v: blankExp() }); }} />
        )}
      </Sheet>
    </div>
  );
}
