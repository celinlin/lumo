import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { TRANSITIONS, type AppStatus } from '@shared/status';
import { CompanyLogo, Segmented, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { Menu } from './Menu';
import { StatusLabel, cleanCompany, type Row } from './shared';

/** Statuses the user can set by hand (what happened after sending). Sending statuses are never user-settable. */
const USER_SETTABLE: AppStatus[] = ['awaiting_response', 'interview', 'assessment', 'rejected', 'offer', 'closed'];
const COLUMNS: { key: string; statuses: string[] }[] = [
  { key: 'col_sent', statuses: ['sent_confirmed', 'sent_declared', 'awaiting_response'] },
  { key: 'col_talks', statuses: ['interview', 'assessment'] },
  { key: 'col_offer', statuses: ['offer'] },
  { key: 'col_closed', statuses: ['rejected', 'closed'] },
];
export const TRACKED = COLUMNS.flatMap((c) => c.statuses);

/** Everything already sent, and what happened next. List by default; board on demand. */
export function Tracker({ items, onChanged }: { items: Row[]; onChanged: () => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const nav = useNavigate();
  const [view, setView] = useState<'list' | 'board'>(() => {
    try { return (localStorage.getItem('lumo.trackerView') as 'list' | 'board') || 'list'; } catch { return 'list'; }
  });
  const [filterOpen, setFilterOpen] = useState(false);
  const [qtext, setQtext] = useState('');
  const [status, setStatus] = useState<string>('');

  const shown = useMemo(() => {
    const s = qtext.trim().toLowerCase();
    return items
      .filter((a) => TRACKED.includes(a.status))
      .filter((a) => !s || `${a.job.company.name} ${a.job.title}`.toLowerCase().includes(s))
      .filter((a) => !status || a.status === status);
  }, [items, qtext, status]);

  const move = async (a: Row, to: AppStatus) => {
    try {
      const r = await api.post<{ interviewId?: string }>(`/api/applications/${a.id}/status`, { to });
      toast.push({
        title: t('apply.statusUpdated'),
        body: `${cleanCompany(a.job.company.name)} · ${t(`apply.st_${to}`)}`,
        tone: 'success',
        action: r.interviewId ? { label: t('apply.prepareInterview'), onClick: () => nav(`/app/interviews/${r.interviewId}`) } : undefined,
      });
      onChanged();
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    }
  };
  const menuFor = (a: Row) =>
    USER_SETTABLE.filter((s) => s !== a.status && TRANSITIONS[a.status as AppStatus]?.includes(s)).map((s) => ({ label: t(`apply.st_${s}`), onClick: () => move(a, s) }));
  const setV = (v: 'list' | 'board') => {
    setView(v);
    try { localStorage.setItem('lumo.trackerView', v); } catch {}
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented size="sm" label={t('apply.trackerView')} value={view} onChange={setV} options={[{ value: 'list', label: t('apply.viewList') }, { value: 'board', label: t('apply.viewBoard') }]} />
        <button onClick={() => setFilterOpen((o) => !o)} aria-expanded={filterOpen} className={clsx('chip !py-1.5 text-[12.5px]', (qtext || status) && '!border-ink')}>
          <Icon name="filter" size={14} />{t('apply.filter')}{qtext || status ? ' ·' : ''}
        </button>
      </div>
      {filterOpen && (
        <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_220px]">
          <label className="field flex items-center gap-2 !py-2">
            <Icon name="search" size={16} className="text-muted" />
            <span className="sr-only">{t('apply.filterSearch')}</span>
            <input value={qtext} onChange={(e) => setQtext(e.target.value)} placeholder={t('apply.filterSearch')} className="min-w-0 flex-1 bg-transparent text-[14px] outline-none" />
          </label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="field !py-2 text-[14px]" aria-label={t('apply.filterStatus')}>
            <option value="">{t('apply.allStatuses')}</option>
            {TRACKED.map((s) => <option key={s} value={s}>{t(`apply.st_${s}`)}</option>)}
          </select>
        </div>
      )}

      {shown.length === 0 ? (
        <p className="border-y border-line/70 py-6 text-[14px] text-muted">{qtext || status ? t('apply.trackerNoMatch') : t('apply.trackerEmpty')}</p>
      ) : view === 'list' ? (
        <ul className="divide-y divide-line/70 border-y border-line/70">
          {shown.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-3">
              <Link to={`/app/apply/${a.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <CompanyLogo name={cleanCompany(a.job.company.name)} url={a.job.company.logoUrl} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-semibold">{a.job.title}</span>
                  <span className="block truncate text-[12.5px] text-muted">{cleanCompany(a.job.company.name)} · {fmtDate(a.submittedAt || a.updatedAt, locale, { day: 'numeric', month: 'short' })}</span>
                </span>
                <StatusLabel status={a.status} className="hidden sm:inline-flex" />
              </Link>
              {a.interviewId && (
                <Link to={`/app/interviews/${a.interviewId}`} className="chip !py-1 text-[12px]"><Icon name="calendar" size={13} />{t('apply.interview')}</Link>
              )}
              <Menu label={t('apply.updateStatus')} items={menuFor(a)} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="scrollbar-none -mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          <div className="grid min-w-[760px] grid-cols-4 gap-3">
            {COLUMNS.map((col) => {
              const list = shown.filter((a) => col.statuses.includes(a.status));
              return (
                <section key={col.key} aria-label={t(`apply.${col.key}`)} className="rounded-[18px] bg-raised/60 p-2.5">
                  <h3 className="mb-2 flex items-baseline justify-between px-1.5 text-[12px] font-bold uppercase tracking-[0.12em] text-muted">
                    {t(`apply.${col.key}`)}<span className="tabular">{list.length}</span>
                  </h3>
                  <ul className="space-y-2">
                    {list.map((a) => (
                      <li key={a.id} className="rounded-[14px] bg-surface p-3 shadow-card">
                        <div className="flex items-start gap-2">
                          <Link to={`/app/apply/${a.id}`} className="min-w-0 flex-1">
                            <span className="block truncate text-[13.5px] font-semibold">{a.job.title}</span>
                            <span className="block truncate text-[12px] text-muted">{cleanCompany(a.job.company.name)}</span>
                          </Link>
                          <Menu label={t('apply.updateStatus')} items={menuFor(a)} />
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <StatusLabel status={a.status} className="!text-[11.5px]" />
                          {a.interviewId && <Link to={`/app/interviews/${a.interviewId}`} className="text-[11.5px] font-semibold text-accent-ink hover:underline">{t('apply.prepare')}</Link>}
                        </div>
                      </li>
                    ))}
                    {!list.length && <li className="px-1.5 py-3 text-[12px] text-muted">—</li>}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
