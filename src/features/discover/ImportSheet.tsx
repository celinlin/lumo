import { useState } from 'react';
import type { Card as DiscoverCard } from './types';
import { useT } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { Button, Input, Sheet, Textarea } from '@/components/ui';
import { Icon } from '@/components/Icon';

export function ImportSheet({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported: (card: DiscoverCard, merged: boolean, applicationId?: string | null) => void }) {
  const t = useT();
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [company, setCompany] = useState('');
  const [title, setTitle] = useState('');
  const [showText, setShowText] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const reset = () => { setUrl(''); setText(''); setCompany(''); setTitle(''); setShowText(false); setErr(null); };

  const submit = async () => {
    setErr(null);
    setBusy(true);
    try {
      const body = text.trim() ? { text, url: url.trim() || undefined, company: company.trim() || undefined, title: title.trim() || undefined } : { url: url.trim() };
      const r = await api.post<{ card: DiscoverCard; merged: boolean; application: { id: string } | null }>('/api/jobs/import', body);
      onImported(r.card, r.merged, r.application?.id);
      reset();
      onClose();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'fetch_failed';
      const key = ['invalid_url', 'no_structured_data', 'fetch_failed', 'text_too_short'].includes(code) ? code : 'fetch_failed';
      setErr(t(`discover.err_${key}`));
      if (key === 'no_structured_data' || key === 'fetch_failed') setShowText(true);
    } finally {
      setBusy(false);
    }
  };

  const canSubmit = !!(url.trim() || text.trim().length > 40);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('discover.importTitle')}
      footer={<Button full loading={busy} disabled={!canSubmit} onClick={submit} icon={<Icon name="plus" size={18} />}>{t('discover.importGo')}</Button>}
    >
      <form className="space-y-5 pt-1" onSubmit={(e) => { e.preventDefault(); if (canSubmit) submit(); }}>
        <p className="text-[15px] leading-relaxed text-muted">{t('discover.importIntro')}</p>
        <Input label={t('discover.importUrl')} type="url" inputMode="url" placeholder={t('discover.importUrlPh')} value={url} onChange={(e) => setUrl(e.target.value)} autoComplete="off" />
        {err && <p role="alert" className="border-l-[3px] border-cherry py-1 pl-3 text-[14px] text-danger">{err}</p>}
        {!showText ? (
          <button type="button" className="text-[14px] font-semibold text-accent-ink" onClick={() => setShowText(true)}>{t('discover.importOrText')}</button>
        ) : (
          <div className="space-y-4">
            <Textarea label={t('discover.importText')} placeholder={t('discover.importTextPh')} value={text} onChange={(e) => setText(e.target.value)} rows={8} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label={`${t('discover.importJobTitle')} · ${t('common.optional')}`} value={title} onChange={(e) => setTitle(e.target.value)} />
              <Input label={`${t('discover.importCompany')} · ${t('common.optional')}`} value={company} onChange={(e) => setCompany(e.target.value)} />
            </div>
          </div>
        )}
        <p className="text-[12.5px] text-muted">{t('discover.importNote')}</p>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
