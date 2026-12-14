/**
 * The step-0 bridge (docs/audio/SOUND_ARCHITECTURE.md, Step 0 notes), reduced to what the cues still
 * read through `legacyOf(rt)`: the effects volume (guns.ts, for a gun synth played into Howler's
 * master before the mixer attaches) and the expansion sound hook Polish sets (spells.ts, for a
 * spell fx the manifest doesn't know yet). The hit, menu and gun sounds AudioManager plays before
 * the sound runtime loads are AudioManager's own now. Delete this file once no cue imports it.
 */
import type { AudioRuntime } from './api';
import type { AudioManager } from './AudioManager';

/** What a cue may read from the AudioManager behind its runtime. */
export type LegacyBridge = Pick<AudioManager, 'sfx' | 'expansionSound'>;

const bridges = new WeakMap<AudioRuntime, LegacyBridge>();

/** SoundRuntime ties a runtime to the AudioManager that loaded it. */
export function bindLegacy(rt: AudioRuntime, manager: LegacyBridge): void {
  bridges.set(rt, manager);
}

/** The AudioManager behind a runtime: its effects volume and the expansion sound hook. */
export function legacyOf(rt: AudioRuntime): LegacyBridge | null {
  return bridges.get(rt) ?? null;
}
