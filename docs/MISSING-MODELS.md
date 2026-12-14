# Missing 3D models

Date: 2026-12-14. Checked on `main` at `89094a7` (`89094a7217068d89dcd4590cb4eb7e75e1e0f882`, "Merge pull request #138 from crrreatorrr/claude/audio-generation-2", the tip of `origin/main`).

**How this was found.**

1. **Loaders.** Every model loader was read: `src/assets/manifest.ts` (`MODELS`, 92 keys), `src/assets/AssetLoader.ts`, the Pacha registry `src/content/expansionAssets.ts` with `src/assets/expansionFiles.ts` (`EXPANSION_FILES`, empty today), `src/world/placeholderProps.ts`, `src/world/AmbientLife.ts` (`models/life/<species>.glb`), the world bake's prop kinds (`world-src/*/placements.json`, 174 model names), and the greybox and env-kit lists (`art/source/greybox/GREYBOX_PROPS.json`, 27 props; `art/source/env/ENV_PROPS.json`, 118 props).
2. **Paths.** Every manifest path and every world-src prop `model` was checked against `public/assets`: none is missing.
3. **Entities.** Every view that draws an entity was traced from `WorldViews.makeView` (`src/render/views/WorldViews.ts:561-571`):
   - enemies, in `EnemyViews.ts` (`HUMANOID_MODELS`) and `PlaceholderMonsterView.ts`;
   - NPCs, in `NpcView` (`RpgViews.ts:188`);
   - interactable objects, in `objectView` (`RpgViews.ts:828`, `deferredViews.ts:74`), `lateViews.ts`, `DrakeViews.ts`, `BossViews.ts` and `DreamViews.ts`;
   - totems, in `WorldViews.syncTotems` (`:443-446`);
   - held items, in `PlayerView` and `tintStaff` (`placeholderProps.ts:144`).
4. **Content.** Every content pack's `model:` field was listed (`grep -rn "model: '" src/content`), and each `ObjectDef` drawn by the generic tome, lever or beacon view was checked against what its name says it is.
5. **Placeholder inventory.** The generated inventory `docs/art/PLACEHOLDERS.md` (405 rows from the live registries) and the HD brief `docs/art/2026-12-08-pacha-hd-asset-brief.md` with its CSV were read. This audit keeps their ids, so a row here can be found there. It adds what the generator does not see:
   - objects drawn by the generic tome, lever and beacon;
   - code-built quest objects;
   - registry props that nothing places;
   - base-game stand-ins;
   - sibling files that are ready to import.
6. **Fitness.** All 266 non-LOD1 GLBs under `public/assets/models` were read with gltf-transform for triangles, skins, joints, clips, texture size and vertex colours. Each was compared with its role, its cap in `scripts/check-assets.mjs` and its clips in `manifest.ts`. The 114 sibling imports were traced through `public/assets/IMPORTED.json` to their source files.
7. **Docs.** The model claims in `README.md`, `docs/art/making-assets.md` and the source comments were checked against the code.

`npm run check:assets` passes on this commit. Nothing below was opened in a browser for the audit; the in-game check is in `docs/ASSET-QA-BATCH-5.md`.

Commands used for the evidence, from the repo root:

```bash
# Every model key the content names, and how often
grep -rhno "model: '[a-z_0-9]*'" src/content | sed 's/.*model: //' | sort | uniq -c | sort -rn
# Triangles, skins, joints, clips of a GLB (meshopt-aware; script kept at ~/games/.asset-raw/sproto-open-world/glbscan.mjs)
node glbscan.mjs public/assets/models/npcs/*.glb
# Registry props that nothing places
for i in $(grep -o "^P('prop_[a-z_]*'" src/content/expansionAssets.ts | cut -d"'" -f2); do grep -rlq "$i" world-src src/content/packs src/content/objects.ts || echo "$i"; done
```

## Summary

**No file that the code loads is missing.** The gaps are art that has no file yet. Each one is drawn by a stand-in:

- primitives (the placeholder monsters and the greybox villager);
- a greybox GLB;
- another model, re-used or re-tinted;
- or one of three generic interactable meshes (a tome on a stand, a lever, a brazier).

By model id there are **25 file missing**, **224 placeholder** and **2 partial**, 251 in all. Not counted:

- the 10 charms, which are icon-only by design;
- the 25 ambient animal species, which are drawn in code on purpose (see [Drawn in code on purpose](#drawn-in-code-on-purpose-not-counted)).

| Model | Kind | Status | Where it appears |
| --- | --- | --- | --- |
| [Nobu, the mechanical hound](#1-nobu) | character (story) | placeholder (Trader Pepe's frog body, shrunk to 1.15 m) | Sproutvale, the root arch and the north pass (`sproutvaleContent.ts:98`) |
| [Story characters](#2-story-characters-16) (16: Granny Nod, the Voice in the Dream, Grand Wizard, Mayor Gilda, Pip, Wren, Old Tolly, Hazel, Granny Fern, Doctor Sprig, Keeper Juniper, Lamplighter Ember, Climber Juno, Guide Hollis, Innkeeper Marrow, Old Flint) | character | placeholder (greybox villager: a robed capsule and a sphere head) | Bellmere, Willowrun, Maple Terraces, Frostspine, Dreamer's Path, Pacha quest givers |
| [Side characters, residents and travellers](#3-side-characters-residents-and-travellers-42) (42) | character | placeholder (greybox villager) | Every region (pack `life`), Pacha apprentices, quest side roles |
| [Base-game villagers on a shared tinted body](#4-base-game-villagers-on-a-shared-body-5-keys) (`npc_miller`, `npc_watch`, `npc_ranger`, `npc_weaver`, `npc_miner`) | character | placeholder (another villager's model, tinted) | Sproutvale mill, Thornwood watch, Old Quarry miners |
| [Bosses](#5-bosses-20) (20) | boss | placeholder (primitive silhouette with a crown) | Every expansion region's boss fight |
| [Creatures](#6-creatures-44-defs-31-looks) (44 defs, 31 looks) | creature | placeholder (primitive silhouette) | Every expansion region |
| [Buildings and structures](#7-buildings-and-structures-36) (36) | environment | placeholder (greybox GLB, another building, a generic interactable, or code) | Pacha, Bellmere, Willowrun, Maple, Frostspine, Veilfalls, the dream layer |
| [Registry props that are placed](#8-pacha-registry-props-53) (22) | prop | placeholder (primitive or re-tinted mesh) | Pacha trials and gifts, Frostspine, Dreamer's Path, life pack |
| [Quest objects drawn as a tome, lever or beacon](#9-quest-objects-drawn-as-a-tome-lever-or-beacon) (10 looks, 8 of them registry ids nothing wires; 21 objects) | prop | placeholder (the wrong generic mesh) | Bellmere, Willowrun, Maple, Thornwood mill, Pacha secrets |
| [Registry props nothing draws](#8-pacha-registry-props-53) (23: the residents' task props and four caches) | prop | file missing (no file; nothing places or holds them) | Nowhere yet |
| [Code-built quest objects](#10-code-built-quest-objects-6) (haystack, sheep decoy, bait post, quarry gate barrier, gate lock, thrown scrap) | prop | placeholder (boxes, domes and cylinders) | Drake quests (A10, A11), the Old Quarry gate, the Scrapjaw fight |
| [Totems and the Still Cone](#11-totems-and-the-still-cone-9) (9) | prop | placeholder (a 1 m pentagonal post; the lever mesh) | Planted keepsake totems; Sproutvale crop rows |
| [Re-tinted staffs](#12-held-items-15) (9) and the Gourd Staff | wearable (staff) | placeholder (another staff mesh, re-tinted) | Player's hand when equipped |
| [Alien Ray staff](#12-held-items-15) | wearable (staff) | file missing (no `MODELS` key; the Sprout Staff is drawn) | Nowhere yet: nothing grants it |
| [Reward robes](#12-held-items-15) (4) | wearable (robe) | placeholder (the player's robe tinted) | Player's body when worn |
| [Condor and Gorilla](#13-fitness-of-the-shipped-glbs) | NPC | partial (over the HD texture budget: 1.6 MB and 2.3 MB) | Sproutvale |

Totals by status:

| Status | Count | Rows |
| --- | ---: | --- |
| file missing | 25 | 23 registry props nothing draws, the Alien Ray, `bld_mistwatch_camp` |
| placeholder | 224 | Nobu 1, story characters 16, side characters 42, shared villagers 5, bosses 20, creatures 44, buildings 35 (36 less the camp, which is under file missing), placed registry props 22, generic-object looks 10, code-built objects 6, totems and the cone 9, staffs 10, robes 4 |
| partial | 2 | Condor, Gorilla (over the HD texture and size budget) |

The counts are per id. Ids with their own `EnemyDef` count one each, even where they share a look: the 8 Rank Constructs and the 5 Sigil Constructs. Objects that share one look count once: the 6 Bamboo Shoots, the 4 Lost Lambs, the 5 Gunner Wrecks.

**Sibling files ready to import (0 credits).** Three gaps already have the owner's own model in a sibling repo:

- `~/games/nobu/public/assets/models/nobu.glb` is Nobu himself: 15.5k triangles, a 24-joint Meshy rig, one rest-pose clip.
- `~/games/sproto-duel/public/assets/models/staffs/staff_alien_ray.glb` and its `-lod1` are the Alien Ray.
- `~/games/nobu/public/assets/models/evil_cone.glb` is a cone with a face (10k triangles, static). It could be the Still Cone, which Nobu "bristles" at in the story.

**How to see things.** Run `npm run dev` and open `http://localhost:5180/`. Add `?god=1` for every item, the Map tab's travel to any shrine or area, and no death (`README.md:44-47`). In dev builds `window.__qa.teleport(x, z)` moves the player (`src/debug/qa.ts:20`). Placements are in `world-src/<region>/placements.json` and the packs' `pos` fields.

---

## 1. Nobu

**Expected asset.** Nobu, "the mechanical hound" (`src/assets/manifest.ts:185`), the story's dog. He stands at the root arch and the north pass (`src/content/npcs.ts:38-39`, `src/content/world/sproutvaleContent.ts:98`). His dialogue is in `src/content/story.ts:47-100`: he bristles at the Still Cone, and he likes the bull's soft ears. His body is radius 0.32 m and height 1.15 m. `NpcView` needs an `idle` clip and breathes the model without one (`RpgViews.ts:199-206`).

**What is drawn instead.** The manifest entry is `npc_nobu: { path: 'models/npcs/pepe.glb', … fitHeight: 1.15 }` (`manifest.ts:186`): the Trader's frog villager, shrunk to 1.15 m. The comment there says so: "No hound mesh yet: a short pale villager stands in (story.ts)".

**Ready in a sibling.** The owner's Nobu is `~/games/nobu/public/assets/models/nobu.glb` (commit `c70ebf7`):

- 15,536 triangles, under the 22,000 `npcs/` cap but over the HD brief's 12k target for a story character;
- one 24-joint Meshy skin (`Hips … RightToeBase`) and one material with a WebP texture;
- meshopt compressed;
- one clip, `Armature|clip0|baselayer`, which is a single rest-pose frame.

The nobu game poses the bones in code (`~/games/nobu/src/player/nobuGlb.js:1-60`). So the import needs an `idle` authored in Blender. The pattern for a model built from a sibling's source is the Pepe Bull's: a decoded copy in `art/source/`, an art tool, and the result listed in `OWN` (`art/tools/build_bull.py:1-12`).

**How to see it.** Teleport to (184, 368) in Sproutvale, or walk north from the village to the root arch.

---

## 2. Story characters (16)

**Expected asset.** Each NPC's `model` key is `npc_<id>`. That key has no `MODELS` entry, so `NpcView` draws its greybox villager: a capsule robe in one of the `NPC_ROBES` colours and a green sphere head, at the NPC's `body.height` (`RpgViews.ts:188-222`). The HD brief marks these 16 **P1**: they give the main questlines.

The contract (`docs/art/making-assets.md`, "Characters"):

- `models/npcs/npc_<id>.glb`, cap 22,000; the HD target for a story character is ≤ 12k triangles and a 512 px texture;
- one material, Mixamo or Meshy bone names;
- clips `idle` (required), plus `walk` for an NPC with a `route` or `travel`;
- `fitHeight` equal to the NPC's height;
- the swap is one line in `MODELS`, plus `REQUIRED_CLIPS` and `OWN` in `scripts/check-assets.mjs`.

The HD brief also asks for `talk`, `react` and a `task_*` clip on each. No code plays those today (`NpcView` loops `idle` and plays `walk` while moving), so they are not counted as gaps.

The full list, with the 42 rows of §3 in the same table:

| Id | Height | Clips | HD priority | Where |
|---|---|---|---|---|
| `npc_climber_juno` (Climber Juno) | 1.7 m | idle | P1 | pack frostspine; quests "The Frozen Song", "Voices on the Ridge" |
| `npc_doctor_sprig` (Doctor Sprig) | 1.8 m | idle | P1 | pack willowrun; quests "Samples", "Wilting Season" |
| `npc_grand_wizard` (The Grand Wizard) | 2 m | idle | P1 | pack pacha; quests "Ley Lines", "Lucid Hunts", "Mastery Trial: Rank 10" |
| `npc_granny_fern` (Granny Fern) | 1.5 m | idle | P1 | pack willowrun; quests "The First Storm in a Year", "Wilting Season" |
| `npc_granny_nod` (Granny Nod, the dream-reader) | 1.5 m | idle | P1 | pack dreamersPath; quests "Beyond the Plane", "Dream Secrets", "The First Dream" |
| `npc_guide_hollis` (Guide Hollis) | 1.8 m | idle | P1 | pack frostspine; quests "Hollis's Old Route", "Up the Frost Trail" |
| `npc_hazel` (Millwright Hazel Pepe) | 1.8 m | idle | P1 | pack willowrun; quests "Catch the Lightning", "The Wheel Without Water" |
| `npc_innkeeper_marrow` (Innkeeper Marrow) | 1.9 m | idle | P1 | pack frostspine; quests "Tracks in the Snow", "Up the Frost Trail" |
| `npc_keeper_juniper` (Keeper Juniper) | 1.8 m | idle | P1 | pack maple; quests "The Dark Terrace", "What the Light Kept Out", "The Pagoda Flame" |
| `npc_lamplighter_ember` (Lamplighter Ember) | 1.5 m | idle | P1 | pack maple; quests "Oil from the Ponds", "The Stalked Path" |
| `npc_mayor_gilda` (Mayor Gilda Pepe) | 1.8 m | idle | P1 | pack bellmere; quests "Ring It True", "The Silent Bell" |
| `npc_old_flint` (Old Watcher Flint) | 1.7 m | idle | P1 | pack frostspine; quests "Voices on the Ridge", "The Watch Fire" |
| `npc_old_tolly` (Old Tolly the Bellfounder) | 1.7 m | idle | P1 | pack bellmere; quests "Recasting", "What the Tide Brought" |
| `npc_pip` (Pip the Bell-ringer) | 1.3 m | idle | P1 | pack bellmere; quests "Pip's Purse", "The Silent Bell", "Sticky Feathers" |
| `npc_voice_in_dream` (The Voice in the Dream) | 2.3 m | idle | P1 | pack dreamersPath; quests "Beyond the Plane", "Holding On" |
| `npc_wren` (Harbourmistress Wren) | 1.8 m | idle | P1 | pack bellmere; quests "What the Tide Brought" |

**Evidence.** `RpgViews.ts:188-222` (the greybox); each NPC's `model:` in its pack (`src/content/packs/bellmere.ts:116-120`, `willowrun.ts:161-165`, `maple.ts`, `frostspine.ts`, `dreamersPath.ts`, `pacha/*.ts`); no `npc_*` key for them in `manifest.ts:167-186`.

---

## 3. Side characters, residents and travellers (42)

Same greybox and the same contract as §2. The HD brief marks these **P2**. Most come from the `life` pack: residents walk a `route` and travellers move between stops, so they need `walk` as well as `idle`. The Talking Mushrooms are a ring of five, each with its own talk clip. The Echo of Pip is Pip's model, faded.

| Id | Height | Clips | HD priority | Where |
|---|---|---|---|---|
| `npc_baker_rye` (Baker Rye) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_bard_tamberly` (Bard Tamberly (traveller)) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_bean` (Bean) | 1.1 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_brother_rake` (Brother Rake) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_brushwell` (Brushwell the Painter) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_cook_pottage` (Cook Pottage) | 1.5 m | idle | P2 | pack frostspine; quests "Firewood for Tarnhollow" |
| `npc_coral_fishmonger` (Coral the Fishmonger) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_dill` (Dill) | 1.1 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_dock_kid_a` (Dock kid (full bucket)) | 1.1 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_dock_kid_b` (Dock kid (empty bucket)) | 1.1 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_easel` (Easel the Painter) | 1.8 m | idle, walk (it walks a route) | P2 | pack life; quests "The Painter's Pigment" |
| `npc_echo_of_pip` (The Echo of Pip) | 1.3 m | idle | P2 | pack pacha; quests "Pip's Echo" |
| `npc_fennel` (Wandwright Fennel) | 1.6 m | idle | P2 | pack pacha; quests "Lost Pages" |
| `npc_ferro_boatman` (Ferro the Boatman) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_ferryman_lute` (Ferryman Lute) | 1.8 m | idle | P2 | pack willowrun; quests "The Ferryman's Toll" |
| `npc_fisher_reed` (Fisher Reed) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_fizz` (Apprentice Fizz) | 1.5 m | idle, walk (it walks a route) | P2 | pack pacha |
| `npc_gardener_bonsai` (Gardener Bonsai) | 1.4 m | idle | P2 | pack maple; quests "Bonsai's Bamboo" |
| `npc_herder_brindle` (Herder Brindle) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_honey_pepe` (Honey Pepe the Beekeeper) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_ice_fisher_a` (Ice fisher (tall)) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_ice_fisher_b` (Ice fisher (round)) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_knotwell` (Knotwell) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_lark_busker` (Lark the Busker) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_mags_pedlar` (Mags the Pedlar (traveller)) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_master_still` (Master Still) | 2 m | idle | P2 | pack maple; quests "The Still Mind" |
| `npc_mira` (Apprentice Mira) | 1.5 m | idle, walk (it walks a route) | P2 | pack pacha |
| `npc_miss_quill` (Miss Quill) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_old_murmur` (Old Murmur) | 1.5 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_old_rook` (Old Rook the Hermit) | 1.6 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_pilgrim_sage` (Pilgrim Sage) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_postie_clover` (Postie Clover (traveller)) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_sergeant_brass` (Sergeant Brass) | 1.9 m | idle | P2 | pack bellmere; quests "The Keep's Watch" |
| `npc_shepherd_bo` (Shepherd Bo) | 1.6 m | idle | P2 | pack willowrun; quests "Bo's Flock" |
| `npc_splash` (Splash the Cliff-diver) | 1.8 m | idle, walk (it walks a route) | P2 | pack life; quests "The Diver's Ring" |
| `npc_spud` (Apprentice Spud) | 1.4 m | idle, walk (it walks a route) | P2 | pack pacha |
| `npc_suds` (Suds the Washerwoman) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_sweeper_tib` (Sweeper Tib) | 1.8 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_talking_mushrooms` (The Talking Mushrooms) | 0.7 m | idle | P2 | pack pacha |
| `npc_truffle` (Truffle the Forager) | 1.3 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_tuck` (Tuck, the mill apprentice) | 1.4 m | idle, walk (it walks a route) | P2 | pack life |
| `npc_wick` (Wick the Lamp-keeper) | 1.8 m | idle, walk (it walks a route) | P2 | pack life; quests "The Pagoda Flame" |

---

## 4. Base-game villagers on a shared body (5 keys)

**Expected asset.** A model for each named villager. These shipped as tinted copies of the five village models, a decision recorded in the code (`manifest.ts:168-184`: "C4's villagers: existing models, tinted by the view"; `RpgViews.ts:181` `NPC_TINTS`).

| Key | NPCs | Drawn with | Fit |
| --- | --- | --- | --- |
| `npc_miller` | Miller Pepe (`npcs.ts:35`) | `pepe.glb`, tinted #e0b070 | A Pepe for a Pepe: fits; only the tint tells him from the Trader |
| `npc_watch` | Watch Captain (`c4.ts:275`) | `agent.glb`, tinted | Fits the role (an agent in uniform) |
| `npc_ranger` | Ranger Moss (`c4.ts:276`) | `pepe.glb`, tinted #9fc27a | Weak: the Trader's apron for a ranger |
| `npc_weaver` | Tansy the Weaver (`c4.ts:277`) | `pepe_tux.glb`, tinted | Weak: a tuxedo for a weaver |
| `npc_miner` | Foreman Bram, Ketta the Driller, Old Odo (`c5.ts:159-161`) | `pepe.glb`, tinted | Weak: three miners, one body, no helmet or tool |

The Weapon Box keepers (`npcs.ts:44-46`) are Trader Pepe by design (they are traders). They are not counted.

These five keys are working stand-ins. They are the lowest priority among the characters. The five village files are on the 6 MiB critical path (`making-assets.md`, "Characters"), so a new body must be a **new file**, never an edit of `pepe.glb`.

---

## 5. Bosses (20)

**Expected asset.** An `EnemyDef` with `model: 'placeholder'` is drawn by `PlaceholderMonsterView` (`src/render/views/PlaceholderMonsterView.ts:160`, `:271-272`). It builds one of eight primitive silhouettes (biped, quadruped, floater, blob, crystal, serpent, rootedPlant, swarmMote) fitted to the def's `body` (`:21`), with a crown and dream motes for a boss.

The contract (`making-assets.md`, "Creatures and bosses"):

- `models/bosses/<id>.glb`, or a staged `models/enemies/<id>_stage<n>.glb`; cap 22,000; HD target ≤ 20k triangles and ≤ 800 KiB;
- skinned on any skeleton, or rigid with node animation for floaters;
- clips `idle`, `walk` and/or `run`, `hit`, `stun`, `defeat`, and one clip per move, named in the move's `clip`;
- `fitHeight` equal to the body height;
- the swap is a `MODELS` entry, the `EnemyDef.model` union (`enemies.ts:209`), `HUMANOID_MODELS` (`EnemyViews.ts:319-323`), the def's `model`, and `REQUIRED_CLIPS` and `OWN`.

`HumanoidEnemyView` (`EnemyBodies.ts:230-400`) plays the clips by name and falls back quietly when one is missing. A hovering def (`def.hover`) bobs in code.

| Id | Placeholder now (shape, body) | Clips the view and moves ask for | HD priority | Where |
|---|---|---|---|---|
| `choir_wraith` | floater, 4.2 m × r 1.65 | idle, walk, run, hit, stun, defeat + voice_fan, voice_ring, voice_chase | P1 | pack frostspine |
| `great_fadeling` | floater, 3.3 m × r 1.35 | idle, walk, run, hit, stun, defeat + grasp, fog, motes | P1 | pack dreamersPath |
| `hare_king` | quadruped, 3 m × r 1.2 | idle, walk, run, hit, stun, defeat + kick, leap, call_lightning | P1 | pack willowrun |
| `hollow_scarecrow` | biped, 3.9 m × r 1.35 | idle, walk, run, hit, stun, defeat + smash, sweep, lightning_line, bolt_fall | P1 | pack willowrun; quests "The First Storm in a Year" |
| `hush_queen` | floater, 3.3 m × r 1.65 | idle, walk, run, hit, stun, defeat + wing_beat, hush_wave | P1 | pack bellmere; quests "Ring It True" |
| `ink_tyrant` | blob, 4.05 m × r 2.1 | idle, walk, run, hit, stun, defeat + slam, ink_spit | P2 | pack pacha |
| `jay_matriarch` | floater, 2.92 m × r 1.35 | idle, walk, run, hit, stun, defeat + rake, dive | P1 | pack bellmere; quests "Sticky Feathers" |
| `nightcap` | blob, 4.05 m × r 2.1 | idle, walk, run, hit, stun, defeat + bump, spore_cloud, yawn | P2 | pack pacha; quests "Lucid Hunts" |
| `old_hoarfrost` | crystal, 6.9 m × r 2.4 | idle, walk, run, hit, stun, defeat + smash, slam, shards | P1 | pack frostspine |
| `old_mortar` | biped, 5.1 m × r 1.65 | idle, walk, run, hit, stun, defeat + haymaker, wall_slam | P2 | pack bellmere; quests "The Keep's Watch" |
| `old_mudgut` | blob, 3 m × r 1.65 | idle, walk, run, hit, stun, defeat + belly_slam, roll, crush | P1 | pack willowrun; quests "The Wheel Without Water" |
| `old_winterbloom` | crystal, 6.9 m × r 2.1 | idle, walk, run, hit, stun, defeat + slam, ring_freeze, petals | P1 | pack pacha |
| `shadow_in_bamboo` | biped, 3.3 m × r 0.52 | idle, walk, run, hit, stun, defeat + rake, vanish_lunge, cross_slash, cross_slash2 | P1 | pack maple; quests "The Stalked Path" |
| `shrine_lion` | quadruped, 3 m × r 1.35 | idle, walk, run, hit, stun, defeat + swipe, pounce, stomp | P2 | pack maple; quests "The Still Mind" |
| `spark_of_the_herd` | quadruped, 3 m × r 1.35 | idle, walk, run, hit, stun, defeat + kick, charge | P2 | pack pacha |
| `stormherd` | quadruped, 4.05 m × r 1.95 | idle, walk, run, hit, stun, defeat + rear_strike, charge, mane_bolts | P1 | pack pacha |
| `thrice_burnt` | biped, 5.1 m × r 1.5 | idle, walk, run, hit, stun, defeat + slam, backhand, flame_wave | P1 | pack pacha |
| `unsung` | floater, 10.5 m × r 3.6 | idle, walk, run, hit, stun, defeat + element_wave, shadow_hands, moon_tears | P1 | pack pacha; quests "The Unsung" |
| `unwritten` | floater, 5.1 m × r 1.65 | idle, walk, run, hit, stun, defeat + copied_bolts, page_storm, ink_chase | P1 | pack pacha |
| `wick_eater` | floater, 3.3 m × r 1.8 | idle, walk, run, hit, stun, defeat + wing_sweep, swallow, gloom | P1 | pack maple; quests "The Pagoda Flame" |

**How to see them.** Each boss is placed in its pack's region content. With `?god=1` the Map tab travels to any area. The quests named in "Where" lead to the fight.

---

## 6. Creatures (44 defs, 31 looks)

Same view and contract as §5, in `models/enemies/` (cap 9,000; HD target ≤ 9k and ≤ 280 KiB). The 8 Rank Constructs (Pacha's Mastery trials) share one spec and colour. So do the 5 Sigil Constructs (one per element, each its own colour). So 44 defs need 31 looks. The HD brief has a single `mon_sigil_construct` id for the five.

| Id | Placeholder now (shape, body) | Clips the view and moves ask for | HD priority | Where |
|---|---|---|---|---|
| `ashbloom` | rootedPlant, 1.8 m × r 0.6 | idle, walk, run, hit, stun, defeat + seed, seed_bomb | P1 | pack pacha |
| `bamboo_stalker` | biped, 2.4 m × r 0.3 | idle, walk, run, hit, stun, defeat + lunge, jab | P1 | pack maple |
| `blight_beetle` | quadruped, 0.6 m × r 0.35 | idle, walk, run, hit, stun, defeat + nip, rot_patch | P1 | pack willowrun |
| `bog_sleeper` | serpent, 2 m × r 0.7 | idle, walk, run, hit, stun, defeat + grab, lunge | P1 | pack pacha |
| `canal_lurker` | serpent, 1 m × r 0.5 | idle, walk, run, hit, stun, defeat + bite, tail_sweep | P1 | pack bellmere |
| `cinderling` | floater, 0.8 m × r 0.35 | idle, walk, run, hit, stun, defeat + dart, burst | P1 | pack pacha |
| `cobblewalker` | biped, 2 m × r 0.7 | idle, walk, run, hit, stun, defeat + slam, shove | P1 | pack bellmere; quests "The Keep's Watch" |
| `conductor_totem` | crystal, 3 m × r 0.6 | idle, walk, run, hit, stun, defeat + zap | P1 | pack pacha |
| `fadeling` | floater, 1.6 m × r 0.45 | idle, walk, run, hit, stun, defeat + touch | P1 | pack dreamersPath |
| `frostmoth` | floater, 1 m × r 0.45 | idle, walk, run, hit, stun, defeat + dust, dust_cloud | P1 | pack pacha |
| `glacier_shell` | crystal, 1.2 m × r 1 | idle, walk, run, hit, stun, defeat + butt | P1 | pack pacha |
| `glass_moth` | floater, 1 m × r 0.45 | idle, walk, run, hit, stun, defeat + shard, dive | P1 | pack pacha |
| `hush_moth` | swarmMote, 0.7 m × r 0.3 | idle, walk, run, hit, stun, defeat + flutter | P1 | pack bellmere |
| `inkling` | blob, 0.9 m × r 0.5 | idle, walk, run, hit, stun, defeat + bump, spit | P1 | pack pacha |
| `kiln_toad` | quadruped, 1.4 m × r 0.9 | idle, walk, run, hit, stun, defeat + tongue, belly_flop | P1 | pack pacha |
| `lantern_moth` | floater, 1 m × r 0.45 | idle, walk, run, hit, stun, defeat + dive, flutter | P1 | pack maple |
| `mote` | swarmMote, 0.4 m × r 0.2 | idle, walk, run, hit, stun, defeat + poke | P1 | pack pacha |
| `mudback` | blob, 0.9 m × r 0.6 | idle, walk, run, hit, stun, defeat + slam, mud_spit | P1 | pack willowrun |
| `nightmare_sprout` | biped, 1.3 m × r 0.35 | idle, walk, run, hit, stun, defeat + swipe, leap | P1 | pack pacha |
| `page_wraith` | floater, 2 m × r 0.5 | idle, walk, run, hit, stun, defeat + page_bolt, page_circle | P1 | pack pacha |
| `pilfer_jay` | floater, 0.8 m × r 0.35 | idle, walk, run, hit, stun, defeat + peck, swoop | P1 | pack bellmere |
| `puffcap` | blob, 1.2 m × r 0.6 | idle, walk, run, hit, stun, defeat + bump, puff | P1 | pack pacha |
| `rank_construct_10` | crystal, 2.1 m × r 0.55 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `rank_construct_3` | crystal, 2.1 m × r 0.55 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `rank_construct_4` | crystal, 2.1 m × r 0.55 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `rank_construct_5` | crystal, 2.1 m × r 0.55 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `rank_construct_6` | crystal, 2.1 m × r 0.55 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `rank_construct_7` | crystal, 2.1 m × r 0.55 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `rank_construct_8` | crystal, 2.1 m × r 0.55 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `rank_construct_9` | crystal, 2.1 m × r 0.55 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `rime_hawk` | floater, 1.2 m × r 0.5 | idle, walk, run, hit, stun, defeat + dive, peck | P1 | pack frostspine |
| `scarecrow_husk` | biped, 1.9 m × r 0.35 | idle, walk, run, hit, stun, defeat + claw, straw_flail | P1 | pack willowrun |
| `sigil_construct_embers` | crystal, 1.9 m × r 0.5 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `sigil_construct_frost` | crystal, 1.9 m × r 0.5 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `sigil_construct_light` | crystal, 1.9 m × r 0.5 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `sigil_construct_storms` | crystal, 1.9 m × r 0.5 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `sigil_construct_weaving` | crystal, 1.9 m × r 0.5 | idle, walk, run, hit, stun, defeat | – | pack pacha |
| `sleepwalker_grub` | blob, 0.9 m × r 0.6 | idle, walk, run, hit, stun, defeat + bite | P1 | pack dreamersPath |
| `snowburrow` | quadruped, 1.1 m × r 0.6 | idle, walk, run, hit, stun, defeat + claw, burst | P1 | pack frostspine |
| `spark_hare` | quadruped, 0.8 m × r 0.35 | idle, walk, run, hit, stun, defeat + bite, shock_ring | P1 | pack willowrun |
| `static_kite` | floater, 1.2 m × r 0.6 | idle, walk, run, hit, stun, defeat + dive, spark | P1 | pack pacha |
| `stone_koi` | floater, 1 m × r 0.6 | idle, walk, run, hit, stun, defeat + beam, ripple | P1 | pack maple |
| `thistle_imp` | biped, 1.1 m × r 0.3 | idle, walk, run, hit, stun, defeat + stab, blink_stab | P1 | pack pacha |
| `whisper_wraith` | floater, 1.7 m × r 0.5 | idle, walk, run, hit, stun, defeat + song, wail | P1 | pack frostspine |

---

## 7. Buildings and structures (36)

**Expected asset.** A building or kit placed by the world bake from `world-src/<region>/placements.json`. The contract (`making-assets.md`, "Buildings and world props"):

- `models/props/<id>.glb` **and** `-lod1.glb`, vertex-coloured (`COLOR_0`) on the shared brush grain, no textures;
- cap 4,000 triangles, or 10,000 for a landmark (with a horizon impostor);
- the greybox's footprint, height and collider;
- then `npm run bake:world -- <region>`, `npm run bake:map` and the bake `--check`.

The stand-ins are of four sorts:

- **greybox GLBs** from `tools/build-greybox-props.mjs` (`pacha_*`, plain materials, 12–900 triangles, no vertex colours);
- **another building's mesh**: an imported sproto-shooter or env-kit prop;
- **an interactable drawn by the generic tome, lever or beacon**;
- **code**: the dream stairs, the root walls and the sky tear.

The 30 rows of the generated report:

| Id | What stands in now | HD priority | Where |
|---|---|---|---|
| `bld_cairns` | the `mtn_boulder_flat` prop stands in (world-src/mountains) | P2 | HD brief: Frostspine high ridges |
| `bld_dream_stairs` | drawn by code (src/content/dream.ts, src/render/views/DreamViews.ts) | P1 | HD brief: Sproutvale (dream) |
| `bld_dreamgate` | an interactable object whose model `bld_dreamgate` no view draws: the default tome on a stand (pack dreamersPath) | P1 | pack dreamersPath; quests "The Deep Door"; HD brief: Rootdeep (Echo Pit) |
| `bld_emberbloom_set` | greybox GLB `models/props/pacha_ember_flowers.glb`; greybox GLB `models/props/pacha_ember_vent.glb` | P1 | world pacha; HD brief: Pacha, the Emberbloom Fields (east) |
| `bld_eyrie_camp` | the `market_stall` prop stands in (world-src/mountains) | P1 | HD brief: Frostspine, the Eyrie shelf |
| `bld_fennel_workshop` | greybox GLB `models/props/pacha_fennel_workshop.glb` | P2 | world pacha; HD brief: Pacha, the Waking Glade |
| `bld_foundry` | the `town_house_blue` mesh stands in (kind `bellmere_foundry`, world-src/town) | P1 | HD brief: Bellmere Old Town |
| `bld_heartwood_tree` | greybox GLB `models/props/pacha_heartwood_tree.glb` | P1 | world pacha; HD brief: Pacha, the centre |
| `bld_hidden_groves` | greybox GLB `models/props/pacha_hedge_wall.glb`; greybox GLB `models/props/pacha_illusion_hedge.glb` | P1 | world pacha; HD brief: Pacha (the Glade and each land) |
| `bld_illusion_wall` | greybox GLB `models/props/pacha_hedge_wall.glb`; greybox GLB `models/props/pacha_illusion_hedge.glb` | P1 | world pacha; pack pacha; HD brief: Pacha (the Glade, the lands, the Library) |
| `bld_jay_nest` | the `grove_hay` mesh stands in (kind `bellmere_jay_nest`, world-src/town) | P2 | HD brief: Bellmere clock tower roof |
| `bld_mistwatch_camp` | named in code, no look of its own yet | P2 | HD brief: Veilfalls, Lowveil |
| `bld_moonlit_library` | greybox GLB `models/props/pacha_floating_tomes.glb`; greybox GLB `models/props/pacha_library_shelf.glb`; greybox GLB `models/props/pacha_library_wall.glb` | P1 | world pacha; HD brief: Pacha, north-west |
| `bld_rimepetal_set` | greybox GLB `models/props/pacha_frozen_pool.glb`; greybox GLB `models/props/pacha_ice_petals.glb` | P1 | world pacha; HD brief: Pacha, the Rimepetal Mire (west, low) |
| `bld_root_bridges` | greybox GLB `models/props/pacha_root_bridge.glb` | P1 | world pacha; HD brief: Pacha, the chasms to the Heartwood |
| `bld_root_walls` | drawn by code (src/content/packs/pacha/region.ts, src/render/views/BossViews.ts) | P1 | HD brief: Pacha, the four lands' gates |
| `bld_signal_fire` | an interactable object drawn by the `beacon` view (pack frostspine) | P1 | pack frostspine; world mountains; quests "The Watch Fire"; HD brief: Frostspine, the Ruined Watch |
| `bld_singing_ice` | the `alpine_prism_spire` prop stands in (world-src/mountains); an interactable object whose model `bld_singing_ice` no view draws: the default tome on a stand (pack frostspine) | P1 | pack frostspine; world mountains; quests "The Frozen Song"; HD brief: Frostspine, the gorge saddle |
| `bld_sky_tear` | drawn by code (src/content/packs/dreamersPath.ts) | P1 | pack dreamersPath; HD brief: Sproutvale (dream) |
| `bld_spellbook_stall` | greybox GLB `models/props/pacha_spellbook_stall.glb` | P1 | world pacha; HD brief: Pacha, the Spire's foot |
| `bld_spellcourt` | greybox GLB `models/props/pacha_spellcourt.glb`; greybox GLB `models/props/pacha_target_post.glb` | P1 | world pacha; HD brief: Pacha, south |
| `bld_sprig_hut` | the `grove_shed` mesh stands in (kind `willow_sprig_hut`, world-src/river) | P1 | HD brief: Willowrun hamlet |
| `bld_storm_stone` | the `sproutvale_waystone` mesh stands in (kind `willow_storm_stone`, world-src/river) | P1 | HD brief: Willowrun hilltop |
| `bld_stormthistle_set` | greybox GLB `models/props/pacha_storm_rock.glb`; greybox GLB `models/props/pacha_thistle_spire.glb` | P1 | world pacha; HD brief: Pacha, the Stormthistle Heights (north-east, high) |
| `bld_tarnhollow_inn` | the `town_house_red` prop stands in (world-src/mountains) | P1 | HD brief: Frostspine, Tarnhollow |
| `bld_warden_arenas` | greybox GLB `models/props/pacha_arena_ember.glb`; greybox GLB `models/props/pacha_arena_frost.glb`; greybox GLB `models/props/pacha_arena_ink.glb`; greybox GLB `models/props/pacha_arena_storm.glb` | P1 | world pacha; HD brief: Pacha, one in each land |
| `bld_weir_sluice` | the `town_canal_wall` mesh stands in (kind `willow_weir_sluice`, world-src/river) | P1 | HD brief: Willowrun weir |
| `bld_wizards_spire` | greybox GLB `models/props/pacha_wizards_spire.glb` | P1 | world pacha; HD brief: Pacha, the Waking Glade |
| `pacha_mist_bridge` | greybox GLB `models/props/pacha_mist_bridge.glb` | – | world pacha |
| `pacha_moon_gate` | greybox GLB `models/props/pacha_moon_gate.glb` | – | world pacha |

Six more HD-brief buildings are listed in `PLACEHOLDERS.md` (§"In the HD brief, not in the game yet") as drawn by nothing. They **are** in the game, drawn by the generic interactable views:

| HD id | Object(s) | Drawn as | Evidence |
| --- | --- | --- | --- |
| `bld_bell_frame` | Empty Bell Frame | tome on a stand | `packs/bellmere.ts:138` |
| `bld_mill_rod` | Lightning Rod | lever | `packs/willowrun.ts:195` |
| `bld_ferry` | Ferry | lever | `packs/willowrun.ts:204` |
| `bld_terrace_lanterns` | Terrace Lantern ×5, Stair Lantern ×3 | beacon (an iron brazier) | `packs/maple.ts:175-182` |
| `bld_great_lantern` | Great Lantern | beacon | `packs/maple.ts:184-188` |
| `bld_scroll_altar` | Scroll Case | tome on a stand | `packs/maple.ts:189-193` |

`bld_mistwatch_camp` is the one building with no stand-in at all: the code names it, and nothing draws it. It is counted under **file missing**.

---

## 8. Pacha registry props (53)

**Expected asset.** A `P(...)` entry in `src/content/expansionAssets.ts:155-355`. The bake writes it as `placeholder:<id>`, and `placeholderPropScene` (`src/world/placeholderProps.ts:116-131`) builds it from a primitive (box, cone, dome, card, stick …) or re-tints another mesh. The swap is a file pair plus one line in `EXPANSION_FILES` (`src/assets/expansionFiles.ts`, empty today). A cache that re-uses the chest must keep the `chest_lid` node.

"Placed by" below was found by searching `world-src/` and every pack for the id. **31 of the 53 are placed by nothing:**

- **8** describe an object that exists but draws a generic mesh instead (§9): `prop_rubble_pile`, `prop_bellows`, `prop_casting_mould`, `prop_great_bell_new`, `prop_great_bell_old`, `prop_lost_lamb`, `prop_scarecrow_post`, `prop_bamboo_shoot`. A model for one of these needs a one-word content change (`model: 'tome'` to `model: 'prop_…'`) as well as the `EXPANSION_FILES` line.
- **23** have no object, placement or holder at all. They are the residents' task props (basket, broom, hoe, rake, fiddle, lute, easel, canvas, fishing rod, washboard, bee smoker, sack, satchel, pack, punt, pedlar cart, laundry line, bread oven), `prop_elemental_flowers`, and four caches (`prop_koi_chest`, `prop_rope_crate`, `prop_seed_chest`, `prop_sunken_crate`). `life.ts:54` says the bread oven "waits for world-src/sproutvale". No code holds a prop in a resident's hand. A model for any of these would not appear in the game without new code. They are counted as **file missing**.

| Id | Placeholder now | Placed by | HD priority |
|---|---|---|---|
| `prop_abandoned_pack` | box 0.6 × 0.7 × 0.4 m, #c0602a | packs/frostspine.ts, world-src/mountains | P1 |
| `prop_amber_fan` | `models/props/wild_amber_mineral_fans.glb` re-tinted #ffb040 | packs/life.ts | P2 |
| `prop_bamboo_shoot` | cone 0.3 × 0.6 × 0.3 m, #7aa040 | **nothing** (orphan) | P2 |
| `prop_basket` | cylinder 0.45 × 0.3 × 0.45 m, #c8a060 | **nothing** (orphan) | P3 |
| `prop_bee_smoker` | cylinder 0.15 × 0.3 × 0.15 m, #9a9aa0 | **nothing** (orphan) | P2 |
| `prop_beetle_nest` | dome 1.8 × 0.9 × 1.8 m, #5a4a2a | packs/dreamersPath.ts | P1 |
| `prop_bellows` | box 1.2 × 0.8 × 0.6 m, #6b4a2b | **nothing** (orphan) | P1 |
| `prop_bread_oven` | dome 2 × 1.6 × 2 m, #b0603a | **nothing** (orphan) | P2 |
| `prop_broom` | stick 0.3 × 1.4 × 0.3 m, #b08a4a | **nothing** (orphan) | P3 |
| `prop_cairn_cache` | the chest re-tinted #9a9a9a | packs/frostspine.ts, world-src/mountains | P2 |
| `prop_canvas` | card 0.7 × 0.9 × 0.03 m, #f0ece0 | **nothing** (orphan) | P2 |
| `prop_casting_mould` | cylinder 1.8 × 1.2 × 1.8 m, #a0603a | **nothing** (orphan) | P1 |
| `prop_chained_tome` | box 0.6 × 1.1 × 0.5 m, #3a3a6a, glow #a070ff | packs/pacha/trials.ts | P1 |
| `prop_dream_anchor` | sphere 0.5 × 0.5 × 0.5 m, #d8d0ff, glow #a070ff | packs/dreamersPath.ts | P1 |
| `prop_dreamers_cache` | the chest re-tinted #d8d0e8 | packs/dreamersPath.ts | P1 |
| `prop_easel` | post 0.8 × 1.6 × 0.5 m, #8a6a3a | **nothing** (orphan) | P2 |
| `prop_elemental_flowers` | cone 0.6 × 0.8 × 0.6 m, #d0d0d0, glow #ffffff | **nothing** (orphan) | P1 |
| `prop_ember_flower` | cone 0.7 × 1.2 × 0.7 m, #ff5a2a, glow #ff8a2a | packs/pacha/trials.ts | P1 |
| `prop_fiddle` | box 0.22 × 0.6 × 0.08 m, #a0502a | **nothing** (orphan) | P2 |
| `prop_firewood_cache` | box 1.2 × 0.5 × 0.8 m, #6b4a2b | packs/dreamersPath.ts, packs/frostspine.ts, world-src/mountains | P1 |
| `prop_fishing_rod` | stick 0.05 × 2.2 × 0.05 m, #8a6a3a | **nothing** (orphan) | P2 |
| `prop_frost_lily` | cone 0.6 × 1 × 0.6 m, #bfe8ff, glow #7fc8ff | packs/pacha/trials.ts | P1 |
| `prop_great_bell_new` | cylinder 1.6 × 1.8 × 1.6 m, #c89040 | **nothing** (orphan) | P1 |
| `prop_great_bell_old` | cylinder 1.6 × 1.8 × 1.6 m, #7a5a3a | **nothing** (orphan) | P1 |
| `prop_heart_sockets` | cylinder 0.8 × 1 × 0.8 m, #6a4a2a, glow #ffd890 | packs/pacha/trials.ts | P1 |
| `prop_hoe` | stick 0.25 × 1.5 × 0.1 m, #8a6a3a | **nothing** (orphan) | P3 |
| `prop_illusion_rune` | box 1.6 × 2 × 0.2 m, #b0a0ff, glow #c0d0ff | packs/pacha/gifts.ts | P1 |
| `prop_koi_chest` | the chest re-tinted #c0402e | **nothing** (orphan) | P1 |
| `prop_laundry_line` | `models/props/bellmere_laundry_airer.glb` re-tinted #f8f0e0 | **nothing** (orphan) | P3 |
| `prop_ley_stone` | box 0.8 × 2.2 × 0.6 m, #6a6a7a, glow #9fe0ff | packs/pacha/gifts.ts, packs/pacha/secrets.ts | P1 |
| `prop_lost_lamb` | box 0.35 × 0.45 × 0.7 m, #f0ece0 | **nothing** (orphan) | P2 |
| `prop_lute` | box 0.35 × 0.9 × 0.12 m, #b07040 | **nothing** (orphan) | P2 |
| `prop_moon_low` | sphere 6 × 6 × 6 m, #f0f0ff, glow #c8d0ff | packs/dreamersPath.ts | P1 |
| `prop_pacha_caches` | the chest re-tinted #6a5aa8 | packs/pacha/gifts.ts, packs/pacha/secrets.ts | P1 |
| `prop_pacha_flora` | `models/props/thornwood_stump_bloom.glb` re-tinted #c080ff; also greybox GLB `models/props/pacha_glow_flowers.glb`; also greybox GLB `models/props/pacha_glow_mushrooms.glb`; also greybox GLB `models/props/pacha_spores.glb` | packs/pacha/gifts.ts, packs/pacha/secrets.ts | P2 |
| `prop_pack` | box 0.55 × 0.8 × 0.35 m, #7a5a3a | **nothing** (orphan) | P3 |
| `prop_pedlar_cart` | `models/props/cart.glb` re-tinted #9a6a40 | **nothing** (orphan) | P2 |
| `prop_punt` | box 1.4 × 0.3 × 5 m, #6b4a2b | **nothing** (orphan) | P2 |
| `prop_rake` | stick 0.45 × 1.6 × 0.1 m, #8a6a3a | **nothing** (orphan) | P2 |
| `prop_ring_glint` | sparkle 0.3 × 0.3 × 0.3 m, #e8f4ff, glow #ffffff | packs/life.ts | P2 |
| `prop_rope_crate` | the chest re-tinted #7a8a9a | **nothing** (orphan) | P2 |
| `prop_rubble_pile` | dome 2.4 × 0.9 × 2 m, #8a8a80 | **nothing** (orphan) | P1 |
| `prop_sack` | dome 0.5 × 0.6 × 0.4 m, #c8b080 | **nothing** (orphan) | P3 |
| `prop_satchel` | box 0.4 × 0.3 × 0.15 m, #8a4a2a | **nothing** (orphan) | P2 |
| `prop_scarecrow_post` | post 1.2 × 2 × 0.15 m, #8a6a3a | **nothing** (orphan) | P1 |
| `prop_seed_chest` | the chest re-tinted #8a6a3a | **nothing** (orphan) | P1 |
| `prop_signpost_dream` | post 0.9 × 1.8 × 0.12 m, #8a6a4a, glow #a070ff | packs/dreamersPath.ts | P1 |
| `prop_storm_thistle` | cone 0.7 × 1.8 × 0.7 m, #8a70c8, glow #fff27a | packs/pacha/trials.ts | P1 |
| `prop_sunken_crate` | the chest re-tinted #5a7a6a | **nothing** (orphan) | P1 |
| `prop_uphill_river` | disc 3 × 0.02 × 12 m, #6aa0ff, glow #4060c0 | packs/dreamersPath.ts | P1 |
| `prop_upside_tree` | `models/props/grove_tree.glb` re-tinted #b0a0ff, upside down | packs/dreamersPath.ts | P1 |
| `prop_washboard` | box 0.4 × 0.6 × 0.05 m, #a08a6a | **nothing** (orphan) | P2 |
| `prop_woodpile` | box 2 × 1 × 1 m, #7a5a3a | packs/frostspine.ts, world-src/mountains | P2 |

---

## 9. Quest objects drawn as a tome, lever or beacon

**Expected asset.** An `ObjectDef`'s `model` picks its view (`deferredViews.ts:74-77`, `RpgViews.ts:828-832`). `beacon` and `lever` get `BeaconView` and `LeverView`. **Anything else that is not a registry prop gets `TomeView`**, a book on a stand. All three are built from primitives (`RpgViews.ts:44-62`).

They fit their own base-game objects: the Watchtower Beacon, the Mill Lever, the Frost Tome, the Rootdeep Old Levers, the Sluice Lever. Many expansion objects borrow them for things that are not tomes, levers or braziers:

| Look | Objects | Drawn as | Registry or HD id for it | Evidence |
| --- | --- | --- | --- | --- |
| Rubble pile | Rubble Pile (Bellmere) | tome | `prop_rubble_pile` (unwired) | `bellmere.ts:139` |
| Foundry bellows | Foundry Bellows | lever | `prop_bellows` (unwired) | `bellmere.ts:141` |
| Casting mould | Casting Mould | tome | `prop_casting_mould` (unwired) | `bellmere.ts:145` |
| The new bell | The New Bell ×2 | lever | `prop_great_bell_new` (unwired) | `bellmere.ts:148-150` |
| The old great bell | The Great Bell (Pip's echo) | lever | `prop_great_bell_old` (unwired) | `pacha/secrets.ts:194` |
| Lost lamb | Lost Lamb ×4 | tome | `prop_lost_lamb` (unwired) | `willowrun.ts:185`, `:202` |
| Empty scarecrow post | Empty Scarecrow Post | tome | `prop_scarecrow_post` (unwired) | `willowrun.ts:189` |
| Bamboo shoot | Bamboo Shoot ×6 | lever | `prop_bamboo_shoot` (unwired) | `maple.ts:178`, `:183` |
| Warden's lens | Warden's Lens (Thornwood mill) | tome | none | `c4.ts:288` |
| Gunner wreck | Gunner Wreck ×5 (The Iron Gallery) | lever | none | `c4.ts:289-295` |

Two more borrow a generic mesh where a registry prop already exists and is used elsewhere:

- The Willowrun **Beetle Nest** (`willowrun.ts:188`) is a tome. The Dreamer's Path beetle nest uses `prop_beetle_nest`.
- The Willowrun **Storm Stone** object (`willowrun.ts:199`) is a beacon, beside the `sproutvale_waystone` mesh that stands in for `bld_storm_stone`.

These two are counted under their registry and building ids.

**How to see them.** Bellmere's foundry, the Willowrun hamlet and fields, the Maple Terraces' stairs, the Thornwood mill, and the Pacha dream secrets.

---

## 10. Code-built quest objects (6)

| Object | View | Built from | Where |
| --- | --- | --- | --- |
| Burning Haystack (A10) | `HaystackView` | a half sphere and flame octahedra | `DrakeViews.ts:436-470`; `packs/c6.ts:152` |
| Sheep Decoy (A11) | `SheepDecoyView` | boxes | `DrakeViews.ts:486-510`; `c6.ts:157` |
| Bait Post (A11) | `BaitPostView` | boxes | `DrakeViews.ts:512-540`; `c6.ts:163` |
| Quarry gate barrier | `GateBarrierView` | code (`BossViews.ts:536`) | `packs/m5.ts:184` |
| Quarry gate lock | `GateLockView` | code (`lateViews.ts:38`) | `m5.ts:168` |
| Thrown scrap (Scrapjaw) | `ScrapView` | code (`BossViews.ts:528`) | `m5.ts:67` |

Each needs a view change to load a model, as well as the file. These are base-game objects (Drake and Quarry questlines), so they are seen by every player.

---

## 11. Totems and the Still Cone (9)

- **Totems** (8: `totem_earthspeaker_stake`, `totem_elders_hearth`, `totem_elders_seed`, `totem_ember_quench_pail`, `totem_field_warden`, `totem_seekers_lantern`, `totem_skylure_post`, `totem_turnstone`). A planted keepsake totem is a brown 1 m pentagonal cylinder (`WorldViews.ts:443-470`). The comment says "until models/totems/<id>.glb exists", but no code loads that path yet. Each is earned from a base-game quest (see `PLACEHOLDERS.md`).
- **Still Cone** (`objects.ts:40-41`, "The lever mesh is a stand-in"). It is a too-still cone in Sproutvale's crop rows that Nobu bristles at. The owner's `evil_cone.glb` in the nobu repo is a ready candidate.

---

## 12. Held items (15)

| Item | Now | Status |
| --- | --- | --- |
| 9 Pacha staffs: `itm_staff_bellwood`, `_dreamers_crook`, `_emberbloom`, `_fennel_7`, `_fennel_9`, `_glowcap`, `_heartwood`, `_rimepetal`, `_stormthistle` | an existing staff mesh re-tinted by `tintStaff` (`placeholderProps.ts:144`) | placeholder |
| Gourd Staff (`items.ts:78`) | `staff_sproto`, untinted ("Smells faintly of pie") | placeholder |
| Alien Ray (`packs/c2.ts:76-82`) | no `MODELS` key; the app shows the Sprout Staff. Nothing grants it yet (the comment says "held for area 2") | file missing; `staff_alien_ray.glb` and its LOD1 are in sproto-duel |
| 4 robes: `itm_ferns_rain_shawl`, `itm_keep_guard_robe`, `itm_lamplighters_hood`, `itm_starweave_robe` | the player's robe material tinted | placeholder; a robe mesh needs code (`making-assets.md`, "Held and worn items") |

A new staff contract is `models/staffs/<id>.glb` (cap 12k) plus a `-lod1` (cap 4k) if a save can boot with it. Its origin is the grip, and its axes copy `staff_nobu.glb`, because `PlayerView.setStaff` mounts it on `socket_staff` with an identity transform.

The 10 charms are icon-only by design (`slot: 'charm'`): they are not counted.

---

## 13. Fitness of the shipped GLBs

All 266 non-LOD1 GLBs were read. Each was checked against its role, its cap and the clips the code asks for. Every file is within its cap and has its clips (`npm run check:assets` passes).

| Folder | Files | Source | Role check |
| --- | ---: | --- | --- |
| `characters/` | 4 | own art pipeline (`art/tools`) | Fit: 5.8k–10.4k triangles, 24–56 joints, all `GUNNER_CLIPS` |
| `bosses/` | 4 | sproto-shooter-bosses (mole, dragon, car monster) | Fit: Burrowmother, Drake (+ 1,964-triangle far LOD), Scrapjaw; 18.9k–20.1k, full clip sets |
| `elites/` | 4 | sproto-shooter, -bosses | Fit: Brute, Gatekeeper, Rivet Gunner, laser robot |
| `enemies/` | 18 | sproto-duel and sproto-shooter stage rigs | Fit, by design: Grunt is the shooter's `midget_stage1`, Slinger is `obama_stage1`, Wisp is duel's `sahil_stage1`. Each def keeps the look its source game gave it. `big_coin` re-uses `slinger_vet.glb` at 2.3 m and `sahil_stage1` re-uses `wisp.glb` (`manifest.ts`), both noted in the code |
| `npcs/` | 7 | 5 village bodies (shooter, duel), Condor and Gorilla (own) | Village bodies fit (6.8k–7.7k, `idle`, 256 px). **Condor 1,580 KiB (2048 px textures, 9 materials) and Gorilla 2,351 KiB (1024 px)** are 6–10× the HD brief's character target (≤ 240 KiB). Both are outside the critical download, so not broken: **partial** |
| `mounts/` | 1 | own (`build_bull.py`) | Fit |
| `staffs/` | 14 | sproto-duel, own | Fit. `staff_shooter` and `staff_fighter` are the duel's LOD1 files used as the only LOD, by design (C2) |
| `guns/`, `gear/`, `projectiles/`, `pickups/`, `interactables/` | 9, 2, 6, 4, 2 | own and sproto-shooter | Fit; chest keeps `chest_lid`, shrine keeps `shrine_focus` |
| `life/` | 9 | own (`art/tools/ambient-life`) | Fit: 230–500 triangles, `Flutter`, vertex colours |
| `props/` | 174 (+174 LOD1) | 50 sproto-shooter and sproto-duel imports, 118 env-kit props (own), 27 greybox | 147 are vertex-coloured kit art and fit. The 27 greyboxes are the §7 placeholders. Several imports stand in for named buildings (`grove_shed` for Doctor Sprig's hut, `town_house_red` for the Tarnhollow inn, `market_stall` for the Eyrie camp), listed in §7. `quarry_pillar` re-uses `rock_outcrop.glb`, by design (`manifest.ts`) |
| `world/*/horizon.glb` | 8 | the bake | Fit |

---

## Drawn in code on purpose (not counted)

- **Ambient animals**, 25 species: the base game's hen, pigeon, koi and bat (`AmbientLife.ts`), and the life pack's 21 (`packs/life.ts:239-262`: rabbit, bee, cow, crow, frog, cat, gull, canal fish, sheep, duck, deer, jump fish, egret, squirrel, goat, marmot, snow hare, eagle, otter, salmon, glow snail). Each is one of six procedural shapes in one instanced mesh per species (`AmbientLife.ts:414-430`), by the plan's §9. The HD brief lists `amb_*` models as P3 and says "the placeholder stays acceptable for P3 at launch".
- **Crowds** (`crowd_*`): instanced primitives by design (HD brief §3.2). No content uses them yet.
- **The charms**: icon only.
- **The Watchtower Beacon, Mill Lever, Frost Tome, Old Levers and Sluice Lever**: the generic interactable views are their own look.
- **Effects, sounds, icons and interface**: not 3D models. They are in `PLACEHOLDERS.md`.
