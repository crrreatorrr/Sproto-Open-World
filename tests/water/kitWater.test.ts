import { NodeIO, type Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { beforeAll, describe, expect, it } from 'vitest';
import { LACE, kitWater, type KitWater } from '../../src/world/water/kitWater';
import { KIND } from '../../src/world/water/modelWater';
import { waveMap } from '../../src/world/water/waveMap';

/** The water that is laid over the scenery kits' own models, from the files that ship. */

const MODELS = ['wf_fall_tall', 'wf_fall_mid', 'wf_cascade_steps', 'wf_mist', 'river_foam_ring'];
const laid = new Map<string, { kit: KitWater; lo: number[]; hi: number[] }>();

/** A primitive's corners, in metres. */
function corners(p: Primitive, name: string): Float32Array | null {
  const a = p.getAttribute(name);
  if (!a) return null;
  const size = a.getElementSize(), out = new Float32Array(a.getCount() * size), one: number[] = [];
  for (let i = 0; i < a.getCount(); i++) out.set(a.getElement(i, one), i * size);
  return out;
}

beforeAll(async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  await Promise.all(MODELS.flatMap((stem) => ['', '-lod1'].map(async (lod) => {
    const doc = await io.read(`public/assets/models/props/${stem}${lod}.glb`);
    for (const node of doc.getRoot().listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
      if (p.getMaterial()?.getName() !== 'fx_water') continue;
      const position = corners(p, 'POSITION')!, m = node.getWorldMatrix(), lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
      for (let i = 0; i < position.length; i += 3) {
        const [x, y, z] = position.slice(i, i + 3);
        for (let k = 0; k < 3; k++) {
          position[i + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k];
          lo[k] = Math.min(lo[k], position[i + k]);
          hi[k] = Math.max(hi[k], position[i + k]);
        }
      }
      laid.set(stem + lod, { kit: kitWater(stem, position, corners(p, 'TEXCOORD_0'), p.getIndices()!.getArray()!, lod !== '')!, lo, hi });
    }
  })));
});

const count = (k: KitWater) => k.position.length / 3;
const kinds = (k: KitWater) => new Set(Array.from({ length: count(k) }, (_, i) => k.water[i * 4]));

describe('the kits\' water', () => {
  it.each(MODELS.flatMap((s) => [s, `${s}-lod1`]))('%s is whole: every number is finite and every corner is there', (name) => {
    const { kit } = laid.get(name)!, n = count(kit);
    expect(kit.index.length).toBeGreaterThan(0);
    expect(Math.max(...kit.index)).toBeLessThan(n);
    expect([kit.normal.length, kit.uv.length, kit.water.length]).toEqual([n * 3, n * 2, n * 4]);
    for (const list of Object.values(kit)) expect(list.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < n; i++) expect(Math.hypot(...kit.normal.slice(i * 3, i * 3 + 3))).toBeCloseTo(1, 3);
  });

  it.each(['wf_fall_tall', 'wf_fall_mid'])('%s is a smooth sheet with a veil before it, from the lip to the foot, with spray where it lands', (name) => {
    const { kit, lo, hi } = laid.get(name)!, falls = Array.from({ length: count(kit) }, (_, i) => i).filter((i) => Math.floor(kit.water[i * 4]) === KIND.fall);
    expect(kinds(kit)).toEqual(new Set([KIND.fall, KIND.fall + 0.25, KIND.mist]));
    const drop = Math.max(...falls.map((i) => kit.water[i * 4 + 1]));
    expect(drop).toBeGreaterThan((hi[1] - lo[1]) * 0.9);
    for (const i of falls) {
      // Metres dropped and metres to go. The strands at its sides leave the edge a little lower.
      const [, d, , over] = kit.water.slice(i * 4, i * 4 + 4);
      expect(Math.min(d, over)).toBeGreaterThanOrEqual(0);
      expect(d + over).toBeLessThanOrEqual(drop + 1e-3);
      expect(d + over).toBeGreaterThan(drop / 2);
      expect(Math.abs(kit.uv[i * 2])).toBeLessThanOrEqual(1);
    }
  });

  it('the cascade has a sheet for each of its steps', () => {
    const { kit } = laid.get('wf_cascade_steps')!;
    // Each starts its fall afresh.
    const lips = new Set(Array.from({ length: count(kit) }, (_, i) => i).filter((i) => kit.water[i * 4] === KIND.fall && kit.water[i * 4 + 1] === 0).map((i) => kit.position[i * 3 + 1].toFixed(1)));
    expect(lips.size).toBeGreaterThanOrEqual(3);
  });

  it('a heap of mist is a few puffs, each at one point that opens towards the camera', () => {
    const { kit, lo, hi } = laid.get('wf_mist')!;
    expect(kinds(kit)).toEqual(new Set([KIND.mist]));
    expect(count(kit) % 4).toBe(0);
    for (let i = 0; i < count(kit); i += 4) {
      const at = (k: number) => kit.position.slice((i + k) * 3, (i + k) * 3 + 3);
      for (let k = 1; k < 4; k++) expect(at(k)).toEqual(at(0));
      at(0).forEach((v, k) => { expect(v).toBeGreaterThanOrEqual(lo[k]); expect(v).toBeLessThanOrEqual(hi[k]); });
      expect(kit.uv.slice(i * 2, i * 2 + 8)).toEqual([-1, -1, 1, -1, 1, 1, -1, 1]);
    }
  });

  it('the foam round a rock is one flat ring', () => {
    const { kit } = laid.get('river_foam_ring')!;
    expect(kinds(kit)).toEqual(new Set([LACE]));
    expect(new Set(kit.position.filter((_, i) => i % 3 === 1)).size).toBe(1);
  });

  it('far off, there is less of it', () => {
    for (const name of ['wf_fall_tall', 'wf_fall_mid']) expect(count(laid.get(`${name}-lod1`)!.kit)).toBeLessThan(count(laid.get(name)!.kit));
  });

  it('water of a shape it does not know falls as the model has it', () => {
    const kit = kitWater('river_mill', [0, 2, 0, 1, 2, 0, 0, 0, 0], null, [0, 1, 2], false)!;
    expect(kit.position).toEqual([0, 2, 0, 1, 2, 0, 0, 0, 0]);
    expect([kit.water[0], kit.water[1], kit.water[9]]).toEqual([KIND.fall, 0, 2]);
    expect(Math.abs(kit.normal[2])).toBeCloseTo(1);
    // A fall with no sheet to be found is still a fall.
    expect(kinds(kitWater('wf_new', [0, 2, 0, 1, 2, 0, 0, 0, 0], [0, 0, 0.2, 0, 0, 1], [0, 1, 2], false)!)).toEqual(new Set([KIND.fall]));
    // What is not from the kits is read as a fountain (modelWater.ts).
    expect(kitWater('new_fountain', [0, 2, 0, 1, 2, 0, 0, 0, 0], null, [0, 1, 2], false)).toBeNull();
  });
});

describe('the wave map', () => {
  const map = waveMap(), { data, width: n } = map.image as unknown as { data: Uint8Array; width: number };
  const at = (x: number, z: number, k: number) => data[(((z + n) % n) * n + ((x + n) % n)) * 4 + k];

  it('repeats without a seam', () => {
    for (const k of [0, 1, 2, 3]) {
      const step = (x: number) => {
        let sum = 0;
        for (let i = 0; i < n; i++) sum += Math.abs(at(x + 1, i, k) - at(x, i, k)) + Math.abs(at(i, x + 1, k) - at(i, x, k));
        return sum;
      };
      const inside = Array.from({ length: n - 1 }, (_, x) => step(x));
      expect(step(n - 1)).toBeLessThanOrEqual(Math.max(...inside));
    }
  });

  it('is level on the whole, and its slopes are those of its heights', () => {
    const mean = [0, 0, 0, 0];
    for (let i = 0; i < data.length; i++) mean[i % 4] += data[i] / (n * n);
    for (const k of [0, 1, 3]) expect(Math.abs(mean[k] - 128)).toBeLessThan(3);
    let same = 0;
    for (let i = 0; i < 400; i++) {
      const x = (i * 37) % n, z = (i * 53) % n, rise = at(x + 1, z, 3) - at(x - 1, z, 3);
      same += Math.sign(rise) * Math.sign(at(x, z, 0) - 128);
    }
    expect(same).toBeGreaterThan(300);
  });
});
