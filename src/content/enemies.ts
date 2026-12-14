/**
 * Enemy definitions (plan §4.8–4.9). M1a: three training dummies and the Thornwood Brute. Pure data.
 * Enemy hitboxes are defined by hand: a sphere at `forward` / `up` metres from the feet.
 */
import type { DamageKind } from './combat';
import type { CreatureModel } from './creatureModels';
import { ENEMY_SIZES, scaleEnemy } from './enemyScale';
import { C4_ENEMIES } from './packs/c4';
import { BIG_COIN_ADD_BELOW, BIG_COIN_ADD_COUNT, BIG_COIN_ADD_DEF, DRILL_FAST_WINDUP, GATEKEEPER_STRING3_HOLD } from './packs/encounterTune';
import { registerRootdeepEnemies } from './packs/rootdeep';
import { BURROWMOTHER } from './packs/c5';
import { DRAKE, type DrakeDef } from './packs/c6';
import { SCRAPJAW } from './packs/m5';
import { DUEL_BOSS_ENEMIES } from './packs/duelBosses';
import { SHOOTER_ENEMIES } from './shooterEnemies';
import type { StatusId } from './statuses';

export type Affinity = 'weak' | 'normal' | 'resist' | 'warded' | 'immune';
export const AFFINITY_MULT: Record<Affinity, number> = { weak: 1.5, normal: 1, resist: 0.5, warded: 0.1, immune: 0 };

/**
 * A weak spot (expansion plan §3.3): a sphere in the enemy's facing frame, checked only when damage
 * resolves. A hit that touches it multiplies its damage. `when: 'stunned'` opens it only while stunned.
 */
export interface WeakSpotDef {
  forward: number;
  up: number;
  radius: number;
  mult: number;
  when?: 'stunned';
}

/** What makes an enemy a boss: its arena (a circle around its home) and the fight's beats. */
export interface BossDef {
  /** The boss bar's second line. */
  title: string;
  /** The fight is sealed inside this radius around the boss's home (m). */
  arenaRadius: number;
  /** The intro's length (ticks). */
  introTicks: number;
  /** Phase 2 and 3 start at or below these fractions of max HP. */
  phase2: number;
  phase3: number;
  /** Phase 3 moves and charges this much faster. */
  enrage: number;
  /** The add wave comes at or below this fraction of max HP. */
  summon: { def: string; count: number; below: number };
  /** The move played at each phase change. */
  roar: string;
  /** How long a charge into a pillar or the wall stuns it (ticks). */
  stunTicks: number;
  /** Ticks between a recovery and the next wind-up. */
  gapTicks: number;
  /** Falling rocks: how long they fall after the roar, and each rock. */
  rocks: { ticks: number; fuse: number; radius: number; damage: number };
  /** The Burn patch a phase 3 slam leaves behind. */
  burnPatch: { radius: number; ticks: number };
  /** Dormant under the ground (out of reach, undrawn) until this world flag is set. */
  wakeFlag?: string;
}

export interface EnemyMoveDef {
  id: string;
  /** Wind-up, active and recovery (ticks). */
  windup: number;
  active: number;
  recovery: number;
  damage: number;
  kind: DamageKind;
  poise: number;
  /** Hitbox: a sphere at (forward, up) m from the feet, in the enemy's facing frame. */
  hitbox: { forward: number; up: number; radius: number };
  /** Range (m, centre to centre) the AI uses this move from. */
  range: number;
  /** Relative pick weight. */
  weight: number;
  cooldown: number;
  unblockable?: boolean;
  /**
   * A touch that takes lucidity instead of health (a Fadeling's, expansion plan §4.3): a dreamer it
   * hits loses this much lucidity and no health. Awake, it hits as usual.
   */
  lucidity?: number;
  /** A drowsy bite (a Sleepwalker Grub's, §4.3): a player it hits loses this much stamina as well. */
  drowsy?: number;
  /** Knocks the player back this far (m). */
  knockback?: number;
  /** Hyper armor from wind-up start: hits don't interrupt it (poise still breaks). */
  hyperArmor?: boolean;
  /** Fraction of the wind-up during which the enemy still turns to track the player. */
  trackUntil: number;
  /**
   * Fires projectiles from the end of the wind-up instead of a melee hitbox: `count` shots
   * `interval` ticks apart, fanned by `spread` radians; `homing` turns them toward the target
   * (rad/s); `reflectable` is false only for spells that can't be parried.
   */
  projectile?: {
    speed: number; radius: number; range: number; count?: number; interval?: number; spread?: number; homing?: number;
    /** View model (default: a hex or a coin, by damage kind). */
    model?: string;
    /**
     * Parried back into its shooter: takes this fraction of its max HP and staggers it (ticks; 0: no
     * stagger). `poiseFrac` also breaks that fraction of its poise; `homing` chases a flier (rad/s).
     */
    reflectBonus?: { hpFrac: number; stagger: number; poiseFrac?: number; homing?: number };
    /** The status a hit leaves on its target. */
    status?: { id: StatusId; stacks: number };
  };
  /**
   * An area attack: a circle of `radius` m placed on the target's feet when the wind-up starts
   * (the decal shows it), which hits whoever stands in it during the active ticks.
   */
  area?: { radius: number };
  /** A gap closer: the enemy jumps `distance` m toward its target during the active ticks. */
  leap?: { distance: number };
  /** Don't use this move closer than this (m). */
  minRange?: number;
  /** Telegraph decal shape on the ground (area attacks). */
  decal?: 'circle' | 'jagged';
  /** Extra ticks the wind-up waits before the swing (the Gatekeeper's third hit, Scrapjaw's second beat). */
  holdTicks?: number;
  /** A sound cue through the wind-up (the Gunner's rising whine). */
  cue?: 'whine';
  /** Hit-stop when it connects (ticks). */
  hitstop: number;
  /** Clip the view plays (falls back to procedural motion). */
  clip?: string;
  /** Attack tokens it takes from its target (plan §4.8): melee or ranged pool, and how many. */
  token?: { pool: 'melee' | 'ranged'; cost: number };
  /** Chains straight into this move when it ends (a string); the AI never picks it on its own when `chainOnly`. */
  followUp?: string;
  /** Only reachable as another move's `followUp`. */
  chainOnly?: boolean;
  /** A boss move: the fight phases it is used in (absent: all of them). */
  phases?: number[];
  /** A rush: runs along its facing at this speed (m/s) through the active ticks. */
  charge?: { speed: number };
  /** A big swing: the hitbox travels from `hitbox` to this point over the active ticks. */
  sweep?: { forward: number; up: number };
  /** No hitbox at all (a roar: what it does is scripted). */
  noHit?: boolean;
  /** Pushes everyone within `radius` m back `distance` m when the wind-up ends. */
  shove?: { radius: number; distance: number };
  /** A slam that leaves the boss's Burn patch where it lands (in the last phase). */
  burnPatch?: boolean;
  /** Weak spots open only during this move. */
  weakSpots?: WeakSpotDef[];
  /** A burrow: `sink` goes under as the wind-up ends; `rise` comes up on its `area` circle as the wind-up ends. */
  burrow?: 'sink' | 'rise';
  /** The Drake's dive: a lane this long on the ground (m), flown this high above it at the lowest (m). */
  dive?: { length: number; low: number };
}

/** The models a staged enemy steps through (manifest.ts): every stage of every Sproto Duel boss. */
export type StageModel =
  | 'grunt' | 'grunt_vet' | 'midget_stage3'
  | 'slinger' | 'slinger_vet' | 'big_coin' | 'obama_stage3'
  | 'sahil_stage1' | 'sahil_stage2' | 'sahil_stage3'
  | 'tinubu_stage1' | 'tinubu_stage2' | 'tinubu_stage3'
  | 'broccoli_stage1' | 'broccoli_stage2' | 'broccoli_stage3'
  | 'agent_stage1' | 'agent_stage2' | 'agent_stage3';

/**
 * The stage (0-based) a staged enemy shows: a boss's is its fight phase, anyone else's steps at two
 * thirds and one third of its health.
 */
export function enemyStage(def: Pick<EnemyDef, 'stageModels' | 'stageScale'>, phase: number | undefined, hpFrac: number): number {
  const n = def.stageScale?.length ?? 0;
  if (n < 2) return 0;
  const at = phase ?? (hpFrac <= 1 / 3 ? 3 : hpFrac <= 2 / 3 ? 2 : 1);
  return Math.min(n, Math.max(1, at)) - 1;
}

/** A Sigil Construct's lesson (expansion plan §6.10, packs/pacha/lessons.ts): the one answer that hurts it. */
export type SigilLesson = 'light' | 'embers' | 'frost' | 'storms' | 'weaving';

/** What lands on a Rank Construct's rune: a spell of that element, a woven spell, or a melee heavy. */
export type RuneAnswer = 'fire' | 'ice' | 'lightning' | 'arcane' | 'woven' | 'heavy';

/**
 * A Rank Construct's lock (expansion plan §6.10, "Mastery Trials"): it is immune to every hit but the
 * answer its rune shows now. The rune moves on after each answer that lands (`hit`), on a clock
 * (`every` ticks), or never repeats (`mirror`: any answer lands but the last one that did).
 */
export interface RuneLock {
  runes: readonly RuneAnswer[];
  shift: 'hit' | 'mirror' | { every: number };
}

/** The primitive silhouettes a placeholder monster is built from (render/views/PlaceholderMonsterView.ts). */
export type PlaceholderShape = 'blob' | 'biped' | 'quadruped' | 'floater' | 'serpent' | 'crystal' | 'rootedPlant' | 'swarmMote';

/** A stand-in look for an enemy with no art yet: a primitive shape, its colour, and a few flags. */
export interface PlaceholderSpec {
  shape: PlaceholderShape;
  color: number;
  /** Resting emissive colour. */
  glow?: number;
  /** Times the body height it stands (default 1). */
  scale?: number;
  /** Dream creature: violet emissive and drifting motes. */
  dream?: boolean;
  /** Boss: a ring of light crowns it. */
  boss?: boolean;
}

export interface EnemyDef {
  id: string;
  name: string;
  model: 'placeholder' | 'brute' | 'dummy' | 'grunt' | 'slinger' | 'wisp' | 'grunt_vet' | 'slinger_vet' | 'big_coin' | 'gatekeeper' | 'robot_shooter' | 'robot_laser' | 'scrapjaw' | 'burrowmother' | 'drake' | StageModel | CreatureModel;
  /**
   * Its stages, as in Sproto Duel and Sproto Shooter, where a boss evolves as it loses health: the
   * model drawn at stage 1, 2 and 3 (keys of `MODELS`). `model` is the first of them.
   */
  stageModels?: readonly StageModel[];
  /** The look of a `model: 'placeholder'` enemy. */
  placeholder?: PlaceholderSpec;
  /**
   * How big each stage is drawn, as a share of the body (the hitbox never changes). This is what makes
   * an enemy staged: `stageModels` without it only lists the models of its kind (the Shooter's ordinary
   * enemies, which never change). A boss with one model for every stage (the Shooter's monsters) has
   * this alone.
   */
  stageScale?: readonly number[];
  /** Extra names a quest's `kill` objective matches (an Orchard Grunt is still a `grunt`). */
  tags?: string[];
  hp: number;
  poise: number;
  /** Elites take no hitstun until their poise breaks. */
  elite: boolean;
  /** A Sigil Construct: immune to everything but its lesson's answer (sim/combat/sigils.ts). */
  sigil?: SigilLesson;
  /** A Rank Construct: immune to everything but its rune's answer (sim/combat/sigils.ts). */
  runes?: RuneLock;
  /** Training dummies refill their HP instead of dying (unless `breakable`). */
  dummy?: 'passive' | 'swing' | 'shooter';
  /** A dummy that breaks (dies) and comes back after `respawnTicks` (quest training). */
  breakable?: boolean;
  /** XP for the kill (plan §5). */
  xp: number;
  body: { radius: number; height: number };
  /** How many times its authored size it stands (enemyScale.ts; absent: 1). */
  size?: number;
  defense: { physical: number; arcane: number };
  profile: { damage: Record<DamageKind, Affinity>; status: { burn: Affinity; chill: Affinity; shock: Affinity } };
  level: number;
  moveSpeed: number;
  turnRate: number;
  /** Ticks staggered when the poise breaks. */
  staggerTicks: number;
  /** Sight range and leash radius from home (m). */
  aggroRange: number;
  leashRange: number;
  /**
   * Aggro needs a clear line to the player. Unhurt, and not already chasing, this enemy ignores a
   * player it cannot see, so cave rock blocks awareness. Absent on every surface enemy.
   */
  needsSight?: boolean;
  /** Ticks dead before it respawns at home (sandbox). */
  respawnTicks: number;
  moves: EnemyMoveDef[];
  /** Ranged enemies keep to this band of distance (m), backstepping when you close in. */
  keepRange?: [number, number];
  /** Blinks this far away after taking this many melee hits in a row (Hex Wisp). */
  blink?: { hits: number; distance: number };
  /** Floats this high above the ground (m; presentation and hitbox height). */
  hover?: number;
  /** Uses attack tokens (bosses and dummies don't). */
  usesTokens?: boolean;
  /** Giants (expansion plan §3.3): weak spots, where the lock-on aims, and how far the camera pulls back. */
  weakSpots?: WeakSpotDef[];
  lockPoint?: { forward?: number; up: number };
  cameraScale?: number;
  /** Damage taken while Broken (its poise broke). */
  brokenDamage?: number;
  /** A boss fight's rules; the brain is `sim/systems/boss.ts`. */
  boss?: BossDef;
  /** It fights in the air; the brain is `sim/systems/drake.ts`. */
  drake?: DrakeDef;
  /** Below this fraction of max HP it calls `count` of `def` (Big Coin's bell). Once per life. */
  adds?: { below: number; def: string; count: number; cue: 'bell' };
}

const NORMAL_PROFILE = { damage: { physical: 'normal', arcane: 'normal' }, status: { burn: 'normal', chill: 'normal', shock: 'normal' } } as const;

const dummyBase = {
  model: 'dummy',
  xp: 0,
  hp: 400,
  poise: 30,
  elite: false,
  body: { radius: 0.4, height: 1.8 },
  defense: { physical: 0, arcane: 0 },
  profile: NORMAL_PROFILE,
  level: 1,
  moveSpeed: 0,
  turnRate: Math.PI / 2,
  staggerTicks: 50,
  aggroRange: 14,
  leashRange: 999,
  respawnTicks: 60,
} as const;

export const ENEMIES: Record<string, EnemyDef> = {
  dummy_passive: { ...dummyBase, id: 'dummy_passive', name: 'Training Dummy', dummy: 'passive', moves: [] },
  dummy_straw: { ...dummyBase, id: 'dummy_straw', name: 'Straw Dummy', dummy: 'passive', breakable: true, hp: 40, xp: 5, respawnTicks: 600, moves: [] },
  dummy_swing: {
    ...dummyBase,
    id: 'dummy_swing',
    name: 'Swinging Dummy',
    dummy: 'swing',
    moves: [
      { id: 'swing', windup: 24, active: 6, recovery: 30, damage: 8, kind: 'physical', poise: 10, hitbox: { forward: 1.0, up: 1.1, radius: 0.9 }, range: 2.6, weight: 1, cooldown: 90, trackUntil: 0.5, hitstop: 3 },
      // Every third swing of the parry drill: the same blow, a shorter wind-up, so the gold glint closes faster.
      { id: 'swing_fast', windup: DRILL_FAST_WINDUP, active: 6, recovery: 20, damage: 8, kind: 'physical', poise: 10, hitbox: { forward: 1.0, up: 1.1, radius: 0.9 }, range: 2.6, weight: 0, cooldown: 0, trackUntil: 0.5, hitstop: 3, chainOnly: true },
    ],
  },
  dummy_shooter: {
    ...dummyBase,
    id: 'dummy_shooter',
    name: 'Coin Dummy',
    dummy: 'shooter',
    moves: [
      { id: 'coin', windup: 24, active: 1, recovery: 40, damage: 6, kind: 'physical', poise: 8, hitbox: { forward: 0.6, up: 1.3, radius: 0.2 }, range: 18, weight: 1, cooldown: 100, trackUntil: 1, hitstop: 3, projectile: { speed: 14, radius: 0.25, range: 22 } },
    ],
  },
  brute: {
    id: 'brute',
    name: 'Thornwood Brute',
    model: 'brute',
    xp: 60,
    hp: 220,
    poise: 70,
    elite: true,
    body: { radius: 0.75, height: 2.4 },
    defense: { physical: 0, arcane: 0 },
    profile: { damage: { physical: 'normal', arcane: 'resist' }, status: { burn: 'resist', chill: 'weak', shock: 'normal' } },
    level: 2,
    moveSpeed: 3.4,
    turnRate: Math.PI * 1.1,
    staggerTicks: 70,
    aggroRange: 18,
    leashRange: 35,
    respawnTicks: 240,
    moves: [
      { id: 'punch', windup: 24, active: 6, recovery: 26, damage: 22, kind: 'physical', poise: 20, hitbox: { forward: 1.6, up: 1.3, radius: 0.85 }, range: 2.7, weight: 3, cooldown: 0, trackUntil: 0.65, hitstop: 4, clip: 'punch', token: { pool: 'melee', cost: 1 } },
      { id: 'kick', windup: 30, active: 6, recovery: 30, damage: 26, kind: 'physical', poise: 25, hitbox: { forward: 1.5, up: 0.7, radius: 0.95 }, range: 2.5, weight: 2, cooldown: 60, knockback: 3, hyperArmor: true, trackUntil: 0.6, hitstop: 6, clip: 'kick', token: { pool: 'melee', cost: 2 } },
      { id: 'slam', windup: 42, active: 6, recovery: 44, damage: 45, kind: 'physical', poise: 40, hitbox: { forward: 2.0, up: 0.3, radius: 1.9 }, range: 3.2, weight: 1.5, cooldown: 150, unblockable: true, knockback: 2, hyperArmor: true, trackUntil: 0.5, decal: 'jagged', hitstop: 8, clip: 'punch', token: { pool: 'melee', cost: 2 } },
    ],
    usesTokens: true,
  },
  // M1b: the three standard archetypes (plan §4.9). Each has a clear profile so a mixed camp
  // forces switching between the staff and spells.
  grunt: {
    id: 'grunt',
    name: 'Sprout Grunt',
    model: 'grunt',
    xp: 12,
    hp: 55,
    poise: 20,
    elite: false,
    body: { radius: 0.35, height: 1.3 },
    defense: { physical: 0, arcane: 0 },
    profile: { damage: { physical: 'normal', arcane: 'normal' }, status: { burn: 'weak', chill: 'normal', shock: 'normal' } },
    level: 1,
    moveSpeed: 4.4,
    turnRate: Math.PI * 1.6,
    staggerTicks: 50,
    aggroRange: 18,
    leashRange: 35,
    respawnTicks: 300,
    usesTokens: true,
    moves: [
      { id: 'swipe', windup: 20, active: 5, recovery: 22, damage: 10, kind: 'physical', poise: 10, hitbox: { forward: 0.9, up: 0.7, radius: 0.65 }, range: 1.5, weight: 3, cooldown: 0, trackUntil: 0.6, hitstop: 3, clip: 'cast', token: { pool: 'melee', cost: 1 } },
      { id: 'leap', windup: 30, active: 14, recovery: 26, damage: 14, kind: 'physical', poise: 14, hitbox: { forward: 0.6, up: 0.6, radius: 0.8 }, range: 6, minRange: 3, weight: 1, cooldown: 240, trackUntil: 0.8, hitstop: 4, clip: 'cast_big', decal: 'circle', leap: { distance: 5.5 }, token: { pool: 'melee', cost: 1 } },
    ],
  },
  slinger: {
    id: 'slinger',
    name: 'Coin Slinger',
    model: 'slinger',
    xp: 18,
    hp: 70,
    poise: 25,
    elite: false,
    body: { radius: 0.35, height: 1.85 },
    defense: { physical: 0, arcane: 0 },
    profile: { damage: { physical: 'weak', arcane: 'resist' }, status: { burn: 'normal', chill: 'normal', shock: 'weak' } },
    level: 1,
    moveSpeed: 3.6,
    turnRate: Math.PI * 1.4,
    staggerTicks: 50,
    aggroRange: 20,
    leashRange: 35,
    respawnTicks: 300,
    usesTokens: true,
    keepRange: [10, 16],
    moves: [
      {
        id: 'coinBurst', windup: 24, active: 11, recovery: 30, damage: 6, kind: 'physical', poise: 8, hitbox: { forward: 0.6, up: 1.4, radius: 0.2 }, range: 18, weight: 3, cooldown: 60,
        trackUntil: 1, hitstop: 3, clip: 'cast', projectile: { speed: 15, radius: 0.25, range: 24, count: 3, interval: 5, spread: 0.1 }, token: { pool: 'ranged', cost: 1 },
      },
      {
        id: 'coinBomb', windup: 36, active: 6, recovery: 34, damage: 18, kind: 'physical', poise: 16, hitbox: { forward: 0, up: 0.5, radius: 0 }, range: 16, minRange: 4, weight: 1.5, cooldown: 200,
        trackUntil: 0, hitstop: 4, clip: 'cast_big', area: { radius: 2.6 }, decal: 'circle', token: { pool: 'ranged', cost: 1 },
      },
    ],
  },
  wisp: {
    id: 'wisp',
    name: 'Hex Wisp',
    model: 'wisp',
    xp: 18,
    hp: 80,
    poise: 30,
    elite: false,
    body: { radius: 0.4, height: 1.9 },
    defense: { physical: 0, arcane: 0 },
    profile: { damage: { physical: 'resist', arcane: 'weak' }, status: { burn: 'normal', chill: 'resist', shock: 'weak' } },
    level: 1,
    moveSpeed: 3.2,
    turnRate: Math.PI * 1.4,
    staggerTicks: 50,
    aggroRange: 20,
    leashRange: 35,
    respawnTicks: 300,
    usesTokens: true,
    keepRange: [8, 12],
    blink: { hits: 1, distance: 6 },
    hover: 0.6,
    moves: [
      {
        id: 'homingHex', windup: 26, active: 1, recovery: 34, damage: 12, kind: 'arcane', poise: 10, hitbox: { forward: 0.6, up: 1.5, radius: 0.2 }, range: 18, weight: 3, cooldown: 70,
        trackUntil: 1, hitstop: 3, clip: 'cast', projectile: { speed: 9, radius: 0.3, range: 26, homing: 1.6 }, token: { pool: 'ranged', cost: 1 },
      },
      {
        id: 'curseCircle', windup: 40, active: 6, recovery: 36, damage: 20, kind: 'arcane', poise: 16, hitbox: { forward: 0, up: 0.5, radius: 0 }, range: 14, minRange: 3, weight: 1.5, cooldown: 220,
        trackUntil: 0, hitstop: 4, clip: 'cast_big', area: { radius: 3 }, decal: 'circle', token: { pool: 'ranged', cost: 1 },
      },
    ],
  },
};

// M4 (plan §4.9, §6.5): the Orchard's Grunts (they carry the Stolen Pumpkins), Thornwood's veterans
// (the stage-2 models, ×1.6 HP, the same profile), Big Coin (S2: a Slinger with 3× HP) and the
// Gatekeeper (the unique elite before the boss: a weaving exam).
ENEMIES.grunt_orchard = { ...ENEMIES.grunt, id: 'grunt_orchard', tags: ['grunt'] };
ENEMIES.grunt_vet = { ...ENEMIES.grunt, id: 'grunt_vet', name: 'Veteran Grunt', model: 'grunt_vet', hp: 88, poise: 28, xp: 20, level: 3, tags: ['grunt'] };
// Spec §5.5: The Weaver's Thorns. Four of the Thornwood's Wisps carry a Thorn Seed (packs/c4.ts drops); the rest carry none.
ENEMIES.wisp_seeded = { ...ENEMIES.wisp, id: 'wisp_seeded', tags: ['wisp'] };
ENEMIES.big_coin = {
  ...ENEMIES.slinger, id: 'big_coin', name: 'Big Coin', model: 'big_coin', hp: 210, poise: 45, xp: 90, level: 3, body: { radius: 0.5, height: 2.3 },
  staggerTicks: 40, tags: ['slinger'],
  adds: { below: BIG_COIN_ADD_BELOW, def: BIG_COIN_ADD_DEF, count: BIG_COIN_ADD_COUNT, cue: 'bell' },
};
ENEMIES.gatekeeper = {
  id: 'gatekeeper',
  name: 'The Gatekeeper',
  model: 'gatekeeper',
  xp: 300,
  // 1,000, up from the plan's 600: the balance bot killed 600 in 10–14 s. Above about 1,100 it starts losing.
  hp: 1000,
  poise: 120,
  elite: true,
  body: { radius: 1.0, height: 3.2 },
  defense: { physical: 4, arcane: 0 },
  profile: { damage: { physical: 'resist', arcane: 'normal' }, status: { burn: 'weak', chill: 'normal', shock: 'normal' } },
  level: 5,
  moveSpeed: 3.0,
  turnRate: Math.PI * 0.9,
  staggerTicks: 80,
  aggroRange: 20,
  leashRange: 30,
  respawnTicks: 600,
  usesTokens: true,
  moves: [
    { id: 'smash', windup: 34, active: 6, recovery: 32, damage: 30, kind: 'physical', poise: 30, hitbox: { forward: 2.0, up: 1.0, radius: 1.3 }, range: 3.4, weight: 2, cooldown: 60, hyperArmor: true, trackUntil: 0.6, hitstop: 7, clip: 'smash', token: { pool: 'melee', cost: 2 } },
    // A 3-hit string: the second and third hits chain on (`followUp`); dodge each one.
    { id: 'string', windup: 28, active: 5, recovery: 8, damage: 18, kind: 'physical', poise: 14, hitbox: { forward: 1.8, up: 1.2, radius: 1.1 }, range: 3.0, weight: 2, cooldown: 120, trackUntil: 0.7, hitstop: 4, clip: 'smash', followUp: 'string2', token: { pool: 'melee', cost: 2 } },
    { id: 'string2', windup: 20, active: 5, recovery: 8, damage: 18, kind: 'physical', poise: 14, hitbox: { forward: 1.8, up: 1.2, radius: 1.1 }, range: 3.0, weight: 0, cooldown: 0, trackUntil: 0.7, hitstop: 4, clip: 'smash', followUp: 'string3', chainOnly: true, token: { pool: 'melee', cost: 2 } },
    { id: 'string3', windup: 20, active: 5, recovery: 30, damage: 18, kind: 'physical', poise: 18, hitbox: { forward: 1.9, up: 1.0, radius: 1.2 }, range: 3.0, weight: 0, cooldown: 0, trackUntil: 0.5, hitstop: 5, clip: 'smash', chainOnly: true, holdTicks: GATEKEEPER_STRING3_HOLD, token: { pool: 'melee', cost: 2 } },
    {
      id: 'ground_wave', windup: 40, active: 6, recovery: 40, damage: 35, kind: 'physical', poise: 30, hitbox: { forward: 0, up: 0.4, radius: 0 }, range: 9, minRange: 3, weight: 1, cooldown: 300,
      unblockable: true, hyperArmor: true, trackUntil: 0, hitstop: 8, clip: 'smash', area: { radius: 3.5 }, decal: 'jagged', token: { pool: 'melee', cost: 2 },
    },
  ],
};

Object.assign(ENEMIES, C4_ENEMIES, SHOOTER_ENEMIES, DUEL_BOSS_ENEMIES);
// M5: the boss of the Old Quarry.
ENEMIES.scrapjaw = SCRAPJAW;
// C5: the boss of the Deep Seam.
ENEMIES.burrowmother = BURROWMOTHER;
// C6: the boss over the Orchard.
ENEMIES.skyfire_drake = DRAKE;

// Rootdeep variants copy the bodies above, including the unscaled elites. The scale loop below
// then grows rd_brute and deep_warden with the rest of ENEMY_SIZES. Registering after that loop
// would leave them at the authored size.
registerRootdeepEnemies(ENEMIES);

// The very strong tower over the player: every elite and boss, grown as a whole (enemyScale.ts).
for (const [id, k] of Object.entries(ENEMY_SIZES)) ENEMIES[id] = scaleEnemy(ENEMIES[id], k);

export type EnemyId = keyof typeof ENEMIES;
