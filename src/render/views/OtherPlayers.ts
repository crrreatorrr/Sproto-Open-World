import * as THREE from 'three';
import type { AssetLoader, ModelInstance } from '../../assets/AssetLoader';
import type { ModelKey } from '../../assets/manifest';
import { CLASSES } from '../../content/classes';
import { MOUNT } from '../../content/mounts';
import { TICK_HZ } from '../../content/tuning';
import { jumpSpeed } from '../../net/presence/buffer';
import { ANIM, classAt, labelOf } from '../../net/presence/protocol';
import type { Person } from '../../net/presence/room';
import type { Entity } from '../../sim/entity';
import { wading } from '../../world/water/wading';
import { Animator } from '../anim/Animator';
import type { QualityLevel } from '../quality';
import type { EntityView } from './EnemyViews';
import { lerpAngle } from './interp';
import { loadLateViews } from './lateViewModels';

// The whole of it is one deferred chunk: whoever loads this file gets the room, what joins the two, waving and
// the screen "Players nearby" as well.
export { Others } from '../../net/presence/others';
export { PresenceRoom, placeOf } from '../../net/presence/room';
export { poseOf } from '../../net/presence/protocol';
export { Greeting } from '../../app/greeting';
export { SocialCalls } from '../../hub/social';

/**
 * Other real players (src/net/presence): the nearest few, each with the body of their class, walking,
 * running, jumping, or on the bull. A picture and nothing else: they are no entities, nothing collides
 * with them or aims at them, and the sim never hears of them.
 */

/** Most people drawn at once, and how close they must be (m), per graphics quality. */
export const OTHERS_CAP: Readonly<Record<QualityLevel, number>> = { low: 4, medium: 8, high: 12 };
export const OTHERS_REACH: Readonly<Record<QualityLevel, number>> = { low: 40, medium: 55, high: 64 };
/**
 * The draw calls their shadows may cost, spent on the nearest first: whoever casts one is drawn once
 * more for it, a rider with all four parts of the bull. Bodies and shadows together keep to `DRAWS`:
 * the open valley alone takes up to 135 of the game's 200 (tests/e2e/others.mjs), so twelve riders
 * leave nothing for shadows. A place that leaves less (`OthersFrame.spare`) shows fewer people.
 */
const SHADOW_DRAWS: Readonly<Record<QualityLevel, number>> = { low: 0, medium: 5, high: 6 };
const DRAWS = 62;
/** What somebody costs whose body has not come yet, and more on a bull. */
const BODY_DRAWS = 1;
const BULL_DRAWS = 4;
/**
 * How quickly the room for them goes and comes back (draw calls a second): a single heavy frame takes
 * nobody away, and turning round makes nobody blink.
 */
const ROOM_GOES = 120;
const ROOM_COMES = 10;
/**
 * It comes back up to this much less than there is, and the rest of it once there has been more for so long (s):
 * a place that takes a few draw calls more and less in turn makes nobody blink.
 */
const ROOM_LESS = 4;
const ROOM_HOLDS = 5;
/** Somebody drawn already counts as this much nearer, so that two at the same distance do not take turns (m). */
const STAY = 3;

/** Coming and going (s). */
const FADE = 0.25;
/** Nobody stands in the camera's eye: closer than this they fade out (m). */
const EYE = 1.1;
/**
 * How quickly the drawn body follows (1/s): it rounds the corners between two positions. Somebody at the
 * greatest speed that is no jump (`jumpSpeed`) is this much of a second ahead of it, and whoever is
 * further away is somewhere else.
 */
const FOLLOW = 14;
/** For so long after a flight they may be as far ahead as in it: the last steps of a fast landing are still to go (s). */
const LANDS = 0.3;
/** Feet this close to the terrain are put on it: between two positions the ground is not a straight line (m). */
const ON_GROUND = 0.35;
/** How fast somebody comes down of whose jump nothing more is heard (m/s). */
const FALL = 6;
/** How quickly somebody goes down into a fountain's water, as this player does (views/PlayerView.ts; 1/s). */
const SINKS = 16;
/** A name is read this far off, and fades over the last part (m). */
const LABEL_REACH = 25;
/** Beyond this the legs move every second frame (m). */
const FAR_LEGS = 30;
/** A body that is out of the picture by this much is not drawn: its shadow may still reach in (m). */
const OUT_OF_VIEW = 3;
/** The rider's clip follows the speed, as the player's own does (views/PlayerView.ts). */
const RIDE_RATE = { base: 0.6, speed: 6, fade: 0.1 } as const;
const WAVE_FADE = 0.14;
/** The body only has these to do. */
const CLIPS = new Set(['idle', 'walk', 'run', 'jump', 'ride', 'victory']);
/** Compiling a body's fading look waits this long at most: a hidden tab never finishes it. */
const COMPILE_MS = 2500;

export interface OtherPlayersOptions {
  assets: AssetLoader;
  /** Terrain height, null where the ground is not loaded: nobody is drawn there. */
  ground(x: number, z: number): number | null;
  /** How much lower than their feet somebody is drawn who `stands` or jumps there (m): a fountain's floor lies over its water (world/water/WaterMap.ts). */
  sink?(x: number, y: number, z: number, stands: boolean): number;
  /** Compile an object's shader programs against the scene's lights without stalling a frame (render/Renderer.ts). */
  compile?(o: THREE.Object3D): Promise<void>;
}

export interface OthersFrame {
  /** Where the player is. */
  at: { x: number; y: number; z: number };
  camera: THREE.Camera;
  quality: QualityLevel;
  /** The draw calls the rest of the picture leaves for them: the game's 200, less its own. Without it, as many as they ever need. */
  spare?: number;
}

const damp = (from: number, to: number, rate: number, dt: number): number => THREE.MathUtils.damp(from, to, rate, dt);

/* ------------------------------------------------------------------ fading */

/** A copy of a model's material that can be let through dot by dot. */
interface Ghost { material: THREE.Material; shown: { value: number } }

const FADE_GLSL = /* glsl */ `
if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uShown) discard;
`;

function ghostOf(m: THREE.Material): Ghost {
  const material = m.clone(), shown = { value: 1 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uShown = shown;
    shader.fragmentShader = `uniform float uShown;\n${shader.fragmentShader}`.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FADE_GLSL}`);
  };
  // All of a kind share one program, and each keeps its own share shown.
  material.customProgramCacheKey = () => 'sow-other-player';
  return { material, shown };
}

/** The copies that are not in use. Kept, because a program lives only while some material uses it. */
class Ghosts {
  private readonly free = new Map<THREE.Material, Ghost[]>();
  private readonly all: Ghost[] = [];

  take(m: THREE.Material): Ghost {
    const spare = this.free.get(m)?.pop();
    if (spare) return spare;
    const ghost = ghostOf(m);
    this.all.push(ghost);
    return ghost;
  }

  give(m: THREE.Material, ghost: Ghost): void {
    const spare = this.free.get(m);
    if (spare) spare.push(ghost);
    else this.free.set(m, [ghost]);
  }

  dispose(): void {
    for (const g of this.all) g.material.dispose();
  }
}

/** Shows a model whole, in part or not at all. Whole, it is drawn with the materials it came with. */
class Fader {
  private readonly parts: { mesh: THREE.Mesh; own: THREE.Material; ghost: Ghost }[] = [];
  private shown = 1;

  /** Draw calls it costs, and the same again for its shadow. */
  get draws(): number {
    return this.parts.length;
  }

  constructor(root: THREE.Object3D, private readonly ghosts: Ghosts) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !Array.isArray(mesh.material)) this.parts.push({ mesh, own: mesh.material, ghost: ghosts.take(mesh.material) });
    });
  }

  set(shown: number, shadow: boolean): void {
    for (const { mesh, own, ghost } of this.parts) {
      if (shown !== this.shown) mesh.material = shown < 1 ? ghost.material : own;
      ghost.shown.value = shown;
      mesh.castShadow = shadow && shown > 0.5;
    }
    this.shown = shown;
  }

  dispose(): void {
    for (const { mesh, own, ghost } of this.parts) {
      mesh.material = own;
      this.ghosts.give(own, ghost);
    }
  }
}

/* -------------------------------------------------------------------- bull */

/** Somebody's bull: the game's own (views/MountView.ts), told where to run as if it were an entity. */
class Bull {
  private fader: Fader | null = null;
  private sunk = 0;
  private readonly entity = { tf: { pos: { x: 0, y: 0, z: 0 }, prevPos: { x: 0, y: 0, z: 0 }, yaw: 0, prevYaw: 0 }, mount: { speed: 0, fly: undefined as { pitch: number; bank: number } | undefined } };

  constructor(readonly view: EntityView, private readonly ghosts: Ghosts, readonly herd: number) {}

  /** Its model has arrived. */
  get ready(): boolean {
    return this.view.root.children.length > 0;
  }
  get draws(): number {
    return this.fader?.draws ?? 0;
  }
  get saddleLift(): number {
    return this.view.saddleLift ?? 0;
  }
  get tilt(): Readonly<{ pitch: number; roll: number }> {
    return this.view.tilt ?? { pitch: 0, roll: 0 };
  }

  /** `sunk`: how far under `at` it is drawn. */
  update(at: THREE.Vector3, sunk: number, yaw: number, speed: number, fly: { pitch: number; bank: number } | undefined, dt: number): void {
    const { tf, mount } = this.entity;
    tf.pos.x = tf.prevPos.x = at.x;
    tf.pos.y = tf.prevPos.y = at.y;
    tf.pos.z = tf.prevPos.z = at.z;
    tf.yaw = tf.prevYaw = yaw;
    mount.speed = speed;
    mount.fly = fly;
    this.view.update(this.entity as unknown as Entity, 1, dt, 0);
    // The view lets every bull into the water the player's own stands in. This one is somewhere else.
    this.sunk = damp(this.sunk, wading.bull, SINKS, dt);
    this.view.root.position.y += this.sunk - sunk;
  }

  show(shown: number, shadow: boolean): void {
    if (!this.fader && this.ready) this.fader = new Fader(this.view.root, this.ghosts);
    this.fader?.set(shown, shadow);
    this.view.root.visible = shown > 0;
  }

  dispose(): void {
    this.fader?.dispose();
    this.view.dispose();
  }
}

/** The bulls that carry nobody now: making one measures its gaits, so they are used again. */
class Stable {
  private readonly free: Bull[] = [];
  private make: ((assets: AssetLoader) => EntityView) | null = null;
  private asked = false;
  /** Goes up when the bull's file comes after all: the bulls made before it are stand-ins and give way. */
  private herd = 0;
  private readonly stopListening: () => void;

  constructor(private readonly root: THREE.Object3D, private readonly assets: AssetLoader, private readonly ghosts: Ghosts) {
    this.stopListening = assets.onRecovered((key) => {
      if (key !== 'pepe_bull') return;
      this.herd++;
      this.empty();
    });
  }

  isOutdated(bull: Bull): boolean {
    return bull.herd !== this.herd;
  }

  /** A bull, or null while the code that draws one loads. */
  take(): Bull | null {
    const spare = this.free.pop();
    if (spare) return spare;
    if (!this.make) {
      if (!this.asked) {
        this.asked = true;
        void loadLateViews().then((m) => (this.make = m.makeMountView), () => (this.asked = false));
      }
      return null;
    }
    const bull = new Bull(this.make(this.assets), this.ghosts, this.herd);
    this.root.add(bull.view.root);
    return bull;
  }

  give(bull: Bull): void {
    if (this.isOutdated(bull)) return bull.dispose();
    bull.show(0, false);
    this.free.push(bull);
  }

  private empty(): void {
    for (const b of this.free) b.dispose();
    this.free.length = 0;
  }

  dispose(): void {
    this.stopListening();
    this.empty();
  }
}

/* ------------------------------------------------------------------ people */

/** What the figures of one view share. */
interface Shared {
  readonly root: THREE.Group;
  readonly options: OtherPlayersOptions;
  readonly ghosts: Ghosts;
  readonly stable: Stable;
  /** The top of each body, standing (m). */
  readonly tall: Map<ModelKey, number>;
}

/** One person's body. */
class Figure {
  readonly root = new THREE.Group();
  readonly model: ModelKey;
  /** Where their name stands, and what it says. */
  readonly labelAt = new THREE.Vector3();
  label = '';
  /** 0 is gone and 1 is whole. */
  shown = 0;
  leaving = false;
  gone = false;
  /** In the camera's picture, or near enough for its shadow to be. */
  inView = true;
  /** Casts a shadow (`SHADOW_DRAWS`). */
  casts = false;
  private body: ModelInstance | null = null;
  private anim: Animator | null = null;
  private fader: Fader | null = null;
  private head: THREE.Object3D | null = null;
  private headRest = 0;
  private bull: Bull | null = null;
  private bullShown = 0;
  private placed = false;
  private jumps = 0;
  private sinceFlight = Infinity;
  private yaw = 0;
  private legs = 0;
  private rise = 0;
  /** What the last height was off the height of now, when the ground changed under them. */
  private bump = 0;
  private sunk = 0;
  private onTerrain = false;
  /** Nothing more is heard of their jump, and they have come down from it. */
  private down = false;
  private sinceLanding = 1;
  private waving = -1;
  /** Time the legs still have to be moved by, and whether this frame leaves them out. */
  private owed = 0;
  private skip = false;
  private readonly at = new THREE.Vector3();
  private stopListening = (): void => {};

  constructor(readonly person: Person, private readonly shared: Shared) {
    this.model = CLASSES[classAt(person.c)].model;
    this.root.name = 'Other player';
    this.root.visible = false;
    void this.load();
  }

  get riding(): boolean {
    return this.bull !== null;
  }
  get draws(): number {
    return (this.fader?.draws ?? 0) + (this.bull?.draws ?? 0);
  }

  private async load(): Promise<void> {
    const { options, ghosts, tall, root } = this.shared, { assets } = options;
    const body = await assets.instance(this.model, 'later');
    if (this.gone || !body.real) {
      body.dispose();
      // Nobody walks around as a stand-in: the body comes when its file does.
      if (!this.gone) {
        this.stopListening = assets.onRecovered((key) => {
          if (key !== this.model) return;
          this.stopListening();
          void this.load();
        });
      }
      return;
    }
    const fader = new Fader(body.root, ghosts);
    if (!tall.has(this.model)) {
      if (options.compile) {
        fader.set(0, false);
        await Promise.race([options.compile(body.root).catch(() => {}), new Promise((r) => setTimeout(r, COMPILE_MS))]);
      }
      // Measured on the posed body: the bounds of its mesh alone can sit anywhere (assets/AssetLoader.ts).
      body.root.updateMatrixWorld(true);
      tall.set(this.model, new THREE.Box3().setFromObject(body.root, true).max.y);
      if (this.gone) {
        fader.dispose();
        body.dispose();
        return;
      }
    }
    fader.set(0, false);
    body.root.updateMatrixWorld(true);
    body.root.traverse((o) => {
      if (!this.head && (o as THREE.Bone).isBone && /head$/i.test(o.name)) this.head = o;
    });
    this.headRest = this.head?.matrixWorld.elements[13] ?? 0;
    this.body = body;
    this.fader = fader;
    this.anim = new Animator(body.root, body.clips.filter((c) => CLIPS.has(c.name)));
    this.root.add(body.root);
    root.add(this.root);
  }

  /** They wave: the clip plays once, on the arms alone while the legs are busy. False when nobody would see it. */
  wave(): boolean {
    if (!this.anim?.has('victory') || this.leaving || this.shown <= 0) return false;
    this.waving = 0;
    return true;
  }

  update(dt: number, camera: THREE.Vector3, frustum: THREE.Frustum, distance: number): void {
    const now = this.person.now, { anim } = this;
    if (!anim) return;
    const rides = now.anim === ANIM.ride || now.anim === ANIM.fly;
    const { stable } = this.shared;
    if (this.bull && stable.isOutdated(this.bull)) {
      stable.give(this.bull);
      this.bull = null;
    }
    if (rides && !this.bull) this.bull = stable.take();

    // Somewhere else all of a sudden: fade out where they were, then in where they are.
    this.sinceFlight = now.anim === ANIM.fly ? 0 : this.sinceFlight + dt;
    const most = jumpSpeed(this.sinceFlight < LANDS ? ANIM.fly : now.anim);
    const far = Math.hypot(now.x - this.at.x, now.z - this.at.z) > most * (1 / FOLLOW + dt);
    const leaps = this.placed && (now.jumps !== this.jumps || far);
    const wait = rides && !this.bull?.ready;
    const eye = Math.hypot(this.at.x - camera.x, this.at.y + 1 - camera.y, this.at.z - camera.z) < EYE;
    const goal = this.leaving || leaps || wait || eye ? 0 : 1;
    this.shown = THREE.MathUtils.clamp(this.shown + (goal ? dt : -dt) / FADE, 0, 1);
    if (this.leaving && this.shown <= 0) return this.dispose();
    const anew = !this.placed || (leaps && this.shown <= 0);
    if (anew) this.put();
    else if (!leaps) this.follow(dt);
    const sink = this.shared.options.sink?.(this.at.x, this.at.y, this.at.z, this.down || (now.anim !== ANIM.jump && now.anim !== ANIM.fly)) ?? 0;
    this.sunk = anew ? sink : damp(this.sunk, sink, SINKS, dt);

    const speed = leaps ? 0 : now.speed;
    this.legs = damp(this.legs, speed, 10, dt);
    this.rise = damp(this.rise, leaps ? 0 : now.rise, 14, dt);
    this.root.position.copy(this.at);
    this.root.position.y -= this.sunk;
    this.root.rotation.set(0, this.yaw, 0, 'YXZ');
    this.frustumCheck(frustum);
    this.drawBull(rides, dt);
    this.fader!.set(this.shown, this.casts);
    this.root.visible = this.shown > 0 && this.inView;
    if (this.inView) this.move(anim, rides, distance, dt);
    this.nameplate();
  }

  /** Be where they are at once. */
  private put(): void {
    const now = this.person.now;
    this.at.set(now.x, now.y, now.z);
    this.yaw = now.yaw;
    this.jumps = now.jumps;
    this.placed = true;
    this.bump = 0;
    this.legs = now.speed;
    this.down = now.hangs;
    this.at.y = now.hangs ? this.landing() : this.height();
  }

  private follow(dt: number): void {
    const now = this.person.now;
    this.at.x = damp(this.at.x, now.x, FOLLOW, dt);
    this.at.z = damp(this.at.z, now.z, FOLLOW, dt);
    this.yaw = lerpAngle(this.yaw, now.yaw, 1 - Math.exp(-FOLLOW * dt));
    const was = this.onTerrain, before = this.at.y;
    if (now.hangs) {
      const floor = this.landing();
      this.at.y = Math.max(floor, before - FALL * dt);
      this.down = this.at.y <= floor;
      return;
    }
    this.down = false;
    const y = this.height();
    if (!this.onTerrain) {
      this.at.y = damp(before, y, FOLLOW, dt);
      return;
    }
    // From a bridge or out of the air onto the hill: the difference is walked off, not jumped.
    if (!was) this.bump = before - y;
    this.bump = damp(this.bump, 0, 12, dt);
    this.at.y = y + this.bump;
  }

  /** Where a jump ends of which nothing more is heard: on the terrain, or on what it began on, if that is between (a bridge). */
  private landing(): number {
    const { y, stood } = this.person.now, { ground } = this.shared.options;
    const here = ground(this.at.x, this.at.z) ?? y, under = stood && ground(stood.x, stood.z);
    const bridge = stood && under !== null && stood.y - under > ON_GROUND && stood.y <= y ? stood.y : here;
    return Math.min(y, Math.max(here, bridge));
  }

  /** How high they stand: on the terrain when both known places were, or as the two say. */
  private height(): number {
    const { from, to, k, y, anim } = this.person.now, { ground } = this.shared.options;
    this.onTerrain = false;
    if (anim === ANIM.jump || anim === ANIM.fly) return y;
    const here = ground(this.at.x, this.at.z), a = ground(from.x, from.z), b = ground(to.x, to.z);
    if (here === null || a === null || b === null) return y;
    const la = from.y - a, lb = to.y - b;
    if (Math.abs(la) > ON_GROUND || Math.abs(lb) > ON_GROUND) return y;
    this.onTerrain = true;
    return here + la + (lb - la) * k;
  }

  private frustumCheck(frustum: THREE.Frustum): void {
    VIEW_SPHERE.center.set(this.at.x, this.at.y + 1.2, this.at.z);
    VIEW_SPHERE.radius = OUT_OF_VIEW + (this.bull ? 1 : 0);
    this.inView = frustum.intersectsSphere(VIEW_SPHERE);
  }

  private drawBull(rides: boolean, dt: number): void {
    const bull = this.bull;
    if (!bull) return;
    this.bullShown = THREE.MathUtils.clamp(this.bullShown + (rides && bull.ready ? dt : -dt) / FADE, 0, 1);
    if (!rides && this.bullShown <= 0) {
      this.bull = null;
      this.shared.stable.give(bull);
      return;
    }
    const now = this.person.now;
    if (rides) {
      // The rider is drawn before the bull, whose saddle is measured ahead for that (views/MountView.ts).
      this.root.position.y += bull.saddleLift;
      const flies = now.anim === ANIM.fly;
      const fly = flies ? { pitch: Math.atan2(now.rise, Math.max(1, now.speed)), bank: THREE.MathUtils.clamp(-now.turn / MOUNT.fly.turnPerBank, -MOUNT.fly.bankMax, MOUNT.fly.bankMax) } : undefined;
      bull.update(this.at, this.sunk, this.yaw, flies ? Math.hypot(this.legs, this.rise) : this.legs, fly, dt);
      this.root.rotation.x = -bull.tilt.pitch;
      this.root.rotation.z = bull.tilt.roll;
    }
    bull.show(this.inView ? Math.min(this.shown, this.bullShown) : 0, this.casts);
  }

  private move(anim: Animator, rides: boolean, distance: number, dt: number): void {
    const now = this.person.now, legs = now.anim === ANIM.idle ? 0 : this.legs;
    const grounded = now.anim !== ANIM.jump || this.down;
    this.sinceLanding = grounded ? this.sinceLanding + dt : 0;
    const busy = rides || !grounded || legs > 0.4;
    if (this.waving >= 0) this.waving += dt;
    if (this.waving > anim.duration('victory')) this.waving = -1;
    if (this.waving >= 0 && !busy) {
      anim.upperOff(WAVE_FADE);
      anim.scrub('victory', this.waving, WAVE_FADE);
    } else {
      if (rides) anim.loop('ride', RIDE_RATE.base + this.legs / RIDE_RATE.speed, RIDE_RATE.fade);
      else anim.locomotion({ grounded, speed: legs, sprinting: false, verticalSpeed: this.rise, landedTicks: this.sinceLanding * TICK_HZ });
      if (this.waving >= 0) anim.upper('victory', this.waving, WAVE_FADE);
      else anim.upperOff(WAVE_FADE);
    }
    // Far legs move every second frame, by both frames' time.
    this.owed += dt;
    this.skip = distance > FAR_LEGS && !this.skip;
    if (this.skip) return;
    anim.update(this.owed);
    this.owed = 0;
  }

  private nameplate(): void {
    const head = this.head ? this.head.matrixWorld.elements[13] - this.root.matrixWorld.elements[13] - this.headRest : 0;
    this.label = labelOf(this.person.c, this.person.name);
    this.labelAt.set(this.at.x, this.root.position.y + (this.shared.tall.get(this.model) ?? 1.7) + Math.max(-0.3, head) + 0.22, this.at.z);
  }

  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    this.stopListening();
    if (this.bull) this.shared.stable.give(this.bull);
    this.bull = null;
    this.anim?.dispose();
    this.fader?.dispose();
    this.body?.dispose();
    this.root.removeFromParent();
  }
}
const VIEW_SPHERE = new THREE.Sphere();

/* ------------------------------------------------------------------- names */

const LABEL_ROWS = 14;
const LABEL_W = 512;
const LABEL_H = 44;
/** A row's height in the world (m): a little smaller than a villager's name. On the screen it is never less than this (px). */
const LABEL_M = 0.23;
const LABEL_PX = 16;

const SCREEN = new THREE.Vector2();

/** The names over their heads: one picture with a row for each, and one draw for them all. */
class Labels {
  readonly mesh: THREE.Mesh;
  private readonly context: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly rows: { text: string; width: number; used: boolean }[] = Array.from({ length: LABEL_ROWS }, () => ({ text: '', width: 0, used: false }));
  private readonly at = new THREE.BufferAttribute(new Float32Array(LABEL_ROWS * 4 * 3), 3);
  private readonly corner = new THREE.BufferAttribute(new Float32Array(LABEL_ROWS * 4 * 2), 2);
  private readonly spot = new THREE.BufferAttribute(new Float32Array(LABEL_ROWS * 4 * 3), 3);
  private count = 0;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = LABEL_W;
    canvas.height = LABEL_ROWS * LABEL_H;
    this.context = canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const geometry = new THREE.BufferGeometry();
    for (const [name, a] of [['position', this.at], ['corner', this.corner], ['spot', this.spot]] as const) geometry.setAttribute(name, a.setUsage(THREE.DynamicDrawUsage));
    geometry.setIndex(Array.from({ length: LABEL_ROWS }, (_, i) => [0, 1, 2, 2, 1, 3].map((v) => i * 4 + v)).flat());
    const material = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.texture }, uScreen: { value: 720 } },
      vertexShader: /* glsl */ `
        attribute vec2 corner;
        attribute vec3 spot;
        uniform float uScreen;
        varying vec3 vSpot;
        void main() {
          vSpot = spot;
          vec4 seen = modelViewMatrix * vec4(position, 1.0);
          float px = ${LABEL_M} * projectionMatrix[1][1] * 0.5 * uScreen / max(0.1, -seen.z);
          seen.xy += corner * max(1.0, ${LABEL_PX}.0 / px);
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        varying vec3 vSpot;
        void main() {
          gl_FragColor = texture2D(map, vSpot.xy);
          gl_FragColor.a *= vSpot.z;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'Names of other players';
    this.mesh.onBeforeRender = (renderer) => void (material.uniforms.uScreen.value = renderer.getSize(SCREEN).y);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  begin(): void {
    this.count = 0;
    for (const r of this.rows) r.used = false;
  }

  /** Keep the rows of the names that show, before `add` writes a new one over a row nobody needs. */
  keep(text: string): void {
    const row = this.rows.find((r) => r.text === text);
    if (row) row.used = true;
  }

  add(text: string, at: THREE.Vector3, shown: number): void {
    let i = this.rows.findIndex((r) => r.text === text);
    if (i < 0) i = this.write(text);
    if (i < 0 || this.count >= LABEL_ROWS) return;
    const { width } = this.rows[i], o = this.count++ * 4;
    const half = (LABEL_M * width) / LABEL_H / 2, u = width / LABEL_W;
    const top = 1 - i / LABEL_ROWS, bottom = 1 - (i + 1) / LABEL_ROWS;
    for (let v = 0; v < 4; v++) {
      const right = v & 1, up = v >> 1;
      this.at.setXYZ(o + v, at.x, at.y, at.z);
      this.corner.setXY(o + v, right ? half : -half, up ? LABEL_M : 0);
      this.spot.setXYZ(o + v, right ? u : 0, up ? top : bottom, shown);
    }
  }

  end(): void {
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.setDrawRange(0, this.count * 6);
    if (this.count) this.at.needsUpdate = this.corner.needsUpdate = this.spot.needsUpdate = true;
  }

  private write(text: string): number {
    const i = this.rows.findIndex((r) => !r.used);
    if (i < 0) return -1;
    const g = this.context, y = i * LABEL_H;
    g.font = '600 27px ui-rounded, system-ui, sans-serif';
    const width = Math.min(LABEL_W, Math.ceil(g.measureText(text).width) + 28);
    g.clearRect(0, y, LABEL_W, LABEL_H);
    g.fillStyle = 'rgba(16, 22, 12, 0.6)';
    g.beginPath();
    g.roundRect(0, y + 3, width, LABEL_H - 6, 18);
    g.fill();
    g.fillStyle = '#fdf8ec';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, width / 2, y + LABEL_H / 2 + 1);
    this.texture.needsUpdate = true;
    this.rows[i] = { text, width, used: true };
    return i;
  }

  dispose(): void {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.removeFromParent();
  }
}

/* -------------------------------------------------------------------- view */

export class OtherPlayers {
  readonly root = new THREE.Group();
  private readonly shared: Shared;
  private readonly figures = new Map<Person, Figure>();
  private readonly labels: Labels | null;
  private readonly frustum = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly eye = new THREE.Vector3();
  /** For how long there has been more room than they have (s). */
  private more = 0;
  /** Draw calls they may take now. At first, and in another place, as many as there are. */
  private room: number | null = null;
  private wants = 0;

  constructor(options: OtherPlayersOptions) {
    this.root.name = 'Other players';
    const ghosts = new Ghosts();
    this.shared = { root: this.root, options, ghosts, stable: new Stable(this.root, options.assets, ghosts), tall: new Map() };
    this.labels = typeof document === 'undefined' ? null : new Labels();
    if (this.labels) this.root.add(this.labels.mesh);
  }

  /** Draw these people (`PresenceRoom.people`). An empty list lets everybody fade out. */
  update(dt: number, people: readonly Person[], f: OthersFrame): void {
    this.room = this.roomNow(dt, f.spare ?? Infinity);
    // The names are one more.
    const room = this.room - (this.labels ? 1 : 0), chosen = this.choose(people, f, room);
    for (const [person, figure] of this.figures) {
      figure.leaving = !chosen.includes(person) || figure.model !== CLASSES[classAt(person.c)].model;
      figure.casts = false;
    }
    // Whoever leaves is still drawn, and whoever comes soon will be.
    let bodies = 0;
    for (const figure of this.figures.values()) if (figure.leaving) bodies += figure.draws;
    for (const person of chosen) bodies += this.cost(person);
    let left = Math.min(room - bodies, SHADOW_DRAWS[f.quality]);
    for (const person of chosen) {
      const figure = this.figures.get(person);
      if (!figure) continue;
      if ((left -= this.cost(person)) < 0) break;
      figure.casts = true;
    }
    // One new body a frame, and none before a place is free: whoever leaves is still drawn.
    const free = this.figures.size < OTHERS_CAP[f.quality] && bodies <= room;
    const next = free ? chosen.find((p) => !this.figures.has(p)) : undefined;
    if (next) this.figures.set(next, new Figure(next, this.shared));

    f.camera.getWorldPosition(this.eye);
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(f.camera.projectionMatrix, f.camera.matrixWorldInverse));
    for (const [person, figure] of this.figures) {
      figure.update(dt, this.eye, this.frustum, distanceTo(person, f.at));
      if (figure.gone) this.figures.delete(person);
      else if (figure.leaving && figure.shown <= 0) {
        // Its body never came.
        figure.dispose();
        this.figures.delete(person);
      }
    }
    this.name();
  }

  /** Forget everybody at once: another place, not somebody leaving. */
  clear(): void {
    this.keep([]);
    this.room = null;
    this.wants = 0;
  }

  /** Of those in the picture only these stay, as they are: the others are gone at once, while nothing moves (a pause). */
  keep(people: readonly Person[]): void {
    const { size } = this.figures;
    for (const [person, figure] of this.figures) {
      if (people.includes(person)) continue;
      figure.dispose();
      this.figures.delete(person);
    }
    if (this.figures.size < size) this.name();
  }

  /** Somebody waves. False when they are not drawn, and then nobody needs to hear of it. */
  wave(person: Person): boolean {
    return this.figures.get(person)?.wave() ?? false;
  }

  /** The draw calls that everybody near would take, without shadows, however many fit: 0 with nobody near. */
  get wanted(): number {
    return this.wants;
  }

  /** Where somebody's name stands and whether that is in the picture, or null while they are not drawn. The place is the view's own: read it, and do not keep it. */
  spotOf(person: Person): { at: Readonly<THREE.Vector3>; inView: boolean } | null {
    const f = this.figures.get(person);
    return f && f.shown > 0 ? { at: f.labelAt, inView: f.inView } : null;
  }

  /** Who is drawn, on a bull, fading and out of the picture, and the draw calls it all costs with its shadows. */
  stats(): { figures: number; whole: number; riding: number; outOfView: number; draws: number } {
    const all = [...this.figures.values()].filter((f) => f.shown > 0), seen = all.filter((f) => f.inView);
    return {
      figures: all.length, whole: all.filter((f) => f.shown >= 1).length, riding: all.filter((f) => f.riding).length, outOfView: all.length - seen.length,
      draws: seen.reduce((n, f) => n + f.draws * (f.casts ? 2 : 1), this.labels?.mesh.visible ? 1 : 0),
    };
  }

  dispose(): void {
    this.clear();
    this.shared.stable.dispose();
    this.shared.ghosts.dispose();
    this.labels?.dispose();
    this.root.removeFromParent();
  }

  /** The draw calls they may take in this frame, of which the rest of the picture leaves `spare`. */
  private roomNow(dt: number, spare: number): number {
    const had = this.room;
    // A frame that cannot say changes nothing.
    if (Number.isNaN(spare)) return had ?? DRAWS;
    this.more = had !== null && spare > had ? this.more + dt : 0;
    if (had === null) return THREE.MathUtils.clamp(spare, 0, DRAWS);
    const goal = this.more > ROOM_HOLDS ? spare : Math.min(spare, Math.max(had, spare - ROOM_LESS));
    return THREE.MathUtils.clamp(THREE.MathUtils.clamp(goal, 0, DRAWS), had - ROOM_GOES * dt, had + ROOM_COMES * dt);
  }

  /** The draw calls of somebody without their shadow, now or as soon as they are drawn. */
  private cost(p: Person): number {
    const rides = p.now.anim === ANIM.ride || p.now.anim === ANIM.fly;
    return Math.max(this.figures.get(p)?.draws ?? 0, BODY_DRAWS + (rides ? BULL_DRAWS : 0));
  }

  /** The nearest who fit into `room`, within reach and on loaded ground, nearest first. */
  private choose(people: readonly Person[], f: OthersFrame, room: number): Person[] {
    const reach = OTHERS_REACH[f.quality], { ground } = this.shared.options;
    const near: { person: Person; d: number }[] = [];
    for (const person of people) {
      const d = distanceTo(person, f.at);
      const drawn = this.figures.get(person)?.leaving === false;
      if (d > reach || (!drawn && d > reach - STAY) || ground(person.now.x, person.now.z) === null) continue;
      near.push({ person, d: drawn ? d - STAY : d });
    }
    const nearest = near.sort((a, b) => a.d - b.d).slice(0, OTHERS_CAP[f.quality]).map((n) => n.person);
    this.wants = nearest.reduce((n, p) => n + this.cost(p), nearest.length && this.labels ? 1 : 0);
    return nearest.filter((p) => (room -= this.cost(p)) >= 0);
  }

  private name(): void {
    const { labels } = this;
    if (!labels) return;
    labels.begin();
    const near = [...this.figures.values()].filter((f) => f.shown > 0 && f.inView && f.labelAt.distanceTo(this.eye) < LABEL_REACH);
    for (const f of near) labels.keep(f.label);
    for (const f of near) labels.add(f.label, f.labelAt, f.shown * THREE.MathUtils.clamp((LABEL_REACH - f.labelAt.distanceTo(this.eye)) / 5, 0, 1));
    labels.end();
  }
}

const distanceTo = (p: Person, at: { x: number; z: number }): number => Math.hypot(p.now.x - at.x, p.now.z - at.z);
