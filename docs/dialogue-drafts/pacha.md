# Dialogue draft: Pacha

Covers expansion plan §6 (Pacha: the Grand Wizard, his lessons, spell shop and finding tools, other characters, creatures, quests §6.10), the Pacha part of §5.6 (the apprentices Fizz, Mira and Spud, and the Talking Mushrooms), and the ids in §10.7. §2 is the story. The owner decisions in the implementation plan §1 are applied: the Grand Wizard **is** the first Sproto, grown old in Pacha; that is revealed in `q_the_unsung`'s last conversation (node `unsung_done`) and **nowhere earlier**; in Pacha, Gunfire becomes Arcane Bolt; spells cost Sprouts; the draft names are kept.
Status: draft for the owner's review. Nothing here is built.

How to read this file:

- Graph ids are the character ids without the `npc_` prefix (`grand_wizard`, `fennel`, `echo_of_pip`). The shop id `grand_wizard` is `MERCHANTS.grand_wizard` from the implementation plan; Fennel's is `fennel`.
- Step numbers in conditions are **zero-based**: step 0 is the first row of a quest's table.
- A step that says "talk" is finished by reaching the node the table names.
- Elder Pepe, Granny Nod and Pip already have (or will have) graphs. Their blocks are *additions*: put the `entry` rules at the front of the existing graph (the first passing rule wins) and add the `nodes`. For Granny, put them before her `after_deep` rule. No existing line changes.
- The Grand Wizard is old, kind and a little vain about his beard. He speaks plainly (the riddles were the dream's). Until `unsung_done` he **hints at most**: he remembers things a little too well, and that is all.
- Pacha's creatures are warded, and he says so early (`ropes_offer2`).

---

## 1. The Grand Wizard (`grand_wizard`)

His entry rules, top to bottom: the last quest's reveal, the turn-ins, the lessons, the arrival, a one-time reaction to each verse, then the hub. Anything he offers from the hub can be turned down with no penalty and found again later.

```ts
export const GRAND_WIZARD: DialogueGraph = {
  id: 'grand_wizard',
  entry: [
    // Turn-ins and busy lines, latest quest first.
    { if: [{ quest: 'q_the_unsung', status: 'active', step: 3 }], node: 'unsung_done' },
    // A hunt's trophy is handed in whatever else is under way (before any busy line).
    { if: [{ quest: 'q_lucid_hunts', status: 'active', step: 0 }, { hasItem: 'itm_nightcap_spore' }], node: 'h1_done' },
    { if: [{ quest: 'q_lucid_hunts', status: 'active', step: 1 }, { hasItem: 'itm_tyrants_quill' }], node: 'h2_done' },
    { if: [{ quest: 'q_lucid_hunts', status: 'active', step: 2 }, { hasItem: 'itm_calfs_spark' }], node: 'h3_done' },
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
    // Once each: his reaction to a verse, to the finale, and to the Ley Lines.
    { if: [{ quest: 'q_trial_embers', status: 'available' }, { not: { flag: 'wiz.heard.embers' } }], node: 'verse_embers' },
    { if: [{ quest: 'q_trial_frost', status: 'available' }, { not: { flag: 'wiz.heard.frost' } }], node: 'verse_frost' },
    { if: [{ quest: 'q_trial_storms', status: 'available' }, { not: { flag: 'wiz.heard.storms' } }], node: 'verse_storms' },
    { if: [{ quest: 'q_trial_bells', status: 'available' }, { not: { flag: 'wiz.heard.bells' } }], node: 'verse_bells' },
    { if: [{ quest: 'q_the_unsung', status: 'available' }, { not: { flag: 'wiz.heard.unsung' } }], node: 'unsung_offer' },
    { if: [{ questDone: 'q_ley_lines' }, { not: { flag: 'wiz.heard.ley' } }], node: 'ley_done' },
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
      text: "A Soldier's rocket goes back to being Blast, and the slug to a Static Snare. They were spells all along. They only dressed up.",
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
        { text: 'Not yet.' },
      ],
    },
    g_eye: {
      speaker: 'The Grand Wizard',
      text: "The Seer's Eye. Wear it, and illusion walls shimmer away within fifteen metres. There is one in the Glade, by the cliff.",
      do: [{ give: 'itm_seers_eye' }],
    },
    g_busy1: { speaker: 'The Grand Wizard', text: 'The wall is by the cliff behind my Spire. Wear the Eye and look hard. Pacha hides things like a cat hides a sulk.' },
    g_busy2: { speaker: 'The Grand Wizard', text: 'Open the cache behind the wall. A compass that finds Ley Stones sits in it, and a moonstone that carries you home and back.' },
    g_busy3: { speaker: 'The Grand Wizard', text: 'There is a Ley Stone hidden in Sproutvale. Follow the compass needle, open the cache beside it, and then come back to me.' },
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
        { text: 'Remind me about my tools.', if: [{ hasItem: 'itm_seers_eye' }], next: 't_tools' },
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
      text: 'And guns? Your Gunfire is Arcane Bolt in Pacha. The rocket is Blast, the slug a Static Snare. Same hands, more stars.',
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
        { text: 'I will take it on.', if: [{ quest: 'q_trial_embers', status: 'available' }], do: [{ startQuest: 'q_trial_embers' }] },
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
        { text: 'I will take it on.', if: [{ quest: 'q_trial_frost', status: 'available' }], do: [{ startQuest: 'q_trial_frost' }] },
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
        { text: 'I will take it on.', if: [{ quest: 'q_trial_storms', status: 'available' }], do: [{ startQuest: 'q_trial_storms' }] },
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
        { text: 'I will take it on.', if: [{ quest: 'q_trial_bells', status: 'available' }], do: [{ startQuest: 'q_trial_bells' }] },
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
        { text: 'The Ley Lines.', if: [{ hasItem: 'itm_ley_compass' }], next: 'ley_info' },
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
        { text: 'Call the Ink Tyrant.', if: [{ quest: 'q_lucid_hunts', status: 'active', step: 1 }, { not: { hasItem: 'itm_tyrants_quill' } }, { flag: 'verse.bells' }], do: [{ spawnUnique: 'hunt_ink_tyrant' }] },
        { text: 'Call the calf.', if: [{ quest: 'q_lucid_hunts', status: 'active', step: 2 }, { not: { hasItem: 'itm_calfs_spark' } }, { flag: 'verse.storms' }], do: [{ spawnUnique: 'hunt_spark' }] },
        { text: 'Back.', next: 'work_menu' },
      ],
    },
    h1_done: {
      speaker: 'The Grand Wizard',
      text: "Nightcap's Spore, still sneezing. Splendid. Wake up properly before you go. Sprouts, and a little Mastery.",
      do: [{ currency: 150 }, { xp: 150 }],
    },
    h2_done: {
      speaker: 'The Grand Wizard',
      text: "The Tyrant's Quill. It once wrote me a very rude letter. Sprouts, and some Mastery for the trouble.",
      do: [{ currency: 250 }, { xp: 250 }],
    },
    h3_done: {
      speaker: 'The Grand Wizard',
      text: "The calf's Spark! Fast, alone, and skittish. You are quicker than you look. Sprouts, and Mastery. The herd will miss it.",
      do: [{ currency: 350 }, { xp: 350 }],
    },

    ley_info: {
      speaker: 'The Grand Wizard',
      text: 'Twelve Ley Stones in your world, two to a region, each hiding a cache. Touch them all, and the Starweave robe is yours.',
      choices: [
        { text: 'I will find them.', if: [{ quest: 'q_ley_lines', status: 'available' }], do: [{ startQuest: 'q_ley_lines' }] },
        { text: 'Back.', next: 'work_menu' },
      ],
    },
    ley_done: {
      speaker: 'The Grand Wizard',
      text: 'Twelve stones, and not one sulked! The Starweave robe is woven from the same light they hold. It suits you. Stars drift across it. Mind the hem.',
      do: [{ setFlag: 'wiz.heard.ley' }],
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
```

---

## 2. Wandwright Fennel (`fennel`)

A gnarled old woodworker with bark for skin and shavings in his hair. Slow, dry, fond of puns about wood. He sells two staffs (Mastery 7 and 9, shop id `fennel`) and gives "Lost Pages".

```ts
export const FENNEL: DialogueGraph = {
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
};
```

---

## 3. The Echo of Pip (`echo_of_pip`)

A child made of soft bronze light, in Pacha's echo of Bellmere. He keeps saying the same sentence, a little differently each time.

```ts
export const ECHO_OF_PIP: DialogueGraph = {
  id: 'echo_of_pip',
  entry: [
    { if: [{ quest: 'q_pips_echo', status: 'active', step: 2 }], node: 'pe_done' },
    { if: [{ quest: 'q_pips_echo', status: 'active' }], node: 'pe_busy' },
    { if: [{ quest: 'q_pips_echo', status: 'available' }], node: 'pe_offer' },
    { if: [{ questDone: 'q_pips_echo' }], node: 'after' },
    { node: 'idle' },
  ],
  nodes: {
    idle: { speaker: 'The Echo of Pip', text: 'Ding. Dong. Ding... No. It was not like that. Have you seen the boy who rings the bell?' },
    pe_offer: {
      speaker: 'The Echo of Pip',
      text: 'I am looking for the boy who rings the bell. I have his sound, but I forgot his face. Do you know him?',
      choices: [
        { text: 'I will find him.', do: [{ startQuest: 'q_pips_echo' }], next: 'pe_brief' },
        { text: 'Who are you?', next: 'pe_who' },
        { text: 'Not now.' },
      ],
    },
    pe_who: {
      speaker: 'The Echo of Pip',
      text: 'I am what is left when a bell stops ringing, and someone is still listening. Pacha keeps those. I do not know whose I am.',
      next: 'pe_offer',
    },
    pe_brief: {
      speaker: 'The Echo of Pip',
      text: 'He lives where the bell is. In Bellmere. Ask him, and ring it for me, and come back, and tell me what it sounded like.',
    },
    pe_busy: { speaker: 'The Echo of Pip', text: 'Bellmere. The boy who rings the bell. Ask him, then ring it. Please. I can almost remember.' },
    pe_done: {
      speaker: 'The Echo of Pip',
      text: 'Oh. Oh, that is the sound. It is me. I mean, it is him. I am very glad. I think I am going to go now. Ding...',
    },
    after: { speaker: 'The Echo of Pip', text: 'Ding. Dong. A little more bronze in the evening. Thank you.' },
  },
};

// Added to Pip the Bell-ringer's graph in Bellmere (bellmere.md, graph id `pip`).
export const PIP_BELLRINGER_PACHA: DialogueGraph = {
  id: 'pip',
  entry: [
    { if: [{ quest: 'q_pips_echo', status: 'active', step: 0 }], node: 'pe_pip' },
    { if: [{ quest: 'q_pips_echo', status: 'active', step: 1 }], node: 'pe_pip_busy' },
  ],
  nodes: {
    pe_pip: {
      speaker: 'Pip the Bell-ringer',
      text: 'An echo of me, in another world? Looking for me? Ha! Tell it that is easy. Ring the bell, and it will hear.',
    },
    pe_pip_busy: { speaker: 'Pip the Bell-ringer', text: 'Go on, give the big bell a ring. Gently. I am not supposed to say that to anyone. Say it was your idea.' },
  },
};
```

---

## 4. The apprentices (`fizz`, `mira`, `spud`)

Three of the Grand Wizard's apprentices at the Spellcourt, practising and mostly failing. Each gives a tip about one element. (No quest.)

```ts
export const APPRENTICE_FIZZ: DialogueGraph = {
  id: 'fizz',
  entry: [{ node: 'hello' }],
  nodes: {
    hello: {
      speaker: 'Fizz',
      text: 'Stand back! Fire practice! I have only singed the one eyebrow today. Do you want a tip? It is about fire.',
      choices: [
        { text: 'Go on.', next: 'tip' },
        { text: 'Maybe later.' },
      ],
    },
    tip: {
      speaker: 'Fizz',
      text: 'Fire does not hit hard, it keeps hitting. Burn ticks. Cast it, then back off and let it simmer. Do not stand in it. I have learned that twice.',
    },
  },
};

export const APPRENTICE_MIRA: DialogueGraph = {
  id: 'mira',
  entry: [{ node: 'hello' }],
  nodes: {
    hello: {
      speaker: 'Mira',
      text: 'Shh. I am almost holding a snowflake. I have been almost holding it since lunch. Want a tip? It is about frost.',
      choices: [
        { text: 'Please.', next: 'tip' },
        { text: 'Sorry to interrupt.' },
      ],
    },
    tip: {
      speaker: 'Mira',
      text: 'Chill builds in stacks, and enough stacks freeze the thing solid. A heavy blow then shatters it. Patience first, and a hammer after.',
    },
  },
};

export const APPRENTICE_SPUD: DialogueGraph = {
  id: 'spud',
  entry: [{ node: 'hello' }],
  nodes: {
    hello: {
      speaker: 'Spud',
      text: 'Hello! Do not move! I mean, you can move. Away. I am doing lightning. Do you want a tip? It is about storms.',
      choices: [
        { text: 'Sure.', next: 'tip' },
        { text: 'I will step back first.' },
      ],
    },
    tip: {
      speaker: 'Spud',
      text: 'Chain Zap jumps from one thing to the next, so fight where they bunch up. Also, do not wear metal hats. I zapped my own, once.',
    },
  },
};
```

---

## 5. The Talking Mushrooms (`talking_mushrooms`)

A ring of four mushrooms in the Waking Glade, each with a voice and an opinion: **Morel** (pompous), **Button** (small, loud, rude), **Parasol** (airy, a gossip), **Stump** (old, sleepy, wise).

```ts
export const TALKING_MUSHROOMS: DialogueGraph = {
  id: 'talking_mushrooms',
  entry: [{ node: 'ring' }],
  nodes: {
    ring: {
      speaker: 'Morel',
      text: 'Gather round, everyone. The tall one has come to stare. Pretend to be ordinary mushrooms.',
      next: 'ring_menu',
    },
    ring_menu: {
      speaker: 'Button',
      text: 'Hello! You are very tall! Ask us things! Morel says we must not shout, so I am shouting quietly!',
      choices: [
        { text: 'Who is in charge here?', next: 'who' },
        { text: 'Any advice?', next: 'advice' },
        { text: 'What do you think of the Grand Wizard?', next: 'wizard' },
        { text: 'Goodbye, all.' },
      ],
    },
    who: {
      speaker: 'Morel',
      text: 'I am, of course. I am the oldest, the roundest and the best at standing still. The others are mushrooms. I am a fungus.',
      next: 'who2',
    },
    who2: { speaker: 'Button', text: 'Nobody is in charge! It rains, and we are all in charge! Morel just stands in the middle!', next: 'ring_menu' },
    advice: {
      speaker: 'Parasol',
      text: 'Burn the puffy ones. Puffcaps. They breathe sleep at you. We are not related. Please do not say we are related.',
      next: 'ring_menu',
    },
    wizard: {
      speaker: 'Stump',
      text: 'He talks to us in the mornings. We think he is lonely. He says he is merely old. Both can be true, if the beard is long.',
      next: 'wizard2',
    },
    wizard2: { speaker: 'Parasol', text: 'The beard is real, by the way. We checked. It checked back.', next: 'ring_menu' },
  },
};
```

---

## 6. Elder Pepe (additions, `elder_pepe`): "The Last Verse"

Epilogue. Put these entry rules at the very front, ahead of the Dreamer's Path additions. The four verses he sings are the ones the regions deliver (bellmere.md, willowrun.md, maple.md, frostspine.md), in that order, word for word. The Last Verse is new and has the same shape (four lines, two couplets); it answers the Elder's old line, "Not this hill. That is all the old song says."

```ts
export const ELDER_PEPE_LAST_VERSE: DialogueGraph = {
  id: 'elder_pepe',
  entry: [
    { if: [{ quest: 'q_last_verse', status: 'active', step: 1 }], node: 'lv_busy' },
    { if: [{ quest: 'q_last_verse', status: 'available' }], node: 'lv_hello' },
    { if: [{ questDone: 'q_last_verse' }], node: 'lv_after' },
  ],
  nodes: {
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
  },
};
```

---

## 7. Granny Nod (additions, `granny_nod`): "The Last Verse" and "Dream Secrets"

Put these entry rules before `after_deep` in Granny's graph.

```ts
export const GRANNY_NOD_PACHA: DialogueGraph = {
  id: 'granny_nod',
  entry: [
    { if: [{ quest: 'q_last_verse', status: 'active', step: 1 }], node: 'lv_page' },
    { if: [{ quest: 'q_dream_secrets', status: 'active' }], node: 'ds_busy' },
    { if: [{ quest: 'q_dream_secrets', status: 'available' }], node: 'ds_offer' },
    { if: [{ questDone: 'q_dream_secrets' }], node: 'ds_after' },
  ],
  nodes: {
    lv_page: {
      speaker: 'Granny Nod',
      text: 'The last page! Sit, dear. Sing me the last verse, and I shall write it in. Then we shall both have a very long nap.',
      next: 'lv_page2',
    },
    lv_page2: {
      speaker: 'Granny Nod',
      text: 'There. The journal ends on an open door, and I have never been so glad to run out of paper. I think I know whose margins those were. Do not tell me.',
    },
    ds_offer: {
      speaker: 'Granny Nod',
      text: 'Now that you sleep so well, dear, I have a favour. Six places that exist only in dreams, one in each region. Each hides a cache.',
      choices: [
        { text: 'I will find them.', do: [{ startQuest: 'q_dream_secrets' }], next: 'ds_brief' },
        { text: 'How do I find a dream place?', next: 'ds_how' },
        { text: 'Another night.' },
      ],
    },
    ds_how: {
      speaker: 'Granny Nod',
      text: 'Sleep at a shrine in each region, and look for what the waking world does not have. Stairs to a cliff top. A garden above a roof.',
      next: 'ds_offer',
    },
    ds_brief: {
      speaker: 'Granny Nod',
      text: 'Six in all. For every two you find, the caches give a little something woven from the stars. Mind your lucidity.',
    },
    ds_busy: { speaker: 'Granny Nod', text: 'Six dream secrets, one in each region. Sleep at a shrine, and look for what is not there when you wake.' },
    ds_after: { speaker: 'Granny Nod', text: 'All six! You have more of the dream in you than I ever had. I shall want to hear about every one, slowly, with tea.' },
  },
};
```

---

## Quests

New quests never ask for a number of kills. A fight is for an item (a Heart, a sigil, a trophy) or a guarded prize (the flowers, lilies and tomes the trials guard). `Reward` is the spec's reward; it is a quest-reward effect, not dialogue, unless a node says otherwise.

### Main quests (Act Two, the trials and the epilogue)

#### 1. "Waking in Pacha" (`q_waking_in_pacha`), giver the Grand Wizard; starts when the player arrives

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `welcome` | Meet the Grand Wizard in the Waking Glade. (`talk`, node `w1_welcome`) |
| 1 | `shrine` | Touch the shrine in the Waking Glade, so that Pacha learns your face. |

#### 2. "The Ropes of Magic" (`q_ropes_of_magic`), giver the Grand Wizard; needs 1

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `light` | Lesson one: break the Sigil of Light with Arcane Bolt, and take its sigil. |
| 1 | `embers` | Lesson two: burn down the Sigil of Embers, and take its sigil. |
| 2 | `frost` | Lesson three: freeze the Sigil of Frost, shatter it with a heavy blow, and take its sigil. |
| 3 | `storms` | Lesson four: break the three linked Sigils of Storms with Chain Zap, and take the sigil. |
| 4 | `weaving` | Lesson five: break the Sigil of Weaving with a spell cast straight after a melee hit, and take its sigil. |
| 5 | `return` | Show the Grand Wizard your five sigils. (`talk`, node `ropes_done`) |

Reward: the Glowcap Staff, Mastery rank 2, and the Spellbook opens.

#### 3. "The Wizard's Gifts" (`q_wizards_gifts`), giver the Grand Wizard; needs 2

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `eye` | Take the Seer's Eye from the Grand Wizard. (`talk`, node `g_eye`) |
| 1 | `wall` | Wear the Eye and find the illusion wall by the Glade's cliff. |
| 2 | `grove` | Open the cache in the Glade Grove behind it. |
| 3 | `ley` | Follow the Ley Compass to the Ley Stone in Sproutvale, and open its Wizard's Cache. |
| 4 | `return` | Tell the Grand Wizard what you found. (`talk`, node `g_done`) |

Reward: the Starlit Map, and the Library Pages side quest opens.

#### 4. "The Trial of Embers" (`q_trial_embers`), giver the Grand Wizard; needs the flags `verse.embers` and `mastery.2`

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `reach` | Travel to the Emberbloom Fields. |
| 1 | `flowers` | Light the three ember-flowers guarded by Cinderlings and Kiln Toads, to open the Warden's ring. |
| 2 | `heart` | Face the Thrice-Burnt in its ring and take the Ember Heart it drops. |
| 3 | `wall` | Open the root wall to the bridge to the Heartwood. |

Reward: the Emberbloom Staff.

#### 5. "The Trial of Frost" (`q_trial_frost`), giver the Grand Wizard; needs the flags `verse.frost` and `mastery.3`

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `reach` | Travel to the Rimepetal Mire. |
| 1 | `lilies` | Pick the three frost-lilies guarded by Frostmoths and Bog Sleepers, to open the Warden's ring. |
| 2 | `heart` | Face Old Winterbloom in its ring and take the Frost Heart it drops. |
| 3 | `wall` | Open the root wall to the bridge to the Heartwood. |

Reward: the Rimepetal Staff.

#### 6. "The Trial of Storms" (`q_trial_storms`), giver the Grand Wizard; needs the flags `verse.storms` and `mastery.4`

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `reach` | Climb to Stormthistle Heights. |
| 1 | `thistles` | Reach the three storm-thistles guarded by Conductor Totems, to open the Warden's ring. |
| 2 | `heart` | Face the Stormherd in its ring and take the Storm Heart it drops. |
| 3 | `wall` | Open the root wall to the bridge to the Heartwood. |

Reward: the Stormthistle Staff.

#### 7. "The Trial of Bells" (`q_trial_bells`), giver the Grand Wizard; needs the flags `verse.bells` and `mastery.5`

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `reach` | Enter the Moonlit Library. |
| 1 | `tomes` | Free the three chained tomes, to open the Warden's ring. |
| 2 | `heart` | Face the Unwritten in its ring and take the Ink Heart it drops. |
| 3 | `wall` | Open the root wall to the bridge to the Heartwood. |

Reward: the Bellwood Staff.

#### 8. "The Unsung" (`q_the_unsung`), giver the Grand Wizard; needs all four Hearts and Mastery 6

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `reach` | Cross a root bridge to the Heartwood. |
| 1 | `sockets` | Set the four Hearts into the sockets of the heart-tree to open the arena. |
| 2 | `verse` | Face the Unsung and take the Last Verse. |
| 3 | `return` | Tell the Grand Wizard it is over. (`talk`, node `unsung_done`) |

Reward: the Heartwood Staff and a skill point.

#### 9. "The Last Verse" (`q_last_verse`), epilogue; starts when `q_the_unsung` is done

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `elder` | Take the Last Verse home to Elder Pepe. (`talk`, node `lv_sing`) |
| 1 | `granny` | Let Granny Nod write the last page of your dream journal. (`talk`, node `lv_page`) |

Reward: none in the spec; Pacha stays open as a training ground.

### Side quests

#### 10. "Lost Pages" (`q_lost_pages`), giver Wandwright Fennel; needs 3

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `pages` | Find the six Library Pages: one in each hidden grove, one behind an illusion wall in the Library. |
| 1 | `return` | Bring the pages to Wandwright Fennel. (`talk`, node `lp_done`) |

Reward: the Dreamer's Crook.

#### 11. "Pip's Echo" (`q_pips_echo`), giver the Echo of Pip

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `pip` | Find the boy who rings the bell: talk to Pip in Bellmere. (`talk`, node `pe_pip`) |
| 1 | `bell` | Ring the great bell in Bellmere. |
| 2 | `return` | Tell the Echo of Pip what the bell sounded like. (`talk`, node `pe_done`) |

Reward: a charm (+mana for each woven spell).

#### 12. "Lucid Hunts" (`q_lucid_hunts`), giver the Grand Wizard; needs 2

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `nightcap` | Hunt Nightcap in the Waking Glade, and bring its Spore to the Grand Wizard. (`talk`, node `h1_done`) |
| 1 | `tyrant` | Hunt the Ink Tyrant in the Moonlit Library, and bring its Quill to the Grand Wizard. (`talk`, node `h2_done`) |
| 2 | `calf` | Hunt the Stormherd calf on Stormthistle Heights, and bring its Spark to the Grand Wizard. (`talk`, node `h3_done`) |

Reward: Sprouts and Mastery XP for each hunt.

#### 13. "Ley Lines" (`q_ley_lines`), giver the Grand Wizard; needs the Ley Compass

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `stones` | Touch all twelve Ley Stones in the waking world, two in each region. |

Reward: the Starweave robe.

#### 14. "Dream Secrets" (`q_dream_secrets`), giver Granny Nod; needs "The Deep Door"

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `secrets` | Sleep at shrines in each region and find the six dream secrets; open each Dream Cache. |

Reward: a Starweave charm for every two secrets.

#### 15 to 22. "Mastery Trial: Rank N" (`q_mastery_trial_3` to `q_mastery_trial_10`), giver the Grand Wizard; each needs the flag `mastery.<n>`

| Quest | Step 0 id | Quest-log text |
|---|---|---|
| `q_mastery_trial_3` | `construct` | Rank 3: break the Rank Construct in the Spellcourt (fire and frost) and take its sigil. |
| `q_mastery_trial_4` | `construct` | Rank 4: break the Rank Construct in the Spellcourt (storm and fire) and take its sigil. |
| `q_mastery_trial_5` | `construct` | Rank 5: break the Rank Construct in the Spellcourt (arcane, frost, then storm) and take its sigil. |
| `q_mastery_trial_6` | `construct` | Rank 6: break the Rank Construct in the Spellcourt (weave two elements) and take its sigil. |
| `q_mastery_trial_7` | `construct` | Rank 7: break the Rank Construct in the Spellcourt (all four elements) and take its sigil. |
| `q_mastery_trial_8` | `construct` | Rank 8: break the Rank Construct in the Spellcourt, which copies your last spell, and take its sigil. |
| `q_mastery_trial_9` | `construct` | Rank 9: break the colour-changing Rank Construct in the Spellcourt and take its sigil. |
| `q_mastery_trial_10` | `construct` | Rank 10: break the Rank Construct in the Spellcourt with everything you know, and take its sigil. |

Reward for each: bonus Mastery XP.

---

## Barks

One line each, about twelve words.

| Resident | Where | Bark |
|---|---|---|
| Fizz (`fizz`) | the Spellcourt | "Fire keeps hitting after you stop casting. Let it simmer, then step back!" |
| Mira (`mira`) | the Spellcourt | "Chill stacks until it freezes solid. Follow it with something heavy." |
| Spud (`spud`) | the Spellcourt | "Chain Zap jumps between targets! Stand where they bunch up. Not near me." |
| Morel (`talking_mushrooms`) | the Waking Glade | "Do not step in the ring. It is rude, and the soil remembers." |
| Button (`talking_mushrooms`) | the Waking Glade | "You are very tall! Why are you so tall? Nobody asked!" |
| Parasol (`talking_mushrooms`) | the Waking Glade | "Puffcaps puff sleep spores. Burn them first. We are not related." |
| Stump (`talking_mushrooms`) | the Waking Glade | "The Wizard talks to us each morning. We think he is lonely." |

---

## New ids

Spec ids used as given: `npc_grand_wizard`, `npc_fennel`, `npc_echo_of_pip`, `itm_seers_eye`, `itm_ley_compass`, `itm_starlit_map`, `itm_waystone`, `itm_sigil_<lesson>` (`light`, `embers`, `frost`, `storms`, `weaving`), `itm_rank_sigil_<n>`, `itm_heart_<element>`, `itm_last_verse`, `itm_library_page`, `itm_staff_<name>`, `itm_starweave_robe`, `MERCHANTS.grand_wizard`.

Made up here:

| Id | What |
|---|---|
| `grand_wizard`, `fennel`, `echo_of_pip`, `fizz`, `mira`, `spud`, `talking_mushrooms` | dialogue graph ids |
| `q_waking_in_pacha`, `q_ropes_of_magic`, `q_wizards_gifts` | quests 1 to 3 |
| `q_trial_embers`, `q_trial_frost`, `q_trial_storms`, `q_trial_bells` | quests 4 to 7 |
| `q_the_unsung`, `q_last_verse` | quests 8 and 9 |
| `q_lost_pages`, `q_pips_echo`, `q_lucid_hunts`, `q_ley_lines`, `q_dream_secrets` | side quests |
| `q_mastery_trial_3` to `q_mastery_trial_10` | the eight Mastery Trials |
| `sigil_light`, `sigil_embers`, `sigil_frost`, `sigil_storms`, `sigil_weaving` | `spawnUnique` ids for the lesson Constructs |
| `hunt_nightcap`, `hunt_ink_tyrant`, `hunt_spark` | `spawnUnique` ids for the three hunts |
| `rank_construct_3` to `rank_construct_10` | `spawnUnique` ids for the Rank Constructs |
| `itm_nightcap_spore`, `itm_tyrants_quill`, `itm_calfs_spark` | the three hunt trophies (the spec says `itm_hunt_trophy` ×3) |
| `itm_staff_glowcap` and the other staff ids | per the `itm_staff_<name>` pattern |
| `verse.bells`, `verse.storms`, `verse.embers`, `verse.frost` | flags read here, set once each by the regional drafts when the giver delivers the verse (`mayor_gilda.verse_read`, `granny_fern.verse_sung`, `keeper_juniper.q5_done3`, `climber_juno.q5_done3`) |
| `mastery.<n>` | flags from the implementation plan (n = 2 to 10) |
| `wiz.heard.embers`, `.frost`, `.storms`, `.bells`, `.unsung`, `.ley` | flags: the Wizard's one-time reactions |
| `story.wizard_is_first_sproto` | flag: the reveal has been told |
| `pip` | the Bellmere graph id for Pip the Bell-ringer (defined in bellmere.md; this file only adds nodes) |
| `pe_pip`, `pe_pip_busy` | nodes added to Pip's graph |
| Morel, Button, Parasol, Stump | the names of the four Talking Mushrooms (the spec gives none) |
| `lv_sing`, `lv_page`, `ds_*`, `lp_*`, `pe_*`, `g_*`, `h1_done`, `h2_done`, `h3_done`, `unsung_done`, `ropes_done`, `w1_welcome` | `talk` target nodes |

---

## Open points

1. **The reveal is `unsung_done`** (the last Wizard conversation of the main chain). The owner decision says "the final reveal of P5's last quest", which could mean `q_last_verse` instead. I put it in `q_the_unsung`, because he is only present there; `q_last_verse` then has Granny hint that she half-knows ("I think I know whose margins those were"), and nothing in the Elder's lines gives it away. Until `unsung_done` the Wizard never says it: his only nudges are `w1_welcome` ("the last Sproto took a whole harvest", from the spec) and the mushrooms' "he is merely old".
2. **Timeline in the reveal.** The spec says the first Sproto came home and made the song, and that "the last time the whole song was sung, something followed it back". I wrote it as: he made the song, it was sung whole, the Unsung followed it, and he went back to Pacha to keep the door. The owner should confirm that he came back and stayed.
3. **Dialogue calls the fights.** The spec lists `spawnUnique` as a step. I have the Wizard call the five lesson Constructs, the three hunts and the eight Rank Constructs from his menu, and the trial bosses spawn from the world (the flowers open the ring). This needs `spawnUnique` not to duplicate a creature that is still alive. If the world should do all the spawning, remove the `spawnUnique` effects from the choices; nothing else changes.
4. **The Library and the Heights are locked** until their verse opens them, so the hunt choices for the Ink Tyrant and the calf need `verse.bells` and `verse.storms`. Hunt and Rank rewards are placeholder numbers (Sprouts and XP); the orchestrator tunes them. **Mastery XP has no effect type**, so `h1_done` to `h3_done` give plain `xp` for now.
5. **The Starlit Map conflict.** §6.6 says it comes after four Ley Stones, but §6.10 gives it as the reward for "The Wizard's Gifts", after the first. I followed §6.10 in `g_done`, and the text works either way.
6. **Pip's graph id** (resolved). Bellmere's graph is `pip`, the same as the block here; `pe_pip` and `pe_pip_busy` are added to it.
7. **Lost Pages has a turn-in the spec does not mention** (step 1, `lp_done`), so Fennel can hand over the Crook in person.
8. **A choice menu is up to five choices** (the hub and `trials_menu`). The existing graphs show at most three. If the box cannot show five, split the menus or fold "Back" into the cancel button.
9. **Reward effects the dialogue cannot apply:** Mastery rank 2, the Spellbook opening, a skill point, a charm per two dream secrets, the Starweave robe. They belong in the quest rewards. Dialogue only sets `story.wizard_is_first_sproto` and the `wiz.heard.*` flags, and gives the Seer's Eye in `g_eye`.
10. **Forced start of "Waking in Pacha".** `w1_hello` starts the quest by node `do:`, before the player makes a choice. If a node's `do` cannot start a quest, give it a one-choice "Hello" instead.
11. **The Last Verse.** `lv_v1` to `lv_v4` now sing the four regional verses as the regions deliver them. `lv_last` is the one new verse, written in their shape. The owner may want other words for it. Bard Tamberly's fragments in life.md only hint at the verses, so they need no change.
12. **Boss barks.** The Unsung's fight has the Wizard "singing beside you". I wrote no boss barks (the brief did not ask); `story.ts` already has a `BOSS_BARKS` table if the owner wants one.
13. **The Echo's "boy".** The spec has the echo ask for "the boy who rings the bell", so Pip's gender follows it.
