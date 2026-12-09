# Dialogue draft: The Frostspine, "The Lost Climbers"

Covers: expansion plan §2 (the Verse of Frost opens the Rimepetal Mire trial), §5 intro, §5.4 (The Frostspine), §10.6 (ids).
Draft names are kept (implementation plan §1, owner decision 4). Pending the owner's batch review.

Conventions:
- Graph ids are the npc ids without the `npc_` prefix (as `farmer_broccoli` is), for example `guide_hollis` for `npc_guide_hollis`. `npc_old_flint` becomes `old_flint`.
- Quest rewards are in the quest definition, not in the dialogue (as in `q_pumpkins`). Dialogue only starts quests and sets flags.
- A step marked "talk node" is the `talk` objective's `node`, so it names the node that completes the step.
- Spawns (`spawnUnique`) and the verse item are triggered by the quest steps and the singing ice, not by dialogue (see Open points).
- Every `text` is 150 characters or fewer.
- No quest asks for a kill count. Each fight is for an item: Juno's Frozen Locket (the Choir Wraith) and the Heart of Hoarfrost (Old Hoarfrost).

## Characters

### Guide Hollis (hub; Quest 1 and the side quest "Hollis's Old Route")

```ts
const guide_hollis: DialogueGraph = {
  id: 'guide_hollis',
  entry: [
    { if: [{ quest: 'q_frost_up_the_trail', status: 'active', step: 0 }], node: 'q1_busy_meadow' },
    { if: [{ quest: 'q_frost_up_the_trail', status: 'active' }], node: 'q1_busy' },
    { if: [{ quest: 'q_frost_hollis_route', status: 'active' }], node: 'route_busy' },
    { if: [{ quest: 'q_frost_hollis_route', status: 'complete' }], node: 'after_route' },
    { if: [{ quest: 'q_frost_up_the_trail', status: 'complete' }, { quest: 'q_frost_hollis_route', status: 'available' }], node: 'route_offer' },
    { node: 'q1_offer' },
  ],
  nodes: {
    q1_offer: {
      speaker: 'Guide Hollis',
      text: 'Three climbers went up a week ago. None came down. I know every rope on this mountain, and I do not like what it is not telling me.',
      next: 'q1_offer2',
    },
    q1_offer2: {
      speaker: 'Guide Hollis',
      text: 'Go up the trail to Tarnhollow. Marrow keeps the inn, and she hears everything. Tell her I sent you.',
      choices: [
        { text: 'I will find them.', do: [{ startQuest: 'q_frost_up_the_trail' }] },
        { text: 'Tell me more first.', next: 'q1_more' },
        { text: 'Not just yet.' },
      ],
    },
    q1_more: {
      speaker: 'Guide Hollis',
      text: 'Quiet, since the Drake fell. Quiet enough that climbers started to hear the ice sing. That is when it got worse.',
      next: 'q1_offer2',
    },
    q1_busy_meadow: {
      speaker: 'Guide Hollis',
      text: 'Keep to the trail. The meadow is the easy part. Past it, the snow starts to have opinions.',
    },
    q1_busy: {
      speaker: 'Guide Hollis',
      text: 'Tarnhollow is up the trail, a long walk. Look for the smoke. Marrow always has the chimney going.',
    },
    route_offer: {
      speaker: 'Guide Hollis',
      text: 'You walk like someone who listens to the ground. Good. Four cairns on the high ridges mark my old route. I have not walked it in years.',
      next: 'route_offer2',
    },
    route_offer2: {
      speaker: 'Guide Hollis',
      text: 'Check each one. I left a cache under the last. If the cairns are still standing, the route is still good.',
      choices: [
        { text: 'I will walk it for you.', do: [{ startQuest: 'q_frost_hollis_route' }] },
        { text: 'Maybe later.' },
      ],
    },
    route_busy: {
      speaker: 'Guide Hollis',
      text: 'Four cairns, high up. Stay on the ridge and keep the wind on your left. The cache is under the last one.',
    },
    after_route: {
      speaker: 'Guide Hollis',
      text: 'You walked my old route and came back with your fingers. That puts you ahead of most.',
    },
  },
};
```

### Innkeeper Marrow (Quest 2, and the close of Quest 1)

```ts
const innkeeper_marrow: DialogueGraph = {
  id: 'innkeeper_marrow',
  entry: [
    { if: [{ quest: 'q_frost_the_frozen_song', status: 'complete' }], node: 'after_song' },
    { if: [{ quest: 'q_frost_tracks_in_snow', status: 'complete' }], node: 'after' },
    { if: [{ quest: 'q_frost_tracks_in_snow', status: 'active', step: 1 }], node: 'q2_done' },
    { if: [{ quest: 'q_frost_tracks_in_snow', status: 'active' }], node: 'q2_busy' },
    { if: [{ quest: 'q_frost_up_the_trail', status: 'active', step: 2 }], node: 'q1_done' },
    { if: [{ questDone: 'q_frost_up_the_trail' }, { quest: 'q_frost_tracks_in_snow', status: 'available' }], node: 'q2_offer' },
    { node: 'early' },
  ],
  nodes: {
    early: {
      speaker: 'Innkeeper Marrow',
      text: 'Sit, sit. Soup is on, and so is the kettle. Guide Hollis sends me all her strays. You look like one of her good ones.',
    },
    q1_done: {
      speaker: 'Innkeeper Marrow',
      text: 'Hollis sent you? Then you are here about the climbers. Bless her. She would climb it herself, and her knees say no.',
      next: 'q1_done2',
    },
    q1_done2: {
      speaker: 'Innkeeper Marrow',
      text: 'Three of them signed my book and went up. One was a girl called Juno. Orange coat. She ate three bowls and laughed at all my jokes.',
      next: 'q2_offer',
    },
    q2_offer: {
      speaker: 'Innkeeper Marrow',
      text: 'The snowburrows have been digging up the lower slope. Climbers drop their packs when something bursts out from under them. Find them.',
      next: 'q2_offer2',
    },
    q2_offer2: {
      speaker: 'Innkeeper Marrow',
      text: 'Three packs, if I count right. One should have Juno\'s journal. She writes everything down. Will you look?',
      choices: [
        { text: 'I will search the slope.', do: [{ startQuest: 'q_frost_tracks_in_snow' }] },
        { text: 'After some soup.' },
      ],
    },
    q2_busy: {
      speaker: 'Innkeeper Marrow',
      text: 'Three packs, in the snowburrow ground. Watch the snow for little cracks. That is the moment before the digging.',
    },
    q2_done: {
      speaker: 'Innkeeper Marrow',
      text: 'Her journal! Let me see. Stiff as a board. "The ice sings near the Eyrie at dusk. I will go and listen."',
      next: 'q2_done2',
    },
    q2_done2: {
      speaker: 'Innkeeper Marrow',
      text: 'Of course she did. Old Flint watches the high ridge from the Ruined Watch. He will want to see this. And eat something first.',
      do: [{ setFlag: 'dialogue.q_frost_tracks_in_snow.done' }],
    },
    after: {
      speaker: 'Innkeeper Marrow',
      text: 'Flint is at the Ruined Watch, up the ridge. Take a roll for the road. Do not argue, it is already in your pack.',
    },
    after_song: {
      speaker: 'Innkeeper Marrow',
      text: 'Juno and her friends are back, all three, and ate me out of stew. Best week the inn has had. Sit. You are family now.',
    },
  },
};
```

### Climber Juno (Quests 4 and 5)

```ts
const climber_juno: DialogueGraph = {
  id: 'climber_juno',
  entry: [
    { if: [{ quest: 'q_frost_the_frozen_song', status: 'active', step: 3 }], node: 'q5_done' },
    { if: [{ quest: 'q_frost_the_frozen_song', status: 'active', step: 2 }], node: 'q5_busy_ice' },
    { if: [{ quest: 'q_frost_the_frozen_song', status: 'active' }], node: 'q5_busy' },
    { if: [{ quest: 'q_frost_the_frozen_song', status: 'complete' }], node: 'after' },
    { if: [{ questDone: 'q_frost_voices_on_ridge' }, { quest: 'q_frost_the_frozen_song', status: 'available' }], node: 'q5_offer' },
    { if: [{ quest: 'q_frost_voices_on_ridge', status: 'active', step: 2 }], node: 'q4_done' },
    { if: [{ quest: 'q_frost_voices_on_ridge', status: 'active' }], node: 'q4_busy' },
    { node: 'meet' },
  ],
  nodes: {
    meet: {
      speaker: 'Climber Juno',
      text: 'Hm hm hm... oh! Sorry. Please stay back from the ledge. It sings louder near the edge. Louder, and nearer.',
    },
    q4_busy: {
      speaker: 'Climber Juno',
      text: 'It took my locket. Three faces, three voices, all at once. Silence one voice at a time. They cannot sing the same note twice.',
    },
    q4_done: {
      speaker: 'Climber Juno',
      text: 'My locket! My grandmother is in that. I thought I had lost her, and the song ate everything else.',
      next: 'q4_done2',
    },
    q4_done2: {
      speaker: 'Climber Juno',
      text: 'Hm hm hm... Sorry. I keep humming it. I never learned this tune. It just lives in my head, like a splinter.',
      next: 'q4_done3',
    },
    q4_done3: {
      speaker: 'Climber Juno',
      text: 'My friends are asleep in the tent. They heard it first, and it slowed them. They will not wake while the song goes on.',
      do: [{ setFlag: 'dialogue.q_frost_voices_on_ridge.done' }],
      next: 'q5_offer',
    },
    q5_offer: {
      speaker: 'Climber Juno',
      text: 'The singing ice is down past the gorge saddle. Something huge sleeps beside it. It keeps a blue heart that hums along.',
      next: 'q5_offer2',
    },
    q5_offer2: {
      speaker: 'Climber Juno',
      text: 'Take its heart, and the ice will quiet. Then maybe the tune will leave my head. Will you go? I would come, but my legs are still ice.',
      choices: [
        { text: 'I will end the song.', do: [{ startQuest: 'q_frost_the_frozen_song' }] },
        { text: 'Let me rest first.' },
      ],
    },
    q5_busy: {
      speaker: 'Climber Juno',
      text: 'Down to the gorge saddle. Hug the wall, and stay off the frost patches. The giant\'s slams leave them behind.',
    },
    q5_busy_ice: {
      speaker: 'Climber Juno',
      text: 'The heart is yours? I can hear it from here. Go to the singing ice. Let it hear the heart. Then let it be quiet.',
    },
    q5_done: {
      speaker: 'Climber Juno',
      text: 'It stopped. The tune stopped. It is so quiet in my head, I miss it a little. Is that strange?',
      next: 'q5_done2',
    },
    q5_done2: {
      speaker: 'Climber Juno',
      text: 'Now I know where I learned it. It is a verse, the Verse of Frost. Where the ice sings, hum it low. Frost keeps what the fire lets go.',
      next: 'q5_done3',
    },
    q5_done3: {
      speaker: 'Climber Juno',
      text: 'Sleep the song beneath the snow, and wake it when the warm winds blow. Keep it for me. Take these, too. They never slipped on me.',
      do: [{ setFlag: 'dialogue.q_frost_the_frozen_song.done' }, { setFlag: 'verse.frost' }],
    },
    after: {
      speaker: 'Climber Juno',
      text: 'My friends woke at dusk, hungry and cross. Marrow is feeding them. I am taking the long way down. With ropes. Many ropes.',
    },
  },
};
```

### Old Watcher Flint (Quests 3 and 4)

```ts
const old_flint: DialogueGraph = {
  id: 'old_flint',
  entry: [
    { if: [{ quest: 'q_frost_voices_on_ridge', status: 'complete' }], node: 'after' },
    { if: [{ quest: 'q_frost_voices_on_ridge', status: 'active' }], node: 'q4_busy' },
    { if: [{ questDone: 'q_frost_watch_fire' }, { quest: 'q_frost_voices_on_ridge', status: 'available' }], node: 'q4_offer' },
    { if: [{ quest: 'q_frost_watch_fire', status: 'active' }], node: 'q3_busy' },
    { if: [{ questDone: 'q_frost_tracks_in_snow' }, { quest: 'q_frost_watch_fire', status: 'available' }], node: 'q3_offer' },
    { node: 'early' },
  ],
  nodes: {
    early: {
      speaker: 'Old Watcher Flint',
      text: 'Hm. Another climber. I have watched this ridge fifty years, and it has never once said thank you.',
    },
    q3_offer: {
      speaker: 'Old Watcher Flint',
      text: 'Juno\'s journal, eh? Dusk, near the Eyrie. Aye. I saw a light up there three nights ago, and I could not reach it.',
      next: 'q3_offer2',
    },
    q3_offer2: {
      speaker: 'Old Watcher Flint',
      text: 'The Ruined Watch has a signal fire. Wood is in the cache, but the Rime Hawks have made it their nest. Light the fire. Then you will see.',
      choices: [
        { text: 'I will light it.', do: [{ startQuest: 'q_frost_watch_fire' }] },
        { text: 'Not yet.' },
      ],
    },
    q3_busy: {
      speaker: 'Old Watcher Flint',
      text: 'Hawks dive in a straight line. Always have. Wait for the shriek, step aside, and light your fire.',
    },
    q4_offer: {
      speaker: 'Old Watcher Flint',
      text: 'Fire is lit. Aye, I see it. And I see the Eyrie light, too. Someone is up there, alive.',
      next: 'q4_offer2',
    },
    q4_offer2: {
      speaker: 'Old Watcher Flint',
      text: 'But the ridge is full of voices, three at a time. That is no wind. Go gently, and bring them home. Bring yourself home, too.',
      choices: [
        { text: 'I will climb to the Eyrie.', do: [{ startQuest: 'q_frost_voices_on_ridge' }] },
        { text: 'Give me a moment.' },
      ],
    },
    q4_busy: {
      speaker: 'Old Watcher Flint',
      text: 'The Eyrie shelf. Climb along the ridge. If you hear one voice, there are two more. Keep the wind in your face.',
    },
    after: {
      speaker: 'Old Watcher Flint',
      text: 'The ridge has been quiet since you went up. I do not trust a quiet ridge. But it is a better quiet than the old one.',
    },
  },
};
```

### Cook Pottage (side quest "Firewood for Tarnhollow")

```ts
const cook_pottage: DialogueGraph = {
  id: 'cook_pottage',
  entry: [
    { if: [{ quest: 'q_frost_firewood', status: 'active', step: 1 }], node: 'done' },
    { if: [{ quest: 'q_frost_firewood', status: 'active' }], node: 'busy' },
    { if: [{ quest: 'q_frost_firewood', status: 'complete' }], node: 'after' },
    { node: 'offer' },
  ],
  nodes: {
    offer: {
      speaker: 'Cook Pottage',
      text: 'Oh, thank goodness. A pair of arms! The stew is two logs from burning dry, and Marrow has gone out for turnips.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Cook Pottage',
      text: 'Five woodpiles on the forest climb. The hawks think they are theirs. Bring me the wood, and I will make you something warm.',
      choices: [
        { text: 'Five woodpiles, coming up.', do: [{ startQuest: 'q_frost_firewood' }] },
        { text: 'Later, perhaps.' },
      ],
    },
    busy: {
      speaker: 'Cook Pottage',
      text: 'Five woodpiles on the forest climb. Watch the sky, dear. The hawks do not share.',
    },
    done: {
      speaker: 'Cook Pottage',
      text: 'Five! And all dry! The stew is saved. Marrow will weep with joy, and then ask what took so long.',
      next: 'done2',
    },
    done2: {
      speaker: 'Cook Pottage',
      text: 'Take a bowl, Tarnhollow stew. It sticks to the ribs and a little to the elbows. Mind your sleeves.',
      do: [{ setFlag: 'dialogue.q_frost_firewood.done' }],
    },
    after: {
      speaker: 'Cook Pottage',
      text: 'The kettle sings, the stew sings, and the mountain, thankfully, does not. Not here. Another bowl?',
    },
  },
};
```

## Quests

| Quest id | Title | Giver | Kind |
|---|---|---|---|
| `q_frost_up_the_trail` | Up the Frost Trail | `guide_hollis` | main 1 |
| `q_frost_tracks_in_snow` | Tracks in the Snow | `innkeeper_marrow` | main 2 |
| `q_frost_watch_fire` | The Watch Fire | `old_flint` | main 3 |
| `q_frost_voices_on_ridge` | Voices on the Ridge | `old_flint` | main 4 |
| `q_frost_the_frozen_song` | The Frozen Song | `climber_juno` | main 5 |
| `q_frost_firewood` | Firewood for Tarnhollow | `cook_pottage` | side |
| `q_frost_hollis_route` | Hollis's Old Route | `guide_hollis` | side |

Quest-log step text (step index is the number in the first column; "talk node" is the node that completes a `talk` step):

| Quest | # | Quest-log text | Objective | Talk node |
|---|---|---|---|---|
| Up the Frost Trail | 0 | Climb to the Lowpine Meadow. | `reach` | |
| Up the Frost Trail | 1 | Follow the trail to Tarnhollow. | `reach` | |
| Up the Frost Trail | 2 | Talk to Innkeeper Marrow about the lost climbers. | `talk` | `q1_done` |
| Tracks in the Snow | 0 | Search the 3 abandoned packs on the snowburrow slope for Juno's Journal. | `interact` ×3, `collect` `itm_junos_journal` | |
| Tracks in the Snow | 1 | Show Juno's Journal to Innkeeper Marrow. | `talk` | `q2_done` |
| The Watch Fire | 0 | Find the firewood cache in the Ruined Watch. The Rime Hawks nest there. | `interact` cache | |
| The Watch Fire | 1 | Light the signal fire at the top of the Watch. | `interact` signal fire | |
| Voices on the Ridge | 0 | Climb to the Eyrie shelf. | `reach` | |
| Voices on the Ridge | 1 | Take Juno's Frozen Locket back from the Choir Wraith. | `collect` `itm_frozen_locket` | |
| Voices on the Ridge | 2 | Return the locket to Climber Juno. | `talk` | `q4_done` |
| The Frozen Song | 0 | Go down to the gorge saddle. | `reach` | |
| The Frozen Song | 1 | Take the Heart of Hoarfrost from Old Hoarfrost. | `collect` `itm_heart_of_hoarfrost` | |
| The Frozen Song | 2 | Bring the Heart of Hoarfrost to the singing ice. | `interact` singing ice | |
| The Frozen Song | 3 | Tell Climber Juno the song has stopped. | `talk` | `q5_done` |
| Firewood for Tarnhollow | 0 | Gather 5 woodpiles on the forest climb, under the Rime Hawks. | `interact` ×5 | |
| Firewood for Tarnhollow | 1 | Bring the firewood to Cook Pottage. | `talk` | `done` |
| Hollis's Old Route | 0 | Check the 4 cairns on Hollis's old route along the high ridges. | `reach` ×4 | |
| Hollis's Old Route | 1 | Open the cairn cache under the last cairn. | `interact` cache | |

Rewards (set in the quest definitions): The Frozen Song gives XP, Sprouts and Juno's Crampons (`itm_junos_crampons`); Firewood for Tarnhollow gives Tarnhollow stew (`itm_tarnhollow_stew`); Hollis's Old Route gives XP and turns the cairns into map pins.

## New ids

Graphs (npc ids without the prefix): `guide_hollis`, `innkeeper_marrow`, `climber_juno`, `old_flint`, `cook_pottage`.

Quests: `q_frost_up_the_trail`, `q_frost_tracks_in_snow`, `q_frost_watch_fire`, `q_frost_voices_on_ridge`, `q_frost_the_frozen_song`, `q_frost_firewood`, `q_frost_hollis_route`.

Flags set by dialogue: `verse.frost` (Juno's `q5_done3`, where the verse is delivered; read by pacha.md), `dialogue.q_frost_tracks_in_snow.done`, `dialogue.q_frost_voices_on_ridge.done`, `dialogue.q_frost_the_frozen_song.done`, `dialogue.q_frost_firewood.done`. Nothing reads the `.done` flags yet; they are there for later entry rules.

Spec ids used as given: `itm_junos_journal`, `itm_frozen_locket`, `itm_heart_of_hoarfrost`, `itm_verse_of_frost`, `itm_junos_crampons`, `itm_tarnhollow_stew`, and the `mon_*`, `bld_*` and `prop_*` ids.

## Open points

1. **Hollis's hub is the Lowpine Meadow, and Quest 1 step 0 is "reach the Lowpine Meadow".** If Hollis stands inside the meadow trigger, the step finishes the moment the quest starts. Put the trigger at the meadow's far edge, or drop the step. The dialogue says only "keep to the trail", so it works either way.
2. **Added talk steps.** The spec ends Quest 2 on the journal and Quest 5 on the singing ice. I added a closing `talk` step to each (Marrow, then Juno) so the giver can react, and Juno's last nodes recite the Verse of Frost. Quest 3 has no closing talk, so Flint's next offer (Quest 4) is his reaction. Drop the talk steps if the quests should end at the object.
3. **Journal in the same step as the packs.** Quest 2's `interact` ×3 and `collect` journal are one step, since the journal is in the last pack.
4. **Spawns are not in the dialogue.** `spawnUnique` for the Choir Wraith (on reaching the Eyrie shelf) and Old Hoarfrost (on reaching the gorge saddle) belongs to the quest steps. The dialogue only gives the warning.
5. **The other two climbers.** The spec says three went up and names only Juno. I made the other two alive and asleep in the Eyrie tent, slowed by the wraith's song, and awake when the song stops (Juno's `after` and Marrow's `after_song`). They have no model or lines. If the owner wants them lost, rewrite those two nodes.
6. **Juno's tune.** The spec says she hums a tune nobody taught her. I tied it to the Verse of Frost, which she half-remembers once the song ends. No dream-touch is stated for her.
7. **The verse text is invented.** The spec names the Verse of Frost but gives no words. I wrote four lines in the "Harvests rhyme" register. The other three verses now echo this shape: four lines, two rhymed couplets, seven or eight syllables a line.
8. **Where the verse item comes from.** `itm_verse_of_frost` is given by the singing-ice `interact`, not the dialogue. Juno reads it aloud afterwards.
9. **When "Hollis's Old Route" opens.** The spec does not say. I made it available once Quest 1 is done (Hollis offers it in `route_offer`). It has no closing talk, so Hollis's `after_route` is only the reaction on the next visit.
10. **Hollis and the route cache.** The spec's rewards (XP and map pins) are given on completion, with no line for a giver reaction beyond `after_route`.
