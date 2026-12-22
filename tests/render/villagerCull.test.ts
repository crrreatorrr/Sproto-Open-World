import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { describe, expect, it, vi } from 'vitest';
import { prepareRig } from '../../src/assets/rig';
import { cullVillager } from '../../src/render/views/RpgViews';

/** A 1 m box skinned to one bone, the bone posed `offset` away from where it was bound. */
function villager(offset: THREE.Vector3): { root: THREE.Group; mesh: THREE.SkinnedMesh } {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const n = geometry.attributes.position.count;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n).fill([1, 0, 0, 0]).flat(), 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  const bone = new THREE.Bone();
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  mesh.frustumCulled = false; // as prepareRig leaves every skinned mesh
  bone.position.copy(offset);
  const root = new THREE.Group();
  root.add(mesh);
  return { root, mesh };
}

describe('a villager model is culled like the greybox it replaces', () => {
  it('turns culling back on, with bounds round the posed mesh and a margin', () => {
    const { root, mesh } = villager(new THREE.Vector3(3, 0, 0));
    // The sphere three takes from the posed mesh, for comparison.
    root.updateMatrixWorld(true);
    mesh.skeleton.update();
    mesh.computeBoundingSphere();
    const posed = mesh.boundingSphere!.clone();
    cullVillager(root);
    expect(mesh.frustumCulled).toBe(true);
    const s = mesh.boundingSphere!;
    expect(s.center.distanceTo(posed.center)).toBeCloseTo(0, 5);
    expect(s.radius).toBeCloseTo(posed.radius * 1.3 + 0.25, 5);
    // It holds the posed box (moved 3 m along x), not the bind pose at the origin.
    for (const x of [2.5, 3.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
      expect(s.containsPoint(new THREE.Vector3(x, y, z))).toBe(true);
    }
    expect(s.containsPoint(new THREE.Vector3(-0.5, 0, 0))).toBe(false);
  });

  it('is drawn when in view and skipped when out of view', () => {
    const { root, mesh } = villager(new THREE.Vector3(0, 0, -10));
    cullVillager(root);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    const frustum = (cam: THREE.Camera) => {
      cam.updateMatrixWorld(true);
      return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    };
    expect(frustum(camera).intersectsObject(mesh)).toBe(true);
    camera.rotation.y = Math.PI; // looking the other way
    expect(frustum(camera).intersectsObject(mesh)).toBe(false);
  });

  it('poses the vertices once per model, not once per villager', () => {
    const { root, mesh } = villager(new THREE.Vector3(3, 0, 0));
    const copies = [cloneSkinned(root), cloneSkinned(root), cloneSkinned(root)];
    const posing = vi.spyOn(THREE.SkinnedMesh.prototype, 'computeBoundingSphere');
    try {
      cullVillager(root);
      for (const c of copies) cullVillager(c);
      expect(posing).toHaveBeenCalledTimes(1);
    } finally {
      posing.mockRestore();
    }
    for (const c of copies) {
      const m = c.children[0] as THREE.SkinnedMesh;
      expect(m.frustumCulled).toBe(true);
      expect(m.boundingSphere).not.toBe(mesh.boundingSphere);
      expect(m.boundingSphere!.equals(mesh.boundingSphere!)).toBe(true);
    }
  });
});

describe('a skinned model\'s copies', () => {
  it('come with the sphere the renderer sorts by, so no first draw poses every vertex for it', () => {
    const { root } = villager(new THREE.Vector3(3, 0, 0));
    prepareRig(root, []);
    const copy = cloneSkinned(root).children[0] as THREE.SkinnedMesh;
    expect(copy.boundingSphere).not.toBeNull();
    expect(copy.boundingSphere!.center.distanceTo(new THREE.Vector3(3, 0, 0))).toBeCloseTo(0, 5);
    expect(copy.frustumCulled).toBe(false);
  });
});
