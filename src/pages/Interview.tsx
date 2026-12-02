import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Mascot } from '@/components/Mascot';
import { Icon } from '@/components/Icon';
import { Button, CompanyLogo, ErrorState, Input, ProgressBar, Skeleton, Textarea, useToast } from '@/components/ui';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { fmtDate, CONTRACT_LABEL } from '@/lib/format';
import { StatusBadge, localDate } from '@/features/activity/status';

interface Q { id: string; kind: 'behavioral' | 'technical' | 'motivation'; question: string; star?: { s: string; t: string; a: string; r: string; from: string } | null; tip: string }
interface Practice { question: string; answer: string; score: number; checks: { key: string; label: string; ok: boolean; tip: string }[]; coach: string | null; engine: string; at: string }
interface Interview {
  id: string; applicationId: string; applicationStatus: string; company: string; logoUrl: string | null; title: string; jobLocation: string;
  scheduledAt: string | null; kind: string | null; location: string | null; notes: string | null; practice: Practice[];
  prep: null | {
    company: { name: string; summary: string; facts: { text: string; source: string; url?: string }[] };
    role: { title: string; location: string; contract?: string | null; missions: string[]; skills: string[] };
    sent: { at: string | null; destination: string | null; cvUrl?: string; letterUrl?: string; answers: { question: string; answer: string }[]; declared: boolean } | null;
    news: { text: string; source: string; url?: string }[];
    questions: Q[]; ask: string[]; strengths: string[]; engine: string;
  };
}
const clean = (s: string) => s.replace(/\s*\(d[ée]mo\)/i, '');

export default function InterviewPage() {
  const { id } = useParams();
  const { t, locale } = useI18n();
  const { data, error, loading, reload, setData } = useAsync(() => api.get<Interview>(`/api/interviews/${id}`), [id]);
  const [practiceQ, setPracticeQ] = useState<string>('');
  const practiceRef = useRef<HTMLDivElement>(null);
  const [regen, setRegen] = useState(false);

  const wrap = (children: React.ReactNode) => <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 md:pt-10 lg:px-10">{children}</div>;
  if (error && !data) return wrap(<div className="flex items-center gap-5 pt-10"><Mascot pose="blocked" size={96} /><ErrorState onRetry={() => reload()} /></div>);
  if (loading && !data) return wrap(<div className="flex items-center gap-5 pt-10"><Mascot pose="analyze" size={110} /><p className="text-[16px] text-muted">{t('interview.preparing')}</p></div>);
  if (!data) return null;
  const p = data.prep;
  const practise = (q: string) => {
    setPracticeQ(q);
    setTimeout(() => practiceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 md:pt-10 lg:px-10">
      <Link to="/app/activity" className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-muted hover:text-ink"><Icon name="arrowLeft" size={15} />{t('interview.back')}</Link>
      <header className="mt-4 grid grid-cols-[1fr_auto] items-end gap-4 border-b border-line pb-6 md:pb-8">
        <div className="min-w-0">
          <p className="eyebrow mb-3 flex items-center gap-2">{t('interview.eyebrow')} {data.applicationStatus !== 'interview' && <StatusBadge status={data.applicationStatus} />}</p>
          <div className="flex items-center gap-4">
            <CompanyLogo name={clean(data.company)} url={data.logoUrl} size={52} />
            <div className="min-w-0">
              <h1 className="font-display text-[30px] font-extrabold leading-[1.02] tracking-[-0.005em] md:text-[46px]">{clean(data.company)}</h1>
              <p className="mt-1 text-[15px] text-muted">{data.title}</p>
            </div>
          </div>
        </div>
        <Mascot pose={data.practice.length ? 'celebrate' : 'analyze'} size={110} className="hidden translate-y-2 sm:block" />
      </header>
      <div className="grid gap-10 pt-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
        <div className="min-w-0 space-y-12">
          {!p ? <Skeleton className="h-64" /> : (
            <>
              {/* Questions */}
              <section aria-labelledby="q-h">
                <h2 id="q-h" className="font-display text-[24px] font-extrabold tracking-tight">{t('interview.questions')}</h2>
                <p className="mt-1 text-[14px] text-muted">{t('interview.questionsHint')}</p>
                <ol className="mt-4 divide-y divide-line border-y border-line">{p.questions.map((q, i) => <QuestionItem key={q.id} n={i + 1} q={q} onPractice={practise} />)}</ol>
              </section>

              <div className="grid gap-px overflow-hidden rounded-[22px] bg-line md:grid-cols-2">
                <section className="bg-butter p-6 text-butter-ink" aria-labelledby="st-h">
                  <h2 id="st-h" className="font-display text-[20px] font-extrabold tracking-tight">{t('interview.strengths')}</h2>
                  <ul className="mt-3 space-y-2.5 text-[14.5px] leading-snug">{p.strengths.length ? p.strengths.map((s, i) => <li key={i} className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 shrink-0" />{s}</li>) : <li>—</li>}</ul>
                </section>
                <section className="bg-surface p-6" aria-labelledby="ask-h">
                  <h2 id="ask-h" className="font-display text-[20px] font-extrabold tracking-tight">{t('interview.ask')}</h2>
                  <ol className="mt-3 space-y-2.5 text-[14.5px] leading-snug">{p.ask.map((s, i) => <li key={i} className="flex gap-3"><span className="font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink">{String(i + 1).padStart(2, '0')}</span>{s}</li>)}</ol>
                </section>
              </div>

              <div ref={practiceRef} className="scroll-mt-20"><PracticePanel interviewId={data.id} initialQ={practiceQ} questions={p.questions} history={data.practice} onNew={(pr) => setData({ ...data, practice: [...data.practice, pr] })} /></div>

              <button
                className="text-[13px] font-semibold text-muted underline underline-offset-4 hover:text-ink disabled:opacity-50"
                disabled={regen}
                onClick={async () => { setRegen(true); try { setData(await api.post<Interview>(`/api/interviews/${data.id}/regenerate`)); } finally { setRegen(false); } }}
              >{t('interview.regenerate')}</button>
            </>
          )}
        </div>

        <aside className="space-y-9 lg:sticky lg:top-10 lg:self-start">
          <ScheduleCard data={data} onSaved={(d) => setData(d)} />
          {p && (
            <>
              <section aria-labelledby="co-h">
                <h2 id="co-h" className="eyebrow border-b border-line pb-2">{t('interview.company')}</h2>
                {p.company.summary ? <p className="mt-2 text-[14px] leading-relaxed">{p.company.summary}</p> : <p className="mt-2 text-[13.5px] text-muted">{t('interview.noFacts')}</p>}
                {p.company.facts.length > 0 && (
                  <ul className="mt-3 space-y-2">{p.company.facts.slice(0, 4).map((f, i) => (
                    <li key={i} className="text-[13.5px] leading-snug"><p>{f.text}</p><p className="text-[11.5px] text-muted">{t('common.source')} : {f.url ? <a href={f.url} target="_blank" rel="noreferrer" className="link">{f.source}</a> : f.source}</p></li>
                  ))}</ul>
                )}
                <p className="eyebrow mt-4">{t('interview.news')}</p>
                <p className="mt-1 text-[13px] text-muted">{t('interview.noNews')}</p>
              </section>
              <section aria-labelledby="role-h">
                <h2 id="role-h" className="eyebrow border-b border-line pb-2">{t('interview.role')}</h2>
                <p className="mt-1 text-[13px] text-muted">{p.role.location}{p.role.contract ? ` · ${CONTRACT_LABEL[p.role.contract]?.[locale] || p.role.contract}` : ''}</p>
                {p.role.missions.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-4 text-[13.5px] leading-snug">{p.role.missions.slice(0, 5).map((m, i) => <li key={i}>{m}</li>)}</ul>}
                {p.role.skills.length > 0 && <p className="mt-3 text-[13px] text-muted">{p.role.skills.join(' · ')}</p>}
              </section>
              <section aria-labelledby="sent-h">
                <h2 id="sent-h" className="eyebrow border-b border-line pb-2">{t('interview.sent')}</h2>
                {!p.sent ? <p className="mt-2 text-[13.5px] text-muted">{t('interview.notSent')}</p> : (
                  <>
                    <p className="mt-1 text-[12.5px] text-muted">{p.sent.declared ? t('interview.sentDeclared') : t('interview.sentHonest')}{p.sent.at ? ` · ${fmtDate(p.sent.at, locale, { day: 'numeric', month: 'long' })}` : ''}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {p.sent.cvUrl && <a href={p.sent.cvUrl} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary" icon={<Icon name="file" size={14} />}>{t('interview.viewCv')}</Button></a>}
                      {p.sent.letterUrl && <a href={p.sent.letterUrl} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary" icon={<Icon name="file" size={14} />}>{t('interview.viewLetter')}</Button></a>}
                      <Link to={`/app/apply/${data.applicationId}`}><Button size="sm" variant="ghost">{t('activity.openDetail')}</Button></Link>
                    </div>
                    {p.sent.answers.length > 0 && (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-[13px] font-semibold">{t('interview.answers')} ({p.sent.answers.length})</summary>
                        <dl className="mt-2 space-y-2 text-[13px]">{p.sent.answers.map((a, i) => <div key={i}><dt className="font-semibold">{a.question}</dt><dd className="whitespace-pre-line text-muted">{a.answer}</dd></div>)}</dl>
                      </details>
                    )}
                  </>
                )}
              </section>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function QuestionItem({ q, n, onPractice }: { q: Q; n: number; onPractice: (q: string) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start gap-4 py-4 text-left">
        <span className="w-7 shrink-0 pt-0.5 font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink tabular">{String(n).padStart(2, '0')}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15.5px] font-semibold leading-snug">{q.question}</span>
          <span className="mt-1 block text-[12px] font-medium uppercase tracking-[0.1em] text-muted">{t(`interview.k_${q.kind}`)}</span>
        </span>
        <Icon name="chevronDown" size={18} className={clsx('mt-0.5 shrink-0 text-muted transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="pb-5 pl-11">
          <p className="text-[13px] text-muted">{q.tip}</p>
          {q.kind !== 'motivation' && (q.star ? (
            <div className="mt-3 border-l-2 border-ochre pl-4">
              <p className="eyebrow">{t('interview.star')}</p>
              <dl className="mt-2 grid gap-2 text-[13.5px] sm:grid-cols-[90px_1fr]">
                <dt className="font-bold">{t('interview.starS')}</dt><dd>{q.star.s}</dd>
                <dt className="font-bold">{t('interview.starT')}</dt><dd className="italic text-muted">{q.star.t}</dd>
                <dt className="font-bold">{t('interview.starA')}</dt><dd>{q.star.a}</dd>
                <dt className="font-bold">{t('interview.starR')}</dt><dd className="italic text-muted">{q.star.r}</dd>
              </dl>
              <p className="mt-2 text-[11.5px] text-muted">{t('interview.starFrom', { x: q.star.from })}</p>
            </div>
          ) : <p className="mt-2 text-[13px] text-muted">{t('interview.noStar')}</p>)}
          <Button size="sm" variant="secondary" className="mt-3" icon={<Icon name="mic" size={14} />} onClick={() => onPractice(q.question)}>{t('interview.practiceThis')}</Button>
        </div>
      )}
    </li>
  );
}

function ScheduleCard({ data, onSaved }: { data: Interview; onSaved: (d: Interview) => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [when, setWhen] = useState(data.scheduledAt?.slice(0, 16) || '');
  const [kind, setKind] = useState(data.kind || '');
  const [where, setWhere] = useState(data.location || '');
  const [notes, setNotes] = useState(data.notes || '');
  const [busy, setBusy] = useState(false);
  const d = localDate(data.scheduledAt);
  const save = async () => {
    setBusy(true);
    try {
      const r = await api.patch<Interview>(`/api/interviews/${data.id}`, { scheduledAt: when ? `${when}:00` : null, kind: kind || null, location: where || null, notes: notes || null });
      onSaved(r);
      toast.push({ title: t('interview.savedToast'), tone: 'success' });
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rounded-[22px] bg-plum p-6 text-on-plum" aria-labelledby="sch-h">
      <h2 id="sch-h" className="text-[11px] font-semibold uppercase tracking-[0.14em] opacity-70">{t('interview.schedule')}</h2>
      <p className="mt-1 font-display text-2xl font-extrabold leading-tight first-letter:uppercase">{d ? d.toLocaleString(locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : t('interview.noDate')}</p>
      <div className="mt-4 space-y-3 [&_.field]:border-on-plum/25 [&_.field]:bg-on-plum/10 [&_.field]:text-on-plum [&_.label]:text-on-plum/80">
        <Input type="datetime-local" label={t('interview.when')} value={when} onChange={(e) => setWhen(e.target.value)} />
        <Input label={t('interview.kind')} placeholder={t('interview.kindPlaceholder')} value={kind} onChange={(e) => setKind(e.target.value)} />
        <Input label={t('interview.where')} value={where} onChange={(e) => setWhere(e.target.value)} />
        <Textarea label={t('interview.notes')} value={notes} onChange={(e) => setNotes(e.target.value)} className="[&_textarea]:min-h-[80px]" />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" onClick={save} loading={busy}>{t('interview.saveSchedule')}</Button>
        {data.scheduledAt && <a href={`/api/interviews/${data.id}/ics`}><Button size="sm" variant="ghost" className="!text-on-plum hover:!bg-on-plum/10" icon={<Icon name="calendar" size={14} />}>{t('interview.ics')}</Button></a>}
      </div>
    </section>
  );
}

function PracticePanel({ interviewId, initialQ, questions, history, onNew }: { interviewId: string; initialQ: string; questions: Q[]; history: Practice[]; onNew: (p: Practice) => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [q, setQ] = useState(initialQ || questions[0]?.question || '');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Practice | null>(null);
  const [listening, setListening] = useState(false);
  const recRef = useRef<any>(null);
  const SR = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;
  useEffect(() => { if (initialQ) { setQ(initialQ); setLast(null); } }, [initialQ]);
  useEffect(() => () => recRef.current?.stop?.(), []);

  const dictate = () => {
    if (!SR) return;
    if (listening) { recRef.current?.stop(); return; }
    const rec = new SR();
    rec.lang = locale === 'fr' ? 'fr-FR' : 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e: any) => {
      let txt = '';
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) txt += e.results[i][0].transcript;
      if (txt) setAnswer((a) => (a ? `${a} ${txt.trim()}` : txt.trim()));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  };
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api.post<Practice>(`/api/interviews/${interviewId}/practice`, { question: q, answer });
      setLast(r);
      onNew(r);
    } catch {
      toast.push({ title: t('common.error'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rounded-[18px] border border-line bg-surface p-5 shadow-card md:p-7" aria-labelledby="pr-h">
      <h2 id="pr-h" className="font-display text-[24px] font-extrabold tracking-tight">{t('interview.practice')}</h2>
      <p className="mt-1 text-[13.5px] text-muted">{t('interview.practiceHint')}</p>
      <label className="label mt-4" htmlFor="pq">{t('interview.question')}</label>
      <select id="pq" className="field text-[14px]" value={q} onChange={(e) => { setQ(e.target.value); setLast(null); }}>
        {questions.map((qq) => <option key={qq.id} value={qq.question}>{qq.question}</option>)}
      </select>
      <Textarea className="mt-3 [&_textarea]:min-h-[160px]" label={t('interview.yourAnswer')} value={answer} onChange={(e) => setAnswer(e.target.value)} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button onClick={submit} loading={busy} disabled={answer.trim().length < 10}>{t('interview.getFeedback')}</Button>
        {SR ? (
          <Button variant={listening ? 'danger' : 'secondary'} onClick={dictate} icon={<Icon name="mic" size={15} />} aria-pressed={listening}>{listening ? t('interview.stopDictate') : t('interview.dictate')}</Button>
        ) : (
          <span className="text-[12.5px] text-muted" title={t('interview.voiceSoonHint')}>{t('interview.voiceSoon')}</span>
        )}
      </div>
      {last && <Feedback p={last} />}
      {history.length > 0 && (
        <details className="mt-5">
          <summary className="cursor-pointer text-[13.5px] font-semibold">{t('interview.history')} ({history.length})</summary>
          <ul className="mt-2 space-y-2">{[...history].reverse().slice(0, 8).map((h, i) => (
            <li key={i} className="flex items-center gap-3 border-b border-line py-2.5 text-[13px]"><span className="font-display text-lg font-extrabold tabular">{h.score}</span><span className="min-w-0 flex-1 truncate">{h.question}</span><span className="text-muted">{fmtDate(h.at, locale)}</span></li>
          ))}</ul>
        </details>
      )}
    </section>
  );
}

function Feedback({ p }: { p: Practice }) {
  const { t } = useI18n();
  return (
    <div className="mt-6 border-t border-line pt-5" aria-live="polite">
      <div className="flex items-center gap-3">
        <p className="eyebrow">{t('interview.feedback')}</p>
        <span className="ml-auto font-display text-xl font-extrabold tabular">{p.score}/100</span>
      </div>
      <ProgressBar value={p.score} className="mt-2" tone={p.score >= 80 ? 'forest' : 'lime'} label={t('interview.feedback')} />
      <ul className="mt-3 space-y-2">
        {p.checks.map((c) => (
          <li key={c.key} className="flex gap-2.5 text-[13.5px]">
            <span className={clsx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full', c.ok ? 'bg-forest/15 text-forest' : 'bg-accent-tint text-accent-ink')}><Icon name={c.ok ? 'check' : 'info'} size={12} strokeWidth={2.4} /></span>
            <span><span className="font-semibold">{c.label}</span> — <span className="text-muted">{c.tip}</span></span>
          </li>
        ))}
      </ul>
      {p.coach && <p className="mt-3 whitespace-pre-line border-t border-line/70 pt-3 text-[13.5px] leading-relaxed">{p.coach}</p>}
    </div>
  );
}
