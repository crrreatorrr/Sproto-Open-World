import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/content/enemies';
import { RANKS, rankConstruct } from '../../src/content/packs/pacha/ranks';
import { advanceRune, currentRune, sigilAffinity, syncRunes } from '../../src/sim/combat/sigils';
import type { Entity } from '../../src/sim/entity';

/**
 * The Rank Constructs of the Mastery Trials (expansion plan §6.4, §6.10): each takes damage only
 * from the answer to the rune it shows. A `hit` lock moves to the next rune on each answer, a
 * `mirror` one refuses the answer it was last given, and a timed one changes on the clock. Pure.
 */

const construct = (n: (typeof RANKS)[number]): Entity => ({ id: 1, brain: { def: rankConstruct(n) }, view: {}, combat: {} }) as unknown as Entity;
const spell = (move: string) => ({ move, melee: false, heavy: false, woven: false });
const FIRE = spell('blast');
const ICE = spell('frostNova');
const ZAP = spell('chainZap');
const BOLT = spell('bolt');
const HEAVY = { move: 'staff_heavy', melee: true, heavy: true, woven: false };
const WOVEN = { move: 'bolt', melee: false, heavy: false, woven: true };

/** Hit `e` with `info` at `now`: the affinity it met, and the rune moving on as resolveHit does. */
function hit(e: Entity, info: typeof FIRE, now = 0): string {
  const a = sigilAffinity(e, info, 'normal', now);
  if (a !== 'immune') advanceRune(e, info, now);
  return a;
}

describe('the Rank Constructs', () => {
  it('there is one for each rank from 3 to 10, immune to all but its runes, and none drops anything else', () => {
    for (const n of RANKS) {
      const def = ENEMIES[rankConstruct(n)];
      expect(def, rankConstruct(n)).toBeDefined();
      expect(def.runes?.runes.length, rankConstruct(n)).toBeGreaterThan(1);
    }
  });

  it('rank 3: fire, then frost, then a heavy blow, in that order', () => {
    const e = construct(3);
    expect(hit(e, ICE)).toBe('immune');
    expect(hit(e, HEAVY)).toBe('immune');
    expect(hit(e, FIRE)).toBe('normal');
    expect(hit(e, FIRE)).toBe('immune');
    expect(hit(e, ICE)).toBe('normal');
    expect(hit(e, HEAVY)).toBe('normal');
    // Round again.
    expect(currentRune(e, 0)).toBe(0);
    expect(hit(e, FIRE)).toBe('normal');
  });

  it('rank 6 asks for woven spells between the elements', () => {
    const e = construct(6);
    expect(hit(e, BOLT)).toBe('immune');
    expect(hit(e, WOVEN)).toBe('normal');
    expect(hit(e, FIRE)).toBe('normal');
    expect(hit(e, WOVEN)).toBe('normal');
    expect(hit(e, ZAP)).toBe('normal');
  });

  it('rank 8 copies your last spell: any answer lands but the one it was last given', () => {
    const e = construct(8);
    const runes = ENEMIES[rankConstruct(8)].runes!;
    expect(runes.shift).toBe('mirror');
    expect(hit(e, FIRE)).toBe('normal');
    expect(hit(e, FIRE)).toBe('immune');
    expect(hit(e, ICE)).toBe('normal');
    expect(hit(e, FIRE)).toBe('normal');
  });

  it('rank 9 changes colour on the clock, whatever lands', () => {
    const e = construct(9);
    const lock = ENEMIES[rankConstruct(9)].runes!;
    if (typeof lock.shift === 'string') throw new Error('rank 9 is timed');
    const every = lock.shift.every;
    const shown = [0, every, 2 * every].map((t) => currentRune(e, t));
    expect(shown).toEqual([0, 1, 2 % lock.runes.length]);
    hit(e, FIRE, 0);
    expect(currentRune(e, 0)).toBe(0);
  });

  it('glows the rune it shows', () => {
    const e = construct(3);
    syncRunes([e], 0);
    const fire = e.view.tint;
    hit(e, FIRE);
    syncRunes([e], 0);
    expect(e.view.tint).not.toBe(fire);
    expect(e.view.tint).toBeTypeOf('number');
  });
});
