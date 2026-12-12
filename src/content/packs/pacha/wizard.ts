/**
 * The Grand Wizard (expansion plan §6.5, §6.10): Pacha's keeper, who teaches the lessons, sells the
 * Spellbook, hands out the finding tools, sends you to the trials and the hunts, and at the very end
 * says who he was. His graph is the draft's (`docs/dialogue-drafts/pacha.md` §1) as it is, with the
 * finding tools' real item ids (`charm_seers_eye`, `ley_compass`), a trial's start opening its land's
 * root wall, the hunts in the Library and the Heights waiting for that land's wall, and the hunts
 * paying Mastery XP (`masteryXp`). The draft's "Ley Lines" lines are P5b's, patched in with the rest
 * of its quests.
 *
 * One change of the draft's paths, no line changed: the Gifts offer's "Not yet." and the busy lines
 * of "The Wizard's Gifts" and "The Unsung" go on to `hub`, so a quest under way or on offer never
 * shuts the Spellbook and the trials away.
 *
 * His entry rules, top to bottom: the turn-ins, the lessons, the arrival, a one-time reaction to each
 * verse and to the finale, the offers that follow a finished quest, then `hub`. Every rule but `hub`
 * is held by a quest status or a one-time flag, so another pack's patch goes in `before: 'hub'`.
 *
 * Also here: "The Last Verse"'s new lines for Elder Pepe and Granny Nod (§6, §7), as patches. Pure
 * data; only `import type` from the registries.
 */
import type { DialogueGraph } from '../../dialogue';
import type { NpcDef } from '../../npcs';
import type { DialoguePatch } from '../c4';

/** The Grand Wizard: NPC id, graph id and shop id alike. */
export const WIZARD = 'grand_wizard';

export const PACHA_WIZARD_NPCS: Record<string, NpcDef> = {
  // §10.7: a greybox 2.0 m tall, deep blue with a glow.
  [WIZARD]: { id: WIZARD, name: 'The Grand Wizard', model: 'npc_grand_wizard', dialogue: WIZARD, body: { radius: 0.42, height: 2 } },
};

/** He stands at his Spire's foot, by the Spellbook stall, looking down the Glade. */
export const WIZARD_AT: [number, number, number] = [5558, 40, 138];

export const GRAND_WIZARD_DIALOGUE: DialogueGraph = {
  id: 'grand_wizard',
  entry: [
    // Turn-ins and busy lines, latest quest first.
    { if: [{ quest: 'q_the_unsung', status: 'active', step: 3 }], node: 'unsung_done' },
    // A hunt's trophy is handed in whatever else is under way (before any busy line).
    { if: [{ quest: 'q_lucid_hunts', status: 'active', step: 0 }, { hasItem: 'itm_nightcap_spore' }], node: 'h1_done' },
    { if: [{ quest: 'q_lucid_hunts', status: 'active', step: 1 }, { hasItem: 'itm_tyrants_quill' }], node: 'h2_done' },
    { if: [{ quest: 'q_lucid_hunts', status: 'active', step: 2 }, { hasItem: 'itm_calfs_spark' }], node: 'h3_done' },
    // The Gifts' Eye and their turn-in too (QA QST-01): neither waits for the Unsung's end.
    { if: [{ quest: 'q_wizards_gifts', status: 'active', step: 4 }], node: 'g_done' },
    { if: [{ quest: 'q_wizards_gifts', status: 'active', step: 0 }], node: 'g_eye' },
    { if: [{ quest: 'q_the_unsung', status: 'active' }], node: 'unsung_busy' },
    { if: [{ quest: 'q_ropes_of_magic', status: 'active', step: 5 }], node: 'ropes_done' },
    { if: [{ quest: 'q_wizards_gifts', status: 'active', step: 1 }], node: 'g_busy1' },
    { if: [{ quest: 'q_wizards_gifts', status: 'active', step: 2 }], node: 'g_busy2' },
    { if: [{ quest: 'q_wizards_gifts', status: 'active', step: 3 }], node: 'g_busy3' },
    // The five lessons.
    { if: [{ quest: 'q_ropes_of_magic', status: 'active', step: 0 }], node: 'l0' },
    { if: [{ quest: 'q_ropes_of_magic', status: 'active', step: 1 }], node: 'l1' },
    { if: [{ quest: 'q_ropes_of_magic', status: 'active', step: 2 }], node: 'l2' },
    { if: [{ quest: 'q_ropes_of_magic', status: 'active', step: 3 }], node: 'l3' },
    { if: [{ quest: 'q_ropes_of_magic', status: 'active', step: 4 }], node: 'l4' },
    // Arrival.
    { if: [{ quest: 'q_waking_in_pacha', status: 'active', step: 0 }], node: 'w1_welcome' },
    { if: [{ quest: 'q_waking_in_pacha', status: 'active', step: 1 }], node: 'w1_busy' },
    { if: [{ quest: 'q_waking_in_pacha', status: 'available' }], node: 'w1_hello' },
    // Once each: his reaction to a verse, and to the finale. A verse waits until its trial can be
    // taken (the lessons done and its Mastery rank reached): a player who comes to Pacha with the
    // regional verses hears the lessons offered first, and each pitch ends on "I will take it on."
    { if: [{ quest: 'q_trial_embers', status: 'available' }, { not: { flag: 'wiz.heard.embers' } }], node: 'verse_embers' },
    { if: [{ quest: 'q_trial_frost', status: 'available' }, { not: { flag: 'wiz.heard.frost' } }], node: 'verse_frost' },
    { if: [{ quest: 'q_trial_storms', status: 'available' }, { not: { flag: 'wiz.heard.storms' } }], node: 'verse_storms' },
    { if: [{ quest: 'q_trial_bells', status: 'available' }, { not: { flag: 'wiz.heard.bells' } }], node: 'verse_bells' },
    { if: [{ quest: 'q_the_unsung', status: 'available' }, { not: { flag: 'wiz.heard.unsung' } }], node: 'unsung_offer' },
    // Offers that follow on from a finished quest.
    { if: [{ quest: 'q_ropes_of_magic', status: 'available' }], node: 'ropes_offer' },
    { if: [{ quest: 'q_wizards_gifts', status: 'available' }], node: 'g_offer' },
    { node: 'hub' },
  ],
  nodes: {
    // ---------------------------------------------------------------- 1. Waking in Pacha
    w1_hello: {
      speaker: 'The Grand Wizard',
      text: 'Ah. In the flesh, at last. Welcome to Pacha. Do mind the mushrooms. They have opinions, and they share them.',
      do: [{ startQuest: 'q_waking_in_pacha' }],
      next: 'w1_welcome',
    },
    w1_welcome: {
      speaker: 'The Grand Wizard',
      text: 'You took your time. The last Sproto took a whole harvest. I have been in your dreams for weeks, and all you did was snore.',
      next: 'w1_welcome2',
    },
    w1_welcome2: {
      speaker: 'The Grand Wizard',
      text: 'Yes, I was the Voice. Forgive the riddles. Words slip about in dreams. Here they sit still, mostly.',
      next: 'w1_ask',
    },
    w1_ask: {
      speaker: 'The Grand Wizard',
      text: 'Touch the shrine in the Glade, so that Pacha learns your face. Then we shall begin. Any questions first?',
      choices: [
        { text: 'Who are you?', next: 'w1_who' },
        { text: 'Where am I?', next: 'w1_where' },
        { text: 'Not for now.' },
      ],
    },
    w1_who: {
      speaker: 'The Grand Wizard',
      text: 'They call me the Grand Wizard. I keep Pacha. I also keep my beard, which is the harder job.',
      next: 'w1_ask',
    },
    w1_where: {
      speaker: 'The Grand Wizard',
      text: 'A world beside yours, where magic grows wild, like weeds. Left alone, it grows over everything. That is where I come in.',
      next: 'w1_ask',
    },
    w1_busy: { speaker: 'The Grand Wizard', text: 'The shrine in the Glade, my dear Sproto. Touch it. It is quite friendly, for a rock.' },

    // ---------------------------------------------------------------- 2. The Ropes of Magic
    ropes_offer: {
      speaker: 'The Grand Wizard',
      text: 'Magic is not a thing you have. It is a thing you do. Five lessons at the Spellcourt, each with a Sigil Construct.',
      next: 'ropes_offer2',
    },
    ropes_offer2: {
      speaker: 'The Grand Wizard',
      text: 'One warning. Pacha is warded: blades and bullets do a tenth of their harm here. Only spells bite. Ready to learn how?',
      choices: [
        { text: 'Teach me.', do: [{ startQuest: 'q_ropes_of_magic' }], next: 'l0' },
        { text: 'Why is it warded?', next: 'ropes_why' },
        { text: 'Not yet.' },
      ],
    },
    ropes_why: {
      speaker: 'The Grand Wizard',
      text: 'A ward keeps the wild from sleeping on the tame. Wild things here would eat the tame, and the tame would let them. Spells, then.',
      next: 'ropes_offer2',
    },

    l0: {
      speaker: 'The Grand Wizard',
      text: 'Lesson one, Light. This Construct breaks only to Arcane Bolt. Aim, and watch your mana. Mana is breath. Do not hold it.',
      choices: [
        { text: 'Call the Construct.', if: [{ not: { hasItem: 'itm_sigil_light' } }], do: [{ spawnUnique: 'sigil_light' }] },
        { text: 'I fight with a gun.', next: 'l0_gun' },
        { text: 'Back to it.' },
      ],
    },
    l0_gun: {
      speaker: 'The Grand Wizard',
      text: 'Ah. Here your Gunfire becomes Arcane Bolt: same trigger, same aim, no bullets. It is a great saving on bullets.',
      next: 'l0_gun2',
    },
    l0_gun2: {
      speaker: 'The Grand Wizard',
      text: "A Soldier's heavy shell goes back to being Blast, and the slug to a Static Snare. They were spells all along. They only dressed up.",
      next: 'l0',
    },
    l1: {
      speaker: 'The Grand Wizard',
      text: 'Lesson two, Embers. Fire does not hit hard. It keeps hitting. Burn ticks, so light it, step back, and let it do the work.',
      choices: [
        { text: 'Call the Construct.', if: [{ not: { hasItem: 'itm_sigil_embers' } }], do: [{ spawnUnique: 'sigil_embers' }] },
        { text: 'Back to it.' },
      ],
    },
    l2: {
      speaker: 'The Grand Wizard',
      text: 'Lesson three, Frost. Chill builds in stacks until the thing freezes. A frozen thing is brittle. A heavy blow shatters it.',
      choices: [
        { text: 'Call the Construct.', if: [{ not: { hasItem: 'itm_sigil_frost' } }], do: [{ spawnUnique: 'sigil_frost' }] },
        { text: 'Back to it.' },
      ],
    },
    l3: {
      speaker: 'The Grand Wizard',
      text: 'Lesson four, Storms. Three Constructs, linked, and only Chain Zap breaks them. Lightning loves company. Let it jump.',
      choices: [
        { text: 'Call the Constructs.', if: [{ not: { hasItem: 'itm_sigil_storms' } }], do: [{ spawnUnique: 'sigil_storms' }] },
        { text: 'Back to it.' },
      ],
    },
    l4: {
      speaker: 'The Grand Wizard',
      text: 'Lesson five, Weaving. Strike with your weapon, then cast in the very next breath. The spell rides the blow. Nothing else breaks this one.',
      choices: [
        { text: 'Call the Construct.', if: [{ not: { hasItem: 'itm_sigil_weaving' } }], do: [{ spawnUnique: 'sigil_weaving' }] },
        { text: 'Back to it.' },
      ],
    },
    ropes_done: {
      speaker: 'The Grand Wizard',
      text: 'Five sigils, and you hold them as if they might bite. Good. Keep the Glowcap Staff: it fills your mana faster when no one is hitting you.',
      next: 'ropes_done2',
    },
    ropes_done2: {
      speaker: 'The Grand Wizard',
      text: 'You are Mastery 2 now. And my Spellbook is open. Buy a spell for Sprouts, then switch it into one of your four Powers slots.',
      next: 'ropes_done3',
    },
    ropes_done3: {
      speaker: 'The Grand Wizard',
      text: 'It is not yours until it sits in a slot. A spell in a drawer is only a lovely idea. Care to look?',
      choices: [
        { text: 'Show me the Spellbook.', do: [{ openShop: 'grand_wizard' }] },
        { text: 'Later.', next: 'g_offer' },
      ],
    },

    // ---------------------------------------------------------------- 3. The Wizard's Gifts
    g_offer: {
      speaker: 'The Grand Wizard',
      text: 'One more thing before you wander. Pacha hides what it loves best. A few gifts, to help you find it. Shall we start with an Eye?',
      choices: [
        { text: 'An Eye?', do: [{ startQuest: 'q_wizards_gifts' }], next: 'g_eye' },
        { text: 'Not yet.', next: 'hub' },
      ],
    },
    g_eye: {
      speaker: 'The Grand Wizard',
      text: "The Seer's Eye. Wear it, and illusion walls shimmer away within fifteen metres. There is one in the Glade, by the cliff.",
      do: [{ give: 'charm_seers_eye' }],
    },
    g_busy1: { speaker: 'The Grand Wizard', text: 'The wall is by the cliff behind my Spire. Wear the Eye and look hard. Pacha hides things like a cat hides a sulk.', next: 'hub' },
    g_busy2: { speaker: 'The Grand Wizard', text: 'Open the cache behind the wall. A compass that finds Ley Stones sits in it, and a moonstone that carries you home and back.', next: 'hub' },
    g_busy3: { speaker: 'The Grand Wizard', text: 'There is a Ley Stone hidden in Sproutvale. Follow the compass needle, open the cache beside it, and then come back to me.', next: 'hub' },
    g_done: {
      speaker: 'The Grand Wizard',
      text: 'A Ley Stone, in your own village! The lines run under your world like roots. I have felt them for a very long time. Here, the Starlit Map.',
      next: 'g_done2',
    },
    g_done2: {
      speaker: 'The Grand Wizard',
      text: 'It marks the groves and stones you have been near. And Fennel the wandwright has lost some pages. He is tiresome, but he means well.',
    },

    // ---------------------------------------------------------------- the hub
    hub: {
      speaker: 'The Grand Wizard',
      text: 'Well, Sproto? The lamp is lit, and the kettle is, I think, a cloud. What shall it be?',
      choices: [
        { text: 'The Spellbook.', if: [{ questDone: 'q_ropes_of_magic' }], do: [{ openShop: 'grand_wizard' }] },
        { text: 'Teach me something.', next: 'teach_menu' },
        { text: 'The trials.', if: [{ questDone: 'q_ropes_of_magic' }], next: 'trials_menu' },
        { text: 'Other work.', if: [{ questDone: 'q_ropes_of_magic' }], next: 'work_menu' },
        // The Gifts' offer, for a player whose talk opens on another quest's line (QA QST-01).
        { text: "The Wizard's Gifts.", if: [{ quest: 'q_wizards_gifts', status: 'available' }], next: 'g_offer' },
        { text: 'Nothing, thank you.' },
      ],
    },
    teach_menu: {
      speaker: 'The Grand Wizard',
      text: 'Ask, and I shall try not to say it three times.',
      choices: [
        { text: 'How does Mastery work?', next: 't_mastery' },
        { text: 'Why do my hits do so little?', next: 't_ward' },
        { text: 'Remind me about my tools.', if: [{ hasItem: 'charm_seers_eye' }], next: 't_tools' },
        { text: 'Back.', next: 'hub' },
      ],
    },
    t_mastery: {
      speaker: 'The Grand Wizard',
      text: 'Mastery is your magic level, one to ten. Spell kills earn it, three times faster in Pacha. Each rank gives a Magic point and more mana.',
      next: 't_mastery2',
    },
    t_mastery2: {
      speaker: 'The Grand Wizard',
      text: 'Each rank also opens a spell in my shop, and a trial. The better spells keep for the higher ranks. I do not sell what you cannot carry.',
      next: 'teach_menu',
    },
    t_ward: {
      speaker: 'The Grand Wizard',
      text: "Pacha's creatures are warded. Staffs and bullets do a tenth of their harm. Spells do all of it. A parry's riposte counts in full, though.",
      next: 't_ward2',
    },
    t_ward2: {
      speaker: 'The Grand Wizard',
      text: 'And guns? Your Gunfire is Arcane Bolt in Pacha. The heavy shell is Blast, the slug a Static Snare. Same hands, more stars.',
      next: 'teach_menu',
    },
    t_tools: {
      speaker: 'The Grand Wizard',
      text: "The Seer's Eye shows illusion walls and hidden caches nearby. Groves in Pacha, and Library Pages. It is not for admiring yourself in.",
      next: 't_tools2',
    },
    t_tools2: {
      speaker: 'The Grand Wizard',
      text: 'The Ley Compass points to the nearest Ley Stone you have not touched. The Waystone takes you from any shrine to the Glade, and back again.',
      next: 't_tools3',
    },
    t_tools3: {
      speaker: 'The Grand Wizard',
      text: 'And your Dreamcatcher finds dream secrets: one per region, in dream-only places. Granny Nod will want to hear about them.',
      next: 'teach_menu',
    },

    // ---------------------------------------------------------------- the four trials
    verse_embers: {
      speaker: 'The Grand Wizard',
      text: 'You carry the Verse of Embers! I can hear it on you. Sing it to the root wall in the Emberbloom Fields, and the wall will listen.',
      do: [{ setFlag: 'wiz.heard.embers' }],
      next: 'trial_embers',
    },
    verse_frost: {
      speaker: 'The Grand Wizard',
      text: 'The Verse of Frost, and not even a sniffle! The Rimepetal Mire has a root wall that wants it. Mind your boots.',
      do: [{ setFlag: 'wiz.heard.frost' }],
      next: 'trial_frost',
    },
    verse_storms: {
      speaker: 'The Grand Wizard',
      text: 'The Verse of Storms. How the hairs on my beard prickle. Stormthistle Heights will open to it. Hold your hat.',
      do: [{ setFlag: 'wiz.heard.storms' }],
      next: 'trial_storms',
    },
    verse_bells: {
      speaker: 'The Grand Wizard',
      text: 'The Verse of Bells! Bronze, true and clear. The Moonlit Library has been waiting for that. Do not read aloud in there.',
      do: [{ setFlag: 'wiz.heard.bells' }],
      next: 'trial_bells',
    },
    trials_menu: {
      speaker: 'The Grand Wizard',
      text: 'Four lands, four verses, four Hearts. Which will you ask about?',
      choices: [
        { text: 'The Trial of Embers.', next: 'trial_embers' },
        { text: 'The Trial of Frost.', next: 'trial_frost' },
        { text: 'The Trial of Storms.', next: 'trial_storms' },
        { text: 'More.', next: 'trials_menu2' },
        { text: 'Back.', next: 'hub' },
      ],
    },
    trials_menu2: {
      speaker: 'The Grand Wizard',
      text: 'And the last two.',
      choices: [
        { text: 'The Trial of Bells.', next: 'trial_bells' },
        { text: 'The Unsung.', next: 'trial_unsung' },
        { text: 'Back.', next: 'trials_menu' },
      ],
    },
    trial_embers: {
      speaker: 'The Grand Wizard',
      text: "Embers needs the Verse and Mastery 2. Light three ember-flowers among Cinderlings and Kiln Toads, and the Warden's ring opens.",
      next: 'trial_embers2',
    },
    trial_embers2: {
      speaker: 'The Grand Wizard',
      text: 'The Thrice-Burnt guards the Ember Heart. Chill puts out its armour for a moment. Take that moment. Then open the root wall.',
      choices: [
        { text: 'I will take it on.', if: [{ quest: 'q_trial_embers', status: 'available' }], do: [{ startQuest: 'q_trial_embers' }, { openGate: 'pacha_wall_embers' }] },
        { text: 'Back.', next: 'trials_menu' },
      ],
    },
    trial_frost: {
      speaker: 'The Grand Wizard',
      text: 'Frost needs the Verse and Mastery 3. Find three frost-lilies in the Mire, among Frostmoths and Bog Sleepers. Burn is your friend there.',
      next: 'trial_frost2',
    },
    trial_frost2: {
      speaker: 'The Grand Wizard',
      text: 'Old Winterbloom freezes the floor in rings. Burn melts safe ground. It holds the Frost Heart. Then the root wall.',
      choices: [
        { text: 'I will take it on.', if: [{ quest: 'q_trial_frost', status: 'available' }], do: [{ startQuest: 'q_trial_frost' }, { openGate: 'pacha_wall_frost' }] },
        { text: 'Back.', next: 'trials_menu' },
      ],
    },
    trial_storms: {
      speaker: 'The Grand Wizard',
      text: 'Storms needs the Verse and Mastery 4. Three storm-thistles on the Heights, each guarded by a Conductor Totem. Shock breaks a Totem.',
      next: 'trial_storms2',
    },
    trial_storms2: {
      speaker: 'The Grand Wizard',
      text: 'The Stormherd charges between the Totems, and they heal it. Break them first. Its Storm Heart is yours, then the root wall.',
      choices: [
        { text: 'I will take it on.', if: [{ quest: 'q_trial_storms', status: 'available' }], do: [{ startQuest: 'q_trial_storms' }, { openGate: 'pacha_wall_storms' }] },
        { text: 'Back.', next: 'trials_menu' },
      ],
    },
    trial_bells: {
      speaker: 'The Grand Wizard',
      text: 'Bells needs the Verse and Mastery 5. Free three chained tomes in the Library. The Inklings split, and the Glass Moths bounce your Bolts.',
      next: 'trial_bells2',
    },
    trial_bells2: {
      speaker: 'The Grand Wizard',
      text: 'The Unwritten copies your loadout, so mix your elements. It holds the Ink Heart. Then the root wall, and the bridge.',
      choices: [
        { text: 'I will take it on.', if: [{ quest: 'q_trial_bells', status: 'available' }], do: [{ startQuest: 'q_trial_bells' }, { openGate: 'pacha_wall_bells' }] },
        { text: 'Back.', next: 'trials_menu2' },
      ],
    },
    trial_unsung: {
      speaker: 'The Grand Wizard',
      text: 'The Unsung waits in the Heartwood. It wants four Hearts, Mastery 6 and a steady heart. It feeds on this place. I will sing beside you.',
      next: 'trial_unsung2',
    },
    trial_unsung2: {
      speaker: 'The Grand Wizard',
      text: 'Fair warning: I sing badly. Each verse you hold will still weaken it, mind. Think of it as making a very ugly noise on purpose.',
      choices: [
        { text: 'I am ready.', if: [{ quest: 'q_the_unsung', status: 'available' }], do: [{ startQuest: 'q_the_unsung' }] },
        { text: 'Back.', next: 'trials_menu2' },
      ],
    },
    unsung_offer: {
      speaker: 'The Grand Wizard',
      text: 'Four Hearts, in one pair of hands. Under the Heartwood something sleeps, or pretends to. It follows songs. Will you go?',
      do: [{ setFlag: 'wiz.heard.unsung' }],
      choices: [
        { text: 'I am ready.', do: [{ startQuest: 'q_the_unsung' }], next: 'unsung_go' },
        { text: 'Not yet.' },
      ],
    },
    unsung_go: {
      speaker: 'The Grand Wizard',
      text: 'The four sockets of the heart-tree take a Heart each. That wakes its shadows, and opens the way down. I shall be right behind you. Singing.',
    },
    unsung_busy: {
      speaker: 'The Grand Wizard',
      text: 'Four sockets, four Hearts. Then the Unsung. I will be at your side, singing. I am a poor singer. It will help anyway.',
      next: 'hub',
    },

    // ---------------------------------------------------------------- the end, and the reveal
    unsung_done: {
      speaker: 'The Grand Wizard',
      text: 'It is quiet. Listen. Nothing sings but the wind, for once. You did that, Sproto. You, four lands, and one very old song.',
      next: 'reveal1',
    },
    reveal1: {
      speaker: 'The Grand Wizard',
      text: 'I should tell you something I have put off for far too long. I was not always the Grand Wizard. Once, I was a Sproto.',
      next: 'reveal2',
    },
    reveal2: {
      speaker: 'The Grand Wizard',
      text: 'I slept through a harvest, as you did, and I dreamed my way here. I learned magic, and I went home, and I made a song to find the way back.',
      next: 'reveal3',
    },
    reveal3: {
      speaker: 'The Grand Wizard',
      text: 'It was too good a map. When it was sung whole, the Unsung followed it. So I came back here, because someone had to keep the door.',
      next: 'reveal4',
    },
    reveal4: {
      speaker: 'The Grand Wizard',
      text: 'That was a very long time ago. Time runs oddly under a dusk that never ends. The beard, I confess, was not planned. It simply kept going.',
      do: [{ setFlag: 'story.wizard_is_first_sproto' }],
      next: 'reveal5',
    },
    reveal5: {
      speaker: 'The Grand Wizard',
      text: 'Take the Heartwood Staff. And take the Last Verse home to Elder Pepe. He will want to sing it. They always do.',
    },

    // ---------------------------------------------------------------- other work
    work_menu: {
      speaker: 'The Grand Wizard',
      text: 'Work, is it? I do have a pile.',
      choices: [
        { text: 'The Lucid Hunts.', next: 'hunts_info' },
        { text: 'The Mastery Trials.', if: [{ flag: 'mastery.3' }], next: 'mt_menu' },
        { text: 'Back.', next: 'hub' },
      ],
    },

    hunts_info: {
      speaker: 'The Grand Wizard',
      text: 'Three beasts have grown too big for their land: Nightcap in the Glade, the Ink Tyrant in the Library, a Stormherd calf in the Heights.',
      next: 'hunts_info2',
    },
    hunts_info2: {
      speaker: 'The Grand Wizard',
      text: 'Bring me what each drops. Sprouts and Mastery for each. The Library and the Heights must be open first, of course.',
      choices: [
        { text: 'I will take the hunts.', if: [{ quest: 'q_lucid_hunts', status: 'available' }], do: [{ startQuest: 'q_lucid_hunts' }] },
        { text: 'Call Nightcap.', if: [{ quest: 'q_lucid_hunts', status: 'active', step: 0 }, { not: { hasItem: 'itm_nightcap_spore' } }], do: [{ spawnUnique: 'hunt_nightcap' }] },
        { text: 'Call the Ink Tyrant.', if: [{ quest: 'q_lucid_hunts', status: 'active', step: 1 }, { not: { hasItem: 'itm_tyrants_quill' } }, { flag: 'gate:pacha_wall_bells' }], do: [{ spawnUnique: 'hunt_ink_tyrant' }] },
        { text: 'Call the calf.', if: [{ quest: 'q_lucid_hunts', status: 'active', step: 2 }, { not: { hasItem: 'itm_calfs_spark' } }, { flag: 'gate:pacha_wall_storms' }], do: [{ spawnUnique: 'hunt_spark' }] },
        { text: 'Back.', next: 'work_menu' },
      ],
    },
    h1_done: {
      speaker: 'The Grand Wizard',
      text: "Nightcap's Spore, still sneezing. Splendid. Wake up properly before you go. Sprouts, and a little Mastery.",
      do: [{ currency: 150 }, { masteryXp: 150 }],
    },
    h2_done: {
      speaker: 'The Grand Wizard',
      text: "The Tyrant's Quill. It once wrote me a very rude letter. Sprouts, and some Mastery for the trouble.",
      do: [{ currency: 250 }, { masteryXp: 250 }],
    },
    h3_done: {
      speaker: 'The Grand Wizard',
      text: "The calf's Spark! Fast, alone, and skittish. You are quicker than you look. Sprouts, and Mastery. The herd will miss it.",
      do: [{ currency: 350 }, { masteryXp: 350 }],
    },

    // ---------------------------------------------------------------- Mastery Trials (ranks 3 to 10)
    mt_menu: {
      speaker: 'The Grand Wizard',
      text: 'One short test at each rank. Break the Construct and take its sigil.',
      choices: [
        { text: 'Rank 3.', if: [{ flag: 'mastery.3' }], next: 'mt_3' },
        { text: 'Rank 4.', if: [{ flag: 'mastery.4' }], next: 'mt_4' },
        { text: 'Rank 5.', if: [{ flag: 'mastery.5' }], next: 'mt_5' },
        { text: 'Rank 6.', if: [{ flag: 'mastery.6' }], next: 'mt_6' },
        { text: 'Higher ranks.', if: [{ flag: 'mastery.7' }], next: 'mt_menu2' },
        { text: 'Back.', next: 'work_menu' },
      ],
    },
    mt_menu2: {
      speaker: 'The Grand Wizard',
      text: 'The harder ones.',
      choices: [
        { text: 'Rank 7.', if: [{ flag: 'mastery.7' }], next: 'mt_7' },
        { text: 'Rank 8.', if: [{ flag: 'mastery.8' }], next: 'mt_8' },
        { text: 'Rank 9.', if: [{ flag: 'mastery.9' }], next: 'mt_9' },
        { text: 'Rank 10.', if: [{ flag: 'mastery.10' }], next: 'mt_10' },
        { text: 'Back.', next: 'mt_menu' },
      ],
    },
    mt_3: {
      speaker: 'The Grand Wizard',
      text: 'Rank 3 wants fire and frost. Burn it, chill it, then strike hard before it thaws.',
      choices: [
        { text: 'Begin.', if: [{ quest: 'q_mastery_trial_3', status: 'available' }], do: [{ startQuest: 'q_mastery_trial_3' }, { spawnUnique: 'rank_construct_3' }] },
        { text: 'Call it again.', if: [{ quest: 'q_mastery_trial_3', status: 'active' }, { not: { hasItem: 'itm_rank_sigil_3' } }], do: [{ spawnUnique: 'rank_construct_3' }] },
        { text: 'Back.', next: 'mt_menu' },
      ],
    },
    mt_4: {
      speaker: 'The Grand Wizard',
      text: 'Rank 4 wants storm and fire. Chain the lightning through it, then burn the hole the lightning leaves.',
      choices: [
        { text: 'Begin.', if: [{ quest: 'q_mastery_trial_4', status: 'available' }], do: [{ startQuest: 'q_mastery_trial_4' }, { spawnUnique: 'rank_construct_4' }] },
        { text: 'Call it again.', if: [{ quest: 'q_mastery_trial_4', status: 'active' }, { not: { hasItem: 'itm_rank_sigil_4' } }], do: [{ spawnUnique: 'rank_construct_4' }] },
        { text: 'Back.', next: 'mt_menu' },
      ],
    },
    mt_5: {
      speaker: 'The Grand Wizard',
      text: 'Rank 5 wants three elements in one breath. Arcane, frost, then storm. The order is the whole riddle.',
      choices: [
        { text: 'Begin.', if: [{ quest: 'q_mastery_trial_5', status: 'available' }], do: [{ startQuest: 'q_mastery_trial_5' }, { spawnUnique: 'rank_construct_5' }] },
        { text: 'Call it again.', if: [{ quest: 'q_mastery_trial_5', status: 'active' }, { not: { hasItem: 'itm_rank_sigil_5' } }], do: [{ spawnUnique: 'rank_construct_5' }] },
        { text: 'Back.', next: 'mt_menu' },
      ],
    },
    mt_6: {
      speaker: 'The Grand Wizard',
      text: 'Rank 6 wants a weave. Strike, then cast. Keep two elements moving while you do it. Your wrist will feel it.',
      choices: [
        { text: 'Begin.', if: [{ quest: 'q_mastery_trial_6', status: 'available' }], do: [{ startQuest: 'q_mastery_trial_6' }, { spawnUnique: 'rank_construct_6' }] },
        { text: 'Call it again.', if: [{ quest: 'q_mastery_trial_6', status: 'active' }, { not: { hasItem: 'itm_rank_sigil_6' } }], do: [{ spawnUnique: 'rank_construct_6' }] },
        { text: 'Back.', next: 'mt_menu' },
      ],
    },
    mt_7: {
      speaker: 'The Grand Wizard',
      text: 'Rank 7 wants all four elements, close together. Guard your mana. Guard your temper. It will test both.',
      choices: [
        { text: 'Begin.', if: [{ quest: 'q_mastery_trial_7', status: 'available' }], do: [{ startQuest: 'q_mastery_trial_7' }, { spawnUnique: 'rank_construct_7' }] },
        { text: 'Call it again.', if: [{ quest: 'q_mastery_trial_7', status: 'active' }, { not: { hasItem: 'itm_rank_sigil_7' } }], do: [{ spawnUnique: 'rank_construct_7' }] },
        { text: 'Back.', next: 'mt_menu2' },
      ],
    },
    mt_8: {
      speaker: 'The Grand Wizard',
      text: 'Rank 8 copies your last spell. So cast what it cannot throw back: a chill after a burn, a bolt after a chill.',
      choices: [
        { text: 'Begin.', if: [{ quest: 'q_mastery_trial_8', status: 'available' }], do: [{ startQuest: 'q_mastery_trial_8' }, { spawnUnique: 'rank_construct_8' }] },
        { text: 'Call it again.', if: [{ quest: 'q_mastery_trial_8', status: 'active' }, { not: { hasItem: 'itm_rank_sigil_8' } }], do: [{ spawnUnique: 'rank_construct_8' }] },
        { text: 'Back.', next: 'mt_menu2' },
      ],
    },
    mt_9: {
      speaker: 'The Grand Wizard',
      text: 'Rank 9 changes colour. Each flicker has one weakness. Answer it before it moves on.',
      choices: [
        { text: 'Begin.', if: [{ quest: 'q_mastery_trial_9', status: 'available' }], do: [{ startQuest: 'q_mastery_trial_9' }, { spawnUnique: 'rank_construct_9' }] },
        { text: 'Call it again.', if: [{ quest: 'q_mastery_trial_9', status: 'active' }, { not: { hasItem: 'itm_rank_sigil_9' } }], do: [{ spawnUnique: 'rank_construct_9' }] },
        { text: 'Back.', next: 'mt_menu2' },
      ],
    },
    mt_10: {
      speaker: 'The Grand Wizard',
      text: 'Rank 10 asks for everything you know, in whatever order it demands. I have built it with great pleasure.',
      choices: [
        { text: 'Begin.', if: [{ quest: 'q_mastery_trial_10', status: 'available' }], do: [{ startQuest: 'q_mastery_trial_10' }, { spawnUnique: 'rank_construct_10' }] },
        { text: 'Call it again.', if: [{ quest: 'q_mastery_trial_10', status: 'active' }, { not: { hasItem: 'itm_rank_sigil_10' } }], do: [{ spawnUnique: 'rank_construct_10' }] },
        { text: 'Back.', next: 'mt_menu2' },
      ],
    },
  },
};

/**
 * Elder Pepe sings the whole song (§6). The offer and the busy line go ahead of every other rule (his
 * other work is long done by then); the after line just before his own `after`.
 */
const ELDER_NODES: DialogueGraph['nodes'] = {
    lv_hello: {
      speaker: 'Elder Pepe',
      text: 'Sproto! You are carrying a song. I can hear it from the porch, and it has more verses than I remember. Let me hear it.',
      do: [{ startQuest: 'q_last_verse' }],
      next: 'lv_sing',
    },
    lv_sing: {
      speaker: 'Elder Pepe',
      text: 'I have not sung it whole in sixty years. My mother forbade it. "Not past the bells," she said. Well. Past the bells, then.',
      next: 'lv_v1',
    },
    lv_v1: {
      speaker: 'Elder Pepe',
      text: "'Ring once for the sleeper's sake, ring twice for the road to take, ring thrice where the quiet sleeps, and what it was owed, it keeps.'",
      next: 'lv_v2',
    },
    lv_v2: {
      speaker: 'Elder Pepe',
      text: "'Let the thunder come home again, to the field it forgot, and then the rain knows the road to go, when the sleeper does not know.'",
      next: 'lv_v3',
    },
    lv_v3: {
      speaker: 'Elder Pepe',
      text: "'Light one lamp and light them all, the long night leans against the wall. Hold the flame and hold the door. What is lit is lit once more.'",
      next: 'lv_v4',
    },
    lv_v4: {
      speaker: 'Elder Pepe',
      text: "'Where the ice sings, hum it low. Frost keeps what the fire lets go. Sleep the song beneath the snow, and wake it when the warm winds blow.'",
      next: 'lv_last',
    },
    lv_last: {
      speaker: 'Elder Pepe',
      text: "'Not this hill, though the hill is dear; home is a door, and a door is near. Sing it through till the song is done, and the sleeper wakes to the sun.'",
      next: 'lv_last2',
    },
    lv_last2: { speaker: 'Elder Pepe', text: 'So that was what it was all for.', next: 'lv_end' },
    lv_end: {
      speaker: 'Elder Pepe',
      text: 'Harvests rhyme, that is all. Now go and tell Granny Nod. She has been waiting for the last page since the day she met you.',
    },
    lv_busy: { speaker: 'Elder Pepe', text: 'Granny Nod has the journal, and a pen she has not used in years. Go on. The whole song will keep.' },
    lv_after: {
      speaker: 'Elder Pepe',
      text: 'Some mornings I sing the whole thing to the cows. They have started to hum. Pacha is yours to visit, Sproto. Mind the door.',
    },
};

/** Granny Nod writes the last page (§7). Her "Dream Secrets" lines are P5b's. */
const GRANNY_NODES: DialogueGraph['nodes'] = {
    lv_page: {
      speaker: 'Granny Nod',
      text: 'The last page! Sit, dear. Sing me the last verse, and I shall write it in. Then we shall both have a very long nap.',
      next: 'lv_page2',
    },
    lv_page2: {
      speaker: 'Granny Nod',
      text: 'There. The journal ends on an open door, and I have never been so glad to run out of paper. I think I know whose margins those were. Do not tell me.',
    },
};

export const PACHA_WIZARD_PATCHES: DialoguePatch[] = [
  {
    graph: 'elder_pepe',
    before: 'a12_return',
    entry: [
      { if: [{ quest: 'q_last_verse', status: 'available' }], node: 'lv_hello' },
      { if: [{ quest: 'q_last_verse', status: 'active', step: 1 }], node: 'lv_busy' },
    ],
    nodes: ELDER_NODES,
  },
  { graph: 'elder_pepe', before: 'after', entry: [{ if: [{ questDone: 'q_last_verse' }], node: 'lv_after' }], nodes: {} },
  {
    graph: 'granny_nod',
    before: 'after_deep',
    entry: [{ if: [{ quest: 'q_last_verse', status: 'active', step: 1 }], node: 'lv_page' }],
    nodes: GRANNY_NODES,
  },
];
