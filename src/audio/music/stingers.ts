/**
 * Stingers (docs/audio/SOUND_ARCHITECTURE.md §3.8): short cues on the music bus, one at a time.
 *
 * - A higher-priority stinger takes over (two within 1.5 s collapse into the higher one: `levelUp`
 *   and `questComplete` on one tick).
 * - An equal-priority one queues (at most one waits); a lower one is dropped.
 * - While one plays the music track dips (the director's `onStart` / `onEnd`).
 *
 * A stinger whose file is not generated plays its manifest fallback (the engine does that), or, with
 * no fallback, is skipped and holds nothing.
 */
import type { BossFamily, SoundEngine, VoiceHandle } from '../api';
import { playable } from './tracks';
import type { Scheduler } from './transitions';

/** A stinger, by its manifest id (the boss intro sting may have a per-family id first). */
export type StingerKey =
  | 'stg_boss_intro' | 'stg_victory' | 'stg_defeat' | 'stg_edge_warning' | 'stg_quest_complete' | 'stg_level_up'
  | 'stg_region_discover' | 'stg_dream_enter' | 'stg_dream_wake';

interface StingerSpec {
  /** Higher plays over lower. */
  priority: number;
  /** Manifest ids, first playable wins (a pending id with a fallback still plays the fallback). */
  chain: (family: BossFamily | null) => readonly string[];
  /** Its nominal length (s): the end when the voice gives no `onEnded` (a fallback through Howler). */
  sec: number;
}

/** Spec order: boss intro > victory > defeat > quest complete > level up > discovery (> dream). */
export const STINGERS: Readonly<Record<StingerKey, StingerSpec>> = {
  stg_boss_intro: { priority: 100, chain: (f) => (f ? [`stg_boss_intro_${f}`, 'stg_boss_intro'] : ['stg_boss_intro']), sec: 4 },
  stg_victory: { priority: 90, chain: () => ['stg_victory'], sec: 5 },
  stg_defeat: { priority: 80, chain: () => ['stg_defeat'], sec: 4 },
  stg_edge_warning: { priority: 70, chain: () => ['stg_edge_warning'], sec: 3 },
  stg_quest_complete: { priority: 60, chain: () => ['stg_quest_complete'], sec: 4 },
  stg_level_up: { priority: 50, chain: () => ['stg_level_up'], sec: 3 },
  stg_region_discover: { priority: 40, chain: () => ['stg_region_discover'], sec: 4 },
  stg_dream_enter: { priority: 30, chain: () => ['stg_dream_enter'], sec: 3 },
  stg_dream_wake: { priority: 30, chain: () => ['stg_dream_wake'], sec: 3 },
};

/** Two stingers this close collapse into the higher one. */
export const COLLAPSE_SEC = 1.5;
/** A stinger that is cut short fades this fast. */
const CUT_FADE = 0.2;

interface Playing {
  key: StingerKey;
  id: string;
  priority: number;
  startedAt: number;
  h: VoiceHandle | null;
  onEnd?: () => void;
  done: boolean;
}

export interface StingerHooks {
  /** A stinger started (the director dips the track). */
  onStart(id: string): void;
  /** No stinger plays any more (the director lifts the dip). */
  onIdle(): void;
  log(what: string, data: Record<string, unknown>): void;
}

export class Stingers {
  private cur: Playing | null = null;
  private queued: { key: StingerKey; family: BossFamily | null; onEnd?: () => void } | null = null;
  private seq = 0;

  constructor(private readonly engine: SoundEngine, private readonly sched: Scheduler, private readonly hooks: StingerHooks) {}

  /** The playing stinger's id, or null. */
  get current(): string | null {
    return this.cur?.id ?? null;
  }

  /** The id a stinger would play: the first with a file, else the first with a fallback; null to skip. */
  resolve(key: StingerKey, family: BossFamily | null = null): string | null {
    const chain = STINGERS[key].chain(family);
    for (const id of chain) if (playable(this.engine.def(id))) return id;
    for (const id of chain) if (this.engine.def(id)?.fallback) return id;
    return null;
  }

  /**
   * Ask for a stinger. True when it plays now or waits in the queue. `onEnd` runs when it finishes,
   * is cut short, or is dropped (so a flow that waits on it always goes on).
   */
  play(key: StingerKey, family: BossFamily | null = null, onEnd?: () => void): boolean {
    const id = this.resolve(key, family);
    const now = this.engine.now();
    if (!id) {
      this.hooks.log('stinger skipped', { key, reason: 'no file' });
      onEnd?.();
      return false;
    }
    const spec = STINGERS[key];
    const cur = this.cur;
    if (cur && !cur.done) {
      if (spec.priority < cur.priority || (cur.key === key && now - cur.startedAt < COLLAPSE_SEC)) {
        this.hooks.log('stinger dropped', { key, playing: cur.id });
        onEnd?.();
        return false;
      }
      if (spec.priority === cur.priority) {
        if (this.queued) {
          this.hooks.log('stinger dropped', { key, reason: 'queue full' });
          onEnd?.();
          return false;
        }
        this.queued = { key, family, onEnd };
        this.hooks.log('stinger queued', { key, playing: cur.id });
        return true;
      }
      // Higher: it takes over (within COLLAPSE_SEC this is the collapse of two into one).
      this.hooks.log(now - cur.startedAt < COLLAPSE_SEC ? 'stinger collapsed' : 'stinger cut', { from: cur.id, to: id });
      this.finish(cur, CUT_FADE, false, false);
    }
    this.start(key, id, onEnd);
    return true;
  }

  private start(key: StingerKey, id: string, onEnd?: () => void): void {
    const spec = STINGERS[key];
    const now = this.engine.now();
    const h = this.engine.play(id, { loop: false });
    const p: Playing = { key, id, priority: spec.priority, startedAt: now, h, onEnd, done: false };
    this.cur = p;
    const tag = `stinger:${++this.seq}`;
    // A real voice ends itself; a fallback (or a dead handle) ends on its nominal length. The timer is
    // a safety net for a voice whose end never arrives.
    const live = !!h && h.alive;
    if (live) h.onEnded(() => this.finish(p, 0, true));
    this.sched.at(now + (live ? spec.sec * 2 + 2 : spec.sec), () => this.finish(p, 0, true), tag);
    this.hooks.onStart(id);
    this.hooks.log('stinger', { id, key, at: now });
  }

  private finish(p: Playing, fade: number, next: boolean, idle = true): void {
    if (p.done) return;
    p.done = true;
    if (fade > 0) p.h?.stop(fade);
    if (this.cur === p) this.cur = null;
    p.onEnd?.();
    if (next && this.queued && !this.cur) {
      const q = this.queued;
      this.queued = null;
      const id = this.resolve(q.key, q.family);
      if (id) {
        this.start(q.key, id, q.onEnd);
        return;
      }
      q.onEnd?.();
    }
    if (!this.cur && idle) this.hooks.onIdle();
  }

  /** Stop everything (quit to title). */
  clear(fade = 0.3): void {
    const cur = this.cur;
    const q = this.queued;
    this.queued = null;
    if (cur) this.finish(cur, fade, false);
    q?.onEnd?.();
  }
}
