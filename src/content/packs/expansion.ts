/**
 * The seven expansion packs' tables in one list: what `expansionRegistry.ts` merges into the shared
 * tables, and what tests and tools walk. Only the lazy expansion chunk (and tests) may import this.
 */
import { withCreatureModels } from '../creatureModels';
import type { DialogueGraph } from '../dialogue';
import type { EnemyDef } from '../enemies';
import type { ItemDef } from '../items';
import type { DropTable, MerchantDef } from '../loot';
import type { NpcDef } from '../npcs';
import type { ObjectDef } from '../objects';
import type { QuestDef } from '../quests';
import type { SpellDef, SpellElement, SpellId } from '../spells';
import type { AmbientAnimals } from '../world/ambient';
import type { AreaDef } from '../world/areas';
import type { RegionContent } from '../world/sproutvaleContent';
import type { DialoguePatch } from './c4';
import { DREAM_AI_STYLES, DREAM_DIALOGUE, DREAM_DIALOGUE_PATCHES, DREAM_DROPS, DREAM_ELEMENTS, DREAM_ENEMIES, DREAM_ITEMS, DREAM_NPCS, DREAM_OBJECTS, DREAM_QUESTS, DREAM_QUEST_CLUES, DREAM_REGION, DREAM_SHRINE_TITLES, DREAM_SIZES } from './dreamersPath';
import { BELL_AI_STYLES, BELL_DIALOGUE, BELL_DROPS, BELL_ELEMENTS, BELL_ENEMIES, BELL_ITEMS, BELL_NPCS, BELL_OBJECTS, BELL_QUESTS, BELL_QUEST_CLUES, BELL_REGION, BELL_SIZES } from './bellmere';
import { WILLOW_AI_STYLES, WILLOW_DIALOGUE, WILLOW_DROPS, WILLOW_ELEMENTS, WILLOW_ENEMIES, WILLOW_ITEMS, WILLOW_NPCS, WILLOW_OBJECTS, WILLOW_QUESTS, WILLOW_QUEST_CLUES, WILLOW_REGION, WILLOW_SIZES } from './willowrun';
import { MAPLE_AI_STYLES, MAPLE_DIALOGUE, MAPLE_DROPS, MAPLE_ELEMENTS, MAPLE_ENEMIES, MAPLE_ITEMS, MAPLE_NPCS, MAPLE_OBJECTS, MAPLE_QUESTS, MAPLE_QUEST_CLUES, MAPLE_REGION, MAPLE_SIZES } from './maple';
import { FROST_AI_STYLES, FROST_DIALOGUE, FROST_DROPS, FROST_ELEMENTS, FROST_ENEMIES, FROST_ITEMS, FROST_NPCS, FROST_OBJECTS, FROST_QUESTS, FROST_QUEST_CLUES, FROST_REGION, FROST_SIZES } from './frostspine';
import { LIFE_AI_STYLES, LIFE_ANIMALS, LIFE_DIALOGUE, LIFE_DROPS, LIFE_ELEMENTS, LIFE_ENEMIES, LIFE_ITEMS, LIFE_MERCHANTS, LIFE_NPCS, LIFE_OBJECTS, LIFE_QUESTS, LIFE_QUEST_CLUES, LIFE_REGION, LIFE_SIZES } from './life';
import { PACHA_AI_STYLES, PACHA_DIALOGUE, PACHA_DIALOGUE_PATCHES, PACHA_DROPS, PACHA_ELEMENTS, PACHA_ENEMIES, PACHA_ITEMS, PACHA_MAP_AREAS, PACHA_MERCHANTS, PACHA_NPCS, PACHA_OBJECTS, PACHA_QUESTS, PACHA_QUEST_CLUES, PACHA_PACK_REGION, PACHA_SHRINE_TITLES, PACHA_SIZES, PACHA_SPELLS } from './pacha';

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
  /** Each enemy's element (elements.ts's ENEMY_ELEMENTS). */
  elements: Record<string, SpellElement | null>;
  /** Each elite and boss's size multiple (enemyScale.ts's ENEMY_SIZES). */
  sizes: Record<string, number>;
  /** Each fighter's AI style, by an existing AI_STYLES key (packs/aiStyles.ts). */
  aiStyles: Record<string, string>;
  /** Each quest's log clue (quests.ts's QUEST_CLUES). */
  clues: Record<string, string>;
  /** New merchants (loot.ts's MERCHANTS). */
  merchants: Record<string, MerchantDef>;
  /** New shrines' display names (packs/shrines.ts's SHRINE_TITLES). */
  shrineTitles?: Record<string, string>;
  /** Pacha's named places (world/areas.ts's PACHA_AREAS): its map's labels and god mode's warps. */
  mapAreas?: readonly AreaDef[];
  /** New spells (spells.ts's SPELLS). */
  spells?: Partial<Record<SpellId, SpellDef>>;
  /** Ambient animals, render-only (world/ambient.ts's EXPANSION_ANIMALS). */
  animals?: AmbientAnimals;
  /**
   * New lines for characters the base game already has (Elder Pepe, Collector Pepe, Tansy): entry
   * rules spliced in before an existing rule, and new nodes. No existing node or rule changes.
   */
  dialoguePatches?: readonly DialoguePatch[];
}

export const EXPANSION_PACKS: readonly ExpansionPack[] = [
  {
    id: 'dreamersPath', enemies: withCreatureModels(DREAM_ENEMIES), npcs: DREAM_NPCS, items: DREAM_ITEMS, objects: DREAM_OBJECTS, quests: DREAM_QUESTS, dialogue: DREAM_DIALOGUE,
    drops: DREAM_DROPS, region: DREAM_REGION, elements: DREAM_ELEMENTS, sizes: DREAM_SIZES, aiStyles: DREAM_AI_STYLES, clues: DREAM_QUEST_CLUES, merchants: {},
    shrineTitles: DREAM_SHRINE_TITLES, dialoguePatches: DREAM_DIALOGUE_PATCHES,
  },
  {
    id: 'bellmere', enemies: withCreatureModels(BELL_ENEMIES), npcs: BELL_NPCS, items: BELL_ITEMS, objects: BELL_OBJECTS, quests: BELL_QUESTS, dialogue: BELL_DIALOGUE,
    drops: BELL_DROPS, region: BELL_REGION, elements: BELL_ELEMENTS, sizes: BELL_SIZES, aiStyles: BELL_AI_STYLES, clues: BELL_QUEST_CLUES, merchants: {},
  },
  {
    id: 'willowrun', enemies: withCreatureModels(WILLOW_ENEMIES), npcs: WILLOW_NPCS, items: WILLOW_ITEMS, objects: WILLOW_OBJECTS, quests: WILLOW_QUESTS, dialogue: WILLOW_DIALOGUE,
    drops: WILLOW_DROPS, region: WILLOW_REGION, elements: WILLOW_ELEMENTS, sizes: WILLOW_SIZES, aiStyles: WILLOW_AI_STYLES, clues: WILLOW_QUEST_CLUES, merchants: {},
  },
  {
    id: 'maple', enemies: withCreatureModels(MAPLE_ENEMIES), npcs: MAPLE_NPCS, items: MAPLE_ITEMS, objects: MAPLE_OBJECTS, quests: MAPLE_QUESTS, dialogue: MAPLE_DIALOGUE,
    drops: MAPLE_DROPS, region: MAPLE_REGION, elements: MAPLE_ELEMENTS, sizes: MAPLE_SIZES, aiStyles: MAPLE_AI_STYLES, clues: MAPLE_QUEST_CLUES, merchants: {},
  },
  {
    id: 'frostspine', enemies: withCreatureModels(FROST_ENEMIES), npcs: FROST_NPCS, items: FROST_ITEMS, objects: FROST_OBJECTS, quests: FROST_QUESTS, dialogue: FROST_DIALOGUE,
    drops: FROST_DROPS, region: FROST_REGION, elements: FROST_ELEMENTS, sizes: FROST_SIZES, aiStyles: FROST_AI_STYLES, clues: FROST_QUEST_CLUES, merchants: {},
  },
  {
    id: 'life', enemies: withCreatureModels(LIFE_ENEMIES), npcs: LIFE_NPCS, items: LIFE_ITEMS, objects: LIFE_OBJECTS, quests: LIFE_QUESTS, dialogue: LIFE_DIALOGUE,
    drops: LIFE_DROPS, region: LIFE_REGION, elements: LIFE_ELEMENTS, sizes: LIFE_SIZES, aiStyles: LIFE_AI_STYLES, clues: LIFE_QUEST_CLUES, merchants: LIFE_MERCHANTS,
    animals: LIFE_ANIMALS,
  },
  {
    id: 'pacha', enemies: withCreatureModels(PACHA_ENEMIES), npcs: PACHA_NPCS, items: PACHA_ITEMS, objects: PACHA_OBJECTS, quests: PACHA_QUESTS, dialogue: PACHA_DIALOGUE,
    drops: PACHA_DROPS, region: PACHA_PACK_REGION, elements: PACHA_ELEMENTS, sizes: PACHA_SIZES, aiStyles: PACHA_AI_STYLES, clues: PACHA_QUEST_CLUES, merchants: PACHA_MERCHANTS,
    shrineTitles: PACHA_SHRINE_TITLES, mapAreas: PACHA_MAP_AREAS, spells: PACHA_SPELLS, dialoguePatches: PACHA_DIALOGUE_PATCHES,
  },
];
