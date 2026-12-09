# Dialogue draft: Bellmere, "The Silent Bell"

Covers: spec §2 (the Unfinished Song; this pack holds the **Verse of Bells**), §5 intro, §5.1 (Bellmere), §10.3 (ids). Owner decisions: draft names kept; residents' lines are a separate batch (C6.1), so only the five questline characters are here. Every line is 150 characters or fewer. No quest asks for a kill count: each fight is for an item (Bell Clapper, Silver Wing, Mortar's Keystone, Pip's Purse) or a guarded chest or object.

How the graphs work: each graph's `entry` list goes from the most advanced quest state down to the first meeting, as `farmer_broccoli` does. A talk step names a node (for example `saw_birds`); that node is the "step done" line, and it chains into the next offer so the player is never sent back for a second chat. Boss spawns (`spawnUnique`) and item rewards belong to the quest data (step `onStart` and `rewards`), not to these graphs. The listed rewards are in the quest tables.

## Characters

### Mayor Gilda Pepe (`mayor_gilda`)

```ts
mayor_gilda: {
  id: 'mayor_gilda',
  entry: [
    { if: [{ quest: 'q_bellmere_ring_true', status: 'complete' }, { not: { flag: 'verse.bells' } }], node: 'verse_read' },
    { if: [{ quest: 'q_bellmere_ring_true', status: 'complete' }], node: 'after' },
    { if: [{ quest: 'q_bellmere_ring_true', status: 'active' }], node: 'ring_busy' },
    { if: [{ quest: 'q_bellmere_ring_true', status: 'available' }], node: 'ring_offer' },
    { if: [{ quest: 'q_bellmere_silent_bell', status: 'complete' }], node: 'waiting' },
    { if: [{ quest: 'q_bellmere_silent_bell', status: 'active' }], node: 'bell_busy' },
    { node: 'offer' },
  ],
  nodes: {
    offer: {
      speaker: 'Mayor Gilda Pepe',
      text: 'Sproto! Bless you. The great bell has gone quiet, and nobody in Bellmere knows what time it is. I was late to my own lunch.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Mayor Gilda Pepe',
      text: 'Would you climb the clock tower and look at the bell frame? Something is wrong up there, and I get dizzy past the second stair.',
      choices: [
        { text: "I'll take a look.", do: [{ startQuest: 'q_bellmere_silent_bell' }] },
        { text: 'Not just now.' },
      ],
    },
    bell_busy: { speaker: 'Mayor Gilda Pepe', text: 'The tower is up the main street. Mind the birds. I would say pigeons, but pigeons do not carry pockets.' },
    waiting: { speaker: 'Mayor Gilda Pepe', text: 'Pip, Harbourmistress Wren and Old Tolly are all on it. Bellmere has lost its hours, but not its good sense. Mostly.' },
    ring_offer: {
      speaker: 'Mayor Gilda Pepe',
      text: "Tolly's new bell is hung. It shines like a boiled sweet, and it still has no voice. Only a true ring will wake it.",
      next: 'ring_offer2',
    },
    ring_offer2: {
      speaker: 'Mayor Gilda Pepe',
      text: 'The moths that hushed it nest in the tower dark. Their queen wears something silver. Ring the bell, Sproto, and ring it true.',
      choices: [
        { text: "I'll ring it.", do: [{ startQuest: 'q_bellmere_ring_true' }] },
        { text: 'Give me a moment.' },
      ],
    },
    ring_busy: { speaker: 'Mayor Gilda Pepe', text: 'Strike the bell, then listen. If the moths come, they come quietly. That is worse than loudly, I think.' },
    verse_read: {
      speaker: 'Mayor Gilda Pepe',
      text: 'Did you hear it? The whole town stopped. Even the jays. And look, there is writing in the old bronze, under the soot.',
      do: [{ setFlag: 'verse.bells' }],
      next: 'verse_read2',
    },
    verse_read2: {
      speaker: 'Mayor Gilda Pepe',
      text: "Ring once for the sleeper's sake, ring twice for the road to take, ring thrice where the quiet sleeps, and what it was owed, it keeps.",
      next: 'verse_read3',
    },
    verse_read3: {
      speaker: 'Mayor Gilda Pepe',
      text: 'My grandmother hummed that, and always stopped just there. I thought she forgot. I think she was told to.',
      next: 'verse_read4',
    },
    verse_read4: {
      speaker: 'Mayor Gilda Pepe',
      text: 'Keep the rubbing. Whatever it is a map to, I suspect you are the one who reads maps. Bellmere thanks you. So do I.',
    },
    after: { speaker: 'Mayor Gilda Pepe', text: 'The bell rings the hours again, and I was on time for lunch. I have never been so happy to be early.' },
  },
},
```

### Pip the Bell-ringer (`pip`)

```ts
pip: {
  id: 'pip',
  entry: [
    { if: [{ quest: 'q_bellmere_pips_purse', status: 'active' }], node: 'purse_busy' },
    { if: [{ quest: 'q_bellmere_sticky_feathers', status: 'active', step: 2 }], node: 'clapper_back' },
    { if: [{ quest: 'q_bellmere_sticky_feathers', status: 'active' }], node: 'feathers_busy' },
    { if: [{ quest: 'q_bellmere_sticky_feathers', status: 'available' }], node: 'feathers_offer' },
    { if: [{ quest: 'q_bellmere_silent_bell', status: 'active', step: 2 }], node: 'saw_birds' },
    { if: [{ quest: 'q_bellmere_silent_bell', status: 'active' }], node: 'look_first' },
    { if: [{ quest: 'q_bellmere_pips_purse', status: 'available' }, { questDone: 'q_bellmere_sticky_feathers' }], node: 'purse_offer' },
    { if: [{ quest: 'q_bellmere_ring_true', status: 'complete' }], node: 'after_ring' },
    { if: [{ quest: 'q_bellmere_pips_purse', status: 'complete' }], node: 'after' },
    { node: 'intro' },
  ],
  nodes: {
    intro: { speaker: 'Pip', text: 'You are not the clockmaker. I am the bell-ringer, and the bell will not ring. Gilda is looking for someone to help.' },
    look_first: { speaker: 'Pip', text: 'The bell frame is at the very top. Go and see. It is empty, and I do not like looking at it.' },
    saw_birds: {
      speaker: 'Pip',
      text: 'I saw them! Birds with pockets! They came at dawn, and one took the clapper right off its hook and flew away.',
      next: 'saw_birds2',
    },
    saw_birds2: {
      speaker: 'Pip',
      text: 'Blue ones, with little sacks on their chests. Everyone laughs when I say it. Please do not laugh.',
      next: 'feathers_offer',
    },
    feathers_offer: {
      speaker: 'Pip',
      text: 'The big one wears a crown of coins and sits on the market rooftops. She has the clapper. Will you get it back?',
      choices: [
        { text: "I'll get it back.", do: [{ startQuest: 'q_bellmere_sticky_feathers' }] },
        { text: 'Let me get ready first.' },
      ],
    },
    feathers_busy: { speaker: 'Pip', text: 'The market rooftops. Look up, and mind your pockets. The Matriarch knows the crown suits her.' },
    clapper_back: {
      speaker: 'Pip',
      text: 'The clapper! It is heavy, and scratched, and perfect. Oh. There is a crack in it. She must have dropped it once.',
      next: 'clapper_back2',
    },
    clapper_back2: {
      speaker: 'Pip',
      text: 'Old Tolly can mend it, but he needs bronze. Harbourmistress Wren knows what the tide brings in. Ask her.',
    },
    purse_offer: {
      speaker: 'Pip',
      text: 'Um. One more thing, if you are not too busy? The jays took my purse as well. All my savings. It is in their nest on the roof.',
      choices: [
        { text: "I'll fetch it.", do: [{ startQuest: 'q_bellmere_pips_purse' }] },
        { text: 'Maybe later.' },
      ],
    },
    purse_busy: { speaker: 'Pip', text: 'The nest is on the tower roof. It is huge and rude. My purse is blue, with a bell stitched on it.' },
    after: { speaker: 'Pip', text: 'I am saving for a bigger cap. Do not tell anyone I said so. It keeps falling over my eyes.' },
    after_ring: { speaker: 'Pip', text: 'I get to ring the bell again! It sounds so true that the jays sit still. Do not tell them I said they were nice.' },
  },
},
```

### Harbourmistress Wren (`wren`)

```ts
wren: {
  id: 'wren',
  entry: [
    { if: [{ quest: 'q_bellmere_ring_true', status: 'complete' }], node: 'after_ring' },
    { if: [{ quest: 'q_bellmere_tide', status: 'complete' }], node: 'after' },
    { if: [{ quest: 'q_bellmere_tide', status: 'active' }], node: 'busy' },
    { if: [{ quest: 'q_bellmere_tide', status: 'available' }], node: 'offer' },
    { node: 'early' },
  ],
  nodes: {
    early: { speaker: 'Harbourmistress Wren', text: 'The tide is in, the boats are tied, and the town is lost without its bell. Pip is at the clock tower, if you want a start.' },
    offer: {
      speaker: 'Harbourmistress Wren',
      text: 'Pip says the clapper cracked. Tolly can mend it, but good bronze is hard to come by. The tide, though, brings in all sorts.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Harbourmistress Wren',
      text: 'Three old barge crates sank on the canal steps. Canal Lurkers sleep under them. Bring what is inside to Tolly. Mind the bite.',
      choices: [
        { text: "I'll fish them up.", do: [{ startQuest: 'q_bellmere_tide' }] },
        { text: 'Not yet.' },
      ],
    },
    busy: { speaker: 'Harbourmistress Wren', text: 'Three crates, on the canal steps. The Lurkers think the steps are theirs. Wait for the tail sweep, then open the lid.' },
    after: { speaker: 'Harbourmistress Wren', text: 'Bronze from the canal, and a bell from the bronze. The sea gives it back, if you ask nicely. And bring a stick.' },
    after_ring: { speaker: 'Harbourmistress Wren', text: 'I heard the bell from the far pier. First time in weeks the boats left on time. You have my spyglass, if you want it.' },
  },
},
```

### Old Tolly the Bellfounder (`old_tolly`)

```ts
old_tolly: {
  id: 'old_tolly',
  entry: [
    { if: [{ quest: 'q_bellmere_ring_true', status: 'complete' }], node: 'after_ring' },
    { if: [{ quest: 'q_bellmere_tide', status: 'active', step: 1 }], node: 'bronze_in' },
    { if: [{ quest: 'q_bellmere_recasting', status: 'active' }], node: 'recast_busy' },
    { if: [{ quest: 'q_bellmere_recasting', status: 'available' }], node: 'recast_offer' },
    { if: [{ quest: 'q_bellmere_recasting', status: 'complete' }], node: 'after' },
    { node: 'early' },
  ],
  nodes: {
    early: { speaker: 'Old Tolly', text: 'Cracked bell, cold foundry. Come back with bronze, or with a good reason. A good reason is also bronze.' },
    bronze_in: {
      speaker: 'Old Tolly',
      text: 'Bronze. Proper stuff, barnacles and all. Wren has a good eye. Fine, I will say it. Wren has a very good eye.',
      next: 'bronze_in2',
    },
    bronze_in2: {
      speaker: 'Old Tolly',
      text: 'It melts. But my fire is too cool. It wants a stone that holds heat, the kind the Cobblewalkers carry in their chests.',
      next: 'recast_offer',
    },
    recast_offer: {
      speaker: 'Old Tolly',
      text: 'Get me a Cobble Heart from the rubble on the Old Town terraces. The walkers dislike being robbed. Then light my bellows and fill the mould.',
      choices: [
        { text: "I'll fetch a heart.", do: [{ startQuest: 'q_bellmere_recasting' }] },
        { text: 'Not yet.' },
      ],
    },
    recast_busy: { speaker: 'Old Tolly', text: 'The Heart is in the rubble pile, Old Town terraces. Then the bellows. Then the mould. In that order. I mean it.' },
    after: { speaker: 'Old Tolly', text: 'The new bell hangs. A fine bell. It wants a true voice, and I cannot cast that. Gilda will tell you.' },
    after_ring: { speaker: 'Old Tolly', text: 'I heard her ring. I put down my hammer. Forty years, and I put down my hammer. Take the fork. It is a good one.' },
  },
},
```

### Sergeant Brass (`sergeant_brass`)

```ts
sergeant_brass: {
  id: 'sergeant_brass',
  entry: [
    { if: [{ quest: 'q_bellmere_keeps_watch', status: 'complete' }], node: 'after' },
    { if: [{ quest: 'q_bellmere_keeps_watch', status: 'active', step: 2 }], node: 'watch_done' },
    { if: [{ quest: 'q_bellmere_keeps_watch', status: 'active', step: 1 }], node: 'mortar_busy' },
    { if: [{ quest: 'q_bellmere_keeps_watch', status: 'active' }], node: 'dodge_busy' },
    { node: 'offer' },
  ],
  nodes: {
    offer: {
      speaker: 'Sergeant Brass',
      text: 'The hero of Bellmere, is it? Good. Can you dodge? Not run. Dodge. At the last moment, with your teeth together.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Sergeant Brass',
      text: 'Cobblewalkers slam, and no shield stops it. Dodge five slams cleanly. Then we speak of Old Mortar, who used to be a wall.',
      choices: [
        { text: 'Teach me.', do: [{ startQuest: 'q_bellmere_keeps_watch' }] },
        { text: 'Not today.' },
      ],
    },
    dodge_busy: { speaker: 'Sergeant Brass', text: 'Five clean dodges. Watch its shoulders, not its fist. Tidy feet. The keep does not take sloppy feet.' },
    mortar_busy: {
      speaker: 'Sergeant Brass',
      text: 'Dodges done? Good. Old Mortar carries the keep gate arch in his chest. Bring me his Keystone. Hide behind the rubble when he slams.',
    },
    watch_done: {
      speaker: 'Sergeant Brass',
      text: 'The Keystone! The keep has its masonry back, and I have a new reason to be proud of a civilian. Do not tell the others.',
      next: 'watch_done2',
    },
    watch_done2: { speaker: 'Sergeant Brass', text: 'Take the robe. It is the Keep Guard issue. It does not itch. Much. Guards do not complain, so I will say nothing.' },
    after: { speaker: 'Sergeant Brass', text: 'Walk tall, Sproto. The keep stands because someone wanted to hold the line. Today that was you.' },
  },
},
```

## Quests

| Quest id | Title | Giver | Kind | Steps (quest-log text, one line each) |
|---|---|---|---|---|
| `q_bellmere_silent_bell` | The Silent Bell | Mayor Gilda Pepe | main 1 | 1. Climb the clock tower. 2. Look at the empty bell frame. 3. Talk to Pip about the birds he saw. |
| `q_bellmere_sticky_feathers` | Sticky Feathers | Pip | main 2 | 1. Go up to the market rooftops. 2. Take the Bell Clapper from the Jay Matriarch. 3. Bring the clapper to Pip. |
| `q_bellmere_tide` | What the Tide Brought | Harbourmistress Wren | main 3 | 1. Open the three sunken crates on the canal steps (the Canal Lurkers guard them). 2. Bring the Bell Bronze to Old Tolly. |
| `q_bellmere_recasting` | Recasting | Old Tolly | main 4 | 1. Search the rubble pile on the Old Town terraces for a Cobble Heart. 2. Light the foundry bellows. 3. Pour the bronze into the casting mould. |
| `q_bellmere_ring_true` | Ring It True | Mayor Gilda Pepe | main 5 | 1. Strike the new bell in the clock tower. 2. Take the Silver Wing from the Hush Queen. 3. Ring the bell again, with the Silver Wing. |
| `q_bellmere_pips_purse` | Pip's Purse | Pip | side | 1. Search the Jays' nest on the clock tower roof for Pip's Purse. |
| `q_bellmere_keeps_watch` | The Keep's Watch | Sergeant Brass | side | 1. Dodge a Cobblewalker's slam at the last moment, five times. 2. Take Mortar's Keystone from Old Mortar. 3. Show the Keystone to Sergeant Brass. |

Rewards (from the spec, for the quest data): `q_bellmere_ring_true` gives XP, Sprouts, `itm_verse_of_bells` and `itm_tollys_tuning_fork`. `q_bellmere_pips_purse` gives Sprouts and `itm_pips_rooftop_map`. `q_bellmere_keeps_watch` gives `itm_keep_guard_robe`. The Verse of Bells text is read by Gilda on the first talk after the quest completes. That node sets the flag `verse.bells` (once), and the same flag keeps the reading from repeating. The Pacha trial of Bells reads `verse.bells`.

## New ids

- Dialogue graph / npc ids (spec has only the asset ids `npc_*`; existing convention is graph id = npc id, model = `npc_*`): `mayor_gilda`, `pip`, `wren`, `old_tolly`, `sergeant_brass`.
- Quest ids: `q_bellmere_silent_bell`, `q_bellmere_sticky_feathers`, `q_bellmere_tide`, `q_bellmere_recasting`, `q_bellmere_ring_true`, `q_bellmere_pips_purse`, `q_bellmere_keeps_watch`.
- Flag: `verse.bells` (set in Gilda's `verse_read`; read by pacha.md).
- Dialogue node names used as talk-step targets: `pip`: `saw_birds`, `clapper_back`; `old_tolly`: `bronze_in`; `sergeant_brass`: `watch_done`.
- Draft verse text (not in the spec), four lines in the same metre as the other three verses: "Ring once for the sleeper's sake, / ring twice for the road to take, / ring thrice where the quiet sleeps, / and what it was owed, it keeps."

## Open points

1. Quest steps in the spec that read `spawnUnique` then `collect` are merged here into one quest-log line ("Take the X from the boss"). The boss spawn is the step's `onStart` in the quest data.
2. The spec ends Ring It True and Pip's Purse on an `interact` or `collect` with no `talk`. So the Verse of Bells is read on the next talk with Gilda (flagged) and Pip thanks the player on the next talk. If the owner prefers a talk step at the end, `verse_read` and `purse` can become step-done nodes.
3. The verse is a draft, and the lines hint that the grown-ups were told to stop singing. This matches §2.2 but is a Writer's invention. The four verses now share one shape: four lines, two rhymed couplets, seven or eight syllables a line (see ids.md).
4. The Hush Moths are "dream-touched". No line explains this yet (Gilda says nothing on it), to keep the Dreamer's Path reveal intact.
5. Graph ids differ from the spec's `npc_*` asset ids on purpose. Existing graphs and npcs use `miller_pepe` for the model `npc_miller`.
6. Sergeant Brass's offer has no prerequisite, so the lesson is open from the start. The levels in §5.1 (4 to 9) are tuned in the quest data.
