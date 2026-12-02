import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OctoModel } from '../../src/components/octo3d/model';
import { POSES3, type Pose3Name } from '../../src/components/octo3d/poses3d';

/** Exports one pose of the shared rig as GLB (fuzz shells hidden: Blender grows real fibres instead). */
(window as any).exportPose = async (name: Pose3Name) => {
  const o = new OctoModel();
  o.setPose(POSES3[name]);
  o.root.traverse((x) => { if (x.userData.fuzz) x.visible = false; });
  o.root.updateMatrixWorld(true);
  const buf = (await new GLTFExporter().parseAsync(o.root, { binary: true, onlyVisible: true })) as ArrayBuffer;
  let bin = '';
  const u = new Uint8Array(buf);
  for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(bin);
};
