# Gameplay QA bug-fix plan (2026-12-12)

Built from the four read-only QA passes at `main` 8b6769e:

- [Camera](../qa/2026-12-11-gameplay-qa-camera.md): 15 bugs (S2 5, S3 6, S4 4)
- [Enemies](../qa/2026-12-11-gameplay-qa-enemies.md): 13 bugs (S2 3, S3 4, S4 6)
- [Bosses](../qa/2026-12-11-gameplay-qa-bosses.md): 12 bugs (S2 5, S3 3, S4 4)
- [Quests](../qa/2026-12-11-gameplay-qa-quests.md): 12 bugs (S2 1, S3 3, S4 8)

**52 bugs. No S1:** no crash, soft-lock or lost progress was found. Every quest completes in both
classes, and the reload and death probes pass.

The bugs fall into three buckets:

1. **Fix now:** 42 bugs with a clear fix that keeps the game's intended design. Each is fixed with
   a regression test.
2. **Owner decision:** 8 bugs where the fix changes design or balance (7 questions below). They
   wait for the owner, and the improvement plan carries them.
3. **No fix, or moved to the improvement plan:** 2 bugs (CAM-15, CAM-09).

## Rules for the fix pass

- One branch from the latest `main`, `claude/gameplay-qa-fixes`, with one PR.
- Every fix carries a test that fails before it and passes after it: sim tests under `tests/sim`,
  camera tests under `tests/camera`, content tests under `tests/content`. Where a fix can't be
  unit-tested (rendering), the PR says how it was checked by hand.
- Keep `src/sim` and `src/content` pure (`tests/architecture.test.ts`).
- Retune nothing beyond what a fix needs. Balance changes belong to the owner-decision bucket.
- Run the checks in `AGENTS.md` before the PR, plus `CAMERA_GPU=1 npm run test:e2e:camera`, and
  `npm run test:e2e:playthrough` (both classes) because dialogue and quests change.

## Bucket 1: fix now (42)

The work is ordered by severity, then grouped by area, so each group touches few files.

### A. Bosses: sim AI and spawning (`src/sim/systems/boss.ts`, `src/sim/SimWorld.ts`, dungeon content)

| ID | Sev | Fix |
|---|---|---|
| BOSS-01 | S2 | When the repeat rule empties `pickMove`, fall back to the best move that ignores it. If still none is usable, sidestep or back off for a beat. New sim test: for each duel boss and phase, a player held at every gap from 0 to `CLOSE_ENOUGH × size` sees an attack within N s. |
| BOSS-02 | S2 | Stop the approach at the boss's longest usable melee range, not at `CLOSE_ENOUGH × size`. Or step in when nothing is usable. The BOSS-01 test covers the Sproto Beast's 6.05–7.6 m gap. |
| BOSS-03 | S2 | Map each Shooter dungeon kind to a real enemy def (`bigObama` to the Obama duel def, `sahil` to `hex_sahil`, `tinubu`/`miniTinubu` to `mega_tinubu`, scaled down, `broccoli` to `broccoli_head`, and so on), and apply the encounter's `level`. New content test: every dungeon kind is an `ENEMIES` key. |
| BOSS-04 | S2 | An enemy hurt by a player outside its leash heals back to full on the way home, as the `leash` state does, and does not take that player's damage while it does. Test: snipe the Unsung, the Thrice-Burnt and the Hollow Scarecrow from past their leash. |
| BOSS-10 | S4 | Check the phase thresholds every tick. Queue the roar the tick a threshold is crossed, and step one phase at a time. |
| BOSS-12 | S4 | Don't record uniques from dungeon sessions, or give dungeon bosses `dungeon:<id>` uniques. |

### B. Enemies: sim AI, summons and drops (`src/sim/ai/*`, `src/sim/systems/*`, `src/sim/SimWorld.ts`)

| ID | Sev | Fix |
|---|---|---|
| ENM-01 | S2 | Record the caller on each add. Remove a caller's adds when it dies (elites too, not only bosses), when it leashes home and when its camp respawns. Reset `called` on the leash. |
| ENM-02 | S2 | `syncUnseen` drops the collider of any entity with `brain.held`. `PlaceholderMonsterView` hides a held entity, as `EnemyBodies` does. |
| ENM-04 | S3 | Clear `stepIn` when the enemy is cornered or hasn't closed in for about 1 s. Let a leap land on lower ground within a sane drop. Add the plan's stuck timer (§4.8): 5 s engaged with no progress and no attack, then go home and let go of the target. |
| ENM-05 | S3 | While riding, raise the player's hurt volume to the seat. Whether a heavy hit should dismount is an owner decision (D-7). |
| ENM-07 | S3 | One definition of a spell kill: drops use `spellKill` from `mastery.ts`. |
| ENM-08 | S4 | `fallGuard` sends an enemy to `brain.home` and despawns loose projectiles and pickups. Players keep `spawnPoint()`. |
| ENM-09 | S4 | The Field Warden lure skips `affixElite(o)`. |
| ENM-10 | S4 | Waves run their affixes through `rollCampAffixes`, the same per-camp pass as the first spawn. |
| ENM-11 | S4 | Scale move ranges by the affix scale (check the hitboxes too). |
| ENM-12 | S4 | Re-arm a pumpkin carrier only while a quest still needs pumpkins, or give the carry a `dropOnce` key. |
| ENM-13 | S4 | Count attack tokens once per tick per target instead of scanning every entity for each check. Add a sim perf test with 80 engaged enemies. |

### C. Arena, mounts and edge (`edgeWarden.ts`, `mountCall.ts`, `content/packs`)

| ID | Sev | Fix |
|---|---|---|
| BOSS-07 | S3 | Edge Warden hysteresis: once it appears, it stays for its grace period. A sealed boss arena counts as `busy`. |
| BOSS-09 | S4 | Refuse the bull call while the player is in an engaged sealed arena, as fast travel is refused. |

### D. Camera (`src/camera/CameraRig.ts`, `src/sim/physics/PhysicsWorld.ts`, `src/sim/combat/lockon.ts`, `src/app/App.ts`)

| ID | Sev | Fix |
|---|---|---|
| CAM-01 | S2 | Put mount bodies in a collision group of their own. Characters collide with it; the camera's `sphereCast` mask leaves it out. |
| CAM-02 | S2 | As the boom shortens, blend the pivot down toward the chest (about 1.3 m) and drop the clear-rise. Below about 1.5 m, use a shoulder offset. Test: with a 0.5 m boom, the head projects on screen. |
| CAM-03 | S2 | A wall classed `'thin'` must also have ground under the camera's place and end within about a metre sideways. In dungeon mode, world walls are solid. |
| CAM-04 | S2 | Never jump out of a `passing` state: glide in unless the camera is inside a collider. Keep the boom end's ground clearance by lifting it, not shortening it. Cap the pull-back by the arena radius. Add an e2e scenario: lock on to Scrapjaw and circle him. |
| CAM-06 | S3 | On leaving the scope, ease the pitch into range on a spring over about 0.2 s instead of clamping it. |
| CAM-07 | S3 | Keep a player pitch offset under lock-on that input changes, clamped to the lock range. |
| CAM-08 | S3 | Look-up curve: shorten the boom as the pitch rises, and keep about 0.6 m of ground clearance. |
| CAM-11 | S3 | Boss lock-on line of sight tests several points up the body, and doesn't break inside an engaged arena. |
| CAM-12 | S4 | Predictive boom cast (where the boom will be in about 100 ms) so the pull-in starts early. |
| CAM-13 | S4 | Ease the flight chase by `min(sinceLook, sinceFlight)`. |
| CAM-14 | S4 | Landing shake and rumble only for falls from more than about 2 m, not a plain jump. |

### E. Quests, dialogue and quest UI (`src/content/packs/*`, `src/content/dialogue.ts`, `src/ui/*`, `src/app/App.ts`)

| ID | Sev | Fix |
|---|---|---|
| QST-01 | S2 | Move `g_done` and `g_eye` above `unsung_busy` in `wizard.ts`, and add a Gifts choice to the hub. Sim test: take the Unsung first, then do the Gifts end to end. |
| QST-02 | S3 | Put the Echo's step rules at the front of Pip's entry list, guarded only by Pip's own turn-ins. Sim test with Pip's Purse active. |
| QST-03 | S3 | `q_pips_echo` gets `prereq: questDone q_deep_door`. `nextLead` skips givers in regions that aren't open yet. |
| QST-04 | S3 | When an awake player's step targets are all on the dream layer, the tracker says to sleep at a shrine and the marker points at the nearest attuned shrine. Add a quest-tracker test. |
| QST-05 | S4 | Step text: each sign found stays found, and any shrine takes you back in. |
| QST-06 | S4 | Reword the rest steps to "Find the Shrine of …", or count them on the rest event. |
| QST-07 | S4 | Hold the level-up banner and toasts while a full menu is open. |
| QST-08 | S4 | Gate the Elder's, Captain's and Miller's busy lines by step, and add a short line for each later step. |
| QST-09 | S4 | Neutral or class-gated wording for the Moonward reward. |
| QST-10 | S4 | A Soldier branch in `parry_tip`, and a toast the first time block is pressed with a gun out. |
| QST-11 | S4 | Finished rows show the giver and region instead of a second "Complete". |
| QST-12 | S4 | `questStarted` sets `saveWanted`. |

Dialogue changes must also keep the lint in improvement idea Q-6 (entry-rule shadowing) in mind.
If the fix session has time, it adds that lint as a test, since it guards QST-01 and QST-02 for
good.

## Bucket 2: owner decision (8)

These change design or balance, so they waited for the owner. **Decided 2026-12-12: the owner
took the default recommendation for all seven.** The fix pass still doesn't touch them: each goes
in its own PR after the fix PR, in the order the improvement plan gives.

| # | IDs | Question | Decision (the default) |
|---|---|---|---|
| D-1 | ENM-03 + BOSS-05 | Guns: should gunfire never run out (as the README says), and should gun damage go through defense, resistances and the level gap? | Do both together. Starter guns get an infinite reserve, gun damage goes through the normal damage steps, then re-tune the gun base damage against the boss DPS table. Either one alone breaks balance: infinite ammo with fixed damage makes the Soldier much stronger still, and finite ammo with real damage makes the Soldier much weaker. |
| D-2 | BOSS-06 | Give the Unsung and the Pacha Wardens a full boss frame (arena, bar, intro card, music)? | Yes for the Unsung and the four Wardens. Give the hunts and the mini-bosses a lighter "named elite" bar. |
| D-3 | BOSS-08 | How should the Veilfalls Drake wake? | Give it its own wake trigger on approach, so the roost isn't empty. |
| D-4 | CAM-05, CAM-10 | HUD safe zone: move the boss bar to the top and the spell bar to a corner, or lift the character with a projection offset? | Boss bar to the top, plus a small projection offset in dialogue. |
| D-5 | ENM-06 | Camp alert and hearing (plan §4.8): add it now? It makes camps much harder. | Yes, with the 0.6 s alert, after a playtest. |
| D-6 | BOSS-11 | Move Mega Tinubu's arena onto the flat summit? | Yes, with the arena shrunk to the flat. |
| D-7 | ENM-05 (part) | Should a heavy hit dismount the rider? | Yes for staggering hits only. |

D-1 and D-4 each cover two bugs, so the 7 questions cover 8 bugs. D-7 is the open half of ENM-05,
whose hurtbox fix is in bucket 1.

## Bucket 3: no fix, or moved to the improvement plan

- **CAM-15:** the aim ray is one frame behind the camera. It only matters at very close range, so
  leave it unless the gun work in D-1 shows otherwise.
- **CAM-09:** a render-side occlusion fade is a feature. It goes to the improvement plan.

## Then: QA of the fixes

A separate session checks every bucket-1 ID on the fix branch. For each one it:

1. replays the original repro from the QA report;
2. confirms the regression test exists and fails without the fix;
3. looks for regressions in nearby systems.

It also runs the full check list and both playthroughs, and reports each bug as Verified, Partly
fixed or Not fixed, plus any new bugs.
