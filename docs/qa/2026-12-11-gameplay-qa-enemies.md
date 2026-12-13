# Gameplay QA: enemies (2026-12-11)

Scope: regular, elite, affixed, camp and wave enemies. Bosses are covered by the bosses QA and are left out here,
except where a boss's adds behave like camp enemies. Build: `main` at 8b6769e. No source, save or config was changed.
The only files written are this report and the screenshots in `docs/qa/2026-12-11-gameplay-qa-enemies/`.

## Summary

The enemy layer is in good shape at its core:

- Aggro, leash, token limits (never more than 3 attackers at once), statuses, affixes, death, XP and camp resets all
  behave as designed across Sproutvale, Bellmere, Willowrun, Rootdeep, Maple, Frostspine and a Pacha sample.
- `tests/sim` (2000 tests) and `npm run test:balance` (10 tests) pass.
- There were no console errors during play.

The real problems are at the edges, where enemies leave the normal camp life cycle:

1. **ENM-01: adds summoned by a caller pile up.**
   - Big Coin's and the Jay Matriarch's adds outlive a leash, a rest and their caller's death.
   - Each rest lets the caller summon a fresh set on top of the last.
2. **ENM-02: Pacha summons are shown and solid before they are called.**
   - These are the Unsung, the Spellcourt Constructs, the Wardens and the hunts.
   - They are drawn and they block the player, but they cannot be locked on or hit.
3. **ENM-03: the Soldier's starting Toy MG runs dry.**
   - It has 120 reserve rounds, and only a shrine rest refills them.
   - The README says gunfire "never runs out".
   - In one test the gun emptied before the first four-grunt camp was clear.

Ledge stalls (ENM-04), the mounted player's hurtbox (ENM-05) and the missing camp alert from the plan (ENM-06) come
next.

**Bug count: 13 in total.**

| Severity | Count | Bugs |
|---|---|---|
| S1 | 0 | — |
| S2 | 3 | ENM-01, 02, 03 |
| S3 | 4 | ENM-04, 05, 06, 07 |
| S4 | 6 | ENM-08 to ENM-13 |

### How it was tested

The `qa-enemies` preview (Vite on port 5203, because 5202 was taken; `SOW_LOCAL_SAVE=0`) ran in the built-in browser.
That pane was hidden, so requestAnimationFrame ran at about 7 fps. The game was therefore driven from the page by a
script:

- Each step called `app.input.pad.update(); app.playFrame(1/60); app.input.endFrame()` at a fixed 60 Hz.
- Inputs went through a wrapper on `app.commands.take`, using the game's own button bits.
- The script did not dodge and had simple aim, so damage taken is a worst case, not what a player would take.
- Most fights were run with the player immortal (HP refilled each tick) so the whole fight could be measured. Deaths
  were tested separately.
- Teleports used `__qa.teleport` and waited for the target cell to stream in.

Both the Wizard (staff, Bolt, Blast, Frost Nova) and the Soldier (Toy MG) were played on fresh saves.

## Checks run

| Check | Result |
|---|---|
| `npx vitest run tests/sim` | **PASS**: 119 files, 2000 tests (196 s) |
| `npm run test:balance` | **PASS**: 3 files, 10 tests (204 s). Melee only against a Wisp camp took 58.2 s, against 4.6 s for the profile-aware build (×12.77, see the ideas section). The Pacha schedule ledger matches `2026-12-11-pacha-balance.md` |
| Browser console during play | No errors |

## Test matrix

L = player level. "Bot" = the scripted player: immortal, no dodging. Times are sim time (60 ticks = 1 s).

| Enemy / camp | Region | Class / weapon | L | Result |
|---|---|---|---|---|
| Swift Sprout Grunt ×4, `orchard_south` (wave camp) | Sproutvale | Wizard, standing still, mortal | 1 | Died: 92 damage in about 6 s. Fair for four swift grunts on a still target |
| Same camp | Sproutvale | Wizard staff | 1 | **Pass.** Cleared in 25 s, took 220. 34 swipe telegraphs for 15 hits, so feints work. The second wave came with a horn |
| Same camp | Sproutvale | Soldier Toy MG, aimed | 1 | **ENM-03.** 23 hits, 3 of 4 killed, then 0/0 ammo with one grunt left |
| Grunt / Grunt Vet, `millrun_west` | Sproutvale | Wizard staff | 3 | **Pass.** 26 s, took 203, XP +78 as the table says |
| Brute + Wisps, `thorn_patrol_a` | Sproutvale | Wizard Bolt | 4 | **Pass with a note.** The bot took 676 in 40 s because it kept shooting the bolt-resistant Brute. Affinities work |
| Brute | Sproutvale | Wizard Frost Nova | 4 | **Pass.** The chill-weak Brute froze at once (135 ticks) |
| Grunts | Sproutvale | Wizard Blast | 4 | **Pass.** Blast (72) one-shots grunts. One missed Blast on the centre grunt did not happen again |
| Slinger ×5, `watchtower_squad` | Sproutvale | Wizard | 4 | **Pass.** Only one shoots at a time (the ranged token) |
| Slinger with the Colossal affix | Sproutvale | — | 4 | **Pass with a note.** 140 HP and a ×2 body, which is larger than Big Coin (see ideas) |
| Big Coin + 2 Slinger adds, `mill_yard` | Sproutvale | Wizard | 4 | **ENM-01.** After a leash and a rest there were 4 adds, and more after each rest |
| `quarry_ravine` | Sproutvale | Wizard staff | 4 | **Pass.** Cleared in 22.9 s |
| Canal Lurker, `bell_canal_steps` | Bellmere | Wizard Bolt, lock-on | 5 | **Pass.** 16/16 hits with lock-on. Hitstun took 28–45% of the fight, the longest 41 ticks (see ideas) |
| Pilfer Jay ×n + Jay Matriarch, `bell_market_flock` | Bellmere | Wizard | 7 | **ENM-01.** The Matriarch died and her 3 Jays stayed. Hitstun took 46% of the fight |
| Blight Beetle, willow barn | Willowrun | Wizard | 9 | **Pass.** They first looked frozen, but that was the cell still streaming during the scripted teleport |
| Mudback, `willow_ford` | Willowrun | Wizard staff | 10 | **Pass, but hard.** 818 damage in 30 s (about 27 dps, 40 slam hits). Mudbacks resist physical |
| Rootdeep Grunt ×8, `rd_m2` | Rootdeep | Wizard staff | 5 | **Pass.** 28 s, XP +160. `needsSight` is covered by `tests/sim/rootdeep-enemies.test.ts`; probing found no line-of-sight leak |
| Bamboo Stalker ×4, `maple_grove_north` | Maple | Soldier MG | 12 | **Pass.** Cleared in 10.6 s, took 61 (lunge, jab), at most 2 attacking |
| Stone Koi ×3, `maple_koi_pond` | Maple | Soldier MG | 13 | **Pass.** Cleared in 6 s, took 0 |
| Lantern Moth ×3, `maple_terrace_moths` | Maple | Soldier MG | 13 | **ENM-04.** Two moths engaged on the terrace lip 2.7 m above the player. Neither attacked or moved in 25 s, and the player's shots hit the wall |
| Snowburrow ×2, `frost_burrows_a` | Frostspine | Soldier MG | 16 | **Pass.** 13 s, took 64 (burst) |
| Rime Hawk ×3, `frost_hawks_watch` | Frostspine | Soldier MG | 16 | **Pass.** 15 s, took 54 (dive) |
| Whisper Wraith ×2, `frost_wraiths_stair` | Frostspine | Soldier MG | 16 | **Pass.** 11.6 s, took 30 (song) |
| Puffcap, `glade_puffcaps` | Pacha | Wizard, starter staff, Bolt | 20 | **Pass, but hard.** Took 812. About 2 chilling shots per telegraph |
| The Unsung, held (5504, 386) | Pacha | Wizard | 20 | **ENM-02.** Visible and solid before it is called. The player is stopped at x = 5500.7 |
| Spellcourt Constructs, held (5310, 110) | Pacha | Wizard Bolt | 20 | **ENM-02.** 13 Constructs drawn in a stack. They push the player away and take no damage (8 casts, 0 hits) |
| Grunt swipe on a mounted player | Sproutvale | Wizard on the bull | 4 | **ENM-05.** Hits land on the ground-level capsule, not the rider drawn on the bull. Nothing can hit the bull |
| Leash: lure a chaser out of its camp | Sproutvale | Wizard | 4 | **Pass.** It turned back once the player was more than 35 m from its home, healed on the way and kept its home |
| Player death in a camp | Sproutvale | Wizard | 1 | **Pass.** Respawn at the last shrine, and every camp is full again |
| Shrine rest | Sproutvale | both | — | **Pass with notes.** Camps come back and affixes reroll (generation +1). See ENM-01 |
| Camp alert: hit one member while the others are 15–20 m away | Sproutvale, Bellmere | Wizard | 4–7 | **ENM-06.** The others stay idle |
| Many enemies: +20, +40 and +80 engaged around the player | Sproutvale | — | — | **Noisy.** Sim time per tick: 4.3 ms (407 brains, none engaged), 6.7, 9.0 and 16.3 ms (ENM-13) |

**Types not fought by hand** (they were covered only by `tests/sim` and the balance runs):

- Willowrun: the Scarecrow Husk and the Spark Hare.
- Bellmere: Cobblewalker and Hush Moth.
- Maple: Bamboo Stalker was fought, but the `wick_eater` court was not.
- Shooter enemies: the shooter-pack and duel enemies (`midget_swarmer`, `flying_midget`, `bitcoin_obama`, `floret_sprout`,
  `glowie_agent`, `rivet_gunner`).
- Dreamer's Path: `fadeling` and `sleepwalker_grub`.
- Pacha: every type except the Puffcap.

See "Not tested".

## Bugs

| ID | Sev | Title |
|---|---|---|
| ENM-01 | S2 | Adds summoned by a caller outlive it and pile up with every rest |
| ENM-02 | S2 | Held Pacha summons are drawn and solid, but can't be hit or locked on |
| ENM-03 | S2 | The Soldier's Toy MG runs out of ammo; only a rest refills it |
| ENM-04 | S3 | Enemies above a ledge stall: engaged, never attacking, never giving up |
| ENM-05 | S3 | A mounted player is hit on a capsule left on the ground; the bull is never hit |
| ENM-06 | S3 | No camp alert or hearing (plan §4.8): the rest of a camp ignores a fight next to it |
| ENM-07 | S3 | The game has two rules for a "spell kill", and they disagree |
| ENM-08 | S4 | An enemy that falls out of the world reappears at the player's spawn, not its home |
| ENM-09 | S4 | The Field Warden totem's lure pulls Colossal (affix-elite) enemies |
| ENM-10 | S4 | Later waves roll affixes one by one and skip the one-Colossal-per-camp rule |
| ENM-11 | S4 | Colossal enemies keep their normal melee reach while drawn at twice the size |
| ENM-12 | S4 | Pumpkin carriers re-arm on every rest, so pumpkins can be farmed |
| ENM-13 | S4 | Sim cost grows quadratically with enemies engaged on one player |

### ENM-01 (S2): adds summoned by a caller outlive it and pile up with every rest

**Repro A (Big Coin):**

1. Go to `mill_yard` (Sproutvale) at L4.
2. Hurt Big Coin below its add threshold. It rings and calls 2 Slinger adds.
3. Run more than 35 m away so Big Coin leashes home and heals to full.
4. Rest at the Shrine of First Light, and come back.
5. Hurt Big Coin again.

- **Expected:** the adds leave with the leash, or at the latest with the rest. Big Coin calls 2 again.
- **Actual:** the first 2 adds stay at the yard, idle and with no camp. Big Coin calls 2 more, for 4 in total, and the
  count grows by 2 with each rest.

**Repro B (Jay Matriarch):** kill the Jay Matriarch at `bell_market_flock` (L7) after she has called her Pilfer Jays.

- **Expected:** her Jays scatter or die with her.
- **Actual:** all 3 Jays stay alive and keep fighting, and nothing ever clears them except the player's death.

The Hush Queen (Hush Moths) and the Ink Tyrant use the same `adds` path. Their code path is the same, but they were not
reproduced by hand.

- **Evidence:** `enm-big-coin-adds-stack.jpg` (4 Slinger adds at the yard after one rest).
- **Cause:**
  - `callAdds` (`src/sim/systems/encounters.ts:44-63`) spawns adds with `brain.summoned = true` but no `camp` and no
    link to the caller.
  - Only `resetBossFights` (`src/sim/SimWorld.ts:598-608`, on player death or leaving an arena) removes summoned enemies.
  - `bossDied` (`:611`) removes them only for `def.boss`, and Big Coin and the Matriarch are elites, not bosses.
  - `respawnCamps` (`:1693-1704`) and the leash (`src/sim/ai/brain.ts:364-385`) never touch them.
  - `reset` clears the caller's `called` flag (`SimWorld.ts:1766`), so the caller calls again.
  - The leash heals Big Coin but leaves `called = true`, so in the same life it won't call again until a rest.
- **Proposed fix:**
  - Record the caller's id (or its camp) on each add.
  - Remove a caller's adds when it dies, when it leashes home and when its camp respawns.
  - Or give the adds the caller's camp, so the normal camp life cycle owns them.
  - Reset `called` on the leash too, so a caller that comes back to full can call again.

### ENM-02 (S2): held Pacha summons are drawn and solid, but can't be hit or locked on

**Repro:**

1. In Pacha (L20), walk to the Unsung's resting place at about (5504, 386) before it has been summoned, or to the
   Spellcourt at about (5310, 110).
2. Walk into the model and try to lock on. Cast Arcane Bolt at it.

- **Expected:** a held summon is offstage, so it is invisible, not solid and not targetable, as `EnemyBodies` already
  does for its own models.
- **Actual:**
  - The Unsung is drawn at full size and the player stops at x = 5500.7 against it.
  - At the Spellcourt, 13 Constructs are drawn stacked on one spot and push the player away.
  - Lock-on finds nothing, and Bolts pass through: 8 casts, 0 hits. `resolveHit` returns `'dodged'` for `brain.held`.
  - The same applies to the Wardens and the Lucid Hunt targets, which use the same hold.
- **Evidence:** `enm-held-unsung-visible-solid.jpg`. The bosses QA has a nearby observation in
  `docs/qa/2026-12-11-gameplay-qa-bosses/unsung-no-boss-bar.jpg`.
- **Cause, in two parts:**
  1. Drawing: `src/render/views/PlaceholderMonsterView.ts:251` sets `this.root.visible = sink < 1` with no `held` check.
     `EnemyBodies.ts:317` has `this.root.visible = !e.brain?.held`, but Pacha's placeholder monsters never go through
     it.
  2. Collision: `syncUnseen` (`src/sim/SimWorld.ts:581-588`) removes colliders only from entities with a `boss`,
     `brain.camp` or `layer`. Held summons made by `holdSummon` (`:132`, called at `:425` and `:1725`) usually have
     none of those, so their capsule stays in Rapier while `unseen()` already says they are offstage.
- **Proposed fix:**
  - Hide a held entity in `PlaceholderMonsterView` the way `EnemyBodies` does.
  - In `syncUnseen`, let any entity with `brain.held` (or `summonHold`) drop its collider, not only camp, boss and layer
    entities.

### ENM-03 (S2): the Soldier's Toy MG runs out of ammo; only a rest refills it

**Repro:**

1. Start a new game as the Soldier (Toy MG equipped).
2. Hold fire on enemies: the `orchard_south` grunts work well.

- **Expected:** the README says gunfire "costs no mana and never runs out, and holding the button keeps firing".
- **Actual:**
  - After 120 reserve rounds plus the magazine (156 shots in all), the HUD reads **0 / 0**. Fire and Reload do nothing.
  - No enemy drops ammo, and nothing else refills light ammo until a shrine rest.
  - With aim fixed on the nearest grunt, one 4-grunt camp took the whole reserve: 23 hits and 3 kills, with one grunt
    left. The script's aim is simple and a real player would hit more often, but one camp nearly emptying the starting
    gun is still the wrong scale.
  - The Shotgun (24), Sniper (16) and Bazooka (6) run out the same way.
- **Evidence:** `enm-soldier-mg-empty-first-camp.jpg`.
- **Cause:**
  - `infiniteReserve: true` is set only on three guns (`src/content/guns.ts:318`, `:348`, `:381`; one is the Raygun).
    The starter guns don't have it.
  - The player's gun step (`src/sim/SimWorld.ts:1370` `stepGunFire`, and `stepDualWieldFire` above it) never passes
    `infiniteAmmo`, although `ballistics.ts` supports it.
  - The reserve is `defaultAmmo()` (`src/sim/entity.ts:247`: light 120), refilled only by `rest()`
    (`src/sim/systems/rpg.ts:713`).
- **Proposed fix:**
  - Decide which rule is meant.
  - If the README is right, pass `infiniteAmmo: true` for the gun classes' Gunfire (the magazine still reloads).
  - If finite ammo is intended, add ammo drops or pickups, show the reserve running low, and fix the README.

### ENM-04 (S3): enemies above a ledge stall: engaged, never attacking, never giving up

**Repro:**

1. In Maple, stand at the foot of the stone terrace wall below `maple_terrace_moths`, at about (223, 879). The player is
   at y 22.1, and the terrace top is at about 24.
2. Get the Lantern Moths' attention.

- **Expected:** they come down and fight, or they give up and go home.
- **Actual:**
  - Two moths stand at the wall's lip, 2.5–4.4 m away and 2.7 m above the player, in `engage` with no action, for
    25 s or more. Neither ever attacks or leaves.
  - The player's aimed MG shots all hit the wall (0 hits). The fight is a stalemate, and the spot is safe for the
    player.
- **Evidence:** `enm-moths-stalled-on-terrace-wall.jpg`. Brain state: moth 697 has `stepIn = 1.6` with
  `cornered = 30`; moth 696 has `stepIn = 0`, gap 4.39 and no cooldowns.
- **Cause:**
  - Moth 697 rolled a step-in for `flutter` (range 1.8). `brain.ts:549` keeps walking it in while `gap > stepIn`, but the
    ledge check in `drive` (`src/sim/ai/tactics.ts:31` `MAX_DROP = 1.6`) stops it at the lip. Nothing ever clears
    `stepIn`, even when the enemy is `cornered`.
  - Moth 696 is in range for `dive` (2.5–6 m), but `dive` is a `leap` move. `usable()` (`brain.ts:555`) runs `groundAt`
    (`tactics.ts:147`), which looks only `PROBE_UP + MAX_DROP` below the moth. It finds no ground 2.7 m down and refuses
    the leap.
  - The plan's rule (§4.8) has no code: "Enemies stuck for more than 5 s teleport home".
- **Proposed fix:**
  - Drop `stepIn` when the enemy is cornered or hasn't closed in for about 1 s.
  - Let a leap land on lower ground within a sane drop.
  - Add the plan's stuck timer: an engaged enemy that makes no progress and makes no attack for 5 s goes home and lets
    go of its target.

### ENM-05 (S3): a mounted player is hit on a capsule left on the ground; the bull is never hit

**Repro:**

1. Call the bull (V) and mount it next to a Grunt camp.
2. Let a Grunt swipe you.

- **Expected:** hits land on the rider drawn on the bull, or on the bull, which then throws the rider or takes the
  damage.
- **Actual:**
  - The player's capsule (r 0.35 widened to `MOUNT.rideRadius`, h 1.8) stays at ground level while the model is drawn up
    on the bull.
  - A Grunt's swipe (top at 1.35 m) still hits the rider's legs inside the bull.
  - Hits go through the bull, because it has no hurtbox, and a hit never dismounts the player.
  - Enemies do aggro on and chase a mounted player, which is correct.
- **Evidence:** `enm-rider-hurtbox-on-ground.jpg`.
- **Cause:** `src/sim/SimWorld.ts:534` changes only the capsule's radius while riding, not its height or offset. The
  enemy hitbox test checks that capsule.
- **Proposed fix:** while riding, raise the player's hurt volume to the seat, or cover the bull with it. Decide whether a
  heavy hit dismounts.

### ENM-06 (S3): no camp alert or hearing; the rest of a camp ignores a fight next to it

**Repro:** at a spread camp (`millrun_west`, `bell_market_flock`), Bolt the nearest member from its aggro range while
the others are 15–20 m behind it.

- **Expected:** plan §4.8 asks for "Alerted (0.6 s, alerts its camp)" and "Hearing of 12 m on hit and spellCast".
- **Actual:** only the enemy that was hit joins the fight. The others stay idle until the player walks into their own
  cone, so a camp can be pulled one enemy at a time.
- **Cause:** `pickTarget` (`src/sim/ai/brain.ts:146-166`) alerts an enemy only by its own sight or its own hurt. No code
  spreads an alert to campmates or reacts to sound.
- **Proposed fix:**
  - When a camp member starts fighting, wake its campmates within a radius (after the plan's 0.6 s alert).
  - Let `hit` and `spellCast` events within 12 m wake idle enemies.

### ENM-07 (S3): the game has two rules for a "spell kill", and they disagree

**Found by reading code, not reproduced by hand.**

- **Mastery** (`src/sim/systems/mastery.ts:44-48` `spellKill`): the killing hit's `move` must be a spell id.
- **Drops** (`src/sim/systems/rpg.ts:822`): the `when: 'spell'` drops, such as the Thorn Seed, count a kill as a spell
  kill if *any* hit that tick was `kind === 'arcane'`.

These disagree both ways:

- A Fireball or Frost Nova kill (fire or chill, not arcane) counts for Mastery but not for the drop.
- A kill finished by a burn tick (move `burn`, not a spell) counts for neither.
- A staff kill in the same tick as an arcane hit from someone else counts for the drop.

- **Expected:** one definition, so "kill it with a spell" means the same thing everywhere.
- **Proposed fix:**
  - Use `spellKill` from `mastery.ts` for drops too.
  - Decide whether status ticks from a spell's status count, and if so, carry the source spell on the status tick.

### ENM-08 (S4): an enemy that falls out of the world reappears at the player's spawn

- **Where:** `fallGuard` (`src/sim/SimWorld.ts:1800-1808`) sends *every* entity below `MOVE.killY` to `spawnPoint()`.
- **Repro:** an enemy knocked or leaped off the world edge, which is rare, appears next to the Shrine of First Light.
  Found by reading code; not seen in play.
- **Proposed fix:** send an enemy to `brain.home`, keep the spawn point for players, and remove loose projectiles and
  pickups.

### ENM-09 (S4): the Field Warden totem's lure pulls Colossal enemies

- **Where:** `src/sim/systems/relics.ts:207` skips `def.elite` and bosses, but not `affixElite(o)`, the Colossal
  affix.
- **Effect:** a Colossal Grunt is pulled like a normal one, although the other "elite" checks treat it as elite:
  - parry stun (`hits.ts:160`);
  - stagger (`hits.ts:341`);
  - the vine (`powers/vine.ts:21`);
  - staff traits (`staffTraits.ts:28`).
- **Proposed fix:** add `|| affixElite(o)`.

### ENM-10 (S4): later waves roll affixes one by one and skip the one-Colossal-per-camp rule

- **Where:** wave spawning (`src/sim/SimWorld.ts:1843`) calls `rollCampAffix` for each enemy. `rollCampAffixes`
  (`:455`) is the function that enforces the champion rule (one Colossal per camp).
- **Effect:** latent today, because the same camp seed gives every wave enemy the same roll. Any future pool with
  Colossal could give a whole second wave the Colossal affix. Found by reading code.
- **Proposed fix:** run the wave through the same per-camp pass as the first spawn.

### ENM-11 (S4): Colossal enemies keep their normal melee reach

- **Where:** `src/sim/ai/brain.ts:405` (`gap`), `:505` (`inRange`) and `:547` (`stepIn`) use each move's `range` as
  written. The Colossal affix doubles the body and model (scale 2), but not the decision ranges.
- **Effect:** a ×2 Grunt walks up to a normal Grunt's swipe range before it swings, so it looks like it is hugging the
  player. Whether its hitbox scales was not checked. Found by reading code.
- **Proposed fix:** scale move ranges (and hitboxes, if they don't already scale) by the affix's scale.

### ENM-12 (S4): pumpkin carriers re-arm on every rest

- **Where:** `reset` (`src/sim/SimWorld.ts:1771`: `if (e.brain.carryHome) e.brain.carry = e.brain.carryHome`) gives
  every pumpkin carrier its pumpkin back on each camp respawn.
- **Effect:** a carrier drops its pumpkin on death (`rpg.ts:817`), so kill, rest and kill again farms pumpkins with no
  limit. Whether this lets a quest's pumpkin hand-in be done more than once was not checked. Found by reading code.
- **Proposed fix:** give the carry a `dropOnce` key, as other camp drops have, or re-arm only while the quest still
  needs pumpkins.

### ENM-13 (S4): sim cost grows quadratically with enemies engaged on one player

- **Numbers (noisy):** three sibling QA servers and headless runs shared the machine, so these are only trends.
  - Sim time per tick with 407 enemy brains and none engaged: about 4.3 ms.
  - With +20, +40 and +80 enemies engaged on the player: 6.7, 9.0 and 16.3 ms.
  - At 60 Hz, 16.3 ms is the whole frame budget.
  - Normal camps (8 enemies or fewer) are far below this.
- **Likely cause:** `tokensInUse` (`src/sim/ai/brain.ts:169`) scans every entity for each enemy, each time it checks a
  token.
- **Proposed fix:** count tokens once per tick, per target, and pool. Measure again on a quiet machine with
  `npm run test:e2e:busy`.

## Improvement ideas

**AI feel**

- **A camp that fights together:** besides ENM-06, use a short "alert" bark or animation, and let the leader (Big Coin,
  the Matriarch) call the alert. Pulling one enemy at a time is the most common way the camps felt flat.
- **A ledge-aware approach:** ranged enemies already "look for a line of fire". Melee enemies on high ground could use
  the same search for a path down (see ENM-04).

**Readability**

- **Low-profile enemies:** Canal Lurkers (1.0 m tall) and Mudbacks are hard to tell apart from the ground at a distance
  without lock-on. Shots aimed by eye at the body went over them. An outline, or a taller hit volume than the model,
  would help.
- **A Colossal that reads as a champion:** at ×2 scale, a Colossal Slinger is larger than Big Coin, the camp's real
  leader. Cap the Colossal scale under the camp leader's, or keep the affix off camps that have a named leader. Add a
  nameplate tag ("Colossal") to Colossal enemies.
- **Telegraph versus hit rate:** the Grunt feint ratio (34 telegraphs for 15 hits) reads well. The Puffcap's "about 2
  chilling shots per telegraph" doesn't: give each shot its own small cue.

**Balance** (against `2026-12-11-pacha-balance.md`)

- **Hitstun lock from swarms:** against the Canal Lurkers and the Jay flock, the player spent 28–46% of the fight in
  hitstun, with chains up to 41 ticks. Hitstun is a fixed 18 ticks for every hit (`hits.ts:327-335`). Give a short
  hitstun immunity after a stun, or let poise build against light hits.
- **Wisps against melee:** the balance test puts a melee-only Wisp camp at ×12.8 the time of a profile-aware build
  (58 s against 4.6 s). The Wisp blink taking one hit (`hits: 2 → 1` in #26) is what makes the staff useless. That is a
  choice, but even a melee build should have a counter, for example a stagger that stops the blink.
- **Mudbacks** dealt about 27 dps to a L10 bot, much more than other camps at that level. That fits a physical-resist
  enemy, but it is worth a line in the balance ledger.
- **No XP falloff:** XP doesn't drop with the level gap, so farming low camps (Sproutvale grunts at L20) still pays in
  full. Damage scaling is capped at 0.8–1.2 (`hits.ts:141`), so high-level players also don't one-shot low enemies by
  level alone. Decide on both deliberately.

**Variety**

- **A seed for each save:** `SimWorld`'s seed is a constant 1 (`App.ts:768`), so every save gets the same camp affixes
  in the same order after each rest. Seed it per save (stored in the save) for variety.
- **Rest-only respawns** suit camps. Non-camp enemies use `respawnTicks`, which is fine. A fixed timer per camp (for
  example 10 minutes) could make a long road between shrines feel less empty on the way back.

## Not tested, and why

- **Telegraph and hitbox timing frame by frame.**
  - The preview pane was hidden, so rAF ran at about 7 fps and frames were stepped by script. A screenshot at a chosen
    tick is possible, but not a smooth video.
  - Hitbox-against-visual checks were done by numbers (hit events against capsule positions), not by eye.
- **Jetpack flight against enemies, and the dead state in detail.** Enemies react to a mounted player (ENM-05) and to
  death (camps reset). Flight was not set up.
- **Enemies while a menu is open.** Opening a shrine menu by teleport alone left it open after the jump (a debug
  artefact). Menus pause input, but whether enemies keep attacking during dialogue was not measured.
- **Co-op:** not built yet.
- **A GPU frame-rate run** (`SMOKE_STRICT_LONGTASKS=1 npm run test:e2e:busy` and `test:e2e:camps-all`):
  - The machine was shared with three QA sessions and their headless runs, so frame times would mean little.
  - ENM-13's sim numbers are from the page, and noisy.
- **Every enemy type by hand.** The following were covered only by `tests/sim` (which passes) and the balance suite:
  - the Willowrun Scarecrow Husk and Spark Hare;
  - Bellmere's Cobblewalker and Hush Moth;
  - Maple's Wick Eater court;
  - the shooter and duel enemies;
  - the Dreamer's Path enemies;
  - every Pacha type but the Puffcap.

  The time went into the systems (affixes, waves, leash, adds, held summons) rather than into one fight per type.
- **ENM-07, 08, 10, 11 and 12** were found by reading code (some through a read-only helper review). They were checked
  against the source but not reproduced in play.

## Evidence

Screenshots in `docs/qa/2026-12-11-gameplay-qa-enemies/`:

- `enm-big-coin-adds-stack.jpg`: ENM-01.
- `enm-held-unsung-visible-solid.jpg`: ENM-02.
- `enm-soldier-mg-empty-first-camp.jpg`: ENM-03. The HUD reads 0 / 0 with a Swift Grunt still standing.
- `enm-moths-stalled-on-terrace-wall.jpg`: ENM-04.
- `enm-rider-hurtbox-on-ground.jpg`: ENM-05.
