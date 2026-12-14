/**
 * Step 0 of the sound overhaul (docs/audio/SOUND_ARCHITECTURE.md §9): today's sounds, kept whole
 * while the plugins replace them. The plugin stubs (music/, cues/, world/) reach the Howler player
 * through `legacyOf(rt)`, and AudioManager plays the same hit, menu and gun sounds before the sound
 * runtime has loaded. Delete this file once no stub imports it.
 */
import { SPELLS } from '../content/spells';
import { isSoftPowerHit } from '../render/fx/powerSpark';
import type { EntityId } from '../sim/entity';
import type { ReadonlySimView } from '../sim/view';
import type { AudioRuntime, GunAudioEvent, HitEvent, UiSound } from './api';
import type { AudioManager, SoundId } from './AudioManager';
import { playCritSfx, playDryFireSfx, playGunshot, playHitmarkerSfx, playReloadSfx } from './gunSfx';

const bridges = new WeakMap<AudioRuntime, AudioManager>();

/** SoundRuntime ties a runtime to the AudioManager that loaded it. */
export function bindLegacy(rt: AudioRuntime, manager: AudioManager): void {
  bridges.set(rt, manager);
}

/** The AudioManager behind a runtime: its Howler `play`, `preload` and the player's volumes. */
export function legacyOf(rt: AudioRuntime): AudioManager | null {
  return bridges.get(rt) ?? null;
}

export interface LegacyCall { id: SoundId; rate: number; volume: number }

/** presentHit's one sound before the overhaul: hurt, a spell's bolt, a heavy blow or a clash. */
export function legacyHitSound(_view: ReadonlySimView, e: HitEvent, me: EntityId | null): LegacyCall {
  const hurt = e.target === me;
  const spell = e.move in SPELLS;
  const soft = isSoftPowerHit(e.move);
  // Resisted hits sound dull (plan §4.6), weak and critical ones bright.
  const rate = e.affinity === 'resist' ? 0.7 : e.affinity === 'weak' ? 1.12 : e.crit ? 1.2 : 0.95 + Math.random() * 0.1;
  return { id: hurt ? 'hurt' : spell ? 'boltHit' : e.heavy ? 'pillarHit' : 'clash', rate: hurt ? 1 : rate, volume: soft ? 0.35 : 1 };
}

/** The menus' sounds before the overhaul (null: silent). */
export function legacyUiSound(kind: UiSound): LegacyCall | null {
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

/** A gun tick's synth sounds before the overhaul, at the effects volume `vol`. */
export function legacyGunSound(e: GunAudioEvent, vol: number): void {
  if (e.fired) playGunshot(e.gunType, vol);
  if (e.hit) {
    if (e.crit) playCritSfx(vol);
    else playHitmarkerSfx(vol);
  }
  if (e.dryFire) playDryFireSfx(vol);
  if (e.reloadStarted) playReloadSfx(vol, 'start');
  if (e.reloadCompleted) playReloadSfx(vol, 'end');
}
