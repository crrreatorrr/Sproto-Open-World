/**
 * The things a player can throw. Each shows the water another side: a stone skips, a rock slams in, a duck
 * bobs downstream, a ball rides a fountain's jet, a paper boat sails, a splash bomb throws up a column.
 * Pure data; `thrown.ts` moves them and `ThrownView.ts` draws them.
 */
export interface Throwable {
  id: string;
  name: string;
  /** Radius (m) for hitting and floating. A little larger than life, to be seen from 25 m. */
  r: number;
  /** Kilograms: how hard it hits, and how easily a jet throws it about. */
  mass: number;
  /** Weight against the same volume of water: under 1 it floats, with that share of it under the surface. */
  density: number;
  /** Air drag (1/m): its falling speed levels off at sqrt(9.81 / drag). */
  air: number;
  /** Drag coefficient in water, for its shape. */
  water: number;
  /** Share of its speed kept in a bounce off the ground, and how fast rolling dies away (1/s). */
  bounce: number;
  grip: number;
  /** Throwing speed at a full charge (m/s), and degrees added above where the camera looks. */
  speed: number;
  loft: number;
  /** Rights itself: a duck, a boat. */
  upright?: true;
  /** Flat enough to skip. */
  skips?: true;
  /** Seconds from its first touch to its burst. */
  fuse?: number;
}

export const THROWABLES: readonly Throwable[] = [
  { id: 'stone', name: 'Skipping Stone', r: 0.1, mass: 0.35, density: 2.6, air: 0.004, water: 1.1, bounce: 0.3, grip: 2.2, speed: 19, loft: 9, skips: true },
  { id: 'duck', name: 'Rubber Duck', r: 0.2, mass: 0.35, density: 0.16, air: 0.025, water: 0.8, bounce: 0.45, grip: 2.4, speed: 15, loft: 20, upright: true },
  { id: 'ball', name: 'Beach Ball', r: 0.3, mass: 0.25, density: 0.04, air: 0.06, water: 0.5, bounce: 0.72, grip: 0.5, speed: 15, loft: 24 },
  { id: 'rock', name: 'Big Rock', r: 0.3, mass: 28, density: 2.5, air: 0.002, water: 0.7, bounce: 0.16, grip: 1.8, speed: 11.5, loft: 26 },
  { id: 'boat', name: 'Paper Boat', r: 0.22, mass: 0.12, density: 0.2, air: 0.11, water: 0.6, bounce: 0.1, grip: 5, speed: 11, loft: 24, upright: true },
  { id: 'bomb', name: 'Splash Bomb', r: 0.18, mass: 2, density: 0.7, air: 0.006, water: 0.6, bounce: 0.35, grip: 1.6, speed: 16, loft: 20, fuse: 0.45 },
];

/** Share of the full speed a tap throws at, and seconds of holding to reach all of it. */
export const TAP_SHARE = 0.45;
export const CHARGE = 0.9;

/** How fast `kind` leaves the hand after `held` seconds. */
export function throwSpeed(kind: Throwable, held: number): number {
  return kind.speed * (TAP_SHARE + (1 - TAP_SHARE) * Math.min(1, Math.max(0, held) / CHARGE));
}

/** Its velocity, thrown the way the camera looks (`dir`, a unit vector) with its loft added. */
export function throwVelocity(kind: Throwable, dir: { x: number; y: number; z: number }, held: number): { x: number; y: number; z: number } {
  const flat = Math.hypot(dir.x, dir.z) || 1e-6;
  const up = Math.min(1.25, Math.atan2(dir.y, flat) + (kind.loft * Math.PI) / 180);
  const v = throwSpeed(kind, held), c = Math.cos(up) * v;
  return { x: (dir.x / flat) * c, y: Math.sin(up) * v, z: (dir.z / flat) * c };
}
