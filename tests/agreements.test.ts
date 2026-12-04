import { describe, it, expect } from 'vitest';
import { classifyCheckbox, factSupported, sortAgreed } from '../server/agents/apply/agreements';
import { CONSENT } from '../server/agents/apply/questions';

const kind = (l: string) => classifyCheckbox(l).kind;

describe('classifyCheckbox — agreements', () => {
  it('reads plain agreements and certifications (EN + FR)', () => {
    for (const l of [
      'I agree to the Terms and Conditions *',
      'I acknowledge that I have read the Privacy Notice',
      'I certify that the information I entered is accurate and complete',
      'By checking this box, I consent to the processing of my personal data',
      'Checking this box is my electronic signature',
      "J'accepte la politique de confidentialité",
      'Je certifie que les informations fournies sont exactes',
      'En cochant cette case, je consens au traitement de mes données',
    ]) expect(kind(l), l).toBe('agreement');
  });

  it('flags legal agreements', () => {
    for (const l of [
      'I agree to the Mutual Arbitration Agreement, including the class action waiver',
      'I authorize a background check and a credit report',
      'I agree to submit to a drug screen',
      'I acknowledge the non-compete and non-solicitation obligations',
      "J'accepte la clause d'arbitrage",
      "J'autorise la vérification des antécédents et la consultation de mon casier judiciaire",
      "J'accepte la clause de non-concurrence",
    ]) {
      const c = classifyCheckbox(l);
      expect(c.kind, l).toBe('agreement');
      expect(c.legal, l).toBe(true);
    }
    expect(classifyCheckbox('I agree to the Privacy Policy').legal).toBe(false);
  });
});

describe('classifyCheckbox — not consents', () => {
  it('treats statements about the candidate as facts', () => {
    for (const l of [
      'I am authorized to work in France without sponsorship',
      'I certify that I am legally authorized to work in the United States',
      'I am 18 years of age or older',
      "I have a valid driver's license",
      'I will graduate by June 2027',
      'Je suis autorisée à travailler en France',
      "J'ai plus de 18 ans",
      'Je possède le permis de conduire',
    ]) expect(kind(l), l).toBe('fact');
  });

  it('never treats a fee as something to accept', () => {
    expect(kind('I agree to pay the application fee of $25')).toBe('paid');
    expect(kind("J'accepte de payer les frais de dossier (30 €)")).toBe('paid');
  });

  it('leaves marketing and talent-community opt-ins alone', () => {
    for (const l of [
      'I agree to receive marketing emails',
      'Join our talent community to hear about future opportunities',
      'Keep me informed about similar jobs by text message',
      "J'accepte de recevoir des offres similaires",
      'Je souhaite rejoindre la communauté talents',
      'Inscris-moi à la newsletter',
    ]) expect(kind(l), l).toBe('optin');
  });

  it('does not guess on plain choices', () => {
    expect(kind('Python')).toBe('other');
    expect(kind('Remote')).toBe('other');
  });
});

describe('factSupported', () => {
  const fr = { workAuthorization: 'Citoyenne française (UE), sans besoin de visa', corpus: 'Permis B' };
  it('answers work authorization from the profile, for France/EU only', () => {
    expect(factSupported('I am authorized to work in France', fr)).toBe(true);
    expect(factSupported("I don't require visa sponsorship", fr)).toBe(true);
    expect(factSupported('I am authorized to work in the United States', fr)).toBe(null);
    expect(factSupported('I am authorized to work in France', { workAuthorization: "J'ai besoin d'un visa de travail" })).toBe(false);
    expect(factSupported('I am authorized to work in France', {})).toBe(null);
  });
  it('reads a driving licence from the profile, never guesses age or graduation', () => {
    expect(factSupported('Je possède le permis de conduire', fr)).toBe(true);
    expect(factSupported("I have a valid driver's license", { corpus: 'Python' })).toBe(null);
    expect(factSupported('I am 18 years of age or older', fr)).toBe(null);
    expect(factSupported('I will graduate by June 2027', fr)).toBe(null);
  });
});

describe('pre-authorization consent detection', () => {
  it('only real agreements are pre-answered as consents', () => {
    expect(CONSENT.test('I acknowledge the arbitration agreement')).toBe(true);
    expect(CONSENT.test('I certify that I am authorized to work in the UK')).toBe(false);
    expect(CONSENT.test('I agree to receive marketing emails')).toBe(false);
  });
  it('lists legal agreements first, without duplicates', () => {
    const out = sortAgreed([{ label: 'Privacy policy', legal: false }, { label: 'Arbitration', legal: true }, { label: 'privacy  policy', legal: false }]);
    expect(out.map((a) => a.label)).toEqual(['Arbitration', 'Privacy policy']);
  });
});
