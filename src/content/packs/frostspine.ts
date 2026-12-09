/**
 * Frostspine: the expansion's content pack. Empty until its workstream fills it. Pure data, and only
 * `import type` from the registries, so it never takes part in an import cycle.
 */
import type { DialogueGraph } from '../dialogue';
import type { EnemyDef } from '../enemies';
import type { ItemDef } from '../items';
import type { DropTable } from '../loot';
import type { NpcDef } from '../npcs';
import type { ObjectDef } from '../objects';
import type { QuestDef } from '../quests';
import type { RegionContent } from '../world/sproutvaleContent';

export const FROST_ENEMIES: Record<string, EnemyDef> = {};
export const FROST_NPCS: Record<string, NpcDef> = {};
export const FROST_ITEMS: Record<string, ItemDef> = {};
export const FROST_OBJECTS: Record<string, ObjectDef> = {};
export const FROST_QUESTS: Record<string, QuestDef> = {};
export const FROST_DIALOGUE: Record<string, DialogueGraph> = {};
export const FROST_DROPS: Record<string, DropTable> = {};
export const FROST_REGION: Partial<RegionContent> = {};
