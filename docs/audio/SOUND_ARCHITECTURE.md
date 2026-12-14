# Sound architecture (audio overhaul, step B)

Status: design, 2026-12-14. Owner: the audio lead. Spec: `~/games/audio-overhaul/AUDIO_SPEC.md`
(§3 buses, §4 engine, §5 music, §7 manifest, §8 tests). Audits: [`SOUND_QA.md`](SOUND_QA.md) and
[`audit/`](audit/) (`code-and-files.md` = **AC**, `gameplay-events.md` = **AE**,
`regions-and-bosses.md` = **AW**). This document is the contract for four parallel work packages
(§9). Where it fixes a name or a signature, implement that name and signature.

## 1. Current state (short)

- **Engine:** Howler 2.2.4. `AudioManager.play(id, rate, volume): boolean` plays 33 one-shots
  (`SOUNDS`, lazily loaded `.webm` Opus + `.m4a`). There are no buses, no limiter, no voice caps and
  no spatial audio. Every sound plays centred at full level (AC §1.1, §5).
- **Files:** the 33 files are mono placeholders from sproto-duel (`IMPORTED.json`). 10 of them fail
  true peak, and `boltHit` and `clash` reach +2 dBTP (AC §4).
- **Music:** `MusicDirector` plays one loop, `musicBattle`, during `BossDef` fights only. Each later
  phase raises its rate by 4%. The file is a placeholder at −23.7 LUFS with a 0.28 s silent tail
  (AC §1.2, AW §0).
- **Ambience:** `Ambience.ts` synthesises 7 Sproutvale beds plus "life" chirps through a
  `StereoPannerNode`. Footsteps are synth ticks, one per 1.9 m of travel. The Rootdeep and Pacha
  fall through to Sproutvale beds (AC §1.3, AW §1c).
- **Wiring:** `App.present*` and `eventSounds.ts` both play sounds for the same events, which gives
  about 12 double-plays (AE §1.9). A few stand-in files carry ≥ 50 meanings between them (AC §2.5).
  About 30 event types are silent (AC §2).
- **Settings:** `sow.settings` holds master/music/sfx/ambience. There is no UI or voice slider and
  no mute.
- **Unlock:** only Howler's touch/click/keydown unlock exists. A player using only a gamepad may
  never hear audio (AC §1.8).
- **Budgets:** `check-budgets` counts every `.webm` directly in `dist/assets/audio` as critical,
  459,144 B today. Subfolders are not counted. Headroom is 149 KiB (pepe: 5995/6144 KiB).
  `check-assets` fails any public file that is not in `IMPORTED.json` (AC §6).
- **Already generated** (`public/assets/audio/music/`, untracked, ~70 s seamless loops at −16 LUFS,
  0.80–1.13 MB `.ogg` and 1.11–1.25 MB `.m4a` each, 17.2 MB in all): `mus_title`,
  `mus_explore_sproutvale`, `mus_town_bellmere`, `mus_explore_maple`, `mus_explore_willowrun`,
  `mus_explore_frostspine`, `mus_dungeon_rootdeep`, `mus_combat`.

## 2. Problems this design fixes

1. Nothing limits the mix. Stacks of hot placeholders clip, and nothing ducks.
2. Every event can have several owners, so sounds double up. Many events have no sound at all.
3. Nothing is positional. A swing 80 m away is as loud as your own.
4. Music exists only for bosses. Title, regions, towns, caves, dreams and ordinary fights are silent.
   No sound responds to boss intros, phases, the final blow or low health.
5. Beds are wrong outside Sproutvale (birds in the cave) and are not files. There are no world
   emitters.
6. Footsteps follow distance, not the animation, and use zone surfaces only. They tick while riding
   (bug, AE §2).
7. A gamepad-only session may stay silent.
8. There is no manifest. No test ties files, triggers and code together, and no QA gate covers
   loudness.
9. New audio files would fail `check:assets`.

## 3. Target architecture

### 3.1 Signal graph (one `AudioContext`: `Howler.ctx`)

```
            ┌─ music    [userGain]→[duckGain]→[lowpass]──────────┐
            ├─ ambience [userGain]→[duckGain]────────────────────┤
 voices ──▶ ├─ sfx      [userGain]→[duckGain]◀─ player|enemy|boss|world [groupGain]
            │                       ▲ Howler.masterGain (legacy Howls, gunSfx synth)
            ├─ ui       [userGain]──────────────────────────────┤   (never ducked)
            └─ voice    [userGain]→[duckGain]────────────────────┤
                                                                ▼
                     master [userGain]→[visGain]→ DynamicsCompressor(−6 dB, 8:1, 3 ms, 250 ms) → destination
```

- A spatial voice is `AudioBufferSourceNode → GainNode (voice gain) → PannerNode → group or bus input`.
  A 2D voice skips the panner.
- `Howler.masterGain` is disconnected from `destination` and connected to the sfx bus input. Legacy
  Howls and `gunSfx` therefore pass through sfx, master and the limiter. `Howler.volume` stays 1:
  the master slider now lives on the mixer.
- `Howler.autoSuspend = false`: the mixer handles suspension itself (§3.17).
- The synth graph in `Ambience.ts` outputs into the ambience bus.

### 3.2 Modules

"Chunk" says where a module loads. **boot** is the App chunk, which is on the critical path.
**SR** is the new deferred chunk `SoundRuntime-*`, loaded by `import()` at `App.start` idle while
the title shows. "WP" is the work package that owns the module after step 0 (§9).

| File | Chunk | WP | Responsibility |
|---|---|---|---|
| `src/audio/api.ts` | types | 1 | The contract (§3.3). Type-only apart from `BUSES`, `SFX_GROUPS` and `EVENT_OWNER`. |
| `src/audio/AudioManager.ts` | boot | 1 | The facade App and Polish hold. Legacy Howler `play()`, lazy load of SR, settings, unlock, forwarding to SR. Never throws. |
| `src/audio/unlock.ts` | boot | 1 | Resumes the context on a gesture, a pad button or Play (§3.16). |
| `src/audio/SoundRuntime.ts` | SR entry | 1 | `createRuntime()`: builds Mixer and SoundEngine, then the three plugins (music, combat, world), and dispatches frames and events. |
| `src/audio/engine/Mixer.ts` | SR | 1 | Buses, groups, limiter, ducking, low-pass stack, listener, visibility. |
| `src/audio/engine/SoundEngine.ts` | SR | 1 | Manifest lookup, play, voice limits, variants, jitter, spatial, fallback, scopes. |
| `src/audio/engine/loader.ts` | SR | 1 | Format pick, fetch queue (2 parallel, low priority), decode cache, music residency cap. |
| `src/audio/engine/stream.ts` | SR | 1 | Streamed loops (`HTMLAudioElement` → `MediaElementSourceNode`) with A/B crossfade looping, for beds. |
| `src/audio/generated/soundTable.ts` | SR | 1 (generated) | Runtime manifest table, written by `npm run gen:sounds`. Never edited by hand. |
| `tools/gen-sound-table.mjs` | tool | 1 | Turns `art/audio/manifest/*.json` into `soundTable.ts`. `--check` fails if the table is stale. |
| `src/audio/music/*` | SR | 2 | MusicDirector v2, transitions, BossTension, LowHealth, stingers, track maps. |
| `src/audio/cues/*` | SR | 3 | Combat, player, enemy, boss, spell and gun cues from SimEvents and gun events. |
| `src/audio/world/*` | SR | 4 | Region and zone beds, synth life layer, emitters, footsteps and locomotion, UI sounds, RPG/interaction sounds. |
| `src/audio/Ambience.ts`, `src/audio/zones.ts` | SR | 4 | Ambience becomes the synth "life" layer. `zones.ts` keeps its path and its `zoneAt` export, because `App.ts:6` imports it. |
| `src/audio/gunSfx.ts`, `src/audio/expansionSounds.ts` | SR / placeholder chunk | 3 | Gun synth into the sfx groups. Spell aliases become manifest ids. |
| `src/audio/eventSounds.ts`, `src/audio/MusicDirector.ts` | — | 3 / 2 | Deleted once their plugin replaces them. |

Everything after `AudioManager` loads in SR. Gameplay never waits on SR. Before SR has loaded,
`AudioManager` plays legacy UI sounds and a legacy sound for each hit (§3.5, `hit()`), and drops
everything else.

### 3.3 The contract: `src/audio/api.ts`

```ts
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
  duck(target: DuckTarget, db: number, hold: number, attack?: number, release?: number): void; // defaults 0.03 / 0.3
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
export type SoundStatus = 'existing' | 'new' | 'synth' | 'planned';
export type SoundDir = 'music' | 'ambience' | 'sfx' | 'ui' | 'stinger' | 'voice' | 'legacy';
export type BossFamily = 'beast' | 'sky' | 'tyrant' | 'arcane' | 'unsung';
export type Scope = 'boot' | 'play' | `region:${RegionId}` | `boss:${BossFamily}` | 'dream' | 'dungeon';
export type LegacySoundId = string;   // AudioManager's SoundId; kept loose so api.ts has no value import

export interface SpatialDef {
  /** 'auto': HRTF for group boss, or within 15 m while fewer than 8 HRTF voices play; else equalpower. */
  model?: 'hrtf' | 'equalpower' | 'auto';   // default 'auto'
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
  /** Duck music by this many dB (negative) for ~250 ms when it starts: heavy impacts, slams. */
  ducksMusic?: number;
  spatial?: SpatialDef;        // absent = 2D
  music?: MusicMeta;           // bus music loops
  /** Played (through Howler) when this id has no file yet or failed to load. */
  fallback?: { legacy: LegacySoundId; rate?: number; gain?: number };
  /** Optional variant per surface (footsteps): suffix → variant indices. */
  sets?: Record<string, readonly number[]>;
}

// ---------------------------------------------------------------- engine
export interface PlayOptions {
  rate?: number;               // multiplies the jittered rate
  gain?: number;               // linear multiplier on top of gainDb
  pos?: Vec3Like;              // world position (spatial defs); absent on a spatial def = 2D
  follow?: () => Vec3Like | null;  // re-read every frame for loops and long one-shots; null = stop
  at?: number;                 // start at this ctx time (scheduling, quantisation)
  offset?: number;             // seconds into the buffer
  fadeIn?: number;             // s
  loop?: boolean;              // override def.loop
  variant?: number | string;   // fixed variant index, or a `sets` key
  priority?: number;           // override def.priority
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
  frame?(f: AudioFrame): void;
  /** Every SimEvent of a tick, after App.present drew it. Only EVENT_OWNER's plugin plays sound for it. */
  event?(e: SimEvent, f: AudioFrame): void;
  dungeon?(e: DungeonEvent, f: AudioFrame): void;
  /** Back to the title: stop loops, drop holds. */
  end?(): void;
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
export const EVENT_OWNER: Record<SimEvent['type'], Owner> = { /* §3.7 table, verbatim */ } as const;

export type AudioSettings = Pick<Settings, 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambienceVolume' | 'uiVolume' | 'voiceVolume'>;
```

`AudioManager` (boot facade, WP1). The signatures App and Polish call:

```ts
export class AudioManager {
  play(id: SoundId, rate?: number, volume?: number, pos?: Vec3Like): boolean;    // legacy Howler; unchanged contract
  cue(id: string, o?: PlayOptions): boolean;                // manifest id; false only when unknown or rejected
  hit(view: ReadonlySimView, e: HitEvent, me: EntityId | null): boolean;   // SR: combat.hit; before SR: legacy clash/hurt/pillarHit/boltHit
  gun(view: ReadonlySimView, e: GunAudioEvent, me: EntityId | null): void; // SR: combat.gun; before SR: today's gunSfx calls
  event(view: ReadonlySimView, e: SimEvent, me: EntityId | null): void;
  dungeon(view: ReadonlySimView, e: DungeonEvent): void;
  frame(f: Omit<AudioFrame, 'app'>): void;                  // Polish.frame
  mix(app: AppState): void;                                  // Polish.mix (every rendered frame)
  ui(kind: UiSound): void;                                   // before SR: uiHover / uiClick / uiClick(0.8)
  applySettings(s: Settings): void;
  title(): void;                                             // the title is showing (start mus_title when unlocked)
  end(): void;                                               // quit to title
  unlock(): void;                                            // Play / Continue / any gesture
  load(): Promise<void>;                                     // import('./SoundRuntime') once; retries once on failure
  readonly runtime: AudioRuntime | null;
  readonly locked: boolean;
}
```

### 3.4 Mixer (WP1)

- **Gains:** a slider at 0..1 sets `gain = v²`, the perceptual curve. Bus trims: music −4 dB (the new
  tracks sit at −16 LUFS against effects that peak), ambience −2 dB, sfx 0, ui −3 dB, voice 0. The
  trims are constants in `Mixer.ts` and get tuned by ear.
- **Ducking:** each bus and group has a `duckGain` separate from `userGain`. Every request is in dB,
  and the deepest active request wins. Automation is `cancelScheduledValues(t)`, then
  `setValueAtTime(current, t)`, then `setTargetAtTime(goal, t, τ)` with τ = attack/3 or release/3.
  Firefox lacks `cancelAndHoldAtTime`, so it is not used.
- **Spec ducks:**
  - The engine applies the impact duck itself for any def with `ducksMusic`: `duck('music', ducksMusic ?? −4, 0.25, 0.03, 0.3)`.
    A duck already active is extended, not stacked.
  - The voice duck is automatic: while any voice on bus `voice` plays, `hold('voice', 'music', −6)`.
  - Stingers: `hold('stinger', 'music', −9, 0.08, 0.8)` while one plays. WP2 owns this.
- **Low-pass stack:** one `BiquadFilterNode` (lowpass, Q 0.7) sits on the music bus at 22 kHz. The
  lowest requested cutoff wins: `lowpass('lowHealth', 1200)`, `lowpass('dream', 2200)`, …
- **Limiter:** a `DynamicsCompressorNode` with threshold −6, knee 0, ratio 8, attack 0.003 and
  release 0.25, last before `destination`.
- **Listener:** called once per frame from `SoundRuntime` with the camera pose. Player-group sounds
  are 2D, so the camera's offset never attenuates the player's own sounds.

### 3.5 SoundEngine (WP1)

- **Format:**
  - New files (`dir` ≠ legacy): `.ogg` if `canPlayType('audio/ogg; codecs=opus')` is non-empty, else `.m4a`.
  - Legacy files: `.webm` if `canPlayType('audio/webm; codecs=opus')`, else `.m4a`.
  - If decoding fails, the engine retries once with the other format, then uses the fallback.
- **Paths:** `BASE_URL + 'assets/audio/' + (dir === 'legacy' ? '' : dir + '/') + id + (variants > 1 ? '_' + pad2(i) : '') + ext`.
- **Loading:**
  - Fetch queue: 2 parallel requests, `fetch(url, { priority: 'low' })`. Fetches start only after
    `App.startLateLoads`, apart from the boot scope, which the title idle fetches.
  - Bytes may download before the context exists. Decoding (`decodeAudioData`) waits for the
    context, which is created on unlock (§3.16) or by the first Howl, whichever comes first.
  - Cache: `Map<url, Promise<AudioBuffer>>`. The fetched bytes are dropped after decoding.
- **Scopes:**

  | Scope | Contains | Loaded | Released |
  |---|---|---|---|
  | `boot` | `ui_*`, `stg_level_up`, `sfx_heartbeat`, `mus_title` | at title idle | never |
  | `play` | core player and common enemy sfx, `mus_combat` | on Play | on quit |
  | `region:<id>` | the region's explore track, beds, emitters, region creatures, footsteps for its surfaces | when the player enters, and for the region ahead when within 96 m of its edge | 30 s after leaving, plus 60 s hysteresis |
  | `boss:<family>` | the theme pair, intro sting, death, specials | when a boss of that family with state idle is within 80 m, or at `bossIntro` | 60 s after its fight ends |
  | `dream` | dream assets | on `dreamStart` | on `dreamEnd` + 30 s |
  | `dungeon` | dungeon assets | on entering a dungeon | on leaving |

  Scopes are refcounted: a buffer is dropped only when no loaded scope lists it.
- **Music residency:** decoded music is 26.9 MB per 70 s stereo track at 48 kHz.
  - At most 3 music buffers stay decoded (LRU). Playing tracks and the active boss pair are pinned.
  - In a boss fight the explore and combat tracks are evicted, then re-decoded during the victory
    stinger (decoding takes 0.1–0.3 s).
  - Typical residency is 54 MB, worst case 81 MB.
  - If `navigator.deviceMemory ≤ 4`, music streams through `stream()` instead (no quantisation:
    1.5 s crossfades). The mode is set once at runtime creation.
- **Beds:** always `stream()`d (A/B media-element crossfade at the seam, default `xfade` 2 s). They
  cost no decode memory.
- **Voice limits:**
  - Per-id `maxInstances`: when full, steal that id's oldest voice.
  - Bus caps: music 6, ambience 14, sfx 40, ui 6, voice 2. Group caps: player 12, enemy 14, boss 8,
    world 10.
  - When a cap is full, steal the oldest voice whose priority is ≤ the new one's; if there is none,
    reject (null).
  - A stolen voice fades out in 10 ms, then stops.
  - `minGapMs` drops a repeat of the same id within that window, and the drop counts as accepted.
    Gun shots and hits use 20–30 ms, `ui_move` 35 ms. This replaces `gunSfx.throttle`.
- **Variation:**
  - Variants round-robin through a shuffle bag with no immediate repeat (pick among n−1).
  - Rate: `o.rate × (1 + U(−j, j))` with `j = def.pitchJitter`.
  - Gain: `10^((gainDb + U(−g, g))/20) × o.gain`. `Math.random` is fine here; this is not sim code.
- **Spatial:**
  - `PannerNode`: `distanceModel 'inverse'`, `refDistance` = ref, `maxDistance` = max,
    `rolloffFactor` = rolloff, `coneOuterGain` 1. `panningModel` follows the def's `model`.
  - A one-shot whose position is beyond `max × 1.1` at start is culled. It is accepted and returns a
    dead handle.
  - Loops and one-shots with `follow` are moved in `engine.update()` each frame:
    `positionX.setTargetAtTime(v, now, 0.02)`.
  - No Doppler.
- **Locked or suspended context:** one-shots requested while locked are dropped (accepted). Loops
  are created and start when the context runs.
- **Fallback:** status `planned`, a missing file, or a load error plays `fallback.legacy` through
  `AudioManager.play(legacy, rate, gain, pos)`. Howler's panner uses the same `ctx.listener`, so a
  legacy fallback is still positional. With no fallback the sound is a silent no-op, logged once in
  dev.
- **Sync contract:** `AudioManager.play`, `cue` and `hit` return synchronously. `hit()` must return
  true on the frame of every hit (`tests/e2e/smoke.mjs:363-365`). Player and boss hits have priority
  ≥ 80 and are never rejected.
- **Never throws:** every facade and plugin entry is wrapped in try/catch. An error disables only
  that call.

### 3.6 Manifest

**Location and shape.**

- **Source of truth:** the JSON fragments `art/audio/manifest/{core,music,combat,world}.json`. Each
  fragment is an array of entries in the spec §7 shape plus the runtime fields of §3.3: `dir`,
  `spatial`, `music`, `fallback`, `minGapMs`, `ducksMusic`, `sets`.
  - One fragment per WP, so parallel work never edits the same file.
  - The fragments live outside `public/` (not shipped) and outside `src/` (not bundled), next to the
    art pipeline.
  - `source` carries the generation record: `generator`, `model`, `prompt`, `settings`, `flow_id`,
    and `generation_id` or `generation_ids[]` (one per variant), plus `credits`. It never holds a
    signed URL.
- **Runtime table:** `npm run gen:sounds` (`tools/gen-sound-table.mjs`) writes
  `src/audio/generated/soundTable.ts`:
  - `export const SOUND_DEFS: readonly SoundDef[]`, with runtime fields only and defaults omitted
    (the engine fills them in).
  - About 400 entries × ~110 B gives ~45 KB raw, about 8 KiB gzip, inside the SR chunk. Prompts are
    never bundled.
  - The checks run `gen:sounds -- --check`, as they do for `gen:moves`.
- **Example entry:**

```json
{ "id": "sfx_boss_beast_slam", "status": "new", "bus": "sfx", "group": "boss", "dir": "sfx",
  "variants": 2, "loop": false, "priority": 90, "maxInstances": 2, "pitchJitter": 0.06,
  "scope": "boss:beast", "ducksMusic": -4, "spatial": { "ref": 8, "max": 120 },
  "fallback": { "legacy": "bossSlam" }, "triggers": ["sim.swing.boss.slam"],
  "source": { "generator": "elevenlabs", "model": "eleven_text_to_sound_v3", "prompt": "…",
              "settings": { "duration_seconds": 1.4, "prompt_influence": 0.5 },
              "flow_id": "…", "generation_ids": ["…", "…"], "credits": 16 } }
```

**Ids:**

- Spec naming `<category>_<event>[_<variant>]`, matching `/^(mus|amb|sfx|ui|stg|vo)_[a-z0-9_]+$/`.
- Legacy entries (status `existing`, dir `legacy`) keep their camelCase ids (`clash`,
  `musicBattle`). They exist only as fallback targets and for `AudioManager.play`.
- The expansion registry ids are reused as they are: `sfx_spell_*`, `sfx_animal_*`, `amb_pacha`,
  `amb_crowd_*`, `mus_dream`, `mus_pacha`, `mus_pacha_combat`, `mus_unsung`, `mus_old_song`,
  `sfx_sleep`, `sfx_wake`, `sfx_thunder`, `sfx_rain`, `sfx_bell_true`, `sfx_dreamgate`,
  `sfx_singing_ice`, `sfx_song_fragment_*`, `sfx_fiddle_busk`. Their `expansionAssets.ts`
  placeholders become `fallback`s.

**Triggers:** `sim.<type>[.<qualifier>…]`, `gun.<field>.<gunType>`, `dungeon.<type>`,
`ui.<UiSound>`, `anim.<what>`, `music.<state>`, `emitter.<propKey>`, `bed.<zone>`. For example
`sim.hit.staff.light`, `sim.swing.enemy.grunt`, `anim.footstep.grass`. The coverage test (§7) uses
them to prove one owner per moment.

**`check-assets.mjs` rule (WP1).** Add a predicate next to `ownedKeepsakeIcon`:

```js
// Owned audio (docs/audio/SOUND_ARCHITECTURE.md §3.6): generated by ElevenLabs, recorded in the
// sound manifest. Not sibling imports, so not in IMPORTED.json.
const soundManifest = fs.readdirSync('art/audio/manifest').filter((f) => f.endsWith('.json'))
  .flatMap((f) => JSON.parse(fs.readFileSync(path.join('art/audio/manifest', f), 'utf8')));
const OWNED_AUDIO = new Map();   // rel path → entry
for (const s of soundManifest) {
  if (s.status !== 'new') continue;
  const ids = s.variants > 1 ? Array.from({ length: s.variants }, (_, i) => `${s.id}_${String(i + 1).padStart(2, '0')}`) : [s.id];
  for (const id of ids) for (const ext of ['ogg', 'm4a']) OWNED_AUDIO.set(`audio/${s.dir}/${id}.${ext}`, s);
}
const ownedAudio = (rel) => {
  const s = OWNED_AUDIO.get(rel);
  return !!s && s.source?.generator === 'elevenlabs' && (s.source.generation_id || s.source.generation_ids?.length === s.variants);
};
// …and in the loop: `&& !ownedAudio(rel)` in the tracking condition, plus:
for (const rel of OWNED_AUDIO.keys()) if (!fs.existsSync(path.join(ROOT, rel))) fail(`${rel}: listed in the sound manifest but missing`);
for (const rel of walk(ROOT)) if (/^audio\/[^/]+\//.test(rel) && !ownedAudio(rel)) fail(`${rel}: audio in a subfolder must be a manifest entry (status new, source.generator elevenlabs)`);
```

The rule in words:

- Every file under `public/assets/audio/<subdir>/` must be `<id>[_NN].ogg|.m4a`, belong to a
  manifest entry with `status: "new"` and a matching `dir`, and carry
  `source.generator === "elevenlabs"` with a generation id for each variant.
- Every `new` entry must have both formats for every variant.
- Flat `public/assets/audio/*` stays tracked by `IMPORTED.json`.

### 3.7 Event ownership: one owner per moment

`EVENT_OWNER` (in `api.ts`) assigns each SimEvent type to the one plugin that may play a sound for
it. Other plugins may observe the event; BossTension, for example, reads `telegraph`.

- `App.present*`, `presentBoss` and `powerFeedback` keep their visuals and lose every `audio.play`.
  The one exception is `presentHit`, which calls `this.audio.hit(...)`.
- `eventSounds.ts` is deleted.

| Owner | SimEvent types |
|---|---|
| **music** (WP2) | `bossIntro`, `bossPhase`, `bossDefeated` (final-blow sequence, death SFX, victory stinger), `levelUp` (`stg_level_up`), `questComplete` (`stg_quest_complete`), `dreamStart`, `dreamEnd` (dream stings), `respawn` (music back), `edgeWarden` (warning sting, burn riser and the Warden's own appear/strike/burn SFX `sfx_edge_warden_*`; the `roar` cue on appear stays with combat), `wave`, `waveClear` (yard stingers) |
| **combat** (WP3) | `swing`, `hit`, `block`, `parry`, `dodgePerfect`, `dodge`, `outOfReach`, `noStamina`, `stagger`, `telegraph`, `fire`, `death`, `castStart`, `cast`, `noMana`, `cooldown`, `explode`, `nova`, `zap`, `power`, `status`, `statusEnd`, `cleanse`, `frozen`, `interrupt`, `blink`, `spellFx`, `boltCharge`, `plunge`, `bossSummon`, `bossImpact`, `rockLand`, `lock`, `cue` (all kinds), `totemPlaced`, `drink`, `bark`, `spawn` |
| **world** (WP4) | `jump`, `land`, `mount`, `mountFlight`, `mountCall`, `interact`, `gateOpened`, `portalTravel`, `travel`, `phoneOpen`, `talk`, `dialogueEnd`, `npcBark`, `notice`, `shrineRest`, `questStarted`, `questStep`, `questProgress`, `pickup`, `itemGained`, `currency`, `bought`, `refused`, `equip`, `relicEquipped`, `totemEquipped`, `jetPart`, `spellLearned`, `spellEquipped`, `spellAttuned`, `skillSpent`, `skillPoints`, `skillsReset`, `perk`, `masteryRank` |
| **silent** | `xp`, `godMode`, `trigger` |

Dungeon events: `encounterStarted`, `encounterCleared` and `dungeonCleared` go to music.
`checkpointActivated`, `doorStateChanged`, `switchActivated`, `geyserBoost` and `playerRespawn` go
to world. `hazardDamage` goes to combat. `returnToOverworld` is silent.

The double-plays of AE §1.9 resolve as follows:

- `levelUp`: one stinger.
- `drink`: one combat cue, `sfx_player_drink` (cork, gulp, shimmer).
- Enemy `death`: one `sfx_enemy_death_<family>`.
- `stagger`: one cue.
- `bossIntro`, `bossPhase`, `bossDefeated`: BossTension only.
- Gun `hit`: the SimEvent hit plays `sfx_hit_bullet_<flesh|armor>`. The gunEvent `hit` plays nothing,
  except a crit tick on the ui bus.
- `pickup` with an item, plus `itemGained`: `itemGained` alone.

### 3.8 MusicDirector v2 (WP2)

**Inputs.** The director takes one `frame()` per frame and the events it owns.

- **Region:** `f.region`, or `regionAt(pos)`. The dream layer comes from `f.view.dreaming`.
- **Mode:** `f.mode`.
- **App state:** `f.app`.
- **Bosses:** any entity with `boss.state` of `intro` or `fight`. Its family comes from
  `BOSS_FAMILY[brain.def]`.
- **Elite bosses:** no `BossDef`. They come from `ELITE_BOSS[brain.def]`, with
  `brain.target === me`, `brain.state === 'engage'` and the elite within 40 m.
- **In combat:** `view.now − player.combat.targetedAt < GEAR_LOCK_TICKS` (300 ticks = 5 s;
  `content/progression`). This is the same rule as the Gear tab's `inCombat`, computed locally
  because audio does not import sim systems.
- **Health:** `player.vitals.hp / hpMax`.

**Track maps** (`music/tracks.ts`):

| Key | Track | Fallback |
|---|---|---|
| menu | `mus_title` | — |
| sproutvale | `mus_explore_sproutvale` | — |
| town (Bellmere) | `mus_town_bellmere` | — |
| zen (Maple) | `mus_explore_maple` | — |
| river, waterfalls | `mus_explore_willowrun` | — |
| mountains | `mus_explore_frostspine` | — |
| rootdeep, dungeons | `mus_dungeon_rootdeep` | — |
| pacha | `mus_pacha` (planned) | `mus_explore_maple` |
| dream | `mus_dream` (planned) | the region track, with `lowpass('dream', 2200)` and rate 0.94 |
| combat | `mus_combat` (140 BPM, 40 bars) | — |
| pacha combat | `mus_pacha_combat` (planned) | `mus_combat` |
| boss | `mus_boss_<family>` and `_p2` | `musicBattle`, with `loopEnd` 15.978 and rate +4% for p2 |

**Quantisation** (sample-accurate on decoded loops):

```
barLen = beatsPerBar·60/bpm;  beatLen = 60/bpm;  loopLen = bars·barLen
pos    = ((now − startedAt)·rate) mod loopLen
next(q) = now + (q − (pos mod q))/rate;  if next − now < 0.05 → += q/rate      (q = barLen | beatLen)
```

- A transition marked `bar` that would wait more than 3 s falls back to `beat`.
- A track without metadata uses `now` with 1.5 s crossfades.
- Incoming tracks start at offset 0 (bar 1) at the scheduled time. Explore tracks resume from their
  kept position (below).

**Transition table.** A transition marked "bar" or "beat" waits for the next bar or beat of the
track playing when the trigger fires. In the "Fades" column, "eq-power" means an equal-power
crossfade, and "−18 dB / 0.3 s" means the playing track dips 18 dB over 0.3 s.

| # | From → to | Trigger | Quantise | Fades | Notes |
|---|---|---|---|---|---|
| 1 | off → menu | `title()` and unlocked | now | in 2.0 s | The `amb_valley_village` bed plays under it at −10 dB (WP4). |
| 2 | menu → explore(r) | app `playing` after Play or Continue | bar of title | out 1.5, in 1.5 | Track from the region, mode or dream. |
| 3 | explore(r1) → explore(r2) | track key stable ≥ 3 s | bar | eq-power 4 s | No-op when the track id is the same (river ↔ waterfalls). |
| 4 | explore → combat | inCombat and no boss | beat | explore → gain 0 over 0.75 s (keeps running); combat in 0.5 s from bar 1 | The explore position is kept. |
| 5 | combat → explore | not inCombat for 3 s more (8 s after the last targeting) | bar of combat | out 3, explore back to 1 over 2.5 | The explore track resumes where it was. |
| 6 | explore, combat → boss_intro | `bossIntro`, or an elite boss engages | now | −18 dB / 0.3 s; `stg_boss_intro_<f>` at once | Load `boss:<f>` if it is not ready. |
| 7 | boss_intro → boss_p1 | the boss's state turns `fight` (end of `introTicks`, 80–200 ticks) | now + 0.05 | old out 0.3; theme starts at bar 1 with `sfx_boss_intro_impact` on the same `at` | An unfinished sting rings on; it is composed to end on an impact. |
| 8 | boss_p1 → boss_p1 | `bossPhase`, phase < final | riser must end on a bar | no track change; `sfx_boss_riser` scheduled to end at the bar, then `sfx_boss_phase_hit`; music +1.5 dB from there | Phase 2 also releases rocks (rockLand ducks, §3.9). |
| 9 | boss_p1 → boss_p2 | `bossPhase`, phase = final (3; elites at hp < 0.33) | as #8 | at the bar: hit, `_p2` from bar 1, base out 0.25 s | No `_p2` file: base rate ×1.04 (legacy). |
| 10 | boss_* → victory | `bossDefeated` (or elite death) | now | final blow: `duck('all-but-player', −30, 0.22, 0.01, 0.3)`, 150–300 ms (220 default); then `sfx_boss_death_<f>` and `stg_victory_boss`; boss theme out 0.8 s | The killing hit's own sound is exempt (player group). |
| 11 | victory → explore or combat | stinger end + 1 s | now | in 3 s | Explore re-decodes during the stinger. |
| 12 | any in play → defeat | `death` of me (observed: owner combat plays the body fall) | now | music out 0.4 s, `stg_defeat` | Low health and heartbeat cleared. |
| 13 | defeat → explore | `respawn` of me | now + 1 s | in 2.5 s | `boss:*` stays loaded 60 s. |
| 14 | boss_* → explore | no boss in intro or fight for 1 s, with no `bossDefeated` (fled, reset) | bar | out 2.5, in 2.5 | |
| 15 | any → menu | `end()` (quit to title) | now | out 1.0, then row 1 | |
| 16 | explore → explore(dream) | `dreamStart` / `dreamEnd` | now | `stg_dream_enter`, eq-power 2 s / `stg_dream_wake`, 2 s | Lucidity below 30 adds `lowpass('dream', 1500)`. |
| 17 | dungeon | `encounterStarted` → as #4; `{boss}` → as #6 with family `tyrant`; `encounterCleared` → as #5; `dungeonCleared` → `stg_quest_complete` | | | |

**Modifiers.** These are not states; they compose with any state.

- **paused:** `hold('pause', 'music', −6)` (today's ×0.5), `hold('pause', 'ambience', −9)` (×0.35)
  and `hold('pause', 'sfx', −12)`.
- **title:** ambience at −10 dB under `mus_title`.
- **boss fight:** `hold('boss', 'ambience', −7)` (today's ×0.45).
- **low_health:** §3.10.
- **stinger:** `hold('stinger', 'music', −9, 0.08, 0.8)`.
- **voice:** automatic, §3.4.

**Stingers** (`music/stingers.ts`, music bus, 2D).

- Priority, highest first: `stg_boss_intro_<f>` > `stg_victory_boss` > `stg_defeat` >
  `stg_quest_complete` > `stg_level_up` > `stg_discovery` (> `stg_dream_*`).
- Only one plays at a time. A lower-priority stinger is dropped. An equal-priority one queues (at
  most one).
- Two stingers within 1.5 s collapse into the higher one (`levelUp` and `questComplete` on one tick).
- `stg_discovery` plays on the first arrival in a region per session, never the starting region, and
  on `portalTravel` into Pacha. Persisting this needs save data, so it is out of scope.

The director logs every transition: `rt.log('music', '<from>→<to>', { track, at, reason })`. That
log is the "director state log" of spec §8.

### 3.9 BossTension (WP2, `music/bossTension.ts`)

`BOSS_AUDIO: Record<string /* enemy def id */, BossAudioPlan>` covers every `BossDef` boss and the
elite bosses (AW §2). The SFX it names (`sfx_boss_*`) are WP2's entries in `music.json`, because they
are part of the music timing. Each boss's own vocals and attack sounds belong to WP3
(`sfx_boss_<family>_<move>`).

```ts
interface BossAudioPlan {
  family: BossFamily;
  /** Elites without a BossDef: phase thresholds by HP fraction, final = last. */
  hpPhases?: readonly number[];
  introDipDb?: number;                 // default −18 (elites −12)
  specials?: readonly TensionSpecial[];
}
type TensionSpecial =
  | { on: 'telegraph'; move: string; do: 'lowpass'; hz: number }            // released at the move's swing/hit
  | { on: 'telegraph'; move: string; do: 'riser'; endsWithWindup: true }      // sfx_boss_riser timed to end at windup end
  | { on: 'telegraph'; move: string; do: 'duck'; db: number }                 // held for the wind-up
  | { on: 'bossImpact' | 'rockLand'; do: 'duck'; db: number; minGap: number }
  | { on: 'under'; do: 'lowpass'; hz: number }                               // while boss.under
  | { on: 'hitMe'; move: string; do: 'tinnitus' };                           // all-but-ui −14 dB, music lowpass 700 Hz, 1.6 s, sfx_tinnitus
```

| Boss (def id) | Family | Intro | Phase 2 | Final phase (3) | Specials | Death |
|---|---|---|---|---|---|---|
| `scrapjaw` | beast | −18, `stg_boss_intro_beast`, impact | riser + hit; rocks start | `mus_boss_beast_p2` | `slam` (40-tick unblockable wind-up): lowpass 1.8 kHz for the wind-up; `rockLand`: duck −4 (min gap 0.5 s); `bossImpact` (charge into a pillar): duck −4 | `sfx_boss_death_beast` (scrap collapse, furnace out) |
| `burrowmother` | beast | as Scrapjaw (dormant until `seam.awake`) | riser + hit | beast p2 | `under`: lowpass 900 Hz while `boss.under`; `burrow_rise` telegraph: riser ending with the 58-tick wind-up; duck −4 on rise | `sfx_boss_death_beast_deep` (long rockfall into silence) |
| `skyfire_drake` | sky | −18, `stg_boss_intro_sky` | riser + hit | `mus_boss_sky_p2` | `dive` (84 ticks): riser ending at the dive + duck −3 in the wind-up; reflected `crack` cue: duck −4 | `sfx_boss_death_sky` (falling wingbeats, ground impact) |
| `mega_tinubu` | tyrant | `stg_boss_intro_tyrant` (stadium horn) | riser + hit | `mus_boss_tyrant_p2` | `inferno_stomp`: duck −4 at impact; `caldera_rush`: duck −3 in the wind-up | `sfx_boss_death_tyrant` |
| `hex_sahil` | arcane | `stg_boss_intro_arcane` | riser + hit | `mus_boss_arcane_p2` | `void_sigil_storm`, `arcane_nova`: lowpass 1.5 kHz in the wind-up ("inhale"), released on the bloom | `sfx_boss_death_arcane` |
| `duel_obama` | tyrant | tyrant | riser + hit | tyrant p2 | `pump_and_dump`: music rate 1 → 1.06 in the wind-up, then 0.9 at the hit and back over 1 s; `liquidation`: duck −4 | tyrant |
| `broccoli_head` | tyrant | tyrant | riser + hit | tyrant p2 | `big_exhale`: lowpass 2 kHz while it lasts; `hotbox`: duck −3 | tyrant |
| `glowie` | tyrant | tyrant | riser + hit | tyrant p2 | `flashbang` hits me: tinnitus; `full_auto`: duck −3 in the wind-up (the whine is WP3's) | tyrant |
| `blue_monster` | beast | beast | riser + hit | beast p2 | `rockLand`: duck −4; `monster_wave`: lowpass 1.8 kHz in the wind-up | beast |
| `sproto_beast` | beast | beast | riser + hit | beast p2 | `rockLand`: duck −4; `beast_slam`: lowpass 1.8 kHz in the wind-up | beast |
| `thrice_burnt`, `old_winterbloom`, `stormherd`, `unwritten` (Pacha Wardens, elites) | arcane | −12, `stg_boss_intro_arcane` | hp < 0.66: riser + hit | hp < 0.33: arcane p2 | `flame_wave` and `ring_freeze`: lowpass 1.5 kHz in the wind-up | arcane |
| `great_fadeling` (elite, dream) | arcane | −12 | hp < 0.66 | hp < 0.33 | `fog`: lowpass 1.2 kHz | arcane |
| `unsung` (final, elite) | unsung | −18, `stg_boss_intro_unsung` | each `element_wave` colour change: riser + hit | hp < 0.33: `mus_unsung_p2` (planned; fallback `mus_unsung`, then `musicBattle`) | `shadow_hands`: duck −3 | `sfx_boss_death_unsung`, then `mus_old_song` (epilogue) instead of row 11 |
| Edge Warden (not a fight) | — | `appear`: `stg_edge_warning`, explore hold −8 dB while it is present | — | — | `burn` (72 ticks): riser ending at the burn | `leave`: release |

- Mini-bosses (Gatekeeper, Big Coin, the region elites) follow plain combat rules.
  `stg_miniboss` on first engage is optional and not in v1.
- `mus_unsung` is the expansion id. The `unsung` family maps to `mus_unsung` / `mus_unsung_p2`, and
  `mus_boss_unsung` is never used.

### 3.10 LowHealth (WP2, `music/lowHealth.ts`)

- **Enter:** alive, app `playing` or `paused`, and `hp/hpMax < 0.25`. **Exit:** above 0.30
  (hysteresis), on death, on respawn, or on `end()`.
- **While active:**
  - `lowpass('lowHealth', 1200, 0.4)`.
  - `sfx_heartbeat` loops on sfx.player (2D) at gain `0.4 + 0.6·(0.25 − frac)/0.25` and rate
    `0.95 → 1.25` as frac goes from 0.25 to 0.
  - The heartbeat fades in over 0.5 s and out over 0.8 s, and drops a further −12 dB while paused.
- **API:** `frame(frac: number | null, alive: boolean, f: AudioFrame): void`; `readonly active: boolean`.

### 3.11 Ambience (WP4, `world/beds.ts`, `world/emitters.ts`, `Ambience.ts`)

- **Zone key:**
  1. `content/world/zones.zoneAt` (overworld / rootdeep / pacha) and `regionAt`.
  2. Within Sproutvale, `audio/zones.zoneAt` (the existing 7 zones).
  3. In Pacha, the nearest land from `packs/pacha/region.ts`.
  4. In other modes: `dungeon` or `yard`.

  This fixes the cave and Pacha fall-through (AW §1c). `zones.ts` keeps its path and its
  `zoneAt(x, z)` export (`App.ts:2653` uses it for feedback notes), widening `ZoneId`.
- **Beds** (`stream()`ed loops on the ambience bus, 2D stereo, A/B crossfade 3 s on a zone change,
  hysteresis 2 s):

  | Zone | Bed |
  |---|---|
  | Sproutvale village, orchard, meadow, hill, millrun, thornwood, quarry | `amb_valley_<zone>` |
  | Bellmere | `amb_town_bellmere`; harbour sub-area `amb_town_harbour` |
  | Maple | `amb_maple_garden` |
  | Willowrun | `amb_willowrun_river` |
  | Frostspine | `amb_frost_wind` |
  | Veilfalls | `amb_veilfalls_falls` |
  | Rootdeep | `amb_cave_rootdeep` (`life: false`) |
  | Pacha | `amb_pacha` (land beds `amb_pacha_<land>` later) |
  | dream | the region bed with `lowpass('dream')` on ambience (WP2 sends the music lowpass; WP4 adds its own −4 dB and rate 0.94) |
  | dungeon | `amb_cave_rootdeep` until dungeon beds exist |

  Ids and moods are in AW §1a and §1b. A bed with no file yet falls back to the synth bed of its
  nearest Sproutvale zone, which is today's behaviour.
- **Synth life layer:** `Ambience.ts` keeps its graph, now built into `mixer.input('ambience')`.
  - When a file bed plays, synth wind, water and drone go to 0. The "life" one-shots carry on at
    −6 dB unless the bed says `life: false` (cave).
  - Life chirps get positions on a 15–30 m ring around the listener through `PannerNode`s
    (equalpower), replacing the random `StereoPanner`.
  - The ambience `fx` gain and `footstep()` are removed (§3.12).
- **Emitters** (`world/emitters.ts`):
  - **Candidates:** the prop placements in loaded cells (`f.cells(cx, cz).props[key]`, flat
    `[x, y, z, yaw, scale]`), resolved to prop path stems through the region manifest, plus fixed
    content points (shrines `packs/shrines.ts`, Tarnhollow and Mistwatch fires `crowds.ts`).
  - **Table:** `EMITTERS: Record<string /* prop stem or content key */, { sound: string; ref: number; max: number; cluster: number; when?: (f) => boolean }>`.

    | Prop stem | Sound | ref / max (m) | Condition |
    |---|---|---|---|
    | `river_mill_wheel` | `amb_emit_mill_wheel` | — | `mill.running` flag |
    | `wf_fall_tall` | `amb_emit_waterfall_big` | 12 / 110 | |
    | `wf_fall_mid`, `wf_cascade_steps` | `amb_emit_waterfall_small` | 6 / 60 | |
    | `river_foam_ring` | `amb_emit_rapids` | 4 / 30, cluster 12 m | |
    | `fountain` | `amb_emit_fountain` | 3 / 25 | |
    | `zen_koi` | `amb_emit_koi` | 3 / 18 | |
    | `frost_beacon`, `bld_signal_fire`, crowd fires | `amb_emit_fire` | 2 / 20 | |
    | `pacha_ember_vent` | `amb_emit_vent` | — | |
    | `town_clock_tower` | `sfx_bell_true` | — | struck every 60–120 s, random |
    | shrines | `amb_emit_shrine_hum` | 2 / 14 | |
    | `market_stall` | `amb_crowd_market` | 8 / 35, cluster 15 m | |
    | `bld_singing_ice` | `sfx_singing_ice` | — | |
    | `rootdeep_bubble_gills` | `amb_emit_bubbles` | — | |
  - **Selection:** each 0.25 s, merge same-key candidates within `cluster` m into one at their
    centroid, keep the nearest 8 within `max` (hysteresis 10%), and fade the others out over 1 s.
  - **Playback:** `engine.play(id, { loop: true, pos, offset: random, fadeIn: 1 })` on
    sfx.world. Emitters are decoded (short loops of 6–12 s mono, 0.5–1 MB decoded each), and
    positional.
- **Weather:** the drake storm (`renderer.setStorm`) adds `sfx_rain` (bed layer) and random
  `sfx_thunder`. The music director ignores it.

### 3.12 Footsteps and locomotion (WP4, `world/footsteps.ts`, `world/locomotion.ts`)

- **Contacts:** `Animator.locomotionPhase(): { clip: string; phase: number; rate: number } | null`
  is a new method, returning `phase = action.time / clip.duration` for the active locomotion loop.
  - `render/anim/footContacts.ts`: `FOOT_CONTACTS: Record<clip, readonly number[]>` (normalised
    contact phases per foot, for `run`, `run_back`, `strafe_l` and `strafe_r`). It is measured once
    from the foot bones' lowest points in the class GLBs by a one-off script and committed with the
    script's name in a comment.
  - A step fires when the phase crosses a contact. With no animator (the player view is not loaded),
    the old stride rule (1.9 m) applies.
- **Surface:**
  - From the zone: grass, dirt, stone, plus new `snow` (Frostspine), `wood` (bridges, docks and
    Pacha root bridges, from a small list of rectangles), `cave` (Rootdeep, dungeons), `water`
    (ground below the water surface, `Water.ts`) and `sand`.
  - `sfx_foot_<surface>` with `variants` 6, `pitchJitter` 0.06, 2D on sfx.player.
  - Gain: walk 0.6, run 0.8, sprint 1.0, plus an `sfx_foot_scuff` layer on sprint turns.
- **Riding bug:** while `player.riding?.state === 'riding'`, human footsteps stop. Hooves play
  instead, from the bull's speed:
  - Walk < 3 m/s: 1.6 m per 4-beat cycle. Trot < 7: 2.4 m. Gallop: 3.6 m per cycle (3-beat).
  - `sfx_bull_hoof_<surface>` on sfx.player.
  - `sfx_bull_snort` on a stop from above 4 m/s. `mountCall` plays `sfx_whistle_call`. `mount` and
    dismount play `sfx_mount_saddle`.
  - `mountFlight` plays a wingbeat loop (rate follows speed), plus takeoff and landed one-shots.
- **Jump and land:** `jump` plays `sfx_jump_<class voice>` (WP3 owns the voice ids; WP4 plays the
  cloth and effort foley `sfx_jump`). `land` plays by fallSpeed band (light < 6, medium < 12,
  heavy), with the surface.
- **Jetpack:** read from `JetpackModel` state through `playerView`. Ignition, a thrust loop, a hover
  loop, a sputter when fuel is under 10%, and shut-off.
- **Movement tech** (dash, slide, grapple, double jump): needs a sim change to emit events
  (`SimWorld.ts:1186` drops them). **Out of scope for these WPs**; it is a follow-up task with its
  own sim PR.

### 3.13 UI and interaction sounds (WP4, `world/ui.ts`)

- **`ui(kind)` map:** `move` → `ui_move` (minGap 35 ms), `tab` → `ui_tab`, `adjust` → `ui_slider`,
  `confirm` → `ui_confirm`, `back` → `ui_back`, `error` → `ui_error`, `pauseOpen`/`pauseClose` →
  `ui_pause_open`/`_close`, `menuOpen`/`menuClose` → `ui_menu_open`/`_close`, `toast` → `ui_notice`
  (quiet, minGap 1 s). All on the ui bus, 2D, never ducked.
- **`MenuNav`:** `onMove` gains a kind (`(kind: 'move' | 'tab' | 'adjust') => void`), passed from
  `move`/`move2d` (move), `tab` (tab) and `adjust` (adjust). The `back` and `confirm` callbacks are
  unchanged.
- **Pause and menus:** `world.frame` detects the app-state edges playing ↔ paused (pause open and
  close).
- **RPG events** (owner world, §3.7) get their own ids, replacing the stand-ins of AE §1.6–1.8:
  - `sfx_pickup_sprouts` (coin jingle), `sfx_pickup_heart`, `ui_item_gained`
  - `sfx_chest_open` (creak, lid, jingle), `sfx_lever`, `sfx_bell_true`, `sfx_beacon_light`,
    `sfx_page_turn` (the object kinds come from the interact object's def)
  - `sfx_shrine_activate`, `stg_shrine_rest`
  - `ui_quest_start`, `ui_quest_update`
  - `sfx_coin_buy`, `ui_error` (refused)
  - `sfx_portal_enter`, `sfx_fast_travel`
  - `ui_phone_open`, `sfx_door_seal`, `sfx_stone_gate_open`

### 3.14 Combat, characters, enemies (WP3, `src/audio/cues/*`)

- **Player** (2D, sfx.player):
  - Swings per move and combo step, `sfx_staff_swing_<light|heavy|sprint|roll>` with variants,
    starting at the swing event.
  - Hits per kind, via `hit()`: `sfx_hit_staff_<light|heavy|crit|resist|weak>`, spell impacts per
    element `sfx_hit_<arcane|fire|ice|lightning|nature>`, `sfx_hit_bullet_flesh`, and `hurt` as
    `vo_<classVoice>_hurt` plus `sfx_hit_player`.
  - Block, parry, perfect dodge, dodge and roll, stamina and mana fails, cast wind-ups sized to
    `castStart.release` (`sfx_cast_windup_<element>`), releases, heavy charge loop and charged ping
    (read from `combat.action.charging`/`charged` in frame).
  - Death: `vo_<classVoice>_death` plus `sfx_body_fall`.
- **Class voices:** `classVoice`: wizard and pepe_warrior use `voA`, soldier and pepe use `voB`.
  These are small effort sets and do not touch the voice bus (they go on sfx.player).
- **Enemies** (spatial, sfx.enemy, ref 4, max 45):
  - Families from `ENEMY_VOICE: Record<view.model | placeholder shape, EnemyFamily>` (AE §3).
  - Per family: `aggro`, `attack`, `pain` (at most 1 per 0.6 s per entity), `death` and `step`.
  - Aggro is derived from `brain.state` going idle → engage with `target === me`. It is
    presentation-only; the sim stays untouched.
  - At most 6 enemy vocals at once and 1 per entity.
- **Bosses** (sfx.boss, HRTF, max 120):
  - `sfx_boss_<family>_<move>` for wind-ups and signature attacks, plus roars. The phase-change roar
    is the queued `roar` move's swing.
  - Specific loops: burrow rumble (follow the boss), Glowie whine and drone buzz.
  - Unblockable telegraphs get one shared warning layer, `sfx_telegraph_unblockable`.
- **Guns:** `gunSfx.ts` outputs to `mixer.input('sfx', mine ? 'player' : 'enemy')`. Enemy shooters
  get a panner at `muzzle`. Recorded shots (`sfx_gun_<type>`) replace the synth when present, with
  the synth as fallback (status `synth`). Reload foley follows the reload clip phase. The flyover cry
  becomes `sfx_drake_far_cry`, spatial.
- **Spells (Pacha):** `spellFx` → `sfx_spell_<fx>` (the manifest id); the expansion alias is the
  fallback.

### 3.15 Settings (WP1)

- **Fields:** add `uiVolume` (default 0.8) and `voiceVolume` (default 1.0) to `Settings`,
  `DEFAULT_SETTINGS` and `sanitizeSettings` (`clamp(r.x, 0, 1, d.x)`).
- **Storage:** the key stays `sow.settings`. An old save lacks the fields and loads the defaults. An
  older build reading a new save ignores unknown fields.
- **Data epoch:** do not bump it.
- **Rows:** the Audio group gets `volume('uiVolume', 'Menu sounds')`. The Voices row is added only
  with the first shipped `vo_*` line on the voice bus (class efforts are sfx). Check
  `tests/e2e/smoke.mjs:138` and `tests/e2e/moonlit-menus.mjs:47-49`.
- **No mute toggle:** master 0 mutes; the spec's "mute toggle remains" has nothing to keep.
- **Apply:** `AudioManager.applySettings(s)` → `mixer.setVolume(...)` for all six. Before SR, it
  stores the values, and the legacy Howler path uses `sfxVolume × masterVolume` as today.

### 3.16 Unlock (WP1, `unlock.ts`)

- **Listeners:** `pointerdown`, `keydown`, `touchend` and `click` on `window` (capture, passive,
  removed once running). Each calls `unlock()`.
- **`unlock()`:**
  1. Ensure `Howler.ctx`. `Howler.volume(Howler.volume())` makes Howler create it; Howler's own
     unlock listeners stay.
  2. Attach the mixer (§3.1) if SR has loaded.
  3. `ctx.resume()`.
- **Pad:**
  - `unlock.ts` polls `navigator.getGamepads()` from its own `requestAnimationFrame` while the
    context is locked, and stops once it runs. It is self-contained, so no input file changes.
  - Any button edge calls `unlock()`. `App`'s Play and Continue handlers also call
    `this.audio.unlock()` (step 0).
- **Caveat:** browsers may not count a gamepad press as user activation (it is not in the HTML
  spec's activation-triggering list). Verify in Chrome, Firefox and Safari.
- **Hint:** while `audio.locked` and the last input device is the pad, the title shows one quiet line
  under the menu: "Sound is off until you click or press a key." It is not a menu item, needs no
  input, and clears when the context runs. This is a small edit to `src/ui/menus.ts`, owned by WP1.
  It keeps the pad-first rule, because nothing waits on it.
- **Context creation:** never create the context before a gesture or Play. That avoids Chrome's
  "AudioContext was not allowed to start" warning at boot. Boot-scope bytes may download before it;
  decoding waits.

### 3.17 Visibility and pause (WP1 mixer, WP2 and WP4 holds)

- **Hidden:** ramp `visGain` to 0 over 0.05 s, then `ctx.suspend()`. **Visible:** `ctx.resume()`,
  then ramp `visGain` to 1 over 0.15 s.
- Every source keeps its position, so music resumes exactly where it was. This replaces
  `MusicDirector.setHidden` and `Ambience.applyBus` (QA OW-020). `tests/audio/mixer.test.ts` covers
  it.
- A fight that starts in a hidden tab stays silent, because the context is suspended.
- Pause holds: §3.8 modifiers.

## 4. How it respects the repo rules

- **Purity:** `src/sim` and `src/content` import nothing from `src/audio`. The existing test enforces
  this (`tests/architecture.test.ts:115-117`, `tests/sim/m3-architecture.test.ts:17`). Audio reads
  `content` (pure data: `GEAR_LOCK_TICKS`, regions, zones, enemy defs) and sim **types** only.
- **The view only:** audio sees the sim only through `ReadonlySimView`, `SimEvent`, `Entity`,
  `DungeonEvent` types and `GunAudioEvent` (redeclared from `GunTickEvent`, so audio never imports
  `SimWorld.ts`). WP1 extends the "render, camera and ui see only the ReadonlySimView" rule
  (`tests/architecture.test.ts:127`) to `audio/`.
- **Commands:** audio sends no commands. It is never authoritative and never branches gameplay.
- **Deferred chunk:** `audio/SoundRuntime.ts` joins `DEFERRED` in `tests/architecture.test.ts`, and
  `SoundRuntime` joins `optional` in `check-budgets.mjs`. The static-import guard in check-budgets
  then fails any static import of SR from the boot chunk.
- **Gamepad first:** every audio-related menu row works with the pad (sliders through
  `MenuNav.adjust`). Unlock: §3.16. The hub feedback window stays keyboard-only, and its
  `mix('paused')` call keeps working.
- **Generated files:** `src/audio/generated/soundTable.ts` is generated (`npm run gen:sounds`) and
  never hand-edited. `IMPORTED.json` is untouched. Owned audio is allowed by the §3.6 rule.
- **No sibling reads:** nothing reads a sibling repo at run time or in tests. The QA measurements are
  committed (§7).

## 5. Asset and loudness QA

`tools/audio-qa.mjs` (WP1, `npm run qa:audio`) is a by-hand run that needs ffmpeg, like the
camera, busy and camps e2e runs. It ports the checks of `process-audio.mjs --check` and writes
`docs/audio/qa-measure.json` with one entry per file: `sha256`, `lufs`, `truePeak`, `samplePeak`,
`leadSilenceMs`, `seamClick`/`seamStep`/`seamJumpDb` (loops) and `aacLeadSec` (m4a).

A loop fails only on a seam click: a sample step across the seam that is larger than 1.5× the file's
99.9th-percentile step (and at least 0.02). The seam's level jump is information only, because a
loud downbeat after a quiet bar end is music, not a fault.

| Kind | Target |
|---|---|
| music | −16 ±1 LUFS, ≤ −1.5 dBTP |
| ambience | −24 ±2 LUFS, ≤ −3 dBTP |
| sfx | ≤ −1 dBFS sample peak |
| ui | ≤ −3 dBFS |
| sfx leading silence | < 5 ms |
| loop seam jump | < 6 dB |

CI checks the committed file (§7) and does not run ffmpeg.

## 6. Budget impact

| Budget | Today | After | How |
|---|---|---|---|
| Title shell (gzip, ≤ 150 KiB) | unchanged | unchanged | `main.ts` and the entry are untouched. |
| Critical to playable (≤ 6 MiB; pepe 5995 KiB) | 459,144 B of flat `.webm` audio counted; App chunk holds Howler, AudioManager, eventSounds, MusicDirector, Ambience | about ±0 KiB | AudioManager and unlock add about +1.5 KiB gz to App. eventSounds, MusicDirector and Ambience (about −3 KiB gz) move to SR. Gate: the pepe row must not grow by more than 4 KiB. New files live in subfolders, which `readdirSync` does not count. |
| New deferred row: `deferred sound runtime (gzip)` | — | ≤ 40 KiB (estimate 25–30: engine 8, table 8, music 5, cues 6, world 5) | `chunks('SoundRuntime')`, added to `optional`. |
| New info and fail rows: audio per scope, the user's format (ogg) | — | boot ≤ 512 KiB, play ≤ 2 MiB, each `region:*` ≤ 3 MiB, each `boss:*` ≤ 3 MiB, `dream` ≤ 2 MiB | check-budgets reads `art/audio/manifest/*.json` and sums `dist/assets/audio/<dir>/<id>*.ogg` by scope. A music track is 0.80–1.13 MB. |
| Region payloads (≤ 30 MiB under `world/`) | — | unchanged | Audio is not under `world/`. |
| Repo / deploy size | 50 MB `public/assets`, 0.9 MB audio | about +75 MB at the full set | Music 8 now (17.2 MB, both formats) plus about 12 more tracks (~25 MB), beds about 20 × 1.3 MB, sfx about 300 × 2 formats (~6 MB), stingers about 3 MB. The owner should confirm this sits within "assets stay in git". Each player downloads one format, by scope, on demand. |
| Memory | about 1 MB decoded | music ≤ 81 MB worst (3 resident), typical 54; sfx scopes about 15–25 MB; beds streamed (about 0) | §3.5. Low-memory devices stream music. |
| Network at play start | 16 COMBAT + 9 EVENT legacy files | plus the `play` scope at low priority after `startLateLoads`; about 2 MiB, 2 parallel requests | Never ahead of cells or props. The loader's 4-request limit is respected. |

Spec §2.3 rule: no existing budget is raised. One new deferred-chunk row and the scope rows are
added, with numbers recorded in the PR.

## 7. Tests to add or change

| Test | WP | Asserts |
|---|---|---|
| `tests/audio/manifest.test.ts` (coverage) | 1 | Ids unique and named per §3.6. Each status `new` resolves both formats for every variant. Each `existing` resolves the legacy files. Each `planned` has a fallback whose legacy id exists in `AudioManager`. Music entries have bpm, bars and beatsPerBar, and loop; `stinger` dir means bus music. `gen:sounds --check` is clean. `EVENT_OWNER` covers exactly the `type` literals parsed from `src/sim/events.ts`. Every `DungeonEvent` type is owned. Each trigger string appears in exactly one entry (one owner). Every literal id in `cue('…')`, `engine.play('…')`, `stream('…')` and `play('…')` under `src/audio/**` and `src/app/**` is in the table. Every `fallback.legacy` is a `SoundId`. |
| `tests/audio/assetQa.test.ts` | 1 | Every file under `public/assets/audio/**` has a `qa-measure.json` entry with a matching sha256 (stale means fail: run `npm run qa:audio`), and its numbers meet §5 for its manifest kind. |
| `tests/audio/engine.test.ts` | 1 | With a fake `AudioContext` (node graph recorder) and fake clock: per-id maxInstances steals the oldest; a bus cap steals lower-or-equal priority, else returns null; a stolen voice fades out (no hard stop); round-robin never repeats immediately and covers every variant; jitter stays within bounds; `minGapMs` drops are accepted; `play` returns a handle while loading and while locked; a missing file uses the fallback; scope refcount release; music residency LRU with pins; the distance cull. |
| `tests/audio/mixer.test.ts` | 1 | Topology: buses → master → compressor(−6, 8) → destination, and `Howler.masterGain` rerouted to the sfx input. The deepest duck wins and extends rather than stacks. Low-pass stack minimum. Slider curve v². Hidden → `visGain` 0 and `suspend()`; visible → resume (OW-020 parity: a fight started while hidden is silent until shown; nothing restarts after the fight ended). |
| `tests/audio/unlock.test.ts` | 1 | A gesture or pad edge calls resume. Polling stops once running. No context is created before a gesture. |
| `tests/ui/settings.test.ts` (new) | 1 | An old `sow.settings` without `uiVolume`/`voiceVolume` gives the defaults; round-trip. |
| `tests/architecture.test.ts` (extend) | 1 | `audio/SoundRuntime.ts` is in `DEFERRED`; `audio/` sees only the view. |
| `tests/audio/musicDirector.test.ts` (rewrite, deliberately) | 2 | Fake engine and clock. Rows 1–17 of §3.8 produce the expected `play`/`stop`/fade calls at the expected ctx times. Bar quantisation math at 70, 100 and 140 BPM. Region hysteresis (3 s) and combat hold (8 s) do not flap. Explore resumes its position after combat. Stinger priority, collapse and queue. The OW-020 cases move to the mixer test, and the old Howler-mock tests are removed with `MusicDirector.ts`. |
| `tests/audio/bossTension.test.ts` | 2 | `explore → boss_intro → boss_p1 → (phase 2: riser ends on a bar) → boss_p2 → victory` with a 150–300 ms all-but-player duck before the death SFX. Every `BossDef` boss in content has a plan (iterate `ENEMIES` for `boss`); elites by hp. |
| `tests/audio/lowHealth.test.ts` | 2 | Enter below 0.25, exit above 0.30, cleared on death; lowpass 1200 requested; heartbeat rate and gain curve. |
| `tests/audio/combatCues.test.ts` | 3 | For a scripted tick of every combat-owned event: exactly one cue (no double-play), the right group, a position for non-player sources, and the player group 2D. `hit()` returns true for player and boss hits even with the engine locked. Enemy vocal caps. |
| `tests/audio/world.test.ts` | 4 | Zone key for points in each region (the Rootdeep is `cave`, not millrun). Footstep contact crossing fires once per contact. No human steps while riding; hooves cadence by gait. Emitter cluster, nearest-8 and hysteresis. `MenuNav` kinds map to ui ids. |
| `tests/e2e/smoke.mjs` (extend) | 2 | The existing "every hit has … sound" check still passes. After Play, the QA log has `music` entries `menu→explore`. No console errors from audio. |
| `tests/render/expansionPlaceholders.test.ts`, `tests/content/expansionAssets.test.ts` | 3 | Updated only if the spell plan routing changes. |

By-hand runs before the integration PR (spec §8):

- A browser playtest: title → Sproutvale → camp fight → Scrapjaw, with the director log and no
  console errors.
- `npm run test:e2e:playthrough`, because menus and settings changed.
- `npm run qa:audio`.

## 8. Risks and open questions

- **Pad unlock:** browsers may refuse to resume from a pad press (§3.16). The hint line is the
  fallback. Verify on Chrome, Firefox and Safari.
- **AAC loops in Safari:** priming and padding can click at the seam. `MusicMeta.lead` plus explicit
  `loopStart`/`loopEnd` from bpm×bars make loops sample-exact. `qa:audio` measures `aacLeadSec`.
- **Memory:** about 81 MB of decoded music at worst. If that is too much, the `deviceMemory` switch
  sends music through streaming.
- **Repo growth:** about +75 MB of audio in git. This needs the owner's OK (the memory note says
  "assets stay in git").
- **Elite bosses** (Wardens, the Unsung) are detected by presentation only. A real `BossDef` for the
  Unsung would be a separate gameplay task.
- **PvP arena** (`PvpArenaMode.ts`) stays silent. It is out of scope (a separate entry).
- **Movement-tech sounds** need sim events. That is a follow-up.

## 9. Implementation plan: four parallel work packages

Branches start from the latest `main` and are named `claude/audio-<slug>`. Each WP merges into the
integration branch `claude/audio-overhaul`. One PR goes from it to `main` after the full checks
(AGENTS.md) and the by-hand runs of §7. **No two WPs edit the same file.**

### Step 0: seams (WP1's first commit, ½ day, merged to `claude/audio-overhaul` before WP2–4 rebase)

This step preserves behaviour: the game sounds the same afterwards. WP2–4 can start coding at once
against §3.3. They import only `src/audio/api.ts`, and rebase onto step 0 when it lands.

1. Add `src/audio/api.ts`, verbatim from §3.3, with `EVENT_OWNER` filled from §3.7.
2. Add `src/audio/SoundRuntime.ts`, which builds Mixer and SoundEngine (stubs allowed) and the three
   plugins.
3. Add the plugin stubs, each with today's behaviour:
   - `src/audio/music/index.ts` (`createMusic` wraps the old `MusicDirector`)
   - `src/audio/cues/index.ts` (`createCombat` wraps `eventSound`, App's legacy hit mapping and gun
     synth calls)
   - `src/audio/world/index.ts` (`createWorld` wraps `Ambience`, the footsteps moved from Polish,
     and legacy `ui()`)
4. Add empty `art/audio/manifest/{music,combat,world}.json`, `core.json` with the 34 legacy entries,
   `tools/gen-sound-table.mjs` and the generated table.
5. `src/app/Polish.ts` (final form; nobody edits it after this):
   - Drop `music`, `ambience`, footsteps and `eventSound`.
   - `apply()` → `audio.applySettings(s)`.
   - `begin()` → nothing audio.
   - `event()` → `audio.event(view, e, me)`.
   - `frame()` → `audio.frame({...})` with the camera, `cells` and `playerView`.
   - `mix()` → `audio.mix(state)`.
6. `src/app/App.ts` (seams only):
   - `nav.onMove = (kind) => this.audio.ui(kind ?? 'move')`; confirm → `ui('confirm')`; back →
     `ui('back')`.
   - Play and Continue → `audio.unlock()`. Title → `audio.title()`. `App.start` idle →
     `audio.load()`. Quit → `audio.end()`.
   - Dungeon loop → `audio.dungeon(view, ev)`. Gun loop → `audio.gun(view, ev, me)`. `presentHit` →
     `if (this.audio.hit(view, e, me)) qa('sound')`.
7. Bookkeeping: `tests/architecture.test.ts` DEFERRED entry; `check-budgets.mjs` `optional` and the
   SR row.

### WP1: core engine, mixer, manifest, unlock, settings

- **Owns:**
  - Code: `src/audio/api.ts`, `src/audio/AudioManager.ts`, `src/audio/unlock.ts`,
    `src/audio/SoundRuntime.ts`, `src/audio/engine/{Mixer,SoundEngine,loader,stream,spatial,format}.ts`,
    `src/audio/generated/soundTable.ts` (generated), `tools/gen-sound-table.mjs`,
    `tools/audio-qa.mjs`.
  - Manifest and QA data: `art/audio/manifest/core.json`, `docs/audio/qa-measure.json`.
  - UI: `src/ui/settings.ts`, `src/ui/settingsRows.ts`, `src/ui/menus.ts` (the hint line only).
  - Scripts and repo files: `scripts/check-assets.mjs`, `scripts/check-budgets.mjs`, `package.json`
    (scripts `gen:sounds`, `qa:audio`), `AGENTS.md` (Checks: `npm run gen:sounds -- --check`; the
    by-hand `qa:audio`).
  - Tests: `tests/architecture.test.ts`, `tests/audio/{manifest,assetQa,engine,mixer,unlock}.test.ts`,
    `tests/ui/settings.test.ts`.
  - Step 0 only: the seams in `src/app/Polish.ts` and `src/app/App.ts`, and the stub files of WP2–4.
- **Delivers:** §3.1, 3.3–3.6, 3.15–3.17, §5, and the budget rows of §6. It also tracks the
  already-generated `public/assets/audio/music/*` in `music.json` with WP2, who owns the entries.
- **Priority:**
  1. Step 0.
  2. Mixer, limiter and the Howler reroute.
  3. Engine play/limits/variants/jitter.
  4. Loader and scopes.
  5. Spatial and listener.
  6. Unlock and visibility.
  7. `stream()`.
  8. The check-assets, check-budgets and gen-sounds tools.
  9. Settings.
  10. QA tool.

### WP2: music director, boss tension, low health, stingers

- **Owns:**
  - Code: `src/audio/music/{index,MusicDirector,transitions,bossTension,lowHealth,stingers,tracks}.ts`;
    deletes `src/audio/MusicDirector.ts`.
  - Manifest: `art/audio/manifest/music.json` (every `mus_*` including the 8 existing generated
    tracks with bpm/bars, `stg_*`, `sfx_boss_intro_impact`, `sfx_boss_riser`,
    `sfx_boss_phase_hit`, `sfx_boss_death_*`, `sfx_heartbeat`, `sfx_tinnitus`).
  - Tests: `tests/audio/{musicDirector,bossTension,lowHealth}.test.ts`, `tests/e2e/smoke.mjs`.
- **Depends on WP1:** `SoundEngine.play/loadScope/releaseScope/def/now`, `VoiceHandle.position/
  setGain/setRate/stop/onEnded`, `PlayOptions.at/offset/loop`, `Mixer.duck/hold/lowpass`,
  `AudioRuntime.log`, and the `AudioFrame` and `MusicPlugin` shapes.
- **Priority:**
  1. Explore by region, plus menu.
  2. Combat in/out with holds.
  3. Boss intro, p1, p2 and victory, with the final blow.
  4. Low health.
  5. Stingers (level up, quest complete, defeat, discovery).
  6. Per-boss specials.
  7. Dream and dungeon rows.
  8. Elites.

### WP3: combat, characters, enemies and bosses event wiring

- **Owns:**
  - App code: `src/app/App.ts` after step 0 (removes every remaining `audio.play` from `present`,
    `presentSpell`, `presentRpg`, `presentBoss`, the flyover line and the gun loop internals),
    `src/app/powerFeedback.ts` (visuals stay, sounds go to cues).
  - Audio code: `src/audio/cues/{index,combat,player,enemies,enemyVoices,bosses,spells,guns}.ts`,
    `src/audio/gunSfx.ts`, `src/audio/expansionSounds.ts`; deletes `src/audio/eventSounds.ts`.
  - Manifest: `art/audio/manifest/combat.json`.
  - Tests: `tests/audio/combatCues.test.ts`, `tests/render/expansionPlaceholders.test.ts` and
    `tests/content/expansionAssets.test.ts` (only if affected).
- **Depends on WP1:** `SoundEngine.play` with `pos`/`follow`/`variant`/`priority`,
  `Mixer.input('sfx', group)` (for gunSfx synth), `SpatialDef`, `HitEvent`, `GunAudioEvent`,
  `CombatPlugin`, `EVENT_OWNER`, `AudioManager.hit/gun` (the seams from step 0), and the read-only
  `rt.music` state for boss suppression.
- **Priority:**
  1. One owner per event (kill the double-plays).
  2. Positional enemy and boss sounds.
  3. Staff hits and swings.
  4. Enemy families: grunt, brute, wisp, slinger, golem, robot.
  5. Enemy deaths.
  6. Boss signature attacks: Scrapjaw, Burrowmother, Drake.
  7. Spell wind-ups and element impacts.
  8. Guns to the bus, then recorded shots.
  9. Player voices.
  10. Expansion creatures.

### WP4: ambience beds, emitters, footsteps, UI and interaction sounds

- **Owns:**
  - Audio code: `src/audio/world/{index,beds,emitters,footsteps,locomotion,ui,rpg,surfaces}.ts`,
    `src/audio/Ambience.ts`, `src/audio/zones.ts`.
  - Other code: `src/ui/MenuNav.ts` (nav kind on `onMove`), `src/render/anim/Animator.ts` (add
    `locomotionPhase()` only), `src/render/anim/footContacts.ts`.
  - Manifest: `art/audio/manifest/world.json` (`amb_*`, `amb_emit_*`, `ui_*`, `sfx_foot_*`,
    `sfx_land_*`, `sfx_jump`, `sfx_bull_*`, `sfx_mount_*`, `sfx_jet_*`, pickups, chest, shrine, quest,
    shop, portal, `sfx_animal_*`, `sfx_rain`, `sfx_thunder`).
  - Tests: `tests/audio/world.test.ts`.
- **Depends on WP1:** `SoundEngine.stream` (beds), `SoundEngine.play` with `loop`/`pos`/`offset`/
  `fadeIn`/`variant` (sets), `loadScope('region:*')`, `Mixer.input('ambience')`,
  `Mixer.hold/lowpass` (dream ambience), `AudioFrame.cells/playerView/region/app`, `UiSound`,
  `WorldPlugin`, and `EVENT_OWNER`.
- **Priority:**
  1. Zone key fix (cave and Pacha).
  2. Region beds as files with the synth life layer.
  3. UI sounds with MenuNav kinds.
  4. Footsteps by contact and surface, plus the riding fix.
  5. Pickups, chest, shrine, quest and shop sounds.
  6. Emitters (waterfalls, river, mill, fountains, fires, shrines, market).
  7. Bull hooves and mount.
  8. Jetpack.
  9. Animals tied to visible life.
  10. Storm rain and thunder.

### Merge order and done

1. Step 0, then WP1 can land at any time; WP2–4 rebase onto step 0.
2. WP2, WP3 and WP4 merge in any order. Each keeps the game whole, because a stub's legacy
   behaviour stays until that WP replaces it.
3. After the final merge into `claude/audio-overhaul`:
   - Run the AGENTS.md checks plus `gen:sounds --check`, and the by-hand e2e runs (playthrough,
     camera not needed).
   - Run `qa:audio`, then the §7 browser playtest.
   - Write a report with the budget numbers (old → new).

## Step 0 notes (2026-12-14)

Step 0 landed on the audio branch itself, not an integration branch. What it did differently from
§3.3 and §9, and why:

- **`AudioPlugin.mix?(app)`** is new. App runs no play frame while paused or at the title, so
  `frame()` alone cannot see pause and title. `mix` runs every rendered frame in every app state
  (the hub feedback window counts as `'paused'`). `frame()` runs once per rendered frame that ran a
  play frame, just before `mix`, and its `app` is that frame's real state.
- **`DUNGEON_OWNER`** in `api.ts` maps each `DungeonEvent` type to its owner, as the paragraph
  under the §3.7 table says.
- **`SoundRuntime`'s methods are `onFrame`, `onMix`, `onEvent` and `onDungeon`.**
  `AudioRuntime.frame` is already the last-frame property. The runtime calls each plugin entry
  inside its own try/catch.
- **`src/audio/legacy.ts`** is a step-0 bridge, owned by WP1:
  - `legacyOf(rt)` returns the `AudioManager`: its Howler `play`/`preload`, `sfx` and `settings`.
  - It also holds the old hit, menu and gun sound maps. `AudioManager` uses them before the runtime
    loads, and the stubs use them after.
  - Each WP stops importing it when it replaces its stub. Delete it when nothing imports it.
- **`eventSounds.ts` is deleted now.** Its cases were split by `EVENT_OWNER` into the three stubs,
  so no WP edits another WP's file to remove a legacy sound. `MusicDirector.ts` and `Ambience.ts`
  stay, wrapped by `music/index.ts` and `world/index.ts`.
- **The stubs' sounds are today's.** They call `rt.engine.play(legacyId, { rate, gain })`.
  - `LegacyEngine` (`engine/SoundEngine.ts`) plays a `dir: 'legacy'` id through
    `AudioManager.play`. Any other id plays its `fallback`, or nothing, and still counts as accepted.
  - `LegacyMixer` (`engine/Mixer.ts`) records the sliders and ignores ducks, holds, low-pass and the
    listener. Every input is `Howler.masterGain`.
  - Volumes reach the old MusicDirector and Ambience through `legacyOf(rt).settings`, read in `mix`.
  - App's `present*`, `presentBoss`, `powerFeedback` and the flyover cry still call `audio.play`.
    WP3 moves them.
- **There are 33 legacy entries, not 34:** the 32 `SOUNDS` plus `musicBattle`.
  - `musicBattle` has `music: { bpm: 0, bars: 0, beatsPerBar: 4, loopEnd: 15.978 }`. `bpm: 0` means
    the tempo is unknown.
  - Legacy entries keep `gainDb` 0, because `AudioManager.play` already applies the old per-sound
    volume.
- **The table type.** `SOUND_DEFS` is `readonly SoundTableEntry[]`: the required fields, plus the
  others only where they differ from `SOUND_DEFAULTS`, which the same file exports. The default
  `priority` is 50. `soundDef()` in `engine/SoundEngine.ts` fills in the defaults.
- **`gen:sounds` also writes `art/audio/sound_manifest.json`.** This is every entry merged, with
  `files`, in the AUDIO_SPEC §7 shape. `--check` covers both outputs.
- **The scope is single.** `mus_explore_willowrun` is `region:river` (waterfalls uses it too).
  `mus_dungeon_rootdeep` is `region:rootdeep` (dungeons use it too). WP1 may need a scope list, or a
  per-scope lookup, for tracks shared between areas.
- **The `mus_explore_frostspine` file is 60 ms shorter than its 24 bars** at 76 BPM: 75.729 s
  against 75.789 s. Its manifest `notes` says so. WP2 should measure the loop end before quantising
  on it.
- **Settings:** `uiVolume` (default 0.8) and `voiceVolume` (default 1) are in `Settings` now, so
  `AudioSettings` compiles exactly as written in §3.3. They have no menu row, and legacy sounds
  ignore them.
- **`QaEntry.kind`** (`debug/qaLog.ts`) gains `'music' | 'audio'` for `rt.log`. The data goes after
  `what` as JSON.
- **`AudioManager.unlock()`** only resumes a context that Howler already created. WP1's `unlock.ts`
  does the rest.
- **`App.start`** loads the runtime from `requestIdleCallback`, with a 200 ms `setTimeout` on
  Safari.
- **Polish's frame reads the camera before App moves it,** so the listener pose is one frame old.
  `PolishDeps` gains `mode` and `cells`.
- **The architecture test also bars `audio/` from importing SimWorld** (§4).
- **`AudioManager.expansionSound`** is a hook that Polish sets. It plays a Pacha placeholder sound
  from the deferred placeholder chunk. The sound runtime must never reach `placeholderLoader`
  statically (`tests/architecture-placeholders.test.ts`), so the combat stub's `spellFx` sound goes
  through this hook.
- **`check:assets`:** the new subfolder files under `public/assets/audio/` fail until WP1 adds the
  §3.6 rule.
