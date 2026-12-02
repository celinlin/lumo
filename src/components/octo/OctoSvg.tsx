import { useId, type ReactNode } from 'react';
import { ARM_BASES, FRECKLES, PALETTE, armBase, armGeometry, faceAnchor, headPath, mouthPath, type Pose } from './rig';

export type OctoTone = 'color' | 'mono' | 'reverse';
/** felt = soft plush volume + fuzzy edges + fibre texture (default ≥ 48px); flat = clean vector (icons, print). */
export type OctoMaterial = 'felt' | 'flat';

/** Prop renderer: receives the tips of the 8 arms (to hold objects exactly where the arms end). */
export type PropsLayer = (tips: { x: number; y: number; ang: number }[]) => ReactNode;

/**
 * Pure SVG render of a pose. Layer ids are stable (head, eye-l, lid-l, mouth, arm-1…arm-8) so the file imports
 * into Rive/After Effects as a ready-to-rig layer stack. The face sits above the felt layer so eyes stay crisp.
 */
export function OctoSvg({ pose, size = 160, tone = 'color', material, back, front, title, className, groundShadow = true }: {
  pose: Pose; size?: number; tone?: OctoTone; material?: OctoMaterial; back?: PropsLayer; front?: PropsLayer; title?: string; className?: string; groundShadow?: boolean;
}) {
  const uid = useId().replace(/[:]/g, '');
  const mono = tone !== 'color';
  const felt = (material ?? (size >= 48 ? 'felt' : 'flat')) === 'felt';
  const C = {
    body: tone === 'mono' ? PALETTE.ink : tone === 'reverse' ? PALETTE.oatmeal : PALETTE.paprika,
    light: tone === 'mono' ? '#4A433D' : tone === 'reverse' ? '#FFFFFF' : '#EC8A64',
    shade: tone === 'mono' ? '#4A433D' : tone === 'reverse' ? '#E5DCC6' : PALETTE.paprikaShade,
    deep: tone === 'mono' ? '#1E1A17' : tone === 'reverse' ? '#D8CCB2' : '#A44B31',
    lid: tone === 'mono' ? PALETTE.ink : tone === 'reverse' ? PALETTE.oatmeal : PALETTE.paprika,
    eye: tone === 'reverse' ? PALETTE.ink : tone === 'mono' ? PALETTE.oatmeal : '#1C1816',
    eyeHi: tone === 'mono' ? PALETTE.ink : '#FFFFFF',
    feature: tone === 'mono' ? PALETTE.oatmeal : PALETTE.ink,
    sucker: tone === 'mono' ? '#6B625A' : tone === 'reverse' ? '#CFC4AC' : '#F3C9B5',
    freckle: tone === 'mono' ? '#4A433D' : tone === 'reverse' ? '#DCD1B9' : '#C2573A',
  };
  const { body: b, face: f } = pose;
  const arms = pose.arms.map((p, i) => ({ i, base: ARM_BASES[i], geo: armGeometry(armBase(i, p), p) }));
  const tips = arms.map((a) => a.geo.tip);
  const fa = faceAnchor(b.view);
  const cx = fa.cx + f.gazeX * 2.5;
  const cy = fa.cy + f.gazeY * 2;
  const eyeR = { rx: 6 * f.eyeScale * (fa.squeeze < 1 ? 0.92 : 1), ry: 8.2 * f.eyeScale };
  const lid = Math.min(1, f.lid + f.blink * (1 - f.lid));
  const eyes = b.view === 'side' ? [cx] : [cx - (fa.eyeGap * fa.squeeze) / 2, cx + (fa.eyeGap * fa.squeeze) / 2];
  const m = mouthPath(f.mouth, cx + (b.view === 'side' ? -4 : 0), cy + 16, f.mouthOpen);
  const ox = 100, oy = 140; // squash pivot: where the head sits on its arms
  const bodyT = `translate(0 ${-b.lift}) rotate(${b.tilt} ${ox} ${oy}) translate(${ox} ${oy}) scale(${b.sx} ${b.sy}) translate(${-ox} ${-oy})`;
  const armT = `translate(0 ${-b.lift * 0.55})`;
  const fill = (kind: 'body' | 'shade') => (felt ? `url(#${kind === 'body' ? 'g' : 'gs'}${uid})` : kind === 'body' ? C.body : C.shade);

  const armEl = (a: (typeof arms)[number]) => (
    <g key={a.i} id={`arm-${a.i + 1}`}>
      <path d={a.geo.d} fill={a.base.front ? fill('body') : fill('shade')}
        stroke={a.base.front && !mono ? (felt ? C.deep : C.shade) : 'none'} strokeOpacity={felt ? 0.35 : 1} strokeWidth={a.base.front ? 1.1 : 0} strokeLinejoin="round" paintOrder="stroke" />
      {!mono && a.base.front && a.geo.suckers.map((s, k) => <circle key={k} cx={s.x} cy={s.y} r={s.r * 1.05} fill={C.sucker} opacity={0.95} />)}
    </g>
  );

  return (
    <svg width={size} height={size} viewBox="0 0 200 200" className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} overflow="visible">
      {felt && (
        <defs>
          {/* soft plush volume: light from the top-left, warm shadow bottom-right */}
          <radialGradient id={`g${uid}`} cx="0.36" cy="0.28" r="0.85">
            <stop offset="0" stopColor={C.light} />
            <stop offset="0.55" stopColor={C.body} />
            <stop offset="1" stopColor={C.deep} />
          </radialGradient>
          <radialGradient id={`gs${uid}`} cx="0.4" cy="0.3" r="0.9">
            <stop offset="0" stopColor={C.body} />
            <stop offset="1" stopColor={C.deep} />
          </radialGradient>
          {/* felt: fuzzy edges (displacement) + fibre grain (fine noise multiplied in) */}
          <filter id={`felt${uid}`} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={size > 140 ? 2.6 : 1.8} xChannelSelector="R" yChannelSelector="G" result="fuzzy" />
            <feTurbulence type="fractalNoise" baseFrequency="1.15" numOctaves="2" seed="3" result="fibre" />
            <feColorMatrix in="fibre" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.18  0 0 0 0 0.12  0 0 0 -0.55 0.3" result="fibreA" />
            <feComposite in="fibreA" in2="fuzzy" operator="in" result="grain" />
            <feMerge><feMergeNode in="fuzzy" /><feMergeNode in="grain" /></feMerge>
          </filter>
          <filter id={`blur${uid}`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5" /></filter>
        </defs>
      )}
      {groundShadow && <ellipse cx="100" cy={176 - Math.min(10, b.lift * 0.2)} rx={58 - Math.min(14, b.lift * 0.3)} ry="5.5" fill={PALETTE.ink} opacity={mono ? 0.12 : felt ? 0.18 : 0.1} filter={felt ? `url(#blur${uid})` : undefined} />}
      {back?.(tips)}
      <g id="character" filter={felt ? `url(#felt${uid})` : undefined}>
        <g id="arms-back" transform={armT}>{arms.filter((a) => !a.base.front).map(armEl)}</g>
        <g id="body" transform={bodyT}>
          <path id="head" d={headPath(b)} fill={fill('body')} />
          {b.view !== 'back' && <path d={`M${146 + b.tip * 2} ${70 + b.tip * 14} C${150 + b.tip * 3} ${80 + b.tip * 12} ${146} ${92} ${144} 102`} fill="none" stroke={C.deep} strokeWidth="3" strokeLinecap="round" opacity={felt ? 0.35 : 0.55} />}
          <g id="freckles">{FRECKLES.map((s, k) => <circle key={k} cx={s.x + (b.view === 'side' ? -6 : 0)} cy={s.y} r={s.r} fill={C.freckle} opacity={felt ? 0.75 : 1} />)}</g>
        </g>
        <g id="arms-front" transform={armT}>{arms.filter((a) => a.base.front).map(armEl)}</g>
      </g>
      {/* crisp face above the felt (eyes are glossy beads sewn on) */}
      {fa.visible && (
        <g id="face" transform={bodyT}>
          {eyes.map((x, k) => {
            const tilt = (k === 0 ? 1 : -1) * f.lidTilt * 9;
            const top = cy - eyeR.ry - 1;
            const lidY = top + (eyeR.ry * 2 + 2) * lid;
            const clip = `lid${uid}${k}`;
            return (
              <g key={k} id={k === 0 ? 'eye-l' : 'eye-r'}>
                <defs><clipPath id={clip}><ellipse cx={x} cy={cy} rx={eyeR.rx} ry={eyeR.ry} /></clipPath></defs>
                <ellipse cx={x} cy={cy} rx={eyeR.rx} ry={eyeR.ry} fill={C.eye} />
                <ellipse id={k === 0 ? 'pupil-hi-l' : 'pupil-hi-r'} cx={x - 1.8 + f.gazeX * 1.4} cy={cy - 3 + f.gazeY} rx={1.5} ry={2.1} fill={C.eyeHi} opacity={0.85} />
                {lid > 0.02 && (
                  <path id={k === 0 ? 'lid-l' : 'lid-r'} clipPath={`url(#${clip})`} fill={felt ? fill('body') : C.lid}
                    d={`M${x - eyeR.rx - 2} ${top - 4} L${x + eyeR.rx + 2} ${top - 4} L${x + eyeR.rx + 2} ${lidY + tilt} L${x - eyeR.rx - 2} ${lidY - tilt} Z`} />
                )}
              </g>
            );
          })}
          {m.d && <path id="mouth" d={m.d} fill={m.fill ? C.feature : 'none'} stroke={C.feature} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
        </g>
      )}
      {front?.(tips)}
    </svg>
  );
}
