# Lumo — charte de marque

> **Trouver un emploi ne devrait pas être un deuxième travail.**
> Tu choisis les offres. Lumo s'occupe des candidatures.

« Lumo » reste un nom de travail (`shared/brand.ts`).

## 1. Univers

Un **compagnon de carrière** à mi-chemin entre une appli lifestyle et un magazine contemporain.
Chaleureux, un peu espiègle, jamais infantile. Le produit doit sembler fait par des gens qui aiment le papier,
la typographie et les petites attentions, pas par un générateur de templates.

Mots-clés : crème et vermillon, papier, encre bordeaux, lettrage dodu, trait dessiné à la main, calme.

## 2. Palette « ember »

| Rôle | Nom | Hex | Token | Usage |
|---|---|---|---|---|
| Fond | Crème | `#F7F3EA` | `bg` / `cream` | Fond de toutes les pages (+ grain papier très léger) |
| Texte | Bordeaux | `#4A1A0E` | `ink` | Texte, traits, contours de la mascotte |
| Action | Vermillon | `#D33A0F` | `accent` | Boutons principaux, swipe « oui », accessoires de Lumo. **Texte crème dessus.** |
| Identité | Bordeaux profond | `#551B0C` | `plum` | Grands blocs d'identité (bilan, confirmation, landing) |
| Chaleur | Caramel | `#9C7233` / clair `#E7C68A` | `ochre` / `butter` | Progression, surlignages, mise en avant douce |
| Touche | Pervenche | `#B7C9F2` | `sky` | Sticker derrière la mascotte, bulles de pensée. Rare. |
| Tendresse | Argile | `#D8A69C` | `clay` | Alertes douces (les joues de Lumo sont rose `#F49AA6`) |

Règles :
- **Deux couleurs fortes par écran maximum** (en plus de crème et bordeaux).
- Vermillon = « agir ». S'il y a du vermillon partout, plus rien n'est une action.
- Pas de dégradés décoratifs, pas de glassmorphism, pas de néon, pas de violet.
- Contrastes AA vérifiés (voir `src/styles.css`). Le vermillon en texte devient `accent-ink` `#B22E0A`.
- Mode sombre : une nuit bordeaux chaude (`#1E120E`), pas du noir.

## 3. Typographie

| Usage | Police | Classe |
|---|---|---|
| Wordmark et 1 à 3 mots de marque par écran | **Bagel Fat One** | `font-wordmark` |
| Titres | **Bricolage Grotesque** (700–800, serré) | `font-display` |
| Accent éditorial (un mot par titre, max) | **Fraunces italique** | `font-serif italic` |
| Interface, corps de texte | **Inter** | `font-sans` |

Hiérarchie : un grand titre par écran, généreux, aligné à gauche. Le reste est petit et calme.
Jamais Bagel Fat One pour un paragraphe, un bouton ou un libellé.

## 4. Composition

- **Éditorial avant tout** : grands titres, filets fins, numérotation, colonnes asymétriques, beaucoup d'air.
- **Pas tout en cartes arrondies.** Alterner : listes à filets, blocs pleins de couleur (bordeaux, caramel),
  « fiches » papier avec ombre tampon (`shadow-stamp`), cartes uniquement pour les offres swipables.
- Coins : 28px pour les cartes d'offre, 14–18px pour les blocs, pilules pour les boutons. Pas plus de 3 rayons.
- Badges : 2 maximum par élément. Préférer un texte court.
- Desktop : exploiter la largeur avec des compositions en colonnes, pas des composants mobiles étirés.

## 5. Lumo, la mascotte

Un petit être tout rond et tout doux, blanc guimauve, avec de grands yeux noirs brillants, des joues roses,
un petit sourire et deux gros bras posés devant lui, comme une figurine sur ton bureau. Rendu en volume doux
(dégradés, sans contour). Le lien avec la marque passe par ses accessoires : stylo vermillon, lettres scellées
d'un cœur vermillon, papier crème, loupe caramel.
Composants : `<Mascot pose=… />` (illustration) et `<MascotMark />` (icône, lisible à 16 px).

| Pose | Moment |
|---|---|
| `explore` | Recherche d'offres, sélection du jour en préparation |
| `analyze` | Analyse d'une offre, matching, recherche entreprise |
| `prepare` | CV en cours d'adaptation |
| `write` | Lettre, réponses aux questions |
| `wait` | Dossiers prêts, attend ton feu vert |
| `send` | Envoi en cours / envoyé |
| `response` | Une réponse est arrivée |
| `celebrate` | Premier entretien, offre reçue (moments rares) |
| `blocked` | CAPTCHA, info manquante, erreur |
| `rest` | Agent en pause, plus rien à voir aujourd'hui |
| `wave` | Accueil, onboarding |
| `idle` | Par défaut |

Règles :
- **Une seule mascotte visible par écran**, et pas sur tous les écrans. Elle apparaît aux moments qui comptent :
  onboarding, chargements longs, états vides, confirmations, blocages, bilan.
- Elle ne bloque jamais une action et ne parle pas à chaque clic.
- Elle peut parler à la première personne, **en une phrase courte**, avec parcimonie.
- Taille : icône 20–32 px dans l'interface, illustration 96–220 px dans les moments clés.
- Le sticker pervenche derrière elle (`sticker`) est réservé aux moments éditoriaux (landing, bilan, onboarding).

## 6. Ton éditorial

Chaleureux, concis, légèrement malicieux, toujours professionnel. **Tutoiement.**

Écrire ce qui se passe, pas ce que c'est :
- ✗ « Optimisez votre potentiel professionnel grâce à notre IA avancée » → ✓ « Un CV adapté à chaque poste. »
- ✗ « L'IA traite actuellement vos données » → ✓ « Je prépare ton CV. »
- ✗ « Félicitations, une nouvelle étape est débloquée » → ✓ « Ton premier entretien ! »

Interdits : « révolutionner », « libérer son potentiel », « nouvelle génération », « intelligent et innovant »,
le mot **IA** dans l'interface (sauf mention légale/réglages), les emojis décoratifs, les étoiles scintillantes,
les titres marketing creux, les points d'exclamation en série.

Phrases types de Lumo :
- « J'ai repéré 8 offres pour toi. »
- « Celle-ci mérite peut-être un coup d'œil. »
- « Ton dossier pour Alan est prêt. »
- « Il me manque ta date de disponibilité. »
- « Le site demande une vérification humaine. Je te laisse la main. »
- « Rien de neuf pour l'instant. Je repasse plus tard. »

## 7. Navigation

Quatre espaces : **Découvrir · Candidatures · Activité · Profil**.
Le parcours : Découvrir → Choisir → Autoriser → Laisser Lumo travailler.
Progression et bilan vivent dans Activité ; réglages et documents dans Profil.
