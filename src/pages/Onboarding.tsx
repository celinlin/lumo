import { Fragment, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import type { Goal, Passport, Preferences, WritingPrefs } from '@shared/types';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Segmented, ErrorState, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot, type Pose } from '@/components/Mascot';
import { Wordmark } from '@/components/AppShell';
import { haptic } from '@/lib/haptics';
import { ImportPanel, DraftReview, type CvDraft } from '@/features/passport/Import';
import { StyleCards } from '@/features/passport/PrefsForms';
import { LumoSays, StepDots, Fold } from '@/features/passport/brand';
import { OptionCard, CardGroup, AddOwn } from '@/features/onboarding/Cards';

/**
 * Onboarding — a short conversation with Lumo. Only what's needed to show real offers is asked up front:
 * goal → CV (or not) → roles → place → contract. Salary and writing preferences wait (« plus tard »), optional on the
 * last screen and in Profile. Each answer is saved as soon as the step is left (preferences / onboarding APIs), and
 * `onboardingStep` lets a returning user resume where they stopped.
 */
const TOTAL = 7;
const GOALS: Goal[] = ['first_job', 'switch_company', 'grow', 'internship', 'apprenticeship', 'reconversion', 'explore'];
const CONTRACTS = ['permanent', 'fixed_term', 'internship', 'apprenticeship', 'graduate', 'vie', 'freelance'] as const;
const CITIES = ['Paris', 'Lyon', 'Lille', 'Bordeaux', 'Nantes', 'Marseille', 'Toulouse'];
/** Values are what the matching engine recognises (server/engines/ontology.ts TITLE_FAMILIES); labels are inclusive. */
const ROLES: { v: string; fr: string; en: string }[] = [
  { v: 'Chef de projet', fr: 'Chef·fe de projet', en: 'Project manager' },
  { v: 'Product manager', fr: 'Product manager', en: 'Product manager' },
  { v: 'Data analyst', fr: 'Data analyst', en: 'Data analyst' },
  { v: 'Développeur', fr: 'Développeur·se', en: 'Software developer' },
  { v: 'Product designer', fr: 'Product designer', en: 'Product designer' },
  { v: 'Marketing', fr: 'Marketing & communication', en: 'Marketing & communications' },
  { v: 'Commercial', fr: 'Commercial·e', en: 'Sales' },
  { v: 'Customer success', fr: 'Relation client', en: 'Customer success' },
  { v: 'Contrôleur de gestion', fr: 'Finance & contrôle de gestion', en: 'Finance & controlling' },
  { v: 'Consultant', fr: 'Conseil', en: 'Consulting' },
  { v: 'Supply chain', fr: 'Opérations & supply chain', en: 'Operations & supply chain' },
  { v: 'Recrutement', fr: 'RH & recrutement', en: 'HR & recruiting' },
];
const SECTORS: { v: string; en: string }[] = [
  { v: 'Tech', en: 'Tech' }, { v: 'Fintech', en: 'Fintech' }, { v: 'Santé', en: 'Health' }, { v: 'Mobilité', en: 'Mobility' },
  { v: 'Énergie', en: 'Energy' }, { v: 'Retail', en: 'Retail' }, { v: 'Éducation', en: 'Education' }, { v: 'Médias', en: 'Media' },
  { v: 'Luxe', en: 'Luxury' }, { v: 'Secteur public', en: 'Public sector' }, { v: 'Associations', en: 'Non-profits' }, { v: 'Industrie', en: 'Industry' },
];
const CONTRACT_FOR_GOAL: Partial<Record<Goal, string[]>> = {
  internship: ['internship'], apprenticeship: ['apprenticeship'], first_job: ['permanent', 'graduate'],
  switch_company: ['permanent'], grow: ['permanent'], reconversion: ['permanent'],
};

const toggle = (list: string[], v: string) => (list.some((x) => x.toLowerCase() === v.toLowerCase()) ? list.filter((x) => x.toLowerCase() !== v.toLowerCase()) : [...list, v]);
const has = (list: string[], v: string) => list.some((x) => x.toLowerCase() === v.toLowerCase());

function poseFor(step: number, reading: boolean, hasDraft: boolean): Pose {
  if (step === 1) return 'wave';
  if (step === 2) return 'idle';
  if (step === 3) return reading ? 'analyze' : hasDraft ? 'prepare' : 'idle';
  if (step === 4 || step === 5) return 'explore';
  if (step === 6) return 'prepare';
  return 'send';
}

export default function Onboarding() {
  const { t, locale, setLocale } = useI18n();
  const { me, refresh } = useSession();
  const nav = useNavigate();
  const toast = useToast();
  const reduce = useReducedMotion();
  const [step, setStep] = useState(() => Math.min(TOTAL, Math.max(1, (me?.onboardingStep || 0) + 1)));
  const [dir, setDir] = useState(1);
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [writing, setWriting] = useState<WritingPrefs | null>(null);
  const [passport, setPassport] = useState<Passport | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [draft, setDraft] = useState<CvDraft | null>(null);
  const [cvState, setCvState] = useState<'none' | 'done' | 'skipped'>('none');
  const [reading, setReading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [extrasDirty, setExtrasDirty] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const load = async () => {
    setLoadError(false);
    try {
      const [p, w, pp] = await Promise.all([api.get<Preferences>('/api/preferences'), api.get<WritingPrefs>('/api/writing'), api.get<Passport>('/api/passport')]);
      setPrefs(p);
      setWriting(w);
      setPassport(pp);
      setGoal(pp.profile.goal);
      if (pp.experiences.length) setCvState('done');
    } catch {
      setLoadError(true);
    }
  };
  useEffect(() => { load(); }, []);

  // New step: start at the top and give the question to screen readers / keyboard users.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    const id = setTimeout(() => headingRef.current?.focus({ preventScroll: true }), 280);
    return () => clearTimeout(id);
  }, [step, reduce]);

  const go = (next: number) => {
    setDir(next > step ? 1 : -1);
    setStep(next);
    api.patch('/api/profile/onboarding', { step: Math.max(0, next - 1) }).catch(() => {});
  };

  const saveAndNext = async (fn?: () => Promise<unknown>) => {
    setBusy(true);
    try {
      if (fn) await fn();
      haptic(8);
      go(step + 1);
    } catch {
      toast.push({ title: t('common.error'), body: t('common.errorHint'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const savePrefs = (patch: Partial<Preferences>) => api.put<Preferences>('/api/preferences', patch).then(setPrefs);

  // Last step: the first real search starts right away; the person lands on Discover when they want.
  const kicked = useRef(false);
  useEffect(() => {
    if (step !== TOTAL || kicked.current) return;
    kicked.current = true;
    api.post('/api/jobs/refresh').catch(() => {});
  }, [step]);

  const finish = async () => {
    setBusy(true);
    try {
      if (extrasDirty && prefs && writing) {
        await Promise.all([api.put('/api/preferences', { salaryMin: prefs.salaryMin }), api.put('/api/writing', { style: writing.style })]);
      }
      await api.patch('/api/profile/onboarding', { step: TOTAL, done: true });
      await refresh();
      nav('/app/discover', { replace: true });
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
      setBusy(false);
    }
  };
  const skipAll = async () => {
    await api.patch('/api/profile/onboarding', { step: TOTAL, done: true }).catch(() => {});
    await refresh();
    nav('/app/discover', { replace: true });
  };

  if (loadError) return <div className="mx-auto max-w-lg px-4 pt-16"><ErrorState onRetry={load} /></div>;
  if (!prefs || !writing) return <div className="grid min-h-dvh place-items-center"><Mascot pose="explore" size={96} label={t('common.loading')} /></div>;

  const patch = (p: Partial<Preferences>) => setPrefs((x) => ({ ...x!, ...p }));
  const firstName = (passport?.profile.firstName || me?.user.name || '').trim().split(' ')[0];
  const hasCv = cvState === 'done' || (passport?.experiences.length || 0) > 0;
  const pose = poseFor(step, reading, !!draft);
  const say =
    step === 3 && reading ? t('onboarding.say.reading')
    : step === 3 && draft ? t('onboarding.say.review', { n: draft.experiences.length })
    : step === 4 && hasCv ? t('onboarding.say4cv')
    : step === 7 ? (firstName ? t('onboarding.say7', { name: firstName }) : t('onboarding.say7anon'))
    : t(`onboarding.say${step}`);

  // Suggestions from the CV first (real titles), then common families.
  const cvRoles = Array.from(new Set((passport?.experiences || []).map((e) => e.title.trim()).filter(Boolean))).slice(0, 3);
  const customRoles = prefs.roles.filter((r) => !cvRoles.some((c) => c.toLowerCase() === r.toLowerCase()) && !ROLES.some((x) => x.v.toLowerCase() === r.toLowerCase()));
  const customCities = prefs.locations.filter((c) => !has(CITIES, c));

  const canNext =
    step === 2 ? !!goal
    : step === 4 ? prefs.roles.length > 0 || hasCv
    : step === 5 ? prefs.locations.length > 0 || prefs.remote === 'remote'
    : step === 6 ? prefs.contracts.length > 0
    : true;

  let footer: ReactNode = null;
  if (step === 1) footer = <Button full size="lg" onClick={() => go(2)} icon={<Icon name="arrowRight" size={18} />}>{t('onboarding.helloCta')}</Button>;
  if (step === 2) footer = <Button full size="lg" loading={busy} disabled={!canNext} onClick={() => saveAndNext(async () => {
    await api.patch('/api/profile/onboarding', { goal });
    const pre = goal ? CONTRACT_FOR_GOAL[goal] : undefined;
    if (pre && !prefs.contracts.length) await savePrefs({ contracts: pre });
  })}>{t('common.continue')}</Button>;
  if (step === 3 && !draft && !reading) footer = <Button full size="lg" variant={hasCv ? 'primary' : 'secondary'} onClick={() => { if (!hasCv) setCvState('skipped'); go(4); }}>{hasCv ? t('common.continue') : t('onboarding.cvLater')}</Button>;
  if (step === 4) footer = <Button full size="lg" loading={busy} disabled={!canNext} onClick={() => saveAndNext(() => savePrefs({ roles: prefs.roles, sectors: prefs.sectors }))}>{t('common.continue')}</Button>;
  if (step === 5) footer = <Button full size="lg" loading={busy} disabled={!canNext} onClick={() => saveAndNext(() => savePrefs({ locations: prefs.locations, remote: prefs.remote }))}>{t('common.continue')}</Button>;
  if (step === 6) footer = <Button full size="lg" loading={busy} disabled={!canNext} onClick={() => saveAndNext(() => savePrefs({ contracts: prefs.contracts }))}>{t('common.continue')}</Button>;
  if (step === 7) footer = <Button full size="lg" loading={busy} onClick={finish} icon={<Icon name="arrowRight" size={18} />}>{t('onboarding.firstCta')}</Button>;

  const variants = {
    enter: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * 28 }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * -28 }),
  };
  const title = (text: string, sub?: string) => (
    <>
      <h1 ref={headingRef} tabIndex={-1} id={`step-${step}`} className="t-h1 outline-none">{text}</h1>
      {sub && <p className="mt-4 max-w-[48ch] text-[15.5px] leading-relaxed text-muted">{sub}</p>}
    </>
  );

  const recap: [string, string][] = [];
  if (goal && step > 2) recap.push([t('onboarding.recapGoal'), t(`onboarding.goal.${goal}`)]);
  if (step > 3) recap.push([t('onboarding.recapCv'), hasCv ? t('onboarding.recapCvDone') : t('onboarding.recapCvSkipped')]);
  if (step > 4 && prefs.roles.length) recap.push([t('onboarding.recapRoles'), prefs.roles.join(', ')]);
  if (step > 5) recap.push([t('onboarding.recapPlace'), [...prefs.locations, t(`settings.remote.${prefs.remote}`)].join(' · ')]);
  if (step > 6 && prefs.contracts.length) recap.push([t('onboarding.recapContract'), prefs.contracts.map((c) => t(`settings.contract.${c}`)).join(', ')]);

  const showAside = step > 1;

  return (
    <div className={clsx('min-h-dvh bg-bg', showAside && 'lg:grid lg:grid-cols-[minmax(340px,38%)_1fr]')}>
      {/* Desktop: Lumo's side of the conversation, and what you've told it so far */}
      {showAside && (
        <aside className="sticky top-0 hidden h-dvh flex-col justify-between overflow-y-auto border-r border-line bg-raised/60 p-10 lg:flex">
          <Wordmark className="!text-[22px]" />
          <div className="py-8">
            <LumoSays pose={pose} size={168} align="center" className="mx-auto">{say}</LumoSays>
          </div>
          <div className="min-h-[120px]">
            {recap.length > 0 && (
              <>
                <p className="t-label mb-2">{t('onboarding.recapTitle')}</p>
                <dl className="border-t border-line">
                  {recap.map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[90px_1fr] gap-3 border-b border-line py-2.5 text-[14px]">
                      <dt className="text-muted">{k}</dt>
                      <dd className="min-w-0 truncate font-medium" title={v}>{v}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </div>
        </aside>
      )}

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-20 border-b border-line bg-bg" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="mx-auto flex h-14 max-w-xl items-center gap-2 px-4">
            {step > 1 && step < TOTAL ? (
              <button type="button" aria-label={t('common.back')} onClick={() => (draft && step === 3 ? setDraft(null) : go(step - 1))} className="-ml-2 grid h-11 w-11 place-items-center rounded-[10px] hover:bg-ink/5">
                <Icon name="arrowLeft" size={20} />
              </button>
            ) : (
              <span className={clsx(showAside && 'lg:invisible')}><Wordmark className="!text-[20px]" /></span>
            )}
            <div className="flex flex-1 justify-center">{step > 1 && <StepDots step={step - 1} total={TOTAL - 1} label={t('onboarding.step', { n: step - 1, total: TOTAL - 1 })} />}</div>
            {step === 1 ? (
              <button type="button" onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')} lang={locale === 'fr' ? 'en' : 'fr'} className="-mr-2 grid h-11 min-w-11 place-items-center rounded-[10px] px-2 font-mono text-[12px] text-muted hover:text-ink" aria-label={locale === 'fr' ? 'Switch to English' : 'Passer en français'}>{locale === 'fr' ? 'EN' : 'FR'}</button>
            ) : step < TOTAL ? (
              <button type="button" onClick={skipAll} className="-mr-2 h-11 rounded-[10px] px-3 text-[13px] font-semibold text-muted hover:text-ink">{t('onboarding.skipForNow')}</button>
            ) : <span className="w-11" />}
          </div>
        </header>

        <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-10 pt-6 sm:pt-10 lg:pt-14">
          {/* Mobile/tablet: Lumo opens each step with one line */}
          {step > 1 && <div className="mb-6 lg:hidden"><LumoSays pose={pose} size={72}>{say}</LumoSays></div>}

          <AnimatePresence mode="wait" custom={dir} initial={false}>
            <motion.section key={`${step}-${!!draft}`} custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }} aria-labelledby={`step-${step}`}>
              {step === 1 && <Hello headingRef={headingRef} />}

              {step === 2 && (
                <div>
                  {title(t('onboarding.goalTitle'), t('onboarding.goalMulti'))}
                  <CardGroup label={t('onboarding.goalTitle')} className="mt-6" cols={1}>
                    {GOALS.map((g) => <OptionCard key={g} on={goal === g} onClick={() => { setGoal(g); haptic(6); }} title={t(`onboarding.goal.${g}`)} sub={t(`onboarding.goal.${g}.d`)} />)}
                  </CardGroup>
                </div>
              )}

              {step === 3 && (
                <div>
                  {title(draft ? t('onboarding.reviewTitle') : t('onboarding.cvTitle'), !draft && !reading ? t('onboarding.cvWhy') : undefined)}
                  <div className="mt-6">
                    {draft ? (
                      <DraftReview draft={draft} passport={passport} onCancel={() => setDraft(null)} onSaved={(p) => { setPassport(p); setDraft(null); setCvState('done'); go(4); }} />
                    ) : (
                      <ImportPanel
                        onReading={setReading}
                        onDraft={setDraft}
                        onManual={() => setDraft({ profile: { ...(passport?.profile || {}) }, experiences: [], education: [], skills: [], languages: [], items: [], engine: 'local-engine', warnings: [] })}
                      />
                    )}
                  </div>
                </div>
              )}

              {step === 4 && (
                <div>
                  {title(t('onboarding.rolesTitle'), t('onboarding.rolesWhy'))}
                  {cvRoles.length > 0 && (
                    <>
                      <p className="t-label mb-2 mt-6">{t('onboarding.rolesFromCv')}</p>
                      <CardGroup label={t('onboarding.rolesFromCv')}>
                        {cvRoles.map((r) => <OptionCard key={r} compact on={has(prefs.roles, r)} onClick={() => patch({ roles: toggle(prefs.roles, r) })} title={r} />)}
                      </CardGroup>
                    </>
                  )}
                  <p className="t-label mb-2 mt-6">{t('onboarding.rolesCommon')}</p>
                  <CardGroup label={t('onboarding.rolesCommon')}>
                    {ROLES.map((r) => <OptionCard key={r.v} compact on={has(prefs.roles, r.v)} onClick={() => patch({ roles: toggle(prefs.roles, r.v) })} title={r[locale]} />)}
                    {customRoles.map((r) => <OptionCard key={r} compact on onClick={() => patch({ roles: toggle(prefs.roles, r) })} title={r} />)}
                  </CardGroup>
                  <AddOwn label={t('onboarding.roleAdd')} placeholder={t('onboarding.roleAddPh')} addLabel={t('onboarding.add')} onAdd={(v) => !has(prefs.roles, v) && patch({ roles: [...prefs.roles, v] })} />
                  <div className="mt-10 border-t border-line pt-6">
                    <h2 className="t-h3">{t('onboarding.sectorsTitle')} <span className="ml-1 font-sans text-[12px] font-normal normal-case tracking-normal text-muted">{t('onboarding.sectorsOptional')}</span></h2>
                    <div role="group" aria-label={t('onboarding.sectorsTitle')} className="mt-3 flex flex-wrap gap-2">
                      {SECTORS.map((s) => (
                        <button key={s.v} type="button" aria-pressed={has(prefs.sectors, s.v)} onClick={() => patch({ sectors: toggle(prefs.sectors, s.v) })} className="chip !min-h-[44px] !px-3.5 !text-[14px]">
                          {locale === 'fr' ? s.v : s.en}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 5 && (
                <div>
                  {title(t('onboarding.placeTitle'), t('onboarding.placeWhy'))}
                  <CardGroup label={t('onboarding.placeTitle')} cols={3} className="mt-6">
                    {[...CITIES, ...customCities].map((c) => <OptionCard key={c} compact on={has(prefs.locations, c)} onClick={() => patch({ locations: toggle(prefs.locations, c) })} title={c} />)}
                  </CardGroup>
                  <AddOwn label={t('onboarding.cityAdd')} placeholder={t('onboarding.cityAddPh')} addLabel={t('onboarding.add')} onAdd={(v) => !has(prefs.locations, v) && patch({ locations: [...prefs.locations, v] })} />
                  <div className="mt-10 border-t border-line pt-6">
                    <h2 className="t-h3">{t('onboarding.remoteTitle')}</h2>
                    <div className="mt-3 overflow-x-auto scrollbar-none">
                      <Segmented label={t('onboarding.remoteTitle')} value={prefs.remote} onChange={(remote) => patch({ remote })} options={(['any', 'onsite', 'hybrid', 'remote'] as const).map((r) => ({ value: r, label: t(`settings.remote.${r}`) }))} />
                    </div>
                  </div>
                </div>
              )}

              {step === 6 && (
                <div>
                  {title(t('onboarding.contractTitle'), t('onboarding.contractWhy'))}
                  <CardGroup label={t('onboarding.contractTitle')} className="mt-6">
                    {CONTRACTS.map((c) => <OptionCard key={c} on={prefs.contracts.includes(c)} onClick={() => patch({ contracts: toggle(prefs.contracts, c) })} title={t(`settings.contract.${c}`)} />)}
                  </CardGroup>
                </div>
              )}

              {step === 7 && (
                <div>
                  <Ready headingRef={headingRef} />
                  <div className="mt-10 rounded-[18px] border border-line bg-surface p-5">
                    <p className="t-label">{t('onboarding.laterTitle')}</p>
                    <p className="mt-2 text-[15px] leading-relaxed">{t('onboarding.laterBody')}</p>
                    <Fold label={t('onboarding.laterFold')}>
                      <label className="block">
                        <span className="label">{t('onboarding.salaryTitle')}</span>
                        <span className="flex items-center gap-2">
                          <input
                            inputMode="numeric"
                            className="field max-w-[200px] scroll-mb-36 tabular"
                            value={prefs.salaryMin ?? ''}
                            placeholder="45000"
                            onChange={(e) => { const raw = e.target.value.replace(/\D/g, ''); patch({ salaryMin: raw === '' ? null : Number(raw) }); setExtrasDirty(true); }}
                          />
                          <span className="text-[14px] font-semibold text-muted">{prefs.salaryCurrency || 'EUR'}</span>
                        </span>
                        <span className="mt-1.5 block text-[12.5px] text-muted">{t('onboarding.salaryHint')}</span>
                      </label>
                      <p className="label mt-6">{t('onboarding.styleTitle')}</p>
                      <StyleCards value={writing.style} onChange={(style) => { setWriting((w) => ({ ...w!, style })); setExtrasDirty(true); }} />
                    </Fold>
                  </div>
                </div>
              )}
            </motion.section>
          </AnimatePresence>
          {!canNext && step !== 1 && step !== 3 && step !== 7 && <p className="sr-only" aria-live="polite">{t('onboarding.needOne')}</p>}
        </main>

        {footer && (
          <div className="sticky bottom-0 z-20 border-t border-line bg-bg">
            <div className="mx-auto max-w-xl px-4 pt-3" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>{footer}</div>
          </div>
        )}
      </div>
    </div>
  );
}

/** First appearance: Lumo pops in, then says hello word by word. */
function Hello({ headingRef }: { headingRef: RefObject<HTMLHeadingElement> }) {
  const { t, locale, setLocale } = useI18n();
  const reduce = useReducedMotion();
  const words = t('onboarding.hello').split(' ');
  return (
    <div className="flex flex-col items-center pt-2 text-center sm:pt-6">
      <motion.div
        initial={reduce ? false : { opacity: 0, scale: 0.6, y: 40, rotate: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 160, damping: 14, delay: 0.1 }}
      >
        <Mascot pose="wave" size={196} label="Lumo" />
      </motion.div>
      <h1 ref={headingRef} tabIndex={-1} id="step-1" className="t-say mt-4 max-w-[22ch] text-balance outline-none">
        <span className="sr-only">{t('onboarding.hello')}</span>
        <span aria-hidden>
          {words.map((w, i) => (
            <Fragment key={i}>
              <motion.span className="inline-block" initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 + i * 0.045, duration: 0.2 }}>{w}</motion.span>{' '}
            </Fragment>
          ))}
        </span>
      </h1>
      <motion.div initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.55 + words.length * 0.045 + 0.1 }} className="w-full">
        <p className="mx-auto mt-5 max-w-[36ch] text-[15.5px] text-muted">{t('onboarding.helloBody')}</p>
        <ol className="mx-auto mt-8 max-w-sm border-t border-line text-left">
          {[t('onboarding.promise1'), t('onboarding.promise2'), t('onboarding.promise3')].map((p, i) => (
            <li key={p} className="flex items-baseline gap-4 border-b border-line py-3">
              <span className="font-mono text-[11px] text-accent-ink">0{i + 1}</span>
              <span className="text-[15.5px] font-medium">{p}</span>
            </li>
          ))}
        </ol>
        <div className="mt-8 flex justify-center">
          <Segmented label={t('onboarding.appLanguage')} value={locale} onChange={(l) => setLocale(l)} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} />
        </div>
      </motion.div>
    </div>
  );
}

/** Last step: the real search is running (POST /api/jobs/refresh was just sent). */
function Ready({ headingRef }: { headingRef: RefObject<HTMLHeadingElement> }) {
  const { t } = useI18n();
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setPhase(1), 2400);
    return () => clearTimeout(id);
  }, []);
  return (
    <div>
      <h1 ref={headingRef} tabIndex={-1} id="step-7" className="t-h1 outline-none">
        <span className="block">{t('onboarding.readyTitleA')}</span>
        <span className="block text-accent-ink">{t('onboarding.readyTitleB')}</span>
      </h1>
      <p className="mt-4 max-w-[44ch] text-[15.5px] leading-relaxed text-muted">{t('onboarding.readyBody')}</p>
      <p className="mt-4 inline-flex items-center gap-2 text-[13.5px] font-semibold text-accent-ink" aria-live="polite">
        <span className={clsx('h-1.5 w-1.5 rounded-full bg-accent', !phase && 'animate-pulse')} />
        {phase ? t('onboarding.finishing') : t('onboarding.scanning')}
      </p>
    </div>
  );
}
