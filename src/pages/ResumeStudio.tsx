import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import clsx from 'clsx';
import type { Change } from '@shared/types';
import { type CvContent, type CvDocument, type CvSettings, cvToText, resolveCv } from '@shared/cv';
import { Button, EmptyState, ErrorState, IconButton, Loading, Segmented, Sheet, useToast } from '@/components/ui';
import { Mascot } from '@/components/Mascot';
import { Icon } from '@/components/Icon';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { fmtDate } from '@/lib/format';
import { A4_H, CvPreview } from '@/features/apply/CvPreview';
import { ChangeList, changedPaths } from '@/features/apply/shared';
import { CvDiff } from '@/features/apply/CvDiff';
import { ContentEditor } from '@/features/studio/ContentEditor';
import { DesignPanel } from '@/features/studio/DesignPanel';

interface DocPayload {
  id: string; kind: string; title: string; applicationId: string | null; applicationStatus: string | null; job: { title: string; company: string } | null;
  versionId: string | null; version: number; source: string | null; document: (CvDocument & { passportFp?: string }) | null;
}
type PanelTab = 'content' | 'design' | 'changes' | 'history';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const LOCKED = ['sending', 'sent_confirmed', 'sent_declared', 'awaiting_response', 'interview', 'assessment', 'rejected', 'offer', 'closed'];

export default function ResumeStudio() {
  const { docId = 'master' } = useParams();
  const { t, locale } = useI18n();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get<DocPayload>(`/api/documents/${docId}`), [docId]);
  const isMaster = docId === 'master' || data?.kind === 'cv_master';
  const locked = !!data?.applicationStatus && LOCKED.includes(data.applicationStatus);

  const [content, setContent] = useState<CvContent | null>(null);
  const [settings, setSettings] = useState<CvSettings | null>(null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>('idle');
  const [tab, setTab] = useState<PanelTab>('content');
  const [panelOpen, setPanelOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [heightPx, setHeightPx] = useState(A4_H);
  const [target, setTarget] = useState<1 | 2>(() => { try { return localStorage.getItem('lumo.cvTarget') === '2' ? 2 : 1; } catch { return 1; } });
  const [atsOpen, setAtsOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const timer = useRef<any>(null);
  const pending = useRef<{ content?: CvContent; settings?: CvSettings } | null>(null);

  useEffect(() => {
    if (!data?.document) return;
    setContent(resolveCv(data.document));
    setSettings(data.document.settings);
    setVersionId(data.versionId);
  }, [data?.versionId]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    const p = pending.current;
    if (!p || !data) return versionId;
    pending.current = null;
    setSave('saving');
    try {
      const url = isMaster ? '/api/documents/master' : `/api/documents/${data.id}`;
      const r = await api.put<{ versionId: string; revoked?: boolean }>(url, p);
      setVersionId(r.versionId);
      setSave('saved');
      if (r.revoked) toast.push({ title: t('studio.revokedByEdit'), tone: 'error' });
      return r.versionId;
    } catch {
      setSave('error');
      return versionId;
    }
  }, [data, isMaster, versionId, t, toast]);

  const schedule = (patch: { content?: CvContent; settings?: CvSettings }) => {
    pending.current = { ...(pending.current || {}), ...patch };
    setSave('saving');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 900);
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const onContent = (c: CvContent) => { setContent(c); schedule({ content: c }); };
  const onSettings = (s: CvSettings) => { setSettings(s); schedule({ settings: s }); };

  const pages = Math.max(1, Math.ceil((heightPx - 2) / A4_H));
  const overflow = pages > target;
  const changes: Change[] = data?.document?.changes || [];
  const pendingChanges = changes.filter((c) => c.status === 'pending').length;
  const highlight = useMemo(() => (isMaster ? undefined : changedPaths(changes)), [changes, isMaster]);

  const doExport = async (format: 'pdf' | 'docx') => {
    setExporting(format);
    const vid = (await flush()) || versionId;
    setExporting(null);
    if (vid) window.location.href = `/api/documents/versions/${vid}/export?format=${format}`;
  };

  const decide = async (changeId: string, status: Change['status']) => {
    if (!data?.applicationId) return;
    await flush();
    try {
      const r = await api.post<{ revoked?: boolean }>(`/api/applications/${data.applicationId}/changes`, { changeId, status });
      if (r.revoked) toast.push({ title: t('studio.revokedByEdit'), tone: 'error' });
      reload(true);
    } catch (e) {
      toast.push({ title: t('common.error'), body: e instanceof ApiError ? e.code : undefined, tone: 'error' });
    }
  };
  const bulk = async (status: Change['status']) => {
    if (!data?.applicationId) return;
    await flush();
    await api.post(`/api/applications/${data.applicationId}/changes/bulk`, { status });
    reload(true);
  };

  if (error) return <div className="mx-auto max-w-5xl px-4 pt-10">{error instanceof ApiError && error.status === 404 ? <EmptyState title={t('studio.notFound')} art={<Mascot pose="explore" size={120} />} /> : <ErrorState onRetry={() => reload()} />}</div>;
  if (loading || !data || !content || !settings) return <div className="mx-auto max-w-5xl px-4 pt-10"><Loading /></div>;

  const panelTabs: { k: PanelTab; label: string; badge?: number }[] = [
    { k: 'content', label: t('studio.content') },
    { k: 'design', label: t('studio.design') },
    ...(!isMaster ? [{ k: 'changes' as PanelTab, label: t('studio.changes'), badge: pendingChanges }] : []),
    { k: 'history', label: t('studio.history') },
  ];

  const panel = (
    <div>
      <div className="flex flex-wrap gap-1" role="tablist">
        {panelTabs.map((x) => (
          <button key={x.k} role="tab" aria-selected={tab === x.k} onClick={() => setTab(x.k)} className={clsx('flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition', tab === x.k ? 'bg-ink text-bg' : 'text-muted hover:bg-ink/5 hover:text-ink')}>
            {x.label}
            {!!x.badge && <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10.5px] text-on-accent">{x.badge}</span>}
          </button>
        ))}
      </div>
      {tab === 'content' && <ContentEditor value={content} onChange={onContent} readOnly={locked} tailored={!isMaster} />}
      {tab === 'design' && <DesignPanel value={settings} onChange={onSettings} readOnly={locked} />}
      {tab === 'changes' && (
        <div className="py-4">
          {data.document && content && (
            <div className="mb-5 rounded-[16px] bg-surface p-4 ring-1 ring-line/80">
              <p className="eyebrow mb-1">{t('studio.diffTitle')}</p>
              <CvDiff before={(data.document as any).origin || resolveCv({ ...data.document, changes: [] })} after={content} compact />
            </div>
          )}
          <ChangeList changes={changes} onDecide={decide} onBulk={bulk} readOnly={locked} />
        </div>
      )}
      {tab === 'history' && <History docId={isMaster ? 'master' : data.id} current={versionId} locked={locked} onRestored={() => { reload(true); toast.push({ title: t('studio.restored'), tone: 'success' }); }} />}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6 md:pt-8 lg:px-10">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {data.applicationId ? (
            <Link to={`/app/apply/${data.applicationId}?tab=cv`} className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink"><Icon name="arrowLeft" size={15} />{t('studio.backToDossier')}</Link>
          ) : (
            <Link to="/app/profile" className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink"><Icon name="arrowLeft" size={15} />{t('studio.backToProfile')}</Link>
          )}
          <p className="eyebrow">{t('studio.eyebrow')}</p>
          <h1 className="mt-1 truncate font-display text-[30px] font-extrabold leading-[1.02] tracking-[-0.005em] md:text-[44px]">{isMaster ? t('studio.masterTitle') : data.job ? `${data.job.company} · ${data.job.title}` : data.title}</h1>
          <p className="mt-1 max-w-2xl text-[13.5px] text-muted">{locked ? t('studio.locked') : isMaster ? t('studio.masterNote') : t('studio.tailoredNote', { company: data.job?.company || '' })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SaveIndicator s={save} />
          {!isMaster && <Button size="sm" variant="secondary" onClick={() => setCompareOpen(true)} icon={<Icon name="eye" size={15} />}>{t('studio.compare')}</Button>}
          <Button size="sm" variant="secondary" onClick={() => setAtsOpen(true)} icon={<Icon name="file" size={15} />}>{t('studio.atsPreview')}</Button>
          <Button size="sm" variant="ink" loading={exporting === 'pdf'} onClick={() => doExport('pdf')} icon={<Icon name="download" size={15} />}>{t('studio.exportPdf')}</Button>
          <Button size="sm" variant="secondary" loading={exporting === 'docx'} onClick={() => doExport('docx')}>{t('studio.exportDocx')}</Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        {/* Preview */}
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2" aria-live="polite">
              <span className={clsx('inline-flex items-center gap-1.5 text-[13px] font-semibold', overflow ? 'text-accent-ink' : 'text-forest')}><span className={clsx('h-2 w-2 rounded-full', overflow ? 'bg-accent' : 'bg-forest')} />{overflow ? t('studio.overflow', { target }) : t('studio.fits', { target })}</span>
              <span className="text-[12.5px] text-muted tabular">{t('studio.pages', { n: pages })}</span>
              <Segmented size="sm" label="target" value={String(target) as '1' | '2'} onChange={(v) => { const n = v === '2' ? 2 : 1; setTarget(n); try { localStorage.setItem('lumo.cvTarget', String(n)); } catch {} }} options={[{ value: '1', label: '1 p.' }, { value: '2', label: '2 p.' }]} />
            </div>
            <div className="flex items-center gap-1 rounded-full bg-raised p-1">
              <IconButton label={t('studio.zoomOut')} className="!h-8 !w-8" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}><span className="text-lg leading-none">−</span></IconButton>
              <button onClick={() => setZoom(1)} className="h-8 min-w-[56px] rounded-full px-2 text-[12px] font-semibold tabular hover:bg-surface">{zoom === 1 ? t('studio.fit') : `${Math.round(zoom * 100)} %`}</button>
              <IconButton label={t('studio.zoomIn')} className="!h-8 !w-8" onClick={() => setZoom((z) => Math.min(2, +(z + 0.2).toFixed(1)))}><span className="text-lg leading-none">+</span></IconButton>
            </div>
          </div>
          {overflow && <p className="mb-3 rounded-[14px] bg-accent-tint px-3 py-2 text-[13px] text-accent-ink">{t('studio.overflowHint')}</p>}
          <div className="rounded-[24px] bg-raised/70 p-3 shadow-[inset_0_1px_0_rgb(var(--ink)/.04)] sm:p-8">
            <CvPreview content={content} settings={settings} highlight={highlight} zoom={zoom} onMeasure={setHeightPx} label={t('studio.preview')} />
          </div>
        </div>

        {/* Side panel (desktop) */}
        <aside className="hidden lg:block">
          <div className="sticky top-6 max-h-[calc(100dvh-48px)] overflow-y-auto border-l border-line pl-6">{panel}</div>
        </aside>
      </div>

      {/* Mobile: floating edit button in the thumb zone → bottom sheet */}
      <div className="sticky bottom-[calc(84px+env(safe-area-inset-bottom))] z-30 mt-4 flex justify-center lg:hidden">
        <Button size="lg" variant="ink" className="shadow-lift" onClick={() => setPanelOpen(true)} icon={<Icon name="edit" size={18} />}>{t('studio.editPanel')}{pendingChanges ? ` · ${pendingChanges}` : ''}</Button>
      </div>
      <Sheet open={panelOpen} onClose={() => setPanelOpen(false)} title={t('studio.editPanel')}>{panel}</Sheet>

      <Sheet open={atsOpen} onClose={() => setAtsOpen(false)} title={t('studio.atsTitle')} wide>
        <p className="mb-3 text-[13.5px] text-muted">{t('studio.atsIntro')}</p>
        <pre className="whitespace-pre-wrap break-words rounded-[16px] bg-raised p-4 font-mono text-[12.5px] leading-relaxed">{cvToText(content, settings)}</pre>
      </Sheet>

      {!isMaster && <CompareSheet open={compareOpen} onClose={() => setCompareOpen(false)} tailored={content} tailoredSettings={settings} />}
    </div>
  );

  function SaveIndicator({ s }: { s: SaveState }) {
    if (s === 'idle') return null;
    return (
      <span className={clsx('inline-flex items-center gap-1.5 px-2 text-[12.5px] font-semibold', s === 'error' ? 'text-accent-ink' : 'text-muted')} aria-live="polite">
        <span className={clsx('h-2 w-2 rounded-full', s === 'saving' ? 'animate-pulse bg-ochre' : s === 'saved' ? 'bg-forest' : 'bg-accent')} />
        {s === 'saving' ? t('studio.saving') : s === 'saved' ? t('studio.saved') : t('studio.saveError')}
        {s === 'error' && <button className="underline" onClick={() => { pending.current = { content: content!, settings: settings! }; flush(); }}>{t('common.retry')}</button>}
      </span>
    );
  }
  void locale;
}

function History({ docId, current, locked, onRestored }: { docId: string; current: string | null; locked: boolean; onRestored: () => void }) {
  const { t, locale } = useI18n();
  const { data, loading, error, reload } = useAsync(() => api.get<{ id: string; version: number; source: string; note: string | null; created_at: string; current: boolean }[]>(`/api/documents/${docId}/versions`), [docId, current]);
  const [busy, setBusy] = useState<string | null>(null);
  if (error) return <ErrorState onRetry={() => reload()} />;
  if (loading || !data) return <Loading />;
  return (
    <ol className="space-y-2 py-4">
      {data.map((v) => (
        <li key={v.id} className={clsx('flex items-center gap-3 rounded-xl2 border p-3', v.current ? 'border-ink bg-accent-tint/40' : 'border-line/80')}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised font-display text-[13px] font-bold tabular">v{v.version}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold">{t(`studio.source_${v.source}`) !== `studio.source_${v.source}` ? t(`studio.source_${v.source}`) : v.source}</span>
            <span className="block truncate text-[12px] text-muted">{fmtDate(v.created_at, locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{v.note ? ` · ${v.note}` : ''}</span>
          </span>
          {v.current ? (
            <span className="text-[12.5px] font-semibold text-accent-ink">{t('studio.current')}</span>
          ) : (
            !locked && (
              <Button size="sm" variant="secondary" loading={busy === v.id} onClick={async () => { setBusy(v.id); try { await api.post(`/api/documents/${docId}/versions/${v.id}/restore`); onRestored(); } finally { setBusy(null); } }}>
                {t('studio.restore')}
              </Button>
            )
          )}
        </li>
      ))}
    </ol>
  );
}

function CompareSheet({ open, onClose, tailored, tailoredSettings }: { open: boolean; onClose: () => void; tailored: CvContent; tailoredSettings: CvSettings }) {
  const { t } = useI18n();
  const { data, loading } = useAsync(() => (open ? api.get<DocPayload>('/api/documents/master') : Promise.resolve(null)), [open]);
  const [side, setSide] = useState<'master' | 'tailored'>('tailored');
  return (
    <Sheet open={open} onClose={onClose} title={t('studio.compareTitle')} wide>
      {loading || !data?.document ? (
        <Loading />
      ) : (
        <>
          <div className="mb-4 md:hidden">
            <Segmented label="compare" value={side} onChange={setSide} options={[{ value: 'master', label: t('studio.masterLabel') }, { value: 'tailored', label: t('studio.tailoredLabel') }]} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className={clsx(side !== 'master' && 'hidden md:block')}>
              <p className="eyebrow mb-2">{t('studio.masterLabel')}</p>
              <CvPreview content={resolveCv(data.document)} settings={data.document.settings} />
            </div>
            <div className={clsx(side !== 'tailored' && 'hidden md:block')}>
              <p className="eyebrow mb-2">{t('studio.tailoredLabel')}</p>
              <CvPreview content={tailored} settings={tailoredSettings} />
            </div>
          </div>
        </>
      )}
    </Sheet>
  );
}
