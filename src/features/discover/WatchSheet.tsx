import { useState } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { Button, CompanyLogo, Sheet, Skeleton, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { relTime } from '@/lib/format';
import type { WatchItem } from './types';

const PLATFORMS: Record<string, string> = { linkedin: 'LinkedIn', indeed: 'Indeed', wttj: 'Welcome to the Jungle', jobteaser: 'JobTeaser', apec: 'APEC' };
const KNOWN_ERRORS = ['invalid_url', 'gated_source', 'not_detected', 'connector_unavailable', 'unreachable', 'board_unreadable', 'watch_limit', 'rate_limited'];

/** Follow a company: careers URL, bare domain or company name. Lumo tells you when new matching offers appear. */
export function WatchSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const { data, loading, error, reload, setData } = useAsync<{ items: WatchItem[]; max: number } | null>(() => (open ? api.get('/api/watch') : Promise.resolve(null)), [open]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [found, setFound] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const submit = async () => {
    const v = input.trim();
    if (v.length < 2 || busy) return;
    setBusy(true); setErr(null); setFound(null);
    try {
      const w = await api.post<WatchItem>('/api/watch', { url: v });
      const company = w.label || w.board?.company || v;
      const source = w.board?.source || '';
      if (w.created === false) setFound(t('discover.watchAlready', { company }));
      else if (w.detected?.evidence === 'slug-probe') setFound(t('discover.watchFoundProbe', { company, source }));
      else setFound(w.matchingOffers === 1 ? t('discover.watchFoundOne', { company }) : t('discover.watchFound', { company, n: w.matchingOffers }));
      setInput('');
      setData((d) => (d ? { ...d, items: [w, ...d.items.filter((x) => x.id !== w.id)] } : d));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'unreachable';
      const key = KNOWN_ERRORS.includes(code) ? code : 'unreachable';
      const detail = e instanceof ApiError ? e.data?.detail : null;
      setErr(t(`discover.watchErr_${key}`, { platform: PLATFORMS[detail] || detail || t('discover.watchThisPlatform'), max: e instanceof ApiError ? e.data?.max ?? data?.max ?? 25 : 25 }));
    } finally { setBusy(false); }
  };

  const remove = async (w: WatchItem) => {
    setRemoving(w.id);
    try {
      await api.del(`/api/watch/${w.id}`);
      setData((d) => (d ? { ...d, items: d.items.filter((x) => x.id !== w.id) } : d));
      toast.push({ title: t('discover.watchRemoved', { company: w.label || w.board?.company || w.input }) });
    } catch {
      toast.push({ title: t('discover.swipeError'), tone: 'error' });
    } finally { setRemoving(null); }
  };

  const statusLine = (w: WatchItem) => {
    if (w.status === 'collecting') return t('discover.watchCollecting');
    if (w.status === 'error') return t('discover.watchError');
    if (w.status === 'disabled') return t('discover.watchDisabled');
    if (w.status === 'removed') return t('discover.watchGone');
    return w.matchingOffers === 1 ? t('discover.watchStatusOne', { total: w.activeOffers }) : t('discover.watchStatus', { n: w.matchingOffers, total: w.activeOffers });
  };

  const items = data?.items || [];
  return (
    <Sheet open={open} onClose={onClose} title={t('discover.watchTitle')}>
      <form className="space-y-3 pt-1" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <p className="text-[15px] leading-relaxed text-ink/80">{t('discover.watchIntro')}</p>
        <label className="label" htmlFor="watch-input">{t('discover.watchLabel')}</label>
        <div className="flex gap-2">
          <input
            id="watch-input"
            className="field min-w-0 flex-1"
            value={input}
            onChange={(e) => { setInput(e.target.value); setErr(null); }}
            placeholder={t('discover.watchPh')}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            aria-invalid={!!err || undefined}
            aria-describedby={err ? 'watch-err' : 'watch-hint'}
          />
          <Button type="submit" loading={busy} disabled={input.trim().length < 2} className="shrink-0">{t('discover.watchGo')}</Button>
        </div>
        <p id="watch-hint" className="t-small">{t('discover.watchHint')}</p>
        {busy && (
          <p role="status" className="flex items-center gap-3 text-[14px] text-ink/80">
            <Mascot pose="explore" size={44} aura={false} className="shrink-0" />{t('discover.watchBusy')}
          </p>
        )}
        {err && <p id="watch-err" role="alert" className="border-l-[3px] border-cherry py-1 pl-3 text-[14px] leading-snug text-danger">{err}</p>}
        {found && <p role="status" className="border-l-[3px] border-pistachio py-1 pl-3 text-[14px] leading-snug text-success">{found}</p>}
      </form>

      <div className="mt-8">
        <div className="flex items-baseline justify-between border-b border-line pb-2">
          <p className="t-label">{t('discover.watchListTitle')}</p>
          {data && <p className="font-mono text-[11px] text-muted tabular">{items.length} / {data.max}</p>}
        </div>
        {loading && !data ? (
          <div className="space-y-3 pt-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
        ) : error && !data ? (
          <div className="py-4 text-[14px] text-muted">{t('discover.errorLine')} <button className="link" onClick={() => reload()}>{t('discover.retry')}</button></div>
        ) : items.length === 0 ? (
          <p className="py-5 text-[14.5px] leading-relaxed text-muted">{t('discover.watchEmpty')}</p>
        ) : (
          <ul>
            {items.map((w) => {
              const company = w.label || w.board?.company || w.input;
              return (
                <li key={w.id} className="row">
                  <CompanyLogo name={company} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{company}</p>
                    <p className={clsx('truncate text-[12.5px]', w.status === 'error' || w.status === 'disabled' ? 'text-danger' : 'text-muted')}>
                      {statusLine(w)}
                      {w.board?.source && <> · {t('discover.watchVia', { source: w.board.source })}</>}
                      {w.lastRunAt && w.status === 'ok' && <> · {t('discover.checked', { when: relTime(w.lastRunAt, locale) })}</>}
                    </p>
                  </div>
                  <button
                    onClick={() => remove(w)}
                    disabled={removing === w.id}
                    aria-label={t('discover.watchRemove', { company })}
                    title={t('discover.watchRemove', { company })}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] text-muted hover:bg-ink/[0.06] hover:text-ink disabled:opacity-40"
                  >
                    <Icon name="trash" size={17} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
