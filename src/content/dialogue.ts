/**
 * Dialogue graphs (plan §5). The sim owns the cursor: the UI shows `player.dialogue.node` and sends
 * `dialogueChoose`; the sim checks conditions and applies effects. Strings live here, keyed, for
 * later localization.
 */
import { C4_DIALOGUE, C4_DIALOGUE_PATCHES } from './packs/c4';
import { registerC5Dialogue } from './packs/c5';
import { registerDrakeDialogue } from './packs/c6';
import { registerScrapjawDialogue } from './packs/m5';
import { WEAPON_BOX_SHOPS } from './packs/overworldMix';
import { registerRootdeepDialogue } from './packs/rootdeep';
import { registerStoryDialogue } from './story';
import type { Condition, Effect } from './quests';

export interface DialogueChoice {
  text: string;
  next?: string;
  if?: Condition[];
  do?: Effect[];
}

export interface DialogueNode {
  speaker: string;
  text: string;
  /** Effects applied when the node is reached. */
  do?: Effect[];
  choices?: DialogueChoice[];
  /** Continue to this node (no choices). No `next` and no choices ends the talk. */
  next?: string;
}

export interface DialogueGraph {
  id: string;
  /** The first rule whose conditions all pass picks the entry node. */
  entry: { if?: Condition[]; node: string }[];
  nodes: Record<string, DialogueNode>;
}

/**
 * Text-box limit. A line past this is two nodes (plan default; pending owner decision).
 * One constant, so the split can move if the box changes.
 */
export const DIALOGUE_LINE_LIMIT = 150;

/** Boss barks (story.ts). A toast on aggro, not a menu. Re-exported for the dialogue tests. */
export { BOSS_BARKS as QUEST_BOSS_BARKS } from './story';

export const DIALOGUE: Record<string, DialogueGraph> = {
  gorilla: {
    id: 'gorilla',
    entry: [{ node: 'hello' }],
    nodes: {
      hello: {
        speaker: 'Gorilla', text: 'Hear that drumming? That’s how I say hello. Welcome to Sproutvale!',
        choices: [
          { text: 'Where should I start?', next: 'village' },
          { text: 'Will you come with me?', next: 'hub' },
          { text: 'See you around!' },
        ],
      },
      village: { speaker: 'Gorilla', text: 'See Elder Pepe across the green? Go say hello. A wave will do.' },
      hub: { speaker: 'Gorilla', text: 'I guard the green here. In the Hub, open Pets and pick Gorilla. I’ll keep up, even if you sprint.' },
    },
  },
  condor: {
    id: 'condor',
    entry: [{ node: 'hello' }],
    nodes: {
      hello: {
        speaker: 'Condor', text: 'Easy there! I heard you the first time. What do you need?',
        choices: [
          { text: 'What can you see from up there?', next: 'village' },
          { text: 'Can you fly with me?', next: 'hub' },
          { text: 'All clear. Back to the skies!' },
        ],
      },
      village: { speaker: 'Condor', text: 'Elder Pepe is down by the village green. Look for the fountain. I use it to line up my turns.' },
      hub: { speaker: 'Condor', text: 'Meet me in the Hub. Open Pets and choose Condor. I fly for free.' },
    },
  },
  elder_pepe: {
    id: 'elder_pepe',
    entry: [
      { if: [{ quest: 'q_watchtower', status: 'complete' }], node: 'after_tower' },
      { if: [{ quest: 'q_pest_control', status: 'complete' }], node: 'after' },
      { if: [{ quest: 'q_pest_control', status: 'active' }], node: 'pest_busy' },
      // Said once, then the Pest Control offer. Later jobs above this still answer first.
      { if: [{ quest: 'q_wake_up', status: 'complete' }, { not: { flag: 'dialogue.q_wake_up.after' } }], node: 'wake_after' },
      { if: [{ quest: 'q_wake_up', status: 'complete' }], node: 'pest_offer' },
      { if: [{ quest: 'q_wake_up', status: 'active', step: 3 }], node: 'seed_return' },
      { if: [{ quest: 'q_wake_up', status: 'active', step: 4 }], node: 'seed_thanks' },
      // The dummies broken, his busy line would still be about them (QA QST-08).
      { if: [{ quest: 'q_wake_up', status: 'active', step: 2 }], node: 'chest_busy' },
      { if: [{ quest: 'q_wake_up', status: 'active' }], node: 'busy' },
      { node: 'intro' },
    ],
    nodes: {
      intro: { speaker: 'Elder Pepe', text: "Ah, Sproto. You slept through the whole harvest. Scrap's been rumbling up at the quarry, and I need you sharp.", next: 'intro2' },
      intro2: {
        speaker: 'Elder Pepe',
        text: 'The training yard is just north. Break three straw dummies, then see what is in the old chest beside them.',
        choices: [
          { text: "I'm on it.", do: [{ startQuest: 'q_wake_up' }] },
          { text: 'Maybe later.' },
          { text: 'I feel as if I have done this before.', do: [{ startQuest: 'q_wake_up' }, { setFlag: 'wake.deja' }], next: 'intro_deja' },
        ],
      },
      intro_deja: { speaker: 'Elder Pepe', text: 'Harvests rhyme, that is all. Go on. The dummies will not break themselves.' },
      busy: { speaker: 'Elder Pepe', text: 'The yard is just north of here. Go on, the dummies will not break themselves.' },
      chest_busy: { speaker: 'Elder Pepe', text: 'Three dummies down, I heard. The old chest is right beside them. Go and see what it kept for you.' },
      seed_return: { speaker: 'Elder Pepe', text: 'A Sprout Seed! The old chest still had one. Good. Plant it in your heart, as my mother said.', next: 'seed_thanks' },
      seed_thanks: { speaker: 'Elder Pepe', text: 'Now rest at the Shrine of First Light. Shrines heal you, refill your tonics and let you grow stronger.' },
      pest_offer: {
        speaker: 'Elder Pepe',
        text: "Grunts are trampling the Orchard to the east. Farmer Broccoli can't harvest a thing. Clear them out for her?",
        choices: [
          { text: 'Leave it to me.', do: [{ startQuest: 'q_pest_control' }] },
          { text: 'Not yet.' },
        ],
      },
      pest_busy: { speaker: 'Elder Pepe', text: 'The Orchard is east, along the path past the barn. Lock on, keep your combos short, and mind your mana.' },
      after: { speaker: 'Elder Pepe', text: 'Captain Agent at the training yard needs a hand at the Watchtower. And mind the Thornwood.' },
      wake_after: {
        speaker: 'Elder Pepe',
        text: 'You look awake at last. They say the first Sproto slept through a harvest too.',
        choices: [
          { text: 'Awake from what?', do: [{ setFlag: 'dialogue.q_wake_up.after' }], next: 'wake_from' },
          { text: "I'll go see the Orchard.", do: [{ setFlag: 'dialogue.q_wake_up.after' }], next: 'pest_offer' },
        ],
      },
      wake_from: { speaker: 'Elder Pepe', text: "From a long sleep, and a longer harvest. Don't start at shadows. Farmer Broccoli has real ones, east of here.", next: 'pest_offer' },
      after_tower: {
        speaker: 'Elder Pepe',
        text: 'The beacon burns again. I can see it from my porch. Captain Agent will know where the road goes from here.',
        choices: [
          { text: 'Those coins — where is home?', next: 'coins_home' },
          { text: 'Then I will ask the Captain.' },
        ],
      },
      coins_home: { speaker: 'Elder Pepe', text: "Not this hill. That is all the old song says. Don't ask me to finish it." },
    },
  },
  captain_agent: {
    id: 'captain_agent',
    entry: [
      { if: [{ quest: 'q_scrapjaw', status: 'complete' }], node: 'after_quarry' },
      // Scrapjaw beaten, the quest's last step is the Elder's (QA QST-08).
      { if: [{ quest: 'q_scrapjaw', status: 'active', step: 3 }], node: 'scrapjaw_tell' },
      { if: [{ quest: 'q_scrapjaw', status: 'active' }], node: 'scrapjaw_busy' },
      // Pending owner decision: offer Scrapjaw here, instead of starting it when Thornwood ends.
      { if: [{ quest: 'q_scrapjaw', status: 'available' }, { not: { flag: 'dialogue.q_thornwood.done' } }], node: 'after' },
      { if: [{ quest: 'q_scrapjaw', status: 'available' }], node: 'scrapjaw_offer' },
      { if: [{ quest: 'q_thornwood', status: 'active' }], node: 'thorn_busy' },
      { if: [{ quest: 'q_watchtower', status: 'complete' }, { not: { flag: 'dialogue.q_watchtower.done' } }], node: 'tower_done' },
      { if: [{ quest: 'q_watchtower', status: 'complete' }], node: 'thorn_offer' },
      // A gun can't block: a gun class is told to take up the staff it carries (QA QST-10).
      { if: [{ quest: 'q_watchtower', status: 'active', step: 0 }, { classWeapon: 'gun' }], node: 'parry_tip_gun' },
      { if: [{ quest: 'q_watchtower', status: 'active', step: 0 }], node: 'parry_tip' },
      { if: [{ quest: 'q_watchtower', status: 'active' }], node: 'tower_busy' },
      { if: [{ quest: 'q_pest_control', status: 'complete' }], node: 'tower_offer' },
      { node: 'early' },
    ],
    nodes: {
      early: { speaker: 'Captain Agent', text: 'Elder Pepe has work for you first, recruit. Come back when the Orchard is quiet.' },
      tower_offer: {
        speaker: 'Captain Agent',
        text: "Coin Slingers took Watchtower Hill and the beacon's gone dark. Their coins fly straight, so learn to parry before you climb.",
        choices: [
          { text: 'Teach me.', do: [{ startQuest: 'q_watchtower' }] },
          { text: 'Later.' },
        ],
      },
      parry_tip: { speaker: 'Captain Agent', text: 'Block just as the dummy swings, not before. A parry throws a coin back where it came from, too.' },
      parry_tip_gun: { speaker: 'Captain Agent', text: 'A gun cannot block, recruit. Take up your Sprout Staff, then block just as the dummy swings, not before.' },
      tower_busy: { speaker: 'Captain Agent', text: 'Up the hill, north of the village. Slingers hate it when you close in. Light the beacon, then rest at the shrine.' },
      tower_done: {
        speaker: 'Captain Agent',
        text: 'The beacon shows from here. That was a proper climb, recruit. Keep those coins close.',
        do: [{ setFlag: 'dialogue.q_watchtower.done' }],
        next: 'tower_after',
      },
      tower_after: { speaker: 'Captain Agent', text: 'Still catching what they throw? Good. That habit will feed you.', next: 'thorn_offer' },
      thorn_offer: {
        speaker: 'Captain Agent',
        text: 'The beacon shows tracks into the Thornwood. Something big guards a clearing there, and it has the Quarry Key.',
        next: 'thorn_offer_2',
      },
      thorn_offer_2: {
        speaker: 'Captain Agent',
        text: 'Spells for the Wisps, your staff for the Brutes.',
        choices: [
          { text: "I'll follow them.", do: [{ startQuest: 'q_thornwood' }] },
          { text: 'Not yet.' },
        ],
      },
      thorn_busy: { speaker: 'Captain Agent', text: 'The clearing is past the hill, deep in the Thornwood. Burn works on the big one, I hear.' },
      after: {
        speaker: 'Captain Agent',
        text: 'With that key, the Quarry Gate is yours to open. Rest at the gate shrine first.',
        do: [{ setFlag: 'dialogue.q_thornwood.done' }],
        next: 'thorn_after',
      },
      thorn_after: { speaker: 'Captain Agent', text: 'Hands still steady? Good. The gate does not forgive a flinch.', next: 'scrapjaw_offer' },
      scrapjaw_offer: {
        speaker: 'Captain Agent',
        text: 'Scrapjaw waits in the Old Quarry. A beast of rust and teeth. Parry the bite, then make him pay. Rest at the gate shrine first.',
        choices: [
          { text: "I'll go to the quarry.", do: [{ startQuest: 'q_scrapjaw' }] },
          { text: 'Not yet.' },
        ],
      },
      scrapjaw_busy: { speaker: 'Captain Agent', text: "Down through the ravine, past the gate. Don't let him rush you." },
      scrapjaw_tell: { speaker: 'Captain Agent', text: 'Scrapjaw, down? Then go and tell Elder Pepe, recruit. He has waited long enough to hear it.' },
      after_quarry: { speaker: 'Captain Agent', text: 'Scrapjaw, down. I will be telling recruits about that one for years. Keep your guard up, all the same.' },
    },
  },
  farmer_broccoli: {
    id: 'farmer_broccoli',
    entry: [
      { if: [{ quest: 'q_pest_control', status: 'active', step: 2 }], node: 'pest_done' },
      { if: [{ quest: 'q_pumpkins', status: 'active', step: 1 }], node: 'pumpkins_done' },
      { if: [{ quest: 'q_pumpkins', status: 'active' }], node: 'pumpkins_busy' },
      { if: [{ quest: 'q_pumpkins', status: 'complete' }], node: 'after' },
      { node: 'pumpkins_offer' },
    ],
    nodes: {
      pest_done: {
        speaker: 'Farmer Broccoli',
        text: 'The fields are quiet! Bless you. The Elder said you would want this: a spell my grandmother kept for foxes.',
        // Her pumpkins come up only if you haven't already taken that job.
        choices: [
          { text: 'Glad to help.' },
          { text: 'Anything else?', if: [{ quest: 'q_pumpkins', status: 'available' }], next: 'pumpkins_offer' },
        ],
      },
      pumpkins_offer: {
        speaker: 'Farmer Broccoli',
        text: 'Those Grunts ran off with my pumpkins. Five of them, my best. If you see any on a Grunt, take them back?',
        choices: [
          { text: "I'll get them.", do: [{ startQuest: 'q_pumpkins' }] },
          { text: 'Another time.' },
        ],
      },
      pumpkins_busy: { speaker: 'Farmer Broccoli', text: 'Five pumpkins. The Grunts in the Orchard carry them about like trophies.' },
      pumpkins_done: { speaker: 'Farmer Broccoli', text: "All five! Here, take Grandpa's Gourd Staff. It hits like a harvest." },
      after: { speaker: 'Farmer Broccoli', text: 'Pie on Sunday, Sproto. You have earned a slice.' },
    },
  },
  miller_pepe: {
    id: 'miller_pepe',
    entry: [
      { if: [{ quest: 'q_mill', status: 'complete' }, { not: { flag: 'dialogue.q_mill.done' } }], node: 'mill_done' },
      { if: [{ quest: 'q_mill', status: 'complete' }], node: 'after' },
      // Big Coin gone, only the lever is left (QA QST-08).
      { if: [{ quest: 'q_mill', status: 'active', step: 2 }], node: 'lever_busy' },
      { if: [{ quest: 'q_mill', status: 'active' }], node: 'busy' },
      { node: 'offer' },
    ],
    nodes: {
      offer: {
        speaker: 'Miller Pepe',
        text: "A great big Coin Slinger moved into my mill and jammed the wheel. Clear him out and pull the lever, and I'll teach you a trick with lightning.",
        choices: [
          { text: "I'll handle it.", do: [{ startQuest: 'q_mill' }] },
          { text: 'Not now.' },
        ],
      },
      busy: { speaker: 'Miller Pepe', text: 'Across the bridge and up the west bank. Big Coin hides behind his friends.' },
      lever_busy: { speaker: 'Miller Pepe', text: 'Big Coin is gone? Then pull the lever by the wheel, and let her turn.' },
      mill_done: {
        speaker: 'Miller Pepe',
        text: 'Hear that wheel? Music. Lightning jumps from one to the next, remember that.',
        next: 'mill_seal',
      },
      mill_seal: {
        speaker: 'Miller Pepe',
        text: 'And this, pried from the jam: a seal they say belonged to an old tyrant. It holds a moment open. Never again for him.',
        do: [{ setFlag: 'dialogue.q_mill.done' }],
      },
      after: { speaker: 'Miller Pepe', text: 'Lightning jumps from one to the next, remember that.' },
    },
  },
  collector_pepe: {
    id: 'collector_pepe',
    entry: [
      { if: [{ quest: 'q_relics', status: 'complete' }], node: 'after' },
      // A gun class is handed the Raygun in the Moonward staff's place (classes.ts STAFF_TO_GUN, QA QST-09).
      { if: [{ quest: 'q_relics', status: 'active', step: 1 }, { classWeapon: 'gun' }], node: 'relics_done_gun' },
      { if: [{ quest: 'q_relics', status: 'active', step: 1 }], node: 'relics_done' },
      { if: [{ quest: 'q_relics', status: 'active' }], node: 'busy' },
      { node: 'offer' },
    ],
    nodes: {
      offer: {
        speaker: 'Collector Pepe',
        text: 'Three relic chests, lost in the valley: one by the mill waterfall, one under the Thornwood root arch, one at the foot of the Beanstalk.',
        next: 'offer_ask',
      },
      offer_ask: {
        speaker: 'Collector Pepe',
        text: 'Find them for me?',
        choices: [
          { text: 'A treasure hunt? Yes.', do: [{ startQuest: 'q_relics' }] },
          { text: 'Maybe later.' },
        ],
      },
      busy: { speaker: 'Collector Pepe', text: 'The mill waterfall, the root arch, the Beanstalk. Three chests, three relics.' },
      relics_done: { speaker: 'Collector Pepe', text: 'All three! As promised: the Moonward staff, and a knot that makes woven spells sing.', next: 'relics_lantern' },
      relics_done_gun: { speaker: 'Collector Pepe', text: 'All three! As promised: the Raygun, and a knot that makes woven spells sing.', next: 'relics_lantern' },
      relics_lantern: { speaker: 'Collector Pepe', text: 'And this lantern. It shows what we walked past. I am not sure I like that.' },
      after: {
        speaker: 'Collector Pepe',
        text: 'My collection is complete. Well. For now.',
        choices: [
          { text: 'For now?', next: 'after_map' },
          { text: 'Then I will leave it.' },
        ],
      },
      after_map: { speaker: 'Collector Pepe', text: 'There is always one more mark on an old map. If I find it, I will not keep it from you.' },
    },
  },
  merchant_village: {
    id: 'merchant_village',
    entry: [{ node: 'hello' }],
    nodes: {
      hello: {
        speaker: 'Trader Pepe',
        text: 'Sprouts for steel, friend. Or wood. Mostly wood.',
        choices: [
          { text: 'Show me your wares.', do: [{ openShop: 'merchant_village' }] },
          { text: 'Not today.' },
          { text: 'This heavy staff?', if: [{ hasItem: 'staff_nobu' }, { not: { flag: 'trader.nobu.mentioned' } }], do: [{ setFlag: 'trader.nobu.mentioned' }], next: 'nobu_staff' },
        ],
      },
      nobu_staff: { speaker: 'Trader Pepe', text: 'Heavy wood, that one. The pale hound used to sleep under my stall when it rained. Still does, if you ask him.' },
    },
  },
};

Object.assign(DIALOGUE, C4_DIALOGUE);
// A pack's additions to an existing graph: the first passing entry rule wins, so where they go matters.
for (const patch of C4_DIALOGUE_PATCHES) {
  const graph = DIALOGUE[patch.graph];
  graph.entry.splice(graph.entry.findIndex((r) => r.node === patch.before), 0, ...patch.entry);
  Object.assign(graph.nodes, patch.nodes);
}
registerScrapjawDialogue(DIALOGUE);
registerC5Dialogue(DIALOGUE);
registerDrakeDialogue(DIALOGUE);
registerRootdeepDialogue(DIALOGUE);
registerStoryDialogue(DIALOGUE);
for (const b of WEAPON_BOX_SHOPS) {
  DIALOGUE[b.id] = {
    id: b.id,
    entry: [{ node: 'open' }],
    nodes: {
      open: {
        speaker: b.name,
        text: 'Fixed-price firearms stocked for Sprouts.',
        choices: [{ text: 'Browse Weapon Box.', do: [{ openShop: b.id }] }, { text: 'Leave.' }],
      },
    },
  };
}
