import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { DiscoverCard } from '@shared/types';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { Badge, Button, CompanyLogo, EmptyState, MatchRing, Sheet, Skeleton, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { CONTRACT_LABEL, relTime } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { cleanCompany } from './JobCard';

type Item = DiscoverCard & { applicationStatus?: string | null };
const CONTRACTS = ['internship', 'apprenticeship', 'permanent', 'fixed_term', 'vie'] as const;

/** Compact, explainable result row — reused by search and saved offers. */
export function JobRow({ item, onOpen, onPrepare, busy }: { item: Item; onOpen: () => void; onPrepare?: () => void; busy?: boolean }) {
  const { t, locale } = useI18n();
  const company = cleanCompany(item.company.name);
  const contract = item.contract ? CONTRACT_LABEL[item.contract]?.[locale] ?? item.contract : null;
  const status = item.applicationStatus;
  return (
    <li className="flex items-start gap-3 py-3.5">
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-start gap-3 text-left">
        <CompanyLogo name={company} url={item.company.logoUrl} size={42} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{item.title}</span>
          <span className="block truncate text-[13px] text-muted">
            {company} · {[item.location, contract].filter(Boolean).join(' · ')} · {relTime(item.publishedAt || item.lastCheckedAt, locale)}
          </span>
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {item.simplified && <Badge tone="lime" icon={<Icon name="send" size={11} />}>{t('discover.simplified')}</Badge>}
            {item.isDemo && <Badge tone="outline">{t('discover.demo')}</Badge>}
            {status && <Badge tone="iris">{t('discover.alreadyIn')}</Badge>}
          </span>
          {!!item.because?.length && <span className="mt-1.5 block text-[12.5px] text-muted">{t('discover.because', { what: item.because.join(' · ') })}</span>}
        </span>
      </button>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <MatchRing score={item.match.score} size={40} label={`${item.match.score}% ${t('discover.compat')}`} />
        {onPrepare && !status && (
          <Button size="sm" variant="secondary" loading={busy} onClick={onPrepare}>{t('discover.prepareShort')}</Button>
        )}
      </div>
    </li>
  );
}

export function SearchSheet({ open, onClose, onOpenJob, mode = 'search', initialQuery = '' }: { open: boolean; onClose: () => void; onOpenJob: (id: string) => void; mode?: 'search' | 'saved'; initialQuery?: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [q, setQ] = useState(initialQuery);
  const [contract, setContract] = useState<string | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (open) setQ(initialQuery); }, [open, initialQuery]);

  useEffect(() => {
    if (!open) return;
    const ctrl = { cancelled: false };
    const run = async () => {
      setLoading(true); setError(false);
      try {
        if (mode === 'saved') {
          const r = await api.get<{ items: Item[] }>('/api/jobs/saved');
          if (!ctrl.cancelled) { setItems(r.items); setTotal(r.items.length); }
        } else {
          const params = new URLSearchParams({ q });
          if (contract) params.set('contract', contract);
          const r = await api.get<{ items: Item[]; total: number }>(`/api/jobs/search?${params}`);
          if (!ctrl.cancelled) { setItems(r.items); setTotal(r.total); }
        }
      } catch { if (!ctrl.cancelled) setError(true); }
      finally { if (!ctrl.cancelled) setLoading(false); }
    };
    const timer = setTimeout(run, mode === 'saved' ? 0 : 280); // debounce typing
    return () => { ctrl.cancelled = true; clearTimeout(timer); };
  }, [open, q, contract, mode]);

  const prepare = async (item: Item) => {
    setBusy(item.id);
    try {
      const r = await api.post<{ applicationId: string }>(`/api/jobs/${item.id}/prepare`);
      haptic(12);
      setItems((xs) => xs?.map((x) => (x.id === item.id ? { ...x, applicationStatus: 'preparing' } : x)) ?? null);
      toast.push({ title: t('discover.likedTitle'), body: t('discover.likedBody'), tone: 'success', action: { label: t('discover.see'), onClick: () => navigate(`/app/apply/${r.applicationId}`) } });
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    } finally { setBusy(null); }
  };

  return (
    <Sheet open={open} onClose={onClose} title={mode === 'saved' ? t('discover.savedListTitle') : t('discover.searchTitle')} wide>
      {mode === 'search' && (
        <div className="sticky top-0 z-10 -mx-1 bg-bg px-1 pb-3 pt-1">
          <label className="field flex items-center gap-2 !py-2.5">
            <Icon name="discover" size={18} className="text-muted" />
            <span className="sr-only">{t('discover.searchLabel')}</span>
            <input ref={inputRef} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('discover.searchPlaceholder')} className="min-w-0 flex-1 bg-transparent outline-none" type="search" enterKeyHint="search" />
          </label>
          <div className="scrollbar-none -mx-1 mt-2.5 flex gap-1.5 overflow-x-auto px-1" role="group" aria-label={t('discover.contractFilter')}>
            <button className="chip shrink-0 !py-1 text-[12.5px]" aria-pressed={!contract} onClick={() => setContract(null)}>{t('discover.allContracts')}</button>
            {CONTRACTS.map((k) => (
              <button key={k} className="chip shrink-0 !py-1 text-[12.5px]" aria-pressed={contract === k} onClick={() => setContract(contract === k ? null : k)}>{CONTRACT_LABEL[k][locale]}</button>
            ))}
          </div>
        </div>
      )}

      {loading && !items ? (
        <div className="space-y-4 pt-2">{[0, 1, 2, 3].map((i) => <div key={i} className="flex gap-3"><Skeleton className="h-11 w-11 !rounded-[14px]" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /></div></div>)}</div>
      ) : error ? (
        <EmptyState title={t('common.error')} body={t('common.errorHint')} />
      ) : items && items.length === 0 ? (
        mode === 'saved' ? (
          <EmptyState title={t('discover.savedEmpty')} body={t('discover.savedEmptyBody')} action={<Button size="sm" onClick={onClose}>{t('discover.backToDeck')}</Button>} />
        ) : (
          <EmptyState title={t('discover.searchEmpty')} body={t('discover.searchEmptyBody')} action={<Link to="/app/settings" className="link text-[14px] font-semibold">{t('discover.editCriteria')}</Link>} />
        )
      ) : items ? (
        <>
          <p className="pt-1 text-[12.5px] text-muted" aria-live="polite">{mode === 'saved' ? t('discover.savedCount', { n: total }) : t('discover.resultsCount', { n: total, shown: items.length })}</p>
          <ul className="divide-y divide-line/70">
            {items.map((it) => <JobRow key={it.id} item={it} busy={busy === it.id} onOpen={() => onOpenJob(it.id)} onPrepare={() => prepare(it)} />)}
          </ul>
        </>
      ) : null}
    </Sheet>
  );
}
