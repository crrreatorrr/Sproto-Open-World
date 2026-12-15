import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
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
});
