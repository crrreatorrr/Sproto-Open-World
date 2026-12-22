# Dialogue draft: Life in every region (Phase L)

Status: **draft for owner approval.** Spec: expansion plan rev. 5, §2, §5.6, §10.8 (`docs/plans/2026-12-08-pacha-expansion-plan.md`).
Writer: the "life" pack. Not in this file (another writer): Fizz, Mira, Spud and the Talking Mushrooms.

- 32 people (34 graphs, counting the two bark graphs for Postie Clover and Lark), each with one **bark** and a 2-4 node **talk**.
- Every node text is 150 characters or fewer (`DIALOGUE_LINE_LIMIT`); every bark is 80 or fewer.
- No existing character gets new lines. Existing characters are only *named* by residents (Granny Nod, Elder Pepe, Farmer Broccoli, Pip, Mayor Gilda and so on), never given a reply.
- Tips point at real things in the spec: creature weaknesses from §5.1-§5.4 and §6.8, Ley Stones and dream secrets from §4.1 and §6.6, and hub locations from §5.1-§5.4.
- Quest ids come from the regional drafts, which own them (`q_bellmere_*`, `q_willowrun_*`, `q_maple_*`, `q_frost_*`). Postie Clover and Lark read the first and last quest of each region's main line. See "New ids".
- **Bark graphs.** A bark is shown once as you pass. Where a bark changes with the news (Postie Clover, Lark), it lives in a second graph `<id>_barks` whose `entry` rules pick the bark node; the first passing rule wins, as for talk. Everyone else has one plain `bark` node in their own graph.

---

## Sproutvale

### Dill and Bean (`npc_dill`, `npc_bean`)

Two Sprout children round the village well, playing tag.

**Dill bark:** "Bean's it! No, YOU'RE it! Wait, who's it?" (46)
**Bean bark:** "Tag! Tag! No tag-backs! That is the rule!" (41)

```ts
dill: {
  id: 'dill',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Dill', text: "Bean's it! No, YOU'RE it! Wait, who's it?" },
    hello: {
      speaker: 'Dill',
      text: "Shh! I'm hiding from Bean. Not hiding well. Bean has a twig sword and I have a very fast nose.",
      next: 'tip',
    },
    tip: {
      speaker: 'Dill',
      text: "The well sounds different when you sleep at the shrine. Deeper. Like it has a floor somewhere else. Don't tell Bean I told you.",
    },
  },
},
bean: {
  id: 'bean',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Bean', text: 'Tag! Tag! No tag-backs! That is the rule!' },
    hello: {
      speaker: 'Bean',
      text: 'I lost a tooth and the tooth fairy left a button. A BUTTON. I am writing her a letter.',
      next: 'tip',
    },
    tip: {
      speaker: 'Bean',
      text: 'My twig sword beat a Grunt once. Well, the Grunt was asleep. Gran says you hit sleepers hard and quick. Ha!',
    },
  },
},
```

### Honey Pepe the Beekeeper (`npc_honey_pepe`)

By the honey logs in the Orchard, in a veiled hat with a smoker.

**Bark:** "Hush. The bees are humming a different tune today." (51)

```ts
honey_pepe: {
  id: 'honey_pepe',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Honey Pepe', text: 'Hush. The bees are humming a different tune today.' },
    hello: {
      speaker: 'Honey Pepe',
      text: 'Easy now, no sudden waving. The bees go quiet whenever someone nearby is dreaming. Never fails. Spooky, but polite.',
      next: 'smoke',
    },
    smoke: {
      speaker: 'Honey Pepe',
      text: 'Smoke settles them, and it settles those violet grubs in the Rootdeep too. Anything slow and sleepy hates a good burn.',
      next: 'tip',
    },
    tip: {
      speaker: 'Honey Pepe',
      text: 'And if a stone ever hums at you louder than my hives do, put your hand on it. Humming means it wants company.',
    },
  },
},
```

### Rowan and Alder, the Trail Wardens (`npc_rowan`, `npc_alder`)

Two centaurs keep watch just north of the Orchard honey logs. Rowan reads the tracks at her feet. Alder keeps an eye on the distant fields.

```ts
rowan: {
  id: 'rowan',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Rowan', text: 'Step lightly, friend. There are fresh tracks here.' },
    hello: {
      speaker: 'Rowan',
      text: 'I’m Rowan, trail warden. See those prints by the honey logs? A rabbit crossed here before dawn.',
      choices: [
        { text: 'How can you tell?', next: 'tracks' },
        { text: 'Can I see you shoot?', next: 'drill' },
      ],
    },
    drill: {
      speaker: 'Rowan',
      text: 'Stand clear of the bow. Watch my fingers as I let the string go.',
    },
    tracks: {
      speaker: 'Rowan',
      text: 'The long prints land ahead of the little ones. She came running out of Thornwood. I’d like to know what frightened her.',
    },
  },
},
alder: {
  id: 'alder',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Alder', text: 'Hold a moment. Listen for the crows.' },
    hello: {
      speaker: 'Alder',
      text: 'Alder. I keep the trail back to the green open. If the crows take flight all at once, watch the scarecrow field.',
      choices: [
        { text: 'What’s hiding in the fields?', next: 'watch' },
        { text: 'Show me your spear drill.', next: 'drill' },
      ],
    },
    drill: {
      speaker: 'Alder',
      text: 'Give me room. Watch how quickly the tip comes back to guard.',
    },
    watch: {
      speaker: 'Alder',
      text: 'Grunts use those rows for cover. Even at my height, I can lose sight of them. The crows never do.',
    },
  },
},
```

### Baker Rye (`npc_baker_rye`)

At the new bread oven on the green.

**Bark:** "Fresh from the oven! Mind the crust, it bites back." (50)

```ts
baker_rye: {
  id: 'baker_rye',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Baker Rye', text: 'Fresh from the oven! Mind the crust, it bites back.' },
    hello: {
      speaker: 'Baker Rye',
      text: "Flour to the elbows, as usual. I know every pie Farmer Broccoli has promised you. Every. Single. One. She tells me daily.",
      next: 'tip',
    },
    tip: {
      speaker: 'Baker Rye',
      text: "Odd thing: on cold mornings there's a stone out past the green that hums back at my oven. Warm as a loaf. Go lay a hand on it.",
    },
  },
},
```

### Fisher Reed (`npc_fisher_reed`)

On the Millrun bridge, a pipe that never goes out.

**Bark:** "The river runs backward in dreams. I checked." (44)

```ts
fisher_reed: {
  id: 'fisher_reed',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Fisher Reed', text: 'The river runs backward in dreams. I checked.' },
    hello: {
      speaker: 'Fisher Reed',
      text: 'Caught nothing today. Fish do not bite when the water is thinking about leaving. It runs backward in dreams, you know.',
      next: 'tip',
    },
    tip: {
      speaker: 'Fisher Reed',
      text: 'Follow the road to Bellmere, and look for the clock tower. Its bell has been quiet a good long while.',
    },
  },
},
```

### Postie Clover (`npc_postie_clover`, traveller)

Walks the road between Sproutvale and Bellmere with a satchel of letters. **Her barks change with the news** (see `postie_clover_barks`).

A region is "done" when the last quest of its main line is done (`q_bellmere_ring_true`, `q_willowrun_first_storm`, `q_maple_light_kept_out`, `q_frost_the_frozen_song`), and "active" from the moment its first quest is started (`q_bellmere_silent_bell`, `q_willowrun_wilting_season`, `q_maple_dark_terrace`, `q_frost_up_the_trail`) until then. Priority, first passing rule wins: all four regions done; the Frostspine done, then active; the Terraces done, then active; the Willowrun done, then active; Bellmere done, then active; default. Each "active" bark has two rules, one for the first quest being active and one for it being done.

**Barks:**
- default: "Letters! Letters! Bellmere's bell has gone quiet, did you hear?" (62)
- bell active: "Bellmere's bell is still silent! Mayor Gilda needs hands!" (58)
- bell done: "Bellmere's bell rings true again! Best news in a year!" (53)
- mill active: "Willowrun's mill stands still. No storm in a whole year!" (56)
- mill done: "A STORM in the Willowrun! Hazel is dancing in the rain!" (55)
- lanterns active: "Maple Terraces' lanterns are going out, one by one." (51)
- lanterns done: "The Terrace lanterns glow again! Keeper Juniper sends thanks!" (60)
- frost active: "Climbers lost in the Frostspine! Marrow's holding the fire." (58)
- frost done: "The ice has sung, and the climbers are home! Marrow cried!" (57)
- all done: "Every town's got its song back. I have never had so much mail." (62)

```ts
postie_clover: {
  id: 'postie_clover',
  entry: [
    { if: [{ questDone: 'q_frost_the_frozen_song' }], node: 'frost_done' },
    { node: 'hello' },
  ],
  nodes: {
    bark: { speaker: 'Postie Clover', text: "Letters! Letters! Bellmere's bell has gone quiet, did you hear?" },
    hello: {
      speaker: 'Postie Clover',
      text: "Postie Clover, sir or madam or Sproto! Can't stop, I'm due in Bellmere by the time my tea goes cold. Hold this a second.",
      next: 'route',
    },
    route: {
      speaker: 'Postie Clover',
      text: "I run Sproutvale to Bellmere and back. Mags the Pedlar takes the long road to the Willowrun hamlet; I always say hello to her mule.",
      next: 'news',
    },
    news: {
      speaker: 'Postie Clover',
      text: "News is my other trade. Ask me again after you've done a few things round the map. People write the oddest letters about you.",
    },
    frost_done: {
      speaker: 'Postie Clover',
      text: "You did it, didn't you? Every town has one of your letters now. Even Tarnhollow, and I swear that road is longer than my legs.",
      next: 'route',
    },
  },
},
postie_clover_barks: {
  id: 'postie_clover_barks',
  entry: [
    { if: [{ questDone: 'q_bellmere_ring_true' }, { questDone: 'q_willowrun_first_storm' }, { questDone: 'q_maple_light_kept_out' }, { questDone: 'q_frost_the_frozen_song' }], node: 'all_done' },
    { if: [{ questDone: 'q_frost_the_frozen_song' }], node: 'frost_done' },
    { if: [{ quest: 'q_frost_up_the_trail', status: 'active' }], node: 'frost_active' },
    { if: [{ questDone: 'q_frost_up_the_trail' }], node: 'frost_active' },
    { if: [{ questDone: 'q_maple_light_kept_out' }], node: 'lanterns_done' },
    { if: [{ quest: 'q_maple_dark_terrace', status: 'active' }], node: 'lanterns_active' },
    { if: [{ questDone: 'q_maple_dark_terrace' }], node: 'lanterns_active' },
    { if: [{ questDone: 'q_willowrun_first_storm' }], node: 'mill_done' },
    { if: [{ quest: 'q_willowrun_wilting_season', status: 'active' }], node: 'mill_active' },
    { if: [{ questDone: 'q_willowrun_wilting_season' }], node: 'mill_active' },
    { if: [{ questDone: 'q_bellmere_ring_true' }], node: 'bell_done' },
    { if: [{ quest: 'q_bellmere_silent_bell', status: 'active' }], node: 'bell_active' },
    { if: [{ questDone: 'q_bellmere_silent_bell' }], node: 'bell_active' },
    { node: 'bark' },
  ],
  nodes: {
    bark: { speaker: 'Postie Clover', text: "Letters! Letters! Bellmere's bell has gone quiet, did you hear?" },
    bell_active: { speaker: 'Postie Clover', text: "Bellmere's bell is still silent! Mayor Gilda needs hands!" },
    bell_done: { speaker: 'Postie Clover', text: "Bellmere's bell rings true again! Best news in a year!" },
    mill_active: { speaker: 'Postie Clover', text: "Willowrun's mill stands still. No storm in a whole year!" },
    mill_done: { speaker: 'Postie Clover', text: 'A STORM in the Willowrun! Hazel is dancing in the rain!' },
    lanterns_active: { speaker: 'Postie Clover', text: "Maple Terraces' lanterns are going out, one by one." },
    lanterns_done: { speaker: 'Postie Clover', text: 'The Terrace lanterns glow again! Keeper Juniper sends thanks!' },
    frost_active: { speaker: 'Postie Clover', text: "Climbers lost in the Frostspine! Marrow's holding the fire." },
    frost_done: { speaker: 'Postie Clover', text: 'The ice has sung, and the climbers are home! Marrow cried!' },
    all_done: { speaker: 'Postie Clover', text: 'Every town has its song back. I have never had so much mail.' },
  },
},
```

---

## Bellmere

### Lark the Busker (`npc_lark_busker`)

At the plaza fountain, fiddle in hand. **Her tune changes after the bell rings true** (see `lark_busker_barks`).

**Barks:**
- default: "A coin for a tune? Even a bent one will do!" (45)
- after the bell: "Hear that? The fiddle finally agrees with the bell!" (51)

```ts
lark_busker: {
  id: 'lark_busker',
  entry: [
    { if: [{ questDone: 'q_bellmere_ring_true' }], node: 'true_hello' },
    { node: 'hello' },
  ],
  nodes: {
    bark: { speaker: 'Lark', text: 'A coin for a tune? Even a bent one will do!' },
    hello: {
      speaker: 'Lark',
      text: "I play to the hours, but the hours have gone missing. So it's all off-beat. Funny how a silent bell makes a fiddle shy.",
      next: 'tip',
    },
    tip: {
      speaker: 'Lark',
      text: 'Mind your purse in the market. Those jays have pockets, and a good zap makes them drop whatever they pinched.',
    },
    true_hello: {
      speaker: 'Lark',
      text: 'The bell rings true and my fiddle finally has a key to sit in! I should pay YOU a coin. I will not, but I should.',
      next: 'true_tip',
    },
    true_tip: {
      speaker: 'Lark',
      text: 'I only half-know a tune the bell reminds me of. A song about a first sleeper. Ask the Bard if she passes through.',
    },
  },
},
lark_busker_barks: {
  id: 'lark_busker_barks',
  entry: [
    { if: [{ questDone: 'q_bellmere_ring_true' }], node: 'true_bark' },
    { node: 'bark' },
  ],
  nodes: {
    bark: { speaker: 'Lark', text: 'A coin for a tune? Even a bent one will do!' },
    true_bark: { speaker: 'Lark', text: 'Hear that? The fiddle finally agrees with the bell!' },
  },
},
```

### Coral the Fishmonger (`npc_coral_fishmonger`)

On the harbour quay, a cleaver and a tray of fish.

**Bark:** "Catch of the day! Mostly fish! Some of it was a boot!" (51)

```ts
coral_fishmonger: {
  id: 'coral_fishmonger',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Coral', text: 'Catch of the day! Mostly fish! Some of it was a boot!' },
    hello: {
      speaker: 'Coral',
      text: "Haddock, herring, one very grumpy eel. You buying or staring? Staring costs extra, I'm joking, mostly.",
      next: 'tip',
    },
    tip: {
      speaker: 'Coral',
      text: "Keep off the canal edge. Canal Lurkers shrug off the cold, but a good bolt of lightning makes 'em let go quick.",
    },
  },
},
```

### Ferro the Boatman (`npc_ferro_boatman`)

Punts a boat up and down the Bell Canal.

**Bark:** "Mind the pole! And the canal! And the lurker!" (45)

```ts
ferro_boatman: {
  id: 'ferro_boatman',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Ferro', text: 'Mind the pole! And the canal! And the lurker!' },
    hello: {
      speaker: 'Ferro',
      text: "Up the canal, down the canal, and I've never once fallen in. Well. Once. That was a Tuesday.",
      next: 'tip',
    },
    tip: {
      speaker: 'Ferro',
      text: "Crates wash up on the canal steps, cold and heavy. And upstream, past where my pole won't reach, there's a stone that hums. I steer clear.",
    },
  },
},
```

### Miss Quill (`npc_miss_quill`)

Leads a line of children past the landmarks of the Old Town.

**Bark:** "Eyes front, class! Today's lesson: look both ways!" (49)

```ts
miss_quill: {
  id: 'miss_quill',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Miss Quill', text: "Eyes front, class! Today's lesson: look both ways!" },
    hello: {
      speaker: 'Miss Quill',
      text: "Children, this is the Old Town. We name every landmark twice, so that nobody can say they were not told. Yes, you, at the back.",
      next: 'tip',
    },
    tip: {
      speaker: 'Miss Quill',
      text: "And for those who ask: the stone walkers on the terraces are slow, but they are heavy, and a cobble holds up to a blade. Arcane does better.",
    },
  },
},
```

### Sweeper Tib (`npc_sweeper_tib`)

Sweeping the market, sharp-eyed. **Reacts to Bellmere's side quest "Pip's Purse"** (`q_bellmere_pips_purse`, given by Pip): a line while it is active and another once it is done.

**Bark:** "Sweep, sweep. I see who dropped what, and who picked it up." (58)

```ts
sweeper_tib: {
  id: 'sweeper_tib',
  entry: [
    { if: [{ questDone: 'q_bellmere_pips_purse' }], node: 'purse_after' },
    { if: [{ quest: 'q_bellmere_pips_purse', status: 'active' }], node: 'purse_busy' },
    { node: 'hello' },
  ],
  nodes: {
    bark: { speaker: 'Sweeper Tib', text: 'Sweep, sweep. I see who dropped what, and who picked it up.' },
    purse_busy: {
      speaker: 'Sweeper Tib',
      text: "Looking for Pip's purse? Blue, a bell stitched on it. I saw the jays haul it up. The nest is on the clock tower roof. Mind the beaks.",
    },
    purse_after: {
      speaker: 'Sweeper Tib',
      text: "Pip has his purse back, and he counts it twice a day on the plaza steps. I sweep round him. A fair price for the entertainment.",
    },
    hello: {
      speaker: 'Sweeper Tib',
      text: "Sweepers see everything and say nothing. Except to you, because you look like you'd do something about it.",
      next: 'tip',
    },
    tip: {
      speaker: 'Sweeper Tib',
      text: "Whoever pinched the purses, they went up. Follow the feathers to the clock tower roof. A big, messy nest of twigs and coins.",
    },
  },
},
```

---

## The Willowrun

### Tuck, the mill apprentice (`npc_tuck`)

Carries sacks between the mill and the cart.

**Bark:** "Sack here, sack there, sack on my head. Mind your feet!" (54)

```ts
tuck: {
  id: 'tuck',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Tuck', text: 'Sack here, sack there, sack on my head. Mind your feet!' },
    hello: {
      speaker: 'Tuck',
      text: "Mill's stopped, so I carry flour by hand. The Millwright says it builds character. It builds backache.",
      next: 'tip',
    },
    tip: {
      speaker: 'Tuck',
      text: "Don't go near the weir. The mud things there spit and slow you down. Freeze them, they crack like old biscuits. And the beetles hate fire.",
    },
  },
},
```

### Suds the Washerwoman (`npc_suds`)

On the riverbank, washing and wringing.

**Bark:** "River's sulking again. Wash day or no wash day." (46)

```ts
suds: {
  id: 'suds',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Suds', text: "River's sulking again. Wash day or no wash day." },
    hello: {
      speaker: 'Suds',
      text: "I know this river's moods. Slow, flat, tired. A year with no storm will do that to a river. Hands are raw, though!",
      next: 'tip',
    },
    tip: {
      speaker: 'Suds',
      text: "Hares round the knolls carry sparks off. Cornered, they burst. A cold snap catches them out. Millwright Hazel's mill is down the bank.",
    },
  },
},
```

### The dock kids (`npc_dock_kid_a`, `npc_dock_kid_b`)

Two children fishing off the end of the river dock. **A** has a full bucket. **B** has caught nothing, ever.

**A bark:** "Got another one! That's seven! Ha!" (35)
**B bark:** "Nothing yet. Nothing again. Nothing forever." (44)

```ts
dock_kid_a: {
  id: 'dock_kid_a',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Dock Kid', text: "Got another one! That's seven! Ha!" },
    hello: {
      speaker: 'Dock Kid',
      text: "Seven fish! The trick is patience. And a better spot. And a lucky stick. I'm not telling you which stick.",
      next: 'tip',
    },
    tip: {
      speaker: 'Dock Kid',
      text: "Big old Mudgut sits in the weir. Everyone knows. Nobody has ever got a fish out of there. Or got anything out of him, either.",
    },
  },
},
dock_kid_b: {
  id: 'dock_kid_b',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Dock Kid', text: 'Nothing yet. Nothing again. Nothing forever.' },
    hello: {
      speaker: 'Dock Kid',
      text: "I've never caught a thing. Not a minnow. The fish see me coming and leave, which is rude.",
      next: 'tip',
    },
    tip: {
      speaker: 'Dock Kid',
      text: "I did catch something once, in a dream. Fell asleep at the shrine, and the pond had a whole other bank. It was a good one, too.",
    },
  },
},
```

---

## The Maple Terraces

### Brushwell the Painter (`npc_brushwell`)

On the koi bridge. Paints the pagoda, and keeps painting a door that isn't there.

**Bark:** "Not the pagoda. The door. There's always a door." (46)

```ts
brushwell: {
  id: 'brushwell',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Brushwell', text: "Not the pagoda. The door. There's always a door." },
    hello: {
      speaker: 'Brushwell',
      text: "I came to paint the pagoda and I paint it well. Then my brush paints a door. Round, with a light behind it. I never planned it.",
      next: 'door',
    },
    door: {
      speaker: 'Brushwell',
      text: "Behind it, there are floating islands and pink fog. I have never seen them. Yet I know how the fog smells. Is that not strange?",
      next: 'tip',
    },
    tip: {
      speaker: 'Brushwell',
      text: "The koi ponds hide stone things, too. They rise slowly and stare. Strike them with lightning. They are clumsy about it.",
    },
  },
},
```

### Brother Rake (`npc_brother_rake`)

In the gravel garden, raking lines, then starting again.

**Bark:** "A line. Then another. Then wipe it all away." (43)

```ts
brother_rake: {
  id: 'brother_rake',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Brother Rake', text: 'A line. Then another. Then wipe it all away.' },
    hello: {
      speaker: 'Brother Rake',
      text: "Each line is a thought, and I rake it flat. It is tiring, but the gravel never complains. That is its lesson.",
      next: 'tip',
    },
    tip: {
      speaker: 'Brother Rake',
      text: "In the bamboo, thin things lunge from the green. They fear fire. And the stone lion at the shrine? Blades bounce off it. Use arcane.",
    },
  },
},
```

### Pilgrim Sage (`npc_pilgrim_sage`)

Climbs the stair flights a step at a time, resting on each landing.

**Bark:** "One step. Breathe. Another. The temple is patient." (47)

```ts
pilgrim_sage: {
  id: 'pilgrim_sage',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Pilgrim Sage', text: 'One step. Breathe. Another. The temple is patient.' },
    hello: {
      speaker: 'Pilgrim Sage',
      text: "Seventy years I have climbed these stairs. The lanterns on each landing keep me company. Do not let the moths take them.",
      next: 'tip',
    },
    tip: {
      speaker: 'Pilgrim Sage',
      text: "Those moths shrug off flame, of course; they are drawn to it. Cold stops them. At the top you'll find Keeper Juniper, in a saffron robe.",
    },
  },
},
```

---

## The Frostspine

### Herder Brindle (`npc_herder_brindle`)

In the Lowpine Meadow, herding goats.

**Bark:** "Stay off the north trail. It's iced over solid." (44)

```ts
herder_brindle: {
  id: 'herder_brindle',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Herder Brindle', text: "Stay off the north trail. It's iced over solid." },
    hello: {
      speaker: 'Herder Brindle',
      text: "My goats know every trail by smell. The north way is glass today, so we take the south. You should follow the goats.",
      next: 'tip',
    },
    tip: {
      speaker: 'Herder Brindle',
      text: "Tarnhollow is up the Frost Trail, and the inn's fire will warm you. Watch for ground that shakes. Something burrows. Fire makes it flee.",
    },
  },
},
```

### Old Rook the Hermit (`npc_old_rook`)

In a rock hollow on a ledge below the Eyrie. Hears the ice sing every night.

**Bark:** "Shh. Do you hear it? No? Then it's not for you yet." (49)

```ts
old_rook: {
  id: 'old_rook',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Old Rook', text: "Shh. Do you hear it? No? Then it's not for you yet." },
    hello: {
      speaker: 'Old Rook',
      text: "Every night the ice sings. Three voices, I think. Maybe four. They do not agree. Come closer. Not too close.",
      next: 'warn',
    },
    warn: {
      speaker: 'Old Rook',
      text: "Some of the voices are not ice at all. Pale, thin, hard to see until they are near. A blade goes through them. Arcane does not.",
      next: 'tip',
    },
    tip: {
      speaker: 'Old Rook',
      text: "Sleep by a shrine up here, if you dare. The ice remembers things in dreams. I wake with the taste of snow in my mouth.",
    },
  },
},
```

### The ice fishers (`npc_ice_fisher_a`, `npc_ice_fisher_b`)

Two bundled fishers at holes in the Tarn's ice, arguing about whose is luckier. **A** is tall; **B** is round.

**A bark:** "My hole's luckier. I can feel it in my boots." (42)
**B bark:** "Luck is a round hole. Mine is round, yours is lumpy." (50)

```ts
ice_fisher_a: {
  id: 'ice_fisher_a',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Tall Ice Fisher', text: "My hole's luckier. I can feel it in my boots." },
    hello: {
      speaker: 'Tall Ice Fisher',
      text: "Don't listen to him. Three fish this morning to his one. Mine is the better hole, and the better stool.",
      next: 'tip',
    },
    tip: {
      speaker: 'Tall Ice Fisher',
      text: "Hawks dive from the cliffs in a straight line. Dodge sideways and zap them. They hate lightning, and I hate the noise they make.",
    },
  },
},
ice_fisher_b: {
  id: 'ice_fisher_b',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Round Ice Fisher', text: 'Luck is a round hole. Mine is round, yours is lumpy.' },
    hello: {
      speaker: 'Round Ice Fisher',
      text: "He has a lumpy hole and a lumpy opinion. Mine is warm, round, and full of fish. That is just science.",
      next: 'tip',
    },
    tip: {
      speaker: 'Round Ice Fisher',
      text: "Big crystal fellow lives past the gorge. Cold does nothing to him, but fire melts him good. Don't tell my friend, he'd steal the idea.",
    },
  },
},
```

---

## The Veilfalls (Mistwatch)

### Easel the Painter (`npc_easel`)

At the top of the stair, painting the falls. **Offers "The Painter's Pigment".** Quest table below.

**Bark:** "Four hundred paintings and the mist is STILL wrong." (47)

```ts
easel: {
  id: 'easel',
  entry: [
    { if: [{ questDone: 'q_painters_pigment' }], node: 'after' },
    { if: [{ quest: 'q_painters_pigment', status: 'active', step: 1 }], node: 'pigment_done' },
    { if: [{ quest: 'q_painters_pigment', status: 'active' }], node: 'busy' },
    { node: 'hello' },
  ],
  nodes: {
    bark: { speaker: 'Easel', text: 'Four hundred paintings and the mist is STILL wrong.' },
    hello: {
      speaker: 'Easel',
      text: "I've painted these falls four hundred times, and the mist never looks like mist. It looks like soup. White soup. I need a new colour.",
      next: 'offer',
    },
    offer: {
      speaker: 'Easel',
      text: "There is a mineral on the cliffs, amber, in little fans. Ground fine, it makes a glow like sunrise through spray. Fetch me three?",
      choices: [
        { text: "I'll find them.", do: [{ startQuest: 'q_painters_pigment' }] },
        { text: 'Not just now.' },
      ],
    },
    busy: {
      speaker: 'Easel',
      text: "Amber fans, three of them, on the cliffs by the falls. One sits near a camp, so tread softly. No need to fight anyone. I'm a painter.",
    },
    pigment_done: {
      speaker: 'Easel',
      text: "Three fans of amber! Look at that glow! Wait, let me grind, let me mix... there! The mist is finally mist. Here, a painting for you.",
    },
    after: {
      speaker: 'Easel',
      text: "My mist looks like mist now! Do you know what that means? I have to paint something else. How rude of the falls.",
    },
  },
},
```

### Splash the Cliff-diver (`npc_splash`)

At the amphitheatre, diving from the shelf into the pool. **Offers "The Diver's Ring".**

**Bark:** "Whoo! Again! Whoo! Mind the splash, it's a big one!" (49)

```ts
splash: {
  id: 'splash',
  entry: [
    { if: [{ questDone: 'q_divers_ring' }], node: 'after' },
    { if: [{ quest: 'q_divers_ring', status: 'active', step: 1 }], node: 'ring_done' },
    { if: [{ quest: 'q_divers_ring', status: 'active' }], node: 'busy' },
    { node: 'hello' },
  ],
  nodes: {
    bark: { speaker: 'Splash', text: "Whoo! Again! Whoo! Mind the splash, it's a big one!" },
    hello: {
      speaker: 'Splash',
      text: "Dive, climb, dive! That's my day. Lost my ring in the pool, though. Silver, with a blue stone, from my gran. It fell off mid-flip.",
      next: 'offer',
    },
    offer: {
      speaker: 'Splash',
      text: "I think it's down at the bottom, under the spray from the shelf. The water's too fierce for me today. Could you take a look?",
      choices: [
        { text: "I'll look for it.", do: [{ startQuest: 'q_divers_ring' }] },
        { text: 'Another time.' },
      ],
    },
    busy: {
      speaker: 'Splash',
      text: "Under the spray, at the bottom of the shelf. A little glint, silver and blue. You can't miss it. Well. You might. But try!",
    },
    ring_done: {
      speaker: 'Splash',
      text: "My RING! Gran would be thrilled! And I owe you. Take this charm. Brought me luck through every dive, so far.",
    },
    after: {
      speaker: 'Splash',
      text: "Ring's back on my finger, and I haven't fallen off the shelf since. Well. I did on purpose. Wheee!",
    },
  },
},
```

### Knotwell (`npc_knotwell`)

At the rope bridge. Keeps its knots; will not cross it herself.

**Bark:** "Every knot is tied. Do not ask me to test them." (46)

```ts
knotwell: {
  id: 'knotwell',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Knotwell', text: 'Every knot is tied. Do not ask me to test them.' },
    hello: {
      speaker: 'Knotwell',
      text: "I keep the bridge. Check the knots daily, retie the loose ones. Cross it? Never. I trust the knots. I do not trust the bridge.",
      next: 'tip',
    },
    tip: {
      speaker: 'Knotwell',
      text: "People who cross it say there's a stone out on the far side that hums when you pass. I only ever hear it from here. Rather faint.",
    },
  },
},
```

### Old Murmur (`npc_old_murmur`)

Behind the spray of the tall falls. Eyes always closed. A Pacha hint.

**Bark:** "Mmm. A sleeper stands at my door. Come in, child." (47)

```ts
old_murmur: {
  id: 'old_murmur',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Old Murmur', text: 'Mmm. A sleeper stands at my door. Come in, child.' },
    hello: {
      speaker: 'Old Murmur',
      text: "I talk about the world on the other side of sleep. Floating islands, pink fog, a tower of light. People think I am a mist. Perhaps I am.",
      next: 'dream',
    },
    dream: {
      speaker: 'Old Murmur',
      text: "Sleep by the shrine near the falls, child. The water has a second door. Something is waiting just behind the spray.",
      next: 'tip',
    },
    tip: {
      speaker: 'Old Murmur',
      text: "And the stones: they hum because they remember a path. Put a hand on one and listen. It will tell you where the next one is.",
    },
  },
},
```

---

## The Rootdeep

### Truffle the Forager (`npc_truffle`)

At Fungus Crossing, picking mushrooms in the dark and naming each one.

**Bark:** "That's a Grumble Cap. That's a Sulky Stem. Hello, you!" (53)

```ts
truffle: {
  id: 'truffle',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Truffle', text: "That's a Grumble Cap. That's a Sulky Stem. Hello, you!" },
    hello: {
      speaker: 'Truffle',
      text: "I name every mushroom I pick. This one is Doreen. That one is Sir Gill. I don't eat them. Mostly I apologise to them.",
      next: 'tip',
    },
    tip: {
      speaker: 'Truffle',
      text: "The violet grubs near the Echo Pit crawl slow and bite sleepy. Burn them. Not the mushrooms, though. Sir Gill is nervous.",
    },
  },
},
```

### Wick the Lamp-keeper (`npc_wick`)

At the Lantern Hall shrine. The only person who sleeps in the cave on purpose.

**Bark:** "Mind the lamps. They remember who lit them." (43)

```ts
wick: {
  id: 'wick',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Wick', text: 'Mind the lamps. They remember who lit them.' },
    hello: {
      speaker: 'Wick',
      text: "I keep these lamps burning, and I sleep down here on purpose. Everyone asks why. The dreams are better when the dark is close.",
      next: 'tip',
    },
    tip: {
      speaker: 'Wick',
      text: "Sleep at the Lantern Hall shrine. The lamps burn violet in dreams, and some of them point somewhere. I follow them. You might too.",
    },
  },
},
```

---

## Travellers

### Bard Tamberly (`npc_bard_tamberly`)

A travelling bard. She is at a different hub each time you rest at a shrine, in this order: **Sproutvale, Bellmere, the Willowrun hamlet, the Maple Terraces' gate, Tarnhollow, Mistwatch**. Each stop she sings a *different* fragment of the old song. The six fragments are listed after the graph.

The sim sets the flag `bard.stop` to 1-6 when she moves; the entry rules read it (value match assumed to be equality; see Open points).

**Bark (same at every stop):** "Tuning my lute. Care to hear a verse or two?" (45)

```ts
bard_tamberly: {
  id: 'bard_tamberly',
  entry: [
    { if: [{ flag: 'bard.stop', value: 6 }], node: 'stop6' },
    { if: [{ flag: 'bard.stop', value: 5 }], node: 'stop5' },
    { if: [{ flag: 'bard.stop', value: 4 }], node: 'stop4' },
    { if: [{ flag: 'bard.stop', value: 3 }], node: 'stop3' },
    { if: [{ flag: 'bard.stop', value: 2 }], node: 'stop2' },
    { node: 'stop1' },
  ],
  nodes: {
    bark: { speaker: 'Bard Tamberly', text: 'Tuning my lute. Care to hear a verse or two?' },

    stop1: {
      speaker: 'Bard Tamberly',
      text: "Tamberly, bard of the roads. I collect an old song, one piece per town. Nobody here knows the whole thing. Shall I try this one?",
      next: 'stop1_song',
    },
    stop1_song: {
      speaker: 'Bard Tamberly',
      text: '"The first one slept through the harvest, / dreamed past the hill. / He found a way home through the lanterns, / and sang it, sings it still."',
      next: 'stop1_end',
    },
    stop1_end: {
      speaker: 'Bard Tamberly',
      text: "That's where it starts, they say. I'll be on the road. A piece in every town, if the song lets me finish.",
    },

    stop2: {
      speaker: 'Bard Tamberly',
      text: "Bellmere! Good echo in this square. This bit I learned from the bell itself, or from a drunk bell-ringer. Hard to say which.",
      next: 'stop2_song',
    },
    stop2_song: {
      speaker: 'Bard Tamberly',
      text: '"Ring it once for the way in, / ring it true for the way through. / A bell that has lost its tongue, my love, / is a door that is waiting for you."',
      next: 'stop2_end',
    },
    stop2_end: {
      speaker: 'Bard Tamberly',
      text: "There's a bit missing between the two lines. I can hum it, but I can't sing it. That's how the song works.",
    },

    stop3: {
      speaker: 'Bard Tamberly',
      text: "The Willowrun hamlet, and not a cloud in the sky. I only know this bit because a farmer once hummed it at me. Badly. Beautifully.",
      next: 'stop3_song',
    },
    stop3_song: {
      speaker: 'Bard Tamberly',
      text: '"Call down the storm on the hilltop, / let the stone have its say. / What the sky holds back in the winter / the river will carry away."',
      next: 'stop3_end',
    },
    stop3_end: {
      speaker: 'Bard Tamberly',
      text: "It's not a pretty tune. It sounds like thunder, a long way off. I suppose that's the idea.",
    },

    stop4: {
      speaker: 'Bard Tamberly',
      text: "Terraces' gate! I love a stair that makes me earn my lute. A monk taught me this one, and made me promise to sing it quietly.",
      next: 'stop4_song',
    },
    stop4_song: {
      speaker: 'Bard Tamberly',
      text: '"Lamp by lamp up the long, long stair, / keep one small flame for the night. / The light that burns on the other side / is not the same light."',
      next: 'stop4_end',
    },
    stop4_end: {
      speaker: 'Bard Tamberly',
      text: "I never found out what the 'other side' is. The monk smiled and went back to sweeping. Monks are good at that.",
    },

    stop5: {
      speaker: 'Bard Tamberly',
      text: "Tarnhollow, where my fingers freeze on the strings! The fire's good, though. A climber gave me this, in exchange for a coat.",
      next: 'stop5_song',
    },
    stop5_song: {
      speaker: 'Bard Tamberly',
      text: '"Under the ice, a choir of three, / each voice a different way. / Listen hard, but do not answer / till the ice has had its say."',
      next: 'stop5_end',
    },
    stop5_end: {
      speaker: 'Bard Tamberly',
      text: "I tried to answer once. My lute went flat for a week. Whatever sings up there, it likes to finish its own verse.",
    },

    stop6: {
      speaker: 'Bard Tamberly',
      text: "Mistwatch, the last stop on my road. This is the part the old ones never sang out loud. Hush. Come closer. Let the falls hide us.",
      next: 'stop6_song',
    },
    stop6_song: {
      speaker: 'Bard Tamberly',
      text: '"And when the song is whole, my dear, / sing it low and sing it slow, / for something sleeps beneath the tune / that wants to follow you home."',
      next: 'stop6_end',
    },
    stop6_end: {
      speaker: 'Bard Tamberly',
      text: "That's the whole of what I have. Six pieces, six towns. Somebody ought to put them in order. Somebody sleepy, I think.",
    },
  },
},
```

**The six fragments** (one per stop; each is a different part of the old song; the four verses are hinted, not given):

| Stop | Fragment | Hints at |
|---|---|---|
| 1. Sproutvale | *The first one slept through the harvest, / dreamed past the hill. / He found a way home through the lanterns, / and sang it, sings it still.* | the first Sproto, dreaming out and home (§2.2) |
| 2. Bellmere | *Ring it once for the way in, / ring it true for the way through. / A bell that has lost its tongue, my love, / is a door that is waiting for you.* | the Verse of Bells (the great bell) |
| 3. the Willowrun hamlet | *Call down the storm on the hilltop, / let the stone have its say. / What the sky holds back in the winter / the river will carry away.* | the Verse of Storms (the storm stone) |
| 4. the Maple Terraces' gate | *Lamp by lamp up the long, long stair, / keep one small flame for the night. / The light that burns on the other side / is not the same light.* | the Verse of Embers (the lanterns, the other world's light) |
| 5. Tarnhollow | *Under the ice, a choir of three, / each voice a different way. / Listen hard, but do not answer / till the ice has had its say.* | the Verse of Frost (the singing ice, the Choir Wraith's three voices) |
| 6. Mistwatch | *And when the song is whole, my dear, / sing it low and sing it slow, / for something sleeps beneath the tune / that wants to follow you home.* | the Unsung, and the cost of singing it all |

Each fragment is an original verse; none quotes or imitates a real song. Each has an audio cue, `sfx_song_fragment_1`-`_6` (§10.8).

### Mags the Pedlar and her mule (`npc_mags_pedlar`)

Walks the roads between Sproutvale, Bellmere and the Willowrun hamlet. A shop on the move. Her talk ends with `{ openShop: 'mags_pedlar' }`.

**Bark:** "Tonics! Charms! Pots! Fair prices, and the mule's not for sale!" (62)

```ts
mags_pedlar: {
  id: 'mags_pedlar',
  entry: [{ node: 'hello' }],
  nodes: {
    bark: { speaker: 'Mags', text: "Tonics! Charms! Pots! Fair prices, and the mule's not for sale!" },
    hello: {
      speaker: 'Mags',
      text: "Mags the Pedlar, and that's Biscuit, my mule. He's seen every road. He has opinions about most of them, and shares them loudly.",
      next: 'tip',
    },
    tip: {
      speaker: 'Mags',
      text: "A tip, free: carry tonics. Everyone says it, but nobody listens until the second boss. I stock a few, and some simple charms.",
      next: 'wares',
    },
    wares: {
      speaker: 'Mags',
      text: 'Fair prices. Everything on my cart is honest, apart from the pots, which are merely very old. Take a look?',
      choices: [
        { text: 'Show me your wares.', do: [{ openShop: 'mags_pedlar' }] },
        { text: 'Not today.' },
      ],
    },
  },
},
```

---

## The two Veilfalls errands

No kill counts. Each errand fetches an item; fights are only what stands near it (a camp by one fan, the spray by the ring). Dialogue above starts each with `startQuest` and finishes it with a `talk` objective on the `pigment_done` or `ring_done` node (the same pattern as `q_pumpkins`).

### "The Painter's Pigment" (`q_painters_pigment`, giver `easel`, side)

| # | Quest-log step | Objective | Notes |
|---|---|---|---|
| 1 | "Find three amber mineral fans on the Veilfalls cliffs." | `interact` `amber_fan_1`, `amber_fan_2`, `amber_fan_3` (`prop_amber_fan`) | each gives one pinch of `itm_amber_pigment`. The third sits near a camp. Sneak, dodge or fight, as you like. Clue: `shimmer` |
| 2 | "Bring the pigment to Easel." | `talk` `easel`, node `pigment_done` | marker on Easel at the stair top |

Rewards: `itm_veilfalls_painting` (a keepsake), Sprouts (suggest 120, XP 80, in line with `q_pumpkins`).

### "The Diver's Ring" (`q_divers_ring`, giver `splash`, side)

| # | Quest-log step | Objective | Notes |
|---|---|---|---|
| 1 | "Find the glint under the spray at the bottom of the shelf." | `interact` `ring_glint` (`prop_ring_glint`) | gives `itm_divers_ring`. The spray hides it until you are close. No enemy needs to be defeated |
| 2 | "Return the ring to Splash." | `talk` `splash`, node `ring_done` | marker on Splash at the amphitheatre |

Rewards: Sprouts (suggest 100, XP 70) and a charm (`itm_splash_charm`, a placeholder id; see Open points).

---

## New ids

NPC graphs (the `npc_` prefix is dropped in the graph id; the spec's §10.8 ids stay as they are):

`dill`, `bean`, `honey_pepe`, `rowan`, `alder`, `baker_rye`, `fisher_reed`, `postie_clover`, `lark_busker`, `coral_fishmonger`, `ferro_boatman`, `miss_quill`, `sweeper_tib`, `tuck`, `suds`, `dock_kid_a`, `dock_kid_b`, `brushwell`, `brother_rake`, `pilgrim_sage`, `herder_brindle`, `old_rook`, `ice_fisher_a`, `ice_fisher_b`, `easel`, `splash`, `knotwell`, `old_murmur`, `truffle`, `wick`, `bard_tamberly`, `mags_pedlar`

Extra graphs: `postie_clover_barks`, `lark_busker_barks` (conditional barks).

Quests (new, side): `q_painters_pigment`, `q_divers_ring`.

Object ids for quest steps (placeholders for the content writer to confirm): `amber_fan_1`, `amber_fan_2`, `amber_fan_3`, `ring_glint`.

Shop: `mags_pedlar`.

Flag: `bard.stop` (1-6; set by the sim as Tamberly moves).

Quest ids **referenced** (owned by the regional drafts): `q_bellmere_silent_bell`, `q_bellmere_ring_true`, `q_bellmere_pips_purse`, `q_willowrun_wilting_season`, `q_willowrun_first_storm`, `q_maple_dark_terrace`, `q_maple_light_kept_out`, `q_frost_up_the_trail`, `q_frost_the_frozen_song`.

Items (new): `itm_splash_charm` (placeholder for "a charm").

## Open points

1. **Postie's "active" barks** (resolved). Each region reads the first and last quest of its main line (see Postie Clover's note above): two rules per "active" bark, because a condition list is an AND and cannot say "first quest active or done".
2. **Conditional barks.** The DialogueGraph shape has one `entry`. For Postie Clover and Lark I added a second graph, `<id>_barks`, so the same entry-rule logic picks the bark node. If the engine prefers a single graph with a `barkEntry`, this is a one-line change; the nodes are identical.
3. **Bard stops.** I assume the sim sets `bard.stop` 1-6 and that `{ flag, value }` tests equality (the type does not say). If it tests "at least", reverse the order of the rules (stop 1 first) and use a different flag per stop.
4. **The Diver's charm.** §5.6 says "a charm" without an effect or an id. I used `itm_splash_charm` and wrote no line that says what it does. The art/systems writer should name it.
5. **Painter's reward numbers.** The spec gives "Sprouts"; the 120 / 80 XP and 100 / 70 XP figures are suggestions in line with `q_pumpkins`.
6. **Who hands over the pigment.** I had each fan give a pinch of `itm_amber_pigment` on `interact`. If the fans should give nothing and the painter should hand over the finished paint, step 1 is unchanged and only the `give` goes.
7. **Mags's mule.** Named "Biscuit" in her dialogue only (§10.8 calls it `amb_mule`). Remove the name if the owner does not want it.
8. **Ley Stone and dream-secret hints are vague on purpose.** None gives a map reference. Residents in all six regions (Sproutvale, Bellmere, the Willowrun, the Maple Terraces, Frostspine, Veilfalls) and the Rootdeep point at one or the other, but the Frostspine has only a dream hint (Old Rook) and no Ley Stone hint; add one if the owner wants parity.
9. **Pip's Purse and the Jays' nest** (resolved). Sweeper Tib now reacts to `q_bellmere_pips_purse` while it is active and when it is done.
10. **Pacha spoilers.** Brushwell and Old Murmur describe floating islands, pink fog and a tower of light (the Sky Tear vista of A4). Both are hints only, but they come before the player has been to Pacha; the owner may want them gated on `q_wake_up` complete.
