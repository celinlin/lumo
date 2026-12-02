import * as THREE from 'three';

/**
 * Procedural felt: a fibre height field (thousands of short, randomly oriented strokes) turned into a normal map,
 * plus a soft mottling map. Combined with MeshPhysicalMaterial's sheen this reads as needle-felted wool.
 */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function fibreHeight(size: number, seed: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, size, size);
  const r = rng(seed);
  g.lineCap = 'round';
  // draw each fibre on a 3×3 tile so the texture wraps seamlessly
  for (let i = 0; i < size * 26; i++) {
    const x = r() * size, y = r() * size, a = r() * Math.PI * 2, l = 3 + r() * 10;
    const v = r() < 0.5 ? 150 + r() * 70 : 50 + r() * 60;
    g.strokeStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.35})`;
    g.lineWidth = 0.6 + r() * 1.1;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      g.beginPath();
      g.moveTo(x + dx, y + dy);
      g.quadraticCurveTo(x + dx + Math.cos(a + 0.6) * l * 0.5, y + dy + Math.sin(a + 0.6) * l * 0.5, x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l);
      g.stroke();
    }
  }
  return g.getImageData(0, 0, size, size);
}

function toNormal(h: ImageData, strength: number) {
  const { width: w, height: hh, data } = h;
  const out = new ImageData(w, hh);
  const at = (x: number, y: number) => data[(((y + hh) % hh) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const len = Math.hypot(dx, dy, 1);
    const i = (y * w + x) * 4;
    out.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
    out.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
    out.data[i + 2] = (1 / len) * 255;
    out.data[i + 3] = 255;
  }
  return out;
}

function mottle(size: number, seed: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size, size);
  const r = rng(seed);
  for (let i = 0; i < 260; i++) {
    const x = r() * size, y = r() * size, rad = 8 + r() * 40, v = 228 + r() * 27;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, `rgba(${v},${v - 6},${v - 10},0.35)`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
  return c;
}

let cache: { normal: THREE.Texture; map: THREE.Texture } | null = null;
export function feltTextures() {
  if (cache) return cache;
  const nc = document.createElement('canvas');
  nc.width = nc.height = 512;
  nc.getContext('2d')!.putImageData(toNormal(fibreHeight(512, 7), 3.2), 0, 0);
  const normal = new THREE.CanvasTexture(nc);
  const map = new THREE.CanvasTexture(mottle(256, 11));
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [normal, map]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
  }
  cache = { normal, map };
  return cache;
}

export function feltMaterial(color: string, sheen: string, repeat = 3) {
  const { normal, map } = feltTextures();
  const m = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.95,
    sheen: 0.35,
    sheenColor: new THREE.Color(sheen),
    sheenRoughness: 0.8,
    normalMap: normal.clone(),
    normalScale: new THREE.Vector2(0.9, 0.9),
    map: map.clone(),
  });
  m.normalMap!.repeat.set(repeat, repeat);
  m.map!.repeat.set(repeat * 0.5, repeat * 0.5);
  m.normalMap!.needsUpdate = m.map!.needsUpdate = true;
  return m;
}

/**
 * Fuzz shells: copies of a mesh pushed out along the normal, each keeping fewer fibres (alpha-tested noise).
 * They share the source geometry, so animated arms stay fuzzy for free. This is what gives felt its soft halo.
 */
let fuzzTex: THREE.Texture | null = null;
function fuzzNoise() {
  if (fuzzTex) return fuzzTex;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  const img = g.createImageData(s, s);
  const r = rng(23);
  for (let i = 0; i < s * s; i++) { const v = Math.pow(r(), 1.6) * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  fuzzTex = new THREE.CanvasTexture(c);
  fuzzTex.wrapS = fuzzTex.wrapT = THREE.RepeatWrapping;
  fuzzTex.magFilter = THREE.NearestFilter;
  fuzzTex.minFilter = THREE.NearestFilter;
  return fuzzTex;
}
export function addFuzz(mesh: THREE.Mesh, color: string, opts: { shells?: number; depth?: number; repeat?: [number, number] } = {}) {
  const shells = opts.shells ?? 7, depth = opts.depth ?? 0.028;
  const out: THREE.Mesh[] = [];
  for (let k = 1; k <= shells; k++) {
    const f = k / shells;
    const tex = fuzzNoise().clone();
    tex.repeat.set(...(opts.repeat || [14, 14]));
    tex.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).offsetHSL(0, 0.02 * f, 0.03 * f), roughness: 1, emissive: new THREE.Color('#FF7A3D'), emissiveIntensity: 0.08 * f * f, alphaMap: tex, alphaTest: 0.35 + 0.6 * f, transparent: false });
    const off = depth * f;
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(objectNormal) * ${off.toFixed(4)};`);
    };
    m.customProgramCacheKey = () => `fuzz${off.toFixed(4)}`;
    const s = new THREE.Mesh(mesh.geometry, m);
    s.name = 'fuzz';
    s.userData.fuzz = true;
    s.frustumCulled = false;
    s.castShadow = false;
    mesh.add(s);
    out.push(s);
  }
  return out;
}
