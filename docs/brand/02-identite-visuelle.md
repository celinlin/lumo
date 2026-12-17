# Lumo — Identité visuelle (recherche)

> Sprint 1 · Brand Foundations · version 0.1 · statut : **3 directions de logo à arbitrer**.
> Fichiers : `brand/logo/{a,b,c}/` (SVG vectorisés + PNG transparents 2400 px), `brand/logo/icons/` (1024 px), `brand/tokens/`.
> Régénérer : `python3 scripts/brand/logos.py && node scripts/brand/export-png.cjs` · contrastes : `python3 scripts/brand/contrast.py`.

Direction artistique validée : **SWISS DESIGN × LIFESTYLE × DIGITAL PRODUCT**. La sophistication vient de la justesse des choix, pas de l'accumulation d'effets.

---

## 1. Logo — trois directions

Toutes les versions sont des **tracés vectorisés** (aucune police requise pour les afficher). Elles sont construites sur la même unité : hauteur d'x = 100, graisse = 22 (B et C).

### Direction A — Swiss Wordmark
`brand/logo/a/lumo-a-noir.svg`

- **Dessin :** Inter Display SemiBold (licence SIL OFL, usage commercial et modification autorisés), minuscules, approche resserrée de −3,5 % de l'em. Le point est le seul élément vermillon.
- **Pourquoi :** c'est la réponse la plus directement suisse. Neutre, lisible partout, déployable immédiatement.
- **Limite :** le dessin appartient à une police libre que n'importe qui peut composer. Il est peu protégeable et peu distinctif sans le point. Pour être propriétaire, il faudra ajuster les lettres à la main.

### Direction B — Custom Lettering
`brand/logo/b/lumo-b-noir.svg`

- **Dessin :** lettres géométriques monolinéaires dessinées sur mesure (fût du l coupé net, bol du u en demi-cercle parfait, o circulaire). **Signature : le u et le m partagent un même fût.** Deux lettres qui se rencontrent et deviennent une forme, c'est la mise en matching dessinée dans le nom.
- **Pourquoi :** c'est un dessin propriétaire, sans dépendance à une licence, avec une singularité qu'on découvre en deuxième lecture (la logique Nothing : un seul détail, parfaitement tenu).
- **Limite :** la ligature disparaît à petite taille, sous 24 px de haut environ. La version compacte doit donc s'en passer.

### Direction C — Motion Identity *(recommandation du studio)*
`brand/logo/c/lumo-c-noir.svg` · animé : `brand/logo/c/lumo-c-anime.svg`

- **Dessin :** les lettres de B, sans ligature. **Le point final devient un disque vermillon de la taille du o.** Le cercle vide, c'est la possibilité ; le disque plein, c'est la rencontre. `o●`
- **Mouvement :** le disque naît à l'intérieur du o, grossit, roule vers la droite avec un léger écrasement et se pose (1,4 s, `cubic-bezier(.2,.8,.2,1)`). Version immobile en *reduced motion*.
- **Pourquoi :**
  1. **Reconnaissable sans logo.** Un disque vermillon seul suffit à signer une affiche, une carte ou une notification.
  2. **Il devient le système graphique.** Le point se décline en puce, en curseur de sélection, en indicateur de match, en avatar et en favicon (§ 6).
  3. **Il porte le mouvement du produit.** Découvrir (le cercle vide), connecter (le disque qui sort et se pose), grandir (le disque qui s'agrandit).
- **Limites :** le disque pèse lourd à côté du mot et demande de la place à droite. Sur un fond vermillon, il disparaît : on passe alors en monochrome noir. Enfin, le brief demande d'explorer le point sans le considérer comme validé ; c'est donc **ta décision**.

### Option hybride
Les lettres de C, avec la ligature u–m de B gardée uniquement pour les très grands formats (affichage, signalétique). C'est un détail qui se découvre de près, à décider après C.

### Comparaison

| Critère | A | B | C |
|---|---|---|---|
| Lisibilité à 16 px | ●●● | ●●○ | ●●○ |
| Singularité / mémorisation | ●○○ | ●●○ | ●●● |
| Propriété du dessin | ●○○ | ●●● | ●●● |
| Potentiel d'animation | ●○○ | ●●○ | ●●● |
| Génère un système graphique | ●○○ | ●●○ | ●●● |
| Mise en œuvre immédiate | ●●● | ●●○ | ●●○ |

### À faire après le choix
Les tracés B et C sont construits géométriquement. Avant la version finale, un ou une dessinatrice de caractères doit faire les **corrections optiques** : amincir les jonctions arc/fût du m et du u, débordements du o, équilibre des espaces. Le logo final ne sera produit qu'après validation (brief § 9).

## 2. Logo — système (s'applique à la direction retenue)

| Élément | Règle |
|---|---|
| **Logo principal** | Wordmark horizontal `lumo.`, noir + point vermillon sur clair ; blanc + point vermillon sur sombre. |
| **Logo secondaire** | Wordmark monochrome (noir ou blanc), pour les supports à une couleur et les fonds vermillon. |
| **Lockup signature** | Wordmark + « Ton avenir. À ta façon. » en Inter Medium, aligné sur la ligne de base, à gauche, espacé de 1 × hauteur d'x. Version internationale : DISCOVER. CONNECT. GROW. |
| **Version compacte / monogramme** | A : `l.` · B : `l.` · C : `o●` puis `●` seul sous 32 px. Fichiers dans `brand/logo/icons/`. |
| **App icon** | Fond noir #141414, monogramme centré sur 56 % du carré. Coins arrondis par le système d'exploitation, jamais dans le fichier. |
| **Favicon** | C : disque vermillon sur transparent (16, 32, 48 px). A/B : `l.` sur noir. |
| **Avatar réseaux** | Même composition que l'app icon, dans un cercle de sécurité de 80 %. |
| **Zone de protection** | **1 hauteur d'x** sur les quatre côtés, mesurée sur le wordmark à la taille d'usage. |
| **Taille minimale** | Wordmark : 72 px de large à l'écran, 18 mm à l'impression. En dessous, on passe au monogramme (min. 16 px / 5 mm). |
| **Grille de construction** | Hauteur d'x 100 · ascendante 152 · graisse 22 · approche 18 · rayon du u 52 · rayon des arches du m 42 · o 51 (+1 de débordement). Point B : r 13 · Point C : r 51. |
| **Alignement** | Le wordmark s'aligne sur la colonne gauche de la grille par le fût du l, et sur la ligne de base du texte voisin. |

### Usages interdits
Déformer ou étirer · changer l'approche · colorer les lettres en vermillon avec le point en noir · point d'une autre couleur que vermillon, noir ou blanc · ajouter ombre, contour, dégradé, effet 3D · placer sur une photo chargée sans zone calme · écrire « Lumo » en capitales dans un logo · utiliser ® avant l'enregistrement · recomposer le logo avec une police · enfermer le wordmark dans une forme décorative.

## 3. Couleur

Quatre couleurs validées, aucune autre couleur de marque. Contrastes calculés selon WCAG 2.1 (`brand/tokens/contrast.json`).

| | HEX | RGB | CMJN *indicatif* ⚑ | Rôle |
|---|---|---|---|---|
| **Vermillon** | `#F34225` | 243 66 37 | 0 73 85 5 · Pantone le plus proche à tester sur épreuve (pistes : 172 C, Warm Red C) | Signature : point, sélection, moments forts, mascotte, campagnes |
| **Noir** | `#141414` | 20 20 20 | Texte : 0 0 0 92 · aplats : noir riche 40 30 30 100 | Texte, navigation, fonds sombres, wordmark |
| **Blanc cassé** | `#F5F4EE` | 245 244 238 | 0 0 3 4 · ou papier naturel non couché | Fond principal, éditorial, présentations |
| **Blanc** | `#FFFFFF` | 255 255 255 | papier | Surfaces, documents, zones de respiration |

Les valeurs CMJN sont des conversions mathématiques : elles **doivent être validées par l'imprimeur** sur le papier réel. Le vermillon est hors gamut CMJN standard et sera plus terne en quadrichromie : prévoir un ton direct pour les supports clés.

### Proportions
**Blanc cassé / blanc ≈ 60 % · Noir ≈ 30 % · Vermillon ≤ 10 %.** Le vermillon est rare, donc il compte. Exception assumée : les campagnes et les affiches peuvent passer en fond vermillon plein, avec la typographie en noir.

### Contrastes vérifiés

| Texte / fond | Ratio | Verdict | Usage |
|---|---|---|---|
| Noir sur blanc cassé | 16,72 | AAA | Texte courant |
| Blanc cassé sur noir | 16,72 | AAA | Texte courant en sombre |
| **Noir sur vermillon** | **4,93** | **AA** | **Boutons principaux et aplats vermillon : le texte est toujours noir** |
| Vermillon sur noir | 4,93 | AA | Texte vermillon autorisé sur fond sombre |
| Blanc sur vermillon | 3,74 | grand texte seulement | Titres ≥ 24 px (ou 19 px gras), jamais de petit texte |
| Vermillon sur blanc cassé | 3,39 | grand texte / UI | Point, icônes, bordures de sélection, titres ≥ 24 px. **Jamais de petit texte** |
| Vermillon sur blanc | 3,74 | grand texte / UI | Idem |
| Gris 600 `#55544F` sur blanc cassé | 6,89 | AA | Texte secondaire |
| Gris 500 `#6F6E68` sur blanc cassé | 4,64 | AA | Texte tertiaire, légendes (minimum) |
| Gris 400 `#97968F` sur noir | 6,21 | AA | Texte secondaire en sombre |

**Liens en clair :** noir, soulignés d'un filet vermillon de 2 px (le filet est décoratif, le texte reste à 16,7:1).
⚑ **Option à valider :** un « Vermillon Ink » `#C3301A` (5,07:1 sur blanc cassé) pour du petit texte vermillon en clair. C'est une teinte fonctionnelle, pas une cinquième couleur de marque. Proposition par défaut : ne pas l'utiliser.

### Associations
**Autorisées :** noir sur blanc cassé · blanc cassé sur noir · noir sur vermillon · point vermillon sur noir ou blanc cassé · vermillon sur noir.
**Interdites :** blanc ou blanc cassé en petit texte sur vermillon · vermillon en petit texte sur clair · vermillon sur photo sans zone calme · vermillon et une couleur sémantique d'erreur côte à côte · plus d'un aplat vermillon par écran d'interface.

### Gris fonctionnels (teinte chaude, issue du blanc cassé)
`50 #F5F4EE` · `100 #E9E8E1` · `200 #DCDBD4` · `300 #C2C1BA` · `400 #97968F` · `500 #6F6E68` · `600 #55544F` · `700 #3A3A37` · `800 #262624` · `900 #141414`.
Filets : 200 en clair, 700 en sombre. Désactivé : texte 400 sur 100 (en clair), signalé aussi par la forme et le curseur, pas seulement par la couleur.

### Couleurs sémantiques (interface uniquement)
Elles ne servent qu'en texte, icône ou filet, toujours accompagnées d'une icône et d'un libellé, jamais en grand aplat. L'erreur est un carmin, volontairement plus froid et plus sombre que le vermillon : **le vermillon ne signifie jamais « erreur »**.

| | Clair (sur blanc cassé) | Sombre (sur noir) |
|---|---|---|
| Succès | `#1E6B45` · 5,87 | `#5CC28C` · 8,38 |
| Erreur | `#B0182F` · 6,32 | `#FF7A8A` · 7,37 |
| Avertissement | `#8A5300` · 5,74 | `#F2B53C` · 10,04 |
| Information | `#2356A8` · 6,42 | `#8DB4FF` · 8,86 |

### Light / dark mode
Le mode sombre n'est pas une inversion : fond **noir #141414**, surfaces gris 800, texte blanc cassé, vermillon inchangé (4,93:1 sur noir, donc utilisable en texte). Le hero de la landing est toujours noir, quel que soit le mode.

## 4. Typographie

**Neue Montreal** (Pangram Pangram) si une licence desktop + web + app est achetée ⚑. Sinon **Inter** (SIL OFL), avec **Inter Display** pour les tailles ≥ 32 px. Une seule famille, aucun serif. Le système ci-dessous est calibré sur Inter. Avec Neue Montreal, l'approche des titres sera réduite d'environ 1 %, ce qui reste à vérifier sur épreuves.

| Style | Graisse | Desktop | Mobile | Interligne | Approche | Usage |
|---|---|---|---|---|---|---|
| Display XL | Medium 500 | 144 | 64 | 0,92 | −4 % | Hero, affiches, une idée par écran |
| Display L | Medium 500 | 96 | 48 | 0,95 | −3,5 % | Ouvertures de section, campagnes |
| H1 | Medium 500 | 64 | 36 | 1,00 | −3 % | Titre d'écran |
| H2 | Medium 500 | 44 | 28 | 1,05 | −2 % | Section |
| H3 | SemiBold 600 | 28 | 22 | 1,15 | −1 % | Bloc, carte d'offre (poste) |
| H4 | SemiBold 600 | 20 | 18 | 1,25 | −0,5 % | Sous-bloc, entreprise |
| Body L | Regular 400 | 20 | 18 | 1,50 | −0,5 % | Chapô, texte éditorial |
| Body M | Regular 400 | 17 | 16 | 1,55 | −0,2 % | Texte courant (16 px minimum sur mobile) |
| Body S | Regular 400 | 14 | 14 | 1,50 | 0 | Métadonnées, aide |
| Caption | Regular 400 | 12 | 12 | 1,40 | +0,2 % | Légendes, mentions, sources |
| Label | Medium 500 | 13 | 13 | 1,20 | +0,5 % | Étiquettes, filtres, onglets (casse phrase) |
| Button | Medium 500 | 16 | 16 | 1,00 | 0 | Boutons |
| Data | Medium 500, chiffres tabulaires `tnum` | 32 | 24 | 1,00 | −2 % | Chiffres, dates, compteurs |

**Règles de composition :**
- La graisse vient du contraste de taille, pas du gras : les grands titres sont en Medium, jamais en Bold ou Black.
- Retours à la ligne écrits à la main dans les titres (`Ton avenir.⏎À ta façon.`), jamais de mot isolé en fin de paragraphe.
- Alignement à gauche, fer à gauche, drapeau à droite. Pas de justification, pas de centrage sauf le hero de la landing.
- Capitales réservées à la baseline DISCOVER. CONNECT. GROW. (approche +4 %).
- Chiffres tabulaires pour tout ce qui se compare (salaires, dates, compteurs).
- Pas de faux gras ni de faux italique : on ne charge que les graisses 400, 500 et 600.

## 5. Grille et composition

| | Colonnes | Marges | Gouttières | Contenu max |
|---|---|---|---|---|
| Desktop ≥ 1280 | 12 | 64 | 24 | 1312 |
| Tablette 768–1279 | 8 | 32 | 20 | — |
| Mobile < 768 | 4 | 20 | 16 | — |

- **Base 4 px, rythme 8 px.** Espacements : 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 · 128 · 192.
- **Asymétrie par défaut :** titre sur 7 colonnes, texte sur 4, une colonne vide entre les deux. La symétrie est réservée aux moments de focus (carte centrale du carrousel, confirmation).
- **L'espace négatif est un élément** : au moins 1/3 de la surface vide sur une affiche ou une slide.
- **Rayons :** 0 pour les surfaces éditoriales et les affiches · 4 px pour les champs · 12 px pour les cartes d'offre · 999 px seulement pour les éléments en forme de point (puces, avatars, toggles). Pas de cartes très arrondies.
- **Ombres :** aucune ombre diffuse. La profondeur vient de la perspective (carrousel) ou d'un filet de 1 px.

## 6. Langage graphique — la grammaire du point

Chaque forme vient du logo et a une raison d'être. On n'ajoute aucune forme abstraite décorative.

| Forme | Origine | Sens | Usages |
|---|---|---|---|
| **Le point ●** | Le point final (C : disque de la taille du o) | « Ici, maintenant, pour toi. » Une possibilité devenue réelle. | Sélection active, indicateur de nouveauté, curseur de la Career Map, favicon, puce de liste, signature d'affiche |
| **Le cercle ○** | Le o | Une possibilité encore ouverte | États non sélectionnés, étapes futures, métiers à découvrir |
| **La rencontre ○●** | o + point | Deux éléments qui se reconnaissent : le matching | Écran de match réciproque, invitation, couverture de présentation |
| **L'intersection** | Cercle et disque qui se chevauchent ; la lentille commune en noir | Ce que deux profils ont en commun | Match Breakdown (zone commune = points de correspondance), visuels de campagne « rencontre » |
| **La carte ▭** | Format affiche 4:5 | Une opportunité à saisir en un regard | Offres, coverflow, swipe, posts sociaux, newsletter |
| **La trajectoire ◠** | Arches du m et bol du u (rayons 42 et 52) | Un chemin qui change de direction | Career Map (embranchements en arcs, jamais en zigzag), transitions de scroll |
| **Le filet —** | Graisse divisée par 11 (2 px à 100 px d'x) | Ordre, structure suisse | Séparateurs, tableaux, soulignement des liens |
| **La flèche →** | Filet + angle de 45° | Direction, prochaine étape | CTA, navigation de carrousel, « prochaine étape » du dashboard |

**Règles :** un seul point vermillon dominant par composition · les formes s'alignent sur la grille · trajectoires en arcs de cercle de rayons tirés du logo · aucune forme ne remplit un vide « pour décorer ».

## 7. Ce qui reste pour la suite du Sprint 1
Après le choix de la direction :
1. Corrections optiques et logo final.
2. Brand book complet en 30 sections (Figma + PDF), avec iconographie, direction photo, ton rédactionnel et applications.
3. Pistes de refonte de la mascotte (Sprint 4 selon ton plan, mais deux esquisses peuvent être présentées plus tôt).
