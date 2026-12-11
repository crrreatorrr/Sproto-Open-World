/**
 * Wandwright Fennel (expansion plan §6.10, `docs/dialogue-drafts/pacha.md` §2): Pacha's woodworker,
 * who sells two staffs and gives "Lost Pages" (its quest is in secrets.ts). His graph is the draft's
 * as it is. Pure data; only `import type` from the registries.
 */
import type { DialogueGraph } from '../../dialogue';
import type { MerchantDef } from '../../loot';
import { masteryFlag } from '../../mastery';
import type { NpcDef } from '../../npcs';
import type { RegionContent } from '../../world/sproutvaleContent';
import { PACHA_STAFF_SOURCES } from './staffs';

/** Wandwright Fennel: NPC id, graph id and shop id alike. */
export const FENNEL = 'fennel';

export const FENNEL_NPCS: Record<string, NpcDef> = {
  // §10.7: a greybox 1.6 m tall, bark brown.
  [FENNEL]: { id: FENNEL, name: 'Wandwright Fennel', model: 'npc_fennel', dialogue: FENNEL, body: { radius: 0.4, height: 1.6 } },
};

/** His two staffs, each on sale from its Mastery rank (staffs.ts's sources). */
const STAFFS = Object.entries(PACHA_STAFF_SOURCES).filter(([, s]) => s.from === "Wandwright Fennel's shop");

export const FENNEL_MERCHANTS: Record<string, MerchantDef> = {
  [FENNEL]: {
    id: FENNEL,
    stock: Object.fromEntries(STAFFS.map(([id]) => [id, 1])),
    after: Object.fromEntries(STAFFS.map(([id, s]) => [id, masteryFlag(s.mastery ?? 1)])),
  },
};

export const FENNEL_REGION: Partial<RegionContent> = {
  // At his workshop's door (the hollow tree at 5440, 160, its door to the east), looking out over the Glade.
  npcs: [{ id: FENNEL, npc: FENNEL, pos: [5447, 40, 160], yaw: 2.06 }],
};

export const FENNEL_DIALOGUE: Record<string, DialogueGraph> = {
  [FENNEL]: {
    id: 'fennel',
    entry: [
      { if: [{ quest: 'q_lost_pages', status: 'active', step: 1 }], node: 'lp_done' },
      { if: [{ quest: 'q_lost_pages', status: 'active' }], node: 'lp_busy' },
      { if: [{ quest: 'q_lost_pages', status: 'available' }], node: 'lp_offer' },
      { if: [{ questDone: 'q_lost_pages' }], node: 'after' },
      { node: 'hello' },
    ],
    nodes: {
      hello: {
        speaker: 'Wandwright Fennel',
        text: 'Hm? Oh. A customer. Mind the shavings. A staff is just a tree that has had time to think.',
        choices: [
          { text: 'Show me your staffs.', do: [{ openShop: 'fennel' }] },
          { text: 'How does one earn a better one?', next: 'earn' },
          { text: 'Just looking.' },
        ],
      },
      earn: {
        speaker: 'Wandwright Fennel',
        text: 'Mastery, young sprout. Seven for the first, nine for the second. Staffs do not suit hands that are not ready. Splinters.',
      },
      lp_offer: {
        speaker: 'Wandwright Fennel',
        text: 'Six pages fell out of the Library, and no one has swept them up. One in every hidden grove, one behind a wall that is not there.',
        choices: [
          { text: 'The Eye will find them.', do: [{ startQuest: 'q_lost_pages' }], next: 'lp_brief' },
          { text: 'Why do you want them?', next: 'lp_why' },
          { text: 'Not now.' },
        ],
      },
      lp_why: {
        speaker: 'Wandwright Fennel',
        text: 'A staff wants to be a book, sometimes. I know a recipe that uses the pages and a very old walking stick. Do not ask what it uses first.',
        next: 'lp_offer',
      },
      lp_brief: {
        speaker: 'Wandwright Fennel',
        text: "Wear that Eye of the Wizard's and walk slowly. Pages hide like cats. Bring all six to me, and I shall do the rest.",
      },
      lp_busy: { speaker: 'Wandwright Fennel', text: 'Six pages. One in each hidden grove, and one behind a false wall in the Library. Wear the Eye, and look slowly.' },
      lp_done: {
        speaker: 'Wandwright Fennel',
        text: "Six pages, and still warm. Good. Here: the Dreamer's Crook. It likes a different element every cast, and rewards you for it.",
      },
      after: {
        speaker: 'Wandwright Fennel',
        text: 'The Crook sits well in your hand, I see. Wood remembers who grew it. Still want a staff, or only a chat?',
        choices: [
          { text: 'Show me your staffs.', do: [{ openShop: 'fennel' }] },
          { text: 'Only a chat.' },
        ],
      },
    },
  },
};
