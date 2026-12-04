/**
 * Checkboxes on application forms are not all the same thing. Ticking one can accept a legal agreement, state a
 * fact about the candidate, pay a fee or subscribe to marketing. Lumo used to tick every required box; it now reads
 * each label and decides (FR + EN). Pure module: no Node imports, so the UI can reuse it to flag legal agreements.
 *
 *  - agreement : accept / acknowledge / consent / certify / authorize / e-signature. Ticked when required (the user
 *                gave it by authorizing the send) and recorded. `legal` marks arbitration, class-action waivers,
 *                background / credit / drug checks, non-compete and non-solicitation: shown first, flagged.
 *  - fact      : a statement about the candidate ("I am 18 or older", "authorized to work without sponsorship").
 *                It is an answer, not a consent: ticked only when the profile (or a validated answer) says it is true.
 *  - paid      : an application fee or paid assessment. Never ticked; the send pauses.
 *  - optin     : marketing emails, talent community, texts about other jobs. Left as they are.
 *  - other     : anything else (a choice in a multi-select question). Never ticked from a guess.
 */
export type BoxKind = 'agreement' | 'fact' | 'paid' | 'optin' | 'other';
export interface BoxClass { kind: BoxKind; legal: boolean }

const n = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();

const PAID = /application fee|processing fee|fee of|pay (a|the) fee|payment|\bpaid assessment|frais (de dossier|de candidature|d'inscription)|paiement|payer|\b\d+\s?(€|eur|euros|\$|usd)\b|[€$]\s?\d+/;
const OPTIN = /marketing|newsletter|promotional|talent (community|network|pool)|join our (community|network)|future (opportunities|openings|roles|jobs)|other (jobs|roles|opportunities|positions)|similar (jobs|roles|positions)|job alerts?|text messages? about|sms (about|alerts?)|keep (me|my (data|information|profile)) (informed|on file) for|offres similaires|autres (offres|postes|opportunites)|futures? (offres|opportunites)|communaute|vivier|lettre d'information|alertes? (emploi|offres)|(recevoir|m'envoyer) des (offres|actualites|informations commerciales)/;
const FACT = /\bi am (legally |currently )?(authori[sz]ed|eligible|permitted|able) to work|\bi (do not|don't|will not|won't) (now or in the future )?(require|need) (visa )?sponsorship|\bi am (at least )?(18|eighteen|over 18|of legal age)|18 (years|yrs)( of age| old)?( or older)?|\bor older\b|driver'?s licen[cs]e|driving licen[cs]e|\bi (will|expect to) graduate|\bi am (currently )?(enrolled|a (citizen|resident|student))|\bi (hold|have) (a |an )?(valid )?(work permit|visa|degree|licen[cs]e|security clearance)|\bi can (start|relocate|commute)|je suis (legalement )?(autorise|eligible|habilite)e? a travailler|je n'ai pas besoin (de|d'un) (parrainage|sponsor|visa)|j'ai (au moins |plus de )?18 ans|je suis majeure?|permis (de conduire|b)\b|je (serai|suis) diplome|je suis (de nationalite|citoyen|titulaire|inscrite? )/;
const AGREEMENT = /\b(agree|accept|acknowledge|consent|certify|attest|authori[sz]e|confirm|understand|declare)\b|terms (and|&) conditions|privacy (policy|notice)|e-?signature|electronic signature|checking this box|by (submitting|checking|clicking|ticking)|j'accepte|accepte|je (certifie|reconnais|confirme|comprends|consens|declare|atteste|autorise)|consentement|politique de (confidentialite|protection)|conditions generales|signature electronique|en cochant/;
const LEGAL = /arbitrat|class[- ]action|jury (trial )?waiver|background (check|screen|investigation)|criminal (record|history|background)|credit (check|report|history)|consumer report|drug (test|screen)|substance (test|screen)|non[- ]?compet|non[- ]?solicit|restrictive covenant|non[- ]?disclosure|arbitrage|recours collectif|verification des antecedents|enquete (de moralite|d'antecedents)|casier judiciaire|depistage|test de drogue|non[- ]?concurrence|non[- ]?sollicitation|clause de confidentialite/;

export function classifyCheckbox(label: string): BoxClass {
  const l = n(label);
  const legal = LEGAL.test(l);
  if (PAID.test(l)) return { kind: 'paid', legal };
  // "I certify that the information I entered is accurate" is an agreement, even though it starts like a fact.
  const accuracy = /(information|informations|renseignements|answers|reponses).{0,60}(accurate|true|complete|correct|exact|exacts|exactes|sinceres|veridiques)/.test(l);
  if (!accuracy && FACT.test(l)) return { kind: 'fact', legal };
  if (OPTIN.test(l) && !legal) return { kind: 'optin', legal: false };
  if (AGREEMENT.test(l) || legal || accuracy) return { kind: 'agreement', legal };
  return { kind: 'other', legal: false };
}

/** What the profile says, for the few facts a box can state. */
export interface CandidateFacts { workAuthorization?: string; corpus?: string }

const OTHER_COUNTRY = /\b(uk|united kingdom|england|britain|u\.?s\.?a?|united states|america|canada|australia|ireland|germany|netherlands|spain|italy|switzerland|singapore|india|japan|royaume-uni|etats-unis|allemagne|pays-bas|espagne|italie|suisse)\b/;

/**
 * true = the profile shows the statement is true · false = it shows it is false · null = unknown (ask, never guess).
 * Only statements we can check are answered; everything else is null.
 */
export function factSupported(label: string, f: CandidateFacts): boolean | null {
  const l = n(label);
  // "sans besoin de visa" / "no sponsorship needed" are the opposite of needing one: fold them into a marker first.
  const auth = n(f.workAuthorization || '').replace(/\b(sans|pas|aucun|no|not|without|don't|do not)\b[^,.;]{0,30}?(visa|sponsor\w*|parrainage)( (needed|required|requis))?/g, ' sans visa ');
  const corpus = n(f.corpus || '');
  if (/authori[sz]ed|eligible|permitted|able to work|autorise|habilite|sponsor|parrainage|visa|work permit/.test(l)) {
    if (!auth) return null;
    // Authorization is country-specific: a French/EU answer says nothing about the UK or the US.
    if (OTHER_COUNTRY.test(l) && !/\b(france|eu|europe|union europeenne)\b/.test(l)) return null;
    const needsVisa = /(besoin|need|require|requiert|necessite).{0,30}(visa|sponsor|parrainage|titre de sejour|permis)|sponsorship (required|needed)|non autorise|not authori[sz]ed/.test(auth.replace(/sans visa/g, ''));
    const ok = !needsVisa && /(citoyen|citizen|nationalite|ressortissant|eu|ue|europe|autorise|authori[sz]ed|titre de sejour|permis de travail|work permit|right to work|sans (visa|sponsor|parrainage)|no (visa|sponsor))/.test(auth);
    const statesNoSponsorship = /(do not|don't|will not|won't|n'ai pas besoin|sans).{0,40}(sponsor|parrainage|visa)/.test(l);
    if (statesNoSponsorship) return ok ? true : needsVisa ? false : null;
    return ok ? true : needsVisa ? false : null;
  }
  if (/driver'?s licen[cs]e|driving licen[cs]e|permis (de conduire|b)\b/.test(l)) {
    return /permis (de conduire|b)\b|driver'?s licen[cs]e|driving licen[cs]e/.test(corpus) ? true : null;
  }
  return null; // age, graduation, enrolment, clearance…: not in the profile, so the user answers.
}

/** Agreements recorded for the user, legal ones first. */
export interface Agreed { label: string; legal: boolean }
export function sortAgreed(list: Agreed[]): Agreed[] {
  const seen = new Set<string>();
  return list
    .filter((a) => { const k = n(a.label); if (!k || seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => Number(b.legal) - Number(a.legal));
}
