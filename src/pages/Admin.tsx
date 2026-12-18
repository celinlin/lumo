import { useState } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { relTime } from '@/lib/format';
import { Page } from '@/components/AppShell';
import { Button, EmptyState, ErrorState, Input, Loading, Rule, Kicker, PaperCard, Segmented, useToast } from '@/components/ui';
import { Mascot } from '@/components/Mascot';
import { BoardRow, type Board } from '@/features/admin/BoardRow';
import { AudienceBlock } from '@/features/admin/Audience';

interface Overview {
  activeOffers: number; expiredOffers: number; companies: number; withLogo: number; withSalary: number; duplicatesMerged: number;
  boards: { total: number; enabled: number; failing: number };
  last24h: { created: number; updated: number; expired: number; reopened: number; merged: number };
  bySource: { source: string; n: number }[]; lastRun: string | null; intervalMin: number;
}
interface Connector { id: string; label: string; kind: string; status: string; requires: string | null; boards: number; mode: string }
interface ApplyConn { id: string; label: string; status: string; requires: string; configured: number }
interface Run { id: string; company: string | null; connector: string; trigger: string; startedAt: string; durationMs: number | null; fetched: number; created: number; updated: number; expired: number; ok: boolean | null; error: string | null }

const STATUS_DOT: Record<string, string> = { active: 'bg-forest', needs_credentials: 'bg-warning', needs_partnership: 'bg-ink/50', not_allowed: 'bg-ink/30', disabled: 'bg-ink/30' };

export default function Admin() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const me = useAsync(() => api.get<{ admin: boolean }>('/api/admin/me'), []);
  const ov = useAsync(() => api.get<Overview>('/api/admin/overview'), [], { pollMs: 30000 });
  const conns = useAsync(() => api.get<{ sources: Connector[]; apply: ApplyConn[] }>('/api/admin/connectors'), []);
  const boards = useAsync(() => api.get<Board[]>('/api/admin/boards'), [], { pollMs: 30000 });
  const runs = useAsync(() => api.get<Run[]>('/api/admin/runs?limit=30'), [], { pollMs: 30000 });
  const [url, setUrl] = useState('');
  const [company, setCompany] = useState('');
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<'all' | 'failing'>('all');

  if (me.data && !me.data.admin)
    return <Page title={t('admin.forbidden')}><EmptyState title={t('admin.forbidden')} body={t('admin.forbiddenBody')} pose="blocked" /></Page>;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setAdding(true);
    try {
      const r = await api.post<{ company: string; ats: string; count: number }>('/api/admin/boards', { url: url.trim(), company: company.trim() || undefined });
      toast.push({ title: t('admin.added', { company: r.company, ats: r.ats, count: r.count }), tone: 'success' });
      setUrl('');
      setCompany('');
      boards.reload(true);
      conns.reload(true);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'unreachable';
      toast.push({ title: t(`admin.err_${code}`) !== `admin.err_${code}` ? t(`admin.err_${code}`) : t('common.error'), tone: 'error' });
    } finally {
      setAdding(false);
    }
  };

  const runAll = async () => {
    await api.post('/api/admin/run').catch(() => {});
    toast.push({ title: t('admin.runAllDone') });
    setTimeout(() => { ov.reload(true); boards.reload(true); runs.reload(true); }, 8000);
  };

  const o = ov.data;
  const shownBoards = (boards.data || []).filter((b) => filter === 'all' || b.lastError);

  return (
    <Page eyebrow={t('admin.eyebrow')} title={t('admin.title')} intro={t('admin.intro')} wide actions={<Button variant="secondary" onClick={runAll}>{t('admin.runAll')}</Button>}>
      {ov.error && !o ? <ErrorState onRetry={() => ov.reload()} /> : !o ? <Loading /> : (
        <section aria-label={t('admin.activeOffers')} className="grid gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-end">
          {/* Headline figures as an editorial line, not a grid of tiles */}
          <div>
            <p className="font-display text-[64px] font-medium leading-[0.9] tracking-[-0.005em] tabular md:text-[96px]">{o.activeOffers.toLocaleString(locale)}</p>
            <p className="mt-2 text-[16px] text-muted">
              {t('admin.activeOffers')} · <strong className="text-ink">{o.companies}</strong> {t('admin.companies')} · <strong className="text-ink">{o.duplicatesMerged}</strong> {t('admin.merged')}
            </p>
            <p className="mt-4 text-[14px] text-muted">{t('admin.every', { n: o.intervalMin })} {o.lastRun ? t('admin.lastRun', { when: relTime(o.lastRun, locale) }) : t('admin.never')}</p>
          </div>
          <PaperCard className="p-5">
            <Kicker>{t('admin.last24')}</Kicker>
            <dl className="mt-3 grid grid-cols-4 divide-x divide-ink/10">
              {(['created', 'updated', 'expired', 'reopened'] as const).map((k) => (
                <div key={k} className="px-3 first:pl-0">
                  <dt className="text-[12px] text-muted">{t(`admin.${k}`)}</dt>
                  <dd className={clsx('font-display text-[28px] font-medium tabular', k === 'created' && 'text-accent-ink')}>{o.last24h[k]}</dd>
                </div>
              ))}
            </dl>
          </PaperCard>
        </section>
      )}

      {/* Audience: cookieless, anonymous (server/routes/metrics.ts) */}
      <Rule index="A" label={t('admin.audience')} className="mb-4 mt-14" />
      <AudienceBlock />

      {/* 01 — Connectors */}
      <Rule index={1} label={t('admin.connectors')} className="mb-4 mt-14" />
      <p className="mb-5 max-w-2xl text-[14px] text-muted">{t('admin.connectorsIntro')}</p>
      {conns.error ? <ErrorState onRetry={() => conns.reload()} /> : !conns.data ? <Loading /> : (
        <ul className="divide-y divide-ink/10 border-y border-ink/10">
          {conns.data.sources.map((c) => (
            <li key={c.id} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 py-3.5 lg:grid-cols-[180px_130px_minmax(0,1fr)_auto] lg:items-baseline">
              <p className="font-display text-[17px] font-medium">{c.label}</p>
              <p className="flex items-center justify-end gap-2 text-[13px] font-semibold lg:order-last">
                <span className={clsx('h-2 w-2 rounded-full', STATUS_DOT[c.status])} aria-hidden />{t(`admin.status_${c.status}`)}
              </p>
              <p className="text-[13px] font-semibold tracking-[0.005em] text-muted">{t(`admin.kind_${c.kind}`)}{c.boards ? ` · ${t('admin.boardsCount', { n: c.boards })}` : ''}</p>
              <p className="col-span-2 text-[14px] leading-relaxed text-muted lg:col-span-1">{c.requires}</p>
            </li>
          ))}
        </ul>
      )}

      {/* 02 — Apply connectors */}
      <Rule index={2} label={t('admin.apply')} className="mb-4 mt-14" />
      <p className="mb-5 max-w-2xl text-[14px] text-muted">{t('admin.applyIntro')}</p>
      {conns.data && (
        <ul className="divide-y divide-ink/10 border-y border-ink/10">
          {conns.data.apply.map((a) => (
            <li key={a.id} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 py-3.5 lg:grid-cols-[260px_minmax(0,1fr)_auto] lg:items-baseline">
              <p className="font-semibold">{a.label}</p>
              <p className="flex items-center justify-end gap-2 text-[13px] font-semibold lg:order-last">
                <span className={clsx('h-2 w-2 rounded-full', STATUS_DOT[a.status])} aria-hidden />{t(`admin.status_${a.status}`)}
              </p>
              <p className="col-span-2 text-[14px] text-muted lg:col-span-1">{a.requires}</p>
            </li>
          ))}
        </ul>
      )}

      {/* 03 — Boards */}
      <Rule index={3} label={t('admin.boards')} className="mb-4 mt-14" />
      <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
        <p className="max-w-2xl text-[14px] text-muted">{t('admin.boardsIntro')}</p>
        <form onSubmit={add} className="space-y-2.5" aria-label={t('admin.add')}>
          <Kicker tone="ink">{t('admin.add')}</Kicker>
          <Input aria-label={t('admin.addPlaceholder')} placeholder={t('admin.addPlaceholder')} value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" />
          <div className="flex gap-2">
            <Input aria-label={t('admin.addCompany')} placeholder={t('admin.addCompany')} value={company} onChange={(e) => setCompany(e.target.value)} className="flex-1" />
            <Button type="submit" loading={adding} disabled={!url.trim()}>{t('admin.addCta')}</Button>
          </div>
        </form>
      </div>
      <div className="mb-3 flex justify-end">
        <Segmented size="sm" label={t('admin.filter')} value={filter} onChange={setFilter} options={[{ value: 'all', label: t('admin.all') }, { value: 'failing', label: `${t('admin.onlyFailing')}${o?.boards.failing ? ` · ${o.boards.failing}` : ''}` }]} />
      </div>
      {boards.error ? <ErrorState onRetry={() => boards.reload()} /> : !boards.data ? <Loading /> : (
        <div role="table" aria-label={t('admin.boards')} className="border-y border-ink/10">
          <div role="row" className="hidden grid-cols-[1.4fr_1fr_90px_110px_150px_200px] gap-4 border-b border-ink/10 py-2.5 text-[12px] font-semibold tracking-[0.005em] text-muted xl:grid">
            <span role="columnheader">{t('admin.colCompany')}</span><span role="columnheader">{t('admin.colSource')}</span><span role="columnheader" className="text-right">{t('admin.colOffers')}</span>
            <span role="columnheader" className="text-right">{t('admin.col24')}</span><span role="columnheader">{t('admin.colLast')}</span><span role="columnheader" className="text-right">{t('admin.colState')}</span>
          </div>
          {shownBoards.length === 0 ? <p className="py-6 text-center text-[14px] text-muted">{t('admin.runsEmpty')}</p> : shownBoards.map((b) => <BoardRow key={b.id} b={b} onChanged={() => { boards.reload(true); ov.reload(true); runs.reload(true); }} />)}
        </div>
      )}

      {/* 04 — Runs */}
      <Rule index={4} label={t('admin.runs')} className="mb-4 mt-14" />
      {runs.error ? <ErrorState onRetry={() => runs.reload()} /> : !runs.data ? <Loading /> : runs.data.length === 0 ? (
        <EmptyState title={t('admin.runsEmpty')} art={<Mascot pose="explore" size={110} />} />
      ) : (
        <ol className="mb-16 divide-y divide-ink/10 border-y border-ink/10 text-[14px]">
          {runs.data.map((r) => (
            <li key={r.id} className="grid grid-cols-[1fr_auto] gap-x-4 py-2.5 lg:grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)_auto]">
              <span className="text-muted tabular">{relTime(r.startedAt, locale)} · {t(`admin.trigger_${r.trigger}`)}</span>
              <span className="text-right font-semibold lg:order-last">{r.ok === false ? <span className="text-accent-ink">{t('admin.failing')}</span> : r.ok ? `${(r.durationMs || 0) / 1000}s` : '…'}</span>
              <span className="font-semibold">{r.company || r.connector}</span>
              <span className={clsx('col-span-2 lg:col-span-1', r.error ? 'text-accent-ink' : 'text-muted')}>{r.error || `${r.fetched} lues · +${r.created} · ${r.updated} modif. · ${r.expired} exp.`}</span>
            </li>
          ))}
        </ol>
      )}
    </Page>
  );
}
