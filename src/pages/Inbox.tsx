import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import clsx from 'clsx';
import { Mascot } from '@/components/Mascot';
import { Icon } from '@/components/Icon';
import { Badge, Button, ErrorState, Skeleton, Textarea, useToast } from '@/components/ui';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { relTime } from '@/lib/format';
import { localDate } from '@/features/activity/status';

interface Email {
  id: string; from: string | null; subject: string | null; receivedAt: string; classification: string; summary: string | null;
  application: { id: string; status: string; company: string; title: string } | null;
  date: string | null; deadline: string | null; suggestedStatus: string | null; canApply: boolean; flagged: string[]; engine: string; reply: string | null; handled: boolean; handledAction: string | null;
}
interface Provider { id: string; label: string; enabled: boolean; requires: string | null }
interface Followup { applicationId: string; company: string; title: string; sentAt: string; days: number; draft: string; subject: string }

const CLS_TONE: Record<string, 'iris' | 'coral' | 'lime' | 'forest' | 'neutral'> = { interview: 'lime', assessment: 'iris', rejection: 'neutral', offer: 'forest', confirmation: 'neutral', info_request: 'iris', other: 'neutral' };
const clean = (s: string) => s.replace(/\s*\(d[ée]mo\)/i, '');

export default function Inbox() {
  const { t } = useI18n();
  const toast = useToast();
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState<Email | null>(null);
  const providers = useAsync(() => api.get<{ providers: Provider[] }>('/api/inbox/providers'), []);
  const list = useAsync(() => api.get<{ items: Email[] }>('/api/inbox'), []);
  const followups = useAsync(() => api.get<{ items: Followup[] }>('/api/inbox/followups'), []);

  const analyze = async () => {
    if (raw.trim().length < 20) { toast.push({ title: t('inbox.tooShort'), tone: 'error' }); return; }
    setBusy(true);
    try {
      const e = await api.post<Email>('/api/inbox/analyze', { raw });
      setCurrent(e);
      setRaw('');
      list.reload(true);
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 md:pt-10 lg:px-10">
      <Link to="/app/activity" className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-muted hover:text-ink"><Icon name="arrowLeft" size={15} />{t('inbox.back')}</Link>
      <header className="mt-4 grid grid-cols-[1fr_auto] items-end gap-4 border-b border-line pb-6 md:pb-8">
        <div className="min-w-0">
          <p className="eyebrow mb-3">{t('inbox.eyebrow')}</p>
          <h1 className="max-w-[20ch] font-display text-[30px] font-extrabold leading-[1.05] tracking-[-0.005em] md:text-[46px]">{t('inbox.title')}</h1>
          <p className="mt-3 max-w-xl text-[15px] text-muted">{t('inbox.intro')}</p>
          <a href="/api/calendar.ics" className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-accent-ink hover:underline"><Icon name="calendar" size={15} />{t('inbox.calendar')}</a>
        </div>
        <Mascot pose="response" size={110} className="translate-y-2" />
      </header>
      <div className="grid gap-10 pt-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-16">
        <div className="min-w-0 space-y-10">
          <section className="rounded-[18px] border border-line bg-surface p-5 shadow-card md:p-6" aria-labelledby="paste-h">
            <h2 id="paste-h" className="font-display text-[20px] font-extrabold tracking-tight">{t('inbox.pasteTitle')}</h2>
            <Textarea className="mt-3 [&_textarea]:min-h-[160px] [&_textarea]:font-mono [&_textarea]:text-[13px]" label={t('inbox.pasteLabel')} placeholder={t('inbox.pastePlaceholder')} value={raw} onChange={(e) => setRaw(e.target.value)} />
            <div className="mt-3 flex justify-end">
              <Button onClick={analyze} loading={busy} disabled={raw.trim().length < 20} icon={<Icon name="mail" size={16} />}>{busy ? t('inbox.analyzing') : t('inbox.analyze')}</Button>
            </div>
          </section>

          <AnimatePresence>
            {current && (
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <EmailCard email={current} expanded onChanged={(e) => { setCurrent(e); list.reload(true); followups.reload(true); }} />
              </motion.div>
            )}
          </AnimatePresence>

          <section aria-labelledby="hist-h">
            <h2 id="hist-h" className="mb-2 font-display text-[22px] font-extrabold tracking-tight">{t('inbox.history')}</h2>
            {list.error && !list.data ? <ErrorState onRetry={() => list.reload()} /> : !list.data ? <div className="flex items-center gap-4"><Mascot pose="analyze" size={64} /><Skeleton className="h-16 flex-1" /></div> : list.data.items.filter((e) => e.id !== current?.id).length === 0 ? (
              <div className="flex items-center gap-4 border-t border-line pt-4"><Mascot pose="rest" size={80} /><p className="max-w-xs text-[14.5px] text-muted">{t('inbox.historyEmpty')}</p></div>
            ) : (
              <div className="divide-y divide-line border-y border-line">
                {list.data.items.filter((e) => e.id !== current?.id).map((e) => <EmailCard key={e.id} email={e} onChanged={() => list.reload(true)} />)}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-9 lg:sticky lg:top-10 lg:self-start">
          <section aria-labelledby="conn-h">
            <h2 id="conn-h" className="eyebrow">{t('inbox.connections')}</h2>
            <p className="mt-1.5 text-[13px] leading-snug text-muted">{t('inbox.connectHonest')}</p>
            {!providers.data ? <Skeleton className="mt-3 h-24" /> : (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {providers.data.providers.map((p) => (
                  <li key={p.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-bold">{p.label}</span>
                      <Badge tone={p.enabled ? 'forest' : 'outline'}>{p.enabled ? t('inbox.available') : t('inbox.unavailable')}</Badge>
                    </div>
                    {p.requires && <p className="mt-1 text-[12px] leading-snug text-muted">{t('inbox.prereq', { r: p.requires })}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="fu-h">
            <h2 id="fu-h" className="eyebrow">{t('inbox.followups')}</h2>
            <p className="mt-1 text-[12.5px] text-muted">{t('inbox.followupsHint')}</p>
            {!followups.data ? <Skeleton className="mt-3 h-20" /> : followups.data.items.length === 0 ? <p className="mt-3 text-[13.5px] text-muted">{t('inbox.followupsEmpty')}</p> : (
              <ul className="mt-3 divide-y divide-line border-y border-line">{followups.data.items.map((f) => <FollowupItem key={f.applicationId} f={f} />)}</ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function FollowupItem({ f }: { f: Followup }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <li className="py-3">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start justify-between gap-2 text-left">
        <span className="min-w-0"><span className="block truncate text-[14px] font-bold">{clean(f.company)}</span><span className="block truncate text-[12px] text-muted">{f.title} · {t('inbox.daysAgo', { n: f.days })}</span></span>
        <Icon name="chevronDown" size={16} className={clsx('mt-1 shrink-0 transition', open && 'rotate-180')} />
      </button>
      {open && <ReplyBox text={f.draft} subject={f.subject} />}
    </li>
  );
}

function ReplyBox({ text, subject, to }: { text: string; subject?: string; to?: string | null }) {
  const { t } = useI18n();
  const toast = useToast();
  const [val, setVal] = useState(text);
  const addr = to?.match(/[\w.+-]+@[\w.-]+/)?.[0] || '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(val); toast.push({ title: t('common.copied'), tone: 'success' }); } catch { toast.push({ title: t('common.error'), tone: 'error' }); }
  };
  return (
    <div className="mt-3">
      <textarea value={val} onChange={(e) => setVal(e.target.value)} className="field min-h-[140px] text-[13.5px] leading-relaxed" aria-label={t('inbox.reply')} />
      <p className="mt-1.5 text-[12px] text-muted">{t('inbox.replyHonest')}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={copy}>{t('inbox.copyReply')}</Button>
        <a href={`mailto:${addr}?subject=${encodeURIComponent(subject ? (subject.startsWith('Re') ? subject : `Re: ${subject}`) : '')}&body=${encodeURIComponent(val)}`}><Button size="sm" variant="ghost" icon={<Icon name="external" size={14} />}>{t('inbox.openMail')}</Button></a>
      </div>
    </div>
  );
}

function EmailCard({ email, expanded, onChanged }: { email: Email; expanded?: boolean; onChanged: (e: Email) => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const nav = useNavigate();
  const [open, setOpen] = useState(!!expanded);
  const [busy, setBusy] = useState(false);
  const d = localDate(email.date);
  const apply = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ interviewId: string | null }>(`/api/inbox/${email.id}/apply-suggestion`, {});
      toast.push({ title: t('inbox.applied'), tone: 'success', action: r.interviewId ? { label: t('inbox.openInterview'), onClick: () => nav(`/app/interviews/${r.interviewId}`) } : undefined });
      onChanged({ ...email, handled: true, handledAction: email.suggestedStatus });
    } catch (e) {
      toast.push({ title: e instanceof ApiError && e.code.startsWith('invalid_transition') ? e.code : t('common.error'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const dismiss = async () => {
    await api.post(`/api/inbox/${email.id}/dismiss`).catch(() => {});
    onChanged({ ...email, handled: true, handledAction: 'dismissed' });
  };
  return (
    <article className={clsx(expanded && 'rounded-[18px] border-2 border-accent/40 bg-surface')}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className={clsx('flex w-full items-start gap-3 text-left', expanded ? 'p-4 md:p-5' : 'py-4')}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised text-ink/70"><Icon name="mail" size={16} /></span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={CLS_TONE[email.classification]}>{t(`inbox.c_${email.classification}`)}</Badge>
            {email.handled && <Badge tone="outline">{email.handledAction === 'dismissed' ? t('inbox.dismissed') : t('inbox.handled')}</Badge>}
            {email.flagged.length > 0 && <Badge tone="coral">!</Badge>}
          </span>
          <span className="mt-1.5 block truncate text-[15px] font-bold">{email.subject || email.summary?.slice(0, 80) || '—'}</span>
          <span className="block truncate text-[12.5px] text-muted">{email.from || '—'} · {relTime(email.receivedAt, locale)}</span>
        </span>
        <Icon name="chevronDown" size={18} className={clsx('mt-1 shrink-0 text-muted transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className={clsx('space-y-4 border-l-2 border-line pb-5 pl-4', expanded ? 'mx-4 md:mx-5' : 'ml-[18px]')}>
          {email.flagged.length > 0 && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-accent-tint p-3 text-[13px] font-medium text-accent-ink"><Icon name="shield" size={16} className="mt-0.5 shrink-0" />{t('inbox.flagged')}</p>
          )}
          {email.summary && (
            <div>
              <p className="eyebrow mb-1">{t('inbox.understood')}</p>
              <p className="text-[14.5px] leading-relaxed">{email.summary}</p>
            </div>
          )}
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13.5px]">
            <p>
              <span className="text-muted">{t('inbox.linked')} : </span>
              {email.application ? <Link to={`/app/apply/${email.application.id}`} className="font-semibold hover:underline">{clean(email.application.company)} · {email.application.title}</Link> : <span className="text-muted">{t('inbox.notLinked')}</span>}
            </p>
            {d && <p className="font-semibold">{email.classification === 'assessment' ? t('inbox.deadline', { d: d.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) }) : t('inbox.dateFound', { d: d.toLocaleString(locale, { dateStyle: 'full', timeStyle: 'short' }) })}</p>}
          </div>
          {!email.handled && email.suggestedStatus && email.application && (
            <div className="rounded-2xl bg-plum p-4 text-on-plum">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] opacity-75">{t('inbox.suggestion')}</p>
              <p className="mt-1 text-[15px] font-bold">{t('inbox.suggestApply', { company: clean(email.application.company), status: t(`activity.status_${email.suggestedStatus}`) })}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={apply} loading={busy} disabled={!email.canApply}>{t('inbox.confirmApply')}</Button>
                <Button size="sm" variant="ghost" className="!text-on-plum hover:!bg-on-plum/10" onClick={dismiss}>{t('inbox.dismiss')}</Button>
              </div>
            </div>
          )}
          {email.reply && (
            <div>
              <p className="eyebrow">{t('inbox.reply')}</p>
              <ReplyBox text={email.reply} subject={email.subject || undefined} to={email.from} />
            </div>
          )}
        </div>
      )}
    </article>
  );
}
