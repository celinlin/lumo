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
import { AgentMark } from '@/components/Agent';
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
      {state === 'saved' ? <Icon name="check" size={14} className="text-forest" /> : <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-iris" />}
      {state === 'saved' ? t('settings.saved') : t('common.loading')}
    </span>
  );
}

export function Panel({ id, title, intro, children, aside }: { id: string; title: string; intro?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className="scroll-mt-24 border-t border-line/70 py-10 first:border-t-0 first:pt-2">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={`${id}-t`} className="font-display text-[24px] font-extrabold tracking-tight">{title}</h2>
          {intro && <p className="mt-1 max-w-xl text-[14px] text-muted">{intro}</p>}
        </div>
        {aside}
      </div>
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
      <div className="divide-y divide-line/70 rounded-xl2 bg-surface px-5 ring-1 ring-line/70">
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

      <h3 className="mb-3 mt-8 font-display text-[17px] font-bold">{t('settings.integrations')}</h3>
      <ul className="grid gap-2.5 sm:grid-cols-2">
        <li className="rounded-xl2 bg-surface p-4 ring-1 ring-line/70">
          <div className="flex items-center justify-between gap-2"><p className="font-semibold">{t('settings.aiProvider')}</p><Badge tone={me?.ai.provider === 'anthropic' ? 'iris' : 'outline'}>{me?.ai.provider === 'anthropic' ? 'Claude' : t('common.localEngine')}</Badge></div>
          <p className="mt-1.5 text-[13px] text-muted">{me?.ai.provider === 'anthropic' ? t('settings.aiClaude') : `${t('settings.aiLocal')}. ${t('settings.aiLocalHint')}`}</p>
        </li>
        <li className="rounded-xl2 bg-surface p-4 ring-1 ring-line/70">
          <div className="flex items-center justify-between gap-2"><p className="font-semibold">{t('settings.emailConn')}</p><Icon name="mail" size={18} className="text-muted" /></div>
          <p className="mt-1.5 text-[13px] text-muted">{t('settings.emailConnHint')}</p>
          <Link to="/app/inbox" className="link mt-2 inline-block text-[13px] font-semibold">{t('settings.openInbox')}</Link>
        </li>
        <li className="rounded-xl2 bg-surface p-4 ring-1 ring-line/70 sm:col-span-2">
          <div className="flex items-start gap-2">
            <Icon name={me?.liveSubmissions ? 'send' : 'lock'} size={18} className={clsx('mt-0.5 shrink-0', me?.liveSubmissions ? 'text-forest' : 'text-muted')} />
            <p className="text-[13px]">{me?.liveSubmissions ? t('settings.liveOn') : t('settings.liveOff')}</p>
          </div>
        </li>
      </ul>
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
          <div className="rounded-xl2 bg-surface px-5 ring-1 ring-line/70"><PreferencesForm value={s.data} onChange={s.patch} /></div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl2 bg-raised p-4">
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
              <p className="rounded-xl bg-raised p-4 text-[13.5px] text-muted">{t('settings.memoryEmpty')}</p>
            ) : (
              <ul className="space-y-1.5">
                {s.data.rules.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 rounded-xl bg-surface px-3 py-2.5 ring-1 ring-line/70">
                    <Badge tone={r.kind === 'avoid' ? 'coral' : 'lime'}>{t(`settings.${r.kind}`)}</Badge>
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
      {s.error ? <ErrorState onRetry={s.reload} /> : !s.data ? <Skeleton className="h-60" /> : <div className="rounded-xl2 bg-surface px-5 ring-1 ring-line/70"><AppPrefsForm value={s.data} onChange={s.patch} /></div>}
    </Panel>
  );
}

/* ───────── Sources ───────── */
interface Board { id: string; ats: string; token: string; company: string; enabled: boolean; mine: boolean; platform: boolean; lastRunAt: string | null; lastResult: { ok: boolean; count?: number; error?: string } | null }
export function SourcesPanel() {
  const { t, locale } = useI18n();
  const toast = useToast();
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
    <li className="flex items-center gap-3 px-4 py-3">
      <span className={clsx('h-2 w-2 shrink-0 rounded-full', b.enabled ? (b.lastResult?.ok === false ? 'bg-coral' : 'bg-forest') : 'bg-ink/20')} aria-hidden />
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
    <Panel id="sources" title={t('settings.nav.sources')} intro={t('settings.sourcesIntro')}>
      {src.error || boards.error ? <ErrorState onRetry={() => { src.reload(); boards.reload(); }} /> : !src.data || !boards.data ? <Skeleton className="h-48" /> : (
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <p className="eyebrow mb-2">{t('settings.official')}</p>
            <p className="mb-3 text-[13px] text-muted">{t('settings.officialHint')}</p>
            <div className="mb-4 flex flex-wrap gap-1.5">{src.data.official.map((s) => <Badge key={s.id} tone="forest" icon={<Icon name="check" size={12} strokeWidth={2.6} />}>{s.label}</Badge>)}</div>
            <p className="mb-2 text-[14px] font-semibold">{t('settings.platformBoards')}</p>
            <ul className="divide-y divide-line/70 rounded-xl2 bg-surface ring-1 ring-line/70">{platform.map((b) => <BoardRow key={b.id} b={b} />)}</ul>
            <p className="mb-2 mt-6 text-[14px] font-semibold">{t('settings.myBoards')}</p>
            {mine.length > 0 && <ul className="mb-3 divide-y divide-line/70 rounded-xl2 bg-surface ring-1 ring-line/70">{mine.map((b) => <BoardRow key={b.id} b={b} />)}</ul>}
            <form className="rounded-xl2 bg-raised p-4" onSubmit={(e) => { e.preventDefault(); add(); }}>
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
            <ul className="space-y-2">
              {src.data.gated.map((g) => (
                <li key={g.id} className="rounded-xl2 bg-surface p-4 ring-1 ring-line/70">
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

/* ───────── Agent ───────── */
export function AgentPanel() {
  const { t } = useI18n();
  const { me, refresh } = useSession();
  const toast = useToast();
  const paused = !!me?.agent.paused;
  const [busy, setBusy] = useState(false);
  return (
    <Panel id="agent" title={t('settings.agentTitle')}>
      <div className={clsx('flex flex-wrap items-center gap-5 rounded-xl3 p-6', paused ? 'bg-raised' : 'bg-ink text-bg')}>
        <AgentMark state={paused ? 'paused' : me?.agent.state || 'idle'} size={56} />
        <div className="min-w-[200px] flex-1">
          <p className="font-display text-[20px] font-bold">{paused ? t('settings.agentOff') : t('settings.agentOn')}</p>
          <p className={clsx('mt-1 text-[13.5px]', paused ? 'text-muted' : 'text-bg/70')}>{t('settings.agentHint')}</p>
        </div>
        <Button
          variant={paused ? 'primary' : 'lime'}
          loading={busy}
          icon={<Icon name={paused ? 'play' : 'pause'} size={16} />}
          onClick={async () => {
            setBusy(true);
            try { await api.post('/api/agent/pause', { paused: !paused }); await refresh(); toast.push({ title: paused ? t('settings.resumed') : t('settings.paused'), tone: 'success' }); }
            finally { setBusy(false); }
          }}
        >
          {paused ? t('settings.resume') : t('settings.pause')}
        </Button>
      </div>
    </Panel>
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
  const [del, setDel] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Panel id="privacy" title={t('settings.nav.privacy')} intro={t('settings.privacyIntro')}>
      <h3 className="mb-3 font-display text-[17px] font-bold">{t('settings.shares')}</h3>
      {shares.error ? <ErrorState onRetry={shares.reload} /> : !shares.data ? <Skeleton className="h-24" /> : !shares.data.length ? (
        <p className="rounded-xl2 bg-raised p-5 text-[14px] text-muted">{t('settings.sharesEmpty')}</p>
      ) : (
        <ul className="space-y-2">
          {shares.data.map((s) => (
            <li key={s.id} className="rounded-xl2 bg-surface p-4 ring-1 ring-line/70">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{t('settings.sentTo', { company: s.company })}</p>
                {s.isDemo && <Badge tone="lime">{t('settings.demoShare')}</Badge>}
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

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl2 bg-surface p-5 ring-1 ring-line/70">
          <p className="font-semibold">{t('settings.export')}</p>
          <p className="mt-1 text-[13px] text-muted">{t('settings.exportHint')}</p>
          <a href="/api/privacy/export" download className="mt-3 inline-flex"><Button size="sm" variant="secondary" icon={<Icon name="download" size={15} />}>{t('settings.export')}</Button></a>
        </div>
        <div className="rounded-xl2 bg-coral/12 p-5 ring-1 ring-coral/30">
          <p className="font-semibold text-coral-ink">{t('settings.deleteTitle')}</p>
          <p className="mt-1 text-[13px] text-ink/70">{t('settings.deleteHint')}</p>
          <Button className="mt-3" size="sm" variant="danger" icon={<Icon name="trash" size={15} />} onClick={() => setDel(true)}>{t('settings.deleteTitle')}</Button>
        </div>
      </div>

      <h3 className="mb-3 mt-8 font-display text-[17px] font-bold">{t('settings.audit')}</h3>
      {audit.error ? <ErrorState onRetry={audit.reload} /> : !audit.data ? <Skeleton className="h-24" /> : !audit.data.length ? <p className="text-[14px] text-muted">{t('settings.auditEmpty')}</p> : (
        <ol className="max-h-[360px] divide-y divide-line/60 overflow-y-auto rounded-xl2 bg-surface ring-1 ring-line/70">
          {audit.data.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-4 px-4 py-2.5 text-[13px]">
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
