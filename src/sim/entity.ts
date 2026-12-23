import type { ClassId } from '../content/classes';
import type { DamageKind, PlayerMoveId } from '../content/combat';
import type { AffixId } from '../content/packs/c4';
import type { SkillRanks } from '../content/progression';
import type { RelicProgress } from '../content/relics';
import type { QuestState } from '../content/quests';
import type { SpellElement, SpellId } from '../content/spells';
import type { StatusId } from '../content/statuses';
import type { PachaArea, PetalWard } from './combat/pachaSpells';
import type { PerkState } from './combat/classPerks';
import type { PowerArea, PowerState } from './combat/powers/state';
import type { Vec3 } from './math';

export type EntityId = number;
export type PlayerId = number;
export type EntityKind = 'player' | 'enemy' | 'boss' | 'npc' | 'projectile' | 'area' | 'pickup' | 'interactable' | 'mount' | 'warden';
export type Team = 'player' | 'enemy';

/** Transform. `prevPos` is the position at the start of the tick (render interpolation). */
export interface Transform {
  pos: Vec3;
  prevPos: Vec3;
  yaw: number;
  prevYaw: number;
  vel: Vec3;
}

/** A capsule body. Its Rapier collider lives in sim/physics, keyed by entity id. */
export interface Body {
  radius: number;
  height: number;
}

/** Ground movement state. */
export interface Locomotion {
  grounded: boolean;
  sprinting: boolean;
  /** Ticks left in which a jump press still counts (pressed just before landing). */
  jumpBuffer: number;
  /** Ticks left after walking off a ledge in which a jump still works. */
  coyote: number;
  /** Planar speed this tick (m/s), for animation. */
  speed: number;
  /** Ticks since the last landing (0 while airborne). */
  landedTicks: number;
  /** The Jetpack charm's state (sim/systems/jetpack.ts), once one has been worn. */
  jet?: JetState;
}

/** A jetpack's tank and burner. */
export interface JetState {
  /** Fuel left, 0–1 of a tank. */
  fuel: number;
  /** Burning this tick: thrusting or hovering. */
  on: boolean;
  /** Hovering this tick (fighting in the air without Jump held). */
  hover: boolean;
  /** Ticks Jump has been held since leaving the ground (or since it was pressed in the air). */
  held: number;
  /** The jet has burned since the player last stood on the ground. */
  flown: boolean;
  /** Ticks since the player last fought in the air (a swing, spell, guard or shot). */
  sinceFight: number;
}

export interface Vitals {
  hp: number;
  hpMax: number;
  stamina: number;
  staminaMax: number;
  mana: number;
  manaMax: number;
  /** Ticks until stamina regenerates again. */
  staminaDelay: number;
}

/** What a combatant is doing. `null` means free (locomotion). Ticks count from the action's start. */
export type Action =
  /** Getting on or off the bull (the rider's `riding.state` says which). */
  | { kind: 'mounting'; t: number; dur: number }
  | {
      kind: 'attack';
      /** Player move id, or an enemy move id. */
      move: PlayerMoveId | string;
      t: number;
      /** Clip tick (player moves; frozen while charging). */
      clipT: number;
      /** Ticks the heavy has been held in its charge window. */
      charge: number;
      charging: boolean;
      /** The charged version (decided on release). */
      charged: boolean;
      /** Entities already hit by this attack. */
      hit: EntityId[];
      /** Lunge left to apply during startup (m), and its direction. */
      lunge: number;
      lungeDir: { x: number; z: number };
      /** Player moves: the enemy the lunge follows through startup, and how far it may still go (m). */
      lungeTarget?: EntityId;
      lungeLeft?: number;
      /** Player moves: the swing has landed on someone. */
      connected?: true;
      /** Enemy moves: projectiles fired so far. */
      fired?: number;
      /** Enemy area moves: where the circle was placed when the wind-up started. */
      aim?: Vec3;
      /**
       * Enemy moves: a held wind-up waits at tick `holdAt` for `hold` more ticks (a fighter's delayed
       * swing, or the move's own `holdTicks`). On the action, so every brain (fighter, boss, Drake) holds.
       */
      holdAt?: number;
      hold?: number;
    }
  | {
      /** Casting a spell (upper body; the player may walk slowly). */
      kind: 'cast';
      spell: SpellId;
      t: number;
      /** Tick the spell releases (half for a woven cast). */
      release: number;
      woven: boolean;
      released: boolean;
      /** Charged Bolt: ticks the release has been held back. */
      charge?: number;
      /** A held power (Ember Breath) after its release: ticks breathed, and the longest it can go. */
      channel?: { t: number; dur: number };
      /** The Echo staff trait: the cast's `t` its woven spell repeats on (systems/staffTraits.ts). */
      echoAt?: number;
    }
  /** A roll, or with `back` a backstep (dodge with no stick direction): its frames are `dodgeFrames`. */
  | { kind: 'dodge'; t: number; dir: { x: number; z: number }; back?: boolean }
  /** The Momentum staff's blink: already moved, untouchable until it ends. */
  | { kind: 'blink'; t: number }
  /** The plunge attack: diving from `fromY`; `landT` counts from the landing (−1 while in the air). */
  | { kind: 'plunge'; t: number; fromY: number; landT: number }
  | { kind: 'block'; t: number; parryTicks: number }
  | { kind: 'hitstun'; t: number; dur: number; knockdown: boolean }
  /**
   * `broken`: its poise broke (bosses take more damage). `stunned`: it ran into something (weak spots
   * open). `parried`: its blow was parried (a riposte hits it hardest).
   */
  | { kind: 'stagger'; t: number; dur: number; reason?: 'broken' | 'stunned' | 'parried'; /** This break's critical has been dealt. */ critTaken?: true }
  | { kind: 'frozen'; t: number; dur: number }
  /** Drinking a Sprout Tonic: locked for TONIC.lockTicks, healing over TONIC.healTicks. */
  | { kind: 'drink'; t: number; healPerTick: number }
  | { kind: 'dead'; t: number };

export type BufferedAction = 'light' | 'heavy' | 'dodge' | 'spell1' | 'spell2' | 'spell3' | 'spell4';

export interface Buffered {
  action: BufferedAction;
  /** Ticks it still lives (counts down; frozen during hit-stop). */
  ttl: number;
  /** Pressed after the current attack's activeStart: held until its cancel opens. */
  untilCancel: boolean;
  /** Tinubu's Broken Seal has already lengthened this press. */
  relic?: true;
}

export interface Combat {
  team: Team;
  action: Action | null;
  buffer: Buffered | null;
  /** Ticks of hit-stop left: the entity is frozen (action, buffer and movement). */
  hitstop: number;
  poise: number;
  poiseMax: number;
  /** Ticks until poise refills. */
  poiseDelay: number;
  defense: { physical: number; arcane: number };
  level: number;
  /** Tick of the last block press (parry spam). */
  lastBlockTick: number;
  /** Block was held last tick: a press is block going down, whatever the entity was doing. */
  blockHeld: boolean;
  /** How long the last block press can parry for, counted from `lastBlockTick` (ticks). */
  blockPressTicks: number;
  /** A heavy press before this tick is a riposte. */
  riposteUntil: number;
  /** The enemy the last parry stunned: the riposte goes for it. */
  riposteTarget: EntityId | null;
  /** A heavy press before this tick is a guard counter (a melee blow was just blocked). */
  guardCounterUntil: number;
  /** The next landed hit is a critical (perfect dodge). */
  critNext: boolean;
  /** Hard lock target. */
  lock: EntityId | null;
  /** Ticks the lock target has been out of sight. */
  lockLostTicks: number;
  /** Pushback still to apply (m/tick) and ticks left. */
  push: { x: number; z: number; ticks: number } | null;
  /** Tick of the last melee hit this entity landed (a spell within WOVEN.window of it is woven). */
  lastHitTick: number;
  /** Spell cooldowns: ticks left per spell. */
  cooldowns: Partial<Record<SpellId, number>>;
  /** The last tick an enemy targeted this entity (the gear lock, expansion plan §1.1). */
  targetedAt: number;
  /** The Momentum staff's blink is ready again from this tick. */
  blinkReadyAt?: number;
  /** Nothing lands on this entity up to and including this tick (a dash's i-frames). */
  dashUntil?: number;
  /** A boss that was frozen can be frozen again from this tick (statuses.ts). */
  freezeAgainAt?: number;
  /** The last tick a blow or a shot took health from this entity (the Lucid staff trait). */
  hurtAt?: number;
  /** The Verse staff trait: the element of the last spell cast, and how many changes of element in a row. */
  verse?: { last: SpellElement; n: number };
  /** A light or heavy press before this tick is a counter (a perfect dodge just happened). */
  counterUntil?: number;
  /** The swing that just finished: a press before `comboUntil` continues its string. */
  comboFrom?: PlayerMoveId;
  comboUntil?: number;
  /** What a player's class passives and perks have running (combat/classPerks.ts). */
  perk?: PerkState;
}

export const WEAPON_SLOTS = 4;

/** Compact procedural gun instance stored in Save v6 (`Progress.guns`). */
export interface GunInstance {
  uid: string;
  seed: number;
  level: number;
  type: string;
  quality: string;
  element: string | null;
  parts: Record<string, string>;
  wacky: string | null;
  ammoInMag: number;
}

/** Shared ammo reserves across gun archetypes (Save v6). */
export interface AmmoReserves {
  light: number;
  shells: number;
  sniper: number;
  rockets: number;
}

/** Progressively unlocked movement tech (Save v6). */
export interface MovementAbilities {
  slide: boolean;
  dash: boolean;
  doubleJump: boolean;
  grapple: boolean;
}

/** Per-dungeon completion and best clear time in 60 Hz ticks (Save v6). */
export interface DungeonProgressEntry {
  cleared: boolean;
  bestTimeTicks?: number;
}

export const defaultAmmo = (): AmmoReserves => ({ light: 120, shells: 24, sniper: 16, rockets: 6 });

export const defaultAbilities = (): MovementAbilities => ({
  slide: false, dash: false, doubleJump: false, grapple: false,
});

/** The player's RPG state (plan §5, unification plan §4.2). Saved in the SaveFile. */
export interface Progress {
  /** Chosen when the save was made (content/classes.ts). Absent on a progress built before classes: a Wizard. */
  class?: ClassId;
  level: number;
  /** Total XP earned. */
  xp: number;
  /** Skill ranks (expansion plan §7, unification plan §4.1): Magic, Combat and Gunslinger. */
  skills: SkillRanks;
  /** Skill points to spend (anywhere, on the Skills tab). */
  points: number;
  sprouts: number;
  equipment: { staff: string; robe: string; charm: string | null };
  /** 4-slot quick-swap weapon bar (v6): item id, GunInstance uid, or null. Synced with `equipment.staff`. */
  weapons?: (string | null)[];
  /** Active slot index on the 4-slot weapon bar (0..3). */
  activeWeaponSlot?: number;
  /**
   * Rounds left in the magazine of the gun in each weapon bar slot, with the gun they belong to
   * (another gun put in the slot starts full). A missing entry is a full magazine (a new gun, an
   * older save). Swapping weapons keeps it: a swap is never a reload.
   */
  mags?: ({ id: string; n: number } | null)[];
  /** Procedural gun stash (v6). */
  guns?: GunInstance[];
  /** Ammo reserves (v6). */
  ammo?: AmmoReserves;
  /** Unlocked movement tech (v6). */
  abilities?: MovementAbilities;
  /** Campaign dungeon clear progress (v6). */
  dungeonProgress?: Record<string, DungeonProgressEntry>;
  /** Item id → count. */
  inventory: Record<string, number>;
  /** Jetpack parts installed, by item id (content/jetpack.ts). Absent: none. */
  jetParts?: Record<string, number>;
  /** Known spells. */
  spells: SpellId[];
  /**
   * The attuned set (spell attunement design): up to ATTUNE_SLOTS known spells, chosen at a shrine.
   * The quick wheel puts these on the four buttons anywhere. The loadout is always a subset.
   */
  attuned: SpellId[];
  /** The four equipped spell slots (expansion plan §1.1): each null or an attuned spell, no duplicates. */
  loadout: (SpellId | null)[];
  /** `owed`: charges a smaller flask took that weren't there (see `resizeTonics`). */
  tonics: { charges: number; max: number; owed?: number };
  quests: Record<string, QuestState>;
  tracked: string | null;
  /** The shrine the player last rested at (respawn point), and every shrine found. */
  lastShrine: string | null;
  discoveredShrines: string[];
  /** Talking: the NPC and the dialogue node the sim's cursor is on. */
  dialogue: { npc: string; node: string } | null;
  /** An open merchant shop (buy commands are accepted only while it is open). */
  shop: string | null;
  /** At a shrine (Rest / Skills menu): which one. */
  atShrine: string | null;
  /** Relic sockets, the totem, and what has been won. Absent on a progress built before that save. */
  relics?: RelicProgress;
  /** God mode (testing, systems/god.ts): can't die. This session only, never saved. */
  god?: boolean;
  /** The Brick Phone is open (its shrine list), like `atShrine`: a menu the sim opened. Never saved. */
  phone?: boolean;
  /**
   * Magic Mastery (expansion plan §6.4, systems/mastery.ts): the rank (1–10), the mastery XP earned,
   * and the Magic-only points its ranks gave that are still to spend. Absent: rank 1 (an older save).
   */
  mastery?: { rank: number; xp: number; points: number };
  /** The shrine the Waystone last left from outside Pacha, and goes back to from the Glade (systems/finding.ts). */
  lastOverworldShrine?: string;
  /**
   * `dropOnce` items taken, as `"<campId>:<itemId>"` (content/loot.ts): that camp drops that item no
   * more. Absent: none yet (an older save).
   */
  dropsTaken?: string[];
}

/** Session clocks for relics. Not saved: a load starts them over. */
export interface RelicRuntime {
  hopeglassUntil: number;
  hopeglassReadyAt: number;
  /** Co-op Hopeglass: freeze until this tick instead of slowing the world. */
  coopFreezeUntil: number;
  rivetReadyAt: number;
  briarReadyAt: number;
  burnImmuneUntil: number;
  holdTicks: number;
  totemReadyAt: number;
  lanternUntil: number;
  lanternAt?: { x: number; z: number };
  /** comboUntil last seen, so the Seal lengthens each new chain once. */
  chainSeen: number;
}

/** A totem standing in the world. Age is in ticks; it fades over its last 2 s. */
export interface PlacedTotem {
  id: string;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  drawn: boolean;
  reflectAt: number;
  splashed: boolean;
  lured: boolean;
  seeded: boolean;
}

/** World flags and per-session world state (plan §2.8). */
export interface WorldState {
  flags: Record<string, number>;
  openedChests: string[];
  killedUniques: string[];
}

/** `object`: a one-use world object a quest points at (a beacon, a lever, a tome). `portal`: a hidden cave mouth. */
export type InteractKind = 'shrine' | 'chest' | 'object' | 'portal';

/** Something the player can interact with (F / pad Y) in reach. */
export interface Interactable {
  /** Content id (the shrine's or chest's id). */
  id: string;
  kind: InteractKind;
  /**
   * Chests and objects: used already (then not interactable).
   * A portal: hidden. `SimWorld` sets this every tick from the world flags, so a sealed mouth has no prompt.
   */
  used: boolean;
  /** Start of the lid swing. A chest already open in a save has finished opening. */
  openedAt?: number;
  /** Behind an illusion (`Placement.hidden`): usable only while `revealed` (systems/finding.ts sets it each tick). */
  hidden?: 'illusion';
  revealed?: boolean;
}

/** A rideable animal. It has no body of its own: while ridden it follows its rider. */
/** A bull on its way to the player who called it. */
export interface MountCall {
  caller: EntityId;
  /** How fast it is running (m/s), how fast it is falling, and whether it is on the ground. */
  speed: number;
  fall: number;
  grounded: boolean;
  /** The closest it has got, and the ticks since it last got closer. */
  closest: number;
  stuck: number;
  /** Which way it last went round something (-1 or 1). */
  side: number;
  /** It has already appeared near the player once on this call. */
  appeared: boolean;
}

export interface Mount {
  rider: EntityId | null;
  home: Vec3;
  homeYaw: number;
  /** Planar speed (m/s), for its legs. */
  speed: number;
  call?: MountCall;
  /** Flying under its rider: the body's pitch (nose up, radians) and bank (right wing down, radians), for its view. */
  fly?: { pitch: number; bank: number };
}

/** A ridden bull in the air (`MOUNT.fly`): where its nose points and how hard it banks. */
export interface Flight {
  /** Nose up, radians. */
  pitch: number;
  /** Rolled right, radians: it turns the way it banks. */
  bank: number;
  /** Airspeed along the nose (m/s). */
  speed: number;
  /** Ticks since take-off: the ground it leaves from doesn't count as a landing. */
  age: number;
}

/** On a mount, or getting on or off it. */
export interface Riding {
  mount: EntityId;
  state: 'mounting' | 'riding' | 'dismounting';
  /** Dismounting: the way off (unit, world). */
  dir: { x: number; z: number };
  /** The sprint button set the bull galloping; it stays on with no button held. */
  gallop: boolean;
  /** This hold of the button turned the gallop off, so it can't start it again until released. */
  holdSpent: boolean;
  /** Dodging: the momentum the bull carries through it (m/s). */
  carry?: { x: number; z: number };
  /** Jump presses in a quick run (three switch flight on or off), and ticks left for the next to count. */
  jumps?: { count: number; window: number };
  /** In the air: flying, not running. Touching down ends it. */
  flight?: Flight;
  /** Too close to a wall for the bull's width: their collider is still as wide as on foot. */
  squeezed?: true;
}

/** A talkable NPC. */
export interface Npc {
  id: string;
  /** Condor's patrol origin and transient visit. The visitor is an entity id, including zero. */
  flight?: { home: Vec3; visitor?: number; approach?: number; until: number; talking: boolean; cooldown: number };
  /** Where a resident is on its route, or a traveller on its journey (`systems/wander.ts`). */
  walk?: NpcWalk;
  /** The tick it last barked, and whether a player is still near since it last noticed one. */
  bark?: { at?: number; near: boolean };
}

/** A walking resident's state (`systems/wander.ts`). */
export interface NpcWalk {
  /** A nearby visitor has interrupted this route until they move away. */
  greeting?: boolean;
  /** Optional stop animation and the next choice in Nobu's route sequence. */
  rest?: 'sniff' | 'look';
  nextRest?: number;
  /** Linear and angular speed on a warden's circuit. */
  pace?: number;
  turnRate?: number;
  /** Hold the current leg until the weapon demonstration finishes. */
  drillUntil?: number;
  /** The route point it is walking to, or standing at. */
  leg: number;
  /** Ticks left standing at that point; 0 while walking. */
  wait: number;
  /** Where its route is measured from: [0, 0] for a resident, where it stands for a traveller. */
  origin: [number, number];
  /** The stop a traveller is at (`travelFlag`'s value); 0 for a resident. */
  stop: number;
  /** The heading it faces its task with at a point: the way it walked in. */
  face: number;
  /** Ticks it has been blocked (someone standing in its way). */
  stuck: number;
}

/** Something lying on the ground, picked up by walking over it. */
export interface Pickup {
  kind: 'sprouts' | 'heart' | 'item';
  item?: string;
  amount: number;
  /** Ticks left before it disappears. */
  life: number;
  /** A `dropOnce` item's `"<campId>:<itemId>"`: whoever takes it adds this to `Progress.dropsTaken`. */
  dropKey?: string;
}

/** Status effects on an entity (plan §4.7). Absent = not affected. */
export interface Statuses {
  burn?: { ticks: number; /** HP per tick. */ perTick: number; source: EntityId };
  chill?: { ticks: number; stacks: number };
  shock?: { ticks: number };
  /** Chill's slow accumulates fractional ticks here (an action only advances on whole ticks). */
  slowAcc?: number;
}

/** What a fighter is up to between its attacks (`sim/ai/tactics.ts`). Plain data, like all brain state. */
export interface FightState {
  /** The footwork beat, and ticks left in it. */
  foot: 'strafe' | 'in' | 'out' | 'hold';
  footT: number;
  /** A burst of speed: a lunge at the target, or a step out of trouble along (burstX, burstZ). */
  burst: 'lunge' | 'evade' | null;
  burstT: number;
  burstX: number;
  burstZ: number;
  /** m/s. */
  burstSpeed: number;
  /** Ticks until it may lunge, evade or punish again. */
  lungeCd: number;
  evadeCd: number;
  punishCd: number;
  /** Ticks in which its next attack comes at once: no held wind-up, no feint. */
  eager: number;
  /** Hits taken close together, ticks since the last one, and the poise last seen (how a hit shows). */
  hits: number;
  hitAge: number;
  poise: number;
  /** A feint: the wind-up breaks off at this tick (-1: it is a real attack). */
  feintAt: number;
  /** It just feinted, so the next attack is real. */
  feinted: boolean;
  /** The velocity it asked for last tick (m/s) and where it stood then: how it notices it is stuck. */
  vx: number;
  vz: number;
  lastX: number;
  lastZ: number;
  stuck: number;
  /** Walking round an obstacle: ticks left, and which way it turns (+1 / -1). */
  detour: number;
  detourDir: number;
  /** Ticks it still counts as cornered: a ledge or its leash stopped it. */
  cornered: number;
  /** Stuck (plan §4.8): ticks held up with no attack and no ground gained, and the closest gap since it last gained some (m). */
  stall: number;
  stallGap: number;
  /** Ranged: it has a clear shot, and how many ticks it has gone without one. */
  sight: boolean;
  blind: number;
}

/** Enemy brain state (plan §4.8). */
export interface EnemyBrain {
  def: string;
  home: Vec3;
  homeYaw: number;
  state: 'idle' | 'engage' | 'leash';
  target: EntityId | null;
  /** Ticks until the next attack may start. */
  cooldowns: Record<string, number>;
  /** The last two moves, so none repeats more than twice in a row. */
  recent: string[];
  /** Ticks left in the rest after an attack (it keeps its feet moving), and strafe direction (+1 / -1). */
  circle: number;
  circleDir: number;
  /** Footwork, reactions and timing; set when a fight starts. */
  fight?: FightState;
  /** Generic attack timer (dummies). */
  timer: number;
  /** Melee hits taken in a row (the Hex Wisp blinks away after enough). */
  meleeHitsTaken: number;
  /** Close to this gap (m) before attacking, for a short-reach move; 0 = attack from here; unset = not decided yet. */
  stepIn?: number;
  /** The world camp it belongs to (M4): stays dead until the player rests or respawns. */
  camp?: string;
  /** A unique (named) enemy: once killed it never comes back (`WorldState.killedUniques`). */
  unique?: string;
  /** The stat affix its camp rolled (expansion plan §3.6). */
  affix?: AffixId;
  /** Called in by a boss: gone for good once dead, and gone when the fight resets. */
  summoned?: boolean;
  /** An add's caller (an elite's `adds`): it falls with the caller, and goes when the caller leashes home or rests. */
  caller?: EntityId;
  /** Field Warden: walk here until this tick. */
  lure?: { x: number; z: number; until: number };
  /** Earthspeaker Stake: movement multiplier (1 when it isn't pulling). */
  speedMul?: number;
  /** Skylure Post: glide low until this tick. */
  lowUntil?: number;
  /** Which wave of a scripted camp this member belongs to (1 is up; later waves wait). */
  wave?: number;
  /** Waiting offstage: no collider, no lock, no damage, until its wave is called. */
  held?: boolean;
  /** A pumpkin (or similar) worn until a hit knocks it off. `carryHome` comes back with a rest. */
  carry?: string;
  carryHome?: string;
  /** Running to this ally (a Grunt of its own camp) after the thing it carried was knocked off, until `fleeUntil`. */
  fleeTo?: EntityId | null;
  fleeUntil?: number;
  /** The add phase has already been called this life. */
  called?: boolean;
  /** It died staggered, so a stagger-only drop still falls. */
  wasStaggered?: boolean;
  /** A Rank Construct's rune (content/enemies.ts RuneLock): the current answer's index, or for `mirror` the last one that landed. */
  rune?: number;
  /** Perfect dodges against it in the current fight. */
  dodges?: number;
  /** Swings the parry-drill dummy has started. */
  swings?: number;
}

/** A boss fight in progress (plan §4.10). Lives on the boss, so snapshots and hashes carry it. */
export interface BossState {
  state: 'idle' | 'intro' | 'fight' | 'dead';
  /** Ticks in the intro. */
  t: number;
  phase: number;
  /** Falling rocks stop at this tick; the next one may start at `nextRock`. */
  rocksUntil: number;
  nextRock: number;
  /** The add wave has been called. */
  summoned: boolean;
  /** Its phase has just stepped and the roar for it is still to play (BOSS-10). */
  roarDue?: boolean;
  /** Underground (dormant, or mid-burrow): nothing can touch it, and it has no collider. */
  under?: boolean;
  /** Skylure Post already pulled this boss down in this phase. */
  skylurePhase?: number;
  /** A boss that flies (the Skyfire Drake): where it is in the air. */
  flight?: DrakeFlight;
}

/** The Skyfire Drake's flight (expansion plan §3.5). */
export interface DrakeFlight {
  /** `orbit`: circling the player. `dive`: on a lane. `glide`: Broken, low over the field. `stall`: held by a stagger. */
  mode: 'orbit' | 'dive' | 'glide' | 'stall';
  /** The circle it flies: where on it (radians), which way round (+1 / -1) and its centre. */
  angle: number;
  dir: number;
  cx: number;
  cz: number;
  /** The ground under it, smoothed (m). */
  ground: number;
  /** The dive's line on the ground: its two ends and the ground height along it, end to end. */
  lane: { ax: number; az: number; bx: number; bz: number; ys: number[] } | null;
  /** The line of a Broken glide. */
  glide: { ax: number; az: number; bx: number; bz: number } | null;
}

/** A danger on the ground that belongs to a boss (plan §4.10). */
export interface Hazard {
  /** `rock`: lands after `fuse` ticks and hits once. `burn`: burns whoever stands in it until `life` runs out. */
  kind: 'rock' | 'burn';
  owner: EntityId;
  radius: number;
  /** Ticks until a rock lands (0 once it has). */
  fuse: number;
  /** The fuse at the start (the telegraph's fill). */
  fuseMax: number;
  /** Ticks until it is removed. */
  life: number;
  damage: number;
}

/**
 * A static collider that can come and go (expansion plan §3.3): a gate barrier that stands until its
 * world flag is set, or a pillar a boss's charge can smash. Rapier's copy is derived from this.
 */
export interface Obstacle {
  id: string;
  shape: { kind: 'box'; half: [number, number, number]; yaw: number } | { kind: 'cylinder'; radius: number; height: number };
  /** The world flag that opens it for good (a gate). */
  openFlag?: string;
  /** A boss's charge smashes it. */
  breakable?: boolean;
  /** Smashed: no collider, until the fight resets. */
  broken: boolean;
  /** An illusion wall (`Placement.hidden`): never a collider; the Seer's Eye shows it. */
  hidden?: 'illusion';
}

export interface Projectile {
  owner: EntityId;
  team: Team;
  kind: DamageKind;
  damage: number;
  poise: number;
  radius: number;
  /** Ticks left before it fizzles. */
  life: number;
  reflected: boolean;
  /** A player spell (bolt, blast orb) rather than an enemy shot. */
  spell?: SpellId;
  /** Explodes on impact (or at the end of its range) with this radius. */
  explode?: number;
  /** Turns toward `target` at this rate (rad/s). */
  homing?: number;
  target?: EntityId;
  /** Status applied on hit: id and stacks. */
  status?: { id: StatusId; stacks: number };
  /** Interrupts a ranged wind-up it hits. */
  interrupts?: boolean;
  knockdown?: boolean;
  woven?: boolean;
  /** Parried back into `shooter`: takes this fraction of its max HP and staggers it (Scrap Throw). */
  reflectBonus?: { hpFrac: number; stagger: number; shooter: EntityId; poiseFrac?: number; homing?: number };
  /** The enemy move that fired this shot, so a reflected charged_shot can be told from a burst. */
  sourceMove?: string;
  /** Falls this fast (m/s²): a lobbed gun round. */
  gravity?: number;
  /** Walls it may still bounce off before it stops (or explodes) on one. */
  bounces?: number;
  /** Bodies it may still fly on through after hitting them. */
  pierce?: number;
  /** Bodies already hit, so a piercing round hits each once. */
  struck?: EntityId[];
  /**
   * A gun round's blast: the body it strikes takes `damage`, and everyone else in `explode` takes
   * this, falling to `minFalloff` of it at the edge. Without it a blast deals `damage` to all.
   * `selfMult` is the share of the blast its own shooter takes when caught in it (a rocket at
   * your feet hurts).
   */
  splash?: { damage: number; minFalloff: number; selfMult?: number };
  /** A round from a player's gun. */
  gun?: true;
  /** Takes this share of the target's max health, whatever its defence (the Edge Warden's fire). */
  hpFrac?: number;
  /** Can't be blocked or parried, and no ward or relic turns it (the Edge Warden's burn). */
  unstoppable?: true;
}

/**
 * The Edge Warden's state (`systems/edgeWarden.ts`). It has no body, health or combat state: nothing
 * can target it or hurt it.
 */
export interface Warden {
  /** The player it came for. */
  target: EntityId;
  mode: 'watch' | 'strike' | 'leave';
  /** Ticks since it appeared, or since it turned to leave. */
  t: number;
  /** Where it is on its circle (radians), and which way round it flies. */
  angle: number;
  dir: 1 | -1;
  /** Ticks until the next fireball, and until the next burn's warning starts. */
  volley: number;
  burn: number;
  /** Ticks into the burn's warning, or -1 when none is running. */
  burning: number;
}

/**
 * Plain-data entity with optional components (plan §2.4). Everything here is cloneable and
 * hashable; nothing holds a class instance, a function or a three.js object.
 */
export interface Entity {
  id: EntityId;
  kind: EntityKind;
  tf: Transform;
  body?: Body;
  loco?: Locomotion;
  vitals?: Vitals;
  combat?: Combat;
  brain?: EnemyBrain;
  projectile?: Projectile;
  statuses?: Statuses;
  /** Running C3 power effects (a ward, a root, the Surge meter). */
  powers?: PowerState;
  /** This entity is a C3 power's ground effect (a thorn wall, a flower patch, a surge wave). */
  powerArea?: PowerArea;
  /** This entity is a Pacha spell's own (a rain, an Arcane Orb, a Mote Familiar: combat/pachaSpells.ts). */
  pachaArea?: PachaArea;
  /** Petal Ward on this caster (combat/pachaSpells.ts). */
  petalWard?: PetalWard;
  progress?: Progress;
  /** Session-only well activation tick and consumed buttons awaiting release. */
  wellStart?: number;
  wellHeld?: number;
  interactable?: Interactable;
  npc?: Npc;
  mount?: Mount;
  riding?: Riding;
  pickup?: Pickup;
  boss?: BossState;
  hazard?: Hazard;
  obstacle?: Obstacle;
  warden?: Warden;
  owner?: PlayerId;
  /**
   * Placed by content at a guessed height: set down on the ground (a raycast) on the tick its cell's
   * colliders are built (M4 camps, villagers, objects). Cleared once settled.
   */
  settle?: true;
  /** Session relic clocks (Hopeglass, cooldowns). Not part of the save. */
  relicRun?: RelicRuntime;
  /** The totem this player has standing in the world. */
  placedTotem?: PlacedTotem;
  /**
   * Dreaming (sim/systems/dream.ts): lucidity left, and the shrine slept at, where you wake. Never
   * saved. `hurt`: a blow that would have killed you landed this tick, so you wake instead.
   */
  dream?: { lucidity: number; shrine: string; hurt?: true };
  /** A placement's dream layer (`Placement.layer`): absent means both. */
  layer?: 'dream' | 'waking';
  /** Out of the layer showing now: no collider, no interact, no view (and an enemy is held offstage). */
  offLayer?: true;
  /** The layer system set `brain.held` (going off-layer), so it alone releases it. A hold set by another system is left alone. */
  layerHold?: true;
  /** A summoned placement (`enemies[].when`) held offstage because its conditions don't hold. */
  summonHold?: true;
  /** Presentation hint only: which model to draw. */
  view: { model: string; tint?: number; scale?: number };
}
