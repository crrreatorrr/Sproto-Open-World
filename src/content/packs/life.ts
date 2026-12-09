/**
 * the life systems: the expansion's content pack. Empty until its workstream fills it. Pure data, and only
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

export const LIFE_ENEMIES: Record<string, EnemyDef> = {};
export const LIFE_NPCS: Record<string, NpcDef> = {};
export const LIFE_ITEMS: Record<string, ItemDef> = {};
export const LIFE_OBJECTS: Record<string, ObjectDef> = {};
export const LIFE_QUESTS: Record<string, QuestDef> = {};
export const LIFE_DIALOGUE: Record<string, DialogueGraph> = {};
export const LIFE_DROPS: Record<string, DropTable> = {};
export const LIFE_REGION: Partial<RegionContent> = {};
