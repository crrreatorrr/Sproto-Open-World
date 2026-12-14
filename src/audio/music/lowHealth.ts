/**
 * Low health (docs/audio/SOUND_ARCHITECTURE.md §3.10): below a quarter of your health the music
 * closes in (a low-pass) and a heartbeat loops under everything, faster and louder the lower you go.
 *
 * - Enter: alive, app playing or paused, and hp/hpMax < 0.25. Exit: above 0.30 (hysteresis), on
 *   death, on respawn, or on `end()` (AUDIO_SPEC §9).
 * - The music bus low-passes to 1.2 kHz (§9).
 * - The heartbeat loops at −8 dB as it comes in (§9), and swells to 0 dB and 1.25× as health runs out.
 * - The heartbeat fades in over 0.5 s and out over 0.8 s, and drops a further −12 dB while paused.
 */
import type { AppState } from '../../app/App';
import type { AudioFrame, Mixer, SoundEngine, VoiceHandle } from '../api';
import { dbToGain } from './transitions';

export const LOW_ENTER = 0.25;
export const LOW_EXIT = 0.3;
export const HEARTBEAT = 'sfx_lowhealth_heartbeat';
export const LOW_LOWPASS = 1200;
/** The heartbeat's level on entry (§9: −8 dB). */
export const HEARTBEAT_DB = -8;
const LOWPASS_IN = 0.4;
const LOWPASS_OUT = 0.8;
const FADE_IN = 0.5;
const FADE_OUT = 0.8;
const PAUSED_DB = -12;
/** Gain and rate move only by more than this (no automation every frame). */
const STEP = 0.01;

const ENTRY_GAIN = dbToGain(HEARTBEAT_DB);
/** The heartbeat's gain at health fraction `frac`: −8 dB at the threshold, 0 dB at zero. */
export const heartbeatGain = (frac: number): number => ENTRY_GAIN + (1 - ENTRY_GAIN) * depth(frac);
/** Its rate: 0.95 at the threshold, 1.25 at zero. */
export const heartbeatRate = (frac: number): number => 0.95 + 0.3 * depth(frac);
const depth = (frac: number): number => (LOW_ENTER - Math.min(LOW_ENTER, Math.max(0, frac))) / LOW_ENTER;

export class LowHealth {
  private on = false;
  private h: VoiceHandle | null = null;
  private frac = 1;
  private paused = false;
  private gain = NaN;
  private rate = NaN;

  constructor(
    private readonly engine: SoundEngine,
    private readonly mixer: Mixer,
    private readonly log: (what: string, data?: Record<string, unknown>) => void = () => {},
  ) {}

  get active(): boolean {
    return this.on;
  }

  /** Each play frame: `frac` is hp/hpMax (null: no player). */
  frame(frac: number | null, alive: boolean, f: Pick<AudioFrame, 'app'>): void {
    const appOk = f.app === 'playing' || f.app === 'paused';
    if (!this.on) {
      if (alive && appOk && frac !== null && frac < LOW_ENTER) this.enter(frac);
      return;
    }
    if (!alive) this.clear('death');
    else if (frac === null || !appOk) this.clear('gone');
    else if (frac > LOW_EXIT) this.clear('healed');
    else {
      this.frac = frac;
      this.apply(0.2);
    }
  }

  /** Every rendered frame: the heartbeat drops further under a menu. */
  mix(app: AppState): void {
    const paused = app === 'paused';
    if (paused === this.paused) return;
    this.paused = paused;
    if (this.on) this.apply(0.2);
  }

  /** Out now (death, respawn, quit). */
  clear(reason = 'clear'): void {
    if (!this.on) return;
    this.on = false;
    this.mixer.lowpass('lowHealth', null, LOWPASS_OUT);
    this.h?.stop(FADE_OUT);
    this.h = null;
    this.log('lowHealth off', { reason });
  }

  private enter(frac: number): void {
    this.on = true;
    this.frac = frac;
    this.mixer.lowpass('lowHealth', LOW_LOWPASS, LOWPASS_IN);
    this.gain = this.targetGain();
    this.rate = heartbeatRate(frac);
    this.h = this.engine.play(HEARTBEAT, { loop: true, gain: this.gain, rate: this.rate, fadeIn: FADE_IN });
    this.log('lowHealth on', { frac: Math.round(frac * 100) / 100 });
  }

  private targetGain(): number {
    return heartbeatGain(this.frac) * (this.paused ? dbToGain(PAUSED_DB) : 1);
  }

  private apply(ramp: number): void {
    const h = this.h;
    if (!h) return;
    const g = this.targetGain();
    const r = heartbeatRate(this.frac);
    if (!(Math.abs(g - this.gain) < STEP)) {
      this.gain = g;
      h.setGain(g, ramp);
    }
    if (!(Math.abs(r - this.rate) < STEP)) {
      this.rate = r;
      h.setRate(r, ramp);
    }
  }
}
