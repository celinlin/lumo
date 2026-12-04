/**
 * Work-eligibility screen: what a posting requires about the right to work (nationality, work permit, visa
 * sponsorship, security clearance), read against the candidate's own « autorisation de travail » answer.
 *
 * Inspired by the eligibility step of AutoInternshipClaude (MIT): a posting that excludes the candidate's status rules
 * them out, whatever their fit; a posting that only *may* involve a restriction rules no one out. Every verdict
 * quotes the posting's own sentence, so the user can check it. Nothing is guessed: without an answer in the profile,
 * the requirement is shown as « à vérifier », never as a blocker.
 */
export type EligibilityKind = 'citizenship' | 'work_permit' | 'no_sponsorship' | 'clearance';
export interface EligibilityRule { kind: EligibilityKind; quote: string; region?: Region }
export interface EligibilityVerdict extends EligibilityRule { verdict: 'ok' | 'excluded' | 'check' }
type Region = 'FR' | 'EU' | 'US' | 'UK' | 'CA';

const REGION_WORDS: [Region, RegExp][] = [
  ['FR', /\b(fran[cç]ais(e)?|france|french)\b/i],
  ['EU', /\b(ue|eu|union europ[ée]enne|european union|europ[ée]en(ne)?|european|eee|eea|schengen)\b/i],
  ['US', /\b(u\.?s\.?(a\.?)?|united states|american|am[ée]ricain(e)?)\b/i],
  ['UK', /\b(uk|united kingdom|british|royaume[- ]uni|britannique)\b/i],
  ['CA', /\b(canada|canadian|canadien(ne)?)\b/i],
];
const regionOf = (s: string): Region | undefined => REGION_WORDS.find(([, re]) => re.test(s))?.[0];

/** "may involve export-controlled information", "an offer may depend on…": a possibility, not a requirement. */
const MAY = /\b(may|might|could|pourrait|pourront|peut[- ]?[êe]tre|susceptible)\b/i;

const RULES: { kind: EligibilityKind; re: RegExp }[] = [
  { kind: 'clearance', re: /security clearance|clearance (is )?required|(active|current) (secret|top secret|ts\/sci) clearance|habilitation (secret|confidentiel|d[ée]fense)|habilitable|habilitation.{0,30}(requise|exig[ée]e|obligatoire|n[ée]cessaire)/i },
  { kind: 'citizenship', re: /(nationalit[ée] [a-zà-ÿ]+ (est |sera )?(exig[ée]e|requise|obligatoire|indispensable))|(must (be|hold) (a |an )?[a-z. ]{2,25} (citizen|national|citizenship))|((u\.?s\.?|french|eu|british|canadian) citizenship (is )?(required|mandatory))|(citizenship (is )?(required|mandatory))|(ressortissant(e)?s? (de l['’])?(ue|union europ[ée]enne|fran[cç]ais|de l['’]eee))|(u\.?s\.? persons? (only|status))|(itar)/i },
  { kind: 'no_sponsorship', re: /((not|unable to|cannot|can['’]t|won['’]t|will not|do not|does not|don['’]t) (be able to )?(provide |offer )?(visa |work permit )?sponsor)|(no (visa |immigration )?sponsorship)|(without (the need for )?(visa |current or future )?sponsorship)|(sponsorship (is )?not (available|provided|offered))|(sans (besoin de )?(parrainage|sponsoring|visa))|(pas de (parrainage|sponsoring|sponsorisation)( de visa)?)|(ne (pouvons|peut|pourrons) pas (sponsoriser|parrainer|accompagner (de|les) demandes? de visa))/i },
  { kind: 'work_permit', re: /((must|should) (be (legally )?(authori[sz]ed|eligible|entitled)|have the (legal )?right) to work in)|((legally )?authori[sz]ed to work (permanently )?in [a-z ]+ (is )?(required|without))|(right to work in [a-z ]+ (is )?required)|(autorisation de travail[^.]{0,40}(requise|exig[ée]e|valide|obligatoire))|(titre de s[ée]jour (valide|en cours)?[^.]{0,30}(requis|exig[ée]|obligatoire|autorisant))|((être|etre) autoris[ée]e? [àa] travailler (en|dans))/i },
];

/** The posting's work-eligibility requirements, with the sentence that states each one. */
export function eligibilityRules(text: string): EligibilityRule[] {
  const out: EligibilityRule[] = [];
  const seen = new Set<EligibilityKind>();
  for (const raw of (text || '').split(/(?<=[a-zà-ÿ0-9)][.!?])\s+(?=[A-ZÀ-Ý«"])|\n+|•/)) {
    const s = raw.replace(/\s+/g, ' ').trim();
    if (s.length < 12 || s.length > 600) continue;
    for (const r of RULES) {
      if (seen.has(r.kind) || !r.re.test(s)) continue;
      // "may require a clearance" / "may involve export-controlled information" rules no one out.
      if ((r.kind === 'citizenship' || r.kind === 'clearance') && MAY.test(s)) continue;
      seen.add(r.kind);
      out.push({ kind: r.kind, quote: s.length > 180 ? `${s.slice(0, 177)}…` : s, region: regionOf(s) });
    }
  }
  return out;
}

export interface WorkStatus { known: boolean; needsSponsorship: boolean; authorized: boolean; citizen: Region[] }

/** Reads the candidate's free-text answer (« Nationalité française », « Visa étudiant, besoin d'un parrainage »…). */
export function workStatus(answer: string): WorkStatus {
  const a = (answer || '').trim();
  if (!a) return { known: false, needsSponsorship: false, authorized: false, citizen: [] };
  const noNeed = /(sans|no|pas) (besoin d['’]e? ?)?(visa|sponsor|parrainage)|no sponsorship (needed|required)|ne n[ée]cessite pas|do not (need|require)/i.test(a);
  const needsSponsorship = !noNeed && /(visa|sponsor|parrainage|titre de s[ée]jour [àa] (obtenir|demander)|work permit needed|besoin d['’]un permis)/i.test(a);
  const citizen: Region[] = [];
  if (/(citoyen|citizen|nationalit[ée]|ressortissant|passeport|passport)/i.test(a)) {
    for (const [r, re] of REGION_WORDS) if (re.test(a)) citizen.push(r);
  }
  if (citizen.includes('FR') && !citizen.includes('EU')) citizen.push('EU');
  const authorized = !needsSponsorship && (citizen.length > 0 || noNeed || /(autoris[ée]|authori[sz]ed|droit de travailler|right to work|permis de travail|titre de s[ée]jour|carte de r[ée]sident|green card|permanent resident)/i.test(a));
  return { known: true, needsSponsorship, authorized, citizen };
}

export function screenEligibility(text: string, answer: string): EligibilityVerdict[] {
  const st = workStatus(answer);
  return eligibilityRules(text).map((r) => {
    let verdict: EligibilityVerdict['verdict'] = 'check';
    if (r.kind === 'clearance') verdict = 'check'; // only the employer can say whether someone is cleared
    else if (!st.known) verdict = 'check';
    else if (r.kind === 'citizenship') verdict = r.region && st.citizen.includes(r.region) ? 'ok' : st.citizen.length || st.needsSponsorship ? 'excluded' : 'check';
    else if (r.kind === 'no_sponsorship') verdict = st.needsSponsorship ? 'excluded' : st.authorized ? 'ok' : 'check';
    else if (r.kind === 'work_permit') verdict = st.needsSponsorship ? 'excluded' : st.authorized && (!r.region || !st.citizen.length || st.citizen.includes(r.region)) ? 'ok' : 'check';
    return { ...r, verdict };
  });
}
