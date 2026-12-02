import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { Button, Checkbox, CompanyLogo, ErrorState, Modal, Sheet, Skeleton, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { useSession } from '@/lib/session';
import { haptic } from '@/lib/haptics';
import { relTime } from '@/lib/format';
import { COMPLETE, Destination, MascotSays, cleanCompany, needText, plural, type AppDetail, type Row } from '@/features/apply/shared';
import { AuthorizeSheet } from '@/features/apply/AuthorizeFlow';
import { Menu } from '@/features/apply/Menu';
import { CvThumb } from '@/features/apply/CvThumb';
import { CvPreview, LetterPreview } from '@/features/apply/CvPreview';
import { CvDiff } from '@/features/apply/CvDiff';
import { Tracker, TRACKED } from '@/features/apply/Tracker';

/**
 * Candidatures — one calm screen.
 * 1. Prêtes à envoyer: tick what you want, authorize in one tap (boxes unchecked by default).
 * 2. What Lumo is doing (preparing / sending) and where it needs you.
 * 3. Everything already sent, and what happened next (list or board).
 */
export default function Apply() {
  const { t, locale } = useI18n();
  const nav = useNavigate();
  const toast = useToast();
  const { refresh: refreshMe } = useSession();
  const { data, error, loading, reload, setData } = useAsync(() => api.get<Row[]>('/api/applications'), [], { pollMs: 5000 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Row | null>(null);
  const reduce = useReducedMotion();

  const now = Date.now();
  const isSnoozed = (a: Row) => !!a.snoozedUntil && new Date(a.snoozedUntil.replace(' ', 'T') + 'Z').getTime() > now;
  const g = useMemo(() => {
    const all = data || [];
    return {
      ready: all.filter((a) => a.status === 'pending_review' && !isSnoozed(a)),
      snoozed: all.filter((a) => a.status === 'pending_review' && isSnoozed(a)),
      preparing: all.filter((a) => a.status === 'preparing'),
      blocked: all.filter((a) => a.status === 'action_required'),
      sending: all.filter((a) => a.status === 'authorized' || a.status === 'sending'),
      tracked: all.filter((a) => TRACKED.includes(a.status)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const complete = g.ready.filter(COMPLETE);
  const sel = [...selected].filter((id) => complete.some((a) => a.id === id));
  const selItems = complete.filter((a) => sel.includes(a.id));
  const n = sel.length;
  const allSelected = complete.length > 0 && complete.every((a) => sel.includes(a.id));

  const toggle = (id: string, v: boolean) => {
    haptic(6);
    setSelected((s) => {
      const x = new Set(s);
      v ? x.add(id) : x.delete(id);
      return x;
    });
  };
  const snooze = async (a: Row, days: number) => {
    await api.post(`/api/applications/${a.id}/snooze`, { days });
    toast.push({ title: days ? t('apply.snoozed') : t('apply.unsnoozed'), action: days ? { label: t('apply.undo'), onClick: () => api.post(`/api/applications/${a.id}/snooze`, { days: 0 }).then(() => reload(true)) } : undefined });
    reload(true);
    refreshMe();
  };
  const remove = async (a: Row) => {
    setToDelete(null);
    setData((d) => (d ? d.filter((x) => x.id !== a.id) : d));
    try {
      await api.del(`/api/applications/${a.id}`);
      toast.push({ title: t('apply.removed') });
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    }
    reload(true);
    refreshMe();
  };

  const readyN = g.ready.length;
  const active = g.ready.length + g.preparing.length + g.blocked.length + g.sending.length + g.snoozed.length;
  const nothing = data && active === 0 && g.tracked.length === 0;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-6 pt-6 sm:px-6 md:pt-10 lg:px-10">
      {/* ── Header ── */}
      <header className="mb-8 grid items-end gap-6 lg:grid-cols-[1fr_auto]">
        <div>
          <p className="eyebrow mb-3">{t('apply.eyebrow')}</p>
          <h1 className="font-display text-[38px] font-extrabold leading-[0.98] tracking-[-0.005em] sm:text-[52px]">
            {readyN ? t('apply.titleA') : t('apply.titleEmptyA')} <span className="font-serif font-medium italic text-accent-ink">{readyN ? t('apply.titleB') : t('apply.titleEmptyB')}</span>
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted">{readyN ? t('apply.intro') : t('apply.introEmpty')}</p>
        </div>
        {data && !nothing && (
          <MascotSays pose={readyN ? 'wait' : g.preparing.length ? 'write' : g.blocked.length ? 'blocked' : 'idle'} size={84} className="lg:justify-end">
            {readyN ? plural(t, readyN, 'apply.saysReadyOne', 'apply.saysReady') : g.preparing.length ? t('apply.saysPreparing') : g.blocked.length ? t('apply.saysBlocked') : t('apply.saysNothing')}
          </MascotSays>
        )}
      </header>

      {error && !data ? (
        <ErrorState onRetry={() => reload()} />
      ) : loading && !data ? (
        <div className="space-y-5">{[0, 1, 2].map((i) => <div key={i} className="flex gap-4"><Skeleton className="h-[90px] w-[64px] !rounded-[3px]" /><div className="flex-1 space-y-2 pt-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-6 w-2/3" /><Skeleton className="h-3 w-1/2" /></div></div>)}</div>
      ) : nothing ? (
        <div className="flex flex-col items-center py-10 text-center">
          <Mascot pose="rest" size={180} />
          <h2 className="mt-4 font-display text-[26px] font-extrabold tracking-tight">{t('apply.emptyTitle')}</h2>
          <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{t('apply.emptyBody')}</p>
          <Button className="mt-6" onClick={() => nav('/app/discover')} icon={<Icon name="discover" size={18} />}>{t('apply.emptyCta')}</Button>
        </div>
      ) : (
        <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          {/* ── Left: decisions ── */}
          <div className="min-w-0 space-y-12">
            <section aria-labelledby="sec-ready">
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-ink pb-2">
                <h2 id="sec-ready" className="font-display text-[20px] font-extrabold tracking-tight">{t('apply.sectionReady')} <span className="font-sans text-[15px] font-semibold tabular text-muted">{readyN}</span></h2>
                {complete.length > 0 && (
                  <button className="text-[13.5px] font-semibold text-accent-ink hover:underline" onClick={() => (allSelected ? setSelected(new Set()) : setSelected(new Set(complete.map((a) => a.id))))}>
                    {allSelected ? t('apply.deselectAll') : t('apply.selectAllComplete')}
                  </button>
                )}
              </div>
              {readyN === 0 ? (
                <p className="py-6 text-[14.5px] text-muted">{g.preparing.length ? t('apply.readyNoneYet') : t('apply.readyNone')}</p>
              ) : (
                <ul className="divide-y divide-line/70">
                  <AnimatePresence initial={false}>
                    {g.ready.map((a, i) => (
                      <motion.li key={a.id} layout={!reduce} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} transition={{ delay: reduce ? 0 : i * 0.04 }}>
                        <DossierRow
                          a={a}
                          checked={sel.includes(a.id)}
                          onCheck={(v) => toggle(a.id, v)}
                          onOpen={() => nav(`/app/apply/${a.id}`)}
                          onPreview={() => setPreview(a.id)}
                          menu={[
                            { label: t('apply.preview'), icon: 'eye', onClick: () => setPreview(a.id) },
                            ...(a.cvDocId ? [{ label: t('apply.editCv'), icon: 'edit', onClick: () => nav(`/app/studio/${a.cvDocId}`) }] : []),
                            { label: t('apply.editAnswers'), icon: 'list', onClick: () => nav(`/app/apply/${a.id}?tab=answers`) },
                            { label: t('apply.snooze3'), icon: 'clock', onClick: () => snooze(a, 3) },
                            { label: t('apply.remove'), icon: 'trash', danger: true, onClick: () => setToDelete(a) },
                          ]}
                        />
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              )}
              {g.snoozed.length > 0 && (
                <details className="mt-3 text-[13.5px]">
                  <summary className="cursor-pointer font-semibold text-muted">{t('apply.snoozedN', { n: g.snoozed.length })}</summary>
                  <ul className="mt-2 divide-y divide-line/70">
                    {g.snoozed.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                        <span className="truncate">{cleanCompany(a.job.company.name)} · {a.job.title}</span>
                        <Button size="sm" variant="ghost" onClick={() => snooze(a, 0)}>{t('apply.unsnooze')}</Button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>

            {g.blocked.length > 0 && (
              <section aria-labelledby="sec-blocked" className="rounded-[22px] bg-accent-tint/70 p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <Mascot pose="blocked" size={64} className="-mt-2 shrink-0" />
                  <div>
                    <h2 id="sec-blocked" className="font-display text-[20px] font-extrabold tracking-tight">{t('apply.sectionBlocked')}</h2>
                    <p className="text-[13.5px] text-ink/75">{t('apply.sectionBlockedIntro')}</p>
                  </div>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {g.blocked.map((a) => (
                    <li key={a.id} className="rounded-[16px] bg-surface p-4 shadow-card">
                      <div className="flex items-start gap-3">
                        <CompanyLogo name={cleanCompany(a.job.company.name)} url={a.job.company.logoUrl} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-semibold">{cleanCompany(a.job.company.name)} · {a.job.title}</p>
                          <p className="mt-1 text-[13.5px] leading-relaxed text-ink/80">{a.missing.length ? t('apply.missingLine', { what: a.missing.map((m) => needText(t, m)).join(', ') }) : a.nextStep || t('apply.blockedGeneric')}</p>
                        </div>
                      </div>
                      <div className="mt-3 flex justify-end">
                        <Button size="sm" variant="ink" onClick={() => nav(`/app/apply/${a.id}`)} icon={<Icon name="arrowRight" size={15} />}>{t('apply.fix')}</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* ── Right: Lumo at work + follow-up ── */}
          <div className="min-w-0 space-y-12">
            {(g.preparing.length > 0 || g.sending.length > 0) && (
              <section aria-labelledby="sec-work">
                <h2 id="sec-work" className="mb-1 border-b border-line pb-2 font-display text-[18px] font-extrabold tracking-tight">{t('apply.sectionWork')}</h2>
                <ul className="divide-y divide-line/70">
                  {[...g.sending, ...g.preparing].map((a) => (
                    <li key={a.id}>
                      <Link to={`/app/apply/${a.id}`} className="flex items-center gap-3 py-3">
                        <Mascot pose={a.status === 'preparing' ? 'write' : 'send'} size={40} className="shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-semibold">{cleanCompany(a.job.company.name)} · {a.job.title}</span>
                          <span className="block text-[12.5px] text-muted">{a.status === 'preparing' ? t('apply.workPreparing') : t('apply.workSending')} · {relTime(a.updatedAt, locale)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="sec-sent">
              <h2 id="sec-sent" className="mb-3 border-b border-line pb-2 font-display text-[18px] font-extrabold tracking-tight">{t('apply.sectionSent')} <span className="font-sans text-[14px] font-semibold tabular text-muted">{g.tracked.length}</span></h2>
              <Tracker items={g.tracked} onChanged={() => { reload(true); refreshMe(); }} />
            </section>
          </div>
        </div>
      )}

      {/* ── Sticky authorize bar (thumb zone) ── */}
      <AnimatePresence>
        {readyN > 0 && (
          <motion.div initial={reduce ? false : { y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} className="sticky bottom-[calc(84px+env(safe-area-inset-bottom))] z-30 mt-8 md:bottom-6">
            <div className="mx-auto flex max-w-xl items-center gap-3 rounded-full bg-ink p-2 text-bg shadow-lift sm:pl-5">
              <span className="hidden min-w-0 flex-1 truncate text-[13.5px] font-medium opacity-80 sm:block">
                {n ? plural(t, n, 'apply.selectedOne', 'apply.selectedMany') : complete.length ? t('apply.tickToAuthorize') : t('apply.completeFirst')}
              </span>
              <Button size="md" disabled={!n} onClick={() => setConfirmOpen(true)} icon={<Icon name="send" size={17} />} className="flex-1 sm:flex-none">
                {n > 1 ? t('apply.authorizeSendN', { n }) : n === 1 ? t('apply.authorizeSendOne') : complete.length ? t('apply.tickToAuthorize') : t('apply.completeFirst')}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AuthorizeSheet open={confirmOpen} onClose={() => setConfirmOpen(false)} items={selItems} onDone={() => { setSelected(new Set()); reload(true); refreshMe(); }} />
      <PreviewSheet id={preview} onClose={() => setPreview(null)} />
      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={t('apply.removeTitle')}
        footer={<><Button variant="secondary" onClick={() => setToDelete(null)}>{t('common.cancel')}</Button><Button variant="danger" onClick={() => toDelete && remove(toDelete)}>{t('apply.remove')}</Button></>}
      >
        <p className="text-[14.5px] text-muted">{t('apply.removeBody', { company: toDelete ? cleanCompany(toDelete.job.company.name) : '' })}</p>
      </Modal>
    </div>
  );
}

/**
 * One prepared dossier, readable in five seconds: who, what, the one-sentence summary of what changed, what is
 * missing, where it goes. The documents themselves (CV changes, letter, answers) unfold on demand.
 * The checkbox is always unchecked to start with: ticking it is the user's decision, nothing else.
 */
function DossierRow({ a, checked, onCheck, onOpen, onPreview, menu }: { a: Row; checked: boolean; onCheck: (v: boolean) => void; onOpen: () => void; onPreview: () => void; menu: any[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ok = COMPLETE(a);
  const company = cleanCompany(a.job.company.name);
  const firstMissing = a.missing[0] ? needText(t, a.missing[0]) : null;
  const panelId = `dossier-${a.id}`;
  const d = a.dossier;
  const answered = d?.answers.filter((x) => x.answer) || [];
  return (
    <div className={clsx('py-5 transition-colors', checked && 'bg-accent-tint/30')}>
      <div className="flex items-start gap-3 sm:gap-4">
        <div className="pt-1">
          <Checkbox checked={checked} onChange={onCheck} disabled={!ok} label={t('apply.checkLabel', { company, title: a.job.title })} describedBy={`${panelId}-sum`} />
        </div>
        <button onClick={onPreview} className="hidden shrink-0 transition-transform hover:-rotate-2 sm:block" aria-label={t('apply.previewOf', { company })}>
          {a.cvPreview ? <CvThumb content={a.cvPreview.content} settings={a.cvPreview.settings} width={64} /> : <div className="h-[90px] w-16 rounded-[3px] bg-raised" />}
        </button>
        <div className="min-w-0 flex-1">
          <button onClick={onOpen} className="block w-full text-left">
            <span className="block text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{company}</span>
            <span className="mt-0.5 block font-display text-[19px] font-bold leading-tight tracking-tight sm:text-[21px]">{a.job.title}</span>
          </button>
          {a.summary && <p id={`${panelId}-sum`} className="mt-2 text-[14px] leading-snug text-ink/90">{a.summary}</p>}
          <p className="mt-1.5 text-[12.5px] text-muted">
            {t('apply.docCv')}
            {a.hasLetter ? ` · ${t('apply.letterShort')}` : ''}
            {a.answersCount ? ` · ${plural(t, a.answersCount, 'apply.answersOne', 'apply.answersMany')}` : ''}
            {a.match ? ` · ${t('apply.compatShort', { n: a.match.score })}` : ''}
          </p>
          {firstMissing ? (
            <p className="mt-1.5 flex items-start gap-1.5 text-[13px] font-semibold text-accent-ink">
              <Icon name="info" size={14} className="mt-0.5 shrink-0" />
              {a.missing.length > 1 ? t('apply.missingMany', { what: firstMissing, n: a.missing.length - 1 }) : t('apply.missingLine', { what: firstMissing })}
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Destination a={a} />
            {!ok && <button onClick={onOpen} className="text-[12.5px] font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink">{t('apply.complete')}</button>}
            {d && (
              <button onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={panelId} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent-ink hover:underline">
                {open ? t('apply.hideDossier') : t('apply.viewDossier')}
                <Icon name="chevronDown" size={14} className={clsx('transition-transform', open && 'rotate-180')} />
              </button>
            )}
          </div>
        </div>
        <Menu label={t('apply.more')} items={menu} />
      </div>

      {open && d && (
        <div id={panelId} className="mt-4 space-y-5 rounded-[18px] bg-surface p-4 ring-1 ring-line/80 sm:ml-[52px] sm:p-5">
          <section>
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{t('apply.docCv')}</h3>
              <button onClick={onPreview} className="text-[12.5px] font-semibold text-ink underline decoration-ink/30 underline-offset-4">{t('apply.preview')}</button>
            </div>
            {a.cvPreview?.original ? <CvDiff before={a.cvPreview.original} after={a.cvPreview.content} compact /> : <p className="text-[13.5px] text-muted">{t('apply.noChanges')}</p>}
          </section>
          <section>
            <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{t('apply.docLetter')}</h3>
            {d.letterText ? <LetterSnippet text={d.letterText} /> : <p className="text-[13.5px] text-muted">{t('apply.noLetter')}</p>}
          </section>
          {d.answers.length > 0 && (
            <section>
              <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{t('apply.docAnswers')} <span className="normal-case tracking-normal">· {answered.length}/{d.answers.length}</span></h3>
              <dl className="divide-y divide-line/60">
                {d.answers.map((x) => (
                  <div key={x.key} className="py-2">
                    <dt className="text-[13px] font-semibold">{x.question}{x.required && <span className="text-accent-ink"> *</span>}</dt>
                    <dd className={clsx('mt-0.5 line-clamp-3 whitespace-pre-line text-[13px]', x.answer ? 'text-ink/80' : 'font-semibold text-accent-ink')}>{x.answer || t('apply.answerMissing')}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <div className="flex justify-end">
            <Button size="sm" variant="secondary" onClick={onOpen} icon={<Icon name="edit" size={14} />}>{t('apply.editDossier')}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function LetterSnippet({ text }: { text: string }) {
  const { t } = useI18n();
  const [full, setFull] = useState(false);
  return (
    <div>
      <p className={clsx('whitespace-pre-line font-serif text-[15px] leading-relaxed text-ink/85', !full && 'line-clamp-4')}>{text}</p>
      <button onClick={() => setFull((v) => !v)} aria-expanded={full} className="mt-1 text-[12.5px] font-semibold text-accent-ink hover:underline">{full ? t('apply.hideDossier') : t('apply.readLetter')}</button>
    </div>
  );
}

function PreviewSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const { data, loading, error } = useAsync(() => (id ? api.get<AppDetail>(`/api/applications/${id}`) : Promise.resolve(null)), [id]);
  const [tab, setTab] = useState<'cv' | 'letter'>('cv');
  return (
    <Sheet
      open={!!id}
      onClose={onClose}
      wide
      title={data ? `${cleanCompany(data.job.company.name)} · ${data.job.title}` : t('apply.preview')}
      footer={data && <Button full variant="ink" onClick={() => nav(`/app/apply/${data.id}`)} icon={<Icon name="arrowRight" size={17} />}>{t('apply.openDossier')}</Button>}
    >
      {loading || !data ? (
        error ? <ErrorState /> : <Skeleton className="aspect-[210/297] w-full" />
      ) : (
        <div>
          {data.letter && (
            <div className="mb-4 inline-flex rounded-full bg-raised p-1" role="tablist">
              {(['cv', 'letter'] as const).map((k) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={clsx('h-8 rounded-full px-4 text-[13px] font-semibold', tab === k ? 'bg-surface shadow-sm' : 'text-muted')}>
                  {k === 'cv' ? t('apply.tabCv') : t('apply.tabLetter')}
                </button>
              ))}
            </div>
          )}
          {tab === 'cv' && data.cv && <CvPreview content={data.cv.resolved} settings={data.cv.document.settings} label="CV" />}
          {tab === 'letter' && data.letter && <LetterPreview text={data.letter.text} name={data.cv?.resolved.header.name || ''} contact={[data.cv?.resolved.header.email, data.cv?.resolved.header.phone].filter(Boolean).join(' · ')} />}
        </div>
      )}
    </Sheet>
  );
}
