import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type PopulationLoader = (path: string) => Promise<GLTF>;

/** Keep drawing the cheap fallback while the first visible batch requests its own art.
 * The Blender kit exports one rigid mesh in metres with vertex paint and no textures.
 * Reuse the batch's material, matrices and draw count, even on a late load. */
export async function dressBatch(mesh: THREE.InstancedMesh, name: string, load: PopulationLoader): Promise<void> {
  let asset: GLTF;
  try {
    asset = await load(`assets/models/life/${name}.glb`);
  } catch {
    return;
  }
  const parts: THREE.Mesh[] = [];
  asset.scene.updateMatrixWorld(true);
  asset.scene.traverse(o => { if (o instanceof THREE.Mesh) parts.push(o); });
  const part = parts[0];
  const use = mesh.parent && parts.length === 1 && part.geometry.hasAttribute('color');
  for (const p of parts) {
    for (const m of Array.isArray(p.material) ? p.material : [p.material]) m.dispose();
    if (!use) p.geometry.dispose();
  }
  if (use) {
    mesh.geometry.dispose();
    mesh.geometry = part.geometry.applyMatrix4(part.matrixWorld);
    mesh.boundingSphere = mesh.boundingBox = null;
  }
}
