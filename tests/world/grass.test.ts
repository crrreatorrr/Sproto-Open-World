import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { encodeCellBin } from '../../src/content/world/codec';
import { CELL_RES } from '../../src/content/world/format';
import { GRASS_REACH, GrassField } from '../../src/world/GrassField';
import {
  GRASS_CANDIDATES, GRASS_FAR, GRASS_STEP, GRASS_STRIDE, gatherGrass, grassDensity, scatterGrass,
} from '../../src/world/grassScatter';

const heights = new Float32Array(CELL_RES ** 2);
const grass = new Uint8Array(CELL_RES ** 2 * 4).fill(255);
const cell = { cx: 0, cz: 0, props: {} };
const batch = () => ({ tufts: new Float32Array(GRASS_CANDIDATES * GRASS_STRIDE), count: 0 });

function field(weight = 255) {
  const out = batch();
  out.count = scatterGrass(out.tufts, heights, grass.map(() => weight), 0, cell, {}, 0, 0);
  return out;
}

describe('meadow grass', () => {
  it('preserves each tuft on reload and varies height, colour and spread in a single cell', () => {
    const a = field();
    expect(a.count).toBe(GRASS_CANDIDATES);
    expect(a.tufts).toEqual(field().tufts);
    for (const offset of [5, 6, 7]) {
      const values = a.tufts.filter((_, i) => i % GRASS_STRIDE === offset);
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.6);
    }
  });

  it('leaves bare ground clear and shortens the same plants along grass margins', () => {
    expect(field(0).count).toBe(0);
    const fringe = field(145), meadow = field();
    expect(fringe.count).toBeGreaterThan(0);
    expect(fringe.count).toBeLessThan(meadow.count);
    for (let i = 0; i < fringe.count * GRASS_STRIDE; i += GRASS_STRIDE) {
      const index = Math.round(fringe.tufts[i + 3] * GRASS_CANDIDATES) * GRASS_STRIDE;
      expect(fringe.tufts[i]).toBe(meadow.tufts[index]);
      expect(fringe.tufts[i + 5]).toBeLessThan(meadow.tufts[index + 5]);
    }
  });

  it('keeps every visible rank exactly once as the player moves between uploads', () => {
    const source = field();
    const batches = [batch(), batch()];
    gatherGrass(batches, source, 0, 0);
    const ranks = new Set<number>();
    for (const { count, tufts } of batches) {
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count * GRASS_STRIDE; i += GRASS_STRIDE) {
        ranks.add(tufts[i + 3]);
        expect(Math.hypot(tufts[i], tufts[i + 2])).toBeLessThan(GRASS_FAR + GRASS_STEP);
      }
    }
    expect(ranks.size).toBe(batches[0].count + batches[1].count);
    for (let i = 0; i < source.tufts.length; i += GRASS_STRIDE) {
      const d = Math.hypot(source.tufts[i] - GRASS_STEP, source.tufts[i + 2]);
      const rank = source.tufts[i + 3];
      if (rank < grassDensity(d)) expect(ranks.has(rank)).toBe(true);
    }
  });

  it('keeps the same meadow to a shorter distance on Low, and all of it on the other qualities', () => {
    const source = field();
    const gather = (reach?: number) => {
      const batches = [batch(), batch()];
      gatherGrass(batches, source, 0, 0, reach);
      const far = batches.flatMap(({ count, tufts }) => Array.from({ length: count }, (_, i) => Math.hypot(tufts[i * GRASS_STRIDE], tufts[i * GRASS_STRIDE + 2])));
      return { count: far.length, far: Math.max(...far) };
    };
    const low = gather(GRASS_REACH.low), full = gather();
    expect(low.far).toBeLessThan(GRASS_FAR * GRASS_REACH.low + GRASS_STEP);
    expect(low.count).toBeLessThan(full.count * 0.6);
    expect(low.count).toBeGreaterThan(0);
    // Close to the player nothing is thinner.
    expect(grassDensity(4, GRASS_REACH.low)).toBe(1);
    expect(gather(GRASS_REACH.medium)).toEqual(full);
    expect(gather(GRASS_REACH.high)).toEqual(full);
  });

  it('refreshes both levels when a neighbouring cell arrives and clears them on teleport', () => {
    const range = { min: 0, max: 10 };
    const bin = encodeCellBin(heights, grass, range).buffer as ArrayBuffer;
    const source = { grassSource: (cx: number, cz: number) => cz === 0 && (cx === 0 || cx === 1)
      ? { bin, json: { ...cell, cx } } : null };
    const meadow = new GrassField(0, {}, range);
    const meshes = meadow.root.children as THREE.Mesh<THREE.InstancedBufferGeometry>[];
    const counts = () => meshes.map((mesh) => mesh.geometry.instanceCount);
    meadow.update(64, 32, 0, source);
    const first = counts();
    meadow.update(64, 32, 1, source);
    expect(counts().every((n, i) => n > first[i])).toBe(true);
    expect(meshes[0].geometry.index!.count).toBeGreaterThan(meshes[1].geometry.index!.count);
    meadow.enabled = false;
    expect(meadow.root.visible).toBe(false);
    meadow.enabled = true;
    meadow.update(500, 500, 2, source);
    expect(counts()).toEqual([0, 0]);
    meadow.dispose();
    expect(meadow.root.children).toHaveLength(0);
  });
});
