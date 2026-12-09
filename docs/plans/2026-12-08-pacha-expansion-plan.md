# Sproto Open World: Expansion Plan — Pacha and the Dreamer's Path

Status: **plan only, nothing built.** Revision 5, 2026-12-08. Based on `main` at `e7fa028`.

Revision 5 adds life to every region (§5.6): named residents with barks and tips, background
crowds, travellers on the roads, ground and water animals, and a camp of people in the Veilfalls.
Revision 4 spread the existing quests' collection spots across the map (§5.5) and built Pacha's
spell shop on the spell unlock, switch and buy mechanic being made in another session (§6.5).

## 0. The owner's direction

- **One new area only: Pacha**, a magical world beyond this one. The only way in is a magical portal
  found in the dungeon (the Rootdeep). Pacha is where you train your magic, buy spells (only there),
  find staffs, and fight monsters that only magic can hurt.
- **The Grand Wizard** lives in Pacha. He shows you the ropes of magic, sells spells, and gives you
  magical items that lead to new items and hidden places.
- **A dream storyline** comes first: you learn to lucid dream, cross into realms beyond the waking
  plane, and find out that there is another, different world besides this one. That is what lets
  you reach Pacha.
- **Questlines and new characters** in some of the open world: Bellmere, the Willowrun, the Maple
  Terraces and the Frostspine.
- **Every monster is new.** None of today's enemies are reused.
- **No kill counts in the new quests.** A new quest's fight is always for something: beat a boss and take what it drops,
  or get to a chest or item that monsters guard.
- **Placeholders** for every new character, creature, building and item. This plan lists every asset
  with a design brief (§10); no art is made yet.
- **The existing quests spread out.** Where a quest has you collect or find things, those spots move
  to other parts of the map, so the quest sends you exploring. No dialogue changes.
- **More characters and life in every environment**: residents going about their day, crowds,
  travellers and animals in every region, including the ones without a questline (§5.6).
- **Spells are unlocked, switched and bought** with the mechanic being added in another session.
  Pacha's new spells are bought there, and only there.
- Cut, by the owner's call: the new regions, the extra caves, longer and new shooting levels, and
  new PvP arenas from revision 1.

## 1. What exists today

| Region | Area | Camps | NPCs | Quests given there |
|---|---|---|---|---|
| Sproutvale | 0.26 km² | 28 | 15 | all 22 |
| Bellmere | 0.52 km² | 6 | 1 (Weapon Box) | 0 |
| Maple Terraces | 0.52 km² | 3 | 1 | 0 |
| Willowrun | 1.05 km² | 4 | 0 | 0 |
| Frostspine | 0.79 km² | 4 | 1 | 0 |
| Veilfalls | 0.79 km² | 3 | 0 | 0 |
| Rootdeep (cave) | 0.26 km² | 15 | 1 | 0 |

Sproutvale is 7 % of the land and has every quest. The other regions are big, built and empty.

**What quests can already do** (`src/content/quests.ts`): objectives `collect`, `interact`, `talk`,
`reach`, `feat` and `kill`; prerequisites by quest, flag, item and level; rewards of items, XP,
Sprouts, spells, flags, skill points, a next quest, and `spawnUnique` (a named enemy). **Every quest
here uses only `collect`, `interact`, `talk`, `reach`, `feat` and `spawnUnique`.**

**The two fight patterns** (the owner's rule):
- **Boss drop:** a step spawns a named boss (`spawnUnique`) and the next objective is to `collect`
  the item it always drops.
- **Guarded prize:** the objective is to `interact` a chest or pick up an item that sits inside a
  camp. You can sneak, fight or lure, but the prize is the goal.

**What exists that this plan reuses:**
- **The spell unlock, switch and buy mechanic** being added in another session (§6.5). Switching is
  already here: the Powers tab equips four of the spells you know. Until buying lands, the fallback is
  spell tomes: an item with `teaches` and a `price` teaches its spell when bought, and a merchant's
  `after` flags hold stock back until something happens.
- Shrines (sleep, rest, respawn, Brick Phone travel), hidden portals (the Rootdeep), the Seeker's
  Lantern's reveal, and `NpcView`'s greybox villager for any NPC with no model.
- Buildings already in the regions: Bellmere's clock tower, keep, market stalls and canal; the
  Willowrun's mill, mill wheel, dock and field scarecrows; the Maple Terraces' temple, pagoda, torii,
  lanterns and koi; the Frostspine's watchtower ruin and rope bridge.

## 2. The story

### 2.1 The lore it grows from

These lines are already in the game:
- "Ah, Sproto. You slept through the whole harvest." And: "They say the first Sproto slept through a
  harvest too."
- The old song: "Harvests rhyme, that is all." "Not this hill. That is all the old song says. Don't
  ask me to finish it."
- Collector Pepe: "There is always one more mark on an old map." The Rootdeep has "more ways out
  than the map shows."
- The Seeker's Lantern: "It shows what we walked past. I am not sure I like that."

### 2.2 The story in brief

**The first Sproto did not just sleep. He dreamed his way out of this world and into another one,
Pacha**, a world where magic grows wild, kept by the Grand Wizard. When he came home he made the old
song as a map back: each verse is a step of the way. The villages each kept a verse and stopped
singing the rest, because the last time the whole song was sung, something followed it back: **the
Unsung**, a nightmare that feeds on Pacha.

Now another Sproto has slept through a harvest, and **the Grand Wizard has started visiting your
dreams.**

| Act | What happens | Where |
|---|---|---|
| **One: The Dreamer's Path** | Granny Nod teaches you to lucid dream. In your dreams the Grand Wizard shows you that there is another world, and your last dream shows you the deep door in the Rootdeep | Sproutvale, the Rootdeep |
| **Two: The Ropes of Magic** | In Pacha, in the flesh, the Grand Wizard teaches you magic, opens his spell shop, and gives you his finding tools | Pacha |
| **Three: The Unfinished Song** | Four regions each keep a lost verse, and each verse opens one of Pacha's elemental lands. Four trials, then the Unsung | Bellmere, Willowrun, Maple Terraces, Frostspine, Pacha |
| **Epilogue: The Last Verse** | Elder Pepe sings the whole song | Sproutvale |

| Verse | Kept in | Opens in Pacha |
|---|---|---|
| Verse of Bells | Bellmere's great bell | the Moonlit Library (arcane) |
| Verse of Storms | the Willowrun's storm stone | Stormthistle Heights (shock) |
| Verse of Embers | the Maple Terraces' temple scroll | the Emberbloom Fields (fire) |
| Verse of Frost | the singing ice of the Frostspine | the Rimepetal Mire (frost) |

Acts One and Two come in order. The four regional questlines can be played in any order and at any
time; their verses only matter once you are in Pacha.

## 3. New systems (new code)

| System | What it does | Size |
|---|---|---|
| **The dream layer** (§4.1) | sleep at a shrine to dream: the world turns dreamlike, dream-only things appear, waking ones fade, and a lucidity meter drains | 1.5 units |
| **Warded and immune** | two new affinities: `warded` (physical damage ×0.1, for Pacha's monsters) and `immune` (×0, for the lesson constructs) | small |
| **Magic Mastery** (§6.4) | a magic rank, 1 to 10, earned by spell kills | 0.5 unit |
| **Finding tools** (§6.6) | the Seer's Eye reveal radius, the Ley Compass needle, the Starlit Map pins, the Waystone travel | 1 unit |
| **Eight new spells** (§6.5) | what each spell does; bought only in Pacha, through the other session's buy mechanic | 2 units |
| **Collected once per place** (§5.5) | an item a camp's monster always drops can come from that camp only once (`dropOnce`), so a quest that needs three needs three places | small |
| **Seven staff traits** (§6.7) | the Pacha staffs' traits | 1 unit |
| **Placeholder monsters** (§9) | eight primitive shapes for new creatures | 1 unit |
| **Wander routes and barks** (§5.6) | sim NPCs walk a loop, stop at points and face a task, and pause when talked to; a one-line bark when you pass; travellers move to their next stop when you rest | 1 unit |
| **AmbientCrowd** (§5.6) | render-only, instanced greybox crowds that walk a path or loop a task and step aside for you | 1 unit |
| **Ground and water animals** (§5.6) | `AmbientLife` grows ground and water habitats, grazing, hopping, swimming and fleeing, and six animal placeholder shapes | 1 unit |

## 4. Act One: The Dreamer's Path (Sproutvale and the Rootdeep, levels 5–10)

### 4.1 How dreaming works

- **The Dreamcatcher** (a key item from Granny Nod) adds **Sleep** to every shrine's prompt in the
  overworld.
- **Sleeping** fades the screen, and you wake *inside a dream of the same place*: a violet sky, a moon
  far too close, slow petals, the waking villagers gone, and things that only exist in dreams. Every
  placement can carry `layer: 'dream'` (there only while dreaming) or `'waking'` (gone while
  dreaming), and its collider follows its layer, so dream-only stairs and bridges are walkable only
  in a dream.
- **Lucidity** is a meter that starts at 100 and drains 1 a second. Dream anchors (glowing motes) give
  30 back, and Fadelings' touch drains it. At 0 you wake at the shrine. **Dreams never kill you.**
- **Reality checks** are `interact`s that behave differently in a dream (the signpost's words change,
  the clock's hands spin), which is how a quest teaches you that you are dreaming.
- After Act One you can dream at any overworld shrine, and every region has one **dream secret**
  (§6.6).

### 4.2 Characters

| Character | Who | Placeholder |
|---|---|---|
| **Granny Nod, the dream-reader** (new) | an old woman in Sproutvale who reads dreams and keeps a dream journal; teaches lucid dreaming | greybox, 1.5 m, night-blue shawl tint |
| **The Voice in the Dream** (the Grand Wizard, seen only in dreams) | a tall silhouette with a star-lit edge, who speaks in riddles | the Grand Wizard's greybox with a see-through shader |
| Elder Pepe, Collector Pepe, Tansy the Weaver (existing) | new lines | – |

### 4.3 Creatures (new)

| Creature | Layer | Shape | Fights by | Weak / resists |
|---|---|---|---|---|
| **Fadeling** | dream only | floater, grey and see-through | drifts in, and its touch drains lucidity rather than health | weak to arcane |
| **The Great Fadeling** (boss) | dream only | big floater | pulls dream anchors away from you; drops the Lucid Shard | weak to arcane |
| **Sleepwalker Grub** | waking, the Echo Pit | blob, violet glow | crawls in slow packs; its bite makes you drowsy (stamina drains) | weak to burn |

### 4.4 Quests

**A1 "Restless Nights"** (giver Elder Pepe; needs Wake Up, Sproto; level 5)
*A gentle errand around the village, no fighting.*
1. `talk` Elder Pepe: "You sleep like the first Sproto, and you talk in your sleep too." He sends you
   to Granny Nod.
2. `talk` Granny Nod: a Dreamcatcher needs a willow hoop, a feather that has seen the sky, and moon
   thread.
3. `interact` the old basket on the Millrun bank (the Willow Hoop); `interact` the nest on the
   watchtower beacon (the Sky Feather); `talk` Tansy the Weaver (the Moon Thread).
4. `talk` Granny Nod. Reward: **the Dreamcatcher**.

**A2 "The First Dream"** (Granny Nod)
*Learning that you are dreaming.*
1. `interact` the Shrine of First Light: **Sleep**.
2. In the dream, `interact` the village signpost twice. Its words change: a reality check, and now
   you are lucid.
3. `reach` three dream signs: the Orchard's upside-down tree, the Millrun flowing uphill, and the moon
   sitting on Watchtower Hill.
4. `collect` the Dream Journal page that lies under the moon.
5. Wake (lucidity runs out, or `interact` the shrine), then `talk` Granny Nod. Reward: XP.

**A3 "Holding On"** (Granny Nod)
*Keeping a dream steady. A boss drop.*
1. Sleep at the Watchtower Shrine. Fadelings drift in.
2. `interact` three dream anchors on the hill to keep your lucidity up.
3. `spawnUnique` **the Great Fadeling**; `collect` the **Lucid Shard** it drops.
4. `talk` the Voice in the Dream, who stands at the beacon: "There is more than this world, little
   sleeper. You only have to look up."
Reward: the Dreamcatcher holds 30 more lucidity.

**A4 "Beyond the Plane"** (the Voice)
*A realm past the waking world. A guarded prize.*
1. Sleep at the Watchtower Shrine. Dream-only stairs now climb from the hilltop into the sky.
2. `reach` the top of the stairs: **the Sky Tear**, a rift in the sky that shows another world, with
   floating islands and pink fog and a tower of light (a vista card of Pacha).
3. `collect` the **Star-Seed** that sits at the rift's edge, among Fadelings.
4. Wake and `talk` Granny Nod: "That is no dream, Sproto. That is somewhere."
Reward: XP and Sprouts.

**A5 "The Deep Door"** (Collector Pepe; needs A4)
*The way in. A guarded prize.*
1. `talk` Collector Pepe: "one more mark on an old map", in the Rootdeep's Echo Pit, "where the echo
   comes back wrong."
2. `reach` the Echo Pit. Sleepwalker Grubs crawl from the walls.
3. `interact` the **Dreamer's Cache** in the middle of the grubs' nest: Dream Incense.
4. `interact` the Echo Pit shrine: **Sleep**, with the incense.
5. In the dream, the Echo Pit's wall is a door of roots and moonlight. `interact` **the Dreamgate**.
6. `reach` the Waking Glade, and you are in Pacha in the flesh.
Reward: the Dreamgate stays open in the waking world, both ways, and the Glade shrine is a respawn
point.

## 5. Act Three: the regional questlines

Each region gets a hub of 4–5 new characters, a main questline of 5 quests that ends in a verse, 2
side quests, and 4 new creatures in new camps. Every fight is a boss drop or a guarded prize.

### 5.1 Bellmere: "The Silent Bell" (levels 4–9)

The great bell in the clock tower went quiet the night the moths came, and the town has lost its
hours.

**Characters (placeholders):** Mayor Gilda Pepe (hub; 1.8 m; gold sash), Pip the Bell-ringer (a child,
1.3 m; bronze), Harbourmistress Wren (navy), Old Tolly the Bellfounder (1.7 m; soot black), Sergeant
Brass of the keep (1.9 m; steel).

**Creatures (new):**

| Creature | Shape | Fights by | Weak / resists |
|---|---|---|---|
| **Pilfer Jay** | floater, small | swoops in pairs and steals 5–20 Sprouts, dropped when it dies | weak to shock |
| **Jay Matriarch** (boss) | floater, big | calls the flock to dive at once | weak to shock |
| **Canal Lurker** | serpent | rises from the canal with a bite and a tail sweep | resists chill; weak to shock |
| **Cobblewalker** | biped, blocky, slow | an unblockable slam | resists physical; weak to arcane |
| **Old Mortar** (boss) | biped, blocky, big | slams that leave rubble to hide behind | resists physical; weak to arcane |
| **Hush Moth** (dream-touched) | floater swarm | each hit drains mana | weak to burn |
| **The Hush Queen** (boss) | floater, big | silent waves of moths; the bell's ring breaks them | weak to burn |

**Main questline:**
1. **"The Silent Bell"** (Mayor Gilda): `reach` the clock tower; `interact` the empty bell frame;
   `talk` Pip, who saw "birds with pockets" take the clapper.
2. **"Sticky Feathers"** (Pip): `reach` the market rooftops; `spawnUnique` the **Jay Matriarch**;
   `collect` the **Bell Clapper** she drops; `talk` Pip.
3. **"What the Tide Brought"** (Harbourmistress Wren): the clapper cracked and Tolly needs bronze.
   `interact` 3 **sunken crates** on the canal steps, which Canal Lurkers guard (each holds a piece
   of Bell Bronze); `talk` Old Tolly.
4. **"Recasting"** (Old Tolly): `interact` the **rubble pile** on the Old Town terraces among the
   Cobblewalkers (the Cobble Heart, a stone that holds heat); `interact` the foundry bellows;
   `interact` the casting mould.
5. **"Ring It True"** (Mayor Gilda): `interact` the new bell; `spawnUnique` **the Hush Queen**;
   `collect` her **Silver Wing**, which is what makes the bell ring true; `interact` the bell. The
   first true ring shows an inscription cast into the old bronze: **the Verse of Bells**. Reward:
   XP, Sprouts, **Tolly's Tuning Fork** (charm: woven spells cost 10 % less).

**Side quests:**
- **"Pip's Purse"** (Pip): `interact` the **Jays' nest** on the clock tower roof, with the flock
  around it; `collect` Pip's Purse. Reward: Sprouts and Pip's Rooftop Map (Bellmere's shrines on the
  Map tab).
- **"The Keep's Watch"** (Sergeant Brass): `feat` perfectDodge ×5 against a Cobblewalker (a lesson);
  `spawnUnique` **Old Mortar**; `collect` **Mortar's Keystone**; `talk` Brass. Reward: the Keep
  Guard's Robe.

### 5.2 The Willowrun: "The Stormless Mill" (levels 8–13)

No storm has crossed the valley in a year. The river is slow, the fields are rotting, and the
watermill stands still. Miller Pepe taught you "a trick with lightning"; his sister knows where the
lightning went.

**Characters (placeholders):** Millwright Hazel Pepe (hub, Miller Pepe's sister; flour white), Granny
Fern of the hamlet (1.5 m; moss green), Doctor Sprig the herbalist (white coat), Shepherd Bo (1.6 m;
wool brown), Ferryman Lute (river blue).

**Creatures (new):**

| Creature | Shape | Fights by | Weak / resists |
|---|---|---|---|
| **Blight Beetle** | quadruped, small, swarm | leaves rot patches that hurt to stand in | weak to burn |
| **Scarecrow Husk** | biped, thin | stands still among the fields' scarecrows until you come close | burn ×2; resists chill |
| **The Hollow Scarecrow** (boss) | biped, huge | lightning caged in its chest, let out in lines | weak to burn |
| **Mudback** | blob | spits mud that slows | resists physical; weak to chill (freeze and shatter it) |
| **Old Mudgut** (boss) | blob, huge | sits in the weir; rolls to crush | weak to chill |
| **Spark Hare** (dream-touched) | quadruped, fast | carries stolen sparks and bursts in a shock ring when cornered | resists shock; weak to chill |
| **The Hare King** (boss) | quadruped, big | leaps between the knolls and calls lightning down | weak to chill |

**Main questline:**
1. **"Wilting Season"** (Granny Fern): `reach` the blighted fields; `interact` the **seed chest** in
   the barn the Blight Beetles have overrun; `talk` Doctor Sprig.
2. **"Samples"** (Doctor Sprig): `interact` the **beetle nest** in the furrows (the Blight Shell) and
   an **empty scarecrow post** among the Husks (the Husk Straw); `talk` Sprig: "This rot grows where a
   storm should have been."
3. **"The Wheel Without Water"** (Millwright Hazel): `reach` the weir; `spawnUnique` **Old
   Mudgut**; `collect` the **Weir Key** it swallowed; `interact` the sluice lever.
4. **"Catch the Lightning"** (Hazel): `spawnUnique` **the Hare King** on the birch knolls; `collect`
   the **Storm Spark Jar**; `interact` the mill's lightning rod.
5. **"The First Storm in a Year"** (Granny Fern): `interact` the storm stone on the hilltop;
   `spawnUnique` **the Hollow Scarecrow**; `collect` its **Caged Lightning**; `interact` the storm
   stone. The storm breaks, and the stone sings **the Verse of Storms**. Reward: XP, Sprouts,
   **Fern's Rain Shawl** (robe: Chain Zap jumps 1 more time).

**Side quests:**
- **"Bo's Flock"** (Shepherd Bo): `interact` 4 **lost lambs** in the birch knolls, each among
  Scarecrow Husks. Reward: a wool charm (+stamina).
- **"The Ferryman's Toll"** (Ferryman Lute): `interact` the **rope crate** at the ford among the
  Mudbacks; `interact` the ferry. Reward: Sprouts, and the ferry crosses the river as a shortcut.

### 5.3 The Maple Terraces: "Lanterns of the Long Night" (levels 6–11)

The temple keepers have always kept the terrace lanterns lit, and nobody remembers why. Now moths are
putting them out one by one.

**Characters (placeholders):** Keeper Juniper (hub; saffron robe), Lamplighter Ember (1.5 m; red),
Gardener Bonsai, Farmer Broccoli's cousin (1.4 m; deep green), Master Still, an old monk (2.0 m;
grey).

**Creatures (new):**

| Creature | Shape | Fights by | Weak / resists |
|---|---|---|---|
| **Lantern Moth** (dream-touched) | floater | puts out lanterns, and dives at whoever carries light | resists burn; weak to chill |
| **The Wick-Eater** (boss) | floater, huge moth queen | swallows light: the arena goes dark between lit lanterns | weak to chill |
| **Bamboo Stalker** | biped, very thin | ambushes from the groves with fast lunges | weak to burn |
| **Shadow-in-the-Bamboo** (boss) | biped, tall | vanishes between lunges; you hear it before you see it | weak to burn |
| **Stone Koi** | floater, rises from the ponds | a slow arcane beam | weak to shock |
| **Shrine Lion** (boss) | quadruped, stone | a pouncing guardian with heavy, readable swipes | resists physical; weak to arcane |

**Main questline:**
1. **"The Dark Terrace"** (Keeper Juniper): `interact` 5 lanterns on the lower terraces while Lantern
   Moths try to put them out again.
2. **"Oil from the Ponds"** (Lamplighter Ember): `interact` the **koi-keeper's chest** by the east
   pond, among the Stone Koi; `collect` the Koi Oil; `talk` Ember.
3. **"The Stalked Path"** (Ember): `interact` the 3 stair lanterns on the climb; `spawnUnique`
   **Shadow-in-the-Bamboo**; `collect` the **Temple Key** it carried off.
4. **"The Pagoda Flame"** (Keeper Juniper): `interact` the great lantern on the pagoda terrace;
   `spawnUnique` **the Wick-Eater**; `collect` the **Ember Wick**; `interact` the great lantern.
5. **"What the Light Kept Out"** (Juniper): `interact` the temple scroll altar with the Temple Key.
   The lanterns were lit to keep the light of another world out of this one, and the scroll holds
   **the Verse of Embers**. Reward: XP, Sprouts, **the Lamplighter's Hood** (robe: Burn lasts 2 s
   longer).

**Side quests:**
- **"Bonsai's Bamboo"** (Gardener Bonsai): `interact` 6 bamboo shoots inside the Stalkers' grove.
  Reward: bamboo pie (a tonic upgrade).
- **"The Still Mind"** (Master Still): `feat` parry ×3 and perfectDodge ×5 against the Shrine Lion
  (a lesson); `spawnUnique` the **Shrine Lion**; `collect` the **Lion's Pearl**; `talk` Still.
  Reward: the Still Mind charm (+stamina regen).

### 5.4 The Frostspine: "The Lost Climbers" (levels 10–15)

"The north is quieter than it was," Elder Pepe said after the Drake fell, quiet enough for climbers
to go up and hear the ice sing. Three went up a week ago, and none came back.

**Characters (placeholders):** Guide Hollis (hub at the Lowpine Meadow; rope tan), Innkeeper Marrow
of Tarnhollow (1.9 m; brown), Climber Juno (orange), Old Watcher Flint (1.7 m; ash grey), Cook
Pottage (1.5 m; apron white).

**Creatures (new):**

| Creature | Shape | Fights by | Weak / resists |
|---|---|---|---|
| **Snowburrow** | quadruped | burrows and bursts up under you (a ground telegraph) | weak to burn |
| **Rime Hawk** | floater | dives from cliffs in a straight, dodgeable line | resists chill; weak to shock |
| **Whisper Wraith** (dream-touched) | floater, see-through | unseen until you are close; sings to slow you | weak to arcane |
| **The Choir Wraith** (boss) | floater, big | three voices, three directions; silence each in turn | weak to arcane |
| **Old Hoarfrost** (boss) | crystal biped, house-sized | ice slams that leave frost patches | resists chill and physical; weak to burn |

**Main questline:**
1. **"Up the Frost Trail"** (Guide Hollis): `reach` the Lowpine Meadow; `reach` Tarnhollow; `talk`
   Innkeeper Marrow.
2. **"Tracks in the Snow"** (Marrow): `interact` 3 **abandoned packs** in Snowburrow ground;
   `collect` **Juno's Journal** ("the ice sings near the Eyrie at dusk").
3. **"The Watch Fire"** (Old Watcher Flint): `interact` the **firewood cache** inside the Ruined
   Watch, where the Rime Hawks nest; `interact` the signal fire. From the top you see a light on the
   Eyrie shelf.
4. **"Voices on the Ridge"** (Flint): `reach` the Eyrie shelf; `spawnUnique` **the Choir Wraith**;
   `collect` **Juno's Frozen Locket**; `talk` Climber Juno, who is humming a tune nobody taught her.
5. **"The Frozen Song"** (Juno): `reach` the gorge saddle; `spawnUnique` **Old Hoarfrost**; `collect`
   the **Heart of Hoarfrost**; `interact` the singing ice: **the Verse of Frost**. Reward: XP,
   Sprouts, **Juno's Crampons** (charm: frost never slows you).

**Side quests:**
- **"Firewood for Tarnhollow"** (Cook Pottage): `interact` 5 woodpiles on the forest climb, under the
  Rime Hawks. Reward: Tarnhollow stew (a tonic upgrade).
- **"Hollis's Old Route"** (Guide Hollis): `reach` 4 cairns on the high ridges; `interact` the
  **cairn cache** at the last. Reward: XP, and the cairns become map pins.

### 5.5 Today's quests, spread across the map (Phase A)

Today's 22 quests keep their dialogue word for word. **Only the places you collect or find things
move**, so that a quest sends you through more of the map. The quest log's step text and map markers
change to match; NPC dialogue does not.

**The rule:** a spot can move only where the dialogue still holds. If a line names a place ("by the
mill waterfall"), the spot stays there. If it names an area ("all over the Orchard"), the spots spread
to its far corners. If it names nothing, the spot can go anywhere that fits the story.

**What moves** (today's positions read from the content files):

| Quest | Today | After | The dialogue that allows it |
|---|---|---|---|
| **Pumpkin Thieves** (5 Stolen Pumpkins) | the carrier Grunts are in two camps, the Orchard's south camp (70, 100) and the scarecrow field (150, 190) | one carrier in each of **five places around the Orchard Fields**: the south camp, the scarecrow field, the west edge, below the north hedge, and the path to the barn | "The Grunts in the Orchard carry them about like trophies." Still the Orchard, now all of it |
| **Iron Gallery** (5 Rivets "from the wrecks") | any Rivet Gunner drops a Rivet 80 % of the time, so one camp is enough | the Gunners stop dropping Rivets; instead there are **five wrecks, one per salvage camp**: the Orchard yard, Midway, East and Far in Sproutvale, and the **Willowrun ford** camp, which already has Rivet Gunners. Each wreck gives one Rivet | "There is the yard in the Orchard, and more camps west of the village and over the river." The ford is over the river |
| **Pumpkin Strength** (3 Giant Pumpkins) | two Bramble camps, both in Sproutvale (60, 472) and (476, 386); a respawn lets one camp give all three | the **far west** camp stays; the east camp **moves into Bellmere's south-west gardens**; a third camp goes in the **Willowrun's east fields**. Each Colossus gives its pumpkin once (`dropOnce`), so you visit all three | "Bramble camps, far west and far east." Bellmere and the Willowrun are the far east |
| **The Weaver's Thorns** (4 Thorn Seeds) | any Hex Wisp killed by a spell drops a seed 45 % of the time, so one group is enough | **four seed-bearing Wisps, one in each corner of the Thornwood** (the west perch, the centre, the east grove and the south patrol), each giving its seed once when a spell kills it; other Wisps drop none | "Hex Wisps drift through the Thornwood." Still the Thornwood, now all of it |
| **Smoke on the Hills** (5 haystacks) | all five sit close together, x 88–166, z 118–176 | spread to **the whole Orchard**: the south camp, the scarecrow field, the far west edge, the north hedge, the salvage yard | "Five of them, all over the Orchard." |
| **Bait** (3 Sheep Decoys) | (184, 138), (62, 178), (142, 216), near the field | to **the Orchard's edges**: the far west, below the north hedge, the barn near the village | "Three decoys, scattered around the Orchard." |
| **The Collector's Last Map** (3 Seal Shards) | all three are given at once when you drive off the diggers at the hedge | **three dig sites**: the hedge diggers give one shard (the fight stays as it is), and a **guarded dig-site chest** on the **quarry's north slope** and another just over the border in **Bellmere's west outskirts** each hold one | no dialogue names the shards. Old Odo already says "The north slope is wrong." The hedge door itself does not move |

**What stays, and why:**

| Quest | Why it can't move |
|---|---|
| Wake Up, Sproto | "see what is in the old chest beside them" |
| Lost Relics | "by the mill waterfall, under the Thornwood root arch, at the foot of the Beanstalk" |
| Light the Watchtower | the beacon is the hill's |
| Thornwood Tracks | "Something big guards a clearing there, and it has the Quarry Key" |
| The Mill's Racket | the mill's lever |
| Lens Flare | "the ridge behind the Old Mill" |
| The Elder's Garden | "First Light, the Watchtower, the Quarry Gate" |
| The Rootdeep | "Slinger Gallery, Brute Den and Old Mine" |
| Pest Control, The Rivet Volley, The Hollow Giant, Tremors, The Deep Seam, Skyfire, The Scrap Rumble | no collecting: fights, talks and named places only |

**How it is built:**
- Content only, in the files that hold each quest (`quests.ts`, `packs/c4.ts`, `packs/c5.ts`,
  `packs/c6.ts`, `packs/rootdeep.ts`, `sproutvaleContent.ts`), plus new camp and object placements in
  `packs/overworldMix.ts` for the spots in Bellmere and the Willowrun.
- One small rule: **`dropOnce`**, so a camp's guaranteed drop comes once per save.
- The moved camps keep today's enemy levels, so the quests stay as hard as they are.
- **Saves:** a quest half done in an old save keeps what it has collected; only the spots still to
  find are in the new places.
- Assets: none new. The wrecks, haystacks, decoys, dig sites and Bramble camps reuse today's models;
  a dig site is a re-tinted rubble pile.

### 5.6 Life in every region (Phase L)

The quest hubs give each region a few people with something to say. This section fills in **the
rest of each place**: residents going about their day, crowds in the busy spots, travellers on the
roads, and animals. The aim is that no stretch of the map feels empty, including the regions without
a questline (the Veilfalls) and the places between hubs.

**What exists today:** `src/world/AmbientLife.ts` and `BirdFlight.ts` draw render-only wildlife at
fixed habitats: four insects (orchard butterflies, Veilfalls dragonflies, Rootdeep fireflies,
Frostspine moths) and five birds (ptarmigan, kingfisher, heron, owl, swift), up to 8 at a time. There
are no ground animals, no crowds, and every NPC stands still. There is no day-and-night clock, so
nothing here depends on the time of day.

#### Four kinds of life

| Kind | What it is | Sim or render | New code |
|---|---|---|---|
| **Residents** | named people you can talk to. Each has a one-line **bark** when you pass, and 2–4 lines of talk. Many give a tip: a creature's weakness, a hint toward a Ley Stone or a dream secret, where a hub is | sim NPCs (`NpcDef`), greybox placeholders | **wander routes** (walk a loop, stop at points, face a task, pause while talked to) and **barks** |
| **Crowds** | the market crowd, field workers, monks sweeping, pilgrims on the stairs. You can't talk to them | render-only, like `AmbientLife` | **AmbientCrowd**: instanced greybox figures that walk a path or loop a task (sweep, hoe, fish, sit, carry), stepping aside when you come through |
| **Travellers** | named people who move between regions: a bard, a pedlar's caravan, a courier | sim NPCs on long routes | the same wander routes, plus moving to the next stop each time you rest at a shrine |
| **Animals** | ground and water life: grazing, hopping, swimming, fleeing when you run at them. Never hostile, never in combat | render-only, extending `AmbientLife` | ground and water habitats, flee and graze behaviour, more actors per quality setting |

- **Barks and talk are new lines for new characters only.** No existing dialogue changes. All of it
  goes to the owner for approval with the questlines' dialogue.
- **Placeholders:** residents and travellers are `NpcView` greyboxes (their own height and tint); crowd
  figures are instanced greybox capsules with a prop in hand (a broom, a hoe, a basket); animals are
  primitive shapes from a small kit (§9) at their real size.
- **Budgets:** crowds and animals are capped per quality setting (for example 6 / 12 / 20 crowd
  figures and 8 / 14 / 20 animals) and drawn instanced, so they add only a few draw calls. The perf
  test and `check-budgets` cover them.

#### Sproutvale

| Resident | Where | Does | Placeholder |
|---|---|---|---|
| **Dill and Bean** | round the village well | two Sprout children playing tag on a loop; they shout who is "it" | greybox 1.1 m, green and yellow |
| **Honey Pepe the Beekeeper** | by the honey logs in the Orchard | tends the hives in a veil; says the bees go quiet whenever someone nearby is dreaming | greybox, honey yellow |
| **Baker Rye** | a new bread oven by the green | kneads, pulls pies from the oven; knows every pie Farmer Broccoli has promised you | greybox, flour white |
| **Fisher Reed** | the Millrun bridge | fishes, says the river "runs backward in dreams" (a nod to Act One) | greybox, reed green |
| **Postie Clover** | the road from the village to Bellmere (traveller) | walks the road with a satchel, says where she is going next | greybox, red cap |

- **Crowds:** two farm hands in the Orchard rows; villagers at the shrine.
- **Animals:** hens round the village, rabbits in the Orchard, bees at the honey logs, cows by the
  barn, crows on the scarecrows, frogs at the Millrun.

#### Bellmere

| Resident | Where | Does | Placeholder |
|---|---|---|---|
| **Lark the Busker** | the plaza fountain | plays a fiddle and asks for a coin; the tune changes after the bell rings true | greybox, patchwork tint |
| **Coral the Fishmonger** | the harbour quay | calls out the catch of the day; warns about the Canal Lurkers | greybox, sea green |
| **Ferro the Boatman** | the Bell Canal (on a route) | punts a boat up and down the canal | greybox, striped |
| **Miss Quill and her class** | the streets of the Old Town (on a route) | a teacher walking a line of children past the landmarks, naming them | greybox; the children are a crowd |
| **Sweeper Tib** | the market | sweeps, and knows who stole what (a hint toward the Jays' nest) | greybox, grey |

- **Crowds:** shoppers at the market stalls, people crossing the plaza, guards on the keep walls,
  laundry hung out by the balcony planters.
- **Animals:** pigeons on the plaza that burst up when you run through, cats on the roofs, gulls at
  the harbour, fish in the canal.

#### The Willowrun

| Resident | Where | Does | Placeholder |
|---|---|---|---|
| **Tuck, the mill apprentice** | the watermill | carries sacks between the mill and the cart | greybox 1.4 m, flour white |
| **Suds the Washerwoman** | the riverbank | washes and wrings laundry; knows the river's moods | greybox, blue apron |
| **The dock kids** | the river dock | two children fishing off the end; one has caught nothing, ever | greybox 1.1 m |

- **Crowds:** farmers hoeing and harvesting in the fields, a cart on the road.
- **Animals:** Shepherd Bo's sheep grazing on the knolls, cows in the pasture, ducks on the river,
  deer at the birch knolls, fish jumping.

#### The Maple Terraces

| Resident | Where | Does | Placeholder |
|---|---|---|---|
| **Brushwell the Painter** | the koi bridge | paints the pagoda, and keeps painting a door that isn't there (a hint toward Pacha) | greybox, paint-spattered |
| **Brother Rake** | the gravel garden | rakes the gravel into lines, then starts again | greybox, grey robe |
| **Pilgrim Sage** | the stair flights (on a route) | climbs to the temple a step at a time, resting on each landing | greybox, white |

- **Crowds:** monks sweeping the terraces, pilgrims on the stairs, a line at the temple gate.
- **Animals:** koi moving in the ponds, egrets by the water, deer at the
  torii that dip their heads as you pass, red squirrels in the maples.

#### The Frostspine

| Resident | Where | Does | Placeholder |
|---|---|---|---|
| **Herder Brindle** | the Lowpine Meadow | herds goats; says which trails are iced over | greybox, goat-wool brown |
| **Old Rook the Hermit** | a ledge below the Eyrie | lives alone in a rock hollow; hears the ice sing every night | greybox 1.6 m, ash grey |
| **The ice fishers** | the Tarn | two fishers at holes in the ice, arguing about whose is luckier | greybox, wool tints |

- **Crowds:** porters carrying packs up the Frost Trail, people warming their hands at Tarnhollow's
  fires.
- **Animals:** mountain goats on the cliffs, marmots that pop up and whistle, snow hares, a high
  eagle.

#### The Veilfalls (no questline: a settlement of its own)

The Veilfalls gets **Mistwatch**, a small camp of tents and drying racks at Lowveil, so the region
has people even without a questline.

| Resident | Where | Does | Placeholder |
|---|---|---|---|
| **Easel the Painter** | the stair top | paints the falls; has painted them 400 times and never got the mist right | greybox, paint-spattered |
| **Splash the Cliff-diver** | the amphitheatre | dives from the shelf into the pool, climbs back, dives again | greybox, swim stripes |
| **Knotwell** | the rope bridge | keeps the bridge's knots; won't cross it herself | greybox, rope tan |
| **Old Murmur** | behind the spray of the tall falls | an old woman who talks of "the world on the other side of sleep" (a Pacha hint) | greybox 1.5 m, mist white |

- **Two small side errands** (optional, following the same rule: no kill counts):
  - **"The Painter's Pigment"** (Easel): `interact` 3 amber mineral fans on the cliffs, one guarded by
    a camp. Reward: Easel's painting of the falls (a keepsake) and Sprouts.
  - **"The Diver's Ring"** (Splash): `interact` the glint at the bottom of the shelf, under the spray.
    Reward: Sprouts and a charm.
- **Crowds:** travellers resting at Mistwatch, someone cooking.
- **Animals:** otters in the pool, salmon leaping the cascade steps, more herons.

#### The Rootdeep

| Resident | Where | Does | Placeholder |
|---|---|---|---|
| **Truffle the Forager** | Fungus Crossing | picks mushrooms in the dark; names each one | greybox 1.3 m, mushroom brown |
| **Wick the Lamp-keeper** | the Lantern Hall shrine | keeps the hall's lamps; the only person who sleeps in the cave on purpose | greybox, lamp-oil tint |

- **Animals:** bat flocks that scatter from your torch, glowing snails on the walls, pale cave fish in
  the pools.

#### Pacha

| Resident | Where | Does | Placeholder |
|---|---|---|---|
| **Apprentices Fizz, Mira and Spud** | the Spellcourt | three of the Grand Wizard's apprentices practising (and mostly failing) spells; each gives a tip about one element | greybox, apprentice-robe tints, each with a spell effect |
| **The Talking Mushrooms** | the Waking Glade | a ring of mushrooms with opinions; a bark each | small greybox, glowing caps |

- **Crowds:** floating lantern spirits drifting along the paths.
- **Animals:** dream-fish swimming through the air, sky-whales drifting far overhead (silhouettes),
  mote-sprites that follow you for a moment and scatter.

#### Travellers across the map

| Traveller | Route | Does |
|---|---|---|
| **Bard Tamberly** | a different hub each time you rest at a shrine: Sproutvale, Bellmere, the Willowrun hamlet, the Maple Terraces' gate, Tarnhollow, Mistwatch | sings **a fragment of the old song**, a different one in each place, so the verses are heard before they are found |
| **Mags the Pedlar and her mule** | walks the roads between Sproutvale, Bellmere and the Willowrun hamlet | a shop on the move: tonics and simple charms, at fair prices |
| **Postie Clover** | the road from Sproutvale to Bellmere and back | a courier; her barks say what's news in each town (which quests are open) |

#### Size

| Piece | Units |
|---|---|
| Wander routes and barks for sim NPCs | 1 |
| AmbientCrowd (render-only crowds) | 1 |
| Ground and water animals (extending `AmbientLife`) and the animal shape kit | 1 |
| Content: 34 residents and travellers, their barks and talk, crowds and animals placed in every region, Mistwatch and its two errands | 2.5 |
| **Total** | **5.5** |

## 6. Act Two and the trials: Pacha (the only new area)

### 6.1 Where it is

- **The only way in the first time** is the Dreamgate in the Rootdeep's Echo Pit (Act One). After
  that it is a door in both directions, and the Waystone (§6.6) lets you travel there from a shrine.
- **The region:** `pacha`, 12 × 12 cells (768 × 768 m, 0.59 km²) at cells (80, 0), world
  x 5120–5888, far enough from the Rootdeep (x 4096–4608) that neither streams the other. It is not
  part of the overworld, so it has its own edge and no seams. About 4 MB baked, inside the budget.
- **Groundwork:** `isRootdeep(x)` (12 call sites) would treat Pacha as cave, with the sun off.
  Replace it with `zoneAt(x, z)`, which returns overworld, cave or Pacha, each with its own look and
  map.
- **The look:** a violet dusk that never changes, pink fog, slow petals and floating motes, glowing
  flowers, and mist filling the chasms between its lands.

### 6.2 The map

```
            z 768 +---------------------------------------------+
                  |  Moonlit Library   |  Stormthistle Heights   |
                  |  (arcane, NW)      |  (shock, NE, high)      |
                  |          +---- The Heartwood ----+          |
                  |          |    (the Unsung)        |          |
                  |  Rimepetal Mire    |    Emberbloom Fields    |
                  |  (frost, W, low)   |    (fire, E)            |
                  |  Spellcourt  -  The Waking Glade  -  the     |
                  |  (lessons)      (the Wizard's Spire, gate)   |
            z   0 +---------------------------------------------+
                 x 5120                                     x 5888
```

- **The Waking Glade**: the arrival, a shrine, **the Grand Wizard's Spire** (his tower and spell
  shop) and **Wandwright Fennel's workshop**.
- **The Spellcourt**: practice grounds with respawning targets.
- **Four elemental lands**, each sealed by a root wall that its verse opens.
- **The Heartwood** at the centre, reached by four root bridges. It opens when all four trials are
  done.
- **Five hidden groves** behind illusion walls, one in each land and one in the Glade (§6.6).

### 6.3 The magic-only rule

- Pacha's creatures are **warded**: staff swings and gunfire do 10 % damage; spells do full damage.
  A small rune above each health bar shows it.
- A parry's riposte is the one physical hit that is not warded, so staff skill still counts.
- **The gun classes**: in Pacha, Gunfire becomes Arcane Bolt, and the Soldier's rocket and slug go back
  to being Blast and Static Snare (owner question 2).

### 6.4 Magic Mastery: your magic level

- A rank from 1 to 10, shown on the Skills tab beside your level.
- **Mastery XP comes from spell kills**: the last hit has to be a spell. Pacha gives three times as
  much as anywhere else.
- **Each rank gives +1 Magic branch point** (on top of the usual 2 a level) and +5 % max mana, and
  sets a flag (`mastery.<n>`) that opens spells in the shop and the trials.
- The trials need Mastery 2 (Embers), 3 (Frost), 4 (Storms) and 5 (Bells); the Heartwood needs 6.
  Ranks 7–10 open the shop's best spells and Fennel's last two staffs.
- The save gets a `mastery` field, with a migration.

### 6.5 The Grand Wizard and his spell shop

**The Grand Wizard** is Pacha's keeper: old, kind, a little vain about his beard. He once called the
first Sproto through his dreams, and now he has called you. He teaches every lesson in Act Two, runs
the spell shop, and gives out the finding tools.

**The lessons ("The Ropes of Magic")** cover mana, the four elements, freezing and shattering, chains,
and weaving a spell after a melee hit. Each lesson is a **Sigil Construct**, a practice dummy that is
`immune` to everything except the lesson's answer. Break it and it drops its sigil.

**The Spellbook** (the Grand Wizard's shop) is built on **the spell unlock, switch and buy mechanic
being added in another session**. The branch `claude/spell-attunement` exists, but it has no commits
yet, so this plan says what Pacha needs from that mechanic rather than naming its code. When it
lands, check it against this list:

| Pacha needs | Why |
|---|---|
| a shop that sells spells, and a spell that **only one shop** can sell | Pacha's eight spells are bought from the Grand Wizard and nowhere else |
| a spell held back until a condition (a flag such as `mastery.<n>`) | each spell opens at a Mastery rank |
| a price in Sprouts | as in the table below (owner question 3: or a currency only Pacha drops) |
| a bought spell becoming a known spell, to switch into the four Powers slots | the Powers tab already does the switching |
| the spells you get from quests today still come from their quests | nothing in Sproutvale changes |
| the shop works with a gamepad only | the repo's rule for every menu |

- **The Grand Wizard's lessons teach the mechanic.** "The Ropes of Magic" ends with buying your first
  spell and switching it into a slot.
- **No one else sells Pacha's spells and no loot drops them**; a content test keeps it that way.
- **Fallback:** if the mechanic has not landed when Phase 4 starts, the Spellbook sells spell tomes
  (`teaches`, `price`, `after: mastery.<n>`), which needs no new code, and moves to the mechanic later.
- **Don't build a second one.** This plan never adds its own spell-buying code.

| Spell | Element | What it does (first pass) | Mastery | Sprouts | Built on |
|---|---|---|---|---|---|
| **Ice Lance** | chill | a piercing bolt, 2 Chill stacks | 2 | 300 | Bolt's projectile |
| **Emberfall** | burn | embers rain on an area for 4 s | 3 | 400 | Blast's burn |
| **Thunderclap** | shock | a close ring that knocks back and shocks | 3 | 400 | Frost Nova's ring |
| **Moonstep** | arcane | a short teleport, untouchable for its frames | 4 | 500 | the Blink staff trait |
| **Petal Ward** | arcane | a shield that takes 30 % of max health for 6 s | 5 | 600 | new |
| **Arcane Orb** | arcane | a slow orb that pulses damage as it goes | 6 | 700 | new |
| **Mote Familiar** | arcane | a mote that orbits you and fires Bolts for 20 s | 7 | 900 | new (a summon) |
| **Starfall** | arcane | a rain of falling stars on a wide area, long cooldown | 9 | 1500 | new |

### 6.6 The Grand Wizard's finding tools, and what they find

| Tool | Given | What it does | What it finds |
|---|---|---|---|
| **The Seer's Eye** (charm) | after the lessons | while worn, shows illusion walls and hidden caches within 15 m | Pacha's 5 hidden groves, and the Library Pages |
| **The Ley Compass** | after the first grove | a needle on the HUD points to the nearest Ley Stone you haven't touched | **12 Ley Stones** in the waking world, 2 in each region, each with a Wizard's Cache |
| **The Starlit Map** | after 4 Ley Stones | marks the groves and Ley Stones you have been near on the Map tab | – |
| **The Waystone** | after the first grove | travel from any shrine to Pacha's Glade shrine and back (like the Brick Phone) | – |
| **The Dreamcatcher** (from Act One) | – | sleep at any overworld shrine | **6 dream secrets**, one in each region, each a dream-only place with a Dream Cache |

**What the caches hold:** the **Starweave** robe and its three charms (the Starweave set), Mastery
XP, Sprouts, and the Library Pages. They are new items in hidden places in land that already exists,
so no new area is needed.

### 6.7 Other characters

| Character | Who | Placeholder |
|---|---|---|
| **Wandwright Fennel** | makes staffs; sells two of them (Mastery 7 and 9) | greybox, 1.6 m, bark brown |
| **The Echo of Pip** | Pacha's echo of Bellmere's bell-ringer; side quest | greybox, 1.3 m, see-through bronze |

### 6.8 Pacha's creatures (all new, all warded)

| Land | Creature | Shape | Fights by | Weak / resists |
|---|---|---|---|---|
| Glade, Spellcourt | **Mote** | swarm mote | swarms of 6–10 orbit and poke; one Bolt each | – |
| Spellcourt | **Sigil Construct** | biped, blocky, a floating rune | a lesson or practice target; only the rune's element hurts it | immune to all but its rune |
| Glade | **Puffcap** | blob, mushroom | puffs sleep spores that slow | weak to burn |
| Emberbloom | **Cinderling** | floater, fast | darts in and bursts into flame | resists burn; weak to chill |
| Emberbloom | **Ashbloom** | rooted plant | a turret lobbing seed bombs | weak to chill |
| Emberbloom | **Kiln Toad** | blob, quadruped | belly-flops in a ring of fire | weak to chill |
| Rimepetal | **Frostmoth** | floater | chill dust that builds to a freeze | resists chill; weak to burn |
| Rimepetal | **Bog Sleeper** | serpent | rises from the mire and grabs | weak to burn and shock |
| Rimepetal | **Glacier Shell** | crystal, low | its front shell takes nothing; hit it from behind (Vine Pull turns it) | weak to burn from behind |
| Stormthistle | **Thistle Imp** | biped, small | blinks next to you and stabs | weak to chill |
| Stormthistle | **Static Kite** | floater | dives in a zigzag | resists shock; weak to burn |
| Stormthistle | **Conductor Totem** | crystal pillar | shields every creature within 10 m until broken | weak to shock |
| Moonlit Library | **Inkling** | blob | splits into two smaller ones, once | weak to burn |
| Moonlit Library | **Glass Moth** | floater | reflects Arcane Bolts unless chilled | weak to chill |
| Moonlit Library | **Page Wraith** | floater | casts a copy of your last spell | weak to arcane |
| Heartwood | **Nightmare Sprout** | biped, small, dark | the Unsung's shadows of the village Sprouts, in packs | a little weak to every element |

**Bosses:**

| Boss | Where | Shape | The fight | Drops |
|---|---|---|---|---|
| **The Thrice-Burnt** | Emberbloom | big biped, flame orange | three phases, each hotter; chill puts out its armour for a moment | Ember Heart |
| **Old Winterbloom** | Rimepetal | crystal giant | freezes the floor in rings; burn melts safe ground | Frost Heart |
| **The Stormherd** | Stormthistle | big quadruped, lightning mane | charges between Conductor Totems, which heal it; break them | Storm Heart |
| **The Unwritten** | Moonlit Library | floater of pages | copies your loadout; mixing elements beats it | Ink Heart |
| **The Unsung** | Heartwood | huge floater that changes colour | three phases, each weak to one element; in the last, the Grand Wizard sings beside you and each verse you hold weakens it | the Last Verse |
| **Nightcap** (hunt) | Glade | giant Puffcap | spore clouds that put you to sleep; wake by being hit | Nightcap Spore |
| **The Ink Tyrant** (hunt) | Moonlit Library | giant Inkling | splits four times | Tyrant's Quill |
| **Spark of the Herd** (hunt) | Stormthistle | a Stormherd calf | fast, alone, skittish | Calf's Spark |

### 6.9 Staffs found in Pacha (placeholders: re-tinted staff meshes)

| Staff | Where | Spell power | Trait (new) |
|---|---|---|---|
| **Glowcap Staff** | "The Ropes of Magic" | 1.15 | **Lucid**: mana comes back twice as fast after 3 s without being hit |
| **Emberbloom Staff** | the Trial of Embers | 1.25 | **Kindle**: Burn lasts 50 % longer; Blast's radius +20 % |
| **Rimepetal Staff** | the Trial of Frost | 1.25 | **Deepfrost**: Frost Nova adds 2 Chill stacks |
| **Stormthistle Staff** | the Trial of Storms | 1.25 | **Conductor**: Chain Zap jumps 2 more times |
| **Bellwood Staff** | the Trial of Bells | 1.3 | **Echo**: a woven spell repeats once at 40 % |
| **Dreamer's Crook** | "Lost Pages" | 1.35 | **Verse**: each different element cast in a row adds +10 % damage (up to 4) |
| **Heartwood Staff** | the Unsung | 1.6 | **Finished Song**: Lucid, and spells cost 10 % less |
| Fennel's two (for sale) | Mastery 7 and 9 | 1.4, 1.5 | owner's pick from the traits above |

### 6.10 Pacha's quests

**Act Two: "The Ropes of Magic"** (the Grand Wizard)
1. **"Waking in Pacha"**: `talk` the Grand Wizard ("You took your time. The last Sproto took a
   whole harvest."); `interact` the Glade shrine.
2. **"The Ropes of Magic"**: at the Spellcourt, `spawnUnique` each of five Sigil Constructs and
   `collect` its sigil.
   - **Sigil of Light**: only Arcane Bolt breaks it (aim and mana).
   - **Sigil of Embers**: only fire (burn ticking).
   - **Sigil of Frost**: freeze it, then shatter it with a heavy blow.
   - **Sigil of Storms**: three linked Constructs that only Chain Zap breaks (chains).
   - **Sigil of Weaving**: only a spell cast straight after a melee hit breaks it (weaving).

   Then `talk` the Grand Wizard. Reward: the Glowcap Staff, Mastery rank 2, and **the Spellbook
   opens**.
3. **"The Wizard's Gifts"**: `talk` the Grand Wizard (the **Seer's Eye**); `interact` the illusion
   wall in the Glade; `interact` the **Glade Grove cache** behind it (the **Ley Compass** and the
   **Waystone**); `interact` the first Ley Stone in Sproutvale and its **Wizard's Cache**; `talk`
   the Grand Wizard. Reward: **the Starlit Map**, and the Library Pages side quest.

**Act Three in Pacha: the trials** (each needs its verse and Mastery rank)
4. **"The Trial of Embers"** (the Verse of Embers, Mastery 2): `reach` the Emberbloom Fields;
   `interact` 3 **ember-flowers** inside Cinderling and Kiln Toad ground, which opens the Warden's
   ring; `spawnUnique` **the Thrice-Burnt**; `collect` the **Ember Heart**; `interact` the root wall
   to open the bridge to the Heartwood. Reward: the Emberbloom Staff.
5. **"The Trial of Frost"** (the Verse of Frost, Mastery 3): the same shape in the Rimepetal Mire:
   3 frost-lilies, **Old Winterbloom**, the **Frost Heart**. Reward: the Rimepetal Staff.
6. **"The Trial of Storms"** (the Verse of Storms, Mastery 4): Stormthistle Heights: 3 storm-thistles
   guarded by Conductor Totems, **the Stormherd**, the **Storm Heart**. Reward: the Stormthistle Staff.
7. **"The Trial of Bells"** (the Verse of Bells, Mastery 5): the Moonlit Library: 3 chained tomes,
   **the Unwritten**, the **Ink Heart**. Reward: the Bellwood Staff.
8. **"The Unsung"** (all four Hearts, Mastery 6): `reach` the Heartwood; `interact` the four sockets
   of the heart-tree with the four Hearts, which wakes the Nightmare Sprouts and opens the arena;
   `spawnUnique` **the Unsung**; `collect` **the Last Verse**; `talk` the Grand Wizard. Reward: the
   Heartwood Staff and a skill point.
9. **"The Last Verse"** (epilogue): `talk` Elder Pepe in Sproutvale, who finally sings the whole song;
   `talk` Granny Nod, who writes the last page of your dream journal. Pacha stays open as a training
   ground.

**Side quests:**
- **"Lost Pages"** (Wandwright Fennel): `collect` 6 **Library Pages**, one in each hidden grove and
  one behind an illusion wall in the Library (the Seer's Eye shows them). Reward: the Dreamer's Crook.
- **"Pip's Echo"** (the Echo of Pip): the echo is looking for "the boy who rings the bell." `talk`
  Pip in Bellmere; `interact` the bell; `talk` the echo, who fades happily. Reward: a charm (+mana for
  each woven spell).
- **"Lucid Hunts"** (the Grand Wizard): three named hunts, each a `spawnUnique` and its drop
  (**Nightcap**, **the Ink Tyrant**, **Spark of the Herd**), brought back to the Wizard. Reward for
  each: Sprouts and Mastery XP.
- **"Ley Lines"** (the Grand Wizard): `interact` all 12 Ley Stones. Reward: the Starweave robe.
- **"Dream Secrets"** (Granny Nod): find the 6 dream secrets by sleeping at shrines in each region;
  `interact` each Dream Cache. Reward: a Starweave charm for every two.
- **"Mastery Trials"** (the Grand Wizard): one short quest at each Mastery rank from 3 to 10:
  `spawnUnique` that rank's **Rank Construct** (each harder, each needing a different mix of
  elements); `collect` its rank sigil. Reward: bonus Mastery XP.

## 7. Phases and size

| Phase | What | Units | Depends on |
|---|---|---|---|
| 0 | Groundwork: `zoneAt`, map labels for every region, world tests back on, the dungeon region data fixed, budgets | 1 | – |
| A | Spread today's quests (§5.5): move or add the collection spots, `dropOnce`, quest-log text and map markers | 1 | – (can start now) |
| 1 | The new systems (§3): placeholder monsters, warded and immune, the dream layer, Mastery, the finding tools | 5 | 0 |
| 2 | Act One: The Dreamer's Path (5 quests) | 2 | 1 (the dream layer) |
| 3 | The four regional questlines (28 quests, 19 characters, 25 creatures and bosses) | 6 | 1 |
| L | Life in every region (§5.6): wander routes and barks, AmbientCrowd, ground and water animals, 34 residents and travellers, Mistwatch and its two errands | 5.5 | 0; the residents in Pacha wait for Phase 4's map |
| 4 | Pacha: the region and look, the Grand Wizard and his lessons, 8 spells, 7 staffs and traits, 16 creatures and 8 bosses, the hidden places, 22 quests | 10 | 1; the spell buy mechanic from the other session (or the tome fallback); the trials need Phase 3's verses (flags stand in until then) |
| | **Total** | **≈ 30.5** | |
| Art | Replace placeholders from the asset list (§10), in any order, one manifest line each | separate track | – |

Phase L can run beside every other phase: its code is in the world renderer and the NPC sim, and its
content goes in its own pack (`src/content/packs/life.ts`). After Phase 1, Phases 2, 3 and 4 touch different files and can run side by side: one content pack
per story (`src/content/packs/dreamers_path.ts`, `bellmere.ts`, `willowrun.ts`, `maple.ts`,
`frostspine.ts`, `pacha.ts`), each registered with one line per shared table, as `c4`–`c6` already
are. Dialogue for each questline is drafted and sent to the owner for approval before it is built,
as Sproutvale's was.

**Done when:**
- Each story can be played start to finish with a gamepad only, in its own e2e run.
- No new quest objective is a kill count; a content test checks it.
- No Pacha spell is sold or dropped anywhere but the Grand Wizard's shop; a content test checks it.
- No existing dialogue line changed in Phase A; a test compares `dialogue.ts` with `main`.
- Every new asset shows its placeholder, and replacing one is a manifest change only.
- The budgets pass with Pacha baked, and the world tests are on.
- Every region has residents, crowds and animals, and a walk from Sproutvale to the Frostspine never
  goes a minute without seeing someone or something alive; the perf test passes on low, medium and
  high with every crowd and animal cap full.

## 8. Risks

- **The dream layer** changes what exists and collides depending on a player state. Co-op will need
  it per player. Keep it in the sim, tested like the rest.
- **Mastery points on top of level points** may make the Magic branch too strong. Run the bot balance
  check with Mastery 10.
- **The gun classes in Pacha**: test that the Soldier can finish every trial.
- **Placeholders that stay forever**: every placeholder is in §10, so the art pass knows what is
  waiting.
- **Other agents in the repo**: each pack, and `world-src/pacha`, is claimed by one task at a time.
  The spell mechanic belongs to the other session; Phase 4 builds on it and never edits it in
  parallel.
- **Crowds and animals cost frames**: they are render-only and instanced, with a cap per quality
  setting, and a region with too many drops its farthest actors first. The perf test runs the busiest
  spot (the Bellmere market, every cap full) on low.
- **Too many voices**: 34 new people with barks can bury the quest-givers. Barks only fire on the
  first pass and then rarely, and quest-givers keep their marker so they stand out.
- **Moved collection spots and levels**: a spot moved into Bellmere or the Willowrun puts an early
  quest near stronger camps. The quest's own monsters keep today's levels; the route there is the
  risk, so check each one with a level-appropriate run.

## 9. Placeholders

- **Characters:** `NpcView` already draws a greybox villager (a robed capsule and a head) for a model
  key with no file. Each character gets its own key (`npc_<id>`), a body height and a tint. No new
  code.
- **Creatures (new code):** a `PlaceholderMonsterView` and a `placeholder` field on `EnemyDef`, with
  eight shapes built from primitives (**blob, biped, quadruped, floater, serpent, crystal, rooted
  plant, swarm mote**), a colour, a glow and a size. It animates by squash and stretch (wind-up,
  lunge, hit, death), and the existing telegraphs and `BodyGlow` show the attacks. Dream-touched and
  Pacha creatures glow violet and shed motes. A boss is its creature's shape, bigger, with a crown of
  light.
- **Residents and crowds:** residents are the same greybox villagers. Crowd figures are instanced
  greybox capsules in the region's tints, each holding a prop from §10.8 (a broom, a hoe, a basket).
- **Animals (new code, small):** six primitive shapes at real size, with a colour: **grazer** (cows,
  sheep, goats, deer), **small runner** (rabbits, hares, marmots, squirrels, cats, otters), **ground
  bird** (hens, pigeons, ducks, crows, gulls, egrets), **fish** (koi, salmon, canal and cave fish,
  dream-fish), **crawler** (frogs, snails) and **flyer** (bats and eagles, through `BirdFlight`).
  Bees and Pacha's mote-sprites use `AmbientLife`'s insect swarms; sky-whales are a flat silhouette
  card.
- **Buildings and structures:** greybox boxes and cylinders with the right footprint and height, so
  the layout and collision are final even before the art.
- **Items and staffs:** existing props and staff meshes, re-tinted; icons are coloured glyphs.
- **VFX:** the existing spell effects, re-tinted. **Audio:** the closest existing sound.

## 10. The asset list

Each asset has an id (its manifest key), what it is, whether it is **new** or **reuses** something
that already exists, its placeholder, and a design brief for the art pass. Nothing here is made yet.

Kinds: **B** building or structure, **C** character, **M** monster or creature, **P** prop or
interactable, **I** item (an icon, and a model if it is held or worn), **V** visual effect, **A**
audio, **U** interface.

### 10.1 Shared by every story

| Id | Kind | New / reuse | Placeholder | Design brief |
|---|---|---|---|---|
| `vfx_dream_grade` | V | new | colour grade only | the dream look: violet shift, softened edges, a huge pale moon, slow petals |
| `vfx_dream_touched` | V | new | violet emissive | a violet glow and drifting motes for any dream-touched creature |
| `vfx_boss_crown` | V | new | a ring of light | the halo that marks a named boss |
| `vfx_warded_hit` | V | new | grey spark | a dull, deflected spark when a physical hit meets a ward |
| `ui_lucidity_meter` | U | new | a bar | a crescent-moon meter that empties as the dream fades |
| `ui_mastery_ranks` | U | new | numbers | ten rank badges, from a sprout to a full star |
| `ui_ley_compass` | U | new | an arrow | a brass compass needle at the top of the screen |
| `ui_warded_rune` | U | new | a glyph | the small rune over a warded creature's health bar |
| `sfx_sleep`, `sfx_wake` | A | new | the shrine sound | falling asleep (a soft swell) and waking (a sudden breath) |
| `sfx_warded_thud` | A | new | the block sound | a hit that does nothing |
| `mus_dream` | A | new | the Sproutvale theme, slowed | the music in dreams |

### 10.2 Act One: The Dreamer's Path

| Id | Kind | New / reuse | Placeholder | Design brief |
|---|---|---|---|---|
| `npc_granny_nod` | C | new | greybox 1.5 m, night blue | a tiny, stooped dream-reader in a star-pattern shawl, a dream journal under her arm, sleepy eyes |
| `npc_voice_in_dream` | C | new (the Grand Wizard's model) | see-through greybox | the Grand Wizard as a tall silhouette with a starlit edge, his face never clear |
| `mon_fadeling` | M | new | floater, grey and see-through | a faded, half-there wisp of a figure, like a forgotten dream |
| `mon_great_fadeling` | M | new | big floater | a fog-grey giant of a Fadeling with dream anchors orbiting it |
| `mon_sleepwalker_grub` | M | new | blob, violet | a fat pale grub with closed eyes, sleep-crawling |
| `bld_dream_stairs` | B | new (dream only) | greybox steps | moonlight stairs that climb from Watchtower Hill into the sky |
| `bld_sky_tear` | B | new (dream only) | a flat card | a rift in the sky with Pacha visible through it: floating islands, a tower of light |
| `bld_dreamgate` | B | new | a greybox arch | a door of twisted roots filled with moonlight, in the Echo Pit's wall |
| `prop_dream_anchor` | P | new | a glowing sphere | a slow-spinning mote of light on the ground |
| `prop_signpost_dream` | P | reuse the signpost | the same | its dream copy: the words rearrange when read twice |
| `prop_upside_tree`, `prop_uphill_river`, `prop_moon_low` | P | new (dream only) | re-used tree, decal, sphere | the three dream signs |
| `prop_dreamers_cache` | P | reuse a chest | re-tinted chest | an old chest grown over with pale roots |
| `itm_dreamcatcher` | I | new | ring icon | a willow hoop, a sky feather, moon-thread web |
| `itm_willow_hoop`, `itm_sky_feather`, `itm_moon_thread` | I | new | icons | its three parts |
| `itm_dream_journal_page`, `itm_lucid_shard`, `itm_star_seed`, `itm_dream_incense` | I | new | icons | a torn page; a clear crystal; a tiny seed with a star inside; a stick of violet incense |
| `vfx_dreamgate_open` | V | new | a light flash | the root door pulling apart into moonlight |
| `sfx_dreamgate` | A | new | the portal sound | a deep, slow chime |

### 10.3 Bellmere: "The Silent Bell"

| Id | Kind | New / reuse | Placeholder | Design brief |
|---|---|---|---|---|
| `npc_mayor_gilda` | C | new | greybox 1.8 m, gold | a round, cheerful Pepe in a gold mayor's sash and chain |
| `npc_pip` | C | new | greybox 1.3 m, bronze | a small Pepe bell-ringer with a rope over the shoulder and a too-big cap |
| `npc_wren` | C | new | greybox, navy | a weathered Harbourmistress in a navy coat with a spyglass |
| `npc_old_tolly` | C | new | greybox 1.7 m, soot | a stocky bellfounder in a leather apron, arms black to the elbow |
| `npc_sergeant_brass` | C | new | greybox 1.9 m, steel | a tall keep guard in dented armour, a big moustache |
| `mon_pilfer_jay` | M | new | small floater, blue | a cheeky jay with a little sack strapped to its chest |
| `mon_jay_matriarch` | M | new | big floater | a huge, regal jay with a crown of stolen coins |
| `mon_canal_lurker` | M | new | serpent, dark green | a long eel-like thing with barnacled ridges |
| `mon_cobblewalker` | M | new | blocky biped, grey | a walking heap of cobblestones with moss in its joints |
| `mon_old_mortar` | M | new | big blocky biped | a Cobblewalker built from a whole old wall, a gate arch for a chest |
| `mon_hush_moth` | M | new | floater swarm, violet | small grey-violet moths with felt wings that make no sound |
| `mon_hush_queen` | M | new | big floater | a great moth whose wings are covered in closed eyes |
| `bld_bell_frame` | B | reuse the clock tower | the same | a bell frame at the top of `town_clock_tower` (new attachment) |
| `bld_foundry` | B | new | greybox, 8 × 10 m | Tolly's foundry: a stone building with a chimney, a big bellows and a casting pit |
| `bld_jay_nest` | B | new | greybox | a huge, messy nest of twigs and coins on the clock tower roof |
| `prop_great_bell_old`, `prop_great_bell_new` | P | new | a cylinder | the cracked old bell, and the new one with a fresh inscription |
| `prop_sunken_crate` | P | reuse a chest | re-tinted chest | a barnacled crate on the canal steps |
| `prop_rubble_pile`, `prop_bellows`, `prop_casting_mould` | P | new | greybox | the rubble heap, the foundry bellows, the clay bell mould |
| `itm_bell_clapper`, `itm_bell_bronze`, `itm_cobble_heart`, `itm_silver_wing`, `itm_stolen_purse`, `itm_mortars_keystone` | I | new | icons | the clapper; a bronze ingot; a warm red stone; a silver moth wing; a little purse; a carved keystone |
| `itm_verse_of_bells` | I | new | icon | a bronze rubbing of the inscription |
| `itm_tollys_tuning_fork`, `itm_keep_guard_robe`, `itm_pips_rooftop_map` | I | new | icons | the reward charm, robe and map |
| `vfx_bell_ring` | V | new | a ring wave | a visible ring of sound rolling out over the town |
| `sfx_bell_true` | A | new | an existing chime | the great bell's true note |

### 10.4 The Willowrun: "The Stormless Mill"

| Id | Kind | New / reuse | Placeholder | Design brief |
|---|---|---|---|---|
| `npc_hazel` | C | new | greybox, flour white | Miller Pepe's sister: a sturdy millwright with a spanner in her belt |
| `npc_granny_fern` | C | new | greybox 1.5 m, moss green | a hunched hamlet elder in a mossy shawl, a walking stick with a bell |
| `npc_doctor_sprig` | C | new | greybox, white | a thin herbalist in a white coat full of jars |
| `npc_shepherd_bo` | C | new | greybox 1.6 m, wool brown | a sleepy young shepherd with a crook |
| `npc_ferryman_lute` | C | new | greybox, river blue | a quiet ferryman with a long pole and a fishing hat |
| `mon_blight_beetle` | M | new | small quadruped, brown | a beetle with a rotten-fruit shell |
| `mon_scarecrow_husk` | M | new | thin biped, straw | a field scarecrow with a turnip head that moves when you look away |
| `mon_hollow_scarecrow` | M | new | huge biped | a giant scarecrow with a lightning bolt in a cage for a heart |
| `mon_mudback` | M | new | blob, mud brown | a lumpy mud creature with reeds sticking out |
| `mon_old_mudgut` | M | new | huge blob | a Mudback the size of a cart, with a key glinting in its belly |
| `mon_spark_hare` | M | new | fast quadruped, yellow | a hare with sparks for whiskers |
| `mon_hare_king` | M | new | big quadruped | a huge hare with a mane of lightning |
| `bld_weir_sluice` | B | new | greybox | a wooden weir across the river with a sluice gate and a lever |
| `bld_storm_stone` | B | new | greybox standing stone | a tall carved stone on the hilltop, its runes lit when it sings |
| `bld_sprig_hut` | B | new | greybox, 5 × 5 m | the herbalist's hut, drying herbs at the eaves |
| `bld_mill_rod` | B | reuse the mill | an attachment | a copper lightning rod on top of `river_mill` |
| `bld_ferry` | B | reuse the dock and boat | the same | a rope ferry from `river_dock` and `river_boat` |
| `prop_seed_chest`, `prop_rope_crate` | P | reuse a chest | re-tinted chest | a farmer's seed chest; a ferryman's crate |
| `prop_beetle_nest`, `prop_scarecrow_post` | P | new | greybox | a rotten mound; an empty post |
| `prop_lost_lamb` | P | new | a tiny greybox | a little lamb, frightened, among the knolls |
| `prop_blight_patch` | V | new | a decal | a rot stain on the field |
| `itm_blight_shell`, `itm_husk_straw`, `itm_weir_key`, `itm_storm_spark_jar`, `itm_caged_lightning` | I | new | icons | a shell; a bundle of straw; a heavy key; a jar of sparks; a lightning bolt in a cage |
| `itm_verse_of_storms` | I | new | icon | a rubbing of the storm stone's runes |
| `itm_ferns_rain_shawl`, `itm_wool_charm` | I | new | icons | the reward robe and charm |
| `vfx_storm` | V | new | rain particles | the first storm: rain, dark clouds, lightning strikes |
| `sfx_thunder`, `sfx_rain` | A | new | existing | the storm |

### 10.5 The Maple Terraces: "Lanterns of the Long Night"

| Id | Kind | New / reuse | Placeholder | Design brief |
|---|---|---|---|---|
| `npc_keeper_juniper` | C | new | greybox, saffron | a calm temple keeper in a saffron robe with a lantern pole |
| `npc_lamplighter_ember` | C | new | greybox 1.5 m, red | an eager young lamplighter with soot on the nose |
| `npc_gardener_bonsai` | C | new | greybox 1.4 m, deep green | Farmer Broccoli's cousin: a small, neat Broccoli with pruning shears |
| `npc_master_still` | C | new | greybox 2.0 m, grey | a tall old monk who never seems to move |
| `mon_lantern_moth` | M | new | floater, amber | a moth with wings like lantern paper |
| `mon_wick_eater` | M | new | huge floater | a moth queen whose body glows with every light it has swallowed |
| `mon_bamboo_stalker` | M | new | very thin biped, green | a stick-thin creature that stands like a bamboo stem |
| `mon_shadow_in_bamboo` | M | new | tall biped, dark | a taller, darker Stalker carrying the Temple Key on a cord |
| `mon_stone_koi` | M | new | floater, white and orange | a stone carving of a koi that swims through the air |
| `mon_shrine_lion` | M | new | quadruped, stone | a temple guardian lion with a pearl in its mouth |
| `bld_terrace_lanterns` | B | reuse `zen_lantern` | lit and unlit states | the five lower-terrace lanterns |
| `bld_great_lantern` | B | new | greybox, 3 m | a huge stone lantern on the pagoda terrace |
| `bld_scroll_altar` | B | new | greybox | a low altar inside `zen_temple` with a locked scroll case |
| `prop_koi_chest` | P | reuse a chest | re-tinted chest | a lacquered koi-keeper's chest |
| `prop_bamboo_shoot` | P | new | a small cone | a fresh bamboo shoot |
| `itm_koi_oil`, `itm_temple_key`, `itm_ember_wick`, `itm_lions_pearl` | I | new | icons | a jar of glowing oil; a lacquered key; a burning wick; a pearl |
| `itm_verse_of_embers` | I | new | icon | the temple scroll |
| `itm_lamplighters_hood`, `itm_still_mind_charm`, `itm_bamboo_pie` | I | new | icons | the rewards |
| `vfx_lantern_flame`, `vfx_snuff_smoke` | V | new | existing fire | a lantern flame and the smoke when a moth puts it out |

### 10.6 The Frostspine: "The Lost Climbers"

| Id | Kind | New / reuse | Placeholder | Design brief |
|---|---|---|---|---|
| `npc_guide_hollis` | C | new | greybox, rope tan | a weathered mountain guide with rope coils over both shoulders |
| `npc_innkeeper_marrow` | C | new | greybox 1.9 m, brown | a big, warm innkeeper with a soup ladle |
| `npc_climber_juno` | C | new | greybox, orange | a young climber in an orange coat, frost in her hair |
| `npc_old_flint` | C | new | greybox 1.7 m, ash grey | an old watchman with a lantern and a long grey beard |
| `npc_cook_pottage` | C | new | greybox 1.5 m, white | a round cook in an apron |
| `mon_snowburrow` | M | new | quadruped, white | a mole-like snow beast with big digging claws |
| `mon_rime_hawk` | M | new | floater, ice blue | a hawk with frost-feathered wings |
| `mon_whisper_wraith` | M | new | see-through floater | a pale, singing shape in the wind |
| `mon_choir_wraith` | M | new | big floater, three faces | three Whisper Wraiths fused into one, singing in three voices |
| `mon_old_hoarfrost` | M | new | house-sized crystal biped | an ancient ice giant with a glowing blue heart |
| `bld_tarnhollow_inn` | B | new | greybox, 12 × 10 m | a two-storey timber inn with a snowy roof, a lit window and a smoking chimney |
| `bld_signal_fire` | B | reuse `mtn_watchtower_ruin` | an attachment | an iron brazier at the top of the Ruined Watch |
| `bld_eyrie_camp` | B | new | greybox | a climbers' tent and rope gear on the Eyrie shelf |
| `bld_singing_ice` | B | new | greybox crystal | a tall ice formation that hums in the wind |
| `bld_cairns` | B | new | stacked boxes | four stone cairns on the high ridges |
| `prop_abandoned_pack`, `prop_firewood_cache`, `prop_woodpile`, `prop_cairn_cache` | P | reuse a chest and new | greybox | climbers' packs, firewood, a cache under the last cairn |
| `itm_junos_journal`, `itm_frozen_locket`, `itm_heart_of_hoarfrost` | I | new | icons | a frost-stiff journal; a locket in ice; a glowing blue heart |
| `itm_verse_of_frost` | I | new | icon | a shard of the singing ice |
| `itm_junos_crampons`, `itm_tarnhollow_stew` | I | new | icons | the rewards |
| `vfx_burrow_burst`, `vfx_frost_patch`, `vfx_wraith_fade` | V | new | existing | the snow burst telegraph; frost on the ground; wraiths fading in and out |
| `sfx_singing_ice` | A | new | a chime | the ice's song (the Verse of Frost's melody) |

### 10.7 Pacha

**Places and buildings:**

| Id | Kind | New / reuse | Placeholder | Design brief |
|---|---|---|---|---|
| `world_pacha` | B | new | baked greybox terrain | the whole region: a central hill (the Heartwood), four lands around it, mist chasms between |
| `sky_pacha` | V | new | colour settings | a violet dusk sky, a big pale moon, slow stars |
| `bld_wizards_spire` | B | new | greybox tower, 12 m wide, 40 m tall | the Grand Wizard's tower: twisted stone and living wood, glowing windows, a spiral stair outside |
| `bld_spellbook_stall` | B | new | greybox | the shop at the Spire's foot: shelves of floating spell tomes |
| `bld_fennel_workshop` | B | new | greybox | a workshop in a hollow tree, staffs drying on racks |
| `bld_pacha_shrine` | B | reuse the shrine | re-tinted | Pacha's shrines, in moonstone |
| `bld_spellcourt` | B | new | greybox circle | practice grounds: rune circles on the ground and target posts |
| `bld_root_walls` ×4 | B | new | greybox walls | the four walls of roots that seal each land, opened by its verse |
| `bld_root_bridges` ×4 | B | new | greybox bridges | four living-root bridges to the Heartwood |
| `bld_heartwood_tree` | B | new | greybox, 60 m | a vast hollow tree with four sockets for the Hearts, its inside the final arena |
| `bld_emberbloom_set` | B | new | greybox | fire land: glowing red flowers, cracked warm ground, ember vents |
| `bld_rimepetal_set` | B | new | greybox | frost land: a low mire with ice-petal flowers and frozen pools |
| `bld_stormthistle_set` | B | new | greybox | storm land: high cliffs, giant thistle spires that crackle |
| `bld_moonlit_library` | B | new | greybox ruins | a roofless library, its bookshelves crumbling, books floating in the air |
| `bld_warden_arenas` ×4 | B | new | greybox rings | each Warden's ring, styled to its land |
| `bld_illusion_wall` | B | new | a see-through box | a stretch of cliff or hedge that is not really there |
| `bld_hidden_groves` ×5 | B | new | greybox | five secret glades behind illusion walls, each with a cache |
| `bld_ley_stone` ×12 | B | new (in the overworld) | greybox pillar | a standing stone with a thin beam of light, in a hidden spot in each region |
| `bld_dream_secrets` ×6 | B | new (dream layer) | greybox | the six dream-only places (bridges to a cliff top, a garden above a roof and so on) |
| `prop_pacha_flora` | P | new | re-tinted plants | glowing flowers, mushrooms and floating spores |
| `prop_pacha_caches` | P | reuse a chest | re-tinted | Wizard's Caches, Grove caches and Dream Caches |
| `prop_elemental_flowers` ×12 | P | new | small greybox | the trial objects: ember-flowers, frost-lilies, storm-thistles, chained tomes |
| `prop_heart_sockets` | P | new | greybox | the four sockets in the heart-tree |

**Characters:**

| Id | Kind | New / reuse | Placeholder | Design brief |
|---|---|---|---|---|
| `npc_grand_wizard` | C | new | greybox 2.0 m, deep blue with a glow | a very old, very tall wizard: a starry blue robe, a pointed hat that bends, a beard down to his knees, a staff with a floating moon |
| `npc_fennel` | C | new | greybox 1.6 m, bark brown | a gnarled wandwright with bark-like skin and wood shavings in his hair |
| `npc_echo_of_pip` | C | new | see-through greybox 1.3 m | Pip, made of soft bronze light |

**Creatures and bosses:** one id each, `mon_<name>`, for the 16 creatures and 8 bosses in §6.8: Mote,
Sigil Construct (and the 5 lesson and 8 Rank variants, one tint each), Puffcap, Cinderling, Ashbloom,
Kiln Toad, Frostmoth, Bog Sleeper, Glacier Shell, Thistle Imp, Static Kite, Conductor Totem,
Inkling, Glass Moth, Page Wraith, Nightmare Sprout; the Thrice-Burnt, Old Winterbloom, the
Stormherd, the Unwritten, the Unsung, Nightcap, the Ink Tyrant, Spark of the Herd. Each one's design
brief is its row in §6.8: the shape, the colour of its land, and what it does.

**Items:**

| Id | Kind | Design brief |
|---|---|---|
| `itm_tome_<spell>` ×8 | I | a spell tome per spell, each cover in its element's colour |
| `itm_sigil_<lesson>` ×5, `itm_rank_sigil_<n>` ×8 | I | glowing rune discs |
| `itm_staff_<name>` ×9 | I | the staffs of §6.9: Glowcap (a mushroom head), Emberbloom (a red flower), Rimepetal (ice petals), Stormthistle (a thistle crackling), Bellwood (a small bell), Dreamer's Crook (a crook with a moon), Heartwood (living wood with four inset gems), and Fennel's two |
| `itm_seers_eye`, `itm_ley_compass`, `itm_starlit_map`, `itm_waystone` | I | a glass eye on a chain; a brass compass with a star needle; a map that glows; a smooth moonstone |
| `itm_heart_<element>` ×4, `itm_last_verse` | I | the Wardens' hearts; a page of light |
| `itm_library_page` ×6, `itm_hunt_trophy` ×3 | I | torn pages with moving words; the three hunts' trophies |
| `itm_starweave_robe`, `itm_starweave_charm` ×3 | I | a dark robe with stars that drift across it, and its charms |

**Effects and audio:**

| Id | Kind | Design brief |
|---|---|---|
| `vfx_spell_<spell>` ×8 | V | the new spells: Ice Lance (a blue spear), Emberfall (falling embers), Thunderclap (a white ring), Moonstep (a silver blink), Petal Ward (a shell of petals), Arcane Orb (a slow violet sun), Mote Familiar (a little orbiting light), Starfall (falling stars) |
| `vfx_illusion_reveal` | V | an illusion wall shimmering away under the Seer's Eye |
| `vfx_ley_beam` | V | a Ley Stone's beam, brighter as you come close |
| `vfx_unsung_phases` | V | the Unsung's colour turning through fire, frost and storm |
| `mus_pacha`, `mus_pacha_combat`, `mus_unsung`, `mus_old_song` | A | Pacha's theme, its fight version, the final boss, and the old song itself (the epilogue, sung) |
| `amb_pacha` | A | wind chimes, soft hum, distant bells |
| `sfx_spell_<spell>` ×8 | A | a sound per new spell |
| `vo_grand_wizard` | A | voice blips for his lines (the game has no voice acting) |

### 10.8 Life in every region

**Residents and travellers (C):** every one is new and a greybox villager, its height and tint as in
§5.6. The brief is the art pass's.

| Id | Placeholder | Design brief |
|---|---|---|
| `npc_dill`, `npc_bean` | greybox 1.1 m, green and yellow | two Sprout children, one with a twig sword, one with a missing tooth |
| `npc_baker_rye` | greybox, flour white | a broad baker with flour to the elbows and a pie on a paddle |
| `npc_fisher_reed` | greybox, reed green | a thin, still fisher in a reed hat, a pipe that never goes out |
| `npc_postie_clover` | greybox, red cap | a quick courier with a red cap and a satchel bursting with letters |
| `npc_honey_pepe` | greybox, honey yellow | a beekeeper Pepe in a veiled hat with a smoker |
| `npc_lark_busker` | greybox, patchwork | a street fiddler in a patchwork coat, a hat at her feet |
| `npc_coral_fishmonger` | greybox, sea green | a loud fishmonger in rubber boots with a cleaver and a tray of fish |
| `npc_ferro_boatman` | greybox, striped | a lanky boatman in a striped shirt, standing in a punt with a pole |
| `npc_miss_quill` | greybox, plum | a tall, strict teacher with a quill behind her ear and a pointer stick |
| `npc_sweeper_tib` | greybox, grey | a small, sharp-eyed sweeper leaning on a broom twice his height |
| `npc_tuck` | greybox 1.4 m, flour white | a scrawny mill apprentice with a sack on each shoulder |
| `npc_suds` | greybox, blue apron | a strong washerwoman with sleeves rolled up and a washboard |
| `npc_dock_kid_a`, `npc_dock_kid_b` | greybox 1.1 m | two children on the dock, one with a full bucket, one with an empty one |
| `npc_brushwell` | greybox, paint-spattered | an elderly painter with a beret and a long brush |
| `npc_brother_rake` | greybox, grey robe | a calm monk with a wooden rake |
| `npc_pilgrim_sage` | greybox, white | an old pilgrim with a staff, a straw hat and prayer beads |
| `npc_herder_brindle` | greybox, wool brown | a weathered herder in a sheepskin coat with a crook |
| `npc_old_rook` | greybox 1.6 m, ash grey | a hermit wrapped in furs, a raven-feather cloak, a cracked lantern |
| `npc_ice_fisher_a`, `npc_ice_fisher_b` | greybox, wool tints | two bundled fishers on stools, one tall, one round |
| `npc_easel` | greybox, paint-spattered | a young painter, all elbows, with too many canvases |
| `npc_splash` | greybox, swim stripes | a wiry cliff-diver in a striped swimsuit, always dripping |
| `npc_knotwell` | greybox, rope tan | a rope-keeper with coils of rope over both shoulders |
| `npc_old_murmur` | greybox 1.5 m, mist white | a very old woman who seems half-made of mist, eyes always closed |
| `npc_truffle` | greybox 1.3 m, mushroom brown | a round forager with a basket of glowing mushrooms and a head lamp |
| `npc_wick` | greybox, lamp-oil amber | a gaunt lamp-keeper with a long taper and soot on his face |
| `npc_fizz`, `npc_mira`, `npc_spud` | greybox, apprentice robes | three young apprentices: one singed, one serious with a book, one with a pot on his head |
| `npc_talking_mushrooms` | small greybox ring, glowing caps | a ring of five mushrooms with faces, each a different size |
| `npc_bard_tamberly` | greybox, wine red | a travelling bard in a feathered hat with a lute on her back |
| `npc_mags_pedlar` | greybox, patched brown | a stout pedlar in a patched coat, pots and charms hanging off her |

**Crowds (C, render-only):** each is a greybox capsule in the region's tints with a prop.

| Id | Where | Design brief |
|---|---|---|
| `crowd_villager` | Sproutvale, Bellmere | an ordinary Sprout or Pepe walking, carrying a basket |
| `crowd_farmhand` | Sproutvale, the Willowrun | a farmer with a hoe or a scythe |
| `crowd_shopper` | Bellmere market | a shopper with a bag, stopping at stalls |
| `crowd_child` | Bellmere (Miss Quill's class), Sproutvale | a small child in a line or running |
| `crowd_guard` | Bellmere keep | a guard walking the wall with a spear |
| `crowd_monk` | the Maple Terraces | a monk sweeping or bowing |
| `crowd_pilgrim` | the Maple Terraces, the roads | a pilgrim with a staff and a pack |
| `crowd_porter` | the Frostspine | a porter bent under a big pack |
| `crowd_traveller` | Mistwatch, the inns | someone sitting, eating or warming their hands |
| `crowd_lantern_spirit` | Pacha | a small floating lantern with a face of light |

**Animals (M, render-only):** each uses one of the six shapes in §9.

| Id | Shape | Where | Design brief |
|---|---|---|---|
| `amb_hen` | ground bird | Sproutvale | a plump hen that pecks and flaps away |
| `amb_rabbit` | small runner | Sproutvale Orchard | a brown rabbit that freezes, then bolts |
| `amb_cow` | grazer | Sproutvale, the Willowrun | a patched cow that grazes and swishes its tail |
| `amb_crow` | ground bird | Sproutvale scarecrows | a black crow that hops and caws |
| `amb_frog` | crawler | the Millrun | a green frog that jumps into the water |
| `amb_pigeon` | ground bird | Bellmere plaza | a grey pigeon; the flock bursts up when you run through |
| `amb_cat` | small runner | Bellmere roofs | a ginger cat that naps and stretches |
| `amb_gull` | ground bird | Bellmere harbour | a gull on the posts that squawks |
| `amb_canal_fish` | fish | Bell Canal | a dull silver fish under the surface |
| `amb_sheep` | grazer | the Willowrun knolls | a woolly sheep in a flock |
| `amb_duck` | ground bird | the Willowrun river | a duck paddling with ducklings behind |
| `amb_deer` | grazer | the Willowrun, the Maple Terraces | a deer that lifts its head and bounds off; at the torii it dips its head |
| `amb_jump_fish` | fish | the Willowrun | a fish that leaps out and back in |
| `amb_bee` | insect swarm (`AmbientLife`'s) | the Sproutvale Orchard | a bee swarm around the honey logs |
| `amb_koi` | fish | the Maple Terraces ponds | orange and white koi circling slowly |
| `amb_egret` | ground bird | the Maple Terraces | a white egret standing on one leg |
| `amb_squirrel` | small runner | the Maple Terraces | a red squirrel that runs up a trunk |
| `amb_goat` | grazer | the Frostspine | a mountain goat on a cliff ledge |
| `amb_marmot` | small runner | the Frostspine | a marmot that pops up, whistles, and drops down |
| `amb_snow_hare` | small runner | the Frostspine | a white hare, seen when it moves |
| `amb_eagle` | flyer | the Frostspine | an eagle circling very high |
| `amb_otter` | small runner | the Veilfalls pool | an otter floating on its back |
| `amb_salmon` | fish | the Veilfalls cascades | a salmon leaping up the steps of the falls |
| `amb_bat` | flyer | the Rootdeep | a bat flock that scatters from your light |
| `amb_glow_snail` | crawler | the Rootdeep walls | a snail with a glowing shell |
| `amb_cave_fish` | fish | the Rootdeep pools | a pale, blind fish |
| `amb_dream_fish` | fish | Pacha | a see-through fish swimming through the air |
| `amb_sky_whale` | silhouette card | Pacha | a huge whale shape drifting far overhead |
| `amb_mote_sprite` | insect swarm, glowing | Pacha | a tiny light that follows you, then scatters |

**Structures, props, items, effects and audio:**

| Id | Kind | New / reuse | Placeholder | Design brief |
|---|---|---|---|---|
| `bld_mistwatch_camp` | B | new | greybox tents | three canvas tents, a drying rack, a cookfire and a lookout post at Lowveil |
| `bld_rooks_hollow` | B | new | greybox | a rock hollow with a hide door below the Eyrie |
| `bld_ice_holes` | B | new | flat discs | two holes cut in the Tarn's ice, with stools beside them |
| `bld_mushroom_ring` | B | new | greybox | the Talking Mushrooms' ring in the Waking Glade |
| `prop_broom`, `prop_hoe`, `prop_rake`, `prop_basket`, `prop_sack`, `prop_pack` | P | new | primitives | the props the crowds hold |
| `prop_fishing_rod`, `prop_fiddle`, `prop_lute`, `prop_satchel`, `prop_washboard`, `prop_bee_smoker` | P | new | primitives | the residents' props |
| `prop_bread_oven` | P | new | greybox dome | Rye's round clay bread oven on Sproutvale's green |
| `prop_easel`, `prop_canvas` | P | new | primitives | a painter's easel and canvas (Brushwell and Easel) |
| `prop_punt` | P | new | a flat box | Ferro's canal boat |
| `prop_pedlar_cart`, `amb_mule` | P, M | new | box on wheels; grazer | Mags's cart of pots and charms, pulled by a patient grey mule |
| `prop_laundry_line` | P | new | a line of cards | laundry strung between Bellmere balconies and on the Willowrun bank |
| `prop_amber_fan` | P | new | a glowing card | an amber mineral fan on the Veilfalls cliffs (The Painter's Pigment) |
| `prop_ring_glint` | P | new | a sparkle | the glint of the ring under the spray (The Diver's Ring) |
| `itm_amber_pigment`, `itm_veilfalls_painting`, `itm_divers_ring` | I | new | icons | a pinch of amber powder; a small painting of the falls; a silver ring with a blue stone |
| `itm_pedlar_tonic`, `itm_pedlar_charm` | I | new | icons | Mags's tonics and simple charms |
| `vfx_pigeon_scatter`, `vfx_salmon_splash`, `vfx_apprentice_fizzle` | V | new | particles | feathers; a splash; a spell that fizzles into smoke |
| `ui_bark_bubble` | U | new | a text bubble | the one-line bark over a resident's head |
| `sfx_song_fragment_1`–`_6` | A | new | a hummed tune | Tamberly's six fragments of the old song, one per hub |
| `sfx_fiddle_busk` | A | new | an existing tune | Lark's fiddle, which changes once the bell rings true |
| `amb_crowd_market`, `amb_crowd_temple`, `amb_crowd_camp` | A | new | murmur loops | the sound of a busy market, a quiet temple, a camp at night |
| `sfx_animals` | A | new | about 15 sounds | clucks, moos, bleats, quacks, caws, croaks, a marmot whistle, an eagle cry, a gull, bats, a splash |

### 10.9 Totals

| Kind | Count (about) |
|---|---|
| Characters | 58: 24 for the stories (Act One 2, regions 19, Pacha 3; 23 models, the Voice shares the Grand Wizard's) and 34 residents and travellers (§5.6) |
| Crowd figures | 10 types |
| Animals | 30 (29 kinds and the mule), six placeholder shapes |
| Creatures and bosses | 52 (Act One 3, regions 25, Pacha 24) |
| Buildings, structures and places | about 65 (including 12 Ley Stones, 6 dream secrets, 5 groves, and Mistwatch) |
| Props and interactables | about 65 |
| Items | about 105 |
| Effects | about 35 |
| Audio | about 55 |

## 11. Questions for the owner

**Decided 2026-12-08** (the owner left them to the orchestrator): 1 yes, the first Sproto; 2 Arcane
Bolt; 3 Sprouts; 4 keep the names; 5 their own batch; 6 yes, tuned for 20–30. Details are in
`2026-12-08-pacha-implementation-plan.md` §1, "Owner decisions".

1. **Is the Grand Wizard the first Sproto**, grown old in Pacha, or someone else who knew him? The
   plan leaves it open, so either can be the final reveal.
2. **Gun classes in Pacha**: should Gunfire become Arcane Bolt there (recommended), or should guns
   just be weak there?
3. **Spell prices**: Sprouts (as planned, with no new code), or a currency only Pacha drops?
4. **Names**: Granny Nod, the Fadelings, Pacha's lands, and every new character and creature are
   first drafts. Keep or rename?
5. **Residents' lines**: the 34 new people in §5.6 need barks and talk. Should they be drafted with
   the questlines' dialogue and approved together, or as their own batch?
6. **Levels 21–30**: should Mastery 7–10, the Rank trials and the hunts be tuned for 20–30, so Pacha
   is also the end-game?
