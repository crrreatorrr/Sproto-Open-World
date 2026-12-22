import * as THREE from 'three';

/** What a mesh may carry to be merged: all a static, textured or plain model has. */
const MERGED = ['position', 'normal', 'uv'] as const;

/**
 * Draw the parts of a static model that share a material as one mesh, looking exactly as before:
 * the same triangles, materials and shadows, in fewer draw calls. Works in place on a fresh clone
 * (the shared geometry is only read); empty nodes such as sockets stay. Returns the new geometry,
 * for the caller to free.
 */
export function mergeByMaterial(root: THREE.Object3D): THREE.BufferGeometry[] {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const groups = new Map<string, THREE.Mesh[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || m === root || Array.isArray(m.material) || m.matrixWorld.determinant() < 0) return;
    const has = Object.keys(m.geometry.attributes).sort();
    if (!has.includes('position') || has.some((a) => !(MERGED as readonly string[]).includes(a)) || Object.keys(m.geometry.morphAttributes).length) return;
    const key = [m.material.uuid, m.castShadow, m.receiveShadow, m.visible, has].join('|');
    groups.set(key, [...(groups.get(key) ?? []), m]);
  });
  const made: THREE.BufferGeometry[] = [];
  for (const parts of groups.values()) {
    if (parts.length < 2) continue;
    const geometry = joined(parts, toRoot);
    made.push(geometry);
    const mesh = new THREE.Mesh(geometry, parts[0].material);
    mesh.castShadow = parts[0].castShadow;
    mesh.receiveShadow = parts[0].receiveShadow;
    mesh.visible = parts[0].visible;
    for (const p of parts) {
      // Its children hang on it: an empty node takes its place.
      const empty = new THREE.Object3D();
      empty.name = p.name;
      empty.position.copy(p.position);
      empty.quaternion.copy(p.quaternion);
      empty.scale.copy(p.scale);
      const parent = p.parent!;
      parent.remove(p);
      if (!p.children.length) continue;
      empty.add(...p.children);
      parent.add(empty);
    }
    root.add(mesh);
  }
  return made;
}

/** The parts' geometry in the root's space, as plain floats (the files' own is quantized). */
function joined(parts: readonly THREE.Mesh[], toRoot: THREE.Matrix4): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const total = parts.reduce((n, p) => n + p.geometry.getAttribute('position').count, 0);
  const index: number[] = [];
  const matrix = new THREE.Matrix4();
  const normalMatrix = new THREE.Matrix3();
  const v = new THREE.Vector3();
  for (const name of MERGED) {
    if (!parts[0].geometry.hasAttribute(name)) continue;
    const size = name === 'uv' ? 2 : 3;
    const data = new Float32Array(total * size);
    let at = 0;
    for (const p of parts) {
      matrix.multiplyMatrices(toRoot, p.matrixWorld);
      normalMatrix.getNormalMatrix(matrix);
      const from = p.geometry.getAttribute(name);
      for (let i = 0; i < from.count; i++, at += size) {
        if (name === 'uv') {
          data[at] = from.getX(i);
          data[at + 1] = from.getY(i);
          continue;
        }
        v.fromBufferAttribute(from, i);
        if (name === 'position') v.applyMatrix4(matrix);
        else v.applyMatrix3(normalMatrix).normalize();
        v.toArray(data, at);
      }
    }
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  let base = 0;
  for (const p of parts) {
    const own = p.geometry.getIndex();
    const count = p.geometry.getAttribute('position').count;
    for (let i = 0, n = own ? own.count : count; i < n; i++) index.push(base + (own ? own.getX(i) : i));
    base += count;
  }
  out.setIndex(index);
  return out;
}
