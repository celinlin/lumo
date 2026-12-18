import { useRef, useState } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { Button } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { DraftReview, Reading, type CvDraft } from '@/features/passport/Import';
import { LinkedInIcon } from './Gate';

const ACCEPT = '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** Same limit as the server (server/routes/profile.ts), checked here first so a heavy file fails at once. */
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Right after signup: the CV, optional but encouraged. Two ways in, both through the same parser (POST /api/import/cv):
 * a CV file, or the LinkedIn profile saved as a PDF (« Plus » > « Enregistrer au format PDF »). The person reviews the
 * draft (DraftReview, as in onboarding) before anything is saved to the profile.
 */
export function CvStep({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const cvInput = useRef<HTMLInputElement>(null);
  const liInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<CvDraft | null>(null);
  const [drag, setDrag] = useState(false);

  const upload = async (f: File) => {
    setError(null);
    if (!/\.(pdf|docx)$/i.test(f.name)) return setError(t('visitor.cvType'));
    if (f.size > MAX_BYTES) return setError(t('visitor.cvTooLarge'));
    setBusy(true);
    const started = Date.now();
    try {
      const fd = new FormData();
      fd.append('file', f);
      const r = await api.upload<{ draft: CvDraft }>('/api/import/cv', fd);
      await new Promise((res) => setTimeout(res, Math.max(0, 1200 - (Date.now() - started))));
      setDraft(r.draft);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      setError(t(code === 'too_large' ? 'visitor.cvTooLarge' : code === 'unsupported_file' ? 'visitor.cvType' : 'visitor.cvError'));
    } finally {
      setBusy(false);
    }
  };
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) upload(f);
    e.target.value = '';
  };

  if (busy) return <Reading />;
  if (draft) return <DraftReview draft={draft} passport={null} onCancel={() => setDraft(null)} onSaved={() => onDone()} />;

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f) upload(f); }}
          className={clsx('flex flex-col rounded-[12px] p-5 transition-colors', drag ? 'bg-ink text-bg' : 'bg-raised text-ink')}
        >
          <Icon name="file" size={22} />
          <p className="mt-3 text-[18px] font-semibold leading-tight">{t('visitor.cvUpload')}</p>
          <p className="mt-1 text-[14px] opacity-80">{t('visitor.cvUploadD')}</p>
          <Button className="mt-5 self-start" variant="ink" icon={<Icon name="upload" size={17} />} onClick={() => cvInput.current?.click()}>{t('visitor.cvChoose')}</Button>
          <input ref={cvInput} type="file" accept={ACCEPT} className="sr-only" aria-label={t('visitor.cvChoose')} onChange={pick} />
        </div>
        <div className="flex flex-col rounded-[12px] border border-line bg-surface p-5">
          {LinkedInIcon}
          <p className="mt-3 text-[18px] font-semibold leading-tight">{t('visitor.liTitle')}</p>
          <p className="mt-1 text-[14px] text-muted">{t('visitor.liD')}</p>
          <Button className="mt-5 self-start" variant="secondary" icon={<Icon name="upload" size={17} />} onClick={() => liInput.current?.click()}>{t('visitor.liChoose')}</Button>
          <input ref={liInput} type="file" accept=".pdf,application/pdf" className="sr-only" aria-label={t('visitor.liChoose')} onChange={pick} />
        </div>
      </div>
      <div className="mt-4 rounded-[12px] border border-line p-4">
        <p className="text-[14px] font-semibold">{t('visitor.liHowTitle')}</p>
        <ol className="mt-2 space-y-1.5 text-[14px] leading-snug text-ink/85">
          {[1, 2, 3].map((n) => (
            <li key={n} className="flex gap-2.5"><span className="w-4 shrink-0 text-accent-ink tabular">{n}.</span>{t(`visitor.liHow${n}`)}</li>
          ))}
        </ol>
      </div>
      {error && <p role="alert" className="mt-4 border-l-2 border-danger py-2 pl-4 text-[14px] font-medium text-danger">{error}</p>}
      <div className="mt-8">
        <Button variant="secondary" full size="lg" onClick={onDone}>{t('visitor.cvLater')}</Button>
      </div>
    </div>
  );
}
