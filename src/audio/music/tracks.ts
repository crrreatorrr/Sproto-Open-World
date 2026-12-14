/**
 * Track maps (docs/audio/SOUND_ARCHITECTURE.md §3.8). Every key maps to a chain of manifest ids: the
 * first one whose file exists (status `new`, or a legacy `existing` file) plays. A planned id is
 * skipped, so a theme that has not been generated yet falls back down its chain, and plays itself
 * with no code change once its manifest entry turns `new`.
 */
import { regionAt, type RegionId } from '../../content/world/regions';
import type { AudioFrame, BossFamily, SoundDef, SoundEngine } from '../api';

export const MENU_TRACKS: readonly string[] = ['mus_title'];

/** Explore music by region. The Willowrun's track also plays in the Veilfalls, the Rootdeep's in dungeons. */
export const REGION_TRACKS: Readonly<Record<RegionId, readonly string[]>> = {
  sproutvale: ['mus_explore_sproutvale'],
  town: ['mus_town_bellmere'],
  zen: ['mus_explore_maple'],
  river: ['mus_explore_willowrun'],
  waterfalls: ['mus_explore_willowrun'],
  mountains: ['mus_explore_frostspine'],
  rootdeep: ['mus_dungeon_rootdeep'],
  pacha: ['mus_pacha', 'mus_explore_maple'],
};
export const DUNGEON_TRACKS: readonly string[] = ['mus_dungeon_rootdeep'];
/** Anywhere unmapped (the yard, the wave sandbox). */
export const DEFAULT_TRACKS: readonly string[] = ['mus_explore_sproutvale'];
/** The dream layer's own track. Without it the region track plays slowed and low-passed. */
export const DREAM_TRACKS: readonly string[] = ['mus_dream'];
export const DREAM_RATE = 0.94;
export const DREAM_LOWPASS = 2200;
/** Lucidity below this adds a darker low-pass. */
export const LUCID_LOW = 30;
export const DREAM_LUCID_LOWPASS = 1500;

export const COMBAT_TRACKS: readonly string[] = ['mus_combat', 'musicBattle'];
export const PACHA_COMBAT_TRACKS: readonly string[] = ['mus_pacha_combat', 'mus_combat', 'musicBattle'];

/** The legacy fight loop: the boss fallback while the themes are not generated (never remove it while it is one). */
export const LEGACY_BATTLE = 'musicBattle';
/** No `_p2` file: the base theme quickens (the legacy behaviour). */
export const BOSS_P2_RATE = 1.04;

/** A boss family's theme pair (the Unsung uses the expansion ids `mus_unsung` / `mus_unsung_p2`). */
export function bossTracks(f: BossFamily): { base: readonly string[]; p2: readonly string[] } {
  if (f === 'unsung') return { base: ['mus_unsung', LEGACY_BATTLE, 'mus_combat'], p2: ['mus_unsung_p2'] };
  return { base: [`mus_boss_${f}`, LEGACY_BATTLE, 'mus_combat'], p2: [`mus_boss_${f}_p2`] };
}

/** A def whose file exists: a generated (`new`, `generated`) entry, or a legacy file. Pending, planned and synth entries are skipped. */
export const playable = (d: Readonly<SoundDef> | undefined): d is Readonly<SoundDef> =>
  !!d && (d.status === 'new' || d.status === 'generated' || d.status === 'existing');

/**
 * A music id can start now: decoded, or (on a low-memory device, `engine.streamMusic`) any track with
 * a file, because streamed music is never decoded. The legacy loop is always decoded.
 */
export const musicReady = (engine: SoundEngine, id: string): boolean =>
  engine.streamMusic && engine.def(id)?.dir !== 'legacy' ? playable(engine.def(id)) : engine.ready(id);

/**
 * The id a chain plays: the first playable one. With `ready`, the first that is also decoded, else the
 * first playable (it is queued while it loads). Null when nothing in the chain has a file.
 */
export function pick(engine: SoundEngine, chain: readonly string[], ready = false): string | null {
  let first: string | null = null;
  for (const id of chain) {
    if (!playable(engine.def(id))) continue;
    if (!ready || musicReady(engine, id)) return id;
    first ??= id;
  }
  return first;
}

/** A track's beat grid (null: no tempo, as `musicBattle`). */
export interface Grid {
  beatLen: number;
  barLen: number;
  /** The loop's length: bars × barLen, or the measured `loopEnd` where the file is shorter. */
  loopLen: number;
}

export function gridOf(d: Readonly<SoundDef> | undefined): Grid | null {
  const m = d?.music;
  if (!m || !(m.bpm > 0) || !(m.bars > 0) || !(m.beatsPerBar > 0)) return null;
  const beatLen = 60 / m.bpm;
  const barLen = beatLen * m.beatsPerBar;
  const full = barLen * m.bars;
  const loopLen = m.loopEnd && m.loopEnd > 0 ? Math.min(full, m.loopEnd) : full;
  return { beatLen, barLen, loopLen };
}

/** What the explore state should play now. `dreamFx`: the region track stands in for the dream track. */
export interface ExploreTarget {
  id: string;
  dreamFx: boolean;
  /** The region (or mode) key, for the discovery stinger. */
  place: string;
}

/** The region the player stands in: the frame's streamed region, else the player's position. */
export function regionOf(f: AudioFrame): RegionId | null {
  if (f.region) return f.region;
  const p = f.player?.tf.pos;
  return p && f.mode === 'world' ? regionAt(p.x, p.z).id : null;
}

/** The explore track for this frame: region, mode, then the dream layer on top. */
export function exploreTarget(engine: SoundEngine, f: AudioFrame): ExploreTarget | null {
  const region = regionOf(f);
  const place = f.mode === 'world' ? (region ?? 'sproutvale') : f.mode;
  const chain = f.mode === 'dungeon' ? DUNGEON_TRACKS : f.mode === 'world' && region ? REGION_TRACKS[region] : DEFAULT_TRACKS;
  if (f.view.dreaming) {
    const dream = pick(engine, DREAM_TRACKS);
    if (dream) return { id: dream, dreamFx: false, place };
    const id = pick(engine, chain) ?? pick(engine, DEFAULT_TRACKS);
    return id ? { id, dreamFx: true, place } : null;
  }
  const id = pick(engine, chain) ?? pick(engine, DEFAULT_TRACKS);
  return id ? { id, dreamFx: false, place } : null;
}

/** The combat track's chain for this frame (Pacha has its own). */
export const combatChain = (f: AudioFrame | null): readonly string[] =>
  f && regionOf(f) === 'pacha' ? PACHA_COMBAT_TRACKS : COMBAT_TRACKS;
