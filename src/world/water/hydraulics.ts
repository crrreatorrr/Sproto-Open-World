/**
 * The equations behind the world's water, as plain functions: open-channel flow for the rivers, free
 * fall with drag for the waterfalls, and jets for the fountains. Pure: no three.js, DOM, clock or
 * randomness (tests/water/hydraulics.test.ts checks each against its closed-form answer).
 */

export const G = 9.81;

/** One point down a river: metres along it, and the height of its surface there. */
export interface ChannelRow {
  s: number;
  y: number;
}

/** A river's steady flow, one value per row. */
export interface ChannelFlow {
  /** Discharge per metre of width (m²/s): the same everywhere, since no water is lost on the way. */
  readonly q: number;
  /** Manning's roughness that makes the river's average speed its authored one. */
  readonly n: number;
  /** Mid-channel speed (m/s), depth (m) and Froude number. */
  readonly v: Float32Array;
  readonly h: Float32Array;
  readonly fr: Float32Array;
}

/** The surface slope is measured over this many metres each way: the bake rounds heights to 1 cm. */
const SLOPE_SPAN = 7;
/** A flat reach pools up to this many times its authored depth, and no deeper: the carved bed ends there. */
const POOL_DEPTH = 1.7;
const ROUGHNESS: readonly [number, number] = [0.002, 1.5];

/** Downhill slope of the surface at each row (0 where it is level or climbs). */
export function surfaceSlopes(rows: readonly ChannelRow[], span = SLOPE_SPAN): Float32Array {
  const out = new Float32Array(rows.length);
  let a = 0, b = 0;
  for (let i = 0; i < rows.length; i++) {
    while (a < i && rows[i].s - rows[a].s > span) a++;
    while (b < rows.length - 1 && rows[b].s - rows[i].s < span) b++;
    const run = rows[b].s - rows[a].s;
    out[i] = run > 1e-6 ? Math.max(0, (rows[a].y - rows[b].y) / run) : 0;
  }
  return out;
}

/**
 * March the steady momentum equation down the river. With E = v² and h = q / v,
 *   v dv/ds = g S − g n² v² / h^(4/3)   becomes   dE/ds = 2 g S − a E^(5/3),  a = 2 g n² / q^(4/3).
 * Backward Euler: the friction term is stiff where the water is thin. Its equation for the next E is
 * monotonic and convex, so Newton from above always converges.
 */
function march(rows: readonly ChannelRow[], slope: Float32Array, q: number, n: number, floor: number, v: Float32Array): number {
  const a = (2 * G * n * n) / Math.pow(q, 4 / 3);
  const floorE = floor * floor;
  // It enters already settled: gravity and friction in balance.
  let E = Math.max(floorE, Math.pow((2 * G * slope[0]) / a, 0.6));
  let sum = 0;
  v[0] = Math.sqrt(E);
  for (let i = 1; i < rows.length; i++) {
    const ds = rows[i].s - rows[i - 1].s;
    const rhs = E + G * (slope[i] + slope[i - 1]) * ds;
    let x = rhs;
    for (let k = 0; k < 24; k++) {
      const root = Math.cbrt(x), p = root * root;
      const dx = (x + ds * a * p * x - rhs) / (1 + (5 / 3) * ds * a * p);
      x -= dx;
      if (Math.abs(dx) < 1e-6 * (1 + x)) break;
    }
    E = Math.max(floorE, x);
    v[i] = Math.sqrt(E);
    sum += 0.5 * (v[i] + v[i - 1]) * ds;
  }
  return sum / Math.max(1e-6, rows[rows.length - 1].s - rows[0].s);
}

/**
 * How fast and deep a river runs along its length, from nothing but the shape of its surface: fast
 * and thin where it drops, slow and deep where it is level. `flow` is its average speed and `depth`
 * its typical depth; together they fix the discharge, and the bed's roughness follows from them.
 */
export function solveChannel(rows: readonly ChannelRow[], flow: number, depth: number): ChannelFlow {
  const q = Math.max(0.01, flow * depth);
  const v = new Float32Array(rows.length);
  const slope = surfaceSlopes(rows);
  const floor = q / (depth * POOL_DEPTH);
  // Rougher is slower, all along: the average falls steadily as n grows.
  let [lo, hi] = ROUGHNESS;
  for (let k = 0; k < 18; k++) {
    const mid = Math.sqrt(lo * hi);
    if (march(rows, slope, q, mid, floor, v) > flow) lo = mid;
    else hi = mid;
  }
  const n = Math.sqrt(lo * hi);
  march(rows, slope, q, n, floor, v);
  const h = new Float32Array(rows.length), fr = new Float32Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    h[i] = q / v[i];
    fr[i] = froude(v[i], h[i]);
  }
  return { q, n, v, h, fr };
}

/** Speed over the speed of a long wave: above 1 no wave can travel upstream, and the water breaks. */
export function froude(v: number, h: number): number {
  return v / Math.sqrt(G * Math.max(h, 1e-3));
}

/**
 * Speed at `a` of the way from mid-channel (0) to the bank (1), as a share of mid-channel's. The bake
 * carves the bed as depth × (1 − a² / 2) and then up the bank, and by Manning speed goes as depth^(2/3).
 */
export function acrossSpeed(a: number): number {
  const x = Math.min(1, Math.abs(a));
  const bed = x < 0.75 ? 1 - 0.5 * (x / 0.75) ** 2 : 0.5 * (1 - (x - 0.75) / 0.25);
  return Math.pow(Math.max(0, bed), 2 / 3);
}

/** Wavelength of the standing wave that a current of this speed holds in place (deep-water waves). */
export function standingWavelength(v: number): number {
  return (2 * Math.PI * v * v) / G;
}

/** Math.hypot makes garbage, and this runs for every thing at every step. */
export const len = (x: number, y: number, z = 0): number => Math.sqrt(x * x + y * y + z * z);

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Froude numbers where a river starts to show white, and where it is all white. These are averages over
 * the whole channel, and rapids break locally well before the average gets to 1.
 */
export const WHITE: readonly [number, number] = [0.52, 1.02];

/** How white the water is, 0 to 1, from its Froude number. */
export function whiteness(fr: number): number {
  return smooth(WHITE[0], WHITE[1], fr);
}

// ------------------------------------------------------------------ falling water

/** Distance fallen from rest after `t` seconds, with drag that levels off at `vt` m/s. */
export function fallDistance(t: number, vt: number): number {
  const x = (G * t) / vt;
  // ln cosh x, without overflow.
  return ((vt * vt) / G) * (x + Math.log1p(Math.exp(-2 * x)) - Math.LN2);
}

/** Seconds to fall `d` metres from rest: the inverse of `fallDistance`. */
export function fallTime(d: number, vt: number): number {
  const e = Math.max(0, (G * d) / (vt * vt));
  // acosh(exp(e)) = e + ln(1 + sqrt(1 − exp(−2e)))
  return (vt / G) * (e + Math.log1p(Math.sqrt(-Math.expm1(-2 * e))));
}

/** Speed after falling `d` metres from rest. */
export function fallSpeed(d: number, vt: number): number {
  return vt * Math.sqrt(-Math.expm1((-2 * G * Math.max(0, d)) / (vt * vt)));
}

// ------------------------------------------------------------------ drops in the air

/**
 * A drop's height above its start after `t` seconds, thrown up at `vy` with linear drag `k` (1/s).
 * The spray's vertex shader uses the same formula (Spray.ts).
 */
export function dropRise(vy: number, k: number, t: number): number {
  const f = dragTime(k, t);
  return vy * f - G * dragFall(k, t);
}

/** (1 − e^(−kt)) / k: the time a drop would need without drag to go as far sideways. */
export function dragTime(k: number, t: number): number {
  const x = k * t;
  return x < 1e-3 ? t * (1 - x / 2) : -Math.expm1(-x) / k;
}

/** (t − dragTime) / k: t² / 2 without drag. */
export function dragFall(k: number, t: number): number {
  const x = k * t;
  return x < 0.02 ? t * t * (0.5 - x / 6 + (x * x) / 24) : (t - dragTime(k, t)) / k;
}

/** Seconds until a drop thrown up at `vy` comes down to `drop` metres below its start (0 if it never leaves). */
export function flightTime(vy: number, k: number, drop: number): number {
  // Without drag it lands at `free`; with a lot, it sinks at g / k.
  const free = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * drop))) / G;
  let lo = Math.max(0, vy / (G + k * Math.max(0, vy))) * 0.5, hi = free * (2 + k * free) + (k * drop) / G;
  for (let i = 0; i < 40; i++) {
    const mid = 0.5 * (lo + hi);
    if (dropRise(vy, k, mid) > -drop) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** Speed a jet needs to reach `height` metres (no drag: v² = 2 g h). */
export function jetSpeed(height: number): number {
  return Math.sqrt(2 * G * Math.max(0, height));
}
