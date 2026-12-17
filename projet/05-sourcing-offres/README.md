# 05. Sourcing des offres et des événements

Porteur : à décider.

## Périmètre

Cet aspect couvre d'où viennent les offres et les événements, leur couverture (secteurs, types de contrat, employeurs cibles), leur fraîcheur et leur légalité. Il nourrit le matching et les fiches entreprises.

## Ce que la réunion en a dit

La réunion prévoit de scraper LinkedIn, les sites des entreprises et les services carrières. Elle veut aussi agréger les événements (LinkedIn, sites des cabinets, services carrières) et envisage une extension Chrome pour récupérer les offres LinkedIn.

## Ce qui existe déjà dans le code

- Le moteur de collecte est décrit dans `docs/COLLECTION.md`. Il lit les API officielles de Greenhouse, Lever, Ashby et SmartRecruiters, les flux publics de Teamtailor, Recruitee et Personio, les sites carrières Workday et les pages carrières qui publient leurs offres en JSON-LD, en respectant `robots.txt`.
- Le catalogue compte environ 40 employeurs et quelque 2 500 offres après dédoublonnage (mesure du 2 décembre 2026). Il se rafraîchit toutes les heures et détecte les offres expirées.
- France Travail, La bonne alternance et Adzuna sont branchés, mais il leur faut des clés gratuites qui ne sont pas encore configurées.
- LinkedIn, Indeed, Welcome to the Jungle, JobTeaser et Apec sont listés comme « partenariat requis » et ne sont jamais aspirés, même quand un utilisateur colle une de leurs adresses.
- Un utilisateur peut suivre une entreprise par son nom ou son site : Lumo détecte son ATS et l'ajoute au catalogue.
- Aucune source d'événements n'existe.

## Questions ouvertes

- Le scraping de LinkedIn demandé par la réunion contredit le choix du code. Le groupe doit trancher, en connaissance des risques juridiques (voir `13-juridique-rgpd`).
- Les cibles prioritaires (CAC 40, SBF 120, banques, cabinets de conseil) passent souvent par Workday ou SuccessFactors. Combien d'entre elles le catalogue couvre-t-il vraiment aujourd'hui ?
- Les services carrières des écoles peuvent devenir une source d'offres légitime par partenariat (lien avec `11-ecoles-partenariats`).
- Les stages et l'alternance sont-ils assez représentés dans le catalogue pour une cible étudiante ?

## Premières actions

1. Dresser la liste des 50 employeurs cibles et passer chacun dans la détection d'ATS existante, pour mesurer la couverture réelle.
2. Demander les clés France Travail, La bonne alternance et Adzuna.
3. Lister 10 sources d'événements (cabinets, banques, écoles) et regarder comment elles publient leurs dates.
