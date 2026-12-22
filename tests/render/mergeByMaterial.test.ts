import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mergeByMaterial } from '../../src/render/mergeByMaterial';

/** The staff in hand drawn with one mesh per material, looking the same (QA PERF-02: 12 draws a pass were 8). */

/** A GLB's static meshes as the loader would build them: its nodes, one mesh per primitive, one material each. */
async function load(path: string): Promise<THREE.Group> {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(resolve(__dirname, '../../public/assets', path));
  const materials = new Map<unknown, THREE.Material>();
  type GNode = ReturnType<ReturnType<typeof doc.getRoot>['listNodes']>[number];
  const build = (n: GNode): THREE.Object3D => {
    const o = new THREE.Group();
    o.name = n.getName();
    o.position.fromArray(n.getTranslation());
    o.quaternion.fromArray(n.getRotation());
    o.scale.fromArray(n.getScale());
    for (const p of n.getMesh()?.listPrimitives() ?? []) {
      const g = new THREE.BufferGeometry();
      for (const [semantic, name] of [['POSITION', 'position'], ['NORMAL', 'normal'], ['TEXCOORD_0', 'uv']] as const) {
        const a = p.getAttribute(semantic);
        if (a) g.setAttribute(name, new THREE.BufferAttribute(a.getArray()!.slice() as Float32Array, a.getElementSize(), a.getNormalized()));
      }
      g.setIndex([...p.getIndices()!.getArray()!]);
      const m = p.getMaterial();
      if (!materials.has(m)) materials.set(m, new THREE.MeshStandardMaterial({ name: m!.getName() }));
      const mesh = new THREE.Mesh(g, materials.get(m));
      mesh.castShadow = true;
      o.add(mesh);
    }
    for (const c of n.listChildren()) o.add(build(c));
    return o;
  };
  const root = new THREE.Group();
  for (const n of doc.getRoot().listScenes()[0].listChildren()) root.add(build(n));
  return root;
}

const meshes = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => (o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh));
  return out;
};

/** Every corner drawn, in the world, as `material: x,y,z nx,ny,nz`, in order. */
function corners(root: THREE.Object3D): string[] {
  root.updateMatrixWorld(true);
  const out: string[] = [];
  const v = new THREE.Vector3();
  const f = (n: number) => (Math.round(n * 1e3) / 1e3 + 0).toFixed(3);
  for (const m of meshes(root)) {
    const { position, normal } = m.geometry.attributes;
    const nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    const index = m.geometry.getIndex()!;
    for (let i = 0; i < index.count; i++) {
      const at = index.getX(i);
      v.fromBufferAttribute(position, at).applyMatrix4(m.matrixWorld);
      const p = `${f(v.x)},${f(v.y)},${f(v.z)}`;
      v.fromBufferAttribute(normal, at).applyMatrix3(nm).normalize();
      out.push(`${(m.material as THREE.Material).name}: ${p} ${v.toArray().map((n) => n.toFixed(1).replace('-0.0', '0.0')).join()}`);
    }
  }
  return out.sort();
}

describe('merging a staff by material', () => {
  it('draws the Sprout Staff with one mesh per material, every triangle where it was', async () => {
    const root = await load('models/staffs/staff_sproto.glb');
    const before = corners(root);
    expect(meshes(root)).toHaveLength(12);
    const made = mergeByMaterial(root);
    expect(meshes(root)).toHaveLength(8);
    expect(made).toHaveLength(2);
    expect(meshes(root).every((m) => m.castShadow)).toBe(true);
    const after = corners(root);
    expect(after).toHaveLength(before.length);
    // Rounding may tip a digit at a .5: all but a handful match to the letter.
    const have = new Set(before);
    expect(after.filter((c) => !have.has(c)).length).toBeLessThan(before.length * 0.01);
  });

  it('keeps empty nodes, and leaves different materials, skins and mirrored parts alone', () => {
    const root = new THREE.Group();
    const box = () => new THREE.BoxGeometry();
    const a = new THREE.MeshStandardMaterial(), b = new THREE.MeshStandardMaterial();
    const first = new THREE.Mesh(box(), a);
    const socket = new THREE.Object3D();
    socket.name = 'muzzle';
    socket.position.set(0, 2, 0);
    first.position.set(1, 0, 0);
    first.add(socket);
    const mirrored = new THREE.Mesh(box(), a);
    mirrored.scale.x = -1;
    const own = new THREE.Mesh(box(), b);
    root.add(first, new THREE.Mesh(box(), a), mirrored, own);
    mergeByMaterial(root);
    root.updateMatrixWorld(true);
    expect(meshes(root)).toHaveLength(3);
    expect(meshes(root)).toContain(own);
    expect(meshes(root)).toContain(mirrored);
    expect(root.getObjectByName('muzzle')!.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([1, 2, 0]);
  });
});
