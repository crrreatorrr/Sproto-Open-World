import { CELL_RES, CELL_SIZE, type CellData, type PropKind } from '../content/world/format';

/** Eight floats per tuft. The first four store world position and fade rank.
 * The rest describe rotation, height, colour and growth habit. */
export const GRASS_STRIDE = 8;
/** Tufts tried per cell (about one per square metre where the ground is all grass). */
export const GRASS_CANDIDATES = 3600;
/** Full density inside this distance from the player (m), none beyond `GRASS_FAR`. */
export const GRASS_NEAR = 14;
export const GRASS_FAR = 44;

/** Splat weight of the grass layer below which nothing grows, and above which everything does. */
const WEIGHT_MIN = 0.42;
const WEIGHT_FULL = 0.78;
/** Steeper ground than this stays bare (rise over run). */
const MAX_SLOPE = 0.85;
/** Clear ground around a prop without a collider, and around a named mark (m). */
const PROP_CLEAR = 0.5;
const MARK_CLEAR = 1.6;
/** Tufts sit this far into the ground, so a slope never shows their roots (m). */
const SINK = 0.065;

/** The share of tufts drawn at a distance: 1 near the player, easing to 0 at GRASS_FAR, both times `reach`. */
export function grassDensity(dist: number, reach = 1): number {
  const t = Math.min(1, Math.max(0, (dist / reach - GRASS_NEAR) / (GRASS_FAR - GRASS_NEAR)));
  return 1 - t * t * (3 - 2 * t);
}

/** A small seeded generator (mulberry32). */
function cellRandom(cx: number, cz: number): () => number {
  let s = (Math.imul(cx + 1013, 73856093) ^ Math.imul(cz + 2039, 19349663)) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 1 m squares of a cell that props and marks keep clear. */
function occupancy(json: CellData, kinds: Readonly<Record<string, PropKind>>, cx: number, cz: number): Uint8Array {
  const taken = new Uint8Array(CELL_SIZE * CELL_SIZE);
  const ox = cx * CELL_SIZE, oz = cz * CELL_SIZE;
  const stamp = (x: number, z: number, r: number) => {
    const lx = x - ox, lz = z - oz;
    const x0 = Math.max(0, Math.floor(lx - r)), x1 = Math.min(CELL_SIZE - 1, Math.ceil(lx + r));
    const z0 = Math.max(0, Math.floor(lz - r)), z1 = Math.min(CELL_SIZE - 1, Math.ceil(lz + r));
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        if ((i + 0.5 - lx) ** 2 + (j + 0.5 - lz) ** 2 <= r * r) taken[j * CELL_SIZE + i] = 1;
      }
    }
  };
  for (const [key, packed] of Object.entries(json.props)) {
    const c = kinds[key]?.collider;
    const base = c?.kind === 'cylinder' ? c.radius : c?.kind === 'box' ? Math.hypot(c.half[0], c.half[2]) : PROP_CLEAR;
    for (let p = 0; p + 4 < packed.length; p += 5) stamp(packed[p], packed[p + 2], base * packed[p + 4] + 0.3);
  }
  for (const m of json.marks ?? []) stamp(m.pos[0], m.pos[2], MARK_CLEAR);
  return taken;
}

/** Scatter once per cell. World coordinates keep the patches continuous across cell edges. */
export function scatterGrass(
  tufts: Float32Array,
  heights: Float32Array,
  splat: Uint8Array,
  channel: number,
  json: CellData,
  kinds: Readonly<Record<string, PropKind>>,
  cx: number,
  cz: number,
): number {
  const random = cellRandom(cx, cz);
  const taken = occupancy(json, kinds, cx, cz);
  const ox = cx * CELL_SIZE, oz = cz * CELL_SIZE;
  const h = (i: number, j: number) => heights[j * CELL_RES + i];
  let count = 0;
  for (let n = 0; n < GRASS_CANDIDATES; n++) {
    // Every candidate draws the same numbers, kept or not, so its place never depends on the others.
    const lx = random() * CELL_SIZE, lz = random() * CELL_SIZE, pick = random(), yaw = random() * Math.PI * 2, size = random();
    const i = Math.floor(lx), j = Math.floor(lz);
    if (taken[j * CELL_SIZE + i]) continue;
    const near = (Math.round(lz) * CELL_RES + Math.round(lx)) * 4;
    const weight = splat[near + channel] / 255;
    if (pick >= (weight - WEIGHT_MIN) / (WEIGHT_FULL - WEIGHT_MIN)) continue;
    const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1);
    if (Math.max(Math.abs(b - a), Math.abs(d - c), Math.abs(c - a), Math.abs(d - b)) > MAX_SLOPE) continue;
    // Match the terrain mesh's b-c diagonal, including on a convex ridge.
    const fx = lx - i, fz = lz - j;
    const y = fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
    const x = ox + lx, z = oz + lz;
    // Broad changes in colour crossed by smaller pockets of long and short growth.
    const patch = Math.sin(x * 0.37 + Math.sin(z * 0.53)) + Math.sin(z * 0.29 - x * 0.19);
    const growth = 0.5 + 0.25 * (Math.sin(z * 0.83 + x * 0.57) + Math.cos(x * 0.72 - z * 0.38 + patch));
    const edge = Math.min(1, (weight - WEIGHT_MIN) / (WEIGHT_FULL - WEIGHT_MIN));
    const k = count++ * GRASS_STRIDE;
    tufts[k] = x;
    tufts[k + 1] = y - SINK;
    tufts[k + 2] = z;
    tufts[k + 3] = n / GRASS_CANDIDATES;
    tufts[k + 4] = yaw;
    tufts[k + 5] = (0.27 + 0.43 * growth + 0.28 * size + 0.09 * patch) * (0.56 + 0.44 * edge);
    tufts[k + 6] = 0.5 + patch * 0.21 + (size - 0.5) * 0.26;
    tufts[k + 7] = (size * 17) % 1;
  }
  return count;
}

export interface GrassTufts {
  tufts: Float32Array;
  count: number;
}

export const GRASS_STEP = 2;

/** Reserve a step beyond the visible radius so the next upload never reveals a missing tuft.
 * Changing detail only changes the number of segments along each blade. `reach` scales every distance. */
export function gatherGrass(batches: GrassTufts[], source: GrassTufts, x: number, z: number, reach = 1): void {
  const { tufts, count } = source;
  for (let i = 0; i < count * GRASS_STRIDE; i += GRASS_STRIDE) {
    const dx = tufts[i] - x, dz = tufts[i + 2] - z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (tufts[i + 3] >= grassDensity(d - GRASS_STEP, reach)) continue;
    // Stagger the switch so the entire ring never changes silhouette at once.
    const batch = batches[d < (GRASS_NEAR - 4 * tufts[i + 7]) * reach ? 0 : 1];
    const k = batch.count++ * GRASS_STRIDE;
    for (let j = 0; j < GRASS_STRIDE; j++) batch.tufts[k + j] = tufts[i + j];
  }
}
