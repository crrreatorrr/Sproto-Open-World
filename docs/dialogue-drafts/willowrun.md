# Dialogue draft: The Willowrun, "The Stormless Mill"

Covers: spec §2 (the Unfinished Song; this pack holds the **Verse of Storms**), §5 intro, §5.2 (The Willowrun), §10.4 (ids). Owner decisions: draft names kept; residents' lines are a separate batch (C6.1), so only the five questline characters are here. Every line is 150 characters or fewer. No quest asks for a kill count: each fight is for an item (Weir Key, Storm Spark Jar, Caged Lightning) or a guarded chest or object (seed chest, lost lambs, rope crate). Miller Pepe is an existing character and is only mentioned, never given lines.

How the graphs work: each graph's `entry` list goes from the most advanced quest state down to the first meeting, as `farmer_broccoli` does. A talk step names a node (for example `wilting_report`); that node is the "step done" line, and it chains into the next offer so the player is never sent back for a second chat. Boss spawns (`spawnUnique`) and item rewards belong to the quest data (step `onStart` and `rewards`), not to these graphs.

## Characters

### Millwright Hazel Pepe (`hazel`)

```ts
hazel: {
  id: 'hazel',
  entry: [
    { if: [{ quest: 'q_willowrun_first_storm', status: 'complete' }], node: 'after_storm' },
    { if: [{ quest: 'q_willowrun_lightning', status: 'complete' }], node: 'waiting' },
    { if: [{ quest: 'q_willowrun_lightning', status: 'active' }], node: 'lightning_busy' },
    { if: [{ quest: 'q_willowrun_lightning', status: 'available' }], node: 'lightning_offer' },
    { if: [{ quest: 'q_willowrun_wheel', status: 'active' }], node: 'wheel_busy' },
    { if: [{ quest: 'q_willowrun_wheel', status: 'available' }], node: 'wheel_offer' },
    { node: 'early' },
  ],
  nodes: {
    early: {
      speaker: 'Millwright Hazel',
      text: 'I fix wheels. This one wants water, and the river is asleep. Doctor Sprig is gathering clues. Start with her.',
    },
    wheel_offer: {
      speaker: 'Millwright Hazel',
      text: 'Ah, you are the one my brother talks about. He talks about everything, mind. The river is silted at the weir, and Old Mudgut sits in it.',
      next: 'wheel_offer2',
    },
    wheel_offer2: {
      speaker: 'Millwright Hazel',
      text: 'He swallowed the Weir Key, and the sluice will not turn without it. Get the key, pull the lever, and the wheel gets its water.',
      choices: [
        { text: "I'll see to the weir.", do: [{ startQuest: 'q_willowrun_wheel' }] },
        { text: 'Not just yet.' },
      ],
    },
    wheel_busy: { speaker: 'Millwright Hazel', text: 'The weir is down the river. Old Mudgut rolls when he is cross, so stand clear. The lever is on the sluice.' },
    lightning_offer: {
      speaker: 'Millwright Hazel',
      text: 'Do you hear that? The wheel turns! Slow, but it turns. A wheel is only half a mill. The other half is the copper rod on the roof.',
      next: 'lightning_offer2',
    },
    lightning_offer2: {
      speaker: 'Millwright Hazel',
      text: 'It has caught no lightning in a year. The Spark Hares hoard it, and their king keeps the best. Bring me a jar of his sparks.',
      choices: [
        { text: "I'll catch some.", do: [{ startQuest: 'q_willowrun_lightning' }] },
        { text: 'Later.' },
      ],
    },
    lightning_busy: { speaker: 'Millwright Hazel', text: 'The Hare King lives on the birch knolls. He leaps and he calls down sparks. Keep the jar tight, and your hat tighter.' },
    waiting: { speaker: 'Millwright Hazel', text: 'The rod hums! It does not do that for nothing. Fern is up at the storm stone. She has been waiting for this since I was small.' },
    after_storm: { speaker: 'Millwright Hazel', text: 'Rain on the roof, and the wheel turning, and my brother shouting about it from the next valley. Best day in a year.' },
  },
},
```

### Granny Fern (`granny_fern`)

```ts
granny_fern: {
  id: 'granny_fern',
  entry: [
    { if: [{ quest: 'q_willowrun_first_storm', status: 'complete' }, { not: { flag: 'verse.storms' } }], node: 'verse_sung' },
    { if: [{ quest: 'q_willowrun_first_storm', status: 'complete' }], node: 'after' },
    { if: [{ quest: 'q_willowrun_first_storm', status: 'active' }], node: 'storm_busy' },
    { if: [{ quest: 'q_willowrun_first_storm', status: 'available' }], node: 'storm_offer' },
    { if: [{ quest: 'q_willowrun_wilting_season', status: 'complete' }], node: 'waiting' },
    { if: [{ quest: 'q_willowrun_wilting_season', status: 'active' }], node: 'wilting_busy' },
    { node: 'offer' },
  ],
  nodes: {
    offer: {
      speaker: 'Granny Fern',
      text: 'Ah, little sprout. Come closer, my ears jingle louder than I hear. The fields are wilting, and no storm has crossed this valley in a year.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Granny Fern',
      text: 'Beetles in the barn, rot in the furrows. See if the seed chest is still safe. Then tell Doctor Sprig what you saw.',
      choices: [
        { text: "I'll look at the fields.", do: [{ startQuest: 'q_willowrun_wilting_season' }] },
        { text: 'Let me think.' },
      ],
    },
    wilting_busy: { speaker: 'Granny Fern', text: 'Seed chest first, then Sprig. Do not stand in the rot patches. They bite through boots.' },
    waiting: { speaker: 'Granny Fern', text: 'Sprig and Hazel are on the trail of it. Rot, and rust, and no rain. It is one trouble wearing three hats.' },
    storm_offer: {
      speaker: 'Granny Fern',
      text: 'The rod on the mill hums, and I hear it up here. There is a stone on the hilltop that used to call the storms. It is time it did again.',
      next: 'storm_offer2',
    },
    storm_offer2: {
      speaker: 'Granny Fern',
      text: 'The Hollow Scarecrow carries the last of the lightning, caged in its chest. Bring it to the stone, and let the sky sing.',
      choices: [
        { text: "I'll bring it.", do: [{ startQuest: 'q_willowrun_first_storm' }] },
        { text: 'Not yet.' },
      ],
    },
    storm_busy: { speaker: 'Granny Fern', text: 'The stone is on the hilltop. The Scarecrow lets out his lightning in lines. Do not stand in the line.' },
    verse_sung: {
      speaker: 'Granny Fern',
      text: 'Rain! On my face! I had forgotten how it feels. And listen, the stone is singing. I think it never stopped.',
      do: [{ setFlag: 'verse.storms' }],
      next: 'verse_sung2',
    },
    verse_sung2: {
      speaker: 'Granny Fern',
      text: 'Let the thunder come home again, to the field it forgot, and then the rain knows the road to go, when the sleeper does not know.',
      next: 'verse_sung3',
    },
    verse_sung3: {
      speaker: 'Granny Fern',
      text: 'My mother hummed it, and stopped there, and would not say why. I do not think she was afraid. I think she was keeping something safe.',
      next: 'verse_sung4',
    },
    verse_sung4: { speaker: 'Granny Fern', text: 'Take the rubbing, sprout. Take the shawl too. It is old, and it knows weather. Keep it dry.' },
    after: { speaker: 'Granny Fern', text: 'Hear that? Rain on the roof. I am going to sit here and be wet on purpose. Go on, you have a road to walk.' },
  },
},
```

### Doctor Sprig (`doctor_sprig`)

```ts
doctor_sprig: {
  id: 'doctor_sprig',
  entry: [
    { if: [{ quest: 'q_willowrun_first_storm', status: 'complete' }], node: 'after_storm' },
    { if: [{ quest: 'q_willowrun_samples', status: 'active', step: 2 }], node: 'samples_done' },
    { if: [{ quest: 'q_willowrun_samples', status: 'active' }], node: 'samples_busy' },
    { if: [{ quest: 'q_willowrun_samples', status: 'available' }], node: 'samples_offer' },
    { if: [{ quest: 'q_willowrun_wilting_season', status: 'active', step: 2 }], node: 'wilting_report' },
    { if: [{ quest: 'q_willowrun_samples', status: 'complete' }], node: 'after' },
    { node: 'early' },
  ],
  nodes: {
    early: { speaker: 'Doctor Sprig', text: 'Mind the jars. And your boots. Rot sticks to everything, and it does not wash off with kind words.' },
    wilting_report: {
      speaker: 'Doctor Sprig',
      text: 'Beetles in the seed barn? And the chest is safe? Splendid, splendid. Fern was right to send you. She is always right, which is tiresome.',
      next: 'samples_offer',
    },
    samples_offer: {
      speaker: 'Doctor Sprig',
      text: 'I need samples. A shell from the beetle nest in the furrows, and a handful of straw from an empty scarecrow post among the Husks.',
      choices: [
        { text: "I'll gather them.", do: [{ startQuest: 'q_willowrun_samples' }] },
        { text: 'Give me a moment.' },
      ],
    },
    samples_busy: { speaker: 'Doctor Sprig', text: 'Shell from the nest, straw from a bare post. The Husks stand still until you come close. Do not come close. Grab and go.' },
    samples_done: {
      speaker: 'Doctor Sprig',
      text: 'Hm. The shell is rotten from the inside. The straw is not rotten, it is dry. Fascinating. Dry and rotten, on one field.',
      next: 'samples_done2',
    },
    samples_done2: {
      speaker: 'Doctor Sprig',
      text: 'This rot grows where a storm should have been. Take it to Hazel at the mill. If anyone can make water move, it is her.',
    },
    after: { speaker: 'Doctor Sprig', text: 'Hazel has my findings. I have a headache. Both are signs that science is going well.' },
    after_storm: { speaker: 'Doctor Sprig', text: 'It rained, and the rot is already green at the edges! I have forty new jars to label. Best problem I have had.' },
  },
},
```

### Shepherd Bo (`shepherd_bo`)

```ts
shepherd_bo: {
  id: 'shepherd_bo',
  entry: [
    { if: [{ quest: 'q_willowrun_bos_flock', status: 'complete' }], node: 'after' },
    { if: [{ quest: 'q_willowrun_bos_flock', status: 'active' }], node: 'busy' },
    { node: 'offer' },
  ],
  nodes: {
    offer: {
      speaker: 'Shepherd Bo',
      text: 'Hm? Oh. Sproto. I was not asleep. I was resting my eyes. One at a time. Anyway, four of the lambs are gone.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Shepherd Bo',
      text: 'They wandered into the birch knolls. The scarecrows there stare at me, and I do not like it. The turnip ones move when I blink.',
      choices: [
        { text: "I'll bring them home.", do: [{ startQuest: 'q_willowrun_bos_flock' }] },
        { text: 'Sorry, not now.' },
      ],
    },
    busy: { speaker: 'Shepherd Bo', text: 'Four lambs, in the birch knolls. Each one stands near a scarecrow, for comfort. Mind the turnips. Do not blink.' },
    after: { speaker: 'Shepherd Bo', text: 'Four lambs, all counted twice. Count again if you do not believe me. It helps me nod off. Rest. I mean, rest my eyes.' },
  },
},
```

### Ferryman Lute (`ferryman_lute`)

```ts
ferryman_lute: {
  id: 'ferryman_lute',
  entry: [
    { if: [{ quest: 'q_willowrun_ferrymans_toll', status: 'complete' }], node: 'after' },
    { if: [{ quest: 'q_willowrun_ferrymans_toll', status: 'active' }], node: 'busy' },
    { node: 'offer' },
  ],
  nodes: {
    offer: {
      speaker: 'Ferryman Lute',
      text: 'The ferry does not cross. The pole is in the crate, and the crate is at the ford. The ford has Mudbacks. Mudbacks have opinions.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Ferryman Lute',
      text: 'Fetch the rope crate, and the ferry runs again. You ride free, and so does everyone, for good.',
      choices: [
        { text: "I'll get your crate.", do: [{ startQuest: 'q_willowrun_ferrymans_toll' }] },
        { text: 'Another time.' },
      ],
    },
    busy: { speaker: 'Ferryman Lute', text: 'The rope crate is at the ford, past the reeds. Mud slows you. Chill makes it brittle. Then the ferry is yours to cast off.' },
    after: { speaker: 'Ferryman Lute', text: 'The river is quiet and the ropes are taut. Step aboard whenever you like. Saves the long walk round.' },
  },
},
```

## Quests

| Quest id | Title | Giver | Kind | Steps (quest-log text, one line each) |
|---|---|---|---|---|
| `q_willowrun_wilting_season` | Wilting Season | Granny Fern | main 1 | 1. Walk out to the blighted fields. 2. Open the seed chest in the barn the Blight Beetles have overrun. 3. Tell Doctor Sprig what you saw. |
| `q_willowrun_samples` | Samples | Doctor Sprig | main 2 | 1. Take a Blight Shell from the beetle nest in the furrows. 2. Take Husk Straw from an empty scarecrow post among the Husks. 3. Bring the samples to Doctor Sprig. |
| `q_willowrun_wheel` | The Wheel Without Water | Millwright Hazel | main 3 | 1. Go to the weir. 2. Take the Weir Key that Old Mudgut swallowed. 3. Pull the sluice lever. |
| `q_willowrun_lightning` | Catch the Lightning | Millwright Hazel | main 4 | 1. Take the Storm Spark Jar from the Hare King on the birch knolls. 2. Fix the jar to the mill's lightning rod. |
| `q_willowrun_first_storm` | The First Storm in a Year | Granny Fern | main 5 | 1. Climb to the storm stone on the hilltop. 2. Take the Caged Lightning from the Hollow Scarecrow. 3. Give the lightning to the storm stone. |
| `q_willowrun_bos_flock` | Bo's Flock | Shepherd Bo | side | 1. Find the four lost lambs in the birch knolls, each among Scarecrow Husks. |
| `q_willowrun_ferrymans_toll` | The Ferryman's Toll | Ferryman Lute | side | 1. Open the rope crate at the ford among the Mudbacks. 2. Cast off the ferry. |

Rewards (from the spec, for the quest data): `q_willowrun_first_storm` gives XP, Sprouts, `itm_verse_of_storms` and `itm_ferns_rain_shawl`. `q_willowrun_bos_flock` gives `itm_wool_charm`. `q_willowrun_ferrymans_toll` gives Sprouts, and the ferry becomes a river shortcut. The Verse of Storms text is sung by Fern on the first talk after the quest completes. That node sets the flag `verse.storms` (once), and the same flag keeps the song from repeating. The Pacha trial of Storms reads `verse.storms`.

## New ids

- Dialogue graph / npc ids (spec has only the asset ids `npc_*`; existing convention is graph id = npc id, model = `npc_*`): `hazel`, `granny_fern`, `doctor_sprig`, `shepherd_bo`, `ferryman_lute`.
- Quest ids: `q_willowrun_wilting_season`, `q_willowrun_samples`, `q_willowrun_wheel`, `q_willowrun_lightning`, `q_willowrun_first_storm`, `q_willowrun_bos_flock`, `q_willowrun_ferrymans_toll`.
- Flag: `verse.storms` (set in Fern's `verse_sung`; read by pacha.md).
- Talk-step target nodes: `doctor_sprig`: `wilting_report` (ends `q_willowrun_wilting_season`), `samples_done` (ends `q_willowrun_samples`).
- Draft verse text (not in the spec), four lines in the same metre as the other three verses: "Let the thunder come home again, / to the field it forgot, and then / the rain knows the road to go, / when the sleeper does not know."

## Open points

1. Quest steps in the spec that read `spawnUnique` then `collect` are merged here into one quest-log line ("Take the X from the boss"). The boss spawn is the step's `onStart` in the quest data.
2. The spec ends Catch the Lightning, The First Storm in a Year, Bo's Flock and The Ferryman's Toll on an `interact` with no `talk`. So the Verse of Storms is sung on the next talk with Fern (flagged), and Bo and Lute thank the player on the next talk. If the owner prefers a talk step at the end, `verse_sung` can become a step-done node.
3. The verse is a draft that shares the shape of the other three verses: four lines, two rhymed couplets ("again / then", "go / know"). It hints that the older generation stopped singing on purpose, as §2.2 says. It never names the Unsung or Pacha.
4. The Spark Hare is "dream-touched" and no line explains that yet, to keep the Dreamer's Path reveal intact. Hazel mentions her brother but never speaks for him; Miller Pepe's own lines are untouched.
5. Graph ids differ from the spec's `npc_*` asset ids on purpose. Existing graphs and npcs use `miller_pepe` for the model `npc_miller`.
6. Hazel's `wheel_offer` has no hard prerequisite in dialogue. Gate it in the quest data on `q_willowrun_samples` being complete, so a player who meets her first is sent to Sprig (`early`).
7. Lute's offer pays the toll "for good": the spec says the ferry becomes a permanent shortcut, so confirm that is meant to be permanent.
