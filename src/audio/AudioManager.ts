import { Howl, Howler } from 'howler';
import type { AppState } from '../app/App';
import type { GunDef } from '../content/classes';
import type { DungeonEvent } from '../sim/dungeon/DungeonDirector';
import type { EntityId } from '../sim/entity';
import type { SimEvent } from '../sim/events';
import type { ReadonlySimView } from '../sim/view';
import { DEFAULT_SETTINGS, type Settings } from '../ui/settings';
import type { AudioFrame, AudioRuntime, AudioSettings, GunAudioEvent, HitEvent, PlayOptions, UiSound, Vec3Like } from './api';
import { playGunshot } from './gunSfx';
import { legacyGunSound, legacyHitSound, legacyUiSound } from './legacy';
import type { SoundRuntime } from './SoundRuntime';
import { browserUnlock } from './unlock';

/** Sounds by id; files are Opus (.webm) with an AAC (.m4a) fallback, from tools/import-sibling-assets.mjs. */
const SOUNDS = {
  uiClick: { volume: 0.5 },
  uiHover: { volume: 0.25 },
  dodge: { volume: 0.5 },
  clash: { volume: 0.6 },
  hurt: { volume: 0.6 },
  // Combat (M1a): guards, swings, heavy impacts, lock-on, telegraphs, death.
  shieldBlock: { volume: 0.6 },
  shieldPerfect: { volume: 0.75 },
  shieldUp: { volume: 0.45 },
  boltCast: { volume: 0.35 },
  noMana: { volume: 0.4 },
  rugWhoosh: { volume: 0.45 },
  carpetWhoosh: { volume: 0.55 },
  lockBeep: { volume: 0.35 },
  stunCharge: { volume: 0.7 },
  bossSlam: { volume: 0.7 },
  pillarHit: { volume: 0.65 },
  roundLose: { volume: 0.6 },
  // Spells (M1b): an arcane hit and Blast's explosion.
  boltHit: { volume: 0.5 },
  blastExplode: { volume: 0.7 },
  // Polish (M6): boss cues, stings, statuses and staggers.
  bossRoar: { volume: 0.7 },
  bossRise: { volume: 0.6 },
  victory: { volume: 0.6 },
  defeat: { volume: 0.5 },
  roundWin: { volume: 0.55 },
  spellLearned: { volume: 0.55 },
  ultReady: { volume: 0.45 },
  ticketPickup: { volume: 0.4 },
  lifePackPickup: { volume: 0.45 },
  fireBurn: { volume: 0.4 },
  stunHit: { volume: 0.55 },
  fizzle: { volume: 0.4 },
  pillarCrumble: { volume: 0.55 },
} as const;
export type SoundId = keyof typeof SOUNDS;

/**
 * The facade App and Polish hold (docs/audio/SOUND_ARCHITECTURE.md §3.3): the legacy Howler sounds,
 * the player's volumes, and everything else forwarded to the sound runtime (audio/SoundRuntime.ts),
 * a deferred chunk `load()` fetches while the title shows. Before it has loaded, a hit, a menu move
 * and a gun still sound (the legacy sounds) and everything else is dropped. Sounds load lazily on
 * first play, so the title shell stays light; a sound that fails to load is skipped silently. Never
 * throws: audio is never allowed to break the game.
 */
export class AudioManager {
  private readonly howls = new Map<SoundId, Howl>();
  private readonly base = import.meta.env.BASE_URL + 'assets/audio/';
  /** The master volume (everything), and the effects volume (these sounds). */
  volume = 1;
  /** Read by audio/expansionSounds.ts, which plays the expansion's own sound files. */
  sfx = 1;
  /**
   * Plays a Pacha expansion sound by id (content/expansionAssets.ts kind A) from the deferred
   * placeholder chunk; set by Polish, which may reach that chunk. The sound runtime must not import
   * it (tests/architecture-placeholders.test.ts).
   */
  expansionSound: ((id: string) => boolean) | null = null;
  /** The player's volumes, as last applied. */
  settings: AudioSettings = pick(DEFAULT_SETTINGS);
  private rt: SoundRuntime | null = null;
  private loading: Promise<void> | null = null;
  /** The title is showing (title() since the last play frame): the runtime hears it once loaded. */
  private atTitle = false;
  /** The sound runtime's mixer owns the master volume (Howler's stays 1). */
  private mixed = false;

  constructor() {
    try {
      // Gestures and pad presses resume the context (§3.16); it stops listening once it runs.
      browserUnlock(() => this.unlock(), () => this.locked);
    } catch {
      // Audio is optional.
    }
  }

  /** The sound runtime, once its chunk has loaded. */
  get runtime(): AudioRuntime | null {
    return this.rt;
  }

  /** The audio context is missing or not running: nothing is heard yet. */
  get locked(): boolean {
    try {
      if (this.rt) return this.rt.mixer.locked;
      const ctx = Howler.ctx as AudioContext | undefined;
      return !ctx || ctx.state !== 'running';
    } catch {
      return true;
    }
  }

  /** Play a legacy sound; true if it was started (or queued until its file loads). `pos` is not used yet. */
  play(id: SoundId, rate = 1, volume = 1, _pos?: Vec3Like): boolean {
    try {
      const h = this.howl(id);
      const n = h.play();
      h.rate(rate, n);
      h.volume(SOUNDS[id].volume * volume * this.sfx, n);
      return true;
    } catch {
      // Audio is optional.
      return false;
    }
  }

  /** Play a sound by its manifest id. False only when it is unknown or was rejected. */
  cue(id: string, o?: PlayOptions): boolean {
    try {
      if (this.rt) return this.rt.engine.play(id, o) !== null;
      return isSoundId(id) && this.play(id, o?.rate, o?.gain, o?.pos);
    } catch {
      return false;
    }
  }

  /** presentHit's one sound, on the frame of the hit (the smoke test's QA 'sound' stamp). */
  hit(view: ReadonlySimView, e: HitEvent, me: EntityId | null): boolean {
    try {
      if (this.rt) return this.rt.hit(view, e, me);
      const c = legacyHitSound(view, e, me);
      return this.play(c.id, c.rate, c.volume);
    } catch {
      return false;
    }
  }

  /** One gun tick's sounds (SimWorld's GunTickEvent). */
  gun(view: ReadonlySimView, e: GunAudioEvent, me: EntityId | null): void {
    try {
      if (this.rt) this.rt.gun(view, e, me);
      else legacyGunSound(e, this.sfx);
    } catch {
      // Audio is optional.
    }
  }

  /** Every SimEvent of a tick, after App drew it. */
  event(view: ReadonlySimView, e: SimEvent, me: EntityId | null): void {
    try {
      this.rt?.onEvent(view, e, me);
    } catch {
      // Audio is optional.
    }
  }

  /** A dungeon event (dungeon mode). */
  dungeon(view: ReadonlySimView, e: DungeonEvent): void {
    try {
      this.rt?.onDungeon(view, e);
    } catch {
      // Audio is optional.
    }
  }

  /** Once per play frame (Polish.frame). */
  frame(f: Omit<AudioFrame, 'app'>): void {
    this.atTitle = false;
    try {
      this.rt?.onFrame(f);
    } catch {
      // Audio is optional.
    }
  }

  /** Every rendered frame, in every app state (Polish.mix). */
  mix(app: AppState): void {
    try {
      this.rt?.onMix(app);
    } catch {
      // Audio is optional.
    }
  }

  /** A menu sound. */
  ui(kind: UiSound): void {
    try {
      if (this.rt) return this.rt.ui(kind);
      const c = legacyUiSound(kind);
      if (c) this.play(c.id, c.rate, c.volume);
    } catch {
      // Audio is optional.
    }
  }

  /** Apply the player's settings (at boot, and on every change). */
  applySettings(s: Settings): void {
    this.settings = pick(s);
    this.setMaster(s.masterVolume);
    this.setEffects(s.sfxVolume);
    try {
      this.rt?.applySettings(this.settings);
    } catch {
      // Audio is optional.
    }
  }

  /** The title is showing. */
  title(): void {
    this.atTitle = true;
    try {
      this.rt?.title();
    } catch {
      // Audio is optional.
    }
  }

  /** Quit to the title: loops stop, holds drop. */
  end(): void {
    try {
      this.rt?.end();
    } catch {
      // Audio is optional.
    }
  }

  /**
   * Play, Continue or any gesture (§3.16): make sure Howler's context exists (this is the one place
   * it is created besides Howler's own first sound), attach the mixer if the runtime has loaded, and
   * resume the context. Never before a gesture: nothing calls this at boot.
   */
  unlock(): void {
    try {
      const h = Howler as unknown as { ctx?: AudioContext; usingWebAudio?: boolean };
      if (!h.ctx && h.usingWebAudio !== false) Howler.volume(Howler.volume());
      this.rt?.attach();
      const ctx = h.ctx;
      const hidden = typeof document !== 'undefined' && document.hidden;
      if (ctx && ctx.state === 'suspended' && !hidden) void ctx.resume().catch(() => {});
    } catch {
      // Audio is optional.
    }
  }

  /** The runtime's mixer has built its graph: the master volume moves onto it (§3.1). */
  mixerAttached(): void {
    this.mixed = true;
    try {
      this.volume = 1;
      Howler.volume(1);
      this.rt?.applySettings(this.settings);
    } catch {
      // Audio is optional.
    }
  }

  /** Fetch the sound runtime's chunk (once; one retry on failure). Never rejects. */
  load(): Promise<void> {
    this.loading ??= (async () => {
      for (let attempt = 0; attempt < 2 && !this.rt; attempt++) {
        try {
          const m = await import('./SoundRuntime');
          this.rt = m.createRuntime(this);
          this.rt.applySettings(this.settings);
          if (this.atTitle) this.rt.title();
        } catch {
          // Audio is optional: the legacy sounds carry on.
        }
      }
    })();
    return this.loading;
  }

  /** Start loading sounds now (entering play), so the first hit isn't the one that waits. */
  preload(ids: readonly SoundId[]): void {
    for (const id of ids) {
      try {
        this.howl(id);
      } catch {
        // Audio is optional.
      }
    }
  }

  private howl(id: SoundId): Howl {
    let h = this.howls.get(id);
    if (!h) {
      h = new Howl({ src: [`${this.base}${id}.webm`, `${this.base}${id}.m4a`], volume: SOUNDS[id].volume, preload: true });
      this.howls.set(id, h);
    }
    return h;
  }

  private setMaster(v: number): void {
    // Once the mixer is attached it applies the master volume (applySettings forwards it there).
    if (this.mixed) return;
    // Left alone at full volume, so the audio context still waits for the first sound.
    if (v === this.volume) return;
    this.volume = v;
    Howler.volume(v);
  }

  private setEffects(v: number): void {
    this.sfx = v;
  }

  /** A gun class's shot (synthesized, like Sproto Shooter's). */
  gunshot(type: GunDef['type'], volume = 1): void {
    playGunshot(type, this.sfx * volume);
  }
}

/** A legacy sound's id. */
export const isSoundId = (id: string): id is SoundId => Object.prototype.hasOwnProperty.call(SOUNDS, id);

/** The legacy sounds' ids (core.json's entries; tests check the two agree). */
export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];

const pick = (s: Settings): AudioSettings => ({
  masterVolume: s.masterVolume, musicVolume: s.musicVolume, sfxVolume: s.sfxVolume,
  ambienceVolume: s.ambienceVolume, uiVolume: s.uiVolume, voiceVolume: s.voiceVolume,
});
