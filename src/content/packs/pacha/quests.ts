/**
 * Pacha's quests (expansion plan §6.10): Act Two's main chain (1 to 9) and the Grand Wizard's two
 * side quests, "Lucid Hunts" and the eight "Mastery Trials". Step ids and quest-log text are the
 * draft's (`docs/dialogue-drafts/pacha.md`, Quests). No step asks for a number of kills: a fight is
 * for its prize (a sigil, a Heart, a trophy, the Last Verse). The sigils, Hearts and the Last Verse
 * stay in the bag afterwards, as keepsakes: only the hunt trophies are handed over.
 *
 * Tuned for levels 20 to 30 (owner decision): XP between the Frostspine finale's and twice that.
 * Pure data; only `import type` from the registries.
 */
import type { DialogueGraph } from '../../dialogue';
import type { NpcDef } from '../../npcs';
import type { ObjectDef } from '../../objects';
import type { Objective, QuestDef } from '../../quests';
import { RANKS, masteryTrial, rankSigil } from './ranks';
import { PACHA_GLADE_SHRINE, type PachaVerse } from './region';
import { GIFTS, PACHA_GIFT_OBJECTS } from './gifts';
import { HEART_SOCKETS, PACHA_TRIAL_OBJECTS, SPROUTS_CALL, UNSUNG_CALL, bridgeKnot, trialObjects, trialOf, wardenCall } from './trials';
import { GRAND_WIZARD_DIALOGUE, PACHA_WIZARD_NPCS, WIZARD } from './wizard';

const mastery = (n: number) => ({ flag: `mastery.${n}` });
const talk = (node: string): Objective => ({ kind: 'talk', npc: WIZARD, node });
const interact = (object: string, label?: string): Objective => ({ kind: 'interact', object, ...(label ? { label } : {}) });
const collect = (item: string, consume = false): Objective => ({ kind: 'collect', item, count: 1, ...(consume ? { consume } : {}) });

const LESSONS = ['light', 'embers', 'frost', 'storms', 'weaving'] as const;
const LESSON_TEXT: Record<(typeof LESSONS)[number], string> = {
  light: 'Lesson one: break the Sigil of Light with Arcane Bolt, and take its sigil.',
  embers: 'Lesson two: burn down the Sigil of Embers, and take its sigil.',
  frost: 'Lesson three: freeze the Sigil of Frost, shatter it with a heavy blow, and take its sigil.',
  storms: 'Lesson four: break the three linked Sigils of Storms with Chain Zap, and take the sigil.',
  weaving: 'Lesson five: break the Sigil of Weaving with a spell cast straight after a melee hit, and take its sigil.',
};

/** The Mastery rank each trial needs (`mastery.<n>`): the test reads it here. */
export const TRIAL_RANK: Record<PachaVerse, number> = { embers: 2, frost: 3, storms: 4, bells: 5 };

/** Each trial's land (its trigger), the step id and texts that differ, and its staff. */
const TRIAL_TEXT: Record<PachaVerse, { title: string; place: string; reach: string; step: string; objects: string; heart: string; staff: string; xp: number }> = {
  embers: {
    title: 'The Trial of Embers', place: 'pacha_emberbloom_fields', reach: 'Travel to the Emberbloom Fields.', step: 'flowers',
    objects: "Light the three ember-flowers guarded by Cinderlings and Kiln Toads, to open the Warden's ring.",
    heart: 'Face the Thrice-Burnt in its ring and take the Ember Heart it drops.', staff: 'itm_staff_emberbloom', xp: 3000,
  },
  frost: {
    title: 'The Trial of Frost', place: 'pacha_rimepetal_mire', reach: 'Travel to the Rimepetal Mire.', step: 'lilies',
    objects: "Pick the three frost-lilies guarded by Frostmoths and Bog Sleepers, to open the Warden's ring.",
    heart: 'Face Old Winterbloom in its ring and take the Frost Heart it drops.', staff: 'itm_staff_rimepetal', xp: 3400,
  },
  storms: {
    title: 'The Trial of Storms', place: 'pacha_stormthistle_heights', reach: 'Climb to Stormthistle Heights.', step: 'thistles',
    objects: "Reach the three storm-thistles guarded by Conductor Totems, to open the Warden's ring.",
    heart: 'Face the Stormherd in its ring and take the Storm Heart it drops.', staff: 'itm_staff_stormthistle', xp: 3800,
  },
  bells: {
    title: 'The Trial of Bells', place: 'pacha_moonlit_library', reach: 'Enter the Moonlit Library.', step: 'tomes',
    objects: "Free the three chained tomes, to open the Warden's ring.",
    heart: 'Face the Unwritten in its ring and take the Ink Heart it drops.', staff: 'itm_staff_bellwood', xp: 4200,
  },
};

/** The Heartwood (`q_the_unsung`) needs this rank. */
export const HEARTWOOD_RANK = 6;

function trialQuest(verse: PachaVerse): QuestDef {
  const t = trialOf(verse);
  const x = TRIAL_TEXT[verse];
  const [a, b, c] = trialObjects(t);
  return {
    id: t.quest, title: x.title, giver: WIZARD, kind: 'main',
    clue: 'A staff grown in that land waits for whoever brings its Heart home.',
    prereq: [{ questDone: 'q_ropes_of_magic' }, { flag: `verse.${verse}` }, mastery(TRIAL_RANK[verse])],
    steps: [
      { id: 'reach', text: x.reach, objectives: [{ kind: 'reach', trigger: x.place }], marker: x.place },
      {
        id: x.step, text: x.objects, marker: a,
        objectives: [interact(a!), interact(b!), interact(c!)],
        onComplete: [{ spawnUnique: wardenCall(verse) }],
      },
      { id: 'heart', text: x.heart, objectives: [collect(t.heart)], marker: `pacha_ring_${verse}` },
      { id: 'wall', text: 'Open the root wall to the bridge to the Heartwood.', objectives: [interact(bridgeKnot(verse))], marker: bridgeKnot(verse) },
    ],
    rewards: [{ give: x.staff }, { xp: x.xp }, { currency: 300 }, { masteryXp: 400 }],
  };
}

const HUNT_STEPS: { id: string; text: string; trophy: string; node: string; marker: string }[] = [
  { id: 'nightcap', text: 'Hunt Nightcap in the Waking Glade, and bring its Spore to the Grand Wizard.', trophy: 'itm_nightcap_spore', node: 'h1_done', marker: 'pacha_waking_glade' },
  { id: 'tyrant', text: 'Hunt the Ink Tyrant in the Moonlit Library, and bring its Quill to the Grand Wizard.', trophy: 'itm_tyrants_quill', node: 'h2_done', marker: 'pacha_moonlit_library' },
  { id: 'calf', text: 'Hunt the Stormherd calf on Stormthistle Heights, and bring its Spark to the Grand Wizard.', trophy: 'itm_calfs_spark', node: 'h3_done', marker: 'pacha_stormthistle_heights' },
];

const RANK_TEXT: Record<(typeof RANKS)[number], string> = {
  3: 'Rank 3: break the Rank Construct in the Spellcourt (fire and frost) and take its sigil.',
  4: 'Rank 4: break the Rank Construct in the Spellcourt (storm and fire) and take its sigil.',
  5: 'Rank 5: break the Rank Construct in the Spellcourt (arcane, frost, then storm) and take its sigil.',
  6: 'Rank 6: break the Rank Construct in the Spellcourt (weave two elements) and take its sigil.',
  7: 'Rank 7: break the Rank Construct in the Spellcourt (all four elements) and take its sigil.',
  8: 'Rank 8: break the Rank Construct in the Spellcourt, which copies your last spell, and take its sigil.',
  9: 'Rank 9: break the colour-changing Rank Construct in the Spellcourt and take its sigil.',
  10: 'Rank 10: break the Rank Construct in the Spellcourt with everything you know, and take its sigil.',
};

const quests: QuestDef[] = [
  {
    id: 'q_waking_in_pacha', title: 'Waking in Pacha', giver: WIZARD, kind: 'main',
    prereq: [{ questDone: 'q_deep_door' }],
    steps: [
      { id: 'welcome', text: 'Meet the Grand Wizard in the Waking Glade.', objectives: [talk('w1_welcome')], marker: WIZARD },
      { id: 'shrine', text: 'Touch the shrine in the Waking Glade, so that Pacha learns your face.', objectives: [interact(PACHA_GLADE_SHRINE)], marker: PACHA_GLADE_SHRINE },
    ],
    rewards: [{ xp: 1500 }],
  },
  {
    id: 'q_ropes_of_magic', title: 'The Ropes of Magic', giver: WIZARD, kind: 'main',
    clue: 'A plain staff with a mushroom cap, for whoever learns the ropes.',
    prereq: [{ questDone: 'q_waking_in_pacha' }],
    steps: [
      ...LESSONS.map((l) => ({ id: l, text: LESSON_TEXT[l], objectives: [collect(`itm_sigil_${l}`)], marker: 'pacha_spellcourt' })),
      {
        id: 'return', text: 'Show the Grand Wizard your five sigils.', marker: WIZARD,
        objectives: [talk('ropes_done')],
      },
    ],
    rewards: [{ give: 'itm_staff_glowcap' }, { masteryRank: 2 }, { xp: 2500 }],
  },
  {
    id: 'q_wizards_gifts', title: "The Wizard's Gifts", giver: WIZARD, kind: 'main',
    clue: 'A map that shows what the Eye has found.',
    prereq: [{ questDone: 'q_ropes_of_magic' }],
    steps: [
      { id: 'eye', text: "Take the Seer's Eye from the Grand Wizard.", objectives: [talk('g_eye')], marker: WIZARD },
      { id: 'wall', text: "Wear the Eye and find the illusion wall by the Glade's cliff.", objectives: [interact(GIFTS.wall)], marker: 'pacha_grove_glade' },
      { id: 'grove', text: 'Open the cache in the Glade Grove behind it.', objectives: [interact(GIFTS.groveCache)], marker: 'pacha_grove_glade' },
      {
        id: 'ley', text: "Follow the Ley Compass to the Ley Stone in Sproutvale, and open its Wizard's Cache.",
        objectives: [interact(GIFTS.ley), interact(GIFTS.leyCache, "Wizard's Cache")], clue: 'shimmer', marker: GIFTS.ley,
      },
      { id: 'return', text: 'Tell the Grand Wizard what you found.', objectives: [talk('g_done')], marker: WIZARD },
    ],
    rewards: [{ give: 'starlit_map' }, { xp: 2000 }],
  },
  ...(['embers', 'frost', 'storms', 'bells'] as const).map(trialQuest),
  {
    id: 'q_the_unsung', title: 'The Unsung', giver: WIZARD, kind: 'main',
    clue: 'The heart-tree gives a staff of its own wood to whoever sings it whole.',
    prereq: [{ questDone: 'q_ropes_of_magic' }, ...HEART_SOCKETS.map((s) => ({ hasItem: s.heart })), mastery(HEARTWOOD_RANK)],
    steps: [
      { id: 'reach', text: 'Cross a root bridge to the Heartwood.', objectives: [{ kind: 'reach', trigger: 'pacha_heartwood' }], marker: 'pacha_heartwood' },
      {
        id: 'sockets', text: 'Set the four Hearts into the sockets of the heart-tree to open the arena.', marker: 'pacha_heartwood',
        objectives: HEART_SOCKETS.map((s) => interact(s.id)),
        onComplete: [{ spawnUnique: UNSUNG_CALL }, { spawnUnique: SPROUTS_CALL }],
      },
      { id: 'verse', text: 'Face the Unsung and take the Last Verse.', objectives: [collect('itm_last_verse')], marker: 'pacha_heartwood' },
      { id: 'return', text: 'Tell the Grand Wizard it is over.', objectives: [talk('unsung_done')], marker: WIZARD },
    ],
    rewards: [{ give: 'itm_staff_heartwood' }, { skillPoints: 1 }, { xp: 6000 }, { currency: 600 }],
  },
  {
    id: 'q_last_verse', title: 'The Last Verse', giver: 'elder_pepe', kind: 'main',
    prereq: [{ questDone: 'q_the_unsung' }],
    steps: [
      {
        id: 'elder', text: 'Take the Last Verse home to Elder Pepe.', marker: 'elder_pepe',
        objectives: [{ kind: 'talk', npc: 'elder_pepe', node: 'lv_sing' }],
      },
      { id: 'granny', text: 'Let Granny Nod write the last page of your dream journal.', objectives: [{ kind: 'talk', npc: 'granny_nod', node: 'lv_page' }], marker: 'granny_nod' },
    ],
    rewards: [{ xp: 1000 }],
  },
  {
    id: 'q_lucid_hunts', title: 'Lucid Hunts', giver: WIZARD, kind: 'side',
    prereq: [{ questDone: 'q_ropes_of_magic' }],
    steps: HUNT_STEPS.map((h) => ({ id: h.id, text: h.text, objectives: [collect(h.trophy, true), talk(h.node)], marker: h.marker })),
    rewards: [{ xp: 2500 }, { masteryXp: 300 }],
  },
  ...RANKS.map((n): QuestDef => ({
    id: masteryTrial(n), title: `Mastery Trial: Rank ${n}`, giver: WIZARD, kind: 'side',
    prereq: [{ questDone: 'q_ropes_of_magic' }, mastery(n)],
    steps: [{ id: 'construct', text: RANK_TEXT[n], objectives: [collect(rankSigil(n))], marker: 'pacha_spellcourt' }],
    rewards: [{ masteryXp: 150 * n }, { currency: 40 * n }, { xp: 300 * n }],
  })),
];

export const PACHA_QUEST_DEFS: Record<string, QuestDef> = Object.fromEntries(quests.map((q) => [q.id, q]));
export const PACHA_NPC_DEFS: Record<string, NpcDef> = { ...PACHA_WIZARD_NPCS };
export const PACHA_OBJECT_DEFS: Record<string, ObjectDef> = { ...PACHA_TRIAL_OBJECTS, ...PACHA_GIFT_OBJECTS };
export const PACHA_QUEST_DIALOGUE: Record<string, DialogueGraph> = { [WIZARD]: GRAND_WIZARD_DIALOGUE };
/** Each quest's log clue (merged into quests.ts's QUEST_CLUES). */
export const PACHA_QUEST_CLUE_DEFS: Record<string, string> = Object.fromEntries(quests.filter((q) => q.clue).map((q) => [q.id, q.clue!]));
