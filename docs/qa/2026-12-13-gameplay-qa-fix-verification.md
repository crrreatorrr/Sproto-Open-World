# Gameplay QA fix verification (2026-12-13)

An independent check of the bucket-1 fixes in
[PR #132](https://github.com/crrreatorrr/Sproto-Open-World/pull/132) (`claude/gameplay-qa-fixes`,
head `b6b5bb9`), against `main` `8b6769e`, the commit the four QA reports were written at. The plan
is [2026-12-12-gameplay-qa-bugfix-plan.md](../plans/2026-12-12-gameplay-qa-bugfix-plan.md). No game
code was changed for this pass.

## Summary

**41 bucket-1 IDs: 39 Verified, 2 Partly fixed, 0 Not fixed.**

- Partly fixed: **CAM-02** (a boom under 0.5 m still puts the camera inside the player) and
  **CAM-04** (the boss camera no longer pops or loses the lock, but the player is still off screen
  in part of the Scrapjaw circle).
- New bugs: 0 S2, 2 S3, 4 S4 (below). Both S3s are side effects of fixes in this PR (BOSS-04 and
  ENM-05).
- Every fix commit's regression test fails with its fix taken out (a real assertion, not a missing
  import), apart from the five weaker tests listed under [Regression tests](#regression-tests).
- All the AGENTS.md checks pass on the branch, `test:e2e` included (21 files, 776 checks).
- The 8.6 m Scrapjaw camera pop did not come back in 5 runs of `CAMERA_GPU=1 npm run test:e2e:camera`
  (Scrapjaw's worst pop 0.9 cm in every run). `main` never shows it in that scenario either.
- The e2e playthroughs pass as the Wizard, and as the Soldier in 1 of 2 branch runs. The failed run
  is a flake in the test that `main` shares (NEW-6), not a game regression.
- BOSS-03's move to bucket 2 is right; its proposal needs two corrections (below).

**Merge blockers: none.** The two Partly fixed IDs are much better than on `main`, and nothing
got worse: what is left of them is follow-up work, not a reason to hold the PR. The S3s are worth
a ticket each before players meet them (see [Merge blockers](#merge-blockers)).

## How it was checked

- **Replays.** Each repro from the four QA reports that can be played was run on the branch and on
  `main` side by side: two dev servers with `SOW_LOCAL_SAVE=0` (the branch on 5207, `main` on 5212), driven by the
  camera QA harness (Playwright, headless Chromium on the GPU, a simulated pad, `window.__qa`) and
  by sim scripts run with `vite-node` against either checkout. The harness scenarios from the QA
  passes were reused, plus new ones for this pass (`v_bosses`, `v_edge`, `v_enemies`, `v_quests`,
  `v_fix2`, `v_cam06`, `v_qst10`).
- **Regression tests.** For each fix commit C, the test files C added or changed were run twice
  with its fix taken out: (B) at C with `src/` put back to `C^`, and (A) at the branch head with
  C's `src/` diff reverse-applied, where it applies cleanly. A pass here means the tests fail with
  the fix out and pass with it in.
- **Nearby systems.** A sweep of every enemy def (80 × 3 runs, standing still and circle-strafing,
  30 s each) for enemies that give up a fight inside their leash, on both checkouts. Plus the full
  test suite, the e2e suite and the camera e2e.

## Per-ID results

"Main" and "branch" are the same replay on `main` 8b6769e and on `b6b5bb9`.

### Bosses and arena

| ID | Verdict | Evidence | Notes |
|---|---|---|---|
| BOSS-01 | Verified | Glowie, Broccoli Head, Blue Monster, Hex Sahil and Mega Tinubu in their own arenas, the player held 1 m from each for 30 s. Main: 1–2 attacks, then 17–22 s with none. Branch: 10–16 attacks, the longest gap 1.6–1.9 s. `boss-hugged.test.ts` fails for all 7 duel bosses without the fix. | Hugged, each boss repeats its one close move. That is the fallback working as planned; the move variety is a design matter. |
| BOSS-02 | Verified | The Sproto Beast with the player standing still 8 m away. Main: 0 attacks in 30 s. Branch: 12 (slam, missiles), the longest gap 3.1 s. Same test. | |
| BOSS-04 | Verified | Sniping from past the leash (`snipe.ts`). Main: the Hollow Scarecrow dies in 3 s, Old Hoarfrost in 11 s, the Thrice-Burnt in 11 s, the Unsung in 15 s, with 0 damage taken. Branch: all four at 100 % after 60 s. Scrapjaw (a boss) is as before. `enemy-leash.test.ts` fails 6 ways without the fix. | The shots now do nothing and say nothing: see NEW-1. |
| BOSS-07 | Verified | Sprint and roll into Glowie's north wall (`v_edge`). Main: the Warden appears at 4.8 s, leaves at 5.3 s, appears at 9.6 s, leaves at 10.0 s, appears at 15.9 s. Branch: no Warden in the sealed arena. `edge-warden.test.ts` fails without the fix. | |
| BOSS-09 | Verified | Call the bull in an engaged sealed arena. Main: `mountCall` appeared, then arrived (the bull 3.7 m away). Branch: `failed`. `bull-call.test.ts` fails without the fix. | |
| BOSS-10 | Verified | Scrapjaw hit by a burst mid-attack (`boss10_12.ts`). To 55 %: main changes phase only at tick 114, when the attack ends; branch at tick 1, with its roar at 114. To 20 %: main goes from phase 1 straight to 3 at tick 114; branch steps to phase 2 at tick 1 (roar 114), then to phase 3 (roar 205). `boss-phase.test.ts` fails 6 ways without the fix. | |
| BOSS-12 | Verified | `dungeon-uniques.test.ts` is the repro (kill L08's Glowie, check the world's killed uniques). It fails without the fix and passes with it. | Not replayed in a browser. |

### Enemies

| ID | Verdict | Evidence | Notes |
|---|---|---|---|
| ENM-01 | Verified | Big Coin calls its adds, then the player runs past its leash (`v_enemies`). Main: the adds stay and `called` stays true. Branch: the adds are gone after the leash, the coin is whole, `called` is reset, and the next call gives 2 adds, not 4. `enemy-adds.test.ts` fails 5 ways without the fix. | The rest case (adds cleared by a shrine rest) is covered by the test only; my replay's rest did not fire. |
| ENM-02 | Verified | A held Unsung wave, the player walked through its spot (`v_fix2`, both classes). Main: drawn, and the player stops at x 5500.7 against it. Branch: not drawn, and the player walks on to x 5514. `held-summons.test.ts` and `placeholder-monster.test.ts` fail without the fix. | [main](2026-12-13-gameplay-qa-fix-verification/enm02-main-held-unsung.jpg), [branch](2026-12-13-gameplay-qa-fix-verification/enm02-branch-held-unsung.jpg) |
| ENM-04 | Verified | Maple's moths with the player on the ledge above them. Main: 0 attacks in 30 s, engaged and idle the whole time. Branch: flutter and dive attacks, and some give up and go home. `enemy-ledge.test.ts` fails 4 ways without the fix. | The give-up sweep (80 defs) finds no new give-ups inside the leash: both checkouts have the same 15, all `spark_of_the_herd`, which predate this PR. |
| ENM-05 | Verified | A Grunt next to a mounted player. Main: 7 of 7 swings land, on the ground under the bull. Branch: 0 of 7. `rider-hurtbox.test.ts` fails without the fix. | The bucket-1 half (the hurtbox) is fixed. The Grunt now swings forever at a rider it can't reach: see NEW-2. D-7 (dismount) is still open. |
| ENM-07 | Verified | `spell-kill.test.ts` (Bolt kill, staff after Bolt, gun shock chain, someone else's spell) fails 3 ways without the fix. Drops now call `spellKill` from `mastery.ts`. | Test and code only. |
| ENM-08 | Verified | `fall-guard.test.ts`: an enemy goes back to its own home, a player to the spawn, a loose projectile or pickup is removed. Fails 2 ways without the fix. | Test and code only. |
| ENM-09 | Verified | `totem-lure.test.ts`: the Field Warden lures a plain Grunt, not a Colossal one. Fails without the fix. | Test and code only. |
| ENM-10 | Verified | `wave-affixes.test.ts`: one Colossal per camp, later waves included. Fails without the fix: 5 failures at its own commit, 1 at the branch head. | Test and code only. |
| ENM-11 | Verified | `colossal-reach.test.ts`: a Colossal Grunt swipes from its doubled reach and lands it. Fails without the fix. | Test and code only. |
| ENM-12 | Verified | `pumpkin-rearm.test.ts`: carriers re-arm while Pumpkin Thieves wants pumpkins, and not once the five are held or the quest is done. Fails without the fix. | Test and code only. |
| ENM-13 | Verified | Wall-clock ms per sim tick, 400 idle brains plus 0/20/40/80 engaged (`crowd.ts`). Main: 4.9 / 1271 / 1421 / 1228 ms. Branch: 1.0 / 1.3 / 1.4 / 2.0 ms. `engaged-crowd-cost.test.ts` counts 3066 reads against a limit of 170 without the fix. | |

### Camera

| ID | Verdict | Evidence | Notes |
|---|---|---|---|
| CAM-01 | Verified | Stand by the parked bull and turn the camera onto it (`s07b`). Main: the boom cast hits the bull and the camera sits 0.16 m from the player, inside the bull. Branch: 4.6 m, player and bull in view. `bull-body.test.ts` fails without the fix. | [main](2026-12-13-gameplay-qa-fix-verification/cam01-main-bull.jpg), [branch](2026-12-13-gameplay-qa-fix-verification/cam01-branch-bull.jpg) |
| CAM-02 | **Partly fixed** | Back the player against the shed and fan the camera through the close poses (`s14`). Head off screen, main vs branch: boom 1–2.2 m 2/15 → 0/21; 0.5–1 m 18/19 → 2/13; **under 0.5 m 9/9 → 10/10**. `closeUp.test.ts` fails 3 ways without the fix. | Under 0.5 m the camera is inside the player model: the head and robe fill a third of the screen ([branch](2026-12-13-gameplay-qa-fix-verification/cam02-branch-boom-under-0.5m.jpg)). The plan's target (a 0.5 m boom keeps the head on screen) is met at 0.5 m but not below it, where walls push the boom often. |
| CAM-03 | Verified | Walk L01's corridors and corners (`s17`, `s15`). Main: blank or blocked up to 619 ms at a time. Branch: 0 blocked frames in three runs. `thinWall.test.ts` and `bossArena.test.ts` fail without the fix. | In L01's corner the branch's boom settles at 0 m (main 0.29 m): the screen is the player's face ([main](2026-12-13-gameplay-qa-fix-verification/cam03-main-dungeon-corner.jpg), [branch](2026-12-13-gameplay-qa-fix-verification/cam03-branch-dungeon-corner.jpg)). The fix pass saw this too. The blank-wall bug is gone; the corner framing is NEW-3. |
| CAM-04 | **Partly fixed** | Lock on to Scrapjaw and circle him (`s11`, 48 samples). Main vs branch: worst pop 9.83 m → 0.047 m; lock lost 26/48 → 0/48; boss head off screen 12/48 → 0; shortest boom 0.03 m → 0.71 m; **player off screen 15/48 → 9/48**. `bossArena.test.ts` fails without the fix. Two more branch runs that log every sample (250 ms apart) lose the player in 7 and 6 of 48, in the same three places: (1) about 10–11 m from Scrapjaw the boom drops from its 7.4–9.9 m reach to 0.4–1.3 m for about 1 s, and the player's chest projects above the top of the screen (the camera is under the player, looking up at the boss); (2) a 0.5 s dip to a 3–5 m boom with the player below the bottom; (3) at 17–18 m, with the boom capped by the arena, the player below the bottom. | [main](2026-12-13-gameplay-qa-fix-verification/cam04-main-scrapjaw-close.jpg), [branch](2026-12-13-gameplay-qa-fix-verification/cam04-branch-scrapjaw-close.jpg). The pop and lock halves are fixed. The plan's "keep the boom end's clearance by lifting it, not shortening it" is not met in case (1). |
| CAM-06 | Verified | Scope with the sniper, look down (or up) for 2.5 s, leave the scope; pitch logged every frame (`v_cam06`). Main: the pitch snaps −1.116 → −0.75 in one frame (0.366 rad; 0.22 rad looking up). Branch: it eases over about 0.3 s, at most 0.049 rad a frame. `pitch.test.ts` fails without the fix. | |
| CAM-07 | Verified | Lock on, push the right stick up, let go (`s04`). Main: the pitch is pulled back to −0.608. Branch: it moves −0.383 → 0.36 and stays at 0.342. Same test. | |
| CAM-08 | Verified | Orbit, pitch +0.65 (`s03`). Main: the camera sits 0.27 m above the ground. Branch: 0.9 m up, boom 2.76 m. `lookUp.test.ts` fails 3 ways without the fix; reverting the lock-on follow-up 83634ed fails `enemy-size-camera` for `bramble_colossus`. | |
| CAM-11 | Verified | Same Scrapjaw circle: the lock is lost 26/48 samples on main, 0/48 on the branch. `lockon-boss.test.ts` fails 2 ways without the fix. | |
| CAM-12 | Verified | Walk L01's corridor, turning onto its walls (`s15`). Worst pop: main 0.555 m, branch 0.058 m. `wallSweep.test.ts` fails without the fix (0.159 m against a 0.05 m limit). | 4 frames at 5.2–5.8 cm, just over the camera e2e's 5 cm line, in the harness's 60 Hz run. |
| CAM-13 | Verified | Take off on the bull and fly (`s09`). The turn pop at take-off: main 0.87°, branch 0.01°. `flightChase.test.ts` fails without the fix. | |
| CAM-14 | Verified | `landing.test.ts`: a plain jump, on flat ground and off a kerb, gives no jolt; a fall over about 2 m does, harder the further. Fails without the fix. | It tests the `landingJolt` helper, not the App wiring; read in `App.ts`, the shake and rumble go through it. Not replayed in a browser. |

### Quests, dialogue and quest UI

| ID | Verdict | Evidence | Notes |
|---|---|---|---|
| QST-01 | Verified | Dialogue replay (`dialogue.ts`) with The Unsung under way. Main: the Gifts turn-in gets `unsung_busy`, and the hub has no Gifts choice. Branch: `g_done`, and the hub has it. `quest-qa-flow.test.ts` fails without the fix. | |
| QST-02 | Verified | Pip with his Purse active. Main: `feathers_offer`, then `purse_busy`. Branch: `pe_pip`. `quest-qa-dialogue.test.ts` fails without the fix. | |
| QST-03 | Verified | Main: `q_pips_echo` has no prereq, and Find a quest lists 19, including Pip's Echo at 5276 m and Ley Lines at 5303 m, in Pacha. Branch: prereq `questDone q_deep_door`, and it lists 17, none in Pacha, the farthest 1936 m. `quest-tracker.test.ts` fails without the fix. | 6485218 only changes a test fixture to finish The Deep Door first. |
| QST-04 | Verified | Awake on a dream step, branch: the tracker reads "In the dream, read the village signpost twice. Sleep at a shrine to go back into the dream.", and the compass marker is on. `quest-tracker.test.ts` fails 5 ways without the fix. | |
| QST-05 | Verified | Step text, main: the old sign text. Branch: "Each stays found; any shrine takes you back in." The content test for the text fails with 7be3a19 and the dream part of a8bc00f reverted. | |
| QST-06 | Verified | Main: "Rest at …". Branch: "Find the Shrine of First Light." `quest-qa-content.test.ts` fails without the fix. | |
| QST-07 | Verified | Finish a quest at a shrine so the level-up lands with the shrine menu open (`v_fix2`, both classes). Main: the banner and the toast show over the menu. Branch: neither shows while it is open; both show once it closes. | [main](2026-12-13-gameplay-qa-fix-verification/qst07-main-shrine-menu-open.jpg), [branch](2026-12-13-gameplay-qa-fix-verification/qst07-branch-shrine-menu-open.jpg). `notices.test.ts` fails only because the module is missing without the fix; the replay is the evidence. |
| QST-08 | Verified | The Elder, the Captain and the Miller asked on a later step. Main: `busy`, `scrapjaw_busy`, `busy`. Branch: `chest_busy`, `scrapjaw_tell`, `lever_busy`. `quest-qa-content.test.ts` fails 3 ways without the fix. | |
| QST-09 | Verified | Soldier at the Moonward turn-in. Main: `relics_done` (the staff line). Branch: `relics_done_gun`, which names the Raygun. Content test fails without the fix. | |
| QST-10 | Verified | Main: both classes hear `parry_tip`. Branch: a Soldier hears `parry_tip_gun`. In game (`v_qst10`, Soldier, gun out, toasts left to clear), pressing block shows "A gun can't block. Take up a staff to block and parry." 146 ms later, and a second press shows nothing. Main, same replay: nothing is shown. | [branch](2026-12-13-gameplay-qa-fix-verification/qst10-branch-gun-block.jpg). The hint waits its turn in the toast queue: see NEW-4. |
| QST-11 | Verified | Quest log, finished quests. Main: "Wake Up, Sproto · Complete · Complete". Branch: "Wake Up, Sproto · Complete · Given by Elder Pepe in Sproutvale". | [branch](2026-12-13-gameplay-qa-fix-verification/qst11-branch-quest-log.jpg). `rpgText.test.ts` tests the `questOrigin` helper. |
| QST-12 | Verified | `questStarted` sets `saveWanted` (`src/app/App.ts:2138`). `questSaves.test.ts` fails without the fix. | The test reads `App.ts`'s source text for the line; no browser replay. |

## Regression tests

Every fix commit's own tests fail with the fix out. Bosses: BOSS-01/02 (7 bosses), BOSS-10 (6),
BOSS-12, BOSS-07 (2), BOSS-09 (mode B only: the fix doesn't reverse-apply cleanly at the
head). Enemies: BOSS-04 (6), ENM-01 (5), ENM-02 (3), ENM-04 (4), ENM-05 (2), ENM-07 (3),
ENM-08 (2), ENM-09, ENM-10, ENM-11, ENM-12, ENM-13. Camera: CAM-01, CAM-02 (3), CAM-03 (3), CAM-04
(2, and each of the d7b762b, 8d85c53 and b6b5bb9 follow-ups), CAM-06/07 (4), CAM-08 (3), CAM-11
(2), CAM-12, CAM-13. Quests: QST-01 to QST-12.

Five are weaker than the rest. They would not catch the bug coming back by another route:

- **QST-07** `notices.test.ts`: without the fix it fails only because the module isn't there. It
  tests the queue, not that `App.ts` holds it while a menu is open.
- **QST-12** `questSaves.test.ts`: greps `App.ts`'s source for the `saveWanted` line.
- **QST-10/11** (`gunBlockHint`, `questOrigin`) and **CAM-14** (`landingJolt`): they test the new
  helpers; without the fix they fail as "not a function". The App wiring is untested.

The replays above cover QST-07, QST-10 and QST-11 in the game. QST-12 and CAM-14 rest on the test
and on reading the code.

## New bugs

| # | Sev | Area | Bug | Repro | Suggested fix |
|---|---|---|---|---|---|
| NEW-1 | S3 | Combat (from BOSS-04) | A player past an enemy's leash does no damage and is not told why. `beyondLeash` makes every hit `'dodged'` (`src/sim/combat/hits.ts:207`), and a projectile flies on through (`src/sim/combat/projectiles.ts:104`), with no "out of reach" feedback. Rootdeep and Frostspine enemies have a 24 m leash, so a Toy MG (30 m range) fired from 25 m does nothing. The rule also measures from the enemy's *home*, not the enemy: an enemy chased to its leash edge can't be hurt by a player a step outside it. | Stand 25 m from a Rootdeep camp's home and shoot one with the Toy MG. | Show a "Too far" hit marker or a short toast the first time. Fold into D-1 (gun damage), which retunes the same path. |
| NEW-2 | S3 | Combat (from ENM-05) | An enemy whose swing doesn't reach the seat can't hurt a mounted player, and keeps swinging. On the branch a Grunt beside the parked bull missed 7 of 7 (main: 7 of 7 landed, on the ground under the bull). Only the Grunt was tested; any melee enemy as short may be the same. | Mount the bull next to a Grunt and wait. | D-7 (dismount on a staggering hit) only covers hits that land. The AI should not pick a melee move whose reach can't get to the seat: rear up, step back, or let a heavy hit reach the rider. |
| NEW-3 | S4 | Camera (after CAM-03) | In a dungeon corner the boom now settles at 0 m and the screen is the player's face. Main kept 0.29 m, half of it blank wall, so this is a different bad frame rather than a new one. It is the same "camera inside the player" case as CAM-02's rest. | L01, back the player into a corner and let the camera settle (`s17` run b). | Below about 0.5 m, fade the player model or switch to a shoulder view (the plan's CAM-02 "shoulder offset"). One fix for this and CAM-02. |
| NEW-4 | S4 | UI (QST-07, QST-10) | The toast queue has no cap and plays each toast for `TOAST_SEC` (5 s) in turn (`src/ui/notices.ts:30`). The QST-10 hint goes in with `hud.toast(hint)` (`src/app/App.ts:1128`), without `now`, so behind a few queued toasts (a level-up, a skill-point hint, a totem) it shows many seconds after the press. It is said once a session, so a late one is easy to miss. Found by reading the code; in my replay, with the queue empty, it showed 146 ms after the press. | Finish a quest that levels the Soldier up, then at once press block with a gun out on the Watchtower's parry step. | Give a hint that answers a button press `now`, or drop it if it can't show within about 1 s. |
| NEW-5 | S4 | Bosses (BOSS-01) | A hugged duel boss now always attacks, but only with its one close move, over and over. | Hug Glowie for 30 s. | Design call: give each duel boss a second close move or a push-back. |
| NEW-6 | S4 | Test (e2e playthrough) | The Soldier's e2e playthrough can fail on `main` as well as on the branch: 1 of my 2 branch runs failed. Mastery XP varies from run to run (after `base`: 2,540, 2,580 and 2,650 MXP in three runs). Rank 6 starts at 68,000 (`src/content/mastery.ts:24`), and the Soldier ends Trial of storms within 110 MXP of it (67,892, 67,932, 68,002). At rank 6 The Unsung is offered early, so the Wizard's next talk opens on his one-time `unsung_offer`. The helper `converse` (`tests/e2e/playthroughHands.ts:504`) takes "Not yet." and ends the talk, then fails with "never got to hunt_ink_tyrant". In the game a second talk reaches the hunt. `main`'s code fails the same way from the branch's kept save, so the PR did not cause it. | `npm run test:e2e:playthrough -- --class soldier` a few times. | Let `converse` talk again (once) when the first talk was a one-time offer it declined. |

## BOSS-03 review (moved to bucket 2)

The fix pass moved BOSS-03 (Shooter dungeon kinds that aren't enemy defs) out of bucket 1. I agree:
mapping the kinds means picking a def, a level and a scale for each, which is content and balance,
not a bug fix.

I checked its notes against the code:

- **Levels.** The portals' level ranges are L01 3–5, L02 6–8, L03 8–10, L04 11–13, L05 14–16, L06
  17–18, L07 19–20, L08 21–24, L09 25–27, L10 28–30. The real defs are `duel_obama` L14,
  `broccoli_head` L18, `glowie` L22, `hex_sahil` L26 (8,600 HP) and `mega_tinubu` L28. So L04 →
  `duel_obama`, L06 → `broccoli_head`, L08 → `glowie` and L10 → `mega_tinubu` each sit within
  about a level of their portal. That matches the proposal.
- **Count.** 23 dungeon kinds have no def: 8 boss kinds and 15 squad kinds. The proposal says
  "about 14" squad kinds; it is 15.
- **The catalog's `level`.** Each group's `level` (the boss groups at 4, 5, 7, 9, 11, 13, 15, 17,
  19, 21) is ignored today, and it sits below the portal ranges. Whoever does BOSS-03 should use
  the portal's range, not the catalog's `level`, or fix the catalog first.
- **Arena size.** The real duel bosses come with sealed arenas of 30–34 m radius. The dungeon rooms
  need checking against that before a duel def is dropped into one.

It is S2 and players meet it in every dungeon, so it should be the next PR after #132. It does not
block #132: #132 doesn't touch the dungeon spawns.

## The 8.6 m camera pop

The fix pass saw one 8.6 m pop in the Scrapjaw scenario in 5 runs of the camera e2e, with no dump
to explain it. I ran the camera e2e on this machine's GPU (`CAMERA_GPU=1`, `--json` to keep the
worst frames), one run after another, with nothing else on the GPU:

| Run | Code | Result | Scrapjaw circle | Worst pop elsewhere |
|---|---|---|---|---|
| 5 × `npm run test:e2e:camera` | branch `b6b5bb9` | 5 of 5 pass, 45 checks each | 606 frames (65 shaken by a blow, 8 thrown), worst pop **0.9 cm** in all 5 | 3.7–4.0 cm, "gun: fire while running side to side" |
| 3 × the branch's scenario, `--only Scrapjaw` | `main` `8b6769e` | 3 of 3 fail | 607 frames, worst pop **7.0–7.1 cm** (over the 5 cm line) | — |
| 1 × `main`'s own camera e2e | `main` | pass, 42 checks | (no Scrapjaw scenario on `main`) | — |

- **Not reproduced.** 0 of 5 branch runs. The Scrapjaw numbers were the same to the frame in all
  five, so the scenario is close to deterministic, and an 8.6 m pop must need something outside
  it: a long or doubled frame, or a different stream-in order. The fix pass's guess (a frame-time
  artefact, or a solid block from clear air) fits that.
- **On `main`.** In this e2e scenario `main` pops 7 cm, every time: that is the glide-start pop the
  follow-up commits d7b762b and 8d85c53 fixed, and it is gone on the branch. `main` does have
  metre-scale pops in a Scrapjaw fight: in my harness's `s11` circle (a tighter path, closer to the
  spires) `main`'s worst was 9.83 m, against 0.047 m on the branch. So 8.6 m is the size of the
  pull the branch removed, and a rare path to it may be left.
- **Risk.** With 1 in 10 runs across both sessions, it is rare. The camera e2e is not in CI, so it
  won't flake a merge. Keep `--json` on when running it by hand: the next time it happens, the
  dump says which frame and which state.

## Checks

On the branch, `b6b5bb9`, after `npm ci`:

| Check | Result |
|---|---|
| `npm run lint` | pass |
| `npm run typecheck` | pass |
| `npm test` | pass: 246 files, 3,050 tests (118 s) |
| `npm run build` | pass |
| `npm run check:assets` | pass |
| `npm run budgets` | pass (critical to playable, pepe: 5995 of 6144 KiB) |
| `npm run gen:moves -- --check` | pass |
| `npm run bake:world -- rootdeep --check` | pass |
| `npm run test:e2e` | pass: all 21 files, 776 checks, none failed (headless, SwiftShader). One long task during gameplay, 166 ms, reported and not asserted on the software GPU. |
| `CAMERA_GPU=1 npm run test:e2e:camera` | pass, 5 of 5 runs, 45 checks each (see [The 8.6 m camera pop](#the-86-m-camera-pop)) |
| `npm run test:e2e:playthrough` | Wizard: pass (7.6 min, 113 checks). Soldier: 1 pass and 1 fail on the branch, pass on `main`. The fail is a flake that `main` has too: NEW-6 below. |

## Merge blockers

None. Every check passes (the one Soldier playthrough failure is NEW-6, which `main` shares), no
fix is Not fixed, and no replay found a regression that is worse
than the bug it replaced. What I'd want tracked, in order:

1. **CAM-04's rest** (Partly fixed): the boom still collapses to 0.4–1.3 m for about 1 s at 10–11
   m from Scrapjaw, and the player leaves the frame. Main was far worse (9.8 m pops, the lock lost
   half the time).
2. **CAM-02's rest, with NEW-3** (Partly fixed): one fix for "the boom is under 0.5 m", a fade or
   a shoulder view.
3. **NEW-1 and NEW-2** (S3): out-of-leash hits need feedback, and a Grunt can no longer reach a
   mounted player. NEW-1 fits with D-1 (the gun work), NEW-2 with D-7 (dismount).
4. **BOSS-03** as the next PR after this one.
5. **NEW-6**: a small fix to the e2e helper, so the Soldier playthrough stops flaking for
   whoever runs it next.

If the owner would rather not ship a known S3, NEW-2 is the one to weigh: a Grunt can no longer
touch a mounted player. I tested only the Grunt; how many other melee enemies fall short of the seat
is not measured.

## Not covered

- BOSS-12, ENM-07 to ENM-12, CAM-14 and QST-12 were checked by their tests and by reading the code,
  not replayed in a browser.
- ENM-01's shrine-rest case is covered by its test only.
- The Soldier playthrough's pass rate is from 2 runs on the branch and 1 on `main`, plus 1 run of
  `main`'s code from the branch's save.
