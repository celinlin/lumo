import * as THREE from 'three';
import { OctoModel, makeStage, COLORS } from '../../src/components/octo3d/model';
import { POSES3, type Pose3Name } from '../../src/components/octo3d/poses3d';

/** Renders one pose to a transparent image (used by scripts/render-octo3d.ts and for review sheets). */
(window as any).renderPose = (name: Pose3Name, size: number, type = 'image/png', variant?: { body?: string; sheen?: string; tone?: 'aces' | 'neutral' | 'agx'; exposure?: number }) => {
  const saved = { ...COLORS };
  if (variant?.body) COLORS.paprika = variant.body;
  if (variant?.sheen) COLORS.paprikaSheen = variant.sheen;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  const ss = 2; // supersample, then downscale with high-quality filtering: crisp fibres, no jaggies
  renderer.setSize(size * ss, size * ss);
  renderer.setClearColor(0x000000, 0);
  const { scene, camera } = makeStage(renderer);
  if (variant?.tone) renderer.toneMapping = { aces: THREE.ACESFilmicToneMapping, neutral: THREE.NeutralToneMapping, agx: THREE.AgXToneMapping }[variant.tone];
  if (variant?.exposure) renderer.toneMappingExposure = variant.exposure;
  const o = new OctoModel();
  o.setPose(POSES3[name]);
  scene.add(o.root);
  renderer.render(scene, camera);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(renderer.domElement, 0, 0, size, size);
  const url = c.toDataURL(type, 0.92);
  renderer.dispose();
  Object.assign(COLORS, saved);
  return url;
};
(window as any).ready = true;
