import { G } from './hydraulics';

/**
 * Finds the water in a model. A fountain's water mesh is a handful of loose parts: flat pools, and
 * streams that leave a lip or a nozzle and land in a pool. This works out which part is which and how
 * each stream flies, so the engine can move the water of any model without being told about it. Pure:
 * tests/water/modelWater.test.ts.
 *
 * The painted fountains say what each part is in their UVs (`fx_water_spring`, see `label`): pools,
 * streams with V running from their start to where they land, splash rings, and the droplets the engine
 * draws itself. Some also keep gold, glass, lamps and ink in the same material, and those must stay as
 * they are. Water without labels is sorted by shape: flat is a pool, steep a stream.
 */

/** What a vertex belongs to: the first number of the attribute. */
export const KIND = { pool: 0, stream: 1, hidden: 2, solid: 3, fall: 4, drift: 5, splash: 6 } as const;

/**
 * The last number of a pool: a bowl on the way down, the widest pool (the grid ripples that one), one
 * nothing runs into, or a basin with streams coming down all round its middle, whose waves run together.
 */
export const POOL = { bowl: 0, basin: 1, still: 2, round: 3 } as const;

/** Half a pool's sides (m), and whether it has corners. */
export interface PoolShape {
  hx: number;
  hz: number;
  square: boolean;
}

export interface Pool extends PoolShape {
  x: number;
  y: number;
  z: number;
  /** Half the longer side. */
  r: number;
}

/** How far out a point (dx, dz) from the middle of a pool is: 0 there, 1 at the edge. */
export function outTo(p: PoolShape, dx: number, dz: number): number {
  return p.square ? Math.max(Math.abs(dx) / p.hx, Math.abs(dz) / p.hz) : Math.hypot(dx / p.hx, dz / p.hz);
}

/** Where a stream leaves, how fast, and for how long it is in the air. */
export interface Stream {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  time: number;
  width: number;
}

export interface ModelWater {
  /**
   * Four numbers a vertex. A stream: 1, the seconds since its water left, the metres it has dropped from
   * its highest point, a seed. A pool: 0, the metres (x, z) from the middle of the water coming in, and which sort
   * it is (`POOL`). A splash ring: 6 plus the metres it may spread, how far from its middle (x, z; its edge
   * is 1), a seed. Hidden: 2, then nothing. Solid (not water at all): 3, then nothing.
   * The scenery kits' waterfalls and mist have their own two kinds (`readKitWater`).
   */
  attribute: Float32Array;
  pools: Pool[];
  streams: Stream[];
}

/** A pool's surface is flatter than this (m); anything taller is falling. */
const FLAT = 0.3;
/** A stream that drops less than this (m) moves, but does not splash. */
const SPLASHES = 0.35;
/** A splash runs this much wider (m) than the model's own ring, where its pool has the room. */
const SPREADS = 0.17;
/** Unlabelled bits smaller than this (m) are droplets. */
const SPECK = 0.15;
/** A stream this small (m) is a bead or a spike of splash, frozen in the air. The spray throws moving ones. */
const SCRAP = 0.4;
/** A stream whose middle strays this far (m) from the best throw is not thrown: it winds down something. */
const STRAYS = 0.6;
/** Slices along a stream, to find its highest point without being fooled by its thickness. */
const SLICES = 32;

type Label = 'pool' | 'stream' | 'splash' | 'hidden' | 'solid';

function label(u: number): Label {
  // Pool, stream, glowing ink, splash rings, glass, lamps and gold, droplets.
  return u < 0.25 ? 'pool' : u < 0.5 ? 'stream' : u < 0.525 ? 'solid' : u < 0.75 ? 'splash' : u < 0.8 ? 'solid' : 'hidden';
}

interface Part {
  ids: number[];
  /** What the UVs call it, if they are labels. */
  label: Label | null;
  lo: [number, number, number];
  hi: [number, number, number];
  /** Area, and the area facing straight up or down. */
  area: number;
  level: number;
}

export function readModelWater(position: ArrayLike<number>, uv: ArrayLike<number> | null, index: ArrayLike<number>): ModelWater {
  const n = Math.floor(position.length / 3);
  const attribute = new Float32Array(n * 4);
  const pools: { pool: Pool; ids: number[] }[] = [], streams: Stream[] = [], splashes: Part[] = [];
  for (const part of partsOf(position, uv, index, n)) {
    const tall = part.hi[1] - part.lo[1] > FLAT;
    let kind = part.label ?? byShape(part);
    // Water does not stand up by itself: the glass lens of the Frostspine fountain has a pool's label.
    if (kind === 'pool' && tall) kind = 'solid';
    if (kind === 'stream' && sizeOf(part) < SCRAP) kind = 'hidden';
    if (kind === 'hidden' || kind === 'solid') for (const i of part.ids) attribute[i * 4] = KIND[kind];
    else if (kind === 'splash') splashes.push(part);
    else if (kind === 'pool') {
      const { lo, hi } = part, hx = Math.max(1e-3, hi[0] - lo[0]) / 2, hz = Math.max(1e-3, hi[2] - lo[2]) / 2;
      const pool: Pool = { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, r: Math.max(hx, hz), hx, hz, square: false };
      // The corner of a square is 1.41 out from the middle, by the measure that puts a round edge at 1.
      pool.square = part.ids.some((i) => outTo(pool, position[i * 3] - pool.x, position[i * 3 + 2] - pool.z) > 1.2);
      pools.push({ pool, ids: part.ids });
    } else {
      const s = fly(position, part.label ? uv : null, part, attribute, streams.length);
      // One that winds down a thread keeps whatever its own shader does with it.
      if (!s) for (const i of part.ids) attribute[i * 4] = KIND.solid;
      else if (s.drop > SPLASHES) streams.push(s.stream);
    }
  }
  const basin = pools.reduce((r, p) => Math.max(r, p.pool.r), 0);
  for (const { pool, ids } of pools) {
    const into = streams.map(landing).filter((l) => Math.abs(l.y - pool.y) < 0.4 && outTo(pool, l.x - pool.x, l.z - pool.z) < 1 + 0.3 / pool.r);
    const from = into.length === 0 ? pool : { x: into.reduce((s, l) => s + l.x, 0) / into.length, z: into.reduce((s, l) => s + l.z, 0) / into.length };
    const round = into.length >= 8 && Math.hypot(from.x - pool.x, from.z - pool.z) < pool.r * 0.15;
    const sort = into.length === 0 ? POOL.still : pool.r < basin ? POOL.bowl : round ? POOL.round : POOL.basin;
    // An offset, not a distance: these meshes are coarse, and only an offset is right between the corners.
    for (const i of ids) attribute.set([KIND.pool, position[i * 3] - from.x, position[i * 3 + 2] - from.z, sort], i * 4);
  }
  for (const part of splashes) ring(position, part, pools.map((p) => p.pool), attribute);
  return { attribute, pools: pools.map((p) => p.pool), streams };
}

/**
 * The scenery kits' water (`fx_water`), whose texture runs a different way in every model, so it goes by
 * height instead. A fall: 4, the metres dropped, the metres across, the metres above its foot. Mist and
 * foam rings, which only drift: 5. Null for a model that is neither.
 */
export function readKitWater(stem: string, position: ArrayLike<number>, uv: ArrayLike<number> | null): Float32Array | null {
  const drifts = stem === 'wf_mist' || stem === 'river_foam_ring';
  if (!drifts && !stem.startsWith('wf_') && !stem.startsWith('river_mill')) return null;
  const n = Math.floor(position.length / 3), out = new Float32Array(n * 4);
  let top = -Infinity;
  for (let i = 0; i < n; i++) top = Math.max(top, position[i * 3 + 1]);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]];
    // The cascade is five ledges, each a fresh drop: its V steps 0.55 a ledge, 10 m to a V.
    // Some ledges start a hair under their step, and would count as the end of the one before.
    const drop = stem === 'wf_cascade_steps' && uv ? (((((uv[i * 2 + 1] + 1e-3) % 0.55) + 0.55) % 0.55) * 10) : top - y;
    out.set([drifts ? KIND.drift : KIND.fall, drop, x + z * 0.6, Math.max(0, y)], i * 4);
  }
  return out;
}

/** A splash ring: how far each corner is from the middle, against the ring's own size. It must not spread through the wall of its pool. */
function ring(position: ArrayLike<number>, { ids, lo, hi }: Part, pools: readonly Pool[], attribute: Float32Array): void {
  const x = (lo[0] + hi[0]) / 2, z = (lo[2] + hi[2]) / 2, r = Math.max(1e-3, hi[0] - lo[0], hi[2] - lo[2]) / 2;
  const room = Math.max(0, ...pools.filter((p) => Math.abs(p.y - lo[1]) < 0.4).map((p) => p.r - r - Math.hypot(p.x - x, p.z - z)));
  for (const i of ids) attribute.set([KIND.splash + Math.min(SPREADS, room), (position[i * 3] - x) / r, (position[i * 3 + 2] - z) / r, Math.abs(x * 0.71 + z * 0.37) % 1], i * 4);
}

/** Where a stream comes down. */
export function landing(s: Stream): { x: number; y: number; z: number } {
  return { x: s.x + s.vx * s.time, y: s.y + s.vy * s.time - (G * s.time * s.time) / 2, z: s.z + s.vz * s.time };
}

const LABELS: readonly Label[] = ['pool', 'stream', 'splash', 'hidden', 'solid'];

/**
 * What the UVs call each piece of the mesh (`rootOf` says which piece a vertex is in), as places in LABELS. Null
 * when they are not labels: then the triangles of a piece disagree. A triangle goes by its middle, so a stream
 * may fill its band right to both edges.
 */
function labelsOf(uv: ArrayLike<number>, index: ArrayLike<number>, n: number, rootOf: (i: number) => number): Int8Array | null {
  const kinds = LABELS.length, votes = new Int32Array(n * kinds), out = new Int8Array(n);
  for (let i = 0; i < n; i++) out[i] = LABELS.indexOf(label(uv[i * 2]));
  for (let t = 0; t + 2 < index.length; t += 3) {
    const a = uv[index[t] * 2], b = uv[index[t + 1] * 2], c = uv[index[t + 2] * 2];
    if (!(Math.min(a, b, c) >= -0.01 && Math.max(a, b, c) <= 1.01)) return null;
    votes[rootOf(index[t]) * kinds + LABELS.indexOf(label((a + b + c) / 3))]++;
  }
  let agree = 0;
  for (let i = 0; i < n; i++) {
    let most = 0;
    for (let k = 0; k < kinds; k++) if (votes[i * kinds + k] > most) [most, out[i]] = [votes[i * kinds + k], k];
    agree += most;
  }
  return agree > 0.9 * Math.floor(index.length / 3) ? out : null;
}

const sizeOf = ({ lo, hi }: Part): number => Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);

function byShape(p: Part): Label {
  if (sizeOf(p) < SPECK) return 'hidden';
  return p.hi[1] - p.lo[1] < FLAT && p.level > 0.7 * p.area ? 'pool' : 'stream';
}

/**
 * The mesh's loose parts: triangles that share corners, whether or not they share vertices. Two that only touch
 * stay apart if their labels differ, like a bowl and the water that leaves its rim.
 */
function partsOf(position: ArrayLike<number>, uv: ArrayLike<number> | null, index: ArrayLike<number>, n: number): Part[] {
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let t = 0; t + 2 < index.length; t += 3) {
    const a = root(index[t]);
    parent[root(index[t + 1])] = a;
    parent[root(index[t + 2])] = a;
  }
  const labels = uv && labelsOf(uv, index, n, root), at = new Map<number, number>();
  // One number for a place, to 2 mm and up to 65 m out, and its label.
  const step = (v: number): number => Math.round(v * 500) + 32768;
  for (let i = 0; i < n; i++) {
    const r = root(i);
    const key = (((labels ? labels[r] : 0) * 65536 + step(position[i * 3])) * 65536 + step(position[i * 3 + 1])) * 65536 + step(position[i * 3 + 2]);
    const first = at.get(key);
    if (first === undefined) at.set(key, i);
    else parent[r] = root(first);
  }
  const parts = new Map<number, Part>();
  for (let i = 0; i < n; i++) {
    const r = root(i);
    let p = parts.get(r);
    if (!p) parts.set(r, (p = { ids: [], label: labels ? LABELS[labels[r]] : null, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], area: 0, level: 0 }));
    p.ids.push(i);
    for (let k = 0; k < 3; k++) {
      p.lo[k] = Math.min(p.lo[k], position[i * 3 + k]);
      p.hi[k] = Math.max(p.hi[k], position[i * 3 + k]);
    }
  }
  for (let t = 0; t + 2 < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const p = parts.get(root(index[t]))!;
    p.area += Math.hypot(x, y, z);
    p.level += Math.abs(y);
  }
  return [...parts.values()];
}

/** Fit a throw to a stream (its start, highest point and end fix it), and time every vertex along it. Null if no throw fits. */
function fly(position: ArrayLike<number>, uv: ArrayLike<number> | null, part: Part, attribute: Float32Array, nth: number): { stream: Stream; drop: number } | null {
  // How far along: V where the model gives it, else down from the top.
  const height = part.hi[1] - part.lo[1];
  let v0 = Infinity, v1 = -Infinity;
  if (uv) for (const i of part.ids) {
    v0 = Math.min(v0, uv[i * 2 + 1]);
    v1 = Math.max(v1, uv[i * 2 + 1]);
  }
  const byV = uv !== null && v1 - v0 > 0.2;
  const along = (i: number): number => (byV ? (uv[i * 2 + 1] - v0) / (v1 - v0) : height > 0 ? (part.hi[1] - position[i * 3 + 1]) / height : 0);
  const slices = Array.from({ length: SLICES }, () => ({ x: 0, y: 0, z: 0, n: 0 }));
  const sliceOf = (i: number): number => Math.min(SLICES - 1, Math.floor(along(i) * SLICES));
  for (const i of part.ids) {
    const s = slices[sliceOf(i)];
    s.x += position[i * 3];
    s.y += position[i * 3 + 1];
    s.z += position[i * 3 + 2];
    s.n++;
  }
  const used = slices.map((s, i) => ({ i, x: s.x / s.n, y: s.y / s.n, z: s.z / s.n, n: s.n })).filter((s) => s.n > 0);
  const start = used[0], end = used[used.length - 1], top = used.reduce((a, b) => (b.y > a.y ? b : a));
  const vy = Math.sqrt(2 * G * (top.y - start.y));
  const time = vy / G + Math.sqrt((2 * (top.y - end.y)) / G);
  const seed = (nth * 0.618034 + 0.137) % 1;
  const flies = time > 0.05, vx = flies ? (end.x - start.x) / time : 0, vz = flies ? (end.z - start.z) / time : 0;
  /** Seconds since the water at height `y` left, on the way up or down. */
  const when = (y: number, rising: boolean): number => {
    const root = Math.sqrt(Math.max(0, 2 * G * (top.y - y)));
    return (rising ? Math.max(0, vy - root) : vy + root) / G;
  };
  if (used.some((s) => Math.hypot(start.x + vx * when(s.y, s.i < top.i) - s.x, start.z + vz * when(s.y, s.i < top.i) - s.z) > STRAYS)) return null;
  for (const i of part.ids) {
    const y = position[i * 3 + 1];
    attribute[i * 4] = KIND.stream;
    attribute[i * 4 + 1] = when(y, sliceOf(i) < top.i);
    attribute[i * 4 + 2] = Math.max(0, top.y - y);
    attribute[i * 4 + 3] = seed;
  }
  let width = 0;
  for (const i of part.ids) if (sliceOf(i) === start.i) width = Math.max(width, 2 * Math.hypot(position[i * 3] - start.x, position[i * 3 + 2] - start.z));
  return { stream: { x: start.x, y: start.y, z: start.z, vx, vy, vz, time, width }, drop: top.y - end.y };
}
