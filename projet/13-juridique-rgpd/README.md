# 13. Juridique et RGPD

Porteur : à décider.

## Périmètre

Cet aspect couvre tout ce qui engage la responsabilité du groupe : la légalité des sources d'offres, la protection des données personnelles, le consentement, les conditions d'utilisation, l'envoi de candidatures au nom d'un utilisateur, le nom et la marque, et plus tard la structure juridique.

## Ce que la réunion en a dit

La réunion n'aborde pas le juridique directement, mais plusieurs de ses idées en dépendent : scraper LinkedIn et les services carrières, pousser des profils d'étudiants vers des entreprises, partager des données avec les écoles, recommander des profils LinkedIn à contacter, et automatiser les candidatures.

## Ce qui existe déjà dans le code

- La politique de collecte ne lit que des API officielles, des flux publiés exprès par les employeurs ou des pages carrières qui respectent `robots.txt`. LinkedIn, Indeed, Welcome to the Jungle, JobTeaser et Apec ne sont jamais aspirés (`docs/COLLECTION.md`).
- Rien ne part sans une autorisation explicite sur le dossier exact, et la preuve de chaque envoi est conservée.
- Le README du dépôt liste ce qui manque avant un lancement public : une validation RGPD (base légale, durées de conservation, contrat de sous-traitance), les CGU et la politique de confidentialité (des textes provisoires aujourd'hui), et une vérification, ATS par ATS, que l'automatisation respecte leurs conditions.

## Questions ouvertes

- Le scraping de LinkedIn est interdit par ses conditions d'utilisation et pose un risque juridique et de réputation. Le groupe l'accepte-t-il, ou reste-t-il sur la ligne du code ?
- Un score qui classe ou filtre des étudiants pour une entreprise relève du profilage. Quelles informations et quels droits faut-il donner aux étudiants ?
- Partager l'activité d'un étudiant avec son école demande une base légale claire et une information préalable. Le benchmark JobTeaser décrit comment eux s'y prennent.
- Envoyer une candidature au nom de quelqu'un suppose un mandat clair dans les CGU.
- Les tests psychotechniques et les contenus repris de tiers posent des questions de droit d'auteur (voir `07-contenu-coaching`).

## Premières actions

1. Dresser un registre simple des traitements de données : quelles données, pour quoi, combien de temps, partagées avec qui.
2. Trancher la question du scraping par écrit, avec les arguments des deux côtés.
3. Chercher un appui juridique gratuit ou peu coûteux (clinique juridique d'une faculté de droit, incubateur d'école).
