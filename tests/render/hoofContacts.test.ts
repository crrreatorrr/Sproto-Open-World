import { readFileSync } from 'node:fs';
import { Group, type SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { afterEach, expect, it, vi } from 'vitest';
import { Animator } from '../../src/render/anim/Animator';
import { WardenGaze } from '../../src/render/views/wardenGaze';
import type { Entity } from '../../src/sim/entity';
import type { ReadonlySimView } from '../../src/sim/view';

afterEach(() => { vi.unstubAllGlobals(); });

// Include every corner of the sole. A hoof can pivot around a planted centre.
function sole(mesh: SkinnedMesh, name: string) {
  const joint = mesh.skeleton.bones.findIndex(b => b.name.endsWith(name));
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const indices = Array.from({ length: position.count }, (_, i) => i).filter(i =>
    skinIndex.getX(i) === joint && skinWeight.getX(i) > 0.95 && position.getY(i) < 0.004);
  expect(indices.length, name).toBeGreaterThan(3);
  return { indices, planted: [] as Vector3[], lifted: false };
}

const cases = ['alder', 'rowan'].flatMap(id => [30, 60].flatMap(hz =>
  [-1, 1].flatMap(dir => [0, 0.12].map(slope => ({ id, hz, dir, slope })))));
it.each(cases)('$id keeps planted hooves fixed at $hz Hz through turn $dir, walk and stop on slope $slope', async ({ id, hz, dir, slope }) => {
  // Decode the shipped mesh, weights and animations. Texture pixels are unused in Node.
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1 }));
  const file = readFileSync(`public/assets/models/npcs/npc_${id}.glb`);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene, animations } = await loader.parseAsync(Uint8Array.from(file).buffer, '');
  const mesh = scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
  const feet = ['LeftFore', 'RightFore', 'LeftHind', 'RightHind'].map(name => sole(mesh, name));
  const root = new Group().add(scene);
  const anim = new Animator(scene, animations);
  const gaze = WardenGaze.fromModel(scene)!;
  const e = { npc: { id }, tf: { prevYaw: 0, prevPos: new Vector3() } } as unknown as Entity;
  const me = { tf: { pos: { x: 0, y: 0, z: -20 } } } as Entity;
  const normal = new Vector3(-slope, 1, 0).normalize();
  const floor: Pick<ReadonlySimView, 'raycast'> = {
    raycast: ({ x, y, z }) => ({ distance: y - slope * x, point: { x, y: slope * x, z }, normal }),
  };
  const speed = id === 'alder' ? 1.03 : 1.08;
  let support = 4, drift = 0;
  for (let i = 0; i < 8 * hz; i++) {
    const t = i / hz;
    root.rotation.y = dir * 1.2 * Math.min(1.6, Math.max(0, t - 1));
    const travel = speed * Math.min(3.4, Math.max(0, t - 2.6));
    root.position.set(Math.sin(root.rotation.y) * travel, 0, Math.cos(root.rotation.y) * travel);
    root.position.y = root.position.x * slope;
    gaze.update(root, anim, e, me, 1 / hz, 1, floor as ReadonlySimView);
    root.updateMatrixWorld(true);
    let down = 0;
    for (const foot of feet) {
      const points = foot.indices.map(j => mesh.getVertexPosition(j, new Vector3()).applyMatrix4(mesh.matrixWorld));
      if (points.some(p => p.dot(normal) <= 0.005)) down++;
      else foot.lifted = true;
      if (points.some(p => p.dot(normal) > 0.005)) foot.planted = [];
      else if (!foot.planted.length) foot.planted = points;
      else points.forEach((p, j) => {
        const start = foot.planted[j];
        drift = Math.max(drift, p.distanceTo(start));
      });
    }
    support = Math.min(support, down);
  }
  anim.dispose();
  expect(feet.every(foot => foot.lifted)).toBe(true);
  expect(drift).toBeLessThan(0.002);
  expect(support).toBeGreaterThanOrEqual(2);
});
