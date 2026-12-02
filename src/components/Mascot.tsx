import clsx from 'clsx';
import { useId } from 'react';

/**
 * Lumo — the companion. A soft, round, marshmallow-white little being with big glossy eyes,
 * rosy cheeks and two chubby arms resting in front of it. Rendered in soft 2D volume (gradients,
 * no outline) so it reads as a tactile object, like a small figurine on your desk.
 * Brand ties come from its props: vermilion pen, letters sealed with a vermilion heart, caramel paper.
 * One silhouette, readable down to 16px; poses change the arms, the eyes and one prop — never the character.
 */
export type Pose =
  | 'idle' | 'explore' | 'analyze' | 'prepare' | 'write' | 'wait'
  | 'send' | 'response' | 'celebrate' | 'blocked' | 'rest' | 'wave';

type Eyes = 'dots' | 'happy' | 'closed' | 'wide' | 'focus' | 'side' | 'up';
type Mouth = 'smile' | 'open' | 'flat' | 'wobble' | 'o';

const FACE: Record<Pose, { eyes: Eyes; mouth: Mouth }> = {
  idle: { eyes: 'dots', mouth: 'smile' },
  wave: { eyes: 'happy', mouth: 'open' },
  explore: { eyes: 'side', mouth: 'smile' },
  analyze: { eyes: 'focus', mouth: 'flat' },
  prepare: { eyes: 'dots', mouth: 'smile' },
  write: { eyes: 'dots', mouth: 'smile' },
  wait: { eyes: 'up', mouth: 'smile' },
  send: { eyes: 'happy', mouth: 'open' },
  response: { eyes: 'wide', mouth: 'o' },
  celebrate: { eyes: 'happy', mouth: 'open' },
  blocked: { eyes: 'dots', mouth: 'wobble' },
  rest: { eyes: 'closed', mouth: 'smile' },
};

const EYE = '#1F1716';
const FEATURE = '#3B2A27';
const ACCENT = 'rgb(var(--iris))';
const PAPER = '#FBF7EE';
const PAPER_EDGE = 'rgba(74,26,14,.18)';

function EyesSvg({ kind }: { kind: Eyes }) {
  const L = 63, R = 99, Y = 76;
  const glossy = (x: number, y: number, rx = 6.6, ry = 7.6) => (
    <g key={x}>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={EYE} />
      <ellipse cx={x - rx * 0.32} cy={y - ry * 0.38} rx={rx * 0.36} ry={ry * 0.32} fill="#fff" />
      <circle cx={x + rx * 0.35} cy={y + ry * 0.4} r={rx * 0.14} fill="#fff" opacity=".8" />
    </g>
  );
  const arc = (x: number, up: boolean) => <path key={x} d={up ? `M${x - 6} ${Y + 2} Q${x} ${Y - 6} ${x + 6} ${Y + 2}` : `M${x - 6} ${Y} Q${x} ${Y + 5} ${x + 6} ${Y}`} fill="none" stroke={EYE} strokeWidth="3.2" strokeLinecap="round" />;
  switch (kind) {
    case 'happy': return <g>{arc(L, true)}{arc(R, true)}</g>;
    case 'closed': return <g>{arc(L, false)}{arc(R, false)}</g>;
    case 'wide': return <g>{glossy(L, Y, 7.8, 9)}{glossy(R, Y, 7.8, 9)}</g>;
    case 'focus': return <g>{glossy(L, Y + 1, 6.4, 5.4)}{glossy(R, Y + 1, 6.4, 5.4)}</g>;
    case 'side': return <g className="mascot-eyes">{glossy(L + 3, Y)}{glossy(R + 3, Y)}</g>;
    case 'up': return <g className="mascot-eyes">{glossy(L + 1, Y - 3)}{glossy(R + 1, Y - 3)}</g>;
    default: return <g className="mascot-eyes">{glossy(L, Y)}{glossy(R, Y)}</g>;
  }
}

function MouthSvg({ kind }: { kind: Mouth }) {
  const p = { fill: 'none', stroke: FEATURE, strokeWidth: 2.2, strokeLinecap: 'round' as const };
  switch (kind) {
    case 'open': return <path d="M75 89 Q81 97 87 89 Z" fill={FEATURE} />;
    case 'flat': return <path d="M77 91 L85 91" {...p} />;
    case 'wobble': return <path d="M74 92 Q77.5 89 81 92 T88 92" {...p} />;
    case 'o': return <ellipse cx="81" cy="92" rx="2.8" ry="3.4" fill={FEATURE} />;
    default: return <path d="M75 89 Q81 94.5 87 89" {...p} />;
  }
}

/** Soft volume for every body part: lit from the top-left, warm grey in the shadows. */
function Defs({ id }: { id: string }) {
  return (
    <defs>
      <radialGradient id={`body${id}`} cx="40%" cy="26%" r="78%">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset=".55" stopColor="#FBF9F6" />
        <stop offset=".85" stopColor="#ECE6E0" />
        <stop offset="1" stopColor="#DCD3CB" />
      </radialGradient>
      <radialGradient id={`arm${id}`} cx="42%" cy="30%" r="80%">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset=".7" stopColor="#F6F2EE" />
        <stop offset="1" stopColor="#DDD5CD" />
      </radialGradient>
      <radialGradient id={`cheek${id}`} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#F49AA6" stopOpacity=".85" />
        <stop offset="1" stopColor="#F49AA6" stopOpacity="0" />
      </radialGradient>
      <filter id={`soft${id}`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" /></filter>
      {/* separates the white body from a cream background without drawing an outline */}
      <filter id={`edge${id}`} x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.5" stdDeviation="2.4" floodColor="#5A3A2E" floodOpacity=".22" /></filter>
      <filter id={`lift${id}`} x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="2.2" floodColor="#5A3A2E" floodOpacity=".16" /></filter>
    </defs>
  );
}

function Paper({ x, y, w = 62, h = 34, r = -4 }: { x: number; y: number; w?: number; h?: number; r?: number }) {
  return <rect x={x} y={y} width={w} height={h} rx="2" fill={PAPER} stroke={PAPER_EDGE} strokeWidth="1" transform={`rotate(${r} ${x + w / 2} ${y + h / 2})`} />;
}
function Letter({ x, y, r = 8, s = 1 }: { x: number; y: number; r?: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <rect x="0" y="0" width="36" height="24" rx="2.5" fill="#F7DCD6" stroke="rgba(139,58,43,.25)" strokeWidth="1" />
      <path d="M1 1.5 L18 14 L35 1.5" fill="none" stroke="rgba(139,58,43,.35)" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M18 17.5 C14.5 14.8, 14.2 11.5, 16.6 11 C17.4 10.8, 18 11.4, 18 12 C18 11.4, 18.6 10.8, 19.4 11 C21.8 11.5, 21.5 14.8, 18 17.5 Z" fill={ACCENT} />
    </g>
  );
}
function Pen({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`}><g className="mascot-pen">
      <rect x="-3.2" y="-30" width="6.4" height="30" rx="3.2" fill={ACCENT} />
      <rect x="-3.4" y="-9" width="6.8" height="2.4" fill="rgb(var(--ochre))" />
      <path d="M-3 0 L0 7 L3 0 Z" fill="rgb(var(--ochre))" />
      <rect x="-1.6" y="-28" width="1.4" height="14" rx=".7" fill="#fff" opacity=".45" />
    </g></g>
  );
}

/** Props that tell what Lumo is doing — 1 or 2 objects, never a scene. */
function Props({ pose, id }: { pose: Pose; id: string }) {
  switch (pose) {
    case 'write':
      return <g><Paper x={46} y={126} w={66} h={30} r={-3} /><Letter x={120} y={130} r={10} s={0.8} /></g>;
    case 'prepare':
      return (
        <g className="mascot-bob-prop">
          <Paper x={98} y={92} w={36} h={46} r={9} />
          <g transform="rotate(9 116 115)"><rect x="104" y="98" width="14" height="5" rx="2" fill={ACCENT} /><path d="M104 109 L128 109 M104 116 L126 116 M104 123 L121 123" stroke="rgba(74,26,14,.35)" strokeWidth="2" strokeLinecap="round" /></g>
        </g>
      );
    case 'analyze':
      return (
        <g className="mascot-bob-prop">
          <circle cx="114" cy="92" r="13" fill="rgb(var(--sky) / .35)" stroke="rgb(var(--ochre))" strokeWidth="3.4" />
          <circle cx="110" cy="88" r="4" fill="#fff" opacity=".55" />
          <path d="M123 102 L134 116" stroke="rgb(var(--ochre))" strokeWidth="5.5" strokeLinecap="round" />
        </g>
      );
    case 'explore':
      return <path d="M14 152 Q52 160 92 152 T152 148" fill="none" stroke="rgba(74,26,14,.35)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="1 7" />;
    case 'wait':
      return (
        <g className="mascot-think">
          <path d="M114 30 Q114 18 128 18 L144 18 Q156 18 156 30 Q156 42 144 42 L130 42 L122 50 L123 41 Q114 39 114 30 Z" fill="#fff" filter={`url(#lift${id})`} />
          <circle cx="125" cy="30" r="2.4" fill={FEATURE} /><circle cx="135" cy="30" r="2.4" fill={FEATURE} /><circle cx="145" cy="30" r="2.4" fill={FEATURE} />
        </g>
      );
    case 'send':
      return (
        <g className="mascot-fly">
          <Letter x={118} y={46} r={-14} s={0.95} />
          <path d="M108 60 L100 62 M110 69 L98 71 M110 78 L103 79" stroke="rgba(74,26,14,.3)" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'response':
      return (
        <g>
          <Letter x={60} y={120} r={-5} s={1.15} />
          <g className="mascot-notice" stroke="rgba(74,26,14,.45)" strokeWidth="2.4" strokeLinecap="round"><path d="M46 36 L40 28" /><path d="M56 30 L54 20" /><path d="M108 30 L110 20" /><path d="M118 36 L124 28" /></g>
        </g>
      );
    case 'celebrate':
      return (
        <g className="mascot-confetti">
          <rect x="26" y="26" width="9" height="4.5" rx="2" fill={ACCENT} transform="rotate(-25 30 28)" />
          <rect x="128" y="22" width="9" height="4.5" rx="2" fill="rgb(var(--ochre))" transform="rotate(30 132 24)" />
          <circle cx="44" cy="14" r="3.2" fill="rgb(var(--sky))" />
          <rect x="110" y="8" width="8" height="4.5" rx="2" fill="rgb(var(--sky))" transform="rotate(-10 114 10)" />
          <circle cx="142" cy="48" r="2.8" fill={ACCENT} />
          <circle cx="18" cy="52" r="2.4" fill="rgb(var(--lime))" />
        </g>
      );
    case 'blocked':
      return (
        <g>
          <path className="mascot-drop" d="M124 46 Q131 57 124 61 Q117 57 124 46 Z" fill="rgb(var(--sky))" />
          <path d="M44 150 C54 136, 64 162, 72 146 C78 134, 90 162, 98 148 C104 136, 114 158, 122 150" fill="none" stroke="rgb(var(--ochre))" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    case 'rest':
      return (
        <g className="mascot-zz" fill={FEATURE} fontFamily="Fraunces, Georgia, serif" fontStyle="italic" fontWeight="600">
          <text x="116" y="62" fontSize="18">z</text>
          <text x="130" y="48" fontSize="13">z</text>
        </g>
      );
    default:
      return null;
  }
}

/** Chubby arms. Default: resting in front, like the figurine on a desk. */
function Arms({ pose, id }: { pose: Pose; id: string }) {
  const f = `url(#arm${id})`;
  const fl = `url(#lift${id})`;
  const restL = <ellipse cx="38" cy="124" rx="21" ry="16" fill={f} filter={fl} />;
  const restR = <ellipse cx="126" cy="124" rx="21" ry="16" fill={f} filter={fl} />;
  switch (pose) {
    case 'rest':
      return null;
    case 'celebrate':
      return <><g transform="rotate(-28 22 74)"><ellipse className="mascot-arm-l" cx="22" cy="74" rx="12" ry="17" fill={f} filter={fl} /></g><g transform="rotate(28 142 74)"><ellipse className="mascot-arm-r" cx="142" cy="74" rx="12" ry="17" fill={f} filter={fl} /></g></>;
    case 'wave':
      return <>{restL}<g transform="rotate(28 144 78)"><ellipse className="mascot-arm-r" cx="144" cy="78" rx="12" ry="17" fill={f} filter={fl} /></g></>;
    case 'write':
      return (
        <>
          <ellipse cx="50" cy="128" rx="19" ry="15" fill={f} filter={fl} />
          <Pen x={66} y={140} r={-28} />
          {restR}
        </>
      );
    case 'explore':
      return <><ellipse cx="50" cy="56" rx="17" ry="10" transform="rotate(-12 50 56)" fill={f} filter={fl} />{restR}</>;
    case 'send':
      return <>{restL}<ellipse cx="136" cy="96" rx="17" ry="11" transform="rotate(-32 136 96)" fill={f} filter={fl} /></>;
    case 'response':
      return <><ellipse cx="50" cy="132" rx="16" ry="12" fill={f} filter={fl} /><ellipse cx="112" cy="132" rx="16" ry="12" fill={f} filter={fl} /></>;
    case 'prepare':
    case 'analyze':
      return <>{restL}<ellipse cx="124" cy="118" rx="17" ry="13" transform="rotate(-18 124 118)" fill={f} filter={fl} /></>;
    default:
      return <>{restL}{restR}</>;
  }
}

export function Mascot({ pose = 'idle', size = 160, className, label, still, sticker }: { pose?: Pose; size?: number; className?: string; label?: string; still?: boolean; sticker?: boolean }) {
  const id = useId().replace(/:/g, '');
  const face = FACE[pose];
  const resting = pose === 'rest';
  // Gumdrop body: round top, wide soft base.
  const body = resting
    ? 'M14 142 C12 112, 40 88, 82 88 C124 88, 152 112, 150 142 C130 152, 34 152, 14 142 Z'
    : 'M26 136 C20 92, 38 26, 82 24 C126 26, 144 92, 138 136 C120 148, 44 148, 26 136 Z';
  const faceT = resting ? 'translate(0 40)' : undefined;
  const behindProps = pose === 'write' || pose === 'response';
  return (
    <svg width={size} height={size} viewBox="0 0 164 164" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      className={clsx('mascot overflow-visible', !still && `mascot--${pose}`, className)}>
      <Defs id={id} />
      {sticker && <path d="M8 98 C4 52, 40 10, 88 12 C136 14, 162 52, 158 98 C154 142, 116 160, 78 158 C34 156, 11 138, 8 98 Z" fill="rgb(var(--sky))" />}
      <ellipse cx="82" cy={resting ? 150 : 146} rx={resting ? 70 : 60} ry="7" fill="#4A2A20" opacity=".16" filter={`url(#soft${id})`} />
      <g className="mascot-body">
        <path d={body} fill={`url(#body${id})`} filter={`url(#edge${id})`} />
        {/* soft rim light on the right edge for volume */}
        {!resting && <path d="M122 50 C134 74, 138 104, 134 128" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".55" filter={`url(#soft${id})`} />}
        <g transform={faceT}>
          <ellipse cx="50" cy="90" rx="12" ry="8" fill={`url(#cheek${id})`} />
          <ellipse cx="112" cy="90" rx="12" ry="8" fill={`url(#cheek${id})`} />
          <EyesSvg kind={face.eyes} />
          <MouthSvg kind={face.mouth} />
        </g>
        {behindProps && <Props pose={pose} id={id} />}
        <Arms pose={pose} id={id} />
      </g>
      {!behindProps && <Props pose={pose} id={id} />}
    </svg>
  );
}

/** Small head mark for icons, nav and favicons (readable at 16–32px). */
export function MascotMark({ size = 28, mood = 'dots', className, label }: { size?: number; mood?: 'dots' | 'happy' | 'closed' | 'wide'; className?: string; label?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <radialGradient id={`mk${id}`} cx="40%" cy="28%" r="80%"><stop offset="0" stopColor="#fff" /><stop offset=".7" stopColor="#F7F3EF" /><stop offset="1" stopColor="#D9CFC6" /></radialGradient>
      </defs>
      <path d="M5 57 C2 34, 13 9, 32 9 C51 9, 62 34, 59 57 C48 63, 16 63, 5 57 Z" fill={`url(#mk${id})`} stroke="rgba(74,26,14,.22)" strokeWidth="1.2" />
      <ellipse cx="14" cy="41" rx="5.5" ry="3.4" fill="#F49AA6" opacity=".7" />
      <ellipse cx="50" cy="41" rx="5.5" ry="3.4" fill="#F49AA6" opacity=".7" />
      {mood === 'happy' ? (
        <g fill="none" stroke={EYE} strokeWidth="3.2" strokeLinecap="round"><path d="M18 35 Q22.5 29.5 27 35" /><path d="M37 35 Q41.5 29.5 46 35" /></g>
      ) : mood === 'closed' ? (
        <g fill="none" stroke={EYE} strokeWidth="3" strokeLinecap="round"><path d="M18 34 Q22.5 37.5 27 34" /><path d="M37 34 Q41.5 37.5 46 34" /></g>
      ) : (
        <g>
          <ellipse cx="22.5" cy="33" rx={mood === 'wide' ? 4.6 : 4} ry={mood === 'wide' ? 5.4 : 4.7} fill={EYE} />
          <ellipse cx="41.5" cy="33" rx={mood === 'wide' ? 4.6 : 4} ry={mood === 'wide' ? 5.4 : 4.7} fill={EYE} />
          <circle cx="21.2" cy="31.2" r="1.4" fill="#fff" /><circle cx="40.2" cy="31.2" r="1.4" fill="#fff" />
        </g>
      )}
      <path d="M28.5 42 Q32 45.5 35.5 42" fill="none" stroke={FEATURE} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
