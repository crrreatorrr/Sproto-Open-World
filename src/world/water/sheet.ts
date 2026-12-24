import { fallSpeed, G, len } from './hydraulics';
import type { Stream } from './modelWater';
import type { FallFoot } from './Spray';

/**
 * Where a waterfall's sheet hangs, and the gaps that bodies leave in it. Pure: tests/water/sheet.test.ts.
 */

/** Half the sheet's thickness (m). */
const HALF = 0.45;
/** Gaps the shaders can draw at once. */
export const GAPS = 4;
/** Seconds a gap takes to close once nothing holds it open. */
const CLOSES = 0.9;

/** Heights at which a sheet is measured, from its foot to its crest. */
const LEVELS = 9;

/**
 * How far forward of z0 a model's sheet hangs, at `LEVELS` heights from its foot to its crest (y = 0 to
 * `top`), read from its corners. Low down the spray heaped round a model's foot hides it: there it hangs as it
 * does just above, unless the corners are the sheet's own (`clear`).
 */
export function leanOf(position: ArrayLike<number>, top: number, x0: number, z0: number, width: number, clear = false): number[] {
  const at: number[][] = Array.from({ length: LEVELS }, () => []);
  for (let i = 0; i + 2 < position.length; i += 3) {
    const k = Math.round((position[i + 1] / top) * (LEVELS - 1));
    if (k >= (clear ? 0 : 1) && k < LEVELS && Math.abs(position[i] - x0) < width / 4) at[k].push(position[i + 2] - z0);
  }
  const lean: number[] = Array(LEVELS).fill(0);
  let last = 0;
  for (let k = LEVELS - 1; k >= 0; k--) {
    const q = at[k].sort((a, b) => a - b);
    lean[k] = last = q.length > 0 ? q[q.length >> 1] : last;
  }
  return lean;
}

/** How far (x, y, z) is in front of the middle of the sheet (m), or behind it (less than 0). */
function ahead(f: FallFoot, x: number, y: number, z: number, lean = f.lean): number {
  const at = Math.min(1, Math.max(0, (y - f.y) / f.drop)) * (lean.length - 1), k = Math.min(lean.length - 2, Math.floor(at));
  return (z - f.z) * f.ax - (x - f.x) * f.az - (lean[k] + (lean[k + 1] - lean[k]) * (at - k));
}

/** Metres the water has fallen where a ball `r` wide at (x, y, z) sits in the sheet, or -1 outside it. */
export function inSheet(f: FallFoot, x: number, y: number, z: number, r: number): number {
  const d = f.y + f.drop - y;
  if (d < 0.2 || y + r < f.y || Math.abs((x - f.x) * f.ax + (z - f.z) * f.az) > f.width / 2) return -1;
  return Math.abs(ahead(f, x, y, z)) <= HALF + r ? d : -1;
}

/** Metres from the middle of the sheet, at that height, to (x, y, z): less than 0 behind it, and Infinity to either side. */
export function fromSheet(f: FallFoot, x: number, y: number, z: number): number {
  return Math.abs((x - f.x) * f.ax + (z - f.z) * f.az) > f.width / 2 ? Infinity : ahead(f, x, y, z);
}

/** Pieces a jet's path is measured in. */
const PIECES = 10;

/**
 * Where the jet `s` meets someone `r` wide at (x, z), whose feet are at `y` and head at `y + tall`: the
 * seconds its water has been in the air, or -1 if it misses.
 */
export function meetsJet(s: Stream, x: number, y: number, z: number, r: number, tall: number): number {
  const wide = r + s.width / 2, far = wide + len(s.vx, s.vz) * s.time;
  if (Math.abs(x - s.x) > far || Math.abs(z - s.z) > far) return -1;
  for (let i = 0; i < PIECES; i++) {
    const t0 = (s.time * i) / PIECES, dt = s.time / PIECES, ex = s.vx * dt, ez = s.vz * dt;
    const px = s.x + s.vx * t0, pz = s.z + s.vz * t0;
    const k = Math.min(1, Math.max(0, ((x - px) * ex + (z - pz) * ez) / (ex * ex + ez * ez || 1)));
    if (len(px + ex * k - x, pz + ez * k - z) > wide) continue;
    const t = t0 + dt * k, at = s.y + s.vy * t - 0.5 * G * t * t;
    if (at > y && at < y + tall) return t;
  }
  return -1;
}

interface Gap {
  who: number;
  x: number;
  y: number;
  z: number;
  r: number;
  /** Seconds since something last held it open. */
  age: number;
}

/**
 * The gaps, as (x, y, z, radius) for the shaders. One stays at the body that makes it, and when the body
 * leaves, it runs down with the water and closes.
 */
export class Gaps {
  private readonly gaps: Gap[] = Array.from({ length: GAPS }, () => ({ who: NaN, x: 0, y: 0, z: 0, r: 0, age: CLOSES }));

  constructor(private readonly out: readonly { set(x: number, y: number, z: number, w: number): unknown }[]) {}

  /** `who`, `r` wide, is in the way of a jet at (x, y, z), or in the sheet of `f`: then the gap is in the water drawn there. */
  hold(who: number, x: number, y: number, z: number, r: number, f?: FallFoot): void {
    let g = this.gaps.find((o) => o.who === who && o.age < CLOSES);
    // Otherwise the gap nearest to closing gives up its place.
    g ??= this.gaps.reduce((a, b) => (b.age > a.age ? b : a));
    Object.assign(g, { who, x, y, z, r, age: 0 });
    if (!f) return;
    const off = ahead(f, x, y, z, f.drawn);
    g.x += off * f.az;
    g.z -= off * f.ax;
    g.r += HALF;
  }

  frame(dt: number): void {
    for (let i = 0; i < GAPS; i++) {
      const g = this.gaps[i];
      if (g.age >= CLOSES) {
        this.out[i].set(0, -1e6, 0, 0);
        continue;
      }
      // Held a moment ago: still there. After that the water above has closed over it.
      if (g.age > 0.05) g.y -= fallSpeed(1 + 9 * g.age, 20) * dt;
      this.out[i].set(g.x, g.y, g.z, g.r * Math.min(1, 1.15 * (1 - g.age / CLOSES)));
      g.age += dt;
    }
  }

  clear(): void {
    for (const g of this.gaps) g.age = CLOSES;
    this.frame(0);
  }
}
