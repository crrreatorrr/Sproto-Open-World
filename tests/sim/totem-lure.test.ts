import { describe, expect, it } from 'vitest';
import { SANDBOX } from '../../src/content/sandbox';
import type { Entity } from '../../src/sim/entity';
import { applyAffix } from '../../src/sim/systems/affixes';
import { tickTotems } from '../../src/sim/systems/relics';
import { combatWorld } from './combatHelpers';

// ENM-09: the Field Warden totem's lure skipped elites and bosses but not a Colossal (the affix
// that makes an enemy an elite everywhere else: parry stun, stagger, the vine, staff traits).

describe('the Field Warden totem', () => {
  it('lures a plain Grunt but not a Colossal one', async () => {
    const { w, p } = await combatWorld({ level: { ...SANDBOX, enemies: [] } });
    const plain = w.spawnEnemy('grunt', { x: 3, y: 0, z: 3 }, 0);
    const colossal = w.spawnEnemy('grunt', { x: -3, y: 0, z: 3 }, 0);
    applyAffix(colossal, 'colossal');
    const carrier = p as Entity;
    carrier.placedTotem = { id: 'totem_field_warden', age: 0, life: 600, x: 0, y: 0, z: 0, drawn: false, reflectAt: 0, splashed: false, lured: false, seeded: false };
    tickTotems(w.entities, w.now);
    expect(plain.brain!.lure).toBeDefined();
    expect(colossal.brain!.lure).toBeUndefined();
    w.dispose();
  });
});
