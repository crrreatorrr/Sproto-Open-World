/** Pacha's quests, characters, objects and dialogue. Pure data; only `import type` from the registries. */
import type { DialogueGraph } from '../../dialogue';
import type { NpcDef } from '../../npcs';
import type { ObjectDef } from '../../objects';
import type { QuestDef } from '../../quests';

export const PACHA_QUEST_DEFS: Record<string, QuestDef> = {};
export const PACHA_NPC_DEFS: Record<string, NpcDef> = {};
export const PACHA_OBJECT_DEFS: Record<string, ObjectDef> = {};
export const PACHA_QUEST_DIALOGUE: Record<string, DialogueGraph> = {};
/** Each quest's log clue (merged into quests.ts's QUEST_CLUES). */
export const PACHA_QUEST_CLUE_DEFS: Record<string, string> = {};
