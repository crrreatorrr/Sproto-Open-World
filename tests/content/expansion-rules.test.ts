import { describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/content/items';
import { DROPS, MERCHANTS } from '../../src/content/loot';
import { EXPANSION_PACKS } from '../../src/content/packs/expansion';
import { PACHA_SPELL_IDS } from '../../src/content/packs/pacha/spells';
import { QUESTS } from '../../src/content/quests';

type AnyObjective = { kind: string };
type AnyEffect = { give?: string; learnSpell?: string };

/** Every effect list in a quest: step and quest completion, and the step's own. */
function effectsOf(quest: unknown): AnyEffect[] {
  const out: AnyEffect[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (typeof o.give === 'string' || typeof o.learnSpell === 'string') out.push(o as AnyEffect);
      Object.values(o).forEach(walk);
    }
  };
  walk(quest);
  return out;
}

describe('expansion rules', () => {
  it('no new quest objective is a kill count', () => {
    for (const pack of EXPANSION_PACKS) {
      for (const q of Object.values(pack.quests)) {
        for (const step of q.steps) {
          const objectives: AnyObjective[] = [...step.objectives];
          if (step.bonus) objectives.push(step.bonus.objective);
          for (const o of objectives) expect(o.kind, `${q.id}/${step.id}`).not.toBe('kill');
        }
      }
    }
  });

  it('Pacha spells are sold only by the Grand Wizard', () => {
    const tomes = Object.entries(ITEMS).filter(([, it]) => it.teaches && PACHA_SPELL_IDS.includes(it.teaches));
    for (const [id, item] of tomes) {
      expect(MERCHANTS.grand_wizard?.stock, `${id} in grand_wizard stock`).toHaveProperty(id);
      for (const [mid, m] of Object.entries(MERCHANTS)) {
        if (mid !== 'grand_wizard') expect(m.stock, `${id} in ${mid}`).not.toHaveProperty(id);
      }
      for (const [did, d] of Object.entries(DROPS)) {
        expect((d.items ?? []).map((i) => i.item), `${id} dropped by ${did}`).not.toContain(id);
      }
      for (const pack of EXPANSION_PACKS) {
        for (const c of pack.region.chests ?? []) {
          expect(c.chest.items.map((i) => i.item), `${id} in chest ${c.id}`).not.toContain(id);
        }
      }
      for (const q of Object.values(QUESTS)) {
        for (const e of effectsOf(q)) {
          expect(e.give, `${q.id} gives ${id}`).not.toBe(id);
          expect(e.learnSpell, `${q.id} teaches ${item.teaches}`).not.toBe(item.teaches);
        }
      }
    }
  });

  it('new characters use npc_<id> models', () => {
    for (const pack of EXPANSION_PACKS) {
      for (const [id, npc] of Object.entries(pack.npcs)) expect(npc.model, id).toBe('npc_' + id);
    }
  });

  it.todo('new creatures use placeholders');
});
