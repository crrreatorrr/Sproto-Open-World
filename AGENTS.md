# Sproto Open World

A 3D open-world action RPG for the browser: melee (staff) and magic combat, quests and bosses,
single player first with co-op planned. Three.js, Rapier, TypeScript and Vite. The plan is
`docs/plans/2026-11-17-first-area-plan.md`; `README.md` covers running it and the controls.

## Rules

- `src/sim` and `src/content` are pure: no `three`, DOM, `Math.random`, `Date.now`,
  `performance.now`, storage or timers. Rapier is imported only under `src/sim/physics`. Render,
  camera and UI see the sim only through `ReadonlySimView` and change it only by sending commands.
  `tests/architecture.test.ts` enforces this.
- Generated files are never edited by hand: `src/content/generated/*` (run `npm run gen:moves`),
  `public/assets/models/characters/player.glb` and `player.melee.json` (the art pipeline in
  `art/README.md`), and `public/assets/IMPORTED.json` (`npm run import:assets`).
- Never run `gltf-transform optimize` on `player.glb`: it strips the `socket_staff` node the staff
  mounts on. Use `art/tools/build-player-glb.mjs`.
- Assets come from the sibling repos through `tools/import-sibling-assets.mjs` and are committed.
  Nothing reads a sibling repo at run time.
- Gamepad support is first-class (owner): every menu works with a pad only, and the smoke test
  proves it. The one exception, by the owner's call, is the hub feedback window: keyboard only
  (N twice; no menu button, the pad does nothing while it is open).
- The whole game is playable by touch too. A new action needs a button in `src/ui/touch` (it holds the
  action's binding from `src/input/bindings.ts`), at least 44 px and clear of the notch, and a new menu
  must work with taps alone. `npm run test:e2e:touch` proves it (below).
- What an account wears from other games (`src/hub/items.ts`, `src/render/looks`) is drawn only: never
  in `src/sim`, a command or the save. `tests/render/hubLooks.test.ts` hashes a run and a fight with and
  without it. The screen's name is `HUB_ITEMS_NAME` in `src/hub/config.ts`, and the items' names and
  words come from the hub's catalog.
- The other players (`src/net/presence`, `src/render/views/OtherPlayers.ts`) are a picture: never in
  `src/sim`, `src/content`, a command, the save or a reward. `tests/app/others.test.ts` runs App's own
  frames with and without them. They load by `import()` after Play (`App.loadOthers`), and only on a hub
  that has the room; without one the game asks for nothing. Waving at them and "Players nearby"
  (`src/app/greeting.ts`) are part of the same chunk; a user id is never shown or logged.
- The player's party (`src/app/party.ts`, `src/hub/party.ts`) has no room here: whoever comes with one
  plays their own run, and the other players' room has nothing to do with it. It loads by `import()` for a
  hub account with a live session. `App.partyFrame` tells it of every frame, trip or not, because its card
  waits for a quiet moment. `tests/app/party.test.ts` plays whole journeys on the SDK's mock hub.
- `vendor/hub-sdk` comes from `metaverse-hub`. Follow `vendor/hub-sdk/VENDOR.md` to update it, and
  never edit its files by hand. The game imports only the lean `/feedback`, `/core`, `/progress` and
  `/inventory` entries (`/progress` is `createProgressStore`, for the hub account's save in
  `src/save/slot.ts`; `/inventory` is the hub items and their goals), and `/realtime` by `import()` only
  (the line to the other players, in `src/hub/link.ts`) and `/social` (the party, in `src/hub/party.ts`),
  never the root entry. The SDK's mock hub (`/mock`)
  is for tests only: copy the SDK with it, and never import it in `src/`. `tests/architecture.test.ts`
  holds this.

## Checks

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run check:assets
npm run budgets
npm run gen:moves -- --check
npm run gen:sounds -- --check
npm run bake:world -- rootdeep --check
npm run test:e2e
```

`test:e2e` needs Playwright's Chromium (`npx playwright install chromium`). It boots the game in
headless Chromium and drives it with a simulated gamepad only. CI runs its first six tests side by
side, the camps in three parts. To run one part by hand: `node tests/e2e/camps.mjs --part 2/3`
(without `--part` it takes every camp). Headless Chromium (and CI) renders
on a software GPU, so long tasks during gameplay are reported there, not asserted. On a machine
with a GPU, `SMOKE_STRICT_LONGTASKS=1 npm run test:e2e` opens a visible window and asserts them. World tests are
off until the exhaustive world pass: `tests/world`, `tests/content/world-*` and
`tests/sim/riding-streaming.test.ts` are excluded in `vitest.config.ts`, and `tests/e2e/world.mjs`
(the Sproutvale laps and heap check) is out of `test:e2e` and CI. Run them by hand before a
world-streaming PR: `npm run test:world` runs the unit suites.

Sounds are listed in `art/audio/manifest/*.json` (one fragment per work package); `npm run gen:sounds`
writes `src/audio/generated/soundTable.ts` and `art/audio/sound_manifest.json` from them, so never edit
those two by hand. `npm run qa:audio` (by hand, needs ffmpeg) measures every file under
`public/assets/audio` into `docs/audio/qa-measure.json`, which `tests/audio/assetQa.test.ts` checks: run
it after adding or replacing a sound file.

`npm run test:e2e:camera` runs the player about Sproutvale with a staff and with a gun and fails on
any frame where the camera pops (feedback WORLD-0005). It measures frame to frame, so it needs even
frame times: run it by hand with `CAMERA_GPU=1` before a camera PR. It is not in `test:e2e` or CI.
`tests/camera/smoothness.test.ts` covers the same in `npm test`, at 60, 120 and 240 Hz.

`npm run test:e2e:touch` plays by touch alone on a phone-sized page, with several fingers at once:
the yard, the Soldier, the well and the bull in Sproutvale, every person and shrine in the eight districts,
every button of every weapon, every menu and the 1v1 arena. It measures the controls at six screen sizes
and hit-tests the menus' buttons at four. The seven parts are independent, so they can run at the same time.
It is not in `test:e2e` or CI: run it by hand before a PR that changes the controls, the HUD's layout, a menu
or a district's props
(`-- --only yard|gun|every|bull|towns|menu|arena`, `-- --gpu` for the machine's own GPU).

`node tests/e2e/graphics-cost.mjs` measures what the picture costs on a phone-sized screen, one thing at a
time, and the three qualities as shipped (`docs/qa/2026-12-23-phone-graphics.md`; `COST_ONLY=qualities` for
those alone). By hand: it needs a real GPU, and it measures rather than asserts.

`node tests/e2e/others.mjs` puts twelve pretended players into the running game, in the open valley and in
the Bellmere market, and checks how they stand, walk, ride and go and that the frame keeps to 200 draw
calls. By hand, before a PR that changes them or the painted crowd (`--gpu` for the machine's own GPU,
`--shots <folder>` for pictures). `node tests/e2e/greet.mjs` waves at such players and goes through
"Players nearby" by touch, pad and keys at five screen sizes (same options, and `--only 568x320`).
`node tests/e2e/party.mjs` does the same for a party that travels, on the SDK's mock hub (same options).

Two performance runs are by hand, not in `test:e2e` or CI (`docs/qa/2026-12-11-pacha-perf.md`).
`npm run test:e2e:busy` stands in the Bellmere market with every crowd and animal cap filled, on
low, medium and high, and reports frame time, long tasks, draw calls and the JS heap.
`npm run test:e2e:camps-all` holds every camp in every region to the 200 draw-call budget. Run both
with `SMOKE_STRICT_LONGTASKS=1` (a visible window on the GPU) on a quiet machine;
`SMOKE_QUALITY=low|medium|high` sets the smoke run's graphics quality (with `SMOKE_DSF=2` for a
Retina-scale page, where the qualities' pixel ratios differ).

The whole game is played as one save twice. `tests/sim/playthrough-*.test.ts` (in `npm test`)
plays it by commands as a Wizard and as the Soldier, from a new game to every quest done,
asserting each quest's rewards, the bag's cap and Mastery against the balance ledger, and saving
and loading at each act's end. `npm run test:e2e:playthrough` plays the same arc in one browser
page by the pad alone (talks, shops, shrine menus, the Gear and Map tabs, the Brick Phone), and
reloads the page and Continues from the game's own save after each of its six phases. It runs on
the machine's GPU and takes about 8 minutes as the Wizard and 9 as the Soldier (on SwiftShader,
`-- --software`, it takes hours), so it is not in `test:e2e` or CI: run it by hand before a PR
that changes quests, dialogue, menus or saves (`-- --class soldier` for the Soldier, `-- --from
<phase>` to start from the save a previous run kept, `-- --debug` to see every step).

## Working with other agents

Claude Code, Codex, Cursor and Grok Bot all work on this repo.

- Start each task on its own branch from the latest `main`, named `<agent>/<slug>`. Never push to
  `main`; open a pull request.
- Don't edit files that another active task is changing.
- Run the checks before opening a pull request, and report any you could not run.
- Review your own work before opening a pull request. No other agent has to review it.
