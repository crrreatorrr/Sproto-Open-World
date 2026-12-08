import { describe, expect, it } from 'vitest';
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
          expect(registry[key], `${pack.id}.${table}.${key}`).toBe(def);
        }
      }
    }
    for (const [key, def] of Object.entries(PACHA_MERCHANTS)) expect(MERCHANTS[key]).toBe(def);
  });
});
