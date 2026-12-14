# Asset QA: batch 5 (missing models)

Batch 5 fills the most visible gaps in [MISSING-MODELS.md](MISSING-MODELS.md): every expansion boss,
every expansion creature and the fifteen story villagers who give quests. All of them were
placeholders before (a primitive shape, or the greybox villager). It adds 68 models, each
rigged and animated.

## How they were made

1. **Concept**: Higgsfield image (`auto`, 2K), one variant per asset, briefed from the creature's
   placeholder spec and its quest text.
2. **Mesh**: Higgsfield `tripo_h3_1_image_to_3d`, standard, textured, no PBR, one job per asset.
   The face limit was 16,000 for bosses, 10,000 for villagers and 8,000 for creatures.
3. **Rig and clips**: headless Blender, [`art/tools/batch5_creature.py`](../art/tools/batch5_creature.py):
   - It decimates the mesh to its budget, turns it to face +Z, scales it to its height, centres
     it and puts its feet at y = 0.
   - It builds one of five rigs from the mesh's own shape:
     - **biped**: 20 bones, Hips to Head, arms and legs, placed from the measured hands, shoulders,
       crotch and feet;
     - **quad**: 8 bones, with legs at the feet it finds;
     - **flyer**: 4 bones, the body and two wings;
     - **chain**: 4 bones up the body, for floaters, blobs, plants, crystals and serpents.
   - It keys small movements on every model: `idle, walk, run, hit, stun, defeat, jump, attack,
     slam, spell, charge` for creatures and bosses, and `idle, walk` for villagers.
4. **Compression**: [`art/tools/batch5-glb.mjs`](../art/tools/batch5-glb.mjs) resamples and prunes,
   then applies WebP textures (1024 for bosses, 512 for the rest) and meshopt. No sockets are
   involved, and `player.glb` is not touched.

The raw concepts, meshes, logs and turntable renders are kept outside the repo, in
`~/games/.asset-raw/sproto-open-world/`.

## How the game uses them

- **`src/content/creatureModels.ts`** maps each enemy id to its model. The five Sigil Constructs
  share `sigil_construct`, and the Rank Constructs share `rank_construct`. It also gives each
  move a clip:
  - a charge plays `charge`;
  - a projectile, area or no-hit move plays `spell`;
  - a hyper-armour or heavy-poise move plays `slam`;
  - anything else plays `attack`;
  - a leap uses the view's `jump` scrub.
- **`packs/expansion.ts`** applies the mapping where the packs join, so the registry, the
  placeholder report and the tests all see the same defs. Each pack's own table still holds its
  placeholder spec. The spec stays on the def because `enemyVoices` picks a creature's voice
  from its placeholder shape.
- **`HumanoidEnemyView`** draws them: `HUMANOID_MODELS` now includes every creature model.
  - Contact lands at the clip's midpoint.
  - Death plays `defeat`, stagger plays `stun` and hitstun plays `hit`.
  - Hover and bobbing stay in code.
- **The villagers** are `npc_<id>` entries in `MODELS`. `NpcView` loops `idle`, and loops `walk`
  while the villager moves. The Voice in the Dream shares the Grand Wizard's model.
- **`scripts/check-assets.mjs`**:
  - tracks the 68 files as this repo's own;
  - requires the clips above on each;
  - holds them to the existing caps (22,000 triangles for `bosses/` and `npcs/`, 9,000 for
    `enemies/`).
- **`docs/art/PLACEHOLDERS.md`**: creature placeholders 44 → 0, bosses 20 → 0, characters 59 → 43.

## Results

PASS means the file passes `check:assets`, it was rendered in Blender, and the game drew it as
a skinned `HumanoidEnemyView` or `NpcView` with a clip playing. The checks ran in a dev build,
over every camp and boss arena in the in-game sweep. "Seen" lists the enemy or villager ids that drew the model, and the clip it was playing when
scanned. "Height" is the height it was modelled at; the game scales it to the def's body.

### Bosses (20)

| Model | Status | Height | Rig | Triangles | KiB | Clips | In game |
|---|---|---:|---|---:|---:|---:|---|
| `choir_wraith` | PASS | 4.2 m | chain (4 bones) | 15,886 | 213 | 11 | seen: choir_wraith; playing `idle` |
| `great_fadeling` | PASS | 3.3 m | chain (4 bones) | 15,460 | 214 | 11 | seen: great_fadeling (dream); playing `spell` |
| `hare_king` | PASS | 3.0 m | quad (8 bones) | 15,906 | 230 | 11 | seen: hare_king; playing `run` |
| `hollow_scarecrow` | PASS | 3.9 m | biped (20 bones) | 15,972 | 375 | 11 | seen: hollow_scarecrow; playing `idle` |
| `hush_queen` | PASS | 3.3 m | flyer (4 bones) | 15,954 | 216 | 11 | seen: hush_queen; playing `run` |
| `ink_tyrant` | PASS | 4.05 m | chain (4 bones) | 15,930 | 215 | 11 | seen: ink_tyrant; playing `idle` |
| `jay_matriarch` | PASS | 2.92 m | flyer (4 bones) | 15,472 | 266 | 11 | seen: jay_matriarch; playing `run` |
| `nightcap` | PASS | 4.05 m | chain (4 bones) | 15,926 | 201 | 11 | seen: nightcap; playing `idle` |
| `old_hoarfrost` | PASS | 6.9 m | biped (20 bones) | 15,986 | 319 | 11 | seen: old_hoarfrost; playing `run` |
| `old_mortar` | PASS | 5.1 m | biped (20 bones) | 15,920 | 346 | 11 | seen: old_mortar; playing `run` |
| `old_mudgut` | PASS | 3.0 m | chain (4 bones) | 15,762 | 223 | 11 | seen: old_mudgut; playing `slam` |
| `old_winterbloom` | PASS | 6.9 m | biped (20 bones) | 15,946 | 356 | 11 | seen: old_winterbloom; playing `idle` |
| `shadow_in_bamboo` | PASS | 3.3 m | biped (20 bones) | 15,908 | 327 | 11 | seen: shadow_in_bamboo; playing `idle` |
| `shrine_lion` | PASS | 3.0 m | quad (8 bones) | 15,646 | 211 | 11 | seen: shrine_lion; playing `slam` |
| `spark_of_the_herd` | PASS | 3.0 m | quad (8 bones) | 15,904 | 206 | 11 | seen: spark_of_the_herd; playing `idle` |
| `stormherd` | PASS | 4.05 m | quad (8 bones) | 15,378 | 237 | 11 | seen: stormherd; playing `idle` |
| `thrice_burnt` | PASS | 5.1 m | biped (20 bones) | 15,952 | 302 | 11 | seen: thrice_burnt; playing `idle` |
| `unsung` | PASS | 10.5 m | chain (4 bones) | 15,962 | 243 | 11 | seen: unsung; playing `idle` |
| `unwritten` | PASS | 5.1 m | chain (4 bones) | 15,238 | 256 | 11 | seen: unwritten; playing `idle` |
| `wick_eater` | PASS | 3.3 m | flyer (4 bones) | 15,912 | 252 | 11 | seen: wick_eater; playing `idle` |

### Creatures (33)

| Model | Status | Height | Rig | Triangles | KiB | Clips | In game |
|---|---|---:|---|---:|---:|---:|---|
| `ashbloom` | PASS | 1.8 m | chain (4 bones) | 7,794 | 127 | 11 | seen: ashbloom; playing `idle` |
| `bamboo_stalker` | PASS | 2.4 m | biped (20 bones) | 7,904 | 198 | 11 | seen: bamboo_stalker; playing `idle` |
| `blight_beetle` | PASS | 0.6 m | quad (8 bones) | 7,986 | 139 | 11 | seen: blight_beetle; playing `run` |
| `bog_sleeper` | PASS | 2.0 m | chain (4 bones) | 7,978 | 145 | 11 | seen: bog_sleeper; playing `idle` |
| `canal_lurker` | PASS | 1.0 m | chain (4 bones) | 7,926 | 138 | 11 | seen: canal_lurker; playing `spell` |
| `cinderling` | PASS | 0.8 m | chain (4 bones) | 7,996 | 120 | 11 | seen: cinderling; playing `run` |
| `cobblewalker` | PASS | 2.0 m | biped (20 bones) | 7,846 | 211 | 11 | seen: cobblewalker; playing `run` |
| `conductor_totem` | PASS | 3.0 m | chain (4 bones) | 7,928 | 122 | 11 | seen: conductor_totem; playing `spell` |
| `fadeling` | PASS | 1.6 m | chain (4 bones) | 7,692 | 124 | 11 | seen: fadeling (dream); playing `run` |
| `frostmoth` | PASS | 1.0 m | flyer (4 bones) | 7,788 | 141 | 11 | seen: frostmoth; playing `idle` |
| `glacier_shell` | PASS | 1.2 m | quad (8 bones) | 7,972 | 134 | 11 | seen: glacier_shell; playing `idle` |
| `glass_moth` | PASS | 1.0 m | flyer (4 bones) | 7,718 | 145 | 11 | seen: glass_moth; playing `idle` |
| `hush_moth` | PASS | 0.7 m | flyer (4 bones) | 7,730 | 129 | 11 | seen: hush_moth; playing `run` |
| `inkling` | PASS | 0.9 m | chain (4 bones) | 7,756 | 116 | 11 | seen: inkling; playing `run` |
| `kiln_toad` | PASS | 1.4 m | quad (8 bones) | 7,944 | 129 | 11 | seen: kiln_toad; playing `idle` |
| `lantern_moth` | PASS | 1.0 m | flyer (4 bones) | 7,900 | 150 | 11 | seen: lantern_moth; playing `attack` |
| `mote` | PASS | 0.4 m | chain (4 bones) | 7,972 | 107 | 11 | seen: mote; playing `idle` |
| `mudback` | PASS | 0.9 m | chain (4 bones) | 7,928 | 124 | 11 | seen: mudback; playing `spell` |
| `nightmare_sprout` | PASS | 1.3 m | biped (20 bones) | 7,862 | 216 | 11 | seen: nightmare_sprout; playing `idle` |
| `page_wraith` | PASS | 2.0 m | chain (4 bones) | 7,926 | 146 | 11 | seen: page_wraith; playing `idle` |
| `pilfer_jay` | PASS | 0.8 m | flyer (4 bones) | 7,824 | 131 | 11 | seen: pilfer_jay; playing `idle` |
| `puffcap` | PASS | 1.2 m | chain (4 bones) | 7,978 | 122 | 11 | seen: puffcap; playing `attack` |
| `rank_construct` | PASS | 2.1 m | biped (20 bones) | 7,932 | 219 | 11 | seen: rank_construct_3 … rank_construct_10 (8); playing `idle` |
| `rime_hawk` | PASS | 1.2 m | flyer (4 bones) | 7,716 | 135 | 11 | seen: rime_hawk; playing `attack` |
| `scarecrow_husk` | PASS | 1.9 m | biped (20 bones) | 7,840 | 224 | 11 | seen: scarecrow_husk; playing `attack` |
| `sigil_construct` | PASS | 1.9 m | biped (20 bones) | 7,846 | 213 | 11 | seen: sigil_construct_light, sigil_construct_embers, sigil_construct_frost, sigil_construct_storms, sigil_construct_weaving; playing `idle` |
| `sleepwalker_grub` | PASS | 0.9 m | chain (4 bones) | 8,000 | 118 | 11 | seen: sleepwalker_grub; playing `run` |
| `snowburrow` | PASS | 1.1 m | quad (8 bones) | 7,942 | 134 | 11 | seen: snowburrow; playing `attack` |
| `spark_hare` | PASS | 0.8 m | quad (8 bones) | 7,796 | 135 | 11 | seen: spark_hare; playing `attack` |
| `static_kite` | PASS | 1.2 m | chain (4 bones) | 7,518 | 128 | 11 | seen: static_kite; playing `idle` |
| `stone_koi` | PASS | 1.0 m | chain (4 bones) | 7,936 | 134 | 11 | seen: stone_koi; playing `idle` |
| `thistle_imp` | PASS | 1.1 m | biped (20 bones) | 7,918 | 225 | 11 | seen: thistle_imp; playing `run` |
| `whisper_wraith` | PASS | 1.7 m | chain (4 bones) | 7,974 | 119 | 11 | seen: whisper_wraith; playing `run` |

### Story villagers (15)

| Model | Status | Height | Rig | Triangles | KiB | Clips | In game |
|---|---|---:|---|---:|---:|---:|---|
| `npc_granny_nod` | PASS | 1.5 m | biped (20 bones) | 9,980 | 154 | 2 | seen: granny_nod; playing `idle` |
| `npc_grand_wizard` | PASS | 2.0 m | biped (20 bones) | 9,860 | 173 | 2 | seen: grand_wizard and voice_in_dream (dream); playing `idle` |
| `npc_mayor_gilda` | PASS | 1.8 m | biped (20 bones) | 9,610 | 166 | 2 | seen: mayor_gilda; playing `idle` |
| `npc_pip` | PASS | 1.3 m | biped (20 bones) | 9,626 | 151 | 2 | seen: pip; playing `idle` |
| `npc_wren` | PASS | 1.8 m | biped (20 bones) | 9,930 | 156 | 2 | seen: wren; playing `idle` |
| `npc_old_tolly` | PASS | 1.7 m | biped (20 bones) | 9,898 | 143 | 2 | seen: old_tolly; playing `idle` |
| `npc_hazel` | PASS | 1.8 m | biped (20 bones) | 9,990 | 153 | 2 | seen: hazel; playing `idle` |
| `npc_granny_fern` | PASS | 1.5 m | biped (20 bones) | 9,968 | 161 | 2 | seen: granny_fern; playing `idle` |
| `npc_doctor_sprig` | PASS | 1.85 m | biped (20 bones) | 9,792 | 170 | 2 | seen: doctor_sprig; playing `idle` |
| `npc_keeper_juniper` | PASS | 1.8 m | biped (20 bones) | 9,662 | 156 | 2 | seen: keeper_juniper; playing `idle` |
| `npc_lamplighter_ember` | PASS | 1.5 m | biped (20 bones) | 9,988 | 153 | 2 | seen: lamplighter_ember; playing `idle` |
| `npc_climber_juno` | PASS | 1.7 m | biped (20 bones) | 9,856 | 169 | 2 | seen: climber_juno; playing `idle` |
| `npc_guide_hollis` | PASS | 1.8 m | biped (20 bones) | 9,958 | 161 | 2 | seen: guide_hollis; playing `idle` |
| `npc_innkeeper_marrow` | PASS | 1.9 m | biped (20 bones) | 9,924 | 149 | 2 | seen: innkeeper_marrow; playing `idle` |
| `npc_old_flint` | PASS | 1.7 m | biped (20 bones) | 9,974 | 155 | 2 | seen: old_flint; playing `idle` |

## Screenshots

Taken in a dev build (`?god=1`) and kept at 480×360 (the first is 800×600), with the camera turned toward each model. The player stands in front for scale. Bosses are drawn at their fight size (`EnemyDef.body.height`), not at the height they were modelled at. Folder: [`qa/2026-12-14-batch5-models/`](qa/2026-12-14-batch5-models/).

### Bosses and their camps

![bellmere · hush_queen · hush_moths](qa/2026-12-14-batch5-models/bellmere-hush_queen-hush_moths.jpg)
![bellmere · jay_matriarch](qa/2026-12-14-batch5-models/bellmere-jay_matriarch.jpg)
![bellmere · old_mortar · cobblewalkers](qa/2026-12-14-batch5-models/bellmere-old_mortar-cobblewalkers.jpg)
![frostspine · choir_wraith](qa/2026-12-14-batch5-models/frostspine-choir_wraith.jpg)
![frostspine · old_hoarfrost](qa/2026-12-14-batch5-models/frostspine-old_hoarfrost.jpg)
![frostspine · snowburrows](qa/2026-12-14-batch5-models/frostspine-snowburrows.jpg)
![great_fadeling · dream](qa/2026-12-14-batch5-models/great_fadeling-dream.jpg)
![maple · shadow_in_bamboo](qa/2026-12-14-batch5-models/maple-shadow_in_bamboo.jpg)
![maple · shrine_lion](qa/2026-12-14-batch5-models/maple-shrine_lion.jpg)
![maple · wick_eater · lantern_moth](qa/2026-12-14-batch5-models/maple-wick_eater-lantern_moth.jpg)
![pacha · conductor_totem](qa/2026-12-14-batch5-models/pacha-conductor_totem.jpg)
![pacha · glacier_shells](qa/2026-12-14-batch5-models/pacha-glacier_shells.jpg)
![pacha · ink_tyrant](qa/2026-12-14-batch5-models/pacha-ink_tyrant.jpg)
![pacha · kiln_toads](qa/2026-12-14-batch5-models/pacha-kiln_toads.jpg)
![pacha · nightcap](qa/2026-12-14-batch5-models/pacha-nightcap.jpg)
![pacha · old_winterbloom](qa/2026-12-14-batch5-models/pacha-old_winterbloom.jpg)
![pacha · sigil_constructs](qa/2026-12-14-batch5-models/pacha-sigil_constructs.jpg)
![pacha · stormherd](qa/2026-12-14-batch5-models/pacha-stormherd.jpg)
![pacha · thrice_burnt](qa/2026-12-14-batch5-models/pacha-thrice_burnt.jpg)
![pacha · unsung · nightmare_sprouts](qa/2026-12-14-batch5-models/pacha-unsung-nightmare_sprouts.jpg)
![willowrun · hare_king · spark_hares](qa/2026-12-14-batch5-models/willowrun-hare_king-spark_hares.jpg)
![willowrun · hollow_scarecrow](qa/2026-12-14-batch5-models/willowrun-hollow_scarecrow.jpg)
![willowrun · scarecrow_husks](qa/2026-12-14-batch5-models/willowrun-scarecrow_husks.jpg)

### Story villagers

![climber_juno](qa/2026-12-14-batch5-models/npc-climber_juno.jpg)
![doctor_sprig](qa/2026-12-14-batch5-models/npc-doctor_sprig.jpg)
![grand_wizard](qa/2026-12-14-batch5-models/npc-grand_wizard.jpg)
![granny_fern](qa/2026-12-14-batch5-models/npc-granny_fern.jpg)
![granny_nod](qa/2026-12-14-batch5-models/npc-granny_nod.jpg)
![guide_hollis](qa/2026-12-14-batch5-models/npc-guide_hollis.jpg)
![hazel](qa/2026-12-14-batch5-models/npc-hazel.jpg)
![innkeeper_marrow](qa/2026-12-14-batch5-models/npc-innkeeper_marrow.jpg)
![keeper_juniper](qa/2026-12-14-batch5-models/npc-keeper_juniper.jpg)
![lamplighter_ember](qa/2026-12-14-batch5-models/npc-lamplighter_ember.jpg)
![mayor_gilda](qa/2026-12-14-batch5-models/npc-mayor_gilda.jpg)
![old_flint](qa/2026-12-14-batch5-models/npc-old_flint.jpg)
![old_tolly](qa/2026-12-14-batch5-models/npc-old_tolly.jpg)
![pip](qa/2026-12-14-batch5-models/npc-pip.jpg)
![wren](qa/2026-12-14-batch5-models/npc-wren.jpg)

## Credits

Everything was generated on Higgsfield and logged in `~/games/.asset-ledger.csv`, one row per job.

| Step | Jobs | Credits |
|---|---:|---:|
| Concept images (2 each) | 68 | 136 |
| H3.1 meshes (9 each) | 68 (+1 failed, refunded) | 612 |
| `3d_rigging` (5 each), **discarded** | 21 | 105 |
| **Total** | | **853** of the 900 cap |

The balance stayed above 300 throughout: 549.5 after the last job. No Tripo credits were used.

**The 105 rigging credits were wasted.** Higgsfield's `3d_rigging` assumes a glTF +Z front, but
H3.1 meshes face +X. It put the skeleton a quarter-turn off the mesh, so a rigged biped's left
and right limb bones split along the body's front and back. Only one arm swung, and the legs
smeared. Every one of the 21 rigs was replaced by the Blender biped rig above. Do not use
`3d_rigging` on H3.1 output without turning the mesh to +Z first.

## Parked

Nothing in this batch is parked. These gaps from MISSING-MODELS.md were left for a later batch:

| What | Why | Estimate |
|---|---|---|
| Expansion props and buildings (92 rows in PLACEHOLDERS.md) | Less visible than creatures, and over this batch's cap | 11 credits each (concept + mesh), about 1,000 for all; no rig |
| The other 43 characters (side villagers and Nobu, mostly greybox `npc_*`) | Few give quests; the cap went to quest-givers first | 11 credits each, about 475 |
| Nobu (`npc_nobu`) | It is the Trader's Pepe, tinted; `~/games/nobu` has a `nobu.glb` that could be imported at no cost | 0 (import) |
| Held items, icons, VFX, UI | 2D or effects work, outside a 3D batch | — |

## Owner decisions

1. **Sigil Construct colours**: all five Sigil Constructs share one model. Tint each in code by
   its element, or make five meshes (about 55 credits)?
2. **Nobu**: import `~/games/nobu/public/assets/models/nobu.glb` (free), or keep the tinted Pepe?
3. **Props, buildings and side villagers**: fund another batch (see Parked), and in what order?
4. **Rig quality**: the Blender rigs move simply (body sway, limb swings and squashes). A
   hand-tuned or mocap pass on the bosses would read better in a fight.
5. **The 105 wasted credits**: noted above. The tooling now avoids it.

## Checks

All checks ran in this worktree after the code changes:

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm run lint` | pass |
| `npm test` | pass. The first full run had 4 tests asserting "every pack creature is a placeholder"; they were updated to allow the batch 5 model. 4 long sim tests (the two playthroughs, `quests-playthrough` and `boss-lifecycle`) timed out at a load average of 56. Rerun at normal load, those 4 files and `tests/content`, `tests/render` and `tests/audio` passed: 73 files, 866 tests. |
| `npm run test:world` | pass (17 files, 136 tests) |
| `npm run check:assets` | pass |
| `npm run build` | pass (no QA hooks in the production build) |
| `npm run budgets` | pass |
| `npm run gen:moves -- --check` | pass |
| In-game sweep (dev build) | all 68 PASS: every camp and boss arena, and the dream layer for the Fadelings and the Voice in the Dream; no console errors |
| `npm run test:e2e` | pass: all 21 suites, smoke through `secrets`. `pacha` failed three checks at first, all at the Mastery Trial menus. Its `press()` held the d-pad for 3 frames. With the extra models in the Waking Glade, the software GPU's frames each hit the 0.1 s dt cap, so the hold passed MenuNav's 0.38 s key-repeat delay. The focus moved twice and wrapped the two-choice menu back to "An Eye?". The base commit passed because its frames were faster. Fix: menu steps in `tests/e2e/pacha.mjs` are now one-frame taps (`step()`). Rerun alone, `pacha` passed. No game code changed. |
