import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import type { Goal, Passport, Preferences, WritingPrefs } from '@shared/types';
import { BRAND } from '@shared/brand';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Input, ProgressBar, Segmented, Loading, ErrorState, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { AgentMark } from '@/components/Agent';
import { Wordmark } from '@/components/AppShell';
import { haptic } from '@/lib/haptics';
import { ImportPanel, DraftReview, type CvDraft } from '@/features/passport/Import';
import { PreferencesForm, StyleCards, SamplesEditor, AppPrefsForm } from '@/features/passport/PrefsForms';

const TOTAL = 7;
const GOALS: { g: Goal; icon: string; tone: string }[] = [
  { g: 'internship', icon: 'compass', tone: 'bg-lavender' },
  { g: 'apprenticeship', icon: 'refresh', tone: 'bg-surface' },
  { g: 'first_job', icon: 'flag', tone: 'bg-lime' },
  { g: 'switch_company', icon: 'arrowRight', tone: 'bg-surface' },
  { g: 'grow', icon: 'progress', tone: 'bg-surface' },
  { g: 'reconversion', icon: 'sparkle', tone: 'bg-lavender' },
  { g: 'explore', icon: 'discover', tone: 'bg-surface' },
];

function Why({ children }: { children: ReactNode }) {
  return (
    <p className="mt-3 flex items-start gap-2 text-[13.5px] leading-snug text-muted">
      <Icon name="info" size={16} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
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
    topRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    window.scrollTo({ top: 0 });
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

  // Step 7: kick off the scout, then finish.
  const [finishing, setFinishing] = useState(false);
  useEffect(() => {
    if (step !== TOTAL || finishing) return;
    setFinishing(true);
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

  if (loadError) return <div className="mx-auto max-w-lg px-4 pt-16"><ErrorState onRetry={load} /></div>;
  if (!prefs || !writing) return <div className="mx-auto max-w-lg px-4 pt-16"><Loading /></div>;

  const patchPrefs = (p: Partial<Preferences>) => setPrefs((x) => ({ ...x!, ...p }));
  const patchWriting = (p: Partial<WritingPrefs>) => setWriting((x) => ({ ...x!, ...p }));
  const firstName = (name || me?.user.name || '').split(' ')[0];

  // Footer CTA per step (thumb zone)
  let footer: ReactNode = null;
  if (step === 1)
    footer = <Button full size="lg" loading={busy} disabled={!name.trim()} onClick={() => saveAndNext(() => api.patch('/api/me', { name: name.trim(), locale }).then(refresh))}>{t('onboarding.start')}</Button>;
  if (step === 2)
    footer = <Button full size="lg" loading={busy} disabled={!goal} onClick={() => saveAndNext(() => api.patch('/api/profile/onboarding', { goal }))}>{t('common.continue')}</Button>;
  if (step === 3 && !draft)
    footer = <Button full size="lg" variant="ghost" onClick={() => go(4)}>{t('common.skip')}</Button>;
  if (step === 4) footer = <Button full size="lg" loading={busy} onClick={() => saveAndNext(() => api.put('/api/preferences', prefs))}>{t('common.continue')}</Button>;
  if (step === 5) footer = <Button full size="lg" loading={busy} onClick={() => saveAndNext(() => api.put('/api/writing', { style: writing.style }))}>{t('common.continue')}</Button>;
  if (step === 6) footer = <Button full size="lg" loading={busy} onClick={() => saveAndNext(() => api.put('/api/writing', { cvLength: writing.cvLength, cvTemplate: writing.cvTemplate, appLanguage: writing.appLanguage, personalization: writing.personalization, coverLetter: writing.coverLetter, vocabAdaptation: writing.vocabAdaptation, neverShare: writing.neverShare, salaryRule: writing.salaryRule, allowedDocs: writing.allowedDocs }))}>{t('common.continue')}</Button>;
  if (step === 7) footer = <Button full size="lg" loading={busy} onClick={finish} icon={<Icon name="arrowRight" size={18} />}>{t('onboarding.firstCta')}</Button>;

  const variants = {
    enter: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * 40 }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * -40 }),
  };

  return (
    <div className="min-h-dvh bg-bg" ref={topRef}>
      <header className="sticky top-0 z-20 border-b border-line/50 bg-bg/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
          {step > 1 && step < TOTAL ? (
            <button aria-label={t('common.back')} onClick={() => (draft && step === 3 ? setDraft(null) : go(step - 1))} className="-ml-2 grid h-10 w-10 place-items-center rounded-full hover:bg-ink/5">
              <Icon name="arrowLeft" size={20} />
            </button>
          ) : (
            <Wordmark className="text-[17px]" />
          )}
          <div className="flex-1">
            <ProgressBar value={(step / TOTAL) * 100} label={t('onboarding.step', { n: step, total: TOTAL })} tone="lime" className="!h-1.5" />
          </div>
          <span className="text-[12px] font-semibold tabular text-muted">{step}/{TOTAL}</span>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4 pb-40 pt-6 sm:pt-10">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.section key={step} custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }} aria-labelledby={`step-${step}`}>
            {step === 1 && (
              <div>
                <AgentMark state="idle" size={56} />
                <h1 id="step-1" className="display-xl mt-6 text-[40px] sm:text-[52px]">
                  {t('onboarding.welcomeTitle', { name: firstName || '👋' })}
                </h1>
                <p className="mt-4 text-[16px] leading-relaxed text-muted">{t('onboarding.welcomeBody')}</p>
                <ol className="mt-7 space-y-2.5">
                  {[t('onboarding.promise1'), t('onboarding.promise2'), t('onboarding.promise3')].map((p, i) => (
                    <li key={i} className="flex items-center gap-3">
                      <span className={clsx('grid h-8 w-8 place-items-center rounded-full font-display text-[14px] font-extrabold', i === 2 ? 'bg-ink text-bg' : i === 1 ? 'bg-lavender text-iris-ink' : 'bg-lime text-lime-ink')}>{i + 1}</span>
                      <span className="text-[15px] font-semibold">{p}</span>
                    </li>
                  ))}
                </ol>
                <div className="mt-8 space-y-5">
                  <Input label={t('onboarding.yourName')} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                  <div>
                    <p className="label">{t('onboarding.appLanguage')}</p>
                    <Segmented label={t('onboarding.appLanguage')} value={locale} onChange={(l) => setLocale(l)} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} />
                  </div>
                </div>
                <Why>{t('onboarding.welcomeWhy')}</Why>
              </div>
            )}

            {step === 2 && (
              <div>
                <h1 id="step-2" className="display-xl text-[34px] sm:text-[44px]">{t('onboarding.goalTitle')}</h1>
                <Why>{t('onboarding.goalWhy')}</Why>
                <div role="radiogroup" aria-label={t('onboarding.goalTitle')} className="mt-6 grid grid-cols-2 gap-2.5">
                  {GOALS.map(({ g, icon, tone }, i) => {
                    const on = goal === g;
                    return (
                      <button
                        key={g}
                        role="radio"
                        aria-checked={on}
                        onClick={() => { setGoal(g); haptic(6); }}
                        className={clsx('relative flex min-h-[124px] flex-col justify-between rounded-xl2 border-2 p-4 text-left transition-all active:scale-[0.98]', tone, on ? 'border-ink shadow-card' : 'border-transparent ring-1 ring-line/70 hover:ring-ink/25', i === GOALS.length - 1 && 'col-span-2 min-h-[88px]')}
                      >
                        <Icon name={icon} size={22} strokeWidth={2} />
                        <span>
                          <span className="block font-display text-[16px] font-bold leading-tight">{t(`onboarding.goal.${g}`)}</span>
                          <span className="mt-0.5 block text-[12.5px] leading-snug opacity-70">{t(`onboarding.goal.${g}.d`)}</span>
                        </span>
                        {on && <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-ink text-bg"><Icon name="check" size={14} strokeWidth={2.6} /></span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                <h1 id="step-3" className="display-xl text-[34px] sm:text-[44px]">{draft ? t('profile.draftTitle') : t('onboarding.importTitle')}</h1>
                {!draft && <Why>{t('onboarding.importWhy')}</Why>}
                <div className="mt-6">
                  {draft ? (
                    <DraftReview draft={draft} passport={passport} onCancel={() => setDraft(null)} onSaved={(p) => { setPassport(p); setDraft(null); go(4); }} />
                  ) : (
                    <ImportPanel onDraft={setDraft} onManual={() => setDraft({ profile: { ...(passport?.profile || {}) }, experiences: [], education: [], skills: [], languages: [], items: [], engine: 'local-engine', warnings: [] })} />
                  )}
                </div>
              </div>
            )}

            {step === 4 && (
              <div>
                <h1 id="step-4" className="display-xl text-[34px] sm:text-[44px]">{t('onboarding.prefsTitle')}</h1>
                <Why>{t('onboarding.prefsWhy')}</Why>
                <div className="mt-4">
                  <PreferencesForm value={prefs} onChange={patchPrefs} compact />
                </div>
              </div>
            )}

            {step === 5 && (
              <div>
                <h1 id="step-5" className="display-xl text-[34px] sm:text-[44px]">{t('onboarding.styleTitle')}</h1>
                <Why>{t('onboarding.styleWhy')}</Why>
                <div className="mt-6"><StyleCards value={writing.style} onChange={(style) => patchWriting({ style })} /></div>
                <div className="mt-8"><SamplesEditor samples={writing.samples} onSaved={setWriting} /></div>
              </div>
            )}

            {step === 6 && (
              <div>
                <h1 id="step-6" className="display-xl text-[34px] sm:text-[44px]">{t('onboarding.appTitle')}</h1>
                <Why>{t('onboarding.appWhy')}</Why>
                <div className="mt-6 flex items-start gap-3 rounded-xl2 bg-ink p-5 text-bg">
                  <Icon name="shield" size={22} className="mt-0.5 shrink-0 text-lime" />
                  <div>
                    <p className="font-display text-[17px] font-bold">{t('onboarding.consentTitle')}</p>
                    <p className="mt-1 text-[14px] leading-relaxed opacity-80">{t('onboarding.consentBody')}</p>
                  </div>
                </div>
                <div className="mt-4"><AppPrefsForm value={writing} onChange={patchWriting} /></div>
              </div>
            )}

            {step === 7 && <FirstSelection />}
          </motion.section>
        </AnimatePresence>
      </main>

      {footer && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-line/50 bg-bg/92 backdrop-blur-xl">
          <div className="mx-auto max-w-xl px-4 py-3">{footer}</div>
        </div>
      )}
    </div>
  );
}

function FirstSelection() {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setPhase(1), 2200);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="flex flex-col items-center pt-6 text-center">
      <div className="relative h-56 w-full max-w-[300px]">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className={clsx('absolute inset-x-6 top-4 h-44 rounded-[26px] p-5 text-left shadow-card ring-1 ring-line', i === 0 ? 'bg-surface' : i === 1 ? 'bg-lavender' : 'bg-lime')}
            initial={{ y: 40, opacity: 0, rotate: 0 }}
            animate={{ y: i * -10, opacity: 1, rotate: reduce ? 0 : (i - 1) * 4, scale: 1 - i * 0.04 }}
            transition={{ delay: 0.15 * i, type: 'spring', stiffness: 200, damping: 20 }}
            style={{ zIndex: 3 - i }}
          >
            {i === 0 && (
              <>
                <div className="h-10 w-10 rounded-[12px] bg-raised" />
                <div className="mt-4 h-3 w-3/4 rounded-full bg-ink/15" />
                <div className="mt-2 h-3 w-1/2 rounded-full bg-ink/10" />
                <div className="mt-5 flex gap-1.5"><span className="h-6 w-16 rounded-full bg-lavender" /><span className="h-6 w-12 rounded-full bg-raised" /></div>
              </>
            )}
          </motion.div>
        ))}
        <AgentMark state={phase ? 'waiting' : 'searching'} size={48} className="absolute -bottom-2 left-1/2 z-10 -translate-x-1/2" label="" />
      </div>
      <h1 id="step-7" className="display-xl mt-8 text-[34px] sm:text-[44px]">{t('onboarding.firstTitle')}</h1>
      <p className="mt-3 max-w-sm text-[15.5px] leading-relaxed text-muted">{t('onboarding.firstBody')}</p>
      <p className="mt-4 text-[13px] font-semibold text-iris-ink" aria-live="polite">{phase ? t('onboarding.finishing') : t('onboarding.scanning')}</p>
      <p className="sr-only">{BRAND.name}</p>
    </div>
  );
}
