import { useState, type ReactNode } from 'react';
import clsx from 'clsx';
import type { CvContent } from '@shared/cv';
import { Button } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useT } from '@/i18n';

/**
 * Before / after of a tailored CV, line by line. Changed bullets are highlighted word by word (what was removed is
 * struck through, what was added is marked), moved ones are labelled, untouched ones stay quiet.
 * `compact` shows only what changed (validation list); `onSave` makes every line directly editable (dossier page).
 */
type Tok = { t: string; k: 'same' | 'add' | 'del' };

function tokens(s: string) {
  return s.split(/(\s+)/).filter((x) => x.length);
}
/** Word-level diff (LCS). Bullets are short, so the quadratic table is fine. */
export function wordDiff(a: string, b: string): Tok[] {
  const A = tokens(a);
  const B = tokens(b);
  const n = A.length;
  const m = B.length;
  const L: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: Tok[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ t: A[i], k: 'same' }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) out.push({ t: A[i++], k: 'del' });
    else out.push({ t: B[j++], k: 'add' });
  }
  while (i < n) out.push({ t: A[i++], k: 'del' });
  while (j < m) out.push({ t: B[j++], k: 'add' });
  return out;
}
const sim = (a: string, b: string) => {
  const A = new Set(a.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
  const B = b.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  return B.filter((w) => A.has(w)).length / Math.max(1, Math.max(A.size, B.length));
};

type LineState = 'same' | 'moved' | 'changed' | 'added';
interface Line { key: string; state: LineState; before: string | null; after: string }

function bulletLines(before: string[], after: string[]): Line[] {
  return after.map((b, i) => {
    const at = before.indexOf(b);
    if (at >= 0) return { key: `b${i}`, state: at === i ? 'same' : 'moved', before: b, after: b };
    let best: string | null = null;
    let score = 0;
    for (const x of before) {
      const s = sim(x, b);
      if (s > score && !after.includes(x)) { score = s; best = x; }
    }
    return { key: `b${i}`, state: best && score >= 0.3 ? 'changed' : 'added', before: best && score >= 0.3 ? best : null, after: b };
  });
}

function Diff({ before, after }: { before: string; after: string }) {
  return (
    <>
      {wordDiff(before, after).map((x, i) =>
        x.k === 'same' ? <span key={i}>{x.t}</span> : x.k === 'add' ? <mark key={i} className="rounded-[3px] bg-accent-tint px-0.5 text-ink">{x.t}</mark> : <del key={i} className="text-muted decoration-clay-ink/60">{x.t}</del>,
      )}
    </>
  );
}

function EditableLine({ value, onSave, children, label }: { value: string; onSave?: (v: string) => void; children: ReactNode; label: string }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(value);
  if (!onSave) return <>{children}</>;
  if (editing)
    return (
      <span className="block">
        <textarea aria-label={label} autoFocus rows={Math.min(5, Math.ceil(value.length / 70) + 1)} className="field w-full resize-y text-[14px]" value={v} onChange={(e) => setV(e.target.value)} />
        <span className="mt-1.5 flex gap-2">
          <Button size="sm" variant="ink" disabled={!v.trim() || v === value} onClick={() => { setEditing(false); onSave(v.trim()); }}>{t('common.save')}</Button>
          <Button size="sm" variant="ghost" onClick={() => { setV(value); setEditing(false); }}>{t('common.cancel')}</Button>
        </span>
      </span>
    );
  return (
    <button type="button" onClick={() => { setV(value); setEditing(true); }} className="group/edit -mx-1 block w-full rounded-md px-1 text-left hover:bg-ink/[0.04]" aria-label={`${t('apply.diffEdit')} : ${value.slice(0, 60)}`}>
      {children}
      <Icon name="edit" size={13} className="ml-1.5 inline-block text-muted opacity-0 transition-opacity group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100" />
    </button>
  );
}

const MARK: Record<LineState, string> = { same: 'bg-transparent', moved: 'bg-sky', changed: 'bg-accent', added: 'bg-butter' };

export function CvDiff({ before, after, compact, onSave, className }: { before: CvContent; after: CvContent; compact?: boolean; onSave?: (next: CvContent) => void; className?: string }) {
  const t = useT();
  const clone = (): CvContent => JSON.parse(JSON.stringify(after));
  const rows: ReactNode[] = [];

  const field = (key: string, label: string, b: string, a: string, save?: (v: string) => void) => {
    const changed = b !== a;
    if (compact && !changed) return;
    rows.push(
      <li key={key} className="py-2.5">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.1em] text-muted">{label}{changed && <span className="ml-2 normal-case tracking-normal text-accent-ink">{t('apply.diffChanged')}</span>}</p>
        <div className="mt-1 text-[13.5px] leading-relaxed">
          <EditableLine value={a} onSave={save} label={label}>{changed ? <Diff before={b} after={a} /> : a || <span className="text-muted">—</span>}</EditableLine>
        </div>
      </li>,
    );
  };

  field('headline', t('apply.diffHeadline'), before.header.headline, after.header.headline, onSave && ((v) => { const n = clone(); n.header.headline = v; onSave(n); }));
  field('summary', t('apply.diffSummary'), before.summary, after.summary, onSave && ((v) => { const n = clone(); n.summary = v; onSave(n); }));

  // Experiences in the tailored order; hidden ones are named, not shown.
  const firstBefore = before.experiences.find((e) => !e.hidden)?.id;
  const firstAfter = after.experiences.find((e) => !e.hidden)?.id;
  after.experiences.forEach((e, ei) => {
    const b = before.experiences.find((x) => x.id === e.id);
    if (e.hidden) {
      if (!b?.hidden) rows.push(<li key={`h${e.id}`} className="py-2.5 text-[13px] text-muted"><span className="mr-2 inline-block h-2 w-2 rounded-full bg-clay" aria-hidden />{t('apply.diffHidden', { what: `${e.title} · ${e.company}` })}</li>);
      return;
    }
    const lines = bulletLines(b?.bullets || [], e.bullets);
    const movedUp = e.id === firstAfter && firstAfter !== firstBefore;
    const shown = compact ? lines.filter((l) => l.state === 'changed' || l.state === 'added') : lines;
    if (compact && !shown.length && !movedUp) return;
    rows.push(
      <li key={e.id} className="py-2.5">
        <p className="text-[13px] font-semibold">{e.title} <span className="font-normal text-muted">· {e.company}</span>{movedUp && <span className="ml-2 text-[12px] font-semibold text-accent-ink">{t('apply.diffMovedTop')}</span>}</p>
        {shown.length > 0 && (
          <ul className="mt-1 space-y-1">
            {shown.map((l) => {
              const idx = Number(l.key.slice(1));
              return (
                <li key={l.key} className={clsx('flex gap-2 text-[13.5px] leading-relaxed', l.state === 'same' && 'text-ink/70')}>
                  <span className={clsx('mt-[7px] h-2 w-2 shrink-0 rounded-full', MARK[l.state], l.state === 'same' && 'ring-1 ring-ink/20')} aria-hidden />
                  <span className="sr-only">{t(`apply.diffState_${l.state}`)}</span>
                  <span className="min-w-0 flex-1">
                    <EditableLine value={l.after} label={t('apply.diffBullet')} onSave={onSave && ((v) => { const n = clone(); n.experiences[ei].bullets[idx] = v; onSave(n); })}>
                      {l.state === 'changed' && l.before ? <Diff before={l.before} after={l.after} /> : l.after}
                      {l.state === 'moved' && <span className="ml-1.5 text-[11.5px] font-semibold text-muted">{t('apply.diffMoved')}</span>}
                    </EditableLine>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </li>,
    );
  });

  if (before.skills.join('|') !== after.skills.join('|')) {
    const front = after.skills.slice(0, Math.max(1, after.skills.findIndex((s, i) => s !== before.skills[i]) + 3)).slice(0, 5);
    rows.push(<li key="skills" className="py-2.5 text-[13.5px]"><p className="text-[11.5px] font-semibold uppercase tracking-[0.1em] text-muted">{t('apply.diffSkills')}</p><p className="mt-1">{t('apply.diffSkillsFront', { list: front.join(', ') })}</p></li>);
  }

  if (!rows.length) return <p className={clsx('py-3 text-[13.5px] text-muted', className)}>{t('apply.noChanges')}</p>;
  return (
    <div className={className}>
      <ul className="divide-y divide-line/60">{rows}</ul>
      {!compact && (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" />{t('apply.diffState_changed')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky" />{t('apply.diffState_moved')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-butter" />{t('apply.diffState_added')}</span>
          {onSave && <span>{t('apply.diffEditHint')}</span>}
        </p>
      )}
    </div>
  );
}
