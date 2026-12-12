# Gameplay QA: bosses and mini-bosses

2026-12-11, at `main` 8b6769e. This is one of four parallel read-only QA passes (camera, enemies,
bosses, quests). No code or gameplay was changed. This file and the screenshots in
`docs/qa/2026-12-11-gameplay-qa-bosses/` are the only output.

## Summary

- **About 40 bosses and mini-bosses** were listed from content. Every boss with a full boss
  definition (sealed arena, boss bar, phases) was fought in the dev build. The others were checked in
  the sim and against the balance pass (`docs/qa/2026-12-11-pacha-balance.md`). See "Roster" below.
- **12 bugs: 0 S1, 5 S2, 3 S3, 4 S4.** The boss frame itself is sound:
  - intro, sealed arena, boss bar, phase roars, falling rocks, adds, pillar stuns, burn patches,
    defeat and quest credit all fired in order;
  - a death resets the fight cleanly: full HP, back at home, adds and hazards gone;
  - the sealed arena holds a player on foot;
  - shots from outside an arena don't wear a boss down.
- **The top three issues:**
  1. **BOSS-01, BOSS-02: the duel bosses can be frozen.** The "no move three times running" rule has
     no fallback, and a boss inside its close-enough distance never steps. So Glowie, Broccoli Head,
     Hex Sahil, Blue Monster and Mega Tinubu (phase 1) stop acting for good once you hug them. The
     Sproto Beast walks to 7.6 m and then does nothing for its whole first phase. Its moves leave a
     gap between 6.0 and 7.75 m.
  2. **BOSS-03: nine of the ten dungeon bosses aren't bosses.** Their kinds (`bigObama`, `sahil`,
     `tinubu`, …) are not enemy ids, so a regex fallback spawns a level-2 Thornwood Brute (220 HP),
     a level-1 Hex Wisp (80 HP) or Sprout Grunts. Only L08's Glowie is real.
  3. **BOSS-04 and BOSS-05: the bosses without a boss definition can be sniped.** That is every Pacha
     Warden, the Unsung, the hunts and the 12 regional mini-bosses. Shot from just past its leash, a
     boss never answers and never heals: the Unsung died in 15 s with no damage taken. Separately,
     gun hits skip a boss's defense, resistances and level gap (`fixedDamage`). An aimed Toy MG does
     about 200 DPS at level 12 against any boss, while the Wizard bot does 7–20.
- **Tests.**
  - `npm test -- tests/sim`: 119 files, 2,000 tests, all pass (179 s).
  - `node tests/e2e/edge-warden.mjs`: all 7 checks pass.
  - `node tests/e2e/boss-stages.mjs`: all 60 checks pass.
- **Machine load.** Three other QA sessions and their dev servers ran on this machine at the same
  time. The browser pane was hidden (this session wasn't on screen), so the page rendered at about
  1 fps. Every fight below was therefore stepped at full sim rate by an in-page autopilot (see
  Method). No frame-time numbers are reported; they would be noise.

## Method

- **Server.** `preview_start qa-bosses`. Port 5203 was taken by qa-enemies, so it came up on
  **5204**. The save stayed in that page's localStorage; `~/.sproto-open-world` was never touched.
- **The in-page autopilot.** It wraps `__qa.app.sim.tick` and sends the game's own `InputCommand`s,
  as the balance bot does. It locks on, closes in or holds a range, swings, casts its loadout,
  dodges melee wind-ups, drinks a tonic below 35 % HP and, optionally, parries projectiles. A gun
  mode holds the trigger with an aim ray at the boss's chest.
  - Each fight runs in the real streamed world, in the boss's real arena, terrain and pillars.
  - Each run logs time to kill, damage taken (by move), phase changes (time and HP), telegraphs,
    adds, rocks, tonics and deaths.
  - Screenshots were taken between bursts.
  - God mode (`progress.god`) was used to walk a whole fight's phases. "Would-die" is damage taken ÷
    max HP in those runs.
- **The balance bot** (`tests/balance/pachaBot.ts`). It was run from the scratchpad for the bosses
  the balance pass doesn't cover: 3 seeds each, at the boss's own level, Wizard with the Sprout
  Staff and Soldier with the Toy MG. That bot fires guns without an aim ray, so its Soldier numbers
  understate gun damage badly (see BOSS-05).
- **Headless sim scripts** (vite-node, scratchpad): dungeon boss spawns, leash sniping, gun damage
  against defense, move-range dead bands and the arenas' distance to the world's edge.

## Roster

**Full bosses** (a `boss` config: sealed arena, boss bar, intro card, three phases, adds, music):

- **Scrapjaw**, the Quarry Beast: Old Quarry (440, 452), arena 20 m, L7, 3,600 HP, quest
  `q_scrapjaw`.
- **The Burrowmother**: Deep Seam (388, 469), arena 18 m, L8, 6,200 HP. Dormant until `seam.awake`.
- **Skyfire Drake ×2**:
  - over the Orchard (126, 160);
  - the Veilfalls roost (1280, 2240).
  - Both: arena 30 m, L15, 6,000 HP, asleep 240 m up until `drake.baited`.
- **The seven duel bosses**, each a unique camp member:

| Boss | Where | Level | HP |
|---|---|---|---|
| Bitcoin Obama | Willowrun (1008, 880) | 14 | 7,800 |
| Broccoli Head | Bellmere (864, 80) | 18 | 7,400 |
| Glowie | Bellmere (1472, 80) | 22 | 5,600 |
| Blue Monster | Veilfalls (1312, 1744) | 24 | 4,400 |
| Hex Sahil | Maple (248, 1264) | 26 | 8,600 |
| Mega Tinubu | Frostspine summit (384, 2304) | 28 | 6,800 |
| Sproto Beast | Frostspine (448, 1856) | 30 | 7,600 |

**Elite bosses** (no `boss` config: no arena, no boss bar, no boss music; a leash instead):

- **The Pacha Wardens**: Thrice-Burnt, Old Winterbloom, Stormherd, Unwritten.
- **The Unsung**, the final boss.
- **The Lucid Hunts**: Nightcap, Ink Tyrant, Spark of the Herd.
- **The regional mini-bosses**: Great Fadeling, Jay Matriarch, Old Mortar, Hush Queen, Hollow
  Scarecrow, Old Mudgut, Hare King, Wick-Eater, Shadow-in-the-Bamboo, Shrine Lion, Choir Wraith,
  Old Hoarfrost.
- **Base-game elites**: the Gatekeeper, the Hollow Giant, the Deep Warden (Rootdeep vault, its
  quest's boss) and the Lens Warden.

**Others:**

- **The Edge Warden** (`edgeWarden.ts`): no health, a wall with wings at the world's edge.
- **The dungeon bosses**, L01–L10 (`content/dungeons/catalog.ts`): see BOSS-03.
- **There is no "god boss".** `god.ts` is the god-mode test switch.
- **The dream layer** (`dream.ts`) has no boss of its own. The Unsung carries `dream: true` in its
  placeholder only.
- **The Pepe Bull is a mount, not a boss.** It was checked only for arena behaviour (BOSS-09).

## Per-boss results

"Bot" means the balance bot: 3 seeds, at the boss's own level, Mastery 1, Wizard with the Sprout
Staff and base spells, Soldier with the Toy MG. "Browser" means the in-page autopilot in the real
arena. Times are the fight's length after the intro.

| Boss | Class / level | Time to kill | Deaths | Result and notes |
|---|---|---|---|---|
| Scrapjaw | Wizard L7, browser | – | 1 | Lost: 27 s, boss at 93 %, all 3 tonics used |
| Scrapjaw | Wizard L8, browser, god | 152 s from 36 % HP | would-die 11.8× | Won. Phase 3 at 25 %, as designed. Most damage from `smash_a`/`smash_b` (1,240) and `slam` (605) |
| Scrapjaw | Wizard L10, browser, on a pillar top | – | 1 | Lost in 43 s. He charged the pillar: it broke and dropped the player, so the pillar is no lasting cheese |
| Scrapjaw | Gun (aimed Toy MG), L30 overlevelled, browser | 47 s | 0 | Won, 0.4× HP lost. Phase 2 roar at 9 s (HP 53 %), adds ×3, phase 3 at 14 s, 4 pillar stuns. Phase 3 alone took 32 s |
| Scrapjaw | Bot: Wizard / Soldier L7 | – | 3/3, 2/3 | Lost every seed (14 / 21 DPS) |
| Burrowmother | Wizard L10, browser, god | about 290 s | would-die 24× | Won. Adds ×2 at 30 %. Most damage from `burrow_rise` (1,334) and spit volleys (1,704) |
| Burrowmother | Bot: Wizard / Soldier L8 | – | 3/3, 0 (timeout) | Lost every seed. Quest asks for "recommended level 8" |
| Skyfire Drake (Orchard) | Wizard L30, browser, god, no parry | – (90 s: boss at 89 %) | would-die 1.8× | About 5 DPS without parries |
| Skyfire Drake (Orchard) | Wizard L30, browser, god, parrying | – (90 s: boss at 78 %) | – | 2 parries → 2 reflected hits → Broken → 281-tick glide. The loop works; the bot's timing is poor |
| Skyfire Drake | Bot: Wizard / Soldier L15 | – | 3/3 each | Lost (bot doesn't parry). Quest asks for "recommended level 13" |
| Hex Sahil | Wizard L26, browser, god | – (25 s probe) | would-die 2.2× in 25 s | `hex_volley` did 756 in 25 s. Freezes if hugged (BOSS-01) |
| Glowie | L30, browser | – | – | Hugged: two batons, then no attack for 25+ s (BOSS-01) |
| Broccoli Head | L30, browser | – | – | Hugged: froze after 6.5 s of 20 (BOSS-01) |
| Blue Monster | L30, browser | – | – | Hugged: froze after 7.2 s of 20 (BOSS-01) |
| Bitcoin Obama | L30, browser | – | – | Hugged: kept attacking. Its phase-1 add shoves you out of the band |
| Bitcoin Obama | Bot: Wizard / Soldier L14 | – | 3/3, 0 (timeout) | Lost |
| Mega Tinubu | L28, browser | – | – | Froze for 20 s with `recent` = [cleave, cleave] (BOSS-01). Arena spans 43 m of height (BOSS-11) |
| Sproto Beast | Wizard L30, browser | – | 0 | Parked at a 7.5 m gap: 0 attacks in 30 s of phase 1. Phases 2–3 do attack, via rush and roar (BOSS-02) |
| Gatekeeper | Bot: Wizard / Soldier L5 | 16 s / 17 s | 0 | Won 3/3 |
| Deep Warden | Bot: Wizard / Soldier L9 | 30 s / – | 0 | Wizard won 3/3. The Soldier bot timed out (no aim ray: a bot artefact; aimed, the MG does 200 DPS) |
| Hollow Giant | Bot L8 | 27 s / 20 s | 0 | Won 3/3 |
| Lens Warden | Bot L5 | 8 s / 6 s | 0 | Won |
| Great Fadeling | Bot L8 | 18 s / 31 s | 0 | Won |
| Jay Matriarch | Bot L5 | 14 s / 86 s | 0 | Won. The Soldier bot is slow against fliers |
| Old Mortar | Bot L8 | 17 s / 24 s | 0 | Won |
| Hush Queen | Bot L9 | 22 s / 11 s | 1/3, 0 | Won 2/3 / 3/3 |
| Hollow Scarecrow | Bot L12 | 13 s / 7 s | 0 | Won. Sniped from 45 m in 3 s with no damage taken (BOSS-04) |
| Old Mudgut | Bot L10 | 22 s / 26 s | 0 | Won |
| Hare King | Bot L11 | 14 s / 30 s | 0 | Won |
| Wick-Eater | Bot L9 | 20 s / 16 s | 0 | Won |
| Shadow-in-the-Bamboo | Bot L8 | 11 s / 8 s | 0 | Won |
| Shrine Lion | Bot L10 | 20 s / 27 s | 0 | Won |
| Choir Wraith, Old Hoarfrost | – | balance pass: 14–42 s | – | Old Hoarfrost sniped from 60 m in 11 s with no damage taken (BOSS-04) |
| Pacha Wardens, Unsung, hunts | – | see `2026-12-11-pacha-balance.md` | – | Not re-run. The Thrice-Burnt and the Unsung were sniped from 60 m in 11 s and 15 s with no damage taken (BOSS-04). The Unsung has no boss bar (BOSS-06) |
| Edge Warden | e2e | – | – | All checks pass. Flickers at a boss arena's wall near the edge (BOSS-07) |
| Dungeon bosses L01–L10 | sim | – | – | 9 of 10 are base-game stand-ins (BOSS-03) |

**Difficulty against the balance pass.**

- **The Pacha numbers stand as written.** The Soldier loses the Stormherd and the Ink Tyrant on
  schedule, and nobody beats the Unsung.
- **The early bosses are much harder for a caster than their quests suggest.** The bot loses at the
  recommended level in every seed against Scrapjaw (L7), the Burrowmother (L8) and the Drake (L13–15).
  - The browser runs show where the damage comes from: Scrapjaw's phase-3 string, the Burrowmother's
    rises and spit volleys, the Drake's volleys.
  - The bot doesn't parry, use pillars or read the burrow, so this is a soft signal. It needs an
    owner playtest at L7–8 with the Wizard.
- **Any aimed gun trivialises every boss** (BOSS-05).

## Bugs

| ID | Sev | Title |
|---|---|---|
| BOSS-01 | S2 | A duel boss freezes for good when hugged (its only close move is banned as a third repeat) |
| BOSS-02 | S2 | The Sproto Beast parks at 7.6 m and does nothing for all of phase 1 |
| BOSS-03 | S2 | Nine of the ten dungeon bosses spawn as a level-1–2 Brute, Wisp or Grunts |
| BOSS-04 | S2 | Elite bosses (Wardens, the Unsung, hunts, mini-bosses) can be sniped from past their leash with no answer and no healing |
| BOSS-05 | S2 | Gun hits skip a boss's defense, resistances and level gap (`fixedDamage`) |
| BOSS-06 | S3 | The Unsung, the Wardens, the hunts and the regional mini-bosses get no boss bar, intro, arena or boss music |
| BOSS-07 | S3 | The Edge Warden flickers in and out (a roar and a warning each time) when a player is pressed toward the edge, e.g. at Glowie's arena wall |
| BOSS-08 | S3 | The Veilfalls Skyfire Drake shares the Orchard's bait flag: its roost is empty until the Orchard quest is done |
| BOSS-09 | S4 | The Pepe Bull can be called into a sealed boss arena |
| BOSS-10 | S4 | A phase change waits for the current attack: the roar comes late, and a burst can skip phase 2 |
| BOSS-11 | S4 | Mega Tinubu's sealed arena spans 43 m of height (a 37 m slope inside the circle) |
| BOSS-12 | S4 | Dungeon L08's Glowie writes the bare unique `glowie` into the overworld save |

### BOSS-01 (S2): a duel boss freezes for good when hugged

- **Repro.**
  1. Walk into Glowie's arena (1472, 80) at any level and stand within about 1 m of its body.
  2. Let it swing its baton twice.
  3. Stay there. The same happens to Broccoli Head (`stalk_whip`), Hex Sahil (`hex_volley`), Blue
     Monster (`monster_smash`) and Mega Tinubu in phase 1 (`sovereign_cleave`, up to 6.1 m).
- **Expected:** it keeps fighting: another move, a step back, a repositioning.
- **Actual:** it stands in `fight` forever with `brain.recent` = [move, move] and does nothing while
  you hit it:
  - Glowie: no attack for 25+ s;
  - Broccoli Head: stopped after 6.5 s of a 20 s run;
  - Hex Sahil: stopped after 5.1 s;
  - Blue Monster: stopped after 7.2 s;
  - Mega Tinubu: idle for the whole 20 s probe.
  - Bitcoin Obama escapes only because its phase-1 add keeps shoving the player out of the band.
- **Evidence:** `docs/qa/2026-12-11-gameplay-qa-bosses/glowie-frozen-when-hugged.jpg`. A dead-band
  scan over every boss's move ranges finds the band from 0 to about 3.3 m (Glowie, Obama, Broccoli
  Head, Hex Sahil, Blue Monster) and 0–6.08 m (Mega Tinubu, phase 1).
- **Cause:** `src/sim/systems/boss.ts:160`. `pickMove` drops a move used twice running, and when that
  empties the list it returns `null` (:162). Then `bossThink` only walks when
  `gap > CLOSE_ENOUGH × size` (:140), so a boss already that close only turns to face the player. No
  move is made, so `recent` never changes, and the deadlock is permanent.
- **Fix:**
  - when the repeat rule leaves nothing, allow the repeat (or pick the best move ignoring it);
  - or, failing a move, sidestep or back off for a beat (the boss's own `SIDESTEP`) so the range
    changes;
  - add a sim test: for each boss and phase, a player held at every gap from 0 to `CLOSE_ENOUGH × size`
    sees an attack within N seconds.

### BOSS-02 (S2): the Sproto Beast parks at 7.6 m and does nothing in phase 1

- **Repro.**
  1. Walk into the Sproto Beast's arena (448, 1856).
  2. Stand still about 8 m from it once it has walked up.
- **Expected:** it attacks, at range or by closing in.
- **Actual:** it stops at a 7.53 m gap and never acts again in phase 1: 0 telegraphs and 0 damage in
  30 s. Phases 2 and 3 break the standoff (the roar's shove and `beast_rush`), so the whole first
  third of its health, about 2,600 HP, comes free. In a 60 s autopilot run it fired just 2 missile
  volleys, both while still walking in.
- **Evidence:** `docs/qa/2026-12-11-gameplay-qa-bosses/sproto-beast-parked.jpg`. The scan gives
  "6.05–7.60 m: no usable move" for all phases, before cooldowns.
- **Cause:** after `scaleEnemy` (size 2), the melee reaches at most 6.0 m (`beast_slam`), and
  `beast_missiles` and `beast_rush` need a gap of at least 7.75 m
  (`src/content/packs/duelBosses.ts:331-334`). `bossThink` stops walking at 3.8 × 2 = 7.6 m
  (`src/sim/systems/boss.ts:140`), inside the gap.
- **Fix:** close the gap:
  - lower the missiles' `minRange` below 3.8 × size;
  - or scale `CLOSE_ENOUGH` to the boss's longest melee range rather than its size;
  - or, as in BOSS-01, step in when nothing is usable.
  - The same sim test catches it.

### BOSS-03 (S2): nine of the ten dungeon bosses spawn as base-game trash

- **Repro.**
  1. `?dungeon=L01`, Continue.
  2. Walk into the boss room (encounter `L01-BOSS`, trigger at x 148).
  3. Or, headless: `startDungeon('L01')` and stand on the trigger.
- **Expected:** a boss, as `boss: 'bigObama'` says, at the encounter's `level`.
- **Actual:**

| Dungeon | Boss kind | Spawns as |
|---|---|---|
| L01, L04, L07, L09, L10 | `bigObama`, `obamaDuo`, `miniTinubu`, `tinubu` | Thornwood Brute, L2, 220 HP |
| L02, L03 | `sahil`, `hexAuditor` | Hex Wisp, L1, 80 HP |
| L05, L06 | `auditor`, `broccoli` | Sprout Grunt, L1, 55 HP |
| L08 | `glowie` | the real Glowie (L22, 5,600 HP, sealed arena) |

  - Their squads are the same stand-ins, at L1–2.
  - None gets a boss bar.
  - A level-30 save arrived in L01 to find four L1 Grunts and an L2 Brute in the boss room.
- **Evidence:** sim script output, for example
  `L01-BOSS boss=bigObama -> {"grunt(55hp,L1)":4,"brute(220hp,L2)":1}`. In-game
  `sim.entities` in the L01 boss room shows the same.
- **Cause:** `src/sim/SimWorld.ts:1571-1576`. A dungeon kind that isn't an `ENEMIES` key falls
  through a regex to `brute`, `wisp`, `slinger` or `grunt`. The group's `level` is never used.
- **Fix:**
  - map each Shooter kind to a real def: `bigObama` → `big_bitcoin_obama` or `duel_obama`, `sahil`
    → `hex_sahil`, `tinubu`/`miniTinubu` → `mega_tinubu` (scaled down), `broccoli` →
    `broccoli_head`, and so on;
  - apply the encounter `level` (the enemy level-scaling the regions use);
  - add a content test that fails on any dungeon kind not in `ENEMIES`.

### BOSS-04 (S2): elite bosses can be sniped from past their leash

- **Repro (headless, the balance bot's arena).**
  1. A level-30 Soldier with the Sniper stands 60 m from the Unsung's home (its leash is 50 m) and
     holds the trigger.
  2. Repeat with the Thrice-Burnt and Old Hoarfrost (60 m) and the Hollow Scarecrow (45 m, leash
     36 m).
- **Expected:** the boss comes for the shooter, or at least heals, as a full boss does: Scrapjaw shot
  from outside its arena sat at 100 %.
- **Actual:** each died with the shooter taking 0 damage:
  - the Unsung in 15 s;
  - the Thrice-Burnt in 11 s;
  - Old Hoarfrost in 11 s;
  - the Hollow Scarecrow in 3 s.
- **Cause:** `src/sim/ai/brain.ts:154`. `pickTarget` skips any player further than `leashRange`
  from the enemy's home, even one that is hurting it. With no target, the brain goes `idle` and
  walks home (`brain.ts:386`) without healing; only the `leash` state heals (:364-385).
- **Fix:**
  - an enemy hurt by a player it can't reach should heal back to full, as a boss's idle state does
    (`boss.ts:79`);
  - or it should be damage-immune while that player is outside its leash;
  - or give the elite bosses a `boss` config (arena), which also fixes BOSS-06.

### BOSS-05 (S2): gun hits skip a boss's defense, resistances and level gap

- **Repro (headless).** An L12 Soldier holds the Toy MG on bosses for 10 s, aimed at the chest.
- **Expected:** a defense-26 boss (the Burrowmother) takes less than a defense-4 one (the Deep
  Warden), and a physical-weak boss (Bitcoin Obama) takes more.
- **Actual:**
  - every boss took exactly 2,000 damage in 105 hits (19.05 each), whatever its defense, weakness or
    level;
  - an aimed MG did 200 DPS at L12; the Wizard bot did 7–20 DPS on the same bosses;
  - in the browser, an aimed MG killed Scrapjaw in 47 s with 0.4× HP lost.
  - The balance pass saw this as "today's gun numbers are an outlier": a Soldier at 900–1,170 DPS
    on the duel bosses.
- **Cause:** `src/sim/SimWorld.ts:1427` passes `fixedDamage` for every gun hit, and
  `src/sim/combat/hits.ts:137` returns it as the damage, skipping defense, the affinity multiplier
  and the level gap. Only `immune` is honoured.
- **Fix:** route gun damage through the same defense, affinity and level-gap steps as a staff hit,
  then re-tune the guns' base damage. The enemies QA session likely sees the same thing on camps;
  this belongs to the combat pass. The bosses' DPS checks should then be re-run per class.

### BOSS-06 (S3): no boss frame for the elite bosses, the final boss included

- **Repro.** Meet the Unsung (or any Pacha Warden, hunt or regional mini-boss). In this QA it was
  spawned in Sproutvale.
- **Expected:** what the content describes as "the final boss" gets the same frame as Scrapjaw: boss
  bar with title, intro card, sealed arena, boss music and phase steps.
- **Actual:**
  - only the overhead elite bar shows;
  - the `.boss-bar` element stays `display: none`;
  - no arena, so you can kite it or leave (BOSS-04);
  - no music change;
  - it still draws as its placeholder (a purple floater).
- **Evidence:** `docs/qa/2026-12-11-gameplay-qa-bosses/unsung-no-boss-bar.jpg`.
- **Cause:** the HUD (`src/app/App.ts:1323`) and `MusicDirector` key off `def.boss` and
  `boss.state`. These defs are `elite` with only `placeholder.boss: true`
  (`src/content/packs/pacha/creatures.ts`).
- **Fix:** give the Unsung and the Wardens (at least) a `BossDef`, with arena, title, phases and
  adds as their briefs describe. Or add a "named elite" HUD mode: a bar plus a name card for
  `placeholder.boss` defs. That is the owner's call.

### BOSS-07 (S3): the Edge Warden flickers at a boss arena's wall near the edge

- **Repro.**
  1. Start the Glowie fight (1472, 80). Its arena reaches to 34 m from the world's north edge.
  2. Sprint or roll north into the arena wall.
- **Expected:** either no Warden (you are sealed in a boss fight), or one Warden that stays.
- **Actual:** it appears and leaves 0.5 s later, again and again:

  ```text
  appear 2.0 s → leave 2.5 s → appear 6.7 s → leave 7.2 s → appear 11.3 s → leave 11.9 s
  ```

  Each appearance plays a roar and shows the "turn back" warning.
- **Cause:** `src/sim/systems/edgeWarden.ts:204`. It spawns on the look-ahead distance (2 s of
  velocity), but the wall stops the player at 50 m, past `leave` (48 m), so it leaves at once
  (:148). A roll's burst of speed brings it back. The same flicker can happen anywhere a player
  stops 48–60 m from the edge after a fast approach.
- **Fix:**
  - hysteresis: a Warden that appeared stays at least its grace period;
  - spawn on the instantaneous distance only when the player isn't held by a wall;
  - and count a sealed boss arena as `busy`, as the Drake's fight is.

### BOSS-08 (S3): the Veilfalls Drake sleeps until the Orchard bait is set

- **Repro.** On a save without the Orchard quest's bait, go to the Veilfalls drake roost
  (1280, 2240).
- **Expected:** the roost's world boss is there, or the map says why not.
- **Actual:** the camp's Skyfire Drake waits 240 m up, invisible and untargetable, until
  `drake.baited` is set by the Orchard quest. An explorer finds an empty roost.
- **Cause:** the roost reuses the `skyfire_drake` def, whose `drake.wakeFlag` is
  `DRAKE_WAKE_FLAG` (`src/content/packs/c6.ts:121`). The Veilfalls placement is
  `src/content/packs/overworldMix.ts:272-279`.
- **Fix:** a Veilfalls variant with its own wake (flag, trigger or none), or a placement-level wake
  override.

### BOSS-09 (S4): the Pepe Bull can be called into a sealed arena

- **Repro.**
  1. Start the Hex Sahil fight.
  2. Press Call bull (V or D-pad down).
- **Expected:** refused in a sealed fight, like fast travel.
- **Actual:** `mountCall: appeared`, then `arrived`. The bull runs to 21 m from the boss's home,
  inside the arena. Riding it in the arena was not confirmed (the mount prompt didn't take in the
  headless run).
- **Cause:** `src/sim/systems/mountCall.ts:202` has no arena check.
- **Fix:** refuse the call while `bossEngaged` for an arena the player is in. Or decide that
  mounted boss fights are allowed, and test the arena wall against a galloping bull.

### BOSS-10 (S4): phase changes come late and can skip

- **Repro.** Burst Scrapjaw while he winds up (an aimed MG works).
- **Expected:** the phase-2 roar at 60 % HP.
- **Actual:**
  - the roar came at 53 %;
  - with enough burst a boss can go from phase 1 straight to 3 (one roar, no `bossPhase: 2` event,
    and the music skips a step);
  - in god-mode runs, phase 3 began between 25 % and 30 % as designed.
- **Cause:** `src/sim/systems/boss.ts:108`. The phase check runs only in `bossThink`, which runs only
  between attacks. The phase is set to the current band, so phase 2 is skipped if HP is already
  under `phase3`.
- **Fix:** queue the roar the tick the threshold is crossed, and step one phase at a time (play 2,
  then 3).

### BOSS-11 (S4): Mega Tinubu's arena is a 37 m slope

- **Repro.** Start the Mega Tinubu fight on the Frostspine summit, then walk south-east.
- **Expected:** a readable, roughly level arena.
- **Actual:** ground inside the 34 m circle ranges from 73 m to 117 m. A player walked from the top
  (110.6 m) down to 73.7 m without leaving the arena, and the boss followed. The boss doesn't get
  stuck. But on that slope it fights 2 m above the player, and this is where BOSS-01's freeze was
  first seen.
- **Evidence:** a terrain sample of all 11 arenas: the others span 0.3–1.4 m. The exceptions are
  Sproto Beast (5.4 m, a rock 8 m from home) and Hex Sahil (10.6 m, a shrine structure 2 m from
  home; not checked for climbing).
- **Fix:** move the boss's home onto the summit's flat and shrink the arena to it, or block the
  slope with the arena wall's radius.

### BOSS-12 (S4): L08's Glowie writes `glowie` into the overworld save

- **Repro.** Clear L08; headless, kill its Glowie.
- **Actual:** `world.killedUniques` gains `glowie` (a bare def id, because `spawnEnemy` gives every
  boss `unique: def.id`). The dungeon's return save carries it to the overworld. Today it is
  harmless: the Bellmere Glowie's unique is `world_boss_glowie_bellmere`. But any future quest with
  `kill: glowie` (`rpg.ts:298` counts a killed unique as done) would complete itself.
- **Fix:** don't record uniques from dungeon sessions, or give dungeon bosses `dungeon:<id>`
  uniques.

## Improvement ideas (not bugs)

**Fight design**

- **Re-fights.** Every boss is unique and gone for good, and the duel bosses' `respawnTicks: 900`
  is dead config. A "rematch" at the shrine (a harder version, a token reward) would give the arenas
  a second life and a place to practise parries.
- **Scrapjaw's pillars break on the first charge.** That is good: it kills the pillar-top cheese.
  The stun-into-weak-spot loop could be signposted better (the bark is the only hint).
- **The Drake's parry loop is the fight.** A caster without parries does 5 DPS. The quest text says
  "parry its fireballs back at it". A first-volley tutorial prompt, or a slower first fireball,
  would teach it.
- **The Burrowmother's rises do most of her damage** (1,334 of 5,502 taken). The rise decal could
  show sooner, or the rise could follow the player less.
- **Mixed-range bosses.** The two freezes show how thin the move sets are in some range bands
  (Glowie has a single move inside 3.3 m). One close move per phase and a gap-closer that starts
  under `CLOSE_ENOUGH` would make the duel bosses feel alive up close.

**Telegraphs**

- **The duel bosses' boss frame works** (bar, title, intro card), and the boss-stages e2e proves the
  stage swaps.
- **Telegraphs were not judged by eye** (see below). The sim-side telegraph events matched each
  move's wind-up in every log.

**Pacing**

- **Scrapjaw's phase 3** (charge strings and pillar stuns) took longer than phases 1–2 together in
  the gun run (32 s against 14 s). Scrapjaw is fine; the Drake is long for its level.
- **The Wizard's time to kill on the early bosses** is 2.5–5 minutes even in god mode with the
  bot. Real players will be faster, but an owner playtest at L7–8 is the real gate.

**Spectacle**

- **The Unsung** is the story's end and still a placeholder floater with no bar, card or music
  (BOSS-06).
- **Frostspine's distant buildings** draw as flat grey blocks behind the Sproto Beast (see its
  screenshot). This is for the camera/world pass, not a boss issue.

## What could not be tested, and why

- **Real-time play by hand (pad, keyboard and mouse).** The browser pane was hidden for the whole
  session, so the page ran at about 1 fps. Fights were driven by the autopilot through the game's
  own commands instead. So:
  - telegraph timing and hitbox fit were not judged by eye;
  - dodge windows were judged from the logs only;
  - camera framing in boss fights is out of scope (the camera session).
- **Audio.** Boss music and cues were read from code only.
- **Full kills of the Drake, every duel boss and every Pacha boss by a fair (non-god) player.** The
  autopilot is weaker than a player. Difficulty per class leans on `2026-12-11-pacha-balance.md` and
  the bot table above.
- **A true Soldier save.** The gun runs used the Wizard save with the Toy MG in the weapon slot, so
  the Soldier's Gunslinger skills were not applied. Real Soldier numbers would be higher still.
- **Dungeon boss rooms in the browser.** The boss room was reached and its spawns read, but the
  camera wouldn't face the room, so there is no screenshot; the headless sim gives the evidence.
- **Riding the bull inside an arena, co-op, and the Pacha Wardens at their summoned placements**
  (they were spawned out of place).
- **`test:e2e:playthrough`.** It takes 8–9 minutes per class on a GPU, and other sessions were
  loading this machine.
- **Frame times and long tasks.** Four dev servers and three e2e or QA runs shared the machine.
