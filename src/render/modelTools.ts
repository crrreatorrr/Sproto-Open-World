import * as THREE from 'three';

/**
 * Helpers for models a view owns, with no expansion registry behind them, so critical views can use
 * them without the deferred placeholder chunk.
 */

/** Free a tree's geometry, materials and textures (primitives, or a loaded scene the caller owns). */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (m instanceof THREE.SkinnedMesh) m.skeleton?.dispose();
    m.geometry.dispose();
    for (const x of Array.isArray(m.material) ? m.material : [m.material]) {
      for (const v of Object.values(x)) if (v instanceof THREE.Texture) v.dispose();
      x.dispose();
    }
  });
}
