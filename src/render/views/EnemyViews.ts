import * as THREE from 'three';
import type { AssetLoader, ModelInstance } from '../../assets/AssetLoader';
import { MODELS, type ModelEntry } from '../../assets/manifest';
import { CREATURE_MODELS } from '../../content/creatureModels';
import { enemyStage, type EnemyDef, type EnemyMoveDef } from '../../content/enemies';
import { TICK_HZ } from '../../content/tuning';
import type { Entity } from '../../sim/entity';
import type { HitFx } from '../fx/HitFx';
import { glowTexture } from '../fx/textures';
import { BodyGlow, type GlowStatus } from './BodyGlow';
import { placeEntity, spring } from './interp';

/** One drawn sim entity (an enemy or a projectile); WorldViews makes and drops them. */
export interface EntityView {
  readonly root: THREE.Object3D;
  /** Height of the head above the feet (m): health bars, reticles, glints. */
  readonly height: number;
  update(e: Readonly<Entity>, alpha: number, dt: number, tick: number): void;
  /** A wind-up started (telegraph event). */
  telegraph?(move: EnemyMoveDef | undefined, unblockable: boolean, ticks: number): void;
  /** It was hit from `from` (world position of the attacker). `force` scales how far it is thrown. */
  flinch?(from: { x: number; z: number }, heavy: boolean, force?: number): void;
  /** Its poise broke: it reels back. */
  reel?(): void;
  /** The Quarry Gate's lock: glow only while the key is carried. */
  keyed?(on: boolean): void;
  /** A relic chest's quest shimmer, 0..1. Null keeps the chest's own twinkle. */
  shimmer?(strength: number | null): void;
  /** A mount's saddle: how far it has moved from its idle height (m), and the body's tilt (MountView). */
  readonly saddleLift?: number;
  readonly tilt?: Readonly<{ pitch: number; roll: number }>;
  dispose(): void;
}

/**
 * Clip time for an enemy move: the wind-up plays the clip up to its contact frame, and active +
 * recovery play the rest, so the blow lands on the frame the hitbox comes out (plan §4.8).
 */
export function attackClipTime(mv: EnemyMoveDef, t: number, duration: number, contact: number): number {
  const c = duration * contact;
  if (t <= mv.windup) return (t / Math.max(1, mv.windup)) * c;
  const u = Math.min(1, (t - mv.windup) / Math.max(1, mv.active + mv.recovery));
  return c + u * (duration - c);
}

/** Death: hold the pose, then sink and fade (ticks). */
const SINK_DELAY = 24;
const SINK_TICKS = 70;
export const SINK_DEPTH = 1.6;

/** Fade the body out and down over the sink (shared by the Brute and the fallback capsule). */
export function sinkFor(t: number, delay = SINK_DELAY): number {
  return Math.min(1, Math.max(0, (t - delay) / SINK_TICKS));
}

/** The status tints an entity should show (plan §4.7): its statuses, and Frozen from its action. */
export function glowStatusOf(e: Readonly<Entity>): GlowStatus {
  const s = e.statuses;
  return { burn: !!s?.burn, chill: s?.chill?.stacks ?? 0, frozen: e.combat?.action?.kind === 'frozen', shock: !!s?.shock };
}


/** Shared greybox geometry for the training dummies (one set for every dummy). */
let dummyGeo: Record<'base' | 'post' | 'sack' | 'head' | 'ring' | 'arm' | 'tube' | 'coin', THREE.BufferGeometry> | null = null;
function dummyGeometry() {
  dummyGeo ??= {
    base: new THREE.CylinderGeometry(0.42, 0.5, 0.12, 20),
    post: new THREE.CylinderGeometry(0.07, 0.08, 0.8, 10),
    sack: new THREE.CylinderGeometry(0.3, 0.36, 0.85, 16),
    head: new THREE.SphereGeometry(0.21, 16, 12),
    ring: new THREE.TorusGeometry(0.15, 0.035, 8, 24),
    arm: new THREE.BoxGeometry(0.1, 0.1, 1.45),
    tube: new THREE.CylinderGeometry(0.075, 0.1, 0.42, 12),
    coin: new THREE.CylinderGeometry(0.14, 0.14, 0.035, 16),
  };
  return dummyGeo;
}

/**
 * A training dummy (plan M1a): a post, a burlap sack and a head, all greybox. The swinging dummy
 * has an arm bar that sweeps across its front; the coin dummy has a launcher on its head that
 * loads a coin through the wind-up and kicks back when it fires. Hits wobble it on a spring.
 */
export class DummyView implements EntityView {
  readonly root = new THREE.Group();
  readonly height = 1.9;
  /** Wobble pivot at the base. */
  private readonly upper = new THREE.Group();
  private readonly glow = new BodyGlow();
  private readonly arm: THREE.Group | null = null;
  private readonly launcher: THREE.Group | null = null;
  private readonly loaded: THREE.Mesh | null = null;
  private readonly wx = { x: 0, v: 0 };
  private readonly wz = { x: 0, v: 0 };
  private tip = 0;
  private armYaw = 1.2;
  private kick = 0;
  /** The attack whose shot already kicked the launcher. */
  private kicked: object | null = null;

  constructor(readonly def: EnemyDef) {
    const g = dummyGeometry();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 });
    // Breakable quest dummies (straw) are paler and yellower than the burlap training dummies.
    const burlap = new THREE.MeshStandardMaterial({ color: def.breakable ? 0xe2c45a : 0xc9a66b, roughness: 1 });
    const paint = new THREE.MeshStandardMaterial({ color: 0xc8402e, roughness: 0.7 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.4, metalness: 0.6 });
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };
    this.root.add(mesh(g.base, wood, 0, 0.06, 0), this.upper, this.glow.glint);
    this.upper.add(mesh(g.post, wood, 0, 0.5, 0), mesh(g.sack, burlap, 0, 1.22, 0), mesh(g.head, burlap, 0, 1.86, 0));
    const ring = mesh(g.ring, paint, 0, 1.25, 0.33);
    this.upper.add(ring);
    if (def.dummy === 'swing') {
      const arm = new THREE.Group();
      arm.position.y = 1.32;
      // The bar sticks out along the pivot's +Z; the pivot's yaw sweeps it.
      arm.add(mesh(g.arm, wood, 0, 0, 0.72 + 0.32));
      this.upper.add(arm);
      this.arm = arm;
    } else if (def.dummy === 'shooter') {
      const l = new THREE.Group();
      l.position.set(0, 1.86, 0.12);
      const tube = mesh(g.tube, metal, 0, 0, 0.2);
      tube.rotation.x = Math.PI / 2;
      const coin = mesh(g.coin, new THREE.MeshStandardMaterial({ color: 0xf2c230, metalness: 0.8, roughness: 0.3, emissive: 0x3a2a00 }), 0, 0, 0.42);
      coin.rotation.x = Math.PI / 2;
      coin.visible = false;
      l.add(tube, coin);
      this.upper.add(l);
      this.launcher = l;
      this.loaded = coin;
    }
    // Each dummy owns its materials (BodyGlow clones them), so these templates are dropped.
    this.glow.adopt(this.root);
    for (const m of [wood, burlap, paint, metal]) m.dispose();
    this.glow.glint.position.set(0, 1.9, 0.3);
  }

  telegraph(_move: EnemyMoveDef | undefined, unblockable: boolean, ticks: number): void {
    this.glow.telegraph(unblockable, ticks / TICK_HZ);
  }

  flinch(from: { x: number; z: number }, heavy: boolean, force = 1): void {
    this.glow.hit();
    // Tip away from the attacker, in the dummy's own frame.
    const p = this.root.position;
    let dx = p.x - from.x, dz = p.z - from.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    const yaw = this.root.rotation.y;
    const lx = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
    const lz = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
    const k = (heavy ? 4.2 : 2.4) * force;
    this.wx.v += lz * k;
    this.wz.v -= lx * k;
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    const a = e.combat?.action ?? null;
    const mv = a?.kind === 'attack' ? this.def.moves.find((m) => m.id === a.move) : undefined;
    let armYaw = 1.2;
    let loaded = 0;
    if (a?.kind === 'attack' && mv) {
      const t = a.t;
      if (t < mv.windup) {
        // Wind back (the arm) or load a coin (the launcher), eased so the last third reads.
        const u = t / mv.windup;
        armYaw = 1.2 + 1.0 * u * u;
        loaded = u;
      } else if (t < mv.windup + mv.active) {
        const u = (t - mv.windup + 1) / mv.active;
        armYaw = 2.2 - 3.4 * Math.min(1, u);
        if (this.kicked !== a) {
          this.kicked = a;
          this.kick = 1;
        }
      } else {
        const u = Math.min(1, (t - mv.windup - mv.active) / Math.max(1, mv.recovery));
        armYaw = -1.2 + 2.4 * u * u * (3 - 2 * u);
      }
    } else {
      this.glow.endTelegraph();
    }
    if (mv && a?.kind === 'attack' && a.t >= mv.windup) this.glow.endTelegraph();
    // The arm swings fast (the active frames are only 6 ticks): follow it closely.
    this.armYaw += (armYaw - this.armYaw) * (1 - Math.exp(-40 * dt));
    if (this.arm) this.arm.rotation.y = this.armYaw;
    if (this.loaded) {
      this.loaded.visible = loaded > 0;
      this.loaded.scale.setScalar(0.4 + 0.6 * loaded);
    }
    if (this.launcher) {
      this.kick = Math.max(0, this.kick - dt * 5);
      this.launcher.position.z = 0.12 - 0.12 * this.kick;
    }
    if (a?.kind === 'stagger') this.wx.v += Math.sin((a.t / TICK_HZ) * 9) * (a.reason === 'parried' ? 15 : 6) * dt;
    const dead = a?.kind === 'dead';
    this.tip += ((dead ? 1 : 0) - this.tip) * (1 - Math.exp(-(dead ? 8 : 5) * dt));
    if (a?.kind !== 'frozen') {
      spring(this.wx, 70, 5, dt);
      spring(this.wz, 70, 5, dt);
    }
    this.upper.rotation.set(this.wx.x - this.tip * 1.35, 0, this.wz.x);
    this.glow.setStatus(glowStatusOf(e));
    this.glow.update(dt);
  }

  dispose(): void {
    this.glow.dispose();
    this.root.removeFromParent();
  }
}

/** A coin from the shooting dummy: a small spinning gold disc (blue once it is parried back). */
export class CoinView implements EntityView {
  readonly root = new THREE.Group();
  readonly height = 0.3;
  private readonly disc: THREE.Mesh;
  private readonly mat = new THREE.MeshStandardMaterial({ color: 0xf2c230, metalness: 0.85, roughness: 0.25, emissive: 0x6a4a00 });
  private spin = 0;

  constructor() {
    this.disc = new THREE.Mesh(dummyGeometry().coin, this.mat);
    this.disc.scale.setScalar(1.3);
    this.disc.castShadow = true;
    this.root.add(this.disc);
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    // Face along the flight path, flipping end over end.
    const v = e.tf.vel;
    if (v.x || v.z) this.root.rotation.y = Math.atan2(v.x, v.z);
    this.spin += dt * 22;
    this.disc.rotation.x = this.spin;
    if (e.projectile?.reflected) this.mat.emissive.setHex(0x1a4a9a);
  }

  dispose(): void {
    this.mat.dispose();
    this.root.removeFromParent();
  }
}


/** Anything without a view of its own yet: a capsule the size of its body. */
export class FallbackView implements EntityView {
  readonly root = new THREE.Group();
  readonly height: number;
  private readonly glow = new BodyGlow();
  private readonly geo: THREE.CapsuleGeometry;

  constructor(e: Readonly<Entity>) {
    const r = e.body?.radius ?? 0.4, h = e.body?.height ?? 1.8;
    this.height = h;
    this.geo = new THREE.CapsuleGeometry(r, Math.max(0.01, h - 2 * r), 4, 12);
    const mat = new THREE.MeshStandardMaterial({ color: 0xa04040, roughness: 0.8 });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.position.y = h / 2;
    mesh.castShadow = true;
    this.root.add(mesh, this.glow.glint);
    this.glow.glint.position.set(0, h * 0.9, r);
    this.glow.adopt(this.root);
    mat.dispose();
  }

  telegraph(_move: EnemyMoveDef | undefined, unblockable: boolean, ticks: number): void {
    this.glow.telegraph(unblockable, ticks / TICK_HZ);
  }

  flinch(): void {
    this.glow.hit();
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    const a = e.combat?.action;
    const sink = a?.kind === 'dead' ? sinkFor(a.t) : 0;
    this.root.position.y -= sink * SINK_DEPTH;
    this.glow.setOpacity(1 - sink);
    this.root.visible = sink < 1;
    this.glow.setStatus(glowStatusOf(e));
    this.glow.update(dt);
  }

  dispose(): void {
    this.geo.dispose();
    this.glow.dispose();
    this.root.removeFromParent();
  }
}

/**
 * Scale a fitted model to the EnemyDef's body when the two differ (the manifest's fitHeight is the
 * body the model was made for; a content variant may be bigger).
 */
export function fitToBody(m: ModelInstance, key: keyof typeof MODELS, def: EnemyDef): void {
  const size = modelSize(key, def);
  if (Math.abs(size - 1) > 1e-3) m.root.scale.multiplyScalar(size);
}

/** How many times the size its model was fitted at this body stands (1 when they match). */
export function modelSize(key: keyof typeof MODELS, def: EnemyDef): number {
  const fit = (MODELS[key] as ModelEntry).fitHeight;
  return fit ? def.body.height / fit : 1;
}

/**
 * The models `HumanoidEnemyView` draws (manifest.ts): M1b's three, M4's veterans and Big Coin, the
 * robots, every stage of Sproto Duel's bosses, and batch 5's creatures.
 */
export const HUMANOID_MODELS = [
  'grunt', 'slinger', 'wisp', 'grunt_vet', 'slinger_vet', 'big_coin', 'robot_shooter', 'robot_laser',
  'midget_stage3', 'obama_stage3', 'sahil_stage1', 'sahil_stage2', 'sahil_stage3', 'tinubu_stage1', 'tinubu_stage2', 'tinubu_stage3',
  'broccoli_stage1', 'broccoli_stage2', 'broccoli_stage3', 'agent_stage1', 'agent_stage2', 'agent_stage3',
  // Batch 5's creatures and bosses (content/creatureModels.ts).
  ...CREATURE_MODELS,
] as const satisfies readonly (keyof typeof MODELS)[];
export type HumanoidModel = (typeof HUMANOID_MODELS)[number];
export const isHumanoidModel = (key: string): key is HumanoidModel => (HUMANOID_MODELS as readonly string[]).includes(key);

/** The stage a staged enemy shows now (0-based): a boss's phase, anyone else's health. */
export function stageOf(e: Readonly<Entity>, def: EnemyDef): number {
  const v = e.vitals;
  return enemyStage(def, e.boss?.phase, v && v.hpMax > 0 ? v.hp / v.hpMax : 1);
}

/** A stage change grows (or shrinks) the body toward its new size at this rate (1/s). */
const STAGE_GROW_RATE = 3.5;

/** Ease `body` toward the size of the stage `e` is at; an enemy without stages stays as it is. */
export function growToStage(body: THREE.Object3D, e: Readonly<Entity>, def: EnemyDef, dt: number, snap = false): void {
  if (!def.stageScale) return;
  const want = def.stageScale[stageOf(e, def)] ?? 1;
  const k = snap ? want : body.scale.x + (want - body.scale.x) * (1 - Math.exp(-STAGE_GROW_RATE * dt));
  body.scale.setScalar(Math.abs(k - want) < 1e-3 ? want : k);
}


/** Shared geometry for spell projectiles. */
let spellGeo: { streak: THREE.BufferGeometry; core: THREE.BufferGeometry } | null = null;
function spellGeometry() {
  if (!spellGeo) {
    // A cone along -Z from the head (z = 0) back to its tail: the bolt's streak.
    const streak = new THREE.ConeGeometry(0.09, 1.6, 10, 1, true);
    streak.rotateX(-Math.PI / 2);
    streak.translate(0, 0, -0.8);
    spellGeo = { streak, core: new THREE.SphereGeometry(1, 16, 12) };
  }
  return spellGeo;
}

function additive(color: number, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
}

function glowSprite(color: number, size: number): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1);
  s.renderOrder = 5;
  return s;
}

/** Point a projectile view along its velocity (+Z forward). */
function faceVelocity(root: THREE.Object3D, e: Readonly<Entity>): void {
  const v = e.tf.vel;
  if (v.x || v.y || v.z) root.lookAt(root.position.x + v.x, root.position.y + v.y, root.position.z + v.z);
}

/**
 * Arcane Bolt (plan §4.4): a bright cyan streak, a white-hot head in a cyan glow. The tail grows in
 * over its first frames so it never pokes out behind the caster's hand.
 */
export class BoltView implements EntityView {
  readonly root = new THREE.Group();
  readonly height = 0.3;
  private readonly streak: THREE.Mesh;
  private readonly mats: THREE.Material[];
  private readonly halo: THREE.Sprite;
  private age = 0;

  constructor() {
    const g = spellGeometry();
    const streakMat = additive(0x2fe0ff, 0.9);
    const coreMat = additive(0xf0ffff);
    this.streak = new THREE.Mesh(g.streak, streakMat);
    const core = new THREE.Mesh(g.core, coreMat);
    core.scale.setScalar(0.11);
    this.halo = glowSprite(0x6ff6ff, 0.9);
    this.root.add(this.streak, core, this.halo);
    this.mats = [streakMat, coreMat, this.halo.material];
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    faceVelocity(this.root, e);
    this.age += dt;
    this.streak.scale.set(1, 1, Math.min(1, 0.15 + this.age * 9));
    const s = 0.8 + 0.2 * Math.sin(this.age * 60);
    this.halo.scale.set(s, s, 1);
  }

  dispose(): void {
    for (const m of this.mats) m.dispose();
    this.root.removeFromParent();
  }
}

/** What a gun shoots (content/classes.ts): a tracer, a heavy slug, or a rocket with a flame behind it. */
export type BulletLook = 'bullet' | 'slug' | 'rocket';
const BULLET_LOOKS: Record<BulletLook, { streak: number; core: number; glow: number; width: number; length: number; coreSize: number; glowSize: number }> = {
  bullet: { streak: 0xffd25a, core: 0xfff6d8, glow: 0xffc040, width: 0.45, length: 1.4, coreSize: 0.06, glowSize: 0.45 },
  slug: { streak: 0xff8a2a, core: 0xfff0c8, glow: 0xff7a1a, width: 0.8, length: 1.6, coreSize: 0.11, glowSize: 0.8 },
  rocket: { streak: 0xff6a1a, core: 0x6c7078, glow: 0xff9a3a, width: 1.1, length: 0.9, coreSize: 0.2, glowSize: 1.1 },
};

/** A gun's shot: like the Bolt's streak, but thin, hot and fast; a rocket shows its body. */
export class BulletView implements EntityView {
  readonly root = new THREE.Group();
  readonly height = 0.2;
  private readonly streak: THREE.Mesh;
  private readonly mats: THREE.Material[];
  private age = 0;

  constructor(private readonly look: BulletLook) {
    const g = spellGeometry();
    const l = BULLET_LOOKS[look];
    const streakMat = additive(l.streak, 0.95);
    // A rocket's body is solid; the other cores are hot points of light.
    const coreMat = look === 'rocket' ? new THREE.MeshStandardMaterial({ color: l.core, roughness: 0.5, metalness: 0.4 }) : additive(l.core);
    this.streak = new THREE.Mesh(g.streak, streakMat);
    this.streak.scale.set(l.width, l.width, l.length);
    const core = new THREE.Mesh(g.core, coreMat);
    core.scale.set(l.coreSize, l.coreSize, look === 'rocket' ? l.coreSize * 2.4 : l.coreSize);
    const halo = glowSprite(l.glow, l.glowSize);
    this.root.add(this.streak, core, halo);
    this.mats = [streakMat, coreMat, halo.material];
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    faceVelocity(this.root, e);
    this.age += dt;
    const l = BULLET_LOOKS[this.look];
    this.streak.scale.z = l.length * Math.min(1, 0.2 + this.age * 14);
  }

  dispose(): void {
    for (const m of this.mats) m.dispose();
    this.root.removeFromParent();
  }
}

/** The rubber bullet's length in flight (m), and how fast it tumbles (rad/s): both Sproto Shooter's. */
const RUBBER_BULLET = { length: 0.42, spin: 20, color: 0xffd23a };

/**
 * The Duck Gun's round: Sproto Shooter's modelled rubber bullet, lobbed nose first and tumbling
 * about its line of flight. A yellow ball stands in until the model has loaded.
 */
export class RubberBulletView implements EntityView {
  readonly root = new THREE.Group();
  readonly height = RUBBER_BULLET.length;
  /** Turns about the line of flight. */
  private readonly spin = new THREE.Group();
  private readonly ballMat = new THREE.MeshStandardMaterial({ color: RUBBER_BULLET.color, roughness: 0.6 });
  private readonly ball: THREE.Mesh;
  private model: ModelInstance | null = null;
  private disposed = false;

  constructor(assets: AssetLoader) {
    this.ball = new THREE.Mesh(spellGeometry().core, this.ballMat);
    this.ball.scale.setScalar(RUBBER_BULLET.length * 0.4);
    this.spin.add(this.ball);
    this.spin.rotation.z = Math.random() * Math.PI * 2;
    this.root.add(this.spin);
    void assets.instance('proj_rubber_bullet').then((m) => {
      if (this.disposed || !m.real) {
        m.dispose();
        return;
      }
      // Fitted by its length (the source stands on y = 0, nose along +Z), and centred so it tumbles about its middle.
      const box = new THREE.Box3().setFromObject(m.root);
      const size = box.getSize(new THREE.Vector3());
      const k = RUBBER_BULLET.length / Math.max(size.z, 1e-3);
      const mid = box.getCenter(new THREE.Vector3());
      m.root.scale.multiplyScalar(k);
      m.root.position.sub(mid.multiplyScalar(k));
      m.root.traverse((o) => (o.castShadow = true));
      this.model = m;
      this.ball.visible = false;
      this.spin.add(m.root);
    });
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    faceVelocity(this.root, e);
    this.spin.rotation.z += RUBBER_BULLET.spin * dt;
  }

  dispose(): void {
    this.disposed = true;
    this.ballMat.dispose();
    this.model?.dispose();
    this.root.removeFromParent();
  }
}

/** Blast (plan §4.4): a slow, big glowing orb, fire around a white core, trailing embers. */
export class BlastOrbView implements EntityView {
  readonly root = new THREE.Group();
  readonly height = 0.7;
  private readonly shell: THREE.Mesh;
  private readonly halo: THREE.Sprite;
  private readonly mats: THREE.Material[];
  private readonly at = new THREE.Vector3();
  private age = 0;
  private trail = 0;

  constructor(private readonly fx: HitFx | null, radius = 0.35) {
    const g = spellGeometry();
    const coreMat = additive(0xfff2d0);
    const shellMat = additive(0xff6a1a, 0.6);
    const core = new THREE.Mesh(g.core, coreMat);
    core.scale.setScalar(radius * 0.55);
    this.shell = new THREE.Mesh(g.core, shellMat);
    this.shell.scale.setScalar(radius);
    this.halo = glowSprite(0xff8a3a, radius * 6);
    this.root.add(core, this.shell, this.halo);
    this.mats = [coreMat, shellMat, this.halo.material];
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    this.age += dt;
    const r = e.projectile?.radius ?? 0.35;
    const pulse = 1 + 0.12 * Math.sin(this.age * 26) + 0.06 * Math.sin(this.age * 41);
    this.shell.scale.setScalar(r * pulse);
    const h = r * 6 * pulse;
    this.halo.scale.set(h, h, 1);
    this.trail += dt;
    if (this.fx && this.trail > 0.03) {
      this.trail = 0;
      this.fx.emit(this.root.getWorldPosition(this.at), 'fire', 2, 0.2, 1.5);
    }
  }

  dispose(): void {
    for (const m of this.mats) m.dispose();
    this.root.removeFromParent();
  }
}

/** The Hex Wisp's Homing Hex (plan §4.9): a pulsing purple orb with a faint wake; cyan once parried back. */
export class HexView implements EntityView {
  readonly root = new THREE.Group();
  readonly height = 0.4;
  private readonly coreMat = additive(0xf0d8ff);
  private readonly halo: THREE.Sprite;
  private readonly at = new THREE.Vector3();
  private age = 0;
  private trail = 0;
  private reflected = false;

  constructor(private readonly fx: HitFx | null) {
    const core = new THREE.Mesh(spellGeometry().core, this.coreMat);
    core.scale.setScalar(0.16);
    this.halo = glowSprite(0xa040ff, 1.1);
    this.root.add(core, this.halo);
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    this.age += dt;
    if (e.projectile?.reflected && !this.reflected) {
      this.reflected = true;
      this.halo.material.color.setHex(0x5ff0ff);
    }
    const s = 1 + 0.25 * Math.sin(this.age * 14);
    this.halo.scale.set(s, s, 1);
    this.trail += dt;
    if (this.fx && this.trail > 0.05) {
      this.trail = 0;
      this.fx.emit(this.root.getWorldPosition(this.at), this.reflected ? 'arcane' : 'hex', 1, 0.15);
    }
  }

  dispose(): void {
    this.coreMat.dispose();
    this.halo.material.dispose();
    this.root.removeFromParent();
  }
}
