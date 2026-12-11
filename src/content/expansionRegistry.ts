/**
 * The expansion packs join the shared tables here, and only here. The base game never imports this
 * module or a pack: they load after Play in their own chunk (`ExpansionContent-*`, whose entry is
 * ExpansionContent.ts) through `loadExpansion()` in src/app/expansion.ts. Tests register them up
 * front (tests/setup/registerExpansion.ts). Pure.
 *
 * A pack never reuses a base key (tests/content/expansion-packs.test.ts), so merging after the base
 * tables are built leaves every base entry as it was.
 */
import { DIALOGUE } from './dialogue';
import { ENEMY_ELEMENTS } from './elements';
import { ENEMIES } from './enemies';
import { ENEMY_SIZES, scaleEnemy } from './enemyScale';
import { isExpansionRegistered, markExpansionRegistered } from './expansionState';
import { ITEMS } from './items';
import { DROPS, MERCHANTS } from './loot';
import { NPCS } from './npcs';
import { OBJECTS } from './objects';
import { addPackStyles } from './packs/aiStyles';
import { EXPANSION_PACKS } from './packs/expansion';
import { SHRINE_TITLES } from './packs/shrines';
import { QUEST_CLUES, QUESTS } from './quests';
import { SPELLS } from './spells';
import { EXPANSION_ANIMALS } from './world/ambient';
import { PACHA_AREAS } from './world/areas';
import type { RegionContent } from './world/sproutvaleContent';
import { WORLD_CONTENT } from './world/worldContent';

const REGION_KEYS = ['npcs', 'shrines', 'chests', 'mounts', 'objects', 'obstacles', 'enemies', 'camps', 'triggers', 'portals'] as const;

/** Every pack's placements in one region, in pack order: what a world already running still has to spawn. */
export const EXPANSION_CONTENT: Required<RegionContent> = {
  npcs: [], shrines: [], chests: [], mounts: [], objects: [], obstacles: [], enemies: [], camps: [], triggers: [], portals: [],
};
for (const pack of EXPANSION_PACKS) {
  for (const key of REGION_KEYS) (EXPANSION_CONTENT[key] as unknown[]).push(...((pack.region[key] as readonly unknown[] | undefined) ?? []));
}

/** Merge every pack into the shared tables. Safe to call again: only the first call does anything. */
export function registerExpansion(): void {
  if (isExpansionRegistered()) return;
  const sizes = ENEMY_SIZES as Record<string, number>;
  for (const pack of EXPANSION_PACKS) {
    Object.assign(ENEMIES, pack.enemies);
    Object.assign(ENEMY_ELEMENTS, pack.elements);
    Object.assign(sizes, pack.sizes);
    // An elite or boss is fought at its size (enemyScale.ts), as the base table's are.
    for (const [id, k] of Object.entries(pack.sizes)) if (pack.enemies[id]) ENEMIES[id] = scaleEnemy(pack.enemies[id], k);
    addPackStyles(pack.aiStyles);
    Object.assign(NPCS, pack.npcs);
    Object.assign(ITEMS, pack.items);
    Object.assign(OBJECTS, pack.objects);
    Object.assign(QUESTS, pack.quests);
    Object.assign(QUEST_CLUES, pack.clues);
    for (const [id, clue] of Object.entries(pack.clues)) if (QUESTS[id]) QUESTS[id].clue = clue;
    Object.assign(DIALOGUE, pack.dialogue);
    // New lines for an existing character: the first passing entry rule wins, so where they go matters.
    for (const patch of pack.dialoguePatches ?? []) {
      const graph = DIALOGUE[patch.graph];
      const at = graph.entry.findIndex((r) => r.node === patch.before);
      if (at < 0) throw new Error(`${pack.id}: ${patch.graph} has no entry rule for ${patch.before}`);
      for (const id of Object.keys(patch.nodes)) if (graph.nodes[id]) throw new Error(`${pack.id}: ${patch.graph}.${id} already exists`);
      graph.entry.splice(at, 0, ...patch.entry);
      Object.assign(graph.nodes, patch.nodes);
    }
    Object.assign(DROPS, pack.drops);
    Object.assign(MERCHANTS, pack.merchants);
    Object.assign(SHRINE_TITLES, pack.shrineTitles);
    Object.assign(SPELLS, pack.spells);
    PACHA_AREAS.push(...(pack.mapAreas ?? []));
    Object.assign(EXPANSION_ANIMALS.species, pack.animals?.species);
    EXPANSION_ANIMALS.habitats.push(...(pack.animals?.habitats ?? []));
  }
  // In place: the menus and the next world session read WORLD_CONTENT itself.
  for (const key of REGION_KEYS) (WORLD_CONTENT[key] as unknown[]).push(...EXPANSION_CONTENT[key]);
  markExpansionRegistered();
}
