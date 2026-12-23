/**
 * The sound contract (docs/audio/SOUND_ARCHITECTURE.md §3.3). The mixer, the engine, the runtime and
 * its three plugins (music, combat, world) meet here. Type-only apart from `BUSES`, `SFX_GROUPS` and
 * `EVENT_OWNER`, so importing it costs nothing at run time.
 */
import type { AppState } from '../app/App';
import type { CellData } from '../content/world/format';
import type { RegionId } from '../content/world/regions';
import type { GunType } from '../content/guns';
import type { PlayerView } from '../render/views/PlayerView';
import type { DungeonEvent } from '../sim/dungeon/DungeonDirector';
import type { Entity, EntityId } from '../sim/entity';
import type { SimEvent } from '../sim/events';
import type { ReadonlySimView } from '../sim/view';
import type { Settings } from '../ui/settings';

export interface Vec3Like { x: number; y: number; z: number }

// ---------------------------------------------------------------- mixer
export type BusId = 'music' | 'ambience' | 'sfx' | 'ui' | 'voice';
export type SfxGroup = 'player' | 'enemy' | 'boss' | 'world';
export const BUSES: readonly BusId[] = ['music', 'ambience', 'sfx', 'ui', 'voice'];
export const SFX_GROUPS: readonly SfxGroup[] = ['player', 'enemy', 'boss', 'world'];
/** What a duck or hold acts on. 'all-but-player': every bus and group except sfx.player and ui. */
export type DuckTarget = BusId | `sfx.${SfxGroup}` | 'all-but-player';

export interface Mixer {
  readonly ctx: AudioContext;
  /** The node a voice connects to (a group input for sfx with a group, else the bus input). */
  input(bus: BusId, group?: SfxGroup): AudioNode;
  /** User volume, 0..1 linear slider; the mixer applies gain = v² (perceptual) × the bus trim. */
  setVolume(bus: BusId | 'master', slider: number): void;
  /** A transient duck: down by `db` in `attack` s, held `hold` s, back in `release` s. Deepest active duck wins. */
  /** `key` (optional): ducks with the same key extend each other; default: one key per attack/release pair. */
  duck(target: DuckTarget, db: number, hold: number, attack?: number, release?: number, key?: string): void; // defaults 0.03 / 0.3
  /** A sustained duck under `key` until the returned release is called (re-using a key replaces it). */
  hold(key: string, target: DuckTarget, db: number, attack?: number, release?: number): () => void;
  /** Music low-pass request under `key` (Hz, or null to drop it). The lowest active cutoff wins. Ramp in s. */
  lowpass(key: string, hz: number | null, ramp?: number): void;
  /** Listener pose (camera). Sets AudioListener params where they exist, else setPosition/setOrientation. */
  setListener(pos: Vec3Like, fwd: Vec3Like, up: Vec3Like): void;
  readonly hidden: boolean;
  readonly locked: boolean;                     // ctx.state !== 'running'
  onLockChange(fn: (locked: boolean) => void): () => void;
}

// ---------------------------------------------------------------- manifest (runtime shape)
/**
 * 'existing' (legacy files), 'new' or 'generated' (owned files on disk): they play. 'planned' or
 * 'pending' (no file yet) and 'synth' (made in code) play their `fallback`, or nothing (§3.5).
 */
export type SoundStatus = 'existing' | 'new' | 'synth' | 'planned' | 'generated' | 'pending';
export type SoundDir = 'music' | 'ambience' | 'sfx' | 'ui' | 'stinger' | 'voice' | 'legacy';
export type BossFamily = 'beast' | 'sky' | 'tyrant' | 'arcane' | 'unsung';
/** `late`: what play needs only after its first minutes (enemy voices, mounts, emitters); loads once `play` has. */
export type Scope = 'boot' | 'play' | 'late' | `region:${RegionId}` | `boss:${BossFamily}` | 'dream' | 'dungeon';
export type LegacySoundId = string;   // AudioManager's SoundId; kept loose so api.ts has no value import

export interface SpatialDef {
  /** 'auto': HRTF for group boss, or within 15 m while fewer than 8 HRTF voices play; else equalpower. */
  model?: 'hrtf' | 'equalpower' | 'auto';   // default 'auto'; at most 8 HRTF panners at once (AUDIO_SPEC §9), 'hrtf' and boss voices included
  ref?: number;      // refDistance m, default 4
  max?: number;      // maxDistance m, default 60 (enemy 45, boss 120); beyond it a one-shot is culled
  rolloff?: number;  // default 1, distanceModel 'inverse'
}
export interface MusicMeta {
  bpm: number; beatsPerBar: number; bars: number;
  /** Encoder lead-in to skip per format (s): AAC priming, measured by qa:audio. Loop = [lead, lead + bars·beatsPerBar·60/bpm]. */
  lead?: { ogg?: number; m4a?: number; webm?: number };
  /** Explicit loop end (s) when no tempo is known (musicBattle: 15.978). */
  loopEnd?: number;
}
export interface SoundDef {
  id: string;
  status: SoundStatus;
  bus: BusId;
  group?: SfxGroup;            // sfx only
  dir: SoundDir;               // public/assets/audio/<dir>/ ('legacy' = the flat folder, .webm + .m4a)
  variants: number;            // ≥ 1; files <id>_01..<id>_NN when > 1
  loop: boolean;
  priority: number;            // 0..100: boss 90, player 80, enemy 60, world 40, ui 30, ui-repeat 20
  maxInstances: number;        // default 4
  gainDb: number;              // default 0
  pitchJitter: number;         // ±fraction, default 0.03 (0.06 footsteps and impacts)
  gainJitterDb: number;        // ±dB, default 1.5
  minGapMs: number;            // drop a repeat of the same id within this window, default 0
  scope: Scope;
  /** Further scopes that also load this sound (a track shared by regions, a dungeon's cave track). */
  scopes?: readonly Scope[];
  /** Duck music by this many dB (negative) for ~250 ms when it starts: heavy impacts, slams. */
  ducksMusic?: number;
  spatial?: SpatialDef;        // absent = 2D
  music?: MusicMeta;           // bus music loops
  /** Played (through Howler) when this id has no file yet or failed to load. */
  fallback?: { legacy: LegacySoundId; rate?: number; gain?: number;
    /** A loop with no file yet loops this legacy file (decoded, on the def's bus) instead of staying silent. */
    loop?: boolean };
  /** Optional variant per surface (footsteps): suffix → variant indices (1-based, as the files `_01`…). */
  sets?: Record<string, readonly number[]>;
}

// ---------------------------------------------------------------- engine
export interface PlayOptions {
  rate?: number;               // multiplies the jittered rate
  gain?: number;               // linear multiplier on top of gainDb
  pos?: Vec3Like;              // world position (spatial defs); absent on a spatial def = 2D
  follow?: () => Vec3Like | null;  // re-read every frame for loops and long one-shots; null = stop
  at?: number;                 // start at this ctx time (scheduling, quantisation)
  offset?: number;             // seconds into the buffer; for a music loop, loop time (wrapped modulo the loop length)
  fadeIn?: number;             // s
  loop?: boolean;              // override def.loop
  variant?: number | string;   // fixed variant index (1-based), or a `sets` key
  priority?: number;           // override def.priority
  /** Per-play distances (m) over the def's `spatial` ref and max: an emitter's own reach (world/emitters.ts). */
  spatial?: { ref?: number; max?: number };
}
export interface VoiceHandle {
  readonly id: string;
  /** False once stopped, culled or ended. A handle can be queued (loading) yet alive. */
  readonly alive: boolean;
  readonly startedAt: number;  // ctx time (NaN while queued)
  /** Seconds into the loop (music), or into the one-shot. */
  position(): number;
  stop(fade?: number): void;   // default 0.01 s, never a click
  setGain(linear: number, ramp?: number): void;
  setRate(rate: number, ramp?: number): void;
  setPosition(p: Vec3Like): void;
  onEnded(fn: () => void): void;
}
export interface StreamHandle {
  readonly id: string;
  readonly alive: boolean;
  setGain(linear: number, ramp?: number): void;
  stop(fade?: number): void;
}
export interface EngineStats { voices: Record<BusId, number>; hrtf: number; decodedMusic: string[]; pending: number; dropped: number }

export interface SoundEngine {
  readonly mixer: Mixer;
  /** Music loops should be stream()ed, not played (a low-memory device, §3.5). Set once. */
  readonly streamMusic?: boolean;
  def(id: string): Readonly<SoundDef> | undefined;
  /**
   * Start a sound. Never throws. Returns a handle when accepted: playing, queued while its scope
   * loads (it plays if it decodes within 250 ms, else it is dropped), held while the context is
   * locked, or culled by distance. Returns null only for an unknown id with no fallback, or a
   * priority rejection when the bus is full. A missing file or load error plays def.fallback.
   */
  play(id: string, o?: PlayOptions): VoiceHandle | null;
  /** A streamed loop (beds). Two media elements crossfade over `xfade` s at the loop seam. */
  stream(id: string, o?: { gain?: number; fadeIn?: number; xfade?: number; pos?: Vec3Like }): StreamHandle | null;
  loadScope(scope: Scope): Promise<void>;
  /** Release after `grace` s (default 30): buffers no loaded scope needs any more are dropped. */
  releaseScope(scope: Scope, grace?: number): void;
  preload(ids: readonly string[]): Promise<void>;
  ready(id: string): boolean;
  /**
   * Optional (music director, AUDIO_SPEC §9): one loop of a decoded music id as it really plays, in
   * seconds (loop end − loop start, clamped to the decoded buffer). NaN when unknown (not decoded,
   * streamed, no loop points). The bar grid's loop length; the manifest's bars × bar length otherwise.
   */
  loopLength?(id: string): number;
  stopAll(filter?: { bus?: BusId; group?: SfxGroup }, fade?: number): void;
  now(): number;               // ctx.currentTime
  stats(): EngineStats;
}

// ---------------------------------------------------------------- runtime and plugins
export type AudioMode = 'world' | 'dungeon' | 'yard' | 'sandbox';
export interface AudioFrame {
  view: ReadonlySimView;
  me: EntityId | null;
  player: Readonly<Entity> | null;
  playerView: PlayerView | null;
  dt: number;
  app: AppState;
  mode: AudioMode;
  /** The camera's pose this frame (the listener). */
  camera: { pos: Vec3Like; fwd: Vec3Like; up: Vec3Like };
  /** Loaded cell data in the streamed world, for emitters; null elsewhere. */
  cells: ((cx: number, cz: number) => CellData | null) | null;
  /** The streamed region the player stands in (null outside the world). */
  region: RegionId | null;
  /** The ground's height at a point once its cell has loaded (terrain occlusion); absent or null elsewhere. */
  ground?: ((x: number, z: number) => number | null) | null;
}
/** The fields of SimWorld's GunTickEvent that sound needs (redeclared: audio never imports SimWorld). */
export interface GunAudioEvent {
  entity: EntityId; gunType: GunType; fired: boolean; hit: boolean; crit: boolean;
  reloadStarted: boolean; reloadCompleted: boolean; dryFire: boolean; muzzle: Vec3Like;
}
export type HitEvent = Extract<SimEvent, { type: 'hit' }>;
export type UiSound =
  | 'move' | 'tab' | 'adjust' | 'confirm' | 'back' | 'error'
  | 'pauseOpen' | 'pauseClose' | 'menuOpen' | 'menuClose' | 'toast';

export interface AudioRuntime {
  readonly engine: SoundEngine;
  readonly mixer: Mixer;
  /** The last frame (events arrive between frames and use it for positions and state). */
  readonly frame: AudioFrame | null;
  /** QA log (kind 'music' | 'audio') when QA_LOG_ENABLED; dev console once per key otherwise. */
  log(kind: 'music' | 'audio', what: string, data?: Record<string, unknown>): void;
  /** Read by plugins: the music plugin's public state (combat, boss, low health, stinger busy). */
  readonly music: MusicState;
}
export interface MusicState {
  readonly state: 'off' | 'menu' | 'explore' | 'combat' | 'boss_intro' | 'boss_p1' | 'boss_p2' | 'victory' | 'defeat';
  readonly bossFamily: BossFamily | null;
  readonly lowHealth: boolean;
  readonly stinger: string | null;
}
export interface AudioPlugin {
  /**
   * Once per rendered frame that ran a play frame (App.playFrame), just before `mix`. Its `app` is
   * the app state of that rendered frame.
   */
  frame?(f: AudioFrame): void;
  /**
   * Every rendered frame, in every app state (title, loading, playing, paused, and the hub feedback
   * window as 'paused'), after `frame`. Pause and title holds key off this (step 0 addition, §9).
   */
  mix?(app: AppState): void;
  /** Every SimEvent of a tick, after App.present drew it. Only EVENT_OWNER's plugin plays sound for it. */
  event?(e: SimEvent, f: AudioFrame): void;
  dungeon?(e: DungeonEvent, f: AudioFrame): void;
  /** Back to the title: stop loops, drop holds. */
  end?(): void;
  /** Optional: the audio settings, at start and on every change (music softens the tinnitus by `flash`). */
  settings?(s: Readonly<AudioSettings>): void;
}
export interface MusicPlugin extends AudioPlugin, MusicState { title(): void }
export interface CombatPlugin extends AudioPlugin {
  /** presentHit's one sound. True when accepted (the smoke test's QA 'sound' stamp). */
  hit(e: HitEvent, f: AudioFrame): boolean;
  gun(e: GunAudioEvent, f: AudioFrame): void;
  flyoverCry(pos: Vec3Like): void;
}
export interface WorldPlugin extends AudioPlugin { ui(kind: UiSound): void }
export type PluginFactory<T> = (rt: AudioRuntime) => T;
// src/audio/music/index.ts  exports  createMusic:  PluginFactory<MusicPlugin>
// src/audio/cues/index.ts   exports  createCombat: PluginFactory<CombatPlugin>
// src/audio/world/index.ts  exports  createWorld:  PluginFactory<WorldPlugin>

/** One owner per SimEvent type (§3.7). 'silent' = deliberately no sound. Exhaustive: a test parses events.ts. */
export type Owner = 'music' | 'combat' | 'world' | 'silent';
export const EVENT_OWNER: Record<SimEvent['type'], Owner> = {
  // music (WP2)
  bossIntro: 'music', bossPhase: 'music', bossDefeated: 'music', levelUp: 'music', questComplete: 'music',
  dreamStart: 'music', dreamEnd: 'music', respawn: 'music', edgeWarden: 'music', wave: 'music', waveClear: 'music',
  // combat (WP3)
  swing: 'combat', hit: 'combat', block: 'combat', parry: 'combat', dodgePerfect: 'combat', dodge: 'combat',
  outOfReach: 'combat', noStamina: 'combat', stagger: 'combat', telegraph: 'combat', fire: 'combat', death: 'combat',
  castStart: 'combat', cast: 'combat', noMana: 'combat', cooldown: 'combat', explode: 'combat', nova: 'combat',
  zap: 'combat', power: 'combat', status: 'combat', statusEnd: 'combat', cleanse: 'combat', frozen: 'combat',
  interrupt: 'combat', blink: 'combat', spellFx: 'combat', boltCharge: 'combat', plunge: 'combat',
  bossSummon: 'combat', bossImpact: 'combat', rockLand: 'combat', lock: 'combat', cue: 'combat',
  totemPlaced: 'combat', drink: 'combat', bark: 'combat', spawn: 'combat',
  // world (WP4)
  jump: 'world', land: 'world', mount: 'world', mountFlight: 'world', mountCall: 'world', interact: 'world',
  gateOpened: 'world', portalTravel: 'world', travel: 'world', phoneOpen: 'world', talk: 'world',
  dialogueEnd: 'world', npcBark: 'world', notice: 'world', shrineRest: 'world', questStarted: 'world',
  questStep: 'world', questProgress: 'world', pickup: 'world', itemGained: 'world', currency: 'world',
  bought: 'world', refused: 'world', equip: 'world', relicEquipped: 'world', totemEquipped: 'world',
  jetPart: 'world', spellLearned: 'world', spellEquipped: 'world', spellAttuned: 'world', skillSpent: 'world',
  skillPoints: 'world', skillsReset: 'world', perk: 'world', masteryRank: 'world',
  // deliberately silent
  emeraldTaken: 'silent', emeraldRay: 'silent',
  xp: 'silent', godMode: 'silent', trigger: 'silent',
} as const;

/** The owner of each DungeonEvent type (§3.7). */
export const DUNGEON_OWNER: Record<DungeonEvent['type'], Owner> = {
  encounterStarted: 'music', encounterCleared: 'music', dungeonCleared: 'music',
  checkpointActivated: 'world', doorStateChanged: 'world', switchActivated: 'world', geyserBoost: 'world', playerRespawn: 'world',
  hazardDamage: 'combat',
  returnToOverworld: 'silent',
} as const;

export type AudioSettings = Pick<Settings, 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambienceVolume' | 'uiVolume' | 'voiceVolume' | 'muted' | 'flash'>;
