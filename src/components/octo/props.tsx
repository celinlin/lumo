import { PALETTE as P } from './rig';

/**
 * Objects the octopus handles. Flat editorial shapes in the brand palette (oatmeal paper, honey, sage, burgundy),
 * thin ink details, no gradients. Every prop is placed at an arm tip (x, y) so it moves with the arm.
 */
type Pt = { x: number; y: number; ang?: number };
const T = (p: Pt, rot = 0, dx = 0, dy = 0, s = 1) => `translate(${p.x + dx} ${p.y + dy}) rotate(${rot}) scale(${s})`;
const line = { stroke: P.ink, strokeWidth: 1.4, strokeLinecap: 'round' as const, fill: 'none' };

export function JobCard({ at, rot = 0, s = 1, tint = P.honey, dx = 0, dy = 0, id }: { at: Pt; rot?: number; s?: number; tint?: string; dx?: number; dy?: number; id?: string }) {
  return (
    <g transform={T(at, rot, dx, dy, s)} id={id}>
      <rect x="-13" y="-17" width="26" height="34" rx="3.5" fill={P.oatmeal} stroke={P.ink} strokeWidth="1.3" />
      <rect x="-13" y="-17" width="26" height="9" rx="3.5" fill={tint} />
      <rect x="-13" y="-11" width="26" height="3" fill={tint} />
      <path d="M-8 -1 H6 M-8 4 H8 M-8 9 H2" {...line} strokeWidth="1.2" />
    </g>
  );
}

export function Magnifier({ at, rot = 0, s = 1, dx = 0, dy = 0 }: { at: Pt; rot?: number; s?: number; dx?: number; dy?: number }) {
  return (
    <g transform={T(at, rot, dx, dy, s)}>
      <path d="M0 0 L9 9" stroke={P.burgundy} strokeWidth="4" strokeLinecap="round" />
      <circle cx="-6" cy="-6" r="8.5" fill={P.oatmeal} fillOpacity="0.55" stroke={P.ink} strokeWidth="2" />
      <path d="M-10 -8 a5 5 0 0 1 4 -4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.9" />
    </g>
  );
}

export function Pen({ at, rot = 0, s = 1, dx = 0, dy = 0 }: { at: Pt; rot?: number; s?: number; dx?: number; dy?: number }) {
  return (
    <g transform={T(at, rot, dx, dy, s)}>
      <rect x="-2.4" y="-22" width="4.8" height="20" rx="2.4" fill={P.burgundy} />
      <rect x="-2.6" y="-7" width="5.2" height="2" fill={P.honey} />
      <path d="M-2.2 -2 L0 4 L2.2 -2 Z" fill={P.honey} stroke={P.ink} strokeWidth="0.8" strokeLinejoin="round" />
    </g>
  );
}

export function Resume({ at, rot = 0, s = 1, dx = 0, dy = 0, edits = false }: { at: Pt; rot?: number; s?: number; dx?: number; dy?: number; edits?: boolean }) {
  return (
    <g transform={T(at, rot, dx, dy, s)}>
      <rect x="-18" y="-23" width="36" height="46" rx="2" fill={P.oatmeal} stroke={P.ink} strokeWidth="1.3" />
      <rect x="-13" y="-18" width="14" height="4" rx="1.5" fill={P.ink} />
      <path d="M-13 -9 H12 M-13 -4 H10 M-13 3 H12 M-13 8 H6 M-13 15 H11" {...line} strokeWidth="1.1" />
      <rect x="-14" y="1" width="28" height="9.5" rx="1.5" fill={P.sage} opacity="0.75" />
      {edits && <path d="M5 -10 q4 -3 8 0" stroke={P.paprika} strokeWidth="1.6" fill="none" strokeLinecap="round" />}
    </g>
  );
}

export function Folder({ at, rot = 0, s = 1, dx = 0, dy = 0, checked = false }: { at: Pt; rot?: number; s?: number; dx?: number; dy?: number; checked?: boolean }) {
  return (
    <g transform={T(at, rot, dx, dy, s)}>
      <path d="M-22 -14 h14 l4 4 h26 v26 a2 2 0 0 1 -2 2 h-40 a2 2 0 0 1 -2 -2 Z" fill={P.honey} stroke={P.ink} strokeWidth="1.3" strokeLinejoin="round" />
      <rect x="-17" y="-18" width="30" height="24" rx="1.5" fill={P.oatmeal} stroke={P.ink} strokeWidth="1.1" transform="rotate(-4)" />
      <path d="M-12 -12 H6 M-12 -7 H2" {...line} strokeWidth="1" transform="rotate(-4)" />
      <path d="M-22 -6 h44 v22 a2 2 0 0 1 -2 2 h-40 a2 2 0 0 1 -2 -2 Z" fill={P.honey} stroke={P.ink} strokeWidth="1.3" strokeLinejoin="round" />
      {/* the approval checkbox — stays EMPTY until the user approves */}
      <rect x="9" y="2" width="9" height="9" rx="2" fill={P.oatmeal} stroke={P.ink} strokeWidth="1.4" />
      {checked && <path d="M10.8 6.6 l2.3 2.3 l4 -4.6" stroke={P.paprika} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
    </g>
  );
}

export function Envelope({ at, rot = 0, s = 1, dx = 0, dy = 0, open = false }: { at: Pt; rot?: number; s?: number; dx?: number; dy?: number; open?: boolean }) {
  return (
    <g transform={T(at, rot, dx, dy, s)}>
      {open && (
        <g>
          <rect x="-12" y="-20" width="24" height="20" rx="1.5" fill={P.oatmeal} stroke={P.ink} strokeWidth="1.1" />
          <path d="M-8 -14 H8 M-8 -9 H4" {...line} strokeWidth="1" />
          <rect x="-8" y="-6" width="10" height="3" rx="1.2" fill={P.sage} />
        </g>
      )}
      <rect x="-16" y="-10" width="32" height="21" rx="2" fill={P.oatmeal} stroke={P.ink} strokeWidth="1.3" />
      <path d={open ? 'M-16 -10 L0 -22 L16 -10' : 'M-16 -10 L0 2 L16 -10'} fill={open ? P.oatmeal : 'none'} stroke={P.ink} strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="0" cy={open ? -1 : 2} r="3.2" fill={P.burgundy} />
    </g>
  );
}

export function Laptop({ at, rot = 0, s = 1, dx = 0, dy = 0 }: { at: Pt; rot?: number; s?: number; dx?: number; dy?: number }) {
  return (
    <g transform={T(at, rot, dx, dy, s)}>
      <rect x="-20" y="-26" width="40" height="26" rx="2.5" fill={P.burgundy} />
      <rect x="-16.5" y="-22.5" width="33" height="19" rx="1" fill={P.oatmeal} />
      <path d="M-12 -18 H4 M-12 -13 H10 M-12 -8 H6" {...line} strokeWidth="1" />
      <rect x="6" y="-19" width="7" height="5" rx="1" fill={P.paprika} />
      <path d="M-25 0 H25 l-3 4 H-22 Z" fill={P.ink} />
    </g>
  );
}

export function Notes({ at, rot = 0, s = 1, dx = 0, dy = 0 }: { at: Pt; rot?: number; s?: number; dx?: number; dy?: number }) {
  return (
    <g transform={T(at, rot, dx, dy, s)}>
      <rect x="-11" y="-11" width="22" height="22" rx="1.5" fill={P.sage} transform="rotate(-8)" />
      <rect x="-11" y="-11" width="22" height="22" rx="1.5" fill={P.honey} transform="rotate(5) translate(3 -3)" />
      <path d="M-5 -6 H8 M-5 -1 H6 M-5 4 H4" {...line} strokeWidth="1.1" transform="rotate(5) translate(3 -3)" />
    </g>
  );
}

export function Cup({ at, rot = 0, s = 1, dx = 0, dy = 0 }: { at: Pt; rot?: number; s?: number; dx?: number; dy?: number }) {
  return (
    <g transform={T(at, rot, dx, dy, s)}>
      <g className="octo-steam" stroke={P.ink} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.5">
        <path d="M-4 -16 q-3 -4 0 -8 q3 -4 0 -8" /><path d="M3 -15 q-3 -4 0 -8" />
      </g>
      <path d="M-9 -12 h18 v12 a6 6 0 0 1 -6 6 h-6 a6 6 0 0 1 -6 -6 Z" fill={P.oatmeal} stroke={P.ink} strokeWidth="1.3" />
      <path d="M9 -8 a4.5 4.5 0 0 1 0 9" stroke={P.ink} strokeWidth="1.3" fill="none" />
      <rect x="-9" y="-7" width="18" height="3.4" fill={P.burgundy} />
    </g>
  );
}

/** A document with an empty slot: "one piece of information is missing". */
export function MissingDoc({ at, rot = 0, s = 1, dx = 0, dy = 0 }: { at: Pt; rot?: number; s?: number; dx?: number; dy?: number }) {
  return (
    <g transform={T(at, rot, dx, dy, s)}>
      <rect x="-16" y="-20" width="32" height="40" rx="2" fill={P.oatmeal} stroke={P.ink} strokeWidth="1.3" />
      <path d="M-11 -14 H10 M-11 -9 H7" {...line} strokeWidth="1.1" />
      <rect x="-11" y="-3" width="22" height="9" rx="1.5" fill="none" stroke={P.paprika} strokeWidth="1.4" strokeDasharray="2.4 2" />
      <path d="M-11 12 H9" {...line} strokeWidth="1.1" />
    </g>
  );
}

/** Small cut-paper confetti (rectangles and circles), used only for real milestones. */
export function Confetti({ seed = 0 }: { seed?: number }) {
  const bits = [
    { x: 40, y: 34, r: -24, c: P.honey, k: 'r' }, { x: 160, y: 30, r: 28, c: P.sage, k: 'r' }, { x: 58, y: 16, c: P.burgundy, k: 'c' },
    { x: 140, y: 12, r: -12, c: P.paprika, k: 'r' }, { x: 176, y: 58, c: P.honey, k: 'c' }, { x: 24, y: 64, c: P.sage, k: 'c' }, { x: 100, y: 8, r: 40, c: P.honey, k: 'r' },
  ];
  return (
    <g className="octo-confetti">
      {bits.map((b, i) => (b.k === 'r'
        ? <rect key={i} x={b.x - 4.5} y={b.y - 2} width="9" height="4" rx="1.5" fill={b.c} transform={`rotate(${(b.r || 0) + seed * 7} ${b.x} ${b.y})`} />
        : <circle key={i} cx={b.x} cy={b.y} r="2.8" fill={b.c} />))}
    </g>
  );
}
