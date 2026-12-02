import type { Arm3, Pose3 } from './model';

/** Arm order: 0–3 left (front-inner → back), 4–7 right (front-inner → back). az 0 = facing the viewer. */
const AZ = [-22, -62, -108, -150, 22, 62, 108, 150];
const rest = (i: number, o: Partial<Arm3> = {}): Arm3 => {
  const back = i % 4 >= 2;
  return { az: AZ[i], raise: -68, bend: 52 + (back ? 6 : 0), curl: 150 + (i % 2) * 30, len: back ? 1.25 : 1.15, twist: (i < 4 ? -1 : 1) * 14, ...o };
};
const arms = (over: Record<number, Partial<Arm3>> = {}) => Array.from({ length: 8 }, (_, i) => rest(i, over[i]));
const base = (o: Partial<Pose3> = {}): Pose3 => ({
  body: { squash: 1, tilt: 0, yaw: 0, lift: 0 },
  eyes: { mode: 'dot', look: [0, 0] },
  mouth: 'none',
  cheeks: 0,
  arms: arms(),
  props: [],
  ...o,
});

// a raised arm: leaves the shoulder upward and curls in at the tip
// leaves the flank sideways, sweeps up beside the head and curls in at the tip
const up = (az: number, o: Partial<Arm3> = {}): Partial<Arm3> => ({ az, raise: -6, bend: 92, curl: 70, len: 1.9, twist: 0, ...o });
const hold = (az: number, o: Partial<Arm3> = {}): Partial<Arm3> => ({ az, raise: -12, bend: 58, curl: 40, len: 1.0, twist: 0, ...o });

export type Pose3Name = 'idle' | 'wave' | 'explore' | 'analyze' | 'prepare' | 'write' | 'wait' | 'send' | 'response' | 'celebrate' | 'blocked' | 'rest' | 'gather';

export const POSES3: Record<Pose3Name, Pose3> = {
  idle: base(),
  wave: base({
    body: { squash: 1, tilt: 0, yaw: -6, lift: 0, roll: -4 },
    eyes: { mode: 'happy', look: [0, 0] }, mouth: 'smile', cheeks: 1,
    arms: arms({ 5: up(52) }),
  }),
  explore: base({
    body: { squash: 1, tilt: 4, yaw: 8, lift: 0, roll: 4 },
    eyes: { mode: 'dot', look: [0.8, -0.2] },
    arms: arms({ 5: hold(70, { raise: 6, len: 1.05 }) }),
    props: [{ kind: 'magnifier', arm: 5, scale: 1.1, rot: [0, -15, -10] }],
  }),
  analyze: base({
    body: { squash: 0.98, tilt: 8, yaw: -6, lift: 0 },
    eyes: { mode: 'dot', look: [-0.6, -0.6] },
    arms: arms({ 1: hold(-64, { raise: 0 }), 5: hold(64, { raise: 0 }) }),
    props: [{ kind: 'paper', arm: 1, scale: 0.9, rot: [-10, 20, 8] }, { kind: 'magnifier', arm: 5, scale: 0.95, rot: [0, -20, 0] }],
  }),
  prepare: base({
    body: { squash: 1, tilt: 6, yaw: 0, lift: 0 },
    eyes: { mode: 'dot', look: [0, -0.7] },
    arms: arms({ 1: hold(-58, { raise: -4 }), 5: hold(58, { raise: -4 }), 6: hold(100, { raise: 4, len: 1.1 }) }),
    props: [{ kind: 'paper', arm: 1, rot: [-8, 18, 6] }, { kind: 'pen', arm: 5, rot: [0, 0, -35] }, { kind: 'cup', arm: 6, scale: 0.9 }],
  }),
  write: base({
    body: { squash: 0.99, tilt: 8, yaw: 4, lift: 0 },
    eyes: { mode: 'dot', look: [0.2, -0.8] }, mouth: 'flat',
    arms: arms({ 1: hold(-50, { raise: -14 }), 5: hold(52, { raise: -6 }) }),
    props: [{ kind: 'paper', arm: 1, rot: [-20, 14, 4] }, { kind: 'pen', arm: 5, rot: [0, 0, -40] }],
  }),
  wait: base({
    body: { squash: 1, tilt: 0, yaw: 0, lift: 0 },
    eyes: { mode: 'dot', look: [0, 0.2] }, mouth: 'smile',
    arms: arms({ 1: hold(-40, { raise: -2, len: 1.0 }), 5: hold(40, { raise: -2, len: 1.0 }) }),
    props: [{ kind: 'envelope', arm: 5, rot: [0, -14, 6] }],
  }),
  send: base({
    body: { squash: 1.02, tilt: -4, yaw: 0, lift: 0.04 },
    eyes: { mode: 'happy', look: [0, 0] }, mouth: 'smile', cheeks: 1,
    arms: arms({ 5: up(56, { bend: 70, curl: 20, len: 1.9 }) }),
    props: [{ kind: 'envelope', arm: 5, rot: [10, -20, 18] }],
  }),
  response: base({
    body: { squash: 1, tilt: 2, yaw: -4, lift: 0 },
    eyes: { mode: 'wide', look: [0.3, -0.2] }, mouth: 'o', cheeks: 1,
    arms: arms({ 1: hold(-48, { raise: 4 }), 5: hold(48, { raise: 4 }) }),
    props: [{ kind: 'envelope', arm: 5, rot: [0, -10, -8] }],
  }),
  celebrate: base({
    body: { squash: 1.04, tilt: -6, yaw: 0, lift: 0.1 },
    eyes: { mode: 'happy', look: [0, 0] }, mouth: 'smile', cheeks: 1,
    arms: arms({ 1: up(-52), 5: up(52) }),
    props: [{ kind: 'star', arm: 1, scale: 1, rot: [0, 0, 14] }, { kind: 'heart', arm: 5, scale: 0.9, rot: [0, 0, -12] }],
  }),
  blocked: base({
    body: { squash: 0.98, tilt: 0, yaw: 6, lift: 0, roll: 6 },
    eyes: { mode: 'dot', look: [-0.4, 0.8] }, mouth: 'flat',
    arms: arms({ 5: up(52, { bend: 120, curl: 160, len: 2.0 }) }),
  }),
  rest: base({
    body: { squash: 0.9, tilt: 2, yaw: 0, lift: -0.04 },
    eyes: { mode: 'closed', look: [0, 0] }, mouth: 'none', cheeks: 1,
    arms: arms(Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i, { raise: -80, bend: 70, curl: 240, len: 1.0 }]))),
    props: [{ kind: 'cup', arm: 4, scale: 0.85 }],
  }),
  gather: base({
    body: { squash: 0.9, tilt: 0, yaw: 0, lift: -0.02 },
    eyes: { mode: 'closed', look: [0, 0] },
    arms: arms(Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i, { raise: -86, bend: 10, curl: 30, len: 0.8, twist: (i < 4 ? 1 : -1) * 40 }]))),
  }),
};
