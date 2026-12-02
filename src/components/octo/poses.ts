import type { ArmParams, BodyParams, FaceParams, Pose } from './rig';

/**
 * Pose library. Arms are listed back-left → back-right, then front-left → front-right (see ARM_BASES).
 * Angles: 90 = straight down, 180 = left, 0 = right, 270/−90 = up.
 */
const B = (o: Partial<BodyParams> = {}): BodyParams => ({ sx: 1, sy: 1, tilt: 0, tip: 0.35, lift: 0, view: 'front', ...o });
const F = (o: Partial<FaceParams> = {}): FaceParams => ({ lid: 0.16, lidTilt: 0, gazeX: 0, gazeY: 0, eyeScale: 1, mouth: 'none', mouthOpen: 0, blink: 0, ...o });
const A = (a: number, L: number, bend: number, curl: number, w = 13): ArmParams => ({ a, L, bend, curl, w });

/** Neutral: weight resting on the arms, tips curled outward — calm, organised. */
export const NEUTRAL_ARMS: ArmParams[] = [
  A(172, 40, 10, 150, 11), A(140, 34, 6, 170, 11), A(40, 34, -6, -170, 11), A(8, 40, -10, -150, 11),
  A(150, 46, 12, 200, 13), A(112, 40, 8, 230, 13), A(68, 40, -8, -230, 13), A(30, 46, -12, -200, 13),
];

export const POSES = {
  neutral: { body: B(), face: F(), arms: NEUTRAL_ARMS },
} satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;
