# 12. Modèle économique et prix

Porteur : à décider.

## Périmètre

Cet aspect couvre qui paie, combien, pour quoi, et ce que coûte Lumo à faire tourner. Il produit les hypothèses chiffrées du business plan.

## Ce que la réunion en a dit

Les entreprises paient un fixe et un abonnement annuel progressif. Les écoles ont un accès gratuit avec des options premium. Les étudiants représentent un revenu secondaire, fondé sur la masse et non sur un abonnement premium, car des prix élevés ne sont pas viables (retour d'expérience d'un coaching à 1 000 € sur 3 ans). La gamification prévoit une candidature automatique gratuite en récompense de fidélité, ce qui suppose que d'autres candidatures automatiques soient payantes ou limitées.

## Ce qui existe déjà dans le code

- Il n'existe aucun paiement, aucun abonnement ni aucune limite d'usage liée à une offre payante.
- Les coûts variables sont déjà identifiables : appels à l'API d'Anthropic quand l'IA est activée, navigateur côté serveur pour chaque envoi, hébergement avec volume persistant, envoi d'emails par Resend.

## Repères concurrentiels

- JobTeaser fait payer les recruteurs : une version gratuite limitée à 10 offres sur 12 mois en France, des packs à partir de 390 €, puis des abonnements annuels sur devis. Les écoles ne paient pas, selon les sources publiques.
- VMock ne publie aucun prix. Un concurrent cite un renouvellement à 27 000 $ par an pour une université américaine, chiffre non vérifié dans une source primaire.

## Questions ouvertes

- Combien coûte un étudiant actif par mois (IA, envois, hébergement) ? Ce chiffre fixe le plancher de tout prix.
- Côté étudiant, que met-on dans la version gratuite et que réserve-t-on aux crédits ou à une option payante ?
- Côté entreprise, sur quoi indexe-t-on l'abonnement progressif : le nombre d'offres, de recrutements, de profils contactés ?
- Faut-il une structure juridique avant de facturer, et laquelle ?

## Premières actions

1. Construire un modèle de coûts simple, par étudiant actif et par mois, à partir de l'architecture actuelle.
2. Écrire une grille de prix hypothétique pour chaque public et la tester pendant les entretiens.
