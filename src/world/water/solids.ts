import { CELL_SIZE, type ColliderShape } from '../../content/world/format';
import { len } from './hydraulics';
import type { Hit } from './thrown';
import { pastRim, type Basin } from './WaterMap';

/**
 * What a thrown thing bounces off: the same shapes the sim stands on, asked as plain sums. Some of them are
 * wrong for water and are left out. The drum of a fountain is solid right across its basin: here it is a rim,
 * and a post in the middle. A well is one cylinder up to its roof: here it is a rim and a roof. The cliffs
 * beside the waterfalls are boxes that stand over the rivers' last metres, and a river runs over a sill that
 * hardly reaches its surface. Pure: tests/water/solids.test.ts.
 */

/** A box at least this tall from its middle (m) is a cliff, not a wall. */
const CLIFF = 7;
/** A box that reaches no further than this over a river (m) is under it. */
const SILL = 0.4;
/** What has got this far into something (m), and its own radius, is put back out of it. Deeper in, it is let go. */
const STUCK = 0.35;
/** What stands near is looked up once for each square of the ground, this wide (m); things meet what is REACH from it. */
const SQUARE = 4;
const REACH = 8;
/** The widest cliff in the world reaches this far from its middle (m), and is listed under the cell its middle is in. */
const WIDEST = 58;
/** So many squares are kept. A thing drifts through one in seconds. */
const KEPT = 64;
/** A fountain's rim stands this far over its water, and is this thick (m), where the sim has no drum to go by. */
const RIM = 0.12;
const THICK = 0.16;
/** An upper bowl's rim goes down this far below its floor (m): things pass under it. */
const LIP = 0.5;
/** A drum reaching this far over its water (m) is a whole well, roof and all. */
const ROOFED = 1;
/** A well, in shares of the height the sim gives it: the top of its stone, and its gable roof from eaves to ridge. */
const WELL = { stone: 0.37, eaves: 0.83, ridge: 1.22, half: 0.57, long: 0.4, thick: 0.03 };
/** A round roof, a cone, in the same shares. */
const ROUND = { ...WELL, eaves: 0.89, ridge: 1.265, half: 0.64 };

type Box = Extract<ColliderShape, { kind: 'box' }>;
interface Rim {
  b: Basin;
  /** How far down it goes, how high it stands, and how far it reaches beyond the water. */
  low: number;
  top: number;
  wide: number;
  /** A round roof, as one slab that is turned to face whatever comes: there it is the cone. */
  round?: Box;
}
/** What stands near one square of the ground. */
interface Place {
  shapes: ColliderShape[];
  rims: Rim[];
}

export class Solids {
  private readonly places = new Map<number, Place>();
  /** A square basin's rim, as a box. */
  private readonly square: Box = { kind: 'box', pos: [0, 0, 0], half: [0, 0, 0], yaw: 0 };
  private readonly was: Hit = { t: 0, nx: 0, ny: 0, nz: 0, deep: 0 };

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
    this.places.clear();
  }

  private near(x: number, z: number): Place {
    const i = Math.floor(x / SQUARE), j = Math.floor(z / SQUARE), key = i * 65536 + j;
    let place = this.places.get(key);
    if (!place) {
      if (this.places.size >= KEPT) this.places.clear();
      this.places.set(key, (place = this.gather((i + 0.5) * SQUARE, (j + 0.5) * SQUARE)));
    }
    return place;
  }

  private gather(x: number, z: number): Place {
    const shapes: ColliderShape[] = [], rims: Rim[] = [], reach = REACH + SQUARE / 2, far = WIDEST + reach;
    const c = (v: number) => Math.floor(v / CELL_SIZE);
    for (let cz = c(z - far); cz <= c(z + far); cz++) for (let cx = c(x - far); cx <= c(x + far); cx++) {
      for (const s of this.obstacles(cx, cz) ?? []) {
        const wide = s.kind === 'cylinder' ? s.radius : Math.hypot(s.half[0], s.half[2]);
        if (Math.hypot(s.pos[0] - x, s.pos[2] - z) < wide + reach) shapes.push(s);
      }
    }
    const drums = new Set<ColliderShape>(), roofs: ColliderShape[] = [], bowls = this.bowls();
    for (const b of bowls) {
      if (Math.abs(x - b.x) > b.r + reach || Math.abs(z - b.z) > b.r + reach) continue;
      const rim: Rim = { b, low: b.y - b.depth - LIP, top: b.y + RIM, wide: THICK };
      // The lowest bowl of a fountain stands on the ground, as far down as what is left out for it.
      const lowest = !bowls.some((o) => o.y < b.y && round(o, b.x, b.z));
      for (const s of shapes) {
        if (!isDrum(s, b)) continue;
        drums.add(s);
        const base = s.pos[1] - tall(s), top = s.pos[1] + tall(s), well = top - b.y > ROOFED;
        if (lowest) rim.low = Math.min(rim.low, base);
        rim.top = well ? base + WELL.stone * (top - base) : Math.max(b.y, top);
        rim.wide = Math.max(THICK, s.kind === 'cylinder' ? s.radius - b.r : s.half[0] - (b.shape?.hx ?? b.r));
        if (well && b.roof?.round) rim.round = slab(ROUND, b, base, top - base, 1);
        else if (well) roofs.push(slab(WELL, b, base, top - base, 1), slab(WELL, b, base, top - base, -1));
      }
      rims.push(rim);
    }
    return { shapes: [...shapes.filter((s) => !drums.has(s)), ...roofs], rims };
  }

  /** The first thing in the way of a ball `r` wide going from (x, y, z) by (dx, dy, dz). */
  hit(x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, out: Hit): boolean {
    const place = this.near(x, z), was = this.was;
    out.t = Infinity;
    out.deep = 0;
    for (const s of place.shapes) {
      if (s.kind === 'cylinder') {
        cylinder(s.pos[0], s.pos[1] - s.height / 2, s.pos[1] + s.height / 2, s.pos[2], s.radius, x, y, z, dx, dy, dz, r, out);
      } else {
        copy(out, was);
        box(s, x, y, z, dx, dy, dz, r, out);
        if (out.t < was.t && this.drowned(s, x + dx * out.t, y + dy * out.t, z + dz * out.t)) copy(was, out);
      }
    }
    for (const rim of place.rims) {
      const { b, low, round: roof } = rim;
      if (roof) {
        face(roof, b, Math.atan2(b.z - z, x - b.x));
        box(roof, x, y, z, dx, dy, dz, r, out);
      }
      if (y > low) this.rim(rim, x, y, z, dx, dy, dz, r, out);
      if (b.post && y < b.post.top && y > low) wall(b.x, b.z, b.post.r, x, z, dx, dz, r, out);
    }
    return out.t <= 1;
  }

  /** A cliff, on a river that runs into it or in the fall and the pool at its foot; or a sill a river runs over. */
  private drowned(s: Box, x: number, y: number, z: number): boolean {
    const top = s.pos[1] + s.half[1], cliff = s.half[1] >= CLIFF;
    if (!cliff && y - top > 1) return false;
    const level = this.water(x, z, y + 1);
    return level !== null && ((cliff && y - level < CLIFF) || top - level < SILL);
  }

  /** A ring of stone round the water: a wall from outside and from the water, and from above a ledge. */
  private rim({ b, top, wide }: Rim, x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, out: Hit): void {
    // How far it is out from the water, less than 0 over it, and the way out there.
    const way = this.was, from = pastRim(b, x, z, 0, way), over = top + r - y;
    if (from > 0 && from < wide + r && over > 0) {
      const side = wide + r - from;
      // Over the stone it has come across the top, and lands there. On the outer edge it goes out by the shortest way.
      if (over <= (from <= wide ? r : Math.max(0.6 * r, 0.06)) && over <= side) set(out, 0, over, 0, 1, 0);
      else if (from > wide && out.t > 0) set(out, 0, side, way.nx, 0, way.nz);
      return;
    }
    if (over <= 0 && dy < 0) {
      const t = over / dy;
      if (t <= 1 && t < out.t) {
        const then = pastRim(b, x + dx * t, z + dz * t, 0, way);
        if (then > 0 && then < wide + r) set(out, t, 0, 0, 1, 0);
      }
      return;
    }
    if (y - r * 0.4 >= top) return;
    if (from <= 0) {
      // Over the water, or in it. Not under an upper bowl.
      const then = pastRim(b, x + dx, z + dz, 0, way);
      if (then <= -r || then <= from || y < b.y - b.depth - r) return;
      const t = from >= -r ? 0 : (-r - from) / (then - from);
      if (t >= out.t) return;
      pastRim(b, x + dx * t, z + dz * t, 0, way);
      set(out, t, 0, -way.nx, 0, -way.nz);
      return;
    }
    if (b.shape?.square) {
      const q = this.square;
      q.pos[0] = b.x;
      q.pos[1] = y;
      q.pos[2] = b.z;
      q.half[0] = b.shape.hx + wide;
      q.half[1] = 50;
      q.half[2] = b.shape.hz + wide;
      q.yaw = b.shape.yaw;
      box(q, x, y, z, dx, dy, dz, r, out);
    } else wall(b.x, b.z, b.r + wide, x, z, dx, dz, r, out);
  }
}

function set(out: Hit, t: number, deep: number, nx: number, ny: number, nz: number): void {
  out.t = t;
  out.deep = deep;
  out.nx = nx;
  out.ny = ny;
  out.nz = nz;
}

const copy = (from: Hit, to: Hit): void => set(to, from.t, from.deep, from.nx, from.ny, from.nz);

/** A well's roof is two slabs that lean together over its middle, the ridge along its own z. This is one of them. */
function slab(as: typeof WELL, b: Basin, base: number, height: number, side: number): Box {
  const half = as.half * height, rise = (as.ridge - as.eaves) * height;
  const s: Box = {
    kind: 'box', pos: [0, base + as.eaves * height + rise / 2, 0], half: [len(half, rise) / 2, as.thick * height, as.long * height],
    yaw: 0, tilt: -side * Math.atan2(rise, half),
  };
  face(s, b, b.roof?.yaw ?? 0, side);
  return s;
}

/** Puts a slab on its side of the well's middle, turned by `yaw`. */
function face(s: Box, b: Basin, yaw: number, side = 1): void {
  const out = side * s.half[0] * Math.cos(s.tilt ?? 0);
  s.pos[0] = b.x + out * Math.cos(yaw);
  s.pos[2] = b.z - out * Math.sin(yaw);
  s.yaw = yaw;
}

const tall = (s: ColliderShape): number => (s.kind === 'box' ? s.half[1] : s.height / 2);
const round = (b: Basin, x: number, z: number): boolean => Math.abs(b.x - x) < 0.6 && Math.abs(b.z - z) < 0.6;
/** It stands round a bowl's middle, and the water's surface is inside it. A stem or a cap stands over the water. */
const isDrum = (s: ColliderShape, b: Basin): boolean => round(b, s.pos[0], s.pos[2]) && s.pos[1] - tall(s) < b.y && s.pos[1] + tall(s) > b.y - 0.15;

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
  const R = radius + r, from = len(x - cx, z - cz);
  if (from > R + Math.abs(dx) + Math.abs(dz)) return;
  if (from < R && y > y0 - r && y < y1 + r) {
    // In it already: out by the shortest way.
    const side = R - from, over = y1 + r - y, deep = Math.min(side, over);
    if (deep > r + STUCK || out.t <= 0) return;
    const up = over < side ? 1 : 0;
    set(out, 0, deep, up ? 0 : (x - cx) / (from || 1), up, up ? 0 : (z - cz) / (from || 1));
    return;
  }
  // Its flat top from above, or its underside from below.
  const face = dy < 0 ? y1 + r : y0 - r;
  if (dy < 0 ? y >= face : dy > 0 && y <= face) {
    const t = (face - y) / dy, ox = x + dx * t - cx, oz = z + dz * t - cz;
    if (t <= 1 && t < out.t && ox * ox + oz * oz < R * R) {
      set(out, t, 0, 0, dy < 0 ? 1 : -1, 0);
      return;
    }
  }
  const { t: was, nx, ny, nz, deep } = out;
  wall(cx, cz, radius, x, z, dx, dz, r, out);
  if (out.t < was) {
    const at = y + dy * out.t;
    if (at > y1 + r || at < y0 - r) set(out, was, deep, nx, ny, nz);
  }
}

function box(s: Box, x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, out: Hit): void {
  // Into the box's own frame (three's Y rotation: its x runs along (cos, 0, −sin)), and then level, if it is tilted about its z.
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw), ox = x - s.pos[0], oy = y - s.pos[1], oz = z - s.pos[2];
  const ct = s.tilt ? Math.cos(s.tilt) : 1, st = s.tilt ? Math.sin(s.tilt) : 0, px = ox * c - oz * n, ex = dx * c - dz * n;
  P[0] = px * ct + oy * st;
  P[1] = oy * ct - px * st;
  P[2] = ox * n + oz * c;
  D[0] = ex * ct + dy * st;
  D[1] = dy * ct - ex * st;
  D[2] = dx * n + dz * c;
  let near = -Infinity, far = Infinity, axis = 0, deep = Infinity, shallow = 0;
  for (let i = 0; i < 3; i++) {
    const inside = s.half[i] + r - Math.abs(P[i]);
    if (inside < deep) {
      deep = inside;
      shallow = i;
    }
  }
  if (deep > 0) {
    // In it already: out by the shortest way.
    if (deep > r + STUCK || out.t <= 0) return;
    near = 0;
    axis = shallow;
  } else {
    deep = 0;
    for (let i = 0; i < 3; i++) {
      const h = s.half[i] + r;
      if (Math.abs(D[i]) < 1e-9) {
        if (Math.abs(P[i]) > h) return;
        continue;
      }
      const a = (-Math.sign(D[i]) * h - P[i]) / D[i], b = (Math.sign(D[i]) * h - P[i]) / D[i];
      if (a > near) {
        near = a;
        axis = i;
      }
      far = Math.min(far, b);
    }
    // Behind it, or past it: nothing to hit.
    if (near > far || near < 0 || near > 1 || near >= out.t) return;
  }
  const side = deep > 0 ? (P[axis] < 0 ? -1 : 1) : -Math.sign(D[axis]);
  const lx = axis === 0 ? side * ct : axis === 1 ? -side * st : 0, lz = axis === 2 ? side : 0;
  set(out, near, deep, lx * c + lz * n, axis === 0 ? side * st : axis === 1 ? side * ct : 0, lz * c - lx * n);
}

/** A place and a way in a box's own frame. */
const P = [0, 0, 0], D = [0, 0, 0];
