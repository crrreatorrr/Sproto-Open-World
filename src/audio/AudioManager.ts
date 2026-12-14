import { Howl, Howler } from 'howler';
import type { AppState } from '../app/App';
import type { GunDef } from '../content/classes';
import { SPELLS } from '../content/spells';
import { isSoftPowerHit } from '../render/fx/powerSpark';
import type { DungeonEvent } from '../sim/dungeon/DungeonDirector';
import type { EntityId } from '../sim/entity';
import type { SimEvent } from '../sim/events';
import type { ReadonlySimView } from '../sim/view';
import { DEFAULT_SETTINGS, type Settings } from '../ui/settings';
import type { AudioFrame, AudioRuntime, AudioSettings, GunAudioEvent, HitEvent, PlayOptions, UiSound, Vec3Like } from './api';
import { playCritSfx, playDryFireSfx, playGunshot, playHitmarkerSfx, playReloadSfx } from './gunSfx';
import type { SoundRuntime } from './SoundRuntime';
import { browserUnlock } from './unlock';

/** Howler's globals this file touches (some are not in its typings). */
interface HowlerGlobals {
  ctx?: AudioContext | null;
  masterGain?: GainNode | null;
  usingWebAudio?: boolean;
  autoSuspend: boolean;
  autoUnlock?: boolean;
  /** Howler's one-time unlock: on a context not at 44.1 kHz it closes it and builds another. */
  _unlockAudio?: () => void;
}
const howler = (): HowlerGlobals => Howler as unknown as HowlerGlobals;

// Howler's own idle suspend (30 s with no Howl playing) would stop the mixer's voices too: the mixer
// suspends on a hidden tab itself (§3.17). Set before Howler can create its context.
try {
  howler().autoSuspend = false;
} catch {
  // Audio is optional.
}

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

// ---------------------------------------------------------------- ?audiolog=1
/** One `window.__audioLog` entry (AUDIO_SPEC §9): seconds since page load, the move and why. */
export interface AudioLogEntry { t: number; from: string; to: string; reason: string; data?: Record<string, unknown> }
const AUDIO_LOG_MAX = 2000;
let audioLogFlag: boolean | null = null;

/** The `?audiolog=1` log is on (the URL flag, in any build; never by default). */
export function audioLogOn(): boolean {
  if (audioLogFlag === null) {
    try {
      audioLogFlag = typeof location !== 'undefined' && new URLSearchParams(location.search).get('audiolog') === '1';
    } catch {
      audioLogFlag = false;
    }
  }
  return audioLogFlag;
}

/** Turn the log on or off (tests; the console). */
export function setAudioLog(on: boolean): void {
  audioLogFlag = on;
}

/** Keep an entry in `window.__audioLog` when `?audiolog=1` is on. Never throws. */
export function audioLog(from: string, to: string, reason: string, data?: Record<string, unknown>): void {
  if (!audioLogOn()) return;
  try {
    const g = globalThis as { __audioLog?: AudioLogEntry[] };
    const log = (g.__audioLog ??= []);
    const t = typeof performance !== 'undefined' ? Math.round(performance.now()) / 1000 : 0;
    log.push(data ? { t, from, to, reason, data } : { t, from, to, reason });
    if (log.length > AUDIO_LOG_MAX) log.splice(0, log.length - AUDIO_LOG_MAX);
  } catch {
    // Logging is optional.
  }
}

const warned = new Set<string>();
/** An error caught on the way to gameplay: shown once per place, in dev only. */
function warnOnce(where: string, err?: unknown): void {
  if (!import.meta.env.DEV || warned.has(where)) return;
  warned.add(where);
  try {
    console.warn(`[audio] ${where}`, err ?? '');
  } catch {
    // Logging is optional.
  }
}

/** Resume a context; a rejection (or an old browser's throw) is swallowed. */
function resumeCtx(ctx: AudioContext): void {
  try {
    const p = ctx.resume() as Promise<void> | undefined;
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    // Audio is optional.
  }
}

const pageHidden = (): boolean => typeof document !== 'undefined' && document.hidden;

/**
 * The facade App and Polish hold (docs/audio/SOUND_ARCHITECTURE.md §3.3): the legacy Howler sounds,
 * the player's volumes, and everything else forwarded to the sound runtime (audio/SoundRuntime.ts),
 * a deferred chunk `load()` fetches while the title shows. Before it has loaded, a hit, a menu move
 * and a gun still sound (the legacy sounds) and everything else is dropped. Sounds load lazily on
 * first play, so the title shell stays light; a sound that fails to load is noted once (dev) and
 * skipped after. Never throws: every method gameplay calls catches, notes the error once in dev and
 * returns a safe value. Nothing here is a clock gameplay may read.
 *
 * The context's life (§3.16, AUDIO_SPEC §9): gestures, pad presses and Play create and resume it
 * (`unlock`); a visible tab or a page back from the back-forward cache resumes it (`resume`); any
 * state but `'running'` counts as locked (iOS `'interrupted'` too). A context that ends up `'closed'`
 * (the hub took the page's audio) is silent until the next gesture, which builds a new one and a new
 * sound runtime in it. `navigator.audioSession` is never touched, so iOS's silent switch holds.
 */
export class AudioManager {
  private readonly howls = new Map<SoundId, Howl>();
  /** Legacy sounds asked for before the context existed: loaded on unlock. */
  private readonly deferred = new Set<SoundId>();
  /** Legacy sounds whose file failed to load: skipped, never retried per play. */
  private readonly broken = new Set<SoundId>();
  private readonly base = import.meta.env.BASE_URL + 'assets/audio/';
  /** The master volume Howler plays at before the mixer attaches (1 after: the mixer owns it). */
  volume = 1;
  /** The effects volume these sounds play at (0 while muted). Read by audio/expansionSounds.ts and the gun cues. */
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
  /** The context has run at least once (so the page has had a gesture): a resume without one may work. */
  private ran = false;
  /** The context state last seen (for the audio log). */
  private lastState = 'none';

  constructor() {
    try {
      // Gestures, pad presses, a visible tab and pageshow resume the context (§3.16).
      browserUnlock(() => this.unlock(), () => this.locked, (why) => this.resume(why));
    } catch (err) {
      warnOnce('unlock install', err);
    }
  }

  /** The sound runtime, once its chunk has loaded. */
  get runtime(): AudioRuntime | null {
    return this.rt;
  }

  /** The audio context is missing or not running (suspended, interrupted, closed): nothing is heard. */
  get locked(): boolean {
    try {
      const ctx = howler().ctx;
      const state: string = ctx ? ctx.state : 'none';
      if (state === 'running') this.ran = true;
      if (state !== this.lastState) {
        audioLog(`ctx:${this.lastState}`, `ctx:${state}`, 'statechange');
        this.lastState = state;
        // iOS (a call, Siri, an alarm): ask now; WebKit resumes it when the interruption ends.
        if (state === 'interrupted') this.resume('interrupted');
      }
      if (this.rt) return this.rt.mixer.locked;
      return state !== 'running';
    } catch {
      return true;
    }
  }

  /** Play a legacy sound; true if it was started (or queued until its file loads). `pos` is not used yet. */
  play(id: SoundId, rate = 1, volume = 1, _pos?: Vec3Like): boolean {
    try {
      if (this.broken.has(id)) return false;
      const h = this.howl(id);
      const n = h.play();
      h.rate(rate, n);
      h.volume(SOUNDS[id].volume * volume * this.sfx, n);
      return true;
    } catch (err) {
      warnOnce(`play ${id}`, err);
      return false;
    }
  }

  /** Play a sound by its manifest id. False only when it is unknown or was rejected. */
  cue(id: string, o?: PlayOptions): boolean {
    try {
      if (this.rt) return this.rt.engine.play(id, o) !== null;
      return isSoundId(id) && this.play(id, o?.rate, o?.gain, o?.pos);
    } catch (err) {
      warnOnce('cue', err);
      return false;
    }
  }

  /** presentHit's one sound, on the frame of the hit (the smoke test's QA 'sound' stamp). Synchronous. */
  hit(view: ReadonlySimView, e: HitEvent, me: EntityId | null): boolean {
    try {
      if (this.rt) return this.rt.hit(view, e, me);
      const c = legacyHitSound(e, me);
      return this.play(c.id, c.rate, c.volume);
    } catch (err) {
      warnOnce('hit', err);
      return false;
    }
  }

  /** One gun tick's sounds (SimWorld's GunTickEvent). */
  gun(view: ReadonlySimView, e: GunAudioEvent, me: EntityId | null): void {
    try {
      if (this.rt) this.rt.gun(view, e, me);
      else legacyGunSound(e, this.sfx);
    } catch (err) {
      warnOnce('gun', err);
    }
  }

  /** The Drake's far cry as it passes over the valley, `pos` high over the player (CombatPlugin.flyoverCry). */
  flyover(pos?: Vec3Like | null): void {
    try {
      if (this.rt) this.rt.flyover(pos ?? null);
      else this.play('bossSlam', 0.5, 0.35);
    } catch (err) {
      warnOnce('flyover', err);
    }
  }

  /** Every SimEvent of a tick, after App drew it. */
  event(view: ReadonlySimView, e: SimEvent, me: EntityId | null): void {
    try {
      this.rt?.onEvent(view, e, me);
    } catch (err) {
      warnOnce('event', err);
    }
  }

  /** A dungeon event (dungeon mode). */
  dungeon(view: ReadonlySimView, e: DungeonEvent): void {
    try {
      this.rt?.onDungeon(view, e);
    } catch (err) {
      warnOnce('dungeon', err);
    }
  }

  /** Once per play frame (Polish.frame). */
  frame(f: Omit<AudioFrame, 'app'>): void {
    this.atTitle = false;
    try {
      this.rt?.onFrame(f);
    } catch (err) {
      warnOnce('frame', err);
    }
  }

  /** Every rendered frame, in every app state (Polish.mix). */
  mix(app: AppState): void {
    try {
      this.rt?.onMix(app);
    } catch (err) {
      warnOnce('mix', err);
    }
  }

  /** A menu sound. */
  ui(kind: UiSound): void {
    try {
      if (this.rt) return this.rt.ui(kind);
      const c = legacyUiSound(kind);
      if (c) this.play(c.id, c.rate, c.volume);
    } catch (err) {
      warnOnce('ui', err);
    }
  }

  /** Apply the player's settings (at boot, and on every change). Mute is separate from master (§9). */
  applySettings(s: Settings): void {
    try {
      this.settings = pick(s);
      this.sfx = s.muted ? 0 : s.sfxVolume;
      this.syncHowler();
      this.rt?.applySettings(this.settings);
    } catch (err) {
      warnOnce('applySettings', err);
    }
  }

  /** The title is showing. */
  title(): void {
    this.atTitle = true;
    try {
      this.rt?.title();
    } catch (err) {
      warnOnce('title', err);
    }
  }

  /** Quit to the title: loops stop, holds drop. */
  end(): void {
    try {
      this.rt?.end();
    } catch (err) {
      warnOnce('end', err);
    }
  }

  /**
   * A gesture, a pad press, Play or Continue (§3.16): make sure Howler's context exists (this is the
   * one place it is created besides Howler's own first sound), building a new one (and a new sound
   * runtime) if the old one was closed; attach the mixer if the runtime has loaded; and resume the
   * context from any state but running. Never before a gesture: nothing calls this at boot.
   */
  unlock(): void {
    try {
      const h = howler();
      void this.locked; // notes the state for ?audiolog=1
      if (h.ctx && (h.ctx.state as string) === 'closed') this.revive();
      if (!h.ctx && h.usingWebAudio !== false) Howler.volume(this.mixed ? 1 : this.masterGoal());
      // Howler's first Howl runs its unlock, which replaces a context that is not at 44.1 kHz (most
      // desktops run at 48 kHz) with a new one. Run it now, before the mixer attaches, so the mixer
      // never builds its graph on a context Howler is about to close.
      if (h.ctx && h.autoUnlock) h._unlockAudio?.();
      this.rt?.attach();
      if (this.deferred.size && h.ctx) {
        const ids = [...this.deferred];
        this.deferred.clear();
        this.preload(ids);
      }
      const ctx = h.ctx;
      const state = ctx ? (ctx.state as string) : 'none';
      if (ctx && state !== 'running' && state !== 'closed' && !pageHidden()) {
        audioLog(`ctx:${state}`, 'resume', 'gesture');
        resumeCtx(ctx);
      }
      void this.locked;
    } catch (err) {
      warnOnce('unlock', err);
    }
  }

  /**
   * Outside a gesture (the tab is visible again, the page came back from the back-forward cache, or
   * iOS interrupted it):
   * resume a context that has run before and is not running now (suspended or iOS's interrupted).
   * Never creates one, and leaves a closed one to the next gesture; one that never ran waits for a
   * gesture too (resuming it now would only earn the browser's autoplay warning).
   */
  resume(why: 'visible' | 'pageshow' | 'interrupted' = 'visible'): void {
    try {
      const ctx = howler().ctx;
      if (!ctx || !this.ran || pageHidden()) return;
      const state = ctx.state as string;
      if (state === 'running' || state === 'closed') return;
      audioLog(`ctx:${state}`, 'resume', why);
      resumeCtx(ctx);
    } catch (err) {
      warnOnce('resume', err);
    }
  }

  /** The runtime's mixer has built its graph: the master volume moves onto it (§3.1). */
  mixerAttached(): void {
    this.mixed = true;
    try {
      this.volume = 1;
      Howler.volume(1);
      this.rt?.applySettings(this.settings);
    } catch (err) {
      warnOnce('mixerAttached', err);
    }
  }

  /** Fetch the sound runtime's chunk (once; one retry on failure). Never rejects. */
  load(): Promise<void> {
    try {
      this.loading ??= (async () => {
        for (let attempt = 0; attempt < 2 && !this.rt; attempt++) {
          try {
            const m = await import('./SoundRuntime');
            if (this.rt) return;
            const rt = m.createRuntime(this);
            this.rt = rt;
            rt.applySettings(this.settings);
            if (this.atTitle) rt.title();
          } catch (err) {
            // Audio is optional: the legacy sounds carry on.
            warnOnce('load', err);
          }
        }
      })();
      return this.loading;
    } catch (err) {
      warnOnce('load', err);
      return Promise.resolve();
    }
  }

  /**
   * Start loading sounds now (entering play, or the runtime's boot scope at the title), so the first
   * hit isn't the one that waits. A Howl creates Howler's context, so before the first gesture the
   * ids wait for `unlock()` (no autoplay warning at boot, §3.16).
   */
  preload(ids: readonly SoundId[]): void {
    try {
      if (!howler().ctx) {
        for (const id of ids) this.deferred.add(id);
        return;
      }
    } catch (err) {
      warnOnce('preload', err);
      return;
    }
    for (const id of ids) {
      try {
        if (!this.broken.has(id)) this.howl(id);
      } catch (err) {
        warnOnce('preload', err);
      }
    }
  }

  /**
   * Howler's context was closed under us (the hub took the page's audio, or the browser closed it).
   * Inside this gesture: drop the runtime (its mixer and voices live in the dead context) and the
   * legacy Howls, let Howler build a new context, and load a new runtime into it. Until the next
   * gesture everything was simply silent.
   */
  private revive(): void {
    audioLog('ctx:closed', 'ctx:new', 'revive');
    const old = this.rt;
    this.rt = null;
    this.loading = null;
    this.mixed = false;
    if (old) {
      try {
        old.engine.stopAll(undefined, 0);
      } catch {
        // The old graph is gone anyway.
      }
      try {
        old.end();
      } catch {
        // The old graph is gone anyway.
      }
    }
    for (const h of this.howls.values()) {
      try {
        h.unload();
      } catch {
        // Already gone.
      }
    }
    this.howls.clear();
    const h = howler();
    // Unload every other Howl too (ours and the expansion placeholders', which rebuild themselves once
    // 'unloaded'), with the dead context detached first so Howler.unload does not close() it again
    // (a rejected promise on a closed context).
    h.ctx = null;
    h.masterGain = null;
    try {
      Howler.unload();
    } catch {
      // Already gone.
    }
    // Howler builds a new context (and master gain) at the volume it should play at.
    Howler.volume(this.masterGoal());
    if (old) void this.load();
  }

  private howl(id: SoundId): Howl {
    let h = this.howls.get(id);
    if (!h) {
      h = new Howl({
        src: [`${this.base}${id}.webm`, `${this.base}${id}.m4a`], volume: SOUNDS[id].volume, preload: true,
        onloaderror: (_n, err) => {
          // Once, never per play: later plays of this id are skipped.
          this.broken.add(id);
          warnOnce(`load ${id}`, err);
        },
      });
      this.howls.set(id, h);
      // A first Howl may have just created Howler's context, at Howler's default volume.
      this.syncHowler();
    }
    return h;
  }

  /** What Howler's master should be before the mixer attaches: 0 muted, else the master slider. */
  private masterGoal(): number {
    return this.settings.muted ? 0 : this.settings.masterVolume;
  }

  /**
   * Before the mixer attaches, Howler's master is the master volume. Only once Howler's context
   * exists: Howler.volume() creates it, and that waits for a gesture (§3.16).
   */
  private syncHowler(): void {
    if (this.mixed || !howler().ctx) return;
    const v = this.masterGoal();
    this.volume = v;
    if (Howler.volume() !== v) Howler.volume(v);
  }

  /** A gun class's shot (synthesized, like Sproto Shooter's). */
  gunshot(type: GunDef['type'], volume = 1): void {
    try {
      playGunshot(type, this.sfx * volume);
    } catch (err) {
      warnOnce('gunshot', err);
    }
  }
}

// ---------------------------------------------------------------- before the runtime loads
/** A legacy sound call: the id, its rate and its volume. */
interface LegacyCall { id: SoundId; rate: number; volume: number }

/** presentHit's one sound before the runtime: hurt, a spell's bolt, a heavy blow or a clash. */
function legacyHitSound(e: HitEvent, me: EntityId | null): LegacyCall {
  const hurt = e.target === me;
  const spell = e.move in SPELLS;
  const soft = isSoftPowerHit(e.move);
  // Resisted hits sound dull (plan §4.6), weak and critical ones bright.
  const rate = e.affinity === 'resist' ? 0.7 : e.affinity === 'weak' ? 1.12 : e.crit ? 1.2 : 0.95 + Math.random() * 0.1;
  return { id: hurt ? 'hurt' : spell ? 'boltHit' : e.heavy ? 'pillarHit' : 'clash', rate: hurt ? 1 : rate, volume: soft ? 0.35 : 1 };
}

/** The menus' sounds before the runtime (null: silent). */
function legacyUiSound(kind: UiSound): LegacyCall | null {
  switch (kind) {
    case 'move':
    case 'tab':
    case 'adjust':
      return { id: 'uiHover', rate: 1, volume: 1 };
    case 'confirm':
      return { id: 'uiClick', rate: 1, volume: 1 };
    case 'back':
      return { id: 'uiClick', rate: 0.8, volume: 0.7 };
    default:
      return null;
  }
}

/** A gun tick's synth sounds before the runtime, at the effects volume `vol`. */
function legacyGunSound(e: GunAudioEvent, vol: number): void {
  if (e.fired) playGunshot(e.gunType, vol);
  if (e.hit) {
    if (e.crit) playCritSfx(vol);
    else playHitmarkerSfx(vol);
  }
  if (e.dryFire) playDryFireSfx(vol);
  if (e.reloadStarted) playReloadSfx(vol, 'start');
  if (e.reloadCompleted) playReloadSfx(vol, 'end');
}

/** A legacy sound's id. */
export const isSoundId = (id: string): id is SoundId => Object.prototype.hasOwnProperty.call(SOUNDS, id);

/** The legacy sounds' ids (core.json's entries; tests check the two agree). */
export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];

const pick = (s: Settings): AudioSettings => ({
  masterVolume: s.masterVolume, musicVolume: s.musicVolume, sfxVolume: s.sfxVolume,
  ambienceVolume: s.ambienceVolume, uiVolume: s.uiVolume, voiceVolume: s.voiceVolume,
  muted: s.muted, flash: s.flash,
});
