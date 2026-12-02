import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import type { Goal, Passport, Preferences, WritingPrefs } from '@shared/types';
import { BRAND } from '@shared/brand';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Segmented, Loading, ErrorState, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot, type Pose } from '@/components/Mascot';
import { haptic } from '@/lib/haptics';
import { ImportPanel, DraftReview, type CvDraft } from '@/features/passport/Import';
import { PreferencesForm, StyleCards, SamplesEditor, AppPrefsForm } from '@/features/passport/PrefsForms';
import { LumoSays, StepDots, Fold } from '@/features/passport/brand';

const TOTAL = 7;
const GOALS: Goal[] = ['internship', 'apprenticeship', 'first_job', 'switch_company', 'grow', 'reconversion', 'explore'];

/** What Lumo is doing at each step. */
function poseFor(step: number, reading: boolean, hasDraft: boolean): Pose {
  if (step === 1) return 'wave';
  if (step === 2) return 'idle';
  if (step === 3) return reading ? 'analyze' : hasDraft ? 'prepare' : 'idle';
  if (step === 4) return 'explore';
  if (step === 5) return 'write';
  if (step === 6) return 'wait';
  return 'explore';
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
  const [name, setName] = useState(me?.user.name || '');
  const [draft, setDraft] = useState<CvDraft | null>(null);
  const [reading, setReading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    setLoadError(false);
    try {
      const [p, w, pp] = await Promise.all([api.get<Preferences>('/api/preferences'), api.get<WritingPrefs>('/api/writing'), api.get<Passport>('/api/passport')]);
      setPrefs(p);
      setWriting(w);
      setPassport(pp);
      setGoal(pp.profile.goal);
    } catch {
      setLoadError(true);
    }
  };
  useEffect(() => { load(); }, []);

  const go = async (next: number) => {
    setDir(next > step ? 1 : -1);
    setStep(next);
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    api.patch('/api/profile/onboarding', { step: Math.max(0, next - 1) }).catch(() => {});
  };

  const saveAndNext = async (fn?: () => Promise<any>) => {
    setBusy(true);
    try {
      if (fn) await fn();
      haptic(8);
      await go(step + 1);
    } catch {
      toast.push({ title: t('common.error'), body: t('common.errorHint'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  // Last step: start the first search right away, then hand over to Discover.
  const kicked = useRef(false);
  useEffect(() => {
    if (step !== TOTAL || kicked.current) return;
    kicked.current = true;
    api.post('/api/jobs/refresh').catch(() => {});
  }, [step]);
  const finish = async () => {
    setBusy(true);
    try {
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
  if (!prefs || !writing) return (
    <div className="grid min-h-dvh place-items-center"><Mascot pose="explore" size={96} label={t('common.loading')} /></div>
  );

  const patchPrefs = (p: Partial<Preferences>) => setPrefs((x) => ({ ...x!, ...p }));
  const patchWriting = (p: Partial<WritingPrefs>) => setWriting((x) => ({ ...x!, ...p }));
  const firstName = (name || me?.user.name || '').trim().split(' ')[0];
  const pose = poseFor(step, reading, !!draft);
  const say =
    step === 3 && reading ? t('onboarding.say.reading')
    : step === 3 && draft ? t('onboarding.say.review', { n: draft.experiences.length })
    : t(`onboarding.say.${step}`, { name: firstName });

  // Footer CTA per step (thumb zone)
  let footer: ReactNode = null;
  if (step === 1)
    footer = <Button full size="lg" loading={busy} disabled={!name.trim()} onClick={() => saveAndNext(() => api.patch('/api/me', { name: name.trim(), locale }).then(refresh))}>{t('onboarding.start')}</Button>;
  if (step === 2)
    footer = <Button full size="lg" loading={busy} disabled={!goal} onClick={() => saveAndNext(() => api.patch('/api/profile/onboarding', { goal }))}>{t('common.continue')}</Button>;
  if (step === 3 && !draft && !reading)
    footer = <Button full size="lg" variant="ghost" onClick={() => go(4)}>{t('onboarding.later')}</Button>;
  if (step === 4) footer = <Button full size="lg" loading={busy} onClick={() => saveAndNext(() => api.put('/api/preferences', prefs))}>{t('common.continue')}</Button>;
  if (step === 5) footer = <Button full size="lg" loading={busy} onClick={() => saveAndNext(() => api.put('/api/writing', { style: writing.style }))}>{t('common.continue')}</Button>;
  if (step === 6) footer = <Button full size="lg" loading={busy} onClick={() => saveAndNext(() => api.put('/api/writing', { cvLength: writing.cvLength, cvTemplate: writing.cvTemplate, appLanguage: writing.appLanguage, personalization: writing.personalization, coverLetter: writing.coverLetter, vocabAdaptation: writing.vocabAdaptation, neverShare: writing.neverShare, salaryRule: writing.salaryRule, allowedDocs: writing.allowedDocs }))}>{t('onboarding.rulesCta')}</Button>;
  if (step === 7) footer = <Button full size="lg" loading={busy} onClick={finish} icon={<Icon name="arrowRight" size={18} />}>{t('onboarding.firstCta')}</Button>;

  const variants = {
    enter: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * 32 }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * -32 }),
  };
  const stepTitles = [1, 2, 3, 4, 5, 6, 7].map((i) => t(`onboarding.nav.${i}`));

  return (
    <div className="min-h-dvh bg-bg lg:grid lg:grid-cols-[minmax(360px,42%)_1fr]" ref={topRef}>
      {/* ── Desktop: Lumo's side of the conversation, on bordeaux ── */}
      <aside className="sticky top-0 hidden h-dvh flex-col justify-between overflow-hidden bg-plum p-10 text-on-plum lg:flex">
        <span className="font-wordmark text-[30px] leading-none">{BRAND.name.toLowerCase()}</span>
        <div>
          <LumoSays pose={pose} size={200} tone="plum" sticker align="center" className="mx-auto">{say}</LumoSays>
        </div>
        <ol className="space-y-1.5">
          {stepTitles.map((s, i) => (
            <li key={s} className={clsx('flex items-center gap-3 text-[14px] transition-opacity', i + 1 === step ? 'opacity-100' : i + 1 < step ? 'opacity-60' : 'opacity-35')}>
              <span className={clsx('grid h-6 w-6 place-items-center rounded-full font-display text-[11px] font-bold', i + 1 < step ? 'bg-on-plum text-plum' : i + 1 === step ? 'bg-accent text-on-accent' : 'ring-1 ring-on-plum/40')}>
                {i + 1 < step ? <Icon name="check" size={13} strokeWidth={2.8} /> : i + 1}
              </span>
              <span className={i + 1 === step ? 'font-semibold' : ''}>{s}</span>
            </li>
          ))}
        </ol>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 bg-bg/90 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
            {step > 1 && step < TOTAL ? (
              <button aria-label={t('common.back')} onClick={() => (draft && step === 3 ? setDraft(null) : go(step - 1))} className="-ml-2 grid h-11 w-11 place-items-center rounded-full hover:bg-ink/5">
                <Icon name="arrowLeft" size={20} />
              </button>
            ) : (
              <span className="font-wordmark text-[22px] leading-none lg:invisible">{BRAND.name.toLowerCase()}</span>
            )}
            <div className="flex flex-1 justify-center"><StepDots step={step} total={TOTAL} label={t('onboarding.step', { n: step, total: TOTAL })} /></div>
            {step < TOTAL ? (
              <button onClick={skipAll} className="-mr-2 h-11 rounded-full px-3 text-[13px] font-semibold text-muted hover:text-ink">{t('onboarding.skipAll')}</button>
            ) : <span className="w-11" />}
          </div>
        </header>

        <main className="mx-auto max-w-xl px-4 pb-40 pt-4 sm:pt-8 lg:pt-14">
          {/* Mobile: Lumo sits at the top of each step, one line. */}
          <div className="mb-6 lg:hidden">
            <LumoSays pose={pose} size={76}>{say}</LumoSays>
          </div>

          <AnimatePresence mode="wait" custom={dir} initial={false}>
            <motion.section key={`${step}-${!!draft}`} custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }} aria-labelledby={`step-${step}`}>
              {step === 1 && (
                <div>
                  <h1 id="step-1" className="font-display text-[40px] font-extrabold leading-[0.98] tracking-[-0.005em] sm:text-[56px]">
                    {t('onboarding.helloA')} <span className="font-serif font-medium italic text-accent-ink">{t('onboarding.helloB')}</span>
                  </h1>
                  <p className="mt-4 max-w-md text-[16px] leading-relaxed text-muted">{t('onboarding.welcomeBody')}</p>
                  <ol className="mt-8 grid gap-0 border-y border-ink/15">
                    {[t('onboarding.promise1'), t('onboarding.promise2'), t('onboarding.promise3')].map((p, i) => (
                      <li key={i} className="flex items-baseline gap-4 border-b border-ink/10 py-3 last:border-0">
                        <span className="font-display text-[13px] font-bold tabular text-accent-ink">0{i + 1}</span>
                        <span className="text-[16px] font-semibold">{p}</span>
                      </li>
                    ))}
                  </ol>
                  <div className="mt-8 space-y-6">
                    <label className="block">
                      <span className="label">{t('onboarding.yourName')}</span>
                      <input className="field !text-[18px] !font-semibold" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder={t('onboarding.namePh')} />
                    </label>
                    <div>
                      <p className="label">{t('onboarding.appLanguage')}</p>
                      <Segmented label={t('onboarding.appLanguage')} value={locale} onChange={(l) => setLocale(l)} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} />
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div>
                  <h1 id="step-2" className="font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.005em] sm:text-[44px]">{t('onboarding.goalTitle')}</h1>
                  <div role="radiogroup" aria-label={t('onboarding.goalTitle')} className="mt-6 border-t border-ink/15">
                    {GOALS.map((g, i) => {
                      const on = goal === g;
                      return (
                        <button
                          key={g}
                          role="radio"
                          aria-checked={on}
                          onClick={() => { setGoal(g); haptic(6); }}
                          className={clsx('group flex w-full items-center gap-4 border-b border-ink/10 px-2 py-4 text-left transition-colors', on ? 'bg-ink text-bg' : 'hover:bg-ink/[0.04]')}
                        >
                          <span className={clsx('w-6 font-display text-[13px] font-bold tabular', on ? 'text-butter' : 'text-accent-ink')}>{String(i + 1).padStart(2, '0')}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-display text-[19px] font-bold leading-tight">{t(`onboarding.goal.${g}`)}</span>
                            <span className={clsx('mt-0.5 block font-serif text-[15px] italic', on ? 'text-bg/70' : 'text-muted')}>{t(`onboarding.goal.${g}.d`)}</span>
                          </span>
                          <span className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition', on ? 'border-butter bg-butter text-butter-ink' : 'border-ink/25')}>
                            {on && <Icon name="check" size={15} strokeWidth={2.8} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div>
                  <h1 id="step-3" className="font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.005em] sm:text-[44px]">
                    {draft ? t('onboarding.reviewTitle') : t('onboarding.importTitle')}
                  </h1>
                  {!draft && !reading && <p className="mt-3 text-[15px] text-muted">{t('onboarding.importWhy')}</p>}
                  <div className="mt-6">
                    {draft ? (
                      <DraftReview draft={draft} passport={passport} onCancel={() => setDraft(null)} onSaved={(p) => { setPassport(p); setDraft(null); go(4); }} />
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
                  <h1 id="step-4" className="font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.005em] sm:text-[44px]">{t('onboarding.prefsTitle')}</h1>
                  <p className="mt-3 text-[15px] text-muted">{t('onboarding.prefsWhy')}</p>
                  <div className="mt-4"><PreferencesForm value={prefs} onChange={patchPrefs} part="essentials" /></div>
                  <Fold label={t('onboarding.moreCriteria')}><PreferencesForm value={prefs} onChange={patchPrefs} part="more" /></Fold>
                </div>
              )}

              {step === 5 && (
                <div>
                  <h1 id="step-5" className="font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.005em] sm:text-[44px]">{t('onboarding.styleTitle')}</h1>
                  <p className="mt-3 text-[15px] text-muted">{t('onboarding.styleWhy')}</p>
                  <div className="mt-6"><StyleCards value={writing.style} onChange={(style) => patchWriting({ style })} /></div>
                  <Fold label={t('onboarding.samplesFold')}><SamplesEditor samples={writing.samples} onSaved={setWriting} /></Fold>
                </div>
              )}

              {step === 6 && (
                <div>
                  <h1 id="step-6" className="font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.005em] sm:text-[44px]">{t('onboarding.appTitle')}</h1>
                  <div className="mt-6 rounded-[22px] bg-plum p-6 text-on-plum">
                    <p className="font-display text-[24px] font-extrabold leading-tight">{t('onboarding.consentTitle')}</p>
                    <p className="mt-2 text-[15px] leading-relaxed opacity-80">{t('onboarding.consentBody')}</p>
                  </div>
                  <div className="mt-4"><AppPrefsForm value={writing} onChange={patchWriting} part="essentials" /></div>
                  <Fold label={t('onboarding.moreRules')}><AppPrefsForm value={writing} onChange={patchWriting} part="more" /></Fold>
                </div>
              )}

              {step === 7 && <FirstSelection />}
            </motion.section>
          </AnimatePresence>
        </main>

        {footer && (
          <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-bg via-bg/95 to-bg/0 lg:left-[max(360px,42%)]">
            <div className="mx-auto max-w-xl px-4 pb-4 pt-6">{footer}</div>
          </div>
        )}
      </div>
    </div>
  );
}

/** "Your first selection is coming": three paper cards being dealt while Lumo searches (real search is running). */
function FirstSelection() {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setPhase(1), 2400);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="flex flex-col items-start pt-2">
      <div className="relative h-52 w-full max-w-[320px]" aria-hidden>
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className={clsx('absolute left-4 top-6 h-40 w-56 rounded-[22px] p-5 shadow-card', i === 0 ? 'bg-surface ring-1 ring-line' : i === 1 ? 'bg-butter' : 'bg-accent')}
            initial={{ y: 30, opacity: 0, rotate: 0 }}
            animate={{ y: i * -8, x: i * 14, opacity: 1, rotate: reduce ? 0 : (1 - i) * -5 }}
            transition={{ delay: 0.12 * i, type: 'spring', stiffness: 220, damping: 22 }}
            style={{ zIndex: 3 - i }}
          >
            {i === 0 && (
              <>
                <div className="h-9 w-9 rounded-[11px] bg-raised" />
                <div className="mt-4 h-3 w-3/4 rounded-full bg-ink/15" />
                <div className="mt-2 h-3 w-1/2 rounded-full bg-ink/10" />
              </>
            )}
          </motion.div>
        ))}
      </div>
      <h1 id="step-7" className="mt-4 font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.005em] sm:text-[44px]">
        {t('onboarding.firstTitleA')} <span className="font-serif font-medium italic text-accent-ink">{t('onboarding.firstTitleB')}</span>
      </h1>
      <p className="mt-3 max-w-sm text-[15.5px] leading-relaxed text-muted">{t('onboarding.firstBody')}</p>
      <p className="mt-4 inline-flex items-center gap-2 text-[13px] font-semibold text-accent-ink" aria-live="polite">
        <span className={clsx('h-1.5 w-1.5 rounded-full bg-accent', !phase && 'animate-pulse')} />
        {phase ? t('onboarding.finishing') : t('onboarding.scanning')}
      </p>
    </div>
  );
}
