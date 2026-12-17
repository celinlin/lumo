# Lumo — la pieuvre en feutrine

Lumo is the octopus that does the job search with you. It is a needle-felted plush: a **vermillon (#F34225)** wool
mantle with a soft drooping tip (« la mèche »), eight short arms with round curled tips and glossy black bead eyes.

> **Nouvelle identité (décembre 2026, D-016).** Le poulpe en feutrine est conservé à la demande de la fondatrice et
> recoloré pour la DA Swiss : feutre tangerine → vermillon #F34225, accessoires jaunes (loupe, étoile, tasse) → noir
> #141414, plus d'aura dorée (pas de dégradé). Recoloration : `python3 scripts/brand/recolor-octo.py <src> <dst>` sur
> les rendus d'origine (historique git). Deux pistes vectorielles plates (« évolution » et « point ») restent des
> propositions : `src/components/mascot/draw.ts`, planches dans `brand/mascot/` et `brand/visuels/09-*`.

## One character, three outputs

| Output | Where | How |
|---|---|---|
| **Studio renders** (default everywhere) | `public/octo/<pose>.webp` (560 px) and `<pose>-s.webp` (200 px), app icons, favicon | Blender Cycles: real wool fibres (hair particles), subsurface felt, soft-box lighting, shadow catcher |
| Live 3D (opt-in, `<Mascot live>`) | hero spots that want pointer-following eyes | three.js (`src/components/octo3d`): same rig, fuzz shells instead of fibres, lazy-loaded chunk |
| Flat vector (legacy) | `src/components/octo/*` | kept for the `/marque` sheets and tiny monochrome uses |

All three come from **one rig**: `src/components/octo3d/model.ts` (geometry) and `poses3d.ts` (poses). Blender doesn't
model the character again; it imports each pose as glTF and dresses it.

## Pipeline

```bash
# 1. export every pose of the rig to GLB (three.js in headless Chromium)
node scripts/octo3d/export-glb.mjs /tmp/octo-glb

# 2. studio render (Blender as a Python module: pip install bpy pillow)
python scripts/blender/render.py /tmp/octo-glb /tmp/octo-renders "" 800 64

# 3. app assets: WebP poses, icons, favicon
python scripts/blender/export.py /tmp/octo-renders
```

Times on 4 CPU cores: about 3 minutes per pose at 800 px / 64 samples, so about 40 minutes for all 12. For quick
previews, use 512 px / 24 samples (about 30 s per pose) and `scripts/blender/compose.py` to lay them out on oatmeal.

## Poses

`idle` veille · `wave` bonjour · `explore` cherche (loupe) · `analyze` analyse (fiche + loupe) · `prepare` prépare
(fiche, stylo, tasse) · `write` rédige · `wait` attend ton accord (enveloppe tendue, **never shown as sent**) ·
`send` envoyé (enveloppe levée) · `response` réponse ! · `celebrate` entretien (étoile + cœur) · `blocked` besoin de
toi · `rest` repos.

The UI maps product states onto these poses in `src/components/Mascot.tsx` and `src/components/Agent.tsx`.

## Look rules

- **Colour**: felt `#F25A14`, fibres `#FF7424`, cheeks `#F2877A`, freckles `#F39A78`, eyes `#120E0C` with a coat.
  Props use the brand palette: oatmeal, burgundy, honey, sage.
- **Aura**: golden, lighter than the body (`.octo-aura` in `src/styles.css`), so the orange stands out in front of it.
  It breathes slowly (4.2 s) and is off with reduced motion.
- **Light**: one big key soft box at the upper left (the only shadow caster), a weak warm fill, a pale rim from behind
  for the glowing edge. Reflections only show the soft boxes, so the eyes stay deep black with a crisp highlight.
- **Face**: features sit on top of the wool like sewn beads. No eyebrows, no teeth, no text on the character.
- **Never**: animate the folder as approved, show a sent state before a real confirmation, or recolour the character
  outside the palette.

Not produced here: `.riv` (Rive) and After Effects files.
