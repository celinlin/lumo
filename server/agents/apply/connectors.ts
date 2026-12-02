import type { Job } from '../../../shared/types';
import { env } from '../../env';

/**
 * Apply channels — what the agent can honestly do for a destination:
 *  - sandbox  : demo offers → the local test ATS (real browser automation, real submission, but to a test system)
 *  - auto     : a connector that can really submit on the employer's ATS (enabled by configuration)
 *  - assisted : no compliant automated path → dossier is prepared, user submits via the official link,
 *               and the status is "declared by you", never "confirmed".
 */
export interface Channel {
  channel: 'auto' | 'assisted' | 'sandbox';
  connector: string;
  label: { fr: string; en: string };
  reason: string;
}

export function channelFor(job: Pick<Job, 'atsType' | 'isDemo' | 'applyUrl'>): Channel {
  if (job.isDemo || job.atsType === 'sandbox')
    return { channel: 'sandbox', connector: 'sandbox-ats', label: { fr: 'ATS de test (démo)', en: 'Test ATS (demo)' }, reason: 'Offre de démonstration : envoi réel vers l\'ATS de test intégré.' };
  if (job.atsType === 'greenhouse') {
    if (env.apply.liveSubmissions)
      return { channel: 'auto', connector: 'greenhouse-hosted-form', label: { fr: 'Envoi automatique · Greenhouse', en: 'Automatic · Greenhouse' }, reason: '' };
    return { channel: 'assisted', connector: 'greenhouse-hosted-form', label: { fr: 'Envoi assisté · Greenhouse', en: 'Assisted · Greenhouse' }, reason: 'Le connecteur Greenhouse est prêt mais l\'envoi réel est désactivé sur ce serveur (APPLY_LIVE_SUBMISSIONS=false).' };
  }
  const label: Record<string, string> = { lever: 'Lever', ashby: 'Ashby', workday: 'Workday', smartrecruiters: 'SmartRecruiters', teamtailor: 'Teamtailor', successfactors: 'SAP SuccessFactors' };
  const name = label[job.atsType] || (job.applyUrl ? new URL(job.applyUrl).hostname.replace(/^www\./, '') : 'site');
  return {
    channel: 'assisted', connector: 'assisted',
    label: { fr: `Envoi assisté · ${name}`, en: `Assisted · ${name}` },
    reason: `Aucun connecteur d'envoi automatique conforme n'est encore disponible pour ${name}. Ton dossier est prêt : ouvre le lien officiel, joins les documents, puis indique-le ici.`,
  };
}
