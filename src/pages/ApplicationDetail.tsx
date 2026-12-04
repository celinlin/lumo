import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import type { Change } from '@shared/types';
import { resolveCv } from '@shared/cv';
import { Button, CompanyLogo, EmptyState, ErrorState, Loading, Modal, Segmented, Textarea, Toggle, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { useSession } from '@/lib/session';
import { fmtDate, relTime } from '@/lib/format';
import { ChangeList, Destination, MascotSays, QualityList, SENT_STATUSES, StatusLabel, changedPaths, cleanCompany, needText, plural, type AppDetail, type Row } from '@/features/apply/shared';
import { CvPreview, LetterPreview } from '@/features/apply/CvPreview';
import { CvDiff } from '@/features/apply/CvDiff';
import { AuthorizeSheet, destination } from '@/features/apply/AuthorizeFlow';
import { Menu } from '@/features/apply/Menu';
import { classifyCheckbox } from '../../server/agents/apply/agreements';

type Tab = 'overview' | 'cv' | 'letter' | 'answers' | 'company' | 'timeline' | 'sent';

export default function ApplicationDetail() {
  const { id } = useParams();
  const { t, locale } = useI18n();
  const nav = useNavigate();
  const toast = useToast();
  const { refresh: refreshMe } = useSession();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'overview';
  const setTab = (k: Tab) => setParams((p) => { p.set('tab', k); return p; }, { replace: true });
  const { data, error, loading, reload, setData } = useAsync(() => api.get<AppDetail>(`/api/applications/${id}`), [id]);
  const [busy, setBusy] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const reduce = useReducedMotion();

  // Poll while Lumo is working on it.
  useEffect(() => {
    if (!data || !['preparing', 'authorized', 'sending'].includes(data.status)) return;
    const h = setInterval(() => reload(true), 3000);
    return () => clearInterval(h);
  }, [data?.status, reload]);

  const after = (r: any) => {
    if (r?.revoked) toast.push({ title: t('apply.revokedByEdit'), tone: 'error' });
    if (r && r.id && r.job) setData(r);
    else reload(true);
    refreshMe();
  };
  const run: RunFn = async (fn, okMsg) => {
    setBusy(true);
    try {
      const r = await fn();
      if (okMsg) toast.push({ title: okMsg, tone: 'success' });
      after(r);
      return r;
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      toast.push({ title: t('common.error'), body: code && !code.startsWith('http_') ? code : t('common.errorHint'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  if (error)
    return (
      <div className="mx-auto max-w-5xl px-4 pt-10">
        {error instanceof ApiError && error.status === 404 ? (
          <EmptyState title={t('apply.notFound')} art={<Mascot pose="explore" size={120} />} action={<Button onClick={() => nav('/app/apply')}>{t('apply.back')}</Button>} />
        ) : (
          <ErrorState onRetry={() => reload()} />
        )}
      </div>
    );
  if (loading || !data) return <div className="mx-auto max-w-5xl px-4 pt-10"><Loading /></div>;

  const a = data;
  const company = cleanCompany(a.job.company.name);
  const editable = ['pending_review', 'action_required', 'authorized'].includes(a.status);
  const hashMismatch = !!a.authorizedHash && !!a.dossierHash && a.authorizedHash !== a.dossierHash;
  const changes: Change[] = a.cv?.document.changes || [];
  const tabs: { k: Tab; label: string; dot?: boolean; n?: number }[] = [
    { k: 'overview', label: t('apply.tabOverview'), dot: a.missing.length > 0 },
    { k: 'cv', label: t('apply.tabCv'), n: changes.filter((c) => c.status === 'pending').length || undefined },
    { k: 'letter', label: t('apply.tabLetter') },
    { k: 'answers', label: t('apply.tabAnswers') },
    { k: 'company', label: t('apply.tabCompany') },
    { k: 'timeline', label: t('apply.tabTimeline') },
    ...(a.submission ? [{ k: 'sent' as Tab, label: t('apply.tabSent') }] : []),
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-5 sm:px-6 md:pt-8 lg:px-10">
      <Link to="/app/apply" className="mb-6 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-muted hover:text-ink"><Icon name="arrowLeft" size={16} />{t('apply.back')}</Link>

      {/* ── Header: what, where, how it goes out ── */}
      <header className="grid gap-5 border-b-2 border-ink pb-6 md:grid-cols-[1fr_auto] md:items-end">
        <div className="flex items-start gap-4">
          <CompanyLogo name={company} url={a.job.company.logoUrl} size={52} className="mt-1 rounded-[16px]" />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">{company}{a.job.isDemo ? ` · ${t('apply.demoOffer')}` : ''}</p>
            <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.02] tracking-[-0.005em] md:text-[44px]">{a.job.title}</h1>
            <p className="mt-2 text-[14px] text-muted">
              {[a.job.location, a.job.publishedAt ? t('apply.published', { when: relTime(a.job.publishedAt, locale) }) : null, a.fit?.tier.label || null].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 md:flex-col md:items-end">
          <StatusLabel status={a.status} />
          <Destination a={a} />
        </div>
      </header>

      {a.authorization.active && !hashMismatch && ['authorized', 'sending'].includes(a.status) && (
        <p className="mt-5 flex items-center gap-3 rounded-[16px] bg-forest/10 px-4 py-3 text-[14px] font-medium text-forest"><Icon name="shield" size={18} />{t('apply.authorizedBanner')}</p>
      )}
      {hashMismatch && <p className="mt-5 flex items-center gap-3 rounded-[16px] bg-accent-tint px-4 py-3 text-[14px] font-medium text-accent-ink"><Icon name="info" size={18} />{t('apply.hashMismatch')}</p>}
      {!hashMismatch && a.status === 'pending_review' && a.authorization.lastAuthorized?.revoked && a.authorization.lastAuthorized.hash !== a.dossierHash && (
        <p className="mt-5 flex items-center gap-3 rounded-[16px] bg-accent-tint px-4 py-3 text-[14px] font-medium text-accent-ink"><Icon name="info" size={18} />{t('apply.lastAuthorizedRevoked')}</p>
      )}

      {/* ── Tabs ── */}
      <nav className="scrollbar-none -mx-4 mt-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist" aria-label={a.job.title}>
        {tabs.map((x) => (
          <button key={x.k} role="tab" aria-selected={tab === x.k} onClick={() => setTab(x.k)} className={clsx('relative flex h-11 shrink-0 items-center gap-1.5 px-3 text-[14px] font-semibold transition-colors', tab === x.k ? 'text-ink' : 'text-muted hover:text-ink')}>
            {x.label}
            {x.dot && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
            {x.n ? <span className="rounded-full bg-accent-tint px-1.5 text-[11px] font-bold text-accent-ink tabular">{x.n}</span> : null}
            {tab === x.k && <motion.span layoutId="detail-tab" className="absolute inset-x-2 -bottom-px h-[3px] rounded-full bg-accent" />}
          </button>
        ))}
      </nav>
      <div className="h-px bg-line/70" />

      <motion.div key={tab} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="py-7">
        {a.status === 'preparing' ? (
          <div className="flex flex-col items-center py-10 text-center">
            <Mascot pose="write" size={170} />
            <h2 className="mt-4 font-display text-[26px] font-extrabold tracking-tight">{t('apply.preparingTitle')}</h2>
            <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted">{t('apply.preparingBody', { company })}</p>
          </div>
        ) : tab === 'overview' ? (
          <Overview a={a} busy={busy} run={run} goTo={setTab} />
        ) : tab === 'cv' ? (
          <CvTab a={a} busy={busy} run={run} editable={editable} />
        ) : tab === 'letter' ? (
          <LetterTab a={a} busy={busy} run={run} editable={editable} />
        ) : tab === 'answers' ? (
          <AnswersTab a={a} busy={busy} run={run} editable={editable || a.status === 'action_required'} />
        ) : tab === 'company' ? (
          <CompanyTab a={a} />
        ) : tab === 'timeline' ? (
          <Timeline a={a} />
        ) : (
          <SentTab a={a} />
        )}
      </motion.div>

      {/* ── Decision bar (thumb zone on mobile, docked on desktop) ── */}
      <div className="sticky bottom-[calc(84px+env(safe-area-inset-bottom))] z-30 mt-2 md:bottom-6">
        <ActionBar a={a} busy={busy} run={run} onAuthorize={() => setAuthOpen(true)} />
      </div>

      <AuthorizeSheet open={authOpen} onClose={() => setAuthOpen(false)} items={[{ ...(a as Row), cvVersion: a.cv?.version, answersCount: a.answers.filter((x) => x.answer).length, hasLetter: !!a.letter }]} onDone={() => { reload(true); refreshMe(); }} />
    </div>
  );
}

type RunFn = (fn: () => Promise<any>, okMsg?: string) => Promise<any>;

/* ───────────────────── Decision bar ───────────────────── */
function ActionBar({ a, busy, run, onAuthorize }: { a: AppDetail; busy: boolean; run: RunFn; onAuthorize: () => void }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const [interviewId, setInterviewId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRetry, setConfirmRetry] = useState(false);
  const openOfficial = () => window.open(a.officialUrl, '_blank', 'noopener,noreferrer');
  const assisted = a.channel === 'assisted';
  const canDelete = !SENT_STATUSES.includes(a.status) && !['authorized', 'sending'].includes(a.status);
  let content: ReactNode = null;

  const extra = [
    ...(a.cvDocId ? [{ label: t('apply.editCv'), icon: 'edit', onClick: () => nav(`/app/studio/${a.cvDocId}`) }] : []),
    ...(['pending_review', 'action_required'].includes(a.status) ? [{ label: t('apply.regenerate'), icon: 'refresh', onClick: () => run(() => api.post(`/api/applications/${a.id}/regenerate`), t('apply.regenerated')) }] : []),
    ...(a.status === 'pending_review' ? [{ label: t('apply.snooze3'), icon: 'clock', onClick: () => run(() => api.post(`/api/applications/${a.id}/snooze`, { days: 3 }), t('apply.snoozed')) }] : []),
    { label: t('apply.openOfficial'), icon: 'external', onClick: openOfficial },
    ...(a.status === 'action_required' && !assisted ? [{ label: t('apply.declareSent'), icon: 'check', onClick: () => run(() => api.post(`/api/applications/${a.id}/declare-sent`), t('apply.declaredToast')) }] : []),
    ...(canDelete ? [{ label: t('apply.remove'), icon: 'trash', danger: true, onClick: () => setConfirmDelete(true) }] : []),
  ];

  if (a.status === 'pending_review') {
    content = (
      <>
        {a.cvDocId && <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => nav(`/app/studio/${a.cvDocId}`)} icon={<Icon name="edit" size={16} />}>{t('apply.editCv')}</Button>}
        {assisted && <Button variant="secondary" onClick={() => run(() => api.post(`/api/applications/${a.id}/declare-sent`), t('apply.declaredToast'))} disabled={busy} className="hidden sm:inline-flex">{t('apply.declareSent')}</Button>}
        <Button className="flex-1 sm:flex-none" onClick={onAuthorize} disabled={busy || a.missing.length > 0} icon={<Icon name="send" size={17} />}>{a.missing.length ? t('apply.completeFirst') : t('apply.authorizeThis')}</Button>
      </>
    );
  } else if (a.status === 'authorized') {
    content = (
      <>
        <span className="hidden flex-1 text-[13.5px] font-medium text-muted sm:block">{t('apply.authorizedShort')}</span>
        <Button className="flex-1 sm:flex-none" variant="secondary" loading={busy} onClick={() => run(() => api.post(`/api/applications/${a.id}/revoke`), t('apply.revoked'))}>{t('apply.revoke')}</Button>
      </>
    );
  } else if (a.status === 'sending') {
    content = <span className="flex flex-1 items-center gap-2 text-[14px] font-semibold"><Mascot pose="send" size={34} />{t('apply.sendingNow')}</span>;
  } else if (a.status === 'action_required') {
    content = assisted ? (
      <>
        <Button variant="secondary" onClick={openOfficial} icon={<Icon name="external" size={16} />}>{t('apply.openOfficial')}</Button>
        <Button className="flex-1 sm:flex-none" onClick={() => run(() => api.post(`/api/applications/${a.id}/declare-sent`), t('apply.declaredToast'))} loading={busy} icon={<Icon name="check" size={17} />}>{t('apply.declareSent')}</Button>
      </>
    ) : (
      <>
        <Button variant="secondary" onClick={openOfficial} icon={<Icon name="external" size={16} />} className="hidden sm:inline-flex">{t('apply.openOfficial')}</Button>
        <Button
          className="flex-1 sm:flex-none"
          loading={busy}
          disabled={a.missing.length > 0}
          onClick={() =>
            run(async () => {
              const r = await api.post<{ ok: boolean; reason?: string; needsConfirm?: boolean }>(`/api/applications/${a.id}/retry`, {});
              if (r.needsConfirm) { setConfirmRetry(true); return null; }
              if (!r.ok) throw new ApiError(409, r.reason || 'retry');
              return r;
            })
          }
          icon={<Icon name="refresh" size={16} />}
        >
          {a.missing.length ? t('apply.completeFirst') : t('apply.retry')}
        </Button>
      </>
    );
  } else if (SENT_STATUSES.includes(a.status) && a.status !== 'closed') {
    const next = ['awaiting_response', 'interview', 'assessment', 'rejected', 'offer', 'closed'].filter((s) => s !== a.status);
    content = (
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="hidden shrink-0 text-[13px] font-semibold text-muted sm:block">{t('apply.trackerIntro')}</span>
        <div className="scrollbar-none flex min-w-0 gap-1.5 overflow-x-auto">
          {next.map((s) => (
            <button
              key={s}
              disabled={busy}
              onClick={() => run(async () => {
                const r = await api.post<{ interviewId?: string }>(`/api/applications/${a.id}/status`, { to: s });
                if (r.interviewId) setInterviewId(r.interviewId);
                return r;
              }, t('apply.statusUpdated'))}
              className="chip shrink-0"
            >
              {t(`apply.st_${s}`)}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (!content && extra.length <= 1) return null;
  return (
    <>
      <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-full border border-line/80 bg-surface/95 p-2 pl-3 shadow-lift backdrop-blur-xl">
        <Menu label={t('apply.more')} items={extra} />
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">{content}</div>
      </div>
      <Modal open={!!interviewId} onClose={() => setInterviewId(null)} title={t('apply.interviewCreated')} footer={<><Button variant="secondary" onClick={() => setInterviewId(null)}>{t('common.close')}</Button><Button onClick={() => nav(`/app/interviews/${interviewId}`)}>{t('apply.prepareInterview')}</Button></>}>
        <div className="flex items-center gap-4"><Mascot pose="celebrate" size={96} /><p className="text-[14.5px] text-muted">{cleanCompany(a.job.company.name)} · {a.job.title}</p></div>
      </Modal>
      <Modal open={confirmRetry} onClose={() => setConfirmRetry(false)} title={t('apply.retryConfirmTitle')} footer={<><Button variant="secondary" onClick={() => setConfirmRetry(false)}>{t('common.cancel')}</Button><Button onClick={async () => { setConfirmRetry(false); await run(() => api.post(`/api/applications/${a.id}/retry`, { confirmNotReceived: true }), t('apply.retried')); }}>{t('apply.retryConfirmCta')}</Button></>}>
        <p className="text-[14.5px] leading-relaxed text-muted">{t('apply.retryConfirmBody')}</p>
      </Modal>
      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title={t('apply.removeTitle')} footer={<><Button variant="secondary" onClick={() => setConfirmDelete(false)}>{t('common.cancel')}</Button><Button variant="danger" onClick={async () => { setConfirmDelete(false); await run(() => api.del(`/api/applications/${a.id}`), t('apply.removed')); nav('/app/apply'); }}>{t('apply.remove')}</Button></>}>
        <p className="text-[14.5px] text-muted">{t('apply.removeBody', { company: cleanCompany(a.job.company.name) })}</p>
      </Modal>
    </>
  );
}

/* ───────────────────── L'essentiel ───────────────────── */
function Overview({ a, busy, run, goTo }: { a: AppDetail; busy: boolean; run: RunFn; goTo: (t: Tab) => void }) {
  const { t } = useI18n();
  const [showDetail, setShowDetail] = useState(false);
  const changes: Change[] = a.cv?.document.changes || [];
  const kept = changes.filter((c) => c.status !== 'rejected');
  return (
    <div className="grid gap-10 [&>*]:min-w-0 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-10">
        {a.missing.length > 0 && <MissingForm a={a} busy={busy} run={run} />}
        {a.status === 'action_required' && a.nextStep && !a.missing.length && (
          <MascotSays pose="blocked" size={80}>{a.nextStep}</MascotSays>
        )}

        <section>
          <h2 className="font-display text-[20px] font-extrabold tracking-tight">{t('apply.whatIChanged')}</h2>
          {a.summary && <p className="mt-2 text-[16px] leading-snug">{a.summary}</p>}
          {kept.length ? (
            <>
              <ul className="mt-3 divide-y divide-line/70 border-y border-line/70">
                {kept.slice(0, 4).map((c) => (
                  <li key={c.id} className="py-3 text-[14px] leading-relaxed"><span className="font-semibold">{c.section}</span> — {c.reason}</li>
                ))}
              </ul>
              <button onClick={() => goTo('cv')} className="mt-3 text-[13.5px] font-semibold text-accent-ink hover:underline">{plural(t, kept.length, 'apply.seeChangesOne', 'apply.seeChangesMany')} →</button>
            </>
          ) : (
            <p className="mt-2 text-[14px] text-muted">{t('apply.noChanges')}</p>
          )}
        </section>

        {a.match && (
          <section>
            <h2 className="font-display text-[20px] font-extrabold tracking-tight">{t('apply.whyThis')}</h2>
            <p className="mt-2 text-[15px] leading-relaxed">{a.match.explanation}</p>
            {(a.match.strengths.length > 0 || a.match.gaps.length > 0) && (
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                {a.match.strengths.length > 0 && (
                  <div><p className="eyebrow mb-2">{t('apply.strengths')}</p><ul className="space-y-1.5 text-[13.5px]">{a.match.strengths.map((s) => <li key={s} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-forest" />{s}</li>)}</ul></div>
                )}
                {a.match.gaps.length > 0 && (
                  <div><p className="eyebrow mb-2">{t('apply.gaps')}</p><ul className="space-y-1.5 text-[13.5px]">{a.match.gaps.map((s) => <li key={s} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-clay" />{s}</li>)}</ul></div>
                )}
              </div>
            )}
            <button onClick={() => setShowDetail((v) => !v)} aria-expanded={showDetail} className="mt-4 text-[13px] font-semibold text-muted hover:text-ink">{showDetail ? t('apply.hideDetail') : t('apply.showDetail')}</button>
            {showDetail && (
              <dl className="mt-3 divide-y divide-line/70 border-y border-line/70 text-[13.5px]">
                {a.match.breakdown.map((b) => (
                  <div key={b.key} className="grid grid-cols-[120px_88px_1fr] items-baseline gap-3 py-2">
                    <dt className="font-medium">{b.label}</dt>
                    {/* qualitative, never a fake-precise number */}
                    <dd className="text-[12.5px] font-semibold">{t(b.score >= 0.75 ? 'apply.critStrong' : b.score >= 0.45 ? 'apply.critPartial' : 'apply.critCheck')}</dd>
                    <dd className="truncate text-muted">{b.note}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="mt-3 text-[12px] text-muted">{t('apply.matchNote')}</p>
          </section>
        )}
      </div>

      <aside className="space-y-8">
        <section className="rounded-[22px] bg-raised/70 p-5">
          <p className="eyebrow mb-2">{t('apply.destination')}</p>
          <Destination a={a} className="!text-[14px]" />
          <p className="mt-1 truncate text-[13px] text-muted">→ {destination(a.officialUrl)}</p>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink/80">{a.channel === 'assisted' ? a.channelReason : t(`apply.channelHelp_${a.channel}`)}</p>
          <a href={a.officialUrl} target="_blank" rel="noopener noreferrer" className="link mt-3 inline-flex items-center gap-1 text-[13.5px] font-semibold">{t('apply.officialLink')} <Icon name="external" size={14} /></a>
        </section>
        {a.quality && (
          <section>
            <h2 className="mb-1 flex items-center gap-2 font-display text-[18px] font-extrabold tracking-tight">
              {t('apply.quality')}
              <span className={clsx('text-[13px] font-semibold', a.quality.ok ? 'text-forest' : 'text-accent-ink')}>{a.quality.ok ? t('apply.qcOk') : t('apply.qcWarn')}</span>
            </h2>
            <QualityList q={a.quality} />
          </section>
        )}
      </aside>
    </div>
  );
}

function MissingForm({ a, busy, run }: { a: AppDetail; busy: boolean; run: RunFn }) {
  const { t } = useI18n();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [remember, setRemember] = useState<Record<string, boolean>>(() => Object.fromEntries(a.missing.map((m) => [m.key, true])));
  const filled = a.missing.filter((m) => vals[m.key]?.trim());
  return (
    <section className="rounded-[22px] bg-accent-tint/70 p-5 md:p-6">
      <MascotSays pose="wait" size={64}>{plural(t, a.missing.length, 'apply.missingTitleOne', 'apply.missingTitle')}</MascotSays>
      <div className="mt-4 space-y-4">
        {a.missing.map((m) => (
          <div key={m.key}>
            <label htmlFor={`m-${m.key}`} className="label">{needText(t, m).replace(/^./, (c) => c.toUpperCase())}</label>
            <textarea id={`m-${m.key}`} rows={2} className="field resize-y" placeholder={t('apply.answerPlaceholder')} value={vals[m.key] || ''} onChange={(e) => setVals((v) => ({ ...v, [m.key]: e.target.value }))} />
            <label className="mt-2 flex items-center gap-2 text-[12.5px] text-muted">
              <Toggle checked={!!remember[m.key]} onChange={(v) => setRemember((r) => ({ ...r, [m.key]: v }))} label={t('apply.remember')} />
              {t('apply.remember')}
            </label>
          </div>
        ))}
      </div>
      <Button className="mt-5" variant="ink" disabled={!filled.length || busy} loading={busy} onClick={() => run(() => api.put(`/api/applications/${a.id}/answers`, { answers: filled.map((m) => ({ key: m.key, question: m.question, answer: vals[m.key].trim(), remember: !!remember[m.key] })) }), t('apply.answersSaved'))}>
        {t('apply.saveAnswers')}
      </Button>
    </section>
  );
}

/* ───────────────────── CV: before / after ───────────────────── */
function CvTab({ a, busy, run, editable }: { a: AppDetail; busy: boolean; run: RunFn; editable: boolean }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const [mode, setMode] = useState<'changes' | 'after' | 'before' | 'both'>('changes');
  // "Before" = the master CV snapshot this version was tailored from (kept even after direct edits).
  const before = useMemo(() => (a.cv ? a.cv.original || resolveCv({ ...a.cv.document, changes: [] }) : null), [a.cv?.versionId]);
  if (!a.cv || !before) return <EmptyState title={t('common.empty')} />;
  const doc = a.cv.document;
  const changes: Change[] = doc.changes || [];
  const hl = changedPaths(changes);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[22px] font-extrabold tracking-tight">{t('apply.cvTitle')}</h2>
          <p className="mt-1 max-w-xl text-[14px] text-muted">{t('apply.cvIntro')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented size="sm" label={t('apply.compare')} value={mode} onChange={setMode} options={[{ value: 'changes', label: t('apply.viewChanges') }, { value: 'before', label: t('apply.before') }, { value: 'after', label: t('apply.after') }, { value: 'both', label: t('apply.sideBySide') }]} />
          <Button size="sm" variant="secondary" onClick={() => nav(`/app/studio/${a.cv!.docId}`)} icon={<Icon name="edit" size={15} />}>{t('apply.editCv')}</Button>
        </div>
      </div>

      {a.summary && <p className="max-w-3xl text-[15px] leading-snug">{a.summary}</p>}
      {mode === 'changes' && (
        <div className="mx-auto max-w-3xl rounded-[18px] bg-surface p-4 ring-1 ring-line/80 sm:p-5">
          <CvDiff before={before} after={a.cv.resolved} onSave={editable ? (next) => run(() => api.put(`/api/applications/${a.id}/cv`, { content: next }), t('apply.cvSaved')) : undefined} />
        </div>
      )}
      <div className={clsx('grid gap-6', mode === 'both' && 'md:grid-cols-2', mode === 'changes' && 'hidden')}>
        {(mode === 'before' || mode === 'both') && (
          <figure className="min-w-0">
            <figcaption className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{t('apply.beforeCaption')}</figcaption>
            <CvPreview content={before} settings={doc.settings} label={t('apply.beforeCaption')} />
          </figure>
        )}
        {(mode === 'after' || mode === 'both') && (
          <figure className="min-w-0">
            <figcaption className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-accent-ink">
              {t('apply.afterCaption')}<span className="inline-block h-2.5 w-4 rounded-sm bg-[#FBE3CF]" aria-hidden /><span className="normal-case tracking-normal text-muted">{t('apply.highlightLegend')}</span>
            </figcaption>
            <CvPreview content={a.cv.resolved} settings={doc.settings} highlight={hl} label={t('apply.afterCaption')} />
          </figure>
        )}
      </div>

      <section className="mx-auto max-w-3xl">
        <h3 className="mb-3 font-display text-[18px] font-extrabold tracking-tight">{plural(t, changes.length, 'apply.changesTitleOne', 'apply.changesTitle')}</h3>
        <ChangeList
          changes={changes}
          busy={busy}
          readOnly={!editable}
          onDecide={(changeId, status) => run(() => api.post(`/api/applications/${a.id}/changes`, { changeId, status }))}
          onBulk={(status) => run(() => api.post(`/api/applications/${a.id}/changes/bulk`, { status }))}
        />
        <p className="mt-3 text-[12.5px] text-muted">{t('apply.masterSafe')}</p>
      </section>
    </div>
  );
}

/* ───────────────────── Lettre ───────────────────── */
function LetterTab({ a, busy, run, editable }: { a: AppDetail; busy: boolean; run: RunFn; editable: boolean }) {
  const { t } = useI18n();
  const company = cleanCompany(a.job.company.name);
  const [text, setText] = useState(a.letter?.text || '');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  useEffect(() => setText(a.letter?.text || ''), [a.letter?.versionId]);
  const words = useMemo(() => text.trim().split(/\s+/).filter(Boolean).length, [text]);
  if (!a.letter)
    return (
      <EmptyState
        art={<Mascot pose="write" size={120} />}
        title={t('apply.letterNone')}
        body={t('apply.letterNoneBody')}
        action={editable && <Button onClick={() => run(() => api.post(`/api/applications/${a.id}/letter/generate`))} loading={busy} icon={<Icon name="edit" size={17} />}>{t('apply.letterGenerate')}</Button>}
      />
    );
  const dirty = text !== a.letter.text;
  return (
    <div className="grid gap-8 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-[22px] font-extrabold tracking-tight">{t('apply.letterTitle')}</h2>
            <p className="mt-0.5 font-serif text-[15px] italic text-muted">{t('apply.letterFor', { company })}</p>
          </div>
          <Segmented size="sm" label={t('apply.letterTitle')} value={mode} onChange={setMode} options={[{ value: 'edit', label: t('common.edit') }, { value: 'preview', label: t('apply.preview') }]} />
        </div>
        {mode === 'edit' ? (
          <>
            <Textarea aria-label={t('apply.letterTitle')} value={text} onChange={(e) => setText(e.target.value)} readOnly={!editable} className="[&_textarea]:min-h-[460px] [&_textarea]:bg-[#FFFDF8] [&_textarea]:font-[450] [&_textarea]:leading-[1.75]" />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className={clsx('text-[12.5px] tabular', words < 180 || words > 300 ? 'text-accent-ink' : 'text-muted')}>{t('apply.words', { n: words })}</span>
              {editable && (
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => run(() => api.del(`/api/applications/${a.id}/letter`))} disabled={busy}>{t('apply.letterRemove')}</Button>
                  <Button size="sm" variant="ink" disabled={!dirty || busy} loading={busy} onClick={() => run(() => api.put(`/api/applications/${a.id}/letter`, { text }), t('apply.letterSaved'))}>{t('common.save')}</Button>
                </div>
              )}
            </div>
            {editable && <p className="mt-2 text-[12.5px] text-muted">{t('apply.letterLearns')}</p>}
          </>
        ) : (
          <LetterPreview text={text} name={a.cv?.resolved.header.name || ''} contact={[a.cv?.resolved.header.email, a.cv?.resolved.header.phone].filter(Boolean).join(' · ')} />
        )}
      </div>
      <aside className="space-y-6">
        {a.research?.missions?.length ? (
          <section>
            <p className="eyebrow mb-2">{t('apply.letterUses')}</p>
            <ul className="space-y-2 text-[13.5px] leading-relaxed">{a.research.missions.slice(0, 2).map((m, i) => <li key={i} className="border-l-2 border-accent pl-3">{m}</li>)}</ul>
          </section>
        ) : null}
        {a.research?.facts?.length ? (
          <section>
            <p className="eyebrow mb-2">{t('apply.companyVerified')}</p>
            <ul className="space-y-3">
              {a.research.facts.slice(0, 2).map((f, i) => (
                <li key={i}>
                  <p className="font-serif text-[16px] leading-snug">« {f.text} »</p>
                  <p className="mt-1 text-[12px] text-muted">{f.url && /^https?:/.test(f.url) ? <a className="link" href={f.url} target="_blank" rel="noopener noreferrer">{f.source}</a> : f.source}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </aside>
    </div>
  );
}

/* ───────────────────── Questions ───────────────────── */
function AnswersTab({ a, busy, run, editable }: { a: AppDetail; busy: boolean; run: RunFn; editable: boolean }) {
  const { t } = useI18n();
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(a.answers.map((x) => [x.key, x.answer || ''])));
  const [remember, setRemember] = useState<Record<string, boolean>>({});
  useEffect(() => setVals(Object.fromEntries(a.answers.map((x) => [x.key, x.answer || '']))), [a.answers]);
  const dirty = a.answers.filter((x) => (x.answer || '') !== (vals[x.key] || '') || remember[x.key]);
  return (
    <div className="max-w-3xl">
      <h2 className="font-display text-[22px] font-extrabold tracking-tight">{t('apply.answersTitle')}</h2>
      <p className="mb-5 mt-1 text-[14px] text-muted">{t('apply.answersIntro')}</p>
      {a.answers.some((x) => x.source === 'consent' && classifyCheckbox(x.question).legal) && (
        <p className="mb-5 border-l-2 border-cherry pl-3 text-[13.5px]">{t('apply.legalIntro')}</p>
      )}
      <ul className="divide-y divide-line/70 border-y border-line/70">
        {a.answers.map((x) => (
          <li key={x.key} className="py-5">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <label htmlFor={`ans-${x.key}`} className="text-[15px] font-semibold">{x.question}{x.required && <span className="text-accent-ink"> *</span>}</label>
              <span className="flex items-center gap-2 text-[12px] font-medium text-muted">
                {x.source === 'consent' && classifyCheckbox(x.question).legal && <span className="rounded-full bg-cherry/15 px-2 py-0.5 font-semibold text-cherry">{t('apply.legalBadge')}</span>}
                {t(`apply.source_${x.source}`)}
              </span>
            </div>
            <textarea id={`ans-${x.key}`} rows={x.key.startsWith('why') || x.key === 'relevant_experience' ? 4 : 2} readOnly={!editable} className={clsx('field resize-y', x.required && !vals[x.key] && '!border-accent')} placeholder={t('apply.answerPlaceholder')} value={vals[x.key] || ''} onChange={(e) => setVals((v) => ({ ...v, [x.key]: e.target.value }))} />
            {editable && (
              <label className="mt-2 flex items-center gap-2 text-[12.5px] text-muted">
                <Toggle checked={!!remember[x.key]} onChange={(v) => setRemember((r) => ({ ...r, [x.key]: v }))} label={t('apply.remember')} />
                {t('apply.remember')}
              </label>
            )}
          </li>
        ))}
      </ul>
      {editable && (
        <div className="mt-5 flex justify-end">
          <Button variant="ink" disabled={!dirty.length || busy} loading={busy} onClick={() => run(() => api.put(`/api/applications/${a.id}/answers`, { answers: dirty.map((x) => ({ key: x.key, answer: vals[x.key] || null, remember: !!remember[x.key] })) }), t('apply.answersSaved'))}>{t('common.save')}</Button>
        </div>
      )}
    </div>
  );
}

/* ───────────────────── Entreprise: sourced facts vs my reading ───────────────────── */
function CompanyTab({ a }: { a: AppDetail }) {
  const { t } = useI18n();
  const r = a.research;
  if (!r) return <EmptyState title={t('apply.noResearch')} art={<Mascot pose="analyze" size={120} />} />;
  const List = ({ title, items }: { title: string; items: string[] }) =>
    items.length ? (
      <div>
        <p className="eyebrow mb-2">{title}</p>
        <ul className="space-y-1.5 text-[14px] leading-relaxed">{items.map((m, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink/50" />{m}</li>)}</ul>
      </div>
    ) : null;
  return (
    <div className="grid gap-10 [&>*]:min-w-0 lg:grid-cols-2">
      <section>
        <h2 className="font-display text-[20px] font-extrabold tracking-tight">{t('apply.companyVerified')}</h2>
        <p className="mb-4 text-[13px] text-muted">{t('apply.companyVerifiedIntro')}</p>
        {r.facts.length ? (
          <ul className="space-y-5">
            {r.facts.map((f, i) => (
              <li key={i} className="border-l-2 border-ink pl-4">
                <p className="font-serif text-[19px] leading-snug">« {f.text} »</p>
                <p className="mt-1 text-[12px] text-muted">{f.url && /^https?:/.test(f.url) ? <a className="link" href={f.url} target="_blank" rel="noopener noreferrer">{f.source}</a> : f.source}</p>
              </li>
            ))}
          </ul>
        ) : <p className="text-[14px] text-muted">{t('apply.noFacts')}</p>}
      </section>
      <section className="rounded-[22px] bg-raised/70 p-5 md:p-6">
        <div className="mb-4 flex items-center gap-3">
          <Mascot pose="analyze" size={52} />
          <div>
            <h2 className="font-display text-[20px] font-extrabold tracking-tight">{t('apply.companyInterpretation')}</h2>
            <p className="text-[12.5px] text-muted">{t('apply.companyInterpretationIntro')}</p>
          </div>
        </div>
        <p className="mb-5 text-[14.5px] leading-relaxed">{r.summary}</p>
        <div className="space-y-5">
          <List title={t('apply.missions')} items={r.missions} />
          <List title={t('apply.mustHaves')} items={r.mustHaves} />
          <List title={t('apply.niceToHaves')} items={r.niceToHaves} />
          {r.vocabulary.length > 0 && (
            <div><p className="eyebrow mb-2">{t('apply.vocabulary')}</p><p className="text-[13.5px] text-ink/80">{r.vocabulary.join(' · ')}</p></div>
          )}
        </div>
      </section>
    </div>
  );
}

/* ───────────────────── Historique ───────────────────── */
function Timeline({ a }: { a: AppDetail }) {
  const { t, locale } = useI18n();
  const evs = [...a.events].reverse();
  return (
    <div className="max-w-2xl">
      <h2 className="mb-5 font-display text-[22px] font-extrabold tracking-tight">{t('apply.timelineTitle')}</h2>
      <ol className="relative space-y-5 border-l-2 border-line pl-6">
        {evs.map((e) => (
          <li key={e.id} className="relative">
            <span className={clsx('absolute -left-[31px] top-1 h-3.5 w-3.5 rounded-full ring-4 ring-bg', e.to_status === 'sent_confirmed' ? 'bg-forest' : e.to_status === 'action_required' ? 'bg-accent' : e.actor === 'user' ? 'bg-ink' : 'bg-ochre')} />
            <p className="text-[14px] font-medium leading-snug">{e.message}</p>
            <p className="mt-0.5 text-[12px] text-muted">{t(`apply.actor_${e.actor}`)} · {fmtDate(e.created_at, locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{e.to_status && e.to_status !== e.from_status ? ` · ${t(`apply.st_${e.to_status}`)}` : ''}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ───────────────────── Ce qui a été envoyé ───────────────────── */
function SentTab({ a }: { a: AppDetail }) {
  const { t, locale } = useI18n();
  const s = a.submission;
  if (!s) return <EmptyState title={t('apply.notSentYet')} />;
  return (
    <div className="grid gap-10 [&>*]:min-w-0 lg:grid-cols-[1fr_1fr]">
      <section>
        <div className="mb-5 flex items-center gap-3">
          <Mascot pose="send" size={64} />
          <div>
            <h2 className="font-display text-[22px] font-extrabold tracking-tight">{t('apply.sentTitle')}</h2>
            {s.reference && <p className="text-[13.5px] text-muted">{t('apply.reference')} <span className="font-mono font-semibold text-ink">{s.reference}</span></p>}
          </div>
        </div>
        <dl className="grid grid-cols-[100px_1fr] gap-x-4 gap-y-3 border-y border-line/70 py-4 text-[14px]">
          <dt className="text-muted">{t('apply.sentTo')}</dt><dd className="font-semibold">{cleanCompany(a.job.company.name)} · {destination(s.destination)}</dd>
          <dt className="text-muted">{t('apply.sentWhen')}</dt><dd>{fmtDate(s.at, locale, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</dd>
          <dt className="text-muted">{t('apply.sentVia')}</dt><dd>{a.channelLabel}</dd>
        </dl>
        <div className="mt-5 flex flex-wrap gap-2">
          {s.cvUrl && <a href={s.cvUrl} target="_blank" rel="noopener noreferrer" className="chip"><Icon name="file" size={15} />{t('apply.sentCv')}</a>}
          {s.letterUrl && <a href={s.letterUrl} target="_blank" rel="noopener noreferrer" className="chip"><Icon name="file" size={15} />{t('apply.sentLetter')}</a>}
        </div>
        {s.manifest.personalData?.length > 0 && (
          <div className="mt-6"><p className="eyebrow mb-2">{t('apply.personalData')}</p><p className="text-[13.5px]">{s.manifest.personalData.join(', ')}</p></div>
        )}
        {(s.manifest.agreed?.length ?? 0) > 0 && (
          <div className="mt-6">
            <p className="eyebrow mb-2">{t('apply.agreedTitle')}</p>
            <ul className="space-y-1.5 text-[13.5px]">{s.manifest.agreed!.map((x, i) => <li key={i}>{x.label}{x.legal && <span className="font-semibold text-cherry"> {t('apply.legalMark')}</span>}</li>)}</ul>
          </div>
        )}
        {s.manifest.answers?.length > 0 && (
          <div className="mt-6">
            <p className="eyebrow mb-2">{t('apply.sentAnswers')}</p>
            <dl className="space-y-3 text-[13.5px]">{s.manifest.answers.map((x, i) => <div key={i}><dt className="font-semibold">{x.question}</dt><dd className="mt-0.5 whitespace-pre-line text-ink/80">{x.answer}</dd></div>)}</dl>
          </div>
        )}
      </section>
      {s.proofUrl && (
        <section>
          <p className="eyebrow mb-2">{t('apply.proof')}</p>
          <a href={s.proofUrl} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-[18px] ring-1 ring-line"><img src={s.proofUrl} alt={t('apply.proof')} className="max-h-[560px] w-full object-cover object-top" /></a>
          <p className="mt-2 text-[12px] text-muted">{t('apply.proofNote')}</p>
        </section>
      )}
    </div>
  );
}
