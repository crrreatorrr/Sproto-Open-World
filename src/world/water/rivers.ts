import type { WaterBody } from '../../content/world/format';
import { bedOf } from './features';
import { G, solveChannel, whiteness } from './hydraulics';

/**
 * Lays out the world's rivers and pools once, at load: how fast each stretch runs, where it turns
 * white, how deep it is, and how it joins the next body of water. Pure: tests/water/rivers.test.ts.
 */

export interface RiverRow {
  x: number;
  y: number;
  z: number;
  /** Sideways across the river; downstream is (-nz, nx). */
  nx: number;
  nz: number;
  /** Metres from the source. */
  s: number;
  /** Mid-channel speed (m/s), and how white the water is (0 to 1). */
  v: number;
  white: number;
  /** Standing waves: the phase, and how strong they are (0 to 1). */
  phase: number;
  hump: number;
  /** 1, falling to 0 where the river has run into another body of water and lets it take over. */
  fade: number;
}

export interface River {
  kind: 'river';
  id: string;
  rows: RiverRow[];
  /** Half the width of the bed, the slope beyond it, and the depth (m). */
  half: number;
  bank: number;
  depth: number;
  /** Water a second, for each metre of width (m²/s). */
  q: number;
}

/** Where water comes into a pool: a fall's foot, or a river's mouth. */
export interface Inflow {
  x: number;
  z: number;
  r: number;
  /** Metres it falls: 0 for a river that just runs in. */
  drop: number;
  /** The way a fall was going as it left its edge (a unit vector): the water under it runs off that way. */
  dx: number;
  dz: number;
}

export interface Pond {
  kind: 'pond';
  id: string;
  x: number;
  y: number;
  z: number;
  r: number;
  bank: number;
  depth: number;
  inflows: Inflow[];
}

/** Metres between rows, and the metres over which a river gives way at a join. */
const ROW = 2.5;
const JOIN = 4;
/** The bake widens what it writes by this share of the bank. */
const WIDENED = 0.35;

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function layWater(bodies: readonly WaterBody[]): { rivers: River[]; ponds: Pond[] } {
  const rivers: River[] = [], ponds: Pond[] = [];
  for (const b of bodies) {
    const bed = bedOf(b.id);
    if (b.kind === 'pool') ponds.push({ kind: 'pond', id: b.id, x: b.center[0], y: b.y, z: b.center[1], r: Math.max(0.5, b.radius - WIDENED * bed.bank), ...bed, inflows: [] });
    else if (b.points.length > 1) rivers.push(layRiver(b.id, b.points, Math.max(0.5, b.halfWidth - WIDENED * bed.bank), b.flow));
  }
  for (const r of rivers) for (const p of ponds) joinPond(r, p);
  // The narrower of two rivers gives way.
  for (const r of rivers) for (const wide of rivers) if (wide.half > r.half) joinRiver(r, wide);
  return { rivers, ponds };
}

function layRiver(id: string, points: readonly (readonly [number, number, number])[], half: number, flow: number): River {
  const rows: RiverRow[] = [];
  const add = (x: number, z: number, y: number, nx: number, nz: number, s: number) => rows.push({ x, y, z, nx, nz, s, v: 0, white: 0, phase: 0, hump: 0, fade: 1 });
  let s = 0, nx = 1, nz = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0, y0] = points[i], [x1, z1, y1] = points[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1e-6) continue;
    nx = (z1 - z0) / len;
    nz = -(x1 - x0) / len;
    const steps = Math.max(1, Math.ceil(len / ROW));
    for (let k = 0; k < steps; k++) add(x0 + ((x1 - x0) * k) / steps, z0 + ((z1 - z0) * k) / steps, y0 + ((y1 - y0) * k) / steps, nx, nz, s + (len * k) / steps);
    s += len;
  }
  const [x, z, y] = points[points.length - 1];
  add(x, z, y, nx, nz, s);
  // Smooth the sideways directions so bends don't pinch.
  const raw = rows.map((r) => [r.nx, r.nz]);
  for (let i = 1; i < rows.length - 1; i++) {
    const ax = raw[i - 1][0] + raw[i][0] + raw[i + 1][0], az = raw[i - 1][1] + raw[i][1] + raw[i + 1][1], l = Math.hypot(ax, az) || 1;
    rows[i].nx = ax / l;
    rows[i].nz = az / l;
  }
  const { depth, bank } = bedOf(id);
  const c = solveChannel(rows, flow, depth);
  let phase = 0;
  rows.forEach((r, i) => {
    r.v = c.v[i];
    r.white = whiteness(c.fr[i]);
    if (i > 0) phase += ((G / (c.v[i] * c.v[i - 1])) * (r.s - rows[i - 1].s));
    r.phase = phase;
    // Near the speed of its own waves, a river holds them still.
    r.hump = smooth(0.6, 0.9, c.fr[i]) * (1 - smooth(1.25, 1.6, c.fr[i]));
  });
  return { kind: 'river', id, rows, half, bank, depth, q: c.q };
}

function joinPond(r: River, p: Pond): void {
  const last = r.rows[r.rows.length - 1];
  let mouth: RiverRow | null = null;
  for (const row of r.rows) {
    const inside = p.r + WIDENED * p.bank - Math.hypot(row.x - p.x, row.z - p.z);
    if (inside <= 0 || Math.abs(row.y - p.y) > 1) continue;
    const t = smooth(0, JOIN, inside);
    row.fade = Math.min(row.fade, 1 - t);
    row.y += (p.y - row.y) * t;
    mouth ??= row;
  }
  // A river that starts in this pool takes water out of it.
  if (mouth && mouth !== r.rows[0]) p.inflows.push({ x: mouth.x, z: mouth.z, r: r.half + 1, drop: 0, dx: 0, dz: 0 });
  // A river that ends high above a pool falls into it.
  const drop = last.y - p.y;
  const x = last.x - last.nz * 3, z = last.z + last.nx * 3;
  if (drop > 3 && Math.hypot(x - p.x, z - p.z) < p.r + p.bank) {
    p.inflows.push({ x, z, r: r.half + 3, drop, dx: -last.nz, dz: last.nx });
    // It speeds up towards the edge, and leaves it at the speed of its own waves.
    const lip = Math.cbrt(G * r.q);
    for (const row of r.rows) if (last.s - row.s < 3) row.v = Math.max(row.v, row.v + (lip - row.v) * (1 - (last.s - row.s) / 3));
  }
}

function joinRiver(r: River, wide: River): void {
  const last = r.rows[r.rows.length - 1];
  const reach = wide.half + WIDENED * wide.bank;
  /** An end that lies in the wider river has faded out by the time it gets there: its edge is cut straight. */
  const ends = [r.rows[0], last].filter((end) => wide.rows.some((w) => Math.abs(w.y - end.y) <= 1 && Math.hypot(w.x - end.x, w.z - end.z) < reach));
  for (const row of r.rows) {
    if (row.s > 30 && last.s - row.s > 30) continue;
    let best = Infinity, y = 0;
    for (const w of wide.rows) {
      const d = (w.x - row.x) ** 2 + (w.z - row.z) ** 2;
      if (d < best) {
        best = d;
        y = w.y;
      }
    }
    if (Math.abs(row.y - y) > 1) continue;
    const t = Math.max(smooth(0, JOIN, reach - Math.sqrt(best)), ...ends.map((end) => 1 - smooth(0, JOIN, Math.abs(end.s - row.s))));
    if (t === 0) continue;
    row.fade = Math.min(row.fade, 1 - t);
    row.y += (y - row.y) * t;
  }
}

/** Depth of water `d` metres from the middle of a river or a pool; negative where the bank stands above it. */
export function depthAcross(body: River | Pond, d: number): number {
  // The bake's own shapes: a bowl for the bed, then the bank up to at least 0.4 m over the surface.
  const [edge, dish] = body.kind === 'river' ? [body.half, 0.5] : [body.r, 0.7];
  if (d < edge) return body.depth * (1 - dish * (d / edge) ** 2);
  const at = body.depth * (1 - dish);
  return at - (at + 0.4) * smooth(0, 1, (d - edge) / body.bank);
}

