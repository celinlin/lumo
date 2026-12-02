import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import type { Change } from '@shared/types';
import { Badge, Button, CompanyLogo, EmptyState, EngineTag, ErrorState, Loading, MatchRing, Modal, ProgressBar, Textarea, Toggle, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { AgentMark } from '@/components/Agent';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { useSession } from '@/lib/session';
import { fmtDate, relTime } from '@/lib/format';
import { ChangeList, ChannelBadge, QualityList, StatusBadge, changedPaths, type AppDetail } from '@/features/apply/shared';
import { CvPreview, LetterPreview } from '@/features/apply/CvPreview';
import { AuthorizeSheet, destination } from '@/features/apply/AuthorizeFlow';
import { Menu } from '@/features/apply/Menu';

type Tab = 'overview' | 'cv' | 'letter' | 'answers' | 'company' | 'timeline' | 'sent';
const SENT = ['sent_confirmed', 'sent_declared', 'awaiting_response', 'interview', 'assessment', 'rejected', 'offer', 'closed'];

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

  // Poll while the agent is working on it.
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
  const run = async (fn: () => Promise<any>, okMsg?: string) => {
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

  if (error) return <div className="mx-auto max-w-5xl px-4 pt-10">{error instanceof ApiError && error.status === 404 ? <EmptyState title={t('apply.notFound')} action={<Button onClick={() => nav('/app/apply')}>{t('apply.back')}</Button>} /> : <ErrorState onRetry={() => reload()} />}</div>;
  if (loading || !data) return <div className="mx-auto max-w-5xl px-4 pt-10"><Loading /></div>;

  const a = data;
  const editable = ['pending_review', 'action_required', 'authorized'].includes(a.status);
  const hashMismatch = !!a.authorizedHash && !!a.dossierHash && a.authorizedHash !== a.dossierHash;
  const tabs: { k: Tab; label: string; dot?: boolean }[] = [
    { k: 'overview', label: t('apply.tabOverview'), dot: a.missing.length > 0 },
    { k: 'cv', label: t('apply.tabCv') },
    { k: 'letter', label: t('apply.tabLetter') },
    { k: 'answers', label: t('apply.tabAnswers') },
    { k: 'company', label: t('apply.tabCompany') },
    { k: 'timeline', label: t('apply.tabTimeline') },
    ...(a.submission ? [{ k: 'sent' as Tab, label: t('apply.tabSent') }] : []),
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-5 sm:px-6 md:pt-8 lg:px-10">
      <Link to="/app/apply" className="mb-5 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-muted hover:text-ink"><Icon name="arrowLeft" size={16} />{t('apply.back')}</Link>

      {/* ── Editorial header ── */}
      <header className="flex items-start gap-4 md:gap-6">
        <CompanyLogo name={a.job.company.name} url={a.job.company.logoUrl} size={56} className="rounded-[18px]" />
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <StatusBadge status={a.status} />
            <ChannelBadge channel={a.channel} withHelp />
            {a.job.isDemo && <Badge tone="lime">{t('common.demoBadge')}</Badge>}
            {a.match && <Badge tone="outline" className="md:hidden">{a.match.score} % {t('apply.compat')}</Badge>}
          </div>
          <h1 className="font-display text-[28px] font-extrabold leading-[1.05] tracking-[-0.03em] md:text-[40px]">{a.job.title}</h1>
          <p className="mt-1 text-[15px] text-muted">{a.job.company.name}{a.job.location ? ` · ${a.job.location}` : ''}{a.job.publishedAt ? ` · ${t('apply.published', { when: relTime(a.job.publishedAt, locale) })}` : ''}</p>
        </div>
        {a.match && (
          <div className="hidden shrink-0 items-center gap-3 rounded-xl2 bg-surface p-3 pr-4 ring-1 ring-line/70 md:flex">
            <MatchRing score={a.match.score} size={54} label={`${a.match.score} % ${t('apply.compat')}`} />
            <span className="text-[12.5px] font-semibold leading-tight text-muted">{t('apply.compat')}</span>
          </div>
        )}
      </header>

      {a.authorization.active && !hashMismatch && ['authorized', 'sending'].includes(a.status) && (
        <div className="mt-5 flex items-center gap-3 rounded-xl2 bg-forest/10 px-4 py-3 text-[13.5px] font-medium text-forest"><Icon name="shield" size={18} />{t('apply.authorizedBanner')}</div>
      )}
      {hashMismatch && <div className="mt-5 flex items-center gap-3 rounded-xl2 bg-coral/20 px-4 py-3 text-[13.5px] font-medium text-coral-ink"><Icon name="info" size={18} />{t('apply.hashMismatch')}</div>}

      {/* ── Tabs ── */}
      <nav className="scrollbar-none -mx-4 mt-6 flex gap-1 overflow-x-auto border-b border-line/70 px-4 sm:mx-0 sm:px-0" role="tablist" aria-label={a.job.title}>
        {tabs.map((x) => (
          <button key={x.k} role="tab" aria-selected={tab === x.k} onClick={() => setTab(x.k)} className={clsx('relative flex h-11 shrink-0 items-center gap-1.5 px-3.5 text-[14px] font-semibold transition-colors', tab === x.k ? 'text-ink' : 'text-muted hover:text-ink')}>
            {x.label}
            {x.dot && <span className="h-1.5 w-1.5 rounded-full bg-coral" />}
            {tab === x.k && <motion.span layoutId="detail-tab" className="absolute inset-x-2 -bottom-px h-[2.5px] rounded-full bg-ink" />}
          </button>
        ))}
      </nav>

      <motion.div key={tab} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="py-6">
        {a.status === 'preparing' ? (
          <div className="flex flex-col items-center py-14 text-center">
            <AgentMark state="preparing" size={72} />
            <h2 className="mt-6 font-display text-2xl font-extrabold">{t('apply.preparingTitle')}</h2>
            <p className="mt-2 max-w-md text-[15px] text-muted">{t('apply.preparingBody')}</p>
          </div>
        ) : tab === 'overview' ? (
          <Overview a={a} busy={busy} run={run} />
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

      {/* ── Action bar (thumb zone) ── */}
      <div className="sticky bottom-[calc(84px+env(safe-area-inset-bottom))] z-30 mt-2 md:bottom-6">
        <ActionBar a={a} busy={busy} run={run} onAuthorize={() => setAuthOpen(true)} />
      </div>

      <AuthorizeSheet open={authOpen} onClose={() => setAuthOpen(false)} items={[{ ...a, cvVersion: a.cv?.version } as any]} answersCount={{ [a.id]: a.answers.filter((x) => x.answer).length }} onDone={() => { reload(true); refreshMe(); }} />
    </div>
  );
}

type RunFn = (fn: () => Promise<any>, okMsg?: string) => Promise<any>;

/* ───────────────────── Action bar ───────────────────── */
function ActionBar({ a, busy, run, onAuthorize }: { a: AppDetail; busy: boolean; run: RunFn; onAuthorize: () => void }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const [interviewId, setInterviewId] = useState<string | null>(null);
  const official = a.officialUrl;
  const openOfficial = () => window.open(official, '_blank', 'noopener,noreferrer');
  const assisted = a.channel === 'assisted';
  let content: ReactNode = null;

  const extra = [
    ...(['pending_review', 'action_required'].includes(a.status) ? [{ label: t('apply.regenerate'), icon: 'refresh', onClick: () => run(() => api.post(`/api/applications/${a.id}/regenerate`), t('apply.regenerated')) }] : []),
    ...(a.cvDocId ? [{ label: t('apply.openStudio'), icon: 'edit', onClick: () => nav(`/app/studio/${a.cvDocId}`) }] : []),
    { label: t('apply.openOfficial'), icon: 'external', onClick: openOfficial },
    ...(a.status === 'action_required' && !assisted ? [{ label: t('apply.declareSent'), icon: 'check', onClick: () => run(() => api.post(`/api/applications/${a.id}/declare-sent`), t('apply.declaredToast')) }] : []),
  ];

  if (a.status === 'pending_review') {
    content = (
      <>
        {assisted && <Button variant="secondary" onClick={() => run(() => api.post(`/api/applications/${a.id}/declare-sent`), t('apply.declaredToast'))} disabled={busy} className="hidden sm:inline-flex">{t('apply.declareSent')}</Button>}
        <Button className="flex-1 sm:flex-none" onClick={onAuthorize} disabled={busy || a.missing.length > 0} icon={<Icon name="send" size={17} />}>{t('apply.authorizeThis')}</Button>
      </>
    );
  } else if (a.status === 'authorized') {
    content = <Button className="flex-1 sm:flex-none" variant="secondary" loading={busy} onClick={() => run(() => api.post(`/api/applications/${a.id}/revoke`), t('apply.revoked'))}>{t('apply.revoke')}</Button>;
  } else if (a.status === 'sending') {
    content = <span className="flex flex-1 items-center gap-2 text-[14px] font-semibold text-iris-ink"><AgentMark state="preparing" size={26} label="" />{t('apply.sendingNow')}</span>;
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
              const r = await api.post<{ ok: boolean; reason?: string }>(`/api/applications/${a.id}/retry`);
              if (!r.ok) throw new ApiError(409, r.reason || 'retry');
              return r;
            }, t('apply.retried'))
          }
          icon={<Icon name="refresh" size={16} />}
        >
          {t('apply.retry')}
        </Button>
      </>
    );
  } else if (SENT.includes(a.status) && a.status !== 'closed') {
    const next = ['awaiting_response', 'interview', 'assessment', 'rejected', 'offer', 'closed'].filter((s) => s !== a.status);
    content = (
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="hidden shrink-0 text-[13px] font-semibold text-muted sm:block">{t('apply.trackerIntro')}</span>
        <div className="scrollbar-none flex min-w-0 gap-1.5 overflow-x-auto">
          {next.map((s) => (
            <button key={s} disabled={busy} onClick={() => run(async () => {
              const r = await api.post<{ interviewId?: string }>(`/api/applications/${a.id}/status`, { to: s });
              if (r.interviewId) setInterviewId(r.interviewId);
              return r;
            }, t('apply.statusUpdated'))} className="chip shrink-0">{t(`apply.st_${s}`)}</button>
          ))}
        </div>
      </div>
    );
  }
  if (!content) return null;
  return (
    <>
      <div className="flex items-center gap-2 rounded-full border border-line/70 bg-surface/95 p-2 pl-3 shadow-lift backdrop-blur-xl">
        <Menu label={t('apply.more')} items={extra} />
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">{content}</div>
      </div>
      <Modal open={!!interviewId} onClose={() => setInterviewId(null)} title={t('apply.interviewCreated')} footer={<><Button variant="secondary" onClick={() => setInterviewId(null)}>{t('common.close')}</Button><Button onClick={() => nav(`/app/interviews/${interviewId}`)}>{t('apply.openInterview')}</Button></>}>
        <p className="text-[14.5px] text-muted">{a.job.company.name} · {a.job.title}</p>
      </Modal>
    </>
  );
}

/* ───────────────────── Overview ───────────────────── */
function Overview({ a, busy, run }: { a: AppDetail; busy: boolean; run: RunFn }) {
  const { t } = useI18n();
  return (
    <div className="grid gap-6 [&>*]:min-w-0 lg:grid-cols-[1.25fr_1fr]">
      <div className="space-y-6">
        {a.missing.length > 0 && <MissingForm a={a} busy={busy} run={run} />}
        {a.status === 'action_required' && a.nextStep && (
          <div className="rounded-xl2 border border-coral/60 bg-coral/10 p-5">
            <p className="eyebrow mb-1 !text-coral-ink">{t('apply.sectionAction')}</p>
            <p className="text-[15px] leading-relaxed">{a.nextStep}</p>
          </div>
        )}
        {a.match && (
          <section className="card p-5 md:p-6">
            <div className="flex items-start gap-4">
              <MatchRing score={a.match.score} size={64} />
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold">{t('apply.matchTitle')}</h2>
                <p className="mt-1 text-[14.5px] leading-relaxed">{a.match.explanation}</p>
                <p className="mt-2 text-[12px] text-muted">{t('apply.matchNote')}</p>
              </div>
            </div>
            <div className="mt-5 space-y-3">
              {a.match.breakdown.map((b) => (
                <div key={b.key} className="grid grid-cols-[110px_1fr] items-center gap-3 text-[13px] sm:grid-cols-[140px_1fr_minmax(0,180px)]">
                  <span className="font-medium">{b.label}</span>
                  <ProgressBar value={b.score * 100} label={b.label} tone={b.score >= 0.75 ? 'forest' : 'iris'} />
                  <span className="col-span-2 truncate text-muted sm:col-span-1">{b.note}</span>
                </div>
              ))}
            </div>
            {(a.match.strengths.length > 0 || a.match.gaps.length > 0) && (
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {a.match.strengths.length > 0 && (
                  <div><p className="eyebrow mb-2">{t('apply.strengths')}</p><ul className="space-y-1.5 text-[13.5px]">{a.match.strengths.map((s) => <li key={s} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-forest" />{s}</li>)}</ul></div>
                )}
                {a.match.gaps.length > 0 && (
                  <div><p className="eyebrow mb-2">{t('apply.gaps')}</p><ul className="space-y-1.5 text-[13.5px]">{a.match.gaps.map((s) => <li key={s} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-coral" />{s}</li>)}</ul></div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
      <div className="space-y-6">
        {a.quality && (
          <section className="card p-5">
            <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-bold">{t('apply.quality')} {a.quality.ok ? <Badge tone="forest">OK</Badge> : <Badge tone="coral">!</Badge>}</h2>
            <QualityList q={a.quality} />
            {a.cv?.source === 'local-engine' && <p className="mt-4 text-[12px] text-muted">{t('apply.engineLocalNote')}</p>}
          </section>
        )}
        <section className="rounded-xl2 bg-lavender/60 p-5">
          <p className="eyebrow mb-2">{t('apply.destination')}</p>
          <div className="flex items-center gap-2"><ChannelBadge channel={a.channel} /><span className="truncate text-[13.5px] font-semibold">{destination(a.officialUrl)}</span></div>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink/80">{a.channel === 'assisted' ? a.channelReason : t(`apply.channelHelp_${a.channel}`)}</p>
          <a href={a.officialUrl} target="_blank" rel="noopener noreferrer" className="link mt-3 inline-flex items-center gap-1 text-[13.5px] font-semibold">{t('apply.officialLink')} <Icon name="external" size={14} /></a>
          {a.channel === 'assisted' && a.status === 'pending_review' && <p className="mt-3 text-[12px] text-muted">{t('apply.declareSentHint')}</p>}
        </section>
      </div>
    </div>
  );
}

function MissingForm({ a, busy, run }: { a: AppDetail; busy: boolean; run: RunFn }) {
  const { t } = useI18n();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [remember, setRemember] = useState<Record<string, boolean>>({});
  const filled = a.missing.filter((m) => vals[m.key]?.trim());
  return (
    <section className="rounded-xl2 border-2 border-coral/70 bg-surface p-5 md:p-6">
      <h2 className="font-display text-lg font-bold">{t('apply.missingTitle', { n: a.missing.length })}</h2>
      <p className="mt-1 text-[13.5px] text-muted">{t('apply.missingIntro')}</p>
      <div className="mt-4 space-y-4">
        {a.missing.map((m) => (
          <div key={m.key}>
            <label htmlFor={`m-${m.key}`} className="label">{m.question}</label>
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

/* ───────────────────── CV ───────────────────── */
function CvTab({ a, busy, run, editable }: { a: AppDetail; busy: boolean; run: RunFn; editable: boolean }) {
  const { t } = useI18n();
  const nav = useNavigate();
  if (!a.cv) return <EmptyState title={t('common.empty')} />;
  const changes: Change[] = a.cv.document.changes || [];
  const hl = changedPaths(changes);
  return (
    <div className="grid gap-6 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="order-2 lg:order-1">
        <div className="sticky top-20">
          <CvPreview content={a.cv.resolved} settings={a.cv.document.settings} highlight={hl} label="CV" />
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
            <EngineTag engine={a.cv.source === 'ai' ? 'ai' : a.cv.source === 'local-engine' ? 'local' : null} />
            <span>v{a.cv.version}</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#E9F9C2]" />{t('apply.after')}</span>
          </div>
        </div>
      </div>
      <div className="order-1 lg:order-2">
        <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row">
          <div>
            <h2 className="font-display text-xl font-bold">{t('apply.changesTitle')}</h2>
            <p className="mt-1 text-[13.5px] text-muted">{t('apply.changesIntro')}</p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => nav(`/app/studio/${a.cv!.docId}`)} icon={<Icon name="edit" size={15} />}>{t('apply.openStudio')}</Button>
        </div>
        <ChangeList
          changes={changes}
          busy={busy}
          readOnly={!editable}
          onDecide={(changeId, status) => run(() => api.post(`/api/applications/${a.id}/changes`, { changeId, status }))}
          onBulk={(status) => run(() => api.post(`/api/applications/${a.id}/changes/bulk`, { status }))}
        />
      </div>
    </div>
  );
}

/* ───────────────────── Letter ───────────────────── */
function LetterTab({ a, busy, run, editable }: { a: AppDetail; busy: boolean; run: RunFn; editable: boolean }) {
  const { t } = useI18n();
  const [text, setText] = useState(a.letter?.text || '');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  useEffect(() => setText(a.letter?.text || ''), [a.letter?.versionId]);
  const words = useMemo(() => text.trim().split(/\s+/).filter(Boolean).length, [text]);
  if (!a.letter)
    return (
      <EmptyState
        title={t('apply.letterNone')}
        action={editable && <Button onClick={() => run(() => api.post(`/api/applications/${a.id}/letter/generate`))} loading={busy} icon={<Icon name="sparkle" size={17} />}>{t('apply.letterGenerate')}</Button>}
      />
    );
  const dirty = text !== a.letter.text;
  return (
    <div className="grid gap-6 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-xl font-bold">{t('apply.letterTitle')}</h2>
            <EngineTag engine={a.letter.engine === 'ai' ? 'ai' : a.letter.engine === 'local-engine' ? 'local' : null} />
          </div>
          <div className="inline-flex rounded-full bg-raised p-1" role="tablist">
            {(['edit', 'preview'] as const).map((k) => (
              <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={clsx('h-8 rounded-full px-3.5 text-[12.5px] font-semibold', mode === k ? 'bg-surface shadow-sm' : 'text-muted')}>{k === 'edit' ? t('common.edit') : t('apply.preview')}</button>
            ))}
          </div>
        </div>
        {mode === 'edit' ? (
          <>
            <Textarea aria-label={t('apply.letterTitle')} value={text} onChange={(e) => setText(e.target.value)} readOnly={!editable} className="[&_textarea]:min-h-[420px] [&_textarea]:font-[450] [&_textarea]:leading-[1.7]" />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] text-muted tabular">{t('apply.words', { n: words })}</span>
              {editable && (
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => run(() => api.del(`/api/applications/${a.id}/letter`))} disabled={busy}>{t('apply.letterRemove')}</Button>
                  <Button size="sm" variant="ink" disabled={!dirty || busy} loading={busy} onClick={() => run(() => api.put(`/api/applications/${a.id}/letter`, { text }), t('apply.letterSaved'))}>{t('common.save')}</Button>
                </div>
              )}
            </div>
          </>
        ) : (
          <LetterPreview text={text} name={a.cv?.resolved.header.name || ''} contact={[a.cv?.resolved.header.email, a.cv?.resolved.header.phone].filter(Boolean).join(' · ')} />
        )}
      </div>
      <aside className="space-y-4">
        {a.letter.sources.length > 0 && (
          <div className="card p-5">
            <p className="eyebrow mb-2">{t('apply.sourcesUsed')}</p>
            <ul className="space-y-1.5 text-[13px]">
              {[...new Set(a.letter.sources)].map((s) => (
                <li key={s} className="truncate">{/^https?:/.test(s) ? <a className="link" href={s} target="_blank" rel="noopener noreferrer">{destination(s)}</a> : s.startsWith('/') ? destination(s) : s}</li>
              ))}
            </ul>
          </div>
        )}
        {a.research?.facts?.length ? (
          <div className="rounded-xl2 bg-lavender/50 p-5 text-[13.5px] leading-relaxed">
            <p className="eyebrow mb-2">{t('apply.companyVerified')}</p>
            <ul className="space-y-2">{a.research.facts.slice(0, 3).map((f, i) => <li key={i}>{f.text}</li>)}</ul>
          </div>
        ) : null}
      </aside>
    </div>
  );
}

/* ───────────────────── Answers ───────────────────── */
function AnswersTab({ a, busy, run, editable }: { a: AppDetail; busy: boolean; run: RunFn; editable: boolean }) {
  const { t } = useI18n();
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(a.answers.map((x) => [x.key, x.answer || ''])));
  const [remember, setRemember] = useState<Record<string, boolean>>({});
  useEffect(() => setVals(Object.fromEntries(a.answers.map((x) => [x.key, x.answer || '']))), [a.answers]);
  const dirty = a.answers.filter((x) => (x.answer || '') !== (vals[x.key] || '') || remember[x.key]);
  return (
    <div className="max-w-3xl">
      <h2 className="font-display text-xl font-bold">{t('apply.answersTitle')}</h2>
      <p className="mb-5 mt-1 text-[13.5px] text-muted">{t('apply.missingIntro')}</p>
      <ul className="space-y-4">
        {a.answers.map((x) => (
          <li key={x.key} className="card p-4 md:p-5">
            <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
              <label htmlFor={`ans-${x.key}`} className="text-[14.5px] font-semibold">{x.question}{x.required && <span className="text-coral-ink"> *</span>}</label>
              <Badge tone={x.source === 'validated' || x.source === 'user' ? 'forest' : x.source === 'passport' ? 'outline' : 'iris'}>{t(`apply.source_${x.source}`)}</Badge>
            </div>
            <textarea id={`ans-${x.key}`} rows={x.key.startsWith('why') || x.key === 'relevant_experience' ? 4 : 2} readOnly={!editable} className={clsx('field resize-y', x.required && !vals[x.key] && 'border-coral-ink')} placeholder={t('apply.answerPlaceholder')} value={vals[x.key] || ''} onChange={(e) => setVals((v) => ({ ...v, [x.key]: e.target.value }))} />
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

/* ───────────────────── Company ───────────────────── */
function CompanyTab({ a }: { a: AppDetail }) {
  const { t } = useI18n();
  const r = a.research;
  if (!r) return <EmptyState title={t('apply.noResearch')} art={<AgentMark state="searching" size={60} />} />;
  const List = ({ title, items }: { title: string; items: string[] }) =>
    items.length ? (
      <div>
        <p className="eyebrow mb-2">{title}</p>
        <ul className="space-y-1.5 text-[14px] leading-relaxed">{items.map((m, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink/50" />{m}</li>)}</ul>
      </div>
    ) : null;
  return (
    <div className="grid gap-6 [&>*]:min-w-0 lg:grid-cols-2">
      <section className="card p-5 md:p-6">
        <div className="mb-4 flex items-center gap-2"><Badge tone="forest" icon={<Icon name="check" size={12} strokeWidth={2.6} />}>{t('common.verified')}</Badge><h2 className="font-display text-lg font-bold">{t('apply.companyVerified')}</h2></div>
        {r.facts.length ? (
          <ul className="space-y-4">
            {r.facts.map((f, i) => (
              <li key={i}>
                <p className="font-serif text-[19px] leading-snug">« {f.text} »</p>
                <p className="mt-1 text-[12px] text-muted">{f.url && /^https?:/.test(f.url) ? <a className="link" href={f.url} target="_blank" rel="noopener noreferrer">{f.source}</a> : f.source}</p>
              </li>
            ))}
          </ul>
        ) : <p className="text-[14px] text-muted">{t('common.empty')}</p>}
      </section>
      <section className="rounded-xl2 bg-lavender/50 p-5 md:p-6">
        <div className="mb-4 flex items-center gap-2"><Badge tone="iris">{t('common.aiInterpretation')}</Badge><h2 className="font-display text-lg font-bold">{t('apply.companyInterpretation')}</h2><EngineTag engine={r.engine === 'ai' ? 'ai' : 'local'} /></div>
        <p className="mb-5 text-[14.5px] leading-relaxed">{r.summary}</p>
        <div className="space-y-5">
          <List title={t('apply.missions')} items={r.missions} />
          <List title={t('apply.mustHaves')} items={r.mustHaves} />
          <List title={t('apply.niceToHaves')} items={r.niceToHaves} />
          {r.vocabulary.length > 0 && (
            <div><p className="eyebrow mb-2">{t('apply.vocabulary')}</p><div className="flex flex-wrap gap-1.5">{r.vocabulary.map((v) => <span key={v} className="rounded-full bg-surface px-2.5 py-1 text-[12.5px] font-medium">{v}</span>)}</div></div>
          )}
        </div>
      </section>
    </div>
  );
}

/* ───────────────────── Timeline ───────────────────── */
function Timeline({ a }: { a: AppDetail }) {
  const { t, locale } = useI18n();
  const evs = [...a.events].reverse();
  return (
    <div className="max-w-2xl">
      <h2 className="mb-5 font-display text-xl font-bold">{t('apply.timelineTitle')}</h2>
      <ol className="relative space-y-5 border-l-2 border-line pl-6">
        {evs.map((e) => (
          <li key={e.id} className="relative">
            <span className={clsx('absolute -left-[31px] top-1 h-3.5 w-3.5 rounded-full ring-4 ring-bg', e.to_status === 'sent_confirmed' ? 'bg-forest' : e.to_status === 'action_required' ? 'bg-coral' : e.actor === 'user' ? 'bg-iris' : 'bg-ink/40')} />
            <p className="text-[14px] font-medium leading-snug">{e.message}</p>
            <p className="mt-0.5 text-[12px] text-muted">{t(`apply.actor_${e.actor}`)} · {fmtDate(e.created_at, locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{e.to_status && e.to_status !== e.from_status ? ` · ${t(`apply.status_${e.to_status}`)}` : ''}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ───────────────────── Sent ───────────────────── */
function SentTab({ a }: { a: AppDetail }) {
  const { t, locale } = useI18n();
  const s = a.submission;
  if (!s) return <EmptyState title={t('apply.notSentYet')} />;
  return (
    <div className="grid gap-6 [&>*]:min-w-0 lg:grid-cols-[1fr_1fr]">
      <section className="card p-5 md:p-6">
        <h2 className="mb-4 font-display text-xl font-bold">{t('apply.sentTitle')}</h2>
        <dl className="grid grid-cols-[90px_1fr] gap-x-4 gap-y-3 text-[14px]">
          <dt className="text-muted">{t('apply.sentTo')}</dt><dd className="font-semibold">{a.job.company.name} · {destination(s.destination)}</dd>
          <dt className="text-muted">{t('apply.sentWhen')}</dt><dd>{fmtDate(s.at, locale, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</dd>
          <dt className="text-muted">{t('apply.sentVia')}</dt><dd>{a.channelLabel}</dd>
          {s.reference && <><dt className="text-muted">{t('apply.reference')}</dt><dd className="font-mono font-semibold">{s.reference}</dd></>}
        </dl>
        <div className="mt-5 flex flex-wrap gap-2">
          {s.cvUrl && <a href={s.cvUrl} target="_blank" rel="noopener noreferrer" className="chip"><Icon name="file" size={15} />{t('apply.sentCv')}</a>}
          {s.letterUrl && <a href={s.letterUrl} target="_blank" rel="noopener noreferrer" className="chip"><Icon name="file" size={15} />{t('apply.sentLetter')}</a>}
        </div>
        {s.manifest.personalData?.length > 0 && (
          <div className="mt-6"><p className="eyebrow mb-2">{t('apply.personalData')}</p><p className="text-[13.5px]">{s.manifest.personalData.join(', ')}</p></div>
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
          <a href={s.proofUrl} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl2 ring-1 ring-line"><img src={s.proofUrl} alt={t('apply.proof')} className="max-h-[520px] w-full object-cover object-top" /></a>
        </section>
      )}
    </div>
  );
}
