# 09. Marketing, communauté et canaux externes

Porteur : à décider.

## Périmètre

Cet aspect couvre la manière dont les étudiants découvrent Lumo et y reviennent : le positionnement, le message, la vitrine, les réseaux sociaux, la newsletter, les ambassadeurs sur les campus et l'expérience hors de l'application. Le marketing vers les entreprises et les écoles se prépare avec `10-entreprises-b2b` et `11-ecoles-partenariats`.

## Ce que la réunion en a dit

La réunion veut une expérience qui vit aussi hors de l'application : sur Instagram et LinkedIn, un étudiant commente une offre pour la recevoir, et une newsletter hebdomadaire maintient le lien. Le « Wrapped » annuel à partager sert aussi d'outil de bouche-à-oreille. Elle prévoit de consulter des experts en UX cross-canal, et elle rappelle qu'un look « trop IA » fait baisser le taux de clic.

## Ce qui existe déjà dans le code

- Une page d'accueil existe (`src/features/landing`), et une vitrine statique est servie par GitHub Pages.
- Lumo envoie un « mot du matin » par email, à l'heure choisie, et seulement s'il y a du nouveau. C'est un message personnel et quotidien, différent d'une newsletter hebdomadaire éditoriale. Il faut une clé Resend pour qu'il parte vraiment.
- Il n'existe ni compte sur les réseaux sociaux, ni automatisation de commentaires, ni liste d'attente.

## Questions ouvertes

- Quel message principal porte-t-on auprès des étudiants, en une phrase ?
- Sur quel public lance-t-on : une école, une filière, un type de contrat ? Un lancement resserré se mesure mieux.
- Le mécanisme « commente pour recevoir l'offre » passe par les API de Meta et de LinkedIn, qui demandent une validation de l'application et encadrent les messages automatiques. Il faut vérifier ce qui est permis avant d'en faire une promesse.
- Qui prend la parole pour Lumo : un compte de marque, ou les membres du groupe en leur nom ?

## Premières actions

1. Écrire le positionnement en une phrase et trois messages secondaires, puis les tester en entretien.
2. Ajouter une liste d'attente à la vitrine (en coordination avec Céline, puisque c'est son dépôt).
3. Préparer 4 semaines de publications test sur un seul réseau et mesurer les inscriptions.
