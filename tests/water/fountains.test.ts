import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { beforeAll, describe, expect, it } from 'vitest';
import { G } from '../../src/world/water/hydraulics';
import { KIND, landing, outTo, readModelWater, type ModelWater } from '../../src/world/water/modelWater';

/**
 * Every fountain and well in public/assets/models/props, as the game will read it. A new model is checked
 * here by itself: if this fails, docs/superpowers/plans/2026-12-23-fountain-water.md says how its water
 * should be labelled.
 */

const DIR = 'public/assets/models/props';
const files = fs.readdirSync(DIR).filter((f) => /_(fountain|well|spring)\.glb$/.test(f));
interface Found extends ModelWater {
  position: number[];
}
const models = new Map<string, Found>();

beforeAll(async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  for (const f of files) {
    const doc = await io.read(`${DIR}/${f}`);
    for (const node of doc.getRoot().listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
      if (!p.getMaterial()?.getName().startsWith('fx_water')) continue;
      const m = node.getWorldMatrix(), at = p.getAttribute('POSITION')!, tex = p.getAttribute('TEXCOORD_0'), position: number[] = [], uv: number[] = [];
      for (let i = 0; i < at.getCount(); i++) {
        const [x, y, z] = at.getElement(i, [0, 0, 0]);
        for (let k = 0; k < 3; k++) position.push(m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]);
        if (tex) uv.push(...tex.getElement(i, [0, 0]));
      }
      expect(models.has(f), `${f} keeps all its water in one mesh`).toBe(false);
      models.set(f, { position, ...readModelWater(position, tex ? uv : null, p.getIndices()!.getArray()!) });
    }
  }
}, 60000);

const count = (m: Found, kind: number) => m.attribute.filter((v, i) => i % 4 === 0 && v === kind).length;

describe('the fountains and wells that ship', () => {
  it('are all there', () => expect(files.length).toBeGreaterThanOrEqual(8));

  it.each(files)('%s: its water is found, and falls the way water does', (f) => {
    const m = models.get(f)!;
    expect(m, 'it has a material called fx_water…').toBeDefined();
    expect(m.attribute.every(Number.isFinite)).toBe(true);
    expect(m.pools.length).toBeGreaterThan(0);
    // A person can see into it, or it is wide enough to stand in: not a stray scrap.
    expect(Math.max(...m.pools.map((p) => p.r))).toBeGreaterThan(0.8);
    const lowest = Math.min(...m.pools.map((p) => p.y));
    for (const s of m.streams) {
      expect(s.time).toBeGreaterThan(0.15);
      expect(s.time).toBeLessThan(2.5);
      // It may stop on a ledge on the way, but never under the lowest pool.
      expect(landing(s).y).toBeGreaterThan(lowest - 0.15);
      // The drops thrown along it stay by the water that is drawn. (Its rows may be 2 m apart, so this looks sideways.)
      for (const t of [0.1, 0.5, 0.9].map((k) => k * s.time)) {
        const x = s.x + s.vx * t, y = s.y + s.vy * t - (G * t * t) / 2, z = s.z + s.vz * t;
        let near = Infinity;
        for (let i = 0; i < m.position.length; i += 3) if ([KIND.stream, KIND.run].some((k) => k === m.attribute[(i / 3) * 4]) && Math.abs(m.position[i + 1] - y) < 1.2) near = Math.min(near, Math.hypot(m.position[i] - x, m.position[i + 2] - z));
        expect(near, 'metres from its path to its water').toBeLessThan(0.6);
      }
    }
    if (f.includes('fountain')) {
      expect(m.streams.length).toBeGreaterThan(3);
      const down = m.streams.filter((s) => m.pools.some((p) => Math.abs(p.y - landing(s).y) < 0.2 && outTo(p, landing(s).x - p.x, landing(s).z - p.z) < 1));
      expect(down.length, 'streams that end in a pool').toBeGreaterThan(m.streams.length * 0.3);
    }
  });

  it('keep the Rootdeep mushroom’s two spirals, its four pours and its drips', () => {
    const m = models.get('rootdeep_fountain.glb')!;
    expect(m.streams).toHaveLength(6);
    expect(m.rings).toHaveLength(6);
    // Every drop under the spirals, and all of them over the water.
    expect(m.drips).toHaveLength(60);
    expect(count(m, KIND.solid)).toBe(0);
    const pool = m.pools[0];
    for (const d of m.drips) expect(Math.hypot(d.x - pool.x, d.z - pool.z)).toBeLessThan(pool.r);
    let slowest = 0;
    for (let i = 0; i < m.attribute.length; i += 4) if (m.attribute[i] === KIND.run) slowest = Math.max(slowest, m.attribute[i + 1]);
    expect(slowest).toBeGreaterThan(4);
    expect(slowest).toBeLessThan(8);
    // Nothing else that ships winds like that.
    for (const [f, other] of models) if (other !== m) expect(count(other, KIND.run), f).toBe(0);
  });

  it('keep what is not water: the Frostspine lens, the glass roof, the gold', () => {
    const lens = models.get('mountains_fountain.glb')!;
    const glass = lens.position.filter((_, i) => i % 3 === 1).filter((y, i) => y > 5.2 && lens.attribute[i * 4] === KIND.solid);
    expect(glass.length).toBeGreaterThan(500);
    expect(Math.max(...lens.streams.map((s) => s.y))).toBeLessThan(5.2);
    for (const f of ['sprout_fountain.glb', 'bellmere_fountain.glb', 'pacha_fountain.glb']) expect(count(models.get(f)!, KIND.solid), f).toBeGreaterThan(3000);
  });
});
