import * as THREE from 'three';
import { EXPANSION_FILES } from '../assets/expansionFiles';
import { expansionHeld, expansionProp, resolveExpansionAsset, type PropPlaceholder } from '../content/expansionAssets';

/**
 * The Pacha expansion's placeholder props (content/expansionAssets.ts §10 kind P), built from
 * primitives or from an existing mesh re-tinted. Used by the world's prop instancer for baked props
 * (a `placeholder:<id>` path) and by render/views/expansionViews.ts for interactables. It loads after Play, in the
 * deferred chunk (render/ExpansionPlaceholders.ts). The
 * model's feet are at y = 0 and it faces +Z, like every prop.
 */

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** The primitive for a placeholder. Fresh geometry and materials: the caller owns and disposes them. */
export function buildPlaceholderProp(p: PropPlaceholder): THREE.Group {
  const [w, h, d] = p.size;
  const mat = new THREE.MeshStandardMaterial({
    color: p.color,
    roughness: 0.8,
    emissive: p.glow ?? 0x000000,
    emissiveIntensity: p.glow === undefined ? 0 : 0.8,
    transparent: (p.opacity ?? 1) < 1,
    opacity: p.opacity ?? 1,
  });
  mat.name = 'placeholder_prop';
  const g = new THREE.Group();
  g.name = 'placeholder_prop';
  const add = (geo: THREE.BufferGeometry, y: number, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };
  const r = w / 2;
  switch (p.shape) {
    case 'sphere':
      add(new THREE.SphereGeometry(r, 16, 12), h / 2, 1, h / w, d / w);
      break;
    case 'box':
      add(box(w, h, d), h / 2);
      break;
    case 'cylinder':
      add(new THREE.CylinderGeometry(r * 0.85, r, h, 16), h / 2, 1, 1, d / w);
      break;
    case 'cone':
      add(new THREE.ConeGeometry(r, h, 12), h / 2, 1, 1, d / w);
      break;
    case 'dome':
      add(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1, h / r, d / w);
      break;
    case 'disc':
      add(new THREE.CylinderGeometry(r, r, Math.max(h, 0.02), 24), Math.max(h, 0.02) / 2, 1, 1, d / w);
      break;
    case 'card':
      add(box(w, h, Math.max(d, 0.02)), h / 2);
      break;
    case 'post':
      // A post with a board across its top (a signpost, an easel, a scarecrow's cross).
      add(new THREE.CylinderGeometry(0.06, 0.07, h, 8), h / 2);
      add(box(w, Math.min(0.35, h * 0.2), Math.max(d, 0.04)), h - Math.min(0.35, h * 0.2));
      break;
    case 'stick':
      // A held tool: a shaft and a head.
      add(new THREE.CylinderGeometry(Math.min(0.025, w / 2), Math.min(0.03, w / 2), h, 6), h / 2);
      add(box(w, 0.14, Math.max(d, 0.02)), h - 0.07);
      break;
    case 'sparkle':
      add(new THREE.OctahedronGeometry(r, 0), h / 2);
      break;
  }
  return g;
}

/**
 * Re-tint a loaded model in place: its materials are replaced by tinted copies (the template's own
 * are shared), and `flip` turns it upside down about its middle, standing on y = 0 again.
 */
export function tintModel(root: THREE.Object3D, tint: number, flip = false, own?: THREE.Material[]): THREE.Object3D {
  const c = new THREE.Color(tint);
  const copies = new Map<THREE.Material, THREE.Material>();
  const copy = (m: THREE.Material) => {
    let k = copies.get(m);
    if (!k) {
      k = m.clone();
      const col = (k as THREE.MeshStandardMaterial).color as THREE.Color | undefined;
      if (col) col.multiply(c);
      copies.set(m, k);
      own?.push(k);
    }
    return k;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material);
  });
  if (flip) {
    const b = new THREE.Box3().setFromObject(root);
    const pivot = new THREE.Group();
    const top = b.max.y;
    root.rotation.x = Math.PI;
    root.position.y = top;
    pivot.add(root);
    return pivot;
  }
  return root;
}

/**
 * A prop id's scene: its real file (EXPANSION_FILES) when it has one, else its re-used mesh re-tinted,
 * else its primitive. A file or mesh that fails to load falls back to the primitive.
 */
export async function placeholderPropScene(
  id: string,
  load: (path: string) => Promise<THREE.Group>,
  files: Readonly<Record<string, string>> = EXPANSION_FILES,
): Promise<THREE.Group> {
  const a = expansionProp(id);
  if (!a) throw new Error(`unknown expansion prop ${id}`);
  const p = a.placeholder;
  const r = resolveExpansionAsset(id, files);
  try {
    if (r?.source === 'file') return await load(r.file);
    const reuse = p.reuse;
    if (reuse && reuse.model !== 'chest') {
      const scene = await load(reuse.model);
      const out = new THREE.Group();
      out.add(tintModel(scene, reuse.tint, reuse.flip));
      return out;
    }
  } catch (err) {
    console.warn(`[props] ${id}: its model failed to load; drawing its placeholder`, err);
  }
  return buildPlaceholderProp(p);
}

/**
 * Tint an expansion staff's mesh (it re-uses an existing staff: content/expansionAssets.ts `held`)
 * in place, its tinted material copies pushed to `own` for the caller to free. Any other item: nothing.
 */
export function tintStaff(item: string, root: THREE.Object3D, own: THREE.Material[]): void {
  const held = expansionHeld(item);
  if (held?.slot === 'staff') tintModel(root, held.tint, false, own);
}
