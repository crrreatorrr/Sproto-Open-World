import { wellInput } from './systems/starwell';
import { chestLidAngle } from '../content/chest';
import { PLAYER_STATS } from '../content/combat';
import { classOf, type ClassId } from '../content/classes';
import { ENEMIES, type EnemyMoveDef } from '../content/enemies';
import { affixedMove } from '../content/enemyScale';
import type { LevelDef } from '../content/sandbox';
import { WAVE_CENTRE, WAVE_GAP, WAVES } from '../content/waves';
import { cellKey, cellOf, type CellColliders } from '../content/world/format';
import { DIALOGUE } from '../content/dialogue';
import { MOUNT } from '../content/mounts';
import { NPCS } from '../content/npcs';
import { OBJECTS, usedFlag } from '../content/objects';
import { AFFIXES, CAMP_GENERATION_FLAG } from '../content/packs/c4';
import { DUNGEON_PORTAL_BY_PORTAL_ID } from '../content/packs/overworldMix';
import { ROOTDEEP_PORTALS, isRootdeep, portalUsable } from '../content/packs/rootdeep';
import type { ObstaclePlacement, RegionContent } from '../content/world/sproutvaleContent';
import { SAVE_SCHEMA, type SaveFile } from '../save/schema';
import { getDungeon } from '../content/dungeons/catalog';
import { dungeonFoe, encounterLevel } from '../content/dungeons/foes';
import type { Condition } from '../content/quests';
import { syncRunes } from './combat/sigils';
import type { DungeonId } from '../content/dungeons/types';
import { GUN_HEAT, computeGunStats, gunDef, hasInfiniteReserve, nextZoom, zoomStepsOf, ZOOM_FEEL, type GunRef, type GunSkillMods, type GunType } from '../content/guns';
import { GUN_CRIT_DAMAGE, SIM_HZ, createGunRuntimeState, heatMults, stepGunFire, type GunFireResult, type GunRuntimeState } from './combat/ballistics';
import { canDualWield, createDualWieldState, stepDualWieldFire } from './combat/dualWield';
import { aimShot, type GunHand, type WorldRay } from './combat/gunAim';
import { createDungeonSession, stepDungeon, switchInReach, type DungeonEvent, type DungeonSessionState } from './dungeon/DungeonDirector';
import { computeClassModifiers, type ClassCombatModifiers } from './systems/classSkills';
import { createMovementTechState, stepMovementTech, type MovementTechState } from './systems/movementTech';
import { BTN, idleInput, type InputCommand } from './commands';
import {
  ALL_SPELLS, availableChoices, checkAll, giveItem, grantXp, interactTarget, newProgress, onKill, pickups, playerRpg, questOffers, questTick, recompute, triggers, type RpgCtx,
  fullAmmo, refillTonics,
} from './systems/rpg';
import { carryWanted, questPolish, strayAdds } from './systems/encounters';
import { LENS_PREVIEW_FLAG } from '../content/packs/encounterTune';
import { DT, MOVE, PLAYER_BODY } from '../content/tuning';
import { enemyBrains, muzzle } from './ai/brain';
import type { CommandMap } from './commands';
import { resolveAim } from './combat/aim';
import { PERK, classMods, elementalProc, perkRun } from './combat/classPerks';
import { hurtChest } from './combat/geometry';
import { perkCasts } from './combat/spells';
import { kill, resolveAttacks, resolveHit } from './combat/hits';
import { lockOn } from './combat/lockon';
import { inHitstopOrStun, iframes, playerCombat, wishDir, type CombatCtx, type Motion } from './combat/playerCombat';
import { wallBarrier } from './combat/powers/bramble';
import { stepPowers } from './combat/powers/index';
import { stepPachaSpells } from './combat/pachaSpells';
import { pachaGunTick } from './combat/pachaGunfire';
import { inPacha } from '../content/mastery';
import { stepProjectiles } from './combat/projectiles';
import { applyStatus, tickStatuses } from './combat/statuses';
import { defaultAbilities, defaultAmmo, type Combat, type Entity, type EntityId, type Hazard, type PlayerId, type Team, type WorldState } from './entity';
import type { SimEvent } from './events';
import { hashValue } from './hash';
import type { Vec3 } from './math';
import { GROUP, PhysicsWorld } from './physics/PhysicsWorld';
import { Rng, type RngState } from './rng';
import { applyAffix, rollCampAffix } from './systems/affixes';
import { stepHazards } from './combat/hazards';
import { bossArena, bossEngaged, bossPhases, newBossState, type BossHost } from './systems/boss';
import { locomotion } from './systems/locomotion';
import { attunedSet, gearLocked, markTargeted } from './systems/loadout';
import { relicSlowTick } from './systems/relics';
import { mountCalls, MOUNT_RUNNER } from './systems/mountCall';
import { cancelMount, followRiders, ridingMotion } from './systems/riding';
import { vitals } from './systems/vitals';
import { dreamActions, isDreaming, stepDream, syncLayer, type DreamHost } from './systems/dream';
import { flyCondor, signalCondor } from './systems/condor';
import { wander } from './systems/wander';
import { edgeWardens } from './systems/edgeWarden';
import { godVitals } from './systems/god';
import { SHRINE_ARRIVE_OFFSET, wieldsPhone } from './systems/travel';
import { masteryTick } from './systems/mastery';
import { Finder } from './systems/finding';
import type { ReadonlySimView } from './view';

/** The wave runner's state (`?sandbox=1`). */
export interface WaveState {
  /** Index into WAVES of the current (or next) wave. */
  index: number;
  /** Times the wave list has looped (each loop adds a Grunt). */
  loop: number;
  enemiesLeft: number;
  /** Ticks until the next wave arrives (0 while a wave is being fought). */
  nextIn: number;
  /** The current wave's enemies. */
  ids: EntityId[];
}

export interface SimSnapshot {
  now: number;
  nextId: number;
  entities: Entity[];
  players: [PlayerId, EntityId][];
  rng: Record<string, RngState>;
  wave: WaveState | null;
  /** Camp members still waiting for their horn. */
  pendingWaves?: { camp: string; def: string; pos: Vec3; yaw: number; wave: number; carry?: string }[];
  world?: WorldState;
  /** `${entityId}:${triggerId}` for every player inside a trigger volume. */
  triggers?: string[];
  /** Each player's gun in hand: its magazine, reload and zoom. */
  guns?: [PlayerId, GunEntry][];
  gunReady?: [PlayerId, Record<string, number>][];
}

/** Ticks a dead wave enemy lies there before it's removed (wave enemies don't respawn). */
const WAVE_CORPSE_TICKS = 150;
/** A dead camp enemy lies there until a rest, but its body is out of view after this long (render's `CORPSE_TICKS`). */
const CAMP_CORPSE_TICKS = 180;
/** The bull's body as `placeMountBody` wants it. */
const MOUNT_BODY = [MOUNT.bodyHalfWidth, MOUNT.bodyHalfLength, MOUNT.bodyHeight / 2] as const;
/** How far inside the bull's body someone must be to keep it from turning solid (m): leaning on it doesn't count. */
const MOUNT_OVERLAP = 0.03;
/** Settling content placements: rays start this high (m; above any terrain or prop) and go down twice as far. */
const SETTLE_FROM_Y = 200;
/** The view's `revealed` before any tick has run, or for a player with no Seer's Eye. */
const NOTHING_REVEALED: ReadonlySet<string> = new Set();
/** Most colliders created per tick when cells stream in (plan §3.2); a heightfield counts as one. */
export const CELL_COLLIDERS_PER_TICK = 96;

interface QueuedCell {
  key: string;
  cells: CellColliders;
  bodyMade: boolean;
  /** Next prop shape to add. */
  next: number;
}

/** World flags that hold a tick of this session (the clock restarts at 0 on load), never saved. */
const SESSION_FLAGS: readonly string[] = [LENS_PREVIEW_FLAG];

/** A copy of the world state for a save, or from one, without the session-only flags. */
/** Put a summoned enemy offstage (its own hold, so a hold made by another system is never released here). */
function holdSummon(e: Entity): void {
  if (!e.brain || e.brain.held) return;
  e.brain.held = true;
  e.summonHold = true;
}

function savedWorld(world: WorldState): WorldState {
  const copy = structuredClone(world);
  for (const k of SESSION_FLAGS) delete copy.flags[k];
  return copy;
}

/**
 * The whole gameplay simulation (plan §2.2). `tick()` advances exactly one 60 Hz step from the
 * commands it is given; nothing else changes gameplay state. Pure: no three.js, DOM, clock or
 * Math.random (tests/architecture.test.ts). Call `initPhysics()` before constructing one.
 */
export interface GunTickEvent {
  entity: EntityId;
  gunType: GunType;
  fired: boolean;
  hand: 'right' | 'left' | 'single';
  hit: boolean;
  crit: boolean;
  reloadStarted: boolean;
  reloadCompleted: boolean;
  /** The trigger was pulled on an empty gun with nothing left to load. */
  dryFire: boolean;
  /** The shot's kick on the view: up, and a little to one side (degrees). */
  recoil: { pitchDeg: number; yawDeg: number };
  /** Where the shot left the gun (the sim's barrel point); a view may draw from the model's own. */
  muzzle: Vec3;
  /** One line per hitscan ray this tick, from the barrel to where it ended. */
  tracers: readonly { from: Vec3; to: Vec3 }[];
}

/** One player's gun in hand: which gun and bar slot, its magazine and timers, and what it points at. */
export interface GunEntry {
  gunId: string;
  slot: number;
  runtime: GunRuntimeState;
  aim?: GunAimView;
  faceTicks?: number;
}

/** After a shot the body keeps facing the aim this long (ticks), so a burst does not swing it about. */
const GUN_FACE_TICKS = 40;

/** What a player's gun is pointed at this tick, for the crosshair. */
export interface GunAimView {
  /** The world point under the crosshair. */
  point: Vec3;
  /** Where a shot would land instead: something is between the barrel and that point. */
  blocked: Vec3 | null;
}

const isDead = (e: Entity | undefined): boolean => e?.combat?.action?.kind === 'dead';

export class SimWorld {
  now = 0;
  entities: Entity[] = [];
  events: SimEvent[] = [];
  readonly rng: Rng;
  readonly physics: PhysicsWorld;
  private nextId = 1;
  /** Wave runner state, or null outside the wave runner. */
  wave: WaveState | null = null;
  /** Active instanced Campaign Dungeon session (L01-L10), or null outside dungeon mode. */
  dungeon: DungeonSessionState | null = null;
  /** Dungeon events emitted during the most recent tick. */
  dungeonEvents: readonly DungeonEvent[] = [];
  /** Gun fire/hit/reload events emitted during the most recent tick. */
  gunEvents: readonly GunTickEvent[] = [];
  /** Per-player ability-gated movement tech state (Slide, Dash, Double-Jump, Grapple). */
  private readonly moveTech = new Map<PlayerId, MovementTechState>();
  /** Per-player gun runtime state (magazine, reload progress). */
  private readonly gunState = new Map<PlayerId, GunEntry>();
  /**
   * The tick each player's guns may fire again, by gun id, kept while the gun is put away: a swap to
   * another weapon and back never cuts a slow gun's fire cooldown short. Part of the snapshot.
   */
  private readonly gunReady = new Map<PlayerId, Record<string, number>>();
  /** Camp members that wait for a horn (the second Pest Control wave). Part of the snapshot. */
  private pendingWaves: { camp: string; def: string; pos: Vec3; yaw: number; wave: number; carry?: string }[] = [];
  /** World flags, opened chests, killed uniques (plan §2.8). */
  world: WorldState = { flags: {}, openedChests: [], killedUniques: [] };
  /** Region content for the RPG layer: trigger volumes, chest contents, shrine positions. */
  private triggerList: RegionContent['triggers'] = [];
  private readonly insideTriggers = new Set<string>();
  private readonly chests = new Map<string, { items: { item: string; count: number }[]; sprouts?: number; masteryXp?: number }>();
  private readonly places = new Map<string, Vec3>();
  /** Streamed cells whose colliders are fully built, and the ones still being built. */
  private readonly readyCells = new Set<string>();
  private cellQueue: QueuedCell[] = [];
  private readonly byId = new Map<EntityId, Entity>();
  private readonly players = new Map<PlayerId, EntityId>();
  private readonly roView: ReadonlySimView;
  /** The finding tools' sites and what each player's tools show (systems/finding.ts). Derived, never saved. */
  private readonly finder = new Finder();

  constructor(readonly level: LevelDef, readonly seed = 1) {
    this.rng = new Rng(seed);
    this.physics = new PhysicsWorld(level);
    // Closures over the world (not `this` aliases): the view stays live as state changes.
    const get = () => this;
    this.roView = {
      get now() {
        return get().now;
      },
      get entities() {
        return get().entities;
      },
      get events() {
        return get().events;
      },
      get: (id) => this.byId.get(id),
      playerEntity: (p) => this.playerEntity(p),
      raycast: (o, d, m) => this.physics.raycast(o, d, m),
      // The camera's boom: the world only, so a standing bull is not a wall to it (CAM-01).
      sphereCast: (o, d, r) => this.physics.sphereCast(o, d, r, GROUP.WORLD),
      hash: () => this.hash(),
      get wave() {
        return get().wave;
      },
      get revealed() {
        return get().finder.of(0)?.revealed ?? NOTHING_REVEALED;
      },
      get leyTarget() {
        return get().finder.of(0)?.leyTarget ?? null;
      },
      get switchInReach() {
        const d = get().dungeon, at = get().playerEntity(0)?.tf.pos;
        return d && at ? switchInReach(d, [at.x, at.y, at.z]) : null;
      },
      cellAnchors: () => this.cellAnchors(),
      cellReady: (cx, cz) => this.cellReady(cx, cz),
      get waitingForGround() {
        return get().waitingForGround();
      },
      get world() {
        return get().world;
      },
      get dreaming() {
        return !!get().playerEntity(0)?.dream;
      },
      get lucidity() {
        return get().playerEntity(0)?.dream?.lucidity ?? 0;
      },
      aimTarget: (pl, ray) => {
        const p = this.playerEntity(pl);
        return p ? (resolveAim(this.entities, this.physics, p, ray).target?.id ?? null) : null;
      },
      interactTarget: (pl) => {
        const p = this.playerEntity(pl);
        const t = p ? interactTarget(p, this.entities) : null;
        return t ? { entity: t.e.id, id: t.id, kind: t.kind, name: t.name } : null;
      },
      dialogueChoices: (pl) => {
        const p = this.playerEntity(pl)?.progress;
        if (!p?.dialogue) return [];
        const node = DIALOGUE[NPCS[p.dialogue.npc]?.dialogue ?? p.dialogue.npc]?.nodes[p.dialogue.node];
        return node ? availableChoices(node, p, this.world) : [];
      },
      locate: (id) => this.locate(id),
      questOffers: (pl) => {
        const p = this.playerEntity(pl)?.progress;
        return p ? questOffers(p, this.world).filter((o) => this.places.has(o.npc)) : [];
      },
      gearLocked: (pl) => {
        const p = this.playerEntity(pl);
        return !!p && gearLocked(p, this.now);
      },
    };
  }

  view(): ReadonlySimView {
    return this.roView;
  }

  get(id: EntityId): Entity | undefined {
    return this.byId.get(id);
  }

  playerEntity(player: PlayerId): Entity | undefined {
    const id = this.players.get(player);
    return id === undefined ? undefined : this.byId.get(id);
  }

  /** Spawn a player of a class (content/classes.ts). A save loaded after this keeps its own class. */
  spawnPlayer(player: PlayerId, pos: Vec3 = this.spawnPoint(), yaw = this.level.spawn.yaw, cls: ClassId = 'wizard'): Entity {
    const e: Entity = {
      id: this.nextId++,
      kind: 'player',
      owner: player,
      tf: { pos: { ...pos }, prevPos: { ...pos }, yaw, prevYaw: yaw, vel: { x: 0, y: 0, z: 0 } },
      body: { radius: PLAYER_BODY.radius, height: PLAYER_BODY.height },
      loco: { grounded: true, sprinting: false, jumpBuffer: 0, coyote: 0, speed: 0, landedTicks: 1 },
      vitals: { hp: PLAYER_STATS.hp, hpMax: PLAYER_STATS.hp, stamina: PLAYER_STATS.stamina, staminaMax: PLAYER_STATS.stamina, mana: PLAYER_STATS.mana, manaMax: PLAYER_STATS.mana, staminaDelay: 0 },
      combat: newCombat('player', 1, 1, PLAYER_STATS.defense, PLAYER_STATS.level),
      // The yard and the wave runner know every spell; a streamed world starts with Bolt.
      progress: newProgress(this.streamed ? ['bolt'] : ALL_SPELLS, cls),
      view: { model: classOf(cls).model },
    };
    recompute(e);
    this.add(e);
    this.players.set(player, e.id);
    this.events.push({ type: 'spawn', entity: e.id });
    return e;
  }

  /**
   * Spawn a streamed region's RPG content (plan M3): NPCs, shrines, chests, enemies and trigger
   * volumes. (A streamed world's player already starts with Bolt only; the rest are learned.)
   */
  populateWorld(content: RegionContent): void {
    this.spawnContent(content);
    this.rollCampAffixes();
    // A copy: the caller's lists may grow later (WORLD_CONTENT does when the expansion registers).
    this.triggerList = [...content.triggers];
    for (const t of content.triggers) this.places.set(t.id, { x: t.pos[0], y: t.pos[1], z: t.pos[2] });
  }

  /**
   * More of the world's content after it began: the expansion packs, which load after Play
   * (src/app/expansion.ts). Each placement spawns as `populateWorld` would have spawned it, so a
   * world that had it from the start and one that gets it now hold the same: the same defs, the
   * camps' affixes from the same seeded roll, opened chests and used objects from the world's state,
   * and the uniques already killed left out. Call between ticks.
   */
  addContent(content: Partial<RegionContent>): void {
    const before = new Set(this.entities.map((e) => e.id));
    this.spawnContent(content);
    const added = this.entities.filter((e) => !before.has(e.id));
    this.rollCampAffixes(added);
    for (const x of added) if (x.brain?.unique && this.world.killedUniques.includes(x.brain.unique)) this.remove(x.id);
    // A trigger the world already has (by id) is not added twice.
    const known = new Set(this.triggerList.map((t) => t.id));
    const triggers = (content.triggers ?? []).filter((t) => !known.has(t.id));
    this.triggerList = [...this.triggerList, ...triggers];
    for (const t of triggers) this.places.set(t.id, { x: t.pos[0], y: t.pos[1], z: t.pos[2] });
    this.releaseContentHold();
  }

  /**
   * While the expansion's content is still on its way, an interact press at something (a talk, a
   * chest, a shrine, an object, a portal) is held, not resolved, so it never meets a graph or a hook
   * the expansion changes. `addContent` ends the wait, and the held press resolves on the next tick
   * if the player still faces the same thing; otherwise it is dropped. A press at nothing passes.
   */
  contentPending = false;
  /** The thing each player's held press was at. */
  private readonly heldInteracts = new Map<PlayerId, EntityId>();
  private readonly releasedInteracts = new Map<PlayerId, EntityId>();

  /** The wait is over (the content joined, or the app gave up on it for now): held presses go on. */
  releaseContentHold(): void {
    if (!this.contentPending) return;
    this.contentPending = false;
    for (const [player, target] of this.heldInteracts) this.releasedInteracts.set(player, target);
    this.heldInteracts.clear();
  }

  private spawnContent(content: Partial<RegionContent>): void {
    const from = this.entities.length;
    for (const n of content.npcs ?? []) {
      const def = NPCS[n.npc];
      const pos = { x: n.pos[0], y: n.pos[1], z: n.pos[2] };
      this.add({
        id: this.nextId++, kind: 'npc', tf: { pos, prevPos: { ...pos }, yaw: n.yaw, prevYaw: n.yaw, vel: { x: 0, y: 0, z: 0 } },
        view: { model: def.model },
        ...(n.npc === 'condor'
          ? { npc: { id: n.id, flight: { home: { ...pos }, until: 0, cooldown: 0, talking: false } } }
          : { body: { ...def.body }, npc: { id: n.id }, ...(this.streamed ? { settle: true as const } : {}) }),
        ...(n.layer ? { layer: n.layer } : {}),
      });
      this.places.set(n.id, { ...pos });
    }
    for (const s of content.shrines ?? []) this.addInteractable(s.id, 'shrine', s.pos, s.yaw, false, s.layer);
    for (const c of content.chests ?? []) {
      this.chests.set(c.id, { items: c.chest.items, sprouts: c.chest.sprouts, ...(c.chest.masteryXp ? { masteryXp: c.chest.masteryXp } : {}) });
      this.addInteractable(c.id, 'chest', c.pos, c.yaw, this.world.openedChests.includes(c.id), c.layer, c.hidden, c.chest.model);
    }
    for (const m of content.mounts ?? []) {
      const pos = { x: m.pos[0], y: m.pos[1], z: m.pos[2] };
      this.add({
        id: this.nextId++, kind: 'mount', tf: { pos, prevPos: { ...pos }, yaw: m.yaw, prevYaw: m.yaw, vel: { x: 0, y: 0, z: 0 } },
        mount: { rider: null, home: { ...pos }, homeYaw: m.yaw, speed: 0 }, view: { model: MOUNT.id },
        ...(this.streamed ? { settle: true as const } : {}),
      });
      this.places.set(m.id, { ...pos });
      this.physics.placeMountBody(this.nextId - 1, pos, MOUNT_BODY, m.yaw, false);
      this.physics.addMountRunner(this.nextId - 1, MOUNT_RUNNER, pos);
    }
    for (const o of content.objects ?? []) this.addInteractable(o.id, 'object', o.pos, o.yaw, (this.world.flags[usedFlag(o.id)] ?? 0) !== 0, o.layer, o.hidden);
    // Hidden until syncPortals. A portal's `used` means sealed, not spent.
    for (const p of content.portals ?? []) this.addInteractable(p.id, 'portal', p.pos, p.yaw, true, p.layer);
    for (const o of content.obstacles ?? []) this.addObstacle(o);
    for (const en of content.enemies ?? []) {
      const e = this.spawnEnemy(en.def, { x: en.pos[0], y: en.pos[1], z: en.pos[2] }, en.yaw);
      if (en.layer) e.layer = en.layer;
      // Called up by its conditions (Pacha's Constructs, Wardens and hunts): offstage until they hold.
      if (en.when) {
        this.summonGates.set(e.id, en.when);
        holdSummon(e);
      }
    }
    // Camps (M4): members around the camp centre; each stays dead until a rest or a respawn.
    for (const camp of content.camps ?? []) {
      for (const m of camp.members) {
        const pos = { x: camp.pos[0] + m.at[0], y: camp.pos[1], z: camp.pos[2] + m.at[1] };
        if ((m.wave ?? 1) > 1) {
          this.pendingWaves.push({ camp: camp.id, def: m.def, pos, yaw: m.yaw ?? 0, wave: m.wave!, ...(m.carry ? { carry: m.carry } : {}) });
          continue;
        }
        const e = this.spawnEnemy(m.def, pos, m.yaw ?? 0);
        e.brain!.camp = camp.id;
        if (m.unique) e.brain!.unique = m.unique;
        if (m.wave) e.brain!.wave = m.wave;
        if (m.carry) {
          e.brain!.carry = m.carry;
          e.brain!.carryHome = m.carry;
        }
      }
    }
    // Layered placements start in or out of the layer showing now (a pack added mid-dream too).
    const dreaming = isDreaming(this.entities);
    for (const e of this.entities.slice(from)) if (e.layer) syncLayer(e, dreaming);
  }

  /**
   * Give every camp the affix this generation rolled (expansion plan §3.6). Uniques are never
   * affixed; a champion affix (Colossal) goes on the camp's first member that isn't already an elite.
   * Rolling for some members only (a pack added, a later wave), a champion the camp already has
   * outside `among` counts: one per camp (ENM-10).
   */
  private rollCampAffixes(among: readonly Entity[] = this.entities): void {
    const generation = this.world.flags[CAMP_GENERATION_FLAG] ?? 0;
    const champions = new Set<string>();
    if (among !== this.entities) {
      const rolling = new Set(among);
      for (const e of this.entities) {
        const a = e.brain?.affix;
        if (e.brain?.camp && a && AFFIXES[a].champion && !rolling.has(e)) champions.add(e.brain.camp);
      }
    }
    for (const e of among) {
      const camp = e.brain?.camp;
      if (!camp || e.brain!.unique) continue;
      let affix = rollCampAffix(this.seed, camp, generation);
      if (affix && AFFIXES[affix].champion) {
        if (champions.has(camp) || ENEMIES[e.brain!.def].elite) affix = null;
        else champions.add(camp);
      }
      if (applyAffix(e, affix)) this.physics.addCharacter(e.id, e.body!, e.tf.pos);
    }
  }

  private addInteractable(id: string, kind: 'shrine' | 'chest' | 'object' | 'portal', p: [number, number, number], yaw: number, used: boolean, layer?: 'dream' | 'waking', hidden?: 'illusion', model?: string): void {
    const pos = { x: p[0], y: p[1], z: p[2] };
    this.add({
      id: this.nextId++, kind: 'interactable', tf: { pos, prevPos: { ...pos }, yaw, prevYaw: yaw, vel: { x: 0, y: 0, z: 0 } },
      interactable: { id, kind, used, ...(hidden ? { hidden } : {}) }, view: { model: kind === 'object' ? (OBJECTS[id]?.model ?? 'object') : (model ?? kind) },
      ...(this.streamed ? { settle: true as const } : {}),
      ...(layer ? { layer } : {}),
    });
    this.places.set(id, { ...pos });
  }

  private syncFixtures(tick: number): void {
    const live = new Set<EntityId>();
    for (const e of this.entities) {
      const interaction = e.interactable;
      if (interaction?.kind !== 'shrine' && interaction?.kind !== 'chest') continue;
      if (e.settle || e.offLayer || !this.cellReady(...cellOf(e.tf.pos.x, e.tf.pos.z))) continue;
      live.add(e.id);
      this.physics.placeFixture(e.id, interaction.kind, e.tf.pos, e.tf.yaw, chestLidAngle(interaction.used, interaction.openedAt, tick));
    }
    for (const id of this.physics.fixtureIds()) if (!live.has(id)) this.physics.removeFixture(id);
  }

  /** A gate barrier or a boss's pillar: an entity whose collider `syncObstacles` keeps up to date. */
  private addObstacle(o: ObstaclePlacement): void {
    const pos = { x: o.pos[0], y: o.pos[1], z: o.pos[2] };
    this.add({
      id: this.nextId++, kind: 'area', tf: { pos, prevPos: { ...pos }, yaw: o.yaw, prevYaw: o.yaw, vel: { x: 0, y: 0, z: 0 } },
      obstacle: { id: o.id, shape: o.shape, openFlag: o.openFlag, breakable: o.breakable, broken: false, ...(o.hidden ? { hidden: o.hidden } : {}) }, view: { model: o.model },
      ...(this.streamed ? { settle: true as const } : {}),
      ...(o.layer ? { layer: o.layer } : {}),
    });
  }

  /**
   * Rapier's obstacle colliders follow the entities (and so a restored snapshot): one stands while
   * its gate is shut and it isn't broken, once it has been set down on the ground.
   */
  private syncObstacles(): void {
    const live = new Set<EntityId>();
    for (const e of this.entities) {
      const o = e.obstacle;
      if (!o) continue;
      live.add(e.id);
      // An opened gate reads as broken for good (its view fades, and a fight's reset can't shut it).
      if (o.openFlag && this.world.flags[o.openFlag]) o.broken = true;
      // An illusion wall (systems/finding.ts) never stands: it only looks like one.
      const stands = !e.settle && !o.broken && !e.offLayer && !o.hidden;
      if (stands && !this.physics.hasObstacle(e.id)) this.physics.addObstacle(e.id, e.tf.pos, o.shape);
      else if (!stands) this.physics.removeObstacle(e.id);
    }
    for (const id of this.physics.obstacleIds()) if (!live.has(id)) this.physics.removeObstacle(id);
  }

  /**
   * Rapier follows the entities here too. A bull nobody is riding is solid, once it is set down and
   * nobody is standing where it would be; in the saddle, the rider's collider is the bull's width.
   */
  private syncMountBodies(widen = true): void {
    for (const e of this.entities) {
      if (e.mount) {
        this.physics.placeMountBody(e.id, e.tf.pos, MOUNT_BODY, e.tf.yaw, !e.settle && e.mount.rider === null && !e.mount.call && this.mountSpotClear(e));
        this.physics.setMountRunning(e.id, e.tf.pos, !!e.mount.call);
      }
      else if (e.owner !== undefined && e.body) {
        const r = e.riding?.state === 'riding' ? e.riding : null;
        // Climbed on right against a wall: the bull stands off it to the nearest spot with room for its
        // width, which would otherwise start inside the wall and go through it (QA EDGE-13). With no
        // such spot they stay as wide as on foot.
        const room = r?.squeezed && widen ? this.physics.roomNear(e.tf.pos, e.body, MOUNT.rideRadius) : null;
        if (room) {
          e.tf.pos.x = room.x;
          e.tf.pos.z = room.z;
          delete r!.squeezed;
        }
        this.physics.setCharacterRadius(e.id, e.body, r && !r.squeezed ? MOUNT.rideRadius : e.body.radius);
      }
    }
  }

  /** Nobody is inside the bull's body: someone just climbing down, or standing where it was called to. */
  private mountSpotClear(bull: Entity): boolean {
    const sin = Math.sin(bull.tf.yaw), cos = Math.cos(bull.tf.yaw);
    return !this.entities.some((e) => {
      if (!e.body || this.unseen(e) || !this.physics.hasCharacter(e.id)) return false;
      const dx = e.tf.pos.x - bull.tf.pos.x, dz = e.tf.pos.z - bull.tf.pos.z, dy = e.tf.pos.y - bull.tf.pos.y;
      // How far they are from the box, along the ground. Leaning on its side is not being inside it.
      const out = Math.hypot(Math.max(0, Math.abs(dx * cos - dz * sin) - MOUNT.bodyHalfWidth), Math.max(0, Math.abs(dx * sin + dz * cos) - MOUNT.bodyHalfLength));
      return out < e.body.radius - MOUNT_OVERLAP && dy < MOUNT.bodyHeight && dy > -e.body.height;
    });
  }

  /** What boss fights ask of the world: adds and hazards. */
  private readonly bossHost: BossHost = {
    spawnAdd: (def, pos, yaw) => this.spawnEnemy(def, this.insideRoom(pos), yaw),
    spawnHazard: (pos, hazard) => this.spawnHazard(pos, hazard),
    flag: (id) => this.world.flags[id] ?? 0,
    groundY: (x, z, near) => {
      const hit = this.physics.raycast({ x, y: near + 20, z }, { x: 0, y: -1, z: 0 }, 60);
      // Capped near where it was aimed: the ray can land on top of a pillar.
      return hit ? Math.min(hit.point.y + 0.02, near + 1.5) : near;
    },
  };

  /**
   * A boss's adds come in a ring round it, which in a dungeon can reach past the room's wall, where there
   * is no floor: there they come in on this side of the wall.
   */
  private insideRoom(pos: Vec3): Vec3 {
    const d = this.dungeon;
    const enc = d?.activeEncounterId ? getDungeon(d.dungeonId).encounters.find((x) => x.id === d.activeEncounterId) : undefined;
    if (!enc) return pos;
    const [cx, cy, cz] = enc.triggerPos;
    const dx = pos.x - cx, dz = pos.z - cz;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return pos;
    const hit = this.physics.raycast({ x: cx, y: cy + 3, z: cz }, { x: dx / len, y: 0, z: dz / len }, len + 1);
    if (!hit) return pos;
    const k = Math.max(0, hit.distance - 1) / len;
    return { x: cx + dx * k, y: pos.y, z: cz + dz * k };
  }

  /** What the dream layer asks of the world (systems/dream.ts). */
  private readonly dreamHost: DreamHost = ((w: SimWorld): DreamHost => ({
    // Read through: each tick starts a new event list.
    get events() {
      return w.events;
    },
    place: (id) => w.locate(id),
    teleport: (e, pos) => {
      if (e.owner !== undefined) w.teleportPlayer(e.owner, pos);
    },
  }))(this);

  /** Underground, or a camp's dead whose body has faded: there is nothing to see, so nothing to bump into. */
  private unseen(e: Entity): boolean {
    const a = e.combat?.action;
    return !!e.boss?.under || !!e.brain?.held || !!e.offLayer || (!!e.brain?.camp && a?.kind === 'dead' && a.t > CAMP_CORPSE_TICKS);
  }

  /** What can't be seen has no collider; it gets its collider back when it can be. */
  private syncUnseen(): void {
    for (const e of this.entities) {
      // A held summon (`enemies[].when`) too, whatever else it is: offstage, it mustn't block the way (ENM-02).
      if ((!e.boss && !e.brain?.camp && !e.layer && !e.brain?.held && !this.summonGates.has(e.id)) || !e.body) continue;
      const solid = this.physics.hasCharacter(e.id);
      if (this.unseen(e) && solid) this.physics.removeCharacter(e.id);
      else if (!this.unseen(e) && !solid) this.physics.addCharacter(e.id, e.body, e.tf.pos);
    }
  }

  private spawnHazard(pos: Vec3, hazard: Hazard): void {
    this.add({
      id: this.nextId++, kind: 'area', tf: { pos: { ...pos }, prevPos: { ...pos }, yaw: 0, prevYaw: 0, vel: { x: 0, y: 0, z: 0 } },
      hazard, view: { model: `hazard_${hazard.kind}` },
    });
  }

  /** The player fell or left: every boss fight starts over (plan §4.10). */
  private resetBossFights(): void {
    for (const e of [...this.entities]) if (e.hazard || e.brain?.summoned) this.remove(e.id);
    for (const e of this.entities) {
      if (e.obstacle) e.obstacle.broken = false;
      if (e.boss && e.brain && e.combat?.action?.kind !== 'dead') {
        e.boss = newBossState();
        // Whole again and back at home, however the fight was left (a fall, or a teleport out of it).
        this.reset(e, e.brain.home, e.brain.homeYaw);
      }
    }
  }

  /** A boss died: its adds fall with it. */
  private bossDied(ctx: CombatCtx, boss: Entity): void {
    boss.boss!.state = 'dead';
    delete boss.boss!.under;
    ctx.events.push({ type: 'bossDefeated', boss: boss.id });
    for (const e of this.entities) if (e.brain?.summoned && e.combat?.action?.kind !== 'dead') kill(ctx, e, null);
  }

  /** A walking NPC's marker follows it: the place's own vector is updated (`locate` hands out copies). */
  private movePlace(id: string, pos: Readonly<Vec3>): void {
    const p = this.places.get(id);
    if (!p) this.places.set(id, { ...pos });
    else {
      p.x = pos.x;
      p.y = pos.y;
      p.z = pos.z;
    }
  }

  /** Where a content id is (NPC, shrine, chest, trigger), for markers. */
  locate(id: string): Vec3 | null {
    const p = this.places.get(id);
    return p ? { ...p } : null;
  }

  private spawnPickup(pos: Vec3, pickup: NonNullable<Entity['pickup']>): void {
    this.add({
      id: this.nextId++, kind: 'pickup', tf: { pos: { ...pos }, prevPos: { ...pos }, yaw: 0, prevYaw: 0, vel: { x: 0, y: 0, z: 0 } },
      pickup, view: { model: pickup.kind },
    });
  }

  /** The save file for the current state (plan §2.8). `savedAt` comes from the app's clock. */
  toSave(meta: { savedAt: string; build: string; region: string }, player: PlayerId = 0): SaveFile {
    const p = this.playerEntity(player)?.progress;
    if (!p) throw new Error('toSave: no player');
    // God mode is for this session only: a save never carries it.
    const { dialogue: _d, shop: _s, atShrine: _a, god: _g, phone: _ph, ...rest } = structuredClone(p);
    void _d;
    void _s;
    void _a;
    void _g;
    void _ph;
    return { schema: SAVE_SCHEMA, ...meta, player: rest, world: savedWorld(this.world) };
  }

  /** Load a save into the spawned player and the world (call after spawnPlayer / populateWorld). */
  applySave(save: SaveFile, player: PlayerId = 0): void {
    const e = this.playerEntity(player);
    if (!e) throw new Error('applySave: no player');
    delete e.wellStart;
    delete e.wellHeld;
    e.progress = { ...structuredClone(save.player), dialogue: null, shop: null, atShrine: null };
    // A save carried in without migrate (a dungeon's return) may predate attunement.
    e.progress.attuned = attunedSet(e.progress.attuned, e.progress.spells, e.progress.loadout);
    const p = e.progress;
    p.weapons ??= [p.equipment.staff, null, null, null];
    p.activeWeaponSlot ??= 0;
    p.guns ??= [];
    p.ammo ??= defaultAmmo();
    p.abilities ??= defaultAbilities();
    p.dungeonProgress ??= {};
    const activeWeapon = p.weapons[p.activeWeaponSlot];
    if (activeWeapon && !p.guns.some((g) => g.uid === activeWeapon)) p.equipment.staff = activeWeapon;
    else if (!activeWeapon) p.weapons[p.activeWeaponSlot] = p.equipment.staff;
    e.view = { ...e.view, model: classOf(e.progress.class).model };
    // A save made before session ticks were kept out still has them: drop them, the clock restarts.
    this.world = savedWorld(save.world);
    this.rollCampAffixes();
    for (const x of this.entities) {
      if (x.interactable?.kind === 'chest') {
        x.interactable.used = this.world.openedChests.includes(x.interactable.id);
        delete x.interactable.openedAt;
      }
      if (x.interactable?.kind === 'object') x.interactable.used = (this.world.flags[usedFlag(x.interactable.id)] ?? 0) !== 0;
    }
    for (const x of [...this.entities]) if (x.brain?.unique && this.world.killedUniques.includes(x.brain.unique)) this.remove(x.id);
    recompute(e);
    e.vitals!.hp = e.vitals!.hpMax;
    e.vitals!.mana = e.vitals!.manaMax;
    e.vitals!.stamina = e.vitals!.staminaMax;
    // A dream is never saved: a save loads awake, at the shrine it was made from (Review Focus 2).
    delete e.dream;
    const dreaming = isDreaming(this.entities);
    for (const x of this.entities) if (x.layer) syncLayer(x, dreaming);
    const at = e.progress.lastShrine ? this.places.get(e.progress.lastShrine) : undefined;
    if (at) this.teleportPlayer(player, { x: at.x + 1.5, y: at.y + 0.05, z: at.z + 1.5 });
  }

  /** Spawn the level's enemies (the app calls this; bare test worlds stay empty). */
  populate(): void {
    for (const s of this.level.enemies ?? []) this.spawnEnemy(s.def, { x: s.pos[0], y: s.pos[1], z: s.pos[2] }, s.yaw);
  }

  spawnEnemy(defId: string, pos: Vec3, yaw = 0): Entity {
    const def = ENEMIES[defId];
    if (!def) throw new Error(`unknown enemy ${defId}`);
    const e: Entity = {
      id: this.nextId++,
      kind: 'enemy',
      tf: { pos: { ...pos }, prevPos: { ...pos }, yaw, prevYaw: yaw, vel: { x: 0, y: 0, z: 0 } },
      body: { ...def.body },
      // A flier moves itself: no ground movement, no gravity.
      ...(def.drake ? {} : { loco: { grounded: true, sprinting: false, jumpBuffer: 0, coyote: 0, speed: 0, landedTicks: 1 } }),
      vitals: { hp: def.hp, hpMax: def.hp, stamina: 100, staminaMax: 100, mana: 0, manaMax: 0, staminaDelay: 0 },
      combat: newCombat('enemy', def.poise, def.poise, def.defense, def.level),
      brain: { def: defId, home: { ...pos }, homeYaw: yaw, state: 'idle', target: null, cooldowns: {}, recent: [], circle: 0, circleDir: 1, timer: 30, meleeHitsTaken: 0, ...(def.boss ? { unique: def.id } : {}) },
      ...(def.boss ? { boss: newBossState() } : {}),
      view: { model: def.model },
      ...(this.streamed ? { settle: true as const } : {}),
    };
    this.add(e);
    this.events.push({ type: 'spawn', entity: e.id });
    return e;
  }

  private spawnProjectile(owner: Entity, move: EnemyMoveDef, target: Entity, angle = 0): void {
    if (!move.projectile) return;
    const from = muzzle(owner, affixedMove(move, owner.view.scale ?? 1));
    const aim = hurtChest(target);
    let d = { x: aim.x - from.x, y: aim.y - from.y, z: aim.z - from.z };
    if (angle) {
      // Fan a volley out around the aim (rotation about +Y).
      const c = Math.cos(angle), s = Math.sin(angle);
      d = { x: d.x * c + d.z * s, y: d.y, z: -d.x * s + d.z * c };
    }
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    const sp = move.projectile.speed;
    const e: Entity = {
      id: this.nextId++,
      kind: 'projectile',
      tf: { pos: from, prevPos: { ...from }, yaw: owner.tf.yaw, prevYaw: owner.tf.yaw, vel: { x: (d.x / len) * sp, y: (d.y / len) * sp, z: (d.z / len) * sp } },
      projectile: {
        owner: owner.id, team: owner.combat!.team, kind: move.kind, damage: move.damage, poise: move.poise, radius: move.projectile.radius,
        life: Math.ceil(move.projectile.range / (sp * DT)), reflected: false, sourceMove: move.id,
        homing: move.projectile.homing, target: move.projectile.homing ? target.id : undefined,
        ...(move.projectile.reflectBonus ? { reflectBonus: { ...move.projectile.reflectBonus, shooter: owner.id } } : {}),
        ...(move.projectile.status ? { status: { ...move.projectile.status } } : {}),
      },
      view: { model: move.projectile.model ?? (move.kind === 'arcane' ? 'hex' : 'coin') },
    };
    this.add(e);
    this.events.push({ type: 'fire', entity: owner.id, projectile: e.id });
  }

  /** What a player's spell puts in the world: a projectile (bolt, blast orb) or a power's ground effect. */
  private spawnSpellProjectile(p: Omit<Entity, 'id'>): Entity {
    const e = { ...p, id: this.nextId++ } as Entity;
    this.add(e);
    if (e.projectile) this.events.push({ type: 'fire', entity: e.projectile.owner, projectile: e.id });
    return e;
  }

  // ---------------------------------------------------------------- streamed cells (plan §3.2)

  /** A level without a ground plane takes its ground from streamed cells. */
  get streamed(): boolean {
    return !this.level.ground && !this.level.indoor;
  }

  /**
   * Queue a cell's colliders. They're built at the top of coming ticks, at most
   * CELL_COLLIDERS_PER_TICK a tick, the player's own 3 × 3 first.
   */
  loadCell(c: CellColliders): void {
    const key = cellKey(c.cx, c.cz);
    if (this.readyCells.has(key) || this.cellQueue.some((q) => q.key === key)) return;
    this.cellQueue.push({ key, cells: c, bodyMade: false, next: 0 });
  }

  /** Drop a cell's colliders. Refused (false) for an anchored cell: someone stands on it. */
  unloadCell(cx: number, cz: number): boolean {
    if (this.cellAnchors().some(([x, z]) => x === cx && z === cz)) return false;
    const key = cellKey(cx, cz);
    this.cellQueue = this.cellQueue.filter((q) => q.key !== key);
    this.readyCells.delete(key);
    this.physics.removeCell(key);
    this.syncFixtures(this.now);
    return true;
  }

  cellReady(cx: number, cz: number): boolean {
    return !this.streamed || this.readyCells.has(cellKey(cx, cz));
  }

  /**
   * Cells that must keep their colliders: every player's 3 × 3, plus the cell of any enemy that is
   * fighting or leashing home, so a fight or a leash never runs onto unloaded ground.
   */
  cellAnchors(): [number, number][] {
    if (!this.streamed) return [];
    const out = new Map<string, [number, number]>();
    for (const e of this.entities) {
      const busyEnemy = e.brain && (e.brain.state === 'engage' || e.brain.state === 'leash');
      if (e.kind !== 'player' && !busyEnemy) continue;
      const [cx, cz] = cellOf(e.tf.pos.x, e.tf.pos.z);
      const r = e.kind === 'player' ? 1 : 0;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) out.set(cellKey(cx + dx, cz + dz), [cx + dx, cz + dz]);
    }
    return [...out.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }

  /** The player stands over a cell whose colliders aren't built yet: it is held still (veil). */
  waitingForGround(): boolean {
    const p = this.entities.find((e) => e.kind === 'player');
    if (!p) return false;
    const [cx, cz] = cellOf(p.tf.pos.x, p.tf.pos.z);
    return !this.cellReady(cx, cz);
  }

  /** Build queued cells within the per-tick collider budget, player cells first. */
  private applyCellQueue(): void {
    if (!this.cellQueue.length) return;
    const near = new Set(this.entities.filter((e) => e.kind === 'player').flatMap((e) => {
      const [cx, cz] = cellOf(e.tf.pos.x, e.tf.pos.z);
      const keys: string[] = [];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) keys.push(cellKey(cx + dx, cz + dz));
      return keys;
    }));
    this.cellQueue.sort((a, b) => Number(near.has(b.key)) - Number(near.has(a.key)));
    let budget = CELL_COLLIDERS_PER_TICK;
    while (budget > 0 && this.cellQueue.length) {
      const q = this.cellQueue[0];
      if (!q.bodyMade) {
        this.physics.addCellBody(q.key, q.cells);
        q.bodyMade = true;
        budget--;
      }
      while (budget > 0 && q.next < q.cells.shapes.length) {
        this.physics.addCellShape(q.key, q.cells.shapes[q.next++]);
        budget--;
      }
      if (q.next >= q.cells.shapes.length) {
        this.readyCells.add(q.key);
        this.cellQueue.shift();
      }
    }
  }

  /** Bodies standing over a cell without colliders don't move or fall. */
  private groundless(): Set<number> {
    const out = new Set<number>();
    if (!this.streamed) return out;
    for (const e of this.entities) {
      if (!e.body) continue;
      const [cx, cz] = cellOf(e.tf.pos.x, e.tf.pos.z);
      // Without a collider it stays put too: there is nothing to move, or to stand on the ground.
      if (e.settle || this.unseen(e) || !this.readyCells.has(cellKey(cx, cz))) out.add(e.id);
    }
    return out;
  }

  /**
   * Set content placements down on the ground (M4): anything still marked `settle` over a cell
   * whose colliders exist gets a raycast from above. It runs before this tick's new colliders are
   * queued, so a cell built last tick has been through a physics step and the ray sees it. A miss
   * (a hole) keeps the mark and tries again next tick.
   */
  private settleOnGround(): void {
    if (!this.streamed) return;
    for (const e of this.entities) {
      if (!e.settle) continue;
      // A restored placement must sample the ground, not its own previous collider.
      if (e.interactable && this.physics.hasFixture(e.id)) {
        this.physics.removeFixture(e.id);
        continue;
      }
      // A bull waits a tick for its own body to go, or the ray would land on its back.
      if (e.mount && this.physics.mountBodySolid(e.id)) continue;
      const [cx, cz] = cellOf(e.tf.pos.x, e.tf.pos.z);
      if (!this.readyCells.has(cellKey(cx, cz))) continue;
      const hit = this.physics.raycast({ x: e.tf.pos.x, y: SETTLE_FROM_Y, z: e.tf.pos.z }, { x: 0, y: -1, z: 0 }, SETTLE_FROM_Y * 2);
      if (!hit) continue;
      const y = hit.point.y + (e.body ? 0.02 : 0);
      e.tf.pos.y = e.tf.prevPos.y = y;
      if (e.body) this.physics.teleport(e.id, e.tf.pos);
      if (e.brain) e.brain.home.y = y;
      const id = e.npc?.id ?? e.interactable?.id;
      if (id && this.places.has(id)) this.places.set(id, { ...e.tf.pos });
      delete e.settle;
    }
  }

  /** Start the wave runner (`?sandbox=1`): mixed waves around the arena, one after another. */
  startWaves(): void {
    this.wave = { index: 0, loop: 0, enemiesLeft: 0, nextIn: 90, ids: [] };
  }

  private waveTick(): void {
    const w = this.wave;
    if (!w) return;
    if (w.nextIn > 0) {
      if (--w.nextIn === 0) this.spawnWave();
      return;
    }
    w.ids = w.ids.filter((id) => this.byId.has(id));
    w.enemiesLeft = w.ids.filter((id) => this.byId.get(id)!.combat?.action?.kind !== 'dead').length;
    if (w.enemiesLeft === 0 && w.ids.every((id) => (this.byId.get(id)!.combat!.action as { t: number }).t >= 30)) {
      this.events.push({ type: 'waveClear', wave: w.index + 1 + w.loop * WAVES.length });
      w.index = (w.index + 1) % WAVES.length;
      if (w.index === 0) w.loop++;
      w.nextIn = WAVE_GAP;
    }
  }

  private spawnWave(): void {
    const w = this.wave!;
    const spawns = [...WAVES[w.index]];
    for (let i = 0; i < w.loop; i++) spawns.push({ def: 'grunt', at: [(i % 2 ? 1 : -1) * (2 + i), -4] });
    const player = this.entities.find((e) => e.kind === 'player');
    w.ids = [];
    for (const sp of spawns) {
      const pos = { x: WAVE_CENTRE[0] + sp.at[0], y: 0, z: WAVE_CENTRE[1] + sp.at[1] };
      const yaw = player ? Math.atan2(player.tf.pos.x - pos.x, player.tf.pos.z - pos.z) : 0;
      const e = this.spawnEnemy(sp.def, pos, yaw);
      // Wave enemies come for you straight away.
      if (player) {
        e.brain!.state = 'engage';
        e.brain!.target = player.id;
      }
      w.ids.push(e.id);
    }
    w.enemiesLeft = w.ids.length;
    this.events.push({ type: 'wave', wave: w.index + 1 + w.loop * WAVES.length, loop: w.loop, enemies: w.ids.length });
  }

  private remove(id: EntityId): void {
    const i = this.entities.findIndex((e) => e.id === id);
    if (i < 0) return;
    const e = this.entities[i];
    if (e.body) this.physics.removeCharacter(id);
    if (e.powerArea?.kind === 'wall') this.physics.removeBarrier(id);
    this.entities.splice(i, 1);
    this.byId.delete(id);
    this.finder.untrack(id);
  }

  private spawnPoint(): Vec3 {
    const [x, y, z] = this.level.spawn.pos;
    return { x, y, z };
  }

  private add(e: Entity): void {
    this.entities.push(e);
    this.byId.set(e.id, e);
    this.finder.track(e);
    if (e.body) this.physics.addCharacter(e.id, e.body, e.tf.pos);
    if (e.powerArea?.kind === 'wall') {
      const b = wallBarrier(e);
      this.physics.addBarrier(e.id, b.centre, b.half, b.yaw);
    }
  }

  /** Advance one tick (plan §2.3 system order; later milestones fill in the other systems). */
  tick(commands: CommandMap): void {
    this.events = [];
    for (const e of this.entities) {
      e.tf.prevPos.x = e.tf.pos.x;
      e.tf.prevPos.y = e.tf.pos.y;
      e.tf.prevPos.z = e.tf.pos.z;
      e.tf.prevYaw = e.tf.yaw;
    }
    this.settleOnGround();
    this.syncObstacles();
    this.syncMountBodies();
    this.applyCellQueue();
    // Hit-stop: frozen entities skip this tick entirely (their clocks don't run).
    const frozen = new Set<number>();
    for (const e of this.entities) {
      if (e.combat && e.combat.hitstop > 0) {
        e.combat.hitstop--;
        frozen.add(e.id);
      }
    }
    // Hopeglass: solo play skips every other tick; co-op adds a short freeze instead of slowing time.
    if (relicSlowTick(this.entities, this.now)) for (const e of this.entities) frozen.add(e.id);
    // RPG intents and interact / potion presses first. A player in a menu or talking sends no
    // gameplay input this tick.
    this.syncPortals();
    const rpg: RpgCtx = {
      now: this.now, entities: this.entities, events: this.events, world: this.world, rng: this.rng.stream('loot'),
      spawnPickup: (pos, pk) => this.spawnPickup(pos, pk),
      noRest: !!this.dungeon?.activeEncounterId,
    };
    // Consume well inputs before RPG, melee and the raw gun trigger split apart.
    if (this.streamed) for (const [owner, input] of commands) {
      if (!(input.pressed & (BTN.light | BTN.melee | BTN.interact)) && !this.playerEntity(owner)?.wellHeld) continue;
      const player = this.playerEntity(owner);
      if (!player?.progress) continue;
      const filtered = wellInput(rpg, player, input);
      if (filtered !== input) commands = new Map(commands).set(owner, filtered);
    }
    const effective = new Map<PlayerId, InputCommand>(commands);
    for (const e of this.entities) {
      // Hit-stop freezes combat, not menus: intents and interact/potion presses still apply.
      if (!e.progress || e.owner === undefined) continue;
      const cmd = commands.get(e.owner);
      let uiActions = cmd?.ui ?? [];
      if (cmd && (cmd.weaponSlot !== undefined || (cmd.pressed & BTN.swapWeapon) !== 0)) {
        const bar = e.progress.weapons ?? [e.progress.equipment.staff, null, null, null];
        const cur = e.progress.activeWeaponSlot ?? 0;
        let next = cmd.weaponSlot;
        if (next === undefined) {
          for (let step = 1; step <= bar.length; step++) {
            const idx = (cur + step) % bar.length;
            if (bar[idx]) { next = idx; break; }
          }
        }
        if (next !== undefined && next !== cur) uiActions = [...uiActions, { kind: 'selectWeaponSlot', slot: next }];
      }
      let pressed = cmd?.pressed ?? 0;
      const released = this.releasedInteracts.get(e.owner);
      if (released !== undefined) {
        this.releasedInteracts.delete(e.owner);
        if (interactTarget(e, this.entities)?.e.id === released) pressed |= BTN.interact;
      }
      // Held until the expansion is in (addContent); a mount isn't content, so it goes now.
      const at = this.contentPending && (pressed & BTN.interact) ? interactTarget(e, this.entities) : null;
      if (at && at.kind !== 'mount') {
        pressed &= ~BTN.interact;
        this.heldInteracts.set(e.owner, at.e.id);
      }
      uiActions = dreamActions(rpg, e, uiActions, this.dreamHost);
      const busy = playerRpg(rpg, e, pressed, uiActions, this.chests, cmd?.held ?? 0);
      if (busy) effective.set(e.owner, { ...idleInput(cmd?.camYaw ?? e.tf.yaw) });
      // The Brick Phone and equipped guns never swing on Light attack: Light triggers phone or gun fire.
      else if (cmd && gunDef(e.progress?.equipment.staff)) effective.set(e.owner, this.gunCommand(e.owner, cmd));
      else if (cmd && wieldsPhone(e) && ((cmd.pressed | cmd.held) & BTN.light)) {
        effective.set(e.owner, { ...cmd, pressed: cmd.pressed & ~BTN.light, held: cmd.held & ~BTN.light });
      }
    }
    // Travel is applied here, not through RpgCtx: the destination's arrive point, then a settle onto its floor.
    for (const ev of this.events) {
      if (ev.type === 'travel') {
        // Fast travel or a god's warp: off the bull if riding, then the same drop onto the floor as a portal.
        const who = this.byId.get(ev.entity);
        if (!who || who.owner === undefined) continue;
        this.teleportPlayer(who.owner, this.streamed ? { x: ev.x, y: SETTLE_FROM_Y, z: ev.z } : { x: ev.x, y: who.tf.pos.y, z: ev.z });
        if (this.streamed) who.settle = true;
        continue;
      }
      if (ev.type !== 'portalTravel' || ev.to.startsWith('dungeon:')) continue;
      const who = this.byId.get(ev.entity);
      const dest = ROOTDEEP_PORTALS[ev.to];
      if (!who || who.owner === undefined || !dest || who.riding) continue;
      this.teleportPlayer(who.owner, { x: dest.arrive[0], y: SETTLE_FROM_Y, z: dest.arrive[1] });
      who.settle = true;
    }
    this.syncFixtures(this.now + 1);
    const rawCommands = commands;
    commands = effective;
    const motion = new Map<number, Motion>();
    const ctx: CombatCtx = { now: this.now, entities: this.entities, get: (id) => this.byId.get(id), events: this.events, motion, frozen };
    lockOn(ctx, commands, this.physics);
    playerCombat(ctx, commands, this.physics, (e) => this.spawnSpellProjectile(e));
    ridingMotion(ctx);
    bossPhases(ctx, (e) => (e.brain ? ENEMIES[e.brain.def] : undefined));
    enemyBrains(ctx, this.rng.stream('ai'), this.physics, (o, m, t, a) => this.spawnProjectile(o, m, t, a), this.bossHost);
    this.syncUnseen();
    markTargeted(this.entities, this.now, (id) => this.byId.get(id));
    const noGround = this.groundless();
    locomotion(this.entities, commands, this.physics, this.events, motion, noGround.size ? new Set([...frozen, ...noGround]) : frozen, (x, z) => this.cellReady(...cellOf(x, z)), this.shooting(rawCommands));
    bossArena(this.entities, this.physics, (e) => (e.brain ? ENEMIES[e.brain.def] : undefined));
    mountCalls(this.entities, commands, this.physics, this.events, (id) => this.byId.get(id), (x, z) => this.cellReady(...cellOf(x, z)));
    this.physics.step();
    followRiders(this.entities, (id) => this.byId.get(id));
    edgeWardens(ctx, this.level.edge, this.rng.stream('warden'), {
      spawn: (e) => this.spawnSpellProjectile(e),
      remove: (id) => this.remove(id),
      busy: !!this.dungeon || !!this.wave,
    });
    resolveAttacks(ctx, this.physics);
    this.gunRuntimeTick(ctx, rawCommands);
    for (const id of stepProjectiles(ctx, this.physics)) this.remove(id);
    for (const id of stepPowers(ctx, this.physics)) this.remove(id);
    for (const id of stepPachaSpells(ctx, this.physics, (e) => this.spawnSpellProjectile(e))) this.remove(id);
    for (const id of stepHazards(ctx, this.physics)) this.remove(id);
    for (const { entity, source } of tickStatuses(ctx)) {
      if (entity.combat?.action?.kind !== 'dead') kill(ctx, entity, this.byId.get(source) ?? null);
    }
    for (const e of [...this.entities]) if (e.progress && e.combat?.action?.kind !== 'dead') perkCasts(ctx, e, this.physics, (b) => this.spawnSpellProjectile(b));
    vitals(this.entities, frozen, this.now);
    masteryTick({ entities: this.entities, events: this.events, world: this.world, get: (id) => this.byId.get(id), recompute });
    stepDream(this.entities, this.now, this.dreamHost);
    this.syncSummons();
    syncRunes(this.entities, this.now);
    // After the dream step, so a layer that just changed is the one the tools see.
    this.finder.tick({ events: this.events, world: this.world });
    wander({
      now: this.now, entities: this.entities, events: this.events, world: this.world, physics: this.physics, still: noGround, streamed: this.streamed,
      locate: (id) => this.places.get(id) ?? null, moved: (id, pos) => this.movePlace(id, pos),
      fly: (bird) => {
        for (const shot of this.gunEvents) {
          const caller = this.byId.get(shot.entity);
          if (caller) for (const ray of shot.tracers) signalCondor(bird, caller, ray.from, ray.to, this.now);
        }
        flyCondor(rpg, bird, this.physics);
      },
    });
    godVitals(this.entities);
    // Kills feed XP and loot; then pickups, triggers and the quest runtime see this tick's events.
    for (const ev of [...this.events]) {
      if (ev.type !== 'death' || ev.killer === null) continue;
      const killer = this.byId.get(ev.killer);
      const dead = this.byId.get(ev.entity);
      if (killer?.progress && dead) onKill(rpg, killer, dead);
    }
    for (const ev of this.events) {
      // A unique stays dead for good (saved); camps come back when the player rests.
      if (ev.type === 'death') {
        const dead = this.byId.get(ev.entity);
        const u = dead?.brain?.unique;
        if (u && !this.world.killedUniques.includes(u)) this.world.killedUniques.push(u);
        if (dead?.boss && dead.boss.state !== 'dead') this.bossDied(ctx, dead);
      } else if (ev.type === 'shrineRest') {
        this.respawnCamps();
        this.callMount(ev.shrine);
      }
    }
    for (const id of pickups(rpg)) this.remove(id);
    triggers(rpg, this.triggerList, this.insideTriggers);
    questPolish({
      now: this.now, entities: this.entities, events: this.events, world: this.world,
      spawnAdd: (def, pos, yaw) => this.spawnEnemy(def, pos, yaw),
      spawnPickup: (pos, pk) => rpg.spawnPickup(pos, pk),
    });
    // A caller's adds fall with it, and leave with its leash or a rest (ENM-01).
    const stray = strayAdds(this.entities, (id) => this.byId.get(id));
    for (const e of stray.fell) kill(ctx, e, null);
    for (const e of stray.gone) this.remove(e.id);
    this.releasePendingWaves();
    for (const e of this.entities) if (e.progress) questTick(rpg, e);
    this.respawns();
    this.waveTick();
    this.dungeonTick(ctx, rpg, commands);
    this.movementTechTick(effective);
    this.fallGuard();
    this.now++;
  }

  /** Readonly snapshot of a player's live gun magazine and reload state, or null if not holding a gun. */
  gunRuntime(player: PlayerId): { gunId: string; runtime: Readonly<GunRuntimeState>; aim?: Readonly<GunAimView> } | null {
    return this.gunState.get(player) ?? null;
  }

  /**
   * The players with a gun up this tick: the trigger held (either hand's, dual wielding) or the zoom
   * on. Read from the raw commands, before `gunCommand` turns the trigger into nothing.
   */
  private shooting(raw: CommandMap): ReadonlySet<number> {
    const out = new Set<number>();
    for (const e of this.entities) {
      if (e.owner === undefined || !gunDef(e.progress?.equipment.staff)) continue;
      const held = raw.get(e.owner)?.held ?? 0;
      if (held & (BTN.light | BTN.aim) || (this.gunState.get(e.owner)?.runtime.scopeZoom ?? 0) > 0) out.add(e.id);
    }
    return out;
  }

  /** Readonly snapshot of a player's movement tech (slide, dash, grapple), or null before they unlock any. */
  movementTech(player: PlayerId): Readonly<MovementTechState> | null {
    return this.moveTech.get(player) ?? null;
  }

  /** Step ability-gated Slide, Dash, Double-Jump, and Grapple (no-op when all abilities are locked). */
  private movementTechTick(commands: CommandMap): void {
    const dungDef = this.dungeon ? getDungeon(this.dungeon.dungeonId) : null;
    for (const e of this.entities) {
      if (e.owner === undefined || !e.progress || !e.loco || e.combat?.action?.kind === 'dead') continue;
      const ab = e.progress.abilities;
      if (!ab || (!ab.slide && !ab.dash && !ab.doubleJump && !ab.grapple)) continue;
      let st = this.moveTech.get(e.owner);
      if (!st) {
        st = createMovementTechState();
        this.moveTech.set(e.owner, st);
      }
      const cmd = commands.get(e.owner);
      const mounted = e.riding !== undefined && e.riding.state !== 'dismounting';
      const mods = computeClassModifiers(e.progress.class, e.progress.skills);
      const yaw = cmd?.camYaw ?? e.tf.yaw;
      const wish = cmd ? wishDir(cmd) : { x: 0, z: 0 };
      // A stagger holds you: no new dash, slide or jump, as for a roll or a swing.
      const held = inHitstopOrStun(e.combat?.action ?? null);
      const pressed = held ? 0 : cmd?.pressed ?? 0;
      // Locomotion has already taken this tick's jump off the ground: that press is the jump (or the
      // slide-hop), not a second one in the air.
      const jumped = this.events.some((ev) => ev.type === 'jump' && ev.entity === e.id);
      const vel = { x: e.tf.vel.x, y: e.tf.vel.y, z: e.tf.vel.z };
      const res = stepMovementTech(
        st,
        {
          pos: e.tf.pos,
          vel,
          yaw,
          aimDir: cmd?.aim?.dir,
          wishX: wish.x,
          wishZ: wish.z,
          grounded: e.loco.grounded || jumped,
          sprinting: e.loco.sprinting,
          slidePressed: !!(pressed & BTN.slide),
          dashPressed: !!(pressed & BTN.dash),
          jumpPressed: jumped || !!(pressed & BTN.jump),
          grappleHeld: !held && !!((cmd?.held ?? 0) & BTN.grapple),
          grappleAnchors: dungDef?.grappleAnchors.map((a) => ({ id: a.id, at: a.pos, r: a.radius })),
          noGrapple: dungDef?.noGrapple,
          dt: DT,
        },
        ab,
        mounted,
        mods.movementCooldownMult,
        (origin, dir, maxDist) => {
          const hit = this.physics.raycast(origin, dir, maxDist);
          return hit ? { point: hit.point, dist: hit.distance } : null;
        },
      );
      // The dash moves from the next tick's blows on: its i-frames are counted from there.
      if (res.invulnTicks > 0 && e.combat) e.combat.dashUntil = this.now + res.invulnTicks;
      if (res.active !== null || res.doubleJumped || res.slideHopped) {
        e.tf.vel.x = res.vel.x;
        e.tf.vel.y = res.vel.y;
        e.tf.vel.z = res.vel.z;
        const m = this.physics.moveCharacter(e.id, e.tf.pos, { x: res.vel.x * DT, y: res.vel.y * DT, z: res.vel.z * DT });
        e.tf.pos.x += m.moved.x;
        e.tf.pos.y += m.moved.y;
        e.tf.pos.z += m.moved.z;
        e.loco.grounded = m.grounded && res.vel.y <= 0;
      }
      // Unshaken takes a share off what lands while sliding or dashing.
      if ((st.slidingTicks > 0 || st.dashTicks > 0) && classMods(e, { slidingOrDashing: true })!.damageResist > 0) perkRun(e).movingAt = this.now;
    }
  }

  /**
   * What the rest of the sim sees from a player holding a gun: Light is the trigger, never a swing;
   * the melee button is the swing; and aiming is not a guard. Zoomed, they move slower, and
   * sprinting drops the zoom.
   */
  private gunCommand(owner: PlayerId, cmd: InputCommand): InputCommand {
    const strip = BTN.light | BTN.block;
    const swing = (bits: number) => ((bits & ~strip) | (bits & BTN.melee ? BTN.light : 0));
    const out: InputCommand = { ...cmd, pressed: swing(cmd.pressed), held: swing(cmd.held) };
    const rt = this.gunState.get(owner)?.runtime;
    if (rt && rt.scopeZoom > 0) {
      const moving = Math.hypot(cmd.move.x, cmd.move.y) >= MOVE.sprintMinStick;
      if ((cmd.held & BTN.sprint) && moving) rt.scopeZoom = 0;
      else out.move = { x: cmd.move.x * ZOOM_FEEL.moveMult, y: cmd.move.y * ZOOM_FEEL.moveMult };
    }
    return out;
  }

  /** Run per-player gun ballistics, dual-wield alternating fire, reloads, and elemental/crit-weave procs. */
  private gunRuntimeTick(ctx: CombatCtx, commands: CommandMap): void {
    const gunEvents: GunTickEvent[] = [];
    const liveEnemies = this.entities.filter(
      (x) => (x.kind === 'enemy' || x.kind === 'boss') && x.combat?.action?.kind !== 'dead',
    );
    for (const e of this.entities) {
      if (e.owner === undefined || !e.progress) continue;
      const gun = gunDef(e.progress.equipment.staff);
      const activeSlot = e.progress.activeWeaponSlot ?? 0;
      this.stowedReload(e, gun ? activeSlot : null);
      this.perkRefill(e, gun ? activeSlot : null);
      if (!gun) {
        const away = this.gunState.get(e.owner);
        if (away) this.stowGun(e, away.slot);
        this.gunState.delete(e.owner);
        continue;
      }
      // A pair of the same sidearm takes two of them, not one on two slots of the bar.
      const pair = (e.progress.inventory[gun.itemId] ?? 0) > 1;
      const offhand = e.progress.weapons?.find((w, i) => i !== activeSlot && canDualWield(gun.itemId, w) && (w !== gun.itemId || pair)) ?? null;
      const offhandDef = offhand ? gunDef(offhand) : undefined;
      const isDual = Boolean(offhandDef && canDualWield(gun.itemId, offhand));
      const mt = this.moveTech.get(e.owner);
      const slidingOrDashing = Boolean(mt && (mt.slidingTicks > 0 || mt.dashTicks > 0));
      const mods = computeClassModifiers(e.progress.class, e.progress.skills, {
        dualWielding: isDual,
        slidingOrDashing,
        recentWeaponChain: (e.combat?.perk?.chain ?? 0) > 0,
      });
      const perk = e.combat?.perk;
      const boosted = (perk?.bayonet ?? 0) > 0;
      const manaFed = (perk?.manaShots ?? 0) > 0;
      const stacks = this.now < (perk?.stacksUntil ?? 0) ? (perk?.stacks ?? 0) : 0;
      const quick = this.now < (perk?.quickUntil ?? 0) ? 1 + mods.quickdrawFireRateBonus : 1;
      const skillMods = {
        dmgMult: mods.gunDmgMult * (boosted ? mods.bayonetBoostDmgMult : 1),
        // A faster reload is a shorter one: the skill's speed divides the time.
        reloadMult: 1 / Math.max(0.1, mods.reloadSpeedMult),
        fireRateMult: mods.fireRateMult * quick,
        spreadMult: mods.recoilSpreadMult,
        recoilMult: mods.recoilSpreadMult,
        critBonus: mods.gunCritBonus + stacks * mods.deadeyeCritPerStack,
        weakspotMult: mods.weakspotMult,
        elementChanceBonus: mods.elementProcBonus,
        magMult: mods.ammoCapacityMult,
      };
      // Each bar slot keeps its own magazine (progress.mags): a swap is never a reload. Drawing a
      // gun drops any reload in progress and takes the gun's swap time before it can fire.
      const mags = (e.progress.mags ??= []);
      const kept = (slot: number, id: string, full: number) => {
        const m = mags[slot];
        if (m && m.id === id) return Math.min(full, Math.max(0, m.n));
        // A gun moved to another slot (equipped from the bag over a slot of its own, or still in hand
        // over an empty one) is the same gun: it brings its magazine, and the old slot's is dropped so
        // going back can't refill it. Only a copy that has no magazine on record yet starts full.
        let from = -1;
        let copies = 0;
        mags.forEach((o, j) => {
          if (j === slot || !o || o.id !== id) return;
          copies++;
          if (from < 0 || o.n < mags[from]!.n) from = j;
        });
        if (from < 0 || copies < (e.progress!.inventory[id] ?? 0)) return full;
        const { n } = mags[from]!;
        mags[from] = null;
        return Math.min(full, Math.max(0, n));
      };
      let entry = this.gunState.get(e.owner);
      if (!entry || entry.gunId !== gun.itemId || entry.slot !== activeSlot) {
        const drawn = entry !== undefined;
        if (entry && entry.slot !== activeSlot) {
          this.stowGun(e, entry.slot);
          if (mods.quickdrawFireRateBonus > 0) perkRun(e).quickUntil = this.now + PERK.quickTicks;
        }
        const runtime = createGunRuntimeState(gun.id, e.progress.level, skillMods);
        runtime.mag = kept(activeSlot, gun.itemId, runtime.magSize);
        const left = Math.max(0, (this.gunReady.get(e.owner)?.[gun.itemId] ?? 0) - this.now);
        runtime.fireCooldownTicks = Math.max(left, drawn ? Math.round(gun.base.swapTime * SIM_HZ) : 0);
        entry = { gunId: gun.itemId, slot: activeSlot, runtime };
        this.gunState.set(e.owner, entry);
      }
      entry.runtime.magSize = computeGunStats(gun.id, e.progress.level, skillMods).magSize;
      const offhandSlot = offhand ? e.progress.weapons!.findIndex((w, i) => i !== activeSlot && w === offhand) : -1;
      if (isDual && offhandDef && !entry.runtime.dual) {
        const dual = createDualWieldState(offhandDef.id, e.progress.level, skillMods);
        dual.offhandMag = kept(offhandSlot, offhandDef.itemId, dual.offhandMag);
        entry.runtime.dual = dual;
      } else if (!isDual && entry.runtime.dual) {
        entry.runtime.dual = undefined;
      }
      const cmd = commands.get(e.owner);
      const ammo = (e.progress.ammo ??= defaultAmmo());
      // In the saddle a gun still fires, from the hip: it cannot zoom, and the bull does the turning.
      const mounted = !!e.riding;
      const canAct = e.combat?.action?.kind !== 'dead' && (!mounted || e.riding!.state === 'riding') && !e.progress.dialogue && !e.progress.shop && !e.progress.atShrine;
      const fireHeld = canAct && Boolean(cmd && ((cmd.held | cmd.pressed) & BTN.light));
      const reloadPressed = canAct && Boolean(cmd && (cmd.pressed & BTN.reload));
      // In Pacha the trigger casts a spell instead (combat/pachaGunfire.ts): no rounds, reload or zoom.
      if (inPacha(e.tf.pos.x, e.tf.pos.z)) {
        pachaGunTick(ctx, e, gun.itemId, entry.runtime, canAct && Boolean(cmd && (cmd.pressed & BTN.light)), fireHeld);
        entry.aim = undefined;
        continue;
      }
      // Zoom is a toggle the aim button steps through; what the gun allows decides how far.
      const rt = entry.runtime;
      const steps = mounted ? 0 : zoomStepsOf(gun.itemId, isDual);
      const act = e.combat?.action?.kind;
      // A swing or a roll takes the hands off the reload.
      if (act === 'attack' || act === 'dodge') {
        rt.reloadTicks = 0;
        if (rt.dual) rt.dual.reloadTicks = 0;
      }
      if (!canAct || act === 'attack' || act === 'dodge' || rt.reloadTicks > 0 || rt.scopeZoom > steps) rt.scopeZoom = 0;
      else if (cmd && (cmd.pressed & BTN.aim)) rt.scopeZoom = nextZoom(rt.scopeZoom, steps);
      rt.adsActive = rt.scopeZoom > 0;

      // The crosshair picks a point; the shot leaves the barrel and flies to it (gunAim.ts).
      const worldRay: WorldRay = (o, d, max) => this.physics.raycast(o, d, max)?.distance ?? null;
      const fallbackDir = { x: Math.sin(e.tf.yaw), y: 0, z: Math.cos(e.tf.yaw) };
      const aimFor = (hand: GunHand, ref: GunRef) =>
        aimShot({ pos: e.tf.pos, gun: ref, hand, ray: cmd?.aim, fallbackDir, enemies: liveEnemies, worldRay });
      const shotAim = aimFor(isDual ? 'right' : 'single', gun.id);
      entry.aim = canAct && cmd?.aim ? { point: shotAim.point, blocked: shotAim.blocked } : undefined;
      const origin = shotAim.origin;
      const aimDir = shotAim.dir;
      // Moving and being in the air open the hip spread up; the crosshair shows what a shot would get.
      const moveSpreadMult = !(e.loco?.grounded ?? true) ? GUN_HEAT.airborneMult : (e.loco?.speed ?? 0) > GUN_HEAT.movingSpeed ? GUN_HEAT.movingMult : 1;
      const liveStats = computeGunStats(gun.id, e.progress.level, skillMods);
      rt.spreadDeg = rt.adsActive ? liveStats.adsSpread : liveStats.spread * heatMults(rt, moveSpreadMult).hipSpreadMult;
      const rng = this.rng.stream('combat');

      const res = isDual
        ? stepDualWieldFire({
            runtime: entry.runtime,
            rightGun: gun.id,
            ammo,
            fireHeld,
            // A trigger and a reload per gun: Light is the right hand's, Aim (no zoom here) the left's.
            fireRight: fireHeld,
            fireLeft: canAct && Boolean(cmd && ((cmd.held | cmd.pressed) & BTN.aim)),
            reloadPressed,
            reloadRight: canAct && Boolean(cmd && (cmd.pressed & BTN.reloadRight)),
            reloadLeft: canAct && Boolean(cmd && (cmd.pressed & BTN.reloadLeft)),
            yaw: e.tf.yaw,
            origin,
            aimDir,
            enemies: liveEnemies,
            rng,
            playerLevel: e.progress.level,
            skillMods,
            worldRay,
            moveSpreadMult,
            handAim: (hand) => {
              const a = hand === 'right' ? shotAim : aimFor('left', offhandDef!.id);
              return { origin: a.origin, aimDir: a.dir };
            },
          })
        : stepGunFire({
            runtime: entry.runtime,
            gun: gun.id,
            ammo,
            fireHeld,
            reloadPressed,
            origin,
            aimDir,
            enemies: liveEnemies,
            rng,
            playerLevel: e.progress.level,
            skillMods,
            worldRay,
            moveSpreadMult,
          });

      if (e.combat) this.gunPerks(e, entry.runtime, res, mods, { gun: gun.id, offhand: offhandDef?.id, skillMods });
      mags[activeSlot] = { id: gun.itemId, n: entry.runtime.mag };
      const ready = this.gunReady.get(e.owner) ?? {};
      if (entry.runtime.fireCooldownTicks > 0) {
        ready[gun.itemId] = this.now + entry.runtime.fireCooldownTicks;
        this.gunReady.set(e.owner, ready);
      } else if (ready[gun.itemId] !== undefined) {
        delete ready[gun.itemId];
        if (Object.keys(ready).length === 0) this.gunReady.delete(e.owner);
      }
      if (isDual && offhandDef && entry.runtime.dual && offhandSlot >= 0) mags[offhandSlot] = { id: offhandDef.itemId, n: entry.runtime.dual.offhandMag };

      // Shooting or zoomed, the body faces where the gun points, and stays there for a moment after.
      if (canAct && (res.fired || entry.runtime.adsActive)) entry.faceTicks = GUN_FACE_TICKS;
      if (canAct && !mounted && (entry.faceTicks ?? 0) > 0) {
        entry.faceTicks!--;
        const d = cmd?.aim?.dir;
        if (d && Math.hypot(d.x, d.z) > 1e-4) e.tf.yaw = Math.atan2(d.x, d.z);
      }

      let anyHit = false;
      let anyCrit = false;
      for (const hit of res.hits) {
        const target = this.byId.get(hit.entityId);
        if (!target || target.combat?.action?.kind === 'dead') continue;
        anyHit = true;
        if (hit.isCrit || hit.isWeak) anyCrit = true;
        // A round goes through the same steps as any hit: defense, affinity, the level gap (BOSS-05).
        // The shot's own crit is taken out here, since resolveHit puts it back for a hit marked crit.
        resolveHit(ctx, e, target, {
          move: 'gun_shot',
          base: hit.isCrit ? hit.damage / GUN_CRIT_DAMAGE : hit.damage,
          kind: 'physical',
          poise: hit.isCrit ? 18 : 8,
          hitstun: hit.isCrit ? 8 : 4,
          knockdown: false,
          pushback: boosted ? PERK.bayonetPush : 0.35,
          hitstop: hit.isCrit ? 2 : 0,
          unblockable: false,
          heavy: false,
          crit: hit.isCrit,
          mana: 0,
          from: hit.point,
          projectile: true,
          gun: true,
        });
        // Mana-Fed Mag: the round carries an arcane share as well.
        if (manaFed && !isDead(target)) {
          resolveHit(ctx, e, target, {
            move: 'gun_mana', base: hit.damage * PERK.magDamage, kind: 'arcane', poise: 0, hitstun: 4, knockdown: false, pushback: 0, hitstop: 0,
            unblockable: true, heavy: false, crit: false, mana: 0, from: hit.point, projectile: true,
          });
        }
        if (hit.statusProc && target.vitals && target.vitals.hp > 0) {
          applyStatus(ctx, target, hit.statusProc.status, hit.statusProc.stacks, e.id);
          elementalProc(e, target);
        }
        for (const chain of hit.shockChains) {
          const ct = this.byId.get(chain.targetEntityId);
          if (!ct || ct.combat?.action?.kind === 'dead') continue;
          resolveHit(ctx, e, ct, {
            move: 'gun_shock_chain',
            base: chain.damage,
            kind: 'arcane',
            poise: 6,
            hitstun: 4,
            knockdown: false,
            pushback: 0.2,
            hitstop: 0,
            unblockable: true,
            heavy: false,
            crit: false,
            mana: 0,
            from: hit.point,
            projectile: true,
          });
        }
        if (e.combat && (hit.critWeave || hit.isCrit) && mods.gunCritTriggersWeave) {
          e.combat.lastHitTick = this.now;
        }
      }

      for (const proj of res.projectiles) {
        const statusId = proj.element === 'fire' ? 'burn' : proj.element === 'shock' ? 'shock' : proj.element === 'goo' ? 'chill' : undefined;
        // No 'fire' event: a gun round has its own gun event (and sound), not a spell's.
        this.add({
          id: this.nextId++,
          kind: 'projectile',
          tf: { pos: { ...proj.origin }, prevPos: { ...proj.origin }, vel: { ...proj.vel }, yaw: e.tf.yaw, prevYaw: e.tf.yaw },
          projectile: {
            owner: e.id,
            team: 'player',
            kind: 'physical',
            damage: proj.damage * (manaFed ? 1 + PERK.magDamage : 1),
            poise: 24,
            gun: true,
            radius: proj.radius,
            life: proj.ttlTicks,
            reflected: false,
            explode: proj.splash?.radius,
            status: statusId ? { id: statusId, stacks: 1 } : undefined,
            gravity: proj.gravity || undefined,
            bounces: proj.bounces || undefined,
            pierce: proj.pierce || undefined,
            splash: proj.splash ? { damage: proj.splash.damage, minFalloff: proj.splash.minFalloff, selfMult: proj.splash.selfMult || undefined } : undefined,
          },
          // The Duck Gun's round is Sproto Shooter's modelled rubber bullet; the rest are a rocket or a tracer.
          view: { model: proj.kind === 'rocket' ? 'rocket' : proj.kind === 'rubberBullet' ? 'rubber_bullet' : 'bullet' },
        });
      }

      if (res.fired || res.reloadStarted || res.reloadCompleted || res.dryFire) {
        gunEvents.push({
          entity: e.id,
          gunType: gun.id,
          fired: res.fired,
          hand: res.hand,
          hit: anyHit,
          crit: anyCrit,
          reloadStarted: res.reloadStarted,
          reloadCompleted: res.reloadCompleted,
          dryFire: !!res.dryFire,
          recoil: res.recoilKick,
          muzzle: res.tracers[0]?.from ?? res.projectiles[0]?.origin ?? origin,
          tracers: res.tracers,
        });
      }
    }
    this.gunEvents = gunEvents;
  }

  /** What firing and reloading do for a class: counted shots, a weak-spot refund, Deadeye's stacks. */
  private gunPerks(e: Entity, rt: GunRuntimeState, res: GunFireResult, mods: ClassCombatModifiers, held: { gun: GunRef; offhand?: GunRef; skillMods: GunSkillMods }): void {
    const run = e.combat!.perk;
    if (res.fired && run?.bayonet) run.bayonet--;
    if (res.fired && run?.manaShots) run.manaShots--;
    if (res.reloadCompleted && mods.manaFedMagShots > 0 && e.vitals!.mana >= PERK.magMana) {
      e.vitals!.mana -= PERK.magMana;
      perkRun(e).manaShots = mods.manaFedMagShots;
    }
    // One shot, one refund and one stack, however many of its pellets found the spot.
    if (mods.weakspotRefundsAmmo && res.hits.some((h) => h.isWeak && !isDead(this.byId.get(h.entityId)))) {
      if (res.hand === 'left' && rt.dual && held.offhand) rt.dual.offhandMag = Math.min(computeGunStats(held.offhand, e.progress!.level, held.skillMods).magSize, rt.dual.offhandMag + 1);
      else rt.mag = Math.min(rt.magSize, rt.mag + 1);
      const r = perkRun(e);
      r.stacks = Math.min(mods.deadeyeMaxStacks, (this.now < (r.stacksUntil ?? 0) ? (r.stacks ?? 0) : 0) + 1);
      r.stacksUntil = this.now + PERK.deadeyeTicks;
    }
    // Unshaken: firing and reloading can't be interrupted either.
    if (mods.uninterruptibleReload && (rt.reloadTicks > 0 || rt.fireCooldownTicks > 0 || (rt.dual?.reloadTicks ?? 0) > 0)) perkRun(e).gunBusyAt = this.now;
  }

  /** Quickdraw: the gun in this slot of the bar was just put away. */
  private stowGun(e: Entity, slot: number): void {
    if (e.combat && classMods(e)!.stowedAutoReloadTicks > 0) perkRun(e).stowed = { slot, at: this.now };
  }

  private stowedReload(e: Entity, held: number | null): void {
    const run = e.combat?.perk;
    if (!run?.stowed) return;
    if (run.stowed.slot === held) delete run.stowed;
    else if (this.now - run.stowed.at >= classMods(e)!.stowedAutoReloadTicks) {
      this.loadMag(e, run.stowed.slot, 1);
      delete run.stowed;
    }
  }

  /** Suppressive Barrage and Bayonet Momentum: rounds back in the gun in hand, or the first on the bar. */
  private perkRefill(e: Entity, held: number | null): void {
    const run = e.combat?.perk;
    if (!run?.refill) return;
    const share = run.refill;
    delete run.refill;
    const slot = held ?? (e.progress!.weapons ?? []).findIndex((w) => !!gunDef(w));
    if (slot >= 0) this.loadMag(e, slot, share);
  }

  /** Put up to `share` of a magazine into the gun on this slot, out of the reserve, as a reload would. */
  private loadMag(e: Entity, slot: number, share: number): void {
    const p = e.progress!;
    const live = this.gunState.get(e.owner!);
    const inHand = live && live.slot === slot ? live : undefined;
    const mag = p.mags?.[slot];
    const id = inHand?.gunId ?? mag?.id;
    const gun = gunDef(id);
    if (!gun || (!inHand && p.weapons?.[slot] !== id)) return;
    const size = computeGunStats(gun.id, p.level, { magMult: classMods(e)!.ammoCapacityMult }).magSize;
    const have = inHand ? inHand.runtime.mag : mag!.n;
    const ammo = (p.ammo ??= defaultAmmo());
    let n = Math.min(size - have, Math.ceil(size * share));
    if (!hasInfiniteReserve(gun.id)) {
      n = Math.min(n, ammo[gun.ammoType]);
      if (n > 0) ammo[gun.ammoType] -= n;
    }
    if (n <= 0) return;
    if (inHand) {
      inHand.runtime.mag += n;
      if (inHand.runtime.mag >= size) inHand.runtime.reloadTicks = 0;
    } else mag!.n += n;
  }

  /** Boot an instanced Campaign Dungeon (L01-L10): compiles Rapier colliders and places player at spawn. */
  startDungeon(id: DungeonId, atShrine?: string): void {
    const def = getDungeon(id);
    this.dungeon = createDungeonSession(id);
    this.dungeonEvents = [];
    this.physics.loadDungeon(def, this.dungeon.sealedDoorIds);
    for (const sh of def.shrines) this.addInteractable(sh.id, 'shrine', [sh.pos[0], sh.pos[1], sh.pos[2]], sh.yaw, false);
    const p = this.playerEntity(0);
    // Arriving at one of its shrines (god mode's phone): beside the stone, and that is where you wake.
    const sh = atShrine ? def.shrines.find((x) => x.id === atShrine) : undefined;
    if (sh) {
      const at: [number, number, number] = [sh.pos[0] + SHRINE_ARRIVE_OFFSET, sh.pos[1], sh.pos[2] + SHRINE_ARRIVE_OFFSET];
      this.dungeon.activeCheckpointId = sh.checkpointId;
      this.dungeon.activeCheckpointPos = at;
      if (!this.dungeon.activatedCheckpoints.includes(sh.checkpointId)) this.dungeon.activatedCheckpoints.push(sh.checkpointId);
      if (p) this.teleportPlayer(0, { x: at[0], y: at[1] + 0.15, z: at[2] });
      return;
    }
    if (p) this.teleportPlayer(0, { x: def.spawn[0], y: def.spawn[1] + 0.15, z: def.spawn[2] });
  }

  /** Step active instanced dungeon encounters, lockdown doors, checkpoint respawns (no Second Wind), and clear rewards. */
  private dungeonTick(ctx: CombatCtx, rpg: RpgCtx, commands: CommandMap): void {
    if (!this.dungeon) {
      this.dungeonEvents = [];
      return;
    }
    const p = this.playerEntity(0);
    if (!p) return;
    const cmd = commands.get(0);
    const dead = p.combat?.action?.kind === 'dead';
    const aliveEnemies = this.entities.filter((e) => (e.kind === 'enemy' || e.kind === 'boss') && e.combat?.action?.kind !== 'dead').length;
    const res = stepDungeon(
      this.dungeon,
      [p.tf.pos.x, p.tf.pos.y, p.tf.pos.z],
      dead,
      aliveEnemies,
      !!(cmd && (cmd.pressed & BTN.interact)),
    );
    this.dungeon = res.state;
    const def = getDungeon(this.dungeon.dungeonId);
    // A rest at a dungeon shrine makes its checkpoint the active one: you wake beside the stone.
    const rested: DungeonEvent[] = [];
    for (const ev of this.events) {
      if (ev.type !== 'shrineRest' || ev.entity !== p.id) continue;
      const sh = def.shrines.find((x) => x.id === ev.shrine);
      if (!sh) continue;
      this.dungeon.activeCheckpointId = sh.checkpointId;
      this.dungeon.activeCheckpointPos = [sh.pos[0] + SHRINE_ARRIVE_OFFSET, sh.pos[1], sh.pos[2] + SHRINE_ARRIVE_OFFSET];
      if (!this.dungeon.activatedCheckpoints.includes(sh.checkpointId)) {
        this.dungeon.activatedCheckpoints.push(sh.checkpointId);
        rested.push({ type: 'checkpointActivated', checkpointId: sh.checkpointId, pos: sh.pos });
      }
    }
    this.dungeonEvents = rested.length ? [...res.events, ...rested] : res.events;
    for (const ev of res.events) {
      if (ev.type === 'doorStateChanged') {
        this.physics.setDungeonDoorSealed(ev.doorId, ev.sealed);
      } else if (ev.type === 'geyserBoost') {
        // It throws you up at its power, whatever you were doing, and lets go once you are clear of it.
        if (p.loco && p.tf.vel.y < ev.power) {
          p.tf.vel.y = ev.power;
          p.loco.grounded = false;
          p.loco.coyote = 0;
        }
      } else if (ev.type === 'hazardDamage') {
        // Burns by the tick, like a Burn. Rolls, blinks and dashes go through it, as through a boss's fire.
        const c = p.combat!;
        if (iframes(c.action) || (c.dashUntil !== undefined && this.now <= c.dashUntil)) continue;
        p.vitals!.hp -= ev.dps * DT;
        c.hurtAt = this.now;
        if (p.vitals!.hp <= 0) kill(ctx, p, null);
      } else if (ev.type === 'encounterStarted') {
        const enc = def.encounters.find((x) => x.id === ev.encounterId);
        const cx = enc ? enc.triggerPos[0] : p.tf.pos.x;
        const cy = enc ? enc.triggerPos[1] : p.tf.pos.y;
        const cz = enc ? enc.triggerPos[2] : p.tf.pos.z;
        let idx = 0;
        for (const group of ev.enemies) {
          const enemyKey = dungeonFoe(group.kind);
          if (!enemyKey) continue;
          for (let n = 0; n < group.count; n++) {
            const angle = (idx++ * 2.39996) % (Math.PI * 2);
            const r = 4 + (idx % 4) * 1.4;
            const foe = this.spawnEnemy(enemyKey, { x: cx + Math.cos(angle) * r, y: cy + 0.1, z: cz + Math.sin(angle) * r }, angle + Math.PI);
            // An encounter's squad stays down once killed (no field respawn), or the room never clears.
            foe.brain!.summoned = true;
            foe.combat!.level = encounterLevel(def, ev.encounterId);
            // And it is met again on every visit: a dungeon boss is no unique, so it never writes its
            // bare def id into the world's killed uniques for the overworld to inherit (BOSS-12).
            delete foe.brain!.unique;
          }
        }
      } else if (ev.type === 'playerRespawn') {
        // The director set the fight back to pending: its squad goes, and walking in again brings a
        // fresh one, not a second on top of the survivors.
        for (const e of [...this.entities]) if (e.brain?.summoned) this.remove(e.id);
        this.reset(p, { x: ev.pos[0], y: ev.pos[1] + 0.1, z: ev.pos[2] }, 0);
        if (p.progress) {
          refillTonics(p.progress.tonics);
          p.progress.ammo = fullAmmo(p.progress);
        }
      } else if (ev.type === 'dungeonCleared' && p.progress) {
        grantXp(rpg, p, ev.rewardXp);
        p.progress.sprouts += ev.rewardSprouts;
        if (ev.unlockAbility) {
          p.progress.abilities = { ...(p.progress.abilities ?? defaultAbilities()), [ev.unlockAbility]: true };
        }
        if (ev.rewardGun) giveItem(rpg, p, ev.rewardGun, 1);
        const dp = { ...(p.progress.dungeonProgress ?? {}) };
        const prev = dp[ev.dungeonId];
        const ticks = this.dungeon.tick;
        dp[ev.dungeonId] = { cleared: true, bestTimeTicks: prev?.bestTimeTicks ? Math.min(prev.bestTimeTicks, ticks) : ticks };
        p.progress.dungeonProgress = dp;
      }
    }
  }

  /**
   * Sandbox deaths (plan §2.9): the player respawns at the spawn point after 2 s with full
   * resources and the yard resets; an enemy respawns at home after its own delay.
   */
  private respawns(): void {
    const player = this.entities.find((e) => e.kind === 'player' && e.combat?.action?.kind === 'dead');
    if (player && player.combat!.action!.kind === 'dead' && player.combat!.action!.t >= PLAYER_STATS.respawnTicks) {
      // A streamed world respawns you at the shrine you last rested at, tonics refilled.
      const shrine = player.progress?.lastShrine ? this.places.get(player.progress.lastShrine) : undefined;
      this.reset(player, shrine ? { x: shrine.x + 1.5, y: shrine.y + 0.05, z: shrine.z + 1.5 } : this.spawnPoint(), this.level.spawn.yaw);
      if (player.progress) {
        refillTonics(player.progress.tonics);
        player.progress.dialogue = player.progress.shop = player.progress.atShrine = null;
        delete player.progress.phone;
      }
      if (this.wave) {
        // The wave runner restarts the current wave (plan §2.9).
        for (const id of this.wave.ids) this.remove(id);
        this.wave.ids = [];
        this.wave.enemiesLeft = 0;
        this.wave.nextIn = 90;
      } else {
        this.resetBossFights();
        this.holdLaterWaves();
        for (const e of this.entities) if (e.brain && !(e.brain.unique && this.world.killedUniques.includes(e.brain.unique))) this.reset(e, e.brain.home, e.brain.homeYaw);
      }
      for (const e of [...this.entities]) if (e.projectile || e.powerArea || e.pachaArea) this.remove(e.id);
      this.callMount(player.progress?.lastShrine ?? null);
      this.events.push({ type: 'respawn', entity: player.id });
    }
    for (const e of [...this.entities]) {
      const a = e.combat?.action;
      if (!e.brain || a?.kind !== 'dead') continue;
      // Wave enemies stay dead: their bodies are cleared after a moment. So do uniques (M4), for good,
      // and a boss's adds.
      if (this.wave?.ids.includes(e.id) || e.brain.unique || e.brain.summoned) {
        if (a.t >= WAVE_CORPSE_TICKS) this.remove(e.id);
        continue;
      }
      // Camp enemies stay down until the player rests at a shrine or respawns (plan §2.9).
      if (e.brain.camp) continue;
      if (a.t < ENEMIES[e.brain.def].respawnTicks) continue;
      this.reset(e, e.brain.home, e.brain.homeYaw);
      this.events.push({ type: 'respawn', entity: e.id });
    }
  }

  /**
   * A sealed mouth draws nothing and offers nothing. `used` is refreshed every tick, including for
   * old saves whose flags changed while the entity still said hidden.
   */
  private syncPortals(): void {
    for (const e of this.entities) {
      const ia = e.interactable;
      if (ia?.kind !== 'portal') continue;
      if (DUNGEON_PORTAL_BY_PORTAL_ID[ia.id]) {
        ia.used = false;
        continue;
      }
      const def = ROOTDEEP_PORTALS[ia.id];
      if (!def) continue;
      ia.used = !portalUsable(def, this.world.flags);
    }
  }

  /** An unridden bull comes to the shrine you rest or respawn at (home, if there is none), so it is never lost. */
  private callMount(shrine: string | null): void {
    const at = shrine ? this.places.get(shrine) : undefined;
    // Resting in the cave must not drag the bull underground. It stays where it is.
    if (at && isRootdeep(at.x)) return;
    for (const e of this.entities) {
      const m = e.mount;
      if (!m || m.rider !== null) continue;
      delete m.call;
      m.speed = 0;
      e.tf.pos = at ? { x: at.x + MOUNT.shrineOffset[0], y: at.y, z: at.z + MOUNT.shrineOffset[1] } : { ...m.home };
      e.tf.prevPos = { ...e.tf.pos };
      e.tf.yaw = e.tf.prevYaw = m.homeYaw;
      if (this.streamed) e.settle = true;
    }
  }

  /** A rest at a shrine (plan §2.9): every camp is back at home at full health; dead uniques stay dead. */
  private respawnCamps(): void {
    this.world.flags[CAMP_GENERATION_FLAG] = (this.world.flags[CAMP_GENERATION_FLAG] ?? 0) + 1;
    this.rollCampAffixes();
    this.holdLaterWaves();
    for (const e of this.entities) {
      const b = e.brain;
      if (!b?.camp || (b.unique && this.world.killedUniques.includes(b.unique))) continue;
      const wasDead = e.combat?.action?.kind === 'dead';
      this.reset(e, b.home, b.homeYaw);
      if (wasDead) this.events.push({ type: 'respawn', entity: e.id });
    }
  }

  /** Each summoned placement's conditions (`enemies[].when`), by its entity. */
  private readonly summonGates = new Map<EntityId, readonly Condition[]>();

  /**
   * A summoned placement is there only while its conditions hold for a player; otherwise it waits
   * offstage at home, whole. Dead and called again, it comes back by its own respawn timer.
   */
  private syncSummons(): void {
    if (!this.summonGates.size) return;
    const players = this.entities.filter((p) => p.progress && p.owner !== undefined);
    for (const [id, when] of this.summonGates) {
      const e = this.byId.get(id);
      if (!e?.brain) {
        this.summonGates.delete(id);
        continue;
      }
      const on = players.some((p) => checkAll(when, p.progress!, this.world));
      if (!on && !e.summonHold && !e.brain.held) {
        this.reset(e, e.brain.home, e.brain.homeYaw);
        holdSummon(e);
      } else if (on && e.summonHold) {
        delete e.brain.held;
        delete e.summonHold;
        this.events.push({ type: 'respawn', entity: e.id });
      }
    }
  }

  private reset(e: Entity, pos: Readonly<Vec3>, yaw: number): void {
    e.tf.pos = { ...pos };
    e.tf.prevPos = { ...pos };
    e.tf.vel = { x: 0, y: 0, z: 0 };
    e.tf.yaw = e.tf.prevYaw = yaw;
    this.physics.teleport(e.id, e.tf.pos);
    const v = e.vitals;
    if (v) {
      v.hp = v.hpMax;
      v.stamina = v.staminaMax;
      v.mana = v.manaMax;
      v.staminaDelay = 0;
    }
    const c = e.combat;
    if (c) {
      c.action = null;
      c.buffer = null;
      c.hitstop = 0;
      c.poise = c.poiseMax;
      c.push = null;
      c.lock = null;
      c.critNext = false;
    }
    if (e.brain) {
      e.brain.state = 'idle';
      e.brain.target = null;
      e.brain.cooldowns = {};
      e.brain.recent = [];
      e.brain.circle = 0;
      e.brain.timer = 30;
      e.brain.stepIn = undefined;
      e.brain.meleeHitsTaken = 0;
      e.brain.called = false;
      e.brain.dodges = 0;
      delete e.brain.wasStaggered;
      e.brain.fleeTo = null;
      delete e.brain.fleeUntil;
      // A carrier's pumpkin comes back only while a quest still wants pumpkins (ENM-12).
      if (e.brain.carryHome && carryWanted(this.entities, e.brain.carryHome)) e.brain.carry = e.brain.carryHome;
    }
    delete e.statuses;
    delete e.powers;
  }

  /**
   * Move a player instantly (respawn points, debug teleports, later fast travel), stopping its
   * momentum and any pushback. The position is the feet.
   */
  teleportPlayer(player: PlayerId, pos: Vec3): void {
    const e = this.playerEntity(player);
    if (!e) return;
    e.tf.pos = { ...pos };
    e.tf.prevPos = { ...pos };
    e.tf.vel = { x: 0, y: 0, z: 0 };
    if (e.combat) e.combat.push = null;
    if (e.riding) cancelMount(e, this.get(e.riding.mount));
    this.physics.teleport(e.id, e.tf.pos);
    // Leaving a sealed arena this way abandons the fight, as falling in it does: otherwise the
    // arena's wall would drag the player straight back.
    const left = this.entities.some((b) => {
      const arena = b.boss && b.brain && bossEngaged(b) ? ENEMIES[b.brain.def].boss?.arenaRadius : undefined;
      return arena !== undefined && Math.hypot(pos.x - b.brain!.home.x, pos.z - b.brain!.home.z) > arena;
    });
    if (left) this.resetBossFights();
  }

  /**
   * Anything that falls out of the world comes back (ENM-08): an enemy to its own home, a loose shot
   * or pickup is gone, and anyone else (a player) to the spawn point.
   */
  private fallGuard(): void {
    for (const e of [...this.entities]) {
      if (e.tf.pos.y >= MOVE.killY) continue;
      if (e.projectile || e.pickup) {
        this.remove(e.id);
        continue;
      }
      const cp = this.dungeon?.activeCheckpointPos;
      const p = e.brain ? { ...e.brain.home } : cp ? { x: cp[0], y: cp[1] + 0.1, z: cp[2] } : this.spawnPoint();
      e.tf.pos = { ...p };
      e.tf.prevPos = { ...p };
      e.tf.vel = { x: 0, y: 0, z: 0 };
      this.physics.teleport(e.id, p);
    }
  }

  /**
   * A camp coming back (a rest, or the player's death) comes back as it started: a horn's wave that
   * was already released goes back to waiting for its horn.
   */
  private holdLaterWaves(): void {
    for (const e of [...this.entities]) {
      const b = e.brain;
      if (!b?.camp || (b.wave ?? 1) <= 1) continue;
      this.pendingWaves.push({ camp: b.camp, def: b.def, pos: { ...b.home }, yaw: b.homeYaw, wave: b.wave!, ...(b.carryHome ? { carry: b.carryHome } : {}) });
      this.remove(e.id);
    }
  }

  /**
   * The next wave of a camp arrives when the one before it is down. Bodies stay out of the world
   * until then, so a waiting wave adds no colliders.
   */
  private releasePendingWaves(): void {
    const camps = [...new Set(this.pendingWaves.map((p) => p.camp))];
    for (const camp of camps) {
      const first = this.entities.filter((e) => e.brain?.camp === camp && e.brain.wave === 1);
      if (!first.length || first.some((e) => e.combat?.action?.kind !== 'dead')) continue;
      const due = this.pendingWaves.filter((p) => p.camp === camp);
      this.pendingWaves = this.pendingWaves.filter((p) => p.camp !== camp);
      const spawned: Entity[] = [];
      for (const p of due) {
        const e = this.spawnEnemy(p.def, p.pos, p.yaw);
        e.brain!.camp = p.camp;
        e.brain!.wave = p.wave;
        if (p.carry) {
          e.brain!.carry = p.carry;
          e.brain!.carryHome = p.carry;
        }
        spawned.push(e);
      }
      // The camp's one roll, through the camp pass: the first wave's Colossal still counts (ENM-10).
      this.rollCampAffixes(spawned);
      const at = due[0].pos;
      this.events.push({ type: 'cue', cue: 'horn', pos: { x: at.x, y: at.y, z: at.z } });
    }
  }

  /** Hash of the sim state (entities, players, rng streams, tick). Not Rapier's internals. */
  hash(): number {
    const state = { now: this.now, entities: this.entities, players: [...this.players], rng: this.rng.streams, wave: this.wave, pendingWaves: this.pendingWaves, cells: [...this.readyCells].sort(), world: this.world, triggers: [...this.insideTriggers].sort() };
    // Guns in hand (magazine, reload and zoom) are state too; a world without one hashes as before.
    const guns = this.gunState.size ? { ...state, guns: this.gunSnapshot() } : state;
    return hashValue(this.gunReady.size ? { ...guns, gunReady: this.gunReadySnapshot() } : guns);
  }

  snapshot(): SimSnapshot {
    return structuredClone({
      now: this.now,
      nextId: this.nextId,
      entities: this.entities,
      players: [...this.players],
      rng: this.rng.streams,
      wave: this.wave,
      pendingWaves: this.pendingWaves,
      world: this.world,
      triggers: [...this.insideTriggers].sort(),
      guns: this.gunSnapshot(),
      gunReady: this.gunReadySnapshot(),
    });
  }

  private gunReadySnapshot(): [PlayerId, Record<string, number>][] {
    return [...this.gunReady].sort((a, b) => a[0] - b[0]);
  }

  private gunSnapshot(): [PlayerId, GunEntry][] {
    return [...this.gunState].sort((a, b) => a[0] - b[0]);
  }

  /** Restore a snapshot; Rapier character bodies are rebuilt from the entities. */
  restore(s: SimSnapshot): void {
    const copy = structuredClone(s);
    this.physics.removeAllCharacters();
    this.physics.removeAllBarriers();
    this.now = copy.now;
    this.nextId = copy.nextId;
    this.entities = [];
    this.byId.clear();
    this.finder.clear();
    this.players.clear();
    for (const e of copy.entities) this.add(e);
    this.syncFixtures(this.now);
    // No room is looked for here: the rebuilt colliders can't be asked until the step below.
    this.syncMountBodies(false);
    // Rapier's queries only see colliders after a step: without this, the first tick after a restore
    // moves characters as if the rebuilt capsules weren't there.
    this.physics.step();
    for (const [p, id] of copy.players) this.players.set(p, id);
    this.gunState.clear();
    for (const [p, g] of copy.guns ?? []) this.gunState.set(p, g);
    this.gunReady.clear();
    for (const [p, r] of copy.gunReady ?? []) this.gunReady.set(p, r);
    for (const k of Object.keys(this.rng.streams)) delete this.rng.streams[k];
    Object.assign(this.rng.streams, copy.rng);
    this.wave = copy.wave ?? null;
    this.pendingWaves = copy.pendingWaves ?? [];
    this.world = copy.world ?? { flags: {}, openedChests: [], killedUniques: [] };
    // Who stands in which trigger is sim state: a rewind before entering one must fire it again.
    this.insideTriggers.clear();
    for (const k of copy.triggers ?? []) this.insideTriggers.add(k);
    this.events = [];
  }

  dispose(): void {
    this.physics.dispose();
  }
}

function newCombat(team: Team, poise: number, poiseMax: number, defense: { physical: number; arcane: number }, level: number): Combat {
  return {
    team, action: null, buffer: null, hitstop: 0, poise, poiseMax, poiseDelay: 0, defense: { ...defense }, level,
    lastBlockTick: -999, blockHeld: false, blockPressTicks: 0, riposteUntil: 0, riposteTarget: null, guardCounterUntil: 0, critNext: false, lock: null, lockLostTicks: 0, push: null, lastHitTick: -999, cooldowns: {}, targetedAt: -999,
  };
}
