import { useState } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { relTime } from '@/lib/format';
import { Button, CompanyLogo, Input, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';

export interface Board {
  id: string; ats: string; token: string; company: string; domain: string | null; enabled: boolean; platform: boolean;
  lastRunAt: string | null; durationMs: number | null; lastError: string | null; failures: number;
  logo: string | null; active: number; new24: number; updated24: number; expired24: number; credential: string | null;
}

const ATS_LABEL: Record<string, string> = { greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby', smartrecruiters: 'SmartRecruiters', teamtailor: 'Teamtailor', recruitee: 'Recruitee', personio: 'Personio', workday: 'Workday', careersite: 'Site carrière' };

/** One board = one ruled row on desktop, a stacked block on mobile. Details (key, actions) open in place. */
export function BoardRow({ b, onChanged }: { b: Board; onChanged: () => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<'run' | 'toggle' | 'key' | null>(null);
  const [key, setKey] = useState('');
  const canKey = b.ats === 'greenhouse' || b.ats === 'lever';

  const run = async () => {
    setBusy('run');
    try {
      const r = await api.post<{ fetched: number; created: number; ok: boolean; error?: string }>(`/api/admin/boards/${b.id}/run`);
      toast.push({ title: r.ok ? t('admin.ranResult', { n: r.fetched, c: r.created }) : r.error || t('common.error'), tone: r.ok ? 'success' : 'error' });
      onChanged();
    } finally { setBusy(null); }
  };
  const toggle = async () => {
    setBusy('toggle');
    try { await api.post(`/api/admin/boards/${b.id}/toggle`); onChanged(); } finally { setBusy(null); }
  };
  const saveKey = async () => {
    setBusy('key');
    try { await api.put(`/api/admin/boards/${b.id}/credential`, { apiKey: key }); setKey(''); toast.push({ title: t('admin.credentialSet'), tone: 'success' }); onChanged(); }
    catch { toast.push({ title: t('common.error'), tone: 'error' }); }
    finally { setBusy(null); }
  };
  const removeKey = async () => {
    setBusy('key');
    try { await api.del(`/api/admin/boards/${b.id}/credential`); onChanged(); } finally { setBusy(null); }
  };

  const state = !b.enabled ? 'disabled' : b.lastError ? 'failing' : 'ok';
  return (
    <div role="row" className={clsx('border-b border-ink/10 last:border-b-0', !b.enabled && 'opacity-60')}>
      <button
        onClick={() => setOpen((x) => !x)}
        aria-expanded={open}
        className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 text-left md:grid-cols-[1.4fr_1fr_90px_110px_150px_200px] md:gap-4"
      >
        <span role="cell" className="flex min-w-0 items-center gap-3">
          <CompanyLogo name={b.company} size={32} className="!rounded-[9px]" url={b.logo} />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{b.company}</span>
            <span className="block truncate text-[12px] text-muted md:hidden">{ATS_LABEL[b.ats] || b.ats} · {b.active} {t('admin.colOffers').toLowerCase()}</span>
          </span>
        </span>
        <span role="cell" className="hidden truncate text-[13.5px] text-muted md:block">{ATS_LABEL[b.ats] || b.ats} <span className="text-ink/40">· {b.token}</span></span>
        <span role="cell" className="hidden text-right font-display text-[17px] font-bold tabular md:block">{b.active}</span>
        <span role="cell" className="hidden text-right text-[13px] tabular text-muted md:block">
          {b.new24 ? <span className="font-semibold text-accent-ink">+{b.new24}</span> : '0'}{b.expired24 ? ` · −${b.expired24}` : ''}
        </span>
        <span role="cell" className="hidden text-[13px] text-muted md:block">{b.lastRunAt ? relTime(b.lastRunAt, locale) : '—'}</span>
        <span role="cell" className="flex items-center justify-end gap-2 text-[13px] font-semibold">
          <span className={clsx('h-2 w-2 rounded-full', state === 'ok' ? 'bg-forest' : state === 'failing' ? 'bg-accent' : 'bg-ink/30')} aria-hidden />
          {t(`admin.${state}`)}
          <Icon name="chevronDown" size={16} className={clsx('text-muted transition-transform', open && 'rotate-180')} />
        </span>
      </button>
      {open && (
        <div className="grid gap-4 pb-4 md:grid-cols-[1fr_380px] md:pl-11">
          <div className="space-y-2 text-[13.5px]">
            {b.lastError && <p className="text-accent-ink">{b.lastError}</p>}
            <p className="text-muted">{b.domain ? `${b.domain} · ` : ''}{b.durationMs != null ? `${(b.durationMs / 1000).toFixed(1)} s` : ''}{b.updated24 ? ` · ${b.updated24} ${t('admin.updated')}` : ''}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" variant="secondary" loading={busy === 'run'} onClick={run} icon={<Icon name="refresh" size={15} />}>{busy === 'run' ? t('admin.running') : t('admin.run')}</Button>
              <Button size="sm" variant="ghost" loading={busy === 'toggle'} onClick={toggle}>{b.enabled ? t('admin.disable') : t('admin.enable')}</Button>
            </div>
          </div>
          {canKey && (
            <div className="space-y-2">
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-muted">{t('admin.credential')}</p>
              {b.credential ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[13.5px] font-semibold"><Icon name="lock" size={15} />{t('admin.credentialSet')}</span>
                  <Button size="sm" variant="ghost" loading={busy === 'key'} onClick={removeKey}>{t('admin.credentialRemove')}</Button>
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <Input type="password" autoComplete="off" aria-label={t('admin.credential')} value={key} onChange={(e) => setKey(e.target.value)} className="flex-1" />
                    <Button size="sm" loading={busy === 'key'} disabled={key.length < 8} onClick={saveKey}>{t('admin.credentialSave')}</Button>
                  </div>
                  <p className="text-[12px] text-muted">{t('admin.credentialHint')}</p>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
