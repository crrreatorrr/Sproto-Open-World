import { KIND, partsOf, type Part } from './modelWater';

/**
 * The scenery kits' water (`fx_water`): waterfalls, mist, and the foam round a rock. The models draw a fall as
 * stacks of flat strips and mist as heaps of faceted balls. Moving water needs smooth sheets, and mist needs soft
 * edges, so this reads where the model's water hangs and lays new water there: two sheets a fall, one behind the
 * other, and a puff that faces the camera for each ball. Pure: tests/water/kitWater.test.ts.
 */

/**
 * A mesh, ready to draw. `water` has four numbers a vertex, the first a `KIND`:
 * - fall: 4 (the sheet) or 4.25 (the veil in front of it), the metres dropped, the metres across, the metres above its
 *   foot. `uv` is how far across it is (-1 to 1) and half its width there.
 * - mist: 5, the puff's half width and half height, a seed. Every corner stands at the middle, and `uv` says which it is.
 * - splash: 6.5, for the lace round a rock: the metres from its middle (x, z), a seed.
 */
export interface KitWater {
  position: number[];
  normal: number[];
  uv: number[];
  water: number[];
  index: number[];
}

/** Metres between the columns of a sheet, close by and far off. */
const COLUMN = 0.9;
const FAR_COLUMN = 3;
/** The sheet hangs this far clear of the rock behind it (m). */
const CLEAR = 0.32;
/** The veil hangs this far in front of the sheet (m), and is this much wider. */
const VEIL = 0.22;
const WIDER = 1.05;
/** How the lace round a rock is told from a stream's splash. */
export const LACE = KIND.splash + 0.5;

const empty = (): KitWater => ({ position: [], normal: [], uv: [], water: [], index: [] });

/** Null for a model that is not from those kits: a new fountain may call its water `fx_water` too. */
export function kitWater(stem: string, position: ArrayLike<number>, uv: ArrayLike<number> | null, index: ArrayLike<number>, far: boolean): KitWater | null {
  if (stem === 'wf_mist') return heaps(position, index);
  if (stem === 'river_foam_ring') return lace(position, index);
  if (!stem.startsWith('wf_') && !stem.startsWith('river_mill')) return null;
  return (uv && stem.startsWith('wf_') ? sheets(position, uv, index, far) : null) ?? asItIs(position, index);
}

/** Water of a shape not known here falls as the model has it, from its highest point down. */
function asItIs(position: ArrayLike<number>, index: ArrayLike<number>): KitWater {
  const out = empty(), corners = position.length / 3, normal = new Float32Array(position.length);
  let top = -Infinity, low = Infinity;
  for (let i = 0; i < corners; i++) {
    top = Math.max(top, position[i * 3 + 1]);
    low = Math.min(low, position[i * 3 + 1]);
  }
  for (let t = 0; t + 2 < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3], d = (p: number, k: number) => position[p + k] - position[a + k];
    for (let k = 0; k < 3; k++) {
      const i = (k + 1) % 3, j = (k + 2) % 3, n = d(b, i) * d(c, j) - d(b, j) * d(c, i);
      for (const p of [a, b, c]) normal[p + k] += n;
    }
  }
  for (let i = 0; i < corners; i++) {
    const [x, y, z] = [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]], n = [normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]], l = Math.hypot(...n) || 1;
    out.position.push(x, y, z);
    out.normal.push(n[0] / l, n[1] / l, n[2] / l);
    // Its edges are not known, so none of it is near one.
    out.uv.push(0, 10);
    out.water.push(KIND.fall, top - y, x + z * 0.6, y - low);
  }
  for (let i = 0; i < index.length; i++) out.index.push(index[i]);
  return out;
}

/** One place down a sheet: its two edges, where it hangs, and how far down it is by the model's V. */
interface Row {
  v: number;
  x0: number;
  x1: number;
  y: number;
  z: number;
}

function sheets(position: ArrayLike<number>, uv: ArrayLike<number>, index: ArrayLike<number>, far: boolean): KitWater | null {
  const n = Math.floor(position.length / 3), parts = partsOf(position, null, index, n);
  const top = parts.reduce((y, p) => Math.max(y, p.hi[1]), 0), out = empty();
  const across = (p: Part): number => p.hi[0] - p.lo[0];
  // A sheet uses the whole width of its texture. The strips the model lays over it hang free of the lip.
  const whole = parts.filter((p) => {
    let u0 = 1, u1 = 0;
    for (const i of p.ids) {
      u0 = Math.min(u0, uv[i * 2]);
      u1 = Math.max(u1, uv[i * 2]);
    }
    return u0 < 0.02 && u1 > 0.98 && p.hi[1] - p.lo[1] > 1;
  });
  const tall = whole.filter((p) => p.hi[1] - p.lo[1] > top / 2), wide = tall.filter((p) => across(p) > 1);
  const main = wide.reduce<Part | null>((a, p) => (!a || p.hi[1] > a.hi[1] ? p : a), null);
  const picked = main ? [main, ...tall.filter((p) => across(p) <= 1)] : whole.filter((p) => p.hi[2] - p.lo[2] > 1.5);
  if (picked.length === 0) return null;
  const partOf = new Int32Array(n).fill(-1);
  picked.forEach((p, k) => { for (const i of p.ids) partOf[i] = k; });
  const edges: number[][] = picked.map(() => []);
  for (let t = 0; t + 2 < index.length; t += 3) {
    const k = partOf[index[t]];
    if (k >= 0) for (let e = 0; e < 3; e++) edges[k].push(index[t + e], index[t + ((e + 1) % 3)]);
  }
  picked.forEach((p, k) => {
    const rows = rowsOf(position, uv, p, edges[k]);
    if (rows.length < 2) return;
    const ledge = p !== main && across(p) > 1;
    hang(out, rows, 0, far);
    if (across(p) > 1) hang(out, rows, 1, far);
    foot(out, rows[rows.length - 1], ledge, k);
  });
  return out;
}

/** Cut a sheet level by level, wherever the model has a row of corners. A far model has lost some corners, but not its edges. */
function rowsOf(position: ArrayLike<number>, uv: ArrayLike<number>, p: Part, edges: readonly number[]): Row[] {
  const levels = [...new Set(p.ids.map((i) => Math.round(uv[i * 2 + 1] * 200)))].sort((a, b) => a - b).map((v) => v / 200);
  const first = levels[0], last = levels[levels.length - 1], rows: Row[] = [];
  for (const level of levels) {
    const v = Math.min(last - 2e-3, Math.max(first + 2e-3, level)), row: Row = { v: level, x0: Infinity, x1: -Infinity, y: 0, z: 0 };
    let count = 0;
    for (let e = 0; e < edges.length; e += 2) {
      const a = edges[e], b = edges[e + 1], va = uv[a * 2 + 1], vb = uv[b * 2 + 1];
      if (va === vb || (va - v) * (vb - v) > 0) continue;
      const t = (v - va) / (vb - va), at = (k: number) => position[a * 3 + k] + (position[b * 3 + k] - position[a * 3 + k]) * t;
      row.x0 = Math.min(row.x0, at(0));
      row.x1 = Math.max(row.x1, at(0));
      row.y += at(1);
      row.z += at(2);
      count++;
    }
    if (count === 0) continue;
    row.y /= count;
    row.z /= count;
    rows.push(row);
  }
  if (rows.length > 1 && rows[0].y < rows[rows.length - 1].y) rows.reverse();
  return rows;
}

/** The corners of a kit's sheet (0) or of the veil in front of it (1). */
export function layerOf({ position, water }: KitWater, layer: number): number[] {
  return position.filter((_, i) => water[Math.floor(i / 3) * 4] === KIND.fall + 0.25 * layer);
}

/** Hang a smooth sheet on those rows: 0 the water itself, 1 the veil in front of it. */
function hang(out: KitWater, rows: readonly Row[], layer: number, far: boolean): void {
  const wide = Math.max(...rows.map((r) => r.x1 - r.x0)), columns = Math.min(14, Math.max(2, Math.round(wide / (far ? FAR_COLUMN : COLUMN))));
  const high = Math.max(...rows.map((r) => r.y)), low = Math.min(...rows.map((r) => r.y)), first = out.position.length / 3;
  rows.forEach((r, j) => {
    const a = rows[Math.max(0, j - 1)], b = rows[Math.min(rows.length - 1, j + 1)];
    // Square to the way it goes: up where it runs over the lip, forward where it falls.
    const dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dy, dz) || 1, ny = dz / l, nz = -dy / l;
    const half = ((r.x1 - r.x0) / 2) * (layer ? WIDER : 1), middle = (r.x0 + r.x1) / 2, off = (CLEAR + layer * VEIL) * Math.min(1, (high - r.y) / 1.5);
    for (let i = 0; i <= columns; i++) {
      const e = (2 * i) / columns - 1, x = middle + e * half;
      out.position.push(x, r.y + ny * off, r.z + nz * off);
      out.normal.push(0, ny, nz);
      out.uv.push(e, half);
      out.water.push(KIND.fall + 0.25 * layer, high - r.y, x, r.y - low);
      if (i === columns || j === rows.length - 1) continue;
      const k = first + j * (columns + 1) + i;
      out.index.push(k, k + columns + 1, k + 1, k + 1, k + columns + 1, k + columns + 2);
    }
  });
}

/** Spray boils up where a sheet comes down. */
function foot(out: KitWater, r: Row, ledge: boolean, seed: number): void {
  const wide = r.x1 - r.x0, size = ledge ? 0.42 : Math.min(1.7, wide * 0.3), n = Math.max(1, Math.round(wide / (size * 1.5)));
  for (let i = 0; i < n; i++) puff(out, r.x0 + ((i + 0.5) / n) * wide, r.y + size * 0.55, r.z + size * 0.3, size * 1.25, size, seed * 0.37 + i * 0.618);
}

function puff(out: KitWater, x: number, y: number, z: number, half: number, high: number, seed: number): void {
  const k = out.position.length / 3;
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    out.position.push(x, y, z);
    out.normal.push(0, 1, 0);
    out.uv.push(u, v);
    out.water.push(KIND.mist, half, high, seed % 1);
  }
  out.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
}

/** Heaps of mist: a soft puff for each of the model's balls. */
function heaps(position: ArrayLike<number>, index: ArrayLike<number>): KitWater {
  const out = empty();
  partsOf(position, null, index, Math.floor(position.length / 3)).forEach(({ lo, hi }, i) => {
    const half = Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 2, high = (hi[1] - lo[1]) / 2;
    puff(out, (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, half * 1.15, Math.max(high * 1.25, half * 0.6), 0.11 + i * 0.618);
  });
  return out;
}

/** The foam round a rock: one flat ring, as wide as the model's. */
function lace(position: ArrayLike<number>, index: ArrayLike<number>): KitWater {
  const out = empty();
  let r = 0, y = 0;
  for (let i = 0; i < index.length; i++) {
    r = Math.max(r, Math.hypot(position[index[i] * 3], position[index[i] * 3 + 2]));
    y = Math.max(y, position[index[i] * 3 + 1]);
  }
  const wide = r * 1.45, around = 20;
  for (let i = 0; i <= around; i++) {
    const a = (i / around) * Math.PI * 2;
    for (const at of [0.35 * r, wide]) {
      const x = Math.cos(a) * at, z = Math.sin(a) * at;
      out.position.push(x, y, z);
      out.normal.push(0, 1, 0);
      out.uv.push(at / wide, 0);
      out.water.push(LACE, x, z, 0.5);
    }
    if (i < around) out.index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  return out;
}
