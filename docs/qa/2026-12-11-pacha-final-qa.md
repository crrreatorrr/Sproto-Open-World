# Pacha expansion: the final QA pass (plan §8 Q3)

This is the last of the three QA passes in the implementation plan (Q1 balance, Q2 performance). It covers:

- every check in `AGENTS.md`, run on `main` and on this branch with `main` merged in;
- spec §7's "Done when", line by line;
- a play-through in a real browser, by gamepad only, of what the scripts don't see;
- the bugs found, the five fixed here (one sent by the playthrough-test session), and what is left for the owner.

**Inputs:** `docs/plans/2026-12-08-pacha-expansion-plan.md` (§6, §7, §8),
`docs/plans/2026-12-08-pacha-implementation-plan.md` (Review Focus, §8), and the Q1 and Q2 reports
(`docs/qa/2026-12-11-pacha-balance.md`, `docs/qa/2026-12-11-pacha-perf.md`).

**Branch:** `claude/pacha-final-qa`, on `main` at 3d6732b (#129, Q2, merged).

## The checks

`main` is 8669f02, before #129. The branch is `main` at 3d6732b plus the fixes below.

| Check | `main` (8669f02) | Branch |
|---|---|---|
| `npm ci` | pass | pass |
| `npm run lint` | pass | pass |
| `npm run typecheck` | pass | pass |
| `npm test` | pass: 214 files, 2925 tests | pass: 216 files, 2931 tests |
| `npm run build` | pass, no QA hooks in the bundle | pass |
| `npm run check:assets` | pass | pass |
| `npm run budgets` | pass (see the headroom note) | pass |
| `npm run gen:moves -- --check` | pass | pass |
| `npm run bake:world -- rootdeep --check` | pass | pass |
| `npm run bake:world -- pacha --check` | pass | pass |
| `npm run test:e2e` (21 scripts) | the first 12 scripts pass (smoke to lazy-import); stopped there once #129 merged, to run the rest on the branch | **all 21 pass** |
| `npm run test:world` (off in CI) | **1 failure**, fixed here (605f606) | pass: 17 files, 136 tests |
| `tests/e2e/world.mjs` (off in CI) | not reached (see above) | **11 failures**, all stale expectations; the laps and the heap check pass (below) |
| `npm run assets:placeholders` | – | 405 placeholders, 0 real; no file changed |

- **The `test:world` failure** was a stale test, not a game bug. Since WS-L3 the Rootdeep has its own
  glow snails, so "no animals in the cave" was no longer true. The test now allows the Rootdeep's own
  animals and still requires the surface's birds and insects to be hidden there.
- **Budget headroom is thin.** The Pepe warrior's critical path is 6124 of 6144 KiB, and the deferred
  wildlife chunk is at its 8 KiB limit (Q2 has the same numbers).
- **`world.mjs` (the Sproutvale laps and the heap check)** has been off since before the expansion,
  and 10 of its 11 failures are content it doesn't know about yet:
  - Elder Pepe's intro has a third choice, Act One's "I feel as if I have done this before." (1 failure).
  - The merchant sells the Jetpack and its parts (1).
  - The phone has one more locked line, for Pacha's region: 8, where the script expects 7 (1).
  - The starting kit puts Arcane Bolt in slot 3, so the script's "empty slot 2, swap in Blast" steps
    all miss (7).

  The eleventh is Sprout Hollow at 203 draws against its 200 (145 main + 58 shadow), near Q2's camp
  numbers. The parts that matter pass:
  - 3 laps of 39 teleports, with no cell fetch failing or retried;
  - the JS heap at 107.1, 103.3 and 103.5 MB across the laps, within its +15 %.

  Two "The ground around the player timed out loading" errors came at its start, on the software GPU.
  Updating the script belongs to the world pass that turns it back on (follow-up 11).
- The e2e runs were headless Chromium on a software GPU, one script at a time, so long tasks are reported, not
  asserted (`AGENTS.md`).

## Spec §7, "Done when"

| Line | Verdict | Evidence |
|---|---|---|
| Each story can be played start to finish with a gamepad only, in its own e2e run. | **PARTIAL** | Act One (`dreamersPath.mjs`), Bellmere, the Willowrun, the Maple Terraces and the Frostspine each have a pad-only run of the whole questline, with zero keyboard presses. Pacha's run (`pacha.mjs`) covers Waking in Pacha, the lessons, the Spellbook, the Trial of Embers and a Mastery Trial. `secrets.mjs` covers two of the hidden-place quests. The other three trials, the Heartwood, the Unsung and The Last Verse are played only in the sim (`tests/sim/pacha-act-two.test.ts`, by the Soldier as well), not by pad in a browser. All runs use the debug teleport and god mode, as every e2e script does. |
| No new quest objective is a kill count; a content test checks it. | **PASS** | `tests/content/expansion-rules.test.ts` checks every objective in `EXPANSION_PACKS`. |
| No Pacha spell is sold or dropped anywhere but the Grand Wizard's shop; a content test checks it. | **PASS** | `tests/content/expansion-rules.test.ts`: Pacha's tomes are sold only by `grand_wizard`, and no drop table, chest or quest reward gives one. In the browser the Spellbook sold Ice Lance's tome, taught and slotted it, then showed "Sold out". |
| No existing dialogue line changed in Phase A; a test compares `dialogue.ts` with `main`. | **PASS** | `tests/content/dialogue-frozen.test.ts` compares `DIALOGUE` with the fixture taken at e7fa028. The fixes here change no line: the Wizard fix only reorders his entry rules, and the tracker fixes add labels to objectives. |
| Every new asset shows its placeholder, and replacing one is a manifest change only. | **PARTIAL** | Characters, monsters, items, sounds and effects all show placeholders (`tests/architecture-placeholders.test.ts`, `tests/content/expansionAssets.test.ts`, `tests/render/*`). Two gaps: (1) a prop placed as an interactable that reuses a base-game model asked for it without `assets/`, so it 404'd and showed nothing. That broke "replace one with a manifest line" for every interactable prop, and it is **fixed here** (d0cdb02). (2) **`sky_pacha` never shows.** Its placeholder is a one-off wash effect that nothing plays, and Pacha has no look of its own (see follow-up 1). |
| The budgets pass with Pacha baked, and the world tests are on. | **PARTIAL** | The budgets pass, and `bake:world -- pacha --check` passes. The world tests stay off in CI by the owner's call (2026-12-08, `AGENTS.md`). Run by hand, `test:world` had one stale failure on `main`, fixed here, and passes on the branch. `world.mjs`'s laps and heap check pass, but 11 of its checks are stale (follow-up 11). |
| Every region has residents, crowds and animals; a walk Sproutvale → Frostspine never goes a minute without seeing something alive; the perf test passes on low, medium and high with every cap full. | **PARTIAL** | Residents and animals are in `src/content/packs/life.ts`. `life.mjs` passes, and Q2's `busy.mjs` ran the Bellmere market with every cap full on low, medium and high, holding the frame-time floor. Draws there are 177 on low, 245 on medium and 269 on high, over the 200 budget on medium and high (Q2 follow-up 1). **No test measures the one-minute walk.** |

## Played in a browser

These were played in Chromium (Playwright, Metal GPU) on the dev server, with the simulated pad only. The QA teleport and the state hooks stood in for long walks.

| What | Result |
|---|---|
| A new game by pad: title, class pick, the Wake Up quest | works |
| **The Grand Wizard's dialogue order** (arriving with the regional verses already home) | **bug, fixed** (84775a7): see Bug 2 |
| The Spellbook by pad: open, buy a tome, learn and slot it, "Sold out", close | works |
| Pause menu → Journal → Gear → equip the Seer's Eye, by pad | works |
| The Seer's Eye shows an illusion hedge, and interacting opens the grove | works from the west side. From the north the prompt was not offered (follow-up 6). |
| The grove cache gives the Ley Compass and the Waystone | works |
| The Ley Compass points at the Ley Stone on the HUD compass | works |
| The quest tracker while following the Ley Compass | **bug, fixed** (3050be9): it read "Cache ley sproutvale 1". See Bug 3. |
| The Waystone: Sproutvale shrine ↔ Waking Glade, both ways, from the shrine menu by pad | works |
| The Starlit Map: the Map tab by pad shows the groves and Ley Stones | works. In the Glade three labels overlap (follow-up 5). |
| Sleep at a shrine (with the Dreamcatcher), the Lucidity bar, the dream look | works. "RESTED" shows on falling asleep, and the prompt says "Rest at" while dreaming (follow-up 7). |
| Save mid-dream, reload | loads awake at the shrine (Review Focus 2: pass) |
| An old pre-expansion save (v7 mid-quest: Iron Gallery, Collector's Map, Smoke Hills part done) | loads clean, no `mastery`. Its quests finish as before, and the Collector's Map leads into the Rootdeep. |
| The console in Pacha | **one 404 per Pacha flower bed** (`prop_pacha_flora`), fixed (d0cdb02). See Bug 4. |
| A trial's root wall, on foot, before the trial | blocks the player at the wall's face |
| **A root wall, by air, before the trial** | **open question for the owner**: the Pepe Bull flies over every wall, and the Jetpack hops the Frost wall from its bridge (owner decision 5) |
| The hub feedback window, keyboard N twice | says feedback needs the hub with a sign-in, as expected for a local run. The pad does nothing. |
| Pacha's look | **missing**: the Glade has Sproutvale's blue daylight (follow-up 1) |

## Bugs found and fixed

Each fix has a test that fails without it.

1. **The world test for cave wildlife was stale** (605f606, `tests/world/ambientLife.test.ts`). Since
   WS-L3 the Rootdeep draws glow snails, and the test still said the cave has no animals at all. It
   now checks that the surface's birds and insects are hidden, and that the glow snail is the only animal drawn there.
2. **The Grand Wizard reacted to a verse before he offered the lessons** (84775a7,
   `src/content/packs/pacha/wizard.ts`, test `tests/content/pacha-wizard-order.test.ts`).
   - A player who reaches Pacha with the regional verses already home heard "verse_embers" first.
   - That reaction ends on "I will take it on.", but the trial wasn't available yet (no lessons, Mastery 1), so the choice did nothing. And because the reaction plays once, it was spent.
   - Each verse reaction now waits until its trial is available. The lessons come first, and each
     reaction plays at the Mastery rank its trial opens at.
   - The order is in `docs/dialogue-drafts/pacha.md`. No line changed.
   - ![The Wizard's verse reaction before the lessons](2026-12-11-pacha-final-qa-wizard-verse-before-lessons.jpg)
3. **Four quest-tracker lines showed an id** (3050be9, test `tests/content/quest-objective-names.test.ts`).
   - "Cache ley sproutvale 1" (the Wizard's Gifts) now reads "Wizard's Cache".
   - Three older lines, from the Frostspine, the Maple Terraces and the Rootdeep, now have labels too: "Abandoned Pack", "Koi-keeper's chest" and "The hedge where the leaves grow wrong".
   - The test requires every interact or talk objective in a multi-objective step to have a label, a named NPC or object, or a shrine.
   - Each label is taken from its step's own text. The owner approves quest-log text, so the four are
     listed for that (owner decision 6).
4. **A prop placed as an interactable couldn't load its model** (d0cdb02,
   `src/render/views/expansionViews.ts`, test `tests/render/expansionPlaceholders.test.ts`).
   - The cache and placeholder-prop views passed a manifest path such as
     `models/props/thornwood_stump_bloom.glb` to the loader, which wants `assets/…`.
   - Every Pacha flower bed 404'd and drew only its primitive. The same would happen to any art dropped in through the manifest.
   - The views now add `assets/`. The new test loads every reuse model in `EXPANSION_ASSETS` and checks that the file exists.
5. **PLAY-001: a Lucid Hunt's trophy couldn't be handed in while The Unsung was under way** (sent by
   the playthrough-test session; `src/content/packs/pacha/wizard.ts`, test in
   `tests/content/pacha-wizard-order.test.ts`).
   - The Unsung's busy line came before the hunts' turn-ins in the Wizard's entry rules, and so did
     the Wizard's Gifts' busy lines.
   - With the Tyrant's Quill in hand, a player saying "I am ready." first heard only "unsung_busy"
     until the Unsung fell.
   - The three turn-ins now come before every busy line. Each needs its trophy in hand, so they fire
     only then. The rules were reordered; no line changed.

## Follow-ups

1. **Pacha has no look of its own.** Spec §6.1 calls for "a violet dusk that never changes, pink fog, slow
   petals and floating motes, glowing flowers, and mist filling the chasms". The renderer knows only
   daylight, the storm, the cave and the dream grade, so Pacha is drawn in Sproutvale's daylight.
   - `sky_pacha` (0x5a3a8a) exists only as a wash effect nothing plays.
   - The work: a Pacha look in `src/render/caveLook.ts` and `Renderer.ts` (sky, fog, hemisphere and
     sun), switched by `zoneAt` where `App` calls `setCave` today.
   - That is a render feature with colour choices, not a contained fix, so it is left for its own task.
   - ![The Waking Glade in daylight](2026-12-11-pacha-final-qa-glade-daylight.jpg)
2. **No pad-only e2e run of Pacha's second half.** The Trials of Frost, Storms and Bells, the Heartwood, the
   Unsung and The Last Verse are played only in the sim. A `pacha-finale.mjs` would close §7's first line.
3. **No test for the one-minute walk** (§7's last line). A sim or render test could walk the
   Sproutvale → Frostspine road and time the gaps between residents, crowds and animals in view.
4. **Not a bug: the bull can't be called on a stone bridge.** At (5625, 420), on the Embers bridge,
   the call fails with "The Pepe Bull can't reach you here". `arrivalSpot` (`src/sim/systems/mountCall.ts`)
   won't set the bull down on a prop's roof. Only the feed line says so, and it is easy to miss.
5. **The Map tab's Glade labels overlap:** The Wizard's Spire (5570, 150), Fennel's Workshop
   (5440, 160) and The Waking Glade (5504, 130) are within 70 m. Offsetting the labels or leaving
   one off would fix it (`PACHA_PLACES`).
   - ![The Map tab's overlapping labels](2026-12-11-pacha-final-qa-map-glade-labels.jpg)
6. **The illusion hedge's interact prompt** showed from the west side but not from the north.
7. **Falling asleep shows the RESTED banner** (sleep is a rest, by design), and while dreaming the
   shrine prompt still says "Rest at". This is cosmetic, and the wording needs the owner's approval.
8. **Every chest's prompt says "Old chest"**, the Wizard's Caches too. It is base-game behaviour.
9. **Q2's follow-ups still stand:**
   - Bellmere's four camps are over 200 draws on medium and high.
   - The player's staff is 11 meshes.
   - Smoke's input-latency gate counts rendered frames, so at 120 Hz or more a press inside one sim tick can read as 2 frames.
   - The budgets have little headroom.
10. **Q1's items for the owner still stand:**
    - The Unsung needs a playtest.
    - The Soldier can't finish the Trial of Storms or the Lucid Hunts on schedule.
    - The staff order.
    - The Raygun outside Pacha does about seven times `guns.ts`'s damage.
    - The level band.

11. **`world.mjs` is stale** (the checks section has the list). Bring its dialogue, shop, phone and Powers-tab
    expectations up to date, and look at Sprout Hollow's 203 draws, when the world tests come back on.

## For the owner

1. **The Unsung is 10.5 m rather than 12 m**, so the lock-on camera can frame it. Keep it, or ask for 12 m and a
   camera change?
2. **P4's element choices** for the creatures and bosses: approve them as built, or name changes.
3. **Fennel's two staffs keep the placeholder traits Echo and Verse.** Keep them, or name the real traits?
4. **The four Bellmere camps are over 200 draws** (Q2 follow-up 1). Is this a world-rendering task now, and how
   should the town look with fewer prop kinds?
5. **Flying over the root walls.** Before a trial is taken, the Pepe Bull can take off in Pacha and land
   inside any land (seen: Emberbloom Fields, gate shut, no trial). The Jetpack can also hop a wall
   from its bridge (seen: the Frost wall, which stands 5 m above the deck). Nothing breaks: the trial's objects wait for the quest.
   Still, the walls are the story's gates. Three ways to go:
   - refuse the bull's take-off and the Jetpack in Pacha, with a reason, like the Rootdeep's refused call;
   - close the lands from above with an invisible ceiling over each wall and land;
   - allow it as a reward for exploring.

   The first is a small sim change, but its notice is new text, which needs your approval.
   - ![The bull inside the Emberbloom Fields before the trial](2026-12-11-pacha-final-qa-bull-inside-embers.jpg)
   - ![Past the Frost wall by Jetpack](2026-12-11-pacha-final-qa-jetpack-past-frost-wall.jpg)
6. **Four new tracker labels** (Bug 3): "Wizard's Cache", "Abandoned Pack", "Koi-keeper's chest" and
   "The hedge where the leaves grow wrong". Each replaces an id the tracker showed, and each comes
   from its step's own text. Approve them, or give other wording.
