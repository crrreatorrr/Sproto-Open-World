/**
 * Easing for the camera. Everything the rig moves on its own goes through one of these, so a move
 * starts gently, stops gently and never changes speed in one frame (feedback WORLD-0005).
 */

/**
 * A value on a critically damped spring. It gathers speed toward its goal and slows into it, and
 * does not overshoot a goal that stands still. The step is exact for any frame length.
 */
export class Eased {
  /** Its speed (units a second). */
  v = 0;

  constructor(public x: number) {}

  /** Move toward `goal`. `response` is in 1/s: the value is 95% of the way after about 4.7 / response seconds. */
  to(goal: number, response: number, dt: number): number {
    const d = this.x - goal;
    const k = (this.v + response * d) * dt;
    const e = Math.exp(-response * dt);
    this.v = (this.v - response * k) * e;
    this.x = goal + (d + k) * e;
    return this.x;
  }

  /** The same for an angle (radians), turning the short way round. */
  toAngle(goal: number, response: number, dt: number): number {
    let d = (this.x - goal) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return this.to(this.x - d, response, dt);
  }

  /** Put it at `x`, at rest. */
  set(x: number): void {
    this.x = x;
    this.v = 0;
  }
}

/** 0 at or below 0, 1 at or above 1, and level at both ends. */
export function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** An `Eased` that `trail` drives: it remembers last frame's goal, so it knows how fast the goal moves. */
export class Trailing extends Eased {
  /** The goal on the last frame (null: none since it was put somewhere). */
  last: number | null = null;

  override set(x: number): void {
    super.set(x);
    this.last = null;
  }
}

/** `trail` steps in slices no longer than this (1/s), so its lag-dependent pull stays smooth on long frames. */
const TRAIL_HZ = 240;

/**
 * Trail `goal` lazily, as a first-order follow at `sharpness` (1/s) would while it is close, but
 * never more than `maxLag` behind: the further behind, the harder the spring pulls (six times as
 * hard at the limit), so the limit is approached smoothly instead of hit. Being a spring, it keeps
 * its speed when the goal steps (a kerb) or stops dead (a landing).
 *
 * A `Trailing` also takes the goal's own movement over the frame into account, so a goal moving at
 * a steady speed (a Jetpack climb, a long fall) is trailed by the same gap whatever the frame
 * lengths: a plain spring trails it further on a long frame than a short one, and uneven frames
 * then shake the picture. A long frame is stepped in slices: in one big step the pull, which
 * depends on the lag, overshoots near the limit and the gap flips between two values every frame.
 */
export function trail(e: Eased, goal: number, sharpness: number, maxLag: number, dt: number): number {
  const moving = e instanceof Trailing && e.last !== null && dt > 0;
  const u = moving ? (goal - e.last!) / dt : 0;
  if (e instanceof Trailing) e.last = goal;
  const n = Math.max(1, Math.ceil(dt * TRAIL_HZ - 1e-9));
  const h = dt / n;
  const from = goal - u * dt;
  for (let i = 1; i <= n; i++) trailStep(e, i === n ? goal : from + u * h * i, u, sharpness, maxLag, h);
  return e.x;
}

/** One slice of `trail`: the goal is at `goal` at its end, having moved at `u` through it. */
function trailStep(e: Eased, goal: number, u: number, sharpness: number, maxLag: number, h: number): void {
  // How far behind it is, from where the goal was at the start of the slice.
  const a = Math.min(1, Math.abs(goal - u * h - e.x) / maxLag);
  const response = 2 * sharpness * (1 + 5 * a * a);
  if (u === 0) e.to(goal, response, h);
  else {
    // Seen from a frame that moves with the goal, a goal at speed u stands still and the spring
    // settles 2u/response behind it: step the plain spring there, so the step stays exact.
    const behind = (2 * u) / response;
    e.x -= goal - u * h - behind;
    e.v -= u;
    e.to(0, response, h);
    e.x += goal - behind;
    e.v += u;
  }
  if (Math.abs(goal - e.x) > maxLag) {
    e.x = goal - Math.sign(goal - e.x) * maxLag;
    // Held at the limit it moves with the goal: no speed is left over to overshoot with.
    e.v = u;
  }
}
