import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { relTime } from '@/lib/format';
import { Badge, Button, ErrorState, Input, Skeleton, Sheet, useToast, Textarea } from '@/components/ui';
import { Mascot } from '@/components/Mascot';
import { SectionHead, TextAction } from './brand';
import { Icon } from '@/components/Icon';

/* ───────── Documents vault ───────── */
interface DocRow {
  id: string; kind: string; title: string; applicationId: string | null; versions: number; currentVersion: number; source: string; mime: string; updatedAt: string; hasFile: boolean; locked: boolean;
  history: { id: string; version: number; source: string; createdAt: string; hasFile: boolean; hasContent: boolean; note?: string }[];
}
const ORDER = ['cv_master_file', 'linkedin_import', 'cv_tailored', 'cover_letter', 'cv_sent', 'letter_sent', 'other', 'diploma', 'certification', 'portfolio', 'other_upload'];

async function openVersion(id: string, download = false) {
  const { url } = await api.get<{ url: string }>(`/api/documents/versions/${id}/url${download ? '?download=1' : ''}`);
  window.open(url, '_blank', 'noopener');
}

export function DocumentsVault({ n }: { n?: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get<DocRow[]>('/api/documents'), []);
  const [upload, setUpload] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const groups = ORDER.map((k) => ({ k, docs: (data || []).filter((d) => d.kind === k) })).filter((g) => g.docs.length);

  return (
    <section aria-labelledby="docs-title">
      <SectionHead n={n} id="docs-title" title={t('profile.docsTitle')} action={<TextAction icon="upload" onClick={() => setUpload(true)}>{t('profile.upload')}</TextAction>} />
      <p className="-mt-1 mb-5 max-w-xl text-[14px] text-muted">{t('profile.docsIntro')}</p>
      {loading && !data ? (
        <div className="space-y-2"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
      ) : error ? (
        <ErrorState onRetry={reload} />
      ) : !groups.length ? (
        <div className="flex items-center gap-4 rounded-[18px] bg-raised p-5"><Mascot pose="prepare" size={72} /><div><p className="font-display text-[18px] font-bold">{t('profile.docsEmpty')}</p><Button className="mt-3" size="sm" onClick={() => setUpload(true)}>{t('profile.upload')}</Button></div></div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {groups.map((g) => (
            <div key={g.k} className="min-w-0">
              <p className="eyebrow mb-2">{t(`profile.doc.${g.k}`)} · {g.docs.length}</p>
              <ul className="divide-y divide-ink/10 border-y border-ink/15">
                {g.docs.map((d) => (
                  <li key={d.id}>
                    <div className="flex items-center gap-3 py-3">
                      <span className={clsx('grid h-11 w-9 shrink-0 place-items-center rounded-[4px] shadow-[2px_2px_0_rgb(var(--ink)/0.12)] ring-1', d.locked ? 'bg-butter text-butter-ink ring-butter-ink/20' : 'bg-surface ring-line')}>
                        <Icon name={d.locked ? 'shield' : d.mime?.startsWith('image') ? 'eye' : 'file'} size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold">{d.title}</p>
                        <p className="text-[12px] text-muted">
                          {t('profile.versions', { n: d.versions })} · {relTime(d.updatedAt, locale)} · {t(`profile.src.${d.source}`)}
                        </p>
                      </div>
                      {d.locked && <Badge tone="lime" className="hidden sm:inline-flex">{t('profile.locked')}</Badge>}
                      {(d.kind === 'cv_tailored') && <Link to={`/app/studio/${d.id}`} className="grid h-10 w-10 place-items-center rounded-full hover:bg-ink/5" aria-label={t('profile.openStudio')}><Icon name="edit" size={17} /></Link>}
                      {d.hasFile && <button onClick={() => openVersion(d.history[0].id, true).catch(() => toast.push({ title: t('common.error'), tone: 'error' }))} className="grid h-10 w-10 place-items-center rounded-full hover:bg-ink/5" aria-label={t('profile.download')}><Icon name="download" size={17} /></button>}
                      <button onClick={() => setExpanded(expanded === d.id ? null : d.id)} aria-expanded={expanded === d.id} className="grid h-10 w-10 place-items-center rounded-full hover:bg-ink/5" aria-label={t('profile.versions', { n: d.versions })}>
                        <Icon name="chevronDown" size={17} className={clsx('transition-transform', expanded === d.id && 'rotate-180')} />
                      </button>
                    </div>
                    {expanded === d.id && (
                      <div className="mb-3 rounded-[14px] bg-raised px-4 py-3">
                        {d.locked && <p className="mb-2 text-[12.5px] text-forest">{t('profile.lockedHint')}</p>}
                        <ol className="space-y-1.5">
                          {d.history.map((h) => (
                            <li key={h.id} className="flex items-center gap-3 text-[13px]">
                              <span className="w-20 font-semibold tabular">{t('profile.version', { n: h.version })}</span>
                              <span className="flex-1 text-muted">{relTime(h.createdAt, locale)} · {t(`profile.src.${h.source}`)}</span>
                              {h.hasFile && <button className="link text-[12.5px]" onClick={() => openVersion(h.id)}>{t('profile.download')}</button>}
                            </li>
                          ))}
                        </ol>
                        {!d.locked && !['cv_tailored', 'cover_letter'].includes(d.kind) && (
                          <Button
                            className="mt-3"
                            size="sm"
                            variant="danger"
                            icon={<Icon name="trash" size={15} />}
                            onClick={async () => {
                              try {
                                await api.del(`/api/documents/${d.id}`);
                                reload(true);
                              } catch (e) {
                                toast.push({ title: e instanceof ApiError && e.code === 'locked_sent_record' ? t('profile.lockedHint') : t('common.error'), tone: 'error' });
                              }
                            }}
                          >
                            {t('common.delete')}
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <UploadSheet open={upload} onClose={() => setUpload(false)} onDone={() => { setUpload(false); reload(true); }} />
    </section>
  );
}

function UploadSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [kind, setKind] = useState('diploma');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('profile.upload')}
      footer={
        <Button
          full
          loading={busy}
          disabled={!file}
          onClick={async () => {
            if (!file) return;
            setBusy(true);
            const fd = new FormData();
            fd.append('file', file);
            fd.append('kind', kind);
            fd.append('title', title || file.name);
            try {
              await api.upload('/api/documents', fd);
              toast.push({ title: t('common.saved'), tone: 'success' });
              setFile(null);
              setTitle('');
              onDone();
            } catch (e) {
              toast.push({ title: e instanceof ApiError && e.code === 'too_large' ? '10 Mo max' : t('common.error'), tone: 'error' });
            } finally {
              setBusy(false);
            }
          }}
        >
          {t('common.add')}
        </Button>
      }
    >
      <p className="label">{t('profile.docKind')}</p>
      <div className="mb-4 flex flex-wrap gap-2">
        {['diploma', 'certification', 'portfolio', 'other_upload'].map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} className="chip" onClick={() => setKind(k)}>{t(`profile.doc.${k}`)}</button>
        ))}
      </div>
      <Input label={t('profile.docTitle')} value={title} onChange={(e) => setTitle(e.target.value)} />
      <button type="button" onClick={() => ref.current?.click()} className="mt-4 flex w-full items-center gap-3 rounded-[16px] border-2 border-dashed border-ink/20 p-4 text-left hover:border-accent">
        <Icon name="upload" size={20} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{file ? file.name : t('profile.chooseFile')}</span>
          <span className="block text-[12px] text-muted">{t('profile.fileHint')}</span>
        </span>
      </button>
      <input ref={ref} type="file" className="sr-only" accept=".pdf,.png,.jpg,.jpeg,.docx" aria-label={t('profile.chooseFile')} onChange={(e) => setFile(e.target.files?.[0] || null)} />
    </Sheet>
  );
}

/* ───────── Consistency ───────── */
interface Issue { id: string; kind: string; source: string; sourceLabel: string; title: string; before: string; after: string; target: string; applicable: boolean; copyText?: string }

export function ConsistencyPanel({ onApplied, n }: { onApplied: () => void; n?: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get<{ issues: Issue[]; sources: { cv: boolean; linkedin: boolean } }>('/api/consistency'), []);
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <section aria-labelledby="cons-title">
      <SectionHead n={n} id="cons-title" title={t('profile.consistencyTitle')} action={<TextAction icon="refresh" onClick={() => reload()}>{t('profile.recheck')}</TextAction>} />
      <p className="-mt-1 mb-5 max-w-xl text-[14px] text-muted">{t('profile.consistencyIntro')}</p>
      {loading && !data ? (
        <Skeleton className="h-28" />
      ) : error ? (
        <ErrorState onRetry={reload} />
      ) : !data!.sources.cv && !data!.sources.linkedin && !data!.issues.length ? (
        <p className="rounded-[18px] bg-raised p-5 text-[14px] text-muted">{t('profile.consistencyNoSource')}</p>
      ) : !data!.issues.length ? (
        <div className="flex items-center gap-4 rounded-[18px] bg-raised p-5"><Mascot pose="idle" size={64} /><p className="font-display text-[18px] font-bold">{t('profile.consistencyEmpty')}</p></div>
      ) : (
        <ul className="space-y-3">
          {data!.issues.map((i) => (
            <li key={i.id} className="rounded-[18px] bg-surface p-5 shadow-[0_1px_0_rgb(var(--ink)/0.06),0_10px_24px_-18px_rgb(var(--ink)/0.4)] ring-1 ring-line/70">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-ink">{t(`profile.issue.${i.kind}`)}</span>
                <span className="text-[12px] text-muted">{i.sourceLabel}</span>
              </div>
              <p className="mt-1.5 font-display text-[17px] font-bold leading-snug">{i.title}</p>
              {(i.before !== '—' || i.kind !== 'missing_in_source') && (
                <div className="mt-3 grid gap-2 text-[13px] sm:grid-cols-2">
                  <div className="rounded-[10px] bg-raised px-3 py-2"><span className="eyebrow block !text-[10px]">{t('profile.before')}</span><span className="line-through decoration-clay-ink/50">{i.before}</span></div>
                  <div className="rounded-[10px] bg-butter px-3 py-2 text-butter-ink"><span className="eyebrow block !text-[10px] !text-butter-ink/70">{t('profile.after')}</span>{i.after}</div>
                </div>
              )}
              {i.target === 'linkedin' && <p className="mt-3 text-[12.5px] text-muted">{t('profile.linkedinNote')}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {i.applicable && (
                  <Button size="sm" loading={busy === i.id} onClick={async () => {
                    setBusy(i.id);
                    try {
                      await api.post('/api/consistency/apply', { issueId: i.id });
                      toast.push({ title: t('profile.applied'), tone: 'success' });
                      onApplied();
                      reload(true);
                    } catch { toast.push({ title: t('common.error'), tone: 'error' }); } finally { setBusy(null); }
                  }}>{t('profile.apply')}</Button>
                )}
                {i.copyText && (
                  <Button size="sm" variant="secondary" icon={<Icon name="file" size={15} />} onClick={async () => {
                    try { await navigator.clipboard.writeText(i.copyText!); toast.push({ title: t('common.copied'), tone: 'success' }); } catch { toast.push({ title: t('common.error'), tone: 'error' }); }
                  }}>{t('profile.copyFor', { target: i.target === 'linkedin' ? t('profile.targetLinkedin') : t('profile.targetCv') })}</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ───────── ATS answers memory ───────── */
interface AtsAnswer { id: string; key: string; question: string; answer: string; updatedAt: string }
export function AtsAnswers({ n }: { n?: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get<AtsAnswer[]>('/api/ats-answers'), []);
  const [edit, setEdit] = useState<{ key: string; question: string; answer: string } | null>(null);
  return (
    <section aria-labelledby="ats-title">
      <SectionHead n={n} id="ats-title" title={t('profile.atsTitle')} action={<TextAction icon="plus" onClick={() => setEdit({ key: '', question: '', answer: '' })}>{t('profile.addAnswer')}</TextAction>} />
      <p className="-mt-1 mb-5 max-w-xl text-[14px] text-muted">{t('profile.atsIntro')}</p>
      {loading && !data ? <Skeleton className="h-20" /> : error ? <ErrorState onRetry={reload} /> : !data!.length ? (
        <p className="rounded-[18px] bg-raised p-5 text-[14px] text-muted">{t('profile.atsEmpty')}</p>
      ) : (
        <ul className="divide-y divide-ink/10 border-y border-ink/15">
          {data!.map((a) => (
            <li key={a.id} className="group py-4">
              <div className="flex items-start gap-2">
                <p className="flex-1 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">{a.question}</p>
                <button aria-label={t('common.edit')} className="grid h-8 w-8 place-items-center rounded-full hover:bg-ink/5" onClick={() => setEdit({ key: a.key, question: a.question, answer: a.answer })}><Icon name="edit" size={15} /></button>
                <button aria-label={t('common.delete')} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-ink/5" onClick={async () => { await api.del(`/api/ats-answers/${a.id}`); reload(true); }}><Icon name="trash" size={15} /></button>
              </div>
              <p className="mt-1 whitespace-pre-line font-serif text-[17px] italic leading-snug">{a.answer}</p>
              <p className="mt-1.5 text-[11.5px] text-muted">{relTime(a.updatedAt, locale)}</p>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={t('profile.atsTitle')} footer={
        <Button full disabled={!edit?.question.trim() || !edit?.answer.trim()} onClick={async () => {
          if (!edit) return;
          const key = edit.key || `custom:${edit.question.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '_').slice(0, 40)}`;
          try {
            await api.put('/api/ats-answers', { ...edit, key });
            setEdit(null);
            reload(true);
            toast.push({ title: t('common.saved'), tone: 'success' });
          } catch { toast.push({ title: t('common.error'), tone: 'error' }); }
        }}>{t('common.save')}</Button>
      }>
        {edit && (
          <div className="space-y-4">
            <Input label={t('profile.question')} value={edit.question} onChange={(e) => setEdit({ ...edit, question: e.target.value })} />
            <Textarea label={t('profile.answer')} value={edit.answer} onChange={(e) => setEdit({ ...edit, answer: e.target.value })} />
          </div>
        )}
      </Sheet>
    </section>
  );
}
