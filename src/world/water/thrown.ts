import { G, fallSpeed, len } from './hydraulics';
import type { Stream } from './modelWater';
import { fromSheet, inSheet } from './sheet';
import type { FallFoot } from './Spray';
import { THROWABLES, type Throwable } from './throwables';
import { acrossBasin, pastRim, type Basin, type WaterPoint } from './WaterMap';

/**
 * How a thrown thing moves, and what it does to the water. Pure (no three.js, DOM, clock or randomness of
 * its own): tests/water/thrown.test.ts.
 *
 * In the water it is a ball of its own density: buoyancy by the share of it under the surface, drag against
 * the current, and a push down the slope of every wave, so it rides ripples, drifts downstream and goes over
 * falls with no rule saying so. In return it dents the surface: a crater sized by its energy, the jet that
 * the crater throws up as it closes, a wake, and rings from bobbing. Falling water and jets push it by their
 * momentum, and part round it.
 */

/** What the water feels. The engine turns these into ripples, spray, gaps in a waterfall, and sound. */
export interface Stirs {
  /** A dent `depth` metres deep (a hump, if negative) and `r` wide, in water whose still surface is at `y`. */
  dent(x: number, y: number, z: number, r: number, depth: number, foam: number): void;
  /** A body `draft` metres down moving at (vx, vz) for `dt` seconds. */
  wake(x: number, y: number, z: number, r: number, draft: number, vx: number, vz: number, dt: number): void;
  /** A crown of drops: `size` 0 to 1. */
  splash(x: number, y: number, z: number, size: number, vx: number, vz: number): void;
  /** Falling water has to go round thing number `slot`, `r` metres wide. */
  part(slot: number, x: number, y: number, z: number, r: number, fall?: FallFoot): void;
  /** Drops thrown straight up at `up` m/s. */
  column(x: number, y: number, z: number, up: number, size: number): void;
  sound(what: 'plop' | 'splash' | 'skip' | 'bounce' | 'burst', x: number, y: number, z: number, loud: number): void;
}

export interface Hit {
  /** Share of the way along the step. */
  t: number;
  nx: number;
  ny: number;
  nz: number;
  /** How far in it was at the start (m), if it began inside: that far along the normal is out again. */
  deep: number;
}

export interface Surroundings {
  /** River or pool under (x, z), none of it higher than `top`. `slot` is the item asking: each looks round its own place. */
  water(slot: number, x: number, z: number, top: number, out: WaterPoint): boolean;
  /** The waves there now: height and slope. */
  waves(x: number, y: number, z: number, out: { h: number; sx: number; sz: number }): void;
  ground(x: number, z: number): number | null;
  /** The first solid thing in the way of a ball `r` wide going from (x, y, z) by (dx, dy, dz). */
  solid(x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, out: Hit): boolean;
  /** Every fountain bowl near by, and what falls and spouts. */
  bowls: readonly Basin[];
  streams: readonly Stream[];
  falls: readonly FallFoot[];
}

export interface Item {
  slot: number;
  kind: Throwable;
  live: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Which way up (a quaternion), and its spin (rad/s). */
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  wx: number;
  wy: number;
  wz: number;
  age: number;
  /** Seconds left before it shrinks away. */
  left: number;
  /** In water, and how high that water stands when still. */
  wet: boolean;
  level: number;
  /** Share of it under the surface. */
  under: number;
  skips: number;
  /** Seconds since it first touched anything (-1: still in the air). */
  touched: number;
  /** On the ground, the bed or a ledge; and seconds it has hardly moved. */
  lies: boolean;
  calm: number;
  /** Where it was last seen to get anywhere, and the seconds since. */
  sx: number;
  sy: number;
  sz: number;
  stays: number;
  /** In a waterfall now, and seconds until it may throw spray again. */
  inFall: boolean;
  misted: number;
}

/** At most this many at once: the oldest makes room. */
export const MOST = 12;
/** Physics steps a second. */
export const RATE = 120;
const DT = 1 / RATE;
/** Seconds a thing lasts: lying on land or on the bed, and afloat. */
const LIES = 14;
const FLOATS = 75;
/** What touches something and has not gone this far (m) in this long (s) is at rest, whatever pulls at it. */
const NOWHERE = 0.1;
const WEDGED = 1;
/** Seconds it takes to shrink away at the end. */
export const SHRINKS = 0.5;
/** A stone skips below this angle to the water and above this speed (m/s), and pays this much speed squared each time. */
const SKIP_SLOPE = Math.tan((28 * Math.PI) / 180);
const SKIP_SPEED = 4;
const SKIP_COST = 32;
/** Share of a waterfall that is water. */
const SHEET = 0.12;
/** Straight pieces a stream's path is measured in. */
const PIECES = 12;
/** Ground this far over a river (m) is still washed by it. */
const THIN = 0.4;
/** How fast water runs off the ledges and from the foot of a fall (m/s). */
export const RUNS = 1.8;
/** Falling water never passes this (m/s): hydraulics.ts. */
const TERMINAL = 20;
/** Land that rises this much for each metre ahead is a wall, once it stands this far (m) over a thing's foot. */
const STEEP = 1.2;
const HOP = 0.1;
/** The land's slope is read this far to each side (m). */
const SIDE = 0.3;

/** The solids know only balls. A flat stone's ball stands on its underside, this share of `r` over its middle. */
const lift = (k: Throwable): number => (k.skips ? 0.65 * k.r : 0);

export class Thrown {
  readonly items: Item[] = Array.from({ length: MOST }, (_, slot) => blank(slot));
  /** How many are out. */
  count = 0;
  private owed = 0;
  /** Craters that will close and throw up a jet. */
  private readonly closing: { t: number; x: number; y: number; z: number; r: number; u: number; w: number }[] = [];
  private readonly pool: WaterPoint = { depth: 0, u: 0, w: 0, y: 0 };
  private readonly wave = { h: 0, sx: 0, sz: 0 };
  private readonly hit: Hit = { t: 0, nx: 0, ny: 1, nz: 0, deep: 0 };
  /** The bowl the last look-up found, if it was one. */
  private bowl: Basin | null = null;

  constructor(private readonly around: Surroundings, private readonly stirs: Stirs) {}

  throw(kind: Throwable, x: number, y: number, z: number, vx: number, vy: number, vz: number): Item {
    let it = this.items.find((i) => !i.live);
    it ??= this.items.reduce((a, b) => (b.age > a.age ? b : a));
    Object.assign(it, blank(it.slot), { kind, live: true, x, y, z, vx, vy, vz, left: FLOATS });
    const yaw = Math.atan2(vx, vz), v = len(vx, vz) || 1;
    it.qy = Math.sin(yaw / 2);
    it.qw = Math.cos(yaw / 2);
    // A stone spins flat, and the rest tumble forwards.
    if (kind.skips) it.wy = 22;
    else {
      const w = kind.upright ? 1.5 : 5;
      it.wx = (vz / v) * w;
      it.wz = (-vx / v) * w;
    }
    this.count = this.items.reduce((n, i) => n + (i.live ? 1 : 0), 0);
    return it;
  }

  /** Seconds owed to the next step. */
  get lead(): number {
    return this.owed;
  }

  clear(): void {
    for (const it of this.items) it.live = false;
    this.count = this.closing.length = 0;
  }

  /** Move everything on by `dt` seconds. After a hitch the rest is dropped, not caught up. */
  update(dt: number): void {
    if (this.count === 0 && this.closing.length === 0) return;
    this.owed = Math.min(this.owed + dt, 8 * DT);
    while (this.owed >= DT) {
      this.owed -= DT;
      this.close();
      let count = 0;
      for (const it of this.items) {
        if (it.live) this.step(it);
        if (it.live) count++;
      }
      if (count > 1) this.apart();
      this.count = count;
    }
  }

  /** Something solid (a walker) at (x, y, z), `r` wide and `h` tall, shoves what it touches along with it. */
  shove(x: number, y: number, z: number, r: number, h: number, vx: number, vz: number): void {
    for (const it of this.items) {
      // Not as it leaves the thrower's hand.
      if (!it.live || it.age < 0.35 || it.y + it.kind.r < y || it.y - it.kind.r > y + h) continue;
      const dx = it.x - x, dz = it.z - z, d = len(dx, dz), reach = r + it.kind.r;
      if (d >= reach) continue;
      const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
      this.nudge(it, nx * (reach - d), 0, nz * (reach - d));
      // Light things fly off a foot; a rock hardly moves.
      const into = (vx - it.vx) * nx + (vz - it.vz) * nz, take = into > 0 ? into * Math.min(1.35, 9 / (4 + it.kind.mass)) : 0;
      it.vx += nx * take;
      it.vz += nz * take;
      if (take > 1.5 && !it.wet) it.vy += Math.min(2.5, take * 0.35);
      it.calm = 0;
    }
  }

  // ------------------------------------------------------------------ one step

  private step(it: Item): void {
    const k = it.kind;
    it.age += DT;
    it.left -= DT;
    if (it.touched >= 0) it.touched += DT;
    if (it.left <= 0) {
      it.live = false;
      return;
    }
    if (k.fuse !== undefined && it.touched >= k.fuse) return this.burst(it);
    // At rest on dry land or on the bed: nothing more to work out.
    if (it.calm > 0.6 && it.under === (it.wet ? 1 : 0)) {
      it.stays = 0;
      return;
    }

    const p = this.pool, s = this.wave;
    const found = this.look(it, p);
    let under = 0;
    if (found) {
      this.around.waves(it.x, p.y, it.z, s);
      const h = Math.min(1, Math.max(0, (p.y + s.h - it.y + k.r) / (2 * k.r)));
      under = h * h * (3 - 2 * h);
    }
    if (under > 0 && !it.wet) {
      // On its way up from a skip it is hardly wet, and still flies.
      if (it.skips > 0 && it.vy > 0) under = 0;
      else if (this.skip(it, p)) return;
      else this.enter(it, p);
    } else if (it.wet && (!found || it.y - k.r > p.y + s.h + 0.03)) this.leave(it, found);
    // A river runs downhill, and what floats on it goes down with it.
    if (it.wet) it.level = p.y;
    it.under = under;

    // Weight against buoyancy. A body speeding up in water drags half its own volume of water with it.
    const heft = k.density + 0.5 * under;
    it.vy -= (G * (k.density - under)) / heft * DT;
    if (under > 0) this.swim(it, p, s, under, heft);
    // Where a river runs thin over a bar or a bank, it washes light things on.
    if (found && it.lies && k.density < 1 && it.y - k.r - p.y < THIN) this.wash(it, p.u, p.w);
    if (under < 1) {
      // Afloat, the air hardly counts: the water has eight hundred times its weight.
      const slow = 1 / (1 + k.air * (1 - under) * (it.wet ? 0.1 : 1) * len(it.vx, it.vy, it.vz) * DT);
      it.vx *= slow;
      it.vy *= slow;
      it.vz *= slow;
    }
    if (it.misted > 0) it.misted -= DT;
    this.fall(it);
    this.jets(it);
    this.advance(it, found ? p : null);
    this.turn(it, under, s);
  }

  /** The water here: a fountain's bowl first (it stands on whatever is below), then rivers and pools. */
  private look(it: Item, out: WaterPoint): boolean {
    const { r } = it.kind;
    // In the water it may be deep down; in the air, only water it could just have reached counts.
    const top = it.wet ? it.level + 0.7 : it.y + r + Math.abs(it.vy) * DT + 0.15;
    this.bowl = null;
    for (const b of this.around.bowls) {
      if (b.y > top || it.y < b.y - b.depth - r || acrossBasin(b, it.x, it.z) > 1) continue;
      if (this.bowl && this.bowl.y > b.y) continue;
      this.bowl = b;
    }
    if (this.bowl) {
      out.y = this.bowl.y;
      out.depth = this.bowl.depth;
      out.u = out.w = 0;
      return true;
    }
    return this.around.water(it.slot, it.x, it.z, top, out) && it.y > out.y - out.depth - r - 0.6;
  }

  /** Drag against the current, and the push of the waves. */
  private swim(it: Item, p: WaterPoint, s: { sx: number; sz: number }, under: number, heft: number): void {
    const k = it.kind, dx = it.vx - p.u, dz = it.vz - p.w;
    const c = ((3 / 8) * k.water * under) / (k.r * heft);
    // A steady part as well: small motions die by making waves, not by turbulence, and bobbing makes the most.
    const rough = c * len(dx, it.vy, dz), calm = under / heft, slow = 1 / (1 + (rough + 1.1 * calm) * DT);
    it.vx = p.u + dx * slow;
    it.vz = p.w + dz * slow;
    it.vy /= 1 + (rough + 2.5 * calm) * DT;
    const push = ((G * under) / heft) * DT * Math.min(1, 3 * k.density + 0.25);
    it.vx -= push * s.sx;
    it.vz -= push * s.sz;
    // What it does back: a wake where it is not carried along, and rings as it bobs.
    if (it.y + k.r * 2 > p.y) {
      const wide = Math.max(0.3, k.r);
      this.stirs.wake(it.x, p.y, it.z, wide, k.r * 2 * under * (k.r / wide), it.vx, it.vz, DT);
      if (Math.abs(it.vy) > 0.06) this.stirs.dent(it.x, p.y, it.z, wide, -it.vy * DT * 0.9 * under * (k.r / wide) ** 2 * Math.min(1, k.density * 4), 0);
    }
  }

  /** A flat stone that comes in low and fast lifts off again, a little slower each time. */
  private skip(it: Item, p: WaterPoint): boolean {
    const dx = it.vx - p.u, dz = it.vz - p.w, fast = len(dx, dz);
    if (!it.kind.skips || fast < SKIP_SPEED || -it.vy > fast * SKIP_SLOPE || it.vy > 0) return false;
    const left = Math.sqrt(Math.max(0, fast * fast - SKIP_COST));
    if (left < 1.5) return false;
    it.vx = p.u + (dx / fast) * left;
    it.vz = p.w + (dz / fast) * left;
    // Low hops, lower as it slows.
    it.vy = 0.5 + 0.1 * left;
    it.y = Math.max(it.y, p.y + it.kind.r * 0.6);
    it.skips++;
    it.touched = Math.max(0, it.touched);
    // More than so small a stone would really raise: it has to be seen from where it was thrown, some 20 m off.
    this.stirs.dent(it.x, p.y, it.z, 0.45, 0.07 + 0.005 * fast, 0.6);
    this.stirs.splash(it.x, p.y, it.z, 0.2 + 0.025 * fast, it.vx, it.vz);
    this.stirs.column(it.x, p.y, it.z, 2 + 0.12 * fast, 0.35);
    this.stirs.sound('skip', it.x, p.y, it.z, 0.4 + 0.03 * fast);
    return true;
  }

  /** Into the water: its energy digs a crater, a crown of drops flies up, and the crater closes on a jet. */
  private enter(it: Item, p: WaterPoint): void {
    const k = it.kind, dx = it.vx - p.u, dz = it.vz - p.w, v = len(dx, it.vy, dz);
    it.wet = true;
    it.level = p.y;
    it.calm = 0;
    if (it.touched < 0) it.touched = 0;
    if (v < 0.5) return;
    // Digging a bowl R deep lifts its water about R: energy goes as density g R^4.
    const R = Math.pow((0.5 * k.mass * v * v) / (1000 * G), 0.25);
    const wide = Math.max(0.28, R * 1.15);
    this.stirs.dent(it.x, p.y, it.z, wide, Math.min(0.26, 0.6 * R * Math.min(1, (R / wide) ** 1.5 + 0.12)), Math.min(0.9, 1.5 * R));
    const size = Math.min(1, R * 1.9);
    this.stirs.splash(it.x, p.y, it.z, size, dx * 0.6, dz * 0.6);
    if (R > 0.11 && this.closing.length < 24) this.closing.push({ t: 1.7 * Math.sqrt(R / G), x: it.x, y: p.y, z: it.z, r: R, u: p.u, w: p.w });
    this.stirs.sound(size > 0.55 ? 'splash' : 'plop', it.x, p.y, it.z, Math.min(1, 0.3 + size));
    // The slam: the surface takes its share of the speed at once, more from something light.
    const keep = k.density / (k.density + 0.35);
    it.vx = p.u + dx * keep;
    it.vy *= keep;
    it.vz = p.w + dz * keep;
  }

  private leave(it: Item, over: boolean): void {
    it.wet = false;
    it.under = 0;
    if (over && it.vy > 1.2) this.stirs.splash(it.x, it.level, it.z, Math.min(0.4, it.vy * it.kind.r * 0.5), it.vx, it.vz);
  }

  /** Craters close: a hump where the hollow was, and a column of drops. */
  private close(): void {
    for (let i = this.closing.length - 1; i >= 0; i--) {
      const c = this.closing[i];
      c.x += c.u * DT;
      c.z += c.w * DT;
      if ((c.t -= DT) > 0) continue;
      this.closing.splice(i, 1);
      this.stirs.dent(c.x, c.y, c.z, Math.max(0.28, c.r * 0.7), -Math.min(0.2, c.r * 0.45), Math.min(0.5, c.r));
      this.stirs.column(c.x, c.y, c.z, 2.6 * Math.sqrt(G * c.r), Math.min(1, c.r * 1.8));
    }
  }

  // ------------------------------------------------------------------ falling water

  /** A waterfall takes hold of what is in it, and carries it down. */
  private fall(it: Item): void {
    const was = it.inFall;
    it.inFall = false;
    for (const f of this.around.falls) {
      const d = inSheet(f, it.x, it.y, it.z, it.kind.r);
      if (d < 0) {
        // On a step of a cascade: behind the water that leaps off it, or where that has just come down and runs on.
        if (it.lies && !it.wet && it.kind.density < 1 && it.y > f.y && it.y < f.y + f.drop && Math.abs(fromSheet(f, it.x, it.y, it.z) + 1) < 3) this.wash(it, -f.az * RUNS, f.ax * RUNS);
        continue;
      }
      const k = it.kind, down = -fallSpeed(d, TERMINAL), rel = len(it.vx, it.vy - down, it.vz);
      const take = 1 - Math.exp((-0.5 * 0.6 * 1000 * SHEET * Math.PI * k.r * k.r * rel * DT) / k.mass);
      if (!was && it.y > f.y + 1) this.burstIn(it, f, rel);
      // It falls straight down; but off a ledge, and from the foot, the water runs outwards.
      const out = it.lies || it.y < f.y + 0.5 ? RUNS : 0;
      it.vx += (-f.az * out - it.vx) * take * 0.7;
      it.vz += (f.ax * out - it.vz) * take * 0.7;
      it.vy += (down - it.vy) * take;
      it.inFall = true;
      it.calm = 0;
      if (it.touched < 0) it.touched = 0;
      this.stirs.part(it.slot, it.x, it.y, it.z, k.r, f);
      if (it.misted <= 0) {
        it.misted = 0.06;
        this.stirs.splash(it.x, it.y, it.z, Math.min(0.5, 0.05 + k.r * 0.5 + 0.02 * rel), it.vx * 2, it.vz * 2);
      }
      return;
    }
  }

  /** Thin water takes it along at (u, w), over ground that would hold it. */
  private wash(it: Item, u: number, w: number): void {
    if (len(u, w) < 0.3) return;
    const take = Math.min(1, 12 * DT);
    it.vx += (u - it.vx) * take;
    it.vz += (w - it.vz) * take;
    it.calm = 0;
  }

  /** It hits the sheet: water flies back the way it came from, and the hole it made is left behind to close. */
  private burstIn(it: Item, f: FallFoot, rel: number): void {
    const size = Math.min(1, 0.35 + it.kind.r + 0.02 * rel);
    for (let n = 0; n < 3; n++) this.stirs.splash(it.x, it.y + (n - 1) * 0.3, it.z, size, -it.vx * (0.6 + 0.8 * n), -it.vz * (0.6 + 0.8 * n));
    this.stirs.part(it.slot + MOST, it.x, it.y, it.z, 2 * it.kind.r + 0.25, f);
    this.stirs.sound('splash', it.x, it.y, it.z, 0.6);
  }

  /** A jet pushes by its momentum: the water's speed, less the thing's own, times the water that meets it. */
  private jets(it: Item): void {
    const k = it.kind;
    for (const s of this.around.streams) {
      const far = 1.5 + len(s.vx, s.vz) * s.time;
      if (Math.abs(it.x - s.x) > far || Math.abs(it.z - s.z) > far || it.y > s.y + (s.vy * s.vy) / (2 * G) + 1) continue;
      // The nearest point of its path, piece by piece. Going up it is whole; coming down it has broken up.
      let best = Infinity, at = 0, px = s.x, py = s.y, pz = s.z;
      for (let i = 1; i <= PIECES; i++) {
        const t = (s.time * i) / PIECES, x = s.x + s.vx * t, y = s.y + s.vy * t - 0.5 * G * t * t, z = s.z + s.vz * t;
        const ex = x - px, ey = y - py, ez = z - pz, long = ex * ex + ey * ey + ez * ez || 1;
        const share = Math.min(1, Math.max(0, ((it.x - px) * ex + (it.y - py) * ey + (it.z - pz) * ez) / long));
        const d = len(px + ex * share - it.x, py + ey * share - it.y, pz + ez * share - it.z) + (ey < 0 ? 0.05 : 0);
        if (d < best) [best, at] = [d, (s.time * (i - 1 + share)) / PIECES];
        px = x;
        py = y;
        pz = z;
      }
      if (best > k.r + s.width / 2 + 0.05) continue;
      const jx = s.vx, jy = s.vy - G * at, jz = s.vz, rel = len(jx - it.vx, jy - it.vy, jz - it.vz);
      const take = 1 - Math.exp((-1000 * 0.785 * s.width * s.width * rel * DT) / k.mass);
      it.vx += (jx - it.vx) * take;
      it.vy += (jy - it.vy) * take;
      it.vz += (jz - it.vz) * take;
      it.calm = 0;
      this.stirs.part(it.slot, it.x, it.y, it.z, k.r * 1.1);
      if (rel > 1 && it.misted <= 0) {
        it.misted = 0.07;
        this.stirs.splash(it.x, it.y + k.r * 0.5, it.z, 0.06 + 0.5 * s.width, jx * 0.5, jz * 0.5);
      }
    }
  }

  // ------------------------------------------------------------------ the ground

  private advance(it: Item, water: WaterPoint | null): void {
    const { r, bounce, grip } = it.kind;
    const dx = it.vx * DT, dy = it.vy * DT, dz = it.vz * DT, h = this.hit, x0 = it.x, z0 = it.z;
    let touching = false, pushed = false;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 1e-5 && this.around.solid(it.x, it.y + lift(it.kind), it.z, dx, dy, dz, r, h)) {
      // So close to what it stands on that its weight brings it back at the very next step: then it lies there.
      const off = h.deep + (h.ny > 0.5 ? 0.0005 : 0.004);
      it.x += dx * h.t + h.nx * off;
      it.y += dy * h.t + h.ny * off;
      it.z += dz * h.t + h.nz * off;
      this.bump(it, h.nx, h.ny, h.nz, bounce, water !== null);
      touching = h.ny > 0.5;
      pushed = h.deep > 0;
      // The rest of the way it slides along what it hit.
      const left = 1 - h.t, into = Math.min(0, dx * h.nx + dy * h.ny + dz * h.nz);
      this.nudge(it, (dx - into * h.nx) * left, (dy - into * h.ny) * left, (dz - into * h.nz) * left);
    } else {
      it.x += dx;
      it.y += dy;
      it.z += dz;
    }
    // A bowl's rim keeps in what floats in it.
    const b = this.bowl;
    if (b && it.wet) {
      const past = pastRim(b, it.x, it.z, r, h);
      if (past > 0 && it.y < b.y + r * 1.6) {
        it.x -= h.nx * past;
        it.z -= h.nz * past;
        const out = it.vx * h.nx + it.vz * h.nz;
        if (out > 0) {
          it.vx -= 1.4 * out * h.nx;
          it.vz -= 1.4 * out * h.nz;
        }
      }
    }
    // A flat stone lies lower than its radius.
    const low = it.kind.skips ? r * 0.35 : r;
    const land = this.around.ground(it.x, it.z), bed = water ? water.y - water.depth : -Infinity;
    const floor = b ? bed : Math.max(land ?? -Infinity, land === null ? bed : -Infinity);
    if (floor > -Infinity && it.y - low < floor) {
      const before = b || land === null ? null : this.around.ground(x0, z0);
      // Put out of something solid, it stands on what is there: back is into it again.
      if (!pushed && before !== null && land !== null && land - before > STEEP * len(it.x - x0, it.z - z0) && floor - (it.y - low) > HOP) {
        // Into a wall of the land: it stays in front of it, turned away from it, and does not hop up on to it.
        let wx = this.slope(it.x, it.z, SIDE, 0), wz = this.slope(it.x, it.z, 0, SIDE);
        if (it.vx * wx + it.vz * wz >= 0) {
          wx = x0 - it.x;
          wz = z0 - it.z;
        }
        const w = len(wx, wz) || 1;
        this.bump(it, wx / w, 0, wz / w, bounce, water !== null);
        it.x = x0;
        it.z = z0;
        it.y = Math.max(it.y, before + low);
      } else it.y = floor + low;
      const nx = b || land === null ? 0 : this.slope(it.x, it.z, SIDE, 0), nz = b || land === null ? 0 : this.slope(it.x, it.z, 0, SIDE);
      const l = len(nx, 1, nz);
      this.bump(it, nx / l, 1 / l, nz / l, bounce, water !== null);
      touching = true;
    }
    it.lies = touching;
    it.stays += DT;
    if (len(it.x - it.sx, it.y - it.sy, it.z - it.sz) > NOWHERE) {
      it.sx = it.x;
      it.sy = it.y;
      it.sz = it.z;
      it.stays = 0;
    }
    if (touching) {
      // Rolling dies away; a gentle slope holds it.
      const slow = Math.exp(-grip * DT), speed = len(it.vx, it.vz), stop = speed > 0 ? Math.max(0, speed * slow - 0.35 * DT) / speed : 0;
      it.vx *= stop;
      it.vz *= stop;
      it.calm = len(it.vx, it.vy, it.vz) < 0.25 ? it.calm + DT : 0;
      // Wedged between a cliff and a bank it shakes, and gets nowhere: that is rest as well.
      if (it.stays > WEDGED && (!it.wet || it.kind.density > 1)) {
        it.vx = it.vy = it.vz = it.stays = 0;
        it.calm = 1;
      }
      if (it.calm > 0.5 && it.left > LIES && (!it.wet || it.kind.density > 1)) it.left = LIES;
    } else it.calm = 0;
  }

  /** How steeply the land falls along (dx, dz), from one side of (x, z) to the other. */
  private slope(x: number, z: number, dx: number, dz: number): number {
    const a = this.around.ground(x - dx, z - dz), b = this.around.ground(x + dx, z + dz);
    return a === null || b === null ? 0 : (a - b) / (2 * SIDE);
  }

  private bump(it: Item, nx: number, ny: number, nz: number, bounce: number, wet: boolean): void {
    const into = it.vx * nx + it.vy * ny + it.vz * nz;
    if (into >= 0) return;
    if (it.touched < 0) it.touched = 0;
    const hard = -into > 0.9, back = hard ? 1 + (wet ? bounce * 0.4 : bounce) : 1;
    it.vx -= into * back * nx;
    it.vy -= into * back * ny;
    it.vz -= into * back * nz;
    if (hard) {
      // The ground turns its slide into a roll.
      it.wx = it.vz / it.kind.r;
      it.wz = -it.vx / it.kind.r;
      if (!wet && -into > 1.5) this.stirs.sound('bounce', it.x, it.y, it.z, Math.min(1, -into / 9));
    }
  }

  /** Moves it aside, but not into a wall. */
  private nudge(it: Item, dx: number, dy: number, dz: number): void {
    const t = this.around.solid(it.x, it.y + lift(it.kind), it.z, dx, dy, dz, it.kind.r, this.hit) ? this.hit.t : 1;
    it.x += dx * t;
    it.y += dy * t;
    it.z += dz * t;
  }

  /** Things do not float through each other. */
  private apart(): void {
    for (let i = 0; i < MOST; i++) for (let j = i + 1; j < MOST; j++) {
      const a = this.items[i], b = this.items[j];
      if (!a.live || !b.live) continue;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, reach = a.kind.r + b.kind.r, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= reach * reach || d2 < 1e-8) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, share = b.kind.mass / (a.kind.mass + b.kind.mass), gap = reach - d;
      this.nudge(a, -nx * gap * share, -ny * gap * share, -nz * gap * share);
      this.nudge(b, nx * gap * (1 - share), ny * gap * (1 - share), nz * gap * (1 - share));
      const into = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
      if (into >= 0) continue;
      const hit = -1.4 * into;
      a.vx -= nx * hit * share;
      a.vy -= ny * hit * share;
      a.vz -= nz * hit * share;
      b.vx += nx * hit * (1 - share);
      b.vy += ny * hit * (1 - share);
      b.vz += nz * hit * (1 - share);
      a.calm = b.calm = 0;
    }
  }

  /** A splash bomb: a column out of the water, a wall of a wave, and everything near thrown clear. */
  private burst(it: Item): void {
    const { x, y, z } = it, wet = it.wet, level = wet ? it.level : y;
    it.live = false;
    this.stirs.sound('burst', x, y, z, 1);
    if (wet) {
      this.stirs.dent(x, level, z, 1.3, 0.3, 1);
      this.stirs.column(x, level, z, 11, 1);
      this.stirs.column(x, level, z, 7, 1);
      this.stirs.splash(x, level, z, 1, 0, 0);
      this.closing.push({ t: 0.42, x, y: level, z, r: 0.75, u: 0, w: 0 });
    }
    this.stirs.splash(x, level, z, 1, 0, 0);
    for (const o of this.items) {
      if (!o.live) continue;
      const dx = o.x - x, dy = o.y - y + 0.4, dz = o.z - z, d = len(dx, dy, dz);
      if (d > 5) continue;
      const kick = ((1 - d / 5) * 11) / Math.pow(1 + o.kind.mass, 0.6) / Math.max(0.3, d);
      o.vx += dx * kick;
      o.vy += Math.max(0.3, dy) * kick + (1 - d / 5) * 2;
      o.vz += dz * kick;
      o.calm = 0;
    }
  }

  // ------------------------------------------------------------------ which way up

  private turn(it: Item, under: number, s: { sx: number; sz: number }): void {
    const k = it.kind;
    if (under > 0) {
      const slow = Math.exp(-(1.2 + 2 * under) * DT);
      it.wx *= slow;
      it.wy *= slow;
      it.wz *= slow;
    }
    const lying = it.touched >= 0 && under === 0 && len(it.vx, it.vz) < 1.5;
    if ((k.upright || k.skips) && (under > 0 || lying)) {
      // Lean back to the surface it sits on: the axis from its own up to the water's.
      const ux = 2 * (it.qx * it.qy - it.qw * it.qz), uy = 1 - 2 * (it.qx * it.qx + it.qz * it.qz), uz = 2 * (it.qy * it.qz + it.qw * it.qx);
      const sx = under > 0 ? -s.sx : 0, sz = under > 0 ? -s.sz : 0, stiff = 60 * DT, damp = Math.exp(-6 * DT);
      it.wx = (it.wx + (uy * sz - uz) * stiff) * damp;
      it.wz = (it.wz + (ux - uy * sx) * stiff) * damp;
      // A boat turns to the way it is going.
      if (under > 0 && k.upright) {
        const fast = len(it.vx, it.vz), fx = 2 * (it.qx * it.qz + it.qw * it.qy), fz = 1 - 2 * (it.qx * it.qx + it.qy * it.qy);
        if (fast > 0.15) it.wy += ((fz * it.vx - fx * it.vz) / fast) * 1.6 * DT;
      }
    }
    // q += half of (spin times q)
    const { qx, qy, qz, qw, wx, wy, wz } = it, h = DT / 2;
    it.qx += h * (wx * qw + wy * qz - wz * qy);
    it.qy += h * (wy * qw + wz * qx - wx * qz);
    it.qz += h * (wz * qw + wx * qy - wy * qx);
    it.qw += h * (-wx * qx - wy * qy - wz * qz);
    const l = 1 / Math.sqrt(it.qx * it.qx + it.qy * it.qy + it.qz * it.qz + it.qw * it.qw);
    it.qx *= l;
    it.qy *= l;
    it.qz *= l;
    it.qw *= l;
  }
}

function blank(slot: number): Item {
  return {
    slot, kind: THROWABLES[0], live: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0,
    age: 0, left: 0, wet: false, level: 0, under: 0, skips: 0, touched: -1, lies: false, calm: 0, sx: Infinity, sy: 0, sz: 0, stays: 0, inFall: false, misted: 0,
  };
}

/**
 * Where a throw will go: `count` points a fixed time apart, ending where it meets water, ground or a wall.
 * Returns how many were filled. The same flight as `step`, without spin or water.
 */
export function foresee(kind: Throwable, around: Surroundings, from: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }, out: Float32Array, count: number, gap = 0.07): number {
  const p: WaterPoint = { depth: 0, u: 0, w: 0, y: 0 }, hit: Hit = { t: 0, nx: 0, ny: 1, nz: 0, deep: 0 };
  let { x, y, z } = from, { x: vx, y: vy, z: vz } = v;
  const sub = 4, dt = gap / sub;
  for (let i = 0; i < count; i++) {
    const x0 = x, y0 = y, z0 = z;
    for (let n = 0; n < sub; n++) {
      vy -= G * dt;
      const slow = 1 / (1 + kind.air * len(vx, vy, vz) * dt);
      vx *= slow;
      vy *= slow;
      vz *= slow;
      x += vx * dt;
      y += vy * dt;
      z += vz * dt;
    }
    // The first of a wall, the ground, a bowl's water and a river's, along this stretch.
    let t = around.solid(x0, y0 + lift(kind), z0, x - x0, y - y0, z - z0, kind.r, hit) ? hit.t : 2;
    const cross = (level: number): void => {
      if (y < level && y0 >= level - 0.05) t = Math.min(t, Math.max(0, (y0 - level) / (y0 - y || 1)));
    };
    // The ground under one end may stand far over the other: how far each is over its own is what counts.
    const g0 = around.ground(x0, z0), g1 = around.ground(x, z);
    if (g1 !== null && y < g1 && y0 >= (g0 ?? g1) - 0.05) t = Math.min(t, Math.max(0, y0 - (g0 ?? g1)) / (Math.max(0, y0 - (g0 ?? g1)) + g1 - y));
    for (const b of around.bowls) if (acrossBasin(b, x, z) < 1) cross(b.y);
    if (around.water(MOST, x, z, Math.max(y0, y) + 0.05, p)) cross(p.y);
    if (t <= 1) {
      out.set([x0 + (x - x0) * t, y0 + (y - y0) * t, z0 + (z - z0) * t], i * 3);
      return i + 1;
    }
    out.set([x, y, z], i * 3);
  }
  return count;
}
