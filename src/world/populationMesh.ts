import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type PopulationLoader = (path: string) => Promise<GLTF>;

// AssetLoader.gltf returns an uncached asset. GLTFLoader may decode an ImageBitmap,
// whose backing store isn't released by Texture.dispose().
function releaseMap(map: THREE.Texture): void {
  map.dispose();
  (map.image as ImageBitmap | undefined)?.close?.();
}

function paintBatch(mesh: THREE.InstancedMesh, map: THREE.Texture): void {
  const painted = new THREE.MeshLambertMaterial({ vertexColors: true, map });
  mesh.material = painted;
  mesh.addEventListener('dispose', function release() {
    mesh.removeEventListener('dispose', release);
    painted.dispose();
    releaseMap(map);
  });
}

/** Keep drawing the cheap fallback while the first visible batch requests its own art.
 * One painted rigid mesh per batch, with an optional coat or garment map.
 * Never modify the fallback Lambert material shared by other species or roles. */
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
  const use = mesh.parent && parts.length === 1 && !Array.isArray(part.material) && part.geometry.hasAttribute('color');
  for (const p of parts) {
    for (const m of Array.isArray(p.material) ? p.material : [p.material]) {
      const map = (m as THREE.MeshStandardMaterial).map;
      m.dispose();
      if (!map) continue;
      if (use && p.geometry.hasAttribute('uv')) paintBatch(mesh, map);
      else releaseMap(map);
    }
    if (!use) p.geometry.dispose();
  }
  if (use) {
    mesh.geometry.dispose();
    mesh.geometry = part.geometry.applyMatrix4(part.matrixWorld);
    mesh.boundingSphere = mesh.boundingBox = null;
  }
}
