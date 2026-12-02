import { useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import type { Passport, Experience, Education, ProfileItem, Profile as P } from '@shared/types';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { Button, ErrorState, Input, ListRow, Sheet, Textarea, useToast } from '@/components/ui';
import { useSession } from '@/lib/session';
import { useIsAdmin } from '@/components/AppShell';
import { Mascot } from '@/components/Mascot';
import { LumoSays, SectionHead, TextAction, Facts } from '@/features/passport/brand';
import { Icon } from '@/components/Icon';
import { ExperienceFields, EducationFields, ItemFields, SkillsEditor, LanguagesEditor, EditSheet, blankExp, blankEdu } from '@/features/passport/Editors';
import { ImportPanel, DraftReview, type CvDraft } from '@/features/passport/Import';
import { DocumentsVault, ConsistencyPanel, AtsAnswers } from '@/features/passport/Vault';

const fmt = (d?: string) => (!d ? '' : d.length >= 7 ? `${d.slice(5, 7)}/${d.slice(0, 4)}` : d);

/** Settings live inside Profil: one hairline list that opens /app/profile/settings at the right section. */
const SETTINGS = ['account', 'search', 'writing', 'applications', 'agent', 'sources', 'privacy'] as const;
function SettingsIndex({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="set-t" className="mt-16 pb-10">
      <SectionHead id="set-t" n="08" title={t('profile.settingsTitle')} />
      <div className="grid gap-x-10 md:grid-cols-2">
        {SETTINGS.map((k) => <ListRow key={k} to={`/app/profile/settings#${k}`} title={t(`settings.nav.${k}`)} meta={t(`profile.set_${k}`)} />)}
        {isAdmin && <ListRow to="/app/admin" title={t('common.admin')} meta={t('profile.set_admin')} />}
      </div>
    </section>
  );
}

export default function Profile() {
  const { t } = useI18n();
  const { me } = useSession();
  const isAdmin = useIsAdmin(!!me);
  const toast = useToast();
  const { data: p, error, loading, reload, setData } = useAsync(() => api.get<Passport>('/api/passport'), []);
  const [sheet, setSheet] = useState<null | 'contact' | 'skills' | 'languages' | 'practical' | 'import'>(null);
  const [exp, setExp] = useState<{ i: number; v: Experience } | null>(null);
  const [edu, setEdu] = useState<{ i: number; v: Education } | null>(null);
  const [item, setItem] = useState<{ i: number; v: ProfileItem } | null>(null);
  const [draft, setDraft] = useState<CvDraft | null>(null);
  const [consKey, setConsKey] = useState(0);

  if (loading && !p) return <div className="grid min-h-[60dvh] place-items-center"><Mascot pose="explore" size={96} label={t('common.loading')} /></div>;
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

  const topMissing = p.completeness.missing[0];
  const linkLabel = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 md:pt-12 lg:px-10">
      {/* ── Masthead ── */}
      <header className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-end">
        <div className="min-w-0">
          <p className="mb-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
            <span>{t('profile.eyebrow')}</span>
            <span className="h-px w-10 bg-ink/25" />
            <span className="tabular">{t('profile.filled', { n: p.completeness.score })}</span>
          </p>
          <h1 className="font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.005em] [overflow-wrap:anywhere] sm:text-[72px]">{name}</h1>
          <p className="mt-3 font-serif text-[22px] italic leading-snug text-ink/75 sm:text-[28px]">{pr.headline || <button className="text-muted underline decoration-dotted underline-offset-4" onClick={() => setSheet('contact')}>{t('profile.headlineHint')}</button>}</p>
          <div className="mt-4 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-valuenow={p.completeness.score} aria-valuemin={0} aria-valuemax={100} aria-label={t('profile.filled', { n: p.completeness.score })}>
            <div className="h-full rounded-full bg-ochre transition-all duration-700" style={{ width: `${p.completeness.score}%` }} />
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/app/studio/master"><Button icon={<Icon name="file" size={17} />}>{t('profile.openStudio')}</Button></Link>
            <Button variant="secondary" icon={<Icon name="upload" size={17} />} onClick={() => setSheet('import')}>{t('profile.reimport')}</Button>
            <Link to="/app/profile/settings"><Button variant="ghost" icon={<Icon name="settings" size={17} />}>{t('profile.settings')}</Button></Link>
          </div>
        </div>
        <div className="lg:pb-2">
          {topMissing ? (
            <div>
              <LumoSays pose="wait" size={88}>{t(`profile.ask.${topMissing}`)}</LumoSays>
              <button onClick={missingAction[topMissing]} className="ml-[100px] mt-1 inline-flex max-w-[calc(100%-100px)] items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-left text-[13px] font-semibold leading-tight text-on-accent transition hover:brightness-105">
                <Icon name="plus" size={14} strokeWidth={2.4} /> {t(`profile.missing.${topMissing}`)}
              </button>
            </div>
          ) : (
            <LumoSays pose="celebrate" size={88}>{t('profile.allGood')}</LumoSays>
          )}
        </div>
      </header>

      {/* ── Body: main column + side rail ── */}
      <div className="mt-14 grid grid-cols-1 gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-14">
          <section aria-labelledby="sum-t">
            <SectionHead n="01" id="sum-t" title={t('profile.summary')} action={<TextAction onClick={() => setSheet('contact')}>{t('common.edit')}</TextAction>} />
            {pr.summary ? (
              <p className="max-w-prose font-serif text-[21px] leading-[1.45] text-ink/90 sm:first-letter:float-left sm:first-letter:mr-2 sm:first-letter:font-display sm:first-letter:text-[58px] sm:first-letter:font-extrabold sm:first-letter:leading-[0.85] sm:first-letter:text-accent">{pr.summary}</p>
            ) : (
              <button onClick={() => setSheet('contact')} className="text-left text-[15px] text-muted underline decoration-dotted underline-offset-4">{t('profile.summaryHint')}</button>
            )}
          </section>

          <section aria-labelledby="exp-t">
            <SectionHead n="02" id="exp-t" title={t('profile.experiences')} action={<TextAction icon="plus" onClick={() => setExp({ i: -1, v: blankExp() })}>{t('common.add')}</TextAction>} />
            {!p.experiences.length ? (
              <div className="flex items-center gap-4 rounded-[18px] bg-raised p-5">
                <Mascot pose="prepare" size={72} />
                <div>
                  <p className="font-display text-[18px] font-bold">{t('profile.emptyExperiences')}</p>
                  <Button className="mt-3" size="sm" onClick={() => setSheet('import')}>{t('profile.import')}</Button>
                </div>
              </div>
            ) : (
              <ol className="relative">
                {p.experiences.map((e, i) => (
                  <li key={e.id} className="grid grid-cols-[76px_minmax(0,1fr)] gap-4 border-b border-ink/10 last:border-0 sm:grid-cols-[110px_minmax(0,1fr)]">
                    <div className="pt-5 text-[12px] font-semibold leading-tight text-muted tabular">
                      <span className="block">{fmt(e.start)}</span>
                      <span className="block">{e.current ? <span className="text-accent-ink">{t('profile.present')}</span> : fmt(e.end)}</span>
                    </div>
                    <button onClick={() => setExp({ i, v: e })} className="group min-w-0 rounded-[14px] py-4 text-left transition hover:bg-ink/[0.035]">
                      <p className="font-display text-[19px] font-bold leading-snug">{e.title}</p>
                      <p className="text-[14px] font-medium text-muted">{e.company}{e.location ? ` · ${e.location}` : ''}</p>
                      {e.achievements.length > 0 && (
                        <ul className="mt-2.5 space-y-1.5">
                          {e.achievements.slice(0, 3).map((a, k) => (
                            <li key={k} className="flex gap-2.5 text-[14.5px] leading-snug text-ink/85"><span className="mt-[9px] h-[3px] w-3 shrink-0 rounded-full bg-accent" />{a}</li>
                          ))}
                          {e.achievements.length > 3 && <li className="pl-5 text-[12.5px] font-semibold text-muted">{t('profile.moreAch', { n: e.achievements.length - 3 })}</li>}
                        </ul>
                      )}
                      <span className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent-ink opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100"><Icon name="edit" size={13} /> {t('common.edit')}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section aria-labelledby="edu-t">
            <SectionHead n="03" id="edu-t" title={t('profile.education')} action={<TextAction icon="plus" onClick={() => setEdu({ i: -1, v: blankEdu() })}>{t('common.add')}</TextAction>} />
            {p.education.length ? (
              <ul className="divide-y divide-ink/10">
                {p.education.map((e, i) => (
                  <li key={e.id}>
                    <button onClick={() => setEdu({ i, v: e })} className="flex w-full items-baseline justify-between gap-4 py-3.5 text-left transition hover:text-accent-ink">
                      <span className="min-w-0">
                        <span className="block text-[16px] font-semibold leading-snug">{[e.degree, e.field].filter(Boolean).join(' · ') || e.school}</span>
                        <span className="block text-[13.5px] text-muted">{e.school}</span>
                      </span>
                      <span className="shrink-0 text-[13px] font-semibold text-muted tabular">{e.end || e.start}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <button onClick={() => setEdu({ i: -1, v: blankEdu() })} className="text-[15px] text-muted underline decoration-dotted underline-offset-4">{t('profile.missing.education')}</button>}
          </section>

          <section aria-labelledby="items-t">
            <SectionHead n="04" id="items-t" title={t('profile.items')} action={<TextAction icon="plus" onClick={() => setItem({ i: -1, v: { id: '', kind: 'project', title: '' } })}>{t('common.add')}</TextAction>} />
            {p.items.length ? (
              <ul className="flex flex-wrap gap-2">
                {p.items.map((it, i) => (
                  <li key={it.id}>
                    <button onClick={() => setItem({ i, v: it })} className="inline-flex items-center gap-2 rounded-full bg-surface py-2 pl-3 pr-4 text-[14px] font-semibold ring-1 ring-line hover:ring-ink/30">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-accent-ink">{t(`profile.kind.${it.kind}`)}</span>
                      {it.title}
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-[14.5px] text-muted">{t('profile.itemsEmpty')}</p>}
          </section>
        </div>

        {/* Side rail */}
        <aside className="space-y-12">
          <section aria-labelledby="contact-t">
            <SectionHead id="contact-t" kicker={t('profile.railKicker')} title={t('profile.contact')} action={<TextAction onClick={() => setSheet('contact')}>{t('common.edit')}</TextAction>} />
            <Facts rows={[[t('profile.email'), pr.email], [t('profile.phone'), pr.phone], [t('profile.city'), [pr.city, pr.country].filter(Boolean).join(', ')]]} />
            {pr.links.length > 0 && (
              <ul className="mt-3 space-y-1">
                {pr.links.map((l) => (
                  <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer noopener" className="link inline-flex items-center gap-1.5 text-[14px]"><Icon name="link" size={14} /> {linkLabel(l.url)}</a></li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="skills-t">
            <SectionHead id="skills-t" title={t('profile.skills')} action={<TextAction onClick={() => setSheet('skills')}>{t('common.edit')}</TextAction>} />
            {(['hard', 'tool', 'soft'] as const).map((c) =>
              skillsBy(c).length ? (
                <div key={c} className="mb-4">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{t(`profile.${c}`)}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {skillsBy(c).map((s) => (
                      <span key={s.id} className={clsx('rounded-full px-3 py-1 text-[13.5px] font-medium', c === 'hard' ? 'bg-ink text-bg' : c === 'tool' ? 'bg-butter text-butter-ink' : 'bg-surface ring-1 ring-line')}>{s.name}</span>
                    ))}
                  </div>
                </div>
              ) : null,
            )}
            {!p.skills.length && <button onClick={() => setSheet('skills')} className="text-[14.5px] text-muted underline decoration-dotted underline-offset-4">{t('profile.missing.skills')}</button>}
          </section>

          <section aria-labelledby="lang-t">
            <SectionHead id="lang-t" title={t('profile.languages')} action={<TextAction onClick={() => setSheet('languages')}>{t('common.edit')}</TextAction>} />
            {p.languages.length ? <Facts rows={p.languages.map((l) => [l.name, l.level] as [string, string])} /> : <button onClick={() => setSheet('languages')} className="text-[14.5px] text-muted underline decoration-dotted underline-offset-4">{t('profile.missing.languages')}</button>}
          </section>

          <section aria-labelledby="prac-t" className="border-l-[3px] border-butter pl-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="prac-t" className="t-h2">{t('profile.practical')}</h2>
              <button onClick={() => setSheet('practical')} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] px-3 text-[13.5px] font-semibold text-accent-ink hover:bg-ink/[0.05]"><Icon name="edit" size={15} /> {t('common.edit')}</button>
            </div>
            <dl className="divide-y divide-line">
              {[[t('profile.availability'), pr.availability], [t('profile.mobility'), pr.mobility], [t('profile.workAuthorization'), pr.workAuthorization]].map(([k, v]) => (
                <div key={k} className="py-2.5">
                  <dt className="t-label">{k}</dt>
                  <dd className="mt-0.5 text-[15px] font-medium">{v || <span className="text-muted">{t('profile.toFill')}</span>}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[13px] leading-snug text-muted">{t('profile.practicalWhy')}</p>
          </section>
        </aside>
      </div>

      <div className="mt-16 grid gap-14 lg:grid-cols-2">
        <AtsAnswers n="05" />
        <ConsistencyPanel n="06" key={consKey} onApplied={() => reload(true)} />
      </div>
      <div className="mt-16">
        <DocumentsVault n="07" />
      </div>
      <SettingsIndex isAdmin={isAdmin} />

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
