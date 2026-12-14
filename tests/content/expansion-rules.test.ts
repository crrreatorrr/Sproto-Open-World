import { describe, expect, it } from 'vitest';
import { DIALOGUE } from '../../src/content/dialogue';
import { creatureModelFor } from '../../src/content/creatureModels';
import { ITEMS } from '../../src/content/items';
import { DROPS, MERCHANTS } from '../../src/content/loot';
import { EXPANSION_PACKS } from '../../src/content/packs/expansion';
import { OBJECTS } from '../../src/content/objects';
import { PACHA_SPELL_IDS } from '../../src/content/packs/pacha/spells';
import { QUESTS } from '../../src/content/quests';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';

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
    const tomeIds = Object.entries(ITEMS)
      .filter(([, it]) => it.teaches && PACHA_SPELL_IDS.includes(it.teaches))
      .map(([id]) => id);
    // Each tome is on the Grand Wizard's stock, and on no other merchant's.
    for (const id of tomeIds) {
      expect(MERCHANTS.grand_wizard?.stock, `${id} in grand_wizard stock`).toHaveProperty(id);
      for (const [mid, m] of Object.entries(MERCHANTS)) {
        if (mid !== 'grand_wizard') expect(m.stock, `${id} in ${mid}`).not.toHaveProperty(id);
      }
      for (const [did, d] of Object.entries(DROPS)) {
        expect((d.items ?? []).map((i) => i.item), `${id} dropped by ${did}`).not.toContain(id);
      }
      for (const c of WORLD_CONTENT.chests) {
        expect(c.chest.items.map((i) => i.item), `${id} in chest ${c.id}`).not.toContain(id);
      }
    }
    // No quest, dialogue line or object gives a tome or teaches a Pacha spell, tome or no tome.
    const sources: [string, unknown][] = [
      ...Object.entries(QUESTS).map(([id, q]): [string, unknown] => [`quest ${id}`, q]),
      ...Object.entries(DIALOGUE).map(([id, g]): [string, unknown] => [`dialogue ${id}`, g]),
      ...Object.entries(OBJECTS).map(([id, o]): [string, unknown] => [`object ${id}`, o]),
    ];
    for (const [name, src] of sources) {
      for (const e of effectsOf(src)) {
        if (e.give) expect(tomeIds, `${name} gives ${e.give}`).not.toContain(e.give);
        if (e.learnSpell) expect(PACHA_SPELL_IDS, `${name} teaches ${e.learnSpell}`).not.toContain(e.learnSpell);
      }
    }
    for (const id of PACHA_SPELL_IDS) {
      for (const [name, src] of sources) {
        for (const e of effectsOf(src)) expect(e.learnSpell, `${name} teaches ${id}`).not.toBe(id);
      }
    }
  });

  it('no Pacha spell is sold or dropped anywhere but the Grand Wizard', () => {
    expect(PACHA_SPELL_IDS.length).toBeGreaterThan(0);
    // Every Pacha spell has a tome, and the Grand Wizard sells it.
    const tomes = Object.values(ITEMS).filter((it) => it.teaches && PACHA_SPELL_IDS.includes(it.teaches));
    for (const id of PACHA_SPELL_IDS) {
      const its = tomes.filter((t) => t.teaches === id);
      expect(its.length, `${id}'s tome`).toBeGreaterThan(0);
      for (const t of its) expect(MERCHANTS.grand_wizard.stock[t.id], `${t.id} in the Spellbook`).toBeGreaterThan(0);
    }
    const tomeIds = new Set(tomes.map((t) => t.id));
    // No other merchant, drop table (an item, or a `when` drop), chest, or placed pickup has one.
    for (const [mid, m] of Object.entries(MERCHANTS)) {
      if (mid === 'grand_wizard') continue;
      for (const item of [...Object.keys(m.stock), ...Object.keys(m.prices ?? {}), ...Object.keys(m.after ?? {})]) expect(tomeIds.has(item), `${item} at ${mid}`).toBe(false);
    }
    for (const [did, d] of Object.entries(DROPS)) for (const it of d.items ?? []) expect(tomeIds.has(it.item), `${it.item} dropped by ${did}`).toBe(false);
    for (const pack of EXPANSION_PACKS) {
      for (const c of pack.region.chests ?? []) for (const it of c.chest.items) expect(tomeIds.has(it.item), `${it.item} in ${pack.id}'s chest ${c.id}`).toBe(false);
    }
    for (const c of WORLD_CONTENT.chests) for (const it of c.chest.items) expect(tomeIds.has(it.item), `${it.item} in chest ${c.id}`).toBe(false);
    // And nothing teaches the spell without the tome: no quest, line or object, in any pack.
    const sources: [string, unknown][] = EXPANSION_PACKS.flatMap((pack) => [
      ...Object.entries(pack.quests).map(([id, q]): [string, unknown] => [`${pack.id} quest ${id}`, q]),
      ...Object.entries(pack.dialogue).map(([id, g]): [string, unknown] => [`${pack.id} dialogue ${id}`, g]),
      ...Object.entries(pack.objects).map(([id, o]): [string, unknown] => [`${pack.id} object ${id}`, o]),
    ]);
    for (const [name, src] of sources) {
      for (const e of effectsOf(src)) {
        if (e.give) expect(tomeIds.has(e.give), `${name} gives ${e.give}`).toBe(false);
        if (e.learnSpell) expect(PACHA_SPELL_IDS, `${name} teaches ${e.learnSpell}`).not.toContain(e.learnSpell);
      }
    }
  });

  it('new characters use npc_<id> models', () => {
    for (const pack of EXPANSION_PACKS) {
      for (const [id, npc] of Object.entries(pack.npcs)) expect(npc.model, id).toBe('npc_' + id);
    }
  });

  it('new creatures keep their placeholder spec, drawn with a batch 5 model where one exists', () => {
    for (const pack of EXPANSION_PACKS) {
      for (const [id, def] of Object.entries(pack.enemies)) {
        expect(def.model, `${pack.id}: ${id}`).toBe(creatureModelFor(id) ?? 'placeholder');
        expect(def.placeholder?.shape, `${pack.id}: ${id}`).toBeDefined();
      }
    }
  });
});
