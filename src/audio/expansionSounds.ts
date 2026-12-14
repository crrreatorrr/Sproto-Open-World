import { Howl } from 'howler';
import { EXPANSION_FILES } from '../assets/expansionFiles';
import { expansionSound, resolveExpansionAsset, type AmbienceBed, type ShippedSound } from '../content/expansionAssets';
import type { AudioManager, SoundId } from './AudioManager';
import type { ZoneId } from './zones';

/**
 * The Pacha expansion's sounds (content/expansionAssets.ts kind A) as an alias table: every `sfx_*`,
 * `mus_*`, `amb_*` and `vo_*` id plays the closest sound the game already ships, until its real file
 * is listed in EXPANSION_FILES (src/assets/expansionFiles.ts).
 */

/** The registry names shipped sounds without importing audio: this keeps the two lists in step at compile time. */
const shipped = (s: ShippedSound): SoundId => s;
const bed = (b: AmbienceBed): ZoneId => b;

/** What an id plays now. */
export type ExpansionSoundPlan =
  | { via: 'file'; base: string }
  | { via: 'sfx'; sound: SoundId; rate: number; volume: number }
  | { via: 'music'; base: string; rate: number }
  | { via: 'ambience'; zone: ZoneId };

/** How an expansion sound id plays: its file, or its placeholder. Null for an id that is not one. */
export function expansionSoundPlan(id: string, files: Readonly<Record<string, string>> = EXPANSION_FILES): ExpansionSoundPlan | null {
  const a = expansionSound(id);
  if (!a) return null;
  const r = resolveExpansionAsset(id, files);
  if (r?.source === 'file') return { via: 'file', base: r.file };
  const p = a.placeholder;
  if (p.via === 'sfx') return { via: 'sfx', sound: shipped(p.sound), rate: p.rate ?? 1, volume: p.volume ?? 1 };
  if (p.via === 'music') return { via: 'music', base: `audio/${p.track}`, rate: p.rate ?? 1 };
  return { via: 'ambience', zone: bed(p.bed) };
}

/**
 * Play an expansion one-shot (an `sfx_*` or `vo_*` id, or a sung `mus_*` sting) once. A music loop
 * or an ambience bed is not a one-shot: those return false here, and the caller hands their plan
 * (`expansionSoundPlan`) to the music or the ambience.
 */
export function playExpansionSound(audio: AudioManager, id: string, rate = 1, volume = 1): boolean {
  const plan = expansionSoundPlan(id);
  if (!plan) return false;
  if (plan.via === 'file') return playFile(audio, plan.base, rate, volume);
  if (plan.via === 'sfx') return audio.play(plan.sound, plan.rate * rate, plan.volume * volume);
  return false;
}

const FILES = new Map<string, Howl>();

/**
 * Unload the cached file Howls. AudioManager calls it when it rebuilds a closed audio context (the
 * hub hand-back): a Howl decoded in the old context cannot play in the new one. The next play loads
 * the file again.
 */
export function resetExpansionSounds(): void {
  for (const h of FILES.values()) {
    try {
      h.unload();
    } catch {
      // Audio is optional.
    }
  }
  FILES.clear();
}

/**
 * Play a real sound file by its path under public/assets, without its extension (the .webm and .m4a
 * are both tried), at the effects volume. Loaded on first play, and again once unloaded.
 */
function playFile(audio: AudioManager, base: string, rate: number, volume: number): boolean {
  try {
    let h = FILES.get(base);
    if (!h || h.state() === 'unloaded') {
      const src = `${import.meta.env.BASE_URL}assets/${base}`;
      h = new Howl({ src: [`${src}.webm`, `${src}.m4a`], preload: true });
      FILES.set(base, h);
    }
    const n = h.play();
    h.rate(rate, n);
    h.volume(0.5 * volume * audio.sfx, n);
    return true;
  } catch {
    // Audio is optional.
    return false;
  }
}
