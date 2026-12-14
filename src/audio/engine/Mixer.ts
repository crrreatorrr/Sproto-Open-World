import { Howler } from 'howler';
import type { BusId, DuckTarget, Mixer, SfxGroup, Vec3Like } from '../api';

const noop = (): void => {};

/**
 * Step 0's mixer (docs/audio/SOUND_ARCHITECTURE.md §9): no buses yet. Every input is Howler's master
 * gain, as today; it records the sliders and ignores ducks, holds, low-pass requests and the
 * listener. WP1 replaces it with the bus graph of §3.1 and §3.4.
 */
export class LegacyMixer implements Mixer {
  private readonly sliders: Record<BusId | 'master', number> = { master: 1, music: 1, ambience: 1, sfx: 1, ui: 1, voice: 1 };

  /** Howler's context: undefined until Howler creates it with the first sound. */
  get ctx(): AudioContext {
    return Howler.ctx as AudioContext;
  }

  input(_bus: BusId, _group?: SfxGroup): AudioNode {
    const ctx = this.ctx;
    return (Howler as unknown as { masterGain?: GainNode }).masterGain ?? ctx.destination;
  }

  setVolume(bus: BusId | 'master', slider: number): void {
    this.sliders[bus] = slider;
  }

  /** A slider as last set (step 0 only). */
  slider(bus: BusId | 'master'): number {
    return this.sliders[bus];
  }

  duck(_target: DuckTarget, _db: number, _hold: number, _attack?: number, _release?: number): void {}

  hold(_key: string, _target: DuckTarget, _db: number, _attack?: number, _release?: number): () => void {
    return noop;
  }

  lowpass(_key: string, _hz: number | null, _ramp?: number): void {}

  setListener(_pos: Vec3Like, _fwd: Vec3Like, _up: Vec3Like): void {}

  get hidden(): boolean {
    return typeof document !== 'undefined' && document.hidden;
  }

  get locked(): boolean {
    const ctx = Howler.ctx as AudioContext | undefined;
    return !ctx || ctx.state !== 'running';
  }

  onLockChange(_fn: (locked: boolean) => void): () => void {
    return noop;
  }
}

export const createMixer = (): LegacyMixer => new LegacyMixer();
