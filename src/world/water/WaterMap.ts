import { acrossSpeed, len } from './hydraulics';
import { outTo, type PoolShape } from './modelWater';
import type { SampleWater, WaterSample } from './RippleField';
import { depthAcross, type Pond, type River } from './rivers';

/**
 * Which water is at a point: its surface, its depth and its current. Pure: tests/water/rivers.test.ts.
 *
 * The world has some 1,600 stretches of river, so `focus` first picks out the few near the player. It
 * also says how high the player is: a pool lies under the river that falls into it.
 */

/** A fountain's basin, in the world. */
export interface Basin {
  x: number;
  y: number;
  z: number;
  r: number;
  depth: number;
  /** What stands in the middle of a fountain: its radius, and the height of its top. */
  post?: { r: number; top: number };
  /** One that is not round: its shape, and the way its prop is turned. */
  shape?: PoolShape & { yaw: number };
  /** A well's roof: the way its prop is turned, and whether it is a cone. */
  roof?: { yaw: number; round: boolean };
  /** Its water shines by itself, and so does what splashes out of it. */
  glows?: boolean;
}

/** How far out (x, z) is in a basin: 0 in the middle, 1 at the wall. */
export function acrossBasin(b: Basin, x: number, z: number): number {
  const dx = x - b.x, dz = z - b.z;
  if (!b.shape) return Math.hypot(dx, dz) / b.r;
  const c = Math.cos(b.shape.yaw), s = Math.sin(b.shape.yaw);
  return outTo(b.shape, dx * c - dz * s, dx * s + dz * c);
}

/** How far a thing `r` wide at (x, z) has gone into a basin's wall from inside (m; less than 0: not yet), and the way out there. */
export function pastRim(b: Basin, x: number, z: number, r: number, out: { nx: number; nz: number }): number {
  const dx = x - b.x, dz = z - b.z;
  if (!b.shape?.square) {
    const d = Math.hypot(dx, dz) || 1e-6;
    out.nx = dx / d;
    out.nz = dz / d;
    return d - Math.max(0.05, d / Math.max(1e-6, acrossBasin(b, x, z)) - r);
  }
  const { hx, hz, yaw } = b.shape, c = Math.cos(yaw), s = Math.sin(yaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
  const ex = Math.abs(lx) - Math.max(0.05, hx - r), ez = Math.abs(lz) - Math.max(0.05, hz - r), side = Math.sign(ex > ez ? lx : lz);
  out.nx = side * (ex > ez ? c : s);
  out.nz = side * (ex > ez ? -s : c);
  return Math.max(ex, ez);
}

export interface WaterPoint extends WaterSample {
  /** Height of the still surface. */
  y: number;
}

/** Water this far over the level looked from (m) is on a cliff above, not something to stand in. */
export const ABOVE = 4;
/** The sim's floor in a basin is at most this far over its water (m). */
const FLOOR = 0.25;
/** How deep someone stands in a basin (m), and how far in from its edge that starts. */
const SHINS = 0.35;
const RIM = 0.15;
/** How fast a pool runs away from the foot of a waterfall (m/s). */
const WASH = 1.8;

export class WaterMap {
  private basins: readonly Basin[] = [];
  private readonly nearRivers: { river: River; from: number; to: number }[] = [];
  private readonly nearPonds: Pond[] = [];
  /** The height the player is at: the ground, or the water over it. */
  level = 0;
  private readonly point: WaterPoint = { depth: 0, u: 0, w: 0, y: 0 };

  constructor(private readonly rivers: readonly River[], private readonly ponds: readonly Pond[]) {}

  /** Fountain basins in the loaded cells. They stand on top of whatever is there. */
  setBasins(basins: readonly Basin[]): void {
    this.basins = basins;
  }

  /** Look only at what lies within `reach` metres of (x, z), where the ground is at `y`. */
  focus(x: number, y: number, z: number, reach: number): void {
    this.level = y;
    this.nearPonds.length = 0;
    // An aimed throw comes here several times a frame, so nothing in these loops may make garbage: Math.hypot does.
    for (const p of this.ponds) {
      const d = len(p.x - x, p.z - z);
      if (d >= reach * 1.5 + p.r + p.bank) continue;
      this.nearPonds.push(p);
      // Someone in a deep pool is at its surface, not on its bed 3.5 m down.
      if (p.y > this.level && p.y - depthAcross(p, d) < y + 1) this.level = p.y;
    }
    this.nearRivers.length = 0;
    for (const river of this.rivers) {
      const far = reach * 1.5 + river.half + river.bank + 3;
      let from = -1;
      for (let i = 0; i < river.rows.length; i++) {
        const dx = river.rows[i].x - x, dz = river.rows[i].z - z, near = dx * dx + dz * dz < far * far;
        if (near && from < 0) from = i;
        if (from >= 0 && (!near || i === river.rows.length - 1)) {
          this.nearRivers.push({ river, from: Math.max(0, from - 1), to: i });
          from = -1;
        }
      }
    }
  }

  /** Is there any water in reach at all? */
  get any(): boolean {
    return this.basins.length > 0 || this.nearPonds.length > 0 || this.nearRivers.length > 0;
  }

  /** Fills `out` with the water at (x, z); false for dry ground. */
  at(x: number, z: number, out: WaterPoint): boolean {
    out.depth = 0;
    out.y = -Infinity;
    const top = this.level + ABOVE;
    for (const b of this.basins) {
      if (b.y >= top || b.y <= out.y) continue;
      const d = acrossBasin(b, x, z);
      if (d < 1) this.set(out, b.y, b.depth * (1 - 0.3 * d * d), 0, 0);
    }
    for (const p of this.nearPonds) {
      const d = len(p.x - x, p.z - z);
      if (d > p.r + p.bank || p.y > top || p.y < out.y) continue;
      const depth = depthAcross(p, d);
      if (depth <= 0) continue;
      this.set(out, p.y, depth, 0, 0);
      for (const i of p.inflows) {
        if (i.drop === 0) continue;
        const off = WASH * Math.exp(-((i.x - x) ** 2 + (i.z - z) ** 2) / (1.4 * i.r) ** 2);
        // The rest of the pool is still.
        if (off < 0.05) continue;
        out.u += i.dx * off;
        out.w += i.dz * off;
      }
    }
    for (const { river, from, to } of this.nearRivers) this.along(river, from, to, x, z, top, out);
    return out.depth > 0;
  }

  /**
   * How far down into a basin a body with its feet at (x, y, z) is to be drawn (m), or 0. The sim stands it
   * on a floor a little over the water; it is let down to its shins, evenly in from the rim, and comes up out
   * of the water as it jumps. What it `stands` on higher up is the stone in the middle.
   */
  sink(x: number, y: number, z: number, stands: boolean): number {
    for (const b of this.basins) {
      const over = y - b.y, inside = b.r * (1 - acrossBasin(b, x, z));
      if (inside <= RIM || over < -0.05 || over > (stands ? FLOOR : FLOOR + 1)) continue;
      const deep = Math.min(SHINS, b.depth * 0.8) * Math.min(1, (inside - RIM) / 0.5);
      return (Math.min(over, FLOOR) + deep) * Math.min(1, 1 + FLOOR - over);
    }
    return 0;
  }

  /** The same, as the ripple grid asks for it. */
  readonly sample: SampleWater = (x, z, out) => {
    const p = this.point, wet = this.at(x, z, p);
    out.depth = p.depth;
    out.u = p.u;
    out.w = p.w;
    return wet;
  };

  private set(out: WaterPoint, y: number, depth: number, u: number, w: number): void {
    out.y = y;
    out.depth = depth;
    out.u = u;
    out.w = w;
  }

  private along(river: River, from: number, to: number, x: number, z: number, top: number, out: WaterPoint): void {
    let best = (river.half + river.bank) ** 2, at = -1, t = 0;
    const rows = river.rows;
    for (let i = from; i < to; i++) {
      const a = rows[i], b = rows[i + 1], dx = b.x - a.x, dz = b.z - a.z;
      const k = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      const d = (a.x + dx * k - x) ** 2 + (a.z + dz * k - z) ** 2;
      if (d < best) [best, at, t] = [d, i, k];
    }
    if (at < 0) return;
    // Past either end there is no river, only the drop below the lip.
    if ((t === 1 && at === rows.length - 2) || (t === 0 && at === 0)) {
      const end = rows[t === 1 ? at + 1 : 0];
      if (((x - end.x) * -end.nz + (z - end.z) * end.nx) * (t === 1 ? 1 : -1) > 0.4) return;
    }
    const a = rows[at], b = rows[at + 1], y = a.y + (b.y - a.y) * t;
    // Where it has run into something wider, that is the water here.
    const fade = a.fade + (b.fade - a.fade) * t;
    if (y > top || y < out.y - 0.5 || (fade < 0.5 && out.depth > 0)) return;
    const d = Math.sqrt(best), depth = depthAcross(river, d);
    if (depth <= 0) return;
    const v = (a.v + (b.v - a.v) * t) * acrossSpeed(d / (river.half + river.bank)) * fade;
    // Where it runs into a pool it is as deep as the pool, but not as one far below its lip.
    this.set(out, y, y - out.y < 0.5 ? Math.max(depth, out.depth) : depth, -a.nz * v, a.nx * v);
  }
}
