/**
 * Bellmere: the expansion's content pack. Empty until its workstream fills it. Pure data, and only
 * `import type` from the registries, so it never takes part in an import cycle.
 */
import type { DialogueGraph } from '../dialogue';
import type { EnemyDef } from '../enemies';
import type { ItemDef } from '../items';
import type { DropTable } from '../loot';
import type { NpcDef } from '../npcs';
import type { ObjectDef } from '../objects';
import type { QuestDef } from '../quests';
import type { SpellElement } from '../spells';
import type { RegionContent } from '../world/sproutvaleContent';

export const BELL_ENEMIES: Record<string, EnemyDef> = {};
/** Each enemy's element (null is neutral); every id in BELL_ENEMIES needs one. */
export const BELL_ELEMENTS: Record<string, SpellElement | null> = {};
/** Each elite and boss's size multiple (merged into enemyScale.ts's ENEMY_SIZES); every one needs an entry. */
export const BELL_SIZES: Record<string, number> = {};
/** Each fighter's AI style, named by an existing AI_STYLES key such as 'grunt_vet' or 'slinger' (merged in aiStyles.ts). */
export const BELL_AI_STYLES: Record<string, string> = {};
export const BELL_NPCS: Record<string, NpcDef> = {};
export const BELL_ITEMS: Record<string, ItemDef> = {};
export const BELL_OBJECTS: Record<string, ObjectDef> = {};
export const BELL_QUESTS: Record<string, QuestDef> = {};
/** Each quest's log clue (merged into quests.ts's QUEST_CLUES); every quest that awards a new item needs one. */
export const BELL_QUEST_CLUES: Record<string, string> = {};
export const BELL_DIALOGUE: Record<string, DialogueGraph> = {};
export const BELL_DROPS: Record<string, DropTable> = {};
export const BELL_REGION: Partial<RegionContent> = {};
