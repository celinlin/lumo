import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { Button, Sheet, Skeleton, Toggle, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { CONTRACT_LABEL } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { OfferRow } from './ListView';
import { offerFromCard, type Card, type SwipeAction } from './types';

const CONTRACTS = ['internship', 'apprenticeship', 'permanent', 'fixed_term', 'vie'] as const;
const REMOTES = ['remote', 'hybrid', 'onsite'] as const;
const SENIORITIES = ['intern', 'apprentice', 'junior', 'mid', 'senior', 'lead'] as const;

interface Filters { contract?: string; remote?: string; location: string; salary: boolean; seniority?: string; source?: string; days?: number }
const EMPTY: Filters = { location: '', salary: false };

function ChipRow<T extends string | number>({ label, value, options, onChange }: { label: string; value?: T; options: { v: T; l: string }[]; onChange: (v?: T) => void }) {
  const { t } = useI18n();
  return (
    <div>
      <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        <button className="chip !py-1 text-[12.5px]" aria-pressed={value == null} onClick={() => onChange(undefined)}>{t('discover.any')}</button>
        {options.map((o) => (
          <button key={String(o.v)} className="chip !py-1 text-[12.5px]" aria-pressed={value === o.v} onClick={() => onChange(value === o.v ? undefined : o.v)}>{o.l}</button>
        ))}
      </div>
    </div>
  );
}

/** Free search. Filters are tucked away until asked for. Also renders the saved offers list. */
export function SearchSheet({ open, onClose, onOpenJob, mode = 'search', initialQuery = '' }: { open: boolean; onClose: () => void; onOpenJob: (id: string) => void; mode?: 'search' | 'saved'; initialQuery?: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [q, setQ] = useState(initialQuery);
  const [f, setF] = useState<Filters>(EMPTY);
  const [showFilters, setShowFilters] = useState(false);
  const [items, setItems] = useState<Card[] | null>(null);
  const [total, setTotal] = useState(0);
  const [sources, setSources] = useState<{ id: string; n: number }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => { if (open) setQ(initialQuery); }, [open, initialQuery]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const run = async () => {
      setLoading(true); setError(false);
      try {
        if (mode === 'saved') {
          const r = await api.get<{ items: Card[] }>('/api/jobs/saved');
          if (!cancelled) { setItems(r.items); setTotal(r.items.length); }
        } else {
          const p = new URLSearchParams({ q });
          if (f.contract) p.set('contract', f.contract);
          if (f.remote) p.set('remote', f.remote);
          if (f.location.trim()) p.set('location', f.location.trim());
          if (f.salary) p.set('salary', '1');
          if (f.seniority) p.set('seniority', f.seniority);
          if (f.source) p.set('source', f.source);
          if (f.days) p.set('days', String(f.days));
          const r = await api.get<{ items: Card[]; total: number; sources: { id: string; n: number }[] }>(`/api/jobs/search?${p}`);
          if (!cancelled) { setItems(r.items); setTotal(r.total); setSources(r.sources || []); }
        }
      } catch { if (!cancelled) setError(true); }
      finally { if (!cancelled) setLoading(false); }
    };
    const timer = setTimeout(run, mode === 'saved' ? 0 : 280);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [open, q, f, mode]);

  const decide = async (item: Card, a: SwipeAction) => {
    setBusy(item.id);
    try {
      const r = await api.post<{ applicationId: string | null }>('/api/swipe', { jobId: item.id, action: a });
      haptic(a === 'like' ? [8, 30, 12] : 6);
      if (a === 'like') {
        setItems((xs) => xs?.map((x) => (x.id === item.id ? { ...x, applicationStatus: 'preparing' } : x)) ?? null);
        toast.push({ title: t('discover.preparingToast'), body: t('discover.likeMomentHint'), tone: 'success', action: { label: t('discover.see'), onClick: () => navigate(r.applicationId ? `/app/apply/${r.applicationId}` : '/app/apply') } });
      } else {
        setItems((xs) => xs?.filter((x) => x.id !== item.id) ?? null);
        if (a === 'save') toast.push({ title: t('discover.savedToast') });
      }
    } catch {
      toast.push({ title: t('discover.swipeError'), tone: 'error' });
    } finally { setBusy(null); }
  };

  const activeFilters = [f.contract, f.remote, f.location.trim(), f.salary || undefined, f.seniority, f.source, f.days].filter(Boolean).length;

  return (
    <Sheet open={open} onClose={onClose} title={mode === 'saved' ? t('discover.savedListTitle') : t('discover.searchTitle')} wide>
      {mode === 'search' && (
        <div className="sticky top-0 z-10 -mx-1 bg-bg px-1 pb-3 pt-1">
          <div className="flex gap-2">
            <label className="field flex flex-1 items-center gap-2 !py-2.5">
              <Icon name="search" size={18} className="text-muted" />
              <span className="sr-only">{t('discover.searchLabel')}</span>
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('discover.searchPlaceholder')} className="min-w-0 flex-1 bg-transparent outline-none" type="search" enterKeyHint="search" />
            </label>
            <button onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} className={clsx('relative inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-[13.5px] font-semibold transition', showFilters ? 'border-ink bg-ink text-bg' : 'border-line bg-surface hover:border-ink/30')}>
              <Icon name="filter" size={16} /><span className="hidden sm:inline">{t('discover.filters')}</span>
              {activeFilters > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-[6px] bg-accent px-1 text-[11px] text-on-accent">{activeFilters}</span>}
            </button>
          </div>
          {showFilters && (
            <div className="mt-4 space-y-4 border-b border-ink/10 pb-5">
              <ChipRow label={t('discover.filterContract')} value={f.contract} options={CONTRACTS.map((k) => ({ v: k, l: CONTRACT_LABEL[k][locale] }))} onChange={(v) => setF({ ...f, contract: v })} />
              <ChipRow label={t('discover.filterRemote')} value={f.remote} options={REMOTES.map((k) => ({ v: k, l: t(`discover.rm_${k}`) }))} onChange={(v) => setF({ ...f, remote: v })} />
              <ChipRow label={t('discover.filterSeniority')} value={f.seniority} options={SENIORITIES.map((k) => ({ v: k, l: t(`discover.sen_${k}`) }))} onChange={(v) => setF({ ...f, seniority: v })} />
              <ChipRow label={t('discover.filterDays')} value={f.days} options={[{ v: 7, l: t('discover.days7') }, { v: 30, l: t('discover.days30') }]} onChange={(v) => setF({ ...f, days: v })} />
              {sources.length > 1 && <ChipRow label={t('discover.filterSource')} value={f.source} options={sources.slice(0, 8).map((s) => ({ v: s.id, l: s.id === 'demo' ? t('discover.demo') : s.id }))} onChange={(v) => setF({ ...f, source: v })} />}
              <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                <label className="block">
                  <span className="mb-2 block text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{t('discover.filterLocation')}</span>
                  <input className="field !py-2.5" value={f.location} placeholder={t('discover.filterLocationPh')} onChange={(e) => setF({ ...f, location: e.target.value })} />
                </label>
                <div className="flex items-center gap-3 pb-2 text-[14px] font-medium">
                  <Toggle checked={f.salary} onChange={(v) => setF({ ...f, salary: v })} label={t('discover.filterSalary')} />{t('discover.filterSalary')}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {loading && !items ? (
        <div className="space-y-5 pt-3">{[0, 1, 2, 3].map((i) => <div key={i} className="space-y-2"><Skeleton className="h-3 w-1/3" /><Skeleton className="h-5 w-2/3" /><Skeleton className="h-3 w-1/2" /></div>)}</div>
      ) : error ? (
        <div className="flex flex-col items-center py-10 text-center"><Mascot pose="blocked" size={110} /><p className="mt-3 font-display text-[18px] font-bold">{t('discover.errorLine')}</p></div>
      ) : items && items.length === 0 ? (
        <div className="flex flex-col items-center py-10 text-center">
          <Mascot pose={mode === 'saved' ? 'rest' : 'explore'} size={120} />
          <p className="mt-3 font-display text-[20px] font-bold">{mode === 'saved' ? t('discover.savedEmpty') : t('discover.searchEmpty')}</p>
          <p className="mt-1.5 max-w-xs text-[14px] text-muted">{mode === 'saved' ? t('discover.savedEmptyBody') : t('discover.searchEmptyBody')}</p>
          <div className="mt-5">
            {mode === 'saved' ? <Button size="sm" onClick={onClose}>{t('discover.backToDeck')}</Button> : <Link to="/app/profile" className="link text-[14px] font-semibold">{t('discover.editCriteria')}</Link>}
          </div>
        </div>
      ) : items ? (
        <>
          <p className="pt-2 text-[12.5px] text-muted" aria-live="polite">{mode === 'saved' ? t('discover.savedCount', { n: total }) : t('discover.resultsCount', { n: total, shown: items.length })}</p>
          <ul>
            {items.map((it) => <OfferRow key={it.id} offer={offerFromCard(it)} busy={busy === it.id} onOpen={() => onOpenJob(it.id)} onDecide={(a) => decide(it, a)} trail={it.applicationStatus ? <span className="max-w-[120px] text-right text-[12.5px] font-semibold text-success">{t('discover.alreadyIn')}</span> : undefined} />)}
          </ul>
        </>
      ) : null}
    </Sheet>
  );
}
