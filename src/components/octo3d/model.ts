import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { feltMaterial, addFuzz } from './felt';

/**
 * Lumo in 3D — a needle-felted octopus. One shared model for the live hero canvas and for the pre-rendered stills
 * (scripts/render-octo3d.ts), so every surface shows the same character.
 *
 * Construction: an egg-shaped mantle with a soft drooping tip ("la mèche"), eight tapered arms built as custom tubes
 * along an integrated-curvature curve (bend + curl), bead eyes in glossy black, felt everywhere else.
 */
export const COLORS = {
  paprika: '#F04A18', paprikaSheen: '#FF7E3E', freckle: '#F39A78',
  oatmeal: '#F5EFDF', ink: '#211C19', sage: '#B9C1A0', honey: '#EED18B', burgundy: '#683D46', coral: '#F2877A',
};

export interface Arm3 { az: number; raise: number; bend: number; curl: number; len: number; twist?: number }
export interface Pose3 {
  body: { squash: number; tilt: number; yaw: number; lift: number; roll?: number };
  eyes: { mode: 'dot' | 'happy' | 'closed' | 'wide'; look: [number, number]; blink?: number };
  mouth: 'none' | 'smile' | 'o' | 'flat';
  cheeks: number;
  arms: Arm3[];
  props: { kind: PropKind; arm: number; scale?: number; rot?: [number, number, number] }[];
}
export type PropKind = 'envelope' | 'paper' | 'magnifier' | 'star' | 'heart' | 'pen' | 'cup' | 'check';

const rad = THREE.MathUtils.degToRad;
const ARM_SEG = 54;
const ARM_RAD = 18;

// ---------- tapered tube with parallel-transport frames, updated in place ----------
class Tube {
  geo = new THREE.BufferGeometry();
  pos: Float32Array;
  nrm: Float32Array;
  tip = new THREE.Vector3();
  tipDir = new THREE.Vector3();
  tipR = 0;
  constructor() {
    const n = (ARM_SEG + 1) * (ARM_RAD + 1);
    this.pos = new Float32Array(n * 3);
    this.nrm = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let i = 0; i <= ARM_SEG; i++) for (let j = 0; j <= ARM_RAD; j++) {
      const k = i * (ARM_RAD + 1) + j;
      uv[k * 2] = (i / ARM_SEG) * 3;
      uv[k * 2 + 1] = j / ARM_RAD;
      if (i < ARM_SEG && j < ARM_RAD) {
        const a = k, b = k + ARM_RAD + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
  }
  update(pts: THREE.Vector3[], radii: number[]) {
    const t = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3(), prevT = new THREE.Vector3();
    t.subVectors(pts[1], pts[0]).normalize();
    n.set(0, 1, 0).cross(t);
    if (n.lengthSq() < 1e-4) n.set(1, 0, 0).cross(t);
    n.normalize();
    const d = new THREE.Vector3();
    for (let i = 0; i <= ARM_SEG; i++) {
      prevT.copy(t);
      if (i < ARM_SEG) t.subVectors(pts[i + 1], pts[i]).normalize();
      // parallel transport: remove the tangent component from the previous normal
      n.addScaledVector(t, -n.dot(t)).normalize();
      b.crossVectors(t, n);
      for (let j = 0; j <= ARM_RAD; j++) {
        const phi = (j / ARM_RAD) * Math.PI * 2;
        d.copy(n).multiplyScalar(Math.cos(phi)).addScaledVector(b, Math.sin(phi));
        const k = (i * (ARM_RAD + 1) + j) * 3;
        this.nrm[k] = d.x; this.nrm[k + 1] = d.y; this.nrm[k + 2] = d.z;
        this.pos[k] = pts[i].x + d.x * radii[i];
        this.pos[k + 1] = pts[i].y + d.y * radii[i];
        this.pos[k + 2] = pts[i].z + d.z * radii[i];
      }
    }
    this.tip.copy(pts[ARM_SEG]);
    this.tipDir.copy(t);
    this.tipR = radii[ARM_SEG];
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
    this.geo.computeBoundingSphere();
  }
}

// ---------- body ----------
const BODY_Y = 1.02;
const LOBE = new THREE.Vector3(0.68, 0.62, -0.28).normalize();
function bodyGeometry() {
  const g = new THREE.SphereGeometry(1, 128, 96);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // egg: fuller crown, tucked base
    if (v.y < 0) { v.y *= 0.72; v.x *= 1 + 0.08 * -v.y; v.z *= 1 + 0.08 * -v.y; }
    else { v.y *= 1.06; v.z -= 0.08 * v.y * v.y; }
    v.x *= 1.0; v.z *= 0.92;
    // la mèche, sculpted in one piece with the mantle (no seam): a soft lobe toward the back-right that droops over
    const n = new THREE.Vector3().fromBufferAttribute(p, i).normalize();
    // plateau weight: the cap around the axis is translated as a whole, so the lobe stays round, never pointy
    const x = THREE.MathUtils.clamp((n.dot(LOBE) - 0.62) / 0.34, 0, 1);
    const w = x * x * (3 - 2 * x);
    if (w > 1e-4) {
      v.addScaledVector(LOBE, w * 0.42);
      v.y -= w * 0.3;
      v.x += w * 0.16;
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
/** A point on the body surface in a direction (approximate, good enough to seat eyes and freckles). */
function surface(dir: THREE.Vector3) {
  const d = dir.clone().normalize();
  const s = d.y < 0 ? new THREE.Vector3(1 + 0.08 * -d.y, 0.72, 0.92) : new THREE.Vector3(1, 1.06, 0.92);
  return new THREE.Vector3(d.x * s.x, d.y * s.y, d.z * s.z - (d.y > 0 ? 0.08 * d.y * d.y * 1.1 : 0));
}

function meche(mat: THREE.Material) {
  // the soft drooping tip of the mantle, toward the back-right
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.12, 0.84, -0.3), new THREE.Vector3(0.42, 1.0, -0.36), new THREE.Vector3(0.74, 0.92, -0.38), new THREE.Vector3(0.9, 0.7, -0.34),
  ]);
  const N = 40;
  const tube = new Tube();
  // reuse Tube by sampling the curve at ARM_SEG points
  const pts = Array.from({ length: ARM_SEG + 1 }, (_, i) => curve.getPoint(i / ARM_SEG));
  const radii = pts.map((_, i) => { const t = i / ARM_SEG; return 0.36 * (1 - t) + 0.15 * t + 0.03 * Math.sin(t * Math.PI); });
  tube.update(pts, radii);
  const g = new THREE.Group();
  const mm = new THREE.Mesh(tube.geo, mat);
  addFuzz(mm, COLORS.paprika, { shells: 5, depth: 0.02, repeat: [10, 22] });
  g.add(mm);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mat);
  cap.position.copy(tube.tip);
  cap.scale.setScalar(tube.tipR);
  g.add(cap);
  void N;
  return g;
}

// ---------- props (felt, simple, readable) ----------
function propMesh(kind: PropKind, mats: Record<string, THREE.Material>) {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const geo = new THREE.BoxGeometry(w, h, d, 2, 2, 1);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };
  const rounded = (w: number, h: number, r: number, depth: number, m: THREE.Material) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2);
    s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 6 });
    geo.translate(0, 0, -depth / 2);
    const mesh = new THREE.Mesh(geo, m);
    g.add(mesh);
    return mesh;
  };
  if (kind === 'envelope') {
    rounded(0.62, 0.42, 0.04, 0.03, mats.oatmeal);
    const flap = new THREE.Shape([new THREE.Vector2(-0.3, 0.2), new THREE.Vector2(0.3, 0.2), new THREE.Vector2(0, -0.04)]);
    const fg = new THREE.Mesh(new THREE.ExtrudeGeometry(flap, { depth: 0.012, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 2 }), mats.oatmealShade);
    fg.position.z = 0.02;
    g.add(fg);
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24), mats.burgundy);
    seal.rotation.x = Math.PI / 2;
    seal.position.set(0, 0.0, 0.04);
    g.add(seal);
  } else if (kind === 'paper') {
    rounded(0.44, 0.58, 0.03, 0.02, mats.oatmeal);
    [0.16, 0.08, 0, -0.08].forEach((y, i) => box(i === 3 ? 0.18 : 0.3, 0.022, 0.01, mats.ink, i === 3 ? -0.06 : 0, y, 0.022));
    const tick = box(0.12, 0.05, 0.012, mats.burgundy, 0.1, -0.18, 0.022);
    tick.rotation.z = 0.2;
  } else if (kind === 'magnifier') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 18, 48), mats.honey);
    g.add(ring);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.19, 40), mats.glass);
    g.add(glass);
    const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.26, 6, 16), mats.burgundy);
    handle.position.set(0.2, -0.27, 0);
    handle.rotation.z = 0.66;
    g.add(handle);
  } else if (kind === 'pen') {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.42, 6, 16), mats.burgundy);
    g.add(body);
    const nib = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 16), mats.honey);
    nib.position.y = -0.27;
    nib.rotation.x = Math.PI;
    g.add(nib);
  } else if (kind === 'star' || kind === 'heart') {
    const s = new THREE.Shape();
    if (kind === 'star') {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 0.08 : 0.19, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
        if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
    } else {
      s.moveTo(0, -0.16); s.bezierCurveTo(-0.24, 0.0, -0.16, 0.2, 0, 0.08); s.bezierCurveTo(0.16, 0.2, 0.24, 0, 0, -0.16);
    }
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4, curveSegments: 10 });
    geo.center();
    g.add(new THREE.Mesh(geo, kind === 'star' ? mats.honey : mats.coral));
  } else if (kind === 'cup') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.26, 32), mats.sage);
    g.add(c);
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 12, 24), mats.sage);
    h.position.set(0.16, 0.01, 0);
    g.add(h);
  } else if (kind === 'check') {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 40), mats.sage);
    disc.rotation.x = Math.PI / 2;
    g.add(disc);
    const a = box(0.09, 0.035, 0.03, mats.ink, -0.04, -0.02, 0.04); a.rotation.z = -0.8;
    const b = box(0.18, 0.035, 0.03, mats.ink, 0.04, 0.02, 0.04); b.rotation.z = 0.9;
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; } });
  return g;
}

// ---------- the character ----------
export class OctoModel {
  root = new THREE.Group();
  body = new THREE.Group();
  arms: Tube[] = [];
  armCaps: THREE.Mesh[] = [];
  eyes: THREE.Group[] = [];
  eyeModes: Record<string, THREE.Object3D>[] = [];
  mouths: Record<string, THREE.Object3D> = {};
  cheeks: THREE.Mesh[] = [];
  propSlots = new THREE.Group();
  mats: Record<string, THREE.Material>;
  private propCache = new Map<string, THREE.Group>();

  constructor() {
    const felt = feltMaterial(COLORS.paprika, COLORS.paprikaSheen, 3);
    const armFelt = feltMaterial(COLORS.paprika, COLORS.paprikaSheen, 2);
    const ink = new THREE.MeshPhysicalMaterial({ color: COLORS.ink, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
    this.mats = {
      felt, armFelt, ink,
      freckle: feltMaterial(COLORS.freckle, '#FFD0B8', 6),
      oatmeal: feltMaterial(COLORS.oatmeal, '#FFFFFF', 3),
      oatmealShade: feltMaterial('#E6DCC4', '#FFFFFF', 3),
      burgundy: feltMaterial(COLORS.burgundy, '#B07A86', 3),
      honey: feltMaterial(COLORS.honey, '#FFF2C8', 3),
      sage: feltMaterial(COLORS.sage, '#EEF2DE', 3),
      coral: feltMaterial(COLORS.coral, '#FFD9CC', 3),
      glass: new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 0.9, roughness: 0.05, thickness: 0.05, transparent: true, opacity: 0.35 }),
      inkMatte: new THREE.MeshStandardMaterial({ color: COLORS.ink, roughness: 0.6 }),
    };

    for (const [k, m] of Object.entries(this.mats)) m.name = k; // names survive glTF export (Blender pass)
    const mantle = new THREE.Mesh(bodyGeometry(), felt);
    mantle.name = 'mantle';
    mantle.castShadow = true;
    addFuzz(mantle, COLORS.paprika, { repeat: [22, 22] });
    this.body.add(mantle);

    // freckles: little darker felt dots on the crown
    for (const [x, y, z, r] of [[-0.42, 0.62, 0.55, 0.05], [-0.3, 0.74, 0.5, 0.036], [-0.52, 0.48, 0.62, 0.032]] as const) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), this.mats.freckle);
      f.position.copy(surface(new THREE.Vector3(x, y, z))).multiplyScalar(1.018);
      f.scale.set(1, 1, 0.45);
      f.lookAt(f.position.clone().multiplyScalar(2));
      this.body.add(f);
    }

    // eyes
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      const p = surface(new THREE.Vector3(side * 0.29, -0.1, 0.95));
      g.position.copy(p).multiplyScalar(1.012); // sits on top of the fuzz
      g.lookAt(p.clone().multiplyScalar(3).add(new THREE.Vector3(0, 0, 2)));
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.094, 48, 32), ink);
      dot.scale.set(1, 1.18, 0.7);
      const wide = new THREE.Mesh(new THREE.SphereGeometry(0.105, 32, 24), ink);
      wide.scale.set(1, 1.2, 0.7);
      const arc = (up: boolean) => {
        const t = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 12, 32, Math.PI), this.mats.inkMatte);
        t.rotation.z = up ? 0 : Math.PI;
        t.position.y = up ? -0.03 : 0.03;
        return t;
      };
      const modes = { dot, wide, happy: arc(true), closed: arc(false) };
      Object.values(modes).forEach((o) => g.add(o));
      this.eyeModes.push(modes);
      this.eyes.push(g);
      this.body.add(g);
      // cheek: a soft coral felt patch
      const ch = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 16), this.mats.coral);
      const cp = surface(new THREE.Vector3(side * 0.5, -0.26, 0.84));
      ch.position.copy(cp).multiplyScalar(1.01);
      ch.scale.set(1.25, 0.8, 0.25);
      ch.lookAt(cp.clone().multiplyScalar(3));
      this.cheeks.push(ch);
      this.body.add(ch);
    }
    // mouths
    const mp = surface(new THREE.Vector3(0, -0.27, 1));
    const mouthGroup = new THREE.Group();
    mouthGroup.position.copy(mp).multiplyScalar(1.02);
    mouthGroup.lookAt(mp.clone().multiplyScalar(3));
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 10, 24, Math.PI), this.mats.inkMatte);
    smile.rotation.z = Math.PI;
    const o = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.016, 10, 24), this.mats.inkMatte);
    const flat = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.07, 4, 8), this.mats.inkMatte);
    flat.rotation.z = Math.PI / 2;
    this.mouths = { smile, o, flat };
    Object.values(this.mouths).forEach((x) => mouthGroup.add(x));
    this.body.add(mouthGroup);

    this.body.position.y = BODY_Y;
    this.root.add(this.body);

    for (let i = 0; i < 8; i++) {
      const t = new Tube();
      this.arms.push(t);
      const mesh = new THREE.Mesh(t.geo, armFelt);
      mesh.name = `arm${i}`;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      addFuzz(mesh, COLORS.paprika, { shells: 5, depth: 0.018, repeat: [10, 30] });
      this.root.add(mesh);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), armFelt);
      cap.name = `armcap${i}`;
      cap.castShadow = true;
      this.armCaps.push(cap);
      this.root.add(cap);
    }
    this.root.add(this.propSlots);
  }

  /** Arm curve: heading starts at `raise` (deg, 0 = horizontal outward, -90 = straight down) and turns by bend + curl·t³. */
  private armPoints(a: Arm3, body: Pose3['body']) {
    const az = rad(a.az + body.yaw * 0.4);
    const out = new THREE.Vector3(Math.sin(az), 0, Math.cos(az));
    const up = new THREE.Vector3(0, 1, 0);
    const baseR = 0.62;
    const base = new THREE.Vector3(out.x * baseR, BODY_Y - 0.5 + body.lift, out.z * baseR * 0.92);
    const L = a.len;
    const pts: THREE.Vector3[] = [];
    const radii: number[] = [];
    let s = 0, h = 0, side = 0;
    const tw = rad(a.twist || 0);
    const dt = 1 / ARM_SEG;
    for (let i = 0; i <= ARM_SEG; i++) {
      const t = i / ARM_SEG;
      const p = base.clone().addScaledVector(out, s).addScaledVector(up, h);
      const tangent = new THREE.Vector3(-out.z, 0, out.x);
      p.addScaledVector(tangent, side);
      const r = 0.18 * Math.pow(1 - t, 1.05) + 0.06;
      // rest on the floor (soft contact rather than a hard clamp)
      if (p.y < r) p.y = r + (p.y - r) * 0.08;
      pts.push(p);
      radii.push(r);
      const th = rad(a.raise) + rad(a.bend) * t + rad(a.curl) * 4 * t * t * t;
      s += Math.cos(th) * L * dt;
      h += Math.sin(th) * L * dt;
      side += Math.sin(tw * t) * L * dt * 0.6;
    }
    return { pts, radii };
  }

  setPose(p: Pose3) {
    const b = p.body;
    this.body.scale.set(1 + (1 - b.squash) * 0.5, b.squash, 1 + (1 - b.squash) * 0.5);
    this.body.position.y = BODY_Y * (0.5 + 0.5 * b.squash) + b.lift;
    this.body.rotation.set(rad(b.tilt), rad(b.yaw), rad(b.roll || 0));
    p.arms.forEach((a, i) => {
      const { pts, radii } = this.armPoints(a, b);
      this.arms[i].update(pts, radii);
      this.armCaps[i].position.copy(this.arms[i].tip);
      this.armCaps[i].scale.setScalar(this.arms[i].tipR);
    });
    // face
    const blink = p.eyes.blink || 0;
    this.eyeModes.forEach((m, i) => {
      for (const [k, o] of Object.entries(m)) o.visible = k === p.eyes.mode;
      m.dot.scale.y = 1.18 * (1 - blink * 0.92);
      m.wide.scale.y = 1.2 * (1 - blink * 0.92);
      for (const o of [m.dot, m.wide]) o.position.set(p.eyes.look[0] * 0.03, p.eyes.look[1] * 0.03, 0);
      void i;
    });
    for (const [k, o] of Object.entries(this.mouths)) o.visible = k === p.mouth;
    this.cheeks.forEach((c) => { c.visible = p.cheeks > 0.05; (c.material as THREE.MeshPhysicalMaterial).opacity = 1; });
    // props ride on arm tips
    this.propSlots.children.forEach((c) => (c.visible = false));
    p.props.forEach((pr, idx) => {
      const key = `${pr.kind}:${idx}`;
      let g = this.propCache.get(key);
      if (!g) { g = propMesh(pr.kind, this.mats); this.propCache.set(key, g); this.propSlots.add(g); }
      g.visible = true;
      const tube = this.arms[pr.arm];
      g.position.copy(tube.tip).addScaledVector(tube.tipDir, 0.12);
      g.position.z = Math.max(g.position.z, 1.05); // always in front of the mantle
      g.rotation.set(...((pr.rot || [0, 0, 0]).map(rad) as [number, number, number]));
      g.scale.setScalar(pr.scale || 1);
    });
  }
}

export function makeStage(renderer: THREE.WebGLRenderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;

  const key = new THREE.DirectionalLight('#FFF3E6', 3.1);
  key.position.set(-3.2, 6, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 16;
  key.shadow.blurSamples = 16;
  key.shadow.bias = -0.0008;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 16 });
  scene.add(key);
  // warm bounce from the floor: keeps the underside clean and saturated instead of muddy
  scene.add(new THREE.HemisphereLight('#FFE7D2', '#FF9A6A', 0.45));
  const fill = new THREE.DirectionalLight('#E4EEDA', 0.3);
  fill.position.set(4, 2, 3);
  scene.add(fill);
  // warm orange back light: the glowing felt rim (the aura starts on the character itself)
  // light, almost white rim: a crisp edge that separates the silhouette from its glow (the "pop")
  const rim = new THREE.DirectionalLight('#FFE6CF', 3.6);
  rim.position.set(2.2, 3.4, -5);
  const rim2 = new THREE.DirectionalLight('#FF8A4C', 1.6);
  rim2.position.set(-4, 1.5, -3);
  scene.add(rim2);
  scene.add(rim);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  // contact shadow: soft dark ellipse right under the body (ambient occlusion on the floor)
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(60,24,12,0.62)');
  gr.addColorStop(0.5, 'rgba(60,24,12,0.2)');
  gr.addColorStop(1, 'rgba(48,30,24,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.003;
  scene.add(contact);

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  camera.position.set(0, 2.1, 9.4);
  camera.lookAt(0, 1.0, 0);
  return { scene, camera, contact };
}
