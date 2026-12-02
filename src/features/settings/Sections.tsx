import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import type { Preferences, WritingPrefs } from '@shared/types';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { useSession, applyTheme } from '@/lib/session';
import { relTime, fmtDate } from '@/lib/format';
import { Badge, Button, ErrorState, Input, Modal, Segmented, Skeleton, Toggle, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { SectionHead } from '@/features/passport/brand';
import { PreferencesForm, StyleCards, SamplesEditor, AppPrefsForm, FieldRow } from '@/features/passport/PrefsForms';

/** Debounced autosave for a settings object. */
function useAutosave<T>(url: string) {
  const { t } = useI18n();
  const toast = useToast();
  const q = useAsync(() => api.get<T>(url), [url]);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const timer = useRef<any>(null);
  const pending = useRef<Partial<T>>({});
  const patch = (p: Partial<T>) => {
    q.setData((d) => ({ ...(d as T), ...p }));
    pending.current = { ...pending.current, ...p };
    clearTimeout(timer.current);
    setState('saving');
    timer.current = setTimeout(async () => {
      const body = pending.current;
      pending.current = {};
      try {
        await api.put(url, body);
        setState('saved');
      } catch {
        setState('idle');
        toast.push({ title: t('common.error'), body: t('common.errorHint'), tone: 'error' });
      }
    }, 700);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return { ...q, patch, state };
}

export function SaveState({ state }: { state: 'idle' | 'saving' | 'saved' }) {
  const { t } = useI18n();
  if (state === 'idle') return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted" aria-live="polite">
      {state === 'saved' ? <Icon name="check" size={14} className="text-forest" /> : <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />}
      {state === 'saved' ? t('settings.saved') : t('common.loading')}
    </span>
  );
}

const NUM: Record<string, string> = { account: '01', search: '02', writing: '03', applications: '04', agent: '05', sources: '06', privacy: '07' };
export function Panel({ id, title, intro, children, aside }: { id: string; title: string; intro?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className="scroll-mt-28 pb-14">
      <SectionHead n={NUM[id]} id={`${id}-t`} title={title} action={aside} />
      {intro && <p className="-mt-1 mb-5 max-w-xl text-[14.5px] text-muted">{intro}</p>}
      {children}
    </section>
  );
}

/* ───────── Account ───────── */
export function AccountPanel() {
  const { t, locale, setLocale } = useI18n();
  const { me, refresh, setMe } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [name, setName] = useState(me?.user.name || '');
  const theme = me?.user.theme || 'system';
  return (
    <Panel id="account" title={t('settings.account')}>
      <div className="divide-y divide-ink/10">
        <FieldRow label={t('settings.name')}>
          <div className="flex gap-2">
            <input aria-label={t('settings.name')} className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            <Button variant="secondary" disabled={!name.trim() || name === me?.user.name} onClick={async () => { await api.patch('/api/me', { name: name.trim() }); await refresh(); toast.push({ title: t('settings.saved'), tone: 'success' }); }}>{t('common.save')}</Button>
          </div>
        </FieldRow>
        <FieldRow label={t('settings.email')}><p className="text-[15px] font-medium">{me?.user.email}</p></FieldRow>
        <FieldRow label={t('settings.language')}>
          <Segmented label={t('settings.language')} value={locale} onChange={async (l) => { setLocale(l); await api.patch('/api/me', { locale: l }).catch(() => {}); refresh(); }} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} />
        </FieldRow>
        <FieldRow label={t('settings.theme')}>
          <Segmented
            label={t('settings.theme')}
            value={theme}
            onChange={async (v) => { applyTheme(v); if (me) setMe({ ...me, user: { ...me.user, theme: v } }); await api.patch('/api/me', { theme: v }).catch(() => {}); }}
            options={[{ value: 'light', label: <span className="inline-flex items-center gap-1.5"><Icon name="sun" size={14} />{t('settings.light')}</span> }, { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><Icon name="moon" size={14} />{t('settings.dark')}</span> }, { value: 'system', label: t('settings.system') }]}
          />
        </FieldRow>
      </div>

      <h3 className="mb-1 mt-10 font-display text-[18px] font-extrabold">{t('settings.integrations')}</h3>
      <dl className="divide-y divide-ink/10 border-y border-ink/15">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3.5">
          <dt className="font-semibold">{t('settings.aiProvider')}</dt>
          <dd className="max-w-md text-[14px] text-muted sm:text-right">{me?.ai.provider === 'anthropic' ? t('settings.aiClaude') : t('settings.aiLocal')}</dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3.5">
          <dt className="font-semibold">{t('settings.emailConn')}</dt>
          <dd className="text-[14px] text-muted sm:text-right">{t('settings.emailConnHint')} <Link to="/app/inbox" className="link font-semibold">{t('settings.openInbox')}</Link></dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3.5">
          <dt className="font-semibold">{t('settings.sending')}</dt>
          <dd className="max-w-md text-[14px] text-muted sm:text-right">{me?.liveSubmissions ? t('settings.liveOn') : t('settings.liveOff')}</dd>
        </div>
      </dl>
      <Button className="mt-8" variant="secondary" icon={<Icon name="arrowRight" size={16} />} onClick={async () => { await api.post('/api/auth/logout').catch(() => {}); setMe(null); nav('/'); }}>{t('settings.signOut')}</Button>
    </Panel>
  );
}

/* ───────── Job search ───────── */
export function SearchPanel() {
  const { t } = useI18n();
  const toast = useToast();
  const s = useAutosave<Preferences>('/api/preferences');
  return (
    <Panel id="search" title={t('settings.nav.search')} aside={<SaveState state={s.state} />}>
      {s.error ? <ErrorState onRetry={s.reload} /> : !s.data ? <Skeleton className="h-60" /> : (
        <>
          <PreferencesForm value={s.data} onChange={s.patch} />
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-raised p-5">
            <div><p className="font-semibold">{t('settings.pref.learned')}</p><p className="text-[13px] text-muted">{t('settings.pref.learnedHint')}</p></div>
            <Button size="sm" variant="secondary" icon={<Icon name="refresh" size={15} />} onClick={async () => { await api.post('/api/preferences/reset-learned'); toast.push({ title: t('settings.pref.resetDone'), tone: 'success' }); }}>{t('settings.pref.reset')}</Button>
          </div>
        </>
      )}
    </Panel>
  );
}

/* ───────── Writing ───────── */
export function WritingPanel() {
  const { t, locale } = useI18n();
  const s = useAutosave<WritingPrefs>('/api/writing');
  const [kind, setKind] = useState<'avoid' | 'prefer'>('avoid');
  const [rule, setRule] = useState('');
  return (
    <Panel id="writing" title={t('settings.nav.writing')} aside={<SaveState state={s.state} />}>
      {s.error ? <ErrorState onRetry={s.reload} /> : !s.data ? <Skeleton className="h-60" /> : (
        <div className="space-y-8">
          <StyleCards value={s.data.style} onChange={(style) => s.patch({ style })} />
          <SamplesEditor samples={s.data.samples} onSaved={(w) => s.setData(w)} />
          <div>
            <p className="text-[14px] font-semibold">{t('settings.memory')}</p>
            <p className="mb-3 mt-0.5 text-[12.5px] text-muted">{t('settings.memoryHint')}</p>
            {s.data.rules.length === 0 ? (
              <p className="rounded-[14px] bg-raised p-4 text-[13.5px] text-muted">{t('settings.memoryEmpty')}</p>
            ) : (
              <ul className="border-t border-ink/15">
                {s.data.rules.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 border-b border-ink/10 py-2.5">
                    <span className={clsx('w-16 shrink-0 text-[11px] font-semibold uppercase tracking-[0.12em]', r.kind === 'avoid' ? 'text-accent-ink' : 'text-forest')}>{t(`settings.${r.kind}`)}</span>
                    <span className="flex-1 text-[14px]">{r.text}</span>
                    <span className="hidden text-[12px] text-muted sm:inline">{relTime(r.createdAt, locale)}</span>
                    <button aria-label={t('common.delete')} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink" onClick={async () => s.setData(await api.del<WritingPrefs>(`/api/writing/rules/${r.id}`))}><Icon name="x" size={15} /></button>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="mt-3 flex flex-wrap gap-2"
              onSubmit={async (e) => { e.preventDefault(); if (!rule.trim()) return; s.setData(await api.post<WritingPrefs>('/api/writing/rules', { kind, text: rule.trim() })); setRule(''); }}
            >
              <Segmented label={t('settings.addRule')} size="sm" value={kind} onChange={setKind} options={[{ value: 'avoid', label: t('settings.avoid') }, { value: 'prefer', label: t('settings.prefer') }]} />
              <input aria-label={t('settings.addRule')} className="field min-w-[180px] flex-1 !py-2" value={rule} onChange={(e) => setRule(e.target.value)} placeholder={t('settings.rulePh')} />
              <Button type="submit" size="sm" variant="secondary" disabled={!rule.trim()}>{t('common.add')}</Button>
            </form>
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ───────── Applications ───────── */
export function ApplicationsPanel() {
  const { t } = useI18n();
  const s = useAutosave<WritingPrefs>('/api/writing');
  return (
    <Panel id="applications" title={t('settings.nav.applications')} intro={t('settings.authNote')} aside={<SaveState state={s.state} />}>
      {s.error ? <ErrorState onRetry={s.reload} /> : !s.data ? <Skeleton className="h-60" /> : <AppPrefsForm value={s.data} onChange={s.patch} />}
    </Panel>
  );
}

/* ───────── Sources ───────── */
interface Board { id: string; ats: string; token: string; company: string; enabled: boolean; mine: boolean; platform: boolean; lastRunAt: string | null; lastResult: { ok: boolean; count?: number; error?: string } | null }
export function SourcesPanel() {
  const { t, locale } = useI18n();
  const toast = useToast();
  // The collection dashboard is for administrators only; a 403 simply hides the link.
  const admin = useAsync(() => api.get('/api/admin/sources').then(() => true).catch(() => false), []);
  const src = useAsync(() => api.get<{ official: any[]; gated: { id: string; label: string; enabled: boolean; requires: string }[] }>('/api/sources'), []);
  const boards = useAsync(() => api.get<Board[]>('/api/boards'), []);
  const [form, setForm] = useState({ ats: 'lever', token: '', company: '' });
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ count: number }>('/api/boards', form);
      toast.push({ title: t('settings.boardAdded', { n: r.count }), tone: 'success' });
      setForm({ ...form, token: '', company: '' });
      boards.reload(true);
    } catch (e) {
      toast.push({ title: e instanceof ApiError && e.code === 'exists' ? t('settings.boardExists') : t('settings.boardNotFound'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const BoardRow = ({ b }: { b: Board }) => (
    <li className="flex items-center gap-3 py-3">
      <span className={clsx('h-2 w-2 shrink-0 rounded-full', b.enabled ? (b.lastResult?.ok === false ? 'bg-accent' : 'bg-forest') : 'bg-ink/20')} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold">{b.company} <span className="font-medium text-muted">· {b.ats}</span></p>
        <p className="text-[12px] text-muted">
          {b.lastRunAt ? t('settings.lastRun', { when: relTime(b.lastRunAt.replace(' ', 'T') + 'Z', locale) }) : '—'}
          {b.lastResult?.count != null ? ` · ${t('settings.offers', { n: b.lastResult.count })}` : ''}
        </p>
      </div>
      {b.mine ? (
        <>
          <Toggle label={b.company} checked={b.enabled} onChange={async () => { await api.post(`/api/boards/${b.id}/toggle`); boards.reload(true); }} />
          <button aria-label={t('common.delete')} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-ink/5" onClick={async () => { await api.del(`/api/boards/${b.id}`); boards.reload(true); }}><Icon name="trash" size={15} /></button>
        </>
      ) : <Badge tone="outline">{b.enabled ? t('settings.enabled') : t('settings.disabled')}</Badge>}
    </li>
  );
  const mine = (boards.data || []).filter((b) => b.mine);
  const platform = (boards.data || []).filter((b) => b.platform);
  return (
    <Panel id="sources" title={t('settings.nav.sources')} intro={t('settings.sourcesIntro')} aside={admin.data ? <Link to="/app/admin" className="link shrink-0 text-[13.5px] font-semibold">{t('settings.adminLink')}</Link> : undefined}>
      {src.error || boards.error ? <ErrorState onRetry={() => { src.reload(); boards.reload(); }} /> : !src.data || !boards.data ? <Skeleton className="h-48" /> : (
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <p className="eyebrow mb-2">{t('settings.official')}</p>
            <p className="mb-3 text-[13px] text-muted">{t('settings.officialHint')}</p>
            <div className="mb-4 flex flex-wrap gap-1.5">{src.data.official.map((s) => <Badge key={s.id} tone="lime" icon={<Icon name="check" size={12} strokeWidth={2.6} />}>{s.label}</Badge>)}</div>
            <p className="mb-2 text-[14px] font-semibold">{t('settings.platformBoards')}</p>
            <ul className="divide-y divide-ink/10 border-y border-ink/15">{platform.map((b) => <BoardRow key={b.id} b={b} />)}</ul>
            <p className="mb-2 mt-6 text-[14px] font-semibold">{t('settings.myBoards')}</p>
            {mine.length > 0 && <ul className="mb-3 divide-y divide-ink/10 border-y border-ink/15">{mine.map((b) => <BoardRow key={b.id} b={b} />)}</ul>}
            <form className="rounded-[18px] bg-raised p-5" onSubmit={(e) => { e.preventDefault(); add(); }}>
              <p className="mb-3 font-semibold">{t('settings.addBoard')}</p>
              <div className="mb-3"><Segmented label={t('settings.boardAts')} size="sm" value={form.ats} onChange={(ats) => setForm({ ...form, ats })} options={[{ value: 'greenhouse', label: 'Greenhouse' }, { value: 'lever', label: 'Lever' }, { value: 'ashby', label: 'Ashby' }]} /></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label={t('settings.boardCompany')} value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
                <Input label={t('settings.boardToken')} hint={t('settings.boardTokenHint')} value={form.token} onChange={(e) => setForm({ ...form, token: e.target.value.trim() })} />
              </div>
              <Button type="submit" className="mt-3" size="sm" loading={busy} disabled={!form.token || !form.company}>{t('common.add')}</Button>
            </form>
            <p className="mt-3 text-[12.5px] text-muted">{t('settings.urlImport')}</p>
          </div>
          <div>
            <p className="eyebrow mb-2">{t('settings.gated')}</p>
            <p className="mb-3 text-[13px] text-muted">{t('settings.gatedHint')}</p>
            <ul className="border-t border-ink/15">
              {src.data.gated.map((g) => (
                <li key={g.id} className="border-b border-ink/10 py-3.5">
                  <div className="flex items-center justify-between gap-2"><p className="font-semibold">{g.label}</p><Badge tone={g.enabled ? 'forest' : 'outline'}>{g.enabled ? t('settings.enabled') : t('settings.disabled')}</Badge></div>
                  <p className="mt-1 text-[12.5px] text-muted"><span className="font-semibold">{t('settings.requires')} :</span> {g.requires}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ───────── Lumo ───────── */
export function AgentPanel() {
  const { t } = useI18n();
  const { me, refresh } = useSession();
  const toast = useToast();
  const paused = !!me?.agent.paused;
  const [busy, setBusy] = useState(false);
  const manner = useAsync(() => api.get<{ chatty: 'discret' | 'bavard' }>('/api/lumo-settings'), []);
  return (
    <Panel id="agent" title={t('settings.agentTitle')}>
      <div className={clsx('grid items-center gap-6 rounded-[24px] p-6 sm:grid-cols-[auto_1fr] sm:p-8', paused ? 'bg-raised' : 'bg-plum text-on-plum')}>
        <Mascot pose={paused ? 'rest' : 'idle'} size={120} sticker={!paused} className="mx-auto" />
        <div>
          <p className="font-display text-[26px] font-extrabold leading-tight">{paused ? t('settings.agentOff') : t('settings.agentOn')}</p>
          <p className={clsx('mt-2 max-w-md text-[14.5px] leading-relaxed', paused ? 'text-muted' : 'opacity-80')}>{t('settings.agentHint')}</p>
          <Button
            className="mt-5"
            variant={paused ? 'primary' : 'lime'}
            loading={busy}
            icon={<Icon name={paused ? 'play' : 'pause'} size={16} />}
            onClick={async () => {
              setBusy(true);
              try { await api.post('/api/agent/pause', { paused: !paused }); await refresh(); toast.push({ title: paused ? t('settings.resumed') : t('settings.paused'), tone: 'success' }); }
              catch { toast.push({ title: t('common.error'), tone: 'error' }); }
              finally { setBusy(false); }
            }}
          >
            {paused ? t('settings.resume') : t('settings.pause')}
          </Button>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-ink/15 py-4">
        <div>
          <p className="font-semibold">{t('settings.manner')}</p>
          <p className="text-[13.5px] text-muted">{manner.data?.chatty === 'bavard' ? t('settings.mannerChatty') : t('settings.mannerQuiet')}</p>
        </div>
        {manner.data && (
          <Segmented
            label={t('settings.manner')}
            size="sm"
            value={manner.data.chatty}
            onChange={async (chatty) => {
              manner.setData({ chatty });
              try { await api.put('/api/lumo-settings', { chatty }); } catch { toast.push({ title: t('common.error'), tone: 'error' }); }
            }}
            options={[{ value: 'discret', label: t('settings.quiet') }, { value: 'bavard', label: t('settings.chatty') }]}
          />
        )}
      </div>
      <MorningEmail />
    </Panel>
  );
}

/** « Le mot du matin »: one short email a day, only when there's something new. */
function MorningEmail() {
  const { t } = useI18n();
  const toast = useToast();
  const st = useAsync(() => api.get<{ enabled: boolean; hour: number; provider: string | null; email: string; last: { day: string; status: string; offers: number } | null }>('/api/digest/settings'), []);
  const save = async (patch: Partial<{ enabled: boolean; hour: number }>) => {
    if (!st.data) return;
    st.setData({ ...st.data, ...patch });
    try { await api.put('/api/digest/settings', patch); } catch { toast.push({ title: t('common.error'), tone: 'error' }); }
  };
  if (!st.data) return <Skeleton className="mt-4 h-16" />;
  const d = st.data;
  return (
    <div className="border-b border-ink/15 py-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-semibold">{t('settings.morningTitle')}</p>
          <p className="text-[13.5px] text-muted">{t('settings.morningHint', { email: d.email })}</p>
        </div>
        <Toggle checked={d.enabled} onChange={(v) => save({ enabled: v })} label={t('settings.morningTitle')} />
      </div>
      {d.enabled && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[13.5px]">
          <label className="flex items-center gap-2">
            {t('settings.morningAt')}
            <select className="field !w-auto !py-1.5" value={d.hour} onChange={(e) => save({ hour: Number(e.target.value) })}>
              {[6, 7, 8, 9, 10, 11].map((h) => <option key={h} value={h}>{h} h</option>)}
            </select>
          </label>
          <a className="link font-semibold" href="/api/digest/preview" target="_blank" rel="noreferrer">{t('settings.morningPreview')}</a>
        </div>
      )}
      {!d.provider && <p className="mt-2 text-[12.5px] text-muted">{t('settings.morningNoProvider')}</p>}
    </div>
  );
}

/* ───────── Privacy ───────── */
interface Share { id: string; at: string; connector: string; destination: string; company: string; title: string; isDemo: boolean; applicationId: string; manifest: { personalData?: string[]; cv?: any; letter?: any; answers?: { question: string; answer: string }[] } }
export function PrivacyPanel() {
  const { t, locale } = useI18n();
  const { setMe } = useSession();
  const nav = useNavigate();
  const toast = useToast();
  const shares = useAsync(() => api.get<Share[]>('/api/privacy/shares'), []);
  const audit = useAsync(() => api.get<{ id: string; action: string; at: string }[]>('/api/audit'), []);
  const conns = useAsync(() => api.get<{ id: string; provider: string; status: string; createdAt: string; revokedAt: string | null }[]>('/api/privacy/connections'), []);
  const [del, setDel] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Panel id="privacy" title={t('settings.nav.privacy')} intro={t('settings.privacyIntro')}>
      <h3 className="mb-3 font-display text-[18px] font-extrabold">{t('settings.shares')}</h3>
      {shares.error ? <ErrorState onRetry={shares.reload} /> : !shares.data ? <Skeleton className="h-24" /> : !shares.data.length ? (
        <p className="rounded-[18px] bg-raised p-5 text-[14px] text-muted">{t('settings.sharesEmpty')}</p>
      ) : (
        <ul className="divide-y divide-ink/10 border-y border-ink/15">
          {shares.data.map((s) => (
            <li key={s.id} className="py-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{t('settings.sentTo', { company: s.company })}</p>
                {s.isDemo && <Badge tone="outline">{t('settings.demoShare')}</Badge>}
                <span className="ml-auto text-[12.5px] text-muted tabular">{fmtDate(s.at, locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <p className="mt-0.5 text-[13px] text-muted">{s.title} · {t('settings.via', { connector: s.connector })}</p>
              <dl className="mt-3 grid gap-2 text-[12.5px] sm:grid-cols-3">
                <div><dt className="eyebrow !text-[10px]">{t('settings.fields')}</dt><dd>{(s.manifest.personalData || []).join(', ') || '—'}</dd></div>
                <div><dt className="eyebrow !text-[10px]">{t('settings.docs')}</dt><dd>{[s.manifest.cv && 'CV', s.manifest.letter && t('settings.doc.cover_letter')].filter(Boolean).join(', ') || '—'}</dd></div>
                <div><dt className="eyebrow !text-[10px]">{t('settings.answers')}</dt><dd>{s.manifest.answers?.length || 0}</dd></div>
              </dl>
              <Link to={`/app/apply/${s.applicationId}`} className="link mt-2 inline-block text-[12.5px] font-semibold">{t('settings.open')}</Link>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mb-3 mt-10 font-display text-[18px] font-extrabold">{t('settings.connections')}</h3>
      {conns.error ? <ErrorState onRetry={conns.reload} /> : !conns.data ? <Skeleton className="h-14" /> : !conns.data.length ? (
        <p className="text-[14px] text-muted">{t('settings.connectionsEmpty')}</p>
      ) : (
        <ul className="divide-y divide-ink/10 border-y border-ink/15">
          {conns.data.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="font-semibold capitalize">{c.provider}</span>
              <span className="text-[13px] text-muted">{c.revokedAt ? t('settings.revokedOn', { when: relTime(c.revokedAt.replace(' ', 'T') + 'Z', locale) }) : t('settings.since', { when: relTime(c.createdAt.replace(' ', 'T') + 'Z', locale) })}</span>
              {!c.revokedAt && (
                <Button className="ml-auto" size="sm" variant="secondary" onClick={async () => {
                  try { await api.post(`/api/privacy/connections/${c.id}/revoke`); toast.push({ title: t('settings.revoked'), tone: 'success' }); conns.reload(true); }
                  catch { toast.push({ title: t('common.error'), tone: 'error' }); }
                }}>{t('settings.revoke')}</Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-10 grid gap-4 lg:grid-cols-2">
        <div className="rounded-[18px] bg-raised p-5">
          <p className="font-semibold">{t('settings.export')}</p>
          <p className="mt-1 text-[13px] text-muted">{t('settings.exportHint')}</p>
          <a href="/api/privacy/export" download className="mt-3 inline-flex"><Button size="sm" variant="secondary" icon={<Icon name="download" size={15} />}>{t('settings.export')}</Button></a>
        </div>
        <div className="rounded-[18px] p-5 ring-2 ring-accent/40">
          <p className="font-semibold text-accent-ink">{t('settings.deleteTitle')}</p>
          <p className="mt-1 text-[13px] text-ink/70">{t('settings.deleteHint')}</p>
          <Button className="mt-3" size="sm" variant="danger" icon={<Icon name="trash" size={15} />} onClick={() => setDel(true)}>{t('settings.deleteTitle')}</Button>
        </div>
      </div>

      <h3 className="mb-3 mt-10 font-display text-[18px] font-extrabold">{t('settings.audit')}</h3>
      {audit.error ? <ErrorState onRetry={audit.reload} /> : !audit.data ? <Skeleton className="h-24" /> : !audit.data.length ? <p className="text-[14px] text-muted">{t('settings.auditEmpty')}</p> : (
        <ol className="max-h-[360px] divide-y divide-ink/10 overflow-y-auto border-y border-ink/15">
          {audit.data.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-4 py-2.5 text-[13.5px]">
              <span className="font-medium">{t(`settings.act.${a.action}`) === `settings.act.${a.action}` ? a.action : t(`settings.act.${a.action}`)}</span>
              <span className="shrink-0 text-muted tabular">{relTime(a.at.replace(' ', 'T') + 'Z', locale)}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-6 text-[12px] text-muted">{t('settings.legal')}</p>

      <Modal
        open={del}
        onClose={() => { setDel(false); setConfirm(''); }}
        title={t('settings.deleteTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDel(false)}>{t('common.cancel')}</Button>
            <Button
              variant="danger"
              loading={busy}
              disabled={confirm !== 'DELETE'}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await fetch('/api/account', { method: 'DELETE', credentials: 'same-origin', headers: { 'x-requested-with': 'lumo', 'content-type': 'application/json' }, body: JSON.stringify({ confirm }) });
                  if (!r.ok) throw new Error();
                  toast.push({ title: t('settings.deleted'), tone: 'success' });
                  setMe(null);
                  nav('/', { replace: true });
                } catch {
                  toast.push({ title: t('common.error'), tone: 'error' });
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t('settings.deleteCta')}
            </Button>
          </>
        }
      >
        <p className="text-[14px] text-muted">{t('settings.deleteHint')}</p>
        <Input className="mt-4" label={t('settings.deleteConfirm')} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
      </Modal>
    </Panel>
  );
}
