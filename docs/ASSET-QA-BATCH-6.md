# Asset QA: batch 6 (side villagers)

Batch 6 replaces the greybox villager (a robed capsule and a head) on the 22 most visible side
villagers in [MISSING-MODELS.md](MISSING-MODELS.md): the quest-givers first, then the people who
live in Sproutvale, Bellmere and Pacha's Spellcourt. The Echo of Pip gets a model too, at no cost.
That makes 23 villagers drawn as rigged models, with `idle` and `walk` on each.

## How they were made

The same pipeline as [batch 5](ASSET-QA-BATCH-5.md#how-they-were-made), villager settings:

1. **Concept**: Higgsfield image (`auto`, 2K), one variant each, a T-pose briefed from the
   villager's dialogue, role and the HD brief's size column.
2. **Mesh**: Higgsfield `tripo_h3_1_image_to_3d`, standard, textured, no PBR, face limit 10,000,
   one job each. No `3d_rigging`.
3. **Rig and clips**: headless Blender, [`art/tools/batch5_creature.py`](../art/tools/batch5_creature.py)
   `--profile biped --npc`: the 20-bone biped rig placed from the mesh's own shape, with small
   `idle` and `walk` movements keyed on it.
4. **Compression**: [`art/tools/batch5-glb.mjs`](../art/tools/batch5-glb.mjs): resample, prune,
   512 WebP textures and meshopt.

The raw concepts, meshes, logs and Blender walk renders are kept outside the repo, in
`~/games/.asset-raw/sproto-open-world/` (`concepts6/`, `raw3d/`, `proc/`, `qa/b6/`).

## How the game uses them

- **No content changed.** Every one of these villagers already named `npc_<id>` as its model;
  with no manifest entry, `NpcView` drew the greybox. Batch 6 adds the 23 `npc_<id>` entries to
  `MODELS` in `src/assets/manifest.ts`, with `STORY_NPC_CLIPS` (`idle`, `walk`).
- `NpcView` scales each model from its modelled height (`fitHeight`) to the def's body height,
  loops `idle`, and loops `walk` while the villager moves along its route.
- **The Echo of Pip** uses Pip's model (`npc_pip.glb`), tinted bronze through
  `NPC_TINTS.npc_echo_of_pip` (`0xd08a4a`) in `src/render/views/RpgViews.ts`, as the Pacha HD brief
  asks. The brief also wants it see-through; `NpcView` has no translucent material yet (see Owner
  decisions).
- **Culling (a code fix, `cullVillager` in `src/render/views/RpgViews.ts`)**: see
  [Draw calls](#draw-calls) below.
- **`scripts/check-assets.mjs`** tracks the 22 new files as this repo's own (`BATCH6_NPCS`),
  requires `idle` and `walk` on each, and holds them to the `npcs/` cap (22,000 triangles).
- **`docs/art/PLACEHOLDERS.md`** (regenerated with `npm run assets:placeholders`): characters
  43 → 20, total 325 → 302.

## Results

PASS means the file passes `check:assets`, its `walk` was rendered in Blender from three sides
(front, side, back, three frames each), and the game drew it as a skinned `NpcView` with the
file's own body mesh. "Height" is the height it was modelled at; the game scales it to the def's
body height.

| Villager | Where | Why it was picked | Status | Height | Triangles | KiB |
|---|---|---|---|---:|---:|---:|
| `npc_cook_pottage` | Frostspine, Tarnhollow | gives "Firewood for Tarnhollow" | PASS | 1.5 m | 9,998 | 150 |
| `npc_easel` | the Veilfalls, stair top | gives "The Painter's Pigment" | PASS | 1.7 m | 9,708 | 144 |
| `npc_fennel` | Pacha, the wandwright's workshop | gives "Lost Pages"; a merchant | PASS | 1.6 m | 9,986 | 156 |
| `npc_ferryman_lute` | Willowrun | gives "The Ferryman's Toll" | PASS | 1.8 m | 9,952 | 157 |
| `npc_gardener_bonsai` | Maple, the bamboo garden | gives "Bonsai's Bamboo" | PASS | 1.4 m | 9,888 | 145 |
| `npc_master_still` | Maple, the shrine gate | gives "The Still Mind" | PASS | 2.0 m | 9,810 | 152 |
| `npc_sergeant_brass` | Bellmere, the keep road | gives "The Keep's Watch" | PASS | 1.9 m | 9,882 | 154 |
| `npc_shepherd_bo` | Willowrun pastures | gives "Bo's Flock" | PASS | 1.6 m | 9,732 | 140 |
| `npc_splash` | the Veilfalls, amphitheatre shelf | gives "The Diver's Ring" | PASS | 1.8 m | 9,998 | 149 |
| `npc_wick` | the Rootdeep, Lantern Hall shrine | Rootdeep's resident with dialogue | PASS | 1.85 m | 9,906 | 150 |
| `npc_dill` | Sproutvale, the well | the starting village | PASS | 1.1 m | 9,794 | 140 |
| `npc_bean` | Sproutvale, the well | the starting village | PASS | 1.1 m | 9,738 | 140 |
| `npc_baker_rye` | Sproutvale, the bakery | the starting village | PASS | 1.85 m | 9,810 | 143 |
| `npc_postie_clover` | Sproutvale ↔ Bellmere | travels between towns | PASS | 1.7 m | 9,798 | 156 |
| `npc_mags_pedlar` | Sproutvale, Bellmere, Willowrun | travelling merchant | PASS | 1.7 m | 9,974 | 161 |
| `npc_bard_tamberly` | Sproutvale and six stops | travels the most | PASS | 1.75 m | 9,910 | 154 |
| `npc_fizz` | Pacha, the Spellcourt | an apprentice beside the lessons | PASS | 1.6 m | 9,998 | 160 |
| `npc_mira` | Pacha, the Spellcourt | an apprentice beside the lessons | PASS | 1.6 m | 9,850 | 161 |
| `npc_spud` | Pacha, the Spellcourt | an apprentice beside the lessons | PASS | 1.5 m | 9,864 | 157 |
| `npc_lark_busker` | Bellmere market square | the busiest town | PASS | 1.7 m | 9,594 | 159 |
| `npc_sweeper_tib` | Bellmere market square | the busiest town | PASS | 1.4 m | 9,990 | 142 |
| `npc_coral_fishmonger` | Bellmere, the harbour lane | the busiest town | PASS | 1.8 m | 9,724 | 149 |
| `npc_echo_of_pip` | Pacha | gives "Pip's Echo"; Pip's model, bronze | PASS | 1.3 m | 9,626 (Pip's) | — |

In the game, every one drew as `NpcView` with one skinned mesh, the file's body (the triangle
count above) plus the 920-triangle name tag. Clips were read on a sample: Cook Pottage, Easel,
Fennel, Ferryman Lute, the Echo of Pip, Fizz and Mira were playing `idle` while they stood, and
Spud was playing `walk` along his route. No console errors.

## Draw calls

The first e2e run failed one check: at the `orchard_barn_path` camp, 60 m west of the Sproutvale
well, `camps.mjs` measured 209 draw calls against its budget of 200. Batch 5's base had measured
exactly 200 there.

The cause was not the models themselves (each is one mesh and one material, like the greybox).
`prepareRig` (`src/assets/rig.ts`) turns frustum culling off for every skinned mesh, because a
fighter's clips swing limbs far outside the bind pose. So each loaded villager model was drawn
in the main pass and the shadow pass every frame, even out of view, where the greybox it replaced
had been culled. Logging the renderer's draws at the camp showed all six Sproutvale villagers
drawn twice each, though only one was on screen.

The fix is in `NpcView` only: once the model is posed, `cullVillager` gives each skinned mesh a
sphere taken from its posed mesh, padded (×1.3 + 0.25 m), and turns culling back on. A villager
only idles and walks, so the padded sphere covers it. Fighters, bosses and the player are not
touched.

| At `orchard_barn_path` (dev build) | Draw calls |
|---|---:|
| Batch 6 models, before the fix | 157 |
| The same villagers as greyboxes | 145 |
| Batch 6 models, after the fix | 128 |

The drop is larger than batch 6's share, because every loaded villager model is now culled
(batch 5's story villagers and the older imported villagers too). In view, the models still draw
in both passes. Villagers just out of view still cast their shadows into it.
`tests/render/villagerCull.test.ts` covers the bounds and the culling.

## Screenshots

Taken in a dev build (`?god=1&localsave=0`, on a separate QA origin so no save was touched), at
800×600, with the camera turned toward each villager and the player standing aside for scale.
Folder: [`qa/2026-12-14-batch6-villagers/`](qa/2026-12-14-batch6-villagers/).

Wick's shot is dark because he stands in the Rootdeep's cave, lit only by its lanterns. Bean,
Spud and Dill play tag or pace, so they are caught side-on or from behind.

### Quest-givers

![Cook Pottage](qa/2026-12-14-batch6-villagers/npc_cook_pottage.jpg)
![Easel](qa/2026-12-14-batch6-villagers/npc_easel.jpg)
![Wandwright Fennel](qa/2026-12-14-batch6-villagers/npc_fennel.jpg)
![Ferryman Lute](qa/2026-12-14-batch6-villagers/npc_ferryman_lute.jpg)
![Gardener Bonsai](qa/2026-12-14-batch6-villagers/npc_gardener_bonsai.jpg)
![Master Still](qa/2026-12-14-batch6-villagers/npc_master_still.jpg)
![Sergeant Brass](qa/2026-12-14-batch6-villagers/npc_sergeant_brass.jpg)
![Shepherd Bo](qa/2026-12-14-batch6-villagers/npc_shepherd_bo.jpg)
![Splash](qa/2026-12-14-batch6-villagers/npc_splash.jpg)
![Wick](qa/2026-12-14-batch6-villagers/npc_wick.jpg)
![The Echo of Pip](qa/2026-12-14-batch6-villagers/npc_echo_of_pip.jpg)

### Sproutvale and the travellers

![Dill](qa/2026-12-14-batch6-villagers/npc_dill.jpg)
![Bean](qa/2026-12-14-batch6-villagers/npc_bean.jpg)
![Baker Rye](qa/2026-12-14-batch6-villagers/npc_baker_rye.jpg)
![Postie Clover](qa/2026-12-14-batch6-villagers/npc_postie_clover.jpg)
![Mags](qa/2026-12-14-batch6-villagers/npc_mags_pedlar.jpg)
![Bard Tamberly](qa/2026-12-14-batch6-villagers/npc_bard_tamberly.jpg)

### Pacha's apprentices

![Fizz](qa/2026-12-14-batch6-villagers/npc_fizz.jpg)
![Mira](qa/2026-12-14-batch6-villagers/npc_mira.jpg)
![Spud](qa/2026-12-14-batch6-villagers/npc_spud.jpg)

### Bellmere

![Lark](qa/2026-12-14-batch6-villagers/npc_lark_busker.jpg)
![Sweeper Tib](qa/2026-12-14-batch6-villagers/npc_sweeper_tib.jpg)
![Coral](qa/2026-12-14-batch6-villagers/npc_coral_fishmonger.jpg)

## Credits

Everything was generated on Higgsfield and logged in `~/games/.asset-ledger.csv`, one row per job.

| Step | Jobs | Credits |
|---|---:|---:|
| Concept images (2 each) | 22 | 44 |
| H3.1 meshes (9 each) | 22 | 198 |
| **Total** | | **242** |

The balance went from 549.5 to 307.5 and never below the 300 floor. No Tripo credits were used,
and no job failed. Eighteen of the mesh jobs were submitted from the parent session ("Missing game
assets"), where the owner approved them directly; this session's permission check had declined
them. They used the same settings and concepts, and are logged the same way.

## Parked

The 300 floor leaves no room for more. These villagers still draw as the greybox (about 11
credits each: concept and mesh):

| Villager | Where |
|---|---|
| `npc_ferro_boatman`, `npc_fisher_reed`, `npc_dock_kid_a`, `npc_dock_kid_b`, `npc_suds` | Bellmere and its harbour |
| `npc_miss_quill`, `npc_honey_pepe`, `npc_tuck` | Sproutvale and Willowrun |
| `npc_brushwell`, `npc_brother_rake`, `npc_pilgrim_sage` | Maple |
| `npc_herder_brindle`, `npc_old_rook`, `npc_ice_fisher_a`, `npc_ice_fisher_b` | Frostspine |
| `npc_knotwell`, `npc_old_murmur` | the Veilfalls |
| `npc_truffle` | the Rootdeep |
| `npc_talking_mushrooms` | Pacha; a ring of mushrooms, not a biped (a prop mesh, no rig) |
| `npc_nobu` | not touched, by the owner's call (batch 5 decision 2) |

## Owner decisions

1. **The Echo of Pip's translucency**: the HD brief wants it see-through. `NpcView` would need a
   per-key opacity (like `NPC_TINTS`). A small code change; not done here, since this batch is
   assets only.
2. **The parked villagers**: fund a batch 7 (about 200 credits for the 18 bipeds), and in what
   order?
3. **Height drift**: most life-pack residents have a 1.8 m body in content, though their HD sizes
   differ (Sweeper Tib 1.4 m, Postie Clover 1.7 m). The game draws them at the content height.
   Bring the bodies to the HD sizes?

## Checks

Run on `claude/batch6-villagers` at `af91546` (the culling fix), on this machine, with headless
Chromium on the software GPU.

| Check | Result |
|---|---|
| `npm run lint` | pass |
| `npm run typecheck` | pass |
| `npm run check:assets` | pass (22 batch 6 ids in `BATCH6_NPCS`) |
| `npm run gen:moves -- --check` | pass |
| `npm run gen:sounds -- --check` | pass |
| `npm run bake:world -- rootdeep --check` | pass |
| `npm run build` | pass |
| `npm run budgets` | pass; critical to playable: wizard 6016, soldier 6034, pepe_warrior 6132, pepe 5999 KiB (budget 6144) |
| `npm test` | pass: 268 files, 3,327 tests |
| `npm run test:world` | pass: 17 files, 136 tests |
| `npm run test:e2e` (21 suites) | pass, see below |

The first e2e run, before the fix, failed `camps` at `orchard_barn_path` (209 draw calls,
budget 200; see Draw calls). After the fix it passed there at 183.

On the rerun, 18 suites passed in the full loop: smoke, camps, loading, mount, find-quest,
rootdeep, unification, guns, edge-warden, dungeon, expansion-retry, lazy-import, willowrun,
frostspine, dream, life, dreamersPath and pacha. `maple`, `bellmere` and `secrets` failed with
"Execution context was destroyed" or a 180 s `waitForFunction` timeout, at unrelated steps (a
talk, a market wait, a shrine's Wake menu). Another session's e2e run was going at the same time
on the same machine (load average about 33 on 18 cores; `dream` took 10 hours). Run again one at
a time once the machine was quiet, all three passed: maple (955 s), bellmere (951 s) and secrets
(676 s).

Not run: `npm run test:e2e:camera`, `test:e2e:busy`, `test:e2e:camps-all` and
`test:e2e:playthrough` (by hand on a GPU, per AGENTS.md).
