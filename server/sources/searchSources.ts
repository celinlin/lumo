import type { RawPosting, SourceConnector } from './types';
import { contractOf, remoteOf } from '../engines/ontology';
import { stripHtml, decodeEntities } from '../security/untrusted';

/**
 * Search-based official APIs (one query per user's criteria, not a full employer listing).
 *  - La bonne alternance (French State platform for apprenticeships): GET /job/v1/search — offers from LBA,
 *    France Travail and partners. Key: free account on api.apprentissage.beta.gouv.fr (LBA_API_KEY).
 *  - Adzuna (job aggregator with an official API): GET /v1/api/jobs/fr/search. Keys: developer.adzuna.com
 *    (ADZUNA_APP_ID / ADZUNA_APP_KEY). Adzuna returns snippets and its own redirect links, so its offers are
 *    marked non-official: dedup keeps the employer's own source as the apply target when both exist.
 */
const UA = 'LumoJobAgent/1.0 (+job-search assistant)';
const LBA_BASE = process.env.LBA_BASE_URL || 'https://api.apprentissage.beta.gouv.fr/api';

/** ROME codes (France Travail job taxonomy) for common target roles. Extend as needed. */
const ROME_HINTS: [RegExp, string[]][] = [
  [/chef de projet|project manager|pmo|chargée? de projet/i, ['M1402', 'M1806', 'E1101']],
  [/product (manager|owner)|chef de produit/i, ['M1806', 'M1705', 'M1402']],
  [/data|analyst|analyste|bi\b/i, ['M1403', 'M1805']],
  [/d[ée]velopp|developer|software|ing[ée]nieur logiciel|full ?stack|backend|frontend/i, ['M1805', 'M1802']],
  [/marketing|growth|crm|brand|seo/i, ['M1705', 'E1103']],
  [/communication|content|social media|community/i, ['E1103', 'E1101']],
  [/sales|commercial|business develop|account (executive|manager)|vente/i, ['D1406', 'D1407', 'M1707']],
  [/rh|ressources humaines|hr|recrut|talent/i, ['M1503', 'M1502']],
  [/finance|contr[ôo]le de gestion|comptab|audit|account(ant|ing)/i, ['M1203', 'M1204', 'M1202']],
  [/design|ux|ui|graphi/i, ['E1205', 'E1104']],
  [/achat|supply|logisti|procurement/i, ['N1301', 'M1101']],
  [/juri|legal|droit/i, ['K1903', 'M1501']],
  [/assistant|office|administrati/i, ['M1607', 'M1602']],
  [/consult/i, ['M1402']],
];
export function romesFor(roles: string[]): string[] {
  const out = new Set<string>();
  for (const r of roles) for (const [re, codes] of ROME_HINTS) if (re.test(r)) codes.forEach((c) => out.add(c));
  return [...out].slice(0, 6);
}

/** Centre of main French cities (for LBA's geographic search). */
const CITIES: Record<string, [number, number]> = {
  paris: [48.8566, 2.3522], lyon: [45.764, 4.8357], marseille: [43.2965, 5.3698], lille: [50.6292, 3.0573], bordeaux: [44.8378, -0.5792],
  nantes: [47.2184, -1.5536], toulouse: [43.6047, 1.4442], rennes: [48.1173, -1.6778], strasbourg: [48.5734, 7.7521], montpellier: [43.6108, 3.8767],
  nice: [43.7102, 7.262], grenoble: [45.1885, 5.7245], rouen: [49.4432, 1.0999], toulon: [43.1242, 5.928], dijon: [47.322, 5.0415],
};
export function geoFor(locations: string[]): { lat: number; lon: number; label: string } | null {
  for (const l of locations) {
    const k = l.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
    if (CITIES[k]) return { lat: CITIES[k][0], lon: CITIES[k][1], label: l };
  }
  return null;
}

export const lba: SourceConnector & { search: NonNullable<SourceConnector['search']> } = {
  id: 'lba', label: 'La bonne alternance', kind: 'official_api',
  get status() { return process.env.LBA_API_KEY ? 'active' : 'needs_credentials'; },
  get enabled() { return !!process.env.LBA_API_KEY; },
  requires: 'Clé API gratuite sur api.apprentissage.beta.gouv.fr (LBA_API_KEY). Lecture : aucune habilitation. Envoi de candidatures : habilitation « applications:write » (automatique avec une clé bac à sable).',
  async search(q: { keywords?: string; location?: string; contracts?: string[]; roles?: string[]; locations?: string[] }) {
    const romes = romesFor(q.roles?.length ? q.roles : [q.keywords || '']);
    if (!romes.length) return [];
    const params = new URLSearchParams({ romes: romes.join(',') });
    const geo = geoFor(q.locations || (q.location ? [q.location] : []));
    if (geo) { params.set('latitude', String(geo.lat)); params.set('longitude', String(geo.lon)); params.set('radius', '30'); }
    const r = await fetch(`${LBA_BASE}/job/v1/search?${params}`, { headers: { authorization: `Bearer ${process.env.LBA_API_KEY}`, accept: 'application/json', 'user-agent': UA }, signal: AbortSignal.timeout(25000) });
    if (r.status === 401 || r.status === 403) throw new Error(`lba_auth_${r.status}`);
    if (!r.ok) throw new Error(`lba_${r.status}`);
    const data: any = await r.json();
    return (data.jobs || []).map((j: any): RawPosting | null => {
      const o = j.offer || {};
      const w = j.workplace || {};
      if (!o.title) return null;
      const id = j.identifier?.id || j.identifier?.partner_job_id;
      const parts = [o.description, w.description, o.desired_skills?.length ? `Compétences attendues :\n${o.desired_skills.map((s: string) => `• ${s}`).join('\n')}` : '', o.to_be_acquired_skills?.length ? `Ce que tu apprendras :\n${o.to_be_acquired_skills.map((s: string) => `• ${s}`).join('\n')}` : ''];
      const contractTypes: string[] = j.contract?.type || [];
      let domain: string | null = null;
      try { domain = w.website ? new URL(w.website).hostname.replace(/^www\./, '') : null; } catch {}
      return {
        source: 'lba', externalId: String(id), url: j.apply?.url || '', applyUrl: j.apply?.url || '', official: true,
        company: { name: w.brand || w.name || w.legal_name || 'Entreprise', domain, description: w.description || null },
        title: decodeEntities(o.title), location: w.location?.address || '', country: 'France',
        contract: contractTypes.includes('Professionnalisation') && !contractTypes.includes('Apprentissage') ? 'apprenticeship' : 'apprenticeship',
        remote: j.contract?.remote || remoteOf(String(o.description || '').slice(0, 2000)),
        salary: null, // LBA doesn't state salaries; never inferred
        descriptionText: stripHtml(parts.filter(Boolean).join('\n\n')),
        publishedAt: o.publication?.creation || o.creation || null,
        atsType: 'lba', atsRef: { lbaId: j.identifier?.id || null, partner: j.identifier?.partner_label || null, recipientId: j.apply?.recipient_id || null },
      };
    }).filter(Boolean) as RawPosting[];
  },
};

export const adzuna: SourceConnector & { search: NonNullable<SourceConnector['search']> } = {
  id: 'adzuna', label: 'Adzuna', kind: 'official_api',
  get status() { return process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY ? 'active' : 'needs_credentials'; },
  get enabled() { return !!(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY); },
  requires: 'Identifiants gratuits sur developer.adzuna.com (ADZUNA_APP_ID / ADZUNA_APP_KEY). Agrégateur : extraits seulement, l\'offre officielle de l\'employeur reste prioritaire.',
  async search(q: { keywords?: string; location?: string; contracts?: string[] }) {
    const params = new URLSearchParams({ app_id: process.env.ADZUNA_APP_ID!, app_key: process.env.ADZUNA_APP_KEY!, results_per_page: '50', 'content-type': 'application/json', max_days_old: '30' });
    if (q.keywords) params.set('what', q.keywords);
    if (q.location) params.set('where', q.location);
    if (q.contracts?.includes('permanent') && q.contracts.length === 1) params.set('permanent', '1');
    if (q.contracts?.includes('fixed_term') && q.contracts.length === 1) params.set('contract', '1');
    const r = await fetch(`https://api.adzuna.com/v1/api/jobs/fr/search/1?${params}`, { headers: { accept: 'application/json', 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
    if (r.status === 401 || r.status === 403) throw new Error(`adzuna_auth_${r.status}`);
    if (!r.ok) throw new Error(`adzuna_${r.status}`);
    const data: any = await r.json();
    return (data.results || []).map((j: any): RawPosting => {
      const text = stripHtml(decodeEntities(j.description || ''));
      return {
        source: 'adzuna', externalId: String(j.id), url: j.redirect_url, applyUrl: j.redirect_url, official: false,
        company: { name: j.company?.display_name || 'Entreprise non précisée' }, title: decodeEntities(j.title || '').replace(/<[^>]+>/g, ''),
        location: j.location?.display_name || '', country: 'France',
        contract: j.contract_type === 'permanent' ? 'permanent' : j.contract_type === 'contract' ? 'fixed_term' : contractOf(`${j.title} ${text}`),
        remote: remoteOf(text),
        // Adzuna estimates salaries when missing (salary_is_predicted = "1"): we only keep stated ones.
        salary: j.salary_is_predicted === '0' && (j.salary_min || j.salary_max) ? { min: j.salary_min ?? null, max: j.salary_max ?? null, currency: 'EUR', text: null } : null,
        descriptionText: text, publishedAt: j.created || null, atsType: 'unknown', atsRef: { adzunaId: j.id },
      };
    });
  },
};
