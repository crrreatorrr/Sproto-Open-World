# Pacha Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build everything in the Pacha expansion plan (revision 5): Act One's dream layer, the four
regional questlines, today's quests spread across the map, life in every region, and Pacha, the
only new area. One orchestrating Claude session hands each task to a subagent.

**Architecture:** First, the groundwork creates every new content pack as an empty, already
registered file, and adds an empty hook for every new sim system. After that, each workstream
writes mainly in files it owns. Edits to shared files (the "ledger" below) happen only while the
orchestrator has given that workstream the file's lock, so no two subagents change the same file
at once (AGENTS.md: "Don't edit files that another active task is changing").

**Tech Stack:** TypeScript, Three.js, Rapier, Vite, Vitest, Playwright (gamepad-only e2e).

**Spec:** `docs/plans/2026-12-08-pacha-expansion-plan.md` (revision 5). Every task names the
sections it implements; the implementer reads those sections and this plan, nothing else.

**Based on:** `main` at `e7fa028`. The spell attunement work (`claude/spell-attunement`,
`7fe6b2c`, save v7) is not merged yet; §2 says what waits for it.

## Global Constraints

- `src/sim` and `src/content` stay pure: no `three`, DOM, `Math.random`, `Date.now`,
  `performance.now`, storage or timers; Rapier only under `src/sim/physics`
  (`tests/architecture.test.ts`).
- The render and the UI read the sim only through `ReadonlySimView` and change it only by
  sending commands.
- Gamepad-first: every new menu, prompt and HUD element works with a pad only, and each story has
  a gamepad-only e2e run.
- New quests have no `kill` objectives. A fight in a new quest is for an item: a boss drop, or a
  guarded chest or object.
- No existing dialogue line changes. Today's quests change only where you collect things: step
  text, markers, placements and drops.
- Pacha's new spells are sold only by the Grand Wizard (`MERCHANTS.grand_wizard`), as tomes
  (`ItemDef.teaches`, which the spell attunement design names as Pacha's way to sell spells).
  They never drop, sit in a chest, or come from a quest effect.
- Every new spell sets `SpellDef.category` and its rating, and passes the stat test
  (`src/content/spellStats.ts`, every stat 0–100).
- New save fields are optional, with no schema bump, following the precedent of the attunement
  work's `attuned` field. An older save loads with the field absent.
- Every new character's model key is `npc_<id>` (a greybox villager in `NpcView`). Every new
  creature uses `model: 'placeholder'` with a `placeholder` spec. Replacing art later is a manifest
  change only.
- Budgets: each cell ≤ 120 KB, each region ≤ 30 MiB, and the critical path before Play ≤ 6 MiB
  (`npm run budgets`).
- Before any PR, run every check in AGENTS.md "Checks" and report the ones that could not run.
- Branches: `claude/pacha-<workstream>` from the latest `main`. Never push to `main`. Commits end
  with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- The owner approves all new dialogue, barks and quest-log text before it is built.

## Review Focus

1. **Pacha read as the Rootdeep.** Today `isRootdeep(x)` is `x >= 4096`, so all of Pacha
   (x ≥ 5120) would count as the cave: its mounts, map and lighting rules would apply there.
   Expected: Pacha is its own zone. Test in T0.1.
2. **Saves from before the expansion, and saves made mid-dream.** An old save has no `mastery`,
   `dropsTaken` or tool fields; a save made while dreaming must not load into a dream. Expected:
   old saves load clean, and a dream save loads awake at its shrine. Tests in A1, D1 and G1.
3. **Talking to an NPC that walks.** Expected: it stops and faces you, its quest marker follows
   it, and it never walks out of the cell it streams with. Test in L1.
4. **Travelling out of a dream or out of Pacha:** the Brick Phone, the Waystone, death, and
   quitting. Expected: travel while dreaming is refused with a reason, and death in a dream is a
   wake instead. Tests in D1 and G2.
5. **A gun class in a world of warded monsters.** Expected: the Soldier can finish every Pacha
   trial, and the HUD says why a hit did nothing (the warded rune). Tests in M1 and P5.

---

## 1. Who does what

This session is the **orchestrator**. It never writes feature code itself. It dispatches
subagents, holds the locks, runs the checks and opens the PRs.

| Role | Agent | Model | Does |
|---|---|---|---|
| **Orchestrator** | this session | Opus 5.5 | keeps §3's ledger and the checkboxes, writes briefs, dispatches, reads every result, runs the checks, asks the owner, opens PRs |
| **Scout** | `Explore` subagent | Sonnet | read-only, before each wave: re-checks the files a wave will touch on the latest `main`, and which other branches and sessions are changing them |
| **Implementer** | `general-purpose` subagent | Opus for tasks marked ◆, Sonnet otherwise | one task at a time, test first, in its workstream's worktree; commits; reports the files changed and the test output |
| **Spec reviewer** | fresh `general-purpose` subagent | Sonnet | gets the task text, the spec sections and the diff (not the implementer's summary); reports what is missing or extra |
| **Code reviewer** | `code-review` skill at `high` | inherits | once per workstream, before its PR |
| **Adversarial reviewer** | `codex:codex-rescue` (Codex) | Codex | once per PR, as AGENTS.md asks ("a different agent reviews the work") |
| **Writer** | `general-purpose` subagent | Sonnet | drafts the dialogue, barks and quest-log text for one pack into `docs/dialogue-drafts/<pack>.md`, in the voice of `src/content/dialogue.ts` |
| **QA** | `general-purpose` subagent | Sonnet | runs e2e, perf, budgets and the balance bot; reports with output |

**At most four implementers run at once.** That stays under this session's guideline of fewer
than 10 agents per wave, counting their reviewers.

### The loop for every task

- [ ] 1. Check the ledger (§3). Every file in the task's "Locks" line must be free, or already
      held by this workstream.
- [ ] 2. Dispatch the implementer with the brief in §7. Name its worktree by absolute path.
- [ ] 3. Read the report. If tests failed or a step was skipped, send it back with the output.
- [ ] 4. Dispatch the spec reviewer with the task text, the spec sections and `git diff`.
- [ ] 5. If the review finds a real gap, send it back to the implementer with the finding.
- [ ] 6. Run the task's tests in the worktree. Tick the task and release its locks.

### The loop for every workstream

- [ ] 1. All of its tasks are ticked.
- [ ] 2. Run the full checks (AGENTS.md) in the worktree.
- [ ] 3. Run the code reviewer, then the adversarial reviewer. Fix what is real.
- [ ] 4. Ask the owner to push and open the PR, or use a standing approval if the owner gave one
      at kickoff.
- [ ] 5. The owner merges; the orchestrator never does. After the merge, rebase every open
      workstream branch on `main`.

### Owner decisions (2026-12-08)

The owner answered the gates up front, so the orchestrator works on its own from here.

- **Pushing and PRs:** standing OK for every `claude/pacha-*` branch. The orchestrator pushes
  and opens each PR itself, without asking; the owner merges.
- **Dialogue:** reviewed later, all together. Each Writer draft goes into its pack straight
  away, and `docs/dialogue-drafts/<pack>.md` stays as the owner's review list. No build waits
  on it.
- **Tuning:** the orchestrator's call. It sets the Mastery XP table (G1) and spell prices (P2)
  from QA's balance run.
- **World tests:** stay off. T0.5 only adds Pacha to the budgets; `vitest.config.ts` and
  `test:e2e` keep their exclusions.
- **The spec's §11 questions, decided by the orchestrator:**
  1. The Grand Wizard **is the first Sproto**, grown old in Pacha. It is the final reveal of P5;
     until then his lines never say so.
  2. In Pacha, **Gunfire becomes Arcane Bolt** for the gun classes (P5, with M1's warded test).
  3. Spells cost **Sprouts**, so no new currency is needed.
  4. The draft names are **kept**.
  5. The residents' lines are **their own batch** (C6.1), reviewed later with everything else.
  6. **Yes.** `LEVEL_CAP` is already 30, so Mastery 7–10, the Rank trials and the hunts are tuned
     for levels 20–30 (P4 and P5), and Pacha is the end-game.

## 2. Waves and dependencies

```
Wave 0  WS0 Groundwork ─┬─────────────────────────────┐
        WS-A Spread ────┘ (after T0.2)                │
External: claude/spell-attunement merged ─────────────┤
Wave 1  WS-M Monsters   WS-D Dream ◆   WS-G Growth ◆   WS-L Life systems
Wave 2  WS-C1 Dreamer's Path (M, D)   WS-C2..C5 regions (M)   WS-C6 Life content (L)
Wave 3  WS-P Pacha: P1 region → P2 spells and shop ◆, P3 staffs ◆, P4 creatures → P5 quests
Wave 4  WS-Q QA and release
```

| Workstream | Branch | Tasks | Spec | Units | Waits for |
|---|---|---|---|---|---|
| WS0 Groundwork | `claude/pacha-groundwork` | T0.1–T0.5 | §7 phase 0 | 1 | – |
| WS-A Spread today's quests | `claude/pacha-spread-quests` | A1–A2 | §5.5 | 1 | T0.2 |
| WS-M Monsters | `claude/pacha-monsters` | M1–M2 | §3, §9 | 1.5 | WS0 |
| WS-D Dream layer ◆ | `claude/pacha-dream-layer` | D1–D2 | §4.1 | 1.5 | WS0, spell attunement |
| WS-G Mastery and finding ◆ | `claude/pacha-growth` | G1–G2 | §6.4, §6.6 | 1.5 | WS0, spell attunement |
| WS-L Life systems | `claude/pacha-life-systems` | L1–L3 | §5.6 | 3 | WS0 |
| WS-C1 The Dreamer's Path | `claude/pacha-dreamers-path` | C1.1–C1.3 | §4, §10.2 | 2 | WS-M, WS-D |
| WS-C2 Bellmere | `claude/pacha-bellmere` | C2.1–C2.3 | §5.1, §10.3 | 1.5 | WS-M |
| WS-C3 The Willowrun | `claude/pacha-willowrun` | C3.1–C3.3 | §5.2, §10.4 | 1.5 | WS-M |
| WS-C4 The Maple Terraces | `claude/pacha-maple` | C4.1–C4.3 | §5.3, §10.5 | 1.5 | WS-M |
| WS-C5 The Frostspine | `claude/pacha-frostspine` | C5.1–C5.3 | §5.4, §10.6 | 1.5 | WS-M |
| WS-C6 Life content | `claude/pacha-life-content` | C6.1–C6.3 | §5.6, §10.8 | 2.5 | WS-L; each region's C pack for its `world-src` |
| WS-P Pacha | `claude/pacha-<task>` (one PR per task) | P1–P5 | §6, §10.7 | 10 | WS-M, WS-D, WS-G, spell attunement |
| WS-X Placeholder assets | `claude/pacha-placeholder-assets` | one registry (`src/content/expansionAssets.ts`) giving every §10 item, prop, effect, sound and UI id a placeholder | §9, §10 | 1 | – (added 2026-12-08, by the owner's ask for placeholder content assets) |
| WS-Q QA and release | none (reports) | Q1–Q3 | §7 "Done when" | – | everything |

**External work to watch.** The Scout re-checks before every wave.
- **PR #94 (`claude/element-chart`)** carries the attunement commit plus the element chart
  (`src/content/elements.ts`, every enemy's element). Wherever this plan says "spell
  attunement merged", it means #94. Once #94 merges, every new creature (M2's test enemy, the C
  packs, P4) also needs its element entry, and T0.3 gains a test for it.
- `claude/spell-attunement` changes `SimWorld.ts`, `entity.ts`, `events.ts`, `commands.ts`,
  `systems/loadout.ts`, `systems/rpg.ts`, `src/save/*`, `ui/rpgMenus.ts`, `ui/gameMenu.ts`,
  `App.ts`, `input/*`. Nothing in Wave 1 that locks those files starts until it is merged.
- `codex/moonlit-shrine-menus` changes the shrine menu. D2's Sleep prompt waits for it, or is
  built on top of it.
- `claude/gun-rebinding` changes `input/`. No task here touches `input/` except D2, if the
  Sleep prompt needs a binding; it uses the existing interact binding instead.
- `jetpack-item-mechanic-2` and `-3`, and any new session: the Scout lists the files each one is
  changing, and the orchestrator adds them to the ledger as held by "external".

## 3. The ledger (shared files and their locks)

A workstream may create new files freely and edit its own files. Any file below needs the lock.
The orchestrator keeps this table current in this file's checkboxes and in its own task list.

| File | Who needs it | Order |
|---|---|---|
| `src/sim/SimWorld.ts` | T0.4, D1, L1, G2 | T0.4 → D1 → L1 → G2 |
| `src/sim/entity.ts`, `src/sim/events.ts`, `src/sim/commands.ts` | A1, M1, D1, G1, G2, L1 | A1 → M1 → D1 → G1 → G2 → L1 |
| `src/sim/combat/hits.ts`, `statuses.ts` | M1, G1 (spell-kill credit) | M1 → G1 |
| `src/content/enemies.ts` (types) | M1, M2 | same workstream, serial |
| `src/content/npcs.ts` (types) | L1 | – |
| `src/content/loot.ts` (types) | A1 | – |
| `src/content/items.ts` (types) | G2, P3 | G2 → P3 |
| `src/content/world/sproutvaleContent.ts` (`Placement`, `RegionContent`) | D1 | – |
| `src/content/world/regions.ts`, `src/content/packs/rootdeep.ts` | T0.1, P1 | T0.1 → P1 |
| `src/save/*` | A1, G1, G2 | A1 → G1 → G2 |
| `src/app/App.ts`, `src/ui/Hud.ts` | D2, G1, G2, L1 | D2 → G1 → G2 → L1 |
| `src/ui/rpgMenus.ts`, `src/ui/mapTab.ts` | G1, G2 | G1 → G2 |
| `src/world/AmbientLife.ts`, `src/render/Renderer.ts` | L2, L3, D2 | D2 → L2 → L3 |
| `src/render/views/EnemyViews.ts`, `WorldViews.ts` | M2, D2, L1 (bark bubble) | M2 → D2 → L1 |
| `world-src/<region>/*` and its bake | the region's C pack, then C6 | C2 town, C3 river, C4 zen, C5 mountains, then C6; C1 for Sproutvale and the Rootdeep, then C6 |
| `world-src/pacha/*` | P1 | – |
| `scripts/check-budgets.mjs` | T0.5 | – |

The registry files (`dialogue.ts`, `enemies.ts`, `items.ts`, `loot.ts`, `npcs.ts`,
`objects.ts`, `quests.ts`, `worldContent.ts`) need no lock for content. T0.2 registers every
new pack once, and after that, content goes only in the pack's own file.

---

## 4. Wave 0

### WS0 Groundwork (one Sonnet implementer, serial)

#### Task T0.1: `zoneAt`, and Pacha kept out of the Rootdeep

**Files:**
- Create: `src/content/world/zones.ts`
- Modify: `src/content/packs/rootdeep.ts:14-17`
- Test: `tests/content/zones.test.ts`

**Locks:** `rootdeep.ts`, `regions.ts`.

**Interfaces:**
- Produces:
  - `export type Zone = 'overworld' | 'rootdeep' | 'pacha'`
  - `export const PACHA_X = 5120, PACHA_Z = 0, PACHA_SIZE = 768`
  - `export function zoneAt(x: number, z: number): Zone`
  - `isRootdeep(x)` keeps its signature and its 12 call sites, and becomes
    `x >= RD_X && x < PACHA_X`.

- [ ] **Step 1: Write the failing tests** `zoneAt maps the three zones` and
      `isRootdeep is false in Pacha`:
  - `zoneAt(100, 100) === 'overworld'`
  - `zoneAt(4200, 50) === 'rootdeep'`
  - `zoneAt(5200, 100) === 'pacha'`
  - `zoneAt(5887, 767) === 'pacha'`
  - `isRootdeep(5200) === false`
  - for every x from 0 to 6000 in steps of 16: `isRootdeep(x) === (zoneAt(x, 0) === 'rootdeep')`
- [ ] **Step 2: Run** `npx vitest run tests/content/zones.test.ts`. Expected: FAIL (no module).
- [ ] **Step 3: Implement** `zoneAt`. Pacha is the square from (PACHA_X, PACHA_Z) to
      (PACHA_X + PACHA_SIZE, PACHA_Z + PACHA_SIZE). Then change `isRootdeep`.
- [ ] **Step 4: Run** the test and `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(world): zoneAt, and Pacha is not the Rootdeep`.

#### Task T0.2: Empty packs, registered once

**Files:**
- Create: `src/content/packs/dreamersPath.ts`, `bellmere.ts`, `willowrun.ts`, `maple.ts`,
  `frostspine.ts`, `life.ts`, and `src/content/packs/pacha/index.ts`. Also
  `pacha/{spells,shop,staffs,creatures,quests,region}.ts`, which the index merges.
- Modify: one `Object.assign` line per pack in `dialogue.ts`, `enemies.ts`, `items.ts`,
  `loot.ts`, `npcs.ts`, `objects.ts`, `quests.ts`, and the file that merges c4's
  `RegionContent` (follow c4's pattern exactly).
- Test: `tests/content/expansion-packs.test.ts`

**Interfaces:**
- Produces: each pack exports, typed and empty:
  - `<P>_ENEMIES: Record<string, EnemyDef>`
  - `<P>_NPCS: Record<string, NpcDef>`
  - `<P>_ITEMS: Record<string, ItemDef>`
  - `<P>_OBJECTS: Record<string, ObjectDef>`
  - `<P>_QUESTS: Record<string, QuestDef>`
  - `<P>_DIALOGUE: Record<string, DialogueGraph>`
  - `<P>_DROPS: Record<string, DropTable>`
  - `<P>_REGION: Partial<RegionContent>`

  `<P>` is one of `DREAM`, `BELL`, `WILLOW`, `MAPLE`, `FROST`, `LIFE`, `PACHA`. Pacha also has
  `PACHA_MERCHANTS: Record<string, MerchantDef>`. Packs use only `import type` from the
  registries, as c4 does.
- Also produces: `src/content/packs/expansion.ts` exporting `EXPANSION_PACKS`, the list of the
  seven packs' tables. Later tests iterate it.

- [ ] **Step 1: Write the failing test** `every expansion pack entry reaches its shared table`:
      for each pack and each table, every key is in the shared table (`ENEMIES`, `NPCS`, ...),
      with the same object.
- [ ] **Step 2: Run** it. Expected: FAIL (no module).
- [ ] **Step 3: Create** the packs and add the registry lines.
- [ ] **Step 4: Run** `npm test` and `npm run typecheck`. Expected: PASS. The test passes
      while the packs are empty and keeps guarding as they fill.
- [ ] **Step 5: Commit** `chore(content): register the expansion's empty packs`.

#### Task T0.3: The expansion's rule tests

**Files:**
- Test: `tests/content/expansion-rules.test.ts`

**Interfaces:**
- Consumes: `EXPANSION_PACKS` (T0.2), and `MERCHANTS`, `DROPS`, `ITEMS` and `QUESTS` from
  the registries.
- Produces: `export const PACHA_SPELL_IDS: readonly SpellId[]` in
  `src/content/packs/pacha/spells.ts`, empty until P2.

- [ ] **Step 1: Write the tests:**
  - `no new quest objective is a kill count`: no objective, or bonus objective, in any
    expansion quest has `kind === 'kill'`.
  - `Pacha spells are sold only by the Grand Wizard`: for every item whose `teaches` is in
    `PACHA_SPELL_IDS`:
    - it is in `MERCHANTS.grand_wizard.stock`;
    - it is in no other merchant's stock, no `DropTable.items`, and no chest;
    - no quest effect anywhere `give`s it or `learnSpell`s its spell.
  - `new characters use npc_<id> models`: every `NpcDef` in an expansion pack has
    `model === 'npc_' + id`.
  - `new creatures use placeholders`: every `EnemyDef` in an expansion pack has
    `model === 'placeholder'` and a `placeholder` spec. This one is `it.todo` until M2.
- [ ] **Step 2: Run** the tests. Expected: PASS (the packs are empty).
- [ ] **Step 3: Commit** `test(content): expansion rules`.

#### Task T0.4: Empty hooks for the new sim systems

**Files:**
- Create: `src/sim/systems/dream.ts`, `mastery.ts`, `finding.ts`, `wander.ts`
- Modify: `src/sim/SimWorld.ts` (imports and four calls in the tick)

**Locks:** `SimWorld.ts`. **Waits for:** spell attunement merged.

**Interfaces:**
- Produces: `stepDream`, `stepMastery`, `stepFinding` and `stepWander`. Each takes what it
  reads as plain arguments, as `vitals(this.entities, frozen, this.now)` does, and returns
  `void`. For now each takes `(entities: readonly Entity[], now: number)`. Each is called once
  per tick, right after `vitals`. The owning workstream widens the arguments under the
  SimWorld lock.

- [ ] **Step 1: Add** the four no-op functions and the calls.
- [ ] **Step 2: Run** `npm test`, `npm run typecheck`, and `tests/sim` determinism (the replay
      hash tests). Expected: PASS and unchanged hashes.
- [ ] **Step 3: Commit** `chore(sim): hooks for the expansion systems`.

#### Task T0.5: Budgets for Pacha (world tests stay off, by the owner's call)

**Files:**
- Modify: `scripts/check-budgets.mjs`

**Changed by the owner:** the world tests stay off. This task now only adds a `pacha` region
at 30 MiB to `scripts/check-budgets.mjs`.

- [ ] **Step 1: Add** the region. Run `npm run budgets`. Expected: PASS.
- [ ] **Step 2: Commit** `chore(budgets): Pacha's region budget`.

### WS-A Spread today's quests (one Sonnet implementer; starts when T0.2 lands)

#### Task A1: `dropOnce`

**Files:**
- Modify: `src/content/loot.ts` (`DropTable.items[].dropOnce?: true`), the sim's drop roll
  (where `DropTable.items` is rolled), and `src/sim/entity.ts` (`Progress.dropsTaken?: string[]`).
- Test: `tests/sim/drop-once.test.ts`

**Locks:** `loot.ts`, `entity.ts`, `src/save/*`.

**Interfaces:**
- Produces: `dropsTaken` holds `"<campId>:<itemId>"`. An item marked `dropOnce` drops from a
  camp only while its key is absent, and the key is added when it drops.

- [ ] **Step 1: Write the failing tests:**
  - `a dropOnce item drops once per camp`: kill a camp's carrier, respawn the camp, kill it
    again → inventory count 1.
  - `another camp still drops it` → count 2.
  - `dropsTaken survives a save round trip`.
  - `an older save without dropsTaken loads` (use `tests/save/fixtures/save-v7.json` once the
    attunement work is merged, else v6).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** it in the drop roll. The `Progress` field is optional; read it as
      `?? []`.
- [ ] **Step 4: Run** the tests and `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(loot): dropOnce per camp`.

#### Task A2: The seven quests' collection spots

**Files:**
- Modify: `src/content/quests.ts` (step `text`, `marker`, `clue` only, for the seven quests in
  spec §5.5), `src/content/packs/c4.ts` and `src/content/world/sproutvaleContent.ts` (placements
  and camps), and `src/content/loot.ts` (drops and `dropOnce`).
- Create: `tests/content/fixtures/dialogue-e7fa028.json` (the `DIALOGUE` table as it is on
  `e7fa028`, written by a one-off script that the report shows).
- Test: `tests/content/quests-spread.test.ts`, `tests/content/dialogue-frozen.test.ts`

- [ ] **Step 1: Write the failing tests:**
  - `dialogue is unchanged`: every graph in the fixture deep-equals `DIALOGUE[id]`.
  - For each of the seven quests, a test named after it asserting that its sources (objects,
    camps that drop the item, dig sites) sit in the regions and spots §5.5 lists. Use the area
    lookup in `src/content/world/areas.ts`. Examples:
    - the Collector's Last Map has three dig sites, in the hedge, on the quarry's north slope,
      and on Bellmere's west outskirts;
    - Pumpkin Strength's pumpkins come from at least two areas, with `dropOnce`.
- [ ] **Step 2: Run** them. Expected: the dialogue test passes and the spread tests fail.
- [ ] **Step 3: Move** the spots exactly as §5.5 says. Change step text only where it names a
      place. Leave the fifteen quests §5.5 keeps as they are.
- [ ] **Step 4: Run** `npm test`. Run `node tests/e2e/find-quest.mjs` and `camps.mjs`.
      Expected: PASS.
- [ ] **Step 5: Commit** `feat(quests): spread seven quests' collection spots (spec §5.5)`.

---

## 5. Wave 1: the systems (four workstreams in parallel)

### WS-M Monsters (one Sonnet implementer)

#### Task M1: `warded` and `immune`

**Files:**
- Modify: `src/content/enemies.ts:17-18`, `src/sim/combat/hits.ts`, `src/sim/events.ts`
  (a `warded: true` flag on the hit event)
- Test: `tests/sim/warded.test.ts`

**Locks:** `enemies.ts`, `hits.ts`, `statuses.ts`, `events.ts`.

**Interfaces:**
- Produces:
  - `Affinity = 'weak' | 'normal' | 'resist' | 'warded' | 'immune'`
  - `AFFINITY_MULT.warded = 0.1` and `AFFINITY_MULT.immune = 0`
  - the hit event carries `warded?: true` when the target's damage affinity for the hit is
    `warded` or `immune`

- [ ] **Step 1: Write the failing tests:**
  - `a staff hit on a warded target does a tenth`.
  - `a spell on a warded-physical target does full damage`.
  - `an immune target takes nothing and its poise never breaks`.
  - `a gun hit on a warded target emits warded`. Guns are physical; this is the HUD hook for
    Review Focus 5.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** it. Status affinities reuse the same type; an `immune` status never
      applies.
- [ ] **Step 4: Run** `npm test`, including `tests/balance`. Expected: PASS, with today's
      numbers unchanged.
- [ ] **Step 5: Commit** `feat(combat): warded and immune affinities`.

#### Task M2: Placeholder monsters

**Files:**
- Modify: `src/content/enemies.ts` (`EnemyDef.model` gains `'placeholder'`, plus
  `placeholder?: PlaceholderSpec`), `src/render/views/EnemyViews.ts` (dispatch to the new view)
- Create: `src/render/views/PlaceholderMonsterView.ts`
- Test: `tests/render/placeholder-monster.test.ts`; turn on T0.3's `it.todo`

**Locks:** `enemies.ts`, `EnemyViews.ts`.

**Interfaces:**
- Produces, in `enemies.ts`:
  ```ts
  export type PlaceholderShape = 'blob' | 'biped' | 'quadruped' | 'floater' | 'serpent' | 'crystal' | 'rootedPlant' | 'swarmMote';
  export interface PlaceholderSpec { shape: PlaceholderShape; color: number; glow?: number; scale?: number; dream?: boolean; boss?: boolean }
  ```
- Produces, in the view: `buildPlaceholderMonster(spec: PlaceholderSpec, body: { radius: number; height: number }): THREE.Group`.
  The view reads the same state the existing `FallbackView` reads, and animates by squash and
  stretch: wind-up, lunge, hit and death (spec §9).

- [ ] **Step 1: Write the failing tests:**
  - for each of the eight shapes, the group builds, and its bounding-box height is within 10 %
    of `body.height × (scale ?? 1)`;
  - `boss` adds a child named `crown`;
  - `dream` adds a child named `motes` and a violet emissive;
  - the wind-up pose has `scale.y < 1`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** it with primitives only, and no new asset files.
- [ ] **Step 4: Run** `npm test` and `npm run check:assets`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(render): placeholder monster view`.

### WS-D Dream layer ◆ (one Opus implementer)

#### Task D1: The dream in the sim

**Files:**
- Modify: `src/content/world/sproutvaleContent.ts` (`Placement.layer?: 'dream' | 'waking'`),
  `src/content/objects.ts` (`ObjectDef.dreamNode?: string`), `src/sim/entity.ts`
  (`Entity.dream?: { lucidity: number; shrine: string }`), `src/sim/commands.ts`
  (`{ type: 'sleep' }`, `{ type: 'wake' }`), `src/sim/events.ts`
  (`dreamStart`, `dreamEnd { reason: 'lucidity' | 'wake' | 'hurt' }`,
  `refused { reason: 'dreaming' }`), `src/sim/SimWorld.ts` (spawning by layer, and colliders
  following the layer under `src/sim/physics`)
- Modify: `src/sim/systems/dream.ts` (T0.4's hook)
- Create: `src/content/dream.ts` (tuning: `LUCIDITY_START = 100`, `LUCIDITY_DRAIN_PER_S = 1`,
  `ANCHOR_LUCIDITY = 30`)
- Test: `tests/sim/dream-layer.test.ts`

**Locks:** `entity.ts`, `events.ts`, `commands.ts`, `SimWorld.ts`, `sproutvaleContent.ts`.

**Interfaces:**
- Consumes: `zoneAt` (T0.1). Sleep works only in the overworld.
- Produces:
  - `ReadonlySimView` exposes `dreaming: boolean` and `lucidity: number` for the local player.
  - Placements with a layer spawn visible and solid only in that layer.

- [ ] **Step 1: Write the failing tests:**
  - `sleep is refused without the Dreamcatcher`, and `refused away from a shrine`.
  - `sleeping starts a dream at that shrine`.
  - `lucidity drains 1 a second and wakes you at the shrine at 0`.
  - `a dream anchor gives 30, never above 100`.
  - `a dream-only bridge is solid only in a dream`; `a waking-only villager is gone in a dream`.
  - `a reality-check object answers with dreamNode only while dreaming`.
  - `lethal damage in a dream wakes you with full HP instead of killing you`.
  - `travel while dreaming is refused with reason dreaming` (Review Focus 4).
  - `a save made in a dream loads awake at the shrine` (Review Focus 2).
  - `two replays of the same commands give the same hash`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** it in `systems/dream.ts`, widening the hook's arguments under the
      SimWorld lock.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sim): the dream layer`.

#### Task D2: The dream on screen

**Files:**
- Modify: `src/render/Renderer.ts` (the colour grade while `dreaming`), `WorldViews.ts` (views
  follow their layer), `src/ui/Hud.ts` (`ui_lucidity_meter`), the shrine menu (a "Sleep" entry,
  shown only with the Dreamcatcher), `src/app/App.ts`
- Test: `tests/e2e/dream.mjs`; add it to `test:e2e`

**Locks:** `Renderer.ts`, `WorldViews.ts`, `Hud.ts`, `App.ts`, the shrine menu. **Waits for:**
`codex/moonlit-shrine-menus` merged or abandoned (the Scout checks).

- [ ] **Step 1: Write the e2e test,** gamepad only:
  - give the Dreamcatcher with the debug hook, rest at the Shrine of First Light, choose Sleep;
  - assert the dream grade is on, the lucidity meter is visible, and the dream stairs on
    Watchtower Hill are visible;
  - wait for lucidity 0, and assert you are awake at the shrine.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement** it. The grade is a uniform tween on the existing post chain, with no
      new pass on low quality.
- [ ] **Step 4: Run** `npm run test:e2e` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(render): dream grade, lucidity meter, Sleep at shrines`.

### WS-G Mastery and finding ◆ (one Opus implementer)

#### Task G1: Magic Mastery

**Files:**
- Create: `src/content/mastery.ts` (`MASTERY_XP`, the cumulative XP for ranks 1–10, a first
  draft the orchestrator tunes after Q1; `PACHA_MASTERY_MULT = 3`; `MANA_PER_RANK = 0.05`)
- Modify: `src/sim/entity.ts` (`Progress.mastery?: { rank: number; xp: number; points: number }`),
  `src/sim/combat/hits.ts` (spell-kill credit: the killing hit's source is a spell),
  `src/sim/systems/mastery.ts`, the Magic branch spend (`mastery.points` is spent only on Magic
  ranks, before `points`), `src/ui/rpgMenus.ts` (the rank badge on the Skills tab)
- Test: `tests/sim/mastery.test.ts`

**Locks:** `entity.ts`, `hits.ts`, `src/save/*`, `rpgMenus.ts`, `App.ts`.

**Interfaces:**
- Consumes: `zoneAt` (T0.1).
- Produces: the flags `mastery.<n>` for n = 2–10, set as each rank is reached. P2 gates the
  shop with them and P5 gates the trials.

- [ ] **Step 1: Write the failing tests:**
  - `a spell kill gives mastery XP and a staff kill gives none`.
  - `a spell kill in Pacha gives three times as much`.
  - `reaching a rank gives one Magic point, +5 % max mana, and sets mastery.<n>`.
  - `mastery points can be spent only on the Magic branch`.
  - `rank stops at 10`.
  - `a save without mastery loads as rank 1` (Review Focus 2).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** it.
- [ ] **Step 4: Run** `npm test`, including `tests/balance`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(rpg): Magic Mastery`.

#### Task G2: The finding tools

**Files:**
- Modify: `src/content/items.ts` (`ItemDef.tool?: 'seersEye' | 'leyCompass' | 'starlitMap' | 'waystone'`),
  `src/content/world/sproutvaleContent.ts` (`Placement.hidden?: 'illusion'`),
  `src/sim/systems/finding.ts`, `src/sim/commands.ts` (`{ type: 'waystone' }`),
  `src/sim/entity.ts` (`Progress.lastOverworldShrine?: string`), `src/ui/Hud.ts` (the compass
  needle), `src/ui/mapTab.ts` (Starlit Map pins)
- Test: `tests/sim/finding-tools.test.ts`, `tests/ui/starlit-map.test.ts`

**Locks:** `items.ts`, `commands.ts`, `entity.ts`, `SimWorld.ts`, `Hud.ts`, `mapTab.ts`,
`src/save/*`.

**Interfaces:**
- Consumes: `dreaming` (D1), `zoneAt` (T0.1).
- Produces:
  - `ReadonlySimView.revealed: ReadonlySet<string>`: the placements the Seer's Eye shows now.
  - `ReadonlySimView.leyTarget: { x: number; z: number } | null`.
  - Ley Stones are objects tagged `ley`. Touching one sets `ley.<id>`. Being within 30 m of a
    grove or a Ley Stone sets `seen.<id>`.

- [ ] **Step 1: Write the failing tests:**
  - `the Seer's Eye reveals illusion placements within 15 m only while worn`.
  - `a hidden cache can't be opened until it is revealed`.
  - `the Ley Compass points at the nearest untouched Ley Stone, and at none once all are touched`.
  - `the Starlit Map pins only what you have been near`.
  - `the Waystone goes from a shrine to the Glade shrine and back to the last overworld shrine`.
  - `the Waystone is refused in a dream`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** it.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(rpg): the Grand Wizard's finding tools`.

### WS-L Life systems (one Opus implementer for L1, one Sonnet implementer for L2 and L3)

#### Task L1 ◆: Wander routes, travellers and barks

**Files:**
- Modify: `src/content/npcs.ts` (types), `src/sim/systems/wander.ts`, `src/sim/SimWorld.ts`
  (NPC spawn at `SimWorld.ts:312` reads the route), `src/sim/events.ts`
  (`bark { npc: string; node: string }`), `src/render/views/WorldViews.ts` and `src/ui/Hud.ts`
  (`ui_bark_bubble`), `src/app/App.ts`
- Test: `tests/sim/wander.test.ts`

**Locks:** `npcs.ts`, `SimWorld.ts`, `events.ts`, `WorldViews.ts`, `Hud.ts`, `App.ts`.

**Interfaces:**
- Produces, on `NpcDef`:
  ```ts
  route?: { points: [number, number][]; pause?: number; task?: 'sweep' | 'hoe' | 'fish' | 'carry' | 'sit' | 'paint' | 'play' };
  bark?: string;                  // a dialogue node: one line
  travel?: { stops: string[] };   // trigger ids; the next stop on each shrine rest
  ```
  Tuning goes in `src/content/life.ts`: `WALK_SPEED = 1.2` m/s, `BARK_RADIUS = 6`,
  `BARK_COOLDOWN_S = 120`, and one bark on screen at a time.

- [ ] **Step 1: Write the failing tests:**
  - `an NPC walks its loop and pauses at each point`.
  - `talking stops it and turns it to face you; it resumes after` (Review Focus 3).
  - `its quest marker follows it`.
  - `a route can't leave the cell its NPC streams with` (a content check over every route).
  - `a traveller moves to its next stop on a rest`.
  - `a bark fires once on approach, then not again for 120 s`.
  - `two barks never show at once`.
  - `replays give the same hash`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** it.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(npc): wander routes, travellers, barks`.

#### Task L2: AmbientCrowd

**Files:**
- Create: `src/world/AmbientCrowd.ts` (render only) and `src/content/world/crowds.ts` (data:
  `CrowdSpot { id; type: CrowdType; path: [number, number][]; count; task }`, where `CrowdType`
  is the ten types in spec §10.8)
- Modify: `src/render/Renderer.ts` (one construct and one update call)
- Test: `tests/render/ambient-crowd.test.ts`

**Locks:** `Renderer.ts`.

**Interfaces:**
- Produces: `class AmbientCrowd { constructor(scene: THREE.Scene); update(dt: number, player: { x: number; z: number }, quality: Quality): void; dispose(): void }`.
  It caps figures at `{ low: 6, medium: 12, high: 20 }` and uses one `InstancedMesh` per
  figure type.

- [ ] **Step 1: Write the failing tests:**
  - `the figure count never passes the cap for each quality`.
  - `a figure steps aside when the player is within 1.5 m`.
  - `figures in an unloaded cell are not drawn`.
  - `draw calls are at most one per type in view`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** it.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(world): ambient crowds`.

#### Task L3: Ground and water animals

**Files:**
- Modify: `src/world/AmbientLife.ts` (ground and water habitats; `COUNTS` becomes
  `{ low: 8, medium: 14, high: 20 }` for animals, with insects and birds kept as they are)
- Create: `src/world/animalShapes.ts`, the six shapes from spec §9: grazer, small runner,
  ground bird, fish, crawler, and flyer through `BirdFlight`
- Test: `tests/render/ambient-animals.test.ts`

**Locks:** `AmbientLife.ts`, `Renderer.ts`.

- [ ] **Step 1: Write the failing tests:**
  - `animals never pass the cap per quality`.
  - `a ground animal flees when the player runs within 6 m, and grazes otherwise`.
  - `fish stay under the water surface` (sample `Water.ts`'s height).
  - `cave habitats show only in the Rootdeep and Pacha's only in Pacha` (`zoneAt`).
  - `today's insects and birds are unchanged`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** it.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(world): ground and water animals`.

---

## 6. Waves 2 and 3: content

### The pattern every content workstream follows

Each content workstream has three tasks. Its implementer writes only in its own pack file, its
own `world-src` region (under that region's lock), and its own tests.

**Task Cn.1: Draft (Writer).** Write `docs/dialogue-drafts/<pack>.md` from the spec sections:
every dialogue graph, every bark, and every quest-log step text, in `dialogue.ts`'s voice.
The build uses it as is, and the owner reviews it later.

**Task Cn.2: Build (implementer).**
- Fill the pack with the spec's characters, creatures, objects, items, drops, quests, the
  approved dialogue, and the region placements, using the spec's ids.
- Every creature has `model: 'placeholder'` and the shape and colour from §10. Every building is
  a greybox with the spec's footprint.
- Test `tests/content/<pack>.test.ts`:
  - `every quest is reachable`: its prereqs can be met in story order.
  - `every objective's target exists`: npc, object, trigger, item, and a drop or placement that
    gives the item.
  - `every boss drops its quest item`.
  - `levels sit in the questline's band` (the spec's level range).
  - `the dialogue matches the approved draft`: a snapshot of the draft's ids.
  - T0.3's rule tests cover kill counts, models and placeholders.
- Then run `npm run bake:world -- <region> --check` and `npm run budgets`.

**Task Cn.3: Play it (implementer).**
- `tests/e2e/<pack>.mjs`, gamepad only, using the debug teleports: start the first quest,
  finish every quest in order, and check the final reward.
- Add it to `test:e2e`.

| Workstream | Pack | Implementer | Spec | Region locks | Notes |
|---|---|---|---|---|---|
| WS-C1 The Dreamer's Path | `dreamersPath.ts` | Opus (it uses the dream layer the most) | §4.2–4.4, §10.2 | Sproutvale, the Rootdeep | the Dreamgate in the Echo Pit links to Pacha's portal (P1); until P1 lands it leads to a stub trigger and sets the `act1.done` flag |
| WS-C2 Bellmere | `bellmere.ts` | Sonnet | §5.1, §10.3 | `world-src/town` | the Verse of Bells sets `verse.bells` |
| WS-C3 The Willowrun | `willowrun.ts` | Sonnet | §5.2, §10.4 | `world-src/river` | `verse.storms` |
| WS-C4 The Maple Terraces | `maple.ts` | Sonnet | §5.3, §10.5 | `world-src/zen` | `verse.embers` |
| WS-C5 The Frostspine | `frostspine.ts` | Sonnet | §5.4, §10.6 | `world-src/mountains` | `verse.frost` |
| WS-C6 Life content | `life.ts` | Sonnet | §5.6, §10.8 | each region after its C pack; `world-src/waterfalls` (Mistwatch) | 34 residents, crowds in `crowds.ts`, animal habitats, two Veilfalls errands; Pacha's residents are in P5 |

C2–C5 run in parallel; each has its own region. C1 runs beside them, because Sproutvale and the
Rootdeep are no one else's until C6. C6 reaches each region only after that region's pack has
merged.

**Folder names:** `world-src/` on `e7fa028` has `sproutvale`, `town`, `river`, `zen`,
`mountains`, `waterfalls` and `rootdeep`; P1 adds `pacha`.

### WS-P Pacha (Wave 3)

| Task | Implementer | Files it owns | Spec | Waits for |
|---|---|---|---|---|
| **P1 The region** | Sonnet | `world-src/pacha/*`, `src/content/packs/pacha/region.ts`; under lock, `regions.ts` and `rootdeep.ts` (the Echo Pit's portal goes to Pacha's Glade) | §6.1–6.3 | WS0, C1's Dreamgate |
| **P2 Spells, the shop, the lessons** ◆ | Opus | `pacha/spells.ts` (8 `SpellDef`s with categories and ratings, `PACHA_SPELL_IDS`), `pacha/shop.ts` (the `grand_wizard` merchant, tomes with `teaches`, and `after` gated on `mastery.<n>`), lesson objects with `immune` constructs | §6.5, §6.4 | spell attunement merged; M1; G1 |
| **P3 Staffs and traits** ◆ | Opus | `pacha/staffs.ts`, and the seven traits in a new `src/sim/systems/staffTraits.ts`; under lock, `items.ts` (the trait field) | §6.9 | M1 |
| **P4 Creatures and bosses** | Sonnet | `pacha/creatures.ts`: 16 creatures and 8 bosses, all warded, all placeholders | §6.8 | M1, M2 |
| **P5 Quests, hidden places, trials, residents** | Opus | `pacha/quests.ts`, Pacha's characters and residents, the groves and Library Pages, the 12 Ley Stones and 6 dream secrets in their regions (under those regions' locks) | §6.6, §6.7, §6.10, §5.6 (Pacha) | P1–P4, G2, the regional verses (flags stand in until C2–C5 merge) |

P2, P3 and P4 own separate files in `pacha/`, so they run in parallel once P1 has merged. P5
follows the Writer pattern: P5.1 drafts, then the build, then
`tests/e2e/pacha.mjs`.

P2's tests are:
- `every Pacha spell passes the stat test`;
- `each tome teaches its spell when bought, and only at the Grand Wizard`;
- `the shop's best spells open at mastery.7–10`;
- `a learned Pacha spell joins the attuned set when there is room`. This is the attunement
  work's rule; the test proves Pacha relies on it.

P5's tests add:
- `the Soldier can finish every trial` (Review Focus 5): a bot run with the Soldier class;
- `the trials open at Mastery 2, 3, 4 and 5`;
- `the Heartwood opens at 6`.

---

## 7. Briefs

**Implementer brief.** The orchestrator fills in the parts in angle brackets. The brief is the
implementer's only context.

```
You are implementing one task of the Pacha expansion in the Sproto Open World repo.
Work only in <absolute worktree path>, on branch <branch>. Do not cd elsewhere.
Read first: AGENTS.md; docs/plans/2026-12-08-pacha-implementation-plan.md §"Global Constraints"
and Task <id>; the spec, docs/plans/2026-12-08-pacha-expansion-plan.md §<sections>.
You may edit only these files: <the task's Files list>. You hold the locks on: <locks>.
If you need any other shared file, stop and say which one and why. Don't edit it.
Follow the task's steps in order, test first. Use superpowers:test-driven-development.
Commit after each step that says so, with the given message and this trailer:
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Do not push. Report: the files changed, each test command and its last lines of output, and
anything you skipped or could not run.
```

**Spec reviewer brief:**
```
Review one task's change against its spec. Don't trust any summary; read the diff.
Task: <task text, pasted>. Spec: <spec sections, pasted>. Diff: run `git -C <worktree> diff <base>..HEAD`.
Report only: (1) spec requirements with no code or no test, (2) code the task did not ask for,
(3) any break of the Global Constraints. Give file:line for each. Say "none" if there are none.
```

**Writer brief:** the spec sections, the existing graphs in `src/content/dialogue.ts` as the
voice to match, the ids to use, and a word limit: about 12 words a bark, and the existing graphs'
node lengths. Output only `docs/dialogue-drafts/<pack>.md`.

---

## 8. Wave 4: QA and release (QA subagent)

- [ ] **Q1 Balance.**
  - Run the bot balance check (`tests/balance`) with Mastery 10, and with each class.
  - Report the damage and time-to-kill against today's numbers.
  - The orchestrator sets the Mastery XP table and spell prices from it.
- [ ] **Q2 Perf and budgets.**
  - Run `SMOKE_STRICT_LONGTASKS=1 npm run test:e2e` on a machine with a GPU, at the busiest
    spot (the Bellmere market with every crowd and animal cap full) on low, medium and high.
  - Run `npm run budgets` with Pacha baked.
- [ ] **Q3 The whole thing.**
  - Run every check in AGENTS.md, and every story's e2e (the world tests stay off).
  - Report against the spec's §7 "Done when" list, line by line.
  - Then the owner playtests.

## 9. Order of work at a glance

| Step | Running at once | Agents |
|---|---|---|
| 1 | T0.1–T0.3 | 1 implementer |
| 2 | T0.4 and T0.5 (once attunement merges), A1–A2 | 2 implementers |
| 3 | M1–M2, D1–D2, G1–G2, L1 and then L2–L3 | 4 implementers (L2 and L3 after L1, by the Renderer lock) |
| 4 | Writers for C1–C6 (in parallel), then C1–C5 builds | 4 implementers, Writers between |
| 5 | C6, P1 | 2 implementers |
| 6 | P2, P3, P4, then P5 | 3 implementers, then 1 |
| 7 | Q1–Q3 | QA, then the owner |
