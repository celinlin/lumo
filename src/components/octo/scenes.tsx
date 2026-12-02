import type { ReactNode } from 'react';
import type { ArmParams, BodyParams, FaceParams, Pose } from './rig';
import { NEUTRAL_ARMS } from './poses';
import { JobCard, Magnifier, Pen, Resume, Folder, Envelope, Laptop, Notes, Cup, MissingDoc, Confetti } from './props';

/**
 * Signature poses (the brand's core moments) and the expression library.
 * A scene = a pose + optional props attached to arm tips. Arms 0–3 are the back row, 4–7 the front row.
 */
export interface Scene { pose: Pose; back?: (t: Tip[]) => ReactNode; front?: (t: Tip[]) => ReactNode }
type Tip = { x: number; y: number; ang: number };

const B = (o: Partial<BodyParams> = {}): BodyParams => ({ sx: 1, sy: 1, tilt: 0, tip: 0.35, lift: 0, view: 'front', ...o });
const F = (o: Partial<FaceParams> = {}): FaceParams => ({ lid: 0.16, lidTilt: 0, gazeX: 0, gazeY: 0, eyeScale: 1, mouth: 'none', mouthOpen: 0, blink: 0, ...o });
const A = (a: number, L: number, bend: number, curl: number, w = 13): ArmParams => ({ a, L, bend, curl, w });
/** Start from the neutral arms and override some of them. */
const arms = (o: Record<number, ArmParams>) => NEUTRAL_ARMS.map((x, i) => o[i] ?? x);

/* Reusable arm gestures */
const RAISE_R = A(-50, 52, -30, -50, 13);        // front-right arm lifted, tip toward the head
const RAISE_L = A(230, 52, 30, 50, 13);          // front-left arm lifted
const HOLD_FRONT_L = A(-70, 18, 70, 110, 13);   // front-centre arms curl up to hold an object at chest height
const HOLD_FRONT_R = A(-110, 18, -70, -110, 13);
const REACH_R = A(-20, 58, -10, -30, 13);        // reaching out to the right
const UP_R = A(-70, 56, 10, -40, 12);
const UP_L = A(250, 56, -10, 40, 12);

export type SceneName = 'neutral' | 'explorer' | 'multitasker' | 'writer' | 'matchmaker' | 'organizer' | 'approval' | 'submit' | 'messenger' | 'coach' | 'celebrate' | 'problem' | 'rest' | 'welcome' | 'gather';

export const SCENES: Record<SceneName, Scene> = {
  neutral: { pose: { body: B(), face: F(), arms: NEUTRAL_ARMS } },

  /** The Explorer — magnifying glass up to one eye, two arms fanning job cards. */
  explorer: {
    pose: { body: B({ tip: -0.4, tilt: -3 }), face: F({ lid: 0.18, gazeX: 0.7, gazeY: -0.2, mouth: 'soft' }), arms: arms({ 7: A(-30, 44, -70, -60, 13), 4: A(170, 50, -20, -40, 13), 0: A(205, 46, 10, 30, 11) }) },
    back: (t) => <><JobCard at={t[0]} rot={-18} s={0.9} tint="#B9C1A0" /></>,
    front: (t) => <><JobCard at={t[4]} rot={-10} dy={-6} /><Magnifier at={t[7]} rot={-35} dx={-4} dy={-2} s={1.05} /></>,
  },

  /** The Multitasker — laptop, pen, résumé, notes and a card, all at once, still calm. */
  multitasker: {
    pose: { body: B({ tip: 0.1 }), face: F({ lid: 0.3, gazeX: -0.6, gazeY: 0.3, mouth: 'smirk' }), arms: arms({ 4: A(140, 40, -30, -40, 13), 7: UP_R, 0: UP_L, 3: A(-40, 52, -20, -40, 11), 5: A(105, 30, -40, -40, 13), 6: A(40, 42, 20, 40, 13) }) },
    back: (t) => <><Notes at={t[0]} rot={-12} dy={-6} /><JobCard at={t[3]} rot={14} dy={-8} tint="#683D46" s={0.85} /></>,
    front: (t) => <><Laptop at={t[4]} rot={4} dx={-6} dy={10} s={0.85} /><Resume at={t[6]} rot={10} dx={8} dy={4} s={0.7} /><Pen at={t[7]} rot={20} dy={-2} /></>,
  },

  /** The Writer — leaning over the résumé, pen in hand, focused. */
  writer: {
    pose: { body: B({ tilt: 4, tip: 0.5 }), face: F({ lid: 0.42, lidTilt: 0.25, gazeX: 0.3, gazeY: 0.8, mouth: 'flat' }), arms: arms({ 6: A(30, 24, 30, 20, 13), 7: A(10, 40, 50, 40, 13) }) },
    back: () => <Resume at={{ x: 112, y: 160 }} rot={-6} s={0.78} edits />,
    front: (t) => <Pen at={t[6]} rot={-30} dx={-2} dy={6} />,
  },

  /** The Matchmaker — your profile in one arm, the job in the other, brought together. */
  matchmaker: {
    pose: { body: B({ tip: -0.2 }), face: F({ lid: 0.22, gazeY: -0.3, mouth: 'smile' }), arms: arms({ 4: A(210, 50, 40, 70, 13), 7: A(-30, 50, -40, -70, 13) }) },
    front: (t) => <><Resume at={t[4]} rot={8} dx={8} dy={-4} s={0.62} /><JobCard at={t[7]} rot={-8} dx={-8} dy={-4} s={0.9} /></>,
  },

  /** The Organizer — a neat stack in front, one duplicate flicked away. */
  organizer: {
    pose: { body: B({ tilt: -3 }), face: F({ lid: 0.35, gazeX: -0.4, gazeY: 0.6, mouth: 'soft' }), arms: arms({ 5: A(110, 32, -30, -50, 13), 3: A(-60, 54, 20, 30, 11) }) },
    back: (t) => <><JobCard at={t[3]} rot={38} dx={6} dy={-10} s={0.8} tint="#B9C1A0" /></>,
    front: () => <g>{[0, 1, 2, 3].map((i) => <JobCard key={i} at={{ x: 92 + i * 0.6, y: 164 - i * 4 }} rot={-90 + (i % 2 ? 2 : -2)} s={0.95} />)}</g>,
  },

  /** The Approval Assistant — presents the finished folder, points at the EMPTY checkbox, waits. */
  approval: {
    pose: { body: B({ tip: 0.2 }), face: F({ lid: 0.22, gazeX: 0.1, gazeY: 0.1, mouth: 'smile' }), arms: arms({ 5: HOLD_FRONT_L, 6: HOLD_FRONT_R, 7: A(-10, 46, 60, 80, 13) }) },
    front: (t) => <Folder at={{ x: (t[5].x + t[6].x) / 2, y: Math.max(t[5].y, t[6].y) + 14 }} s={1.05} />,
  },

  /** The Application Agent — after approval, releases the envelope with a confident flick. */
  submit: {
    pose: { body: B({ tilt: 6, tip: -0.2, sy: 1.03 }), face: F({ lid: 0.45, mouth: 'smirk' }), arms: arms({ 7: REACH_R }) },
    front: (t) => <g className="octo-fly"><Envelope at={t[7]} rot={-18} dx={14} dy={-10} s={0.9} /></g>,
  },

  /** The Messenger — a recruiter's reply, held open with care. */
  messenger: {
    pose: { body: B({ tip: -0.6, lift: 2 }), face: F({ lid: 0.05, eyeScale: 1.08, mouth: 'o', mouthOpen: 0.4 }), arms: arms({ 5: HOLD_FRONT_L, 6: HOLD_FRONT_R }) },
    front: (t) => <Envelope at={{ x: (t[5].x + t[6].x) / 2, y: Math.max(t[5].y, t[6].y) + 16 }} open s={1.05} />,
  },

  /** The Interview Coach — notes, a company card, questions sorted. */
  coach: {
    pose: { body: B({ tilt: -4 }), face: F({ lid: 0.32, gazeX: -0.6, gazeY: -0.3, mouth: 'flat' }), arms: arms({ 4: RAISE_L, 7: A(-40, 44, -20, -30, 13), 0: A(200, 44, 20, 40, 11) }) },
    back: (t) => <JobCard at={t[0]} rot={-20} s={0.8} tint="#683D46" />,
    front: (t) => <><Notes at={t[4]} rot={-8} dx={2} dy={-6} /><Pen at={t[7]} rot={30} /></>,
  },

  /** The Celebration — arms open in elegant arcs, a small lift, paper confetti. Rare. */
  celebrate: {
    pose: { body: B({ lift: 8, sy: 1.04, sx: 0.98, tip: -0.8 }), face: F({ lid: 0.55, mouth: 'open', mouthOpen: 0.6 }), arms: arms({ 4: A(232, 56, -14, -130, 13), 7: A(-52, 56, 14, 130, 13), 0: A(250, 46, -10, -100, 11), 3: A(-70, 46, 10, 100, 11) }) },
    back: () => <Confetti />,
  },

  /** The Problem Solver — a missing piece; a short think, then a gentle ask. */
  problem: {
    pose: { body: B({ tilt: -6, tip: 0.6 }), face: F({ lid: 0.2, lidTilt: -0.35, gazeX: 0.5, gazeY: -0.4, mouth: 'wavy' }), arms: arms({ 5: HOLD_FRONT_L, 7: A(-80, 50, -60, -140, 12) }) },
    front: (t) => <MissingDoc at={t[5]} rot={-6} dx={8} dy={16} s={0.9} />,
  },

  /** The Resting Companion — work done, a coffee, mantle tip fully drooped. */
  rest: {
    pose: { body: B({ sy: 0.95, sx: 1.03, tilt: -5, tip: 1 }), face: F({ lid: 0.68, mouth: 'smile' }), arms: arms({ 6: A(70, 30, 30, 50, 13), 4: A(170, 46, 10, 260, 13) }) },
    front: (t) => <Cup at={t[6]} rot={-4} dx={4} dy={-4} />,
  },

  /** Welcome — one arm waves, the others settle. */
  welcome: {
    pose: { body: B({ tip: -0.3 }), face: F({ lid: 0.5, mouth: 'smile' }), arms: arms({ 7: A(-48, 54, 10, 70, 13) }) },
  },

  /** Signature gesture — "le nœud": all eight arms gathered into a tight, ordered bundle, just before unfolding. */
  gather: {
    pose: { body: B({ sy: 0.94, sx: 1.04, tip: 0.6 }), face: F({ lid: 0.7, mouth: 'flat' }), arms: [
      A(130, 22, 40, 140, 11), A(115, 20, 40, 150, 11), A(65, 20, -40, -150, 11), A(50, 22, -40, -140, 11),
      A(120, 26, 50, 180, 13), A(100, 22, 40, 200, 13), A(80, 22, -40, -200, 13), A(60, 26, -50, -180, 13),
    ] },
  },
};


/** Expression library — face + posture together (the whole body acts). */
export const EXPRESSIONS: Record<string, Pose> = {
  neutral: SCENES.neutral.pose,
  curious: { body: B({ tilt: -8, tip: -0.7 }), face: F({ lid: 0.1, gazeX: 0.6, gazeY: -0.4, mouth: 'soft' }), arms: arms({ 7: A(-70, 40, -30, -120, 12) }) },
  focused: { body: B({ tip: 0.3 }), face: F({ lid: 0.48, lidTilt: 0.35, mouth: 'flat' }), arms: NEUTRAL_ARMS },
  thinking: { body: B({ tilt: 5, tip: 0.4 }), face: F({ lid: 0.3, gazeX: -0.5, gazeY: -0.7, mouth: 'smirk' }), arms: arms({ 4: A(250, 46, 40, 160, 12) }) },
  reading: { body: B({ tilt: 3 }), face: F({ lid: 0.45, gazeY: 0.8, mouth: 'flat' }), arms: arms({ 5: HOLD_FRONT_L, 6: HOLD_FRONT_R }) },
  proud: { body: B({ sy: 1.04, tip: -0.3 }), face: F({ lid: 0.55, mouth: 'smile' }), arms: arms({ 4: A(150, 40, 60, 160, 13), 7: A(30, 40, -60, -160, 13) }) },
  surprised: { body: B({ sy: 1.06, sx: 0.96, tip: -0.9, lift: 3 }), face: F({ lid: 0, eyeScale: 1.14, mouth: 'o', mouthOpen: 0.6 }), arms: arms({ 4: A(200, 46, 10, 80, 12), 7: A(-20, 46, -10, -80, 12) }) },
  excited: { body: B({ lift: 5, tip: -0.6 }), face: F({ lid: 0.5, mouth: 'open', mouthOpen: 0.5 }), arms: arms({ 4: A(228, 50, -10, -110, 13), 7: A(-48, 50, 10, 110, 13) }) },
  confident: { body: B({ tilt: 3, tip: 0 }), face: F({ lid: 0.4, lidTilt: 0.15, mouth: 'smirk' }), arms: arms({ 7: A(20, 40, -60, -200, 13) }) },
  reassuring: { body: B({ tilt: -4, tip: 0.4 }), face: F({ lid: 0.5, mouth: 'smile' }), arms: arms({ 7: A(-10, 50, 20, 60, 13) }) },
  confused: { body: B({ tilt: -9, tip: 0.5 }), face: F({ lid: 0.15, lidTilt: -0.4, gazeX: 0.4, mouth: 'wavy' }), arms: arms({ 7: A(-90, 46, -60, -160, 12) }) },
  frustrated: { body: B({ sy: 0.96, tip: 0.8 }), face: F({ lid: 0.5, lidTilt: 0.45, mouth: 'wavy' }), arms: arms({ 5: A(95, 30, -60, -120, 13), 6: A(85, 30, 60, 120, 13) }) },
  determined: { body: B({ tilt: 5, tip: -0.2, sy: 1.02 }), face: F({ lid: 0.42, lidTilt: 0.4, mouth: 'flat' }), arms: arms({ 7: A(-40, 44, -60, -220, 14) }) },
  relaxed: { body: B({ sy: 0.96, tip: 0.8 }), face: F({ lid: 0.62, mouth: 'smile' }), arms: NEUTRAL_ARMS.map((a) => ({ ...a, curl: a.curl * 0.8 })) },
  celebrating: SCENES.celebrate.pose,
  sleepy: { body: B({ sy: 0.93, sx: 1.04, tip: 1, tilt: -6 }), face: F({ lid: 0.9, mouth: 'soft' }), arms: NEUTRAL_ARMS.map((a) => ({ ...a, L: a.L * 0.92, curl: a.curl * 1.05 })) },
};
