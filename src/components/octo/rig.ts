/**
 * Octo rig — pure geometry, no React. Everything the character can do is a set of numbers:
 *   - body: squash/stretch, tilt, the drooping mantle tip ("la mèche")
 *   - face: eye openness (lids), gaze, mouth shape, view (front / 3-4 / side / back)
 *   - 8 arms: each a tapered parametric curve (angle, length, bend, curl, width)
 * Poses are plain objects → they interpolate, spring, blend and export to SVG (Rive-importable layers).
 */

export const PALETTE = {
  paprika: '#D96845',
  paprikaShade: '#B9573A', // back arms, mantle underside
  paprikaLid: '#C65D3C',
  oatmeal: '#F5EFDF',
  ink: '#302B27',
  sage: '#B9C1A0',
  honey: '#EED18B',
  burgundy: '#683D46',
} as const;

export interface ArmParams {
  a: number;      // base direction in degrees (0 = right, 90 = down, 180 = left)
  L: number;      // length (viewBox units)
  bend: number;   // overall curvature (+ = clockwise)
  curl: number;   // extra curvature growing toward the tip (the octopus "hook")
  w: number;      // base width
}

export type View = 'front' | 'threeQuarter' | 'side' | 'back';
export type Mouth = 'smile' | 'soft' | 'flat' | 'o' | 'open' | 'wavy' | 'smirk' | 'none';

export interface FaceParams {
  lid: number;        // 0 = wide open, 1 = closed (upper lid coverage)
  lidTilt: number;    // − = inner corners up (worry), + = inner corners down (focus/determination)
  gazeX: number;      // −1..1
  gazeY: number;      // −1..1
  eyeScale: number;   // 1 = default
  mouth: Mouth;
  mouthOpen: number;  // 0..1 (for 'open' / 'o')
  blink: number;      // 0..1 overlay on lid
}

export interface BodyParams {
  sx: number; sy: number;  // squash & stretch
  tilt: number;            // degrees
  tip: number;             // mantle tip droop: −1 (perked up) .. 1 (fully drooped)
  lift: number;            // vertical offset (jumps)
  view: View;
}

export interface Pose { body: BodyParams; face: FaceParams; arms: ArmParams[] /* 8 */ }

export const ARM_BASES: { x: number; y: number; front: boolean }[] = [
  // back row (drawn behind the head), then front row — left to right
  { x: 64, y: 128, front: false }, { x: 84, y: 134, front: false }, { x: 112, y: 134, front: false }, { x: 132, y: 128, front: false },
  { x: 58, y: 132, front: true }, { x: 82, y: 139, front: true }, { x: 114, y: 139, front: true }, { x: 138, y: 132, front: true },
];

const rad = (d: number) => (d * Math.PI) / 180;

/** Side anchors for the outer arms: when an outer arm rises, its root slides up the flank (shoulder-like),
 *  so raised arms grow from the side of the body instead of crossing the face. */
const SIDE: Record<number, { x: number; y: number }> = { 0: { x: 58, y: 108 }, 3: { x: 140, y: 108 }, 4: { x: 50, y: 112 }, 7: { x: 148, y: 112 } };
export function armBase(i: number, p: ArmParams) {
  const b = ARM_BASES[i];
  const side = SIDE[i];
  if (!side) return b;
  const up = Math.max(0, Math.min(1, -Math.sin(rad(p.a)) * 1.4 + 0.15));
  return { x: b.x + (side.x - b.x) * up, y: b.y + (side.y - b.y) * up };
}

/** Centerline + tapered outline of one arm. Returns the SVG path, the tip point/angle (to attach props) and sucker dots. */
export function armGeometry(base: { x: number; y: number }, p: ArmParams, segments = 26) {
  const pts: { x: number; y: number; ang: number }[] = [];
  let x = base.x, y = base.y, ang = rad(p.a);
  const ds = p.L / segments;
  // bend = total degrees of uniform bending; curl = extra degrees concentrated toward the tip (∫3t² = 1).
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    pts.push({ x, y, ang });
    ang += (rad(p.bend) + rad(p.curl) * 3 * t * t) / segments;
    x += Math.cos(ang) * ds;
    y += Math.sin(ang) * ds;
  }
  const width = (t: number) => Math.max(0.9, p.w * Math.pow(1 - t, 0.85) + 0.9);
  const left: string[] = [], right: string[] = [];
  pts.forEach((pt, i) => {
    const t = i / segments;
    const w = width(t) / 2;
    const nx = -Math.sin(pt.ang), ny = Math.cos(pt.ang);
    left.push(`${(pt.x + nx * w).toFixed(2)} ${(pt.y + ny * w).toFixed(2)}`);
    right.push(`${(pt.x - nx * w).toFixed(2)} ${(pt.y - ny * w).toFixed(2)}`);
  });
  const tip = pts[pts.length - 1];
  const d = `M${left[0]} L${left.slice(1).join(' L')} Q${(tip.x + Math.cos(tip.ang) * 1.4).toFixed(2)} ${(tip.y + Math.sin(tip.ang) * 1.4).toFixed(2)} ${right[right.length - 1]} L${right.slice(0, -1).reverse().join(' L')} Z`;
  // Suckers: three small oatmeal dots on the inner (concave) side, near the tip — the graphic signature of the arms.
  const side = Math.sign(p.bend + p.curl || 1) * -1;
  const suckers = [0.55, 0.68, 0.8].map((t) => {
    const i = Math.round(t * segments);
    const pt = pts[i];
    const w = width(t) / 2 - 0.9;
    return { x: pt.x - Math.sin(pt.ang) * w * side * 0.55, y: pt.y + Math.cos(pt.ang) * w * side * 0.55, r: Math.max(0.6, width(t) * 0.16) };
  });
  return { d, tip: { x: tip.x, y: tip.y, ang: (tip.ang * 180) / Math.PI }, mid: pts[Math.round(segments * 0.6)], suckers };
}

/**
 * Head: a soft bell whose crown flows into a drooping mantle tip ("la mèche") on the right — the silhouette
 * signature: readable at 16px, works in monochrome, and it reacts (perks up when curious, droops when resting).
 */
export function headPath(b: BodyParams) {
  const t = b.tip; // −1 (perked) .. 1 (fully drooped)
  const lx = 160 + t * 3, ly = 90 + t * 12;   // lowest point of the hanging mantle tip
  const kx = 147, ky = 92 + t * 4;            // where the tip folds back into the head
  if (b.view === 'back') {
    return `M50 128 C42 100 52 52 98 46 C128 42 152 54 ${lx - 2} ${ly - 20} C${lx + 2} ${ly - 8} ${lx} ${ly} ${lx - 6} ${ly + 2} C${lx - 11} ${ly + 3} ${kx + 2} ${ky + 2} ${kx} ${ky} C150 106 150 120 146 130 C116 144 80 144 50 128 Z`;
  }
  if (b.view === 'side') {
    return `M62 130 C50 110 54 62 92 50 C122 42 150 52 ${lx + 2} ${ly - 22} C${lx + 6} ${ly - 8} ${lx + 2} ${ly} ${lx - 4} ${ly + 2} C${lx - 9} ${ly + 3} ${kx} ${ky + 2} ${kx - 2} ${ky} C146 108 144 122 138 132 C114 142 84 142 62 130 Z`;
  }
  return `M50 128 C42 100 52 52 98 46 C128 42 152 54 ${lx - 2} ${ly - 20} C${lx + 2} ${ly - 8} ${lx} ${ly} ${lx - 6} ${ly + 2} C${lx - 11} ${ly + 3} ${kx + 2} ${ky + 2} ${kx} ${ky} C150 106 150 120 146 130 C116 144 80 144 50 128 Z`;
}

/** Face anchor per view (the face slides with the turn; hidden from the back). */
export function faceAnchor(view: View) {
  switch (view) {
    case 'threeQuarter': return { cx: 86, cy: 102, eyeGap: 28, visible: true, squeeze: 0.86 };
    case 'side': return { cx: 68, cy: 102, eyeGap: 0, visible: true, squeeze: 0.7 };
    case 'back': return { cx: 96, cy: 102, eyeGap: 34, visible: false, squeeze: 1 };
    default: return { cx: 96, cy: 102, eyeGap: 34, visible: true, squeeze: 1 };
  }
}

/** The three "freckles" (chromatophore spots) on the upper-left of the head — a quiet, constant identity mark. */
export const FRECKLES = [ { x: 68, y: 72, r: 2.6 }, { x: 77, y: 64, r: 1.8 }, { x: 64, y: 82, r: 1.5 } ];

export function mouthPath(m: Mouth, cx: number, cy: number, open: number) {
  switch (m) {
    case 'smile': return { d: `M${cx - 6} ${cy} Q${cx} ${cy + 6} ${cx + 6} ${cy}`, fill: false };
    case 'soft': return { d: `M${cx - 4.5} ${cy + 1} Q${cx} ${cy + 3.5} ${cx + 4.5} ${cy + 1}`, fill: false };
    case 'flat': return { d: `M${cx - 4} ${cy + 1.5} L${cx + 4} ${cy + 1.5}`, fill: false };
    case 'smirk': return { d: `M${cx - 4} ${cy + 2} Q${cx + 1} ${cy + 4} ${cx + 6} ${cy - 1}`, fill: false };
    case 'wavy': return { d: `M${cx - 6} ${cy + 2} Q${cx - 3} ${cy} ${cx} ${cy + 2} T${cx + 6} ${cy + 2}`, fill: false };
    case 'o': return { d: `M${cx} ${cy - 1 - open * 2} a${2.4 + open} ${3 + open * 1.5} 0 1 0 0.01 0 Z`, fill: true };
    case 'open': return { d: `M${cx - 6} ${cy} Q${cx} ${cy + 6 + open * 5} ${cx + 6} ${cy} Q${cx} ${cy + 2} ${cx - 6} ${cy} Z`, fill: true };
    default: return { d: '', fill: false };
  }
}

/* ───────── interpolation ───────── */
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function lerpArm(a: ArmParams, b: ArmParams, t: number): ArmParams {
  return { a: lerp(a.a, b.a, t), L: lerp(a.L, b.L, t), bend: lerp(a.bend, b.bend, t), curl: lerp(a.curl, b.curl, t), w: lerp(a.w, b.w, t) };
}
export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    body: { sx: lerp(a.body.sx, b.body.sx, t), sy: lerp(a.body.sy, b.body.sy, t), tilt: lerp(a.body.tilt, b.body.tilt, t), tip: lerp(a.body.tip, b.body.tip, t), lift: lerp(a.body.lift, b.body.lift, t), view: t < 0.5 ? a.body.view : b.body.view },
    face: { lid: lerp(a.face.lid, b.face.lid, t), lidTilt: lerp(a.face.lidTilt, b.face.lidTilt, t), gazeX: lerp(a.face.gazeX, b.face.gazeX, t), gazeY: lerp(a.face.gazeY, b.face.gazeY, t), eyeScale: lerp(a.face.eyeScale, b.face.eyeScale, t), mouth: t < 0.5 ? a.face.mouth : b.face.mouth, mouthOpen: lerp(a.face.mouthOpen, b.face.mouthOpen, t), blink: lerp(a.face.blink, b.face.blink, t) },
    arms: a.arms.map((arm, i) => lerpArm(arm, b.arms[i], t)),
  };
}
