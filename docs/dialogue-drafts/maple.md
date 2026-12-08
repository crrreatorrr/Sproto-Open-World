# Dialogue draft: The Maple Terraces, "Lanterns of the Long Night"

Covers: expansion plan §2 (the Verse of Embers opens the Emberbloom Fields trial), §5 intro, §5.3 (The Maple Terraces), §10.5 (ids).
Draft names are kept (implementation plan §1, owner decision 4). Pending the owner's batch review.

Conventions:
- Graph ids are the npc ids without the `npc_` prefix (as `farmer_broccoli` is), for example `keeper_juniper` for `npc_keeper_juniper`.
- Quest rewards are in the quest definition, not in the dialogue (as in `q_pumpkins`). Dialogue only starts quests and sets flags.
- A step marked "talk node" is the `talk` objective's `node`, so it names the node that completes the step.
- Spawns (`spawnUnique`) and the verse item are triggered by the quest steps and the altar, not by dialogue (see Open points).
- Every `text` is 150 characters or fewer.
- No quest asks for a kill count. Each fight is for an item: the Temple Key, the Ember Wick, the Lion's Pearl.

## Characters

### Keeper Juniper (hub; Quests 1, 4 and 5)

```ts
const keeper_juniper: DialogueGraph = {
  id: 'keeper_juniper',
  entry: [
    { if: [{ quest: 'q_maple_light_kept_out', status: 'active', step: 1 }], node: 'q5_done' },
    { if: [{ quest: 'q_maple_light_kept_out', status: 'active' }], node: 'q5_busy' },
    { if: [{ quest: 'q_maple_light_kept_out', status: 'complete' }], node: 'after' },
    { if: [{ questDone: 'q_maple_pagoda_flame' }, { quest: 'q_maple_light_kept_out', status: 'available' }], node: 'q5_offer' },
    { if: [{ quest: 'q_maple_pagoda_flame', status: 'active', step: 2 }], node: 'q4_wick' },
    { if: [{ quest: 'q_maple_pagoda_flame', status: 'active' }], node: 'q4_busy' },
    { if: [{ questDone: 'q_maple_stalked_path' }, { quest: 'q_maple_pagoda_flame', status: 'available' }], node: 'q4_offer' },
    { if: [{ quest: 'q_maple_dark_terrace', status: 'active', step: 1 }], node: 'q1_done' },
    { if: [{ quest: 'q_maple_dark_terrace', status: 'active' }], node: 'q1_busy' },
    { if: [{ quest: 'q_maple_dark_terrace', status: 'complete' }], node: 'between' },
    { node: 'q1_offer' },
  ],
  nodes: {
    q1_offer: {
      speaker: 'Keeper Juniper',
      text: 'The terrace lanterns have burned since before the temple had a roof. Now the moths are snuffing them out, one by one.',
      next: 'q1_offer2',
    },
    q1_offer2: {
      speaker: 'Keeper Juniper',
      text: 'Nobody remembers why we keep them lit. Tradition is a very old kind of reason. Will you relight five on the lower terrace?',
      choices: [
        { text: 'I will light them.', do: [{ startQuest: 'q_maple_dark_terrace' }] },
        { text: 'Not just yet.' },
      ],
    },
    q1_busy: {
      speaker: 'Keeper Juniper',
      text: 'Five lanterns on the lower terrace. The moths dive at anyone carrying light, so carry it bravely.',
    },
    q1_done: {
      speaker: 'Keeper Juniper',
      text: 'Five flames, and they are staying lit. The terrace looks like itself again. Thank you.',
      next: 'q1_done2',
    },
    q1_done2: {
      speaker: 'Keeper Juniper',
      text: 'Ember is by the east pond. We are short of lamp oil, and the koi are sitting on what is left.',
      do: [{ setFlag: 'dialogue.q_maple_dark_terrace.done' }],
    },
    between: {
      speaker: 'Keeper Juniper',
      text: 'Ember will know the way. Mind the koi, though. They are prettier than they are friendly.',
    },
    q4_offer: {
      speaker: 'Keeper Juniper',
      text: 'The Stalker is beaten, and the stairs are lit. Now the great lantern on the pagoda terrace. Its flame went out first.',
      next: 'q4_offer2',
    },
    q4_offer2: {
      speaker: 'Keeper Juniper',
      text: 'A moth queen sleeps up there, fat on every light she has swallowed. Take the Ember Wick from her. It will relight the great lantern.',
      choices: [
        { text: 'I will go up.', do: [{ startQuest: 'q_maple_pagoda_flame' }] },
        { text: 'Let me rest first.' },
      ],
    },
    q4_busy: {
      speaker: 'Keeper Juniper',
      text: 'The great lantern is on the pagoda terrace. The queen swallows light, so stay near whatever is still lit.',
    },
    q4_wick: {
      speaker: 'Keeper Juniper',
      text: 'You have the Ember Wick! Do not let it go out on the walk. Set it in the great lantern, and the pagoda is ours again.',
    },
    q5_offer: {
      speaker: 'Keeper Juniper',
      text: 'The great lantern burns! I could see it from the gate. I have never seen it lit, and I have kept this temple for forty years.',
      next: 'q5_offer2',
    },
    q5_offer2: {
      speaker: 'Keeper Juniper',
      text: 'The scroll case in the temple has no key I know of. Perhaps the Stalker kept it for a reason. Try the Temple Key.',
      choices: [
        { text: 'I will open it.', do: [{ startQuest: 'q_maple_light_kept_out' }] },
        { text: 'In a moment.' },
      ],
    },
    q5_busy: {
      speaker: 'Keeper Juniper',
      text: 'The scroll altar is inside the temple. Use the Temple Key, and be gentle. The paper is older than the village.',
    },
    q5_done: {
      speaker: 'Keeper Juniper',
      text: 'So that is why. The lanterns were never for us. They keep the light of another world out of this one, a world that burns bright and wild.',
      next: 'q5_done2',
    },
    q5_done2: {
      speaker: 'Keeper Juniper',
      text: 'And here is the verse. The Verse of Embers. Listen. Light one lamp and light them all, the long night leans against the wall.',
      next: 'q5_done3',
    },
    q5_done3: {
      speaker: 'Keeper Juniper',
      text: 'Hold the flame and hold the door. What is lit is lit once more. Take it, Sproto. Where it opens, I think it is warm.',
      do: [{ setFlag: 'dialogue.q_maple_light_kept_out.done' }, { setFlag: 'verse.embers' }],
    },
    after: {
      speaker: 'Keeper Juniper',
      text: 'The lanterns burn all night, and the moths have gone back to being moths. Sit a while. The pagoda is lovely lit.',
    },
  },
};
```

### Lamplighter Ember (Quests 2 and 3)

```ts
const lamplighter_ember: DialogueGraph = {
  id: 'lamplighter_ember',
  entry: [
    { if: [{ quest: 'q_maple_stalked_path', status: 'active', step: 2 }], node: 'q3_done' },
    { if: [{ quest: 'q_maple_stalked_path', status: 'active', step: 1 }], node: 'q3_busy_key' },
    { if: [{ quest: 'q_maple_stalked_path', status: 'active' }], node: 'q3_busy_climb' },
    { if: [{ quest: 'q_maple_stalked_path', status: 'complete' }], node: 'after' },
    { if: [{ questDone: 'q_maple_koi_oil' }, { quest: 'q_maple_stalked_path', status: 'available' }], node: 'q3_offer' },
    { if: [{ quest: 'q_maple_koi_oil', status: 'active', step: 1 }], node: 'q2_done' },
    { if: [{ quest: 'q_maple_koi_oil', status: 'active' }], node: 'q2_busy' },
    { if: [{ questDone: 'q_maple_dark_terrace' }, { quest: 'q_maple_koi_oil', status: 'available' }], node: 'q2_offer' },
    { node: 'early' },
  ],
  nodes: {
    early: {
      speaker: 'Lamplighter Ember',
      text: 'Hello! Sorry, soot. Keeper Juniper wants the lower terrace lit first. Do that, then come find me. I have oil to hunt.',
    },
    q2_offer: {
      speaker: 'Lamplighter Ember',
      text: 'The terrace is lit! Mostly lit. We are nearly out of oil, and the best jar is in the koi-keeper\'s chest by the east pond.',
      next: 'q2_offer2',
    },
    q2_offer2: {
      speaker: 'Lamplighter Ember',
      text: 'The stone koi float over it, shooting slow beams. They never hurry. It is quite rude, really. Can you fetch the oil?',
      choices: [
        { text: 'Leave the koi to me.', do: [{ startQuest: 'q_maple_koi_oil' }] },
        { text: 'Give me a moment.' },
      ],
    },
    q2_busy: {
      speaker: 'Lamplighter Ember',
      text: 'The chest is on the east pond bank. Watch the beams. They are slow, but there are a lot of them.',
    },
    q2_done: {
      speaker: 'Lamplighter Ember',
      text: 'Koi Oil! It glows! Look, it is glowing in the jar. I did not know oil could look pleased with itself.',
      next: 'q2_done2',
    },
    q2_done2: {
      speaker: 'Lamplighter Ember',
      text: 'Now we can light the stair lanterns. Come and see me when you are ready for the climb.',
      do: [{ setFlag: 'dialogue.q_maple_koi_oil.done' }],
    },
    q3_offer: {
      speaker: 'Lamplighter Ember',
      text: 'Three lanterns on the climb to the pagoda, and the bamboo grove crowds the whole path. Something tall lives in there.',
      next: 'q3_offer2',
    },
    q3_offer2: {
      speaker: 'Lamplighter Ember',
      text: 'You will hear it before you see it. Light the three, and it will come for the light. It carries a temple key on a cord.',
      choices: [
        { text: 'I will light the stairs.', do: [{ startQuest: 'q_maple_stalked_path' }] },
        { text: 'Not yet.' },
      ],
    },
    q3_busy_climb: {
      speaker: 'Lamplighter Ember',
      text: 'Three lanterns up the stairs. If the bamboo goes quiet, that is when to worry.',
    },
    q3_busy_key: {
      speaker: 'Lamplighter Ember',
      text: 'It ran off with the key, did it? Rude. It will lunge between the stems. Listen for it, then dodge.',
    },
    q3_done: {
      speaker: 'Lamplighter Ember',
      text: 'The Temple Key! You took it from the Shadow itself! I only ever lit lamps, and I was scared of the bamboo anyway.',
      next: 'q3_done2',
    },
    q3_done2: {
      speaker: 'Lamplighter Ember',
      text: 'Take it to Keeper Juniper. The pagoda lantern is next. I will be right behind you. A little way behind. With oil.',
      do: [{ setFlag: 'dialogue.q_maple_stalked_path.done' }],
    },
    after: {
      speaker: 'Lamplighter Ember',
      text: 'Every stair lantern is lit and I did not lose a single one. Well. One. But I found it again.',
    },
  },
};
```

### Gardener Bonsai (side quest "Bonsai's Bamboo")

```ts
const gardener_bonsai: DialogueGraph = {
  id: 'gardener_bonsai',
  entry: [
    { if: [{ quest: 'q_maple_bonsai_bamboo', status: 'active', step: 1 }], node: 'done' },
    { if: [{ quest: 'q_maple_bonsai_bamboo', status: 'active' }], node: 'busy' },
    { if: [{ quest: 'q_maple_bonsai_bamboo', status: 'complete' }], node: 'after' },
    { node: 'offer' },
  ],
  nodes: {
    offer: {
      speaker: 'Gardener Bonsai',
      text: 'Farmer Broccoli is my cousin. She grows things big. I grow them right. Small, and well kept, and not eaten by Stalkers.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Gardener Bonsai',
      text: 'Six fresh bamboo shoots are coming up inside the Stalkers\' grove. I need them for a pie. Careful, they are watched.',
      choices: [
        { text: 'Six shoots, then.', do: [{ startQuest: 'q_maple_bonsai_bamboo' }] },
        { text: 'Another time.' },
      ],
    },
    busy: {
      speaker: 'Gardener Bonsai',
      text: 'Six shoots, deep in the grove. Pick them at the base. And do not step on the little ones.',
    },
    done: {
      speaker: 'Gardener Bonsai',
      text: 'Six! And not one bent. Cousin Broccoli would have brought twelve and called it a harvest. I prefer six.',
      next: 'done2',
    },
    done2: {
      speaker: 'Gardener Bonsai',
      text: 'Here, a bamboo pie. It heals a little better than the plain kind. I prune the crust myself.',
      do: [{ setFlag: 'dialogue.q_maple_bonsai_bamboo.done' }],
    },
    after: {
      speaker: 'Gardener Bonsai',
      text: 'The shoots are coming up neatly. Tell my cousin I said hello. Tell her nothing else.',
    },
  },
};
```

### Master Still (side quest "The Still Mind")

```ts
const master_still: DialogueGraph = {
  id: 'master_still',
  entry: [
    { if: [{ quest: 'q_maple_still_mind', status: 'active', step: 2 }], node: 'done' },
    { if: [{ quest: 'q_maple_still_mind', status: 'active', step: 1 }], node: 'busy_pearl' },
    { if: [{ quest: 'q_maple_still_mind', status: 'active' }], node: 'busy_lesson' },
    { if: [{ quest: 'q_maple_still_mind', status: 'complete' }], node: 'after' },
    { node: 'offer' },
  ],
  nodes: {
    offer: {
      speaker: 'Master Still',
      text: '...You move a great deal. Hm. The lion in the shrine court moves very little. It would make a good teacher.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Master Still',
      text: 'Turn three of its swipes aside. Slip five more by a hair. When you are calm enough, it will give up its pearl.',
      choices: [
        { text: 'I will learn from it.', do: [{ startQuest: 'q_maple_still_mind' }] },
        { text: 'I am not calm enough.' },
      ],
    },
    busy_lesson: {
      speaker: 'Master Still',
      text: 'Three parries. Five dodges, close ones. Do not strike first. Let the lion finish its thought.',
    },
    busy_pearl: {
      speaker: 'Master Still',
      text: 'The lesson is done. Now the pearl. Breathe out before you step in. It still wants to be held.',
    },
    done: {
      speaker: 'Master Still',
      text: 'You are quieter than you were. A little. Hm. Take this charm. It is a stone I sat beside for forty winters.',
      next: 'done2',
    },
    done2: {
      speaker: 'Master Still',
      text: 'It will not make you still. It will remind you that you can be. And the stamina comes back faster. That helps too.',
      do: [{ setFlag: 'dialogue.q_maple_still_mind.done' }],
    },
    after: {
      speaker: 'Master Still',
      text: '...Hm. You came back. Good. Sit. Say nothing. It is the hardest lesson, and I am still learning it.',
    },
  },
};
```

## Quests

| Quest id | Title | Giver | Kind |
|---|---|---|---|
| `q_maple_dark_terrace` | The Dark Terrace | `keeper_juniper` | main 1 |
| `q_maple_koi_oil` | Oil from the Ponds | `lamplighter_ember` | main 2 |
| `q_maple_stalked_path` | The Stalked Path | `lamplighter_ember` | main 3 |
| `q_maple_pagoda_flame` | The Pagoda Flame | `keeper_juniper` | main 4 |
| `q_maple_light_kept_out` | What the Light Kept Out | `keeper_juniper` | main 5 |
| `q_maple_bonsai_bamboo` | Bonsai's Bamboo | `gardener_bonsai` | side |
| `q_maple_still_mind` | The Still Mind | `master_still` | side |

Quest-log step text (step index is the number in the first column; "talk node" is the node that completes a `talk` step):

| Quest | # | Quest-log text | Objective | Talk node |
|---|---|---|---|---|
| The Dark Terrace | 0 | Relight the 5 lanterns on the lower terrace. The moths will snuff them out again. | `interact` ×5 | |
| The Dark Terrace | 1 | Tell Keeper Juniper the terrace is lit. | `talk` | `q1_done` |
| Oil from the Ponds | 0 | Open the koi-keeper's chest by the east pond and take the Koi Oil. The Stone Koi guard it. | `interact` chest, `collect` `itm_koi_oil` | |
| Oil from the Ponds | 1 | Bring the Koi Oil to Lamplighter Ember. | `talk` | `q2_done` |
| The Stalked Path | 0 | Light the 3 lanterns on the stairs up to the pagoda. | `interact` ×3 | |
| The Stalked Path | 1 | Take the Temple Key back from the Shadow-in-the-Bamboo. | `collect` `itm_temple_key` | |
| The Stalked Path | 2 | Show Lamplighter Ember the Temple Key. | `talk` | `q3_done` |
| The Pagoda Flame | 0 | Go to the great lantern on the pagoda terrace. | `interact` great lantern | |
| The Pagoda Flame | 1 | Take the Ember Wick from the Wick-Eater. It swallows light, so stay near the lit lanterns. | `collect` `itm_ember_wick` | |
| The Pagoda Flame | 2 | Set the Ember Wick in the great lantern. | `interact` great lantern | |
| What the Light Kept Out | 0 | Open the scroll case on the temple altar with the Temple Key. | `interact` scroll altar | |
| What the Light Kept Out | 1 | Tell Keeper Juniper what the scroll says. | `talk` | `q5_done` |
| Bonsai's Bamboo | 0 | Pick 6 bamboo shoots inside the Stalkers' grove. | `interact` ×6 | |
| Bonsai's Bamboo | 1 | Bring the shoots to Gardener Bonsai. | `talk` | `done` |
| The Still Mind | 0 | Learn from the Shrine Lion: parry 3 swipes and perfect-dodge 5 times. | `feat` parry ×3, perfectDodge ×5 | |
| The Still Mind | 1 | Take the Lion's Pearl from the Shrine Lion. | `collect` `itm_lions_pearl` | |
| The Still Mind | 2 | Show Master Still the Lion's Pearl. | `talk` | `done` |

Rewards (set in the quest definitions): Quest 5 gives XP, Sprouts and the Lamplighter's Hood (`itm_lamplighters_hood`); Bonsai's Bamboo gives the bamboo pie (`itm_bamboo_pie`); The Still Mind gives the Still Mind charm (`itm_still_mind_charm`).

## New ids

Graphs (npc ids without the prefix): `keeper_juniper`, `lamplighter_ember`, `gardener_bonsai`, `master_still`.

Quests: `q_maple_dark_terrace`, `q_maple_koi_oil`, `q_maple_stalked_path`, `q_maple_pagoda_flame`, `q_maple_light_kept_out`, `q_maple_bonsai_bamboo`, `q_maple_still_mind`.

Flags set by dialogue: `verse.embers` (Juniper's `q5_done3`, where the verse is delivered; read by pacha.md), `dialogue.q_maple_dark_terrace.done`, `dialogue.q_maple_koi_oil.done`, `dialogue.q_maple_stalked_path.done`, `dialogue.q_maple_light_kept_out.done`, `dialogue.q_maple_bonsai_bamboo.done`, `dialogue.q_maple_still_mind.done`. Nothing reads the `.done` flags yet; they are there for later entry rules.

Spec ids used as given: `itm_koi_oil`, `itm_temple_key`, `itm_ember_wick`, `itm_lions_pearl`, `itm_verse_of_embers`, `itm_lamplighters_hood`, `itm_still_mind_charm`, `itm_bamboo_pie`, and the `mon_*` and `bld_*` ids.

## Open points

1. **Added talk steps.** The spec ends Quests 3, 4 and 5 on an `interact` or `collect`. I added a closing `talk` step to Quest 3 (Ember) and Quest 5 (Juniper) so the giver can react, and the Verse of Embers is recited in Quest 5's closing node. Quest 4 has no closing talk, so Juniper's next offer (Quest 5) is the reaction. Drop the talk steps if the quests should end at the object.
2. **Chest and oil in one step.** Quest 2's `interact` chest and `collect` Koi Oil are one step, since opening the chest gives the oil at once.
3. **Spawns are not in the dialogue.** `spawnUnique` for the Shadow-in-the-Bamboo (after the third stair lantern), the Wick-Eater (on the first `interact` at the great lantern) and the Shrine Lion (on accepting The Still Mind) belongs to the quest steps or objects. The dialogue only gives the warning. If the owner would rather spawn the Lion from Master Still's accept choice, add `{ spawnUnique: 'shrine_lion' }` to that choice's `do`.
4. **The verse text is invented.** The spec names the Verse of Embers but gives no words. I wrote four lines in the "Harvests rhyme" register. The other three verses now echo this shape: four lines, two rhymed couplets, seven or eight syllables a line.
5. **Where the verse item comes from.** `itm_verse_of_embers` is given by the altar `interact`, not the dialogue. Juniper's last nodes read it aloud.
6. **Quest 5 reward timing.** Rewards trigger when the quest completes, which is after `q5_done` (the last step). The Hood is mentioned in no line, so it arrives as a surprise.
7. **Reading the same flags twice.** If `available` status already implies the previous quest is done, the `questDone` conditions in the offer rules are redundant but harmless.
8. **Unknown whether `complete` quests keep a node active.** I treat the `after` rule as the fallback for any finished quest of the hub, as `farmer_broccoli` does.
