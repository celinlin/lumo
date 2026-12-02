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
    name: { fr: 'Découverte', en: 'Starter' },
    price: 0,
    currency: 'EUR',
    features: [
      { fr: 'Daily Drop personnalisé', en: 'Personalized Daily Drop' },
      { fr: 'Career Passport complet', en: 'Full Career Passport' },
      { fr: 'Candidatures personnalisées (volume à définir)', en: 'Tailored applications (volume to be defined)' },
    ],
  },
  {
    id: 'plus',
    name: { fr: 'Agent', en: 'Agent' },
    price: null,
    currency: 'EUR',
    highlight: true,
    features: [
      { fr: 'Envoi automatique sur les sites compatibles', en: 'Automatic sending on compatible sites' },
      { fr: 'Smart Inbox et suivi des réponses', en: 'Smart Inbox and reply tracking' },
      { fr: 'Préparation aux entretiens', en: 'Interview preparation' },
    ],
  },
  {
    id: 'schools',
    name: { fr: 'Écoles & structures', en: 'Schools & organisations' },
    price: null,
    currency: 'EUR',
    features: [
      { fr: 'Accompagnement de promotions', en: 'Support for whole cohorts' },
      { fr: 'Tableau de bord agrégé et anonymisé', en: 'Aggregated, anonymised dashboard' },
    ],
  },
];
