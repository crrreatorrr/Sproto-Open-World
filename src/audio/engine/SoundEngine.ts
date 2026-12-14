import type { BusId, EngineStats, Mixer, PlayOptions, Scope, SfxGroup, SoundDef, SoundEngine, StreamHandle, Vec3Like, VoiceHandle } from '../api';
import { SOUND_DEFAULTS, SOUND_DEFS, type SoundTableEntry } from '../generated/soundTable';

/** The legacy Howler player (AudioManager): `play` is false when the sound could not start. */
export interface LegacyPlayer {
  play(id: string, rate?: number, gain?: number, pos?: Vec3Like): boolean;
  preload(ids: readonly string[]): void;
}

/** A table entry with the engine's defaults filled in. */
export const soundDef = (e: SoundTableEntry): SoundDef => ({ ...SOUND_DEFAULTS, ...e });

/** A fire-and-forget voice: the legacy player keeps no handle to it. */
function doneVoice(id: string, at: number): VoiceHandle {
  return {
    id,
    alive: false,
    startedAt: at,
    position: () => 0,
    stop: () => {},
    setGain: () => {},
    setRate: () => {},
    setPosition: () => {},
    onEnded: () => {},
  };
}

const ZERO_VOICES: Record<BusId, number> = { music: 0, ambience: 0, sfx: 0, ui: 0, voice: 0 };

/**
 * Step 0's engine (docs/audio/SOUND_ARCHITECTURE.md §9): it knows the manifest table but loads no
 * file. A legacy id plays through Howler; any other id plays its `fallback.legacy`, or nothing (it is
 * still accepted). WP1 replaces it with the engine of §3.5.
 */
export class LegacyEngine implements SoundEngine {
  private readonly defs = new Map<string, SoundDef>();

  constructor(readonly mixer: Mixer, private readonly legacy: LegacyPlayer, table: readonly SoundTableEntry[] = SOUND_DEFS) {
    for (const e of table) this.defs.set(e.id, soundDef(e));
  }

  def(id: string): Readonly<SoundDef> | undefined {
    return this.defs.get(id);
  }

  play(id: string, o?: PlayOptions): VoiceHandle | null {
    try {
      const d = this.defs.get(id);
      if (!d) return null;
      if (d.dir === 'legacy') return this.legacy.play(id, o?.rate, o?.gain, o?.pos) ? doneVoice(id, this.now()) : null;
      const f = d.fallback;
      if (f) this.legacy.play(f.legacy, (f.rate ?? 1) * (o?.rate ?? 1), (f.gain ?? 1) * (o?.gain ?? 1), o?.pos);
      // No file is played yet: the sound is accepted either way.
      return doneVoice(id, this.now());
    } catch {
      return null;
    }
  }

  stream(_id: string, _o?: { gain?: number; fadeIn?: number; xfade?: number; pos?: Vec3Like }): StreamHandle | null {
    return null;
  }

  loadScope(_scope: Scope): Promise<void> {
    return Promise.resolve();
  }

  releaseScope(_scope: Scope, _grace?: number): void {}

  /** Legacy ids start loading in Howler; the rest wait for WP1's loader. */
  preload(ids: readonly string[]): Promise<void> {
    this.legacy.preload(ids.filter((id) => this.defs.get(id)?.dir === 'legacy'));
    return Promise.resolve();
  }

  ready(id: string): boolean {
    return this.defs.get(id)?.dir === 'legacy';
  }

  stopAll(_filter?: { bus?: BusId; group?: SfxGroup }, _fade?: number): void {}

  now(): number {
    return (this.mixer.ctx as AudioContext | undefined)?.currentTime ?? 0;
  }

  stats(): EngineStats {
    return { voices: { ...ZERO_VOICES }, hrtf: 0, decodedMusic: [], pending: 0, dropped: 0 };
  }
}
