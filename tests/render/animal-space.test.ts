import { describe, it, expect } from 'vitest';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { settle, steer } from '../../src/world/animalSpace';

const ground = () => 0;

describe('animal clearance', () => {
  it('separates a stationary player and other animals, leaving already posed animals alone', () => {
    const first = { x: 1, z: 1, heading: 0 };
    settle(first, 1.8, 1, 1, [], ground);
    const start = { ...first };
    expect(first.z - 1).toBeGreaterThan(1.35);
    const next = { x: first.x, z: first.z, heading: Math.PI / 2 };
    settle(next, 1.2, 1, 1, [first], ground);
    expect(next.x - first.x).toBeGreaterThan(1.5);
    expect(first).toEqual(start);
    expect(steer(next, Math.PI / 2)).toBeCloseTo(Math.PI / 2);
    expect(Math.sin(steer(next, -Math.PI / 2))).toBeGreaterThan(0);
  });

  it('keeps a shoulder away from a trunk in the adjoining cell, but passes beneath overhead shapes', () => {
    const animal = { x: 63.9, z: 1, heading: 0 };
    settle(animal, 1, 0, 0, [], ground, (x, z) => x === 1 && z === 0 ? [
      { kind: 'cylinder', pos: [64.1, 1, 1], height: 2, radius: .5 },
      { kind: 'box', pos: [64, 6, 1], half: [8, 1, 8], yaw: .3 },
    ] : undefined);
    expect(animal.x).toBeCloseTo(64.1 - .5 - .53);
    expect(animal.z).toBe(1);
  });

  it('resolves a spawn inside a rotated fence along its short axis', () => {
    const animal = { x: 0, z: 0, heading: 0 };
    const yaw = .78;
    settle(animal, 1, 10, 10, [], ground, (x, z) => x === 0 && z === 0 ? [
      { kind: 'box', pos: [0, 1, 0], half: [4, 1, .1], yaw },
    ] : undefined);
    expect(animal.x).toBeCloseTo(.63 * Math.sin(yaw));
    expect(animal.z).toBeCloseTo(.63 * Math.cos(yaw));
  });

  it('tilts planted feet with the heightfield and stays finite at unloaded edges', () => {
    const animal = { x: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
    settle(animal, 1, 5, 0, [], (x, z) => .17*x + .12*z);
    expect(animal.pitch).toBeCloseTo(-Math.atan(.12));
    expect(animal.roll).toBeCloseTo(Math.atan(.17));
    settle(animal, 1, 5, 0, [], (x, z) => x || z ? null : 62);
    expect(Math.abs(animal.pitch) + Math.abs(animal.roll)).toBe(0);
  });
});

// The exporter may split vertices at a colour boundary, e.g. the hoof.
// Rejoin by position for topology checks. A single draw alone does not
// guarantee that the torso and legs form a continuous painted surface.
describe('exported mammal skins', () => {
  it.each(['cow', 'goat', 'sheep', 'deer', 'lost_lamb', 'cat', 'otter', 'rabbit', 'snow_hare', 'marmot', 'squirrel'])('joins the feet to the %s torso', async name => {
    await MeshoptDecoder.ready;
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    const doc = await io.read('public/assets/models/life/' + name + '.glb');
    const root = doc.getRoot();
    const mesh = root.listMeshes()[0].listPrimitives()[0];
    const bones = root.listSkins()[0].listJoints();
    const points = mesh.getAttribute('POSITION')!, uv = mesh.getAttribute('TEXCOORD_0')!;
    const joints = mesh.getAttribute('JOINTS_0')!, weights = mesh.getAttribute('WEIGHTS_0')!;
    const parent = Array.from({length: points.getCount()}, (_, i) => i);
    const find = (i: number): number => parent[i] === i ? i : (parent[i] = find(parent[i]));
    const seen = new Map<string, number>();
    for (let i=0; i<parent.length; i++) {
      const key = points.getElement(i, []).join(',');
      const other = seen.get(key);
      if (other !== undefined) {
        parent[i] = other;
        expect(uv.getElement(i, [])).toEqual(uv.getElement(other, []));
        expect(joints.getElement(i, [])).toEqual(joints.getElement(other, []));
        expect(weights.getElement(i, [])).toEqual(weights.getElement(other, []));
      } else seen.set(key, i);
    }
    const welded = parent.slice();
    const indices = mesh.getIndices()!.getArray()!;
    for (let i=0; i<indices.length; i+=3) {
      parent[find(indices[i])] = find(indices[i+1]);
      parent[find(indices[i+1])] = find(indices[i+2]);
    }
    const feet = new Set<number>();
    const limbs = new Set<string>();
    for (let i=0; i<parent.length; i++) {
      const ids = joints.getElement(i, []);
      weights.getElement(i, []).forEach((w, j) => {
        const bone = bones[ids[j]].getName();
        if (w > .5 && bone.endsWith('Paw')) {
          limbs.add(bone);
          feet.add(find(i));
        }
      });
    }
    expect(limbs.size).toBe(name === 'squirrel' ? 2 : 4);
    expect(feet.size).toBe(1);
    // A split or overlapping seam can still belong to a single component.
    // Every edge in the leg and torso shell needs exactly two faces.
    const edges = new Map<number, number>();
    for (let i = 0; i < indices.length; i += 3) {
      if (!feet.has(find(indices[i]))) continue;
      for (let j = 0; j < 3; j++) {
        const a = welded[indices[i+j]], b = welded[indices[i+(j+1)%3]];
        const key = Math.min(a, b) * parent.length + Math.max(a, b);
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    expect(new Set(edges.values())).toEqual(new Set([2]));
  });
});
