import type { Company } from '../net/presence/room';
import type { QualityChoice } from '../render/autoQuality';

/** How much of an effect to show, for motion sensitivity. */
export type MotionLevel = 'full' | 'reduced' | 'off';

/** Player settings (not controls; see input/controlPrefs.ts), saved in localStorage `sow.settings`. */
export interface Settings {
  /** Mouse look multiplier. */
  mouseSensitivity: number;
  /** Right-stick look multiplier. */
  padSensitivity: number;
  /** Look multiplier for a finger dragged across the screen. */
  touchSensitivity: number;
  invertY: boolean;
  rumble: boolean;
  /** Camera shake. */
  shake: MotionLevel;
  /** Screen flashes, impact flashes and the white flash on a struck body. */
  flash: MotionLevel;
  /**
   * `auto` goes by the device (render/autoQuality.ts `deviceQuality`). Saves from before `auto` always
   * held a level, chosen or not, and it is kept, but for High on a touch device (`savedQuality`).
   */
  quality: QualityChoice;
  /** Volumes, 0..1. */
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
  /** Menu sounds (docs/audio/SOUND_ARCHITECTURE.md §3.15). */
  uiVolume: number;
  /**
   * Spoken lines. Kept and saved, but off the settings screen until the game has a voice line: the
   * voice bus carries nothing yet (settingsRows.ts).
   */
  voiceVolume: number;
  /**
   * Mutes all sound without touching the volumes (AUDIO_SPEC §9: separate from master). M in play,
   * or Settings → Audio → Mute with the pad.
   */
  muted: boolean;
  /** Instanced grass around the player (off for slower machines). */
  grass: boolean;
  /** Other players: who sees whom, or no line to them at all. Shown where the hub has them (settingsRows.ts). */
  others: Company;
}

export const SETTINGS_KEY = 'sow.settings';

export const DEFAULT_SETTINGS: Settings = {
  mouseSensitivity: 1, padSensitivity: 1, touchSensitivity: 1, invertY: false, rumble: true,
  shake: 'full', flash: 'full', quality: 'auto', grass: true,
  masterVolume: 1, musicVolume: 0.7, sfxVolume: 1, ambienceVolume: 0.7, uiVolume: 0.8, voiceVolume: 1, muted: false,
  others: 'everyone',
};

function mediaMatches(query: string): boolean {
  try {
    return globalThis.matchMedia?.(query).matches ?? false;
  } catch {
    return false;
  }
}

/** The system asks for less motion (macOS, iOS, Windows and Android each have the setting). */
const reducedMotion = (): boolean => mediaMatches('(prefers-reduced-motion: reduce)');

/** What a setting never chosen starts at: the defaults, with softer shake and flashes where the system asks for less motion. */
const startingSettings = (): Settings => ({ ...DEFAULT_SETTINGS, ...(reducedMotion() ? { shake: 'reduced', flash: 'reduced' } : {}) });

/** The strength a motion level leaves of an effect. */
export const motionScale = (level: MotionLevel): number => (level === 'full' ? 1 : level === 'reduced' ? 0.4 : 0);

const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const MOTION: readonly MotionLevel[] = ['full', 'reduced', 'off'];
const QUALITIES: readonly QualityChoice[] = ['auto', 'low', 'medium', 'high'];
const COMPANIES: readonly Company[] = ['everyone', 'friends', 'off'];

/**
 * The quality in a save. Before `auto`, any change to any setting saved the default High with it, and a
 * phone would stay there. So on a touch device High is read as `auto` in a save that old, which is one
 * without `touchSensitivity`: the two settings came together. On a computer `auto` is nearly always High.
 */
function savedQuality(r: Partial<Record<keyof Settings, unknown>>, d: QualityChoice): QualityChoice {
  if (r.quality === 'high' && r.touchSensitivity === undefined && mediaMatches('(pointer: coarse)')) return 'auto';
  return oneOf(r.quality, QUALITIES, d);
}

export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const d = startingSettings();
  // Older saves held one on/off switch for both shake and flashes.
  const legacy = typeof r.shake === 'boolean' ? (r.shake ? 'full' : 'off') : undefined;
  return {
    mouseSensitivity: clamp(r.mouseSensitivity, 0.2, 3, d.mouseSensitivity),
    padSensitivity: clamp(r.padSensitivity, 0.2, 3, d.padSensitivity),
    touchSensitivity: clamp(r.touchSensitivity, 0.2, 3, d.touchSensitivity),
    invertY: typeof r.invertY === 'boolean' ? r.invertY : d.invertY,
    rumble: typeof r.rumble === 'boolean' ? r.rumble : d.rumble,
    shake: oneOf(legacy ?? r.shake, MOTION, d.shake),
    flash: oneOf(r.flash ?? legacy, MOTION, d.flash),
    quality: savedQuality(r, d.quality),
    masterVolume: clamp(r.masterVolume, 0, 1, d.masterVolume),
    musicVolume: clamp(r.musicVolume, 0, 1, d.musicVolume),
    sfxVolume: clamp(r.sfxVolume, 0, 1, d.sfxVolume),
    ambienceVolume: clamp(r.ambienceVolume, 0, 1, d.ambienceVolume),
    uiVolume: clamp(r.uiVolume, 0, 1, d.uiVolume),
    voiceVolume: clamp(r.voiceVolume, 0, 1, d.voiceVolume),
    muted: typeof r.muted === 'boolean' ? r.muted : d.muted,
    grass: typeof r.grass === 'boolean' ? r.grass : d.grass,
    others: oneOf(r.others, COMPANIES, d.others),
  };
}

export function loadSettings(): Settings {
  try {
    const raw = globalThis.localStorage?.getItem(SETTINGS_KEY);
    if (raw) return sanitizeSettings(JSON.parse(raw));
  } catch {
    // Blocked storage or a broken value: defaults.
  }
  return startingSettings();
}

export function saveSettings(s: Settings): void {
  try {
    globalThis.localStorage?.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // Not critical: the change still applies for this visit.
  }
}
