/**
 * Configurable pricing. Prices are NOT decided: keep `price: null` until validated.
 * A null price renders "Tarif à venir / Pricing coming soon". `price: 0` renders "Gratuit / Free".
 */
export interface Plan {
  id: string;
  name: { fr: string; en: string };
  price: number | null; // monthly, in `currency`
  currency: string;
  highlight?: boolean;
  features: { fr: string; en: string }[];
}

export const PRICING: Plan[] = [
  {
    id: 'start',
    name: { fr: 'Pour commencer', en: 'To start' },
    price: 0,
    currency: 'EUR',
    features: [
      { fr: 'La sélection du jour', en: 'The daily selection' },
      { fr: 'Ton profil, rempli une seule fois', en: 'Your profile, filled in once' },
      { fr: 'Des dossiers adaptés à chaque offre (quota à définir)', en: 'Dossiers tailored to each offer (quota to be defined)' },
    ],
  },
  {
    id: 'plus',
    name: { fr: 'Lumo s\'en occupe', en: 'Lumo handles it' },
    price: null,
    currency: 'EUR',
    highlight: true,
    features: [
      { fr: 'Envoi par Lumo sur les sites compatibles', en: 'Lumo sends on compatible sites' },
      { fr: 'Suivi des réponses', en: 'Reply tracking' },
      { fr: 'Préparation des entretiens', en: 'Interview preparation' },
    ],
  },
  {
    id: 'schools',
    name: { fr: 'Écoles & associations', en: 'Schools & non-profits' },
    price: null,
    currency: 'EUR',
    features: [
      { fr: 'Pour accompagner une promotion entière', en: 'To support a whole cohort' },
      { fr: 'Vue d\'ensemble anonymisée', en: 'Anonymised overview' },
    ],
  },
];
