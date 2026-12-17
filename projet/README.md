# Lumo : organisation du projet

Ce dossier organise le travail de Céline, Aurélien et Tom sur Lumo (nom de travail), aspect par aspect. Il vit dans le dossier `projet/` du dépôt `celinlin/lumo`, à côté du code, mais on n'y met que la réflexion, les décisions et les actions. Le dépôt est public : tout ce qui est écrit ici est donc lisible par tout le monde.

## La vision produit

Lumo veut être un agrégateur de matching entre étudiants et entreprises. Il repose sur trois piliers : le sourcing des offres, le matching et le dashboard. Le matching se fait en swipe, à la manière de Tinder, sur le web et sur mobile, pour que chercher un stage ou un emploi devienne rapide et presque automatique. À terme, Lumo pousse aussi des offres aux étudiants qui ne cherchent pas activement, et les entreprises peuvent proposer directement un poste à un profil qui leur correspond. Le marché est saturé de solutions génériques, donc la différence se fera sur la vitesse et la qualité du matching.

## Les aspects

Chaque dossier contient un `README.md` organisé de la même façon : le périmètre, ce que la réunion en a dit, ce qui existe déjà dans le code, les questions ouvertes et les premières actions. Quand le groupe tranche une question, on ajoute une section « Décisions » avec la date et la raison.

| Dossier | Aspect | Porteur | Question principale |
|---|---|---|---|
| [01-produit-roadmap](01-produit-roadmap/) | Produit et feuille de route | à décider | Que construit-on d'abord, et pour qui ? |
| [02-ux-ui](02-ux-ui/) | UX et UI | Aurélien | À quoi ressemblent les parcours, et quel ton pour la gamification ? |
| [03-design-marque](03-design-marque/) | Design et marque | Céline | Garde-t-on la charte actuelle, et quel nom définitif ? |
| [04-tech](04-tech/) | Tech | Tom | Où héberger, et comment traiter Workday et l'extension Chrome ? |
| [05-sourcing-offres](05-sourcing-offres/) | Sourcing des offres et des événements | Tom | D'où viennent les offres, et couvre-t-on les employeurs cibles ? |
| [06-matching-donnees](06-matching-donnees/) | Matching et données | à décider | Score sur 100 ou niveaux expliqués, et comment mesurer la qualité ? |
| [07-contenu-coaching](07-contenu-coaching/) | Contenu et coaching | à décider | Plans de carrière, fiches entreprises, tests : qui produit quoi ? |
| [08-recherche-utilisateur-veille](08-recherche-utilisateur-veille/) | Recherche utilisateur et veille concurrentielle | à décider | Qu'est-ce qui est prouvé, et que font les concurrents ? |
| [09-marketing-communaute](09-marketing-communaute/) | Marketing, communauté et canaux externes | à décider | Comment les étudiants découvrent-ils Lumo et y reviennent-ils ? |
| [10-entreprises-b2b](10-entreprises-b2b/) | Entreprises : produit recruteur et ventes | à décider | Que vend-on aux recruteurs, et à qui d'abord ? |
| [11-ecoles-partenariats](11-ecoles-partenariats/) | Écoles et partenariats | à décider | Quelles écoles pilotes, et à côté de JobTeaser ou à sa place ? |
| [12-modele-economique](12-modele-economique/) | Modèle économique et prix | à décider | Combien coûte un étudiant actif, et qui paie quoi ? |
| [13-juridique-rgpd](13-juridique-rgpd/) | Juridique et RGPD | à décider | Quelles sources, quel consentement, quelles CGU ? |
| [14-organisation-equipe](14-organisation-equipe/) | Organisation de l'équipe | à décider | Qui porte quoi, avec quels rituels et quels outils ? |

## Là où la réunion et le code divergent

Le code de Lumo a déjà tranché plusieurs questions que la réunion rouvre. Aucune des deux positions n'est fausse par principe, mais le groupe doit choisir en connaissance de cause.

1. **Les sources d'offres.** La réunion veut scraper LinkedIn, les sites des entreprises et les services carrières. Le code n'utilise que des API officielles et des flux publics, et refuse explicitement d'aspirer LinkedIn, Indeed, Welcome to the Jungle, JobTeaser et Apec. Voir `05-sourcing-offres` et `13-juridique-rgpd`.
2. **Le score.** La réunion veut un score sur 100 en 5 catégories, et un seuil de 90 % pour le matching spontané. Le code affiche 3 niveaux de pertinence avec des raisons et garde le nombre interne. Voir `06-matching-donnees`.
3. **Le public.** La réunion décrit une plateforme double face, avec les entreprises en priorité 1 et les écoles en priorité 2. Le code ne sert que les candidats. Voir `01-produit-roadmap`, `10-entreprises-b2b` et `11-ecoles-partenariats`.
4. **La gamification.** La réunion veut une expérience dopaminergique à la Duolingo, avec crédits, Wrapped et candidatures gratuites en récompense. Le code suit la règle inverse : calme, sans classement, sans série à entretenir, jamais fondé sur le volume. Voir `02-ux-ui`.
5. **La candidature automatique.** La réunion la juge prématurée tant que Workday et les comptes multiples ne sont pas résolus. Le code envoie déjà réellement sur Greenhouse, Lever, Ashby et La bonne alternance, après validation explicite de chaque dossier, et reste en envoi assisté sur Workday. Voir `04-tech`.
6. **Le design.** La réunion propose de partir d'un site de référence. Le code a déjà une charte complète, pensée contre le look « fait par une IA », et une mascotte. Voir `03-design-marque`.

## Résumé de la réunion (texte d'origine)

Vision produit : agrégateur de matching. Plateforme double-face étudiants + entreprises. Trois piliers : sourcing, matching, dashboard. Matching style Tinder (swipe gauche/droite), sur web (flèches clavier) et mobile, pour rendre la candidature dopaminergique, presque automatique. Matching spontané : pousser des offres aux étudiants même sans candidature active ; si l'étudiant correspond à 90 % d'une offre, l'entreprise peut lui pousser directement ; acceptation ou refus réentraîne l'algorithme.

Problèmes marché. Étudiants : recherche longue (3-4 h de candidatures par session) avec peu de réponses ; manque d'expérience récurrent, reproduction sociale ; croyances limitantes sur les métiers (ex. cybersécurité perçue comme trop technique) ; manque de coaching personnalisé et de projection long terme ; recrutement frustrant (tests, questionnaires, RDV repoussés). Entreprises : profils souvent inadaptés (niveau ou formation) ; concurrence accrue pour les jeunes talents ; sites de recrutement longs et coûteux. Écoles (services carrières) : pas de dashboard centralisé ni de données analytiques fiables ; difficulté à mesurer leurs actions.

Fonctionnalités clés : sourcing d'offres (scraper LinkedIn, sites entreprises, services carrières) ; matching avec score sur 100 (5 catégories) ; dashboard candidat (offres récentes, événements, ressources) ; dashboard école (suivi des candidats par pertinence, suggestions spontanées) ; CV builder + optimisation ATS ; lettre de motivation intégrée ; suivi des candidatures (liste + Kanban optionnel) ; agrégateur d'événements (LinkedIn, sites cabinets, services carrières) ; fiches entreprises avec guidelines standardisées ; préparation aux tests psychotechniques (base de tests cabinets de conseil et banques, entraînement intégré).

Planification de carrière et gamification : onboarding avec métier de rêve + salaire cible, puis plan de carrière étape par étape avec offres personnalisées à chaque étape (ex. stage finance startup en L1-L2) ; gamification style Duolingo/Tinder (crédits quotidiens, « Wrapped » annuel à partager, candidature automatique gratuite en récompense de fidélité) ; UX hors de l'app (Instagram, LinkedIn : commenter une offre pour la recevoir ; newsletter hebdo).

Cibles et revenus : entreprises en priorité 1 (CAC 40 et SBF 120, recrutements de niche comme AML Officer, puis PME/startups, puis banques et cabinets) ; écoles en priorité 2 (top 10-20 écoles de commerce, d'ingénieurs, universités ; argument alumni pour les présidences, ex. Sorbonne ; offrir d'abord, monétiser via la masse étudiante) ; étudiants en revenu secondaire (masse, pas premium ; prix élevés non viables, retour d'expérience coaching à 1 000 € sur 3 ans). Modèle : fixe + abonnement annuel progressif pour les entreprises ; accès gratuit pour les écoles avec options premium.

Benchmark : VMock (scoring CV, analyse LinkedIn, lettre vs offre ; axes clairs et reformulations ; trop orienté ATS corporate pour conseil/finance) ; Jobscan (référence US : score CV/offre, LinkedIn, AutoApply, Job Tracker, extension Chrome ; inspiration directe) ; JobTeaser (plan social, opportunité) ; Signia (outil d'un prof : agent IA qui scrape HelloWork, analyse CV, matching ; base pour l'onboarding et la structure de l'agent) ; Gigi (recommandation de profils LinkedIn à contacter). Consensus : marché saturé de solutions génériques, différenciation par la vitesse et la qualité du matching.

Design et positionnement : éviter l'aspect « trop IA » (police, couleurs, visuels) qui nuit à la crédibilité et au taux de clic ; trouver un site de référence et en faire un réplica adapté. Recommandation de profils LinkedIn à contacter en feature secondaire (effet réseau, conseil/finance). Extension Chrome à explorer pour récupérer les offres LinkedIn. AutoApply : problème technique majeur (comptes multiples, Workday) à résoudre avant de proposer la candidature automatisée.

Prochaines étapes : Google Doc de synthèse des concurrents (VMock, Jobscan, Signia…) ; récupérer et analyser le TD9 de Signia (structure de l'agent et étapes d'onboarding) ; relever les pain points francophones sur Reddit et les forums carrière pour le business plan ; se connecter à 3 sur GitHub et attribuer une feature chacun, avec une acculturation GitHub pour les non-techs ; consulter des experts en UX cross-canal.
