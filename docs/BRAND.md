# Lumo : la charte appliquée au produit

> **Ton avenir. À ta façon.** · DISCOVER. CONNECT. GROW.

Ce document explique comment la charte graphique v0.1 (Sprint 1, décembre 2026) s'applique dans le code. La charte
elle-même est dans [brand/charte/lumo-charte-graphique.pdf](../brand/charte/lumo-charte-graphique.pdf), ses sources
sont dans [docs/brand/](brand/README.md), et les arbitrages sont tenus dans le [decision log](brand/decision-log.md).
Quand ce document et la charte divergent, c'est la charte qui fait foi, et ce document doit être corrigé.

« Lumo » reste un nom de travail (`shared/brand.ts`). La mascotte a sa propre fiche : [docs/MASCOT.md](MASCOT.md).

Les jetons vivent à deux endroits, qui doivent rester alignés :

- `src/styles.css` contient les variables CSS (couleurs, rôles, mode sombre, échelle typographique, composants de base) ;
- `tailwind.config.js` expose ces variables en classes (`bg-accent`, `text-muted`, `rounded-card`, etc.) et ramène les
  anciennes classes (graisses, rayons, ombres) sur les valeurs de la charte.

---

## 1. Principes

1. **Swiss Design × Lifestyle × Digital Product.** Une grille stricte, des textes alignés à gauche, de grands titres
   en Medium et beaucoup d'air.
2. **Un seul point vermillon dominant par composition.** Le point est l'unité du système graphique : il marque la
   sélection, la nouveauté et ce qui attend la personne.
3. **Chaque mot correspond à un état réel.** Lumo ne dit « je continue à chercher » que si la recherche tourne vraiment
   (`/api/me → search.active`). On n'affiche ni chiffre inventé ni promesse décorative.
4. **La profondeur vient d'un filet, jamais d'une ombre.** Il n'y a ni ombre diffuse, ni verre dépoli, ni dégradé.
5. **La mascotte apparaît aux moments qui comptent** (vide, attente, blocage, bilan), une fois par écran.

## 2. Couleur

### Marque

La marque n'a que 4 couleurs. Aucune autre couleur de marque ne doit apparaître dans l'interface.

| Couleur | Hex | Variable | Classe |
|---|---|---|---|
| Vermillon | `#F34225` | `--vermillon` | `bg-vermillon`, `bg-accent` |
| Noir | `#141414` | `--noir` | `bg-noir`, `text-ink` (clair) |
| Blanc cassé | `#F5F4EE` | `--blanc-casse` | `bg-blanc-casse`, `bg-bg` (clair) |
| Blanc | `#FFFFFF` | `--blanc` | `bg-blanc`, `bg-surface` (clair) |

Les gris fonctionnels sont chauds et partent du blanc cassé : 50 `#F5F4EE`, 100 `#E9E8E1`, 200 `#DCDBD4`,
300 `#C2C1BA`, 400 `#97968F`, 500 `#6F6E68`, 600 `#55544F`, 700 `#3A3A37`, 800 `#262624`, 900 `#141414`
(classes `grey-50` à `grey-900`). Les filets sont en gris 200 sur fond clair et en gris 700 sur fond sombre.

### Rôles

Le nouveau code utilise les rôles, qui changent avec le thème, plutôt que les couleurs brutes.

| Rôle | Clair | Sombre | Usage |
|---|---|---|---|
| `bg` | blanc cassé | noir | Fond principal |
| `surface` | blanc | gris 800 | Champs, documents, cartes d'offre |
| `raised` | gris 100 | gris 700 | Sélection, état appuyé, zone désactivée |
| `line` / `line-strong` | gris 200 / 300 | gris 700 / 600 | Filets, bord des champs |
| `ink` | noir | blanc cassé | Texte |
| `muted` | gris 600 (6,89:1) | gris 400 (6,21:1) | Texte secondaire |
| `subtle` | gris 500 (4,64:1) | gris 400 | Légendes, minimum lisible |
| `accent` | vermillon | vermillon | Bouton principal, point, focus, sélection |
| `on-accent` | noir | noir | Texte posé sur le vermillon |
| `accent-text` | noir | vermillon | Mot accentué dans un texte |

### Couleurs sémantiques

Elles servent au texte, aux icônes et aux filets, jamais à de grands aplats, et elles s'accompagnent toujours d'une
icône et d'un libellé.

| Rôle | Clair | Sombre | Classe |
|---|---|---|---|
| Succès | `#1E6B45` | `#5CC28C` | `text-success`, `bg-success` |
| Erreur (carmin) | `#B0182F` | `#FF7A8A` | `text-danger`, `border-danger` |
| Avertissement | `#8A5300` | `#F2B53C` | `text-warning`, `bg-warning` |
| Information | `#2356A8` | `#8DB4FF` | `text-info` |

### Règles

- Le texte posé sur du vermillon est **toujours noir** (4,93:1). Le blanc sur vermillon (3,74:1) est réservé aux titres
  de 24 px et plus.
- On ne met **jamais de petit texte vermillon sur fond clair** (3,39:1). Sur fond clair, les liens sont noirs et
  soulignés d'un filet vermillon de 2 px (classe `.link`). En mode sombre, le vermillon passe à 4,93:1 et peut servir
  de texte (`accent-text`).
- Le vermillon ne signifie **jamais une erreur**. Les erreurs sont en carmin, avec une icône.
- Les proportions visées sont d'environ 60 % de clair, 30 % de noir et au plus 10 % de vermillon, avec **au plus un
  aplat vermillon par écran**. En pratique, cet aplat est le bouton principal de l'écran ; les actions secondaires
  sont noires ou bordées.

### Mode sombre

Le mode sombre n'est pas une inversion : le fond est noir, les surfaces sont en gris 800, le texte est blanc cassé et
le vermillon ne change pas. Le panneau latéral de la page de connexion est noir dans les deux modes. La landing a ses
propres jetons, voir le § 12.

### Anciens noms

Les noms de la charte « Warm Intelligence » restent disponibles comme alias, pour que rien ne casse, mais ils pointent
désormais vers la nouvelle palette : `paprika`, `coral`, `clay` et `ochre` deviennent le vermillon, `cherry` et `plum`
deviennent le noir, `butter`, `lime`, `pistachio`, `sky` et `olive` deviennent le gris 100, `forest` devient le succès,
`iris` devient l'accent et `coral-ink` devient l'erreur. Le nouveau code ne doit pas les employer.

## 3. Typographie

La charte demande **Neue Montreal** si la licence est achetée (décision D-012, encore ouverte), et **Inter** sinon.
Le produit utilise donc Inter, avec Inter Display à partir de 32 px.

- Inter est **auto-hébergée** grâce au paquet `@fontsource-variable/inter`, importé dans `src/main.tsx`
  (`@fontsource-variable/inter/opsz.css`). La famille CSS s'appelle « Inter Variable ». Aucune requête ne part vers
  Google Fonts.
- Le fichier variable porte l'axe `opsz`, et `font-optical-sizing: auto` bascule de lui-même sur le dessin Inter
  Display pour les grandes tailles.
- **Licence :** SIL Open Font License 1.1 (texte complet dans `node_modules/@fontsource-variable/inter/LICENSE`).
  Elle autorise l'usage, l'intégration et la redistribution, y compris commerciale, tant que la police n'est pas
  vendue seule.
- Si la licence Neue Montreal est achetée, il suffira d'ajouter ses fichiers `woff2` avec un `@font-face` et de la
  placer en tête des familles dans `tailwind.config.js`. La charte prévoit alors de réduire l'approche des titres
  d'environ 1 %, ce qui reste à vérifier sur épreuves.

Seules les graisses 400, 500 et 600 existent. Dans `tailwind.config.js`, `font-bold`, `font-extrabold` et `font-black`
sont ramenées à 600, et `font-light` à 400. Le système n'a ni italique, ni serif, ni police à chasse fixe : les
classes `font-serif` et `font-mono` pointent aussi vers Inter.

| Classe | Style de la charte | Mobile → bureau | Graisse | Interligne | Approche |
|---|---|---|---|---|---|
| `t-display-xl` (`t-hero`) | Display XL | 64 → 144 px | 500 | 0,92 | −4 % |
| `t-display-l` | Display L | 48 → 96 px | 500 | 0,95 | −3,5 % |
| `t-h1` | H1 | 36 → 64 px | 500 | 1 | −3 % |
| `t-h2` | H2 | 28 → 44 px | 500 | 1,05 | −2 % |
| `t-h3` | H3 | 22 → 28 px | 600 | 1,15 | −1 % |
| `t-h4` | H4 | 18 → 20 px | 600 | 1,25 | −0,5 % |
| `t-body-l` | Body L | 18 → 20 px | 400 | 1,5 | −0,5 % |
| `t-body` (corps par défaut) | Body M | 16 → 17 px | 400 | 1,55 | −0,2 % |
| `t-small` | Body S | 14 px | 400 | 1,5 | 0 |
| `t-caption` | Caption | 12 px | 400 | 1,4 | +0,2 % |
| `t-label` (`eyebrow`) | Label | 13 px | 500 | 1,2 | +0,5 % |
| `t-button` | Button | 16 px | 500 | 1 | 0 |
| `t-data` | Data, chiffres tabulaires | 24 → 32 px | 500 | 1 | −2 % |
| `t-baseline` | Baseline | 13 px, capitales | 500 | | +4 % |

Les tailles interpolent par `clamp()` entre la valeur mobile (moins de 768 px) et la valeur bureau (1280 px et plus).

Règles de composition :

- Les **capitales sont réservées** à la baseline DISCOVER. CONNECT. GROW. Les libellés, onglets et têtes de section
  sont en casse de phrase.
- Le texte est **aligné à gauche**. Seul le hero de la landing peut être centré, et la version actuelle reste alignée
  à gauche. Les états vides sont aussi alignés à gauche.
- Les titres longs reçoivent des **retours à la ligne manuels** plutôt qu'une césure automatique.
- `t-say` (une phrase de Lumo, 24 → 38 px en Medium) n'existe pas dans la charte : c'est la taille de l'ancien système,
  gardée telle quelle.

## 4. Grille, espacement, formes, profondeur

- **Grille :** 12 colonnes sur bureau, 8 sur tablette et 4 sur mobile. Les marges sont de 64, 32 et 20 px, les
  gouttières de 24, 20 et 16 px, et le contenu ne dépasse pas 1312 px (`.container-x` : `max-w-[1440px]` avec
  `px-5 md:px-8 xl:px-16`).
- **Rythme :** base de 4 px, rythme de 8 px.
- **Asymétrie par défaut :** sur bureau, le titre occupe 7 colonnes, le texte 4, et une colonne reste vide entre les deux
  (landing, page de connexion).
- **Rayons :** 0 pour l'éditorial, **4 px** pour les champs et les contrôles (`rounded-field`, `rounded-[4px]`), **12 px**
  pour les cartes d'offre, les feuilles et les modales (`rounded-card`), et `rounded-full` uniquement pour ce qui a la
  forme d'un point (point, pastille de comptage, interrupteur, puce de chronologie). Les anciennes classes `rounded-xl`,
  `rounded-2xl` et `rounded-3xl` produisent 12 px ; `rounded-sm`, `rounded`, `rounded-md` et `rounded-lg` produisent 4 px.
- **Profondeur :** aucune ombre diffuse. Toutes les classes `shadow-*` dessinent un filet de 1 px
  (`0 0 0 1px rgb(var(--line))`). Les éléments flottants (barre d'action d'un dossier, feuilles) ont un filet, pas une ombre.
- Les cibles tactiles mesurent au moins 44 px (zones étendues par `after:-inset-*` quand l'élément visuel est plus petit).

## 5. Logo

Le produit utilise la **direction C** (décision D-007, recommandée et encore au statut « proposée ») : le mot « lumo »
suivi d'un disque vermillon de la taille du o. Le logo est un tracé vectoriel (`src/components/brand/Logo.tsx`, tracés
dans `logoPaths.ts`, sources dans `brand/logo/c/`).

- Taille minimale : 72 px de large. Zone de protection : 1 hauteur d'x autour du logo.
- Le favicon est le disque seul ; l'icône d'application pose le logo sur un fond noir `#141414`.
- Animation : 1,4 s, `cubic-bezier(.2,.8,.2,1)`.

## 6. Grammaire du point

Le système graphique part d'un seul signe : le point, qui se décline en cercle, rencontre, intersection, carte,
trajectoire, filet et flèche. Dans l'interface, cela donne :

- `.point` : un disque vermillon de 8 px pour la sélection, la nouveauté ou ce qui attend la personne ;
- l'entrée active de la navigation, marquée par un point vermillon (barre latérale) ou par un point au-dessus de
  l'onglet (barre mobile) ;
- `.marker` : un filet vermillon de 2 px sous un mot, à la place de l'ancien surligneur ;
- `<Kicker>` : un point vermillon suivi d'un libellé en casse de phrase, au-dessus des titres de page.

Il ne doit y avoir qu'un seul point vermillon dominant par composition. Les puces et statuts secondaires sont en noir,
en gris ou dans une couleur sémantique.

## 7. Mascotte

Le poulpe en feutrine est conservé, recoloré en vermillon avec des accessoires noirs, et il n'a plus d'aura
(décision D-016). Le détail des poses est dans [docs/MASCOT.md](MASCOT.md).

On peut jouer avec lui (`src/components/Mascot.tsx`), dès qu'il mesure au moins 48 px et qu'il n'est pas figé (`still`) :

- au survol, il se penche légèrement vers la souris ;
- quand on le gratouille (va-et-vient rapide de la souris sur lui), il ferme les yeux de plaisir (rendu `wave`),
  se trémousse et laisse monter quelques points au-dessus de sa tête, vermillon ou de la couleur du texte ;
- au clic ou au tapotement sur mobile, il fait un petit bond et prend la pose `celebrate` pendant 1 seconde.

La charte ne prévoit pas ces réactions : elles reprennent la grammaire du point et restent courtes. Avec
`prefers-reduced-motion`, seule l'expression change et rien ne bouge. Le poulpe reste décoratif : il ne prend pas le
focus et rien n'est annoncé aux lecteurs d'écran.

## 8. Composants (`src/components/ui`)

La charte ne décrit pas les composants. Ceux-ci appliquent ses jetons, et les points qu'elle laisse ouverts sont
listés au § 11.

- `Button` est plat, avec des coins de 4 px, 3 hauteurs (40, 48 et 56 px) et aucune ombre. Variantes :
  - `primary` : vermillon avec texte noir ; au survol, il passe en noir avec un texte clair ;
  - `ink` : noir ;
  - `secondary` / `outline` : bordure noire de 1 px ;
  - `ghost` ;
  - `danger`.

  Sans variante précisée, un bouton `md` ou `lg` est `primary` et un bouton `sm` est `ink`, pour qu'un écran n'ait
  qu'un seul aplat vermillon.
- Les champs (`.field`, `Input`, `Textarea`, `TagInput`) ont des coins de 4 px et un filet gris 300. Au focus, ce
  filet passe en noir de 2 px (1 px de bordure plus 1 px intérieur).
- `.chip` a des coins de 4 px, un filet, et devient noir quand il est sélectionné.
- `Segmented`, `Checkbox` et `Tooltip` ont des coins de 4 px. Le curseur de `Toggle` devient vermillon quand
  l'interrupteur est activé.
- `Badge` mesure 12 px avec des coins de 4 px, sans aplat coloré : le ton se lit dans un point ou dans un filet.
- `Sheet` et `Modal` ont des coins de 12 px et un titre en `t-h3`, sans ombre.
- `Toast` est un bandeau noir avec un point (vermillon, succès ou erreur).
- `ListRow` / `.row` sont des lignes à filets d'au moins 56 px ; une ligne `attention` porte un point vermillon.
- `EmptyState` est aligné à gauche, avec la mascotte et un titre en `t-h4`.
- `ErrorState` a un filet carmin, une icône et le libellé « erreur ».
- `MatchRing` utilise l'accent ; `Stat` utilise `t-data`.

## 9. Navigation : quatre espaces

| Espace | Route | Contient |
|---|---|---|
| **Découvrir** | `/app/discover` | Nouvelles offres, sélection, favoris |
| **Candidatures** | `/app/apply`, `/app/apply/:id` | Dossiers prêts, validation, suivi |
| **Lumo** | `/app/lumo`, `/app/lumo/replies`, `/app/lumo/week`, `/app/interviews/:id` | Ce que Lumo fait, réponses des recruteurs, entretiens, récap de la semaine |
| **Profil** | `/app/profile`, `/app/profile/settings`, `/app/studio/:id` | CV, expériences, préférences, réglages |

Sur bureau, la barre latérale mesure 220 px (76 px repliée) et l'entrée active est marquée d'un fond gris 100 et d'un
point vermillon. Sur mobile, la barre du bas a 4 entrées, un fond plein et un point vermillon au-dessus de l'onglet
actif. Les pastilles ne comptent que des choses réelles qui attendent la personne (dossiers à valider, blocages,
réponses), jamais le nombre d'offres non vues.

## 10. Voix et ton

La charte donne la signature (« Ton avenir. À ta façon. ») et la baseline internationale, mais elle ne détaille pas le
ton rédactionnel. Les règles de l'ancien système restent donc en vigueur :

- on **tutoie** ; Lumo parle à la première personne, en une phrase, quand il a quelque chose à dire ;
- le mot « IA » n'apparaît pas dans l'interface (sauf dans les réglages et les mentions légales) ;
- on n'utilise ni emoji décoratif ni points d'exclamation en série ;
- chaque phrase correspond à un état précis des données.

| Situation (donnée) | Lumo dit |
|---|---|
| `counts.newForYou = 12` | « J'ai trouvé 12 nouvelles offres pour toi. » |
| Rien en attente, `search.active = true` | « Tout est à jour. Je continue à chercher. » |
| `toReview = 3` | « 3 dossiers sont prêts. Il ne manque que ton feu vert. » |
| Agent en pause | « Je suis en pause. Rien ne part sans toi. » |
| Semaine sans activité | « Semaine calme. C'est bien aussi. » |
| Erreur réseau | « Ça a coincé. » puis « Rien n'est perdu. Réessaie dans un instant. » |

Le hero de la landing dit « Tu choisis les offres. Lumo remplit les formulaires. ». La landing reprend le texte du
fichier de référence (§ 12), y compris « Tu valides, Lumo postule » et l'étape de démo « Lumo postule », alors que la
décision D-011 (proposée) écarte cette formule. Il faudra trancher entre les deux. L'envoi réel reste dans le produit
(D-013).

La landing suit aussi une règle de sobriété : pas de surtitre au-dessus de chaque section, pas de numéros 01/02
devant les étapes, une seule couleur par titre, et la mascotte seulement dans le hero et dans le bloc final.

## 11. Ce que la charte ne précise pas

Sur ces points, la charte v0.1 ne dit rien. L'existant a été gardé ou simplement aligné sur ses jetons, et chaque
point reste à trancher :

- **Boutons :** la charte ne montre ni leur forme, ni leurs hauteurs, ni leurs états. Les anciens boutons « touche »
  (bord de 3 px qui s'enfonce) ont été remplacés par des boutons plats à 4 px, parce que la charte interdit les
  ombres et demande des contrôles à 4 px. Les hauteurs de 40, 48 et 56 px sont celles d'avant.
- **Iconographie :** la charte n'en parle pas, et le jeu d'icônes linéaires existant (`src/components/Icon.tsx`) est
  gardé tel quel.
- **Mouvement de l'interface :** seule l'animation du logo est définie (1,4 s). Les durées de l'interface restent celles
  d'avant : `--dur-1` 120 ms (survol), `--dur-2` 180 ms (entrée de page, toast), `--dur-3` 280 ms (feuille),
  `--dur-4` 420 ms (révélation), avec la courbe `--ease-out` `cubic-bezier(.2,.8,.2,1)`, qui est aussi celle du logo.
  Tout mouvement est coupé par `prefers-reduced-motion`.
- **Feuilles et modales :** la charte ne les décrit pas. Elles reçoivent le rayon de 12 px des cartes et un filet.
- **Ton rédactionnel détaillé :** voir le § 10.
- **Documents CV :** les modèles de CV gardent leurs propres accents (par exemple `#9A3A1D` dans `shared/cvHtml.ts`).
  Ce sont des documents qui appartiennent au candidat et partent chez un recruteur ; ils ne font pas partie de
  l'interface de Lumo.
- **Captures « Application dans le produit » :** elles montrent un hero clair, alors que la règle écrite de la charte
  impose un hero noir. La landing suit pour l'instant le fichier de référence, qui a un hero clair (§ 12).

## 12. La landing : une exception volontaire

La landing (`src/pages/Landing.tsx` et `src/features/landing/`) reproduit exactement le fichier
`brand/landing/lumo-landing.html`, généré au commit cc8a190 : hero clair sur blanc cassé, conteneur de 1200 px (marges de 40 px comprises), coins
arrondis (boutons « touche » de 14 px, cartes de 16 à 24 px), carte mise en avant pleine en vermillon dans le
carrousel, pas de bandeau DISCOVER. CONNECT. GROW. Tom a choisi ce rendu pour la landing.

Pour ne pas toucher à l'application, la landing a ses propres styles, confinés sous la classe `.lumo-landing` :

- `src/features/landing/landing.css` reprend les jetons, les règles de base et les classes typographiques de cc8a190 ;
- `tailwind.landing.config.js` est la config Tailwind de cc8a190, avec `important: '.lumo-landing'`, ce qui fait
  passer chaque utilitaire de la landing devant les utilitaires globaux de l'application ;
- `src/features/landing/legacyUi.tsx` contient les boutons, cases et sélecteurs de cc8a190 utilisés par la démo.

Les règles des § 2 à 6 ne s'appliquent donc pas à la landing tant que cette exception existe. Le poulpe reste
interactif (§ 7), et son rendu au repos est le même que dans le fichier.

## 13. Archive : « Warm Intelligence »

Avant cette charte, le produit suivait le système « Warm Intelligence » : fond crème Oat Milk `#F8F3E9`, encre
Espresso `#302821`, action Paprika `#EC6937` et `#B5451B`, touches Butter, Pistachio et Cherry, titres en Antonio
en capitales, interface en Jost, libellés en JetBrains Mono, et boutons « touche » à coins de 14 px. Il a été remplacé
par la décision D-006. Le document complet reste lisible dans l'historique git :

```bash
git show ffafb19:docs/BRAND.md
```
