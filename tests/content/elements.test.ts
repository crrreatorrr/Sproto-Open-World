import { describe, expect, it } from 'vitest';
import { ELEMENT_CHART, ELEMENT_MULT, ENEMY_ELEMENTS, elementAffinity, moveElement } from '../../src/content/elements';
import { ENEMIES } from '../../src/content/enemies';
import { SPELL_ELEMENTS, SPELLS, type SpellElement, type SpellId } from '../../src/content/spells';
import type { Entity } from '../../src/sim/entity';
import { computeDamage, type HitInfo } from '../../src/sim/combat/hits';

/** The element chart (content/elements.ts), approved by the owner on 2026-12-08. */

const ELEMENTS = Object.keys(SPELL_ELEMENTS) as SpellElement[];

describe('the element chart', () => {
  it('has a row for every element, naming only real elements, never weak and resistant at once', () => {
    expect(Object.keys(ELEMENT_CHART).sort()).toEqual([...ELEMENTS].sort());
    for (const [el, row] of Object.entries(ELEMENT_CHART)) {
      for (const x of [...row.weak, ...row.resist]) expect(ELEMENTS, `${el} names ${x}`).toContain(x);
      expect(row.weak.filter((x) => row.resist.includes(x)), el).toEqual([]);
      expect(new Set(row.weak).size + new Set(row.resist).size).toBe(row.weak.length + row.resist.length);
    }
  });

  it('weak ×1.5, resists ×0.5, anything else ×1, and no immunities', () => {
    expect(ELEMENT_MULT).toEqual({ weak: 1.5, normal: 1, resist: 0.5 });
  });

  it("the owner's example: Earth resists Lightning and Fire and is weak to Water", () => {
    expect(elementAffinity('lightning', 'earth')).toBe('resist');
    expect(elementAffinity('fire', 'earth')).toBe('resist');
    expect(elementAffinity('water', 'earth')).toBe('weak');
    expect(elementAffinity('arcane', 'earth')).toBe('normal');
  });

  it('no element on either side is neutral', () => {
    expect(elementAffinity(null, 'earth')).toBe('normal');
    expect(elementAffinity('fire', null)).toBe('normal');
    expect(elementAffinity(undefined, undefined)).toBe('normal');
  });

  it('a spell move has its element; melee, guns and enemy moves have none', () => {
    expect(moveElement('chainZap')).toBe('lightning');
    expect(moveElement('blast')).toBe('fire');
    expect(moveElement('mirrorWard')).toBeNull();
    for (const m of ['light1', 'heavy', 'projectile', 'riposte', 'constructor', 'toString']) expect(moveElement(m)).toBeNull();
  });

  it('every spell that hits enemies has an element', () => {
    for (const id of Object.keys(SPELLS) as SpellId[]) {
      const d = SPELLS[id];
      if (d.mv > 0) expect(d.element, id).toBeDefined();
    }
  });
});

describe('enemy elements', () => {
  it('every enemy is listed (null is neutral), and nothing else', () => {
    expect(Object.keys(ENEMY_ELEMENTS).sort()).toEqual(Object.keys(ENEMIES).sort());
    for (const el of Object.values(ENEMY_ELEMENTS)) if (el !== null) expect(ELEMENTS).toContain(el);
  });

  it('the training dummies are neutral, so the yard reads true numbers', () => {
    for (const [id, d] of Object.entries(ENEMIES)) if (d.dummy) expect(ENEMY_ELEMENTS[id], id).toBeNull();
  });
});

describe('damage', () => {
  const enemy = (def: string): Entity => ({ id: 2, kind: 'enemy', tf: { pos: { x: 0, y: 0, z: 0 } }, brain: { def }, combat: { defense: { physical: 0, arcane: 0 }, level: 1, action: null } }) as unknown as Entity;
  const player = { id: 1, kind: 'player', combat: { level: 1 } } as unknown as Entity;
  const hit = (move: string): HitInfo => ({ move, base: 100, kind: 'arcane', poise: 0, hitstun: 0, knockdown: false, pushback: 0, hitstop: 0, unblockable: true, heavy: false, crit: false, mana: 0, from: { x: 0, y: 0, z: 1 }, projectile: true });
  const dmg = (move: string, def: string) => computeDamage(player, enemy(def), hit(move));

  it('scales a spell by the chart, on top of the arcane affinity', () => {
    // Slinger (neutral) and the Rivet Gunner (Lightning) both take arcane at their own affinity.
    const neutral = dmg('chainZap', 'slinger');
    expect(neutral.elemental).toBe('normal');
    const earth = dmg('chainZap', 'brute');
    expect(earth.elemental).toBe('resist');
    const water = dmg('chainZap', 'blue_monster');
    expect(water.elemental).toBe('weak');
    const arcaneMult = (def: string) => ({ weak: 1.5, normal: 1, resist: 0.5 })[ENEMIES[def].profile.damage.arcane];
    expect(earth.damage).toBe(Math.round(100 * arcaneMult('brute') * 0.5));
    expect(water.damage).toBe(Math.round(100 * arcaneMult('blue_monster') * 1.5));
  });

  it('leaves melee and element-less spells alone', () => {
    expect(dmg('light1', 'brute').elemental).toBe('normal');
    expect(dmg('mirrorWard', 'brute').elemental).toBe('normal');
  });

  it('players have no element', () => {
    const p2 = { ...player, combat: { defense: { physical: 0, arcane: 0 }, level: 1, action: null } } as unknown as Entity;
    expect(computeDamage(player, p2, hit('blast')).elemental).toBe('normal');
  });
});
