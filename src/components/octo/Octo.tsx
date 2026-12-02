import { useEffect, useMemo, useRef, useState } from 'react';
import { OctoSvg, type OctoTone } from './OctoSvg';
import { SCENES, type Scene, type SceneName } from './scenes';
import type { ArmParams, Pose } from './rig';

/**
 * Animated octopus. A tiny state machine (states ↔ real app events) plays "clips" made of scenes;
 * a per-frame solver eases every rig parameter toward the current target with a different speed per arm
 * (overlapping action / follow-through), on top of procedural life: breathing, blinking, idle arm sway.
 *
 * Signature gesture — « le nœud »: the eight arms gather into a tight, ordered bundle (anticipation squash),
 * hold a beat, then unfold with a soft overshoot to reveal the finished task. Used on welcome, on confirmed
 * submission and on milestones. It always means: "it's done, and it's tidy".
 */
export type OctoState = 'idle' | 'welcome' | 'searching' | 'loading' | 'preparing' | 'waiting' | 'submitting' | 'success' | 'action' | 'interview' | 'goal' | 'resting';

interface Step { scene: SceneName; ms: number }
const CLIPS: Record<OctoState, { steps: Step[]; loop?: boolean; idleSway?: number; breath?: number }> = {
  idle: { steps: [{ scene: 'neutral', ms: 0 }], idleSway: 1, breath: 1 },
  welcome: { steps: [{ scene: 'gather', ms: 360 }, { scene: 'welcome', ms: 1500 }, { scene: 'neutral', ms: 0 }], idleSway: 0.6 },
  searching: { steps: [{ scene: 'explorer', ms: 1700 }, { scene: 'organizer', ms: 1500 }, { scene: 'matchmaker', ms: 1500 }], loop: true, idleSway: 0.5 },
  loading: { steps: [{ scene: 'organizer', ms: 900 }, { scene: 'multitasker', ms: 900 }], loop: true, idleSway: 0.4 },
  preparing: { steps: [{ scene: 'writer', ms: 2000 }, { scene: 'multitasker', ms: 1800 }], loop: true, idleSway: 0.4 },
  // Waiting for approval: the folder is presented, the checkbox stays EMPTY. Never animated as approved.
  waiting: { steps: [{ scene: 'approval', ms: 0 }], idleSway: 0.5, breath: 1 },
  submitting: { steps: [{ scene: 'gather', ms: 320 }, { scene: 'submit', ms: 0 }], idleSway: 0.3 },
  success: { steps: [{ scene: 'gather', ms: 320 }, { scene: 'submit', ms: 1100 }, { scene: 'neutral', ms: 0 }], idleSway: 0.7 },
  action: { steps: [{ scene: 'problem', ms: 0 }], idleSway: 0.5, breath: 1 },
  interview: { steps: [{ scene: 'messenger', ms: 1300 }, { scene: 'celebrate', ms: 0 }], idleSway: 0.8 },
  goal: { steps: [{ scene: 'gather', ms: 420 }, { scene: 'celebrate', ms: 0 }], idleSway: 1 },
  resting: { steps: [{ scene: 'rest', ms: 0 }], idleSway: 0.3, breath: 0.6 },
};

/** Static scene shown for a state when motion is reduced (and for SSR / exports). */
export const STATIC_SCENE: Record<OctoState, SceneName> = {
  idle: 'neutral', welcome: 'welcome', searching: 'explorer', loading: 'organizer', preparing: 'writer', waiting: 'approval',
  submitting: 'submit', success: 'submit', action: 'problem', interview: 'messenger', goal: 'celebrate', resting: 'rest',
};

// Arms don't move as one: outer front arms lead, back arms trail (seconds⁻¹).
const ARM_SPEED = [5.2, 4.4, 4.6, 5.4, 9.5, 7.2, 7.6, 10.5];
const clone = (p: Pose): Pose => ({ body: { ...p.body }, face: { ...p.face }, arms: p.arms.map((a) => ({ ...a })) });

function approach(cur: number, target: number, speed: number, dt: number) {
  return cur + (target - cur) * (1 - Math.exp(-speed * dt));
}

function usePrefersReducedMotion() {
  const [r, set] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    set(m.matches);
    const h = () => set(m.matches);
    m.addEventListener?.('change', h);
    return () => m.removeEventListener?.('change', h);
  }, []);
  return r;
}

export function Octo({ state = 'idle', scene: forcedScene, size = 160, tone, lean = 0, className, title, still }: {
  state?: OctoState;
  /** Force a specific scene (overrides the state's clip). */
  scene?: SceneName;
  size?: number;
  tone?: OctoTone;
  /** −1..1: lean toward a card being swiped (gaze, tilt and one arm follow). */
  lean?: number;
  className?: string;
  title?: string;
  still?: boolean;
}) {
  const reduce = usePrefersReducedMotion();
  const animate = !still && !reduce;
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(true);
  const [stepIdx, setStepIdx] = useState(0);
  const clip = CLIPS[state];
  const targetName: SceneName = forcedScene ?? clip.steps[Math.min(stepIdx, clip.steps.length - 1)].scene;
  const target: Scene = SCENES[targetName] as Scene;
  const [pose, setPose] = useState<Pose>(() => clone(target.pose));
  const live = useRef<Pose>(clone(target.pose));
  const t0 = useRef(performance.now());
  const blinkAt = useRef(performance.now() + 2500);
  const leanRef = useRef(lean);
  leanRef.current = lean;

  // Restart the clip when the state changes.
  useEffect(() => { setStepIdx(0); }, [state, forcedScene]);

  // Step through the clip.
  useEffect(() => {
    if (!animate || forcedScene) return;
    const step = clip.steps[stepIdx];
    if (!step || !step.ms) return;
    const id = setTimeout(() => setStepIdx((i) => (i + 1 < clip.steps.length ? i + 1 : clip.loop ? 0 : i)), step.ms);
    return () => clearTimeout(id);
  }, [stepIdx, state, animate, forcedScene, clip]);

  // Only animate when on screen.
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '80px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  // Per-frame solver.
  useEffect(() => {
    if (!animate || !visible) { live.current = clone(target.pose); setPose(clone(target.pose)); return; }
    let raf = 0;
    let last = performance.now();
    let lastPaint = 0;
    const tick = (now: number) => {
      // The felt filter is costly to repaint: 30 fps is plenty for soft, organic motion and spares phones.
      if (now - lastPaint < 32) { raf = requestAnimationFrame(tick); return; }
      lastPaint = now;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = (now - t0.current) / 1000;
      const L = live.current;
      const T = target.pose;
      const sway = clip.idleSway ?? 0.6;
      const breath = (clip.breath ?? 0.8) * Math.sin(t * 2 * Math.PI / 4.6); // ~4.6s breathing cycle
      const ln = leanRef.current;
      // body (slower, heavier) + breathing squash/stretch
      L.body.sx = approach(L.body.sx, T.body.sx * (1 - breath * 0.012), 6, dt);
      L.body.sy = approach(L.body.sy, T.body.sy * (1 + breath * 0.016), 6, dt);
      L.body.tilt = approach(L.body.tilt, T.body.tilt + ln * 7, 5, dt);
      L.body.tip = approach(L.body.tip, T.body.tip + Math.sin(t * 1.3) * 0.06 * sway, 3.2, dt); // the mèche lags: follow-through
      L.body.lift = approach(L.body.lift, T.body.lift, 7, dt);
      L.body.view = T.body.view;
      // face
      L.face.lid = approach(L.face.lid, T.face.lid, 10, dt);
      L.face.lidTilt = approach(L.face.lidTilt, T.face.lidTilt, 10, dt);
      L.face.gazeX = approach(L.face.gazeX, Math.max(-1, Math.min(1, T.face.gazeX + ln * 0.8)), 9, dt);
      L.face.gazeY = approach(L.face.gazeY, T.face.gazeY, 9, dt);
      L.face.eyeScale = approach(L.face.eyeScale, T.face.eyeScale, 12, dt);
      L.face.mouth = T.face.mouth;
      L.face.mouthOpen = approach(L.face.mouthOpen, T.face.mouthOpen, 12, dt);
      // blink every 3–6 s (140 ms), skipped when eyes are already closed
      if (now > blinkAt.current) {
        const p = (now - blinkAt.current) / 140;
        L.face.blink = p < 1 ? Math.sin(p * Math.PI) : 0;
        if (p >= 1) blinkAt.current = now + 3000 + Math.random() * 3000;
      }
      // arms: each its own speed + a slow individual sway (different phase/frequency per arm)
      L.arms = L.arms.map((a, i) => {
        const tg: ArmParams = T.arms[i];
        const k = ARM_SPEED[i];
        const ph = i * 1.7;
        const sw = sway * (i >= 4 ? 1 : 0.7);
        const leanReach = (i === 7 && ln > 0.2) || (i === 4 && ln < -0.2) ? Math.abs(ln) : 0;
        return {
          a: approach(a.a, tg.a - leanReach * (i === 7 ? 40 : -40), k, dt),
          L: approach(a.L, tg.L * (1 + leanReach * 0.12), k, dt),
          bend: approach(a.bend, tg.bend + Math.sin(t * (0.9 + i * 0.13) + ph) * 5 * sw, k, dt),
          curl: approach(a.curl, tg.curl + Math.sin(t * (0.7 + i * 0.11) + ph * 1.3) * 12 * sw, k, dt),
          w: approach(a.w, tg.w, k, dt),
        };
      });
      setPose({ body: { ...L.body }, face: { ...L.face }, arms: L.arms.map((x) => ({ ...x })) });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, visible, targetName]);

  const shown = animate ? pose : (forcedScene ? SCENES[forcedScene].pose : SCENES[STATIC_SCENE[state]].pose);
  const sceneForProps: Scene = animate ? target : SCENES[forcedScene ?? STATIC_SCENE[state]];
  return (
    <span ref={ref} className={className} style={{ display: 'inline-block', width: size, height: size, lineHeight: 0 }}>
      <OctoSvg pose={shown} size={size} tone={tone} back={sceneForProps.back} front={sceneForProps.front} title={title} />
    </span>
  );
}

/** Small-scale mark (icons, favicons, nav): head + two arms, no props. Readable at 16 px. */
export function OctoMark({ size = 28, mood = 'neutral', tone = 'color', className, label }: { size?: number; mood?: 'neutral' | 'happy' | 'closed' | 'wide'; tone?: OctoTone; className?: string; label?: string }) {
  const pose = useMemo<Pose>(() => {
    const p = clone(SCENES.neutral.pose);
    p.face.lid = mood === 'closed' ? 0.85 : mood === 'happy' ? 0.5 : mood === 'wide' ? 0 : 0.12;
    p.face.eyeScale = 1.25;
    p.face.mouth = mood === 'happy' ? 'smile' : 'none';
    return p;
  }, [mood]);
  return (
    <span className={className} style={{ display: 'inline-block', width: size, height: size, lineHeight: 0 }} role={label ? 'img' : undefined} aria-label={label}>
      <OctoSvg pose={pose} size={size} tone={tone} groundShadow={false} />
    </span>
  );
}
