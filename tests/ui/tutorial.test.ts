import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../../src/sim/events';
import { KEYS, PAD } from '../../src/input/bindings';
import { Tutorial, counterPrompt, tipFor, tipText } from '../../src/ui/tutorial';

const ME = 1;
const hit = (attacker: number, affinity: 'weak' | 'normal' | 'resist'): SimEvent => ({
  type: 'hit', attacker, target: 9, move: 'light1', damage: 10, kind: 'physical', affinity, crit: false, heavy: false, pos: { x: 0, y: 0, z: 0 }, hitstop: 0,
});
const telegraph = (unblockable: boolean): SimEvent => ({ type: 'telegraph', entity: 9, move: 'slam', ticks: 40, unblockable });

describe('first-time hints (plan §6.4)', () => {
  it('each moment earns its tip', () => {
    expect(tipFor(telegraph(true), ME)).toBe('unblockable');
    expect(tipFor(telegraph(false), ME)).toBe('lockOn');
    expect(tipFor(hit(ME, 'resist'), ME)).toBe('resisted');
    expect(tipFor(hit(ME, 'weak'), ME)).toBe('weak');
    expect(tipFor(hit(ME, 'normal'), ME)).toBeNull();
    expect(tipFor({ type: 'noMana', entity: ME, spell: 'bolt' }, ME)).toBe('noMana');
    expect(tipFor({ type: 'parry', attacker: 9, target: ME, projectile: false, pos: { x: 0, y: 0, z: 0 }, stun: 75 }, ME)).toBe('parried');
    expect(tipFor({ type: 'block', attacker: 9, target: ME, damage: 2, guardBreak: false, pos: { x: 0, y: 0, z: 0 } }, ME)).toBe('blocked');
    expect(tipFor({ type: 'spellLearned', entity: ME, spell: 'blast' }, ME)).toBe('newSpell');
  });

  it("another entity's moments don't count", () => {
    expect(tipFor(hit(5, 'resist'), ME)).toBeNull();
    expect(tipFor({ type: 'noMana', entity: 5, spell: 'bolt' }, ME)).toBeNull();
    expect(tipFor({ type: 'parry', attacker: ME, target: 5, projectile: false, pos: { x: 0, y: 0, z: 0 }, stun: 75 }, ME)).toBeNull();
    expect(tipFor({ type: 'block', attacker: ME, target: 5, damage: 2, guardBreak: false, pos: { x: 0, y: 0, z: 0 } }, ME)).toBeNull();
  });

  it('a parried coin has no riposte to teach', () => {
    expect(tipFor({ type: 'parry', attacker: 9, target: ME, projectile: true, pos: { x: 0, y: 0, z: 0 } }, ME)).toBeNull();
  });

  it('a tip shows once per session', () => {
    const t = new Tutorial();
    expect(t.tip(hit(ME, 'resist'), ME, 'pad')).toMatch(/Resisted/);
    expect(t.tip(hit(ME, 'resist'), ME, 'pad')).toBeNull();
    expect(t.tip(hit(ME, 'weak'), ME, 'pad')).toMatch(/Weak spot/);
  });

  it('button names follow the device', () => {
    expect(tipText('unblockable', 'pad')).toContain('B');
    expect(tipText('unblockable', 'kbm')).toContain('with C');
    expect(tipText('lockOn', 'pad')).toContain('RS');
    expect(tipText('parried', 'kbm')).toContain('RMB');
    expect(tipText('parried', 'pad')).toContain('RT');
    expect(tipText('blocked', 'pad')).toContain('LB');
    expect(tipText('blocked', 'kbm')).toContain('Tap Q just before');
  });

  it('names the buttons the player bound, not the defaults', () => {
    const dodgeKey = [...KEYS.dodge], dodgePad = [...PAD.dodge];
    try {
      KEYS.dodge.splice(0, KEYS.dodge.length, 'KeyK');
      PAD.dodge.splice(0, PAD.dodge.length, 'x');
      expect(tipText('unblockable', 'kbm')).toContain('with K');
      expect(tipText('unblockable', 'pad')).toContain('with X');
      expect(tipText('unblockable', 'pad', 'playstation')).not.toContain('with X!');
    } finally {
      KEYS.dodge.splice(0, KEYS.dodge.length, ...dodgeKey);
      PAD.dodge.splice(0, PAD.dodge.length, ...dodgePad);
    }
  });
});

// QA PLAY-03: a Soldier was told "Cast with 1 2 3 4", which are the weapon slots with a gun in hand.
describe('hints with a gun in hand', () => {
  const learned: SimEvent = { type: 'spellLearned', entity: ME, spell: 'blast' };

  it('a new spell names the gun layout keys', () => {
    expect(tipText('newSpell', 'kbm', 'xbox', true)).toBe('New spell! Cast with E Y Z X.');
    expect(tipText('newSpell', 'pad', 'xbox', true)).toBe('New spell! Cast with LB + a face button.');
    expect(tipText('newSpell', 'kbm')).toBe('New spell! Cast with 1 2 3 4.');
    expect(new Tutorial().tip(learned, ME, 'kbm', 'xbox', true)).toContain('E Y Z X');
  });

  it('out of mana says what refills it', () => {
    expect(tipText('noMana', 'kbm', 'xbox', true)).toBe('Out of mana. Melee hits (Q) refill it.');
    expect(tipText('noMana', 'pad', 'xbox', true)).toContain('(RB)');
    expect(tipText('noMana', 'kbm')).toBe('Out of mana. Staff hits refill it.');
  });

  it('says nothing about blocking, and keeps that hint for a staff', () => {
    const t = new Tutorial();
    const block: SimEvent = { type: 'block', attacker: 9, target: ME, damage: 2, guardBreak: false, pos: { x: 0, y: 0, z: 0 } };
    expect(t.tip(block, ME, 'kbm', 'xbox', true)).toBeNull();
    expect(t.tip(block, ME, 'kbm')).toContain('Blocked!');
  });

  it('a warning shows at once, a hint only while it helps, a new spell waits its turn', () => {
    const t = new Tutorial();
    expect(t.toast(telegraph(true), ME, 'kbm')).toMatchObject({ now: true });
    expect(t.toast(telegraph(false), ME, 'kbm')?.fresh).toBeGreaterThan(0);
    expect(t.toast(learned, ME, 'kbm')).toEqual({ text: 'New spell! Cast with 1 2 3 4.' });
  });
});

describe('the counter-attack prompt', () => {
  const block = { kind: 'block', t: 0, parryTicks: 0 } as const;
  const hitstun = { kind: 'hitstun', t: 0, dur: 18, knockdown: false } as const;

  it('offers the riposte first, then the guard counter, with the ticks left', () => {
    expect(counterPrompt({ action: block, riposteUntil: 130, guardCounterUntil: 110 }, 100)).toEqual({ text: 'Riposte!', ticks: 30 });
    expect(counterPrompt({ action: null, riposteUntil: 0, guardCounterUntil: 110 }, 100)).toEqual({ text: 'Counter!', ticks: 10 });
  });

  it('is gone when the window closes, and while the player cannot act on it', () => {
    expect(counterPrompt({ action: null, riposteUntil: 100, guardCounterUntil: 100 }, 100)).toBeNull();
    expect(counterPrompt({ action: hitstun, riposteUntil: 130, guardCounterUntil: 130 }, 100)).toBeNull();
  });
});
