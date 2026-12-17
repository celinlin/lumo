# 04. Tech

Porteur : Tom, pour le déploiement et la mise en ligne. Céline reste la référence sur le code qu'elle a écrit.

## Périmètre

Cet aspect couvre l'architecture, l'hébergement, la base de données, la sécurité, les tests, l'agent qui envoie les candidatures et les briques techniques que demandent les autres aspects (extension Chrome, face entreprise, face école).

## Ce que la réunion en a dit

La réunion veut explorer une extension Chrome pour récupérer les offres LinkedIn. Elle identifie l'AutoApply comme un problème technique majeur (comptes multiples, Workday) à résoudre avant de proposer la candidature automatisée.

## Ce qui existe déjà dans le code

- La pile est en TypeScript : React, Vite et Tailwind pour l'interface, Hono pour l'API, SQLite pour la base, le SDK Anthropic pour l'IA. L'IA reste optionnelle, car un moteur local déterministe prend le relais sans clé.
- L'envoi réel fonctionne déjà sur Greenhouse, Lever, Ashby (navigateur Playwright côté serveur) et La bonne alternance (API de l'État). Workday, Teamtailor et SmartRecruiters sont en envoi assisté : le dossier est prêt et la personne envoie elle-même par le lien officiel.
- Les garanties sont écrites et testées : autorisation liée à un hash du dossier exact, arrêt sur CAPTCHA ou connexion requise, preuve d'envoi conservée, pas de relance automatique après un envoi incertain.
- Le déploiement en ligne n'est pas fait. GitHub Pages ne sert que la vitrine statique, et un Dockerfile prêt attend un hébergeur avec un volume persistant (`docs/DEPLOY.md`). Le schéma Postgres et Supabase existe mais n'est pas branché.
- On peut lancer l'application en un clic dans GitHub Codespaces, ce qui permet à Tom et Aurélien de l'essayer sans rien installer.

## Questions ouvertes

- Où héberger la version de test, avec quel budget mensuel ?
- Pour Workday, chaque employeur demande souvent un compte candidat distinct. Lumo devrait alors créer et garder des identifiants au nom de l'utilisateur, ce qui pose une vraie question de sécurité et de responsabilité. Faut-il rester en envoi assisté sur Workday ?
- Une extension Chrome qui lit la page LinkedIn que l'utilisateur consulte, à son initiative, est techniquement différente d'un robot qui aspire LinkedIn depuis un serveur. Elle reste soumise aux conditions de LinkedIn, à vérifier dans `13-juridique-rgpd`.
- La face entreprise et la face école demandent des comptes organisation et des droits d'accès séparés. Quand faut-il préparer ce socle ?

## Premières actions

1. Tom et Aurélien lancent l'application dans Codespaces et notent ce qui les surprend.
2. Fixer les conventions du dépôt : branches, pull requests, relecture, qui peut fusionner.
3. Choisir un hébergeur pour une version de test privée et brancher Supabase.
4. Ouvrir une issue « Workday » qui résume les options et leurs risques.
