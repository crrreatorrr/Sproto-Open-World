import { describe, expect, it, vi } from 'vitest';
import { DIALOGUE } from '../../src/content/dialogue';
import { ENEMIES } from '../../src/content/enemies';
import { ITEMS } from '../../src/content/items';
import { DROPS, MERCHANTS } from '../../src/content/loot';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { EXPANSION_PACKS } from '../../src/content/packs/expansion';
import { PACHA_MERCHANTS } from '../../src/content/packs/pacha';
import { QUESTS } from '../../src/content/quests';

describe('expansion packs', () => {
  it('every expansion pack entry reaches its shared table', () => {
    expect(EXPANSION_PACKS).toHaveLength(7);
    const shared: [keyof (typeof EXPANSION_PACKS)[number], Record<string, unknown>][] = [
      ['enemies', ENEMIES], ['npcs', NPCS], ['items', ITEMS], ['objects', OBJECTS],
      ['quests', QUESTS], ['dialogue', DIALOGUE], ['drops', DROPS],
    ];
    for (const pack of EXPANSION_PACKS) {
      for (const [table, registry] of shared) {
        for (const [key, def] of Object.entries(pack[table] as Record<string, unknown>)) {
          // An elite or boss with a size entry is registered as its scaled copy (enemyScale.ts), so match the id.
          if (table === 'enemies') expect((registry[key] as { id?: string } | undefined)?.id, `${pack.id}.${table}.${key}`).toBe((def as { id: string }).id);
          else expect(registry[key], `${pack.id}.${table}.${key}`).toBe(def);
        }
      }
    }
    for (const [key, def] of Object.entries(PACHA_MERCHANTS)) expect(MERCHANTS[key]).toBe(def);
  });

  const TABLES = ['enemies', 'npcs', 'items', 'objects', 'quests', 'dialogue', 'drops'] as const;

  it('no pack key is in another pack', () => {
    for (const table of TABLES) {
      const seen = new Map<string, string>();
      for (const pack of EXPANSION_PACKS) {
        for (const key of Object.keys(pack[table])) {
          expect(seen.get(key), `${table}.${key}: ${pack.id} and ${seen.get(key)}`).toBeUndefined();
          seen.set(key, pack.id);
        }
      }
    }
  });

  it('no pack key overwrites a base entry', async () => {
    // Build the registries again with every pack emptied, so a base key a pack reuses is seen.
    const packs: [string, string][] = [
      ['dreamersPath', 'DREAM'], ['bellmere', 'BELL'], ['willowrun', 'WILLOW'], ['maple', 'MAPLE'],
      ['frostspine', 'FROST'], ['life', 'LIFE'], ['pacha', 'PACHA'],
    ];
    vi.resetModules();
    for (const [file, P] of packs) {
      vi.doMock(`../../src/content/packs/${file}`, () => ({
        [`${P}_ENEMIES`]: {}, [`${P}_NPCS`]: {}, [`${P}_ITEMS`]: {}, [`${P}_OBJECTS`]: {}, [`${P}_QUESTS`]: {},
        [`${P}_DIALOGUE`]: {}, [`${P}_DROPS`]: {}, [`${P}_REGION`]: {}, PACHA_MERCHANTS: {}, PACHA_SPELL_IDS: [],
        [`${P}_ELEMENTS`]: {}, [`${P}_SIZES`]: {}, [`${P}_AI_STYLES`]: {}, [`${P}_QUEST_CLUES`]: {},
      }));
    }
    try {
      const base: Record<(typeof TABLES)[number], Record<string, unknown>> = {
        enemies: (await import('../../src/content/enemies')).ENEMIES,
        npcs: (await import('../../src/content/npcs')).NPCS,
        items: (await import('../../src/content/items')).ITEMS,
        objects: (await import('../../src/content/objects')).OBJECTS,
        quests: (await import('../../src/content/quests')).QUESTS,
        dialogue: (await import('../../src/content/dialogue')).DIALOGUE,
        drops: (await import('../../src/content/loot')).DROPS,
      };
      expect(Object.keys(base.enemies).length).toBeGreaterThan(0);
      for (const table of TABLES) {
        for (const pack of EXPANSION_PACKS) {
          for (const key of Object.keys(pack[table])) expect(base[table], `${pack.id}.${table}.${key} overwrites a base entry`).not.toHaveProperty(key);
        }
      }
      const baseMerchants = (await import('../../src/content/loot')).MERCHANTS;
      for (const key of Object.keys(PACHA_MERCHANTS)) expect(baseMerchants, `merchant ${key}`).not.toHaveProperty(key);
    } finally {
      for (const [file] of packs) vi.doUnmock(`../../src/content/packs/${file}`);
      vi.resetModules();
    }
  });
});
