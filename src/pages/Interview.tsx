import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Page } from '@/components/AppShell';
import { AgentMark } from '@/components/Agent';
import { Icon } from '@/components/Icon';
import { Badge, Button, CompanyLogo, EngineTag, ErrorState, Input, Loading, ProgressBar, Textarea, useToast } from '@/components/ui';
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

  if (error && !data) return <Page title={t('interview.eyebrow')}><ErrorState onRetry={() => reload()} /></Page>;
  if (loading && !data) return <Page title={t('interview.eyebrow')}><div className="flex items-center gap-3 text-muted"><AgentMark state="preparing" size={32} />{t('interview.preparing')}</div><Loading /></Page>;
  if (!data) return null;
  const p = data.prep;
  const practise = (q: string) => {
    setPracticeQ(q);
    setTimeout(() => practiceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  return (
    <Page
      eyebrow={t('interview.eyebrow')}
      title={<span className="flex items-center gap-4"><CompanyLogo name={data.company} url={data.logoUrl} size={52} /><span className="min-w-0">{clean(data.company)}<span className="block font-sans text-[16px] font-medium tracking-normal text-muted">{data.title}</span></span></span>}
      actions={
        <>
          <StatusBadge status={data.applicationStatus} />
          <Link to="/app/activity?tab=tracker"><Button variant="ghost" size="sm" icon={<Icon name="arrowLeft" size={15} />}>{t('interview.backToTracker')}</Button></Link>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          {!p ? <Loading /> : (
            <>
              {/* Questions */}
              <section aria-labelledby="q-h">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 id="q-h" className="font-display text-[22px] font-extrabold">{t('interview.questions')}</h2>
                  <EngineTag engine={p.engine} />
                </div>
                <ul className="space-y-2.5">{p.questions.map((q) => <QuestionItem key={q.id} q={q} onPractice={practise} />)}</ul>
              </section>

              <div className="grid gap-4 md:grid-cols-2">
                <section className="rounded-xl3 bg-lime p-5 text-lime-ink" aria-labelledby="st-h">
                  <h2 id="st-h" className="font-display text-lg font-extrabold">{t('interview.strengths')}</h2>
                  <ul className="mt-3 space-y-2 text-[14px]">{p.strengths.length ? p.strengths.map((s, i) => <li key={i} className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 shrink-0" />{s}</li>) : <li>—</li>}</ul>
                </section>
                <section className="rounded-xl3 bg-lavender p-5" aria-labelledby="ask-h">
                  <h2 id="ask-h" className="font-display text-lg font-extrabold">{t('interview.ask')}</h2>
                  <ul className="mt-3 space-y-2 text-[14px]">{p.ask.map((s, i) => <li key={i} className="flex gap-2"><span className="font-display font-extrabold text-iris-ink">{i + 1}</span>{s}</li>)}</ul>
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

        <aside className="space-y-4">
          <ScheduleCard data={data} onSaved={(d) => setData(d)} />
          {p && (
            <>
              <section className="card p-5" aria-labelledby="co-h">
                <h2 id="co-h" className="font-display text-lg font-extrabold">{t('interview.company')}</h2>
                {p.company.summary ? <p className="mt-2 text-[14px] leading-relaxed">{p.company.summary}</p> : <p className="mt-2 text-[13.5px] text-muted">{t('interview.noFacts')}</p>}
                {p.company.facts.length > 0 && (
                  <ul className="mt-3 space-y-2">{p.company.facts.slice(0, 4).map((f, i) => (
                    <li key={i} className="text-[13px] leading-snug"><Badge tone="forest" className="mb-1">{t('common.verified')}</Badge><p>{f.text}</p><p className="text-[11.5px] text-muted">{t('common.source')} : {f.url ? <a href={f.url} target="_blank" rel="noreferrer" className="link">{f.source}</a> : f.source}</p></li>
                  ))}</ul>
                )}
                <p className="eyebrow mt-4">{t('interview.news')}</p>
                <p className="mt-1 text-[13px] text-muted">{t('interview.noNews')}</p>
              </section>
              <section className="card p-5" aria-labelledby="role-h">
                <h2 id="role-h" className="font-display text-lg font-extrabold">{t('interview.role')}</h2>
                <p className="mt-1 text-[13px] text-muted">{p.role.location}{p.role.contract ? ` · ${CONTRACT_LABEL[p.role.contract]?.[locale] || p.role.contract}` : ''}</p>
                {p.role.missions.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-4 text-[13.5px] leading-snug">{p.role.missions.slice(0, 5).map((m, i) => <li key={i}>{m}</li>)}</ul>}
                {p.role.skills.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{p.role.skills.map((s) => <Badge key={s}>{s}</Badge>)}</div>}
              </section>
              <section className="card p-5" aria-labelledby="sent-h">
                <h2 id="sent-h" className="font-display text-lg font-extrabold">{t('interview.sent')}</h2>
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
    </Page>
  );
}

function QuestionItem({ q, onPractice }: { q: Q; onPractice: (q: string) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <li className="card overflow-hidden">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start gap-3 p-4 text-left">
        <Badge tone={q.kind === 'behavioral' ? 'iris' : q.kind === 'technical' ? 'neutral' : 'lime'} className="mt-0.5">{t(`interview.k_${q.kind}`)}</Badge>
        <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{q.question}</span>
        <Icon name="chevronDown" size={18} className={clsx('mt-0.5 shrink-0 text-muted transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="border-t border-line/70 p-4">
          <p className="text-[13px] text-muted">{q.tip}</p>
          {q.kind !== 'motivation' && (q.star ? (
            <div className="mt-3 rounded-xl bg-raised/60 p-4">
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
    <section className="rounded-xl3 bg-ink p-5 text-bg" aria-labelledby="sch-h">
      <h2 id="sch-h" className="eyebrow !text-bg/60">{t('interview.schedule')}</h2>
      <p className="mt-1 font-display text-2xl font-extrabold leading-tight first-letter:uppercase">{d ? d.toLocaleString(locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : t('interview.noDate')}</p>
      <div className="mt-4 space-y-3 [&_.field]:border-bg/20 [&_.field]:bg-bg/10 [&_.field]:text-bg [&_.label]:text-bg/80">
        <Input type="datetime-local" label={t('interview.when')} value={when} onChange={(e) => setWhen(e.target.value)} />
        <Input label={t('interview.kind')} placeholder={t('interview.kindPlaceholder')} value={kind} onChange={(e) => setKind(e.target.value)} />
        <Input label={t('interview.where')} value={where} onChange={(e) => setWhere(e.target.value)} />
        <Textarea label={t('interview.notes')} value={notes} onChange={(e) => setNotes(e.target.value)} className="[&_textarea]:min-h-[80px]" />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="lime" size="sm" onClick={save} loading={busy}>{t('interview.saveSchedule')}</Button>
        {data.scheduledAt && <a href={`/api/interviews/${data.id}/ics`}><Button size="sm" variant="ghost" className="!text-bg hover:!bg-bg/10" icon={<Icon name="calendar" size={14} />}>{t('interview.ics')}</Button></a>}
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
    <section className="card p-5 md:p-6" aria-labelledby="pr-h">
      <h2 id="pr-h" className="font-display text-[20px] font-extrabold">{t('interview.practice')}</h2>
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
            <li key={i} className="flex items-center gap-3 rounded-xl bg-raised/60 p-3 text-[13px]"><span className="font-display text-lg font-extrabold tabular">{h.score}</span><span className="min-w-0 flex-1 truncate">{h.question}</span><span className="text-muted">{fmtDate(h.at, locale)}</span></li>
          ))}</ul>
        </details>
      )}
    </section>
  );
}

function Feedback({ p }: { p: Practice }) {
  const { t } = useI18n();
  return (
    <div className="mt-5 rounded-2xl bg-raised/60 p-4" aria-live="polite">
      <div className="flex items-center gap-3">
        <p className="eyebrow">{t('interview.feedback')}</p>
        <EngineTag engine={p.engine} />
        <span className="ml-auto font-display text-xl font-extrabold tabular">{p.score}/100</span>
      </div>
      <ProgressBar value={p.score} className="mt-2" tone={p.score >= 80 ? 'forest' : 'iris'} label={t('interview.feedback')} />
      <ul className="mt-3 space-y-2">
        {p.checks.map((c) => (
          <li key={c.key} className="flex gap-2.5 text-[13.5px]">
            <span className={clsx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full', c.ok ? 'bg-forest/15 text-forest' : 'bg-coral/25 text-coral-ink')}><Icon name={c.ok ? 'check' : 'info'} size={12} strokeWidth={2.4} /></span>
            <span><span className="font-semibold">{c.label}</span> — <span className="text-muted">{c.tip}</span></span>
          </li>
        ))}
      </ul>
      {p.coach && <p className="mt-3 whitespace-pre-line border-t border-line/70 pt-3 text-[13.5px] leading-relaxed">{p.coach}</p>}
    </div>
  );
}
