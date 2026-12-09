import { describe, expect, it } from 'vitest';
import { spellStats } from '../../src/content/spellStats';
import { ATTUNE_SLOTS, SPELLS, type SpellId } from '../../src/content/spells';
import type { UiAction } from '../../src/sim/commands';
import { applyEffects } from '../../src/sim/systems/rpg';
import { evs, rpgCtx, tick1, ui, village } from './m3Helpers';

/** Spell attunement (docs/superpowers/specs/2026-12-08-spell-attunement-design.md). */

const ALL = Object.keys(SPELLS) as SpellId[];
const eq = (slot: number, spell: SpellId | null): UiAction => ({ kind: 'equipSpell', slot, spell });
const attune = (spell: SpellId, on = true): UiAction => ({ kind: 'attuneSpell', spell, on });

async function knowing(spells: readonly SpellId[]) {
  const v = await village();
  applyEffects(rpgCtx(v.w), v.p, spells.map((s) => ({ learnSpell: s })));
  return v;
}

describe('the attuned set', () => {
  it('a new world attunes what it knows; learned spells join until the set holds 9', async () => {
    const { w, prog } = await knowing(ALL);
    expect(ATTUNE_SLOTS).toBe(9);
    expect(prog().attuned).toEqual(ALL.slice(0, 9));
    expect(prog().spells).toHaveLength(ALL.length);
    for (const s of prog().loadout) if (s) expect(prog().attuned).toContain(s);
    w.dispose();
  });

  it('attuning is refused away from a shrine, and works at one', async () => {
    const { w, prog } = await knowing(ALL);
    const out = ALL[9];
    const e = tick1(w, ui([attune(ALL[0], false)]));
    expect(evs(e, 'refused')).toMatchObject([{ action: 'attuneSpell' }]);
    expect(prog().attuned).toContain(ALL[0]);
    prog().atShrine = 'shrine_first_light';
    const full = tick1(w, ui([attune(out)]));
    expect(evs(full, 'refused')).toMatchObject([{ action: 'attuneSpell', reason: expect.stringContaining('full') }]);
    const swap = tick1(w, ui([attune(ALL[5], false), attune(out)]));
    expect(evs(swap, 'spellAttuned')).toMatchObject([{ spell: ALL[5], on: false }, { spell: out, on: true }]);
    expect(prog().attuned).not.toContain(ALL[5]);
    expect(prog().attuned).toContain(out);
    w.dispose();
  });

  it('letting a spell go takes it off its button', async () => {
    const { w, prog } = await knowing(['blast']);
    prog().atShrine = 'shrine_first_light';
    expect(prog().loadout).toContain('blast');
    tick1(w, ui([attune('blast', false)]));
    expect(prog().loadout).not.toContain('blast');
    expect(prog().attuned).not.toContain('blast');
    w.dispose();
  });

  it('away from a shrine only an attuned spell goes on a button', async () => {
    const { w, prog } = await knowing(ALL);
    const out = ALL[10];
    const e = tick1(w, ui([eq(0, out)]));
    expect(evs(e, 'refused')).toMatchObject([{ action: 'equipSpell', reason: expect.stringContaining('shrine') }]);
    expect(prog().loadout).not.toContain(out);
    const ok = tick1(w, ui([eq(0, ALL[6])]));
    expect(evs(ok, 'spellEquipped')).toMatchObject([{ slot: 0, spell: ALL[6], free: false }]);
    w.dispose();
  });

  it('at a shrine, equipping a known spell attunes it when there is room', async () => {
    const { w, prog } = await knowing(ALL);
    prog().atShrine = 'shrine_first_light';
    const out = ALL[10];
    expect(evs(tick1(w, ui([eq(0, out)])), 'refused')).toMatchObject([{ reason: expect.stringContaining('full') }]);
    tick1(w, ui([attune(ALL[7], false)]));
    const e = tick1(w, ui([eq(0, out)]));
    expect(evs(e, 'spellAttuned')).toMatchObject([{ spell: out, on: true }]);
    expect(prog().loadout[0]).toBe(out);
    w.dispose();
  });
});

describe('spell cards', () => {
  it('every stat is 0–100 and every spell has a category', () => {
    for (const id of ALL) {
      const s = spellStats(id);
      for (const n of [s.rating, s.mana ?? 0, s.speed, s.range ?? 0, s.cooldown]) {
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(100);
      }
      expect(s.categoryName).toBeTruthy();
    }
  });

  it('computed stats follow the numbers: faster, further and cheaper read that way', () => {
    expect(spellStats('bolt').speed).toBeGreaterThan(spellStats('blast').speed);
    expect(spellStats('bolt').mana!).toBeLessThan(spellStats('chainZap').mana!);
    expect(spellStats('bolt').range!).toBeGreaterThan(spellStats('frostNova').range!);
    expect(spellStats('healingBloom').cooldown).toBeGreaterThan(spellStats('bolt').cooldown);
    expect(spellStats('sproutSurge').mana).toBeNull();
    expect(spellStats('mirrorWard').range).toBeNull();
  });

  it('every spell that hits enemies has an element; support spells have none', () => {
    for (const id of ALL) {
      const support = ['mirrorWard', 'healingBloom', 'seekerSwarm'].includes(id);
      expect(spellStats(id).element === null, id).toBe(support);
    }
  });
});
