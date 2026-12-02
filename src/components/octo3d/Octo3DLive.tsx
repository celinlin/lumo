import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OctoModel, makeStage, type Pose3 } from './model';
import { POSES3, type Pose3Name } from './poses3d';

/**
 * The live 3D octopus (hero spots only: one WebGL context per page).
 * Poses ease into each other with per-arm lag; on top: breathing, blinking, idle arm sway, and a gaze that
 * follows the pointer. Renders only while visible, capped at 40 fps, and stops for reduced motion.
 */
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function blend(cur: Pose3, tgt: Pose3, k: number, armK: number[]): Pose3 {
  return {
    body: {
      squash: lerp(cur.body.squash, tgt.body.squash, k), tilt: lerp(cur.body.tilt, tgt.body.tilt, k), yaw: lerp(cur.body.yaw, tgt.body.yaw, k),
      lift: lerp(cur.body.lift, tgt.body.lift, k), roll: lerp(cur.body.roll || 0, tgt.body.roll || 0, k),
    },
    eyes: { mode: tgt.eyes.mode, look: [lerp(cur.eyes.look[0], tgt.eyes.look[0], k), lerp(cur.eyes.look[1], tgt.eyes.look[1], k)] },
    mouth: tgt.mouth,
    cheeks: tgt.cheeks,
    arms: cur.arms.map((a, i) => {
      const b = tgt.arms[i], t = armK[i];
      return { az: lerp(a.az, b.az, t), raise: lerp(a.raise, b.raise, t), bend: lerp(a.bend, b.bend, t), curl: lerp(a.curl, b.curl, t), len: lerp(a.len, b.len, t), twist: lerp(a.twist || 0, b.twist || 0, t) };
    }),
    props: tgt.props,
  };
}
const ARM_SPEED = [6.5, 5.2, 4.4, 3.8, 7.5, 6, 4.8, 4];

export default function Octo3DLive({ pose = 'idle', size = 260, onReady }: { pose?: Pose3Name; size?: number; onReady?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const target = useRef<Pose3Name>(pose);
  target.current = pose;

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return; // no WebGL: the still image underneath stays visible
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    el.appendChild(renderer.domElement);
    const { scene, camera } = makeStage(renderer);
    const octo = new OctoModel();
    scene.add(octo.root);
    let cur: Pose3 = structuredClone(POSES3[target.current]);
    octo.setPose(cur);
    renderer.render(scene, camera);
    onReady?.();

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let visible = true, raf = 0, last = performance.now(), acc = 0, nextBlink = 2 + Math.random() * 3, blinkT = -1;
    const look = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      look.x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2)));
      look.y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2)));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf && !reduced) raf = requestAnimationFrame(tick); }, { threshold: 0 });
    io.observe(el);
    let time = 0;
    function tick(now: number) {
      raf = 0;
      if (!visible) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      acc += dt;
      if (acc >= 1 / 40) {
        time += acc;
        const tgt = structuredClone(POSES3[target.current]);
        // procedural life on top of the pose
        const breath = Math.sin(time * 2.1);
        tgt.body.squash += breath * 0.012;
        tgt.body.lift += 0.012 + breath * 0.008;
        tgt.arms.forEach((a, i) => { a.curl += Math.sin(time * 1.3 + i * 0.9) * 14; a.twist = (a.twist || 0) + Math.sin(time * 0.9 + i) * 6; });
        if (tgt.eyes.mode === 'dot' || tgt.eyes.mode === 'wide') tgt.eyes.look = [tgt.eyes.look[0] * 0.5 + look.x * 0.8, tgt.eyes.look[1] * 0.5 + look.y * 0.6];
        tgt.body.yaw += look.x * 7;
        const k = 1 - Math.exp(-5 * acc);
        cur = blend(cur, tgt, k, ARM_SPEED.map((s) => 1 - Math.exp(-s * acc)));
        nextBlink -= acc;
        if (nextBlink <= 0 && blinkT < 0) blinkT = 0;
        if (blinkT >= 0) {
          blinkT += acc;
          cur.eyes.blink = Math.sin(Math.min(1, blinkT / 0.16) * Math.PI);
          if (blinkT > 0.16) { blinkT = -1; cur.eyes.blink = 0; nextBlink = 2.5 + Math.random() * 4; }
        }
        octo.setPose(cur);
        renderer.render(scene, camera);
        acc = 0;
      }
      raf = requestAnimationFrame(tick);
    }
    if (!reduced) raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) { m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
    // size is fixed per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={host} className="absolute inset-0" />;
}
