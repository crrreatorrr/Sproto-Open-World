import { SLOPE_RANGE } from './features';
import { G } from './hydraulics';

/**
 * The moving water near the player: shallow-water waves on a grid that follows them, carried by the
 * river's own current. Pure (no three.js, DOM, clock or randomness): tests/water/ripples.test.ts.
 *
 * The height η and the flow's potential φ sit in the cells, depths and currents on the faces between:
 *   η, φ carried by the current U          rings drift downstream, wakes trail behind bodies
 *   φ ← φ − g η,   η ← η − div(H grad φ)   waves, reflected by banks (no flow through a dry face)
 *   foam carried by U, spreading and fading
 *
 * The current goes first and the waves second, each on finished numbers. Done together in one sum
 * they feed each other: a splash in a 3 m/s river grew to the height limit and never died.
 *
 * H is not the water's depth but the depth that gives waves of the size a body makes their true
 * speed (`waveDepth`): plain depth would send a 1 m ripple out three times too fast.
 *
 * Every term of η is a difference of face fluxes, so no step ever makes or loses water.
 */

/** Metres per cell, and the fixed step. */
export const CELL = 0.25;
export const STEP = 1 / 60;
/** Wavelength (m) whose speed the grid gets right: a wading body's ripples. */
const WAVE = 1.5;
const K0 = (2 * Math.PI) / WAVE;
/** Motion lost to viscosity and turbulence (1/s). */
const DAMPING = 0.28;
/** The current is slow next to the grid: it moves things every other step, by two steps' worth. Cells per m/s. */
const CARRY = (2 * STEP) / CELL;
/** Cells along the rim that soak waves up, so none come back off the edge of the grid. */
const RIM = 10;
const RIM_DAMPING = 9;
/** Foam lost a second. */
const FOAM_DECAY = 0.42;
/** A guard: nothing in play should make a wave this high (m). */
const MAX_WAVE = 0.3;
/** How much of a body's draft shows as a wave: a runner's bow wave is about 6 cm. */
const PILES_UP = 0.3;
/** Foam a second that a running body whips up. */
const TRAIL = 3.2;
/** Below this height (m) nothing can be seen, and the field goes to sleep. */
const STILL = 0.001;
const STILL_FOAM = 0.012;
/** A height of ±HEIGHT_RANGE fills a byte of the texture. */
export const HEIGHT_RANGE = 0.32;

/** The depth whose long-wave speed √(gH) is the true speed of `WAVE`-long waves over `depth`: tanh(kh) / k. */
export function waveDepth(depth: number): number {
  return Math.tanh(K0 * Math.max(0, depth)) / K0;
}

/** What the field asks about a point: depth (0 or less: dry ground) and the current there (m/s). */
export interface WaterSample {
  depth: number;
  u: number;
  w: number;
}
/** Fills `out` for the point (x, z); false for dry ground. */
export type SampleWater = (x: number, z: number, out: WaterSample) => boolean;

export class RippleField {
  /** World position of cell (0, 0)'s corner. */
  x0 = 0;
  z0 = 0;
  /** Wet cells in the grid. With none, nothing runs. */
  wet = 0;
  /** True while something moves. */
  awake = false;
  /** Highest wave and thickest foam after the last step. */
  peak = 0;
  peakFoam = 0;
  /** Surface height above still water (m), and foam (0 to 1), by cell. */
  readonly eta: Float32Array;
  foam: Float32Array;
  private nextFoam: Float32Array;
  /** The flow's potential: its slope is the water's velocity. */
  private readonly phi: Float32Array;
  /** Cells: wave depth (0 where dry) and current (m/s). */
  private readonly depth: Float32Array;
  private readonly cu: Float32Array;
  private readonly cw: Float32Array;
  /** Faces (each cell's left and near sides), ready to use: depth x dt / dx², and the cells the current crosses in two steps. */
  private readonly hu: Float32Array;
  private readonly hw: Float32Array;
  private readonly uu: Float32Array;
  private readonly ww: Float32Array;
  /** What has crossed into the next row, and that row's old numbers, while the current carries things across rows. */
  private readonly crossed: Float64Array;
  private readonly before: Float64Array;
  /** How thick a fall's foam is across the grid. */
  private readonly across: Float64Array;
  /** Whether any water here has a current: a still pool needs none of that arithmetic. */
  private flows = false;
  private odd = false;
  /** What is left of a wave after one step, by cell: less along the rim. */
  private readonly keep: Float32Array;
  /** First and last wet cell in each row (first > last: none). */
  private readonly from: Int32Array;
  private readonly to: Int32Array;
  private readonly sample: WaterSample = { depth: 0, u: 0, w: 0 };
  private placed = false;
  private seed = 0x2f6e2b1;

  constructor(readonly n: number) {
    const a = () => new Float32Array(n * n);
    [this.eta, this.phi, this.foam, this.nextFoam, this.depth, this.cu, this.cw] = [a(), a(), a(), a(), a(), a(), a()];
    [this.hu, this.hw, this.uu, this.ww, this.keep] = [a(), a(), a(), a(), a()];
    this.crossed = new Float64Array(n * 2);
    this.before = new Float64Array(n * 2);
    this.across = new Float64Array(n);
    this.from = new Int32Array(n);
    this.to = new Int32Array(n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const edge = Math.min(i, j, n - 1 - i, n - 1 - j);
      const r = Math.max(0, 1 - edge / RIM);
      this.keep[j * n + i] = Math.exp(-(DAMPING + RIM_DAMPING * r * r) * STEP);
    }
  }

  /** Metres along a side. */
  get size(): number {
    return this.n * CELL;
  }

  /** Is (x, z) inside, clear of the soaking rim? */
  covers(x: number, z: number): boolean {
    const m = RIM * CELL * 0.5;
    return x > this.x0 + m && z > this.z0 + m && x < this.x0 + this.size - m && z < this.z0 + this.size - m;
  }

  /**
   * Keep the grid round (x, z). It moves in whole cells, with its waves staying where they are in the
   * world, and only once the point is well off centre: a move has to look up the new ground.
   */
  follow(x: number, z: number, water: SampleWater): boolean {
    const n = this.n, slack = this.size / 8;
    const dx = x - (this.x0 + this.size / 2), dz = z - (this.z0 + this.size / 2);
    if (this.placed && Math.abs(dx) < slack && Math.abs(dz) < slack) return false;
    const x0 = Math.round((x - this.size / 2) / CELL) * CELL, z0 = Math.round((z - this.size / 2) / CELL) * CELL;
    const si = Math.round((x0 - this.x0) / CELL), sj = Math.round((z0 - this.z0) / CELL);
    const far = !this.placed || Math.abs(si) >= n || Math.abs(sj) >= n;
    this.x0 = x0;
    this.z0 = z0;
    this.placed = true;
    for (const f of [this.eta, this.foam, this.phi, this.depth, this.cu, this.cw]) {
      if (far) f.fill(0);
      else shift(f, n, si, sj);
    }
    // Look up the water of the cells that are new.
    const li = far || si === 0 ? (far ? 0 : n) : si > 0 ? n - si : 0, hi = far ? n : si > 0 ? n : si < 0 ? -si : n;
    for (let j = 0; j < n; j++) {
      const newRow = far || (sj > 0 ? j >= n - sj : j < -sj);
      for (let i = newRow ? 0 : li; i < (newRow ? n : hi); i++) this.look(i, j, water);
    }
    // The edge cells are never stepped: a wave moved into one would stay for good, and keep pushing at the rest.
    for (const f of [this.eta, this.phi, this.foam]) for (let i = 0; i < n; i++) f[i] = f[(n - 1) * n + i] = f[i * n] = f[i * n + n - 1] = 0;
    this.faces();
    return true;
  }

  /** Look every cell's water up again (its ground has just loaded). The waves stay. */
  refresh(water: SampleWater): void {
    if (!this.placed) return;
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) this.look(i, j, water);
    this.faces();
  }

  private look(i: number, j: number, water: SampleWater): void {
    const k = j * this.n + i, s = this.sample;
    if (water(this.x0 + (i + 0.5) * CELL, this.z0 + (j + 0.5) * CELL, s) && s.depth > 0.02) {
      this.depth[k] = waveDepth(s.depth);
      this.cu[k] = s.u;
      this.cw[k] = s.w;
    } else this.depth[k] = this.cu[k] = this.cw[k] = this.eta[k] = this.phi[k] = this.foam[k] = 0;
  }

  /** Depth and current on every face, nothing at all through one with dry ground on either side. */
  private faces(): void {
    const { n, depth, cu, cw, hu, hw, uu, ww, from, to } = this;
    const wave = STEP / (CELL * CELL);
    this.wet = 0;
    this.flows = false;
    // A cell that has just turned dry keeps nothing in the spare buffer either.
    this.nextFoam.fill(0);
    for (let j = 0; j < n; j++) {
      from[j] = n;
      to[j] = -1;
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const wet = depth[k] > 0;
        if (wet) {
          this.wet++;
          if (from[j] === n) from[j] = i;
          to[j] = i;
        }
        const left = wet && i > 0 && depth[k - 1] > 0, near = wet && j > 0 && depth[k - n] > 0;
        hu[k] = left ? 0.5 * wave * (depth[k] + depth[k - 1]) : 0;
        uu[k] = left ? 0.5 * CARRY * (cu[k] + cu[k - 1]) : 0;
        hw[k] = near ? 0.5 * wave * (depth[k] + depth[k - n]) : 0;
        ww[k] = near ? 0.5 * CARRY * (cw[k] + cw[k - n]) : 0;
        if (uu[k] !== 0 || ww[k] !== 0) this.flows = true;
      }
      // The grid's own edge cells are never stepped.
      from[j] = Math.max(1, from[j]);
      to[j] = Math.min(n - 2, to[j]);
    }
  }

  /** One fixed step. Free when nothing moves. */
  step(): void {
    if (!this.awake || this.wet === 0) return;
    this.odd = !this.odd;
    if (this.odd) {
      if (this.flows) {
        this.carryX();
        this.carryZ();
      }
      if (this.peakFoam > 0) this.drift();
    }
    const { n, eta, phi, depth, hu, hw, keep, from, to } = this;
    const push = G * STEP;
    for (let j = 1; j < n - 1; j++) {
      for (let k = j * n + from[j], last = j * n + to[j]; k <= last; k++) phi[k] = (phi[k] - push * eta[k]) * keep[k];
    }
    let peak = 0;
    for (let j = 1; j < n - 1; j++) {
      for (let k = j * n + from[j], last = j * n + to[j]; k <= last; k++) {
        if (depth[k] === 0) continue;
        const p = phi[k];
        const h = (eta[k] - hu[k + 1] * (phi[k + 1] - p) + hu[k] * (p - phi[k - 1]) - hw[k + n] * (phi[k + n] - p) + hw[k] * (p - phi[k - n])) * keep[k];
        // Not with two ifs: written so, V8 made a new number for every cell, 200 KiB a frame.
        eta[k] = Math.max(-MAX_WAVE, Math.min(MAX_WAVE, h));
        const a = Math.min(MAX_WAVE, h < 0 ? -h : h);
        if (a > peak) peak = a;
      }
    }
    this.peak = peak;
    if (peak < STILL && this.peakFoam < STILL_FOAM) this.rest();
  }

  /**
   * The current carries the waves along each row. What crosses a face is worked out to fourth order: a
   * plain upwind sum would rub out a 1 m ripple in half a second. φ is a value and not an amount, so where
   * the current speeds up it is not thinned out (the `+ p * (cr - cl)`).
   */
  private carryX(): void {
    const { n, eta, phi, depth, uu, from, to } = this;
    for (let j = 1; j < n - 1; j++) {
      // `m` is the old value one cell back, `l` what came in through the left face.
      let em = 0, pm = 0, el = 0, pl = 0, cl = 0;
      for (let k = j * n + from[j], last = j * n + to[j]; k <= last; k++) {
        const e = eta[k], p = phi[k];
        if (depth[k] === 0) {
          el = pl = cl = 0;
          continue;
        }
        const c = uu[k + 1];
        let er = 0, pr = 0;
        if (c !== 0) {
          const back = depth[k - 1] > 0, on = k + 2 < (j + 1) * n && depth[k + 2] > 0;
          const eb = eta[k + 1], pb = phi[k + 1];
          er = crossing(c, back ? em : e, e, eb, on ? eta[k + 2] : eb);
          pr = crossing(c, back ? pm : p, p, pb, on ? phi[k + 2] : pb);
        }
        eta[k] = e - er + el;
        phi[k] = p - pr + pl + p * (c - cl);
        em = e;
        pm = p;
        el = er;
        pl = pr;
        cl = c;
      }
    }
  }

  /** The same across rows, still working along them (that is how the numbers lie in memory). */
  private carryZ(): void {
    const { n, eta, phi, depth, ww, from, to, crossed, before } = this;
    crossed.fill(0);
    before.fill(0);
    for (let j = 1; j < n - 1; j++) {
      const at = j * n;
      // Left over from a row whose water ended here: nothing crosses a dry face.
      for (let i = 0; i < from[j]; i++) crossed[i] = crossed[n + i] = 0;
      for (let i = to[j] + 1; i < n; i++) crossed[i] = crossed[n + i] = 0;
      for (let i = from[j], end = to[j]; i <= end; i++) {
        const k = at + i;
        if (depth[k] === 0) {
          crossed[i] = crossed[n + i] = 0;
          continue;
        }
        const e = eta[k], p = phi[k], c = ww[k + n];
        let er = 0, pr = 0;
        if (c !== 0) {
          const back = depth[k - n] > 0, on = j + 2 < n && depth[k + 2 * n] > 0;
          const eb = eta[k + n], pb = phi[k + n];
          er = crossing(c, back ? before[i] : e, e, eb, on ? eta[k + 2 * n] : eb);
          pr = crossing(c, back ? before[n + i] : p, p, pb, on ? phi[k + 2 * n] : pb);
        }
        eta[k] = e - er + crossed[i];
        phi[k] = p - pr + crossed[n + i] + p * (c - ww[k]);
        before[i] = e;
        before[n + i] = p;
        crossed[i] = er;
        crossed[n + i] = pr;
      }
    }
  }

  /** Two steps' worth of foam: carried by the current and fading. Upwind, since spreading is what foam does, and it can't go negative. */
  private drift(): void {
    const { n, foam, nextFoam, uu, ww, depth, from, to, flows } = this;
    const keep = Math.exp(-FOAM_DECAY * 2 * STEP);
    let peak = 0;
    for (let j = 1; j < n - 1; j++) {
      for (let k = j * n + from[j], last = j * n + to[j]; k <= last; k++) {
        if (depth[k] === 0) continue;
        const f = foam[k];
        let g = f;
        if (flows) {
          const uR = uu[k + 1], uL = uu[k], wR = ww[k + n], wL = ww[k];
          g -= (uR > 0 ? f : foam[k + 1]) * uR - (uL > 0 ? foam[k - 1] : f) * uL + (wR > 0 ? f : foam[k + n]) * wR - (wL > 0 ? foam[k - n] : f) * wL;
        }
        g = g < 0 ? 0 : g * keep;
        nextFoam[k] = g;
        if (g > peak) peak = g;
      }
    }
    [this.foam, this.nextFoam] = [nextFoam, foam];
    this.peakFoam = peak;
  }

  /** Still water: everything to zero, and asleep until something touches it. */
  rest(): void {
    for (const f of [this.eta, this.phi, this.foam, this.nextFoam]) f.fill(0);
    this.awake = false;
    this.peak = this.peakFoam = 0;
  }

  /**
   * A body of radius `r` reaching `draft` metres down moves through the water at (vx, vz) for `dt`
   * seconds. The water it takes the place of has to go somewhere: the surface rises ahead of it and
   * sinks behind, by the change of its own shape. Against the current, a body standing still counts
   * as moving upstream, so it trails a wake. Most of the water slips round the body instead of piling
   * up, so only a part of its draft counts. A fast one leaves a trail of foam.
   */
  move(x: number, z: number, r: number, draft: number, vx: number, vz: number, dt: number): void {
    const k = this.cellAt(x, z);
    if (k < 0) return;
    const du = vx - this.cu[k], dw = vz - this.cw[k];
    if (du * du + dw * dw < 0.01) return;
    const scale = (2 * PILES_UP * waveDepth(draft) * dt) / (r * r);
    const foam = Math.min(TRAIL, Math.max(0, Math.sqrt(du * du + dw * dw) - 1.2) * TRAIL * 0.4) * dt;
    this.brush(x, z, r, scale * du, scale * dw, 0, foam);
  }

  /** Something drops in at (x, z): a hollow of `depth` metres with a rim that holds the water it threw out. */
  press(x: number, z: number, r: number, depth: number, foam = 0): void {
    if (this.cellAt(x, z) < 0) return;
    this.brush(x, z, r, 0, 0, depth, foam);
  }

  /** Falling water beats on the surface over radius `r`: small random blows, `height` metres in size, and foam. */
  churn(x: number, z: number, r: number, height: number, foam: number, blows = 2): void {
    for (let i = 0; i < blows; i++) {
      const a = this.random() * Math.PI * 2, d = Math.sqrt(this.random()) * r;
      this.press(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.35 + 0.35 * this.random(), height * (this.random() * 2 - 0.6), 0);
    }
    if (foam > 0 && this.cellAt(x, z) >= 0) this.froth(x, z, r, foam);
  }

  /** Foam alone, thickest in the middle. A fall adds some every step, so it is worked out by row and by column, not by cell. */
  private froth(x: number, z: number, r: number, foam: number): void {
    const { n, depth, across, foam: f } = this, reach = r * 2.4;
    const i0 = first(x - reach - this.x0), i1 = last(x + reach - this.x0, n), j0 = first(z - reach - this.z0), j1 = last(z + reach - this.z0, n);
    for (let i = i0; i <= i1; i++) across[i] = Math.exp(-(((this.x0 + (i + 0.5) * CELL - x) / r) ** 2));
    for (let j = j0; j <= j1; j++) {
      const down = foam * Math.exp(-(((this.z0 + (j + 0.5) * CELL - z) / r) ** 2));
      for (let i = i0; i <= i1; i++) {
        const k = j * n + i;
        if (depth[k] === 0) continue;
        const g = Math.min(1, f[k] + down * across[i]);
        f[k] = g;
        if (g > this.peakFoam) this.peakFoam = g;
      }
    }
    this.awake = true;
  }

  private cellAt(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL);
    if (i < 2 || j < 2 || i > this.n - 3 || j > this.n - 3) return -1;
    return this.depth[j * this.n + i] > 0 ? j * this.n + i : -1;
  }

  /**
   * Tilt the wet cells round (x, z) by (`tx`, `tz`), press a hollow of `depth` metres into them, and add foam.
   * What that adds to them is made exactly zero in all.
   */
  private brush(x: number, z: number, r: number, tx: number, tz: number, depth: number, foam: number): void {
    const { n, eta, depth: wet } = this;
    const reach = r * 2.4;
    const i0 = first(x - reach - this.x0), i1 = last(x + reach - this.x0, n), j0 = first(z - reach - this.z0), j1 = last(z + reach - this.z0, n);
    let sum = 0, weight = 0;
    for (let pass = 0; pass < 2; pass++) {
      const even = weight > 0 ? sum / weight : 0;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i;
        if (wet[k] === 0) continue;
        const dx = this.x0 + (i + 0.5) * CELL - x, dz = this.z0 + (j + 0.5) * CELL - z;
        const out = (dx * dx + dz * dz) / (r * r), bell = Math.exp(-out);
        const d = (tx * dx + tz * dz - depth * (1 - out)) * bell;
        if (pass === 0) {
          sum += d;
          weight += bell;
        } else {
          eta[k] += d - even * bell;
          if (foam > 0) {
            const f = Math.min(1, this.foam[k] + foam * bell);
            this.foam[k] = f;
            if (f > this.peakFoam) this.peakFoam = f;
          }
        }
      }
    }
    if (weight > 0) this.awake = true;
  }

  /** A small seeded generator: the same blows every run. */
  private random(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Surface height above still water at (x, z), 0 outside the grid. */
  heightAt(x: number, z: number): number {
    const k = this.cellAt(x, z);
    return k < 0 ? 0 : this.eta[k];
  }

  /** The same between the cells' middles, without steps: what floats rides on this. */
  smoothAt(x: number, z: number): number {
    const { n, eta } = this, u = (x - this.x0) / CELL - 0.5, v = (z - this.z0) / CELL - 0.5, i = Math.floor(u), j = Math.floor(v);
    if (i < 1 || j < 1 || i > n - 3 || j > n - 3) return 0;
    const k = j * n + i, a = u - i, b = v - j;
    return (eta[k] * (1 - a) + eta[k + 1] * a) * (1 - b) + (eta[k + n] * (1 - a) + eta[k + n + 1] * a) * b;
  }

  /**
   * The field as RGBA bytes: the surface's slope along x and z, the foam, and the height. The slope is
   * worked out here once a cell, not once a pixel.
   */
  write(out: Uint8Array): void {
    const { n, eta, foam, depth } = this;
    const s = 127 / SLOPE_RANGE / (2 * CELL), h = 127 / HEIGHT_RANGE;
    for (let j = 0; j < n; j++) {
      for (let i = 0, k = j * n, o = k * 4; i < n; i++, k++, o += 4) {
        if (depth[k] === 0 || i === 0 || j === 0 || i === n - 1 || j === n - 1) {
          out[o] = out[o + 1] = out[o + 3] = 128;
          out[o + 2] = 0;
          continue;
        }
        const e = eta[k];
        // Rounded (the half): cut off, the last faint ripples would all lean one way.
        // A dry neighbour stands at this cell's height: no false edge along the bank.
        const x = (depth[k + 1] > 0 ? eta[k + 1] : e) - (depth[k - 1] > 0 ? eta[k - 1] : e);
        const z = (depth[k + n] > 0 ? eta[k + n] : e) - (depth[k - n] > 0 ? eta[k - n] : e);
        out[o] = clampByte(128.5 + x * s);
        out[o + 1] = clampByte(128.5 + z * s);
        out[o + 2] = foam[k] >= 1 ? 255 : foam[k] * 255;
        out[o + 3] = clampByte(128.5 + e * h);
      }
    }
  }
}

/**
 * What crosses a face at `c` cells a step, between `a` and `b`, with `m` and `q` the cells beyond. Fourth
 * order, with a touch of smoothing for ripples too short for the grid; steady for |c| up to 0.6.
 */
function crossing(c: number, m: number, a: number, b: number, q: number): number {
  const s = c > 0 ? 0.02 : -0.02;
  return c * (0.5 * (a + b) - 0.6 * c * (b - a) - (q - b - a + m) / 12 + s * (q - 3 * b + 3 * a - m));
}

/** The first and last cell of a brush that starts or ends `m` metres into the grid, clear of its edge. */
const first = (m: number): number => Math.max(1, Math.floor(m / CELL));
const last = (m: number, n: number): number => Math.min(n - 2, Math.floor(m / CELL));

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/** Move a square field by whole cells: what was at (i + si, j + sj) comes to (i, j), and the rest is 0. */
function shift(f: Float32Array, n: number, si: number, sj: number): void {
  const down = sj >= 0;
  for (let q = 0; q < n; q++) {
    const j = down ? q : n - 1 - q, src = j + sj, at = j * n;
    if (src < 0 || src >= n) {
      f.fill(0, at, at + n);
      continue;
    }
    const a = Math.max(0, si), b = Math.min(n, n + si);
    f.copyWithin(at + a - si, src * n + a, src * n + b);
    if (si > 0) f.fill(0, at + n - si, at + n);
    else if (si < 0) f.fill(0, at, at - si);
  }
}
