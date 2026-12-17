/**
 * Lumo — the octopus, flat vector (docs/MASCOT.md).
 * One pure function draws every pose of both design directions as an SVG string (viewBox 0 0 200 200), so the product,
 * the character sheets and any export (Figma, Rive, After Effects) share a single source.
 *
 *  · 'evolution' — the existing character, matured: vermillon mantle with its drooping tip (« la mèche »), eight curled
 *    arms, black bead eyes behind round glasses (two « o » from the wordmark).
 *  · 'point'     — the radical Swiss reading: the head IS the vermillon point of « lumo● », the arms are drawn with the
 *    strokes and arcs of the letters (ink on light, off-white on dark).
 *
 * Layer ids/classes are stable (m-body, m-arms, m-face, m-eye, m-prop) so the SVG imports as a rig-ready layer stack.
 */
export type Variant = 'evolution' | 'point';
export type Tone = 'light' | 'dark' | 'mono';
export type Pose =
  | 'idle' | 'wave' | 'explore' | 'analyze' | 'prepare' | 'write'
  | 'wait' | 'send' | 'response' | 'celebrate' | 'blocked' | 'rest';
export type View = 'front' | 'threeQuarter' | 'profile' | 'back';

export const POSES: { id: Pose; fr: string; moment: string }[] = [
  { id: 'idle', fr: 'Veille', moment: 'Présence calme, rien à signaler' },
  { id: 'wave', fr: 'Bonjour', moment: 'Accueil, onboarding' },
  { id: 'explore', fr: 'Recherche d\'offres', moment: 'Collecte en cours, découverte métier' },
  { id: 'analyze', fr: 'Matching', moment: 'Lecture d\'une offre face au profil' },
  { id: 'prepare', fr: 'Organisation', moment: 'Tri des annonces, préparation du dossier' },
  { id: 'write', fr: 'CV et lettre', moment: 'Préparation d\'un CV ou d\'une lettre' },
  { id: 'wait', fr: 'Attend ta validation', moment: 'Dossier prêt, rien n\'est parti' },
  { id: 'send', fr: 'Candidature confirmée', moment: 'Seulement après confirmation réelle du site' },
  { id: 'response', fr: 'Réponse reçue', moment: 'Un recruteur a répondu' },
  { id: 'celebrate', fr: 'Entretien', moment: 'Entretien obtenu, réussite réelle' },
  { id: 'blocked', fr: 'Information manquante', moment: 'Lumo a besoin de toi' },
  { id: 'rest', fr: 'Repos', moment: 'Fin de sélection, pause' },
];

export const MASCOT_COLORS = { vermillon: '#F34225', noir: '#141414', blancCasse: '#F5F4EE', blanc: '#FFFFFF' } as const;

export type Eyes = 'open' | 'happy' | 'closed' | 'wide' | 'worried';
type Prop = 'loupe' | 'doc' | 'pen' | 'cup' | 'envelope' | 'envelopeSent' | 'envelopeOpen' | 'burst' | 'bang' | 'rings';
interface Spec {
  eyes: Eyes; gaze?: [number, number];
  hold?: Partial<Record<number, [number, number]>>; // arm index → tip position
  props?: { p: Prop; at: [number, number]; r?: number }[];
  sy?: number; tilt?: number; mouth?: boolean;
}
const SPECS: Record<Pose, Spec> = {
  idle: { eyes: 'open' },
  wave: { eyes: 'happy', mouth: true, hold: { 7: [170, 56] } },
  explore: { eyes: 'open', gaze: [3, 0], hold: { 7: [160, 82] }, props: [{ p: 'loupe', at: [166, 70] }] },
  analyze: { eyes: 'open', gaze: [-2, 1], hold: { 0: [38, 84], 7: [160, 82] }, props: [{ p: 'doc', at: [30, 66] }, { p: 'loupe', at: [166, 70] }] },
  prepare: { eyes: 'open', gaze: [-2, 1], hold: { 0: [38, 84], 7: [162, 96] }, props: [{ p: 'doc', at: [30, 66] }, { p: 'cup', at: [164, 86] }] },
  write: { eyes: 'open', gaze: [-3, 2], hold: { 0: [38, 84], 7: [150, 92] }, props: [{ p: 'doc', at: [30, 66] }, { p: 'pen', at: [146, 74] }] },
  wait: { eyes: 'open', hold: { 7: [158, 100] }, props: [{ p: 'envelope', at: [164, 88] }] },
  send: { eyes: 'happy', mouth: true, hold: { 7: [168, 46] }, props: [{ p: 'envelopeSent', at: [172, 30] }] },
  response: { eyes: 'wide', hold: { 6: [138, 104], 7: [160, 104] }, props: [{ p: 'envelopeOpen', at: [150, 92] }] },
  celebrate: { eyes: 'happy', mouth: true, sy: 1.03, hold: { 0: [30, 50], 7: [170, 50] }, props: [{ p: 'burst', at: [100, 16] }] },
  blocked: { eyes: 'worried', gaze: [0, -1], props: [{ p: 'bang', at: [166, 34] }] },
  rest: { eyes: 'closed', sy: 0.94, props: [{ p: 'rings', at: [156, 40] }] },
};

const f = (n: number) => +n.toFixed(1);

function palette(variant: Variant, tone: Tone) {
  const C = MASCOT_COLORS;
  if (tone === 'mono') return { body: C.noir, ink: C.noir, line: C.noir, face: C.blancCasse, paper: C.blanc, accent: C.noir };
  return {
    body: C.vermillon,
    ink: C.noir,
    // radical variant: arms are « letters » → ink on light, off-white on dark
    line: variant === 'point' ? (tone === 'dark' ? C.blancCasse : C.noir) : C.vermillon,
    face: C.noir,
    paper: tone === 'dark' ? C.blancCasse : C.blanc,
    accent: C.vermillon,
  };
}

/* ---------- arms ---------- */
const ARM_X = [56, 68, 80, 92, 108, 120, 132, 144];
const ARM_P = [54, 66, 78, 91, 109, 122, 134, 146]; // « point » arms spread along the disc

function armsEvolution(spec: Spec, c: ReturnType<typeof palette>, view: View) {
  const out: string[] = [];
  const xs = view === 'profile' ? ARM_X.map((x) => 70 + (x - 56) * 0.55) : ARM_X;
  xs.forEach((x, i) => {
    const dx = x - 100, dir = dx < 0 ? -1 : 1, outer = Math.abs(i - 3.5) > 2.5;
    const hold = spec.hold?.[i];
    const w = outer ? 13 : 16;
    if (hold) {
      const [hx, hy] = hold;
      out.push(`<path d="M${x} 110 Q${f(x + dir * 18)} ${f((110 + hy) / 2 + 22)} ${hx} ${hy}" fill="none" stroke="${c.line}" stroke-width="${w}" stroke-linecap="round"/>`);
      return;
    }
    const ex = x + dx * 0.95, ey = (outer ? 134 : 142) + (i % 2) * 5;
    const r = outer ? 5.5 : 6.5;
    const sw = dir > 0 ? 0 : 1; // tip curls back up, outward
    out.push(`<path d="M${x} 110 Q${f(x + dx * 0.25)} ${f(ey + 4)} ${f(ex)} ${ey} A${r} ${r} 0 1 ${sw} ${f(ex)} ${f(ey - 2 * r)}" fill="none" stroke="${c.line}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`);
  });
  return out.join('');
}

function armsPoint(spec: Spec, c: ReturnType<typeof palette>, view: View) {
  const out: string[] = [];
  const xs = view === 'profile' ? ARM_P.map((x) => 76 + (x - 46) * 0.45) : ARM_P;
  xs.forEach((x, i) => {
    const dx = x - 100, dir = dx < 0 ? -1 : 1, a = Math.abs(dx);
    const hold = spec.hold?.[i];
    if (hold) {
      const [hx, hy] = hold;
      // vertical drop then one clean arc up to the prop (a « trajectoire »)
      out.push(`<path d="M${x} 112 V122 C${x} 140 ${f(x + dir * 40)} ${f(hy + 70)} ${hx} ${hy}" fill="none" stroke="${c.line}" stroke-width="8"/>`);
      return;
    }
    const top = f(74 + Math.sqrt(Math.max(0, 54 ** 2 - dx ** 2)) - 8);
    const yv = f(142 - a * 0.32), r = f(7 + a * 0.2), sw = dir > 0 ? 0 : 1;
    out.push(`<path d="M${x} ${top} V${yv} A${r} ${r} 0 0 ${sw} ${f(x + dir * r)} ${f(yv + r)}" fill="none" stroke="${c.line}" stroke-width="8"/>`);
  });
  return out.join('');
}

/* ---------- face ---------- */
function eyes(spec: Spec, c: ReturnType<typeof palette>, variant: Variant, view: View) {
  if (view === 'back') return '';
  const [gx, gy] = spec.gaze ?? [0, 0];
  const pr = view === 'profile';
  const base: [number, number][] = variant === 'point'
    ? (pr ? [[118, 80]] : view === 'threeQuarter' ? [[90, 80], [122, 80]] : [[82, 80], [118, 80]])
    : (pr ? [[124, 92]] : view === 'threeQuarter' ? [[92, 92], [122, 92]] : [[84, 92], [114, 92]]);
  const ink = c.face;
  const out: string[] = [];
  base.forEach(([x0, y0]) => {
    const x = x0 + gx, y = y0 + gy;
    switch (spec.eyes) {
      case 'happy': out.push(`<path class="m-eye" d="M${x - 6} ${y + 2} Q${x} ${y - 6} ${x + 6} ${y + 2}" fill="none" stroke="${ink}" stroke-width="3.6" stroke-linecap="round"/>`); break;
      case 'closed': out.push(`<path class="m-eye" d="M${x - 6} ${y} Q${x} ${y + 5} ${x + 6} ${y}" fill="none" stroke="${ink}" stroke-width="3.6" stroke-linecap="round"/>`); break;
      case 'wide': out.push(`<circle class="m-eye" cx="${x}" cy="${y}" r="7.5" fill="${ink}"/><circle cx="${x + 2.4}" cy="${y - 2.4}" r="2.2" fill="${MASCOT_COLORS.blanc}"/>`); break;
      case 'worried': out.push(`<circle class="m-eye" cx="${x}" cy="${y + 1}" r="5.5" fill="${ink}"/><path d="M${x - 7} ${y - 10} L${x + 5} ${y - 13}" transform="scale(${x0 > 100 ? '-1 1' : '1 1'})" transform-origin="${x} ${y}" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`); break;
      default: out.push(`<circle class="m-eye" cx="${x}" cy="${y}" r="${variant === 'point' ? 6.5 : 6}" fill="${ink}"/>`);
    }
  });
  if (variant === 'evolution') {
    // round glasses: two « o » rings + bridge, they do not follow the gaze
    const g = base.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="12.5" fill="none" stroke="${c.ink}" stroke-width="3.4"/>`).join('');
    const bridge = base.length === 2 ? `<path d="M${base[0][0] + 12.5} ${base[0][1] - 1} Q${(base[0][0] + base[1][0]) / 2} ${base[0][1] - 5} ${base[1][0] - 12.5} ${base[1][1] - 1}" fill="none" stroke="${c.ink}" stroke-width="3.4"/>` : '';
    out.push(`<g class="m-glasses">${g}${bridge}</g>`);
  }
  if (spec.mouth) {
    const mx = view === 'profile' ? 128 : base.length === 2 ? (base[0][0] + base[1][0]) / 2 : 120;
    const my = base[0][1] + (variant === 'point' ? 16 : 18);
    out.push(`<path d="M${mx - 4} ${my} Q${mx} ${my + 4} ${mx + 4} ${my}" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`);
  }
  return `<g class="m-face">${out.join('')}</g>`;
}

/* ---------- props ---------- */
function prop(p: Prop, [x, y]: [number, number], c: ReturnType<typeof palette>) {
  const k = c.ink, pa = c.paper, v = c.accent, s = `stroke="${k}" stroke-width="2.6"`;
  switch (p) {
    case 'loupe': return `<line x1="${x - 8}" y1="${y + 9}" x2="${x - 17}" y2="${y + 18}" stroke="${k}" stroke-width="5"/><circle cx="${x}" cy="${y}" r="12" fill="${pa}" ${s.replace('2.6', '5')}/>`;
    case 'doc': return `<g transform="rotate(-8 ${x} ${y})"><rect x="${x - 14}" y="${y - 18}" width="28" height="36" fill="${pa}" ${s}/>${[0, 7, 14].map((d) => `<line x1="${x - 8}" y1="${y - 9 + d}" x2="${x + (d === 14 ? 2 : 8)}" y2="${y - 9 + d}" stroke="${k}" stroke-width="2.2"/>`).join('')}</g>`;
    case 'pen': return `<line x1="${x}" y1="${y}" x2="${x + 14}" y2="${y - 20}" stroke="${k}" stroke-width="4.5"/><circle cx="${x}" cy="${y}" r="2.4" fill="${v}"/>`;
    case 'cup': return `<rect x="${x - 9}" y="${y - 10}" width="18" height="20" fill="${pa}" ${s}/><path d="M${x + 9} ${y - 5} h4 a4 4 0 0 1 0 8 h-4" fill="none" ${s}/>`;
    case 'envelope': case 'envelopeSent': case 'envelopeOpen': {
      const flap = p === 'envelopeOpen' ? `M${x - 17} ${y - 11} L${x} ${y - 24} L${x + 17} ${y - 11}` : `M${x - 17} ${y - 11} L${x} ${y + 1} L${x + 17} ${y - 11}`;
      const seal = p === 'envelope' ? `<circle cx="${x}" cy="${y + 1}" r="4.5" fill="${pa}" stroke="${k}" stroke-width="2.4"/>` // not sent: empty ring
        : p === 'envelopeSent' ? `<circle cx="${x}" cy="${y + 1}" r="5" fill="${v}"/>` : '';
      return `<rect x="${x - 17}" y="${y - 11}" width="34" height="23" fill="${pa}" ${s}/><path d="${flap}" fill="none" ${s}/>${seal}`;
    }
    case 'burst': return [[-46, 18, 7, v], [-22, 2, 4.5, k], [0, -4, 8, v], [24, 4, 4.5, k], [46, 18, 6, v]].map(([dx, dy, r, col]) => `<circle cx="${x + +dx}" cy="${y + +dy}" r="${r}" fill="${col}"/>`).join('');
    case 'bang': return `<rect x="${x - 3.5}" y="${y - 16}" width="7" height="20" fill="${k}"/><circle cx="${x}" cy="${y + 11}" r="4" fill="${v}"/>`;
    case 'rings': return `<circle cx="${x}" cy="${y + 12}" r="4" fill="none" stroke="${k}" stroke-width="2.4"/><circle cx="${x + 10}" cy="${y}" r="5.5" fill="none" stroke="${k}" stroke-width="2.4"/><circle cx="${x + 24}" cy="${y - 14}" r="7" fill="none" stroke="${k}" stroke-width="2.4"/>`;
  }
}

/* ---------- body ---------- */
function bodyEvolution(c: ReturnType<typeof palette>, view: View) {
  if (view === 'profile')
    return `<path d="M64 112 C56 74 74 36 112 32 C146 28 172 48 172 74 C172 92 160 100 148 100 C146 108 140 114 136 116 L66 116 Z" fill="${c.body}"/>`;
  if (view === 'back')
    return `<path d="M46 112 C40 66 64 30 102 30 C140 30 164 62 156 112 Z" fill="${c.body}"/><path d="M124 34 C150 40 174 54 172 76 C170 92 156 96 148 92" fill="${c.body}"/>`;
  const shift = view === 'threeQuarter' ? 6 : 0;
  return `<path d="M${48 + shift} 114 C${40 + shift} 70 ${62 + shift} 32 ${102 + shift} 30 C${140 + shift} 28 ${172 + shift} 44 ${174 + shift} 72 C${176 + shift} 90 ${164 + shift} 98 ${152 + shift} 96 C${150 + shift} 106 ${150 + shift} 112 ${150 + shift} 116 L${50 + shift} 116 Z" fill="${c.body}"/>`;
}
function bodyPoint(c: ReturnType<typeof palette>) {
  return `<circle cx="100" cy="74" r="54" fill="${c.body}"/>`;
}

export function drawOcto({ variant = 'evolution', pose = 'idle', tone = 'light', view = 'front', title, expr, bare }: {
  variant?: Variant; pose?: Pose; tone?: Tone; view?: View; title?: string;
  /** override the eyes only (expression sheet) */ expr?: Eyes;
  /** no props, arms at rest (turnaround sheet) */ bare?: boolean;
} = {}): string {
  const base = SPECS[pose];
  const spec: Spec = bare ? { eyes: expr ?? base.eyes, sy: base.sy } : expr ? { ...base, eyes: expr, mouth: expr === 'happy' } : base;
  const c = palette(variant, tone);
  const arms = variant === 'point' ? armsPoint(spec, c, view) : armsEvolution(spec, c, view);
  const body = variant === 'point' ? bodyPoint(c) : bodyEvolution(c, view);
  const props = (spec.props ?? []).map((p) => prop(p.p, p.at, c)).join('');
  const sy = spec.sy ?? 1;
  const t = title ? `<title>${title.replace(/[<&>]/g, '')}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" ${title ? 'role="img"' : 'aria-hidden="true"'}>${t}`
    + `<g class="m-rig" transform="translate(0 ${f(176 * (1 - sy))}) scale(1 ${sy})">`
    + `<g class="m-arms">${arms}</g><g class="m-body">${body}</g>${eyes(spec, c, variant, view)}</g>`
    + `<g class="m-prop">${props}</g></svg>`;
}

/** Silhouette (one flat colour): recognition test. */
export function drawSilhouette(variant: Variant, color: string = MASCOT_COLORS.noir) {
  return drawOcto({ variant, tone: 'mono' }).replace(/#(F5F4EE|FFFFFF)/g, color).replace(/#141414/g, color);
}
