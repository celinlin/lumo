# 02. UX et UI

Porteur : Aurélien (UX et parcours utilisateur).

## Périmètre

Cet aspect couvre les parcours et les écrans : l'onboarding, le swipe sur web et sur mobile, le dashboard candidat, le suivi des candidatures et les mécaniques d'engagement (gamification). L'identité visuelle relève de `03-design-marque`, et l'expérience hors de l'application (Instagram, LinkedIn, newsletter) relève de `09-marketing-communaute`.

## Ce que la réunion en a dit

Le matching doit ressembler à Tinder (swipe gauche et droite, flèches clavier sur le web) pour rendre la candidature dopaminergique, presque automatique. Le dashboard candidat montre les offres récentes, les événements et les ressources. Le suivi des candidatures se fait en liste, avec un Kanban optionnel. La gamification s'inspire de Duolingo et de Tinder : crédits quotidiens, « Wrapped » annuel à partager, candidature automatique gratuite en récompense de fidélité. Les étudiants se plaignent de sessions de 3 à 4 h de candidatures pour peu de réponses.

## Ce qui existe déjà dans le code

- La navigation tient en quatre espaces : Découvrir, Candidatures, Lumo et Profil (`docs/BRAND.md`, section 6). Sur mobile, c'est une barre du bas ; sur desktop, une barre latérale.
- Le swipe fonctionne sur une sélection quotidienne (Daily Drop) de 10 offres, stable sur la journée. Un swipe à droite lance seulement la préparation du dossier, et rien ne part sans une case cochée.
- L'onboarding demande l'objectif, les métiers visés, le contrat, le lieu, le télétravail et le CV.
- Le suivi propose une liste, un Kanban et une frise.
- La gamification existe mais suit une règle inverse de la réunion : « calme, jamais fondée sur le volume, pas de classement, pas de culpabilité de série » (`server/engines/gamification.ts`). Elle donne des badges sur des étapes réelles (premier dossier, premier envoi, première réponse…) et estime le temps gagné.

## Questions ouvertes

- Veut-on une expérience « dopaminergique » ou garder le parti pris calme du code ? Les deux sont défendables, mais il faut trancher, car cela change le ton, les animations et les notifications.
- Le Daily Drop de 10 offres joue déjà le rôle de crédits quotidiens. Faut-il le présenter comme tel, ou ajouter un vrai système de crédits ?
- Faut-il une application mobile native, ou la PWA actuelle suffit-elle pour le lancement ?
- Que met-on dans le dashboard candidat tant qu'on n'a ni événements ni ressources ?

## Premières actions

1. Faire tester le parcours actuel à 5 étudiants (onboarding, swipe, validation d'un dossier) et noter où ils bloquent, en lien avec `08-recherche-utilisateur-veille`.
2. Dessiner la carte des parcours actuels et marquer les écarts avec la vision de la réunion.
3. Proposer deux options de gamification (calme et « Duolingo ») sur un même écran, pour trancher sur pièce.
