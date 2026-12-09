/** The seven expansion packs' tables in one list, so tests and tools can walk them all. */
import type { DialogueGraph } from '../dialogue';
import type { EnemyDef } from '../enemies';
import type { ItemDef } from '../items';
import type { DropTable } from '../loot';
import type { NpcDef } from '../npcs';
import type { ObjectDef } from '../objects';
import type { QuestDef } from '../quests';
import type { RegionContent } from '../world/sproutvaleContent';
import { DREAM_DIALOGUE, DREAM_DROPS, DREAM_ENEMIES, DREAM_ITEMS, DREAM_NPCS, DREAM_OBJECTS, DREAM_QUESTS, DREAM_REGION } from './dreamersPath';
import { BELL_DIALOGUE, BELL_DROPS, BELL_ENEMIES, BELL_ITEMS, BELL_NPCS, BELL_OBJECTS, BELL_QUESTS, BELL_REGION } from './bellmere';
import { WILLOW_DIALOGUE, WILLOW_DROPS, WILLOW_ENEMIES, WILLOW_ITEMS, WILLOW_NPCS, WILLOW_OBJECTS, WILLOW_QUESTS, WILLOW_REGION } from './willowrun';
import { MAPLE_DIALOGUE, MAPLE_DROPS, MAPLE_ENEMIES, MAPLE_ITEMS, MAPLE_NPCS, MAPLE_OBJECTS, MAPLE_QUESTS, MAPLE_REGION } from './maple';
import { FROST_DIALOGUE, FROST_DROPS, FROST_ENEMIES, FROST_ITEMS, FROST_NPCS, FROST_OBJECTS, FROST_QUESTS, FROST_REGION } from './frostspine';
import { LIFE_DIALOGUE, LIFE_DROPS, LIFE_ENEMIES, LIFE_ITEMS, LIFE_NPCS, LIFE_OBJECTS, LIFE_QUESTS, LIFE_REGION } from './life';
import { PACHA_DIALOGUE, PACHA_DROPS, PACHA_ENEMIES, PACHA_ITEMS, PACHA_NPCS, PACHA_OBJECTS, PACHA_QUESTS, PACHA_REGION } from './pacha';

export interface ExpansionPack {
  id: string;
  enemies: Record<string, EnemyDef>;
  npcs: Record<string, NpcDef>;
  items: Record<string, ItemDef>;
  objects: Record<string, ObjectDef>;
  quests: Record<string, QuestDef>;
  dialogue: Record<string, DialogueGraph>;
  drops: Record<string, DropTable>;
  region: Partial<RegionContent>;
}

export const EXPANSION_PACKS: readonly ExpansionPack[] = [
  { id: 'dreamersPath', enemies: DREAM_ENEMIES, npcs: DREAM_NPCS, items: DREAM_ITEMS, objects: DREAM_OBJECTS, quests: DREAM_QUESTS, dialogue: DREAM_DIALOGUE, drops: DREAM_DROPS, region: DREAM_REGION },
  { id: 'bellmere', enemies: BELL_ENEMIES, npcs: BELL_NPCS, items: BELL_ITEMS, objects: BELL_OBJECTS, quests: BELL_QUESTS, dialogue: BELL_DIALOGUE, drops: BELL_DROPS, region: BELL_REGION },
  { id: 'willowrun', enemies: WILLOW_ENEMIES, npcs: WILLOW_NPCS, items: WILLOW_ITEMS, objects: WILLOW_OBJECTS, quests: WILLOW_QUESTS, dialogue: WILLOW_DIALOGUE, drops: WILLOW_DROPS, region: WILLOW_REGION },
  { id: 'maple', enemies: MAPLE_ENEMIES, npcs: MAPLE_NPCS, items: MAPLE_ITEMS, objects: MAPLE_OBJECTS, quests: MAPLE_QUESTS, dialogue: MAPLE_DIALOGUE, drops: MAPLE_DROPS, region: MAPLE_REGION },
  { id: 'frostspine', enemies: FROST_ENEMIES, npcs: FROST_NPCS, items: FROST_ITEMS, objects: FROST_OBJECTS, quests: FROST_QUESTS, dialogue: FROST_DIALOGUE, drops: FROST_DROPS, region: FROST_REGION },
  { id: 'life', enemies: LIFE_ENEMIES, npcs: LIFE_NPCS, items: LIFE_ITEMS, objects: LIFE_OBJECTS, quests: LIFE_QUESTS, dialogue: LIFE_DIALOGUE, drops: LIFE_DROPS, region: LIFE_REGION },
  { id: 'pacha', enemies: PACHA_ENEMIES, npcs: PACHA_NPCS, items: PACHA_ITEMS, objects: PACHA_OBJECTS, quests: PACHA_QUESTS, dialogue: PACHA_DIALOGUE, drops: PACHA_DROPS, region: PACHA_REGION },
];
