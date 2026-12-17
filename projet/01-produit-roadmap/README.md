# 01. Produit et feuille de route

Porteur : à décider.

## Périmètre

Cet aspect tient la vision d'ensemble : à qui sert Lumo, ce qu'il promet, ce qu'on construit d'abord et ce qu'on repousse. Il arbitre entre les idées de la réunion et ce qui est déjà codé, puis il tient la feuille de route que les autres aspects alimentent. Les fonctionnalités qui touchent plusieurs aspects (CV, lettre, suivi des candidatures) se décident ici avant d'être confiées à l'aspect concerné.

## Ce que la réunion en a dit

La réunion décrit un agrégateur de matching à double face, étudiants et entreprises, construit sur trois piliers : le sourcing, le matching et le dashboard. Elle ajoute une couche de planification de carrière et de gamification, et elle place les entreprises en priorité 1 pour les revenus, les écoles en priorité 2 et les étudiants en revenu secondaire.

## Ce qui existe déjà dans le code

Lumo est aujourd'hui un produit candidat assez complet. Voici comment les fonctionnalités de la réunion se situent par rapport au code du dépôt :

| Fonctionnalité de la réunion | État dans le code |
|---|---|
| Swipe des offres, web et mobile | Fait : Daily Drop de 10 offres par jour, swipe et flèches clavier, PWA mobile |
| Sourcing des offres | Fait, mais uniquement par API officielles et flux publics (voir `05-sourcing-offres`) |
| Score de matching sur 100 | Écarté volontairement : 3 niveaux de pertinence avec des raisons, le nombre reste interne |
| CV builder et optimisation ATS | Fait : CV adapté à chaque offre (`server/engines/tailor.ts`), éditeur `ResumeStudio` |
| Lettre de motivation intégrée | Faite (`server/engines/writer.ts`) |
| Suivi des candidatures, liste et Kanban | Fait : liste, Kanban et frise (`src/features/activity/Tracker.tsx`) |
| Candidature automatique | Faite avec validation explicite : envoi réel sur Greenhouse, Lever, Ashby et La bonne alternance, envoi assisté ailleurs |
| Dashboard candidat | Partiel : l'espace « Lumo » montre ce qui attend la personne, sans événements ni ressources |
| Agrégateur d'événements | Absent |
| Fiches entreprises | Partiel : une recherche entreprise sert à la lettre et à la préparation d'entretien |
| Tests psychotechniques | Absents |
| Plan de carrière, métier de rêve, salaire cible | Absents : l'onboarding demande l'objectif, les métiers, le contrat, le lieu, le télétravail et le CV |
| Côté entreprise, matching spontané | Absent |
| Dashboard école | Absent |

## Questions ouvertes

- La réunion met les entreprises en priorité 1, alors que le code ne sert que les candidats. Faut-il d'abord prouver la qualité du matching côté étudiant, puis ouvrir la face entreprise, ou l'inverse ?
- Quelle cible étudiante vise-t-on au lancement : stages de L1 et L2, stages de fin d'études, alternance, premier emploi ? Le code vise aujourd'hui la recherche d'emploi en général.
- Que garde-t-on du code existant, et qu'est-ce qu'on assume de changer (score affiché, gamification, sources) ? La liste des divergences est dans le README racine.

## Premières actions

1. Relire ensemble le tableau ci-dessus et marquer pour chaque ligne « on garde », « on change » ou « plus tard ».
2. Écrire une page sur la cible de lancement et la promesse en une phrase.
3. Définir le périmètre des 3 prochains mois et le reporter dans un tableau GitHub Projects (voir `14-organisation-equipe`).
