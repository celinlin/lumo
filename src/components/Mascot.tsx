import clsx from 'clsx';
import { useId } from 'react';

/**
 * Lumo — the companion. A soft, round little being (think mochi, not ghost) with a vermilion scout's
 * neckerchief: it goes out, scouts the market and comes back with things for you.
 * Drawn as an editorial 2D doodle: cream body, hand-drawn bordeaux outline, rosy cheeks, two dot eyes.
 * One base silhouette, readable down to 20px; poses add a prop + an expression, never a new character.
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
  write: { eyes: 'focus', mouth: 'smile' },
  wait: { eyes: 'up', mouth: 'smile' },
  send: { eyes: 'happy', mouth: 'open' },
  response: { eyes: 'wide', mouth: 'o' },
  celebrate: { eyes: 'happy', mouth: 'open' },
  blocked: { eyes: 'dots', mouth: 'wobble' },
  rest: { eyes: 'closed', mouth: 'smile' },
};

const INK = 'rgb(var(--ink))';
const BODY = '#FFFCF6';
const CHEEK = '#EFA79A';
const ACCENT = 'rgb(var(--iris))';

function EyesSvg({ kind }: { kind: Eyes }) {
  const L = 66, R = 94, Y = 82;
  switch (kind) {
    case 'happy':
      return <g fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round"><path d={`M${L - 5} ${Y + 2} Q${L} ${Y - 5} ${L + 5} ${Y + 2}`} /><path d={`M${R - 5} ${Y + 2} Q${R} ${Y - 5} ${R + 5} ${Y + 2}`} /></g>;
    case 'closed':
      return <g fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round"><path d={`M${L - 5} ${Y} Q${L} ${Y + 4} ${L + 5} ${Y}`} /><path d={`M${R - 5} ${Y} Q${R} ${Y + 4} ${R + 5} ${Y}`} /></g>;
    case 'focus':
      return <g><circle cx={L} cy={Y + 1} r="4.2" fill={INK} /><circle cx={R} cy={Y + 1} r="4.2" fill={INK} /><path d={`M${L - 6} ${Y - 4} L${L + 5} ${Y - 3}`} stroke={BODY} strokeWidth="5" /><path d={`M${R - 5} ${Y - 3} L${R + 6} ${Y - 4}`} stroke={BODY} strokeWidth="5" /></g>;
    case 'wide':
      return <g><circle cx={L} cy={Y} r="6" fill={INK} /><circle cx={R} cy={Y} r="6" fill={INK} /><circle cx={L + 2} cy={Y - 2} r="1.8" fill="#fff" /><circle cx={R + 2} cy={Y - 2} r="1.8" fill="#fff" /></g>;
    case 'side':
      return <g className="mascot-eyes"><circle cx={L + 3} cy={Y} r="4.8" fill={INK} /><circle cx={R + 3} cy={Y} r="4.8" fill={INK} /><circle cx={L + 4.5} cy={Y - 1.6} r="1.4" fill="#fff" /><circle cx={R + 4.5} cy={Y - 1.6} r="1.4" fill="#fff" /></g>;
    case 'up':
      return <g className="mascot-eyes"><circle cx={L + 1} cy={Y - 2} r="4.8" fill={INK} /><circle cx={R + 1} cy={Y - 2} r="4.8" fill={INK} /><circle cx={L + 2.2} cy={Y - 4} r="1.4" fill="#fff" /><circle cx={R + 2.2} cy={Y - 4} r="1.4" fill="#fff" /></g>;
    default:
      return <g className="mascot-eyes"><circle cx={L} cy={Y} r="4.8" fill={INK} /><circle cx={R} cy={Y} r="4.8" fill={INK} /><circle cx={L + 1.6} cy={Y - 1.6} r="1.4" fill="#fff" /><circle cx={R + 1.6} cy={Y - 1.6} r="1.4" fill="#fff" /></g>;
  }
}

function MouthSvg({ kind }: { kind: Mouth }) {
  const p = { fill: 'none', stroke: INK, strokeWidth: 2.6, strokeLinecap: 'round' as const };
  switch (kind) {
    case 'open': return <path d="M74 94 Q80 102 86 94 Z" fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />;
    case 'flat': return <path d="M76 96 L84 96" {...p} />;
    case 'wobble': return <path d="M73 97 Q76.5 94 80 97 T87 97" {...p} />;
    case 'o': return <ellipse cx="80" cy="97" rx="3" ry="3.6" fill={INK} />;
    default: return <path d="M74 94 Q80 100 86 94" {...p} />;
  }
}

/** Props that tell what Lumo is doing. Kept to 1–2 simple objects per pose. */
function Props({ pose }: { pose: Pose }) {
  const s = { stroke: INK, strokeWidth: 2.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (pose) {
    case 'write':
      return (
        <g>
          <path d="M44 132 L110 128 L114 150 L46 154 Z" fill="#FBF6EA" {...s} />
          <path d="M56 138 L98 136 M57 144 L88 142.5" {...s} strokeWidth="2" opacity=".55" />
          <g className="mascot-pen"><path d="M112 104 L126 132" stroke={ACCENT} strokeWidth="6" strokeLinecap="round" /><path d="M125.5 131 L128 137" {...s} /></g>
        </g>
      );
    case 'prepare':
      return (
        <g className="mascot-bob-prop">
          <rect x="102" y="86" width="34" height="44" rx="3" fill="#FBF6EA" {...s} transform="rotate(8 119 108)" />
          <g transform="rotate(8 119 108)"><rect x="108" y="92" width="14" height="5" rx="2" fill={ACCENT} /><path d="M108 104 L130 104 M108 111 L128 111 M108 118 L124 118" {...s} strokeWidth="2" opacity=".6" /></g>
        </g>
      );
    case 'analyze':
      return (
        <g className="mascot-bob-prop">
          <circle cx="112" cy="96" r="13" fill="rgb(var(--sky) / .45)" {...s} strokeWidth="3" />
          <path d="M121 106 L134 122" {...s} strokeWidth="5" />
        </g>
      );
    case 'explore':
      return <path d="M24 150 Q60 158 96 150 T150 146" fill="none" {...s} strokeWidth="2.2" strokeDasharray="1 7" opacity=".7" />;
    case 'wait':
      return (
        <g className="mascot-think">
          <path d="M112 34 Q112 22 126 22 L142 22 Q154 22 154 34 Q154 46 142 46 L128 46 L120 54 L121 45 Q112 43 112 34 Z" fill="rgb(var(--sky))" {...s} strokeWidth="2.2" />
          <circle cx="123" cy="34" r="2.4" fill={INK} /><circle cx="133" cy="34" r="2.4" fill={INK} /><circle cx="143" cy="34" r="2.4" fill={INK} />
        </g>
      );
    case 'send':
      return (
        <g className="mascot-fly">
          <path d="M116 60 L148 60 L148 82 L116 82 Z" fill="#FBF6EA" {...s} />
          <path d="M116 60 L132 73 L148 60" fill="none" {...s} />
          <circle cx="132" cy="74" r="4" fill={ACCENT} />
          <path d="M104 66 L96 66 M106 74 L94 74 M104 82 L98 82" {...s} strokeWidth="2" opacity=".5" />
        </g>
      );
    case 'response':
      return (
        <g>
          <g transform="rotate(-6 80 132)"><path d="M58 120 L102 120 L102 146 L58 146 Z" fill="#FBF6EA" {...s} /><path d="M58 120 L80 135 L102 120" fill="none" {...s} /><circle cx="80" cy="136" r="4.5" fill={ACCENT} /></g>
          <g className="mascot-notice" {...s} strokeWidth="2.6"><path d="M50 40 L44 32" /><path d="M58 34 L56 24" /><path d="M110 34 L112 24" /><path d="M118 40 L124 32" /></g>
        </g>
      );
    case 'celebrate':
      return (
        <g className="mascot-confetti">
          <rect x="30" y="30" width="8" height="4" rx="1.5" fill={ACCENT} transform="rotate(-25 34 32)" />
          <rect x="124" y="26" width="8" height="4" rx="1.5" fill="rgb(var(--ochre))" transform="rotate(30 128 28)" />
          <circle cx="44" cy="18" r="3" fill="rgb(var(--sky))" />
          <rect x="112" y="12" width="7" height="4" rx="1.5" fill="rgb(var(--sky))" transform="rotate(-10 115 14)" />
          <circle cx="136" cy="50" r="2.6" fill={ACCENT} />
        </g>
      );
    case 'blocked':
      return (
        <g>
          <path className="mascot-drop" d="M116 56 Q122 66 116 70 Q110 66 116 56 Z" fill="rgb(var(--sky))" {...s} strokeWidth="2" />
          <path d="M40 146 C50 132, 62 160, 70 142 C76 128, 88 160, 96 144 C102 132, 112 156, 120 146" fill="none" {...s} strokeWidth="2.4" />
        </g>
      );
    case 'rest':
      return (
        <g className="mascot-zz" fill={INK} fontFamily="Fraunces, Georgia, serif" fontStyle="italic" fontWeight="600">
          <text x="112" y="44" fontSize="18">z</text>
          <text x="126" y="30" fontSize="13">z</text>
        </g>
      );
    default:
      return null;
  }
}

/** Arm shapes per pose. Left arm (viewer's left) mostly rests; right arm acts. */
function Arms({ pose }: { pose: Pose }) {
  const s = { fill: BODY, stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const };
  const left =
    pose === 'celebrate' ? <ellipse cx="22" cy="84" rx="7.5" ry="12" transform="rotate(-30 22 84)" {...s} className="mascot-arm-l" />
    : pose === 'explore' ? <ellipse cx="46" cy="70" rx="12" ry="7" transform="rotate(-14 46 70)" {...s} />
    : pose === 'rest' ? null
    : <ellipse cx="24" cy="112" rx="7" ry="11" transform="rotate(22 24 112)" {...s} />;
  const right =
    pose === 'celebrate' || pose === 'wave' ? <ellipse cx="138" cy="84" rx="7.5" ry="12" transform="rotate(30 138 84)" {...s} className="mascot-arm-r" />
    : pose === 'write' ? <ellipse cx="112" cy="126" rx="9" ry="7" {...s} />
    : pose === 'prepare' || pose === 'analyze' ? <ellipse cx="120" cy="112" rx="9" ry="7" transform="rotate(-20 120 112)" {...s} />
    : pose === 'send' ? <ellipse cx="130" cy="92" rx="11" ry="7" transform="rotate(-28 130 92)" {...s} />
    : pose === 'response' ? <ellipse cx="106" cy="130" rx="8" ry="6.5" {...s} />
    : pose === 'rest' ? null
    : <ellipse cx="136" cy="112" rx="7" ry="11" transform="rotate(-22 136 112)" {...s} />;
  const leftHold = pose === 'response' ? <ellipse cx="54" cy="130" rx="8" ry="6.5" {...s} /> : null;
  return <>{left}{right}{leftHold}</>;
}

export function Mascot({ pose = 'idle', size = 160, className, label, still, sticker }: { pose?: Pose; size?: number; className?: string; label?: string; still?: boolean; sticker?: boolean }) {
  const gid = useId().replace(/:/g, '');
  const face = FACE[pose];
  const resting = pose === 'rest';
  // Body: a soft dome with a gently flattened base; resting = melted, wider and lower.
  const body = resting
    ? 'M20 140 C18 112, 40 84, 80 84 C120 84, 142 112, 140 140 C124 148, 36 148, 20 140 Z'
    : 'M22 134 C17 100, 34 52, 80 50 C126 52, 143 100, 138 134 C120 145, 40 145, 22 134 Z';
  const faceShift = resting ? 'translate(0 34)' : 'translate(0 6)';
  return (
    <svg width={size} height={size} viewBox="0 0 160 160" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      className={clsx('mascot overflow-visible', !still && `mascot--${pose}`, className)}>
      <defs>
        <radialGradient id={`b${gid}`} cx="38%" cy="30%" r="75%">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset=".7" stopColor={BODY} />
          <stop offset="1" stopColor="#F1E7DA" />
        </radialGradient>
      </defs>
      {sticker && <path d="M8 96 C4 50, 40 10, 86 12 C132 14, 158 50, 154 96 C150 140, 112 158, 76 156 C34 154, 11 136, 8 96 Z" fill="rgb(var(--sky))" />}
      <ellipse cx="80" cy={resting ? 148 : 144} rx={resting ? 62 : 48} ry="5" fill={INK} opacity=".12" />
      <g className="mascot-body">
        <path d={body} fill={`url(#b${gid})`} stroke={INK} strokeWidth="3.2" strokeLinejoin="round" />
        {/* scout's neckerchief — the brand mark */}
        {!resting && (
          <g>
            <path d="M28 116 C54 126, 106 126, 132 116 L133 123 C106 134, 54 134, 27 123 Z" fill={ACCENT} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
            <path d="M96 127 L108 143 L90 136 Z" fill={ACCENT} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          </g>
        )}
        {resting && <path d="M30 128 C60 134, 100 134, 130 128" fill="none" stroke={ACCENT} strokeWidth="5" strokeLinecap="round" />}
        <g transform={faceShift}>
          <ellipse cx="55" cy="95" rx="8" ry="5" fill={CHEEK} opacity=".75" />
          <ellipse cx="105" cy="95" rx="8" ry="5" fill={CHEEK} opacity=".75" />
          <EyesSvg kind={face.eyes} />
          <MouthSvg kind={face.mouth} />
        </g>
        <Arms pose={pose} />
      </g>
      <Props pose={pose} />
    </svg>
  );
}

/** Tiny head-and-scarf mark for icons, nav and favicons (readable at 16–32px). */
export function MascotMark({ size = 28, mood = 'dots', className, label }: { size?: number; mood?: 'dots' | 'happy' | 'closed' | 'wide'; className?: string; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d="M5 55 C3 33, 14 13, 32 13 C50 13, 61 33, 59 55 C48 61, 16 61, 5 55 Z" fill="#FFFCF6" stroke="rgb(var(--ink))" strokeWidth="3.4" strokeLinejoin="round" />
      <path d="M6 46 C22 53, 42 53, 58 46 L59 52 C42 60, 22 60, 5 52 Z" fill="rgb(var(--iris))" stroke="rgb(var(--ink))" strokeWidth="2.6" strokeLinejoin="round" />
      <ellipse cx="15" cy="39" rx="4" ry="2.6" fill="#EFA79A" />
      <ellipse cx="49" cy="39" rx="4" ry="2.6" fill="#EFA79A" />
      {mood === 'happy' ? (
        <g fill="none" stroke="rgb(var(--ink))" strokeWidth="3" strokeLinecap="round"><path d="M20 34 Q24 29 28 34" /><path d="M36 34 Q40 29 44 34" /></g>
      ) : mood === 'closed' ? (
        <g fill="none" stroke="rgb(var(--ink))" strokeWidth="3" strokeLinecap="round"><path d="M20 33 Q24 36 28 33" /><path d="M36 33 Q40 36 44 33" /></g>
      ) : (
        <g fill="rgb(var(--ink))"><circle cx="24" cy="33" r={mood === 'wide' ? 4.4 : 3.6} /><circle cx="40" cy="33" r={mood === 'wide' ? 4.4 : 3.6} /></g>
      )}
    </svg>
  );
}
