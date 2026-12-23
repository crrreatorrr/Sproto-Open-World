import * as THREE from 'three';
import { GAMEPAD, MOUSE } from '../input/bindings';
import { MOUNT } from '../content/mounts';
import { MOVE } from '../content/tuning';
import type { AimRay } from '../sim/commands';
import type { ReadonlySimView } from '../sim/view';
import { Eased, smoothstep, trail, Trailing } from './ease';

/** Tuning, from sproto-duel's camera (pulled back a little for melee: you need to see around you). */
export const CAM = {
  fov: 62,
  sprintFovBoost: 6,
  distance: 4.6,
  /** The pivot rides just above the head, so the character stands centred, a little below the middle of the screen. */
  height: 1.95,
  shoulder: 0,
  /** The orbit camera steps aside this far while something is thrown by hand: the body would hide where it lands. */
  asideShoulder: 0.9,
  followSharpness: 16,
  minPitch: -0.75,
  maxPitch: 0.65,
  collisionRadius: 0.25,
  maxShakeOffset: 0.3,
  maxShakeRoll: 0.035,
  shakeDecay: 1.7,
  /** The kick of a landed blow: a stiff spring that throws the camera along it and brings it back. */
  kickStiffness: 150,
  kickDamping: 17,
  /** Launch speed per metre of kick asked for, so the spring peaks about there. */
  kickImpulse: 24,
  maxKick: 0.22,
  /** How fast the punch-in of the field of view lets go. */
  fovKickSharpness: 9,
  /**
   * Pulled in close by a wall (CAM-02): from a boom of `closeFrom` m (or the mode's own, if shorter)
   * down to `closeFull` m, the pivot comes down toward the chest, to `closePivot` m above the feet,
   * the rise over the player lets go, and the camera moves out over the right shoulder by
   * `closeShoulder` m, so the centre ray passes beside the player instead of over them. Eased at
   * `closeResponse` (spring, 1/s).
   */
  closeFrom: 2.2,
  closeFull: 0.5,
  closePivot: 1.45,
  closeShoulder: 0.45,
  closeResponse: 12,
  /**
   * Looking up (CAM-08), the boom shortens by up to this share at `maxPitch`, so the camera slides
   * in toward the feet instead of into the ground. Not under a lock-on, which needs the whole boom.
   */
  lookUpShorten: 0.4,
  /**
   * The camera keeps this far off the ground under the boom's end (m): where the ground rises
   * behind (a slope, a tall body's tilted lock), the boom is lifted, by up to `groundLiftMax` m and
   * no more than `groundLiftShare` of its length (so the player stays in the picture), rather than
   * shortened; only what that leaves shortens it, down to `groundMinReach` m. Up at
   * `groundLiftResponse`, back down at `groundDropResponse` (spring, 1/s).
   */
  groundClearance: 0.6,
  groundLiftMax: 1.5,
  groundLiftShare: 0.3,
  groundMinReach: 1.2,
  groundLiftResponse: 12,
  groundDropResponse: 6,
  /** A giant's pull-back keeps the camera this far inside the edge of its arena (m), where its rocks stand (CAM-04). */
  arenaMargin: 1.5,
  /**
   * The pivot's height trails the player's, up and down, so a jump, a landing, a kerb and the bumps
   * underfoot don't reach the picture at once. It is never more than `jumpMaxLag` m below its place,
   * nor more than `dropMaxLead` m above it in a fall: room for the tallest step the character takes
   * in one go (`KCC.autostepHeight`). At these rates a jump leaves it less than `clearMargin`
   * behind, so the centre of the screen stays over the player's head (tests/camera/smoothness).
   */
  jumpRiseSharpness: 10,
  jumpMaxLag: 0.6,
  dropSharpness: 10,
  dropMaxLead: 0.6,
  /**
   * Flying the Jetpack there are no bumps to smooth, and the player is aiming from the air: the
   * height follows this much tighter, so the crosshair keeps its place on the body through a climb,
   * a hover and a burst. Eased in and out at `jetResponse` (spring, 1/s).
   */
  jetSharpness: 36,
  jetMaxLag: 0.3,
  jetResponse: 8,
  /** Hard lock (plan §4.1): the pivot sits this far from the player toward the target (0.3 = 70% toward the player). */
  lockPivot: 0.3,
  /**
   * …but never more than this (m). The 30% is for melee range; locking a target 15 m away would
   * otherwise slide the pivot 4.5 m out and put the camera inside the player.
   */
  lockPivotMax: 1.6,
  /** How fast the pivot leans toward a new target, and back when the lock is dropped (spring, 1/s). */
  lockShiftResponse: 10,
  /** How fast yaw and pitch turn to face the target (spring, 1/s); pitch is gentler for one overhead. */
  lockYawResponse: 10,
  lockAirPitchResponse: 8,
  /** Pitch clamp while locked: −35° to +20°. */
  lockMinPitch: (-35 * Math.PI) / 180,
  lockMaxPitch: (20 * Math.PI) / 180,
  /** A locked target high in the air: the camera tips up to keep it this far (radians) below the top of the view. */
  lockAirMargin: 0.42,
  lockAirMaxPitch: (55 * Math.PI) / 180,
  /** A locked body taller than this (m) lifts the pivot, this much per metre, up to the most it may rise (m). */
  lockTallFrom: 3.2,
  lockTallLift: 0.28,
  lockTallMax: 1.5,
  /** Only bodies at least this tall (m) count as big: the camera works around them. */
  solidFrom: 3,
  /** The camera and the pivot keep this far off a big body's capsule (m). */
  solidMargin: 0.45,
  /**
   * On the bull: the pivot rises with the saddle above the hub-sized bull's (1.27 m at 1×), and the
   * camera pulls back so the whole beast stays in the picture. Eased at `rideResponse` (spring, 1/s).
   */
  rideLift: 1.27 * (MOUNT.scale - 1),
  rideDistance: 1 + 0.3 * (MOUNT.scale - 1),
  rideResponse: 5,
  /**
   * Flying the bull: with no look input for `flyChaseAfter` s, the camera swings round behind it
   * and follows its climbs and dives (a share of its pitch, a little above), at `flyChaseSharpness`,
   * which it reaches over `flyChaseEase` s.
   */
  flyChaseAfter: 0.6,
  flyChaseEase: 0.5,
  flyChaseSharpness: 2.5,
  flyChasePitch: 0.55,
  flyChaseAbove: -0.12,
  /**
   * The centre of the screen is where attacks and spells aim, so it must never land on the player
   * or the bull they ride: the camera rises until the centre ray passes this far over them (m).
   */
  clearMargin: 0.35,
  /**
   * The rise lets go as the centre ray moves off a body sideways: all of it over the body, none this
   * far beside it (m). It is no wider than the shoulder cameras stand off the player
   * (`otsShoulder` less the body's radius), so a gun's cameras sit at the player's own height.
   */
  clearFeather: 0.2,
  /** How fast the rise comes on and lets go (spring, 1/s). */
  clearRiseResponse: 20,
  clearFallResponse: 8,
  /**
   * How the models are drawn (m), measured in the game on the hub-sized bull (1×): the player's crown
   * on foot (the staff on their back included) and in the saddle, above their feet origin; the Pepe
   * Bull's back and horns above the ground, and half its length nose to tail (longer than its
   * collider, `MOUNT.bodyHalfLength`). The bull's own lengths grow with `MOUNT.scale`; the rider sits
   * higher by the saddle's rise (`rideLift`).
   */
  footTop: 1.95,
  riderTop: 2.45 + 1.27 * (MOUNT.scale - 1),
  bullTop: 1.75 * MOUNT.scale,
  bullHalfLength: 1.4 * MOUNT.scale,
  /** Over-the-shoulder hip-fire camera (distance, right shoulder offset, FOV). */
  otsDistance: 3.4,
  otsShoulder: 0.55,
  otsFov: 62,
  /** Tight over-the-shoulder ADS camera. */
  adsDistance: 1.9,
  adsShoulder: 0.65,
  adsFov: 46,
  /** Sniper scope levels: scope1 uses zoomFov ?? 28; scope2 narrows by 1/3. */
  scope1Fov: 28,
  scope2Factor: 1 / 3,
  /** First-person eye-level camera (standing and sliding heights, FOV, pitch limits). */
  fpsFov: 68,
  fpsHeight: 1.6,
  fpsSlideHeight: 0.72,
  fpsMinPitch: -1.4,
  fpsMaxPitch: 1.4,
  /** How fast the camera moves between modes: distance, shoulder, height and field of view (spring, 1/s). */
  modeResponse: 18,
  /**
   * A pitch outside the mode's range (stepping out of a scope looking steeply up or down, letting go
   * of a lock on something overhead) eases back into it on a spring (1/s): in about 0.2 s (CAM-06).
   */
  pitchInResponse: 22,
  /**
   * A wall pulls the camera in at once, less `inSlack` m that it takes at `inResponse` (spring, 1/s):
   * the lumps of a hedge or a rock face behind the camera are eased over, not stepped over. The
   * slack is inside the camera's own radius, so the picture never cuts into the wall.
   */
  inSlack: 0.1,
  inResponse: 40,
  /**
   * How fast it eases back out after a wall pulled it in (1/s): on two springs, as a glide does, so
   * a long way out (the giant's boom, 8 m) starts without a lurch (7 cm a frame on one spring).
   */
  outResponse: 13,
  sideResponse: 12,
  /**
   * A wall coming up behind the camera pulls it in as it comes. Something that blocks the boom all
   * at once, by `passStep` m or more, would make it jump, and it only has to when its own place is
   * no place to be (`CameraRig.blockedBy`). Otherwise: what it can still see past, it ignores;
   * something thin (a tree trunk, a post, up to `passThick` m through between where the camera's
   * sphere touches it on either side) is let pass between, as in front of a real camera, and if it
   * is still there after `passGrace` s the camera glides in front of it at `passResponse` (1/s);
   * in front of anything thicker it glides at once. A glide runs on two springs, one easing the
   * other's goal, so it starts with no jolt however far it has to go (an 8 m glide on one spring
   * lurched 10 cm in its first frame).
   */
  passThick: 1.6,
  passGrace: 0.3,
  passResponse: 14,
  passStep: 0.3,
  /** Seeing the player means seeing this high up their body (m above the feet). */
  passSee: 1.1,
  /** The camera's place is in the clear when nothing is this far over it (m): not underground, not under a roof. */
  passSky: 6,
  /**
   * …and when there is ground under it within this far (m): beyond a dungeon's outer wall there is
   * none (CAM-03). Something thin to wait for also ends within `passSide` m to one side of the boom:
   * a trunk does, a wall doesn't.
   */
  passGround: 8,
  passSide: 1,
  /**
   * Turning the view, the boom is also cast where it will be `aheadTime` s on (at the turn's speed,
   * smoothed at `turnSmoothing`, 1/s): a wall it is turning onto, which it would have to come in
   * front of at once, starts pulling it in early, on a spring at `aheadResponse` (1/s), so the
   * pull-in does not lurch (CAM-12).
   */
  aheadTime: 0.2,
  turnSmoothing: 20,
  aheadResponse: 14,
  /** How fast the sprint's wider view comes and goes (spring, 1/s). */
  sprintFovResponse: 12,
  /** How fast it rises to keep a locked giant's head in the picture (spring, 1/s). */
  liftResponse: 8,
  /**
   * A landing shakes the camera and rumbles the pad only after a fall from higher than this (m): a
   * real drop, not a plain jump (`MOVE.jumpHeight`), even one landing off a kerb (CAM-14).
   */
  landJoltDrop: 2,
  /** How much faster than that (m/s) a landing must be for the full jolt. */
  landJoltRange: 10,
} as const;

/**
 * How hard a landing at `fallSpeed` (m/s) jolts the camera and the pad: null for none, else 0..1.
 * The speed is that of a fall from rest through `CAM.landJoltDrop`.
 */
export function landingJolt(fallSpeed: number): number | null {
  const from = Math.sqrt(2 * MOVE.gravity * CAM.landJoltDrop);
  if (!(fallSpeed > from)) return null;
  return Math.min(1, (fallSpeed - from) / CAM.landJoltRange);
}

export type CameraMode = 'orbit' | 'ots' | 'ads' | 'scope1' | 'scope2' | 'fps';

/**
 * The play camera's mode this frame, from what is in hand alone: a gun (not riding) frames over the
 * shoulder, its zoom steps it to ADS or a scope; anything else is the orbit camera. It never depends
 * on last frame's mode, so a scope can't carry over to a staff as a first-person view.
 */
export function playCameraMode(gunInHand: boolean, riding: boolean, zoom: number, scoped: boolean): CameraMode {
  if (!gunInHand || riding) return 'orbit';
  if (zoom === 0) return 'ots';
  return scoped ? (zoom >= 2 ? 'scope2' : 'scope1') : 'ads';
}

/**
 * A body the centre ray must pass over: the player, or the bull under them. An upright box: its
 * centre on the ground plane, its heading, half its width and length, and the height of its top (m).
 */
export interface CameraOccluder {
  x: number;
  z: number;
  yaw: number;
  halfWidth: number;
  halfLength: number;
  top: number;
}

/** A big body the camera must not end up inside: the locked target, or the boss of the fight. */
export interface CameraSolid {
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
}

const damp = (a: number, b: number, sharpness: number, dt: number) => a + (b - a) * (1 - Math.exp(-sharpness * dt));
/**
 * Third-person / OTS / ADS / scope / first-person camera: raw mouse rotation (no smoothing),
 * smoothed follow (every move the rig makes on its own is eased: camera/ease.ts), sphere-cast collision against the world through the sim's read-only view
 * (Rapier stays inside the sim), and trauma² shake.
 */
export class CameraRig {
  yaw = 0;
  pitch = -0.12;
  /** Mouse sensitivity multiplier and pad look multiplier (Settings). */
  mouseScale = 1;
  padScale = 1;
  invertY = false;
  /** 0..1; shake = trauma². Decays on its own. */
  trauma = 0;
  /** Giants pull the camera back (EnemyDef.cameraScale): the follow distance's multiplier, eased. */
  distanceScale = 1;
  /** In the saddle (App sets it): lifts the pivot and pulls the camera back, eased. */
  riding = false;
  /** Sliding in FPS / scope mode (App sets it): drops eye height to `CAM.fpsSlideHeight`. */
  sliding = false;
  private readonly ride = new Eased(0);
  /** Flying the Jetpack (App sets it): the height follows tighter, eased. */
  jetFlight = false;
  private readonly jet = new Eased(0);
  /** Flying the bull (App sets it): its heading and nose pitch, for the chase camera. */
  flight: { yaw: number; pitch: number } | null = null;
  /** Seconds since the player last turned the camera, and since the bull took off (CAM-13). */
  private sinceLook = Infinity;
  private sinceFlight = 0;
  /** The body to keep out of (App sets it every frame). */
  solid: CameraSolid | null = null;
  /** The bodies the centre of the screen must see past (App sets them every frame). */
  occluders: readonly CameraOccluder[] = [];
  /** In a dungeon (App sets it): every wall the boom meets is solid, never something to wait for (CAM-03). */
  indoors = false;
  /** The boss fight's arena, a circle on the ground (App sets it every frame): the pull-back stays inside it. */
  arena: { x: number; z: number; radius: number } | null = null;
  private _mode: CameraMode = 'orbit';
  private thirdPersonMode: CameraMode = 'orbit';
  private zoomFov: number | undefined = undefined;
  private scaleNow = 1;
  private readonly lift = new Eased(0);
  private readonly height = new Eased(CAM.height);
  /** The shoulder offset the mode asks for, and how far a wall pushes it back in. */
  private readonly shoulderGoal = new Eased(CAM.shoulder);
  private readonly sidePush = new Eased(0);
  /** The boom length the mode asks for, and how far a wall pulls it in. */
  private readonly reach = new Eased(CAM.distance);
  private readonly boomPull = new Eased(0);
  /**
   * Where a glide or an ease back out is taking the pull: eased to the pull itself, and the pull
   * eased to it, so neither starts with a jolt however far it goes.
   */
  private readonly pullLead = new Eased(0);
  /** How far the boom is lifted to keep the camera off the ground behind (CAM-08, CAM-04). */
  private readonly groundLift = new Eased(0);
  /** The boom is blocked short of the camera, which is in the clear; and for how long by something thin (s). */
  private passing = false;
  private passT = 0;
  /** Gliding in front of something after a pass ended: it never jumps out of one (CAM-04). */
  private gliding = false;
  /** How fast the view is turning (rad/s, smoothed), from its yaw on the last update. */
  private turnRate = 0;
  private lastYaw: number | null = null;
  /** How close in a wall has pulled the camera: 0 not at all, 1 right in (CAM-02). */
  private readonly close = new Eased(0);
  /** The rise that keeps the centre of the screen off the player; `clearFresh` until it is first set. */
  private readonly clear = new Eased(0);
  private clearFresh = true;
  /** The pivot's eased height, before that rise. */
  private readonly follow = new Trailing(0);
  private readonly lockShiftX = new Eased(0);
  private readonly lockShiftZ = new Eased(0);
  private readonly lockYaw = new Eased(0);
  private readonly lockPitch = new Eased(0);
  /**
   * Locked on, the pitch the player has added with the stick or mouse, on top of the lock's own aim
   * at the target (CAM-07); and the look input's pitch since the last update.
   */
  private lockLook = 0;
  private lookPitch = 0;
  /** The pitch as it may be now: the mode's range, widened to take in a pitch that is easing back into it (CAM-06). */
  private pitchLo: number = CAM.minPitch;
  private pitchHi: number = CAM.maxPitch;
  private readonly pitchIn = new Eased(0);
  private readonly fovNow = new Eased(CAM.fov);
  private readonly fovBoost = new Eased(0);
  private time = 0;
  /** Seconds left of a brief push-in (Scrapjaw's parried bite). */
  private pushInT = 0;
  private padHeldEdge = 0;
  private readonly kickAt = new THREE.Vector3();
  private readonly kickVel = new THREE.Vector3();
  /** A sharp punch-in (degrees) that eases back out: `kick`. */
  private fovKick = 0;
  private readonly pivot = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly aheadFrom = new THREE.Vector3();
  private hasPivot = false;

  /** Stand off to the player's side (`CAM.asideShoulder`). */
  aside = false;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  /** The camera's distance behind the pivot (m). */
  get distance(): number {
    return Math.max(0, this.reach.x - this.boomPull.x);
  }

  private get shoulder(): number {
    return Math.max(0, this.shoulderWant - this.sidePush.x);
  }

  /** The shoulder offset asked for: the mode's, moving to `closeShoulder` as a wall pulls the camera in. */
  private get shoulderWant(): number {
    const k = this.closeness;
    return Math.max(0, this.shoulderGoal.x + (CAM.closeShoulder - this.shoulderGoal.x) * k);
  }

  private get closeness(): number {
    return Math.min(1, Math.max(0, this.close.x));
  }

  get mode(): CameraMode {
    return this._mode;
  }

  /** True when the camera sits at eye level (first-person or sniper scope). */
  get isFirstPerson(): boolean {
    return this._mode === 'fps' || this._mode === 'scope1' || this._mode === 'scope2';
  }

  /** Switch camera mode with optional per-weapon ADS/scope FOV override. */
  setCameraMode(mode: CameraMode, zoomFov?: number): void {
    this._mode = mode;
    this.zoomFov = zoomFov;
    if (mode === 'orbit' || mode === 'ots' || mode === 'ads') {
      this.thirdPersonMode = mode;
    }
    // Out of the new mode's range, the pitch eases back into it (update), it is not clamped (CAM-06).
    this.widenPitch();
  }

  /** Toggle between eye-level first-person and the last third-person mode. */
  toggleFirstPerson(): CameraMode {
    if (this._mode === 'fps') {
      this.setCameraMode(this.thirdPersonMode);
    } else {
      this.setCameraMode('fps');
    }
    return this._mode;
  }

  private targetDistance(): number {
    switch (this._mode) {
      case 'orbit': return CAM.distance;
      case 'ots': return CAM.otsDistance;
      case 'ads': return CAM.adsDistance;
      case 'scope1':
      case 'scope2':
      case 'fps':
        return 0;
    }
  }

  private targetShoulder(): number {
    switch (this._mode) {
      case 'orbit': return this.aside ? CAM.asideShoulder : CAM.shoulder;
      case 'ots': return CAM.otsShoulder;
      case 'ads': return CAM.adsShoulder;
      case 'scope1':
      case 'scope2':
      case 'fps':
        return 0;
    }
  }

  private targetHeight(): number {
    if (this.isFirstPerson) return this.sliding ? CAM.fpsSlideHeight : CAM.fpsHeight;
    return CAM.height;
  }

  private targetFov(): number {
    switch (this._mode) {
      case 'orbit': return CAM.fov;
      case 'ots': return CAM.otsFov;
      case 'ads': return this.zoomFov ?? CAM.adsFov;
      case 'scope1': return this.zoomFov ?? CAM.scope1Fov;
      case 'scope2': return (this.zoomFov ?? CAM.scope1Fov) * CAM.scope2Factor;
      case 'fps': return CAM.fpsFov;
    }
  }

  /**
   * Zoomed in, the same hand movement turns the view less, by the zoom's share of the hip view, so
   * the picture moves across the screen at the same speed at every zoom.
   */
  get lookScale(): number {
    const m = this._mode;
    return m === 'ads' || m === 'scope1' || m === 'scope2' ? Math.min(1, this.targetFov() / CAM.otsFov) : 1;
  }

  /** Turn the view by angles (rad), outside the look settings: aim assist's pull, a shot's recoil. */
  nudge(dYaw: number, dPitch: number): void {
    this.yaw += dYaw;
    this.pitch += dPitch;
    this.clampPitch();
  }

  rotateMouse(dx: number, dy: number): void {
    const s = MOUSE.sensitivity * this.mouseScale * this.lookScale;
    if (dx !== 0 || dy !== 0) this.sinceLook = 0;
    this.yaw -= dx * s;
    this.lookBy(-dy * s * (this.invertY ? -1 : 1));
  }

  /** The player turns the view up or down: clamped, and remembered for the lock (CAM-07). */
  private lookBy(dPitch: number): void {
    const was = this.pitch;
    this.pitch += dPitch;
    this.clampPitch();
    this.lookPitch += this.pitch - was;
  }

  /** Right stick, already shaped (deadzone + curve), -1..1 with +y = down. */
  rotatePad(x: number, y: number, dt: number): void {
    const G = GAMEPAD;
    const A = G.acceleration;
    if (x !== 0 || y !== 0) this.sinceLook = 0;
    // Held at the edge: ramp in extra yaw for quick turns.
    if (Math.abs(x) >= A.threshold) this.padHeldEdge += dt;
    else this.padHeldEdge = 0;
    const ramp = Math.min(1, Math.max(0, (this.padHeldEdge - A.delay) / A.rampTime));
    const yawSpeed = (G.sensitivity.yaw + A.extraYaw * ramp) * this.padScale * this.lookScale;
    this.yaw -= x * yawSpeed * dt;
    this.lookBy(-y * G.sensitivity.pitch * this.padScale * this.lookScale * dt * (this.invertY ? -1 : 1));
  }

  /** Current damped right-shoulder offset (m). */
  get shoulderOffset(): number {
    return this.shoulder;
  }

  /** The mode's own pitch range. */
  private get pitchMin(): number {
    return this.isFirstPerson ? CAM.fpsMinPitch : CAM.minPitch;
  }

  /** In the dome a player can inspect the rings directly overhead. */
  overheadLook = false;

  private get pitchMax(): number {
    if (this.overheadLook && !this.isFirstPerson) return 1.4;
    return this.isFirstPerson ? CAM.fpsMaxPitch : CAM.maxPitch;
  }

  /** Keep the pitch within what it may be now: input never takes it further out of range. */
  private clampPitch(): void {
    this.pitch = Math.min(this.pitchHi, Math.max(this.pitchLo, this.pitch));
  }

  /** What the pitch may be: the mode's range, and as far out of it as the pitch is now (it eases back in). */
  private widenPitch(): void {
    this.pitchLo = Math.min(this.pitchMin, this.pitch);
    this.pitchHi = Math.max(this.pitchMax, this.pitch);
  }

  /** Place the camera behind a target instantly (spawn, respawn). */
  snap(target: THREE.Vector3, yaw: number): void {
    this.yaw = yaw;
    this.pitch = -0.12;
    this.height.set(this.targetHeight());
    this.shoulderGoal.set(this.targetShoulder());
    this.sidePush.set(0);
    this.reach.set(this.targetDistance());
    this.boomPull.set(0);
    this.pullLead.set(0);
    this.passing = false;
    this.passT = 0;
    this.gliding = false;
    this.turnRate = 0;
    this.lastYaw = null;
    this.fovNow.set(this.targetFov());
    this.lockShiftX.set(0);
    this.lockShiftZ.set(0);
    this.lockYaw.v = 0;
    this.lockPitch.v = 0;
    this.lockLook = 0;
    this.lookPitch = 0;
    this.pitchIn.set(0);
    this.close.set(0);
    this.groundLift.set(0);
    this.widenPitch();
    this.pivot.set(target.x, target.y + this.height.x, target.z);
    this.follow.set(this.pivot.y);
    this.clearFresh = true;
    this.hasPivot = true;
  }

  /**
   * The ray through the centre of the screen, from the current look angles (mouse and stick move
   * them before the rig's next update). Shake is left out: it must not throw an attack off.
   */
  aimRay(): AimRay | undefined {
    if (!this.hasPivot) return undefined;
    const cp = Math.cos(this.pitch);
    const dir = { x: Math.sin(this.yaw) * cp, y: Math.sin(this.pitch), z: Math.cos(this.yaw) * cp };
    const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
    const from = {
      x: this.pivot.x + rx * this.shoulder - dir.x * this.distance,
      y: this.pivot.y + this.groundLift.x - dir.y * this.distance,
      z: this.pivot.z + rz * this.shoulder - dir.z * this.distance,
    };
    return { from, dir };
  }

  /**
   * How far back the camera may sit on the boom from `from`: short of a big body behind the player, or
   * out past it when the boom starts inside one. The world's colliders don't include characters.
   */
  private clearOfSolid(from: THREE.Vector3, dist: number): number {
    const s = this.solid;
    if (!s || s.height < CAM.solidFrom) return dist;
    const R = s.radius + CAM.solidMargin;
    const dx = -this.forward.x, dz = -this.forward.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return dist;
    const ux = dx / len, uz = dz / len;
    const ox = from.x - s.x, oz = from.z - s.z;
    const b = ox * ux + oz * uz;
    const disc = b * b - (ox * ox + oz * oz - R * R);
    if (disc <= 0) return dist;
    const root = Math.sqrt(disc);
    // Along the boom, in metres of boom rather than of flat ground.
    const enter = (-b - root) / len, leave = (-b + root) / len;
    if (leave <= 0) return dist;
    const yAt = (t: number) => from.y - this.forward.y * t;
    const inHeight = (t: number) => yAt(t) >= s.y - 0.5 && yAt(t) <= s.y + s.height + CAM.solidMargin;
    if (enter <= 0) return inHeight(leave) ? Math.max(dist, leave + 0.05) : dist;
    return enter < dist && inHeight(Math.min(dist, leave)) ? Math.max(0, enter - 0.05) : dist;
  }

  /**
   * The boom is blocked `hit` m behind `from`, well short of where the camera is. Must the camera
   * jump in front of it? Only when its own place at the end of the boom (`reach` m back) is no place
   * to be: inside something, under the ground or under a roof. In clear air it never has to jump:
   *
   * - `'grazed'`: the camera can still see past it, both along the boom and to the player's body at
   *   (`bodyX`, `bodyY`, `bodyZ`): the side of a trunk, the crest of a rise. It stays where it is.
   * - `'thin'`: something up to `passThick` through is between them, or sweeping through the
   *   camera's place. It is probably crossing (a tree trunk as the player runs by): wait.
   * - `'thick'`: something that will not pass. Glide in front of it.
   * - `'solid'`: jump, as before.
   */
  private blockedBy(view: ReadonlySimView, from: THREE.Vector3, reach: number, hit: number, bodyX: number, bodyY: number, bodyZ: number): 'grazed' | 'thin' | 'thick' | 'solid' {
    if (this.indoors) return 'solid';
    const r = CAM.collisionRadius;
    const f = this.forward;
    // From the camera's place back toward the player: the far side of whatever is in the way.
    const end = this.desired.copy(from).addScaledVector(f, -reach);
    const toPlayer = { x: f.x * reach, y: f.y * reach, z: f.z * reach };
    let back = view.sphereCast(end, toPlayer, r);
    let kind: 'grazed' | 'thin' | 'thick';
    if (back && back.distance >= 0.05) {
      const toBody = { x: bodyX - end.x, y: bodyY - end.y, z: bodyZ - end.z };
      if (view.sphereCast(end, toPlayer, 0.03) === null && view.sphereCast(end, toBody, 0.03) === null) kind = 'grazed';
      else kind = reach - hit - back.distance > CAM.passThick ? 'thick' : 'thin';
    } else {
      // The camera's place is inside it. Thin, if there is clear air just beyond the thickest a thin thing may be.
      const far = hit + CAM.passThick;
      end.copy(from).addScaledVector(f, -far);
      back = view.sphereCast(end, { x: f.x * far, y: f.y * far, z: f.z * far }, r);
      if (!back || back.distance < 0.05) return 'solid';
      kind = 'thin';
    }
    // Under the ground or a roof, the far side of a surface is nowhere a camera should be.
    const over = { x: end.x, y: end.y + CAM.passSky, z: end.z };
    if (view.sphereCast(over, { x: 0, y: -(CAM.passSky - 0.05), z: 0 }, 0.03) !== null) return 'solid';
    if (kind !== 'thin') return kind;
    // Nor is a place with no ground under it: the void outside a dungeon's wall (CAM-03).
    if (view.sphereCast(end, { x: 0, y: -CAM.passGround, z: 0 }, 0.03) === null) return 'solid';
    // Something to wait for ends within a metre to one side of the boom; a wall that doesn't is no
    // trunk going by: glide in front of it.
    const side = CAM.passSide, past = hit + CAM.passThick;
    const along = { x: -f.x * past, y: -f.y * past, z: -f.z * past };
    for (const k of [1, -1]) {
      const o = { x: from.x + this.right.x * side * k, y: from.y, z: from.z + this.right.z * side * k };
      const h = view.sphereCast(o, along, 0.1);
      if (!h || h.distance > hit + 0.3) return 'thin';
    }
    return 'thick';
  }

  /** How much shorter the ground behind asks the boom to be, past what lifting it gives (m): set by `groundRoom`. */
  private groundShort = 0;

  /**
   * The ground under the boom's end, `reach` m back from `from` (CAM-08, CAM-04). Returns how far to
   * lift the boom so the camera keeps `groundClearance` off it, and leaves in `groundShort` how much
   * to shorten it for what the lift may not make up. Cast down from the boom's height over that
   * spot: a start inside something (a wall in the way) says nothing about the ground, and the boom's
   * own cast deals with it. `feetY` is the ground at the player, for the slope between.
   */
  private groundRoom(view: ReadonlySimView, from: THREE.Vector3, feetY: number, reach: number): number {
    this.groundShort = 0;
    if (reach < 1e-3) return 0;
    const f = this.forward;
    const endX = from.x - f.x * reach, endY = from.y - f.y * reach, endZ = from.z - f.z * reach;
    const topY = Math.max(from.y, endY);
    const depth = topY - endY + CAM.groundClearance;
    const down = view.sphereCast({ x: endX, y: topY, z: endZ }, { x: 0, y: -depth, z: 0 }, 0.03);
    if (!down || down.distance < 0.05) return 0;
    const groundY = topY - down.distance;
    const need = groundY + CAM.groundClearance - endY;
    if (need <= 0) return 0;
    let lift = Math.min(need, CAM.groundLiftMax, CAM.groundLiftShare * reach);
    // Not up through a ceiling.
    const up = view.sphereCast(from, { x: 0, y: lift, z: 0 }, CAM.collisionRadius);
    if (up) lift = Math.max(0, up.distance - 0.02);
    if (need > lift) {
      // Each metre off the boom raises its end by the pitch's sine, and (ground rising behind) brings
      // it over lower ground.
      const flat = Math.max(0.1, Math.hypot(endX - from.x, endZ - from.z));
      const per = Math.sin(this.pitch) + Math.max(0, (groundY - feetY) / flat) * Math.cos(this.pitch);
      if (per > 0.05) this.groundShort = (need - lift) / per;
    }
    return lift;
  }

  /**
   * How far a wall will pull the boom in `aheadTime` s from now, the view turning as it is: the boom
   * cast from the pivot `aheadTime` of the turn on. Only something the camera will have to come in
   * front of at once counts: where its place will be no place to be ('solid'). Something thick, a
   * spire, it glides in front of when it gets there; seen ahead it would step the pull metres at once
   * (a 13 cm lurch on the giant's boom, CAM-04). A trunk it waits for, or one it sees past, never counts.
   */
  private pullAhead(view: ReadonlySimView, reach: number, target: THREE.Vector3): number {
    const turn = this.turnRate * CAM.aheadTime;
    if (Math.abs(turn) < 0.01 || reach < 1e-3) return 0;
    const yaw = this.yaw + turn;
    const cp = Math.cos(this.pitch);
    const f = this.forward, right = this.right;
    const keepF = f.clone(), keepR = right.clone();
    f.set(Math.sin(yaw) * cp, Math.sin(this.pitch), Math.cos(yaw) * cp);
    right.set(-Math.cos(yaw), 0, Math.sin(yaw));
    const from = this.aheadFrom.copy(this.pivot).addScaledVector(right, this.shoulder);
    from.y += Math.max(0, this.groundLift.x);
    let out = 0;
    const hit = view.sphereCast(from, { x: -f.x * reach, y: -f.y * reach, z: -f.z * reach }, CAM.collisionRadius);
    if (hit) {
      const free = Math.max(0, hit.distance - 0.02);
      const by = this.blockedBy(view, from, reach, hit.distance, target.x, target.y + CAM.passSee, target.z);
      if (by === 'solid') out = reach - free;
    }
    f.copy(keepF);
    right.copy(keepR);
    return out;
  }

  /** How long the boom may be from `from` before the camera crosses into the arena's margin (m). */
  private roomInArena(from: THREE.Vector3, arena: { x: number; z: number; radius: number }): number {
    const f = this.forward;
    const flat = Math.hypot(f.x, f.z);
    if (flat < 1e-3) return Infinity;
    const ux = -f.x / flat, uz = -f.z / flat;
    const ox = from.x - arena.x, oz = from.z - arena.z;
    const R = arena.radius - CAM.arenaMargin;
    const b = ox * ux + oz * uz;
    const disc = b * b - (ox * ox + oz * oz - R * R);
    if (disc <= 0) return 0;
    return Math.max(0, -b + Math.sqrt(disc)) / flat;
  }

  /** Is the camera, `dist` m back along the boom from `from`, inside a collider? */
  private inside(view: ReadonlySimView, from: THREE.Vector3, dist: number): boolean {
    const f = this.forward;
    const at = { x: from.x - f.x * dist, y: from.y - f.y * dist, z: from.z - f.z * dist };
    const hit = view.sphereCast(at, { x: f.x * 0.05, y: f.y * 0.05, z: f.z * 0.05 }, CAM.collisionRadius * 0.6);
    return hit !== null && hit.distance < 1e-3;
  }

  /**
   * How far the pivot must rise above its place (`ty`, where it sits once it has caught up with the
   * player) for the centre ray, taken `side` m to the pivot's right, to pass `margin` over every
   * occluder. Over a body's footprint the ray is lowest at its near edge when looking up and at its
   * far edge when looking down; behind the camera nothing counts. The rise fades out over
   * `clearFeather` as the ray moves off a body sideways, rather than stopping at its edge.
   */
  private riseOver(ty: number, side: number, margin: number): number {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const slope = Math.tan(this.pitch);
    const behind = -this.distance * Math.cos(this.pitch);
    const px = this.pivot.x + this.right.x * side, pz = this.pivot.z + this.right.z * side;
    let rise = 0;
    for (const o of this.occluders) {
      // The flat ray s ↦ p + s·f in the box's own axes: along its length (l) and its width (w).
      const lx = Math.sin(o.yaw), lz = Math.cos(o.yaw);
      const ox = px - o.x, oz = pz - o.z;
      const atL = ox * lx + oz * lz, stepL = fx * lx + fz * lz;
      const atW = ox * lz - oz * lx, stepW = fx * lz - fz * lx;
      // How much wider the box would have to be, all round, for the ray's line to touch it.
      const miss = (Math.abs(atL * stepW - atW * stepL) - o.halfLength * Math.abs(stepW) - o.halfWidth * Math.abs(stepL)) / (Math.abs(stepW) + Math.abs(stepL));
      if (miss >= CAM.clearFeather) continue;
      const grow = Math.max(0, miss) + 1e-6;
      let s0 = behind, s1 = Infinity;
      for (const [at, step, half] of [
        [atL, stepL, o.halfLength + grow],
        [atW, stepW, o.halfWidth + grow],
      ] as const) {
        if (Math.abs(step) < 1e-6) {
          if (Math.abs(at) > half) s1 = -Infinity;
          continue;
        }
        const a = (-half - at) / step, b = (half - at) / step;
        s0 = Math.max(s0, Math.min(a, b));
        s1 = Math.min(s1, Math.max(a, b));
      }
      if (s1 < s0) continue;
      const worst = slope > 0 ? s0 : s1;
      rise = Math.max(rise, (1 - smoothstep(miss / CAM.clearFeather)) * Math.max(0, o.top + margin - worst * slope - ty));
    }
    return rise;
  }

  /**
   * The rise that keeps the centre of the screen off the player and the bull, as a goal for the
   * spring. Two things ask for it:
   *
   * - The camera's place: where the centre ray is meant to pass, it passes `clearMargin` over a body.
   *   The pivot trails the player, and that lag must not decide this, or the rise would switch on
   *   and off as they run sideways (WORLD-0005): the ray is taken from where the pivot is heading
   *   sideways (`sideLag` m to its right). So behind the player the rise is always there, and over
   *   the shoulder it never is, whichever way they run.
   * - The ray itself: wherever the lag does carry a body under it (a gun in hand, running toward the
   *   shoulder side, looking down), the ray must still not meet the body. No margin: just over it.
   */
  private clearRise(ty: number, sideLag: number): number {
    return Math.max(this.riseOver(ty, this.shoulder + sideLag, CAM.clearMargin), this.riseOver(ty, this.shoulder, 0));
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Pull the camera in for a short beat, then ease back out. */
  nudgeIn(seconds = 0.45): void {
    this.pushInT = Math.max(this.pushInT, seconds);
  }

  /** A blow landed along (dx, dz): lurch that way by about `metres` and punch in by `fov` degrees. */
  kick(dx: number, dz: number, metres: number, fov = 0): void {
    const d = Math.hypot(dx, dz);
    if (d > 1e-4) {
      this.kickVel.x += (dx / d) * metres * CAM.kickImpulse;
      this.kickVel.z += (dz / d) * metres * CAM.kickImpulse;
    }
    this.fovKick = Math.max(this.fovKick, fov);
  }

  /**
   * Follow `target` (the player's feet). With `lockOn` (the locked enemy's chest), the pivot moves
   * part of the way toward it and yaw eases round to face it; the player keeps pitch control
   * within the lock clamp, and App stops feeding horizontal look into yaw.
   */
  update(dt: number, target: THREE.Vector3, view: ReadonlySimView, sprinting: boolean, lockOn: THREE.Vector3 | null = null): void {
    this.time += dt;
    if (this.lastYaw !== null && dt > 0) {
      const turned = Math.atan2(Math.sin(this.yaw - this.lastYaw), Math.cos(this.yaw - this.lastYaw)) / dt;
      this.turnRate = damp(this.turnRate, turned, CAM.turnSmoothing, dt);
    }
    this.lastYaw = this.yaw;
    this.trauma = Math.max(0, this.trauma - CAM.shakeDecay * dt);
    const fp = this.isFirstPerson;
    // Locked onto a giant standing on the same ground: rise, so its head stays in the picture.
    const big = this.solid && this.solid.height >= CAM.solidFrom ? this.solid : null;
    const body = lockOn && !fp ? big : null;
    const tall = body && Math.abs(body.y - target.y) < body.height ? (body.height - CAM.lockTallFrom) * CAM.lockTallLift : 0;
    this.lift.to(Math.min(CAM.lockTallMax, Math.max(0, tall)), CAM.liftResponse, dt);
    this.ride.to(this.riding ? 1 : 0, CAM.rideResponse, dt);
    const jet = Math.min(1, Math.max(0, this.jet.to(this.jetFlight ? 1 : 0, CAM.jetResponse, dt)));
    this.height.to(this.targetHeight(), CAM.modeResponse, dt);
    // How close in a wall holds the boom, from where it stood last frame.
    const closeRef = Math.min(this.reach.x, CAM.closeFrom);
    const near = !fp && closeRef > CAM.closeFull ? smoothstep((closeRef - this.distance) / (closeRef - CAM.closeFull)) : 0;
    this.close.to(near, CAM.closeResponse, dt);
    const closeK = this.closeness;
    this.sinceLook += dt;
    this.sinceFlight = this.flight ? this.sinceFlight + dt : 0;
    // The chase eases in from the take-off too: it must not start at full strength (CAM-13).
    const chaseFor = Math.min(this.sinceLook, this.sinceFlight);
    if (this.flight && !lockOn && chaseFor > CAM.flyChaseAfter) {
      const k = (1 - Math.exp(-CAM.flyChaseSharpness * dt)) * smoothstep((chaseFor - CAM.flyChaseAfter) / CAM.flyChaseEase);
      this.yaw += Math.atan2(Math.sin(this.flight.yaw - this.yaw), Math.cos(this.flight.yaw - this.yaw)) * k;
      this.pitch += (this.flight.pitch * CAM.flyChasePitch + CAM.flyChaseAbove - this.pitch) * k;
      this.clampPitch();
    }
    // Where the pivot is heading: above the player, leaning toward a locked target.
    const goal = this.tmp.set(target.x, target.y + this.height.x + this.lift.x + this.ride.x * CAM.rideLift, target.z);
    // Pulled in close, the pivot comes down toward the chest, so the player stays in the picture.
    goal.y -= Math.max(0, this.height.x - CAM.closePivot) * closeK;
    let shiftX = 0, shiftZ = 0;
    if (lockOn && !fp) {
      const dx = lockOn.x - target.x, dz = lockOn.z - target.z;
      const flat = Math.max(1e-3, Math.hypot(dx, dz));
      // The pivot leans toward the target, but never into its body.
      const room = body ? Math.max(0, flat - body.radius - CAM.solidMargin) / flat : 1;
      const shift = Math.min(CAM.lockPivot, CAM.lockPivotMax / flat, room);
      shiftX = dx * shift;
      shiftZ = dz * shift;
      this.lockYaw.x = this.yaw;
      if (dx * dx + dz * dz > 0.04) this.yaw = this.lockYaw.toAngle(Math.atan2(dx, dz), CAM.lockYawResponse, dt);
      // Keep the locked enemy at the centre of the screen, within the lock's pitch range. A target
      // overhead (the Skyfire Drake) lifts the top of that range, so the camera can look up at it.
      const toTarget = Math.atan2(lockOn.y - goal.y, Math.max(0.5, Math.hypot(lockOn.x - goal.x - shiftX, lockOn.z - goal.z - shiftZ)));
      const up = Math.atan2(lockOn.y - target.y - CAM.height, Math.max(1, Math.hypot(dx, dz))) - CAM.lockAirMargin;
      const air = Math.min(CAM.lockAirMaxPitch, up);
      const hi = Math.max(CAM.lockMaxPitch, air);
      // The player's own pitch rides on the lock's aim, within the lock's range: the spring does
      // not pull it away, nor back when the stick is let go (CAM-07).
      const aim = Math.min(hi, Math.max(CAM.lockMinPitch, toTarget));
      const look = Math.min(hi - aim, Math.max(CAM.lockMinPitch - aim, this.lockLook + this.lookPitch));
      // Input past the lock's range does not move the view at all.
      this.lockPitch.x = this.pitch - this.lookPitch + (look - this.lockLook);
      this.lockLook = look;
      this.pitch = this.lockPitch.to(aim + this.lockLook, air > 0 ? CAM.lockAirPitchResponse : CAM.lockYawResponse, dt);
    } else if (Math.abs(this.lockYaw.v) + Math.abs(this.lockPitch.v) > 1e-4) {
      // Let go of mid-turn: the turn runs out instead of stopping dead.
      const fade = Math.exp(-CAM.lockYawResponse * dt);
      this.yaw += this.lockYaw.v * dt;
      this.pitch += this.lockPitch.v * dt;
      this.lockYaw.v *= fade;
      this.lockPitch.v *= fade;
      this.clampPitch();
    }
    if (!lockOn || fp) this.lockLook = 0;
    this.lookPitch = 0;
    // Out of the mode's range (out of a scope, off a lock on something overhead): ease back in.
    const lo = this.pitchMin, hi = this.pitchMax;
    if ((!lockOn || fp) && (this.pitch < lo || this.pitch > hi)) {
      this.pitchIn.x = this.pitch;
      this.pitch = this.pitchIn.to(this.pitch < lo ? lo : hi, CAM.pitchInResponse, dt);
    } else this.pitchIn.v = 0;
    this.widenPitch();
    // The lean comes on and lets go on a spring: locking on must not lurch the camera.
    goal.x += this.lockShiftX.to(shiftX, CAM.lockShiftResponse, dt);
    goal.z += this.lockShiftZ.to(shiftZ, CAM.lockShiftResponse, dt);
    if (!this.hasPivot) {
      this.pivot.copy(goal);
      this.follow.set(goal.y);
      this.clearFresh = true;
      this.hasPivot = true;
    }
    this.pivot.x = damp(this.pivot.x, goal.x, CAM.followSharpness, dt);
    this.pivot.z = damp(this.pivot.z, goal.z, CAM.followSharpness, dt);
    // The height trails: lazily up, a little faster down, and never far from its place either way.
    const ty = goal.y;
    const mix = (ground: number, air: number) => ground + (air - ground) * jet;
    if (ty > this.follow.x) trail(this.follow, ty, mix(CAM.jumpRiseSharpness, CAM.jetSharpness), mix(CAM.jumpMaxLag, CAM.jetMaxLag), dt);
    else trail(this.follow, ty, mix(CAM.dropSharpness, CAM.jetSharpness), mix(CAM.dropMaxLead, CAM.jetMaxLag), dt);

    const cp = Math.cos(this.pitch);
    this.forward.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    this.right.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    // Rise far enough that the centre of the screen sees past the player and the bull (3P modes only).
    // The rise is added to the trailing height, so it doesn't undo the trailing, and it comes on and
    // lets go on a spring: whatever changes under the centre ray, the camera never steps.
    const sideLag = (goal.x - this.pivot.x) * this.right.x + (goal.z - this.pivot.z) * this.right.z;
    // Pulled in close, the centre ray passes beside the player (the shoulder below): no rise.
    const clear = fp ? 0 : this.clearRise(ty, sideLag) * (1 - closeK);
    if (this.clearFresh) this.clear.set(clear);
    else {
      // The rider's occluder switches to full height before the climb has
      // finished. Ease the initial rise along with the saddle transition.
      const rise = this.riding ? CAM.clearRiseResponse * (0.6 + 0.4 * this.ride.x) : CAM.clearRiseResponse;
      this.clear.to(clear, clear > this.clear.x ? rise : CAM.clearFallResponse, dt);
    }
    this.clearFresh = false;
    this.pivot.y = this.follow.x + Math.max(0, this.clear.x);

    // Shoulder offset, then pull back along -forward; both legs are sphere casts so the near plane
    // never slices into a wall the camera only just misses.
    const r = CAM.collisionRadius;
    this.shoulderGoal.to(this.targetShoulder(), CAM.modeResponse, dt);
    const wantShoulder = this.shoulderWant;
    let push = 0;
    if (wantShoulder > 1e-4) {
      this.desired.copy(this.right).multiplyScalar(wantShoulder);
      const sideHit = view.sphereCast(this.pivot, this.desired, r);
      if (sideHit) push = wantShoulder - Math.max(0, sideHit.distance - 0.02);
    }
    // Pushed in at once by a wall, eased back out. With no wall the mode's own easing is all there is.
    if (push > this.sidePush.x) this.sidePush.set(push);
    else this.sidePush.to(push, CAM.sideResponse, dt);
    const shoulder = this.tmp.copy(this.pivot).addScaledVector(this.right, this.shoulder);

    this.scaleNow = damp(this.scaleNow, this.distanceScale * (1 + this.ride.x * (CAM.rideDistance - 1)), 3, dt);
    if (this.pushInT > 0) this.pushInT = Math.max(0, this.pushInT - dt);
    const baseDist = this.targetDistance();
    // Looking up, the boom shortens: the camera slides in along the ground toward the feet (CAM-08).
    // Not under a lock: the lock tilts up to a tall foe's chest, and it needs the whole boom to show
    // the foe head to feet. The ground lift keeps that boom off the ground.
    const lookUp = fp || lockOn ? 1 : 1 - CAM.lookUpShorten * smoothstep(this.pitch / CAM.maxPitch);
    let reachGoal = baseDist > 0 ? baseDist * this.scaleNow * lookUp * (this.pushInT > 0 ? 0.78 : 1) : 0;
    // A giant's pull-back stops short of its arena's edge, but never makes the boom shorter than its own (CAM-04).
    const ownReach = baseDist * lookUp;
    if (this.arena && reachGoal > ownReach) reachGoal = Math.max(ownReach, Math.min(reachGoal, this.roomInArena(shoulder, this.arena)));
    const liftGoal = fp ? 0 : this.groundRoom(view, shoulder, target.y, reachGoal);
    if (this.groundShort > 0) reachGoal = Math.max(Math.min(reachGoal, CAM.groundMinReach), reachGoal - this.groundShort);
    this.reach.to(reachGoal, CAM.modeResponse, dt);
    const reach = Math.max(0, this.reach.x);
    this.groundLift.to(liftGoal, liftGoal > this.groundLift.x ? CAM.groundLiftResponse : CAM.groundDropResponse, dt);
    shoulder.y += Math.max(0, this.groundLift.x);
    let maxDist = reach;
    let glide = false;
    let passing = false;
    if (reach > 1e-4) {
      this.desired.copy(this.forward).multiplyScalar(-reach);
      const backHit = view.sphereCast(shoulder, this.desired, r);
      const free = backHit ? Math.max(0, backHit.distance - 0.02) : reach;
      // Already gliding in front of something: keep on until in front of it, or the way is clear.
      if (this.gliding && (!backHit || reach - free <= this.boomPull.x + CAM.inSlack)) this.gliding = false;
      // Blocked all at once, short of where the camera is (and until it is in front, or the way is clear).
      const sudden = !this.gliding && backHit !== null && reach - free > this.boomPull.x + (this.passing ? 0.002 : CAM.passStep);
      const by = sudden ? this.blockedBy(view, shoulder, reach, backHit.distance, target.x, target.y + CAM.passSee, target.z) : 'solid';
      passing = by !== 'solid';
      this.passT = by === 'thin' ? this.passT + dt : 0;
      // Out of a pass into something it must get in front of after all (its place turned out to be
      // under a roof, or no place): glide there, never jump, unless the camera is inside it (CAM-04).
      if (this.passing && !passing && backHit && !this.inside(view, shoulder, reach - this.boomPull.x)) this.gliding = true;
      glide = by === 'thick' || this.passT > CAM.passGrace || this.gliding;
      maxDist = this.clearOfSolid(shoulder, passing && !glide ? reach : free);
    }
    this.passing = passing;
    // Pull in at once when blocked (but for the slack), ease back out. From clear air, glide in front
    // of what is in the way.
    const pull = reach - maxDist;
    // Where the boom is turning to: a wall there starts the pull-in early (CAM-12).
    const ahead = glide || passing ? 0 : this.pullAhead(view, reach, target);
    let led = false;
    if (glide) {
      this.boomPull.to(this.pullLead.to(pull, CAM.passResponse, dt), CAM.passResponse, dt);
      led = true;
    } else if (pull > this.boomPull.x) {
      this.boomPull.to(Math.max(pull, ahead), CAM.inResponse, dt);
      if (this.boomPull.x < pull - CAM.inSlack) this.boomPull.set(pull - CAM.inSlack);
    } else if (ahead > this.boomPull.x) this.boomPull.to(ahead, CAM.aheadResponse, dt);
    else {
      this.boomPull.to(this.pullLead.to(pull, CAM.outResponse, dt), CAM.outResponse, dt);
      led = true;
    }
    // Pulled in by a wall, the next glide or ease out starts from where the pull is, at its speed.
    if (!led) {
      this.pullLead.x = this.boomPull.x;
      this.pullLead.v = this.boomPull.v;
    }

    const cam = this.camera;
    cam.position.copy(shoulder).addScaledVector(this.forward, -this.distance);
    // No world-height floor: the boom's sphere casts keep it out of the ground, and floors go below
    // y 0 (the Deep Seam is at y −6, OW-004).

    const shake = this.trauma * this.trauma;
    const t = this.time * 38;
    cam.position.addScaledVector(this.right, (Math.sin(t * 1.1) + Math.sin(t * 2.3 + 1.7) * 0.5) * shake * CAM.maxShakeOffset);
    cam.position.y += (Math.sin(t * 1.3 + 4.1) + Math.sin(t * 2.9) * 0.5) * shake * CAM.maxShakeOffset;

    // Stepped no coarser than 30 Hz: a long frame must not fling the spring.
    const h = Math.min(dt, 1 / 30);
    this.kickVel.addScaledVector(this.kickAt, -CAM.kickStiffness * h).multiplyScalar(Math.exp(-CAM.kickDamping * h));
    this.kickAt.addScaledVector(this.kickVel, h).clampLength(0, CAM.maxKick);
    cam.position.add(this.kickAt);

    this.tmp.copy(cam.position).add(this.forward);
    cam.lookAt(this.tmp);
    cam.rotateZ((Math.sin(t * 0.9 + 2.2) + Math.sin(t * 1.9) * 0.5) * shake * CAM.maxShakeRoll);

    const zoomed = this._mode === 'ads' || this._mode === 'scope1' || this._mode === 'scope2';
    this.fovNow.to(this.targetFov(), CAM.modeResponse, dt);
    this.fovBoost.to(sprinting && !zoomed ? CAM.sprintFovBoost : 0, CAM.sprintFovResponse, dt);
    this.fovKick = damp(this.fovKick, 0, CAM.fovKickSharpness, dt);
    const fov = this.fovNow.x + this.fovBoost.x - this.fovKick;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
