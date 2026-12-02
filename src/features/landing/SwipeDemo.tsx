import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { Button, Checkbox, Segmented } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot, type Pose } from '@/components/Mascot';
import { CtaLink } from './CtaLink';

/**
 * Landing demo — the whole promise in four moves, played by the visitor:
 * Lumo finds an offer → tailors the CV (before/after) → the visitor ticks an EMPTY box and authorizes → simulated send.
 * Everything here is fictional and labelled « Démo — rien n'est envoyé ». No request ever leaves this component.
 */

type L = { fr: string; en: string };
interface Offer {
  company: string; initial: string; title: L; meta: L; pay?: string; why: L; mission: L;
  cv: { before: L; after: L; reason: L }[];
}

const OFFERS: Offer[] = [
  {
    company: 'Atelier Nova', initial: 'N',
    title: { fr: 'Chef·fe de projet digital', en: 'Digital project manager' },
    meta: { fr: 'Paris · CDI · Hybride', en: 'Paris · Permanent · Hybrid' }, pay: '45–52 k€',
    mission: { fr: 'Piloter la refonte de l\'inscription des commerçants, de la discovery au lancement.', en: 'Lead the merchant sign-up redesign, from discovery to launch.' },
    why: { fr: 'Tu as déjà piloté une refonte de parcours, et l\'offre parle de SQL.', en: 'You\'ve already led a journey redesign, and the offer mentions SQL.' },
    cv: [
      { before: { fr: 'Chargée de projet web', en: 'Web project officer' }, after: { fr: 'Cheffe de projet digital · parcours & conversion', en: 'Digital project manager · journeys & conversion' }, reason: { fr: 'Titre aligné sur l\'annonce', en: 'Title aligned with the offer' } },
      { before: { fr: 'Participation à la refonte du site', en: 'Took part in the website redesign' }, after: { fr: 'Pilotage de la refonte de l\'inscription, de la discovery au lancement', en: 'Led the sign-up redesign, from discovery to launch' }, reason: { fr: 'Ton rôle réel, dit plus clairement', en: 'Your actual role, said more clearly' } },
      { before: { fr: 'Bonne maîtrise des outils', en: 'Good command of tools' }, after: { fr: 'SQL, Looker, Jira', en: 'SQL, Looker, Jira' }, reason: { fr: 'Compétences de ton profil citées dans l\'offre', en: 'Skills from your profile named in the offer' } },
    ],
  },
  {
    company: 'Helio', initial: 'H',
    title: { fr: 'Data analyst produit', en: 'Product data analyst' },
    meta: { fr: 'Lyon · CDI', en: 'Lyon · Permanent' },
    mission: { fr: 'Construire les tableaux de bord de la flotte de vélos et guider les choix produit.', en: 'Build the bike-fleet dashboards and guide product decisions.' },
    why: { fr: 'SQL et tableaux de bord : c\'est déjà ton quotidien.', en: 'SQL and dashboards: already your daily bread.' },
    cv: [
      { before: { fr: 'Chargée de projet web', en: 'Web project officer' }, after: { fr: 'Chargée de projet web · analyse & tableaux de bord', en: 'Web project officer · analytics & dashboards' }, reason: { fr: 'Ce que tu faisais vraiment, mis en avant', en: 'What you actually did, brought forward' } },
      { before: { fr: 'Suivi des indicateurs', en: 'KPI follow-up' }, after: { fr: 'Tableaux de bord Looker suivis chaque semaine par l\'équipe produit', en: 'Looker dashboards used weekly by the product team' }, reason: { fr: 'Précision tirée de ton profil', en: 'Detail taken from your profile' } },
      { before: { fr: 'Bonne maîtrise des outils', en: 'Good command of tools' }, after: { fr: 'SQL, Looker, Google Sheets', en: 'SQL, Looker, Google Sheets' }, reason: { fr: 'Compétences de ton profil citées dans l\'offre', en: 'Skills from your profile named in the offer' } },
    ],
  },
];

const STEP_POSE: Pose[] = ['explore', 'write', 'wait', 'send'];

export function SwipeDemo() {
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const [stage, setStage] = useState(0);
  const [offerIdx, setOfferIdx] = useState(0);
  const [view, setView] = useState<'before' | 'after'>('after');
  const [checked, setChecked] = useState(false);
  const [sendStep, setSendStep] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  const hintId = useId();
  const offer = OFFERS[offerIdx];

  // Simulated sending: three lines tick by, then the "simulated" receipt. Nothing leaves the page.
  useEffect(() => {
    if (stage !== 3 || sendStep >= 3) return;
    const id = setTimeout(() => setSendStep((s) => s + 1), reduce ? 250 : 850);
    return () => clearTimeout(id);
  }, [stage, sendStep, reduce]);

  // Move focus to the new panel so keyboard and screen-reader users follow the story.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    panelRef.current?.focus({ preventScroll: true });
  }, [stage]);

  const restart = () => { setStage(0); setChecked(false); setSendStep(0); setView('after'); setOfferIdx((i) => (i + 1) % OFFERS.length); };
  const done = stage === 3 && sendStep >= 3;
  const say = stage === 0 ? t('landing.demoSay1') : stage === 1 ? t('landing.demoSay2') : stage === 2 ? t('landing.demoSay3') : done ? t('landing.demoSay5') : t('landing.demoSay4');
  const pose: Pose = done ? 'celebrate' : STEP_POSE[stage];
  const steps = [t('landing.demoS1'), t('landing.demoS2'), t('landing.demoS3'), t('landing.demoS4')];
  const fade = reduce ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -6 } };

  return (
    <div className="overflow-hidden rounded-[24px] border-[1.5px] border-ink bg-surface">
      {/* Hazard tape: this is a demonstration, always visible. */}
      <div className="flex items-center justify-between gap-3 border-b-[1.5px] border-ink bg-butter px-4 py-2 text-butter-ink">
        <p className="font-mono text-[11px] uppercase tracking-[0.12em]"><span aria-hidden className="mr-2 inline-block h-2 w-2 rounded-full bg-ink align-middle" />{t('landing.demoBadge')}</p>
        <p className="hidden font-mono text-[11px] uppercase tracking-[0.12em] sm:block" aria-hidden>{t('landing.demoStep', { n: stage + 1 })}</p>
      </div>

      <div className="grid md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        {/* Lumo's side: who's talking + where we are */}
        <div className="flex flex-col gap-5 border-b border-line p-5 sm:p-6 md:border-b-0 md:border-r">
          <div className="flex items-center gap-3 md:flex-col md:items-start">
            <Mascot pose={pose} size={reduce ? 96 : 112} className="md:!h-[150px] md:!w-[150px]" />
            <AnimatePresence mode="wait">
              <motion.p key={say} {...fade} transition={{ duration: 0.2 }} aria-live="polite" className="t-say !text-[19px] sm:!text-[22px]">{say}</motion.p>
            </AnimatePresence>
          </div>
          <ol className="mt-auto grid grid-cols-4 gap-1.5 md:grid-cols-1 md:gap-0" aria-label={t('landing.demoStep', { n: stage + 1 })}>
            {steps.map((s, i) => (
              <li key={s} aria-current={i === stage ? 'step' : undefined} className={clsx('md:flex md:items-center md:gap-3 md:border-t md:border-line md:py-2.5', i > stage && 'opacity-45')}>
                <span className={clsx('block h-1 rounded-full md:hidden', i <= stage ? 'bg-accent' : 'bg-ink/15')} aria-hidden />
                <span className="sr-only md:not-sr-only md:font-mono md:text-[11px] md:text-muted">0{i + 1}</span>
                <span className={clsx('sr-only md:not-sr-only md:text-[14px]', i === stage && 'md:font-semibold')}>{s}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* The visitor's side: one action per stage */}
        <div ref={panelRef} tabIndex={-1} className="min-h-[420px] p-5 outline-none sm:p-6" aria-label={steps[stage]} role="group">
          {/* No exit phase: the Segmented's shared layout would hold an exit animation open. Each stage just fades in. */}
          <motion.div key={`${stage}-${offerIdx}`} initial={fade.initial} animate={fade.animate} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}>
              {stage === 0 && (
                <div>
                  <article className="rounded-[18px] border border-line bg-bg">
                    <div className="flex items-center gap-3 border-b border-line px-4 py-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-ink font-display text-[18px] font-bold text-bg" aria-hidden>{offer.initial}</span>
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold">{offer.company}</p>
                        <p className="t-label !text-[10px]">{t('landing.demoSource')} · {t('landing.example')}</p>
                      </div>
                    </div>
                    <div className="px-4 py-4">
                      <h3 className="font-display text-[28px] font-bold uppercase leading-[0.98]">{offer.title[locale]}</h3>
                      <p className="mt-2 text-[14px] text-muted">{offer.meta[locale]}{offer.pay ? ` · ${offer.pay}` : ''}</p>
                      <p className="mt-3 text-[14.5px] leading-relaxed">{offer.mission[locale]}</p>
                      <p className="mt-4 border-l-[3px] border-accent pl-3 text-[14.5px] leading-snug"><span className="t-label mb-0.5 block">{t('landing.demoWhy')}</span>{offer.why[locale]}</p>
                    </div>
                  </article>
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <Button variant="secondary" onClick={() => setOfferIdx((i) => (i + 1) % OFFERS.length)} icon={<Icon name="x" size={18} />}>{t('landing.demoPass')}</Button>
                    <Button onClick={() => setStage(1)} icon={<Icon name="heart" size={18} />}>{t('landing.demoLike')}</Button>
                  </div>
                </div>
              )}

              {stage === 1 && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Segmented label={t('landing.demoCvLabel')} value={view} onChange={setView} options={[{ value: 'before', label: t('landing.demoBefore') }, { value: 'after', label: t('landing.demoAfter') }]} size="sm" />
                    <p className="t-small">{t('landing.demoChanges', { n: offer.cv.length })}</p>
                  </div>
                  <div className="mt-4 rounded-[6px] border border-line bg-surface px-4 py-4 shadow-card" aria-live="polite">
                    <p className="font-display text-[18px] font-bold uppercase leading-none">Camille Martin</p>
                    <p className="t-label mt-1 !text-[10px]">{t('landing.example')}</p>
                    <ul className="mt-4 space-y-3">
                      {offer.cv.map((c, i) => (
                        <li key={i} className="text-[14.5px] leading-snug">
                          {view === 'before' ? (
                            <span className="text-muted">{c.before[locale]}</span>
                          ) : (
                            <>
                              <span className="marker font-medium">{c.after[locale]}</span>
                              <span className="mt-1 block text-[12.5px] text-muted"><span className="line-through decoration-ink/40">{c.before[locale]}</span> · {c.reason[locale]}</span>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-5 flex justify-between gap-3">
                    <Button variant="ghost" onClick={() => setStage(0)} icon={<Icon name="arrowLeft" size={17} />}>{t('landing.demoBack')}</Button>
                    <Button onClick={() => setStage(2)} icon={<Icon name="arrowRight" size={17} />}>{t('landing.demoToDossier')}</Button>
                  </div>
                </div>
              )}

              {stage === 2 && (
                <div>
                  <p className="t-label">{t('landing.demoDossier', { company: offer.company })}</p>
                  <ul className="mt-2">
                    {[[t('landing.demoDoc1'), t('landing.demoDoc1d')], [t('landing.demoDoc2'), t('landing.demoDoc2d')], [t('landing.demoDoc3'), t('landing.demoDoc3d')]].map(([a, b]) => (
                      <li key={a} className="row">
                        <Icon name="file" size={18} className="shrink-0 text-muted" />
                        <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold">{a}</span><span className="block text-[13px] text-muted">{b}</span></span>
                        <Icon name="check" size={17} className="shrink-0 text-success" />
                      </li>
                    ))}
                  </ul>
                  <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-[14px] border-[1.5px] border-ink/20 bg-bg p-4">
                    <Checkbox checked={checked} onChange={setChecked} label={t('landing.demoConsent', { company: offer.company })} describedBy={hintId} />
                    <span className="pt-0.5 text-[14.5px] font-medium leading-snug" aria-hidden>{t('landing.demoConsent', { company: offer.company })}</span>
                  </label>
                  <p id={hintId} className={clsx('mt-2 text-[12.5px]', checked ? 'invisible' : 'text-muted')}>{t('landing.demoConsentHint')}</p>
                  <div className="mt-3 flex justify-between gap-3">
                    <Button variant="ghost" onClick={() => setStage(1)} icon={<Icon name="arrowLeft" size={17} />}>{t('landing.demoBack')}</Button>
                    <Button disabled={!checked} onClick={() => { setSendStep(0); setStage(3); }} icon={<Icon name="send" size={17} />}>{t('landing.demoAuthorize')}</Button>
                  </div>
                </div>
              )}

              {stage === 3 && (
                <div>
                  <ol className="space-y-0" aria-live="polite">
                    {[t('landing.demoSend1'), t('landing.demoSend2'), t('landing.demoSend3')].map((s, i) => (
                      <li key={s} className={clsx('row transition-opacity', i < sendStep ? 'opacity-100' : i === sendStep ? 'opacity-70' : 'opacity-30')}>
                        <span className={clsx('grid h-6 w-6 shrink-0 place-items-center rounded-full border-[1.5px]', i < sendStep ? 'border-ink bg-ink text-bg' : 'border-ink/30')}>
                          {i < sendStep && <Icon name="check" size={13} strokeWidth={2.8} />}
                        </span>
                        <span className="text-[14.5px]">{s}</span>
                      </li>
                    ))}
                  </ol>
                  {done && (
                    <motion.div {...fade} className="mt-5 rounded-[16px] border-[1.5px] border-dashed border-ink/40 bg-bg p-5">
                      <p className="t-label">{t('landing.demoBadge')}</p>
                      <p className="mt-2 font-display text-[26px] font-bold uppercase leading-none">{t('landing.demoSentTitle')}</p>
                      <p className="mt-3 text-[14.5px] leading-relaxed text-muted">{t('landing.demoSentBody')}</p>
                      <div className="mt-5 flex flex-wrap gap-3">
                        <Button variant="secondary" onClick={restart} icon={<Icon name="refresh" size={17} />}>{t('landing.demoAgain')}</Button>
                        <CtaLink to="/signup" size="md">{t('landing.demoReal')}</CtaLink>
                      </div>
                    </motion.div>
                  )}
                </div>
              )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
