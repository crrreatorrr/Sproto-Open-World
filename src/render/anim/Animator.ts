import * as THREE from 'three';
import { MOVE, TICK_HZ } from '../../content/tuning';
import { clipHalves, rootBone } from '../../assets/rig';

/** Speed (m/s) at which the run clip plays at its authored rate. */
const RUN_CLIP_SPEED = MOVE.runSpeed;
const UP = new THREE.Vector3(0, 1, 0);
const PITCH_AXIS = new THREE.Vector3(1, 0, 0);
const WALK_CLIP_SPEED = 1.8;
const JUMP_SPEED = Math.sqrt(2 * MOVE.gravity * MOVE.jumpHeight);
/** Locomotion crossfades (idle, run, jump, strafes). */
export const LOCO_FADE = 0.16;
/** Combat entries crossfade over 4 ticks (plan §4.2: combo heavy and riposte enter mid-clip). */
export const ENTRY_FADE = 4 / 60;
/** The free-running locomotion loops whose phase footsteps follow (`locomotionPhase`). */
const LOCOMOTION_LOOPS: ReadonlySet<string> = new Set(['walk', 'run', 'run_back', 'strafe_l', 'strafe_r']);

export interface LocomotionPose {
  grounded: boolean;
  /** Player clips have an airborne section and an impact section (classes/locomotion.mjs). */
  verticalSpeed?: number;
  landedTicks?: number;
  /** Planar speed (m/s). */
  speed: number;
  sprinting: boolean;
  /** The slowest the legs may play (default 0.55): a giant's long stride covers its ground slowly. */
  minRate?: number;
  /**
   * Locked on and not sprinting: the body keeps facing the target, so the legs follow the
   * velocity relative to facing (strafe_l / strafe_r / run_back / run). Local velocity, m/s:
   * x = right, z = forward.
   */
  strafe?: { x: number; z: number };
}

/**
 * Plays a rigged character's clips from sim state (plan §4.2). One clip is "current" at full
 * weight; switching crossfades from whatever is current. Two kinds of clip:
 *
 * - free-running (locomotion): the mixer advances them, at a rate that follows ground speed;
 * - scrubbed (every combat action): the action is paused and its time is set from the sim's tick
 *   counter every frame, so the pose is the frame data. Hit-stop needs nothing special: the sim's
 *   counter stops, so the pose holds.
 *
 * The debug clip viewer's one-shot clips sit on top of both until they finish.
 *
 * An upper-body layer (spells, plan §4.4) can be laid over the base state: while it is on, the
 * base state plays only the legs half of its clip and the overlay plays only the arms half of its
 * own (assets/rig.ts clipHalves), so the legs keep walking while the arms cast. Switching in and
 * out fades both layers over the same time, so every bone's weights always sum to 1 and nothing
 * blends toward the bind pose.
 */
export class Animator {
  readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  /** The base state's clip name (`current` may be its legs half). */
  private currentName: string | null = null;
  private oneShot: THREE.AnimationAction | null = null;
  /** Upper-body overlay action, and whether the base state is split to its legs half. */
  private upperAction: THREE.AnimationAction | null = null;
  private upperName: string | null = null;
  private split = false;
  private readonly halves = new Map<string, THREE.AnimationAction>();
  /** The resting copy of a clip that has been started over while it was showing. */
  private readonly twins = new Map<string, THREE.AnimationAction>();

  private readonly hips?: THREE.Bone;
  private readonly spine?: THREE.Object3D;
  private strideYaw = 0;
  private carryPitch = 0;
  private targetYaw = 0;
  private readonly turn = new THREE.Quaternion();
  private readonly baseHip = new THREE.Quaternion();
  private readonly baseSpine = new THREE.Quaternion();

  constructor(root: THREE.Object3D, clips: readonly THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const c of clips) this.actions.set(c.name, this.mixer.clipAction(c));
    if (this.has('walk')) {
      this.hips = rootBone(root) ?? undefined;
      this.spine = this.hips?.children.find(b => /spine/i.test(b.name));
    }
    this.mixer.addEventListener('finished', (e) => {
      // The next state call crossfades out of it (it stays `current` until then).
      if (e.action === this.oneShot) this.oneShot = null;
    });
  }

  get clipNames(): string[] {
    return [...this.actions.keys()];
  }

  has(name: string): boolean {
    return this.actions.has(name);
  }

  /** Clip length in seconds (0 if the clip is missing). */
  duration(name: string): number {
    return this.actions.get(name)?.getClip().duration ?? 0;
  }

  /** The current clip's name (the one at full weight, or fading in). */
  get currentClip(): string | null {
    return this.currentName;
  }

  /** The upper-body overlay's clip, or null when the whole body plays the base state. */
  get upperClip(): string | null {
    return this.upperName;
  }

  /** A debug one-shot is playing over the sim-driven state. */
  get overridden(): boolean {
    return this.oneShot !== null;
  }

  /** Play a clip once over everything (the debug clip viewer); hands back to the state when done. */
  playOnce(name: string): boolean {
    const a = this.actions.get(name);
    if (!a) return false;
    this.oneShot = null;
    this.upperOff(LOCO_FADE * 0.5);
    this.enter(a, LOCO_FADE * 0.5, true);
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.timeScale = 1;
    this.oneShot = a;
    return true;
  }

  /**
   * Show a clip at an exact time (seconds), paused: the sim's tick counter drives it. Entering a
   * new clip crossfades over `fade`; so does `restart`, which starts over the clip already showing.
   * Returns false if the clip is missing or a one-shot covers it.
   */
  scrub(name: string, time: number, fade = ENTRY_FADE, restart = false): boolean {
    if (this.oneShot) return false;
    if (restart) this.swapTwin(name);
    const a = this.resolve(name);
    if (!a) return false;
    this.enter(a, fade);
    a.paused = true;
    const d = a.getClip().duration;
    a.time = Math.min(Math.max(0, time), Math.max(0, d - 1e-4));
    return true;
  }

  /** Free-run a clip (locomotion). `once` clamps on the last frame (jump). */
  loop(name: string, timeScale = 1, fade = LOCO_FADE, once = false): boolean {
    if (this.oneShot) return false;
    const a = this.resolve(name);
    if (!a) return false;
    if (this.enter(a, fade)) {
      a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      a.clampWhenFinished = once;
    }
    a.paused = false;
    a.timeScale = timeScale;
    return true;
  }

  /** All player gaits start on the same foot. Keep phase, even across unequal cycle lengths. */
  locomotion(pose: LocomotionPose): void {
    if (this.oneShot) return;
    const player = pose.verticalSpeed !== undefined && this.has('walk');
    this.targetYaw = 0;
    if (!pose.grounded) {
      // A ledge starts in descent. On a long fall hold the extended pose until impact.
      if (player) {
        const air = THREE.MathUtils.clamp(0.5 - pose.verticalSpeed! / (2 * JUMP_SPEED), 0, 1);
        this.scrub('jump', air * this.duration('jump') * 0.75, 0.075);
      } else this.loop('jump', 1, LOCO_FADE, true);
      return;
    }
    if (player && this.currentName === 'jump') {
      const elapsed = (pose.landedTicks ?? TICK_HZ) / TICK_HZ;
      // A moving landing rejoins the stride sooner than a standing landing.
      if (elapsed < (pose.speed > 2 ? 0.07 : 0.17)) {
        this.scrub('jump', this.duration('jump') * 0.75 + elapsed);
        return;
      }
    }
    const idleBelow = player ? (this.currentName === 'idle' ? 0.42 : 0.3) : 0.35;
    if (pose.speed <= idleBelow) {
      this.loop('idle', 1, player ? 0.11 : LOCO_FADE);
      return;
    }
    let clip = 'run';
    const s = pose.strafe;
    if (s && !pose.sprinting) {
      // A dead band either side of the diagonal prevents rapid clip swaps on a stick.
      const wasSide = this.currentName === 'strafe_l' || this.currentName === 'strafe_r';
      const margin = player ? (wasSide ? 1.14 : 0.88) : 1;
      if (Math.abs(s.z) >= Math.abs(s.x) * margin) clip = s.z >= 0 ? 'run' : 'run_back';
      else clip = s.x >= 0 ? 'strafe_r' : 'strafe_l';
      if (!this.has(clip)) clip = 'run';
      if (player && (s.x || s.z)) {
        // The velocity is right-positive, while the rig faces +Z with +X to its left.
        // Rotate the chosen gait by the remaining angle on diagonal stick input.
        const axis = clip === 'run_back' ? Math.PI : clip === 'strafe_l' ? Math.PI / 2 : clip === 'strafe_r' ? -Math.PI / 2 : 0;
        const delta = Math.atan2(-s.x, s.z) - axis;
        this.targetYaw = Math.atan2(Math.sin(delta), Math.cos(delta));
      }
    }
    if (player && clip === 'run' && pose.speed < (this.currentName === 'walk' ? 2.95 : 2.55)) clip = 'walk';
    const speed = clip === 'walk' ? WALK_CLIP_SPEED : RUN_CLIP_SPEED;
    const scale = THREE.MathUtils.clamp(pose.speed / speed, pose.minRate ?? (player ? 0 : 0.55), player ? 1.68 : 1.6);
    const prior = player && this.currentName !== clip ? this.locomotionPhase() : null;
    if (this.loop(clip, scale, player ? 0.1 : LOCO_FADE) && prior && this.current) {
      this.current.time = prior.phase * this.current.getClip().duration;
    }
  }

  /**
   * Where the legs are in the free-running locomotion loop (walk, run, run_back, strafe_l, strafe_r), for
   * footsteps (docs/audio/SOUND_ARCHITECTURE.md §3.12): `phase` is the loop's time over its length
   * (0..1), `rate` its playback rate. Null when no locomotion loop is the base state (idle, jump, a
   * scrubbed combat clip) or a debug one-shot covers it.
   */
  locomotionPhase(): { clip: string; phase: number; rate: number } | null {
    const a = this.current;
    const clip = this.currentName;
    if (!a || !clip || this.oneShot || a.paused || !LOCOMOTION_LOOPS.has(clip)) return null;
    const d = a.getClip().duration;
    if (!(d > 0)) return null;
    const t = a.time % d;
    return { clip, phase: (t < 0 ? t + d : t) / d, rate: a.timeScale };
  }

  /**
   * Show `name`'s upper half at `time` (seconds, paused: the sim drives it) over the base state,
   * which drops to its legs half. Returns false if the clip is missing or a one-shot covers it.
   */
  upper(name: string, time: number, fade = ENTRY_FADE, restart = false): boolean {
    if (this.oneShot) return false;
    if (restart) this.swapTwin(name);
    const full = this.actions.get(name);
    if (!full) return false;
    const a = this.half(full, 'upper');
    if (a !== this.upperAction) {
      a.reset();
      a.setEffectiveWeight(1);
      // Cast straight into another cast: the arms crossfade between the two overlays.
      this.upperAction?.fadeOut(fade);
      a.fadeIn(fade);
      a.play();
      this.upperAction = a;
      this.upperName = name;
      if (!this.split) {
        this.split = true;
        this.rebase(fade);
      }
    }
    a.paused = true;
    a.time = Math.min(Math.max(0, time), Math.max(0, full.getClip().duration - 1e-4));
    return true;
  }

  /** Hand the arms back to the base state (no-op when no overlay is on). */
  upperOff(fade = LOCO_FADE): void {
    if (!this.upperAction) return;
    this.upperAction.fadeOut(fade);
    this.upperAction = null;
    this.upperName = null;
    this.split = false;
    this.rebase(fade);
  }

  /** Advance fades and free-running clips. */
  update(dt: number): void {
    const { hips, spine } = this;
    // Three skips writes for unchanged tracks. Remove last frame's corrective
    // rotation before sampling, including when the player stops or attacks.
    if (hips && spine && (this.strideYaw || this.carryPitch)) {
      hips.quaternion.copy(this.baseHip);
      spine.quaternion.copy(this.baseSpine);
    }
    this.mixer.update(dt);
    if (!hips || !spine) return;
    if (!this.currentName || this.oneShot || !LOCOMOTION_LOOPS.has(this.currentName)) {
      this.strideYaw = this.targetYaw = 0;
    } else {
      this.strideYaw = THREE.MathUtils.damp(this.strideYaw, this.targetYaw, 24, dt);
      if (Math.abs(this.strideYaw) < 1e-5) this.strideYaw = 0;
    }
    // The gun layer replaces the running spine with a standing pose.
    // Follow both action fades so the lean releases into idle and ADS.
    let carry = 0, incline = 0;
    for (const action of this.halves.values()) {
      if (!action.enabled || !action.isScheduled()) continue;
      const weight = action.getEffectiveWeight();
      switch (action.getClip().name) {
        case 'hold|upper':
        case 'hold_1h|upper':
          carry += weight;
          break;
        case 'run|lower':
          incline += 0.22 * weight;
          break;
        case 'strafe_l|lower':
        case 'strafe_r|lower':
          incline += 0.125 * weight;
          break;
      }
    }
    this.carryPitch = Math.min(1, carry) * Math.min(0.22, incline);
    if (!this.strideYaw && !this.carryPitch) return;
    // All player armatures are Y-up. Keep the spine's original orientation in
    // the armature so the legs track travel without swinging the gun or staff.
    this.baseHip.copy(hips.quaternion);
    this.baseSpine.copy(spine.quaternion);
    this.turn.setFromAxisAngle(UP, this.strideYaw);
    hips.quaternion.premultiply(this.turn);
    spine.quaternion.copy(hips.quaternion).invert();
    if (this.carryPitch) spine.quaternion.multiply(this.turn.setFromAxisAngle(PITCH_AXIS, this.carryPitch));
    spine.quaternion.multiply(this.baseHip).multiply(this.baseSpine);
  }

  /** One action can't fade into itself: a second copy of the clip takes over from the first. */
  private swapTwin(name: string): void {
    const a = this.actions.get(name);
    if (!a) return;
    const twin = this.twins.get(name) ?? this.mixer.clipAction(a.getClip().clone());
    this.twins.set(name, a);
    this.actions.set(name, twin);
  }

  /** Make `a` current, crossfading out of the old one. Returns true if it changed. */
  private enter(a: THREE.AnimationAction, fade: number, force = false): boolean {
    if (a === this.current && !force) return false;
    const old = this.current;
    a.reset();
    a.setEffectiveWeight(1);
    if (old && old !== a) {
      a.fadeIn(fade);
      old.fadeOut(fade);
    }
    a.play();
    this.current = a;
    this.currentName = a.getClip().name.replace(/\|lower$/, '');
    return true;
  }

  /** The base-state action for a clip: the full clip, or its legs half while the overlay is on. */
  private resolve(name: string): THREE.AnimationAction | undefined {
    const a = this.actions.get(name);
    return a && this.split ? this.half(a, 'lower') : a;
  }

  private half(full: THREE.AnimationAction, part: 'upper' | 'lower'): THREE.AnimationAction {
    const key = `${full.getClip().uuid}|${part}`;
    let a = this.halves.get(key);
    if (!a) {
      a = this.mixer.clipAction(clipHalves(full.getClip())[part]);
      this.halves.set(key, a);
    }
    return a;
  }

  /**
   * The overlay came on or went off: swap the base state between its full clip and its legs half,
   * keeping its time, rate and loop mode so the legs don't skip a step.
   */
  private rebase(fade: number): void {
    const old = this.current;
    const name = this.currentName;
    if (!old || !name) return;
    const next = this.resolve(name);
    if (!next || next === old) return;
    next.reset();
    next.setEffectiveWeight(1);
    next.setLoop(old.loop, old.repetitions);
    next.clampWhenFinished = old.clampWhenFinished;
    next.time = old.time;
    next.timeScale = old.timeScale;
    next.paused = old.paused;
    next.fadeIn(fade);
    old.fadeOut(fade);
    next.play();
    this.current = next;
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
