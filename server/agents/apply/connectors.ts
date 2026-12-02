import type { Job } from '../../../shared/types';
import { env } from '../../env';
import { apiConnectorForJob } from './apiConnectors';

/**
 * Apply channels — what the agent can honestly do for a destination:
 *  - sandbox  : demo offers → the local test ATS (real browser automation, real submission, but to a test system)
 *  - auto     : a connector that can really submit on the employer's ATS:
 *               official application API with the employer's key (Greenhouse Job Board API, Lever Postings API),
 *               or the Greenhouse hosted form via browser automation when APPLY_LIVE_SUBMISSIONS=true
 *  - assisted : no compliant automated path → dossier is prepared, user submits via the official link,
 *               and the status is "declared by you", never "confirmed".
 */
export interface Channel {
  channel: 'auto' | 'assisted' | 'sandbox';
  connector: string;
  label: { fr: string; en: string };
  reason: string;
}

export function channelFor(job: Pick<Job, 'atsType' | 'isDemo' | 'applyUrl'> & { id?: string }): Channel {
  if (job.isDemo || job.atsType === 'sandbox')
    return { channel: 'sandbox', connector: 'sandbox-ats', label: { fr: 'ATS de test (démo)', en: 'Test ATS (demo)' }, reason: 'Offre de démonstration : envoi réel vers l\'ATS de test intégré.' };
  // Official application API, when the employer gave us its key for this board.
  const api = job.id ? apiConnectorForJob(job.id) : null;
  if (api) {
    const n = api.conn.short || (api.conn.ats === 'greenhouse' ? 'Greenhouse' : 'Lever');
    const test = api.conn.ats === 'lba' && process.env.LBA_SANDBOX === 'true' ? ' (test)' : '';
    return { channel: 'auto', connector: api.conn.id, label: { fr: `Envoi officiel · ${n}${test}`, en: `Official sending · ${n}${test}` }, reason: '' };
  }
  // Official hosted application forms filled by Lumo's browser (after the user's explicit authorization).
  const HOSTED: Record<string, string> = { greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby' };
  if (HOSTED[job.atsType]) {
    const n = HOSTED[job.atsType];
    if (env.apply.liveSubmissions)
      return { channel: 'auto', connector: `${job.atsType}-hosted-form`, label: { fr: `Envoi par Lumo · ${n}`, en: `Sent by Lumo · ${n}` }, reason: '' };
    return { channel: 'assisted', connector: `${job.atsType}-hosted-form`, label: { fr: `Envoi assisté · ${n}`, en: `Assisted · ${n}` }, reason: `L'envoi réel est désactivé sur ce serveur (APPLY_LIVE_SUBMISSIONS=false) : ton dossier est prêt, envoie-le depuis le lien officiel.` };
  }
  const label: Record<string, string> = { lba: 'La bonne alternance', lever: 'Lever', ashby: 'Ashby', workday: 'Workday', smartrecruiters: 'SmartRecruiters', teamtailor: 'Teamtailor', recruitee: 'Recruitee', personio: 'Personio', successfactors: 'SAP SuccessFactors' };
  let host = 'site';
  try { host = new URL(job.applyUrl).hostname.replace(/^www\./, ''); } catch {}
  const name = label[job.atsType] || host;
  return {
    channel: 'assisted', connector: 'assisted',
    label: { fr: `Envoi assisté · ${name}`, en: `Assisted · ${name}` },
    reason: `Aucun connecteur d'envoi automatique conforme n'est encore disponible pour ${name}. Ton dossier est prêt : ouvre le lien officiel, joins les documents, puis indique-le ici.`,
  };
}

/**
 * Destination in plain words for the validation screen: which ATS / site, and how the dossier gets there
 * (official API with the employer's key, the official hosted form filled by Lumo, the local test ATS, or by you).
 */
export interface DestinationInfo { ats: string; host: string; method: 'api' | 'form' | 'sandbox' | 'assisted' }
const ATS_NAMES: Record<string, string> = {
  greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby', lba: 'La bonne alternance', workday: 'Workday', smartrecruiters: 'SmartRecruiters',
  teamtailor: 'Teamtailor', recruitee: 'Recruitee', personio: 'Personio', successfactors: 'SAP SuccessFactors', sandbox: 'ATS de test',
};
export function destinationOf(job: Pick<Job, 'atsType' | 'isDemo' | 'applyUrl'> & { id?: string }): DestinationInfo {
  const ch = channelFor(job);
  let host = 'local';
  try { host = job.applyUrl.startsWith('/') ? 'local' : new URL(job.applyUrl).hostname.replace(/^www\./, ''); } catch {}
  const ats = ATS_NAMES[job.isDemo ? 'sandbox' : job.atsType] || host;
  const method = ch.channel === 'sandbox' ? 'sandbox' : ch.channel === 'assisted' ? 'assisted' : /-api$/.test(ch.connector) ? 'api' : 'form';
  return { ats, host, method };
}
