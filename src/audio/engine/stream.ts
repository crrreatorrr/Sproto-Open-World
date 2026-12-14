import type { StreamHandle } from '../api';

/**
 * Streamed loops (docs/audio/SOUND_ARCHITECTURE.md §3.5): two media elements, each through a
 * MediaElementSourceNode and its own gain, crossfade over `xfade` seconds at the loop seam. Beds use
 * it (they cost no decode memory), and so can music on a low-memory device. The engine drives it
 * from its per-frame update: `tick()` starts the other element when the active one nears its end.
 */

/** The part of HTMLAudioElement a stream uses (tests pass fakes). */
export interface MediaLike {
  src: string;
  loop: boolean;
  preload: string;
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  play(): Promise<void> | void;
  pause(): void;
  removeAttribute?(name: string): void;
  load?(): void;
}

export interface StreamDeps {
  ctx: BaseAudioContext;
  /** A fresh media element for `url`. */
  media(url: string): MediaLike;
  /** Where the stream's output gain goes (a bus input, or a panner in front of one). */
  out: AudioNode;
}

interface Side { el: MediaLike; src: AudioNode; gain: GainNode }

export class Stream implements StreamHandle {
  private readonly sides: [Side, Side];
  private active = 0;
  /** The other side started its crossfade (until the active side's seam passes). */
  private crossing = false;
  private readonly out: GainNode;
  private isAlive = true;
  private started = false;
  private stopAt = Infinity;
  /** Paused by a locked context (resumed with it). */
  private held = false;

  constructor(readonly id: string, private readonly deps: StreamDeps, url: string, private readonly base: number, private readonly xfade: number, private readonly fadeIn: number) {
    const ctx = deps.ctx as AudioContext;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(deps.out);
    const side = (): Side => {
      const el = deps.media(url);
      el.loop = true; // a safety net: a hidden tab runs no frames to crossfade
      el.preload = 'auto';
      const src = ctx.createMediaElementSource(el as unknown as HTMLMediaElement);
      const gain = ctx.createGain();
      src.connect(gain).connect(this.out);
      return { el, src, gain };
    };
    this.sides = [side(), side()];
  }

  get alive(): boolean {
    return this.isAlive;
  }

  /** Begin playing (once the context runs). */
  start(): void {
    if (!this.isAlive || this.started) return;
    this.started = true;
    const t = this.deps.ctx.currentTime;
    const a = this.sides[0];
    a.gain.gain.value = 1;
    this.sides[1].gain.gain.value = 0;
    play(a.el);
    const g = this.out.gain;
    g.setValueAtTime(0, t);
    if (this.fadeIn > 0) g.linearRampToValueAtTime(this.base, t + this.fadeIn);
    else g.setValueAtTime(this.base, t);
  }

  setGain(linear: number, ramp = 0.05): void {
    if (!this.isAlive) return;
    const t = this.deps.ctx.currentTime;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(this.base * linear, t + Math.max(0.001, ramp));
  }

  stop(fade = 0.5): void {
    if (!this.isAlive) return;
    const t = this.deps.ctx.currentTime;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + Math.max(0.01, fade));
    this.stopAt = t + Math.max(0.01, fade);
    if (!this.started) this.dispose();
  }

  /** Pause while the context is locked or hidden; carry on where it was after. */
  hold(on: boolean): void {
    if (!this.isAlive || !this.started || on === this.held) return;
    this.held = on;
    for (const s of this.sides) {
      if (on) s.el.pause();
      else if (s.gain.gain.value > 0) play(s.el);
    }
  }

  /** Per frame: crossfade at the seam, and finish a stop. */
  tick(): void {
    if (!this.isAlive) return;
    const t = this.deps.ctx.currentTime;
    if (t >= this.stopAt) return this.dispose();
    if (!this.started || this.held) return;
    const a = this.sides[this.active];
    const b = this.sides[1 - this.active];
    const d = a.el.duration;
    if (!Number.isFinite(d) || d <= 0) return;
    const x = Math.min(this.xfade, d / 4);
    if (!this.crossing && a.el.currentTime >= d - x) {
      this.crossing = true;
      b.el.currentTime = 0;
      play(b.el);
      ramp(b.gain.gain, 1, t, x);
      ramp(a.gain.gain, 0, t, x);
    } else if (this.crossing && (a.el.currentTime < d - x || a.el.paused)) {
      // The old side looped round (or ended): the crossfade is over.
      a.el.pause();
      this.active = 1 - this.active;
      this.crossing = false;
    }
  }

  private dispose(): void {
    this.isAlive = false;
    for (const s of this.sides) {
      try {
        s.el.pause();
        s.el.removeAttribute?.('src');
        s.el.load?.();
        s.src.disconnect();
        s.gain.disconnect();
      } catch {
        // Audio is optional.
      }
    }
    try {
      this.out.disconnect();
    } catch {
      // Audio is optional.
    }
  }
}

function ramp(p: AudioParam, goal: number, t: number, time: number): void {
  p.cancelScheduledValues(t);
  p.setValueAtTime(p.value, t);
  p.linearRampToValueAtTime(goal, t + Math.max(0.01, time));
}

function play(el: MediaLike): void {
  try {
    const r = el.play();
    if (r && typeof r.catch === 'function') r.catch(() => {});
  } catch {
    // Autoplay refused: it starts with the next unlock.
  }
}
