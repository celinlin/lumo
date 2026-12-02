import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import type { ApplicationSummary } from '@shared/types';
import { Page } from '@/components/AppShell';
import { Badge, Button, Checkbox, CompanyLogo, EmptyState, ErrorState, MatchRing, Modal, Sheet, Skeleton, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { AgentMark } from '@/components/Agent';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { useSession } from '@/lib/session';
import { haptic } from '@/lib/haptics';
import { relTime } from '@/lib/format';
import { ChannelBadge, COMPLETE, QualityDot, StatusBadge, type AppDetail } from '@/features/apply/shared';
import { AuthorizeSheet } from '@/features/apply/AuthorizeFlow';
import { Menu } from '@/features/apply/Menu';
import { CvPreview, LetterPreview } from '@/features/apply/CvPreview';

type Row = ApplicationSummary & { cvVersion?: number | null; answersCount?: number };

export default function Apply() {
  const { t, locale } = useI18n();
  const nav = useNavigate();
  const toast = useToast();
  const { refresh: refreshMe } = useSession();
  const { data, error, loading, reload, setData } = useAsync(() => api.get<Row[]>('/api/applications'), [], { pollMs: 5000 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Row | null>(null);
  const reduce = useReducedMotion();

  const now = Date.now();
  const isSnoozed = (a: Row) => !!a.snoozedUntil && new Date(a.snoozedUntil.replace(' ', 'T') + 'Z').getTime() > now;
  const groups = useMemo(() => {
    const all = data || [];
    return {
      review: all.filter((a) => a.status === 'pending_review' && !isSnoozed(a)),
      snoozed: all.filter((a) => a.status === 'pending_review' && isSnoozed(a)),
      preparing: all.filter((a) => a.status === 'preparing'),
      action: all.filter((a) => a.status === 'action_required'),
      sending: all.filter((a) => a.status === 'authorized' || a.status === 'sending'),
      sent: all.filter((a) => ['sent_confirmed', 'sent_declared'].includes(a.status)).slice(0, 5),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // Drop selections that are no longer reviewable.
  const selectable = new Set(groups.review.filter(COMPLETE).map((a) => a.id));
  const sel = [...selected].filter((id) => selectable.has(id));
  const selItems = groups.review.filter((a) => sel.includes(a.id));
  const n = sel.length;

  const toggle = (id: string, v: boolean) => {
    haptic(6);
    setSelected((s) => {
      const x = new Set(s);
      v ? x.add(id) : x.delete(id);
      return x;
    });
  };
  const allComplete = groups.review.filter(COMPLETE);
  const allSelected = allComplete.length > 0 && allComplete.every((a) => sel.includes(a.id));

  const snooze = async (a: Row, days: number) => {
    await api.post(`/api/applications/${a.id}/snooze`, { days });
    toast.push({ title: days ? t('apply.snoozed') : t('common.done'), tone: 'neutral', action: days ? { label: t('apply.undo'), onClick: () => api.post(`/api/applications/${a.id}/snooze`, { days: 0 }).then(() => reload(true)) } : undefined });
    reload(true);
    refreshMe();
  };
  const remove = async (a: Row) => {
    setToDelete(null);
    setData((d) => (d ? d.filter((x) => x.id !== a.id) : d));
    try {
      await api.del(`/api/applications/${a.id}`);
      toast.push({ title: t('apply.removed') });
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    }
    reload(true);
    refreshMe();
  };

  const reviewCount = groups.review.length;
  const title = reviewCount === 0 ? t('apply.titleNone') : reviewCount === 1 ? t('apply.titleOne') : t('apply.titleMany', { n: reviewCount });
  const nothing = data && !data.filter((a) => !['discovered', 'saved', 'closed', 'rejected'].includes(a.status)).length;

  return (
    <Page eyebrow={t('apply.eyebrow')} title={loading && !data ? <Skeleton className="h-11 w-72" /> : title} intro={t('apply.intro')}>
      {error && !data ? (
        <ErrorState onRetry={() => reload()} />
      ) : loading && !data ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[92px] w-full rounded-xl2" />)}</div>
      ) : nothing ? (
        <EmptyState title={t('apply.emptyTitle')} body={t('apply.emptyBody')} art={<AgentMark state="idle" size={72} />} action={<Button onClick={() => nav('/app/discover')} icon={<Icon name="discover" size={18} />}>{t('apply.emptyCta')}</Button>} />
      ) : (
        <div className="space-y-10 pb-4">
          {/* ── To review ── */}
          {groups.review.length > 0 && (
            <section aria-labelledby="sec-review">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 id="sec-review" className="font-display text-[19px] font-extrabold">{t('apply.sectionReview')} <span className="text-muted">· {groups.review.length}</span></h2>
                {allComplete.length > 0 && (
                  <button className="text-[13.5px] font-semibold text-iris-ink hover:underline" onClick={() => (allSelected ? setSelected(new Set()) : setSelected(new Set(allComplete.map((a) => a.id))))}>
                    {allSelected ? t('apply.deselectAll') : t('apply.selectAllComplete')}
                  </button>
                )}
              </div>
              <ul className="overflow-hidden rounded-xl3 border border-line/70 bg-surface">
                <AnimatePresence initial={false}>
                  {groups.review.map((a, i) => (
                    <motion.li key={a.id} layout={!reduce} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} transition={{ delay: reduce ? 0 : i * 0.03 }} className={clsx('border-line/70', i > 0 && 'border-t')}>
                      <ReviewRow
                        a={a}
                        checked={sel.includes(a.id)}
                        onCheck={(v) => toggle(a.id, v)}
                        onOpen={() => nav(`/app/apply/${a.id}`)}
                        onPreview={() => setPreview(a.id)}
                        menu={[
                          { label: t('apply.preview'), icon: 'eye', onClick: () => setPreview(a.id) },
                          ...(a.cvDocId ? [{ label: t('apply.editCv'), icon: 'edit', onClick: () => nav(`/app/studio/${a.cvDocId}`) }] : []),
                          { label: t('apply.editAnswers'), icon: 'list', onClick: () => nav(`/app/apply/${a.id}?tab=answers`) },
                          { label: t('apply.snooze3'), icon: 'clock', onClick: () => snooze(a, 3) },
                          { label: t('apply.snooze7'), icon: 'calendar', onClick: () => snooze(a, 7) },
                          { label: t('apply.remove'), icon: 'trash', danger: true, onClick: () => setToDelete(a) },
                        ]}
                      />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          )}

          {/* ── Action required ── */}
          {groups.action.length > 0 && (
            <section aria-labelledby="sec-action">
              <h2 id="sec-action" className="mb-3 flex items-center gap-2 font-display text-[19px] font-extrabold"><span className="h-2.5 w-2.5 rounded-full bg-coral" />{t('apply.sectionAction')}</h2>
              <ul className="space-y-2.5">
                {groups.action.map((a) => (
                  <li key={a.id}>
                    <Link to={`/app/apply/${a.id}`} className="flex items-start gap-3 rounded-xl2 border border-coral/60 bg-coral/10 p-4 transition hover:bg-coral/15">
                      <CompanyLogo name={a.job.company.name} url={a.job.company.logoUrl} size={40} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-[15px] font-bold">{a.job.company.name} <span className="font-sans font-medium text-muted">· {a.job.title}</span></p>
                        <p className="mt-1 line-clamp-3 text-[13.5px] leading-snug text-ink/85">{a.nextStep || a.missing.map((m) => m.question).join(' · ')}</p>
                      </div>
                      <span className="mt-1 shrink-0 rounded-full bg-ink px-3 py-1.5 text-[12.5px] font-semibold text-bg">{t('apply.actionCta')}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* ── Preparing ── */}
          {groups.preparing.length > 0 && (
            <section aria-labelledby="sec-prep">
              <h2 id="sec-prep" className="mb-1 font-display text-[19px] font-extrabold">{t('apply.sectionPreparing')} <span className="text-muted">· {groups.preparing.length}</span></h2>
              <p className="mb-3 text-[13.5px] text-muted">{t('apply.preparingHint')}</p>
              <ul className="space-y-2">
                {groups.preparing.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl2 bg-raised/60 p-3.5">
                    <AgentMark state="preparing" size={34} label={t('common.agentPreparing')} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-semibold">{a.job.company.name} · <span className="font-normal text-muted">{a.job.title}</span></p>
                      <div className="mt-2 flex gap-2" aria-hidden>
                        <Skeleton className="h-1.5 w-1/3 rounded-full" />
                        <Skeleton className="h-1.5 w-1/5 rounded-full" />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* ── Sending / sent ── */}
          {(groups.sending.length > 0 || groups.sent.length > 0) && (
            <section aria-labelledby="sec-sent" className="grid gap-8 [&>*]:min-w-0 md:grid-cols-2">
              {groups.sending.length > 0 && (
                <div>
                  <h2 id="sec-sent" className="mb-3 font-display text-[19px] font-extrabold">{t('apply.sectionSending')}</h2>
                  <ul className="space-y-2">
                    {groups.sending.map((a) => (
                      <CompactRow key={a.id} a={a} right={<span className="flex items-center gap-2 text-[12.5px] font-semibold text-iris-ink"><AgentMark state="preparing" size={20} label="" />{a.status === 'sending' ? t('apply.sendingNow') : t('apply.authorizedWaiting')}</span>} />
                    ))}
                  </ul>
                </div>
              )}
              {groups.sent.length > 0 && (
                <div>
                  <h2 className="mb-3 font-display text-[19px] font-extrabold">{t('apply.sectionSent')}</h2>
                  <ul className="space-y-2">
                    {groups.sent.map((a) => (
                      <CompactRow key={a.id} a={a} right={<span className="text-right"><Badge tone="forest" icon={<Icon name="check" size={12} strokeWidth={2.6} />}>{a.status === 'sent_confirmed' ? t('apply.sentConfirmed') : t('apply.sentDeclared')}</Badge><span className="mt-1 block text-[11.5px] text-muted">{relTime(a.submittedAt, locale)}</span></span>} />
                    ))}
                  </ul>
                  <Link to="/app/activity" className="mt-3 inline-flex items-center gap-1 text-[13.5px] font-semibold text-iris-ink hover:underline">{t('apply.viewAll')} <Icon name="arrowRight" size={14} /></Link>
                </div>
              )}
            </section>
          )}

          {groups.snoozed.length > 0 && (
            <section>
              <h2 className="mb-3 font-display text-[17px] font-bold text-muted">{t('apply.sectionSnoozed')} · {groups.snoozed.length}</h2>
              <ul className="space-y-2">
                {groups.snoozed.map((a) => (
                  <CompactRow key={a.id} a={a} right={<Button size="sm" variant="secondary" onClick={(e) => { e.preventDefault(); snooze(a, 0); }}>{t('apply.unsnooze')}</Button>} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* ── Sticky authorization bar: thumb zone on mobile ── */}
      <AnimatePresence>
        {groups.review.length > 0 && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} className="sticky bottom-[calc(84px+env(safe-area-inset-bottom))] z-30 mt-6 md:bottom-6">
            <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-full border border-line/70 bg-surface/95 p-2 pl-5 shadow-lift backdrop-blur-xl">
              <p className="hidden min-w-0 flex-1 text-[13.5px] font-semibold text-muted sm:block" aria-live="polite">{n === 0 ? t('apply.authorizeNone') : n === 1 ? t('apply.selectedOne') : t('apply.selectedMany', { n })}</p>
              <Button className="flex-1 sm:flex-none" disabled={n === 0} onClick={() => setConfirmOpen(true)} icon={<Icon name="send" size={17} />}>
                {n === 0 ? t('apply.authorizeNone') : n === 1 ? t('apply.authorizeOne') : t('apply.authorizeMany', { n })}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AuthorizeSheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        items={selItems}
        answersCount={Object.fromEntries(selItems.map((a) => [a.id, a.answersCount ?? 0]))}
        onDone={() => {
          setSelected(new Set());
          reload(true);
          refreshMe();
        }}
      />
      <PreviewSheet id={preview} onClose={() => setPreview(null)} />
      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={t('apply.removeConfirmTitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)}>{t('common.cancel')}</Button>
            <Button variant="danger" onClick={() => toDelete && remove(toDelete)}>{t('apply.remove')}</Button>
          </>
        }
      >
        <p className="text-[14.5px] text-muted">{t('apply.removeConfirmBody')}</p>
      </Modal>
    </Page>
  );
}

function ReviewRow({ a, checked, onCheck, onOpen, onPreview, menu }: { a: Row; checked: boolean; onCheck: (v: boolean) => void; onOpen: () => void; onPreview: () => void; menu: any[] }) {
  const { t } = useI18n();
  const complete = COMPLETE(a);
  const descId = `row-${a.id}-desc`;
  return (
    <div className={clsx('group flex items-center gap-3 p-3.5 transition-colors sm:gap-4 sm:p-4', checked ? 'bg-lavender/50' : 'hover:bg-raised/40')}>
      <Checkbox checked={checked} onChange={onCheck} disabled={!complete} label={t('apply.selectDossier', { company: a.job.company.name })} describedBy={descId} />
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left sm:gap-4">
        <CompanyLogo name={a.job.company.name} url={a.job.company.logoUrl} size={44} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-display text-[16px] font-bold">{a.job.company.name}</span>
            {a.job.isDemo && <Badge tone="lime" className="!px-1.5 !py-0.5 text-[10.5px]">{t('common.demo')}</Badge>}
          </span>
          <span className="block truncate text-[13.5px] text-muted">{a.job.title}</span>
          <span id={descId} className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-medium text-muted">
            <span className="inline-flex items-center gap-1.5"><QualityDot q={a.quality} />{t('apply.changes', { n: a.changesCount })}</span>
            <ChannelBadge channel={a.channel} />
            {!complete && <span className="inline-flex items-center gap-1 font-semibold text-coral-ink"><Icon name="info" size={13} />{t('apply.incompleteHint', { n: a.missing.length })}</span>}
          </span>
        </span>
        {a.match && (
          <span className="hidden shrink-0 flex-col items-center sm:flex">
            <MatchRing score={a.match.score} size={46} label={`${a.match.score} % ${t('apply.compat')}`} />
          </span>
        )}
      </button>
      <div className="flex shrink-0 items-center">
        <button onClick={onPreview} className="hidden h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted transition hover:bg-ink/5 hover:text-ink md:inline-flex">
          <Icon name="eye" size={16} />
          {t('apply.preview')}
        </button>
        <Menu label={t('apply.more')} items={menu} />
      </div>
    </div>
  );
}

function CompactRow({ a, right }: { a: Row; right: React.ReactNode }) {
  return (
    <li>
      <Link to={`/app/apply/${a.id}`} className="flex items-center gap-3 rounded-xl2 border border-line/60 bg-surface p-3 transition hover:border-ink/20">
        <CompanyLogo name={a.job.company.name} url={a.job.company.logoUrl} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{a.job.company.name}</span>
          <span className="block truncate text-[12.5px] text-muted">{a.job.title}</span>
        </span>
        <span className="shrink-0">{right}</span>
      </Link>
    </li>
  );
}

function PreviewSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const { data, loading, error } = useAsync(() => (id ? api.get<AppDetail>(`/api/applications/${id}`) : Promise.resolve(null)), [id]);
  const [tab, setTab] = useState<'cv' | 'letter'>('cv');
  return (
    <Sheet
      open={!!id}
      onClose={onClose}
      wide
      title={data ? `${data.job.company.name} · ${data.job.title}` : t('apply.preview')}
      footer={data && <Button full variant="ink" onClick={() => nav(`/app/apply/${data.id}`)} icon={<Icon name="arrowRight" size={17} />}>{t('apply.open')}</Button>}
    >
      {loading || !data ? (
        error ? <ErrorState /> : <Skeleton className="aspect-[210/297] w-full" />
      ) : (
        <div>
          {data.letter && (
            <div className="mb-4 inline-flex rounded-full bg-raised p-1" role="tablist">
              {(['cv', 'letter'] as const).map((k) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={clsx('h-8 rounded-full px-4 text-[13px] font-semibold', tab === k ? 'bg-surface shadow-sm' : 'text-muted')}>
                  {k === 'cv' ? t('apply.tabCv') : t('apply.tabLetter')}
                </button>
              ))}
            </div>
          )}
          {tab === 'cv' && data.cv && <CvPreview content={data.cv.resolved} settings={data.cv.document.settings} label="CV" />}
          {tab === 'letter' && data.letter && <LetterPreview text={data.letter.text} name={data.cv?.resolved.header.name || ''} contact={[data.cv?.resolved.header.email, data.cv?.resolved.header.phone].filter(Boolean).join(' · ')} />}
        </div>
      )}
    </Sheet>
  );
}

export { StatusBadge };
