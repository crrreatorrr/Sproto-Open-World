/** Hand-tuned gameplay numbers (plan §2.5). Pure data: the sim reads it, nothing writes it. */

/** Fixed simulation rate. Frame data everywhere is in these ticks. */
export const TICK_HZ = 60;
export const DT = 1 / TICK_HZ;

export const PLAYER_BODY = {
  /** Capsule radius (m). */
  radius: 0.35,
  /** Capsule total height, feet to crown (m). */
  height: 1.8,
} as const;

export const MOVE = {
  /** Full-stick run speed (m/s). Walking is a partial stick. */
  runSpeed: 5.2,
  sprintSpeed: 7.8,
  /** Ground acceleration and braking (m/s²). */
  accel: 38,
  decel: 46,
  /** Fraction of ground acceleration available in the air. */
  airControl: 0.35,
  /** Facing turn rate toward the move direction (rad/s). */
  turnRate: 12,
  /** How fast the body swings round while running freely (rad/s). */
  runTurnRate: 18,
  /** A runner over this speed (m/s) leans into a turn of up to `carveMax` radians, keeping their speed through it at `carveRate` (rad/s). */
  carveFrom: 2,
  carveMax: 2.6,
  carveRate: 14,
  /** Steering further round than that is a reversal: they plant and push off at this rate (m/s²). */
  pivotAccel: 70,
  /** Stick magnitude needed before sprint engages. */
  sprintMinStick: 0.5,
  gravity: 26,
  /** Jump apex height (m). */
  jumpHeight: 1.15,
  /** Ticks a jump press is remembered before landing, and after walking off a ledge. */
  jumpBufferTicks: 6,
  coyoteTicks: 6,
  /** Terminal fall speed (m/s). */
  maxFall: 40,
  /** Below this height the player is returned to the spawn point (m). */
  killY: -40,
} as const;

/** The Jetpack charm (sim/systems/jetpack.ts): hold Jump in the air to thrust up on its fuel. */
export const JETPACK = {
  /** Seconds of thrust on a full tank. */
  fuelSeconds: 3,
  /** Seconds each installed Fuel Cell adds to the tank (content/jetpack.ts). */
  fuelPerCell: 1,
  /** Each installed Fuel Purifier adds this to the thrust, the climb and the flying speed (×1 + n·this). */
  speedPerPurifier: 0.12,
  /** Fuel back per second on the ground (in tanks), after `refillDelayTicks` there. */
  refillPerSecond: 0.6,
  refillDelayTicks: 20,
  /** Upward acceleration while thrusting (m/s², against gravity's 26), up to `maxRise` m/s. */
  thrust: 44,
  maxRise: 7.5,
  /** A thrusting fall is braked this hard (m/s²) before the climb begins. */
  brake: 70,
  /** Fraction of ground acceleration available while thrusting (plain air control is 0.35). */
  airControl: 0.8,
  /** A jump off the ground holds the jet back this many ticks, so a tap is still a plain jump. */
  holdTicks: 8,
  /**
   * Fighting in the air (a swing, a spell, a guard, the trigger or the zoom) after flying this jump:
   * without Jump held the jet hovers, holding the height at this fraction of the thrust's fuel. A
   * climb into the hover slows under gravity; a fall is braked at `brake`. Jump held still climbs.
   */
  hoverBurn: 0.5,
  /** The hover holds this long after the last swing, spell or shot, so a chain of them doesn't sag. */
  hoverGraceTicks: 20,
} as const;

/** Rapier character-controller settings. */
export const KCC = {
  offset: 0.02,
  maxSlopeDeg: 50,
  minSlideDeg: 55,
  autostepHeight: 0.4,
  autostepMinWidth: 0.2,
  snapToGround: 0.35,
} as const;
