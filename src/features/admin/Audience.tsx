import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { ErrorState, Loading, PaperCard, Kicker } from '@/components/ui';

interface Report {
  days: number; from: string;
  series: { day: string; visits: number; views: number }[];
  totals: { visits: number; views: number };
  topPages: { path: string; views: number }[];
  topReferrers: { host: string; visits: number }[];
  devices: { device: string | null; visits: number }[];
  funnel: { landing: number; decouvrir: number; feed: number; gate: number; signup: number };
  signupsDirect: number;
}

/**
 * « Audience » block of the admin page: cookieless, anonymous figures (server/routes/metrics.ts) for the last 30 days.
 * Visits = page loads (first page of a visit), not people: nothing tells two visits of one person apart, on purpose.
 */
export function AudienceBlock() {
  const { t, locale } = useI18n();
  const r = useAsync(() => api.get<Report>('/api/admin/audience'), [], { pollMs: 60000 });
  if (r.error && !r.data) return <ErrorState onRetry={() => r.reload()} />;
  if (!r.data) return <Loading />;
  const d = r.data;
  const max = Math.max(1, ...d.series.map((s) => s.visits));
  const fmtDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  const steps = [
    ['landing', d.funnel.landing], ['decouvrir', d.funnel.decouvrir], ['feed', d.funnel.feed], ['gate', d.funnel.gate], ['signup', d.funnel.signup],
  ] as const;
  const top = Math.max(1, steps[0][1]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <PaperCard className="p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <Kicker>{t('admin.audVisits')}</Kicker>
            <p className="text-[13px] text-muted">{t('admin.audTotals', { visits: d.totals.visits, views: d.totals.views })}</p>
          </div>
          {/* Bars as a list: readable by screen readers as « date: n visits ». */}
          <ol className="mt-4 flex h-36 items-end gap-[3px]" aria-label={t('admin.audVisits')}>
            {d.series.map((s) => (
              <li key={s.day} className="flex h-full flex-1 flex-col justify-end" title={`${fmtDay(s.day)} : ${s.visits}`}>
                <span className="sr-only">{t('admin.audDay', { day: fmtDay(s.day), n: s.visits })}</span>
                <span aria-hidden className={clsx('block w-full rounded-t-[2px]', s.visits ? 'bg-ink' : 'bg-ink/10')} style={{ height: `${Math.max(2, (s.visits / max) * 100)}%` }} />
              </li>
            ))}
          </ol>
          <div aria-hidden className="mt-1.5 flex justify-between text-[12px] text-muted tabular"><span>{fmtDay(d.series[0].day)}</span><span>{fmtDay(d.series[d.series.length - 1].day)}</span></div>
        </PaperCard>
        <PaperCard className="p-5">
          <Kicker>{t('admin.audFunnel')}</Kicker>
          <ol className="mt-3 space-y-2.5">
            {steps.map(([k, n], i) => (
              <li key={k}>
                <div className="flex items-baseline justify-between gap-3 text-[14px]">
                  <span>{t(`admin.audStep_${k}`)}</span>
                  <span className="font-semibold tabular">{n}{i > 0 && steps[i - 1][1] > 0 ? <span className="ml-2 text-[12px] font-normal text-muted">{Math.round((n / steps[i - 1][1]) * 100)} %</span> : null}</span>
                </div>
                <span aria-hidden className="mt-1 block h-1.5 rounded-full bg-ink/10"><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (n / top) * 100)}%` }} /></span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[12.5px] text-muted">{t('admin.audDirect', { n: d.signupsDirect })}</p>
        </PaperCard>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <List title={t('admin.audPages')} empty={t('admin.audEmpty')} rows={d.topPages.map((p) => [p.path, p.views])} mono />
        <List title={t('admin.audReferrers')} empty={t('admin.audNoRef')} rows={d.topReferrers.map((p) => [p.host, p.visits])} />
        <List title={t('admin.audDevices')} empty={t('admin.audEmpty')} rows={d.devices.map((p) => [t(`admin.audDevice_${p.device || 'desktop'}`), p.visits])} />
      </div>
      <p className="max-w-3xl text-[13px] text-muted">{t('admin.audNote')}</p>
    </div>
  );
}

function List({ title, rows, empty, mono }: { title: string; rows: (readonly [string, number])[]; empty: string; mono?: boolean }) {
  return (
    <section aria-label={title}>
      <Kicker>{title}</Kicker>
      {rows.length === 0 ? <p className="mt-2 text-[14px] text-muted">{empty}</p> : (
        <ol className="mt-2 divide-y divide-ink/10 border-y border-ink/10 text-[14px]">
          {rows.map(([k, n]) => (
            <li key={k} className="flex items-baseline justify-between gap-3 py-2">
              <span className={clsx('min-w-0 truncate', mono && 'font-mono text-[13px]')}>{k}</span>
              <span className="font-semibold tabular">{n}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
