/**
 * The sound runtime (docs/audio/SOUND_ARCHITECTURE.md §3.2): the deferred chunk `SoundRuntime-*`
 * that AudioManager.load() fetches while the title shows. It builds the mixer and the engine, then
 * the three plugins (music, combat, world), and hands them each frame and each event. Every plugin
 * call is caught on its own: an error drops that call, never the game.
 */
import type { AppState } from '../app/App';
import { QA_LOG_ENABLED, qaLog } from '../debug/qaLog';
import type { DungeonEvent } from '../sim/dungeon/DungeonDirector';
import type { EntityId } from '../sim/entity';
import type { SimEvent } from '../sim/events';
import type { ReadonlySimView } from '../sim/view';
import {
  BUSES, type AudioFrame, type AudioPlugin, type AudioRuntime, type AudioSettings, type CombatPlugin,
  type GunAudioEvent, type HitEvent, type MusicPlugin, type UiSound, type WorldPlugin,
} from './api';
import { isSoundId, type AudioManager } from './AudioManager';
import { createCombat } from './cues';
import { createMixer, type LegacyMixer } from './engine/Mixer';
import { LegacyEngine } from './engine/SoundEngine';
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
  applySettings(s: AudioSettings): void;
}

const VOLUME: Record<(typeof BUSES)[number], keyof AudioSettings> = {
  music: 'musicVolume', ambience: 'ambienceVolume', sfx: 'sfxVolume', ui: 'uiVolume', voice: 'voiceVolume',
};

class Runtime implements SoundRuntime {
  readonly mixer: LegacyMixer;
  readonly engine: LegacyEngine;
  frame: AudioFrame | null = null;
  private readonly trio: readonly [MusicPlugin, CombatPlugin, WorldPlugin];
  private readonly plugins: readonly AudioPlugin[];
  private pending: Omit<AudioFrame, 'app'> | null = null;
  private app: AppState = 'title';
  private readonly logged = new Set<string>();

  constructor(manager: AudioManager) {
    this.mixer = createMixer();
    this.engine = new LegacyEngine(this.mixer, {
      play: (id, rate, gain, pos) => isSoundId(id) && manager.play(id, rate, gain, pos),
      preload: (ids) => manager.preload(ids.filter(isSoundId)),
    });
    bindLegacy(this, manager);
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
      if (QA_LOG_ENABLED) qaLog.add({ kind, tick: this.frame?.view.now, what: data ? `${what} ${JSON.stringify(data)}` : what });
      else if (import.meta.env.DEV && !this.logged.has(`${kind}:${what}`)) {
        this.logged.add(`${kind}:${what}`);
        console.debug(`[${kind}] ${what}`, data ?? '');
      }
    } catch {
      // Logging is optional too.
    }
  }

  onFrame(f: Omit<AudioFrame, 'app'>): void {
    this.pending = f;
  }

  onMix(app: AppState): void {
    this.app = app;
    const f = this.pending;
    if (f) {
      this.pending = null;
      const frame: AudioFrame = { ...f, app };
      this.frame = frame;
      this.mixer.setListener(frame.camera.pos, frame.camera.fwd, frame.camera.up);
      for (const p of this.plugins) guard(() => p.frame?.(frame));
    }
    for (const p of this.plugins) guard(() => p.mix?.(app));
  }

  onEvent(view: ReadonlySimView, e: SimEvent, me: EntityId | null): void {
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

  end(): void {
    for (const p of this.plugins) guard(() => p.end?.());
    this.pending = null;
    this.frame = null;
  }

  applySettings(s: AudioSettings): void {
    this.mixer.setVolume('master', s.masterVolume);
    for (const bus of BUSES) this.mixer.setVolume(bus, s[VOLUME[bus]]);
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

/** Run one plugin call; an error is swallowed (audio is optional) and gives undefined. */
function guard<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[audio]', err);
    return undefined;
  }
}

/** Build the runtime for this AudioManager. */
export function createRuntime(manager: AudioManager): SoundRuntime {
  return new Runtime(manager);
}
