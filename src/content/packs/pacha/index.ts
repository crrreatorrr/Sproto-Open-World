/**
 * Pacha's content pack: the sub-files merged into the one set of tables the registries take.
 * Pure data, and only `import type` from the registries, so it never takes part in an import cycle.
 */
import type { DialogueGraph } from '../../dialogue';
import type { EnemyDef } from '../../enemies';
import type { ItemDef } from '../../items';
import type { DropTable, MerchantDef } from '../../loot';
import type { NpcDef } from '../../npcs';
import type { ObjectDef } from '../../objects';
import type { QuestDef } from '../../quests';
import type { RegionContent } from '../../world/sproutvaleContent';
import type { SpellElement } from '../../spells';
import type { DialoguePatch } from '../c4';
import {
  PACHA_CREATURE_AI_STYLES, PACHA_CREATURE_CAMPS, PACHA_CREATURE_DROPS, PACHA_CREATURE_ELEMENTS, PACHA_CREATURE_ITEMS, PACHA_CREATURE_SIZES, PACHA_CREATURES,
} from './creatures';
import { PACHA_GIFT_REGION } from './gifts';
import { PACHA_LESSON_DROPS, PACHA_LESSON_ELEMENTS, PACHA_LESSON_ENEMIES, PACHA_LESSON_ITEMS } from './lessons';
import { PACHA_NPC_DEFS, PACHA_OBJECT_DEFS, PACHA_QUEST_CLUE_DEFS, PACHA_QUEST_DEFS, PACHA_QUEST_DIALOGUE } from './quests';
import { PACHA_RANK_DROPS, PACHA_RANK_ELEMENTS, PACHA_RANK_ENEMIES, PACHA_RANK_ITEMS } from './ranks';
import { PACHA_PLACEMENTS } from './region';
import { RESIDENT_DIALOGUE, RESIDENT_NPCS, RESIDENT_REGION } from './residents';
import { SECRET_DIALOGUE, SECRET_DIALOGUE_PATCHES, SECRET_ITEMS, SECRET_NPCS, SECRET_OBJECTS, SECRET_QUESTS, SECRET_QUEST_CLUES, SECRET_REGION } from './secrets';
import { PACHA_MERCHANTS as SHOP_MERCHANTS, PACHA_SHOP_ITEMS } from './shop';
import { FENNEL_DIALOGUE, FENNEL_MERCHANTS, FENNEL_NPCS, FENNEL_REGION } from './fennel';
import { PACHA_STAFF_ITEMS } from './staffs';
import { PACHA_TRIAL_REGION } from './trials';
import { PACHA_WIZARD_PATCHES, WIZARD, WIZARD_AT } from './wizard';

export { PACHA_MAP_AREAS, PACHA_SHRINE_TITLES } from './region';
export { PACHA_SPELL_IDS, PACHA_SPELLS } from './spells';
/** Pacha's lines for characters other packs own: Elder Pepe's and Granny Nod's ("The Last Verse"), the Grand Wizard's, Pip's and Granny Nod's (secrets.ts). */
export const PACHA_DIALOGUE_PATCHES: readonly DialoguePatch[] = [...PACHA_WIZARD_PATCHES, ...SECRET_DIALOGUE_PATCHES];

export const PACHA_ENEMIES: Record<string, EnemyDef> = { ...PACHA_CREATURES, ...PACHA_LESSON_ENEMIES, ...PACHA_RANK_ENEMIES };
export const PACHA_ELEMENTS: Record<string, SpellElement | null> = { ...PACHA_CREATURE_ELEMENTS, ...PACHA_LESSON_ELEMENTS, ...PACHA_RANK_ELEMENTS };
export const PACHA_SIZES: Record<string, number> = { ...PACHA_CREATURE_SIZES };
export const PACHA_AI_STYLES: Record<string, string> = { ...PACHA_CREATURE_AI_STYLES };
export const PACHA_NPCS: Record<string, NpcDef> = { ...PACHA_NPC_DEFS, ...SECRET_NPCS, ...RESIDENT_NPCS, ...FENNEL_NPCS };
export const PACHA_ITEMS: Record<string, ItemDef> = { ...PACHA_STAFF_ITEMS, ...PACHA_SHOP_ITEMS, ...PACHA_LESSON_ITEMS, ...PACHA_RANK_ITEMS, ...PACHA_CREATURE_ITEMS, ...SECRET_ITEMS };
export const PACHA_OBJECTS: Record<string, ObjectDef> = { ...PACHA_OBJECT_DEFS, ...SECRET_OBJECTS };
export const PACHA_QUESTS: Record<string, QuestDef> = { ...PACHA_QUEST_DEFS, ...SECRET_QUESTS };
export const PACHA_QUEST_CLUES: Record<string, string> = { ...PACHA_QUEST_CLUE_DEFS, ...SECRET_QUEST_CLUES };
export const PACHA_DIALOGUE: Record<string, DialogueGraph> = { ...PACHA_QUEST_DIALOGUE, ...SECRET_DIALOGUE, ...RESIDENT_DIALOGUE, ...FENNEL_DIALOGUE };
export const PACHA_MERCHANTS: Record<string, MerchantDef> = { ...SHOP_MERCHANTS, ...FENNEL_MERCHANTS };
export const PACHA_DROPS: Record<string, DropTable> = { ...PACHA_CREATURE_DROPS, ...PACHA_LESSON_DROPS, ...PACHA_RANK_DROPS };

/** Every part's placements, one list per kind. */
function mergeRegions(...parts: Partial<RegionContent>[]): Partial<RegionContent> {
  const out: Partial<RegionContent> = {};
  for (const part of parts) {
    for (const [key, list] of Object.entries(part) as [keyof RegionContent, unknown[]][]) (out[key] as unknown[]) = [...((out[key] as unknown[] | undefined) ?? []), ...list];
  }
  return out;
}

/** Placements split in two: those inside Pacha (x 5120 and up) and those out in the waking world. */
function splitRegion(part: Partial<RegionContent>): [Partial<RegionContent>, Partial<RegionContent>] {
  const inside: Partial<RegionContent> = {};
  const outside: Partial<RegionContent> = {};
  for (const [key, list] of Object.entries(part) as [keyof RegionContent, { pos: readonly number[] }[]][]) {
    (inside[key] as unknown[]) = list.filter((p) => p.pos[0] >= 5120);
    (outside[key] as unknown[]) = list.filter((p) => p.pos[0] < 5120);
  }
  return [inside, outside];
}

/** What the pack places, in Pacha and abroad. */
export const PACHA_PACK_REGION: Partial<RegionContent> = mergeRegions(
  PACHA_PLACEMENTS,
  { camps: [...PACHA_CREATURE_CAMPS] },
  PACHA_TRIAL_REGION,
  PACHA_GIFT_REGION,
  // The Grand Wizard at his Spire's foot, by the Spellbook stall, looking down the Glade.
  { npcs: [{ id: WIZARD, npc: WIZARD, pos: WIZARD_AT, yaw: -1.72 }] },
  SECRET_REGION,
  RESIDENT_REGION,
  FENNEL_REGION,
);
/** Everything placed inside Pacha, and Pacha's placements out in the waking world (the Ley Stones, the dream secrets, Pip's bell). */
export const [PACHA_REGION, PACHA_ABROAD] = splitRegion(PACHA_PACK_REGION);
