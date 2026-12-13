# Pacha balance pass (plan §8, Q1)

2026-12-11. Wave 4 QA, step Q1. This pass covers Pacha's creatures, Wardens, the Unsung, the Lucid Hunts
and the Rank Constructs. It runs every class at Mastery 1 and 10 and at levels 20, 25 and 30, then
again on the route's schedule. Today's regions are run alongside for comparison. It also checks how
fast Mastery ranks come, when the trials open, and what spells cost against what the player earns.
It ends with the tuning, as code.

**In short**

- The current `MASTERY_XP` table is about six times too cheap for what Act Two pays.
  - Rank 7 comes on the Glade's first camps and rank 10 after the first hunt.
  - Every trial gate is met with rank 10 already in hand.
  - The new table puts one rank on each trial, from 3 to 6, and leaves 7–10 for the end-game.
- Prices fit. Each trial pays about 950–1,100 Sprouts, and every tome is bought on the step its rank
  opens, starting from an empty purse. Ice Lance comes down to 250 so it can be bought with the
  Wizard's Gifts.
- On schedule, the Wizard and the Pepe Warrior win every camp, Warden, hunt and Rank Construct except
  the Unsung. Two bosses were out of line:
  - The Thrice-Burnt was five levels above its land's camps (21). It comes down from 26 to 23.
  - The Unsung could not be beaten by the bot in any kit, and still can't on schedule. It is trimmed,
    but it needs an owner playtest. See "Not numbers" below.
- **The Soldier can't finish every trial on schedule** (plan §8's risk). It loses the Stormherd and the
  Ink Tyrant and barely wins the Unwritten at the level and rank each opens at. With five more levels
  it wins them all except the Ink Tyrant. No number was changed for it; the owner decides.
- Mastery 10 doesn't break the Magic branch. At the same level, a Mastery 10 build kills Pacha's camps
  1.7–3× as fast as Mastery 1. But it gets there only after the story, and its Wardens and hunts still
  take 12–63 s.

## Method

- **The bot.** `tests/balance/pachaBot.ts` extends `tests/balance/bot.ts` for Pacha.
  - It plays each class with its Pacha weapon: the Raygun for gun classes, whose trigger casts Arcane
    Bolt in Pacha; Fighter's Might or Moonward for the others, and the Heartwood from rank 6.
  - It spends Mastery points on the Magic branch and level points on a fixed build per class.
  - It slots the four spells with the best damage per cooldown.
  - It dodges wind-ups and rolls through incoming shots, drinks a tonic below 35 % HP, and answers
    a Rank Construct's rune.
  - It weaves (light hits, then a woven spell) when it runs low on mana.
  - Seeds 1–5. A cell is the mean over the seeds the bot won; (w/5) means fewer than five wins.
- **The fights.** `tests/balance/pacha.balance.ts` defines them:
  - all 15 creature camps;
  - the four Wardens;
  - the Unsung, with its Nightmare Sprouts and also alone;
  - the three Lucid Hunts;
  - Rank Constructs 3–10.
  - Each is fought in a flat arena in Pacha.
- **Three runs.**
  - **The grid**: every class × Mastery 1 and 10 × level 20, 25 and 30.
  - **The schedule**: each fight at the Mastery rank and level the route reaches it at, with the
    spells the shop has sold by then.
  - **Today**: the same bot at Mastery 1 against today's camps of three (snowburrow to glowie agent)
    and the duel bosses (Choir Wraith L14 to Sproto Beast L30), each at its own level, outside Pacha.
- **"Mastery 0".** In code that is rank 1: `MASTERY_XP[0] = 0` is rank 1, with no Mastery points.
  The tables call it M1.
- **The route ledger.** `tests/balance/schedule.ts` walks Act Two in order and adds up XP, Mastery XP
  and Sprouts. The order:
  - the Waking;
  - the Glade and Spellcourt camps;
  - the Wizard's Gifts;
  - the Nightcap hunt;
  - each trial's land (camps, Warden, quest, caches, gate);
  - the other two hunts;
  - the Unsung;
  - the side quests.
  - Mastery Trials are done as soon as their rank opens, and tomes are bought as soon as rank and
    purse allow. It reads every number from content, so it stays current.
  - The player arrives at level 20 with **0 Sprouts**. That is the worst case: anyone who has played
    the base game arrives with more.
- **How to run.** `npm run test:balance`. It is off the `npm test` path; the Pacha grid takes about
  3.5 minutes. `BALANCE_OUT=<file>` writes every row as JSON.
  - All rows from this pass, before and after the tuning, are in `docs/qa/2026-12-11-pacha-balance.csv`.
- **The gates the run asserts.**
  - The Wizard at Mastery 10, level 30, wins every fight 4/5 or better, except the Unsung with its
    Sprouts.
  - On schedule, the Wizard wins every fight 3/5 or better, except the Unsung.
  - Every trial opens on arrival, with no grinding and its rank not coming two ahead.
  - Ranks 7–10 aren't reached before the Unsung falls, and rank 10 is within 30 camp clears after it.
  - Every tome is bought on the step it opens.

## Mastery ranks: how long each takes

A spell kill in Pacha pays three times the creature's XP in Mastery XP. Pacha's creatures are warded,
so nearly every kill is a spell's.

Act Two's route pays about 135,000 Mastery XP before the side quests:

- each land's camps and Warden: about 16,000–20,000;
- the hunts: about 17,000;
- the Unsung and its Sprouts: about 24,000;
- the Mastery Trials' rewards.

One Warden kill alone pays about 10,000.

**At today's table** (`[0, 300, 900, 1 900, 3 500, 5 600, 8 400, 12 000, 17 000, 24 000]`):

```text
Waking in Pacha                                                L20 rank 1 (0 MXP)  0 Sprouts
Glade and Spellcourt camps, the Ropes of Magic                 L22 rank 7 (11310 MXP)  399 Sprouts  bought itm_tome_ice_lance, itm_tome_emberfall
The Wizard's Gifts                                             L23 rank 7 (11310 MXP)  179 Sprouts  bought itm_tome_thunderclap
Hunt: Nightcap (Glade)                                         L25 rank 10 (27420 MXP)  409 Sprouts  bought itm_tome_moonstep, itm_tome_petal_ward
Trial of Embers: camps, thrice_burnt                           L26 rank 10 (43000 MXP)  551 Sprouts  [asks 2, had 10, grind 0]  bought itm_tome_arcane_orb
Trial of Frost: camps, old_winterbloom                         L27 rank 10 (59900 MXP)  520 Sprouts  [asks 3, had 10, grind 0]  bought itm_tome_mote_familiar
Trial of Storms: camps, stormherd                              L29 rank 10 (78480 MXP)  1431 Sprouts  [asks 4, had 10, grind 0]
Trial of Bells: camps, unwritten                               L30 rank 10 (96310 MXP)  806 Sprouts  [asks 5, had 10, grind 0]  bought itm_tome_starfall
Hunts: Ink Tyrant (Library), then Spark of the Herd (Storms)   L30 rank 10 (111610 MXP)  1346 Sprouts
The Unsung (Heartwood)                                         L30 rank 10 (135010 MXP)  2772 Sprouts  [asks 6, had 10, grind 0]
Side quests: Lost Pages, Ley Lines, Dream Secrets, Pip         L30 rank 10 (135010 MXP)  2772 Sprouts
rank 10: 0 more clears of the richest camp (2580 MXP each). Shop 5300, Fennel 6000.
```

The Mastery Trials make it worse. Each trial pays 150 × its rank, and that reward opens the next trial.
So the Glade's camps alone cascade the player to rank 7, and the Nightcap to rank 10. Every gate is met
with rank 10 already in hand. The player also hits the level cap (30) by the Trial of Bells.

**At the proposed table** (`[0, 1 500, 15 000, 32 000, 50 000, 68 000, 95 000, 120 000, 145 000, 170 000]`):

```text
Waking in Pacha                                                L20 rank 1 (0 MXP)  0 Sprouts
Glade and Spellcourt camps, the Ropes of Magic                 L21 rank 2 (2412 MXP)  99 Sprouts
The Wizard's Gifts                                             L21 rank 2 (2412 MXP)  29 Sprouts  bought itm_tome_ice_lance
Hunt: Nightcap (Glade)                                         L21 rank 2 (9612 MXP)  279 Sprouts
Trial of Embers: camps, thrice_burnt                           L23 rank 3 (26182 MXP)  441 Sprouts  [asks 2, had 2, grind 0]  bought itm_tome_emberfall, itm_tome_thunderclap
Trial of Frost: camps, old_winterbloom                         L25 rank 4 (44402 MXP)  970 Sprouts  [asks 3, had 3, grind 0]  bought itm_tome_moonstep
Trial of Storms: camps, stormherd                              L27 rank 5 (64632 MXP)  1481 Sprouts  [asks 4, had 4, grind 0]  bought itm_tome_petal_ward
Trial of Bells: camps, unwritten                               L28 rank 6 (84442 MXP)  1896 Sprouts  [asks 5, had 5, grind 0]  bought itm_tome_arcane_orb
Hunts: Ink Tyrant (Library), then Spark of the Herd (Storms)   L30 rank 7 (102052 MXP)  1816 Sprouts  bought itm_tome_mote_familiar
The Unsung (Heartwood)                                         L30 rank 8 (126292 MXP)  3520 Sprouts  [asks 6, had 7, grind 0]
Side quests: Lost Pages, Ley Lines, Dream Secrets, Pip         L30 rank 8 (126292 MXP)  3520 Sprouts
rank 10: 17 more clears of the richest camp (2580 MXP each). Shop 5250, Fennel 6000.
```

| Rank | Mastery XP | Comes with | Level |
|---|---|---|---|
| 2 | 1,500 | The Ropes of Magic (or the Glade's camps) | 21 |
| 3 | 15,000 | the Trial of Embers (its camps and the Thrice-Burnt) | 23 |
| 4 | 32,000 | the Trial of Frost | 25 |
| 5 | 50,000 | the Trial of Storms | 27 |
| 6 | 68,000 | the Trial of Bells, in time for the Heartwood | 28 |
| 7 | 95,000 | the Ink Tyrant and Spark hunts | 30 |
| 8 | 120,000 | the Unsung | 30 |
| 9 | 145,000 | about 7 camp clears after the story | 30 |
| 10 | 170,000 | about 17 camp clears after the story (2,580 each at the richest camp) | 30 |

P5b's caches (#126) don't change this table. See "After P5b" below.

## The trial schedule

Today: every trial opens far too early (rank 10 by the first trial). **Proposed:** each opens on
arrival, with no grinding and no rank to spare:

| Gate | Asks | Has on arrival (proposed) | Has on arrival (today) |
|---|---|---|---|
| Trial of Embers | 2 | 2 | 10 |
| Trial of Frost | 3 | 3 | 10 |
| Trial of Storms | 4 | 4 | 10 |
| Trial of Bells | 5 | 5 | 10 |
| The Heartwood | 6 | 7 | 10 |

The Heartwood opens with a rank to spare because the hunts come first on the route. A player who goes
straight there arrives at rank 6.

## Sprouts: what spells cost against what the player earns

What the route pays, from an empty purse on arrival:

| Step | Earned | Bought | Purse after |
|---|---|---|---|
| Glade and Spellcourt camps | 99 | – | 99 |
| The Wizard's Gifts | 180 | Ice Lance (250) | 29 |
| Hunt: Nightcap | 250 | – | 279 |
| Trial of Embers | 962 | Emberfall, Thunderclap (800) | 441 |
| Trial of Frost | 1,029 | Moonstep (500) | 970 |
| Trial of Storms | 1,111 | Petal Ward (600) | 1,481 |
| Trial of Bells | 1,115 | Arcane Orb (700) | 1,896 |
| Hunts: Ink Tyrant, Spark | 820 | Mote Familiar (900) | 1,816 |
| The Unsung | 1,704 | – | 3,520 |

- **Every tome is bought on the step its rank opens.** The one tight spot was Ice Lance. At 300 it
  waited until after the Nightcap, because the Gifts leave 279. At 250 it comes with the Gifts.
- Starfall (rank 9, 1,500) and Fennel's staffs (2,400 at rank 7, 3,600 at rank 9) are the end-game's
  Sprout sinks.
  - The 3,520 left after the Unsung buys the first staff.
  - Starfall and the second staff take the side quests and some camps.
- **Against today's regions.**
  - Pacha's drops (16–34 Sprouts a kill) match a level-18 glowie agent's (20–34).
  - The whole shop (5,250) is about 70 % of what the story pays. Prices fit; only Ice Lance moves.

## Fights: damage per second and time to kill

Each cell is **time to kill · damage per second** (the enemies' total HP lost, burn included, over
the fight). "lost" means no seed was won: "died" if the bot died, "timeout" at the limit.

### On schedule (the numbers that matter)

Each fight at the rank and level it opens at, after the tuning:

| Fight | Rank | Level | Wizard | Soldier | Pepe Warrior | Pepe |
|---|---|---|---|---|---|---|
| glade_motes | 2 | 20 | 1 s · 60 | 1 s · 60 | 1 s · 60 | 1 s · 60 |
| spellcourt_motes | 2 | 20 | 1 s · 60 | 1 s · 60 | 1 s · 60 | 1 s · 60 |
| glade_puffcaps | 2 | 20 | 10 s · 117 | 25 s · 58 | 18 s · 70 | 16 s · 81 |
| embers_cinderlings | 2 | 21 | 9 s · 89 | 46 s · 18 | 20 s · 40 | 13 s · 66 |
| embers_ashblooms | 2 | 21 | 5 s · 145 | 8 s · 83 | 5 s · 129 | 5 s · 147 |
| embers_toads | 2 | 21 | 18 s · 80 | 41 s · 36 | 26 s · 55 | 22 s · 65 |
| frost_moths | 3 | 23 | 7 s · 135 | 20 s · 71 | 11 s · 93 | 7 s · 129 |
| frost_sleeper | 3 | 23 | 9 s · 144 | 16 s · 93 | 11 s · 118 | 11 s · 123 |
| frost_shells | 3 | 23 | 9 s · 141 | 16 s · 77 | 10 s · 123 | 8 s · 148 |
| storms_imps | 4 | 25 | 6 s · 145 | 6 s · 163 | 7 s · 123 | 6 s · 163 |
| storms_kites | 4 | 25 | 5 s · 137 | 5 s · 126 | 6 s · 110 | 5 s · 126 |
| storms_totem | 4 | 25 | 13 s · 88 | 19 s · 60 | 21 s · 53 | 13 s · 84 |
| library_inklings | 5 | 26 | 10 s · 113 | 12 s · 90 | 11 s · 99 | 9 s · 116 |
| library_moths | 5 | 26 | 5 s · 116 | 5 s · 113 | 6 s · 106 | 5 s · 113 |
| library_wraith | 5 | 26 | 11 s · 105 | 17 s · 72 | 14 s · 81 | 16 s · 71 |
| thrice_burnt | 2 | 21 | 70 s · 74 | 147 s · 35 | 104 s · 50 | 94 s · 55 |
| old_winterbloom | 3 | 23 | 19 s · 314 | 30 s · 211 | 20 s · 293 | 21 s · 290 |
| stormherd | 4 | 25 | 29 s · 196 | **lost** (died, 56 dps) | 37 s · 155 | 41 s · 137 (4/5) |
| unwritten | 5 | 26 | 34 s · 165 | 53 s · 102 (1/5) | 39 s · 143 | 32 s · 169 (2/5) |
| unsung | 6 | 28 | **lost** (died, 101 dps) | **lost** (died, 82 dps) | 62 s · 133 (1/5) | **lost** (died, 112 dps) |
| unsung_alone | 6 | 28 | **lost** (died, 88 dps) | **lost** (died, 73 dps) | **lost** (died, 65 dps) | **lost** (died, 72 dps) |
| nightcap | 2 | 22 | 18 s · 205 | 63 s · 58 (3/5) | 37 s · 111 | 38 s · 100 |
| spark_of_the_herd | 4 | 25 | 16 s · 154 | 115 s · 26 (4/5) | 37 s · 67 | 38 s · 63 |
| ink_tyrant | 5 | 26 | 36 s · 133 | **lost** (died, 78 dps) | 46 s · 108 (3/5) | 46 s · 90 (1/5) |
| rank_construct_3 | 3 | 21 | 3 s · 43 | 3 s · 43 | 3 s · 43 | 3 s · 43 |
| rank_construct_4 | 4 | 22 | 8 s · 20 | 8 s · 20 | 8 s · 20 | 8 s · 20 |
| rank_construct_5 | 5 | 23 | 8 s · 24 | 9 s · 22 | 9 s · 22 | 8 s · 24 |
| rank_construct_6 | 6 | 24 | 4 s · 63 | 12 s · 21 | 4 s · 63 | 11 s · 21 |
| rank_construct_7 | 7 | 25 | 4 s · 65 | 4 s · 63 | 4 s · 65 | 4 s · 63 |
| rank_construct_8 | 8 | 26 | 4 s · 84 | 4 s · 84 | 4 s · 84 | 4 s · 84 |
| rank_construct_9 | 9 | 27 | 11 s · 34 | 10 s · 37 | 11 s · 34 | 10 s · 37 |
| rank_construct_10 | 10 | 28 | 5 s · 80 | 7 s · 54 | 5 s · 80 | 7 s · 54 |

- **The Wizard and the Pepe Warrior win every fight except the Unsung.** The Pepe is close behind;
  it loses only where its gun-trigger Bolt is halved by an arcane or shadow foe.
- Camps take 1–25 s for casters and up to 46 s for the Soldier. Wardens take 19–70 s, hunts 16–46 s,
  and Rank Constructs 3–12 s.
- **The Thrice-Burnt** is the slowest Warden (70–147 s). It resists burn, and the first trial comes at
  Mastery 2 with the fewest spells. That is fine for a first trial, but it is also the reason its
  level comes down (see the tuning).
- **The Soldier** loses the Stormherd (0/5) and the Ink Tyrant (0/5) and wins the Unwritten 1/5.
  - Its Gunslinger points do nothing in Pacha.
  - The trigger's Bolt is halved by the Unwritten and the Ink Tyrant, which resist arcane.
  - At level 30 and Mastery 1 it wins them all 5/5, except the Ink Tyrant (2/5).

### Today's regions, for comparison

Today's camps of three and duel bosses, Mastery 1, each at its own level. Re-run for D-1 (the gun
economy, 2026-12-13): a gun's round now goes through defense, affinity and the level gap, a gun's
damage no longer grows with the player's level, and the epic guns are cut to the staffs they stand
in for. The bot now aims a gun at the target's chest, as a player does (it used to fire straight
ahead), so the Soldier's and the Pepe's cells before D-1 are shown with the same bot:

| Fight | Level | Wizard | Soldier | Soldier before D-1 | Pepe Warrior | Pepe | Pepe before D-1 |
|---|---|---|---|---|---|---|---|
| 3x snowburrow | 10 | 21 s · 78 | 9 s · 177 | 4 s · 413 | 18 s · 93 | 10 s · 160 | 5 s · 326 |
| 3x rime_hawk | 11 | 9 s · 105 | 6 s · 141 | 2 s · 461 | 15 s · 63 | 15 s · 63 | 3 s · 350 |
| 3x whisper_wraith | 13 | 12 s · 90 | 14 s · 94 | 2 s · 597 | 47 s · 31 | **lost** (timeout, 2 dps) | 3 s · 385 |
| 3x floret_sprout | 14 | 52 s · 16 | 12 s · 67 | 2 s · 440 | **lost** (timeout, 0 dps) | 15 s · 56 | 2 s · 323 |
| 3x glowie_agent | 18 | 46 s · 21 | 85 s · 11 | 85 s · 11 | 78 s · 12 | 53 s · 18 | 53 s · 18 |
| choir_wraith | 14 | 25 s · 128 (3/5) | 24 s · 132 | 7 s · 440 | **lost** (died, 70 dps) | 73 s · 44 (1/5) | 21 s · 156 |
| old_hoarfrost | 15 | 22 s · 220 | 29 s · 166 | 29 s · 166 | 26 s · 184 | 23 s · 211 | 23 s · 211 |
| broccoli_head | 18 | 70 s · 112 (3/5) | 69 s · 109 | 16 s · 529 | **lost** (died, 68 dps) | **lost** (timeout, 2 dps) | **lost** (timeout, 7 dps) |
| glowie | 22 | **lost** (died, 67 dps) | 96 s · 58 (1/5) | 96 s · 58 (1/5) | 88 s · 67 | **lost** (died, 54 dps) | **lost** (died, 54 dps) |
| blue_monster | 24 | 45 s · 100 | 47 s · 95 (4/5) | 49 s · 90 (3/5) | 36 s · 122 | 42 s · 106 (4/5) | 45 s · 98 |
| hex_sahil | 26 | **lost** (died, 52 dps) | 44 s · 198 | 9 s · 929 | **lost** (died, 43 dps) | 166 s · 52 (1/5) | 49 s · 282 |
| mega_tinubu | 28 | 69 s · 99 (3/5) | 51 s · 133 | 7 s · 1051 | **lost** (died, 92 dps) | 73 s · 93 | 9 s · 723 |
| sproto_beast | 30 | **lost** (died, 73 dps) | 67 s · 114 | 6 s · 1253 | **lost** (died, 80 dps) | 83 s · 92 | 8 s · 1021 |

Before D-1 the guns were an outlier: at L26–30 the Soldier killed the duel bosses in 6–9 s at about
900–1,250 DPS. A round skipped defense and the level gap, and a gun's damage grew 1.06× a level
(5.4× at L30). After it, the Soldier's late bosses take 44–67 s at 114–198 DPS, beside the Wizard's
78 and the Pepe Warrior's 81 (`tests/balance/guns.balance.ts` holds the Soldier's median boss DPS to
0.5–2× the staff classes'). Some cells are bot artefacts:

- the floret sprouts' and rime hawks' fights;
- the Wizard against Broccoli Head and Hex Sahil (it walks into their melee);
- the Pepe's losses to the whisper wraiths and Broccoli Head. Its bot weaves spells between shots
  and fires about half the Soldier's rounds (30 hits in a minute against the wraiths, where the
  Soldier lands 56 in 8 s). Before D-1 each round did about twice as much at L13, so it still won.

Averages (after the tuning):

| Class | Pacha camps L20 M1 dps | Pacha camps L30 M10 dps | Pacha camps on schedule dps | Today camps dps | Pacha bosses on schedule dps | Today bosses L22–30 dps |
|---|---|---|---|---|---|---|
| Wizard | 53 | 157 | 112 | 62 | 177 | 78 |
| Soldier | 29 | 137 | 79 | 98 (384 before D-1) | 81 | 120 (676 before D-1) |
| Pepe Warrior | 34 | 157 | 88 | 40 | 132 | 81 |
| Pepe | 46 | 137 | 103 | 60 (281 before D-1) | 129 | 79 (436 before D-1) |

On schedule, the Wizard and the Pepe Warrior kill Pacha's camps about 1.5–2× faster than today's camps of three at L10–18.
It kills Pacha's Wardens and hunts in about half the time of today's L22–30 duel bosses. Pacha's fights
are shorter but more numerous: a land is five camps and a Warden. Act Two at 20–30 isn't slower than
Act One's end.

### The grid: every class at Mastery 1 and 10

Level 20, Mastery 1: the band's floor with no Mastery. The Thrice-Burnt is lost here because L20 is
below its land.

| Fight | Wizard | Soldier | Pepe Warrior | Pepe |
|---|---|---|---|---|
| glade_motes | 1 s · 60 | 1 s · 60 | 1 s · 60 | 1 s · 60 |
| spellcourt_motes | 1 s · 60 | 1 s · 60 | 1 s · 60 | 1 s · 60 |
| glade_puffcaps | 16 s · 76 | 37 s · 32 | 30 s · 39 (4/5) | 14 s · 80 |
| embers_cinderlings | 23 s · 40 | 93 s · 9 (2/5) | 108 s · 8 | 67 s · 16 |
| embers_ashblooms | 8 s · 82 | 16 s · 45 | 14 s · 50 | 8 s · 83 |
| embers_toads | 39 s · 36 | 80 s · 18 | 66 s · 23 | 61 s · 25 |
| frost_moths | 26 s · 42 | 50 s · 20 | 58 s · 23 | 25 s · 46 |
| frost_sleeper | 41 s · 32 | 69 s · 19 (4/5) | 53 s · 28 | 67 s · 23 |
| frost_shells | 16 s · 74 | 25 s · 48 | 20 s · 61 | 20 s · 59 |
| storms_imps | 11 s · 85 | 35 s · 32 (4/5) | 22 s · 49 | 13 s · 74 |
| storms_kites | 11 s · 64 | 41 s · 19 | 32 s · 27 | 12 s · 58 |
| storms_totem | 26 s · 42 | 60 s · 18 (3/5) | 45 s · 25 | 33 s · 33 |
| library_inklings | 41 s · 32 | 50 s · 22 (1/5) | 36 s · 31 (3/5) | 50 s · 24 (2/5) |
| library_moths | 23 s · 34 | 71 s · 10 (4/5) | 73 s · 9 | 40 s · 20 |
| library_wraith | 34 s · 35 (4/5) | 63 s · 18 (2/5) | 55 s · 21 | 42 s · 33 (4/5) |
| thrice_burnt | **lost** (died, 44 dps) | **lost** (died, 31 dps) | **lost** (died, 39 dps) | **lost** (died, 44 dps) |
| old_winterbloom | 22 s · 276 | 30 s · 205 | 26 s · 236 | 25 s · 245 |
| stormherd | 39 s · 146 (3/5) | **lost** (died, 77 dps) | 45 s · 129 (4/5) | **lost** (died, 96 dps) |
| unwritten | 39 s · 138 (1/5) | **lost** (died, 75 dps) | 54 s · 101 (2/5) | **lost** (died, 91 dps) |
| unsung | **lost** (died, 133 dps) | **lost** (died, 104 dps) | **lost** (died, 137 dps) | **lost** (died, 151 dps) |
| unsung_alone | **lost** (died, 101 dps) | **lost** (died, 50 dps) | **lost** (died, 76 dps) | **lost** (died, 73 dps) |
| nightcap | 20 s · 178 | 38 s · 103 | 26 s · 141 | 27 s · 137 |
| spark_of_the_herd | 44 s · 56 | 66 s · 37 (4/5) | 60 s · 41 | 61 s · 40 |
| ink_tyrant | **lost** (died, 105 dps) | **lost** (died, 112 dps) | **lost** (died, 130 dps) | **lost** (died, 129 dps) |
| rank_construct_3 | 11 s · 11 | 12 s · 10 | 11 s · 11 | 11 s · 11 |
| rank_construct_4 | 8 s · 21 | 15 s · 11 | 15 s · 11 | 8 s · 20 |
| rank_construct_5 | 28 s · 7 | 38 s · 5 | 37 s · 5 | 28 s · 7 |
| rank_construct_6 | 6 s · 39 | 20 s · 12 | 11 s · 21 | 14 s · 17 |
| rank_construct_7 | 21 s · 14 | 30 s · 9 | 30 s · 9 | 21 s · 13 |
| rank_construct_8 | 9 s · 37 | 15 s · 22 | 14 s · 23 | 9 s · 34 |
| rank_construct_9 | 18 s · 20 | 30 s · 12 | 23 s · 16 | 24 s · 15 |
| rank_construct_10 | 15 s · 26 | 19 s · 21 | 10 s · 40 | 16 s · 26 |

Level 25, Mastery 1:

| Fight | Wizard | Soldier | Pepe Warrior | Pepe |
|---|---|---|---|---|
| glade_motes | 1 s · 60 | 1 s · 60 | 1 s · 60 | 1 s · 60 |
| spellcourt_motes | 1 s · 60 | 1 s · 60 | 1 s · 60 | 1 s · 60 |
| glade_puffcaps | 11 s · 111 | 21 s · 56 | 19 s · 63 | 15 s · 93 |
| embers_cinderlings | 9 s · 87 | 72 s · 19 | 32 s · 32 | 19 s · 51 |
| embers_ashblooms | 7 s · 100 | 9 s · 78 | 8 s · 82 | 7 s · 98 |
| embers_toads | 27 s · 52 | 46 s · 34 | 31 s · 45 | 27 s · 51 |
| frost_moths | 15 s · 78 | 31 s · 55 | 40 s · 46 | 12 s · 84 |
| frost_sleeper | 19 s · 75 | 52 s · 26 | 33 s · 41 | 36 s · 38 |
| frost_shells | 9 s · 130 | 16 s · 77 | 13 s · 94 | 10 s · 116 |
| storms_imps | 8 s · 120 | 13 s · 86 | 9 s · 106 | 7 s · 134 |
| storms_kites | 8 s · 84 | 14 s · 56 | 11 s · 64 | 8 s · 81 |
| storms_totem | 13 s · 88 | 32 s · 35 | 24 s · 46 | 19 s · 59 |
| library_inklings | 29 s · 41 | 95 s · 12 (3/5) | 24 s · 47 | 47 s · 29 |
| library_moths | 12 s · 61 | 48 s · 14 | 31 s · 23 | 21 s · 52 |
| library_wraith | 29 s · 45 | 47 s · 27 | 29 s · 40 | 33 s · 36 |
| thrice_burnt | 101 s · 52 | **lost** (died, 40 dps) | 106 s · 49 | 108 s · 48 (4/5) |
| old_winterbloom | 21 s · 288 | 33 s · 197 | 23 s · 264 | 23 s · 259 |
| stormherd | 42 s · 135 | **lost** (died, 74 dps) | 48 s · 120 | 54 s · 103 (3/5) |
| unwritten | 47 s · 116 (4/5) | **lost** (died, 71 dps) | 53 s · 104 (3/5) | 46 s · 118 (3/5) |
| unsung | **lost** (died, 105 dps) | **lost** (died, 123 dps) | **lost** (died, 119 dps) | **lost** (died, 107 dps) |
| unsung_alone | 76 s · 107 (2/5) | **lost** (died, 47 dps) | **lost** (died, 72 dps) | 92 s · 81 (1/5) |
| nightcap | 18 s · 203 | 25 s · 147 | 20 s · 182 | 19 s · 187 |
| spark_of_the_herd | 46 s · 66 | 67 s · 37 | 40 s · 64 | 42 s · 59 |
| ink_tyrant | 48 s · 94 (1/5) | **lost** (died, 84 dps) | 51 s · 85 (3/5) | **lost** (died, 88 dps) |
| rank_construct_3 | 10 s · 12 | 11 s · 11 | 11 s · 11 | 10 s · 12 |
| rank_construct_4 | 7 s · 22 | 8 s · 20 | 8 s · 20 | 7 s · 22 |
| rank_construct_5 | 19 s · 11 | 19 s · 10 | 28 s · 7 | 19 s · 10 |
| rank_construct_6 | 6 s · 39 | 15 s · 17 | 6 s · 39 | 14 s · 18 |
| rank_construct_7 | 20 s · 14 | 20 s · 14 | 21 s · 13 | 20 s · 14 |
| rank_construct_8 | 8 s · 41 | 9 s · 36 | 9 s · 35 | 9 s · 38 |
| rank_construct_9 | 15 s · 24 | 23 s · 16 | 21 s · 17 | 23 s · 16 |
| rank_construct_10 | 15 s · 27 | 15 s · 26 | 10 s · 40 | 14 s · 28 |

Level 25, Mastery 10:

| Fight | Wizard | Soldier | Pepe Warrior | Pepe |
|---|---|---|---|---|
| glade_motes | 1 s · 51 | 2 s · 40 | 1 s · 51 | 2 s · 40 |
| spellcourt_motes | 1 s · 51 | 2 s · 40 | 1 s · 51 | 2 s · 40 |
| glade_puffcaps | 7 s · 172 | 7 s · 177 | 7 s · 172 | 7 s · 177 |
| embers_cinderlings | 4 s · 205 | 4 s · 177 | 4 s · 205 | 4 s · 177 |
| embers_ashblooms | 4 s · 170 | 6 s · 121 | 4 s · 170 | 6 s · 121 |
| embers_toads | 6 s · 223 | 9 s · 153 | 6 s · 223 | 9 s · 153 |
| frost_moths | 8 s · 113 | 6 s · 141 | 8 s · 113 | 6 s · 141 |
| frost_sleeper | 8 s · 160 | 8 s · 148 | 8 s · 160 | 8 s · 148 |
| frost_shells | 7 s · 164 | 9 s · 138 | 7 s · 164 | 9 s · 138 |
| storms_imps | 4 s · 246 | 4 s · 226 | 4 s · 246 | 4 s · 226 |
| storms_kites | 4 s · 157 | 4 s · 156 | 4 s · 157 | 4 s · 156 |
| storms_totem | 8 s · 137 | 9 s · 122 | 8 s · 137 | 9 s · 122 |
| library_inklings | 9 s · 121 | 11 s · 102 | 9 s · 121 | 11 s · 102 |
| library_moths | 8 s · 76 | 8 s · 77 | 8 s · 76 | 8 s · 77 |
| library_wraith | 13 s · 86 | 16 s · 76 | 13 s · 86 | 14 s · 81 |
| thrice_burnt | 43 s · 121 | 70 s · 75 | 43 s · 121 | 72 s · 73 |
| old_winterbloom | 17 s · 362 | 18 s · 326 | 17 s · 362 | 18 s · 332 |
| stormherd | 27 s · 208 | 36 s · 159 | 27 s · 208 | 29 s · 194 |
| unwritten | 40 s · 140 | 36 s · 156 | 35 s · 160 | 35 s · 157 (4/5) |
| unsung | **lost** (died, 44 dps) | **lost** (died, 45 dps) | **lost** (died, 55 dps) | **lost** (died, 50 dps) |
| unsung_alone | 48 s · 160 (4/5) | 42 s · 177 (3/5) | 43 s · 177 (3/5) | 47 s · 163 (3/5) |
| nightcap | 13 s · 275 | 14 s · 266 | 13 s · 275 | 13 s · 274 |
| spark_of_the_herd | 14 s · 171 | 16 s · 152 | 14 s · 171 | 15 s · 159 |
| ink_tyrant | 28 s · 165 | 53 s · 92 (4/5) | 27 s · 170 | 38 s · 128 |
| rank_construct_3 | 1 s · 97 | 1 s · 97 | 1 s · 97 | 1 s · 97 |
| rank_construct_4 | 7 s · 23 | 7 s · 22 | 7 s · 23 | 7 s · 22 |
| rank_construct_5 | 3 s · 61 | 3 s · 69 | 3 s · 61 | 3 s · 69 |
| rank_construct_6 | 4 s · 63 | 13 s · 18 | 4 s · 63 | 13 s · 18 |
| rank_construct_7 | 4 s · 65 | 4 s · 68 | 4 s · 65 | 4 s · 68 |
| rank_construct_8 | 4 s · 84 | 4 s · 84 | 4 s · 84 | 4 s · 84 |
| rank_construct_9 | 11 s · 32 | 12 s · 31 | 11 s · 32 | 12 s · 31 |
| rank_construct_10 | 9 s · 47 | 9 s · 47 | 9 s · 47 | 9 s · 47 |

Level 30, Mastery 10: the strongest build.

| Fight | Wizard | Soldier | Pepe Warrior | Pepe |
|---|---|---|---|---|
| glade_motes | 1 s · 51 | 2 s · 40 | 1 s · 51 | 2 s · 40 |
| spellcourt_motes | 1 s · 51 | 2 s · 40 | 1 s · 51 | 2 s · 40 |
| glade_puffcaps | 7 s · 172 | 7 s · 177 | 7 s · 172 | 7 s · 177 |
| embers_cinderlings | 4 s · 205 | 4 s · 177 | 4 s · 205 | 4 s · 177 |
| embers_ashblooms | 4 s · 170 | 6 s · 121 | 4 s · 170 | 6 s · 121 |
| embers_toads | 6 s · 235 | 9 s · 159 | 6 s · 235 | 9 s · 159 |
| frost_moths | 8 s · 113 | 6 s · 143 | 8 s · 113 | 6 s · 143 |
| frost_sleeper | 7 s · 166 | 8 s · 155 | 7 s · 166 | 8 s · 155 |
| frost_shells | 7 s · 182 | 8 s · 154 | 7 s · 182 | 8 s · 154 |
| storms_imps | 3 s · 278 | 4 s · 256 | 3 s · 278 | 4 s · 256 |
| storms_kites | 3 s · 196 | 4 s · 177 | 3 s · 196 | 4 s · 177 |
| storms_totem | 7 s · 160 | 8 s · 139 | 7 s · 160 | 8 s · 139 |
| library_inklings | 7 s · 154 | 9 s · 117 | 7 s · 154 | 9 s · 117 |
| library_moths | 6 s · 109 | 6 s · 102 | 6 s · 109 | 6 s · 102 |
| library_wraith | 11 s · 106 | 11 s · 104 | 11 s · 106 | 11 s · 104 |
| thrice_burnt | 38 s · 136 | 63 s · 83 | 38 s · 136 | 61 s · 86 |
| old_winterbloom | 15 s · 392 | 16 s · 378 | 15 s · 392 | 16 s · 377 |
| stormherd | 23 s · 243 | 29 s · 199 | 23 s · 243 | 26 s · 213 |
| unwritten | 31 s · 179 | 40 s · 139 | 29 s · 187 | 40 s · 140 |
| unsung | **lost** (died, 77 dps) | **lost** (died, 29 dps) | **lost** (died, 80 dps) | **lost** (died, 44 dps) |
| unsung_alone | 41 s · 200 | 45 s · 169 | 43 s · 180 | 50 s · 154 |
| nightcap | 12 s · 291 | 12 s · 289 | 12 s · 291 | 12 s · 289 |
| spark_of_the_herd | 12 s · 196 | 13 s · 183 | 12 s · 196 | 13 s · 183 |
| ink_tyrant | 31 s · 172 | 40 s · 122 | 31 s · 172 | 36 s · 117 |
| rank_construct_3 | 1 s · 97 | 1 s · 97 | 1 s · 97 | 1 s · 97 |
| rank_construct_4 | 1 s · 123 | 7 s · 23 | 1 s · 123 | 7 s · 23 |
| rank_construct_5 | 3 s · 61 | 3 s · 69 | 3 s · 61 | 3 s · 69 |
| rank_construct_6 | 3 s · 74 | 6 s · 39 | 3 s · 74 | 6 s · 39 |
| rank_construct_7 | 4 s · 65 | 4 s · 68 | 4 s · 65 | 4 s · 68 |
| rank_construct_8 | 3 s · 112 | 4 s · 84 | 3 s · 112 | 4 s · 84 |
| rank_construct_9 | 10 s · 36 | 10 s · 38 | 10 s · 36 | 10 s · 38 |
| rank_construct_10 | 5 s · 80 | 5 s · 75 | 5 s · 80 | 5 s · 75 |

**Mastery 10 against the Magic branch (plan §8's risk).**

- At the same level, Mastery 10 does 1.7–3× Mastery 1's damage on camps. At level 30 the Wizard does
  157 against 90 DPS and the Pepe Warrior 157 against 64. At level 20 the Wizard does 106 against 53.
- At Mastery 10 the Wizard and the Pepe Warrior are identical, because their builds converge on the
  Magic branch. The gun classes lag because the Raygun's spell power is 1.3 against the
  Heartwood's 1.6.
- Mastery 10 comes only after the story with the new table. Pacha's Wardens and hunts still take
  12–40 s. That is strong, but not broken.
- With today's table, Mastery 10 arrives at the first hunt. Every land after that is fought at this
  table's speed.

### What the tuning moved

`docs/qa/2026-12-11-pacha-balance.csv` holds every row before and after.

- **The Thrice-Burnt at its level** won more seeds and was 10–20 % faster for every class:
  - at L25 Mastery 10: 50 s → 43 s for the Wizard, 87 s → 72 s for the Pepe;
  - on schedule: 166 s → 147 s for the Soldier.
- **The Unsung alone at Mastery 10** went to 5/5 at level 30 for every class (it was 2–4/5).
  - At level 25 the Wizard went from 2/5 to 4/5.
  - On schedule (rank 6, level 28) it is still lost. See "Not numbers".
- **Mastery 1 camps** are 10–30 % slower after the tuning. No creature's combat number changed. With
  today's table the bot ranked up mid-fight, because rank 2 cost 300 Mastery XP, about one camp. The
  "before" Mastery 1 rows include that rank-up.

## The tuning

Every change is a number. No mechanic, dialogue or generated file was touched.

| What | File | Old → new | Why |
|---|---|---|---|
| `MASTERY_XP` | `src/content/mastery.ts` | `[0, 300, 900, 1 900, 3 500, 5 600, 8 400, 12 000, 17 000, 24 000]` → `[0, 1 500, 15 000, 32 000, 50 000, 68 000, 95 000, 120 000, 145 000, 170 000]` | Act Two pays about 135,000 Mastery XP; the old table gave rank 10 at the first hunt. The new one opens one trial rank per land and leaves 7–10 for the end-game. |
| Ice Lance tome price | `src/content/packs/pacha/shop.ts` | 300 → 250 | Rank 2's tome should be affordable on the step rank 2 comes (the Wizard's Gifts leave 279). |
| Mote `xp` | `src/content/packs/pacha/creatures.ts` | 30 → 12 | One Bolt kills a Mote (10 HP). At 30 it paid 4–5× any creature's XP for its health. |
| Thrice-Burnt `level` | `creatures.ts` | 26 → 23 | The first trial opens at Mastery 2, around level 21–23. At 26 it took the whole ±20 % level-gap swing against a player in its land's band. |
| The Unsung `hp` | `creatures.ts` | 9,000 → 7,500 | It outlasted a caster's mana by far. The bot lost it in every kit at every level. |
| The Unsung's `element_wave` damage | `creatures.ts` | 56 → 50 | Its homing volleys and wave did about twice the damage per fight of the Unwritten's; trimmed with the volleys. |
| The Unsung's `shadow_hands` | `creatures.ts` | damage 30 → 26, count 5 → 4 | The same. |
| The Unsung's `moon_tears` | `creatures.ts` | damage 26 → 24, count 6 → 5 | The same. |
| Nightmare Sprout `respawnTicks` | `creatures.ts` | 300 (default) → 1,200 | They respawn while the fight lasts. Every 5 s meant six never went away, and they paid 900 Mastery XP a kill again and again. |
| Nightmare Sprouts placed | `src/content/packs/pacha/trials.ts` | 6 → 4 | Six at once swamped every kit the bot tried. |

Checked and left alone:

- the other creatures' and bosses' XP, HP and levels, which are in line with their land's band and
  with Frostspine and the duel bosses relative to the level curve;
- `PACHA_MASTERY_MULT` (3);
- `MANA_PER_RANK`;
- every other price.

## Not numbers: for the owner

1. **The Unsung needs a playtest.** Even trimmed, the bot can't beat it with its Sprouts in any kit,
   or alone on schedule (rank 6, level 28, the rank-5 staff). Alone, at Mastery 10 and level 30, it
   wins 5/5 in 41–50 s. The rest is the sim, not numbers:
   - Spec §6's phases and the Grand Wizard's song, which stuns it when a verse lands, aren't in the
     fight.
   - The bot doesn't reflect the Shadow Hands, which have a `reflectBonus`.
   - A caster on schedule runs out of mana long before 7,500 HP. The same rank-6 bot lost at every HP
     from 6,000 to 9,000, with the Glowcap, the Bellwood or the Heartwood.
   - If the playtest agrees with the bot, the levers are its HP or the Sprouts' count. The verses are
     the better fix.
2. **The Soldier in Pacha** (plan §8: "test that the Soldier can finish every trial"). On schedule it
   can't finish the Trial of Storms or the Lucid Hunts, and it barely finishes the Trial of Bells.
   - Its level points (Gunslinger) do nothing in Pacha.
   - Its only spell from the trigger is Bolt, which the Library and the Unsung's shadow halve.
   - The levers are mechanics, not numbers: let Marksmanship scale the trigger's spells, or refund the
     Gunslinger points in Pacha. Otherwise the Soldier has to out-level each trial by about five levels.
3. **Staff order.** Moonward (base game, spell power 1.35) beats Glowcap (1.15) and every trial staff
   (1.25–1.3). The Heartwood (1.6, the Unsung's reward) beats both of Fennel's (1.4 and 1.5), which
   cost 2,400 and 3,600 and come after it. Staffs are content, not this pass's numbers; they were
   left alone.
4. **Old Winterbloom** is the fastest Warden (19–30 s on schedule) because it is weak to burn. That is
   fine as a breather, but it is the easiest of the four by far.
5. **The Raygun outside Pacha** did about 100 a hit, about seven times `guns.ts`'s 15, and today's
   bosses at L26–30 fell in 7–9 s to the Soldier. D-1 (2026-12-13) fixed it: rounds go through
   defense and the level gap, a gun no longer grows 1.06× a level, and the Raygun is 10. Those bosses
   now take the Soldier 44–67 s (see "Today's regions").
6. **Levels.** The route reaches level 30, the cap, by the hunts, before the Unsung (level 30). The
   Dreamgate can open around level 10, while Pacha's creatures are 20+. Both follow the spec's band;
   they are noted, not tuned.

## After P5b

P5b (#126) adds caches that pay Mastery XP and Sprouts. It merged into `main` (3456060), and this
branch merged `main` on top of the tuning. This is the route ledger rerun on the merged branch.

```text
Waking in Pacha                                                L20 rank 1 (0 MXP)  0 Sprouts
Glade and Spellcourt camps, the Ropes of Magic                 L21 rank 2 (2412 MXP)  99 Sprouts
The Wizard's Gifts                                             L21 rank 2 (2662 MXP)  229 Sprouts  bought itm_tome_ice_lance
Hunt: Nightcap (Glade)                                         L21 rank 2 (9862 MXP)  479 Sprouts
Trial of Embers: camps, thrice_burnt                           L23 rank 3 (26682 MXP)  841 Sprouts  [asks 2, had 2, grind 0]  bought itm_tome_emberfall, itm_tome_thunderclap
Trial of Frost: camps, old_winterbloom                         L25 rank 4 (45652 MXP)  1990 Sprouts  [asks 3, had 3, grind 0]  bought itm_tome_moonstep
Trial of Storms: camps, stormherd                              L27 rank 5 (66132 MXP)  2701 Sprouts  [asks 4, had 4, grind 0]  bought itm_tome_petal_ward
Trial of Bells: camps, unwritten                               L28 rank 6 (86192 MXP)  3316 Sprouts  [asks 5, had 5, grind 0]  bought itm_tome_arcane_orb
Hunts: Ink Tyrant (Library), then Spark of the Herd (Storms)   L30 rank 7 (103802 MXP)  3236 Sprouts  bought itm_tome_mote_familiar
The Unsung (Heartwood)                                         L30 rank 8 (128042 MXP)  4940 Sprouts  [asks 6, had 7, grind 0]
Side quests: Lost Pages, Ley Lines, Dream Secrets, Pip         L30 rank 8 (130642 MXP)  7120 Sprouts
rank 10: 16 more clears of the richest camp (2580 MXP each). Shop 5250, Fennel 6000.
```

- **Rank timing doesn't move.** The caches add about 4,350 Mastery XP: 11 Ley caches at 150, six
  grove and page caches at 250, and six dream caches at 200. That is small against a land's 16,000–20,000.
  Every gate still opens on arrival with no rank to spare, the story still ends at rank 8, and rank 10
  is 16 clears past it instead of 17. The table needs no change for P5b.
- **The purse roughly doubles.** After the Unsung it holds 4,940 Sprouts, and 7,120 after the side
  quests (3,520 without P5b). Every tome is still bought on the step it opens. After the story the
  purse almost covers Starfall and both of Fennel's staffs (7,500). Prices stay: they are set for a
  player who skips the caches, and the caches are the reward for finding them.
