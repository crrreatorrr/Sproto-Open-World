/**
 * Transition timing (docs/audio/SOUND_ARCHITECTURE.md §3.8): bar and beat quantisation on the
 * playing track, a small scheduler for gain moves that must happen at a future context time, and the
 * fade lengths of the transition table. Pure: everything takes `now` (ctx seconds) as an argument.
 */
import type { Grid } from './tracks';

/** The transition table's times (s), by row. */
export const T = {
  /** 1: off → menu. */
  menuIn: 2.0,
  /** 2: menu → explore, on the title's bar. */
  menuOut: 1.5,
  exploreIn: 1.5,
  /** 3: explore(r1) → explore(r2): the key must hold this long, then an equal-power crossfade. */
  regionStable: 3,
  regionXfade: 4,
  /** 4: explore → combat on the beat: explore to silence (it keeps running), combat in. */
  exploreToSilence: 0.75,
  combatIn: 0.5,
  /** 5: combat → explore on combat's bar. */
  combatOut: 3,
  exploreBack: 2.5,
  /** 6: the intro dip. */
  introDipRamp: 0.3,
  /** 7: the old track out as the theme starts. */
  themeLead: 0.05,
  oldOut: 0.3,
  /** 8–9: phase music lift (dB) and the base theme out under `_p2`. */
  phaseLiftDb: 1.5,
  baseOut: 0.25,
  /** 10: the final blow's near-silence and the theme out. */
  finalBlowDb: -30,
  finalBlowHold: 0.22,
  finalBlowAttack: 0.01,
  finalBlowRelease: 0.3,
  themeOut: 0.8,
  /** 11: victory → explore, after the stinger. */
  afterStinger: 1,
  victoryIn: 3,
  /** Victory with no stinger to wait for. */
  victoryNoStinger: 3,
  /** 12–13: defeat and respawn. */
  defeatOut: 0.4,
  respawnDelay: 1,
  respawnIn: 2.5,
  /** 14: the boss is gone (fled, reset) for this long. */
  bossGone: 1,
  bossOut: 2.5,
  /** 15: quit to the title. */
  endOut: 1.0,
  /** 16: into and out of the dream layer. */
  dreamXfade: 2,
  /** A track without a tempo: transitions are now, with these crossfades. */
  gridless: 1.5,
  /** A `bar` wait longer than this falls back to `beat`. */
  maxBarWait: 3,
  /** The nearest boundary must be at least this far ahead, else the next one is used. */
  minLead: 0.05,
} as const;

export type Quantum = 'now' | 'bar' | 'beat';

/**
 * The ctx time of the next boundary of `q` seconds (track time) after `pos`, on a track playing at
 * `rate`. The loop's end is a boundary too (bar 1 again), so a short last bar is honoured. A boundary
 * closer than `minLead` is skipped.
 */
export function nextBoundary(now: number, pos: number, rate: number, q: number, loopLen: number, minLead: number = T.minLead): number {
  const r = rate > 0 ? rate : 1;
  const L = loopLen > 0 ? loopLen : Infinity;
  const p = Number.isFinite(L) ? ((pos % L) + L) % L : Math.max(0, pos);
  let k = Math.floor(p / q + 1e-9) + 1;
  let loops = 0;
  for (let guard = 0; guard < 10000; guard++) {
    const local = Math.min(k * q, L);
    const wait = ((loops ? loops * L : 0) + local - p) / r;
    if (wait >= minLead) return now + wait;
    // The loop's end is bar 1 again: the grid restarts there.
    if (local >= L) {
      loops++;
      k = 1;
    } else k++;
  }
  return now + minLead;
}

/** Where a track is: its grid, its loop position and its playback rate. */
export interface Clock {
  grid: Grid | null;
  pos: number;
  rate: number;
}

/**
 * When a transition marked `q` fires, on the track playing (`clock`): `now` for a track without a
 * tempo (`gridless`), and a `bar` that would wait past `T.maxBarWait` becomes a `beat`.
 */
export function quantise(now: number, clock: Clock | null, q: Quantum): { at: number; q: Quantum; gridless: boolean } {
  if (q === 'now') return { at: now, q, gridless: false };
  const g = clock?.grid;
  if (!clock || !g) return { at: now, q: 'now', gridless: true };
  if (q === 'bar') {
    const at = nextBoundary(now, clock.pos, clock.rate, g.barLen, g.loopLen);
    if (at - now <= T.maxBarWait) return { at, q, gridless: false };
  }
  return { at: nextBoundary(now, clock.pos, clock.rate, g.beatLen, g.loopLen), q: 'beat', gridless: false };
}

/**
 * The first bar boundary at least `lead` seconds ahead (a riser that must end on a bar). A track
 * without a tempo gives `now + lead`.
 */
export function barAfter(now: number, clock: Clock | null, lead: number): number {
  const g = clock?.grid;
  if (!clock || !g) return now + lead;
  return nextBoundary(now, clock.pos, clock.rate, g.barLen, g.loopLen, lead);
}

export const dbToGain = (db: number): number => Math.pow(10, db / 20);

/** Things to do at a future ctx time; run by `pump(now)` each frame (gain moves that follow a quantised start). */
export class Scheduler {
  private jobs: { at: number; fn: () => void; tag?: string }[] = [];

  at(t: number, fn: () => void, tag?: string): void {
    this.jobs.push({ at: t, fn, tag });
  }

  cancel(tag: string): void {
    this.jobs = this.jobs.filter((j) => j.tag !== tag);
  }

  has(tag: string): boolean {
    return this.jobs.some((j) => j.tag === tag);
  }

  /** Run every job that is due, in time order (a job may schedule more). */
  pump(now: number): void {
    for (let guard = 0; guard < 64; guard++) {
      let best = -1;
      for (let i = 0; i < this.jobs.length; i++) {
        if (this.jobs[i].at <= now + 1e-6 && (best < 0 || this.jobs[i].at < this.jobs[best].at)) best = i;
      }
      if (best < 0) return;
      const [job] = this.jobs.splice(best, 1);
      try {
        job.fn();
      } catch (err) {
        if (import.meta.env?.DEV) console.warn('[music]', err);
      }
    }
  }

  clear(): void {
    this.jobs = [];
  }

  get size(): number {
    return this.jobs.length;
  }
}
