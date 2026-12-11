# Pacha QA Q2: performance and budgets (2026-12-11)

Plan §8 Q2 (`docs/plans/2026-12-08-pacha-implementation-plan.md`) covers four things:

- the smoke run and the busiest spot on low, medium and high, on a GPU;
- the busiest spot is the Bellmere market with every crowd and animal cap full;
- `npm run budgets` with Pacha baked;
- the camps draw-call budget in every region.

Every number below is from branch `claude/pacha-perf-7b2860` with P5b (#126, main at 3456060) merged in. The draw calls were also taken before P5b; both are shown where they differ.

## In short

- **Frame time: within the 30 fps floor everywhere measured.**
  - It holds on every quality, at the busy spot with every cap full and in smoke.
  - On a quiet machine the busy spot's p95 is 9.8–10.0 ms and the worst frame is 10.4 ms. That is 120 fps, the display's rate.
  - No frame was over 33.3 ms in 7,200. There were no long tasks.
  - Under another session's CPU load the p95 was 16.8 ms, still 60 fps.
  - This machine is much faster than the plan's target laptop. See "The machine" below.
- **JS heap: within budget.**
  - It peaks at 170 MB at the busy spot (179 MB under load), against a budget of 300 MB.
  - It is 77 MB in smoke.
- **Bytes: `npm run budgets` passes with Pacha baked, before and after P5b.**
  - Two budgets are close to their limits (see the byte table).
- **Draw calls: over the 200 budget in Bellmere, and nowhere else.**
  - At the market with the caps full: 245 on medium and 269 on high. Low is within budget at 177.
  - The market as it is, without the fill: 231 on medium and 246 on high.
  - Four Bellmere camps are over on high, at 203 to 306 depending on which way the camera faces.
  - The cause, camp by camp: about 30 prop kinds drawn in two or three detail sets each (60 to 84 draws), the bell yard's quest objects (up to 61), and the player's staff (20). See "Why the four Bellmere camps are over 200".
  - No contained fix gets all four under 200, so the fixes are follow-ups.
  - Every other region's camps are within 200. Pacha's worst camp is 117.
- **One fix in this branch: each placeholder monster is now one draw.**
  - The Pacha creatures' placeholder bodies drew one mesh per primitive part, 2 to 11 of them.
  - At the market that cost 50 draws; it now costs 8.
- **Not fixed here.** The rest of Bellmere's excess is its props' variety, its quest objects and their shadows, and the player's staff. Those are follow-ups 1 and 2.

## The budgets measured against

| Metric | Budget | Source |
|---|---|---|
| Frame time | The 30 fps floor (33.3 ms), held at p95. The first-area plan's target in the village is 60 fps (16.7 ms). | Hosting targets; first-area plan §3.5 |
| Long tasks in play | None repeated over 50 ms (smoke's rule: the worst ≤ 50 ms, or at most 2) | First-area plan §3.5; `tests/e2e/smoke.mjs` |
| Draw calls, main + shadow pass | ≤ 200 (target 150) | First-area plan §3.5; `camps.mjs`, `pacha.mjs`, `world.mjs` |
| JS heap | ≤ 300 MB, flat | First-area plan §3.5 |
| Bytes | Each cell ≤ 120 KB, each region ≤ 30 MiB, the critical path ≤ 6 MiB, and the deferred chunks as `scripts/check-budgets.mjs` lists them | Pacha plan, Global Constraints; `npm run budgets` |

## The machine, and how quiet it was

- **Machine:**
  - Apple M5 Pro with 48 GB, macOS 26.4.
  - Chrome for Testing from Playwright 1.63, in a visible window (`SMOKE_STRICT_LONGTASKS=1`), drawing through ANGLE on Metal.
  - A 1280×720 page at a device scale factor of 2 (a Retina laptop). Each quality's pixel ratio is applied: 1, 1.5 and 2.
  - The display runs at 120 Hz, which is why the p50 is 8.3 ms.
- **The target is slower.** The first-area plan's target is a mid-range laptop (Iris Xe or M1 base, 1080p). These frame times show the game holds the floor on a fast machine. They don't prove it holds on the target. Draw calls, heap and bytes don't depend on the machine.
- **How quiet it was.** There are two sets of numbers, and the tables below show the quiet set.
  - **Quiet set (14:02–14:04).** No other test, Vite or Playwright process was running; I checked with `ps` before and after. The load average was 3.1 to 4.2. The one busy process was the owner's Spotify renderer, at about 110% of one core.
  - **Loaded set (12:48–12:50), kept for comparison.** The Q1 balance session's full headless `npm run test:e2e` was running: SwiftShader on the CPU, about 600% CPU, with load averages of 19 to 27. The GPU itself was free.
  - Under that load the busy spot's p95 was 16.7–16.9 ms and the worst frame 18.7 ms. That is one frame in twenty taking two refreshes. Still no frame was over the floor, and there were no long tasks.
  - Draw calls and the heap were the same in both sets, within a few draws and a few MB.

## Smoke, on low, medium and high

Command: `SMOKE_STRICT_LONGTASKS=1 SMOKE_QUALITY=<q> SMOKE_DSF=2 node tests/e2e/smoke.mjs`. The figures are over smoke's gameplay window on the training yard: moving, jumping and the heavy clip, about 200 frames.

| Quality | p50 | p95 | Worst | Over 33.3 ms | Long tasks | Draw calls (max) | JS heap (max) | Result |
|---|---|---|---|---|---|---|---|---|
| Low | 8.3 ms | 9.9 ms | 10.4 ms | 0 | None repeated | 36 (no shadows) | 77 MB | All checks pass |
| Medium | 8.3 ms | 10.2 ms | 10.4 ms | 0 | None repeated | 78 | 77 MB | All checks pass |
| High | 8.3 ms | 9.9 ms | 10.3 ms | 0 | None repeated | 78 | 77 MB | All checks pass |

Strict mode at 120 Hz turned up two problems in the smoke script itself. Both are also on main.

- **"R3 locks on to a wave enemy" failed on every quality. Fixed in the test.**
  - The step that turns the camera at an enemy before R3 allowed at most 60 steps of 2 frames.
  - At 120 Hz that is about a second of stick, too short to turn round, so it gave up 1.4 rad off.
  - It now allows up to 300 steps and stops as soon as it is on target. A software GPU still gets there in a few steps, so CI is no slower.
- **"RB press → command in ≤ 1 frame" failed once in four runs, as 2 frames. Left as it is.**
  - The M1a gate counts rendered frames, but the sim ticks at 60 Hz.
  - At 120 Hz a press can land on a frame that runs no tick, so it reads as 2 frames while still inside one 16.7 ms tick.
  - That gate is the owner's to change, so I left it. See follow-up 3.

## The busiest spot: the Bellmere market, every cap full

Command: `SMOKE_STRICT_LONGTASKS=1 npm run test:e2e:busy` (`tests/e2e/busy.mjs`, new).

The market alone fills no cap: it has 7 crowd figures, 5 pigeons and 3 swifts. The run adds render-only life round the town start (760, 224) through the dev server's own modules, and changes nothing in the game:

- crowd spots of all ten types;
- swift, owl and heron flights;
- two each of ten of the expansion's animal species.

Ten types and ten species is also the most instanced draws they can cost. The run checks that every cap is full, then walks a slow circle on the left stick for 20 s while the right stick pans the camera.

| Quality | Pixel ratio | Crowd | Animals | Insects and birds | Frames | p50 | p95 | p99 | Worst | Over 33.3 ms | Long tasks | Draw calls p50 / max | JS heap (MB) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Low | 1 | 6/6 | 8/8 | 3/3 | 2400 | 8.3 ms | 10.0 ms | 10.3 ms | 10.4 ms | 0 | 0 | 129 / **177** | 118 → 152 (max 153) |
| Medium | 1.5 | 12/12 | 14/14 | 5/5 | 2400 | 8.3 ms | 9.9 ms | 10.3 ms | 10.4 ms | 0 | 0 | 191 / **245** | 126 → 146 (max 158) |
| High | 2 | 20/20 | 20/20 | 8/8 | 2400 | 8.3 ms | 9.8 ms | 10.3 ms | 10.4 ms | 0 | 0 | 211 / **269** | 124 → 146 (max 170) |

- Every frame came at the display's 120 Hz.
- The shadow pass costs up to 55 of those draws on medium and high; low draws no shadows.
- The heap rises and falls with garbage collection and stays far under 300 MB.

The loaded set, with frame times in ms:

| Quality | p50 | p95 | Worst | Draw calls max | Heap max |
|---|---|---|---|---|---|
| Low | 8.3 | 16.7 | 18.6 | 177 | 179 MB |
| Medium | 8.4 | 16.8 | 18.3 | 245 | 162 MB |
| High | 8.4 | 16.9 | 18.7 | 269 | 166 MB |

The market as it is, with `BUSY_FILL=0`:

| Quality | Draw calls p50 / max |
|---|---|
| Low | 117 / 167 |
| Medium | 170 / 231 |
| High | 183 / 246 |

So filling the caps adds about 20 draws on high. The market is over budget on medium and high without it.

### Where the market's draws go

This is one frame on high with the caps full, 270 draws (the script prints this table for each quality):

| Draws | What |
|---|---|
| 68 + 15 shadow | The baked props: houses, stalls, lamps |
| 30 + 15 shadow + 9 glints | Bellmere's quest objects round the bell yard: three bells (`great_bell_new`, `great_bell_true`, P5b's `pip_echo_bell`), bellows, the mould, the bell frame, crates, a nest, the shrine and a portal. Each is a greybox view of 2 to 5 meshes, plus its hint glint. |
| 21 | Terrain |
| 21 | Wildlife: 9 animal species and the GLB birds |
| 13 + 13 shadow | The player, whose staff is 11 meshes |
| 12 | Horizon |
| 9 | Crowd: one instanced draw per type |
| 7 + 5 shadow + 6 tags | Villagers |
| 5 + 3 shadow | Placeholder monsters, after the fix below |
| 18 | Water, grass, other enemies and the rest |

The crowd and animal caps cost 18 draws at most, because they are instanced. The excess is Bellmere's density of quest objects and props.

## Draw calls in every region's camps

Command: `SMOKE_STRICT_LONGTASKS=1 npm run test:e2e:camps-all` (`tests/e2e/camps-all.mjs`, new), on high.

- It visits all 119 camps the sim spawns once the expansion has registered. No camp lives only in a dream.
- The player stands 14 m south of each camp's centre, as in `camps.mjs`, and the worst of 30 frames counts.
- Each camp's region comes from the baked regions' bounds.

| Region | Camps | Median | Worst (after P5b) | Over 200 |
|---|---|---|---|---|
| sproutvale | 30 | 141 | 188 (salvage_yard, shadow 29) | 0 |
| town (Bellmere) | 15 | 174 | **306** (bell_canal_steps, shadow 58) | **4** |
| zen (Maple Terraces) | 10 | 150 | 198 (maple_koi_pond, shadow 36) | 0 |
| river (Willowrun) | 16 | 149 | 166 (willow_ford, shadow 24) | 0 |
| waterfalls (Veilfalls) | 3 | 88 | 109 (mix_veilfalls_basin, shadow 25) | 0 |
| mountains (Frostspine) | 14 | 96 | 116 (frost_choir, shadow 19) | 0 |
| rootdeep | 16 | 55 | 81 (rd_vault, shadow 0) | 0 |
| pacha | 15 | 94 | 116 (pacha_camp_glade_puffcaps, shadow 26) | 0 |

Over 200, shown as before P5b → after P5b:

| Camp | Draw calls |
|---|---|
| `bell_canal_steps` | 295 → 306 |
| `bell_tower_nest` | 283 → 291 |
| `bell_market_flock` | 239 → 248 |
| `bell_hush_lair` | 199 → 203 |

Within 15 of the line: `maple_koi_pond` 198, `bramble_bellmere` 194, `salvage_yard` 188, `salvage_east` 187, `orchard_barn_path` 185.

- P5b moved Bellmere by up to +11. That is `pip_echo_bell` at (786, 248), a few steps from `bell_canal_steps`.
- Every other camp moved by 0 ± a few draws.
- P5b's Ley Stones stand far from every busy spot. The nearest to the market is about 200 m away, at (920, 78).

## `npm run budgets` with Pacha baked

- `npm run bake:world -- pacha` wrote 290 files, identical to the committed ones, before and after P5b.
- As the bake does, it deleted `map.webp`, which was restored with `git checkout -- public/world/pacha/map.webp`.
- `bake:world -- pacha --check` and `bake:world -- rootdeep --check` both report up to date.
- Then `npm run build` and `npm run budgets`, after P5b. Every budget passes:

| Budget | Measured | Limit | Headroom |
|---|---|---|---|
| Title shell (gzip) | 12 KiB | 150 KiB | |
| Deferred wildlife (`AmbientLife-*`, gzip) | 7,690 B | 8,192 B | **502 B** |
| Deferred game menu | 10 KiB | 14 KiB | |
| Deferred world views | 17 KiB | 24 KiB | |
| Deferred hub feedback | 19 KiB | 24 KiB | |
| Deferred expansion placeholders | 9 KiB | 16 KiB | |
| Deferred expansion content | 69 KiB (63 before P5b) | 128 KiB | |
| Critical to playable: wizard | 6008 KiB | 6144 KiB | 136 KiB |
| Critical to playable: soldier | 6026 KiB | 6144 KiB | 118 KiB |
| Critical to playable: pepe_warrior | 6124 KiB | 6144 KiB | **20 KiB** |
| Critical to playable: pepe | 5991 KiB | 6144 KiB | 153 KiB |
| Region pacha | 3781 KiB | 30 MiB | |
| Largest region (river) | 6934 KiB | 30 MiB | |
| Largest cell (river 9,10) | 30.6 KB | 120 KB | |

- Pacha's largest cell is 25.7 KiB, and its horizon is 106.8 KiB.
- The wildlife chunk and the Pepe warrior's critical path are the two near their limits. Neither changed in this pass.
## Why the four Bellmere camps are over 200

Each camp below was measured on high, without the fill, standing 14 m south of the camp's centre. The draws are counted by what drew them (`BUSY_FILL=0 BUSY_AT=x,z BUSY_QUALITY=high BUSY_DETAIL=props npm run test:e2e:busy`).

- **The count depends on which way the camera faces, not on the moment.**
  - Over 5 s (600 frames) at each camp it stays within about 10 draws. Arriving adds no spike.
  - Facing changes it by up to 70. `bell_canal_steps` is 235 facing the camera's default way, 263 to 270 after arriving from the camp before it, and 306 in the full camps-all run.
  - So the camps-all numbers above are one facing each, not a worst case.

| Camp (spot) | Range seen | One frame | Props: kinds, sets, draws | Player | Quest objects | Ground and sky | Monsters and villagers | Other |
|---|---|---|---|---|---|---|---|---|
| `bell_canal_steps` (793, 234) | 235–306 | 235 | 31 kinds in 61 sets: 69 + 13 shadow = 82 | 26 | **61**: 3 levers 25, chests 18, tomes 14, shrine 3, portal 1 | 42 | 19 | 5 |
| `bell_tower_nest` (779, 259) | 236–291 | 236 | 32 kinds in 59 sets: 67 + 13 = 80 | 26 | **52**: tomes 18, lever 13, chest 11, shrine 9, portal 1 | 43 | 30 (12 placeholder enemies + 6 shadow) | 5 |
| `bell_market_flock` (772, 170) | 172–248 | 198 | 29 kinds in 62 sets: 70 + 14 = 84 | 26 | 24 | 36 | 23 | 5 |
| `bell_hush_lair` (790, 338) | 153–203 | 153 | 26 kinds in 46 sets: 50 + 11 = 61 | 26 | 7 (shadows only) | 40 | 14 | 5 |

- **Props** (about 80 at the three bell-yard camps) are the largest share, and the cause is variety, not count.
  - The instancer already draws every prop of one kind in one call (`src/world/PropInstancer.ts`).
  - Bellmere packs about 30 kinds into view: five house models in two variants each, lamps, stalls, planters, the canal wall, the bridge, the clock tower and more.
  - Most kinds are drawn in two or three level-of-detail sets at once (`near`, `hd`, `far`), because the cells round the player sit at different distances. That doubles the count.
- **The player** is 26 draws everywhere: 13 in each pass, 11 of them the staff (follow-up 2).
- **Quest objects** make the difference between the camps.
  - The canal steps and the tower nest stand by the bell yard's levers, tomes, chests and shrine.
  - Each is a greybox view of 2 to 5 meshes (`src/render/views/RpgViews.ts`). Every mesh casts a shadow, and each object has a glint or name tag sprite.
  - A lever is 3 meshes, 3 shadows and a glint: 7 draws.
- **Ground and sky** (terrain, horizon, water, grass) is about 40 at each camp, as elsewhere.

### No contained fix gets them under 200

The contained fixes, and about what each would save:

| Fix | Canal steps | Tower nest | Market flock | Hush lair |
|---|---|---|---|---|
| Merge the staff at load (follow-up 2) | −20 | −20 | −20 | −20 |
| Merge each quest object's static meshes, and stop small parts casting shadows (follow-up 1) | about −30 | about −25 | about −8 | about −5 |
| **Worst seen, after both** | **about 256** | **about 246** | **about 220** | **about 178** |

- Even with both, three of the four stay over 200 in their worst facing.
- What is left is the props' 60 to 84 draws. Bringing those down is a change to how Bellmere's props are drawn, not a merge:
  - fewer level-of-detail sets drawn at once;
  - fewer kinds in the town, or kinds that share one model;
  - or the town kit merged per cell at bake time, or drawn as one batched mesh.
- So both fixes are follow-ups (1 and 2), not part of this branch.

- This branch's one code change adds a few hundred bytes to the App chunk. BufferGeometryUtils is already in the three.js chunk.

## What was over, and what changed

- **Fixed: placeholder monsters drew one mesh per part.**
  - `buildPlaceholderMonster` (`src/render/views/PlaceholderMonsterView.ts`) built each creature from 2 to 11 primitive meshes sharing one material. A serpent was 11, so 22 draws with its shadow.
  - The parts are now baked into one geometry, and a dream creature's 7 motes into one more. The parts keep the same positions, the same fit to the body height and the same material.
  - Each creature is now one draw a pass.
  - At the market on high this took the placeholder monsters from 50 draws (34 + 16 shadow) to 8, and the frame from about 280 to about 240.
  - `tests/render/placeholder-monster.test.ts` checks one mesh per body, and one more for motes.
- **Fixed in the test: smoke's lock-on step at 120 Hz.** See the smoke section.
- **Fixed in the runs: the data epoch.** On a fresh profile the game wipes `sow.settings` unless `sow.epoch` is current. A script that sets a quality must set the epoch too. The new runs and `SMOKE_QUALITY` do.
- **Still over: Bellmere on medium and high.** It is 230 to 306 draws at the market and its four bell-yard camps, against 200. The contained fixes would save 25 to 50 at each camp, not enough (see "No contained fix gets them under 200"). They are follow-ups 1 and 2.

## Follow-ups

1. **Bellmere's draw calls** (the four camps, by cause, are in "Why the four Bellmere camps are over 200").
   - Contained part: the greybox object views (`objectView` and the chest and shrine views in `src/render/views/RpgViews.ts`) are 2 to 5 meshes each, every one casting a shadow, plus a sprite.
     - Merge each view's static meshes into one, keeping a lever's arm, a chest's lid and a tome's book apart. Use vertex colours (the file's `tinted`) where the parts' materials differ.
     - Stop small parts (knobs, bands, pages) casting shadows.
     - Together about 30 draws at the canal steps and 25 at the tower nest.
   - The three great bells side by side (`great_bell_new`, `great_bell_true`, `pip_echo_bell`) could share one view, or show only the one the quest wants. That is a content call.
   - The larger part is the props, 60 to 84 draws: about 30 kinds, most in two or three detail sets at once. Getting under 200 needs a change to how the town's props are drawn (fewer detail sets at once, fewer or shared kinds, or the town kit merged per cell at bake time). That is a world-rendering task, best with the owner's say on how the town should look.
2. **The player's staff is 11 meshes,** so 26 draws a frame with its shadow, everywhere.
   - Merging the staff's static meshes at load would save about 20 draws in every scene.
   - It has to keep `socket_staff` and `tintStaff` working, and never run `gltf-transform optimize` on `player.glb` (AGENTS.md).
3. **Smoke's input-latency gate counts rendered frames.**
   - At 120 Hz or more it can read 2 frames for a press that is inside one sim tick.
   - Counting it in ticks, or in milliseconds at 16.7 ms, would make the strict run reliable on fast displays.
   - It is an M1a acceptance gate, so the change is the owner's call.
4. **Measure on the target laptop** (Iris Xe or M1 base) with `npm run test:e2e:busy`, on a quiet machine.
   - The M5 Pro holds 120 fps at the busy spot, so the headroom here is large.
   - Bellmere's 270 draws are where a slower GPU would feel it first.
5. **Headroom watch.**
   - The wildlife chunk has 502 B left.
   - The Pepe warrior's critical path has 20 KiB left.
   - Five camps are within 15 draws of 200.

## Running these again

```bash
SMOKE_STRICT_LONGTASKS=1 SMOKE_QUALITY=low SMOKE_DSF=2 node tests/e2e/smoke.mjs
SMOKE_STRICT_LONGTASKS=1 npm run test:e2e:busy
SMOKE_STRICT_LONGTASKS=1 npm run test:e2e:camps-all
npm run bake:world -- pacha && git checkout -- public/world/pacha/map.webp && npm run build && npm run budgets
```

- **`busy.mjs` options:**
  - `BUSY_QUALITY=high`, or a comma list;
  - `BUSY_SECONDS`;
  - `BUSY_FILL=0`, the market as it is;
  - `BUSY_AT=x,z`, another spot;
  - `BUSY_DSF`, which defaults to 2;
  - `BUSY_DETAIL=props` (or another world group), which lists that group's draws one by one;
  - `--shots dir` and `--json file`.
- **`camps-all.mjs`** takes `CAMPS_QUALITY` and `--json file`.
- **Neither is in `test:e2e` or CI, for three reasons:**
  - On a software GPU a frame takes about 0.6 s, so the busy run takes minutes per quality and says nothing about frame time.
  - The every-camp run takes about an hour there.
  - Both fail today on Bellmere's draw calls.
- Run them by hand on a quiet machine with a GPU, like `test:e2e:camera`.
