import { moveElement } from '../../content/elements';
import { ENEMIES, type Affinity, type RuneAnswer, type RuneLock, type SigilLesson } from '../../content/enemies';
import type { Entity } from '../entity';
import type { HitInfo } from './hits';

/**
 * The Sigil Constructs of "The Ropes of Magic" (expansion plan §6.10, content/packs/pacha/lessons.ts):
 * each is immune to every hit but its lesson's answer, which lands as an ordinary hit. Burn ticks
 * never pass through here (statuses.ts), so the Embers construct's Burn hurts it as it should. Pure.
 */
function answers(lesson: SigilLesson, target: Entity, info: Pick<HitInfo, 'move' | 'melee' | 'heavy' | 'woven'>): boolean {
  switch (lesson) {
    case 'light':
      return info.move === 'bolt';
    case 'embers':
      return moveElement(info.move) === 'fire';
    case 'frost':
      return !!info.melee && info.heavy && target.combat?.action?.kind === 'frozen';
    case 'storms':
      return info.move === 'chainZap';
    case 'weaving':
      return !!info.woven;
  }
}

type Answerable = Pick<HitInfo, 'move' | 'melee' | 'heavy' | 'woven'>;

/** Does this hit give this rune's answer? */
function fits(answer: RuneAnswer, info: Answerable): boolean {
  if (answer === 'woven') return !!info.woven;
  if (answer === 'heavy') return !!info.melee && info.heavy;
  return moveElement(info.move) === answer;
}

const runeLock = (target: Entity): RuneLock | undefined => (target.brain ? ENEMIES[target.brain.def]?.runes : undefined);

/** The rune a Rank Construct shows now: its index into `runes`, or -1 for `mirror` (every answer but the last). */
export function currentRune(target: Entity, now: number): number {
  const lock = runeLock(target);
  if (!lock) return -1;
  if (lock.shift === 'mirror') return -1;
  if (lock.shift === 'hit') return (target.brain!.rune ?? 0) % lock.runes.length;
  return Math.floor(now / lock.shift.every) % lock.runes.length;
}

/** The answer that lands on `target` with this hit now, as its index into `runes`, or -1 for none. */
function runeAnswered(target: Entity, lock: RuneLock, info: Answerable, now: number): number {
  if (lock.shift === 'mirror') {
    const last = target.brain!.rune;
    return lock.runes.findIndex((a, i) => i !== last && fits(a, info));
  }
  const i = currentRune(target, now);
  return fits(lock.runes[i], info) ? i : -1;
}

/** A hit's damage affinity on `target`: `affinity` as it was, unless a Sigil or Rank Construct turns it away. */
export function sigilAffinity(target: Entity, info: Answerable, affinity: Affinity, now = 0): Affinity {
  const lock = runeLock(target);
  if (lock) return runeAnswered(target, lock, info, now) >= 0 ? 'normal' : 'immune';
  const lesson = target.brain ? ENEMIES[target.brain.def]?.sigil : undefined;
  if (!lesson) return affinity;
  return answers(lesson, target, info) ? 'normal' : 'immune';
}

/** A hit landed on a Rank Construct: its rune moves on (a `hit` lock), or remembers the answer (`mirror`). */
export function advanceRune(target: Entity, info: Answerable, now: number): void {
  const lock = runeLock(target);
  // A timed lock moves on by the clock alone.
  if (!lock || typeof lock.shift !== 'string') return;
  const i = runeAnswered(target, lock, info, now);
  if (i < 0) return;
  target.brain!.rune = lock.shift === 'mirror' ? i : (i + 1) % lock.runes.length;
}

/** Each rune's glow on the construct (a presentation hint, `view.tint`). */
const RUNE_TINT: Readonly<Record<RuneAnswer, number>> = {
  fire: 0xff5a2a, ice: 0x7fc8ff, lightning: 0xfff27a, arcane: 0xa070ff, woven: 0xff70d0, heavy: 0xffffff,
};

/** Every Rank Construct glows the rune it shows now; a `mirror` one glows the answer it will not take. */
export function syncRunes(entities: readonly Entity[], now: number): void {
  for (const e of entities) {
    const lock = runeLock(e);
    if (!lock) continue;
    if (lock.shift === 'mirror') {
      const last = e.brain!.rune;
      e.view.tint = last === undefined ? 0xd0d0d0 : RUNE_TINT[lock.runes[last]];
    } else e.view.tint = RUNE_TINT[lock.runes[currentRune(e, now)]];
  }
}
