import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { APP_STATUSES, STATUS_GROUP, TRANSITIONS, type AppStatus } from '@shared/status';
import type { ApplicationSummary } from '@shared/types';
import { Button, CompanyLogo, EmptyState, ErrorState, Loading, MatchRing, Segmented, Sheet, useToast, Input, Textarea } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { fmtDate } from '@/lib/format';
import { StatusBadge, toDate } from './status';

type TrackerItem = ApplicationSummary & {
  events: { id: string; from: string | null; to: string | null; actor: string; message: string; at: string }[];
  interview: { id: string; scheduledAt: string | null } | null;
};

const GROUP_ORDER = ['prep', 'review', 'sending', 'blocked', 'sent', 'process', 'done'] as const;
const USER_SETTABLE: AppStatus[] = ['sent_declared', 'awaiting_response', 'interview', 'assessment', 'rejected', 'offer', 'closed', 'action_required'];
const clean = (s: string) => s.replace(/\s*\(d[ée]mo\)/i, '');

export function Tracker() {
  const { t, locale } = useI18n();
  const [view, setView] = useState<'list' | 'kanban' | 'timeline'>(() => {
    try { return (localStorage.getItem('lumo.trackerView') as any) || 'list'; } catch { return 'list'; }
  });
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [editing, setEditing] = useState<TrackerItem | null>(null);
  const qs = new URLSearchParams({ ...(status && { status }), ...(company && { company }), ...(role && { role }), ...(from && { from }) }).toString();
  const { data, error, loading, reload } = useAsync(() => api.get<{ items: TrackerItem[] }>(`/api/tracker${qs ? `?${qs}` : ''}`), [qs], { pollMs: 15000 });
  const setV = (v: typeof view) => {
    setView(v);
    try { localStorage.setItem('lumo.trackerView', v); } catch {}
  };
  const filtered = !!(company || role || status || from);
  const items = data?.items || [];

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:max-w-3xl lg:flex-1">
          <FilterInput label={t('activity.filterCompany')} value={company} onChange={setCompany} />
          <FilterInput label={t('activity.filterRole')} value={role} onChange={setRole} />
          <label className="block">
            <span className="sr-only">{t('activity.filterStatus')}</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="field !py-2.5 text-[14px]" aria-label={t('activity.filterStatus')}>
              <option value="">{t('activity.allStatuses')}</option>
              {APP_STATUSES.map((s) => <option key={s} value={s}>{t(`activity.status_${s}`)}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="sr-only">{t('activity.filterFrom')}</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="field !py-2.5 text-[14px]" aria-label={t('activity.filterFrom')} />
          </label>
        </div>
        <div className="flex items-center gap-2">
          {filtered && <Button variant="ghost" size="sm" onClick={() => { setCompany(''); setRole(''); setStatus(''); setFrom(''); }}>{t('activity.clearFilters')}</Button>}
          <Segmented label="tracker-view" size="sm" value={view} onChange={setV} options={[
            { value: 'list', label: <span className="flex items-center gap-1.5"><Icon name="list" size={15} />{t('activity.viewList')}</span> },
            { value: 'kanban', label: <span className="flex items-center gap-1.5"><Icon name="kanban" size={15} />{t('activity.viewKanban')}</span> },
            { value: 'timeline', label: <span className="flex items-center gap-1.5"><Icon name="timeline" size={15} />{t('activity.viewTimeline')}</span> },
          ]} />
        </div>
      </div>

      {error && !data ? <ErrorState onRetry={() => reload()} /> : loading && !data ? <Loading /> : items.length === 0 ? (
        filtered ? <p className="card p-6 text-[14px] text-muted">{t('activity.trackerNoMatch')}</p> : (
          <EmptyState title={t('activity.trackerEmpty')} body={t('activity.trackerEmptyBody')} action={<Link to="/app/discover"><Button>{t('common.discover')}</Button></Link>} />
        )
      ) : (
        <>
          <p className="mb-3 text-[13px] text-muted" aria-live="polite">{t('activity.count', { n: items.length })}</p>
          {view === 'list' && <ListView items={items} onEdit={setEditing} />}
          {view === 'kanban' && <KanbanView items={items} onEdit={setEditing} />}
          {view === 'timeline' && <TimelineView items={items} />}
        </>
      )}

      <StatusSheet item={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); reload(true); }} />
    </div>
  );

  function FilterInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
    return (
      <label className="relative block">
        <span className="sr-only">{label}</span>
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} className="field !py-2.5 pl-9 text-[14px]" />
        <Icon name="filter" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      </label>
    );
  }
}

function ListView({ items, onEdit }: { items: TrackerItem[]; onEdit: (i: TrackerItem) => void }) {
  const { t, locale } = useI18n();
  return (
    <ul className="card divide-y divide-line/70">
      {items.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap">
          <CompanyLogo name={a.job.company.name} url={a.job.company.logoUrl} size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-semibold">{a.job.title}</p>
            <p className="truncate text-[13px] text-muted">{clean(a.job.company.name)} · {a.submittedAt ? t('activity.sentOn', { d: fmtDate(a.submittedAt, locale) }) : t('activity.createdOn', { d: fmtDate(a.createdAt, locale) })}</p>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <StatusBadge status={a.status} />
            {a.match && <span className="hidden sm:block"><MatchRing score={a.match.score} size={38} /></span>}
            <div className="ml-auto flex gap-1 sm:ml-2">
              <Button variant="secondary" size="sm" onClick={() => onEdit(a)}>{t('activity.updateStatus')}</Button>
              <Link to={a.interview ? `/app/interviews/${a.interview.id}` : `/app/apply/${a.id}`} aria-label={`${t('activity.openDetail')} ${a.job.title}`} className="grid h-9 w-9 place-items-center rounded-[4px] hover:bg-ink/5"><Icon name="chevron" size={18} /></Link>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function KanbanView({ items, onEdit }: { items: TrackerItem[]; onEdit: (i: TrackerItem) => void }) {
  const { t } = useI18n();
  const cols = useMemo(() => GROUP_ORDER.map((g) => ({ g, items: items.filter((a) => STATUS_GROUP[a.status] === g) })), [items]);
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10" role="region" aria-label={t('activity.viewKanban')} tabIndex={0}>
      <div className="flex w-max gap-3">
        {cols.map(({ g, items: col }) => (
          <section key={g} className="w-[260px] shrink-0 rounded-[12px] bg-raised/60 p-3" aria-label={t(`activity.group_${g}`)}>
            <h3 className="mb-3 flex items-center justify-between px-1 text-[13px] font-semibold">{t(`activity.group_${g}`)}<span className="text-muted tabular">{col.length}</span></h3>
            <ul className="space-y-2">
              {col.map((a) => (
                <li key={a.id} className="rounded-xl bg-surface p-3 ring-1 ring-line/60">
                  <div className="flex items-start gap-2.5">
                    <CompanyLogo name={a.job.company.name} url={a.job.company.logoUrl} size={30} />
                    <div className="min-w-0">
                      <Link to={`/app/apply/${a.id}`} className="block truncate text-[14px] font-semibold hover:underline">{a.job.title}</Link>
                      <p className="truncate text-[12px] text-muted">{clean(a.job.company.name)}</p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <StatusBadge status={a.status} />
                    <button onClick={() => onEdit(a)} className="whitespace-nowrap text-[12px] font-semibold text-iris-ink hover:underline">{t('activity.updateStatus')}</button>
                  </div>
                </li>
              ))}
              {col.length === 0 && <li className="rounded-xl border border-dashed border-line p-3 text-center text-[12px] text-muted">—</li>}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function TimelineView({ items }: { items: TrackerItem[] }) {
  const { t, locale } = useI18n();
  const events = items
    .flatMap((a) => a.events.filter((e) => e.to && e.from !== e.to).map((e) => ({ ...e, app: a })))
    .sort((x, y) => (toDate(y.at)?.getTime() || 0) - (toDate(x.at)?.getTime() || 0))
    .slice(0, 120);
  return (
    <ol className="relative ml-3 border-l-2 border-line/80 pl-6">
      {events.map((e) => (
        <li key={e.id} className="relative pb-6">
          <span className={clsx('absolute -left-[33px] top-1 grid h-4 w-4 place-items-center rounded-full ring-4 ring-bg', e.to === 'sent_confirmed' || e.to === 'offer' ? 'bg-forest' : e.to === 'action_required' ? 'bg-accent' : e.to === 'rejected' ? 'bg-ink/20' : e.to === 'interview' ? 'bg-ink' : 'bg-ink/40')} />
          <p className="text-[12px] text-muted tabular">{toDate(e.at)?.toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {t(`activity.by_${e.actor}`)}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Link to={`/app/apply/${e.app.id}`} className="text-[14px] font-semibold hover:underline">{clean(e.app.job.company.name)} · {e.app.job.title}</Link>
            {e.to && <StatusBadge status={e.to} />}
          </div>
          <p className="mt-0.5 text-[14px] text-muted">{e.message}</p>
        </li>
      ))}
    </ol>
  );
}

function StatusSheet({ item, onClose, onDone }: { item: TrackerItem | null; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [sel, setSel] = useState<AppStatus | null>(null);
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const options = item ? TRANSITIONS[item.status].filter((s) => USER_SETTABLE.includes(s)) : [];
  const save = async () => {
    if (!item || !sel) return;
    setBusy(true);
    try {
      const r = await api.post<{ interviewId: string | null }>(`/api/tracker/${item.id}/status`, { status: sel, note: note || undefined, scheduledAt: sel === 'interview' && date ? `${date}:00` : undefined });
      toast.push({ title: t('activity.updated'), tone: 'success', action: r.interviewId ? { label: t('activity.prepare'), onClick: () => (window.location.href = `/app/interviews/${r.interviewId}`) } : undefined });
      setSel(null); setNote(''); setDate('');
      onDone();
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={!!item} onClose={() => { setSel(null); onClose(); }} title={t('activity.updateTitle')} footer={<Button full onClick={save} disabled={!sel} loading={busy}>{t('common.save')}</Button>}>
      {item && (
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <CompanyLogo name={item.job.company.name} url={item.job.company.logoUrl} size={40} />
            <div className="min-w-0"><p className="truncate font-semibold">{item.job.title}</p><p className="text-[13px] text-muted">{clean(item.job.company.name)}</p></div>
            <span className="ml-auto"><StatusBadge status={item.status} /></span>
          </div>
          <p className="text-[14px] text-muted">{t('activity.updateHint')}</p>
          <div role="radiogroup" aria-label={t('activity.filterStatus')} className="grid gap-2">
            {options.length === 0 && <p className="text-[14px] text-muted">—</p>}
            {options.map((s) => (
              <button key={s} role="radio" aria-checked={sel === s} onClick={() => setSel(s)} className={clsx('flex items-center justify-between rounded-xl border px-4 py-3 text-left text-[14px] font-semibold transition', sel === s ? 'border-iris bg-lavender text-iris-ink' : 'border-line bg-surface hover:border-ink/30')}>
                {t(`activity.status_${s}`)}
                {sel === s && <Icon name="check" size={18} />}
              </button>
            ))}
          </div>
          {sel === 'interview' && <Input type="datetime-local" label={t('activity.interviewDate')} value={date} onChange={(e) => setDate(e.target.value)} />}
          {sel && <Textarea label={t('activity.note')} value={note} onChange={(e) => setNote(e.target.value)} className="[&_textarea]:min-h-[80px]" />}
        </div>
      )}
    </Sheet>
  );
}
