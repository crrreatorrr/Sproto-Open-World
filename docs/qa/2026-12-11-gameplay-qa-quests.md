# Gameplay QA: quests (2026-12-11)

Hands-on QA of every quest in Sproto Open World at `main` 8b6769e. This pass reports findings and
proposes fixes; it changes no gameplay or source code. Boss fight mechanics are covered in
`2026-12-11-gameplay-qa-bosses.md`. This pass covers quest flow around the bosses (credit, drops,
respawns).

Screenshots are in [`2026-12-11-gameplay-qa-quests/`](2026-12-11-gameplay-qa-quests/).

## Summary

- **No S1 found.** No quest soft-locks, crashes or loses progress.
  - I ran a reload probe and a death probe after every objective of every expansion quest: 136
    checkpoints each, as the Wizard and as the Soldier. No quest state changed and the whole story
    still completed.
  - Every quest item drops at chance 1, and every quest boss comes back (camps respawn on a rest;
    Wardens, hunts and the Unsung are re-summoned until their prize is held).
  - Every reward and every given item exists.
  - The playthrough suites pass for both classes and match the balance ledger.
- **One S2.** The Grand Wizard won't offer, advance or take in **The Wizard's Gifts** while **The
  Unsung** is active (QST-01). Lost Pages hangs off the Gifts. This is the same kind of
  entry-order bug as PLAY-001, and the Unsung is the hardest fight in the game.
- **Three S3**, all about pointing the player somewhere they can't act:
  - Pip's Echo is offered and led to from level 1, though its giver is in Pacha, 5.3 km away (QST-03).
  - Its first step, talking to Pip, is shadowed by Pip's other quests (QST-02).
  - After waking, the tracker and compass keep pointing at dream-only targets (QST-04).
- Eight S4s: polish, stale dialogue and two gun-class wording issues.
- **Gamepad:** every quest UI I reached worked with a pad only. That covers the Elder's dialogue
  and its choices, the Quests tab (Find a quest, cycling, Track, wraparound focus), the Map tab,
  the shrine menu (Rest and Sleep), the Grand Wizard's Spellbook shop (pacha e2e), New Game, the
  class pick, the replace-save confirm, the pause menu, Quit to title and Continue. No quest UI
  needs a mouse or keyboard.

## How it was tested

- **Sim, real code paths.** I ran `npx vitest run` over `tests/sim/playthrough*`, `quests*`, `m3`,
  `m4`, `rootdeep`, `dreamers-path`, `pacha-act-two` and `quest-tracker`: **13 files, 660 tests,
  all pass.** The Wizard's and the Soldier's ledger marks are identical.
- **Reload and death probes.** These are a scratch copy of `tests/sim/playthroughStory.ts`. After
  every objective of every non-base quest, the probe either saves, reloads and compares the quest
  state (re-sleeping at the same shrine if the player was dreaming, since a reload wakes you), or
  kills the player and compares. I ran four runs (Wizard reload, Wizard death, Soldier reload,
  Soldier death), each with 136 checkpoints. They found no difference, and every quest still
  completed afterwards.
- **Static checks** (scratch scripts over the content):
  - every quest's rewards and gives exist;
  - every object gate's step matches its objective;
  - every talk node an objective needs is reachable from its NPC's entry rules (one false
    positive: `rd_surface_hedge_north` is a portal, not an object);
  - no prerequisite can be bypassed (the flagged paths are all turn-in → offer chains in the same
    talk, which are safe);
  - every quest-item drop chance is 1, and every quest boss respawns.
- **Entry-rule shadowing.** I put saves into specific states and asked which entry rule an NPC's
  dialogue opens on. This is how QST-01 and QST-02 were confirmed (output below).
- **Browser by pad.** A persistent Playwright Chromium on the Metal GPU, pointed at the `qa-quests`
  preview (port 5205, `SOW_LOCAL_SAVE=0`), driven by a simulated gamepad. Kills used the same
  burn trick the tests use; real melee aim is camera territory.
  - **Wizard:** New Game; Wake Up, Sproto from first talk to reward; quitting to title mid-quest
    and Continuing; Restless Nights; The First Dream up to the signs, including a reload
    mid-dream; the Quests tab, Find a quest, Track and the Map tab.
  - **Soldier:** New Game over an existing save; Light the Watchtower, taken and up to its parry
    step.
- **e2e scripts:**

  | Script | Result |
  |---|---|
  | `find-quest` | PASS |
  | `dreamersPath` (Restless Nights → through the Dreamgate) | PASS |
  | `pacha` (Waking in Pacha, The Ropes of Magic and the Spellbook shop by pad, The Trial of Embers, Mastery Trial 3) | PASS |
  | `bellmere` (all seven Bellmere quests) | PASS |
  | `secrets` (Ley Lines, Dream Secrets) | PASS |
  | `dream` (sleeping, Lucidity, waking) | PASS |

  `test:e2e:playthrough` was not run (see "Not tested").

## Quest inventory

There are 79 quests. **Class:** every quest is open to both the Wizard and the Soldier; for the
Soldier, the Pacha staffs are swapped for guns (`classes.ts:164`).

**Result key:**
- **Sim ✓**: completed in both classes' playthroughs, plus the reload and death probes for
  expansion quests.
- **Pad ✓**: played in the browser by pad.
- **e2e ✓**: covered by a passing e2e script.

| Quest | Region | Kind | Result | Notes |
|---|---|---|---|---|
| Wake Up, Sproto | Sproutvale | main | Sim ✓ Pad ✓ | QST-06, QST-08 |
| Pest Control | Sproutvale | main | Sim ✓ | |
| Light the Watchtower | Sproutvale | main | Sim ✓ Pad (Soldier, to parry) | QST-06, QST-10 |
| Thornwood Tracks | Sproutvale | main | Sim ✓ | |
| The Scrap Rumble | Sproutvale | main | Sim ✓ | QST-08 |
| Skyfire | Sproutvale | main | Sim ✓ | |
| Pumpkin Thieves | Sproutvale | side | Sim ✓ e2e ✓ (find-quest) | |
| The Mill's Racket | Sproutvale | side | Sim ✓ | QST-08 |
| Lost Relics | Sproutvale | side | Sim ✓ | QST-09 |
| The Rivet Volley | Sproutvale | side | Sim ✓ | |
| Lens Flare | Sproutvale | side | Sim ✓ | |
| Iron Gallery | Sproutvale | side | Sim ✓ | |
| Pumpkin Strength | Sproutvale | side | Sim ✓ | |
| The Hollow Giant | Sproutvale | side | Sim ✓ | |
| The Weaver's Thorns | Sproutvale | side | Sim ✓ | |
| The Elder's Garden | Sproutvale | side | Sim ✓ | |
| Tremors | Sproutvale | side | Sim ✓ | |
| The Deep Seam | Sproutvale | side | Sim ✓ | |
| Smoke on the Hills | Sproutvale | side | Sim ✓ | |
| Bait | Sproutvale | side | Sim ✓ | |
| The Collector's Last Map | Sproutvale | side | Sim ✓ | |
| The Rootdeep | Rootdeep | side | Sim ✓ | |
| Restless Nights | Sproutvale | main | Sim ✓ Pad ✓ e2e ✓ | |
| The First Dream | Sproutvale (dream) | main | Sim ✓ Pad (to signs) e2e ✓ | QST-04, QST-05 |
| Holding On | Sproutvale (dream) | main | Sim ✓ e2e ✓ | QST-04 |
| Beyond the Plane | Sproutvale (dream) | main | Sim ✓ e2e ✓ | QST-04 |
| The Deep Door | Sproutvale → Pacha | main | Sim ✓ e2e ✓ | |
| The Silent Bell | Bellmere | main | Sim ✓ e2e ✓ | |
| Sticky Feathers | Bellmere | main | Sim ✓ e2e ✓ | QST-02 |
| What the Tide Brought | Bellmere | main | Sim ✓ e2e ✓ | |
| Recasting | Bellmere | main | Sim ✓ e2e ✓ | |
| Ring It True | Bellmere | main | Sim ✓ e2e ✓ | |
| Pip's Purse | Bellmere | side | Sim ✓ e2e ✓ | QST-02 |
| The Keep's Watch | Bellmere | side | Sim ✓ e2e ✓ | |
| Wilting Season | Willowrun | main | Sim ✓ | |
| Samples | Willowrun | main | Sim ✓ | |
| The Wheel Without Water | Willowrun | main | Sim ✓ | |
| Catch the Lightning | Willowrun | main | Sim ✓ | |
| The First Storm in a Year | Willowrun | main | Sim ✓ | |
| Bo's Flock | Willowrun | side | Sim ✓ | |
| The Ferryman's Toll | Willowrun | side | Sim ✓ | |
| The Dark Terrace | Maple | main | Sim ✓ | |
| Oil from the Ponds | Maple | main | Sim ✓ | |
| The Stalked Path | Maple | main | Sim ✓ | |
| The Pagoda Flame | Maple | main | Sim ✓ | |
| What the Light Kept Out | Maple | main | Sim ✓ | |
| Bonsai's Bamboo | Maple | side | Sim ✓ | |
| The Still Mind | Maple | side | Sim ✓ (feats by command) | |
| Up the Frost Trail | Frostspine | main | Sim ✓ | |
| Tracks in the Snow | Frostspine | main | Sim ✓ | |
| The Watch Fire | Frostspine | main | Sim ✓ | |
| Voices on the Ridge | Frostspine | main | Sim ✓ | |
| The Frozen Song | Frostspine | main | Sim ✓ | |
| Firewood for Tarnhollow | Frostspine | side | Sim ✓ | |
| Hollis's Old Route | Frostspine | side | Sim ✓ | |
| The Painter's Pigment | Veilfalls | side | Sim ✓ | |
| The Diver's Ring | Veilfalls | side | Sim ✓ | |
| Waking in Pacha | Pacha | main | Sim ✓ e2e ✓ | |
| The Ropes of Magic | Pacha | main | Sim ✓ e2e ✓ | |
| The Wizard's Gifts | Pacha | main | Sim ✓ (in order) | **QST-01** |
| The Trial of Embers | Pacha | main | Sim ✓ e2e ✓ | |
| The Trial of Frost | Pacha | main | Sim ✓ | |
| The Trial of Storms | Pacha | main | Sim ✓ | |
| The Trial of Bells | Pacha | main | Sim ✓ | |
| The Unsung | Pacha | main | Sim ✓ | **QST-01** |
| The Last Verse | Sproutvale | main | Sim ✓ | |
| Lucid Hunts | Pacha | side | Sim ✓ | PLAY-001 retested: fixed |
| Mastery Trial: Rank 3–10 (8 quests) | Pacha | side | Sim ✓ | |
| Lost Pages | Pacha | side | Sim ✓ | blocked with QST-01 |
| Pip's Echo | Pacha → Bellmere | side | Sim ✓ (in order) | **QST-02, QST-03** |
| Ley Lines | all regions | side | Sim ✓ e2e ✓ | |
| Dream Secrets | all regions (dream) | side | Sim ✓ e2e ✓ | |

All 79 complete in both classes' sim playthroughs. None is failed or lost by dying or reloading.

## Bugs

Severity: S1 blocker, soft-lock or crash; S2 major; S3 minor; S4 polish.

### QST-01 (S2): The Grand Wizard won't offer, advance or take in The Wizard's Gifts while The Unsung is active

- **Repro:**
  1. Finish The Ropes of Magic, the four Trials and Mastery 6.
  2. Don't take The Wizard's Gifts, or take it and stop at its "eye" step or its turn-in.
  3. Take The Unsung.
  4. Talk to the Grand Wizard.
- **Expected:** He offers the Gifts, gives the eye, or takes the Gifts in. His other quests'
  turn-ins work alongside the Unsung, as they do for the Lucid Hunts since PLAY-001.
- **Actual:** He always opens on `unsung_busy`, which leads to his hub. The hub (Spellbook,
  Teach, The trials, Other work → Lucid Hunts or Mastery Trials) has no Gifts entry. So until the
  Unsung's final boss is dead, the Gifts can't be offered, started or turned in. Lost Pages
  (prereq: Gifts done) and the Starlit Map reward wait with it.
- **Evidence:** a scratch check with `checkAll` over his entry rules:
  - Gifts available, Unsung active → offers Gifts? `false`; he opens on `unsung_busy`.
  - Gifts at step 4 (turn-in), Unsung active → he opens on `unsung_busy`.

  The playthroughs pass because they always take the Gifts before the Unsung.
- **Suspected cause:** in `src/content/packs/pacha/wizard.ts`, `unsung_busy` (line 45, matching any
  active step of `q_the_unsung`) comes before `g_done` (46), `g_eye`, `g_busy1-3` and `g_offer`
  (72).
- **Proposed fix:**
  1. Move `g_done` and `g_eye` above `unsung_busy`, as was done for the Lucid Hunt turn-ins.
  2. Add a "The Wizard's Gifts" choice to the hub, shown only while it is available, that goes
     to `g_offer`.
  3. Add a sim test: take the Unsung first, then the Gifts end to end.
  4. Apply the same rule as a lint: a quest's turn-in and talk steps must not sit below another
     quest's catch-all `busy` rule. A unit test can walk every NPC's entry list for this.

### QST-02 (S3): Pip's Echo's "talk to Pip" step is shadowed by Pip's other quests

- **Repro:** Take Pip's Echo (from the Echo of Pip in Pacha) while any of these is true in
  Bellmere: Sticky Feathers is still on offer or under way, Pip's Purse is active, or the Silent
  Bell is at its Pip step. Then talk to Pip.
- **Expected:** Pip speaks the Echo line (`pe_pip`), and the step advances.
- **Actual:** Pip opens on his own quest (`feathers_offer`, `purse_busy`, …), and the Echo step
  can't be advanced. Nothing tells the player why.
- **Evidence:** a scratch check:
  - Sticky Feathers available → Pip opens on `feathers_offer`;
  - Pip's Purse active → `purse_busy`;
  - neither → `pe_pip`.
- **Suspected cause:** `src/content/packs/pacha/secrets.ts:389-392` patches the Echo rules in
  `before: 'purse_offer'`. That still leaves `purse_busy`, `feathers_offer`, `feathers_busy`,
  `clapper_back`, `saw_birds` and `look_first` ahead of them.
- **Proposed fix:** Insert the Echo's step-0 and step-1 rules at the front of Pip's entry list,
  guarded only against Pip's own turn-ins (`clapper_back` and the Silent Bell's Pip step, so those
  still pay out first). Better still, give `pe_pip` a "Something else…" choice from Pip's
  busy nodes. Add a sim case with Pip's Purse active.

### QST-03 (S3): Pip's Echo is offered from level 1, and Find a quest leads 5.3 km to Pacha

- **Repro:** New game. Open Quests → Find a quest by pad, then press A to cycle leads.
- **Expected:** Leads point only at quests the player can reach and take now. Pacha opens after
  The Deep Door.
- **Actual:** The count reads "17 new quests", including Pip's Echo. Cycling reaches "Heading to
  Echo of Pip for Pip's Echo", and the compass shows 5,293 m west into Pacha, which can't be
  reached before Act One ends.
- **Evidence:** `10-find-quest-pips-echo.jpg`.
- **Suspected cause:**
  - `q_pips_echo` (`src/content/packs/pacha/secrets.ts:274`) has no `prereq`. Its siblings all
    have one (Lost Pages: Gifts done; Dream Secrets: Deep Door done; Ley Lines: the compass).
  - `nextLead` (`src/ui/rpgText.ts:262`) doesn't filter out offers whose giver is in a region
    not yet open.
- **Proposed fix:**
  1. Add `prereq: [{ questDone: 'q_deep_door' }]` to `q_pips_echo`.
  2. Optionally, have `nextLead` and the offer count skip givers in regions the player hasn't
     unlocked, as a guard for future packs.

### QST-04 (S3): After waking, the tracker and compass still point at dream-only targets

- **Repro:**
  1. In The First Dream, sleep at the Shrine of First Light.
  2. Wake: reload or Continue mid-dream (a reload always wakes you at the shrine), or let
     Lucidity run out.
- **Expected:** The tracker says to sleep at a shrine to go on, and the compass leads to the
  nearest shrine.
- **Actual:** The tracker reads "In the dream, read the village signpost twice", and the compass
  points 25 m north at a signpost that isn't there while you're awake. This happens on every
  dream step of The First Dream, Holding On, Beyond the Plane, The Deep Door and Dream Secrets.
- **Evidence:** `13-continue-after-dream.jpg`, `14-awake-at-dream-signpost.jpg`.
- **Suspected cause:** `questLine` in `src/ui/rpgText.ts:177-190` sets `marker` from the step
  without knowing whether its target is on the dream layer.
- **Proposed fix:**
  - When every remaining target of the step is a dream-layer entity and the player is awake,
    show a second line: "Sleep at a shrine (with the Dreamcatcher) to go back in".
  - Point the marker at the nearest attuned shrine.
  - The view already knows the player's layer, and placements carry a `'dream'` layer
    (`dreamersPath.ts:274`).
  - Add a `quest-tracker` test for it.

### QST-05 (S4): The First Dream's three signs can't all be reached in one dream, and the text doesn't say re-sleeping works

- **Repro:** The First Dream, step "signs". Run from the Shrine of First Light to the upside-down
  tree, the uphill river and the low moon.
- **Expected:** Either the signs fit within one dream's Lucidity, or the text says progress is
  kept and any shrine works.
- **Actual:** The route is about 673 m in a straight line. Lucidity is 100 s with no Holding On
  yet, and the player covers 520 m at a run or 780 m sprinting flat out. Progress is kept between
  dreams, and the orchard, millrun and watchtower shrines are within 18–53 m of the signs, but
  nothing says so. The step marker always names the Shrine of First Light.
- **Suspected cause:** step text in `src/content/packs/dreamersPath.ts:334-345`; Lucidity
  constants in `src/content/dream.ts`.
- **Proposed fix:**
  - Add Granny Nod or step text such as: "Each sign you find stays found. Any shrine will take
    you back in once you carry the Dreamcatcher."
  - Or move one sign closer.

### QST-06 (S4): "Rest at the shrine" steps complete on touching the shrine, before Rest is chosen

- **Repro:** Wake Up, step "Rest at the Shrine of First Light" (or Light the Watchtower's rest
  step). Touch the shrine, then back out of its menu without resting.
- **Expected:** The step completes when Rest (or Sleep) is chosen.
- **Actual:** The step completes as the menu opens.
- **Suspected cause:** `src/sim/systems/rpg.ts:679-682` emits `interact` with kind `shrine` when
  the menu opens, and the quest objective is `interact: shrine_*`.
- **Proposed fix:** Either reword the steps to "Find the Shrine of …" (cheapest), or count the
  step on the rest event.

### QST-07 (S4): The shrine menu overlaps the "Level up!" banner and the inspect toast

- **Repro:** Finish Wake Up at the shrine. The reward levels you up while the shrine menu opens.
- **Actual:** The menu sits over the level-up banner, and the toast text is clipped.
- **Evidence:** `08-shrine.jpg`.
- **Proposed fix:** Hold banners and toasts while a full menu is open, or move them above the
  menu.

### QST-08 (S4): Stale "busy" lines after the step they talk about is done

- **Elder Pepe** (`dialogue.ts:75`, rule at line 60, which matches every active step of Wake Up):
  at the chest step, after the dummies are broken, he still says "the dummies will not break
  themselves". Seen in game.
- **Captain Agent** (`scrapjaw_busy`, `dialogue.ts:172`): at The Scrap Rumble's "tell the Elder"
  step, after Scrapjaw is dead, he still says "Don't let him rush you".
- **Miller Pepe** (`busy`, `dialogue.ts:225`): at The Mill's Racket's lever step, after Big Coin is
  dead, he still says "Big Coin hides behind his friends".
- **Proposed fix:** Gate each busy line by step (`step: 0`/`1`), and add a short line for the later
  steps ("The chest is by the dummies." / "Go tell the Elder." / "Pull the lever.").

### QST-09 (S4): Collector Pepe calls the reward "the Moonward staff" when a gun class gets the Raygun

- **Repro:** As the Soldier, finish Lost Relics.
- **Actual:** The line reads "As promised: the Moonward staff…", but the bag receives the Raygun
  (`STAFF_TO_GUN`, `classes.ts:164`).
- **Suspected cause:** `relics_done` at `src/content/dialogue.ts:262`.
- **Proposed fix:** Add a gun variant of the node, gated by class, or use neutral wording ("the
  Moonward").

### QST-10 (S4): The Watchtower's parry drill gives a gun class no hint and no feedback

- **Repro:** As the Soldier with a gun out, take Light the Watchtower and try to parry the dummy.
- **Actual:** The tracker mentions the staff, but the Captain's `parry_tip`
  (`dialogue.ts:134`) doesn't. Pressing block with a gun does nothing visible, so the player
  can't tell why the step won't count.
- **Proposed fix:**
  - Add a Soldier branch to `parry_tip`: "Swap to your staff (or a melee weapon) to parry".
  - Show a "Can't block with a gun" toast on the first block press with a gun.

### QST-11 (S4): Completed rows in the Quests tab read "Complete / Complete"

- **Repro:** Pause → Quests, and scroll to a finished quest.
- **Actual:** Both the status pill and the step line read "Complete". Rows never show region or
  giver, so a long log is hard to scan.
- **Evidence:** `15-quests-multi.jpg`.
- **Suspected cause:** `src/ui/gameMenu.ts:576`.
- **Proposed fix:** For finished rows, show the giver and region (or the reward) on the second
  line, and sort them under a "Done" header.

### QST-12 (S4): Taking a quest doesn't ask for an autosave

- **Repro:** Accept a quest, then kill the tab within a few seconds, before it is hidden.
- **Actual:** `questStep` and `questComplete` set `saveWanted` (`src/app/App.ts:2122`), but
  `questStarted` (`App.ts:2112-2117`) doesn't. Tab-hide and quit saves cover nearly every case,
  so the loss is one talk at most.
- **Proposed fix:** Set `this.saveWanted = true` on `questStarted`.

## Improvement ideas

1. **An Abandon or Untrack option.** No quest can be abandoned or failed, which is fine by design.
   But the Quests tab only offers Track. A "Stop tracking" choice would let a player clear the
   compass.
2. **A dream badge on quest steps.** Mark dream-layer steps in the tracker, log and map (a moon
   icon). This pairs with QST-04.
3. **Quest items to a key-items shelf.** Spent parts and pages (the three Restless Nights parts,
   journal pages, sigils, hearts) stay in the bag. The Wizard ends at 97 item kinds. The cap is
   160 kinds against 143 defined items, so the bag can never fill (see "Not tested"). A "Key
   items" view, or clearing spent quest items, would keep the bag readable.
4. **Find a quest ranks by reachability.** As well as QST-03, rank leads by distance within the
   open regions, and show the region name next to each lead.
5. **A region and giver line in the log** (see QST-11), and a "Done" section.
6. **A lint test for entry-rule shadowing** (see QST-01 and QST-02). For every quest talk
   objective `{npc, node}`, assert that some state with that step active reaches that node
   first, for every combination of the NPC's other active quests. PLAY-001, QST-01 and QST-02 are
   all this one class of bug.
7. **Ledger drift (balance note).** The players in the playthroughs reach these points at
   different levels from the ledger:

   | Point | Playthrough | Ledger |
   |---|---|---|
   | Waking in Pacha | L18 | L20 |
   | The Ropes of Magic | L18 | L21 (at the −3 tolerance edge) |
   | The Wizard's Gifts | L19 | L21 |
   | Trial of Embers | L27 | L23 |
   | Trial of Frost | L28 | L25 |
   | Trial of Storms | L30 | L27 |
   | Trial of Bells | L30 | L28 |
   | The Unsung (Mastery rank at the end) | 7 | 8 |

   So players arrive in Pacha 2–3 levels under the ledger and reach the trials about 4 over it.
   The tests pass within tolerance, but the ledger in `docs/qa/2026-12-11-pacha-balance.md` may
   want re-basing.
8. **Rest steps** (QST-06). Counting the step on the actual rest would also teach the menu.

## Not tested, and why

- **`npm run test:e2e:playthrough`** (about 9 minutes on the GPU). Not run: four QA sessions
  shared the GPU, so it would have competed with the camera session's frame-time runs. The sim
  playthroughs and the probes cover the same arc by commands. Run it by hand before the fix PR,
  in both classes.
- **A full bag.** It can't be reached: `INVENTORY_CAP` is 160 kinds and only 143 items exist. On
  a full bag, `giveItem` refuses and the quest still completes (`rpg.ts`). That path is
  unreachable, so a reward can't be lost.
- **Real-input combat on every quest.** Kills used the burn trick; feats (parry, perfect dodge)
  were sent by command in the sim. Camera and melee aim belong to the camera and enemies sessions.
- **Every quest by pad in the browser.** By pad I played Sproutvale's opening (Wake Up, Restless
  Nights and The First Dream's start) and the Soldier's start. Bellmere, Willowrun, Maple,
  Frostspine, Veilfalls and Pacha were covered by the sim, the probes and the e2e scripts.
- **The in-app Browser pane.** It ran at about 1 fps while the session window was hidden, so all
  browser play used a separate Playwright Chromium on the same preview server.
- **Co-op quest sharing.** Co-op hasn't been started.

## Counts and top 3

| Severity | Count | IDs |
|---|---|---|
| S1 | 0 | none |
| S2 | 1 | QST-01 |
| S3 | 3 | QST-02, QST-03, QST-04 |
| S4 | 8 | QST-05 to QST-12 |
| **Total** | **12** | |

**Top 3:**

1. **QST-01 (S2):** The Wizard's Gifts, and with it Lost Pages, is blocked while The Unsung is
   active, because `unsung_busy` shadows every Gifts rule (`wizard.ts:45`).
2. **QST-04 (S3):** After waking, the tracker and compass point at dream-only targets, with no
   "sleep at a shrine" hint (`rpgText.ts:190`).
3. **QST-03 + QST-02 (S3):** Pip's Echo is offered and led to from level 1 into a Pacha you can't
   reach. Once you are there, its first step can be shadowed by Pip's own quests
   (`secrets.ts:274`, `secrets.ts:389`).
