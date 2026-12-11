# Dialogue draft: Act One, The Dreamer's Path

Covers expansion plan §2 (the story), §4 (Act One: characters, creatures, quests A1–A5) and the ids in §10.2.
Status: draft for the owner's review. Nothing here is built.

How to read this file:

- Graph ids are the character ids without the `npc_` prefix, as today (`granny_nod`, not `npc_granny_nod`).
- Step numbers in conditions are **zero-based**, as in `src/content/quests.ts`. Step 0 of a quest is its first row in the quest table.
- A node named `aN_...` belongs to quest AN. A step that says "talk X" is finished by reaching the node the table names.
- **Elder Pepe, Collector Pepe and Tansy already have graphs.** Their blocks below are *additions*: put the `entry` rules at the front of the existing graph (first passing rule wins, as `registerC5Dialogue` does) and add the `nodes`. No existing line changes.
- The Voice in the Dream is the Grand Wizard, but he never says so. He may hint (one line in `a4_who`), and that is all.

---

## 1. Granny Nod, the dream-reader (`granny_nod`)

A sleepy, kind old woman. She mumbles about tea and soup and gets to the point in the end.

```ts
export const GRANNY_NOD: DialogueGraph = {
  id: 'granny_nod',
  entry: [
    { if: [{ questDone: 'q_deep_door' }], node: 'after_deep' },
    { if: [{ quest: 'q_deep_door', status: 'active' }], node: 'after_a4' },
    { if: [{ questDone: 'q_beyond_the_plane' }], node: 'after_a4' },
    { if: [{ quest: 'q_beyond_the_plane', status: 'active', step: 3 }], node: 'a4_done' },
    { if: [{ quest: 'q_beyond_the_plane', status: 'active' }], node: 'a4_busy' },
    { if: [{ quest: 'q_beyond_the_plane', status: 'available' }], node: 'a4_hint' },
    { if: [{ quest: 'q_holding_on', status: 'active', step: 3 }], node: 'a3_voice_hint' },
    { if: [{ quest: 'q_holding_on', status: 'active' }], node: 'a3_busy' },
    { if: [{ quest: 'q_holding_on', status: 'available' }], node: 'a3_offer' },
    { if: [{ quest: 'q_first_dream', status: 'active', step: 4 }], node: 'a2_done' },
    { if: [{ quest: 'q_first_dream', status: 'active', step: 0 }], node: 'a2_busy_start' },
    { if: [{ quest: 'q_first_dream', status: 'active' }], node: 'a2_busy' },
    { if: [{ quest: 'q_first_dream', status: 'available' }], node: 'a2_offer' },
    { if: [{ quest: 'q_restless_nights', status: 'active', step: 3 }], node: 'a1_done' },
    { if: [{ quest: 'q_restless_nights', status: 'active', step: 2 }], node: 'a1_busy' },
    { if: [{ quest: 'q_restless_nights', status: 'active', step: 1 }], node: 'a1_parts' },
    { if: [{ quest: 'q_restless_nights', status: 'active', step: 0 }], node: 'a1_early' },
    { node: 'early' },
  ],
  nodes: {
    early: { speaker: 'Granny Nod', text: "Mm? Oh, hello, dear. I was dreaming of soup. Come back when you have been sleeping badly. Or when Elder Pepe sends you." },

    // A1 "Restless Nights"
    a1_early: { speaker: 'Granny Nod', text: 'Elder Pepe has not finished fretting at you yet, has he? Go on. I will be here, nodding off.' },
    a1_parts: {
      speaker: 'Granny Nod',
      text: 'So you talk in your sleep! Everyone does, dear. Mine are just louder. We shall make you a Dreamcatcher.',
      next: 'a1_parts2',
    },
    a1_parts2: {
      speaker: 'Granny Nod',
      text: 'A willow hoop, a feather that has seen the sky, and a little moon thread. The Millrun bank, the beacon, and Tansy the Weaver.',
    },
    a1_busy: { speaker: 'Granny Nod', text: "The hoop is in an old basket on the Millrun bank. The feather is in a nest on the beacon. The thread is Tansy's. Mind the birds." },
    a1_done: {
      speaker: 'Granny Nod',
      text: 'Hoop, feather, thread. Oh, lovely. Hold still while I tie it on you. There. Now you may sleep at a shrine and be awake in there.',
      next: 'a1_done2',
    },
    a1_done2: {
      speaker: 'Granny Nod',
      text: 'Dreams are shy at first, so do not mind it if it feels odd. Come to me once you have slept at the Shrine of First Light.',
      next: 'a2_offer',
    },

    // A2 "The First Dream"
    a2_offer: {
      speaker: 'Granny Nod',
      text: 'The trick is to ask yourself, in a dream, whether you are dreaming. Nobody ever does. Sleep at the Shrine of First Light and try.',
      choices: [
        { text: 'I will try.', do: [{ startQuest: 'q_first_dream' }] },
        { text: 'Not tonight.' },
      ],
    },
    a2_busy_start: { speaker: 'Granny Nod', text: 'The Shrine of First Light, dear. Touch it and choose Sleep. The Dreamcatcher does the rest. Do try not to snore.' },
    a2_busy: {
      speaker: 'Granny Nod',
      text: 'Read things twice. Signposts, clocks, your own hands. In a dream they never say the same thing twice. Then find the three signs.',
    },
    a2_done: {
      speaker: 'Granny Nod',
      text: 'There you are! Three signs found and a page from under the moon. You were lucid, dear. The hardest part of dreaming is knowing you do it.',
      next: 'a2_done2',
    },
    a2_done2: { speaker: 'Granny Nod', text: 'Keep the page, it is yours. The next dream will push back, mind. Dreams do, when you hold them still.', next: 'a3_offer' },

    // A3 "Holding On"
    a3_offer: {
      speaker: 'Granny Nod',
      text: 'A held dream is a crowded dream. Fadelings gather round anyone who stays lucid. Try the Watchtower Shrine, and stay steady.',
      choices: [
        { text: 'How do I stay steady?', next: 'a3_how' },
        { text: 'I will hold on.', do: [{ startQuest: 'q_holding_on' }] },
        { text: 'Another night.' },
      ],
    },
    a3_how: {
      speaker: 'Granny Nod',
      text: "Glowing motes, dear. Dream anchors. Touch one and you remember who you are. A Fadeling's touch does the opposite, so do not dawdle.",
      choices: [
        { text: 'I will hold on.', do: [{ startQuest: 'q_holding_on' }] },
        { text: 'Another night.' },
      ],
    },
    a3_busy: { speaker: 'Granny Nod', text: 'Three anchors on the hill, and the big grey one that keeps pulling them away. Touch them first. Fight it after.' },
    a3_voice_hint: {
      speaker: 'Granny Nod',
      text: 'There is a tall shape at the beacon, in the dream. I have seen it in the margins of old journals, and I never knew what to ask it.',
    },

    // A4 "Beyond the Plane" (the Voice gives it; Granny hints, and gets the turn-in)
    a4_hint: { speaker: 'Granny Nod', text: 'The tall one in your dream has more to show you. Sleep at the Watchtower Shrine again, and see where the stairs go.' },
    a4_busy: { speaker: 'Granny Nod', text: 'Stairs of moonlight? Do not look down, dear. If you fall in a dream, all that happens is that you wake up. Still, it is rude.' },
    a4_done: {
      speaker: 'Granny Nod',
      text: 'A rift in the sky, with floating islands and a tower of light? And a seed with a star in it? Oh, dear. Oh, my.',
      next: 'a4_done2',
    },
    a4_done2: { speaker: 'Granny Nod', text: 'That is no dream, Sproto. That is somewhere.', next: 'a4_done3' },
    a4_done3: {
      speaker: 'Granny Nod',
      text: 'The old journals draw it, too. The first Sproto kept one. It ends in the middle of a sentence, on the word "door".',
    },

    // After A4 and after A5
    after_a4: { speaker: 'Granny Nod', text: 'Go and see Collector Pepe. A man who hoards maps will know where a door is. I have only ever dreamed of them.' },
    after_deep: {
      speaker: 'Granny Nod',
      text: "You have been across, haven't you? Your eyes have a different sleep in them. Tell me when you are ready to write it all down.",
    },
  },
};
```

---

## 2. The Voice in the Dream (`voice_in_dream`)

The Grand Wizard, seen only in dreams: a tall silhouette with a starlit edge, his face never clear. He speaks in riddles, gently. **He never says who he is.**

```ts
export const VOICE_IN_DREAM: DialogueGraph = {
  id: 'voice_in_dream',
  entry: [
    { if: [{ quest: 'q_beyond_the_plane', status: 'active' }], node: 'a4_busy' },
    { if: [{ questDone: 'q_beyond_the_plane' }], node: 'after' },
    { if: [{ quest: 'q_holding_on', status: 'active', step: 3 }], node: 'a3_voice' },
    { if: [{ quest: 'q_holding_on', status: 'active' }], node: 'a3_early' },
    { if: [{ quest: 'q_beyond_the_plane', status: 'available' }], node: 'a4_offer' },
    { node: 'idle' },
  ],
  nodes: {
    idle: { speaker: 'The Voice in the Dream', text: 'The moon sits close tonight. Do not mind it. It only wants to be looked at.' },

    // A3 "Holding On": the last step
    a3_early: { speaker: 'The Voice in the Dream', text: 'A moment, sleeper. A held dream is a held breath. Anchors first, and then we may talk.' },
    a3_voice: {
      speaker: 'The Voice in the Dream',
      text: 'Well held, little sleeper. The moon stays where you tell it, when you remember you are the one telling.',
      do: [{ setFlag: 'dream.lucid_plus30' }],
      next: 'a3_voice2',
    },
    a3_voice2: {
      speaker: 'The Voice in the Dream',
      text: 'There is more than this world, little sleeper. You only have to look up.',
      next: 'a4_offer',
    },

    // A4 "Beyond the Plane" (given here, right after A3)
    a4_offer: {
      speaker: 'The Voice in the Dream',
      text: 'Stairs rise where no stair stood. Climb them, and tell me what hangs in the sky.',
      next: 'a4_offer_ask',
    },
    a4_offer_ask: {
      speaker: 'The Voice in the Dream',
      text: 'The way is a dream, but what waits at its end is not. Will you climb?',
      choices: [
        { text: 'I will climb.', do: [{ startQuest: 'q_beyond_the_plane' }] },
        { text: 'Who are you?', next: 'a4_who' },
        { text: 'Not yet.' },
      ],
    },
    a4_who: {
      speaker: 'The Voice in the Dream',
      text: 'A neighbour of your dreams. I looked up once, long ago. The sky has been rather smug about it ever since.',
      next: 'a4_offer_ask',
    },
    a4_busy: {
      speaker: 'The Voice in the Dream',
      text: 'The stairs end at a tear in the sky. At its edge sits a seed, and around the seed sit sleepers. Take one, and leave the others.',
    },
    after: {
      speaker: 'The Voice in the Dream',
      text: 'Wake, little sleeper. The door you want is under the roots, not in the sky. Ask the one who keeps the maps.',
    },
  },
};
```

---

## 3. Elder Pepe (additions, `elder_pepe`)

New lines only. Merge: the `entry` rules go to the front of the existing graph; the `nodes` are added.

> Build note: his A5 line is `deep_after`, not `a5_after`: the Elder already has an `a5_after` node (The Elder's Garden), and a new line must never replace an old one. The line itself is unchanged. Where the rules go is in "Build notes" at the end.

```ts
export const ELDER_PEPE_DREAMERS_PATH: DialogueGraph = {
  id: 'elder_pepe',
  entry: [
    { if: [{ quest: 'q_restless_nights', status: 'active', step: 0 }], node: 'a1_brief' },
    { if: [{ quest: 'q_restless_nights', status: 'active' }], node: 'a1_busy' },
    { if: [{ quest: 'q_restless_nights', status: 'available' }, { level: 5 }], node: 'a1_offer' },
    { if: [{ questDone: 'q_restless_nights' }, { not: { flag: 'dialogue.a1.after' } }], node: 'a1_after' },
    { if: [{ questDone: 'q_deep_door' }, { not: { flag: 'dialogue.a5.after' } }], node: 'deep_after' },
  ],
  nodes: {
    a1_offer: {
      speaker: 'Elder Pepe',
      text: 'You sleep like the first Sproto, and you talk in your sleep too. Last night it was, "the moon is far too close."',
      choices: [
        { text: 'What should I do?', do: [{ startQuest: 'q_restless_nights' }], next: 'a1_brief' },
        { text: 'I was not asleep.', do: [{ startQuest: 'q_restless_nights' }], next: 'a1_joke' },
        { text: 'Not now.' },
      ],
    },
    a1_joke: { speaker: 'Elder Pepe', text: 'You were snoring on my porch, dear Sproto. The cat left. Go and ask Granny Nod.', next: 'a1_brief' },
    a1_brief: {
      speaker: 'Elder Pepe',
      text: 'Granny Nod reads dreams. Anyone can point you to her house; it is the one that is always dozing. Do not let her pour you tea.',
    },
    a1_busy: { speaker: 'Elder Pepe', text: 'Granny Nod will know what to do with a sleeper like you. Ask her about the hoop and the feather, and keep away from the tea.' },
    a1_after: {
      speaker: 'Elder Pepe',
      text: 'That hoop suits you. Do not lose it. I lost a nightcap once, and the whole barn dreamed of ducks for a week.',
      do: [{ setFlag: 'dialogue.a1.after' }],
    },
    deep_after: {
      speaker: 'Elder Pepe',
      text: 'You have the look of someone who has been somewhere. Not this hill, I take it. Well. Mind the door when you come back through.',
      do: [{ setFlag: 'dialogue.a5.after' }],
    },
  },
};
```

---

## 4. Collector Pepe (additions, `collector_pepe`)

New lines only. Same merge rule as above.

```ts
export const COLLECTOR_PEPE_DREAMERS_PATH: DialogueGraph = {
  id: 'collector_pepe',
  entry: [
    { if: [{ quest: 'q_deep_door', status: 'active', step: 0 }], node: 'a5_brief' },
    { if: [{ quest: 'q_deep_door', status: 'active' }], node: 'a5_busy' },
    { if: [{ quest: 'q_deep_door', status: 'available' }], node: 'a5_offer' },
    { if: [{ questDone: 'q_deep_door' }], node: 'a5_after' },
  ],
  nodes: {
    a5_offer: {
      speaker: 'Collector Pepe',
      text: 'There is always one more mark on an old map. This one was in the margin: a pit, an echo, and the single word "sleep".',
      choices: [
        { text: 'The Echo Pit? Show me where.', do: [{ startQuest: 'q_deep_door' }], next: 'a5_brief' },
        { text: 'Another time.' },
      ],
    },
    a5_brief: {
      speaker: 'Collector Pepe',
      text: 'Down in the Rootdeep, where the echo comes back wrong. Go with your eyes open and your Dreamcatcher on. Mind the grubs.',
    },
    a5_busy: { speaker: 'Collector Pepe', text: 'The Echo Pit, deep in the Rootdeep. The grubs there walk in their sleep. There is a cache in their nest, and I want to hear what is in it.' },
    a5_after: {
      speaker: 'Collector Pepe',
      text: 'A door, in my own cave, and I never found it. I am not angry. I am a little angry. Take your time out there.',
    },
  },
};
```

---

## 5. Tansy the Weaver (additions, `weaver_tansy`)

New lines only. Same merge rule. The Moon Thread is Tansy's to give (A1, step 2).

```ts
export const WEAVER_TANSY_DREAMERS_PATH: DialogueGraph = {
  id: 'weaver_tansy',
  entry: [
    { if: [{ quest: 'q_restless_nights', status: 'active', step: 2 }, { not: { flag: 'dream.thread_given' } }], node: 'a1_thread' },
    { if: [{ quest: 'q_restless_nights', status: 'active', step: 2 }], node: 'a1_thread_after' },
  ],
  nodes: {
    a1_thread: {
      speaker: 'Tansy the Weaver',
      text: 'Moon thread, for a Dreamcatcher? I keep a spool for just that. It only shows at night, and it tangles in your dreams. Take it.',
      do: [{ give: 'itm_moon_thread' }, { setFlag: 'dream.thread_given' }],
    },
    a1_thread_after: { speaker: 'Tansy the Weaver', text: 'That is the last of the moon thread until the next full moon. Use it kindly, and do not knit it into a scarf.' },
  },
};
```

---

## 6. The village signpost in a dream (`prop_signpost_dream`)

Added at build time: A2's reality check needs words to read twice. The signpost is a dream-only copy (`prop_signpost_dream`, §10.2) whose `dreamNode` is `read`. Reading it again reaches `read_again`, which is A2 step 1.

```ts
export const PROP_SIGNPOST_DREAM: DialogueGraph = {
  id: 'prop_signpost_dream',
  entry: [{ node: 'read' }],
  nodes: {
    read: {
      speaker: 'Village Signpost',
      text: 'SPROUTVALE. The green, this way. The well, that way. The Orchard, the long way round.',
      choices: [
        { text: 'Read it again.', next: 'read_again' },
        { text: 'Leave it.' },
      ],
    },
    read_again: { speaker: 'Village Signpost', text: 'ELAVTUORPS. The way, this green. The letters will not keep still. Signposts do not do that. You are dreaming.' },
  },
};
```

---

## Quests

New quests never ask for a number of kills. A fight is always for an item (the Great Fadeling's Lucid Shard) or a guarded prize (the Star-Seed among the Fadelings, the Dreamer's Cache among the grubs).

### A1 "Restless Nights" (`q_restless_nights`), giver Elder Pepe, needs Wake Up, Sproto and level 5

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `brief` | Talk to Elder Pepe about your restless nights. (`talk`, node `a1_brief`) |
| 1 | `granny` | Visit Granny Nod, the dream-reader. (`talk`, node `a1_parts`) |
| 2 | `parts` | Gather the willow hoop, the sky feather and the moon thread. (`interact` basket, `interact` nest, `talk` Tansy, node `a1_thread`) |
| 3 | `return` | Bring the three parts to Granny Nod. (`talk`, node `a1_done`) |

Reward: the Dreamcatcher.

### A2 "The First Dream" (`q_first_dream`), giver Granny Nod

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `sleep` | Sleep at the Shrine of First Light. |
| 1 | `signpost` | In the dream, read the village signpost twice. |
| 2 | `signs` | Find the three dream signs: the upside-down tree, the river flowing uphill and the moon on Watchtower Hill. |
| 3 | `page` | Pick up the Dream Journal page that lies under the moon. |
| 4 | `wake` | Wake, and tell Granny Nod what you saw. (`talk`, node `a2_done`) |

Reward: XP.

### A3 "Holding On" (`q_holding_on`), giver Granny Nod

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `sleep` | Sleep at the Watchtower Shrine. Fadelings will drift in. |
| 1 | `anchors` | Touch the three dream anchors on the hill to keep your lucidity up. |
| 2 | `shard` | Bring down the Great Fadeling and take the Lucid Shard it drops. |
| 3 | `voice` | Speak with the Voice in the Dream, at the beacon. (`talk`, node `a3_voice`) |

Reward: the Dreamcatcher holds 30 more lucidity (flag `dream.lucid_plus30`, also set by node `a3_voice`).

### A4 "Beyond the Plane" (`q_beyond_the_plane`), giver the Voice in the Dream, needs A3

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `sleep` | Sleep at the Watchtower Shrine. Stairs of moonlight now climb from the hilltop. |
| 1 | `stairs` | Climb the dream stairs to the Sky Tear. |
| 2 | `seed` | Take the Star-Seed that sits at the rift's edge, among the Fadelings. |
| 3 | `return` | Wake, and tell Granny Nod about the other world. (`talk`, node `a4_done`) |

Reward: XP and Sprouts.

### A5 "The Deep Door" (`q_deep_door`), giver Collector Pepe, needs A4

| Step | Id | Quest-log text |
|---|---|---|
| 0 | `brief` | Hear what Collector Pepe found on the old map. (`talk`, node `a5_brief`) |
| 1 | `pit` | Go down to the Echo Pit in the Rootdeep. The grubs there walk in their sleep. |
| 2 | `cache` | Reach the Dreamer's Cache in the middle of the grubs' nest and take the Dream Incense. |
| 3 | `sleep` | Burn the incense and sleep at the Echo Pit shrine. |
| 4 | `gate` | In the dream, the Echo Pit's wall is a door of roots and moonlight. Open the Dreamgate. |
| 5 | `glade` | Step through to the Waking Glade. |

Reward: the Dreamgate stays open in the waking world, both ways; the Glade shrine is a respawn point.

---

## Barks

None: the spec gives Act One no residents with barks.

---

## New ids

Spec ids used as given: `npc_granny_nod`, `npc_voice_in_dream`, `mon_fadeling`, `mon_great_fadeling`, `mon_sleepwalker_grub`, `itm_dreamcatcher`, `itm_willow_hoop`, `itm_sky_feather`, `itm_moon_thread`, `itm_dream_journal_page`, `itm_lucid_shard`, `itm_star_seed`, `itm_dream_incense`, `prop_dreamers_cache`, `bld_dreamgate`.

Made up here (snake_case):

| Id | What |
|---|---|
| `granny_nod`, `voice_in_dream` | dialogue graph ids (the existing convention: the npc id without `npc_`) |
| `q_restless_nights` | quest A1 |
| `q_first_dream` | quest A2 |
| `q_holding_on` | quest A3 |
| `q_beyond_the_plane` | quest A4 |
| `q_deep_door` | quest A5 |
| `dream.thread_given` | flag: Tansy has handed over the Moon Thread |
| `dream.lucid_plus30` | flag: the Dreamcatcher's +30 lucidity (A3's reward) |
| `dialogue.a1.after`, `dialogue.a5.after` | flags: Elder Pepe's one-time lines |

Node ids used as `talk` targets: `a1_brief`, `a1_parts`, `a1_thread`, `a1_done`, `a2_done`, `a3_voice`, `a4_done`, `a5_brief`.

---

## Open points

1. **The Elder's offer goes first.** As with `q_elders_garden`, the new entry rules sit in front of the Elder's others, so a player at level 5+ who says "Not now" to A1 will see the A1 offer every time, hiding his older lines (`after_tower`, `pest_busy`). If that is too pushy, put the A1 rules just before `after_tower` and not at the very front, or add a "declined" flag.
2. **Level 5.** The spec says "level 5". I wrote it as a `{ level: 5 }` condition on the offer as well as the quest's own prerequisite, in case `available` does not check level.
3. **A4's giver is the Voice, but A3's last step is also the Voice.** I chained the two: the `a3_voice` line flows straight into the A4 offer, so the player is offered A4 in the same breath. If they say "Not yet", the Voice repeats the offer next time (`a4_offer`).
4. **Granny cannot be talked to in a dream** (the villagers are gone while dreaming), so every Granny turn-in is in the waking world, and A2's step 4 and A4's step 3 both say "wake".
5. **The lucidity bonus.** There is no effect type for "+30 lucidity", so I set the flag `dream.lucid_plus30` from the Voice's node. The sim should read that flag, or the quest reward should set it instead (then drop it from the node).
6. **Reward items given by dialogue.** Tansy's node gives `itm_moon_thread` (the other two parts come from `interact` objects). The Dreamcatcher is a quest reward, so Granny's `a1_done` node does not give it; if the reward is not in the quest, add `{ give: 'itm_dreamcatcher' }` to `a1_done`.
7. **The Voice's hint.** `a4_who` ("I looked up once, long ago") is the one deliberate hint that he has been there before. The owner may want it cut for subtlety. Granny's `a4_done3` (the first Sproto's journal ends on "door") hints at the story and not at the Wizard.
8. **Granny's house** and the quest locations are not named in the spec. I kept the directions vague ("the one that is always dozing").
9. **Collector Pepe's A5 offer comes after A4**, but the spec does not say whether `q_deep_door` should still be offered if the player skipped the Rootdeep quests. I assumed his usual Rootdeep graph is already in play.

---

## Build notes (C1.2, for the owner's review)

What the build added or settled that this draft left open. No line above was changed except the Elder's node id.

1. **Where the new rules go** (open point 1). They are spliced in where they never hide another quest's turn-in:
   - Elder Pepe: just before Skyfire's busy line (`a12_busy`), so his Skyfire and Elder's Garden offers and turn-ins still come first, and a Skyfire under way never holds Act One back. Each rule also steps aside while Scrapjaw's turn-in (`scrapjaw_return`) is due.
   - Collector Pepe: at the front, stepping aside while the Lost Relics or the Rootdeep turn-in is due. His `a5_after` line also steps aside while one of his own quests is on offer.
   - Tansy: at the front, stepping aside while her own turn-in (`a7_done`) is due.
2. **Level 5** (open point 2): both, as written, and Pest Control done too. The quest needs `q_wake_up` and `q_pest_control` done and level 5. A player can reach level 5 before taking Pest Control, and the Elder's Act One rules sit above his base-game ones, so without that they would hide Pest Control's offer and busy line.
3. **The lucidity bonus** (open point 5): the sim reads `dream.lucid_plus30` (`content/dream.ts`, `maxLucidity`): a dream starts at 130 and holds 130. The Voice's node sets it, as drafted, and so does A3's reward.
4. **The Dreamcatcher** (open point 6) is A1's quest reward. Its item id is the dream layer's `dreamcatcher`; `itm_dreamcatcher` is its icon.
5. **New text**, besides §6 above:
   - A1's quest-log clue: "A hoop, a feather and a thread, and you sleep with your eyes open."
   - The basket's refusal: "An old basket of willow, left on the bank. Somebody may want it one day."
   - The nest's refusal: "A nest of twigs and old feathers. The birds would rather you left it."
   - The Dreamgate's refusal: "Roots and moonlight, woven tight. It is not ready to open."
   - The Echo Pit shrine's refusal without the incense: "Nothing dreams here. Not without something to burn."
   - Item blurbs for the seven new items (`src/content/packs/dreamersPath.ts`).
6. **A5's last steps.** In the dream you open the Dreamgate, which opens the waking one (`act1.done`). A portal can't be used in a dream, so you wake (at the Echo Pit shrine) and step through to the Waking Glade.
7. **The three dream signs** are things to look at in the dream (`interact`), not places to reach, so they count only while dreaming. The Sky Tear is a place: the top of the dream stairs.

