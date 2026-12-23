import { CELL_SIZE, type ColliderShape } from '../../content/world/format';
import type { Hit } from './thrown';
import type { Basin } from './WaterMap';

/**
 * What a thrown thing bounces off: the same shapes the sim stands on, asked as plain sums. Some of them are
 * wrong for water and are left out. A fountain's collider is solid right across its basin: here it is a rim,
 * and a post in the middle. The cliffs beside the waterfalls are boxes that stand over the rivers' last metres,
 * and a river runs over a sill that hardly reaches its surface. Pure: tests/water/solids.test.ts.
 */

/** A box at least this tall from its middle (m) is a cliff, not a wall. */
const CLIFF = 7;
/** A box that reaches no further than this over a river (m) is under it. */
const SILL = 0.4;
/** What has got this far into something (m), and its own radius, is put back out of it. Deeper in, it is let go. */
const STUCK = 0.35;
/** Look the shapes up again after going this far (m); they are gathered from a little further. */
const WALKED = 4;
const REACH = 9;
/** A fountain's rim stands this far over its water, and is this thick (m). */
const RIM = 0.12;
const THICK = 0.16;
/** An upper bowl's rim goes down this far below its floor (m): things pass under it. */
const LIP = 0.5;

type Box = Extract<ColliderShape, { kind: 'box' }>;

export class Solids {
  private readonly near: ColliderShape[] = [];
  /** The bowls near by, and how far down their rims go. */
  private readonly rims: { b: Basin; low: number }[] = [];
  private x = Infinity;
  private z = Infinity;
  /** A square basin's rim, as a box. */
  private readonly square: Box = { kind: 'box', pos: [0, 0, 0], half: [0, 0, 0], yaw: 0 };

  /**
   * `water`: the height of the still water under a place, or null. `bowls`: every bowl near by, upper ones too.
   */
  constructor(
    private readonly obstacles: (cx: number, cz: number) => readonly ColliderShape[] | undefined,
    private readonly bowls: () => readonly Basin[],
    private readonly water: (x: number, z: number, top: number) => number | null,
  ) {}

  /** The cells have changed: look again. */
  forget(): void {
    this.x = Infinity;
  }

  private gather(x: number, z: number): void {
    if (Math.abs(x - this.x) < WALKED && Math.abs(z - this.z) < WALKED) return;
    this.x = x;
    this.z = z;
    this.near.length = 0;
    const c = (v: number) => Math.floor(v / CELL_SIZE);
    // A wide shape may stand in the next cell.
    for (let cz = c(z - 30); cz <= c(z + 30); cz++) for (let cx = c(x - 30); cx <= c(x + 30); cx++) {
      for (const s of this.obstacles(cx, cz) ?? []) {
        const wide = s.kind === 'cylinder' ? s.radius : Math.hypot(s.half[0], s.half[2]);
        if (Math.hypot(s.pos[0] - x, s.pos[2] - z) < wide + REACH) this.near.push(s);
      }
    }
    this.rims.length = 0;
    const bowls = this.bowls();
    for (const b of bowls) {
      if (Math.abs(x - b.x) > b.r + REACH || Math.abs(z - b.z) > b.r + REACH) continue;
      let low = b.y - b.depth - LIP;
      // The lowest bowl of a fountain stands on the ground, as far down as what is left out for it.
      if (!bowls.some((o) => o.y < b.y && round(o, b.x, b.z))) for (const s of this.near) if (isBasin(s, b)) low = Math.min(low, s.pos[1] - tall(s));
      this.rims.push({ b, low });
    }
    // Not `filter`: this runs while things fly.
    let kept = 0;
    for (const s of this.near) if (!this.rims.some(({ b }) => isBasin(s, b))) this.near[kept++] = s;
    this.near.length = kept;
  }

  /** The first thing in the way of a ball `r` wide going from (x, y, z) by (dx, dy, dz). */
  hit(x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, out: Hit): boolean {
    this.gather(x, z);
    out.t = Infinity;
    out.deep = 0;
    for (const s of this.near) {
      if (s.kind === 'cylinder') {
        cylinder(s.pos[0], s.pos[1] - s.height / 2, s.pos[1] + s.height / 2, s.pos[2], s.radius, x, y, z, dx, dy, dz, r, out);
      } else {
        const { t: was, nx, ny, nz, deep } = out;
        box(s, x, y, z, dx, dy, dz, r, out);
        if (out.t < was && this.drowned(s, x + dx * out.t, y + dy * out.t, z + dz * out.t)) Object.assign(out, { t: was, nx, ny, nz, deep });
      }
    }
    this.basins(x, y, z, dx, dy, dz, r, out);
    return out.t <= 1;
  }

  /** A cliff, on a river that runs into it or in the fall and the pool at its foot; or a sill a river runs over. */
  private drowned(s: Box, x: number, y: number, z: number): boolean {
    const top = s.pos[1] + s.half[1], cliff = s.half[1] >= CLIFF;
    if (!cliff && y - top > 1) return false;
    const level = this.water(x, z, y + 1);
    return level !== null && ((cliff && y - level < CLIFF) || top - level < SILL);
  }

  /** Rims, from outside; and the figure in the middle. */
  private basins(x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, out: Hit): void {
    for (const { b, low } of this.rims) {
      if (y - r * 0.4 < b.y + RIM && y > low) {
        if (b.shape?.square) {
          const q = this.square;
          q.pos = [b.x, y, b.z];
          q.half = [b.shape.hx + THICK, 50, b.shape.hz + THICK];
          q.yaw = b.shape.yaw;
          box(q, x, y, z, dx, dy, dz, r, out);
        } else wall(b.x, b.z, b.r + THICK, x, z, dx, dz, r, out);
      }
      if (b.post && y < b.post.top && y > low) wall(b.x, b.z, b.post.r, x, z, dx, dz, r, out);
    }
  }
}

const tall = (s: ColliderShape): number => (s.kind === 'box' ? s.half[1] : s.height / 2);
const round = (b: Basin, x: number, z: number): boolean => Math.abs(b.x - x) < 0.6 && Math.abs(b.z - z) < 0.6;
/** It stands round a bowl's middle and reaches over its water, or nearly. */
const isBasin = (s: ColliderShape, b: Basin): boolean => round(b, s.pos[0], s.pos[2]) && s.pos[1] + tall(s) > b.y - 0.3;

/** The outside of an upright round wall. */
function wall(cx: number, cz: number, radius: number, x: number, z: number, dx: number, dz: number, r: number, out: Hit): void {
  const px = x - cx, pz = z - cz, R = radius + r, c = px * px + pz * pz - R * R;
  const a = dx * dx + dz * dz, b = px * dx + pz * dz;
  // Inside already, or going away: free to go on.
  if (c < 0 || b >= 0 || a < 1e-12) return;
  const q = b * b - a * c;
  if (q < 0) return;
  const t = (-b - Math.sqrt(q)) / a;
  if (t > 1 || t >= out.t) return;
  out.t = Math.max(0, t);
  out.deep = 0;
  out.nx = (px + dx * t) / R;
  out.ny = 0;
  out.nz = (pz + dz * t) / R;
}

function cylinder(cx: number, y0: number, y1: number, cz: number, radius: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, out: Hit): void {
  const R = radius + r, from = Math.hypot(x - cx, z - cz);
  if (from > R + Math.hypot(dx, dz)) return;
  if (from < R && y > y0 - r && y < y1 + r) {
    // In it already: out by the shortest way.
    const side = R - from, over = y1 + r - y, deep = Math.min(side, over);
    if (deep > r + STUCK || out.t <= 0) return;
    const up = over < side ? 1 : 0;
    Object.assign(out, { t: 0, deep, nx: up ? 0 : (x - cx) / (from || 1), ny: up, nz: up ? 0 : (z - cz) / (from || 1) });
    return;
  }
  if (dy < 0 && y >= y1 + r) {
    const t = (y1 + r - y) / dy;
    if (t <= 1 && t < out.t && Math.hypot(x + dx * t - cx, z + dz * t - cz) < R) {
      Object.assign(out, { t, deep: 0, nx: 0, ny: 1, nz: 0 });
      return;
    }
  }
  const { t: was, nx, ny, nz, deep } = out;
  wall(cx, cz, radius, x, z, dx, dz, r, out);
  if (out.t < was) {
    const at = y + dy * out.t;
    if (at > y1 + r || at < y0 - r) Object.assign(out, { t: was, nx, ny, nz, deep });
  }
}

function box(s: Box, x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, out: Hit): void {
  // Into the box's own frame (three's Y rotation: its x runs along (cos, 0, −sin)), and then level, if it is tilted about its z.
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw), ox = x - s.pos[0], oy = y - s.pos[1], oz = z - s.pos[2];
  const ct = s.tilt ? Math.cos(s.tilt) : 1, st = s.tilt ? Math.sin(s.tilt) : 0, px = ox * c - oz * n, ex = dx * c - dz * n;
  const p = [px * ct + oy * st, oy * ct - px * st, ox * n + oz * c], d = [ex * ct + dy * st, dy * ct - ex * st, dx * n + dz * c];
  const face = (axis: number, side: number, t: number, deep: number): void => {
    const lx = axis === 0 ? side * ct : axis === 1 ? -side * st : 0, lz = axis === 2 ? side : 0;
    out.t = t;
    out.deep = deep;
    out.nx = lx * c + lz * n;
    out.ny = axis === 0 ? side * st : axis === 1 ? side * ct : 0;
    out.nz = lz * c - lx * n;
  };
  let near = -Infinity, far = Infinity, axis = 0, deep = Infinity, shallow = 0;
  for (let i = 0; i < 3; i++) {
    const inside = s.half[i] + r - Math.abs(p[i]);
    if (inside < deep) [deep, shallow] = [inside, i];
  }
  if (deep > 0) {
    // In it already: out by the shortest way.
    if (deep <= r + STUCK && out.t > 0) face(shallow, p[shallow] < 0 ? -1 : 1, 0, deep);
    return;
  }
  for (let i = 0; i < 3; i++) {
    const h = s.half[i] + r;
    if (Math.abs(d[i]) < 1e-9) {
      if (Math.abs(p[i]) > h) return;
      continue;
    }
    const a = (-Math.sign(d[i]) * h - p[i]) / d[i], b = (Math.sign(d[i]) * h - p[i]) / d[i];
    if (a > near) [near, axis] = [a, i];
    far = Math.min(far, b);
  }
  // Behind it, or past it: nothing to hit.
  if (near > far || near < 0 || near > 1 || near >= out.t) return;
  face(axis, -Math.sign(d[axis]), near, 0);
}
