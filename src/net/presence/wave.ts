import { TOTEM_HOLD_TICKS } from '../../content/relics';
import { TICK_HZ } from '../../content/tuning';
import { EMERALD, STARWELL } from '../../content/world/starwell';
import { labelOf } from './protocol';
import type { Person } from './room';

/**
 * Waving at somebody: what the Interact prompt says while nothing else answers that button and somebody
 * stands near, whom it means, and what the player sees when others wave at them. No page and no game in
 * here: App tells it about the button (src/app/greeting.ts), and it answers.
 */

/** Somebody this near can be waved at (m). Whom the prompt means already may step back a little further. */
export const WAVE_REACH = 5;
const STAY = 0.5;
/** In front of the player, as for everything else to interact with (sim/systems/rpg.ts), or right beside them. */
const FRONT = (80 * Math.PI) / 180;
const FRONT_STAY = (12 * Math.PI) / 180;
const BESIDE = 0.8;
/** Interact held for longer plants a totem. A wave is a press that was surely shorter (ms). */
export const SHORT_PRESS_MS = (TOTEM_HOLD_TICKS / TICK_HZ) * 1000 - 50;
/** The prompt has just come up: a press this soon (ms) was meant for what was there before (ui/MenuNav.ts `ARRIVAL_MS`). */
export const PROMPT_SETTLES_MS = 400;

export type WaveWord = 'Wave' | 'Wave back';

/** One frame of play, for `nextWave`. */
export interface WaveFrame {
  /** Milliseconds. */
  now: number;
  /** The player's feet, and where they look (radians, 0 is +Z). */
  me: { x: number; y: number; z: number; yaw: number };
  /** Those who are to be seen now. */
  people: readonly Person[];
  /** Interact does something else here, or nothing at all: it is not free for a wave. */
  taken: boolean;
  /** Interact went down in this frame, is down now, or was let go without the player doing so. */
  pressed: boolean;
  down: boolean;
  cut: boolean;
  /** What the prompt says for this person, or null while there is nothing to wave for (`Waves.word`). */
  word(person: Person): WaveWord | null;
}

export interface WaveState {
  /** What the Interact prompt shows, and whom it means. Null: nothing of this. */
  readonly word: WaveWord | null;
  readonly who: Person | null;
  /** Interact was let go on it: wave at this person, now. Set for one frame. */
  readonly wave: Person | null;
  /** Since when the prompt is up, and since when the button is down on it (null: it is not). */
  readonly since: number;
  readonly press: number | null;
}
export const NO_WAVE: WaveState = { word: null, who: null, wave: null, since: 0, press: null };

/** Whom the prompt means: the nearest in front. Whoever it means already counts as a little nearer. */
function nearest(f: WaveFrame, kept: Person | null): { who: Person; word: WaveWord } | null {
  let best: { who: Person; word: WaveWord } | null = null, least = Infinity;
  for (const who of f.people) {
    const stay = who === kept, dx = who.now.x - f.me.x, dy = who.now.y - f.me.y, dz = who.now.z - f.me.z;
    const d = Math.hypot(dx, dy, dz) - (stay ? STAY : 0);
    if (d > WAVE_REACH || d >= least) continue;
    if (Math.hypot(dx, dz) > BESIDE) {
      const off = Math.atan2(dx, dz) - f.me.yaw;
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > FRONT + (stay ? FRONT_STAY : 0)) continue;
    }
    const word = f.word(who);
    if (!word) continue;
    best = { who, word };
    least = d;
  }
  return best;
}

/**
 * The prompt and the button, one frame on. The wave goes when the button is let go, and only after a
 * short press that began on this prompt: holding it plants a totem, and that must stay so. For as long
 * as the button is down it means the same person.
 */
export function nextWave(was: WaveState, f: WaveFrame): WaveState {
  if (f.taken || f.cut) return NO_WAVE;
  const meant = was.who && f.people.includes(was.who) ? was.who : null;
  if (meant && was.press !== null) {
    if (f.down) return was;
    if (f.now - was.press <= SHORT_PRESS_MS) return { ...NO_WAVE, wave: meant };
  }
  if (meant && f.pressed && f.now - was.since >= PROMPT_SETTLES_MS) {
    // Down and up again within one frame, or down from now on.
    return f.down ? { ...was, press: f.now } : { ...NO_WAVE, wave: meant };
  }
  const next = nearest(f, meant);
  return next ? { ...next, wave: null, since: was.word ? was.since : f.now, press: null } : NO_WAVE;
}

/** What `wellTakes` looks at of the player. */
export interface AtWell {
  tf: { pos: { x: number; y: number; z: number } };
  progress?: { inventory: Readonly<Record<string, number>> };
}

/** The well of Sproutvale answers Interact too while its stone is not taken, and has no prompt of its own (sim/systems/starwell.ts). */
export function wellTakes(player: AtWell): boolean {
  const { x, y, z } = player.tf.pos;
  return !player.progress?.inventory[EMERALD] && Math.abs(y - STARWELL.y) < 1.3 && Math.hypot(x - STARWELL.x, z - STARWELL.z) < STARWELL.reach;
}

/** The room takes one wave in this time (ms): before that the prompt offers none. */
const NEXT_WAVE_MS = 3000;
/** One wave from a person is told in this time, so another one at them before that says nothing new either. */
export const WAVE_AGAIN_MS = 10_000;
/** "Wave back" is offered for this long. */
const OWED_MS = 60_000;
/** A bubble stands for this long, and for at least this long when somebody else waves meanwhile. */
export const BUBBLE_MS = 3500;
const BUBBLE_LEAST_MS = 1500;

interface Greetings { mine: number; theirs: number; told: number }
export interface WaveNews { readonly who: Person; readonly text: string }

/** Who has waved at whom on this page, and which of it is told now: one at a time, and nobody twice in ten seconds. */
export class Waves {
  private readonly known = new Map<string, Greetings>();
  private last = -Infinity;
  private up: (WaveNews & { from: number }) | null = null;
  /** The latest who waved while another's bubble was up. */
  private next: { news: WaveNews; at: number } | null = null;

  /** The prompt's words for this person (`WaveFrame.word`). */
  word(who: Person, now: number): WaveWord | null {
    const g = this.known.get(who.u);
    if (now < this.last + NEXT_WAVE_MS || (g && now < g.mine + WAVE_AGAIN_MS)) return null;
    return g && g.theirs > g.mine && now < g.theirs + OWED_MS ? 'Wave back' : 'Wave';
  }

  /** A wave of the player's own has gone out. */
  sent(who: Person, now: number): void {
    this.of(who).mine = this.last = now;
  }

  /** Somebody waved at the player. */
  heard(who: Person, now: number): void {
    const g = this.of(who);
    // Soon after one's own it is the answer to it, and owes none.
    if (now >= g.mine + WAVE_AGAIN_MS) g.theirs = now;
    if (now < g.told + WAVE_AGAIN_MS) return;
    g.told = now;
    const news = { who, text: `${labelOf(who.c, who.name)} waves at you` };
    if (this.up && now < this.up.from + BUBBLE_MS) this.next = { news, at: now };
    else this.up = { ...news, from: now };
  }

  /** What is told now. The same object for as long as it is the same wave. */
  told(now: number): WaveNews | null {
    const { up, next } = this;
    if (up && now >= up.from + (next ? BUBBLE_LEAST_MS : BUBBLE_MS)) this.up = null;
    if (!this.up && next) {
      this.next = null;
      if (now < next.at + BUBBLE_MS) this.up = { ...next.news, from: now };
    }
    return this.up;
  }

  /** Nothing more is to be heard of this person. */
  drop(u: string): void {
    if (this.up?.who.u === u) this.up = null;
    if (this.next?.news.who.u === u) this.next = null;
  }

  private of(who: Person): Greetings {
    let g = this.known.get(who.u);
    if (!g) this.known.set(who.u, (g = { mine: -Infinity, theirs: -Infinity, told: -Infinity }));
    return g;
  }
}
