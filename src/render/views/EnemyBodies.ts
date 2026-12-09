/**
 * The enemies' bodies: the elites (the Brute and the Gatekeeper) and the humanoids (the Grunt,
 * Slinger, Hex Wisp, the veterans, the robots and the Duel bosses' stages). Their models load by
 * distance, and so does this code: it rides with the deferred world views (lateViews.ts), which
 * load once play has started. The dummies, projectiles and the fallback stay in EnemyViews.ts.
 */
import * as THREE from 'three';
import type { AssetLoader, ModelInstance } from '../../assets/AssetLoader';
import type { EnemyDef, EnemyMoveDef } from '../../content/enemies';
import { TICK_HZ } from '../../content/tuning';
import type { Entity } from '../../sim/entity';
import { Animator, ENTRY_FADE } from '../anim/Animator';
import { CAST_PEAKS, LIBRARY_CAST_PEAKS, castClipTime, isCastClip } from '../anim/castTiming';
import { HitReaction } from '../fx/HitReaction';
import { glowTexture } from '../fx/textures';
import { BodyGlow } from './BodyGlow';
import { SINK_DEPTH, attackClipTime, fitToBody, glowStatusOf, growToStage, isHumanoidModel, modelSize, sinkFor, stageOf, type EntityView, type HumanoidModel } from './EnemyViews';
import { placeEntity } from './interp';

/**
 * Where the blow lands in each Brute clip (fraction of the clip), checked by eye scrubbing the
 * clips side-on: the punch is an overhead hammer that comes down between 0.50 and 0.52; the kick's
 * leg is fully out from 0.45 to 0.50.
 */
const BRUTE_CONTACT: Record<string, number> = { punch: 0.52, kick: 0.47 };
/** The Brute's enemy moves blend in over 6 ticks (its wind-ups are long; no need to snap). */
const BRUTE_FADE = 6 / TICK_HZ;

/** The elites drawn by EliteView: their model key, clip timing and walking pace. */
export type EliteModel = 'brute' | 'gatekeeper';
interface EliteLook {
  /** Where the blow lands in each attack clip (fraction of the clip). */
  contact: Record<string, number>;
  /**
   * Per move id: where the wind-up starts in its clip (fraction of the way to contact). A string's
   * follow-up hits start part-way in, so each reads as a new, shorter blow rather than a full replay.
   */
  from?: Record<string, number>;
  /** Ground speed (m/s) of the walk and run clips at time scale 1, and where walking turns to running. */
  walk: number;
  run: number;
  runAbove: number;
}
const ELITES: Record<EliteModel, EliteLook> = {
  brute: { contact: BRUTE_CONTACT, walk: 1.4, run: 3.4, runAbove: 2.2 },
  /**
   * The Gatekeeper: sproto-shooter's `monster`, whose only attack clip is `smash` (the shooter's
   * contact frame: 24 of 54). Every move plays it: `smash` and `ground_wave` (the unblockable, which
   * also rears back and drives down like the Brute's slam) from the top, the 3-hit `string` from a
   * little in and its follow-ups from halfway, so the chain reads as three quick chops. Paces from
   * the shooter (0.648 and 1.623 m/s per metre of height) at 3.2 m.
   */
  gatekeeper: { contact: { smash: 24 / 54 }, from: { string: 0.15, string2: 0.45, string3: 0.4 }, walk: 2.07, run: 5.2, runAbove: 3.4 },
};

/**
 * The elites (plan §4.9). The Thornwood Brute: the shooter's `sproto_monster`, fitted to the 2.4 m
 * body. Its punch and kick clips are scrubbed from the move's tick counter; the slam (no clip of its
 * own) reuses the punch with a procedural rear-back and drive-down so the unblockable reads by pose
 * too. The Gatekeeper (M4) is the same view on the shooter's `monster` (see ELITES).
 */
export class BruteView implements EntityView {
  readonly root = new THREE.Group();
  readonly height: number;
  /** Lean and recoil pivot at the feet. */
  private readonly body = new THREE.Group();
  private readonly glow = new BodyGlow();
  private model: ModelInstance | null = null;
  private animator: Animator | null = null;
  /** Elites are heavy: the same blow moves them less. */
  private readonly reaction = new HitReaction(0.8);
  private lean = 0;
  private disposed = false;
  private readonly look: EliteLook;
  /** How much bigger than its model's authored size it is drawn: the stride and the sink grow with it. */
  private readonly size: number;

  constructor(assets: AssetLoader, readonly def: EnemyDef, readonly kind: EliteModel = 'brute') {
    this.height = def.body.height;
    this.look = ELITES[kind];
    this.size = modelSize(kind, def);
    this.root.add(this.body, this.glow.glint);
    this.glow.glint.position.set(0, this.height * 0.86, 0.35 * this.size);
    void assets.instance(kind).then((m) => {
      if (this.disposed) {
        m.dispose();
        return;
      }
      fitToBody(m, kind, def);
      this.model = m;
      this.glow.adopt(m.root);
      this.body.add(m.root);
      this.animator = new Animator(m.root, m.clips);
    });
  }

  /** The debug clip viewer and QA poke at this. */
  get clips(): string[] {
    return this.animator?.clipNames ?? [];
  }

  telegraph(move: EnemyMoveDef | undefined, unblockable: boolean, ticks: number): void {
    void move;
    this.glow.telegraph(unblockable, ticks / TICK_HZ);
  }

  flinch(from: { x: number; z: number }, heavy: boolean, force = 1): void {
    this.glow.hit();
    // Elites shrug off hitstun (plan §4.2): the flinch is all the reaction a light hit gets.
    this.reaction.hit(from, this.root.position, this.root.rotation.y, heavy, force);
  }

  reel(): void {
    this.reaction.lurch();
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    const a = e.combat?.action ?? null;
    const anim = this.animator;
    let lean = 0;
    let sink = 0;
    if (a?.kind === 'attack') {
      const mv = this.def.moves.find((m) => m.id === a.move);
      if (mv) {
        if (mv.charge) {
          // A rush (the Shooter bosses on these models): braced through the wind-up, then running flat out.
          if (a.t < mv.windup) {
            anim?.scrub('walk', 0, 0.2);
            lean = -0.14 * (a.t / mv.windup);
          } else if (a.t < mv.windup + mv.active) {
            anim?.loop(anim.has('run') ? 'run' : 'walk', 1.5);
            lean = 0.2;
          } else if (anim?.has('idle')) anim.loop('idle');
        } else if (mv.noHit) {
          // A roar has no clip on these rigs: it rears back, shaking.
          if (anim?.has('idle')) anim.loop('idle', 2.2);
          const u = Math.min(1, a.t / Math.max(1, mv.windup));
          lean = a.t < mv.windup + mv.active ? -0.26 * u + 0.03 * Math.sin((a.t / TICK_HZ) * 38) : 0;
        } else if (anim && mv.clip && anim.has(mv.clip)) {
          const d = anim.duration(mv.clip);
          const c = this.look.contact[mv.clip] ?? 0.5;
          const from = (this.look.from?.[mv.id] ?? 0) * c * d;
          anim.scrub(mv.clip, from + attackClipTime(mv, a.t, d - from, (c * d - from) / Math.max(1e-3, d - from)), BRUTE_FADE);
        }
        if (mv.unblockable) {
          // Rear back through the wind-up, drive down on the active frames, settle in recovery.
          lean = a.t < mv.windup ? -0.24 * (a.t / mv.windup) : 0.3 * Math.max(0, 1 - (a.t - mv.windup) / (mv.active + 12));
        }
        if (a.t >= mv.windup) this.glow.endTelegraph();
      }
    } else {
      this.glow.endTelegraph();
      // A rig without an idle holds the walk's first frame instead.
      const idle = (timeScale = 1) => {
        if (anim?.has('idle')) anim.loop('idle', timeScale);
        else anim?.scrub('walk', 0, 0.2);
      };
      if (a?.kind === 'dead') {
        if (anim?.has('idle')) anim.scrub('idle', 0, 0.2);
        else anim?.scrub('walk', 0, 0.2);
        lean = -0.35 * Math.min(1, a.t / 20);
        sink = sinkFor(a.t);
      } else if (a?.kind === 'stagger') {
        // Poise broken: reel back and sway, the idle slowed to a stagger.
        idle(0.35);
        lean = a.reason === 'parried' ? -0.36 + 0.1 * Math.sin((a.t / TICK_HZ) * 11) : -0.2 + 0.07 * Math.sin((a.t / TICK_HZ) * 7);
      } else if (a?.kind === 'hitstun') {
        idle(0.5);
        lean = -0.12 * Math.max(0, 1 - a.t / Math.max(1, a.dur));
      } else if (anim) {
        const speed = Math.hypot(e.tf.vel.x, e.tf.vel.z);
        // A longer leg covers more ground per step: the clips' paces grow with the body, so feet don't slide.
        const { walk, run, runAbove } = this.look;
        const s = this.size;
        if (speed < 0.3) idle();
        else if (speed < runAbove * s || !anim.has('run')) anim.loop('walk', Math.min(1.6, Math.max(0.35, speed / (walk * s))));
        else anim.loop('run', Math.min(1.5, Math.max(0.5, speed / (run * s))));
      }
    }
    this.lean += (lean - this.lean) * (1 - Math.exp(-14 * dt));
    this.reaction.update(dt);
    this.reaction.apply(this.body, this.lean);
    // The Shooter's bosses on these models stand bigger each phase.
    growToStage(this.body, e, this.def, dt, !this.model);
    this.body.position.y = -sink * SINK_DEPTH * this.size;
    this.glow.setOpacity(1 - sink);
    this.root.visible = sink < 1;
    this.glow.setStatus(glowStatusOf(e));
    this.glow.update(dt);
    // Frozen (plan §4.7): the pose holds wherever the freeze caught it.
    if (a?.kind !== 'frozen') anim?.update(dt);
  }

  dispose(): void {
    this.disposed = true;
    this.animator?.dispose();
    this.glow.dispose();
    this.model?.dispose();
    this.root.removeFromParent();
  }
}

/** Their idle resting glow: the Hex Wisp is a caster spirit, so it glows purple (plan §4.9). */
const WISP_EMISSIVE = 0x3a1060;
/** Wisp bob: amplitude (m) and rate (rad/s). */
const BOB = { amp: 0.07, rate: 2.3 };
/** Leap arc height per metre of leap (a 5.5 m leap peaks about 0.8 m up). */
const LEAP_LIFT = 0.15;
/** Humanoids fall over with `defeat` before they sink, so the sink waits longer than the Brute's. */
const HUMANOID_SINK_DELAY = 70;

/**
 * Grunt, Slinger and Hex Wisp (plan §4.9): 24-joint rigs with duel's clip set. Attacks scrub their
 * move's `cast` / `cast_big` clip so the hand's release lands on the last wind-up tick (the hit or
 * the shot); the Grunt's leap jumps an arc through its active ticks. Hitstun plays `hit`, a poise
 * break `stun`, death `defeat`; Frozen holds the pose. The Wisp floats `hover` m up with a soft
 * bob and a purple glow, and glides on its idle clip instead of running.
 */
export class HumanoidEnemyView implements EntityView {
  readonly root = new THREE.Group();
  readonly height: number;
  /** Lean, recoil and hover pivot at the feet. */
  private readonly body = new THREE.Group();
  private readonly glow = new BodyGlow();
  private readonly hover: number;
  private peaks;
  private readonly floatGlow: THREE.Sprite | null = null;
  private model: ModelInstance | null = null;
  private animator: Animator | null = null;
  /** A staged enemy's models (stage 1 first), the stage drawn and the one being fetched (-1: none yet). */
  private readonly stages: readonly HumanoidModel[] | null;
  private stage = -1;
  private wanted = -1;
  private readonly reaction = new HitReaction();
  private lean = 0;
  private time = Math.random() * 10;
  private disposed = false;
  /** How much bigger than its model's authored size it is drawn: the stride and the sink grow with it. */
  private readonly size: number;
  /** A carried pumpkin, worn on the head until a hit knocks it off. Shared mesh, one material. */
  private readonly pumpkin = new THREE.Mesh(pumpkinGeo(), pumpkinMat());

  constructor(private readonly assets: AssetLoader, readonly def: EnemyDef, readonly kind: HumanoidModel) {
    this.hover = def.hover ?? 0;
    this.height = def.body.height + this.hover;
    this.size = modelSize(kind, def);
    this.peaks = CAST_PEAKS[kind] ?? LIBRARY_CAST_PEAKS;
    this.pumpkin.position.set(0, this.height * 0.96, 0.08 * this.size);
    this.pumpkin.castShadow = true;
    this.pumpkin.visible = false;
    this.root.add(this.body, this.glow.glint, this.pumpkin);
    this.glow.glint.position.set(0, this.height * 0.88, 0.25 * this.size);
    if (kind === 'wisp') {
      // A soft purple pool of light under it, so the hover gap reads.
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x9a4aff, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
      g.scale.set(1.4 * this.size, 0.5 * this.size, 1);
      g.position.y = 0.12;
      this.root.add(g);
      this.floatGlow = g;
    }
    const staged = def.stageScale && def.stageModels?.every(isHumanoidModel) ? (def.stageModels as readonly HumanoidModel[]) : null;
    this.stages = staged;
    // Every stage is fetched up front, so the change in the middle of a fight has nothing to wait for.
    if (staged) for (const key of staged) void assets.template(key);
    else this.show(kind, 0);
  }

  /** Draw `key` (a staged enemy's `stage`): the model before it goes when this one has arrived. */
  private show(key: HumanoidModel, stage: number): void {
    this.wanted = stage;
    void this.assets.instance(key).then((m) => {
      if (this.disposed || this.wanted !== stage) {
        m.dispose();
        return;
      }
      const evolved = !!this.model;
      this.animator?.dispose();
      this.glow.release();
      this.model?.dispose();
      fitToBody(m, key, this.def);
      this.model = m;
      this.stage = stage;
      this.peaks = CAST_PEAKS[key] ?? LIBRARY_CAST_PEAKS;
      this.glow.adopt(m.root, key === 'wisp' ? WISP_EMISSIVE : undefined);
      this.body.add(m.root);
      this.animator = new Animator(m.root, m.clips);
      // The new stage arrives in a flash.
      if (evolved) this.glow.hit();
    });
  }

  get clips(): string[] {
    return this.animator?.clipNames ?? [];
  }

  /** The stage drawn (0-based; -1 until its model arrives). QA reads this. */
  get shownStage(): number {
    return this.stage;
  }

  telegraph(_move: EnemyMoveDef | undefined, unblockable: boolean, ticks: number): void {
    this.glow.telegraph(unblockable, ticks / TICK_HZ);
  }

  flinch(from: { x: number; z: number }, heavy: boolean): void {
    this.glow.hit();
    this.reaction.hit(from, this.root.position, this.root.rotation.y, heavy);
  }

  reel(): void {
    this.reaction.lurch();
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    this.root.visible = !e.brain?.held;
    this.pumpkin.visible = !!e.brain?.carry && !e.brain.held;
    const a = e.combat?.action ?? null;
    if (this.stages) {
      // A dying body keeps the stage it died in (its health is gone, its phase is not).
      const stage = a?.kind === 'dead' && this.wanted >= 0 ? this.wanted : Math.min(this.stages.length - 1, stageOf(e, this.def));
      if (stage !== this.wanted) this.show(this.stages[stage], stage);
      growToStage(this.body, e, this.def, dt, this.stage < 0);
    }
    const anim = this.animator;
    const frozen = a?.kind === 'frozen';
    let lean = 0;
    let sink = 0;
    let lift = 0;
    if (a?.kind === 'attack') {
      const mv = this.def.moves.find((m) => m.id === a.move);
      if (mv) {
        const leaping = !!mv.leap && a.t >= mv.windup && a.t < mv.windup + mv.active;
        if (leaping) {
          const u = (a.t - mv.windup + alpha) / Math.max(1, mv.active);
          lift = Math.sin(Math.min(1, u) * Math.PI) * LEAP_LIFT * mv.leap!.distance;
          anim?.scrub('jump', Math.min(1, u) * anim.duration('jump'), ENTRY_FADE);
        } else if (anim && mv.charge && mv.clip && anim.has(mv.clip)) {
          // A rush: crouched on the clip's first frame through the wind-up, then running flat out.
          if (a.t < mv.windup) anim.scrub(mv.clip, 0, ENTRY_FADE * 1.5);
          else if (a.t < mv.windup + mv.active) anim.loop(mv.clip, 1.5);
          else anim.loop('idle');
        } else if (anim && isCastClip(mv.clip) && anim.has(mv.clip)) {
          anim.scrub(mv.clip, castClipTime(this.peaks, mv.clip, a.t, mv.windup, mv.active + mv.recovery), ENTRY_FADE * 1.5);
        } else if (anim && mv.clip && anim.has(mv.clip)) {
          anim.scrub(mv.clip, attackClipTime(mv, a.t, anim.duration(mv.clip), 0.5), ENTRY_FADE * 1.5);
        }
        // Melee moves rear back through the wind-up and lunge into the blow.
        if (mv.charge) lean = a.t < mv.windup ? -0.1 * (a.t / mv.windup) : a.t < mv.windup + mv.active ? 0.22 : 0;
        else if (!mv.projectile && !mv.area && !mv.leap) lean = a.t < mv.windup ? -0.12 * (a.t / mv.windup) : 0.16 * Math.max(0, 1 - (a.t - mv.windup) / (mv.active + 10));
        if (a.t >= mv.windup) this.glow.endTelegraph();
      }
    } else {
      this.glow.endTelegraph();
      if (a?.kind === 'dead') {
        anim?.scrub('defeat', a.t / TICK_HZ, 0.12);
        // The robots have no `defeat` clip: they topple back instead.
        if (anim && !anim.has('defeat')) lean = -0.5 * Math.min(1, a.t / 24);
        sink = sinkFor(a.t, HUMANOID_SINK_DELAY);
      } else if (a?.kind === 'stagger') {
        const d = anim?.duration('stun') ?? 0;
        anim?.scrub('stun', d > 0 ? (a.t / TICK_HZ) % d : 0, 0.08);
        // The robots have no `stun` clip: they reel back and sway instead.
        if (anim && !anim.has('stun')) lean = -0.22 + 0.07 * Math.sin((a.t / TICK_HZ) * 7);
        // Parried: thrown further back on its heels than any other stagger.
        if (a.reason === 'parried') lean -= 0.16;
      } else if (a?.kind === 'hitstun') {
        anim?.scrub('hit', (Math.min(a.t, a.dur) / Math.max(1, a.dur)) * (anim?.duration('hit') ?? 0), 0.06);
        // Nor a `hit` clip: a short rock back on their heels.
        if (anim && !anim.has('hit')) lean = -0.16 * Math.max(0, 1 - a.t / Math.max(1, a.dur));
        // A knockdown (Blast) throws the body back on top of the flinch.
        if (a.knockdown) lean = -0.55 * Math.sin(Math.min(1, a.t / Math.max(1, a.dur)) * Math.PI);
      } else if (!frozen && anim) {
        const speed = Math.hypot(e.tf.vel.x, e.tf.vel.z);
        if (this.kind === 'wisp') {
          // Floating casters glide: idle, tipped into the direction of travel.
          anim.loop('idle');
          lean = Math.min(0.25, speed * 0.05);
        } else {
          // Enemies keep facing their target while they circle and backstep: legs follow velocity vs facing.
          const sy = Math.sin(e.tf.yaw), cy = Math.cos(e.tf.yaw);
          const { x: vx, z: vz } = e.tf.vel;
          // A longer leg covers more ground per step: the clips play slower on a bigger body, so feet don't slide.
          const s = this.size;
          anim.locomotion({ grounded: true, speed: speed / s, sprinting: false, minRate: s > 1 ? 0.25 : undefined, strafe: { x: (-cy * vx + sy * vz) / s, z: (sy * vx + cy * vz) / s } });
        }
      }
    }
    if (!frozen) {
      this.time += dt;
      this.lean += (lean - this.lean) * (1 - Math.exp(-14 * dt));
      this.reaction.update(dt);
    }
    const bob = this.hover > 0 && a?.kind !== 'dead' ? Math.sin(this.time * BOB.rate) * BOB.amp * this.size : 0;
    this.reaction.apply(this.body, this.lean);
    this.body.position.y = this.hover + bob + lift - sink * SINK_DEPTH * this.size;
    this.glow.setOpacity(1 - sink);
    if (this.floatGlow) this.floatGlow.material.opacity = 0.45 * (1 - sink) * (0.85 + 0.15 * Math.sin(this.time * BOB.rate * 2));
    this.root.visible = sink < 1;
    this.glow.setStatus(glowStatusOf(e));
    this.glow.update(dt);
    // Frozen (plan §4.7): the pose holds wherever the freeze caught it.
    if (!frozen) anim?.update(dt);
  }

  dispose(): void {
    this.disposed = true;
    this.animator?.dispose();
    this.glow.dispose();
    this.floatGlow?.material.dispose();
    this.model?.dispose();
    this.root.removeFromParent();
  }
}

let pumpkinGeometry: THREE.SphereGeometry | null = null;
let pumpkinMaterial: THREE.MeshStandardMaterial | null = null;
const pumpkinGeo = () => (pumpkinGeometry ??= new THREE.SphereGeometry(0.22, 8, 6));
const pumpkinMat = () => (pumpkinMaterial ??= new THREE.MeshStandardMaterial({ color: 0xe07020, roughness: 0.7 }));
