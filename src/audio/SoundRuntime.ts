/**
 * The sound runtime (docs/audio/SOUND_ARCHITECTURE.md §3.2): the deferred chunk `SoundRuntime-*`
 * that AudioManager.load() fetches while the title shows. It builds the mixer and the engine, then
 * the three plugins (music, combat, world), and hands them each frame and each event. Every plugin
 * call is caught on its own: an error drops that call, never the game, and is shown once (dev).
 * Nothing here gives gameplay a clock: the audio clock stays inside src/audio (AUDIO_SPEC §9).
 */
import { Howler } from 'howler';
import type { AppState } from '../app/App';
import { QA_LOG_ENABLED, qaLog } from '../debug/qaLog';
import type { DungeonEvent } from '../sim/dungeon/DungeonDirector';
import type { EntityId } from '../sim/entity';
import type { SimEvent } from '../sim/events';
import type { ReadonlySimView } from '../sim/view';
import {
  BUSES, type AudioFrame, type AudioPlugin, type AudioRuntime, type AudioSettings, type CombatPlugin,
  type GunAudioEvent, type HitEvent, type MusicPlugin, type Scope, type UiSound, type Vec3Like, type WorldPlugin,
} from './api';
import { audioLog, audioLogOn, isSoundId, type AudioManager } from './AudioManager';
import { createCombat } from './cues';
import { detectFormats } from './engine/format';
import { lowFetch } from './engine/loader';
import { createMixer, type WebMixer } from './engine/Mixer';
import { Engine } from './engine/SoundEngine';
import { bindLegacy } from './legacy';
import { createMusic } from './music';
import { createWorld } from './world';

/** What AudioManager drives: the runtime contract plus its entry points. */
export interface SoundRuntime extends AudioRuntime {
  readonly music: MusicPlugin;
  readonly combat: CombatPlugin;
  readonly world: WorldPlugin;
  /** A play frame (Polish.frame): handed to the plugins with the next `onMix`. */
  onFrame(f: Omit<AudioFrame, 'app'>): void;
  /** Every rendered frame (Polish.mix). */
  onMix(app: AppState): void;
  onEvent(view: ReadonlySimView, e: SimEvent, me: EntityId | null): void;
  onDungeon(view: ReadonlySimView, e: DungeonEvent): void;
  hit(view: ReadonlySimView, e: HitEvent, me: EntityId | null): boolean;
  gun(view: ReadonlySimView, e: GunAudioEvent, me: EntityId | null): void;
  ui(kind: UiSound): void;
  title(): void;
  end(): void;
  /** The Drake's far cry (CombatPlugin.flyoverCry); null: no place, played flat. */
  flyover(pos: Vec3Like | null): void;
  applySettings(s: AudioSettings): void;
  /** Build the mixer graph if Howler's context exists now (unlock). True when attached. */
  attach(): boolean;
}

/** Grace before a scope's buffers go (§3.5): region 30 s + 60 s hysteresis, the rest 30 s. */
const REGION_GRACE = 90;
const SCOPE_GRACE = 30;

const VOLUME: Record<(typeof BUSES)[number], 'musicVolume' | 'ambienceVolume' | 'sfxVolume' | 'uiVolume' | 'voiceVolume'> = {
  music: 'musicVolume', ambience: 'ambienceVolume', sfx: 'sfxVolume', ui: 'uiVolume', voice: 'voiceVolume',
};

class Runtime implements SoundRuntime {
  readonly mixer: WebMixer;
  readonly engine: Engine;
  frame: AudioFrame | null = null;
  private readonly trio: readonly [MusicPlugin, CombatPlugin, WorldPlugin];
  private readonly plugins: readonly AudioPlugin[];
  private pending: Omit<AudioFrame, 'app'> | null = null;
  private app: AppState = 'title';
  private readonly logged = new Set<string>();
  /** Scopes the runtime itself keeps (play, the region, dungeon, dream), by what holds them. */
  private playing = false;
  private region: Scope | null = null;
  private regionId: AudioFrame['region'] = null;
  private dungeon = false;

  constructor(manager: AudioManager) {
    const howler = Howler as unknown as { ctx?: AudioContext; masterGain?: GainNode; usingWebAudio?: boolean; autoSuspend: boolean };
    this.mixer = createMixer({
      ctx: () => (howler.usingWebAudio === false ? undefined : howler.ctx),
      howlerMaster: () => howler.masterGain,
      onAttach: () => {
        // The mixer suspends the context itself when hidden (§3.17); Howler's master stays at 1.
        howler.autoSuspend = false;
        manager.mixerAttached();
      },
      doc: typeof document === 'undefined' ? null : document,
    });
    const mem = typeof navigator === 'undefined' ? undefined : (navigator as { deviceMemory?: number }).deviceMemory;
    this.engine = new Engine(this.mixer, {
      play: (id, rate, gain, pos) => isSoundId(id) && manager.play(id, rate, gain, pos),
      preload: (ids) => manager.preload(ids.filter(isSoundId)),
    }, {
      formats: detectFormats(),
      base: `${import.meta.env.BASE_URL}assets/audio/`,
      fetch: lowFetch,
      media: typeof Audio === 'undefined' ? undefined : (url) => {
        const a = new Audio();
        a.src = url;
        return a;
      },
      lowMemory: mem !== undefined && mem <= 4,
    });
    bindLegacy(this, manager);
    // The title idle: boot sounds (menus, the title track) may download; decoding waits for the context.
    void this.engine.loadScope('boot');
    // A plugin reads rt.music when it is called, never while it is being built.
    const music = createMusic(this);
    this.trio = [music, createCombat(this), createWorld(this)];
    this.plugins = this.trio;
  }

  get music(): MusicPlugin {
    return this.trio[0];
  }

  get combat(): CombatPlugin {
    return this.trio[1];
  }

  get world(): WorldPlugin {
    return this.trio[2];
  }

  log(kind: 'music' | 'audio', what: string, data?: Record<string, unknown>): void {
    try {
      if (audioLogOn()) {
        // `?audiolog=1`: a transition `a→b` keeps its ends; anything else is `kind → what`.
        const arrow = what.indexOf('→');
        const reason = typeof data?.reason === 'string' ? data.reason : '';
        if (arrow > 0) audioLog(what.slice(0, arrow), what.slice(arrow + 1), reason, data);
        else audioLog(kind, what, reason, data);
      }
      if (QA_LOG_ENABLED) qaLog.add({ kind, tick: this.frame?.view.now, what: data ? `${what} ${JSON.stringify(data)}` : what });
      else if (import.meta.env.DEV && !this.logged.has(`${kind}:${what}`)) {
        this.logged.add(`${kind}:${what}`);
        console.debug(`[${kind}] ${what}`, data ?? '');
      }
    } catch {
      // Logging is optional too.
    }
  }

  attach(): boolean {
    const ok = guard(() => this.mixer.attach()) ?? false;
    if (ok) guard(() => this.engine.update());
    return ok;
  }

  onFrame(f: Omit<AudioFrame, 'app'>): void {
    this.pending = f;
  }

  onMix(app: AppState): void {
    this.app = app;
    if (!this.mixer.attached) guard(() => this.mixer.attach());
    const f = this.pending;
    if (f) {
      this.pending = null;
      const frame: AudioFrame = { ...f, app };
      this.frame = frame;
      guard(() => this.mixer.setListener(frame.camera.pos, frame.camera.fwd, frame.camera.up));
      guard(() => this.scopes(frame));
      for (const p of this.plugins) guard(() => p.frame?.(frame));
    }
    for (const p of this.plugins) guard(() => p.mix?.(app));
    guard(() => this.engine.update());
    guard(() => this.mixer.update());
  }

  /**
   * The scopes a play frame implies (§3.5): `play` from the first play frame (which is also when
   * late loads may start), the region the player stands in, and the dungeon. Boss scopes are the
   * music plugin's; dream follows dreamStart / dreamEnd.
   */
  private scopes(f: AudioFrame): void {
    if (!this.playing) {
      this.playing = true;
      this.engine.allowLateLoads();
      // `late` waits for `play`, so what the first minutes need is fetched first (budgets: play ≤ 2 MiB).
      void this.engine.loadScope('play').then(() => {
        if (this.playing) return this.engine.loadScope('late');
      });
    }
    // The scope string is built only when the region changes (no string per frame).
    if ((f.region ?? null) !== this.regionId) {
      this.regionId = f.region ?? null;
      const region: Scope | null = f.region ? `region:${f.region}` : null;
      if (this.region) this.engine.releaseScope(this.region, REGION_GRACE);
      if (region) void this.engine.loadScope(region);
      this.region = region;
    }
    const dungeon = f.mode === 'dungeon';
    if (dungeon !== this.dungeon) {
      if (dungeon) void this.engine.loadScope('dungeon');
      else this.engine.releaseScope('dungeon', SCOPE_GRACE);
      this.dungeon = dungeon;
    }
  }

  onEvent(view: ReadonlySimView, e: SimEvent, me: EntityId | null): void {
    if (e.type === 'dreamStart') guard(() => void this.engine.loadScope('dream'));
    else if (e.type === 'dreamEnd') guard(() => this.engine.releaseScope('dream', SCOPE_GRACE));
    const f = this.eventFrame(view, me);
    for (const p of this.plugins) guard(() => p.event?.(e, f));
  }

  onDungeon(view: ReadonlySimView, e: DungeonEvent): void {
    const f = this.eventFrame(view, this.frame?.me ?? null);
    for (const p of this.plugins) guard(() => p.dungeon?.(e, f));
  }

  hit(view: ReadonlySimView, e: HitEvent, me: EntityId | null): boolean {
    return guard(() => this.combat.hit(e, this.eventFrame(view, me))) ?? false;
  }

  gun(view: ReadonlySimView, e: GunAudioEvent, me: EntityId | null): void {
    guard(() => this.combat.gun(e, this.eventFrame(view, me)));
  }

  ui(kind: UiSound): void {
    guard(() => this.world.ui(kind));
  }

  title(): void {
    guard(() => this.music.title());
  }

  flyover(pos: Vec3Like | null): void {
    guard(() => (pos ? this.combat.flyoverCry(pos) : void this.engine.play('sfx_boss_drake_flyover')));
  }

  end(): void {
    for (const p of this.plugins) guard(() => p.end?.());
    this.pending = null;
    this.frame = null;
    // Quit: the session's scopes go (after their grace), and come back with the next Play.
    for (const s of ['play', 'late', 'dungeon', 'dream', this.region] as const) if (s) guard(() => this.engine.releaseScope(s, SCOPE_GRACE));
    this.playing = false;
    this.region = null;
    this.regionId = null;
    this.dungeon = false;
  }

  applySettings(s: AudioSettings): void {
    // Mute is separate from master (§9): the mixer's own switch when it has one, else master at 0.
    const m = this.mixer as WebMixer & { setMuted?(muted: boolean): void };
    const own = typeof m.setMuted === 'function';
    if (own) guard(() => m.setMuted!(!!s.muted));
    guard(() => this.mixer.setVolume('master', s.muted && !own ? 0 : s.masterVolume));
    for (const bus of BUSES) guard(() => this.mixer.setVolume(bus, s[VOLUME[bus]]));
    for (const p of this.plugins) guard(() => p.settings?.(s));
  }

  /**
   * The frame an event between frames sees: the last one, or (before the first frame of a session)
   * one with no player, no camera pose and nothing streamed.
   */
  private eventFrame(view: ReadonlySimView, me: EntityId | null): AudioFrame {
    const f = this.frame;
    if (f && f.view === view && f.me === me) return f;
    return f ? { ...f, view, me } : {
      view, me, player: null, playerView: null, dt: 0, app: this.app, mode: 'world',
      camera: { pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } }, cells: null, region: null,
    };
  }
}

const warned = new Set<string>();

/** Run one plugin call; an error is swallowed (audio is optional), shown once per message in dev, and gives undefined. */
function guard<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch (err) {
    if (import.meta.env.DEV) {
      const key = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      if (!warned.has(key)) {
        warned.add(key);
        console.warn('[audio]', err);
      }
    }
    return undefined;
  }
}

/** Build the runtime for this AudioManager. */
export function createRuntime(manager: AudioManager): SoundRuntime {
  return new Runtime(manager);
}
