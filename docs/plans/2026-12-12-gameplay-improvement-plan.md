# Gameplay improvement plan (2026-12-12, final 2026-12-13)

This draft is built from the four gameplay QA passes at `main` 8b6769e:
[camera](../qa/2026-12-11-gameplay-qa-camera.md), [enemies](../qa/2026-12-11-gameplay-qa-enemies.md),
[bosses](../qa/2026-12-11-gameplay-qa-bosses.md) and [quests](../qa/2026-12-11-gameplay-qa-quests.md).
The bug fixes live in [the bug-fix plan](2026-12-12-gameplay-qa-bugfix-plan.md) and were merged in
PR #132 (`main` d242df8). An independent pass then checked them, in
`docs/qa/2026-12-13-gameplay-qa-fix-verification.md`. That report is on branch
`claude/gameplay-qa-fix-verification-078e85` at 38db3dc and is not on `main` yet. This plan covers
what comes after the fixes: what the fixes left, the owner decisions and the "feels better" work.

## What the QA says about the game

- **The core is sound.** Every quest completes in both classes and survives a reload or a death at
  every step. Boss frames, sealed arenas and phase resets work. Aggro, leash, attack tokens,
  statuses and affixes behave as designed. On open ground the camera is smooth at 60, 120 and
  240 Hz.
- **It breaks at the edges of each system:**
  - the camera in tight spaces;
  - enemies that leave the camp life cycle (adds, held summons, ledges);
  - bosses at the edges of their move ranges;
  - dialogue entry rules when two quests share an NPC.
- **The biggest design gap is the two classes.** An aimed gun ignores defense and does about 10×
  the Wizard's boss DPS. At the same time the Soldier's starter gun runs dry on the first camp. The
  Wizard, for its part, loses every early boss at its recommended level in the bot runs.
- **Presentation hasn't caught up with content.** The final boss (the Unsung) and the Pacha
  Wardens have no boss frame. The HUD sits on top of the player. Camps can be pulled one enemy at
  a time.

## What the fix pass left

PR #132 fixed 41 of the 42 bucket-1 bugs. The verification pass gives these results:

- **Verdicts:** 39 Verified, 2 Partly fixed (CAM-02 and CAM-04), 0 Not fixed.
- **Checks:** every `AGENTS.md` check and both playthroughs pass.
- **The 8.6 m camera pop:** the fix session saw it once, and it did not come back in 5 more runs.
  Keep `--json` on when running the camera e2e by hand, so the next pop leaves a dump.
- **New bugs:** 2 at S3 and 4 at S4, listed below.

These items come before the Tier 1 work, or alongside it:

| # | Item | Sev | Where it goes |
|---|---|---|---|
| F-1 | **BOSS-03.** 23 dungeon kinds have no enemy def (8 boss kinds and 15 squad kinds), so 9 of the 10 dungeon bosses fall back to a brute, wisp or grunt. Map L04 → `duel_obama`, L06 → `broccoli_head`, L08 → `glowie` and L10 → `mega_tinubu`, and give the squad kinds real defs. Take levels from the portal ranges, not the catalog's `level`, which is ignored and sits too low. Check each dungeon room against the duel arenas' 30–34 m radius before dropping a duel def in. | S2 | Its own PR, next after D-1. Every dungeon hits it. |
| F-2 | **NEW-1.** A hit from past an enemy's leash silently does nothing, and the leash is measured from the enemy's home, not the enemy. | S3 | Folded into D-1, which is in progress. |
| F-3 | **NEW-2.** A Grunt beside the mounted player swings forever and never reaches the seat, so riding past melee enemies is now safe. Other short melee enemies are not measured. | S3 | With D-7. Melee AI shouldn't pick a move that can't reach the seat: let it rear up, step back, or let a heavy hit reach the rider. |
| F-4 | **CAM-02's rest and NEW-3.** With a boom under 0.5 m, the camera sits inside the player model (against walls and in dungeon corners). | S3 | One fix: fade the player model or switch to a shoulder view below 0.5 m. Do it before the Tier 4 camera work. |
| F-5 | **CAM-04's rest.** About 10–11 m from Scrapjaw, the boom drops to 0.4–1.3 m for about 1 s and the player leaves the frame. The plan's "lift the boom, don't shorten it" is not met there. | S3 | With the arena-aware boss camera in Tier 4. |
| F-6 | **NEW-4.** The toast queue has no cap, so a hint that answers a button press can show seconds late. | S4 | Small UI PR: show such hints at once, or drop them after about 1 s. |
| F-7 | **NEW-5.** A hugged duel boss now attacks, but only with its one close move, over and over. | S4 | Tier 2, "Deeper duel-boss move sets". |
| F-8 | **NEW-6.** The Soldier's e2e playthrough flakes. Mastery XP varies, so rank 6 sometimes opens the Unsung's one-time offer, and the `converse` helper gives up. It fails on `main` too. | S4 | Small test PR: let `converse` talk once more after declining a one-time offer. |
| F-9 | **Five weak regression tests.** They test helpers, not the `App.ts` wiring: QST-07, QST-10, QST-11, QST-12 and CAM-14. | — | Strengthen them when those files are next touched. |

**Budget headroom.** After PR #132, Pepe Warrior's critical-to-playable bytes are 6,128 of 6,144
KiB. Any PR that adds to the critical path (D-2's boss frame, D-4's HUD, new barks) has to find
room first, or the owner has to raise the budget.

## Pillars

1. **Fair, readable combat.** You can always see your character and what is about to hit you.
2. **Two classes that are both viable.** Each one has a different answer to every fight.
3. **Encounters that feel alive.** Camps fight together, and bosses always have something to do.
4. **Never lost.** Quest guidance points only at places you can reach and act on now.

## Tier 1: owner decisions, next after the bug-fix PR

These are bucket 2 of the bug-fix plan. **Decided 2026-12-12: the owner took every
recommendation below.** D-5 still gets an owner playtest before it merges, and D-4 a quick mock
first, as the recommendations say.

| # | Item | IDs | Decision | Size |
|---|---|---|---|---|
| D-1 | **In progress (session d1-guns).** **Gun economy and damage.** Gun damage goes through defense, affinity and the level gap. Starter guns get an infinite reserve, as the README says. Then gun base damage is re-tuned against the per-class boss DPS table. | ENM-03, BOSS-05 | Do both in one PR, with a balance-ledger update and re-run boss DPS checks for both classes. Also covers NEW-1 (F-2). | L |
| D-2 | **Boss frame for the Unsung and the four Pacha Wardens**: arena, bar, intro card, music, phases. Hunts and regional mini-bosses get a lighter "named elite" bar and name card. | BOSS-06, BOSS-04 (sealed arena closes the sniping hole for good) | Yes. The final boss deserves the full frame. | M–L |
| D-3 | **The Veilfalls Drake** wakes on its own trigger (on approach), not on the Orchard bait flag. | BOSS-08 | Yes. | S |
| D-4 | **HUD safe zone.** Boss bar at the top. Spell bar and Surge in a bottom corner. Ride prompts above the rider. A projection offset in dialogue, so both heads sit above the panel. | CAM-05, CAM-10 | Yes, with a quick mock first. | M |
| D-5 | **Camp alert and hearing** (plan §4.8): the 0.6 s alert spreads to campmates, and 12 m hearing on hits and spell casts. | ENM-06 | Yes, after an owner playtest, since it raises camp difficulty. | M |
| D-6 | **Move Mega Tinubu's arena** onto the flat summit and shrink it. | BOSS-11 | Yes. | S |
| D-7 | **Dismount on staggering hits** while riding. | ENM-05, NEW-2 (F-3) | Yes, staggering hits only. Do F-3 in the same PR. | S–M |

## Tier 2: combat feel and balance

| Item | From | Notes |
|---|---|---|
| **Hitstun immunity, or poise against swarms.** Players spent 28–46% of the Lurker and Jay fights in hitstun, in chains of up to 41 ticks. | enemies ideas | Add a short immunity after a stun, or poise that builds against light hits. |
| **A melee answer to Wisps.** A melee-only build takes 12.8× as long against a Wisp camp as a profile-aware build. | enemies ideas, balance test | Add a stagger that interrupts the blink. |
| **Early bosses for the Wizard.** The bot loses Scrapjaw (L7), the Burrowmother (L8) and the Drake (L13–15) at their recommended levels in every seed. | bosses | An owner playtest at L7–8 is the gate. Likely tuning: Scrapjaw's phase-3 string and the Burrowmother's rise tracking. Alternatively, raise the recommended levels. |
| **Teach the Drake's parry loop.** A caster that doesn't parry does about 5 DPS. | bosses ideas | Add a first-volley prompt or a slower first fireball. |
| **A Burrowmother rise tell.** Rises are 1,334 of the 5,502 damage taken. | bosses ideas | Show the decal sooner, or make the rise track the player less. |
| **Deeper duel-boss move sets.** Each phase needs a second close-range move or a push-back, and a gap-closer that starts inside `CLOSE_ENOUGH`. | bosses ideas, NEW-5 (F-7) | This makes the fights feel alive up close, not just unfrozen. |
| **XP falloff with the level gap.** This is a deliberate yes or no; today farming low camps pays in full. | enemies ideas | Owner call. Damage scaling is already capped at 0.8–1.2. |
| **Mudback damage.** About 27 dps at L10, an outlier. | enemies ideas | Record it in the balance ledger, or trim it. |
| **Re-base the balance ledger.** Players reach Pacha 2–3 levels under the ledger and the trials about 4 levels over it. | quests idea 7 | Update `2026-12-11-pacha-balance.md`. |

## Tier 3: encounters and variety

- **A per-save world seed.** The `SimWorld` seed is a constant 1, so every save rolls the same
  affixes in the same order. Store a seed in the save.
- **Boss rematches at shrines.** Make a harder variant with a token reward. The duel bosses'
  `respawnTicks: 900` is dead config today; use it or remove it.
- **Make Colossal read as a champion.** Cap its scale below the camp leader's and give it a
  nameplate tag. Keep it off camps that have a named leader.
- **Ledge-aware melee.** Melee enemies on high ground look for a way down, as ranged enemies
  already look for a line of fire.
- **Low-profile enemies** (Canal Lurker, Mudback): add an outline or a taller hit volume so you can
  aim at them by eye.
- **Puffcap telegraphs.** Give each shot its own cue, not one cue for two shots.
- **Camp respawn timers.** A long timer (about 10 min) on roads between shrines would make the walk
  back less empty.
- **Leader barks.** Big Coin and the Matriarch call the camp alert (pairs with D-5).

## Tier 4: camera and presentation

| Item | From |
|---|---|
| **Occlusion fade.** Dither props, foliage and NPCs between the camera and the player, with an outline for the player when hidden. | CAM-09, camera ideas 9 |
| **Camera options:** FOV slider (55–90), distance slider, separate invert Y for mouse and stick, and a cap on the top pad sensitivity. | camera ideas 1, 7 |
| **Hor+ FOV with a cap**, so ultra-wide and portrait windows look right. | camera idea 2 |
| **Lock-on framing.** Frame both bodies with a small lateral offset. Raise the mouse lock-switch threshold, or require a flick. | camera ideas 3, 4 |
| **Arena-aware boss cameras.** PR #132 already caps the boom by the arena. Next: lift the boom instead of shortening it near tall bosses (F-5), and add a short intro framing. | camera idea 5, CAM-04's rest |
| **Ride camera.** A higher frame and a slightly wider FOV at a gallop. | camera idea 10 |
| **Scope 2 FOV** of 6–8° (not 4°), or a separate scope sensitivity. | camera idea 6 |
| **Recentre on a lock tap** when there is no target. | camera idea 12 |
| **Fast-travel arrival yaw** faces the shrine exit. The beanstalk reveal eases instead of cutting. | camera ideas 8, 11 |
| **The Unsung's model.** It is still a placeholder floater; it is the story's end. | bosses spectacle |

## Tier 5: quests and guidance

- **An entry-rule shadowing lint.** For every quest talk objective, assert that its node is
  reachable whatever else is active. This guards against the whole class of bug behind PLAY-001,
  QST-01 and QST-02. PR #132 tried a simple version and dropped it: it flagged 104 rules, all false
  positives, because it can't model item conditions or which quests can be active together. A sound
  lint first needs a model of the quest timeline. Size: M.
- **A dream badge** (a moon icon) on dream-layer steps in the tracker, log and map. Pairs with the
  QST-04 fix.
- **Find a quest** ranks leads by distance within open regions and shows each lead's region.
- **The quest log:** a giver and region line on each quest, a "Done" section, and a Stop tracking
  option.
- **A key-items shelf**, or clear spent quest items. The Wizard ends with 97 item kinds in the bag.
- **Count rest steps on the actual rest.** PR #132 reworded them ("Find the …"), since touching
  the shrine is what counts. Counting the rest itself would teach the shrine menu. Optional.

## Order of work

1. ~~Merge the bug-fix PR, after its QA pass.~~ Done: PR #132, verified, merged 2026-12-13.
2. D-1 (guns) with NEW-1, on its own, because it changes every DPS number. In progress. Re-run the
   boss and camp balance suites per class.
3. F-1 (BOSS-03, the dungeon bosses), then D-2, D-3 and D-6 together: boss presentation and arenas.
   All of these touch boss defs and spawns, so do them in sequence. Mind the byte budget.
4. F-4 (the camera inside the player), then D-4, then the Tier 4 camera items with F-5. These share
   the camera rig and HUD files, so do them in sequence, not in parallel.
5. D-5, and D-7 with F-3. Then the Tier 2 tuning, after an owner playtest at L7–8 and L20.
6. F-6, F-8, and Tiers 3 and 5 as independent small PRs. These can run in parallel sessions.

## Open questions for the owner

- XP falloff: yes or no?
- Should elite bosses keep the open-world leash, or always seal an arena? PR #132 stopped sniping
  from past the leash, so this is no longer urgent. D-2's sealed arenas would make the leash rule
  moot for the Unsung and the Wardens.
- The byte budget: raise it, or make room before D-2 and D-4?
