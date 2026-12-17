# 07. Contenu et coaching

Porteur : à décider.

## Périmètre

Cet aspect couvre tout ce que Lumo apprend à l'étudiant au-delà des offres : le plan de carrière, les fiches entreprises, la préparation aux tests psychotechniques et aux entretiens, et les ressources qui combattent les croyances limitantes sur certains métiers.

## Ce que la réunion en a dit

L'onboarding demanderait le métier de rêve et le salaire cible, puis Lumo proposerait un plan de carrière étape par étape, avec des offres adaptées à chaque étape (par exemple un stage en finance dans une startup en L1 ou L2). La réunion veut des fiches entreprises avec des guidelines standardisées, une base de tests psychotechniques des cabinets de conseil et des banques avec un entraînement intégré, et un coaching personnalisé qui aide à se projeter à long terme. Elle cite des problèmes de fond : le manque d'expérience, la reproduction sociale et des métiers perçus à tort comme inaccessibles (la cybersécurité, par exemple).

## Ce qui existe déjà dans le code

- Quand une candidature passe au stade de l'entretien, Lumo prépare un dossier à partir de faits vérifiés : le profil, l'offre, la recherche sur l'entreprise et ce qui a été envoyé (`server/engines/interview.ts`).
- Une recherche entreprise alimente la lettre de motivation (`server/engines/writer.ts`), mais elle ne prend pas la forme d'une fiche consultable.
- L'onboarding ne demande ni métier de rêve ni salaire cible, et il n'existe ni plan de carrière ni tests psychotechniques.

## Questions ouvertes

- Qui produit le contenu : le groupe à la main, l'IA relue par le groupe, ou des partenaires (anciens élèves, coachs, écoles) ?
- Les tests des cabinets et des banques sont souvent des produits propriétaires d'éditeurs spécialisés. Il faudra écrire des exercices originaux du même type, et non reproduire leurs questions.
- D'où viendraient des données de salaire fiables pour le salaire cible ?
- Le plan de carrière est-il un produit en soi, ou un habillage du matching (des offres rangées par étape) ?

## Premières actions

1. Écrire à la main le plan de carrière de 3 métiers (finance, conseil, cybersécurité) pour voir à quoi il ressemble.
2. Recenser les types de tests utilisés par 10 recruteurs cibles, à partir de sources publiques et de témoignages.
3. Proposer un modèle de fiche entreprise en une page.
