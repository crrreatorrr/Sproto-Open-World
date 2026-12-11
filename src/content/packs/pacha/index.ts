/**
 * Pacha's content pack: the sub-files merged into the one set of tables the registries take.
 * Pure data, and only `import type` from the registries, so it never takes part in an import cycle.
 */
import type { DialogueGraph } from '../../dialogue';
import type { EnemyDef } from '../../enemies';
import type { ItemDef } from '../../items';
import type { DropTable } from '../../loot';
import type { NpcDef } from '../../npcs';
import type { ObjectDef } from '../../objects';
import type { QuestDef } from '../../quests';
import type { RegionContent } from '../../world/sproutvaleContent';
import type { SpellElement } from '../../spells';
import {
  PACHA_CREATURE_AI_STYLES, PACHA_CREATURE_CAMPS, PACHA_CREATURE_DROPS, PACHA_CREATURE_ELEMENTS, PACHA_CREATURE_ITEMS, PACHA_CREATURE_SIZES, PACHA_CREATURES,
} from './creatures';
import { PACHA_GIFT_REGION } from './gifts';
import { PACHA_LESSON_DROPS, PACHA_LESSON_ELEMENTS, PACHA_LESSON_ENEMIES, PACHA_LESSON_ITEMS } from './lessons';
import { PACHA_NPC_DEFS, PACHA_OBJECT_DEFS, PACHA_QUEST_CLUE_DEFS, PACHA_QUEST_DEFS, PACHA_QUEST_DIALOGUE } from './quests';
import { PACHA_RANK_DROPS, PACHA_RANK_ELEMENTS, PACHA_RANK_ENEMIES, PACHA_RANK_ITEMS } from './ranks';
import { PACHA_PLACEMENTS } from './region';
import { PACHA_SHOP_ITEMS } from './shop';
import { PACHA_STAFF_ITEMS } from './staffs';
import { PACHA_TRIAL_REGION } from './trials';
import { PACHA_WIZARD_PATCHES, WIZARD, WIZARD_AT } from './wizard';

export { PACHA_MAP_AREAS, PACHA_SHRINE_TITLES } from './region';
export { PACHA_MERCHANTS } from './shop';
export { PACHA_SPELL_IDS, PACHA_SPELLS } from './spells';
/** New lines for Elder Pepe and Granny Nod ("The Last Verse"). */
export const PACHA_DIALOGUE_PATCHES = PACHA_WIZARD_PATCHES;

export const PACHA_ENEMIES: Record<string, EnemyDef> = { ...PACHA_CREATURES, ...PACHA_LESSON_ENEMIES, ...PACHA_RANK_ENEMIES };
export const PACHA_ELEMENTS: Record<string, SpellElement | null> = { ...PACHA_CREATURE_ELEMENTS, ...PACHA_LESSON_ELEMENTS, ...PACHA_RANK_ELEMENTS };
export const PACHA_SIZES: Record<string, number> = { ...PACHA_CREATURE_SIZES };
export const PACHA_AI_STYLES: Record<string, string> = { ...PACHA_CREATURE_AI_STYLES };
export const PACHA_NPCS: Record<string, NpcDef> = { ...PACHA_NPC_DEFS };
export const PACHA_ITEMS: Record<string, ItemDef> = { ...PACHA_STAFF_ITEMS, ...PACHA_SHOP_ITEMS, ...PACHA_LESSON_ITEMS, ...PACHA_RANK_ITEMS, ...PACHA_CREATURE_ITEMS };
export const PACHA_OBJECTS: Record<string, ObjectDef> = { ...PACHA_OBJECT_DEFS };
export const PACHA_QUESTS: Record<string, QuestDef> = { ...PACHA_QUEST_DEFS };
export const PACHA_QUEST_CLUES: Record<string, string> = { ...PACHA_QUEST_CLUE_DEFS };
export const PACHA_DIALOGUE: Record<string, DialogueGraph> = { ...PACHA_QUEST_DIALOGUE };
export const PACHA_DROPS: Record<string, DropTable> = { ...PACHA_CREATURE_DROPS, ...PACHA_LESSON_DROPS, ...PACHA_RANK_DROPS };
/** The pieces' placements, list by list. */
const parts: Partial<RegionContent>[] = [
  PACHA_PLACEMENTS,
  { camps: [...PACHA_CREATURE_CAMPS] },
  PACHA_TRIAL_REGION,
  PACHA_GIFT_REGION,
  // The Grand Wizard at his Spire's foot, by the Spellbook stall, looking down the Glade.
  { npcs: [{ id: WIZARD, npc: WIZARD, pos: WIZARD_AT, yaw: -1.72 }] },
];
export const PACHA_REGION: Partial<RegionContent> = {};
for (const part of parts) {
  for (const [key, list] of Object.entries(part) as [keyof RegionContent, unknown[]][]) {
    (PACHA_REGION as Record<string, unknown[]>)[key] = [...((PACHA_REGION[key] as unknown[] | undefined) ?? []), ...list];
  }
}
