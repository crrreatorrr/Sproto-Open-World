# Pacha expansion: HD art production brief

Companion to the expansion plan (`docs/plans/2026-12-08-pacha-expansion-plan.md`, "the plan") and its asset list (plan §10). Every asset in plan §10 is built first as a placeholder (plan §9). This brief tells the art team what to make later, at full quality, to replace each one. The machine-readable copy is `docs/art/2026-12-08-pacha-hd-assets.csv`, one row per id.

Numbers marked **measured from `<file>`** were read from the repository on 2026-12-08: GLB headers, the check scripts, or a `npm run budgets` run on the `claude-pacha-groundwork` build (31a44af). Numbers marked **target** are set by this brief. Where an entry gives a number without a mark, it is a target.

## 1. Purpose and how to use it

- **One id, one file, one manifest line.** Every asset keeps the id it has in plan §10 (its manifest key). The placeholder registry (`src/content/expansionAssets.ts`, workstream WS-X) and the loader's primitive fallback draw something for every id that has no file. Shipping the HD asset means adding its file and one line in `src/assets/manifest.ts` (`MODELS`, or the audio table) or, for an id with a WS-X placeholder (every icon, prop, effect and new sound), in `EXPANSION_FILES` (`src/assets/expansionFiles.ts`), with the same id. Code, quest data and dialogue do not change. If an asset seems to need a code change, it is out of spec: talk to the content owner first.
- **Keep the placeholder's footprint.** Greyboxes already have their final height, footprint and collider (plan §9). The HD model must fit them within ±5 % in plan and height, or the PR also updates the collider and the bake (`npm run bake:world`), and says so.
- **Reading an entry.** Every entry in §4 gives: id, kind and name; where it is used; the placeholder it replaces; size; silhouette and shape; materials and colours (hex); triangle and texture budget; animations with durations (bosses add their stage changes); sockets; special behaviour; LODs; priority and effort; and what "done" means. Families that repeat (residents, crowds, animals, items, sounds) have a shared spec and one table row each. Entries that **reuse** an existing asset say what the HD pass changes.
- **Priority.** **P1**: the main path and combat readability (Act One, every questline's story characters and creatures, every boss, Pacha's places and the shared effects); the expansion is not shippable without it. **P2**: what a player meets on the way (side characters, items and icons, residents, most props). **P3**: ambient life and polish (crowds, animals, ambience, small effects). The placeholder stays acceptable for P3 at launch.
- **Effort** (target, one artist, including export and review): **S** ≤ 1 day; **M** 2–4 days; **L** 1–2 weeks.
- **Status.** Every row in the CSV starts as `placeholder`. Move it to `in progress`, `review` and `shipped` as the work goes.
- **Rules that hold everywhere.** No real-world brands, logos, readable product names or trademarks (shop signs, letters and labels are blank or use invented glyphs). No imitation of characters, creatures or art from any existing game, film or comic: if a reviewer can name what it looks like, change it. Dialogue and lyrics are the owner's; art never adds readable text.

## 2. Global art direction

### 2.1 House style

The game is chunky, faceted low-poly with a painted, gouache feel (measured from `docs/concepts/town.webp` and `docs/cutscene-art/STYLE_GUIDE.md`):

- **Forms first.** Big, readable shapes with a few chunky bevels; flat-shaded facets, not smoothed. Edges are the form's silhouette: no black outlines, no toon ink.
- **Colour lives in the vertices.** World props are vertex-coloured with no texture of their own, and pick up the one shared 192 px gouache grain (`textures/environment/brush-grain.jpg`, measured from `art/README.md`). Each face takes one colour from its palette list, jittered between neighbours (the env tools pick from lists of 3–7 hexes per material, measured from `art/tools/env/*.py`).
- **Characters and creatures** are chunky 3D with a painted base colour (one material, a small WebP), not photo textures.
- **Proportions.** Heads a little big, hands and feet a little big, silhouettes readable at 30 m. Frog-folk (the Pepes) and the vegetable folk (Sprouts, Broccoli kin) are the people of this world.
- **The dream look.** Dream-touched and Pacha things carry violet light (`vfx_dream_touched`: a Fresnel rim #b48cff and rising motes). They are still built in the house style; the light does the work, not a different modelling style.
- **Telegraphs win.** Nothing may out-shine the combat cues: the parry glint (gold), the unblockable red pulse, the telegraph decals and the warded rune. Every creature, effect and sky is checked against them.

### 2.2 Scale and orientation

- Metres, +Y up, +Z forward, feet (or base) at y = 0, origin at the centre of the footprint.
- The player is 1.818 m (measured from `models/characters/player.glb`). Adult NPCs are about 1.8 m (`fitHeight` in `src/assets/manifest.ts` scales the file to the id's height, so export at real size and let `fitHeight` only correct small errors). Children 1.1 m, the small folk 1.3–1.5 m.
- Doors ≥ 2.2 m tall and 1.2 m wide; stairs 0.2 m risers; walkable ledges ≥ 1.6 m wide (the player capsule's needs, target).
- A name tag sits at body height + 0.32 m (measured from `NpcView` in `src/render/views/RpgViews.ts`); barks and boss crowns anchor at `socket_head`, else at that height.

### 2.3 Palettes

Region palettes are measured from the env tools, one list per material. Use these lists, not new colours, for anything set in a region.

| Region | Source | Key colours |
|---|---|---|
| Sproutvale | `STYLE_GUIDE.md` (terrain, sky and water) | grass #3d6b1c to #5c8026, dirt #614529, path #9e875e, rock #706e66; water deep #1f9ea8, shallow #58d3c4, foam #f2fbfb; sky #4f8fd6 to #8fbfe6, haze #cfe3ef |
| Bellmere | `art/tools/env/town.py` | slate roofs #3463b4 to #28508f, red #b6563a, brick #b5573a, stone #9b9ea9 / #b0a68f, trim stone #cbbb99, cobbles #c9ae8a, wood #8a5a32, moss #8ea63a, flowers #d8302c / #ef7fa8 |
| The Willowrun | `art/tools/env/river.py` | plaster #e6d8b8, timber #6b4a2e, shingle #8a4f36, lit wood #c49563, iron #4f545b, pier stone #c9bfa0, moss #7a8f3c, willow #6f8c4a to #b7d083, reed #6f8f3a, sand #f2d8ad |
| The Maple Terraces | `art/tools/env/zen.py` | lacquer red #e44b30, bridge red #e6533a, black #2b2b2a, plaster #ddd6c6, wood #9c5f36, tile #555a60, stone #adb09d, gravel #fafbfc, moss #7f9a2e, maple #c8202a / #f6922f |
| The Frostspine | `art/tools/env/mountains.py` | peaks #3a384f to #bfb2cc, snow #c9cfe8 to #fbfbfe, cliff #5d5770, rock #77728a to #ece3d6, grass #768a3f, pine #6a7a40, plank #94734f, rope #a8966f |
| The Veilfalls | `art/tools/env/waterfalls.py` | basalt #8f9199 to #2b2e37, moss #9aae4c, fern #6f9a35, water #f6fafc / #93cfd1 / #7fb0c4, mist #eff3f6, crystal #a3ecff to #346bd8, step stone #cfc4a2, rope #b59b6b, rainbow #f07878 … #b98ae0 |
| The Rootdeep | `STYLE_GUIDE.md` (cave light) | cave fog #050608, hemisphere #6a7a8a, torch #ffc98a; rock from the Sproutvale rock tint, darkened |

The **game colours** are measured too and are never re-used for decoration where they could be read as a cue:

| Role | Hex | Source |
|---|---|---|
| Burn / chill / frozen / shock | #ff8a2a / #7fc4ff / #e6f6ff / #fff06a | HUD status colours |
| Arcane rune / mote | #7ff4ff / #b48cff | `src/render/fx/powers.ts` |
| Zap, flames | #ffe04a, #fffbe0; #ffc24a, #ff7a1e | spell effects |
| UI gold (accent), danger | #f0c548, #e2685a | `src/styles.css` |
| Panel, ink | #161e12 at 82 %, #fdf8ec | `src/styles.css` |
| Blank coin | #f2c230 | `EnemyViews.ts` |

**Targets set by this brief:**

| Palette | Key colours |
|---|---|
| The dream layer | shadows #2a1f4f, mid #6b4fa0, highlight #f3eedb, mote #b48cff / #e9dcff, petals #f2c4e0, warm light #fff6d8; greens desaturated about 40 % |
| Pacha, shared | sky #2b1d52 → #6b4fa0 → #c77fb8, fog #e8a6c8, moss #9fc27a / #6f8a4a, moonstone #d9d6f0 / #b8b0c8 / #8f86a8, living wood #5a3e32 / #6a4a3a, path #c9b8a0, moonlight #d9d6f0 |
| The Emberbloom Fields | flowers #ff6a2a / #e0472f, hearts #ffb060, cracked ground #7a4a32, ash #4a3a36, charred #2a2020 |
| The Rimepetal Mire | petals #a3ecff / #e2fbff, mire water #3d5a5e, reeds #6f8a7a, frost #fbfbfe |
| The Stormthistle Heights | thistle #7b6bd8 with #ffe04a sparks, cliffs #4b4766 / #5d5770, grass #8a9a4b |
| The Moonlit Library | stone #b8b0c8 / #8f86a8, ink #1c1830, pages #efe6cf, glow #b48cff / #7ff4ff |

The five Pacha areas must be told apart by colour alone in a greyscale-blurred screenshot test at 100 m (target): warm orange, pale ice-blue, violet with yellow, ink-dark with cyan, and the Glade's green and moonstone.

### 2.4 Naming and paths

- The file name is the id: `models/<folder>/<id>.glb`, `<id>-lod1.glb` beside it (the props convention, measured from `public/assets/models/props/`).
- Folders: buildings and props `models/props/`; characters `models/npcs/`; creatures `models/enemies/`, elites `models/elites/`, bosses `models/bosses/`; held items and staffs `models/staffs/` or `models/gear/`; ambient animals `models/life/`; icons `icons/<id>.png` + `icons/<id>.svg`; sounds `audio/<group>/<id>.webm` + `.m4a` (see §2.7 for why the subfolder matters).
- Kit pieces: `<id>__<piece>` (for example `bld_mistwatch_camp__tent_a`). Variants of one id are tints of one file, not new files, unless the entry says otherwise. Multi-file ids (three icons under one id, a sound set) use `<id>__<suffix>`.
- Boss stages: `<id>_stage<n>.glb` (measured from `models/enemies/agent_stage1.glb` …); a far LOD is `<id>_far.glb` (measured from `drake_far`).
- Nodes the code drives (`chest_lid`, `door`, `wheel_l`, `tome_<n>`) are named exactly as the entry says.
- Sockets are empty nodes: `socket_staff`, `socket_weapon` and `socket_weapon_l` under `mixamorig:RightHand` / `LeftHand` (measured from the class bodies). New in this expansion (target): `socket_head` (top of the head, for barks and crowns), `socket_drop` (where a dropped item appears), `socket_fx` (where a body effect emits), `socket_crown`, and the per-entry sockets an entry names.
- Every new file is listed where `scripts/check-assets.mjs` expects it (the OWN set, `IMPORTED.json` for anything bought, or `art/source/env/ENV_PROPS.json` for world props), or the check fails.

### 2.5 Formats

| What | Format | Measured from |
|---|---|---|
| Models | glTF binary (`.glb`), Y-up, metres, one scene; Draco or meshopt off unless the folder already uses it | `public/assets/models/**` |
| Model textures | WebP inside the GLB, power of two; base colour, optional emissive and normal (at most 3 maps) | NPCs and creatures |
| World props | vertex colours (`COLOR_0`), no textures, the shared brush grain | `models/props/*.glb` |
| Icons | 128 px PNG master (clear background) + 24 px SVG using `currentColor` | keepsake icons in `icons/` |
| HUD glyphs | inline SVG, 24 viewBox, drawn at 16–18 px | `src/ui/icons.ts` |
| Sound | Opus mono 48 kHz in `.webm` + AAC `.m4a` fallback; music and ambience beds may be stereo | `public/assets/audio/` |
| Loudness | SFX about −10 to −20 LUFS, true peak ≤ −1 dBTP (target; today's files peak up to +2 dBTP, measured); music −23 LUFS integrated (measured: `musicBattle` −23.7 LUFS, ~89 kbps) | `audio/*.webm` |
| Sky and map paintings | JPEG or WebP, 2048 × 1024 sky, 1024 px map | regions' `map.webp` (17–103 KB) |
| Animation | keyed at 24 fps (measured from every rigged GLB); the sim runs at 30 Hz | `src/sim` |

Never run `gltf-transform optimize` on a file that has sockets or code-driven nodes: it strips or merges them (measured from `art/README.md`).

### 2.6 LOD rules

- **World props and buildings:** a LOD1 file for every `models/props/` file (required by `check-assets`). LOD1 is 25–33 % of LOD0's triangles (measured: clock tower 9,772 → 2,927, mill 8,922 → 2,652, temple 6,454 → 1,923, watchtower ruin 7,718 → 2,314, `zen_lantern` 702 → 224). Keep the silhouette; drop bevels, trim and small parts.
- **Horizon:** big landmarks also appear in the region's `horizon.glb` as a ≤ 10 % silhouette (measured: horizons 34–145 KB, up to 17.9k triangles).
- **Creatures and characters:** one file, no LOD1, except giant bosses seen from afar, which add a `_far` file at about 10 % (measured: `drake_far` 1,964 triangles, 106 KiB).
- **Staffs:** LOD1 ≤ 4k (measured cap in `check-assets`; sibling staffs ~3.4k).
- **Effects:** a particle budget for high, medium and low quality (default: low is half of medium, medium half of high).
- **Life:** no LODs; crowds and animals are capped by count instead (crowds 6 / 12 / 20, animals 8 / 14 / 20 per quality, plan §5.6).

### 2.7 Budgets

Triangle caps are measured from `scripts/check-assets.mjs`; typical sizes are measured from the files. The HD budget is the target this brief sets (usually under the cap, to leave room).

| Kind | Folder | Cap (check-assets) | Measured today | HD target |
|---|---|---|---|---|
| B building, structure | `props/` | 4k; landmarks 10k | landmarks 6.5–9.8k (LOD1 1.9–2.9k), about 15 KiB per 1k triangles | building ≤ 4k / LOD1 ≤ 1.2k, ≤ 80 KiB; landmark ≤ 10k / ≤ 3k, ≤ 200 KiB; kit pieces ≤ 3k each |
| C character | `npcs/` | 22k | 6.7–7.7k, 1 material, 256 px WebP (1–3 maps), 24 or 56 joints, `idle` only, 106–242 KiB | story character ≤ 12k, 512 px, ≤ 240 KiB; resident ≤ 6k, 256 px, ≤ 160 KiB; crowd ≤ 1.2k, vertex colour, ≤ 30 KiB |
| M creature | `enemies/` | 9k | 7.4–7.8k, 512 px, 24 joints, 13 clips, 252–273 KiB | ≤ 9k, 512 px × ≤ 3 maps, ≤ 280 KiB |
| M elite, boss | `elites/`, `bosses/` | 22k | elites 18–20k, 491–621 KiB; bosses 18.9–20.1k, 512 px × 3, 699–805 KiB | ≤ 20k, ≤ 800 KiB; far LOD ≤ 2k |
| M animal | `life/` | 400 (insects), 650 (birds) | 230–500 triangles, 28–59 KiB, 1–6 rigid primitives, `Flutter`, no textures | ≤ 650 (the PR adds each to the 650 tier), ≤ 50 KiB |
| P prop | `props/`, `interactables/` | 4k | `zen_lantern` 702; chest 670 (9 KiB, `chest_lid`); shrine 704 (14 KiB, `shrine_focus`) | ≤ 2.5k / LOD1 ≤ 750, ≤ 30 KiB; held ≤ 800, ≤ 15 KiB |
| I item | `icons/`; models in `staffs/`, `gear/`, `pickups/` | staffs 12k (LOD1 4k); gear 4k; pickups 1k | sibling staffs ~10k, 754–1158 KiB; own staffs 364–876 triangles, 26–50 KiB; pickups 80–444 | icon ≤ 18 KiB; staff ≤ 4k, ≤ 150 KiB; held icon model ≤ 1k, ≤ 35 KiB |
| V effect | code + sprites | – | sprites 64–128 px | ≤ 40 KiB (big set pieces ≤ 120 KiB); ≤ 160 live particles on screen |
| A audio | `audio/` | – | SFX 0.06–2.2 s; `musicBattle` 16.26 s loop | SFX ≤ 50 KiB (both formats); loops ≤ 500 KiB; music ≤ 2.1 MiB |
| U interface | CSS + SVG | – | enemy bar 120 × 8 px; compass 30 px tall; relic cards 64 / 72 / 128 px; portrait 128 px | ≤ 30 KiB per element |

**Byte budgets** (measured from `scripts/check-budgets.mjs`, run on the groundwork build):

| Budget | Cap | Measured | What it means for art |
|---|---|---|---|
| Critical path to playable, per class | 6 MiB (6,144 KiB) | wizard 6,018; soldier 6,035; pepe_warrior 6,133; pepe 6,001 KiB | **11–143 KiB of headroom.** Nothing new may join the critical path. See the three rules below. |
| A world cell (bin + json) | 120 KB | largest 30.6 KB | room to spare |
| A region folder (`world/<id>`) | 30 MiB | mountains 5,136; river 6,932; rootdeep 1,645; sproutvale 1,696; town 3,507; waterfalls 5,176; zen 3,432 KiB | room to spare; Pacha's target is about 4 MiB |
| Title shell | 150 KiB | – | art never touches it |

The three critical-path rules (target):

1. **Sproutvale's village and its ring** (cells cx 2–5, cz 0–2) count toward the critical path with every prop they place, LOD0 and LOD1. A new asset placed there (for example `prop_bread_oven`, and anything the Act One dream layer bakes into those cells) must load after Play (placed by code by distance, not baked into the ring), or its PR must show the budget still passing.
2. **Every top-level `assets/audio/*.webm`** counts (the check lists that folder as the combat sounds). New sounds go in a subfolder (`audio/pacha/`, `audio/life/`, `audio/<region>/`) and load on demand; a PR that puts one at the top level fails the budget.
3. **The village's own files** (the shrine, chests, pickups, the five villager NPCs, the square's props) are on the critical path. An HD pass that re-tints one of them for Pacha (`bld_pacha_shrine`) makes a **new file** with its own id; it never edits the shared file.

## 3. Per-kind specs

Every entry in §4 builds on these. "The standard checks" in an entry means the list at the end of its kind.

### 3.1 B: buildings, structures and places

- **What:** anything the player walks around, in or on: houses, landmarks, walls, bridges, arenas, kits of pieces, and whole regions (`world_pacha`).
- **Build:** vertex colour from the region palette (§2.3), the shared brush grain, flat-shaded facets. Emissive only where the entry says (windows, runes, glow). Interiors are only as deep as the door shows, unless the entry is an arena or an interior.
- **Collision:** a box collider with half extents in world-src (measured from `region.json` props), or a simple collider mesh named `<id>__col` for walkable shapes (stairs, bridges, arenas). Walkable surfaces stay within the placeholder's heights.
- **Kits:** a kit is one id with pieces named `<id>__<piece>`, each piece a prop with its own LOD1. The bake places pieces; the brief gives the pieces and their budgets.
- **Regions:** baked through `npm run bake:world -- <id>`; terrain colour by splat re-tint; a horizon piece and a 1024 px map painting.
- **The standard B checks:** `npm run check:assets` passes (triangle cap, LOD1 present, file tracked); `npm run budgets` passes; the footprint and height match the greybox within ±5 % (or the collider and bake are updated in the same PR); a LOD1 swap at the streaming distance shows no pop in silhouette; no readable text or brand on any sign.

### 3.2 C: characters

- **What:** story characters (named, with quests and portraits), residents and travellers (shared kit, §10.8), and crowd figures (instanced, rigid).
- **Rig:** a humanoid with Mixamo bone names (`mixamorig:*`, measured from the class bodies), 24 joints for simple bodies, up to 56 with fingers (measured). Skinned to one material.
- **Clips (24 fps):** `idle` (4–6 s loop) is required. `check-assets` checks clips per file from a table (measured: the five village NPCs must have `idle`, the bosses their full sets); the PR that ships a model adds its id and clips to that table. Story characters add `talk` (2–3 s loop), `walk` (≈ 1.1 s cycle at 1.4 m/s), `react` (1 s), and the gestures the entry names. Clips play in place (`inPlace` in the manifest); the sim moves the body.
- **Sockets:** `socket_head` (target, every character); `socket_weapon` / `socket_weapon_l` under the hands for anything held. Held props are separate GLBs built to the class bodies' gun contract: origin at the fist's grip, +Z along the shaft, +Y up, so they parent with an identity transform.
- **Portrait:** story characters get a 128 px portrait rendered from the model (front three-quarter, neutral key light, the panel colour behind; target) for the dialogue box.
- **Crowds:** one primitive per type (one InstancedMesh), vertex colour, no skin; motion is code (a walk bob and a task sway).
- **The standard C checks:** `check:assets` passes (cap, `idle` present, file tracked); the model stands at its id's height within ±3 % before `fitHeight`; the name tag at height + 0.32 m does not clip the hat or hair; every named clip exists and loops without a pop; held props seat in the hand with an identity transform; read at 20 m by silhouette and main colour, matching the placeholder's tint.

### 3.3 M: creatures, bosses and animals

- **What:** enemies and elites (`enemies/`, `elites/`), bosses (`bosses/` or staged files in `enemies/`), and ambient animals (`life/`).
- **Rig:** skinned, any skeleton (24 joints is the measured enemy norm); floaters and swarms may be rigid with node animation.
- **Clips (24 fps), creatures:** `idle`, a locomotion clip (`walk` or `run`; floaters glide on `idle`), `hit` (0.3–0.5 s), `stun` (loop), `defeat` (1–1.5 s; the view then sinks and dissolves the body), and one clip per move the entry names (measured from `src/render/views/EnemyViews.ts`). A move clip is scrubbed over the sim's wind-up, active and recovery: **put the contact frame at the end of the wind-up section** and keep the wind-up readable from 15 m. The measured enemy set is `idle, run, cast, cast_big, hit, defeat, roll, victory, jump, stun, strafe_l, strafe_r, run_back`; a new creature may use those names where they fit.
- **Bosses:** one model with stage changes, either `stageModels` (a file per stage, `<id>_stage<n>.glb`) or `stageScale` on one file (measured from `EnemyViews.ts`), as the entry says. `roar` (1.5–2.5 s) plays at every phase change. `vfx_boss_crown` anchors at `socket_head`. Each stage reads as the same creature, changed.
- **Telegraph colours:** the parry glint (gold) and the unblockable red pulse are drawn by `BodyGlow` on the body; the base colour must not be gold or red where those must read (target: leave ≥ 30 % of the body a mid value that takes the glow).
- **Warded and dream-touched:** dream-touched bodies use `vfx_dream_touched`; warded Pacha creatures carry the moonstone ward sigil (#d9d6f0 hexagon) in the emissive mask.
- **Animals:** rigid parts, 1–6 primitives, vertex colours, no textures, node clips (`check-assets` requires a `Flutter` clip for `life/` models; the PR that adds ground animals extends that rule to their `idle`).
- **The standard M checks:** `check:assets` passes (cap for the folder, file tracked, the id's clips added to its clip table); every clip the entry and `EnemyDef` name exists; contact frames land at the end of the wind-up; a parry glint and a red pulse are the strongest colours on the body; the death dissolve hides every part (no floating props); bosses: every stage loads, `roar` plays at each phase change, the crown never clips the head.

### 3.4 P: props and interactables

- **What:** things placed in the world (crates, flora, quest objects), things you use (chests, levers, caches, trial objects), and held props.
- **Build:** as B (vertex colour, brush grain), smaller; LOD1 for every `models/props/` file; interactables in `models/interactables/` keep the node names the code drives (`chest_lid`, a `<id>_focus` clip, measured from the chest and shrine).
- **Collision:** box half extents, as B; held props have none.
- **Glow:** a usable object has a soft emissive cue (#fff6d8 at 30–50 %, target) so it reads as usable at night and in the dream.
- **The standard P checks:** `check:assets` passes (cap, LOD1, tracked); the footprint matches the placeholder; every code-driven node exists with its exact name; usable objects read as usable at 15 m by day, night and in the dream.

### 3.5 I: items

- **What:** inventory items (an icon), and a model when it is held, worn, placed or dropped (staffs, keepsakes on a shelf, hearts in a socket).
- **Icon:** a 128 px PNG master on a clear background and a 24 px SVG that uses `currentColor` (measured from the keepsake icons). One object, three-quarter view, a 2 px safe margin, readable at 24 px: test at 24 px before painting detail. The item's colour is its element or material colour from §2.3.
- **Tomes, sigils, rank sigils, hearts:** one shared frame per family, re-coloured per item (target), so a family reads as a set.
- **Staffs:** `models/staffs/`, ≤ 4k (LOD1 ≤ 1.2k), `socket_staff` at the grip; tip effects at `socket_fx`.
- **The standard I checks:** the icon reads at 24 px on the panel colour (#161e12 at 82 %); the SVG is a single path set using `currentColor`; no text on the icon; models pass `check:assets` for their folder.

### 3.6 V: visual effects

- **What:** spell looks, hit effects, world moments, screen grades and skies.
- **Build:** sprites (64–128 px atlases, WebP) and the game's existing particle and decal systems (`MomentFx`, `TelegraphDecal`); additive for light, alpha for smoke and dust. New spells sit on an existing spell effect and keep its timing and pool (plan §6.5 "Built on"); they change the look.
- **Colour:** element colours from §2.3, unchanged.
- **The standard V checks:** stays under its particle budget on high, medium and low; never hides a telegraph decal, the parry glint, the red pulse or the warded rune; adds ≤ 0.3 ms of frame time on low (target, measured with the perf test); its duration matches the sim event it shows.

### 3.7 A: audio

- **What:** one-shots, sound sets, loops (ambience beds, busking), music and voice.
- **Build:** §2.5 formats. One-shots mono; music and ambience beds may be stereo. Loops cut at a zero crossing, loop-tested 3 times end to end. Sets ship 2–3 variations per sound (`<id>__<name>_<n>`).
- **Mix:** today's per-sound volumes in `AudioManager` run 0.25–0.75 (measured); entries give the target mix level. Music plays through `MusicDirector` at LEVEL 0.6, with a 1.8 s fade in, 2.2 s fade out and +4 % rate per boss phase (measured), so a boss theme must still sound right 8 % faster.
- **Path:** `audio/<group>/`, never the top level (§2.7).
- **The standard A checks:** both formats present and the same length within 10 ms; loudness and peak per §2.5; loops seamless; no sung or spoken words unless the entry is voice and the owner approved the lines; no recognisable existing melody.

### 3.8 U: interface

- **What:** HUD elements, panels, bubbles and markers.
- **Build:** CSS with the game's variables (`--panel`, `--ink`, `--accent`, `--danger`, measured from `src/styles.css`) and inline SVG glyphs on a 24 viewBox. Images only where the entry says.
- **The standard U checks:** readable at 1280 × 720 and on a 375 px wide phone; works with a gamepad (focus ring visible); colour is never the only signal; no layout shift when it appears.

## 4. The assets

One entry per id, grouped as plan §10 groups them. Hero assets have their own entry; repetitive families have a shared spec and a table row each. "The standard K checks (§3.N)" refers to the end of that kind's spec.

### 10.1 Shared by every story

#### Effects

##### `vfx_dream_grade` · V · The dream look
- **Where:** All overworld (dream layer); every dream: A2–A5, the dream secrets. **Replaces:** colour grade only. **Size:** full screen; moon 60 m across at ~400 m.
- **Look:** Three layers. A screen grade (violet shift, lifted blacks, a soft bloom on bright edges, a gentle vignette), a huge pale moon card hung low over Watchtower Hill, and slow petals that fall in world space around the player. Edges soften (a light depth blur past 120 m), never a fisheye or a wobble.
- **Materials and colours:** Grade pushes shadows toward #2a1f4f and highlights toward #f3eedb; mid sky #6b4fa0; petals #f2c4e0 with a #fff6d8 rim; the moon #f3eedb with a faint #b48cff halo. Saturation of greens drops about 40 % so #3d6b1c grass reads as #4a5a3c.
- **Animations:** The grade fades in over 1.5 s as `sfx_sleep` swells and out over 0.4 s on `sfx_wake`. Petals fall at 0.3–0.6 m/s with a slow spin, 6–10 s life each.
- **Sockets and behaviour:** Driven by the dream flag only (no geometry in cells). Must not hide telegraph decals or the warded rune: test those colours against the grade.
- **Budget:** 0 particles in the grade; petals ≤ 200 high / 100 medium / 50 low; 512 px moon card WebP; 128 px petal atlas (4 frames).
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6), and a waking and a dreaming screenshot of the Watchtower Shrine are signed off, telegraph decals still read at 15 m, and the frame time on low is no worse than 0.3 ms.

##### `vfx_dream_touched` · V · Dream-touched glow
- **Where:** All regions; Hush Moth, Spark Hare, Lantern Moth, Whisper Wraith, every Pacha creature. **Replaces:** violet emissive. **Size:** wraps any body 0.3–8 m.
- **Look:** A rim of violet light on the creature's silhouette (Fresnel, not a halo card) and a few motes that peel off its back and rise 1–1.5 m before fading. Reads as "this thing came from a dream" at 30 m.
- **Materials and colours:** Rim #b48cff (the game's arcane mote colour, measured in fx/powers.ts) at 60 % on a 2.4 s pulse; motes #e9dcff cores with #b48cff edges, additive.
- **Sockets and behaviour:** Sits under the BodyGlow telegraph colours (gold glint, red pulse) so a wind-up always wins. Every creature brief that says dream-touched uses this unchanged.
- **Budget:** ≤ 24 motes per creature, ≤ 160 across the screen (MomentFx's pool); 64 px mote sprite; emissive mask from the creature's own texture.
- **Priority:** P1, effort S. **Done when:** the standard V checks (§3.6), and a parry glint and an unblockable red pulse are still the strongest colours on a dream-touched body.

##### `vfx_boss_crown` · V · Boss crown
- **Where:** All regions; every named boss (25). **Replaces:** a ring of light. **Size:** ring 0.6 × body radius, 0.3 m over the head.
- **Look:** A thin, broken ring of light, like a crown of five short arcs with a star at each tip, floating flat over the head and turning slowly. Never a solid halo (that reads as holy, not as a boss).
- **Materials and colours:** Arcs #fff6d8 to #f0c548 (the UI accent), stars #fffbe0; in Pacha the arcs pick up the land's colour at 30 %.
- **Sockets and behaviour:** Anchors to `socket_head` + 0.3 m when the creature has one, else body height + 0.3 m. Scales with the boss's stage. Hidden during the death dissolve.
- **Budget:** ≤ 12 sparkles; 128 px ring sprite + 64 px star.
- **Priority:** P1, effort S. **Done when:** the standard V checks (§3.6), and the crown never clips a horned or tall head in any stage, and reads at 40 m.

##### `vfx_warded_hit` · V · Warded hit
- **Where:** Pacha; every physical hit on a warded creature. **Replaces:** grey spark. **Size:** 0.4 m burst at the contact point.
- **Look:** A dull, deflected spark: a flat hexagonal ripple shows the ward for a moment where the blow landed, and a few grey sparks skitter off sideways. Smaller and duller than a normal hit, so "this did nothing" is clear at once.
- **Materials and colours:** Ward ripple #d9d6f0 (moonstone) at 40 %, sparks #9a9a9a to #c8c8c8 (the resist grey of the HUD); no gold, no red.
- **Sockets and behaviour:** The parry riposte is not warded and must use the normal hit effect. Pairs with `sfx_warded_thud`.
- **Budget:** ≤ 14 sparks, once; 64 px spark + 128 px hex-cell ring.
- **Priority:** P1, effort S. **Done when:** the standard V checks (§3.6), and side by side with a normal staff hit, testers can tell which did damage without the numbers.

#### Interface

##### `ui_lucidity_meter` · U · Lucidity meter
- **Where:** HUD (dream layer); every dream. **Replaces:** a bar. **Size:** 72 × 72 px at 1× (144 px master); sits left of the vitals.
- **Look:** A crescent moon that empties from its horns toward the middle as lucidity falls (100 to 0). A dream anchor fills it back in a quick swell from the centre. Under 20 it flickers; at 0 it closes like an eye.
- **Materials and colours:** Full #f3eedb with a #b48cff rim; empty #2a1f4f at 60 %; low-state flicker #e2685a (the UI danger red) on the rim only.
- **Sockets and behaviour:** States: hidden (awake), full, draining, gaining (+30 swell, 0.4 s), low (< 20), empty (close, 0.6 s). Gamepad: no input. Must sit beside the HP bar without covering the spell bar on a 375 px-wide window.
- **Budget:** n/a; SVG (currentColor parts) + 144 px PNG master.
- **Priority:** P1, effort M. **Done when:** the standard U checks (§3.8), and every state is in the HUD story (a screenshot per state at 1× and 2×) and it reads at 375 px wide.

##### `ui_mastery_ranks` · U · Mastery rank badges
- **Where:** Skills tab, Pacha; Magic Mastery 1–10. **Replaces:** numbers. **Size:** 64 × 64 px badge, 24 px inline glyph.
- **Look:** Ten badges that grow from a sprout (1) through bud, leaf pair, sapling, bloom, fruit, crescent, half moon, full moon, to a full star (10). Each keeps one round frame so they read as one family; the growth sits inside it.
- **Materials and colours:** Frame #f0c548 on #161e12; ranks 1–5 green-gold (#9fc27a to #f0c548), 6–9 moon (#d9d6f0), 10 star #fff6d8 with a #b48cff glow.
- **Sockets and behaviour:** States: locked (dim ink #d8d0bc at 40 %), current (gold outline 2 px, as the relic sockets), earned, rank-up (one 1.2 s flourish on the toast).
- **Budget:** n/a; 10 × SVG + 128 px PNG masters.
- **Priority:** P1, effort M. **Done when:** the standard U checks (§3.8), and the ten read apart at 24 px and the current one is clear with a gamepad focus ring on it.

##### `ui_ley_compass` · U · Ley Compass needle
- **Where:** HUD, all overworld; after "The Wizard's Gifts". **Replaces:** an arrow. **Size:** a 30 px needle that rides the existing 30 px compass strip.
- **Look:** A brass compass needle with a small star at its tip that sits on the top compass strip and swings toward the nearest Ley Stone you haven't touched, with a short overshoot and settle.
- **Materials and colours:** Brass #c9a24a with #f0c548 light edge, star #fff6d8; dims to #d8d0bc when none are left.
- **Sockets and behaviour:** States: seeking (swing and settle 0.5 s), pointing, found (the star pops when a stone is touched), none left (dim). Must not cover the cardinal letters.
- **Budget:** n/a; SVG + 2× PNG.
- **Priority:** P1, effort S. **Done when:** the standard U checks (§3.8), and it reads on the strip at 200 px and 440 px widths.

##### `ui_warded_rune` · U · Warded rune
- **Where:** HUD (enemy bar); every Pacha creature. **Replaces:** a glyph. **Size:** 16 px beside the 120 × 8 px enemy bar (24 px view box).
- **Look:** A small hexagonal shield with a single rune line through it, in the same 24 px drawing style as the HUD's affinity icons (2 px strokes, round caps).
- **Materials and colours:** #d9d6f0 at rest; flares #fdf8ec for 0.3 s when `vfx_warded_hit` plays.
- **Sockets and behaviour:** Sits with the affinity icons under the bar. States: shown, flare, hidden (a riposte window may hide it, owner's call).
- **Budget:** n/a; SVG currentColor.
- **Priority:** P1, effort S. **Done when:** the standard U checks (§3.8), and it reads at 16 px next to the weak and resist icons.

#### Audio

All Opus in `.webm` plus an AAC `.m4a` fallback, as every sound today (§2.5).

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `sfx_sleep` | A | Falling asleep | All overworld shrines; every Sleep prompt | the shrine sound | 2.5–3 s one-shot | A soft, slow swell: a breath out, a low choir pad rising and a high chime at the top as the screen fades. Peak −1 dBTP, about −20 LUFS; mix 0.5. | n/a; Opus + AAC | P1 · S |
| `sfx_wake` | A | Waking | All overworld shrines; dream ends (lucidity 0 or the shrine) | the shrine sound | 0.8–1.2 s one-shot | A sudden breath in with a short reversed swell, ending dry; never a scream or an alarm. About −16 LUFS; mix 0.55. | n/a; Opus + AAC | P1 · S |
| `sfx_warded_thud` | A | Warded thud | Pacha; physical hits on warded creatures | the block sound | 0.25–0.4 s one-shot | A muffled, glassy thud, like hitting a pillow over glass: clearly duller than `clash`. About −18 LUFS; mix 0.5. | n/a; Opus + AAC | P1 · S |
| `mus_dream` | A | Dream music | All overworld (dream layer); every dream | the Sproutvale theme, slowed | 60–90 s seamless loop | A slow lullaby for celesta, soft pads and a low bowed string, in a key that sits under the old song's melody so `mus_old_song` can answer it later. Loop points sample-exact; −23 LUFS integrated (as `musicBattle`); fades as MusicDirector does (1.8 s in, 2.2 s out). | n/a; Opus stereo 80 kbps + AAC 96 kbps | P2 · L |

### 10.2 Act One: The Dreamer's Path

#### Characters

##### `npc_granny_nod` · C · Granny Nod, the dream-reader
- **Where:** Sproutvale; A1–A5, "Dream Secrets", "The Last Verse". **Replaces:** greybox 1.5 m, night blue. **Size:** 1.5 m tall, capsule r 0.35.
- **Silhouette and shape:** Tiny and stooped (the spine bent so her eyes sit at 1.3 m), a round back under a heavy shawl, small quick hands. Big, heavy-lidded sleepy eyes are the face's whole read. The journal is chunky, tied with string, held under the left arm.
- **Materials and colours:** Shawl night blue #1f2a52 with a stitched star pattern in #f3eedb (stars as plain dots and crosses, never letters); dress #5a4a6a; journal cover #7a4c29 with a #f0c548 clasp; frog-folk skin by default (the owner may pick).
- **Animations:** idle 5 s (sways, a slow blink, nods off for a beat and jerks awake); talk 3 s (taps the journal); walk 1.2 s cycle at 0.9 m/s (shuffling); react 1.2 s (peers up at you); task_read 6 s loop (reads the journal, licks a finger, turns a page).
- **Sockets and behaviour:** Journal on `socket_weapon_l`; `socket_head` for the bark bubble. Waking layer only.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_voice_in_dream` · C · The Voice in the Dream
- **Where:** Sproutvale (dream); A3, A4. **Replaces:** see-through greybox. **Size:** 2.0 m (the Grand Wizard's height).
- **HD pass on a reuse:** No new mesh. The HD pass is a material variant of `npc_grand_wizard`: body near-black #1a1530 at 70 % opacity, a starlit Fresnel edge #fff6d8 to #b48cff, slow drifting star specks inside the silhouette. The face is never clear: the hat brim and beard sit in shadow and no eye highlight shows. Dream layer only.
- **Budget:** 0 new (uses `npc_grand_wizard`); a material variant only; rig: the Grand Wizard's rig.
- **Priority:** P1, effort S. **Done when:** the standard C checks (§3.2), and from every camera angle in the A3 beacon spot the face stays unreadable, and the shared model loads once for both keys.

#### Creatures

##### `mon_fadeling` · M · Fadeling
- **Where:** Sproutvale (dream); A3, A4. **Replaces:** floater, grey and see-through. **Size:** 1.6 m tall, body r 0.45.
- **Silhouette and shape:** A faded, half-there wisp of a figure, like a forgotten dream: a hooded head, sloping shoulders and arms that trail off into threads below the waist; no legs. The outline is soft and frayed, the inside hollow and see-through.
- **Materials and colours:** Grey #a7a3b8 at 55 % opacity, threads fading to 0; a cold inner light #e9dcff where a face would be; dream-touched rim from `vfx_dream_touched`.
- **Animations:** idle 3 s hover loop (threads ripple; used as its locomotion, like the Hex Wisp); touch 1.6 s (reaches both arms, contact at 0.6); hit 0.35 s (the form smears sideways); stun 1 s loop (flickers out and back); defeat 1.5 s (unravels into motes, then the dissolve).
- **Sockets and behaviour:** `socket_head`. Dream layer only. Its touch drains lucidity, so the touch must read as gentle, not a strike.
- **LOD:** single
- **Budget:** ≤ 7,000; 512 px base + 256 emissive mask; rig: floater rig, ~20 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_great_fadeling` · M · The Great Fadeling (boss)
- **Where:** Sproutvale (dream); A3 "Holding On" boss drop (Lucid Shard). **Replaces:** big floater. **Size:** 4.5 m tall, body r 1.4.
- **Silhouette and shape:** A fog-grey giant of a Fadeling: the same hood and trailing threads, but heavy, slumped shoulders and huge open hands. Three dream anchors orbit its chest on short tethers of light, which it uses to pull anchors away from you.
- **Materials and colours:** Fog #8c879e to #c9c4d8 at 65 %; anchors #f3eedb cores; tethers #b48cff; inner face light #e9dcff.
- **Animations:** idle 4 s; pull 2.2 s (one hand reaches, an anchor tears loose; contact 0.8); sweep 2 s (both arms; contact 0.7); roar 2 s (phase change: the hood flares open); hit 0.4 s; stun loop 1.2 s; defeat 2.5 s (it folds in on itself and the Lucid Shard drops from the chest). Stage 2: two anchors left, threads longer; stage 3: one anchor, the outline tears and flickers.
- **Sockets and behaviour:** `socket_head` (crown), `socket_anchor_1`–`_3` on the orbit joints, `socket_drop` at the chest for the Lucid Shard. Dream layer only.
- **LOD:** single (arena fight)
- **Budget:** ≤ 18,000; 1024 px base + 512 normal + 512 emissive; rig: the Fadeling rig, scaled, + 6 anchor joints.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3), and the three stages read without the boss bar, and the crown and anchors never clip.

##### `mon_sleepwalker_grub` · M · Sleepwalker Grub
- **Where:** Rootdeep (Echo Pit); A5 "The Deep Door". **Replaces:** blob, violet. **Size:** 0.8 m tall, 1.6 m long, body r 0.6.
- **Silhouette and shape:** A fat, pale, segmented grub crawling in its sleep: soft folds, stubby leg pairs, a blunt face with closed, puffy eyes and a little drool. Rounded and slow; nothing sharp but the bite.
- **Materials and colours:** Pale flesh #e8dcd0 with violet glow between the segments #b48cff; eyelids #c9a8b8; drool highlight #fdf8ec. Lit by cave torch #ffc98a, so test its read in the dark.
- **Animations:** idle 3 s (breathes, twitches, mumbles); crawl 1.4 s cycle at 1 m/s (inchworm segments); bite 1.5 s (rears and drops, contact 0.55); hit 0.3 s; stun 1 s loop (rolls on its back); defeat 1.6 s (curls up and goes still).
- **Sockets and behaviour:** `socket_head`. Waking layer. Crawls in packs: keep its silhouette readable when four overlap.
- **Budget:** ≤ 5,000; 512 px base + 256 emissive; rig: blob rig, ~16 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3), and four grubs read as four in the Echo Pit's light.

#### Buildings and structures

##### `bld_dream_stairs` · B · Dream Stairs
- **Where:** Sproutvale (dream); A4 "Beyond the Plane". **Replaces:** greybox steps. **Size:** a 60 m climb from Watchtower Hill into the sky, treads 2.4 m wide.
- **Silhouette and shape:** Moonlight stairs: flat, floating slabs of pale light, each a little rotated from the last, rising in a long curve from the hilltop to the Sky Tear. No rails. Each tread has a soft lit edge; motes drop from the undersides.
- **Materials and colours:** Treads #f3eedb to #d9d6f0, edges emissive #fff6d8, undersides #6b4fa0 fading to clear.
- **Sockets and behaviour:** Dream layer only (the collider follows the layer). Treads match the greybox steps exactly: same rise and run, same top heights within 0.05 m.
- **LOD:** LOD1 merges treads into strips; far view is a lit line in the dream sky.
- **Budget:** LOD0 ≤ 9,000 / LOD1 ≤ 2,700 (landmark); vertex colour + emissive material.
- **Priority:** P1, effort L. **Done when:** the standard B checks (§3.1), and the climb plays with no stubbed toes or floating feet, and the top lands exactly on the Sky Tear's ledge.

##### `bld_sky_tear` · B · The Sky Tear
- **Where:** Sproutvale (dream); A4 "Beyond the Plane". **Replaces:** a flat card. **Size:** a rift 40 m tall, 18 m wide, over a 6 × 4 m ledge.
- **Silhouette and shape:** A ragged vertical rift in the night sky, its edges curled back like torn paper and glowing. Through it: Pacha, painted, with floating islands, pink fog and the Spire's tower of light in the middle distance. A small ledge of stair-light at its foot holds the Star-Seed.
- **Materials and colours:** Rift edge #fff6d8 to #b48cff; the vista uses the Pacha palette (§2.3): dusk #3b2766, fog #e8a6c8, islands #6a4a3a with #9fc27a moss, the Spire's light #fff6d8.
- **Sockets and behaviour:** Dream layer only. The vista painting must show the Spire's real silhouette, so paint it after `bld_wizards_spire`'s concept is signed off.
- **LOD:** single plus the card
- **Budget:** LOD0 ≤ 4,000 + vista card; vertex colour + 1024 × 2048 vista painting (WebP).
- **Priority:** P1, effort L. **Done when:** the standard B checks (§3.1), and the vista matches Pacha's Spire and land layout as built (§6.2).

##### `bld_dreamgate` · B · The Dreamgate
- **Where:** Rootdeep (Echo Pit); A5 "The Deep Door", the way to Pacha both ways. **Replaces:** a greybox arch. **Size:** 4 m wide, 6 m tall, 1.5 m deep, set in the pit wall.
- **Silhouette and shape:** A door of twisted roots grown out of the cave wall, the roots braided into a pointed arch, two leaves of root that pull apart. Closed it is a knot with moonlight leaking through the gaps; open, the gap is a pool of moonlight you walk into.
- **Materials and colours:** Roots #4a3826 to #6a4a3a with pale root tips #e8dcd0; moonlight #f3eedb to #b48cff; the pit wall around it keeps the Rootdeep palette.
- **Animations:** Node animation: `door_l` and `door_r` part over 2.5 s (open), hold (open loop). Closed shimmer loops 4 s.
- **Sockets and behaviour:** Waking and dream versions are one file; the dream layer shows it first, then it stays open in both after A5.
- **Budget:** LOD0 ≤ 6,000 / LOD1 ≤ 1,800 (landmark); vertex colour + emissive.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1), and it fits the Echo Pit's wall greybox with no gap and the open state reads as a way through.

#### Props

##### `prop_dream_anchor` · P · Dream anchor
- **Where:** Sproutvale (dream), dream secrets; A3, lucidity +30. **Replaces:** a glowing sphere. **Size:** 0.6 m mote, floating 1 m up.
- **Silhouette and shape:** A slow-spinning mote of light: a small faceted moonstone core inside two loose rings of light, with a soft pool of light on the ground under it.
- **Materials and colours:** Core #f3eedb, rings #b48cff, ground pool #e9dcff at 30 %.
- **Sockets and behaviour:** Dream layer only. Collected: it flies into the lucidity meter (UI hand-off).
- **Budget:** ≤ 400; vertex colour + emissive.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_signpost_dream` · P · Dream signpost
- **Where:** Sproutvale (dream); A2 reality check. **Replaces:** reuse the signpost. **Size:** the village signpost's size.
- **HD pass on a reuse:** Same mesh as the village signpost. HD pass: a second board set (`board_alt`) whose painted shapes are rearranged, swapped in on the second read with a 0.3 s shimmer, and a violet tint #b48cff on the posts' edges. The boards carry plain shapes, never letters (the game's rule).
- **Budget:** reuse + 0 new triangles; the signpost's, plus a dream tint.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_upside_tree` · P · Upside-down tree
- **Where:** Sproutvale Orchard (dream); A2 dream sign. **Replaces:** re-used tree. **Size:** the orchard tree's size, hung roots-up.
- **Silhouette and shape:** An orchard tree turned over: the canopy rests on the ground like a bush, roots spread into the sky with petals drifting off their tips.
- **Materials and colours:** Leaves #3d6b1c to #5c8026 under the dream grade, roots #614529 with #f2c4e0 petal tips.
- **Sockets and behaviour:** Dream layer only.
- **Budget:** LOD0 ≤ 2,500 / LOD1 ≤ 700; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_uphill_river` · P · Uphill river
- **Where:** Sproutvale Millrun (dream); A2 dream sign. **Replaces:** a decal. **Size:** a 20 m stretch of the Millrun.
- **Silhouette and shape:** A ribbon of water on the Millrun bank that runs up the slope against the real river, with little falls going the wrong way and fish swimming backward.
- **Materials and colours:** Water #1f9ea8 to #58d3c4 (the game's water), foam #f2fbfb, flow lines lit #e9dcff.
- **Sockets and behaviour:** Dream layer only. A surface over the real bank, so the bank's collider is unchanged.
- **Budget:** LOD0 ≤ 1,500; water material, flow reversed.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_moon_low` · P · The moon on the hill
- **Where:** Sproutvale Watchtower Hill (dream); A2 dream sign; the journal page lies under it. **Replaces:** a sphere. **Size:** a 9 m moon resting on the hilltop.
- **Silhouette and shape:** The moon sitting on Watchtower Hill like a boulder, slightly squashed where it touches the grass, craters soft and painterly. The Dream Journal page sits in the shadow at its foot.
- **Materials and colours:** #f3eedb with #c9c4d8 craters and a #b48cff rim light.
- **Sockets and behaviour:** Dream layer only. Pairs with `vfx_dream_grade`'s sky moon: when this one is on the hill, the sky moon hides.
- **Budget:** ≤ 1,200; vertex colour + 512 px painted face.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_dreamers_cache` · P · Dreamer's Cache
- **Where:** Rootdeep (Echo Pit); A5 guarded prize (Dream Incense). **Replaces:** re-tinted chest. **Size:** the chest's 0.9 m.
- **HD pass on a reuse:** The game's chest (keeps `chest_lid` and its opening). HD pass adds an overgrowth shell of pale roots gripping the lid and sides, as a separate node that splits when the lid opens; tint the maple #a8703a toward #8a7a6a, roots #e8dcd0.
- **Budget:** chest + ≤ 600 root geometry; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

#### Items

Item icons follow §3.5: a 128 px PNG master and a 24 px SVG, on a clear background.

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `itm_dreamcatcher` | I | The Dreamcatcher | Sproutvale; A1 reward; adds Sleep to shrines | ring icon | icon | A willow hoop with the sky feather hanging below and a moon-thread web across it, the web catching a tiny star. Hoop #8a6a3a, feather #8fbfe6 to #4f8fd6, thread #f3eedb. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_willow_hoop` | I | Willow Hoop | Sproutvale Millrun; A1 part | icon | icon | A bent willow ring bound with green bark strips. #8a6a3a and #9fc27a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_sky_feather` | I | Sky Feather | Sproutvale Watchtower; A1 part | icon | icon | A long feather whose vane fades from sky #8fbfe6 to deep #4f8fd6, a cloud wisp at its tip. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_moon_thread` | I | Moon Thread | Sproutvale (Tansy); A1 part | icon | icon | A small spool of pale thread that glows at its loose end. #f3eedb on a #7a4c29 spool. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_dream_journal_page` | I | Dream Journal page | Sproutvale (dream); A2 collect | icon | icon | A torn page with a moon sketch and wavy lines for writing (no letters). Paper #efe6cf, ink #2a1f4f. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_lucid_shard` | I | Lucid Shard | Sproutvale (dream); A3 boss drop | icon | icon + 0.3 m drop model ≤ 300 tris | A clear crystal shard with a faint violet core, three facets catching light. #e9dcff, core #b48cff. | n/a; 128 PNG + 24 SVG; drop model vertex colour | P2 · S |
| `itm_star_seed` | I | Star-Seed | Sproutvale (dream); A4 guarded prize | icon | icon + 0.25 m pickup ≤ 300 tris | A tiny brown seed split open with a five-point star glowing inside. Seed #614529, star #fff6d8. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_dream_incense` | I | Dream Incense | Rootdeep; A5 cache prize | icon | icon | A stick of violet incense with a curl of smoke shaped like a crescent. Stick #6b4fa0, smoke #d9d6f0. | n/a; 128 PNG + 24 SVG | P2 · S |

#### Effects

##### `vfx_dreamgate_open` · V · Dreamgate opening
- **Where:** Rootdeep (Echo Pit); A5. **Replaces:** a light flash. **Size:** a 6 m arch burst + a 3 m pool.
- **Look:** The root door pulling apart into moonlight: light leaks through the knot, the roots creak apart, and a flood of motes pours out and settles into a calm pool of light in the doorway.
- **Materials and colours:** #f3eedb to #b48cff; shafts at 40 % additive; no white-out (exposure is already hot under ACES).
- **Sockets and behaviour:** Plays with the door nodes' open clip and `sfx_dreamgate`.
- **Budget:** ≤ 120 motes once, ≤ 30 looping; 256 px light-shaft card + 64 px motes.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

#### Audio

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `sfx_dreamgate` | A | Dreamgate chime | Rootdeep (Echo Pit); A5 opening, and each pass through | the portal sound | 3–4 s one-shot + 1.5 s pass variant | A deep, slow chime (a large bell struck soft) with a long shimmering tail and a breath of root creak under it. About −16 LUFS; mix 0.6. | n/a; Opus + AAC | P1 · S |

### 10.3 Bellmere: "The Silent Bell"

#### Characters

Bellmere's people wear the town's palette (§2.3): plaster, timber, slate blue and roof red, with brass and iron for the bell trade.

##### `npc_mayor_gilda` · C · Mayor Gilda Pepe
- **Where:** Bellmere; hub; "The Silent Bell", "Ring It True". **Replaces:** greybox 1.8 m, gold. **Size:** 1.8 m, capsule r 0.45.
- **Silhouette and shape:** A round, cheerful frog-folk Pepe: a barrel body, short arms that gesture wide, a broad grin. The gold sash runs shoulder to hip and a heavy chain of office hangs over it; the chain's medallion is a plain bell shape.
- **Materials and colours:** Coat #3463b4 (slate blue), sash #f0c548 with #c9a24a shadow, chain #c9a24a, waistcoat #f0ddb8; frog-folk green skin.
- **Animations:** idle 4 s (rocks on her heels, pats the chain); talk 2.5 s (open-armed); walk 1.1 s; react 1 s (beams and spreads her arms); task_wave 3 s (greets passers-by in the plaza).
- **Sockets and behaviour:** `socket_head`.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_pip` · C · Pip the Bell-ringer
- **Where:** Bellmere; "The Silent Bell", "Sticky Feathers", "Pip's Purse", "Pip's Echo". **Replaces:** greybox 1.3 m, bronze. **Size:** 1.3 m, capsule r 0.3.
- **Silhouette and shape:** A small Pepe child: big head, skinny arms, a cap two sizes too big that slips over one eye, a coil of bell-rope looped over one shoulder and trailing behind.
- **Materials and colours:** Tunic #b06a3a (bronze), cap #7f4d2a, rope #a8966f, patched knees #f0ddb8.
- **Animations:** idle 3 s (fidgets, pushes the cap up); talk 2 s (bounces); walk 0.8 s (quick steps); react 1 s (jumps); task_pull 2.4 s (hauls an invisible rope, hanging off it).
- **Sockets and behaviour:** `socket_head`; the rope coil is part of the mesh. `npc_echo_of_pip` reuses this mesh (§10.7), so keep the silhouette strong.
- **Budget:** ≤ 7,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_wren` · C · Harbourmistress Wren
- **Where:** Bellmere harbour; "What the Tide Brought". **Replaces:** greybox, navy. **Size:** 1.8 m, capsule r 0.4.
- **Silhouette and shape:** A weathered, upright harbourmistress in a long navy coat with brass buttons, a short scarf, a peaked harbour cap; a brass spyglass in hand or tucked under an arm. Wind-worn, squinting.
- **Materials and colours:** Coat #1b2f5c (the town's slate deck), buttons and spyglass #c9a24a, scarf #b6563a, cap #26262c.
- **Animations:** idle 4 s; talk 2.5 s (points with the spyglass); walk 1.1 s; react 1 s; task_spyglass 5 s (raises it to the canal mouth and holds).
- **Sockets and behaviour:** Spyglass on `socket_weapon`.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_old_tolly` · C · Old Tolly the Bellfounder
- **Where:** Bellmere foundry; "What the Tide Brought", "Recasting". **Replaces:** greybox 1.7 m, soot. **Size:** 1.7 m, capsule r 0.45.
- **Silhouette and shape:** Stocky, broad-backed, short legs; a thick leather apron to the shins; forearms black with soot to the elbow; singed eyebrows. Stands square, like an anvil.
- **Materials and colours:** Apron #55311c, shirt #a39d90, soot #2a2a2e on the arms, hot glow on the apron edge #ffb060 near the furnace (vertex light only).
- **Animations:** idle 4 s (wipes hands on the apron); talk 2.5 s (gruff); walk 1.2 s; react 1 s (squints at you); task_hammer 2 s loop (taps a mould with a mallet).
- **Sockets and behaviour:** Mallet on `socket_weapon` (built as a held prop to the gun contract).
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_sergeant_brass` · C · Sergeant Brass
- **Where:** Bellmere keep; "The Keep's Watch". **Replaces:** greybox 1.9 m, steel. **Size:** 1.9 m, capsule r 0.45.
- **Silhouette and shape:** Tall, chest out, dented plate armour over a padded coat; a huge moustache that sticks out past the helmet's cheek guards. Holds a halberd upright.
- **Materials and colours:** Steel #7f8699 with #9b9ea9 dents lit, padding #b6563a, moustache #f0ddb8; halberd haft #7f4d2a.
- **Animations:** idle 4 s (at attention, a moustache twitch); talk 2.5 s (barks orders); walk 1.2 s (marching); react 1 s (salutes); task_drill 4 s (shows a dodge step, for the lesson).
- **Sockets and behaviour:** Halberd on `socket_weapon`.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P2, effort M. **Done when:** the standard C checks (§3.2).

#### Creatures

##### `mon_pilfer_jay` · M · Pilfer Jay
- **Where:** Bellmere rooftops; "Sticky Feathers", "Pip's Purse". **Replaces:** small floater, blue. **Size:** 0.6 m body, 1.1 m wingspan, flies at 2–4 m.
- **Silhouette and shape:** A cheeky jay, crest up, head too big for the body; a little drawstring sack strapped to its chest with a coin poking out. Comes in pairs, so make two head-tilt idles that look like a conversation.
- **Materials and colours:** Back #3b6fc0 with #6f9ad8 bars, chest #f0ddb8, mask #26262c, sack #a8966f, coin #f2c230 (the game's blank coin, no stamp).
- **Animations:** idle 2 s hover loop; swoop 1.4 s (dive, contact 0.5); steal 1 s (snatch and climb); hit 0.3 s (feathers puff); stun 1 s loop (dizzy circles); defeat 1.4 s (tumbles, the sack spills coins).
- **Sockets and behaviour:** `socket_head`, `socket_drop` on the sack (the Sprouts it drops).
- **Budget:** ≤ 4,000; 512 px base; rig: bird rig, ~22 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_jay_matriarch` · M · Jay Matriarch (boss)
- **Where:** Bellmere rooftops; "Sticky Feathers" boss drop (Bell Clapper). **Replaces:** big floater. **Size:** 2.4 m body, 5 m wingspan.
- **Silhouette and shape:** A huge, regal jay: a long tail train, a ruff, and a crown made of stolen coins stacked and wired together; she carries the bell clapper in her claws like a sceptre.
- **Materials and colours:** Deep blue #28508f to #4678c6, ruff #f0ddb8, crown coins #f2c230 and #c9a24a, clapper #b06a3a.
- **Animations:** idle 3 s; dive 2 s (contact 0.65); call 2.5 s (rears back and screeches: the flock dives); roar 2 s (phase change, crown rattles); hit 0.4 s; stun 1.2 s loop; defeat 2.4 s (drops the clapper and crashes onto the roof). Stage 2: tail spread, more coins glint; stage 3: crown askew, feathers ruffled, faster wings.
- **Sockets and behaviour:** `socket_head` (her coin crown sits under the boss crown: keep 0.3 m clear), `socket_drop` in the claws (clapper).
- **Budget:** ≤ 18,000; 1024 px base + 512 normal; rig: the jay rig, scaled, + crown joints.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

##### `mon_canal_lurker` · M · Canal Lurker
- **Where:** Bell Canal; "What the Tide Brought" (guards the crates). **Replaces:** serpent, dark green. **Size:** 6 m long, rises 2.5 m from the water, body r 0.6.
- **Silhouette and shape:** A long eel-like thing with barnacled ridges down its back, a flat head with small eyes and an underbite; it rises from the canal in an S-curve and sweeps its tail along the steps.
- **Materials and colours:** Skin #2f4a2e to #4e6a3a, belly #9a9a6a, barnacles #c9bfa0 and #8a8f9f, wet highlight #f2fbfb.
- **Animations:** idle 3 s (submerged sway, head just breaking water); rise 1.2 s; bite 1.5 s (contact 0.55); tail_sweep 2 s (contact 0.6); sink 1 s; hit 0.35 s; stun 1.2 s; defeat 2 s (sinks, belly up).
- **Sockets and behaviour:** The waterline is y = 0 of the canal surface: the model's rest pose keeps 70 % under it.
- **Budget:** ≤ 8,500; 512 px base + 256 normal; rig: serpent chain, ~28 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_cobblewalker` · M · Cobblewalker
- **Where:** Bellmere Old Town terraces; "Recasting", "The Keep's Watch" lesson. **Replaces:** blocky biped, grey. **Size:** 2.4 m tall, body r 0.7.
- **Silhouette and shape:** A walking heap of cobblestones: a squat torso of fitted setts, a boulder head with two glowing gaps for eyes, long arms ending in stone fists, short legs. Moss grows in every joint.
- **Materials and colours:** Setts #9b9ea9, #8a8f9f, #b0a68f (the town's stone), mortar #6c685c, moss #8ea63a, eye glow #ffd27a.
- **Animations:** idle 3 s (stones grind and settle); walk 1.4 s (heavy); slam 2.2 s (both fists overhead, unblockable: contact 0.7); hit 0.35 s (stones jolt); stun 1.2 s (wobbles); defeat 1.8 s (collapses into a pile of setts).
- **Sockets and behaviour:** `socket_head`. Rigid stones are skinned 100 % to one joint each so they never stretch.
- **Budget:** ≤ 7,000; vertex colour + 512 px moss mask; rig: rigid stone blocks on a ~18-joint biped.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_old_mortar` · M · Old Mortar (boss)
- **Where:** Bellmere keep yard; "The Keep's Watch" boss drop (Mortar's Keystone). **Replaces:** big blocky biped. **Size:** 6 m tall, body r 1.8.
- **Silhouette and shape:** A Cobblewalker built from a whole old wall: crenellations along its shoulders, an arrow-slit face, and a gate arch for a chest with the carved keystone at its crown. Each slam leaves rubble (the arena's cover).
- **Materials and colours:** Old wall stone #a39d90 and #7f8699, quoins #8d92a6, mortar #6c685c, ivy #7b9534, keystone #cbbb99 with a carved bell.
- **Animations:** idle 4 s; walk 2 s; slam 2.6 s (contact 0.7); stomp 2 s (ring, contact 0.6); roar 2 s (phase change: stones fall off); hit 0.4 s; stun 1.4 s; defeat 3 s (the arch falls, the keystone rolls free). Stage 2: one shoulder crumbled; stage 3: the gate arch cracked and lit from inside #ffd27a.
- **Sockets and behaviour:** `socket_head`, `socket_drop` at the keystone.
- **Budget:** ≤ 20,000; vertex colour + 1024 px moss and crack mask; rig: the Cobblewalker rig, scaled.
- **Priority:** P2, effort L. **Done when:** the standard M checks (§3.3).

##### `mon_hush_moth` · M · Hush Moth (dream-touched)
- **Where:** Bellmere (night streets); "Ring It True" (the queen's waves). **Replaces:** floater swarm, violet. **Size:** a cluster of 5–7 moths in a 1.2 m ball; each moth 0.35 m wingspan.
- **Silhouette and shape:** Small grey-violet moths with soft felt wings and fat furry bodies, flying in a loose ball around a hidden centre. No antenna clutter: two feathered antennae per moth, big dark eyes.
- **Materials and colours:** Wings #8a8099 to #b0a6c0 with a felt texture, edges #e9dcff; bodies #5a4a6a; dream-touched rim.
- **Animations:** idle 1.5 s loop (the ball breathes and orbits); dart 1.2 s (the ball stretches toward you, contact 0.5); hit 0.3 s (scatters and regathers); defeat 1.2 s (moths drift apart and fade). No stun clip needed: the swarm reels (code fallback).
- **Sockets and behaviour:** Silent: no wing sound. The mana drain on hit is shown by `vfx_dream_touched` motes.
- **Budget:** ≤ 3,500 for the cluster; 512 px base atlas + emissive; rig: rigid moths on a 7-joint cluster rig.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_hush_queen` · M · The Hush Queen (boss)
- **Where:** Bellmere, the clock tower square; "Ring It True" boss drop (Silver Wing). **Replaces:** big floater. **Size:** 3.5 m body, 7 m wingspan.
- **Silhouette and shape:** A great moth whose wings are covered in closed eyes instead of spots; a furred ruff, a long curled tongue, and one silver wing among the grey that catches the light. When the bell rings the eyes snap open for a moment.
- **Materials and colours:** Wings #6a6079 to #a898bb, eyes as closed lids #c9c4d8 (open: #fff6d8 iris, no pupils that read as human), ruff #e9dcff, silver wing #d8dce3 with #fdf8ec glints.
- **Animations:** idle 3 s; wave 2.5 s (wings sweep: a silent moth wave, contact 1.0); dive 2 s (contact 0.7); roar 2 s (phase change: every eye opens, then shuts); hit 0.4 s; stun 1.5 s (the bell's ring: wings fold); defeat 3 s (falls, the silver wing tears free). Stage 2: half the eyes open; stage 3: all open, wings tattered.
- **Sockets and behaviour:** `socket_head`, `socket_drop` on the silver wing. Dream-touched.
- **Budget:** ≤ 18,000; 1024 px base + 512 normal + 512 emissive; rig: moth rig, ~40 joints.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

#### Buildings and structures

##### `bld_bell_frame` · B · Bell frame
- **Where:** Bellmere clock tower; "The Silent Bell", "Ring It True". **Replaces:** reuse the clock tower. **Size:** a 4 × 4 × 4 m frame at the tower's top.
- **HD pass on a reuse:** `town_clock_tower` is 9,772 triangles, next to the 10k landmark cap, so the frame is its own GLB placed at the top, not merged in. A heavy oak frame #7f4d2a with iron straps #26262c, a headstock with a `bell_pivot` node that `prop_great_bell_old` or `_new` hangs from, and a rope guide down to Pip's chamber. Empty it reads as "something is missing".
- **Budget:** attachment ≤ 2,000 / LOD1 ≤ 600; vertex colour.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_foundry` · B · Tolly's foundry
- **Where:** Bellmere Old Town; "Recasting". **Replaces:** greybox, 8 × 10 m. **Size:** 8 × 10 m footprint, 7 m walls, chimney to 12 m.
- **Silhouette and shape:** A squat stone building with one open side to the yard, a tall square brick chimney, a slate roof sagging with soot; inside a round casting pit with a crane arm over it and a furnace mouth. Chunky town-house construction, half-timber on the gable.
- **Materials and colours:** Stone #a39d90, brick #b5573a and #99442f, slate #2d579f darkened with soot #3a3a42, timber #55311c, furnace glow #ffb060 to #ffd27a.
- **Sockets and behaviour:** `socket_bellows` and `socket_mould` mark where `prop_bellows` and `prop_casting_mould` go. The casting pit's collider is the greybox's.
- **Budget:** LOD0 ≤ 4,000 / LOD1 ≤ 1,200; vertex colour + emissive (furnace glow).
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_jay_nest` · B · The Jays' nest
- **Where:** Bellmere clock tower roof; "Pip's Purse". **Replaces:** greybox. **Size:** 5 m across, 1.8 m tall, on the roof's slope.
- **Silhouette and shape:** A huge, messy nest of twigs, rope ends, ribbon and spoons wedged against the tower's roof, glittering with stolen coins and buttons. Pip's purse sits in its middle.
- **Materials and colours:** Twigs #8a5a32 and #5e3a20, ribbon #b6563a, coins #f2c230, spoons #9b9ea9.
- **Sockets and behaviour:** Its own GLB, placed on the tower (the tower is near its cap).
- **Budget:** LOD0 ≤ 3,000 / LOD1 ≤ 900; vertex colour.
- **Priority:** P2, effort M. **Done when:** the standard B checks (§3.1).

#### Props

##### `prop_great_bell_old` · P · The cracked great bell
- **Where:** Bellmere clock tower; "The Silent Bell". **Replaces:** a cylinder. **Size:** 1.8 m tall, 1.7 m across the lip.
- **Silhouette and shape:** A great bronze bell, green with age, a long crack from lip to shoulder, the clapper hook empty. Decorations are plain bands and bell shapes.
- **Materials and colours:** Bronze #b06a3a with verdigris #6f9a7a, crack #2a2008.
- **Budget:** LOD0 ≤ 2,000 / LOD1 ≤ 600; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_great_bell_new` · P · The new great bell
- **Where:** Bellmere clock tower; "Recasting", "Ring It True". **Replaces:** a cylinder. **Size:** 1.8 m tall, 1.7 m across the lip.
- **Silhouette and shape:** The same bell recast bright, with a fresh inscription band around the waist (raised marks that are shapes, never letters) that glows when it rings true.
- **Materials and colours:** Bright bronze #d08a4a with #f0c548 highlights; inscription glow #fff6d8.
- **Budget:** LOD0 ≤ 2,000 / LOD1 ≤ 600; vertex colour + emissive inscription band.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_sunken_crate` · P · Sunken crate
- **Where:** Bell Canal steps; "What the Tide Brought". **Replaces:** re-tinted chest. **Size:** the chest's 0.9 m.
- **HD pass on a reuse:** The game's chest with a barnacle and weed shell (separate node, splits from the lid), tinted waterlogged #6a5a48, barnacles #c9bfa0, weed #4e6a3a, a drip highlight.
- **Budget:** chest + ≤ 500 barnacles; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_rubble_pile` · P · Rubble pile
- **Where:** Bellmere Old Town terraces; "Recasting" (the Cobble Heart). **Replaces:** greybox. **Size:** 2.5 × 2 m, 1.2 m tall.
- **Silhouette and shape:** A heap of broken setts and wall stone with a warm red glow showing between two stones (the Cobble Heart).
- **Materials and colours:** The town stones; glow #e0472f to #ffb060.
- **Budget:** LOD0 ≤ 1,500 / LOD1 ≤ 450; vertex colour + emissive glint.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_bellows` · P · Foundry bellows
- **Where:** Bellmere foundry; "Recasting". **Replaces:** greybox. **Size:** 2.4 m long, 1.2 m tall.
- **Silhouette and shape:** A big leather bellows on a timber frame with a long pump handle; the nozzle points into the furnace.
- **Materials and colours:** Leather #7f4d2a, frame #55311c, iron #26262c.
- **Budget:** LOD0 ≤ 1,500 / LOD1 ≤ 450; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_casting_mould` · P · Casting mould
- **Where:** Bellmere foundry pit; "Recasting". **Replaces:** greybox. **Size:** 2 m across, 2 m tall.
- **Silhouette and shape:** A clay bell mould bound with iron hoops, half sunk in the casting pit, a pouring cup on top.
- **Materials and colours:** Clay #b8946a, hoops #26262c, molten pour #ffd27a to #ffb060.
- **Budget:** LOD0 ≤ 1,500 / LOD1 ≤ 450; vertex colour + emissive (pour).
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

#### Items

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `itm_bell_clapper` | I | Bell Clapper | Bellmere rooftops; "Sticky Feathers" boss drop | icon | icon + 0.6 m drop model ≤ 400 tris | A heavy bronze clapper with an iron ring at the top. #b06a3a, ring #26262c. | n/a; 128 PNG + 24 SVG; drop model vertex colour | P2 · S |
| `itm_bell_bronze` | I | Bell Bronze | Bell Canal; "What the Tide Brought" (×3) | icon | icon | A small bronze ingot with a bell stamped as a shape. #d08a4a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_cobble_heart` | I | Cobble Heart | Bellmere Old Town; "Recasting" | icon | icon | A warm red stone that glows from inside, heat lines rising. #e0472f, glow #ffb060. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_silver_wing` | I | Silver Wing | Bellmere; "Ring It True" boss drop | icon | icon + 0.8 m drop model ≤ 400 tris | A silver moth wing with one closed eye in its pattern. #d8dce3, glints #fdf8ec. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_stolen_purse` | I | Pip's Purse | Bellmere clock tower roof; "Pip's Purse" | icon | icon | A little cloth purse with a drawstring and a patch. #b06a3a, patch #f0ddb8. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_mortars_keystone` | I | Mortar's Keystone | Bellmere keep; "The Keep's Watch" boss drop | icon | icon | A carved wedge of pale stone with a bell relief. #cbbb99. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_verse_of_bells` | I | Verse of Bells | Bellmere; "Ring It True" (verse) | icon | icon | A bronze rubbing on paper: wavy bands and bell shapes, no letters. Paper #efe6cf, rubbing #b06a3a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_tollys_tuning_fork` | I | Tolly's Tuning Fork | Bellmere; "Ring It True" reward (charm) | icon | icon | A brass tuning fork with a small ring of sound around its tines. #c9a24a, ring #fff6d8. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_keep_guard_robe` | I | Keep Guard's Robe | Bellmere keep; "The Keep's Watch" reward (robe) | icon | icon | A padded red surcoat with steel shoulder plates. #b6563a, #7f8699. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_pips_rooftop_map` | I | Pip's Rooftop Map | Bellmere; "Pip's Purse" reward | icon | icon | A folded scrap of paper with rooftop lines and three shrine marks (shapes). #efe6cf, ink #1b2f5c. | n/a; 128 PNG + 24 SVG | P2 · S |

#### Effects

##### `vfx_bell_ring` · V · Bell ring
- **Where:** Bellmere, over the whole town; "Ring It True", "Pip's Echo". **Replaces:** a ring wave. **Size:** a ring rolling out to 120 m over 3 s.
- **Look:** A visible ring of sound rolling out from the tower over the roofs: a thin, bright band of rippled air that lifts dust and makes roof-tiles shiver as it passes; the Hush moths in its path scatter.
- **Materials and colours:** Band #fff6d8 at 35 %, a #f0c548 edge; dust #d9ccb2.
- **Sockets and behaviour:** Plays with `sfx_bell_true`. Visible from anywhere in Bellmere; LOD by distance (a thinner band past 60 m).
- **Budget:** 0 particles; one ring mesh + ≤ 40 dust motes; 256 px ring gradient.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

#### Audio

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `sfx_bell_true` | A | The great bell's true note | Bellmere; "Ring It True", "Pip's Echo" | an existing chime | 6–8 s one-shot (long ring) | One deep, warm bell strike with a long, singing hum; the cracked variant (the old bell) buzzes and chokes off after 1 s. Its fundamental is the first note of the old song (so `mus_old_song` can quote it). About −14 LUFS; mix 0.7; heard town-wide. | n/a; Opus + AAC | P1 · M |

### 10.4 The Willowrun: "The Stormless Mill"

#### Characters

The Willowrun's people wear the river palette (§2.3): flour-pale plaster, warm mill timber, willow greens and river blue.

##### `npc_hazel` · C · Millwright Hazel Pepe
- **Where:** Willowrun mill; hub; "The Wheel Without Water", "Catch the Lightning". **Replaces:** greybox, flour white. **Size:** 1.8 m, capsule r 0.45.
- **Silhouette and shape:** Miller Pepe's sister, so the same frog-folk face with a stronger jaw: sturdy, sleeves rolled, a tool belt with a big spanner, flour on everything. Stands with weight on one hip, ready to fix something.
- **Materials and colours:** Overalls #e6d8b8 (flour white) dusted #ebdfc2, belt #6b4a2e, spanner #4f545b, headscarf #8a4f36; frog-folk green skin, flour-dusted (the Miller's #e0b070 tint as a cue).
- **Animations:** idle 4 s (spins the spanner); talk 2.5 s; walk 1.1 s; react 1 s (thumbs up); task_wrench 3 s loop (tightens a bolt).
- **Sockets and behaviour:** Spanner on `socket_weapon`.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_granny_fern` · C · Granny Fern
- **Where:** Willowrun hamlet; hub elder; "Wilting Season", "The First Storm in a Year". **Replaces:** greybox 1.5 m, moss green. **Size:** 1.5 m, capsule r 0.35.
- **Silhouette and shape:** A hunched hamlet elder under a mossy shawl that hangs to her knees, leaning on a crooked walking stick with a little bell tied at the top. Wise, wry face; looks at the sky a lot.
- **Materials and colours:** Shawl #6f8434 to #8aa04a with moss tufts, dress #5b3f30, stick #4e362a, bell #c9a24a.
- **Animations:** idle 5 s (leans, the bell tinkles); talk 3 s (taps the stick); walk 1.3 s at 0.8 m/s; react 1.2 s; task_listen 5 s (lifts her face to the wind).
- **Sockets and behaviour:** Stick on `socket_weapon`.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_doctor_sprig` · C · Doctor Sprig
- **Where:** Willowrun, the herbalist's hut; "Wilting Season", "Samples". **Replaces:** greybox, white. **Size:** 1.85 m, capsule r 0.3.
- **Silhouette and shape:** Thin as a reed, long-necked, spectacles; a white coat with a dozen pockets each holding a jar or bundle of herbs, so the coat clinks. Leans in to look closely at things.
- **Materials and colours:** Coat #ebdfc2 with #e0d0ae shadow, jars #93cfd1 glass with #8aa04a contents, spectacles #4f545b.
- **Animations:** idle 4 s (peers at a jar); talk 2.5 s (lectures); walk 1.1 s; react 1 s; task_mix 4 s (grinds herbs in a bowl).
- **Sockets and behaviour:** Bowl on `socket_weapon_l`, pestle on `socket_weapon`.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_shepherd_bo` · C · Shepherd Bo
- **Where:** Willowrun birch knolls; "Bo's Flock". **Replaces:** greybox 1.6 m, wool brown. **Size:** 1.6 m, capsule r 0.35.
- **Silhouette and shape:** A sleepy young shepherd, slouched, hat pulled low, a shepherd's crook taller than he is; a wool vest and a bell on a cord.
- **Materials and colours:** Vest #a8845b (wool brown), shirt #e6d8b8, hat #6b4a2e, crook #82603c.
- **Animations:** idle 4 s (yawns); talk 2.5 s; walk 1.1 s; react 1 s (startles awake); task_doze 6 s (dozes standing on the crook).
- **Sockets and behaviour:** Crook on `socket_weapon`.
- **Budget:** ≤ 7,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P2, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_ferryman_lute` · C · Ferryman Lute
- **Where:** Willowrun ford; "The Ferryman's Toll". **Replaces:** greybox, river blue. **Size:** 1.8 m, capsule r 0.4.
- **Silhouette and shape:** A quiet ferryman, long and patient, a wide floppy fishing hat with flies hooked in its band, a long punting pole; few words, slow movements.
- **Materials and colours:** Coat #3b6f8a (river blue), hat #a8966f, pole #8f6842, flies #b6563a and #f0c548.
- **Animations:** idle 5 s (still, a slow look downriver); talk 2.5 s (barely moves); walk 1.2 s; react 1 s (tips the hat); task_pole 3 s (poling, for the ferry).
- **Sockets and behaviour:** Pole on `socket_weapon`.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P2, effort M. **Done when:** the standard C checks (§3.2).

#### Creatures

##### `mon_blight_beetle` · M · Blight Beetle
- **Where:** Willowrun fields; "Wilting Season", "Samples". **Replaces:** small quadruped, brown. **Size:** 0.5 m tall, 0.9 m long, body r 0.4.
- **Silhouette and shape:** A beetle whose shell is a rotten fruit: a bruised, split windfall apple-shape on six thin legs, mould spots, a little cloud of flies. Comes in swarms: a strong, simple outline.
- **Materials and colours:** Shell #7a4c2a to #a87444 with bruises #4a3826 and mould #9aa04a, legs #2a2a2e, rot drip #6a7a3a.
- **Animations:** idle 2 s; walk 0.6 s (skittering); spit_rot 1.3 s (leaves a `prop_blight_patch`, contact 0.5); hit 0.3 s; stun 1 s (on its back); defeat 1.2 s (splits open).
- **Budget:** ≤ 3,500; 512 px base; rig: insect rig, ~20 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_scarecrow_husk` · M · Scarecrow Husk
- **Where:** Willowrun fields, birch knolls; "Samples", "Bo's Flock". **Replaces:** thin biped, straw. **Size:** 2.2 m tall, body r 0.4.
- **Silhouette and shape:** A field scarecrow with a turnip head, a patched coat on a cross-pole, straw hands. It must pass for the fields' real `grove_scarecrow` at 15 m when it stands still, then unfold too-long legs when you come close.
- **Materials and colours:** Coat #8a4f36 patched #e6d8b8, straw #d9b86a, turnip head #ebe9e0 with a #8a5a8a crown and leafy top #6f8c4a, carved face shadow #2a2a2e.
- **Animations:** still 4 s loop (exactly the scarecrow's pose; a faint head turn when you look away); idle 2 s (hunched, twitchy); lunge 1.5 s (contact 0.55); hit 0.3 s (straw bursts); stun 1 s; defeat 1.5 s (collapses into a coat and a turnip).
- **Sockets and behaviour:** `socket_head`. Uses the field scarecrow's proportions: compare side by side before sign-off.
- **Budget:** ≤ 6,000; 512 px base; rig: thin biped, ~22 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3), and in the still pose it matches `grove_scarecrow`'s silhouette at 15 m.

##### `mon_hollow_scarecrow` · M · The Hollow Scarecrow (boss)
- **Where:** Willowrun hilltop; "The First Storm in a Year" boss drop (Caged Lightning). **Replaces:** huge biped. **Size:** 7 m tall, body r 1.6.
- **Silhouette and shape:** A giant scarecrow on stilt legs, its coat a patchwork of sails, a huge rotten pumpkin-turnip head, and an iron birdcage for a heart with a lightning bolt crackling inside that it lets out in lines.
- **Materials and colours:** Sailcloth #c49563 and #8a4f36, straw #d9b86a, cage iron #33363b, lightning #fffbe0 core, #ffe04a glow (the game's Chain Zap colours).
- **Animations:** idle 4 s (creaks, the cage flickers); walk 2 s (stilts); line_bolt 2.5 s (opens the cage: contact 1.0, a ground line telegraph); sweep 2.2 s (contact 0.7); roar 2 s (phase change: cage door bangs open); hit 0.4 s; stun 1.5 s; defeat 3 s (topples, the cage rolls free). Stage 2: coat torn, cage brighter; stage 3: straw on fire at the edges, lightning arcs over the body.
- **Sockets and behaviour:** `socket_head`, `socket_fx` in the cage (bolt origin), `socket_drop` on the cage.
- **Budget:** ≤ 20,000; 1024 px base + 512 normal + 512 emissive; rig: the Husk rig, scaled, + cage joints.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

##### `mon_mudback` · M · Mudback
- **Where:** Willowrun weir and ford; "The Ferryman's Toll". **Replaces:** blob, mud brown. **Size:** 1.4 m tall, body r 0.8.
- **Silhouette and shape:** A lumpy mud creature with reeds and a broken stick poking out of its back, two little eyes on top, a wide wet mouth that spits.
- **Materials and colours:** Mud #614529 to #82603c, wet highlight #b8a48c, reeds #7a8f3c, eyes #f0ddb8. Frozen state needs a crisp ice overlay (the game's frozen tint #e6f6ff).
- **Animations:** idle 3 s (bubbles); crawl 1.4 s; spit 1.4 s (contact 0.55); hit 0.3 s (splat); stun 1 s; defeat 1.5 s (slumps into a puddle).
- **Budget:** ≤ 4,500; 512 px base + 256 normal; rig: blob rig, ~14 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_old_mudgut` · M · Old Mudgut (boss)
- **Where:** Willowrun weir; "The Wheel Without Water" boss drop (Weir Key). **Replaces:** huge blob. **Size:** 3 m tall, 4 m wide, body r 2.
- **Silhouette and shape:** A Mudback the size of a cart, sitting in the weir: a sagging belly with the Weir Key glinting through the mud, a moss crown, a small wooden cart wheel and fence rails stuck in its sides from what it swallowed.
- **Materials and colours:** Mud #4a3826 to #82603c, moss #6f8434, key #c9a24a glint, wheel #8f6842.
- **Animations:** idle 4 s; roll 2.4 s (curls and rolls to crush, contact 1.0); slam 2 s (belly flop, contact 0.7); roar 2 s (phase change: shakes off mud); hit 0.4 s; stun 1.5 s (frozen pose read); defeat 3 s (splits, the key drops). Stage 2: half dried, cracked; stage 3: wet and fast, the key visible.
- **Sockets and behaviour:** `socket_head`, `socket_drop` at the belly.
- **Budget:** ≤ 18,000; 1024 px base + 512 normal; rig: blob rig, ~24 joints.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

##### `mon_spark_hare` · M · Spark Hare (dream-touched)
- **Where:** Willowrun birch knolls; "Catch the Lightning". **Replaces:** fast quadruped, yellow. **Size:** 0.6 m tall, 0.8 m long, body r 0.35.
- **Silhouette and shape:** A lean hare with long ears and sparks for whiskers, a tuft of crackling fur on the tail; stolen sparks glow in its cheeks.
- **Materials and colours:** Fur #d9b86a to #f3e27a, whiskers #fffbe0 with #ffe04a glow, eyes #26262c; dream-touched rim.
- **Animations:** idle 2 s (nose twitch, ears swivel); run 0.45 s (bounding); burst 1.2 s (crouch, shock ring: contact 0.6); hit 0.3 s; stun 1 s; defeat 1.3 s (sparks fizzle out).
- **Budget:** ≤ 3,500; 512 px base + 256 emissive; rig: quadruped rig, ~26 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_hare_king` · M · The Hare King (boss)
- **Where:** Willowrun birch knolls; "Catch the Lightning" boss drop (Storm Spark Jar). **Replaces:** big quadruped. **Size:** 2.5 m at the shoulder, body r 1.2.
- **Silhouette and shape:** A huge hare with a mane of lightning, a regal ruff, and a scar across one ear; leaps between knolls and calls lightning down on them. The Storm Spark Jar hangs on a cord at its neck.
- **Materials and colours:** Fur #c2a24a to #f3e27a, mane #fffbe0 / #ffe04a, ruff #ebe9e0, jar glass #93cfd1.
- **Animations:** idle 3 s; run 0.5 s; leap 2 s (between knolls, contact on landing 0.75); call_lightning 2.4 s (rears up, ears to the sky: contact 1.0); roar 2 s (phase change); hit 0.4 s; stun 1.4 s; defeat 2.6 s. Stage 2: mane longer, sparks off every bound; stage 3: mane blazing, eyes white.
- **Sockets and behaviour:** `socket_head` (crown sits between the ears), `socket_drop` (jar).
- **Budget:** ≤ 18,000; 1024 px base + 512 normal + 512 emissive; rig: the hare rig, scaled.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

#### Buildings and structures

##### `bld_weir_sluice` · B · Weir and sluice
- **Where:** Willowrun weir; "The Wheel Without Water". **Replaces:** greybox. **Size:** 14 m across the river, 3 m tall, lever post 2 m.
- **Silhouette and shape:** A wooden weir of stakes and planks across the river with a stone pier at each end, a sluice gate in a timber frame, a big iron-wheel winch and a long lever. Water spills over the planks in a white sheet.
- **Materials and colours:** Timber #6b4a2e and #8f6842, stone #c9bfa0 and #a9a386, iron #4f545b, moss #8aa04a.
- **Sockets and behaviour:** The gate's open and closed heights match the greybox collider states.
- **Budget:** LOD0 ≤ 4,000 / LOD1 ≤ 1,200; vertex colour.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_storm_stone` · B · Storm stone
- **Where:** Willowrun hilltop; "The First Storm in a Year". **Replaces:** greybox standing stone. **Size:** 1.6 m wide, 5 m tall.
- **Silhouette and shape:** A tall carved standing stone, slightly leaning, wrapped in old lightning scars; spiral runes (shapes, never letters) climb its face and light up in order when it sings.
- **Materials and colours:** Stone #7a8381 to #8f9894, lichen #899a56, scars #33363b, runes #fffbe0 lit / #ffe04a glow.
- **Budget:** LOD0 ≤ 2,500 / LOD1 ≤ 750; vertex colour + emissive runes.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_sprig_hut` · B · Doctor Sprig's hut
- **Where:** Willowrun hamlet; "Wilting Season", "Samples". **Replaces:** greybox, 5 × 5 m. **Size:** 5 × 5 m, 4.5 m to the ridge.
- **Silhouette and shape:** A small half-timbered herbalist's hut with a steep shingle roof, bundles of drying herbs hanging along the eaves, a crooked chimney and a bench of potted plants by the door.
- **Materials and colours:** Plaster #e6d8b8, timber #6b4a2e, shingle #8a4f36 to #a36444, herbs #8aa04a and #b5a06a, pots #b5573a.
- **Budget:** LOD0 ≤ 3,500 / LOD1 ≤ 1,000; vertex colour.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_mill_rod` · B · Mill lightning rod
- **Where:** Willowrun mill; "Catch the Lightning". **Replaces:** an attachment. **Size:** a 4 m copper rod on the mill roof.
- **HD pass on a reuse:** `river_mill` (8,922 triangles) stays as it is; the rod is its own GLB placed on the ridge: a twisted copper rod with three glass insulators and a cable down the wall to the wheel house. Copper #c47a4a with verdigris #6f9a7a; charged, the tip glows #ffe04a.
- **Budget:** attachment ≤ 1,200 / LOD1 ≤ 400; vertex colour + emissive.
- **Priority:** P1, effort S. **Done when:** the standard B checks (§3.1).

##### `bld_ferry` · B · Rope ferry
- **Where:** Willowrun ford; "The Ferryman's Toll". **Replaces:** reuse the dock and boat. **Size:** a river crossing ~30 m; posts 3 m.
- **HD pass on a reuse:** Uses `river_dock` and `river_boat` as they are. New: two ferry posts with pulleys (one per bank) and a rope across the river that the boat runs along, plus a pole rack on the dock. Rope #a8966f, posts #6b4a2e.
- **Budget:** new posts and rope ≤ 1,500; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard B checks (§3.1).

#### Props

##### `prop_seed_chest` · P · Seed chest
- **Where:** Willowrun barn; "Wilting Season". **Replaces:** re-tinted chest. **Size:** the chest's 0.9 m.
- **HD pass on a reuse:** The game's chest painted as a farmer's seed chest: faded green #6f8434 boards, a sack of seed on the lid, seed packets (plain shapes) and a few sprouts growing from the gaps.
- **Budget:** chest + ≤ 400; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_rope_crate` · P · Ferryman's crate
- **Where:** Willowrun ford; "The Ferryman's Toll". **Replaces:** re-tinted chest. **Size:** the chest's 0.9 m.
- **HD pass on a reuse:** The game's chest wrapped in coiled rope with a float tied on; damp timber #6b4a2e, rope #a8966f, float #b6563a.
- **Budget:** chest + ≤ 400; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_beetle_nest` · P · Beetle nest
- **Where:** Willowrun furrows; "Samples" (Blight Shell). **Replaces:** greybox. **Size:** 2 m across, 0.8 m tall.
- **Silhouette and shape:** A rotten mound of windfall fruit, husks and shells in a furrow, flies hovering, an empty beetle shell on top.
- **Materials and colours:** #4a3826 to #7a4c2a, mould #9aa04a, shell #a87444.
- **Budget:** LOD0 ≤ 1,500 / LOD1 ≤ 450; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_scarecrow_post` · P · Empty scarecrow post
- **Where:** Willowrun fields; "Samples" (Husk Straw). **Replaces:** greybox. **Size:** 2.4 m tall cross-pole.
- **Silhouette and shape:** A scarecrow's cross-pole with nothing on it but a torn sleeve and a few straws in the wind: the Husk walked off it.
- **Materials and colours:** Pole #82603c, cloth #8a4f36, straw #d9b86a.
- **Budget:** LOD0 ≤ 600 / LOD1 ≤ 200; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_lost_lamb` · P · Lost lamb
- **Where:** Willowrun birch knolls; "Bo's Flock" (×4). **Replaces:** a tiny greybox. **Size:** 0.5 m tall, 0.6 m long.
- **Silhouette and shape:** A little lamb, wool in tight curls, legs too long, ears down; frightened and huddled. Close kin to `amb_sheep` (§10.8), smaller and rounder.
- **Materials and colours:** Wool #ebe9e0, face #2b2b29, inner ears #e0a0a0.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_blight_patch` · V · Blight patch
- **Where:** Willowrun fields; "Wilting Season" (Blight Beetles), hurts to stand in. **Replaces:** a decal. **Size:** 2.5 m round decal.
- **Look:** A rot stain spreading on the field: a dark, wet ring with bubbling mould spots and a few flies, the crops at its edge wilting. It must read as "do not stand here" like the boss Burn patches.
- **Materials and colours:** #3a2c20 to #6a7a3a, edge #9aa04a, flies #26262c.
- **Budget:** ≤ 12 flies + a ground decal; 256 px decal WebP.
- **Priority:** P1, effort S. **Done when:** the standard V checks (§3.6).

#### Items

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `itm_blight_shell` | I | Blight Shell | Willowrun; "Samples" | icon | icon | A split, bruised beetle shell. #7a4c2a, mould #9aa04a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_husk_straw` | I | Husk Straw | Willowrun; "Samples" | icon | icon | A bundle of straw tied with a strip of coat cloth. #d9b86a, #8a4f36. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_weir_key` | I | Weir Key | Willowrun weir; "The Wheel Without Water" boss drop | icon | icon + 0.4 m drop model ≤ 300 tris | A heavy iron key with a mud stain and a wheel-shaped bow. #4f545b, mud #614529. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_storm_spark_jar` | I | Storm Spark Jar | Willowrun knolls; "Catch the Lightning" boss drop | icon | icon + 0.4 m drop model ≤ 400 tris | A corked glass jar with sparks dancing inside. Glass #93cfd1, sparks #ffe04a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_caged_lightning` | I | Caged Lightning | Willowrun hilltop; "The First Storm in a Year" boss drop | icon | icon + 0.5 m drop model ≤ 500 tris | A small iron birdcage with a lightning bolt inside. #33363b, bolt #fffbe0 / #ffe04a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_verse_of_storms` | I | Verse of Storms | Willowrun hilltop; "The First Storm in a Year" (verse) | icon | icon | A rubbing of the storm stone's spiral runes. Paper #efe6cf, rubbing #4f545b with a yellow spark. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_ferns_rain_shawl` | I | Fern's Rain Shawl | Willowrun; "The First Storm in a Year" reward (robe) | icon | icon | A mossy green shawl with raindrops beaded on it. #6f8434, drops #bcd8e5. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_wool_charm` | I | Wool charm | Willowrun; "Bo's Flock" reward (charm) | icon | icon | A little wool ball on a cord with a tiny bell. #ebe9e0, bell #c9a24a. | n/a; 128 PNG + 24 SVG | P2 · S |

#### Effects

##### `vfx_storm` · V · The first storm
- **Where:** Willowrun (the whole valley); "The First Storm in a Year". **Replaces:** rain particles. **Size:** valley-wide weather; strikes within 200 m.
- **Look:** Dark clouds rolling over the Willowrun, rain in slanted streaks with splash rings on the river and fields, and lightning that strikes the storm stone and the mill rod. Uses the game's storm light (sun #c4b39a, fog #6a6258, measured).
- **Materials and colours:** Rain #bcd8e5 at 30 %, clouds #4a4a50 to #6a6258, bolts #fffbe0 core / #ffe04a glow, splash #f2fbfb.
- **Sockets and behaviour:** Pairs with `sfx_thunder` (each strike) and `sfx_rain` (loop). Strikes are timed to the stone's rune lighting.
- **Budget:** rain ≤ 1,500 streaks high / 800 medium / 300 low; ≤ 3 strike meshes; 256 px rain streak + 512 px cloud card + bolt mesh.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

#### Audio

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `sfx_thunder` | A | Thunder | Willowrun; "The First Storm in a Year" | existing | 3–6 s one-shot | A sharp crack with a long roll for near strikes; a low rumble for far. About −12 LUFS near; mix 0.7. | n/a; Opus + AAC | P1 · S |
| `sfx_rain` | A | Rain | Willowrun; "The First Storm in a Year", then the valley's weather | existing | 20–30 s seamless loop | Steady rain on grass and water with drips off the eaves; a heavier layer fades in at the storm's peak. Loop points sample-exact; −28 LUFS integrated; mix 0.45. | n/a; Opus stereo + AAC | P1 · S |

### 10.5 The Maple Terraces: "Lanterns of the Long Night"

#### Characters

The Terraces' people wear the temple palette (§2.3): lacquer red, temple stone, warm wood, white gravel and moss, with saffron and soot for the lamp-keepers.

##### `npc_keeper_juniper` · C · Keeper Juniper
- **Where:** Maple Terraces temple; hub; "The Dark Terrace", "The Pagoda Flame", "What the Light Kept Out". **Replaces:** greybox, saffron. **Size:** 1.8 m, capsule r 0.4.
- **Silhouette and shape:** A calm temple keeper in a long saffron robe with wide sleeves and a dark sash, a lantern pole taller than she is with a small paper lantern hanging from its hook. Stillness in the shoulders; every gesture slow.
- **Materials and colours:** Robe #e8a33a (saffron) with #c07a42 folds, sash #2b2b2a, pole #6b4128, lantern paper #ecebe5 glowing #ffd27a.
- **Animations:** idle 5 s (breathes, adjusts the pole); talk 3 s (one hand open); walk 1.2 s; react 1.2 s (a small bow); task_light 4 s (raises the pole to a lantern and lights it).
- **Sockets and behaviour:** Pole on `socket_weapon`; its lantern has a `flame` node for `vfx_lantern_flame`.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_lamplighter_ember` · C · Lamplighter Ember
- **Where:** Maple Terraces stairs; "Oil from the Ponds", "The Stalked Path". **Replaces:** greybox 1.5 m, red. **Size:** 1.5 m, capsule r 0.35.
- **Silhouette and shape:** An eager young lamplighter: quick, leaning forward, a short red jacket, a satchel of wicks, a long taper; soot on the nose and one cheek.
- **Materials and colours:** Jacket #e44b30 with #a82e1d trim, trousers #3a2c28, satchel #9c5f36, soot #2b2b2a, taper flame #ffc24a.
- **Animations:** idle 3 s (bounces on toes); talk 2 s (excited); walk 0.9 s (hurrying); react 1 s; task_trim 3 s (trims a wick).
- **Sockets and behaviour:** Taper on `socket_weapon` with a `flame` node.
- **Budget:** ≤ 7,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_gardener_bonsai` · C · Gardener Bonsai
- **Where:** Maple Terraces bamboo garden; "Bonsai's Bamboo". **Replaces:** greybox 1.4 m, deep green. **Size:** 1.4 m, capsule r 0.35.
- **Silhouette and shape:** Farmer Broccoli's cousin: the same floret-folk build, smaller and neat, the floret head clipped into a tidy round topiary shape; a gardener's apron and a pair of pruning shears.
- **Materials and colours:** Floret #3f6a28 to #5c8026 (deeper than the Farmer's), apron #8e6a4a, shears #4b5056.
- **Animations:** idle 4 s; talk 2.5 s (snips the air for emphasis); walk 1 s; react 1 s; task_prune 3 s (snips a bamboo leaf, steps back to look).
- **Sockets and behaviour:** Shears on `socket_weapon`. Floret-folk, like `npc_farmer` (broccoli.glb): keep the family read.
- **Budget:** ≤ 7,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P2, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_master_still` · C · Master Still
- **Where:** Maple Terraces gravel court; "The Still Mind". **Replaces:** greybox 2.0 m, grey. **Size:** 2.0 m, capsule r 0.4.
- **Silhouette and shape:** A tall old monk who never seems to move: long grey robe, a shaved head, long white eyebrows, hands folded in his sleeves. His idle is nearly still on purpose; any movement is an event.
- **Materials and colours:** Robe #8a8e7e to #adb09d, under-robe #ecebe5, beads #6b4128.
- **Animations:** idle 8 s (one breath, one eyebrow lift); talk 3 s (only the mouth and a hand); react 1.5 s (opens one eye); task_meditate 10 s loop (seated). No walk: he does not walk anywhere.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P2, effort M. **Done when:** the standard C checks (§3.2).

#### Creatures

##### `mon_lantern_moth` · M · Lantern Moth (dream-touched)
- **Where:** Maple Terraces; "The Dark Terrace", "The Pagoda Flame". **Replaces:** floater, amber. **Size:** 0.5 m body, 1 m wingspan, flies at 2–4 m.
- **Silhouette and shape:** A moth whose wings are lantern paper stretched over thin ribs, with light glowing through them from a warm body; it hugs flames and smothers them.
- **Materials and colours:** Wing paper #ecebe5 lit #ffd27a from behind, ribs #6b4128, body #c07a42 glowing #ffb060; dream-touched rim.
- **Animations:** idle 1.6 s hover; snuff 1.4 s (wraps a lantern; plays `vfx_snuff_smoke`); dive 1.3 s (contact 0.5); hit 0.3 s; stun 1 s; defeat 1.4 s (wings crumple like paper, the light goes out).
- **Budget:** ≤ 4,000; 512 px base + 256 emissive; rig: moth rig, ~18 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_wick_eater` · M · The Wick-Eater (boss)
- **Where:** Maple Terraces pagoda terrace; "The Pagoda Flame" boss drop (Ember Wick). **Replaces:** huge floater. **Size:** 4 m body, 8 m wingspan.
- **Silhouette and shape:** A moth queen whose swollen body glows with every light she has swallowed, the flames visible inside her like lanterns in fog; paper wings with burn holes; a long feathered crown of antennae.
- **Materials and colours:** Body #3a2c28 with inner lights #ffd27a, #ffc24a, #ff7a1e; wings #ddd6c6 scorched #6b4128 at the edges; antennae #c07a42.
- **Animations:** idle 3 s; swallow 2.5 s (draws the light out of lanterns: the arena darkens); dive 2 s (contact 0.7); wing_gust 2.2 s (contact 0.9); roar 2 s (phase change: inner lights flare); hit 0.4 s; stun 1.5 s; defeat 3 s (the lights pour out of her and drift back to the lanterns). Stage 2: wings ragged, body brighter; stage 3: body almost all light.
- **Sockets and behaviour:** `socket_head`, `socket_drop` at the abdomen (Ember Wick).
- **Budget:** ≤ 20,000; 1024 px base + 512 normal + 512 emissive; rig: moth rig, ~40 joints.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

##### `mon_bamboo_stalker` · M · Bamboo Stalker
- **Where:** Maple Terraces bamboo groves; "The Stalked Path", "Bonsai's Bamboo". **Replaces:** very thin biped, green. **Size:** 2.6 m tall, body r 0.3.
- **Silhouette and shape:** A stick-thin creature that stands like a bamboo stem: segmented green limbs with nodes at the joints, leaf blades for hands, a narrow head with a slit for a face. Still, it passes for a stem in the grove.
- **Materials and colours:** Stem #6f8c28 to #9ab843 with #7f9a2e nodes, leaf blades #8eab38, face slit #2b2b2a.
- **Animations:** still 4 s (sways like the grove); idle 2 s; lunge 1.2 s (fast, contact 0.45); hit 0.3 s; stun 1 s; defeat 1.4 s (splits along its length).
- **Sockets and behaviour:** Compare its still pose to `zen_bamboo` at 12 m.
- **Budget:** ≤ 5,000; 512 px base; rig: thin biped, ~22 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3), and in the still pose it hides in a `zen_bamboo` cluster at 12 m.

##### `mon_shadow_in_bamboo` · M · Shadow-in-the-Bamboo (boss)
- **Where:** Maple Terraces stair grove; "The Stalked Path" boss drop (Temple Key). **Replaces:** tall biped, dark. **Size:** 3.5 m tall, body r 0.5.
- **Silhouette and shape:** A taller, darker Stalker: blackened stems, a cord around its neck with the lacquered Temple Key swinging from it; two pale eye-slits. It vanishes between lunges; the key's glint gives it away.
- **Materials and colours:** Stems #1e2418 to #3a4a2a, leaf blades #2a3a1f, eye slits #e9dcff, key #a82e1d lacquer with #c9a24a.
- **Animations:** idle 3 s; vanish 0.8 s (folds into the grove); appear 0.8 s; lunge 1.2 s (contact 0.45); roar 2 s (phase change); hit 0.4 s; stun 1.3 s; defeat 2.4 s (falls like a cut stem; the key drops). Stage 2: faster, half-hidden; stage 3: only the eyes and the key show between lunges.
- **Sockets and behaviour:** `socket_head`, `socket_drop` on the key cord. Needs a rustle cue before each appear (audio owner).
- **Budget:** ≤ 18,000; 1024 px base + 512 normal + 512 emissive; rig: the Stalker rig, scaled.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

##### `mon_stone_koi` · M · Stone Koi
- **Where:** Maple Terraces ponds; "Oil from the Ponds". **Replaces:** floater, white and orange. **Size:** 1.6 m long, floats 1.5–3 m up, body r 0.45.
- **Silhouette and shape:** A stone carving of a koi swimming through the air: chunky carved scales, a weathered fin edge, the orange and white patches painted on like old temple paint, flaking. Rises from the ponds.
- **Materials and colours:** Stone #adb09d and #9ea29b, paint #f08a24 and #f7f2e8 (the koi colours), moss #7f9a2e on the belly, beam #7ff4ff (the game's arcane rune colour).
- **Animations:** idle 3 s (slow swim loop in place); swim 1.6 s; beam 2.2 s (mouth opens, a slow arcane beam: contact 1.0, held); hit 0.35 s (chips fly); stun 1.2 s; defeat 1.8 s (drops into the pond and cracks).
- **Budget:** ≤ 4,500; vertex colour + 512 px paint mask; rig: fish rig, ~12 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_shrine_lion` · M · Shrine Lion (boss)
- **Where:** Maple Terraces temple court; "The Still Mind" boss drop (Lion's Pearl). **Replaces:** quadruped, stone. **Size:** 2.2 m at the shoulder, 3.4 m long, body r 1.3.
- **Silhouette and shape:** A temple guardian lion carved from grey stone, a curled stone mane, a heavy chest, a round pearl held in its open mouth. Its swipes are big and readable, wound up from the shoulder.
- **Materials and colours:** Stone #a9a7a0 to #b2b0a8, moss #7f9a2e, lacquer traces #e44b30, pearl #f7f2e8 with #e9dcff sheen.
- **Animations:** idle 4 s (sits, then stands); pounce 2.4 s (contact 0.75); swipe 2 s (contact 0.65, parryable); roar 2 s (phase change); hit 0.4 s; stun 1.5 s; defeat 3 s (settles back onto its plinth pose, the pearl rolls out). Stage 2: cracks show; stage 3: the cracks glow #ffd27a.
- **Sockets and behaviour:** `socket_head`, `socket_drop` at the mouth (pearl).
- **Budget:** ≤ 18,000; vertex colour + 1024 px carving mask + 512 normal; rig: quadruped rig, ~34 joints.
- **Priority:** P2, effort L. **Done when:** the standard M checks (§3.3).

#### Buildings and structures

##### `bld_terrace_lanterns` · B · Terrace lanterns (×5)
- **Where:** Maple Terraces lower terraces; "The Dark Terrace". **Replaces:** reuse `zen_lantern`, lit and unlit states. **Size:** the lantern's size.
- **HD pass on a reuse:** `zen_lantern` (702 / 224 triangles) is kept. HD pass: add a `flame` node in its light box for `vfx_lantern_flame`, an unlit emissive state (paper dark #ddd6c6, no glow) and a lit one (#ffd27a), and a scorch decal for after a moth.
- **Budget:** 0 new triangles (states only); vertex colour + emissive state.
- **Priority:** P1, effort S. **Done when:** the standard B checks (§3.1).

##### `bld_great_lantern` · B · The great lantern
- **Where:** Maple Terraces pagoda terrace; "The Pagoda Flame". **Replaces:** greybox, 3 m. **Size:** 1.6 m base, 3 m tall.
- **Silhouette and shape:** A huge stone lantern on the pagoda terrace: a wide roofed fire-box with carved openings (moon and cloud shapes), a thick column and a stepped base; mossy, very old.
- **Materials and colours:** Temple stone #a9a7a0, moss #7f9a2e, inner glow #ffd27a to #ff7a1e.
- **Budget:** LOD0 ≤ 3,000 / LOD1 ≤ 900; vertex colour + emissive.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_scroll_altar` · B · Scroll altar
- **Where:** Maple Terraces temple (inside `zen_temple`); "What the Light Kept Out". **Replaces:** greybox. **Size:** 2 m wide, 1 m deep, 1.1 m tall.
- **Silhouette and shape:** A low lacquered altar with a locked scroll case on top, a small offering bowl and two candle stands. The case opens with the Temple Key.
- **Materials and colours:** Lacquer #e44b30 / #a82e1d, black #2b2b2a, brass #c9a24a, candle glow #ffc24a.
- **Sockets and behaviour:** It sits inside `zen_temple` (6,454 triangles): keep it a separate GLB.
- **Budget:** LOD0 ≤ 2,000 / LOD1 ≤ 600; vertex colour.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

#### Props

##### `prop_koi_chest` · P · Koi-keeper's chest
- **Where:** Maple Terraces east pond; "Oil from the Ponds". **Replaces:** re-tinted chest. **Size:** the chest's 0.9 m.
- **HD pass on a reuse:** The game's chest lacquered: black #2b2b2a body, red #e44b30 bands, a koi painted on the lid in #f08a24 and #f7f2e8, brass corners #c9a24a.
- **Budget:** chest + ≤ 400; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_bamboo_shoot` · P · Bamboo shoot
- **Where:** Maple Terraces bamboo grove; "Bonsai's Bamboo" (×6). **Replaces:** a small cone. **Size:** 0.4 m tall.
- **Silhouette and shape:** A fresh bamboo shoot pushing out of the soil, tight sheath leaves, a pale tip.
- **Materials and colours:** Sheath #8eab38 to #b8c860, tip #f0e6b0, soil #614529.
- **Budget:** LOD0 ≤ 300 / LOD1 ≤ 100; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

#### Items

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `itm_koi_oil` | I | Koi Oil | Maple Terraces ponds; "Oil from the Ponds" | icon | icon | A small clay jar of glowing oil with a koi on the stopper. Jar #9c5f36, oil glow #ffd27a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_temple_key` | I | Temple Key | Maple Terraces; "The Stalked Path" boss drop | icon | icon + 0.3 m drop model ≤ 300 tris | A lacquered red key on a black cord, a brass tassel. #e44b30, #2b2b2a, #c9a24a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_ember_wick` | I | Ember Wick | Maple Terraces pagoda; "The Pagoda Flame" boss drop | icon | icon + 0.3 m drop model ≤ 300 tris | A coiled wick burning at one end, a little ember floating above. #ecebe5, flame #ffc24a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_lions_pearl` | I | Lion's Pearl | Maple Terraces court; "The Still Mind" boss drop | icon | icon + 0.25 m drop model ≤ 300 tris | A round pearl with a soft violet sheen. #f7f2e8, #e9dcff. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_verse_of_embers` | I | Verse of Embers | Maple Terraces temple; "What the Light Kept Out" (verse) | icon | icon | A temple scroll, half unrolled, flame-shaped marks (no letters). Paper #ecebe5, ink #a82e1d. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_lamplighters_hood` | I | Lamplighter's Hood | Maple Terraces; "What the Light Kept Out" reward (robe) | icon | icon | A red hooded short coat with a soot-dark lining. #e44b30, #2b2b2a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_still_mind_charm` | I | Still Mind charm | Maple Terraces; "The Still Mind" reward (charm) | icon | icon | A smooth grey pebble with a single raked line around it. #9ea29b, line #fafbfc. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_bamboo_pie` | I | Bamboo pie | Maple Terraces; "Bonsai's Bamboo" reward (tonic upgrade) | icon | icon | A small round pie with a bamboo-leaf pattern on the crust. #c49563, leaves #8eab38. | n/a; 128 PNG + 24 SVG | P2 · S |

#### Effects

##### `vfx_lantern_flame` · V · Lantern flame
- **Where:** Maple Terraces; "The Dark Terrace", "The Pagoda Flame", Juniper's and Ember's lanterns. **Replaces:** existing fire. **Size:** 0.15 m (terrace) to 0.6 m (great lantern).
- **Look:** A small, steady lantern flame that leans with the wind and throws a warm glow on the paper; lighting it pops a short spark.
- **Materials and colours:** Core #fff6d8, body #ffc24a to #ff7a1e (the game's flame colours, measured in fx/powers.ts). No dynamic light: emissive and a glow sprite only.
- **Budget:** ≤ 8 particles each; ≤ 20 lanterns lit at once; 128 px flame flipbook (8 frames).
- **Priority:** P1, effort S. **Done when:** the standard V checks (§3.6).

##### `vfx_snuff_smoke` · V · Snuffed smoke
- **Where:** Maple Terraces; Lantern Moths and the Wick-Eater putting lights out. **Replaces:** existing fire. **Size:** a 1.5 m curl of smoke.
- **Look:** A thin curl of smoke rising from a smothered flame, twisting once and drifting off; a few last sparks.
- **Materials and colours:** Smoke #6a6258 to #b0a6a0 at 50 %, sparks #ffc24a.
- **Budget:** ≤ 16 puffs once; 128 px smoke atlas.
- **Priority:** P1, effort S. **Done when:** the standard V checks (§3.6).

### 10.6 The Frostspine: "The Lost Climbers"

#### Characters

The Frostspine's people wear the mountain palette (§2.3): plank and rope browns, wool, pine greens and violet-grey stone, under snow. Everyone is bundled: heavy coats widen the silhouette, so faces and one prop carry the read.

##### `npc_guide_hollis` · C · Guide Hollis
- **Where:** Frostspine, Lowpine Meadow; hub; "Up the Frost Trail", "Hollis's Old Route". **Replaces:** greybox, rope tan. **Size:** 1.8 m, capsule r 0.45.
- **Silhouette and shape:** A weathered mountain guide: windburnt face, a short beard, a fur-lined cap with ear flaps; climbing rope coiled over both shoulders crosswise, an ice axe at the hip, crampons hanging off the pack. Different from Knotwell (§10.8), who keeps a bridge: Hollis carries climbing gear, Knotwell plain hemp.
- **Materials and colours:** Coat #a8966f (rope tan) and #94734f, rope #b8a67f, cap fur #ece3d6, axe #4c485c.
- **Animations:** idle 4 s (checks the sky); talk 2.5 s (points up the trail); walk 1.1 s (steady climber's pace); react 1 s; task_coil 4 s (coils rope over an arm).
- **Sockets and behaviour:** Ice axe on `socket_weapon` when gesturing.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_innkeeper_marrow` · C · Innkeeper Marrow
- **Where:** Frostspine, Tarnhollow inn; "Up the Frost Trail", "Tracks in the Snow". **Replaces:** greybox 1.9 m, brown. **Size:** 1.9 m, capsule r 0.55.
- **Silhouette and shape:** A big, warm innkeeper: broad as a door, a round belly under a long apron, rolled sleeves, a soup ladle always in hand; a kind, crinkled face.
- **Materials and colours:** Vest #7a4c29, shirt #ece3d6, apron #d6cdc4, ladle #77728a.
- **Animations:** idle 4 s (wipes the ladle); talk 2.5 s (waves the ladle); walk 1.3 s; react 1.2 s (big laugh); task_stir 3 s loop (stirs a pot).
- **Sockets and behaviour:** Ladle on `socket_weapon`.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_climber_juno` · C · Climber Juno
- **Where:** Frostspine, the Eyrie shelf; "Voices on the Ridge", "The Frozen Song". **Replaces:** greybox, orange. **Size:** 1.7 m, capsule r 0.4.
- **Silhouette and shape:** A young climber in a bright orange padded coat, frost in her hair and on her eyelashes, a dazed, faraway look; she hums a tune nobody taught her. One glove missing.
- **Materials and colours:** Coat #e07a2a with #b85a1a shade, trousers #4a4762, frost #e0e3f2 to #fbfbfe, hair #5a3820.
- **Animations:** idle 4 s (shivers, rubs her arms); talk 2.5 s; walk 1.1 s; react 1 s; task_hum 5 s (sways, eyes half closed, humming).
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_old_flint` · C · Old Watcher Flint
- **Where:** Frostspine, the Ruined Watch; "The Watch Fire", "Voices on the Ridge". **Replaces:** greybox 1.7 m, ash grey. **Size:** 1.7 m, capsule r 0.4.
- **Silhouette and shape:** An old watchman with a long grey beard tucked into his belt, a heavy grey cloak, a horn lantern held up on a short pole; stooped but sharp-eyed.
- **Materials and colours:** Cloak #7a7389 to #958e9a (ash grey), beard #d6cdc4, lantern horn #e6c69c lit #ffc98a.
- **Animations:** idle 4 s; talk 2.5 s; walk 1.3 s; react 1 s; task_watch 6 s (lifts the lantern and looks out).
- **Sockets and behaviour:** Lantern on `socket_weapon` with a `flame` node.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P1, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_cook_pottage` · C · Cook Pottage
- **Where:** Frostspine, Tarnhollow inn; "Firewood for Tarnhollow". **Replaces:** greybox 1.5 m, white. **Size:** 1.5 m, capsule r 0.45.
- **Silhouette and shape:** A round little cook in a white apron and a floppy cap, rosy cheeks, flour on her hands; carries a wooden spoon tucked behind an ear.
- **Materials and colours:** Apron #f0f1f8, cap #e0e3f2, dress #b85a3a, spoon #a8703a.
- **Animations:** idle 3 s; talk 2 s; walk 1 s; react 1 s; task_chop 2.4 s (chops vegetables).
- **Budget:** ≤ 7,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P2, effort M. **Done when:** the standard C checks (§3.2).

#### Creatures

##### `mon_snowburrow` · M · Snowburrow
- **Where:** Frostspine forest climb; "Tracks in the Snow". **Replaces:** quadruped, white. **Size:** 1.2 m tall, 2 m long, body r 0.8.
- **Silhouette and shape:** A mole-like snow beast: a fat, low body in thick white fur, a pink star-nose, tiny eyes, and huge flat digging claws; it burrows and bursts up under you.
- **Materials and colours:** Fur #f0f1f8 to #c9cfe8, nose #e0a0a0, claws #4c485c, snow clumps #fbfbfe.
- **Animations:** idle 3 s (sniffs); burrow 1 s (dives into snow; the view sinks it like the Burrowmother); burst 1.6 s (erupts, contact 0.5, with `vfx_burrow_burst`); swipe 1.4 s (contact 0.55); hit 0.3 s; stun 1.2 s; defeat 1.6 s.
- **Budget:** ≤ 6,500; 512 px base + 256 normal; rig: quadruped rig, ~28 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_rime_hawk` · M · Rime Hawk
- **Where:** Frostspine, the Ruined Watch cliffs; "The Watch Fire", "Firewood for Tarnhollow". **Replaces:** floater, ice blue. **Size:** 0.7 m body, 2 m wingspan.
- **Silhouette and shape:** A hawk with frost-feathered wings, each primary tipped with an icicle, a hooked beak and pale eyes; it dives from the cliffs in a straight, dodgeable line.
- **Materials and colours:** Back #77728a, wings #c9cfe8 to #e0e3f2 with ice tips #a3ecff, beak #4c485c, eyes #e2fbff.
- **Animations:** idle 2 s (soaring hover); dive 1.6 s (tucks and drops in a line: contact 0.8, a ground line telegraph); hit 0.3 s (frost puff); stun 1 s; defeat 1.4 s (spirals down).
- **Budget:** ≤ 4,500; 512 px base + 256 emissive; rig: bird rig, ~24 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_whisper_wraith` · M · Whisper Wraith (dream-touched)
- **Where:** Frostspine ridges; "Voices on the Ridge". **Replaces:** see-through floater. **Size:** 2 m tall, body r 0.5.
- **Silhouette and shape:** A pale, singing shape in the wind: a long open mouth, no eyes, a body like a scarf of blown snow streaming off one side. Unseen until you are close.
- **Materials and colours:** #e0e3f2 at 40 % to clear, mouth #4a4762, dream-touched rim.
- **Animations:** idle 3 s (drifts); sing 2.5 s (mouth wide, a slowing ring: contact 1.0); fade 1 s (with `vfx_wraith_fade`); hit 0.35 s; defeat 1.6 s (blows apart into snow).
- **Budget:** ≤ 5,000; 512 px base + 256 emissive; rig: floater rig, ~18 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_choir_wraith` · M · The Choir Wraith (boss)
- **Where:** Frostspine, the Eyrie shelf; "Voices on the Ridge" boss drop (Juno's Frozen Locket). **Replaces:** big floater, three faces. **Size:** 4.5 m tall, body r 1.3.
- **Silhouette and shape:** Three Whisper Wraiths fused into one: a shared body of streaming snow and three long necks, each ending in a singing face pointing a different way. Silencing one face closes and frosts it over.
- **Materials and colours:** #e0e3f2 to #c9cfe8 at 55 %, mouths #4a4762, silenced face #a3ecff ice; dream-touched rim; the locket #c9a24a frozen in ice at its heart.
- **Animations:** idle 3 s; sing_left / sing_mid / sing_right 2.5 s each (one face sings in its direction, contact 1.0); roar 2 s (phase change: a silenced face freezes); hit 0.4 s; stun 1.5 s; defeat 3 s (the three faces part and fade). Stage 2: one face frozen; stage 3: two faces frozen, the last one louder.
- **Sockets and behaviour:** `socket_head` on the middle face, `socket_face_l`, `socket_face_m`, `socket_face_r` (ring origins), `socket_drop` (locket).
- **Budget:** ≤ 18,000; 1024 px base + 512 emissive; rig: floater rig, ~36 joints (three head chains).
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

##### `mon_old_hoarfrost` · M · Old Hoarfrost (boss)
- **Where:** Frostspine, the gorge saddle; "The Frozen Song" boss drop (Heart of Hoarfrost). **Replaces:** house-sized crystal biped. **Size:** 8 m tall, body r 2.6.
- **Silhouette and shape:** An ancient ice giant: a hunched body of stacked blue-white ice prisms, a craggy brow, arms like glaciers ending in clubbed fists, and a glowing blue heart visible through a clear window in its chest. Slams leave frost patches.
- **Materials and colours:** Ice #a3ecff, #66c8f8, #4194f0 (the Veilfalls crystal ramp, measured), snow caps #fbfbfe, rock inclusions #4c485c, heart #e2fbff core / #346bd8 glow.
- **Animations:** idle 4 s (creaks, the heart pulses); walk 2.2 s; slam 2.8 s (contact 0.75; leaves `vfx_frost_patch`); stomp 2.2 s (ring, contact 0.6); roar 2.4 s (phase change: shards burst off); hit 0.4 s; stun 1.6 s; defeat 3.5 s (crumbles to its knees, the heart drops). Stage 2: an arm cracked, heart brighter; stage 3: the chest window broken open.
- **Sockets and behaviour:** `socket_head`, `socket_drop` at the heart. At 8 m tall, also deliver a far LOD file (`_far` suffix, ≤ 2,200 triangles) if the saddle is seen from the trail.
- **LOD:** optional far LOD at ~10 % (as `drake_far`)
- **Budget:** ≤ 22,000; vertex colour + 1024 px ice mask + 512 normal + 512 emissive; rig: biped rig, ~30 joints (rigid ice plates).
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

#### Buildings and structures

##### `bld_tarnhollow_inn` · B · Tarnhollow inn
- **Where:** Frostspine, Tarnhollow; "Up the Frost Trail", the Frostspine hub. **Replaces:** greybox, 12 × 10 m. **Size:** 12 × 10 m, two storeys, 11 m to the ridge.
- **Silhouette and shape:** A two-storey timber inn with a steep, snow-loaded roof, deep eaves, a stone ground floor, one warm lit window and a smoking stone chimney; a porch with a hanging sign (a soup-bowl shape, no letters) and a stacked woodpile.
- **Materials and colours:** Stone #8a8075 to #ab9f8f, timber #7a4c29 and #5a3820, planks #94734f, snow #e0e3f2 to #fbfbfe, window glow #ffc98a, chimney #7a716a.
- **Sockets and behaviour:** `socket_chimney` for smoke. Interior is not built (the door is shut); the porch's collider is the greybox's.
- **Budget:** LOD0 ≤ 8,000 / LOD1 ≤ 2,400 (landmark); vertex colour + emissive windows.
- **Priority:** P1, effort L. **Done when:** the standard B checks (§3.1).

##### `bld_signal_fire` · B · Signal fire
- **Where:** Frostspine, the Ruined Watch; "The Watch Fire". **Replaces:** reuse `mtn_watchtower_ruin`. **Size:** an iron brazier 1.6 m across on the tower top.
- **HD pass on a reuse:** `mtn_watchtower_ruin` (7,718 triangles) is kept. New: a separate GLB of an iron brazier on three legs with a `flame` node, ash inside, a few spare logs. Iron #4c485c, ash #77728a, lit flame uses `vfx_lantern_flame` scaled to 1.4 m, glow #ffc98a.
- **Budget:** attachment ≤ 1,500 / LOD1 ≤ 450; vertex colour + emissive.
- **Priority:** P1, effort S. **Done when:** the standard B checks (§3.1).

##### `bld_eyrie_camp` · B · Eyrie camp
- **Where:** Frostspine, the Eyrie shelf; "Voices on the Ridge". **Replaces:** greybox. **Size:** a 6 × 5 m shelf: one tent, rope gear.
- **Silhouette and shape:** A climbers' camp left in a hurry: a ridge tent half buried in snow, a flapping door, rope coils pegged to the rock, a cold stove and a dropped glove (Juno's).
- **Materials and colours:** Tent #e07a2a (matches Juno's coat), rope #b8a67f, rock #5d5770, snow #e0e3f2.
- **Budget:** LOD0 ≤ 3,000 / LOD1 ≤ 900; vertex colour.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_singing_ice` · B · The singing ice
- **Where:** Frostspine, the gorge saddle; "The Frozen Song". **Replaces:** greybox crystal. **Size:** a 4 m wide, 8 m tall formation.
- **Silhouette and shape:** A tall ice formation like a cluster of organ pipes grown from the gorge wall, hollow tubes of different heights that the wind sings through; it glows note by note when the Verse is heard.
- **Materials and colours:** Ice #a3ecff to #4194f0, frost rims #fbfbfe, glow #e2fbff.
- **Budget:** LOD0 ≤ 4,000 / LOD1 ≤ 1,200; vertex colour + emissive.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_cairns` · B · Hollis's cairns (×4)
- **Where:** Frostspine high ridges; "Hollis's Old Route". **Replaces:** stacked boxes. **Size:** 1 m base, 1.6 m tall.
- **Silhouette and shape:** Four stone cairns of stacked flat stones, each a little different, one with a tattered strip of cloth on a stick on top; the last one hides `prop_cairn_cache`.
- **Materials and colours:** Stone #7a716a to #b8ad9e, lichen #9eaa5a, cloth #b6563a.
- **Budget:** LOD0 ≤ 600 / LOD1 ≤ 200; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard B checks (§3.1).

#### Props

##### `prop_abandoned_pack` · P · Abandoned pack
- **Where:** Frostspine forest climb; "Tracks in the Snow" (×3). **Replaces:** greybox. **Size:** 0.8 m tall, lying in snow.
- **Silhouette and shape:** A climber's rucksack half buried in snow, a rope and a cooking pot tied to it, the flap open.
- **Materials and colours:** Canvas #94734f, straps #5a3820, pot #77728a, snow #fbfbfe.
- **Budget:** LOD0 ≤ 1,200 / LOD1 ≤ 360; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_firewood_cache` · P · Firewood cache
- **Where:** Frostspine, the Ruined Watch; "The Watch Fire". **Replaces:** reuse a chest. **Size:** the chest's 0.9 m.
- **HD pass on a reuse:** The game's chest as a log box: split logs stacked on the lid, bark on the sides, snow on top. Timber #7a4c29, bark #5a3820.
- **Budget:** chest + ≤ 400; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_woodpile` · P · Woodpile
- **Where:** Frostspine forest climb; "Firewood for Tarnhollow" (×5). **Replaces:** greybox. **Size:** 1.4 m long, 0.8 m tall.
- **Silhouette and shape:** A neat stack of split logs under a snow cap, an axe stuck in a chopping stump beside it.
- **Materials and colours:** Logs #94734f with #e6c69c cut ends, bark #5a3820, snow #fbfbfe.
- **Budget:** LOD0 ≤ 1,000 / LOD1 ≤ 300; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_cairn_cache` · P · Cairn cache
- **Where:** Frostspine, the last cairn; "Hollis's Old Route". **Replaces:** reuse a chest. **Size:** the chest's 0.9 m.
- **HD pass on a reuse:** The game's chest under a lid of flat cairn stones, rope tied round it. Stone #8a8075, rope #b8a67f.
- **Budget:** chest + ≤ 400; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

#### Items

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `itm_junos_journal` | I | Juno's Journal | Frostspine; "Tracks in the Snow" | icon | icon | A small frost-stiff notebook with a pencil tied on, a mountain sketch on the open page (no letters). #e07a2a cover, frost #e0e3f2. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_frozen_locket` | I | Juno's Frozen Locket | Frostspine, the Eyrie; "Voices on the Ridge" boss drop | icon | icon + 0.3 m drop model ≤ 300 tris | A brass locket sealed in a lump of clear ice. #c9a24a, ice #a3ecff. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_heart_of_hoarfrost` | I | Heart of Hoarfrost | Frostspine, the gorge saddle; "The Frozen Song" boss drop | icon | icon + 0.5 m drop model ≤ 400 tris | A faceted blue heart of ice glowing from inside. #66c8f8, core #e2fbff. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_verse_of_frost` | I | Verse of Frost | Frostspine; "The Frozen Song" (verse) | icon | icon | A shard of the singing ice with wavy lines frozen inside. #a3ecff, lines #346bd8. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_junos_crampons` | I | Juno's Crampons | Frostspine; "The Frozen Song" reward (charm) | icon | icon | A pair of iron crampons on orange straps. #4c485c, #e07a2a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_tarnhollow_stew` | I | Tarnhollow stew | Frostspine; "Firewood for Tarnhollow" reward (tonic upgrade) | icon | icon | A steaming wooden bowl of stew with a spoon. #a8703a, stew #b85a3a, steam #fbfbfe. | n/a; 128 PNG + 24 SVG | P2 · S |

#### Effects

##### `vfx_burrow_burst` · V · Burrow burst
- **Where:** Frostspine; Snowburrow's attack telegraph. **Replaces:** existing. **Size:** a 2.5 m ground telegraph, then a 3 m burst.
- **Look:** A snow mound bulges and cracks in a ring where the Snowburrow will come up (the telegraph), then snow and earth burst upward as it erupts.
- **Materials and colours:** Snow #fbfbfe and #c9cfe8, earth #614529 flecks; the ring uses the game's circle telegraph decal.
- **Budget:** ≤ 60 snow chunks once; 128 px snow atlas + the game's circle decal.
- **Priority:** P1, effort S. **Done when:** the standard V checks (§3.6).

##### `vfx_frost_patch` · V · Frost patch
- **Where:** Frostspine, gorge saddle; Old Hoarfrost's slams. **Replaces:** existing. **Size:** a 3–5 m patch, lasts the patch's ticks.
- **Look:** A patch of ground freezing over in feathered frost lines spreading from the impact, with a cold mist hanging just above it; it melts back at the edges as it ends.
- **Materials and colours:** #e2fbff to #a3ecff lines on #66c8f8 tint, mist #fbfbfe at 30 %.
- **Budget:** ≤ 20 rising frost motes; 256 px frost decal.
- **Priority:** P1, effort S. **Done when:** the standard V checks (§3.6).

##### `vfx_wraith_fade` · V · Wraith fade
- **Where:** Frostspine ridges; Whisper Wraiths fading in and out. **Replaces:** existing. **Size:** a 2 m body-shaped shimmer.
- **Look:** The wraith fades in from blown snow gathering into its shape and out by blowing apart sideways in the wind.
- **Materials and colours:** #fbfbfe to #e0e3f2 motes, a faint #b48cff edge.
- **Budget:** ≤ 30 snow motes; 64 px mote + a dissolve mask.
- **Priority:** P1, effort S. **Done when:** the standard V checks (§3.6).

#### Audio

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `sfx_singing_ice` | A | The singing ice | Frostspine, the gorge saddle; "The Frozen Song"; Juno's hum | a chime | 20–30 s loop + a 12 s verse one-shot | Wind across ice pipes, a breathy organ hum (loop); the verse one-shot plays the Verse of Frost's melody on the same pipes, the old song's frost phrase. −20 LUFS; mix 0.6. | n/a; Opus + AAC | P1 · M |

### 10.7 Pacha

#### Places and buildings

Pacha is built like the rest of the game (faceted, chunky, vertex-coloured, brush grain) but lit by a violet dusk that never changes, so every surface is read under `sky_pacha`'s light, not daylight. Approve colours under that light. Every land's set shares the Glade's construction (moss-capped living wood and moonstone) and adds its element; the five must read apart from a distance by colour alone (§2.3).

##### `world_pacha` · B · Pacha, the region
- **Where:** Pacha (12 × 12 cells, 768 × 768 m); Act Two, the trials, the Heartwood, every Pacha quest. **Replaces:** baked greybox terrain. **Size:** 768 × 768 m, cells (80, 0)–(91, 11); heights −16 to 240 m.
- **Silhouette and shape:** A central hill crowned by the Heartwood, four lands around it at different heights (the Rimepetal Mire low in the west, the Stormthistle Heights high in the north-east, the Emberbloom Fields east, the Moonlit Library north-west), and the Waking Glade and Spellcourt along the south. Mist fills the chasms between the lands; root bridges cross them. Floating islands hang over the chasms as horizon pieces, never walkable.
- **Materials and colours:** Moss #9fc27a and #6f8a4a, petal dust #e8b8d0, moonstone #d9d6f0, path #c9b8a0, chasm mist #e8a6c8 fading to #6b4fa0 below; each land's ground tint per §2.3.
- **Sockets and behaviour:** Built through the world bake (`npm run bake:world -- pacha`), as the other regions. The horizon carries the Spire, the Heartwood and the floating islands. The Heartwood's inside arena floor and walls are baked into its cells.
- **LOD:** horizon.glb for everything past the streamed ring (measured horizons 34–145 KB); the map painting for the Map tab (measured 17–103 KB).
- **Budget:** cells ≤ 120 KB each; horizon ≤ 18,000 tris; region ≤ 30 MiB (plan: ~4 MiB); splat layers re-tinted (moss, petal dust, moonstone, path) + 1024 px map painting (WebP).
- **Priority:** P1, effort L. **Done when:** the standard B checks (§3.1), and `npm run bake:world -- pacha --check` and `npm run budgets` pass, every cell ≤ 120 KB, and the Spire and the Heartwood read on the horizon from the Glade.

##### `sky_pacha` · V · Pacha's sky
- **Where:** Pacha; everywhere in Pacha. **Replaces:** colour settings. **Size:** sky dome; moon 80 m across at ~900 m.
- **Look:** A violet dusk that never changes: a deep indigo zenith, a band of rose and lilac at the horizon, a huge pale moon low in the north over the Heartwood, slow stars, faint aurora-like ribbons. Pink fog and slow floating motes and petals in the air.
- **Materials and colours:** Zenith #2b1d52, mid #6b4fa0, horizon #c77fb8, fog #e8a6c8, moon #f3eedb with #c9c4d8 craters, stars #fff6d8, ribbons #9a6bff at 20 %. The sun light becomes a cool moonlight #d9d6f0 at about the cave's hemisphere strength; the hemisphere ground #3b2a4a.
- **Sockets and behaviour:** Replaces the overworld sky inside `zoneAt(x, z) === 'pacha'`. The Unsung fight (`vfx_unsung_phases`) tints it.
- **Budget:** ≤ 300 stars (one points draw), ≤ 120 floating motes near the player; 2048 × 1024 sky painting (JPEG) + 512 px moon card + 64 px star.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6), and every land reads apart under it, and telegraphs and the warded rune read at 15 m.

##### `bld_wizards_spire` · B · The Grand Wizard's Spire
- **Where:** Pacha, the Waking Glade; "Waking in Pacha" onward; the Spellbook shop. **Replaces:** greybox tower, 12 m wide, 40 m tall. **Size:** 12 m base, 40 m tall, outside stair 1.6 m wide.
- **Silhouette and shape:** A tall, gently twisting tower of stacked moonstone courses with living wood growing up and through it like a vine, the wood bursting out at the top into a leafy crown that holds a ring of light. Round windows glow; a spiral stair climbs the outside, carried on root brackets. The silhouette leans slightly, like a stem toward light.
- **Materials and colours:** Moonstone #d9d6f0 and #b8b0c8 with #8f86a8 shadow courses, living wood #5a3e32 to #6a4a3a, leaves #9fc27a with #7ff4ff tips, windows #fff6d8 glow, the crown's ring #fff6d8 to #b48cff.
- **Sockets and behaviour:** `socket_shop` for `bld_spellbook_stall` at its foot. The outside stair is decoration above 4 m (no collider) unless a quest uses it.
- **LOD:** also in Pacha's horizon.glb; the Sky Tear's vista paints this silhouette.
- **Budget:** LOD0 ≤ 10,000 / LOD1 ≤ 3,000 (landmark) + horizon piece; vertex colour + emissive windows.
- **Priority:** P1, effort L. **Done when:** the standard B checks (§3.1).

##### `bld_spellbook_stall` · B · The Spellbook (shop)
- **Where:** Pacha, the Spire's foot; "The Ropes of Magic" (first spell bought), the Spellbook. **Replaces:** greybox. **Size:** 6 × 3 m, 3.5 m tall.
- **Silhouette and shape:** A curved open stall built into the Spire's base: shelves of living wood, a moonstone counter, and spell tomes floating above the shelves, slowly turning, each cover in its element's colour. A brass reading lamp and a bell to ring for service.
- **Materials and colours:** Shelves #6a4a3a, counter #d9d6f0, tomes: chill #7fc4ff, burn #ff8a2a, shock #fff06a, arcane #b48cff (the HUD status colours, measured), brass #c9a24a.
- **Sockets and behaviour:** Eight `tome_<n>` nodes match the eight `itm_tome_<spell>` covers; a tome not yet for sale is closed and dim.
- **Budget:** LOD0 ≤ 4,000 / LOD1 ≤ 1,200; vertex colour + emissive.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_fennel_workshop` · B · Fennel's workshop
- **Where:** Pacha, the Waking Glade; Wandwright Fennel; "Lost Pages"; his two staffs. **Replaces:** greybox. **Size:** a hollow tree 7 m across, 9 m tall.
- **Silhouette and shape:** A workshop in a hollow tree: a wide trunk with a round door and windows cut in it, a lean-to of planks, racks of staffs drying outside, a carving bench, curls of shavings on the ground.
- **Materials and colours:** Bark #5a3e32 with moss #9fc27a, cut wood #c49563, staffs in all four land colours, lamp #ffc98a.
- **Budget:** LOD0 ≤ 4,000 / LOD1 ≤ 1,200; vertex colour + emissive.
- **Priority:** P2, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_pacha_shrine` · B · Pacha's shrines
- **Where:** Pacha (the Glade and each land); respawn, rest, Waystone travel. **Replaces:** re-tinted shrine. **Size:** the shrine's 2.46 m.
- **HD pass on a reuse:** The game's shrine (keeps `shrine_focus` and its outline hull). HD pass: a moonstone re-tint (plinth #b8b0c8, shaft #d9d6f0, capstone #8f86a8), the crystal shifted to violet #b48cff with #e9dcff emissive, and a ring of living-wood roots around the base (≤ 300 triangles, separate node).
- **Budget:** the shrine's 704 triangles; vertex colour re-tint.
- **Priority:** P1, effort S. **Done when:** the standard B checks (§3.1).

##### `bld_spellcourt` · B · The Spellcourt
- **Where:** Pacha, south; "The Ropes of Magic" lessons; "Mastery Trials". **Replaces:** greybox circle. **Size:** a 40 m practice ground: 5 rune circles 6 m across, 8 target posts.
- **Silhouette and shape:** A round practice ground ringed by low moonstone walls and benches, five rune circles inlaid in the turf (one per lesson, each its element's colour), target posts of bound wood with straw faces, and scorch marks everywhere from the apprentices.
- **Materials and colours:** Moonstone #d9d6f0, turf #9fc27a, rune inlays light: arcane #7ff4ff, burn #ff8a2a, chill #7fc4ff, shock #fff06a, weaving #b48cff; posts #8f6842, straw #d9b86a, scorch #3a2c28.
- **Sockets and behaviour:** Kit pieces named `bld_spellcourt__<piece>` (circle, post, wall, bench).
- **Budget:** kit: circles ≤ 800 each, posts ≤ 600, walls ≤ 3,000; vertex colour + emissive runes.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_root_walls` · B · Root walls (×4)
- **Where:** Pacha, the four lands' gates; each trial: opened by its verse. **Replaces:** greybox walls. **Size:** each 12 m wide, 8 m tall, 2 m thick.
- **Silhouette and shape:** Four walls of tightly woven roots sealing each land, a ring of marks in the middle that lights when its verse is held; opening, the roots unknit and pull back to the sides. One mesh, four tints: each wall's root tips and marks take its land's colour.
- **Materials and colours:** Roots #5a3e32 to #4a3426; marks and tips per land: embers #ff6a2a, frost #a3ecff, storms #ffe04a, bells (library) #b48cff.
- **Sockets and behaviour:** Opening matches the greybox collider's open state; the four variants are tints of one GLB (`variant` per placement).
- **Budget:** LOD0 ≤ 4,000 / LOD1 ≤ 1,200 each; vertex colour + emissive verse marks.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_root_bridges` · B · Root bridges (×4)
- **Where:** Pacha, the chasms to the Heartwood; each trial's last step opens one. **Replaces:** greybox bridges. **Size:** each 4 m wide, 40–70 m long.
- **Silhouette and shape:** Living-root bridges: two great roots braided across the chasm with a deck of flattened root, root railings, moss and small glowing flowers along the edges. They grow across when opened.
- **Materials and colours:** Roots #6a4a3a, deck #8a6a4a, moss #9fc27a, flowers per land colour, mist below #e8a6c8.
- **Sockets and behaviour:** Built as segments so the four lengths share pieces (`bld_root_bridges__span`, `__end`). Walkable deck within 0.05 m of the collider.
- **Budget:** LOD0 ≤ 6,000 / LOD1 ≤ 1,800 each (landmark); vertex colour + emissive.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_heartwood_tree` · B · The Heartwood
- **Where:** Pacha, the centre; "The Unsung"; the final arena inside. **Replaces:** greybox, 60 m. **Size:** a hollow tree 60 m tall, trunk 26 m across; the arena inside 22 m across.
- **Silhouette and shape:** A vast hollow tree on the central hill: a massive buttressed trunk split open on the south side into a cathedral-like hollow, a canopy so wide it holds the moonlight, and four great sockets around the opening where the Hearts go. Inside, the trunk's walls rise in ribs of wood to a ring of sky.
- **Materials and colours:** Bark #4a3426 to #6a4a3a, inner wood #8a6a4a, moss #9fc27a, sockets moonstone #d9d6f0, glow #fff6d8; the Unsung's shadow #1a1530 stains inside before the fight.
- **Sockets and behaviour:** Four `socket_heart_<n>` hold `prop_heart_sockets`; the arena floor is part of `world_pacha`'s bake.
- **LOD:** also in the horizon; visible from everywhere in Pacha.
- **Budget:** LOD0 ≤ 10,000 / LOD1 ≤ 3,000 (landmark) + horizon piece; vertex colour + emissive.
- **Priority:** P1, effort L. **Done when:** the standard B checks (§3.1).

##### `bld_emberbloom_set` · B · Emberbloom Fields set
- **Where:** Pacha, the Emberbloom Fields (east); "The Trial of Embers". **Replaces:** greybox. **Size:** a kit of 8–12 pieces for a 200 × 250 m land.
- **Silhouette and shape:** Fire land: fields of glowing red flowers on cracked, warm ground, ember vents that breathe sparks, kiln-like rock chimneys, and charred trees with red leaves. Pieces: flower clumps (3), vent, cracked ground slabs (2), kiln rock (2), charred tree (2), ash drift.
- **Materials and colours:** Flowers #ff6a2a and #e0472f with #ffb060 hearts, ground #7a4a32 cracked #ffb060 glow, ash #4a3a36, charred wood #2a2020, leaves #c8361f.
- **Sockets and behaviour:** Pieces named `bld_emberbloom_set__<piece>`.
- **Budget:** each piece ≤ 2,500 (rocks ≤ 4,000); vertex colour + emissive glow.
- **Priority:** P1, effort L. **Done when:** the standard B checks (§3.1).

##### `bld_rimepetal_set` · B · Rimepetal Mire set
- **Where:** Pacha, the Rimepetal Mire (west, low); "The Trial of Frost". **Replaces:** greybox. **Size:** a kit of 8–12 pieces for a 200 × 250 m land.
- **Silhouette and shape:** Frost land: a low mire of black water and frozen pools, ice-petal flowers like glass lilies, frosted reeds, half-sunk logs, and mist lying flat on the water. Pieces: ice lilies (3), frozen pool rims (2), reeds (2), sunken log, ice-crusted tussock (2), mist card.
- **Materials and colours:** Petals #a3ecff and #e2fbff, mire water #3d5a5e, reeds #6f8a7a, frost #fbfbfe, logs #4a3a36.
- **Sockets and behaviour:** Pieces named `bld_rimepetal_set__<piece>`.
- **Budget:** each piece ≤ 2,500; vertex colour + emissive.
- **Priority:** P1, effort L. **Done when:** the standard B checks (§3.1).

##### `bld_stormthistle_set` · B · Stormthistle Heights set
- **Where:** Pacha, the Stormthistle Heights (north-east, high); "The Trial of Storms". **Replaces:** greybox. **Size:** a kit of 8–12 pieces for a 200 × 250 m land.
- **Silhouette and shape:** Storm land: high, broken cliffs and wind-cut ledges, giant thistle spires taller than houses whose heads crackle with sparks, wind-bent grass, and a few iron-grey rods of natural crystal. Pieces: thistle spire (3 heights), cliff faces (2), ledge, grass tufts (2), crystal rod.
- **Materials and colours:** Thistle heads #7b6bd8 with #ffe04a sparks, stems #6a7a40, cliffs #4b4766 to #5d5770, grass #8a9a4b, crystal #9a9ab0.
- **Sockets and behaviour:** Pieces named `bld_stormthistle_set__<piece>`.
- **Budget:** each piece ≤ 2,500 (cliffs ≤ 6,000, landmark); vertex colour + emissive sparks.
- **Priority:** P1, effort L. **Done when:** the standard B checks (§3.1).

##### `bld_moonlit_library` · B · The Moonlit Library
- **Where:** Pacha, north-west; "The Trial of Bells", "Lost Pages", "Lucid Hunts" (the Ink Tyrant). **Replaces:** greybox ruins. **Size:** a roofless library ~60 × 40 m, walls 6–14 m.
- **Silhouette and shape:** A roofless library open to the moon: crumbling stone walls with tall arched windows, bookshelves cracked and leaning, reading desks, a great broken arch, and books floating in the air in slow drifts, pages turning by themselves. Pieces: wall runs (3), arch, shelves (3), desk, fallen column, floating book cluster.
- **Materials and colours:** Stone #b8b0c8 to #8f86a8, wood #5a3e32, books #6b4fa0, #3463b4, #b6563a covers with #efe6cf pages, ink #1c1830, glow #b48cff and #7ff4ff.
- **Sockets and behaviour:** Pieces named `bld_moonlit_library__<piece>`; the chained tomes (`prop_elemental_flowers`) sit on its desks.
- **Budget:** kit: walls and shelves ≤ 4,000 each; the great arch ≤ 8,000 (landmark); vertex colour + emissive.
- **Priority:** P1, effort L. **Done when:** the standard B checks (§3.1).

##### `bld_warden_arenas` · B · Warden arenas (×4)
- **Where:** Pacha, one in each land; the four trials' boss rings. **Replaces:** greybox rings. **Size:** each a 30 m ring.
- **Silhouette and shape:** Each Warden's ring, styled to its land: a circle of standing pieces (ember kilns, ice pillars, thistle spires or broken shelves) around a flat floor with an inlaid ring that lights when the ember-flowers (or lilies, thistles, tomes) are done.
- **Materials and colours:** The land's palette (§2.3) with the inlaid ring in the land's glow colour.
- **Sockets and behaviour:** Four variants, `bld_warden_arenas__embers`, `__frost`, `__storms`, `__bells`. The arena's fog wall is the existing boss-arena effect.
- **Budget:** ring kit ≤ 4,000 per land; vertex colour + emissive.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_illusion_wall` · B · Illusion wall
- **Where:** Pacha (the Glade, the lands, the Library); "The Wizard's Gifts", "Lost Pages". **Replaces:** a see-through box. **Size:** cliff or hedge stretches 6–12 m long, 4–8 m tall.
- **Silhouette and shape:** A stretch of cliff or hedge that is not really there: it must look exactly like its neighbours (a cliff variant and a hedge variant), with only a faint, slow shimmer when the Seer's Eye is worn.
- **Materials and colours:** Matches the land it sits in; shimmer edge #e9dcff.
- **Sockets and behaviour:** No collider (the greybox's is none). Two variants: `__cliff`, `__hedge`.
- **Budget:** LOD0 ≤ 2,500 / LOD1 ≤ 750 (per variant); vertex colour + a dissolve mask.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1), and without the Seer's Eye it cannot be told from the real cliff at 5 m.

##### `bld_hidden_groves` · B · Hidden groves (×5)
- **Where:** Pacha (the Glade and each land); "The Wizard's Gifts" (Glade grove), "Lost Pages". **Replaces:** greybox. **Size:** each a 15–20 m glade.
- **Silhouette and shape:** Five secret glades behind illusion walls, each small, quiet and lit by its own flowers: a mossy hollow, a ring of glowing mushrooms or petals, an old stone seat, and a cache (`prop_pacha_caches`) at its centre. Each borrows its land's flowers.
- **Materials and colours:** Moss #9fc27a, glow flora per land, stone #d9d6f0.
- **Sockets and behaviour:** Pieces named `bld_hidden_groves__<land>`.
- **Budget:** kit ≤ 3,000 per grove; vertex colour + emissive.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_ley_stone` · B · Ley Stone (×12)
- **Where:** All six overworld regions (2 each), hidden spots; "The Wizard's Gifts", "Ley Lines"; the Ley Compass points to them. **Replaces:** greybox pillar. **Size:** 0.9 m wide, 3 m tall; beam 30 m tall.
- **Silhouette and shape:** A slim standing stone of moonstone, out of place in the waking world, with a thin channel of light running up its face and a thin beam rising into the sky. Old moss at its foot ties it to wherever it stands; a Wizard's Cache sits beside it.
- **Materials and colours:** Moonstone #d9d6f0 with #8f86a8 shadow, channel #fff6d8, moss in the host region's green, touched state: channel #b48cff.
- **Sockets and behaviour:** One model for all twelve; the moss tint is per placement (`tint`).
- **Budget:** LOD0 ≤ 1,500 / LOD1 ≤ 450; vertex colour + emissive.
- **Priority:** P1, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_dream_secrets` · B · Dream secrets (×6)
- **Where:** All six overworld regions (dream layer); "Dream Secrets". **Replaces:** greybox. **Size:** each a 10–40 m dream-only place.
- **Silhouette and shape:** Six dream-only places built from the dream look: light bridges to a cliff top, a garden floating above a Bellmere roof, a stair of lily pads up the Willowrun mill race, a ring of lanterns hanging in the air over the Terraces, an ice bridge on the Frostspine, and a walkway behind the Veilfalls' curtain. Each ends at a Dream Cache.
- **Materials and colours:** The dream palette (§2.3) on each region's own materials.
- **Sockets and behaviour:** Dream layer only (collider follows the layer). Pieces named `bld_dream_secrets__<region>`.
- **Budget:** kit ≤ 4,000 per secret; vertex colour + emissive.
- **Priority:** P2, effort M. **Done when:** the standard B checks (§3.1).

#### Props

##### `prop_pacha_flora` · P · Pacha flora
- **Where:** Pacha (everywhere); set dressing. **Replaces:** re-tinted plants. **Size:** a kit: flowers 0.3–1 m, mushrooms 0.2–2.5 m, spore puffs.
- **Silhouette and shape:** Glowing flowers, tall cap mushrooms and floating spore puffs: the Glade's base dressing, repeated through every land. Pieces: glow-bell flowers (3), cap mushrooms (3 sizes), spore puff card, root tuft (2).
- **Materials and colours:** Caps #b48cff and #7ff4ff with #e9dcff gills, flowers #f2c4e0, stems #9fc27a, spores #fff6d8.
- **Sockets and behaviour:** Pieces named `prop_pacha_flora__<piece>`; instanced through the prop instancer.
- **Budget:** each ≤ 1,200 / LOD1 ≤ 360; vertex colour + emissive.
- **Priority:** P2, effort M. **Done when:** the standard P checks (§3.4).

##### `prop_pacha_caches` · P · Pacha caches
- **Where:** Pacha and the overworld; Wizard's Caches (Ley Stones), Grove caches, Dream Caches. **Replaces:** re-tinted chest. **Size:** the chest's 0.9 m.
- **HD pass on a reuse:** The game's chest in three dresses: Wizard's Cache (moonstone panels #d9d6f0, a brass star latch #c9a24a), Grove cache (living wood #6a4a3a, moss lid, glow flowers), Dream Cache (violet glass #b48cff edges, dream layer only, shimmering). Variants `__wizard`, `__grove`, `__dream`.
- **Budget:** chest + ≤ 500 per variant; vertex colour.
- **Priority:** P1, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_elemental_flowers` · P · Trial objects (×12)
- **Where:** Pacha, the four lands; the trials: 3 ember-flowers, 3 frost-lilies, 3 storm-thistles, 3 chained tomes. **Replaces:** small greybox. **Size:** ember-flower 1.2 m, frost-lily 1 m, storm-thistle 1.8 m, chained tome on a 1.1 m lectern.
- **Silhouette and shape:** The four trial objects, larger and brighter than the land's dressing so they read as goals: a tall ember-flower with a fire heart, a glass frost-lily, a crackling storm-thistle, and a tome chained to a lectern, its chain links glowing. Each has three states.
- **Materials and colours:** The land colours; dormant at 40 % glow, woken 100 %, done steady.
- **Sockets and behaviour:** Four variants, `__ember`, `__frost`, `__storm`, `__tome`.
- **Budget:** each ≤ 1,500 / LOD1 ≤ 450; vertex colour + emissive.
- **Priority:** P1, effort M. **Done when:** the standard P checks (§3.4).

##### `prop_heart_sockets` · P · Heart sockets
- **Where:** Pacha, the Heartwood; "The Unsung" (place the four Hearts). **Replaces:** greybox. **Size:** four sockets 1.4 m across, 2 m tall.
- **Silhouette and shape:** Four moonstone cradles grown into the Heartwood's opening, each a cupped hand of root and stone with a land's mark; placing a Heart lights the root veins up the trunk.
- **Materials and colours:** Moonstone #d9d6f0, roots #4a3426, veins light per land colour.
- **Sockets and behaviour:** `heart` node holds the Heart's small model (`itm_heart_<element>`).
- **Budget:** each ≤ 1,500 / LOD1 ≤ 450; vertex colour + emissive.
- **Priority:** P1, effort M. **Done when:** the standard P checks (§3.4).

#### Characters

##### `npc_grand_wizard` · C · The Grand Wizard
- **Where:** Pacha, the Glade and the Spire; the dream layer as the Voice; every Pacha quest; Act One as the Voice. **Replaces:** greybox 2.0 m, deep blue with a glow. **Size:** 2.0 m (hat tip to 2.6 m), capsule r 0.45.
- **Silhouette and shape:** Very old and very tall, thin as a reed under a heavy robe; a soft, deep indigo felt hat that bends at the tip like a sprouting stem; a beard down to his knees, braided with root-threads and tiny star beads. His staff is gnarled living wood with a small moon floating in a crook at its head. By the owner's decision he is the first Sproto grown old: give his face the Wizard Sproto's split head colouring, faded to silver-blue and pale gold and half hidden by the hat brim and beard, so the reveal lands without shouting. He is not a stock film sorcerer: no cone hat with stars and crescent moons, no grey pilgrim robe.
- **Materials and colours:** Robe #1f2a52 to #2b1d52 with Pacha's own constellations embroidered as plain dots and lines in #fff6d8; hat #2b1d52 felt; beard #e8e4dc with #d9d6f0 beads; staff #5a3e32, moon #f3eedb with #b48cff halo; face split #8fa8c8 / #e0d0a0.
- **Animations:** idle 6 s (strokes the beard, the moon drifts); talk 3 s (gestures with the staff); walk 1.4 s at 1 m/s (stately); react 1.4 s (a vain little beard flourish); cast 1.6 s (demonstrates a spell for lessons); sing 6 s loop (the Unsung fight's last phase: staff raised, mouth open); task_teach 5 s (points at a rune circle).
- **Sockets and behaviour:** Staff on `socket_staff` (the player's contract); the moon is a child node `moon`. `socket_head` for barks. `npc_voice_in_dream` uses this file.
- **Budget:** ≤ 12,000; 1024 px base + 512 normal + 256 emissive; rig: humanoid, Mixamo names, + hat and beard chains.
- **Priority:** P1, effort L. **Done when:** the standard C checks (§3.2), and the Voice variant (§10.2) and this model share one file and one set of clips.

##### `npc_fennel` · C · Wandwright Fennel
- **Where:** Pacha, the Waking Glade workshop; "Lost Pages"; sells two staffs. **Replaces:** greybox 1.6 m, bark brown. **Size:** 1.6 m, capsule r 0.4.
- **Silhouette and shape:** A gnarled wandwright with bark-like skin in plates on his arms and cheeks, a long nose, wood shavings caught in wild hair, a leather apron with carving knives; he holds every staff up to the light.
- **Materials and colours:** Skin #7a5a42 with #5a3e32 bark plates, hair #c49563 with shavings #e6c69c, apron #6b4a2e.
- **Animations:** idle 4 s (squints along a staff); talk 2.5 s; walk 1.2 s; react 1 s; task_carve 3 s loop.
- **Sockets and behaviour:** Knife or staff on `socket_weapon`.
- **Budget:** ≤ 8,000; 512 px base + 256 normal (WebP); rig: humanoid, Mixamo names.
- **Priority:** P2, effort M. **Done when:** the standard C checks (§3.2).

##### `npc_echo_of_pip` · C · The Echo of Pip
- **Where:** Pacha; "Pip's Echo". **Replaces:** see-through greybox 1.3 m. **Size:** 1.3 m, capsule r 0.3.
- **HD pass on a reuse:** No new mesh: `npc_pip`'s model with a material of soft bronze light (#d08a4a core, #fff6d8 edge, 50 % opacity, slow motes rising). One extra clip, `fade_out` 3 s (he waves, then dissolves into bronze motes), added to `npc_pip`'s file so both keys share it. Pacha only.
- **Budget:** 0 new (uses `npc_pip`); a light material variant; rig: `npc_pip`'s rig and clips.
- **Priority:** P2, effort S. **Done when:** the standard C checks (§3.2).

#### Creatures

§10.7 names these by `mon_<name>`; the ids below spell each name out. Every one is **warded**: besides `ui_warded_rune` and `vfx_warded_hit`, each body carries one small ward sigil (a moonstone-white hexagon, #d9d6f0, in the emissive mask) somewhere you see it from behind and in front, which flares with the warded hit. Every one is also dream-touched (`vfx_dream_touched`). Bodies take their land's colour (§2.3).

##### `mon_mote` · M · Mote
- **Where:** Pacha, the Glade and the Spellcourt; "The Ropes of Magic" (practice), the Glade. **Replaces:** swarm mote. **Size:** 0.3 m across, swarms of 6–10, hover at 1–2 m.
- **Silhouette and shape:** A tiny light with a hard little shell: a faceted moonstone bead with a bright core and a stub of a tail, orbiting in loose swarms that poke and dart. One Bolt pops it.
- **Materials and colours:** Shell #d9d6f0, core #fff6d8, tail #b48cff.
- **Animations:** idle 1 s orbit wobble; poke 0.6 s (darts in, contact 0.3); defeat 0.4 s (pops into motes). Rigid node clips, like the ambient insects.
- **Budget:** ≤ 300 each; vertex colour + emissive; rig: rigid, 2 nodes.
- **Priority:** P1, effort S. **Done when:** the standard M checks (§3.3).

##### `mon_sigil_construct` · M · Sigil Construct (and its 13 variants)
- **Where:** Pacha, the Spellcourt; "The Ropes of Magic" (5 lessons), "Mastery Trials" (8 ranks). **Replaces:** biped, blocky, a floating rune. **Size:** 2.2 m tall, body r 0.7; rune 0.8 m over the head.
- **Silhouette and shape:** A practice dummy grown serious: stacked moonstone blocks bound with wooden pegs, no face, a rune disc floating over its head that names its lesson. Thirteen variants are one mesh with a tint and a rune each (5 lessons: light, embers, frost, storms, weaving; 8 ranks: 3–10, with more blocks and gold banding as the rank rises).
- **Materials and colours:** Blocks #d9d6f0 and #b8b0c8, pegs #8f6842; rune and tint per variant: light #7ff4ff, embers #ff8a2a, frost #7fc4ff, storms #fff06a, weaving #b48cff; ranks add #f0c548 bands (1 band per two ranks).
- **Animations:** idle 3 s (rune turns); walk 1.4 s; swing 1.8 s (contact 0.6, slow and readable); hit 0.3 s (a block jolts; on a wrong element the rune flashes "immune"); stun 1 s; defeat 1.5 s (blocks fall apart, the rune drops as the sigil).
- **Sockets and behaviour:** `socket_rune` over the head (also the crown point for the rank bosses), `socket_drop` at the rune. Variant via tint and rune frame, not 13 files.
- **Budget:** ≤ 6,000; vertex colour + 512 px rune emissive atlas (13 runes); rig: rigid blocks on a ~16-joint biped.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3), and each of the 13 variants is told apart by rune and colour at 15 m.

##### `mon_puffcap` · M · Puffcap
- **Where:** Pacha, the Waking Glade; the Glade; "Lucid Hunts" (Nightcap's kin). **Replaces:** blob, mushroom. **Size:** 1.2 m tall, cap 1.4 m across, body r 0.6.
- **Silhouette and shape:** A fat walking mushroom: a wide spotted cap, a short stalk body with two stubby feet, a sleepy face under the cap's rim; it puffs sleep spores from the gills.
- **Materials and colours:** Cap #b48cff with #e9dcff spots, gills #f2c4e0, stalk #e8dcd0, spores #fff6d8 at 40 %.
- **Animations:** idle 3 s (sways, dozes); hop 0.9 s; puff 1.5 s (cap squashes, spore cloud: contact 0.6); hit 0.3 s (cap wobbles); stun 1.2 s; defeat 1.5 s (deflates, releasing a last puff).
- **Budget:** ≤ 4,500; 512 px base + 256 emissive; rig: blob rig, ~14 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_cinderling` · M · Cinderling
- **Where:** Pacha, the Emberbloom Fields; "The Trial of Embers". **Replaces:** floater, fast. **Size:** 0.8 m tall, body r 0.35, flies at 1–3 m.
- **Silhouette and shape:** A fast little flame-spirit with a clay mask: a teardrop body of fire wrapped around a cracked kiln-clay face, two ember eyes, a flicker tail; it darts in and bursts into flame.
- **Materials and colours:** Flame #ff6a2a to #ffb060, core #fff6d8, mask #7a4a32 cracked #ffb060, eyes #fff6d8.
- **Animations:** idle 1.2 s (flickers); dart 0.8 s; burst 1.2 s (swells and explodes, contact 0.8: it dies by its own burst); hit 0.3 s (gutters); defeat 1 s (the mask drops, the flame goes out).
- **Budget:** ≤ 3,500; 512 px base + 256 emissive; rig: floater rig, ~12 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_ashbloom` · M · Ashbloom
- **Where:** Pacha, the Emberbloom Fields; "The Trial of Embers". **Replaces:** rooted plant. **Size:** 1.8 m tall, body r 0.6.
- **Silhouette and shape:** A rooted turret flower: a thick ashen stalk, a big drooping seed-head that tilts back and lobs glowing seed bombs, a ring of scorched leaves on the ground. It never moves from its spot.
- **Materials and colours:** Stalk #4a3a36, leaves #c8361f with #2a2020 burnt tips, seed-head #7a4a32 with seed glow #ff6a2a.
- **Animations:** idle 3 s (sways); lob 2 s (rears back, flings: contact 0.9); hit 0.3 s; stun 1.2 s (droops); defeat 1.6 s (wilts and crumbles to ash).
- **Budget:** ≤ 4,500; 512 px base + 256 emissive; rig: plant rig, ~18 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_kiln_toad` · M · Kiln Toad
- **Where:** Pacha, the Emberbloom Fields; "The Trial of Embers". **Replaces:** blob, quadruped. **Size:** 1.4 m tall, 2 m long, body r 0.9.
- **Silhouette and shape:** A heavy toad with a back like a kiln: a domed, brick-like hide with a chimney-crack along the spine that glows; wide mouth, fat legs; it belly-flops in a ring of fire.
- **Materials and colours:** Hide #7a4a32 to #a87444, cracks #ffb060, belly #c49563, eyes #ffd27a.
- **Animations:** idle 3 s (throat puffs, smoke from the back); hop 1.1 s; belly_flop 2 s (leaps up, slams: contact 0.8, a circle telegraph); hit 0.3 s; stun 1.3 s; defeat 1.8 s (cools to grey and cracks).
- **Budget:** ≤ 6,000; 512 px base + 256 normal + 256 emissive; rig: quadruped rig, ~24 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_frostmoth` · M · Frostmoth
- **Where:** Pacha, the Rimepetal Mire; "The Trial of Frost". **Replaces:** floater. **Size:** 0.6 m body, 1.4 m wingspan.
- **Silhouette and shape:** A pale moth with wings of frosted glass, ice crystals along their veins, furred white body; it sheds chill dust that builds to a freeze.
- **Materials and colours:** Wings #e2fbff to #a3ecff, veins #66c8f8, body #fbfbfe, dust #e2fbff at 50 %.
- **Animations:** idle 1.6 s hover; dust 1.6 s (beats a cloud of chill dust, contact 0.7); hit 0.3 s (frost puffs); stun 1 s; defeat 1.4 s (wings shatter like glass).
- **Budget:** ≤ 4,000; 512 px base + 256 emissive; rig: moth rig, ~18 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_bog_sleeper` · M · Bog Sleeper
- **Where:** Pacha, the Rimepetal Mire; "The Trial of Frost". **Replaces:** serpent. **Size:** 7 m long, rises 2 m from the mire, body r 0.7.
- **Silhouette and shape:** A long sleeping serpent of the mire, mossy and half frozen, with a blunt, heavy-lidded head and frost on its back plates; it rises and grabs with its jaws, then pulls back under.
- **Materials and colours:** Back #3d5a5e to #6f8a7a, frost #fbfbfe on the plates, belly #c9bfa0, eyes #a3ecff.
- **Animations:** idle 4 s (submerged, a slow breath of mist); rise 1.2 s; grab 1.6 s (contact 0.55); sink 1.2 s; hit 0.35 s; stun 1.3 s; defeat 2.2 s (rolls and sinks).
- **Sockets and behaviour:** Waterline at the mire surface, 70 % under in the rest pose (as the Canal Lurker).
- **Budget:** ≤ 8,500; 512 px base + 256 normal; rig: serpent chain, ~30 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_glacier_shell` · M · Glacier Shell
- **Where:** Pacha, the Rimepetal Mire; "The Trial of Frost". **Replaces:** crystal, low. **Size:** 1.2 m tall, 2.4 m long, body r 1.0.
- **Silhouette and shape:** A low crawler under a huge front shell of thick blue ice like a shield (takes nothing); its soft back is exposed and glowing. Vine Pull turns it. The front must look impenetrable and the back plainly soft.
- **Materials and colours:** Shell #66c8f8 to #346bd8 with #e2fbff edges, soft back #e8dcd0 with #b48cff glow, legs #4a4762.
- **Animations:** idle 3 s; crawl 1.6 s; butt 1.8 s (shell ram, contact 0.6); turn 1 s (pulled round by Vine Pull); hit 0.3 s (back) and a deflect pose (front); stun 1.3 s; defeat 1.8 s (the shell cracks in two).
- **Budget:** ≤ 5,000; vertex colour + 512 px ice mask; rig: rigid shell + ~14-joint body.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_thistle_imp` · M · Thistle Imp
- **Where:** Pacha, the Stormthistle Heights; "The Trial of Storms". **Replaces:** biped, small. **Size:** 1.1 m tall, body r 0.3.
- **Silhouette and shape:** A small spiky imp with a thistle-head for hair, long pointed ears, a grin, and a thorn spear; it blinks next to you and stabs.
- **Materials and colours:** Skin #6a7a40, thistle hair #7b6bd8 with #ffe04a spark tips, spear #8f6842 with a #4c485c thorn.
- **Animations:** idle 2 s (bounces, grins); blink 0.5 s (out and in, with sparks); stab 1.1 s (contact 0.4); hit 0.3 s; stun 1 s; defeat 1.2 s (sparks out, shrivels like a dry thistle).
- **Budget:** ≤ 4,000; 512 px base + 256 emissive; rig: small biped, ~22 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_static_kite` · M · Static Kite
- **Where:** Pacha, the Stormthistle Heights; "The Trial of Storms". **Replaces:** floater. **Size:** 1.8 m span, a 3 m tail.
- **Silhouette and shape:** A living kite: a flat diamond body of stretched membrane on rib-struts, an eye in the middle, a long ribboned tail that crackles; it dives in zigzags.
- **Materials and colours:** Membrane #7b6bd8 to #9a9ab0, struts #4b4766, eye #fffbe0, tail ribbons #ffe04a sparks.
- **Animations:** idle 2 s (rides the wind); zigzag 1.8 s (dives in three turns, contact 1.4); hit 0.3 s (crumples); stun 1 s (tangles); defeat 1.4 s (flutters down limp).
- **Budget:** ≤ 3,500; 512 px base + 256 emissive; rig: kite rig, ~16 joints (tail chain).
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_conductor_totem` · M · Conductor Totem
- **Where:** Pacha, the Stormthistle Heights; "The Trial of Storms"; the Stormherd fight. **Replaces:** crystal pillar. **Size:** 3 m tall, body r 0.6.
- **Silhouette and shape:** A crystal pillar on a cairn of stones, with three floating rings around it that throw shields onto nearby creatures (a lightning link to each). Breaking it drops the shields.
- **Materials and colours:** Crystal #9a9ab0 with #fffbe0 core, rings #ffe04a, cairn #5d5770.
- **Animations:** idle 2 s (rings orbit); shield 1.5 s (rings flare, links snap out); hit 0.3 s (rings stutter); defeat 1.4 s (shatters, rings drop). Rigid node animation.
- **Budget:** ≤ 3,000; vertex colour + 256 px emissive; rig: rigid, 3 nodes.
- **Priority:** P1, effort S. **Done when:** the standard M checks (§3.3).

##### `mon_inkling` · M · Inkling
- **Where:** Pacha, the Moonlit Library; "The Trial of Bells", "Lost Pages". **Replaces:** blob. **Size:** 0.9 m tall, body r 0.5 (splits into two at 0.6 m).
- **Silhouette and shape:** A blob of living ink with a quill nib for a horn, two round eyes and drips; it splits into two smaller ones, once.
- **Materials and colours:** Ink #1c1830 with a #6b4fa0 sheen, eyes #efe6cf, nib #c9a24a, drips #3a2a5a.
- **Animations:** idle 2 s (wobbles, drips); crawl 1.2 s; spit 1.3 s (contact 0.5); split 1 s (stretches and pinches in two; the halves are the same model at 0.67 scale); hit 0.3 s; defeat 1.2 s (spreads into a stain).
- **Budget:** ≤ 3,500; 512 px base + 256 emissive; rig: blob rig, ~12 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_glass_moth` · M · Glass Moth
- **Where:** Pacha, the Moonlit Library; "The Trial of Bells". **Replaces:** floater. **Size:** 0.5 m body, 1.2 m wingspan.
- **Silhouette and shape:** A moth of clear glass with leaded veins like a library window; it turns its wings to reflect Arcane Bolts unless chilled (chilled, the glass frosts over).
- **Materials and colours:** Glass #e9dcff at 50 % with #7ff4ff edges, lead veins #4b4766; frosted state #e2fbff opaque.
- **Animations:** idle 1.6 s hover; reflect 0.8 s (wings snap flat, a flash); dive 1.3 s (contact 0.5); hit 0.3 s; stun 1 s; defeat 1.4 s (shatters).
- **Budget:** ≤ 4,000; 512 px base + 256 emissive; rig: moth rig, ~18 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_page_wraith` · M · Page Wraith
- **Where:** Pacha, the Moonlit Library; "The Trial of Bells". **Replaces:** floater. **Size:** 2 m tall, body r 0.5.
- **Silhouette and shape:** A tall robed shape made of loose pages fluttering around an empty hood, two hands of folded paper; it casts a copy of your last spell, the pages showing that spell's colour as it casts.
- **Materials and colours:** Pages #efe6cf with #1c1830 ink lines (no letters), hood shadow #1a1530, hands #e6d8b8; cast colour per copied spell.
- **Animations:** idle 3 s (pages flutter); cast 1.8 s (hands open, pages whirl: contact 0.9); hit 0.35 s (pages scatter and return); stun 1.2 s; defeat 1.8 s (collapses into a drift of pages).
- **Budget:** ≤ 5,000; 512 px base + 256 emissive; rig: floater rig, ~20 joints.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_nightmare_sprout` · M · Nightmare Sprout
- **Where:** Pacha, the Heartwood; "The Unsung" (woken by the four Hearts). **Replaces:** biped, small, dark. **Size:** 1.3 m tall, body r 0.35.
- **Silhouette and shape:** The Unsung's shadows of the village Sprouts: a sprout-folk child's shape (like Dill and Bean, the Sprout Grunt's proportions) made of shadow, with hollow white eyes and a ragged leaf-crown, in packs.
- **Materials and colours:** Body #1a1530 with #3b2766 edges, eyes #fff6d8, leaf-crown #2a3a1f; a faint shift of all four element colours along the rim (they are a little weak to each).
- **Animations:** Uses the duel clip set where it can (idle, run, hit, stun, defeat) plus swipe 1.2 s (contact 0.45).
- **Sockets and behaviour:** `socket_head`. The silhouette must say "Sprout" at once: compare with `grunt` and `npc_dill`.
- **Budget:** ≤ 5,000; 512 px base + 256 emissive; rig: the Sprout Grunt's 24-joint rig.
- **Priority:** P1, effort M. **Done when:** the standard M checks (§3.3).

#### Bosses

Bosses use the shared boss rules (§3.3): one model with stage changes, `roar` at each phase change, `vfx_boss_crown` at `socket_head`.

##### `mon_thrice_burnt` · M · The Thrice-Burnt (boss)
- **Where:** Pacha, the Emberbloom Fields arena; "The Trial of Embers" boss drop (Ember Heart). **Replaces:** big biped, flame orange. **Size:** 5 m tall, body r 1.5.
- **Silhouette and shape:** A big biped of fired kiln clay inside three shells of glowing armour, one over the next like a pot glazed three times; each phase a shell cracks off and it burns hotter. Chill puts out its armour for a moment (the shell greys and smokes).
- **Materials and colours:** Shells #a87444 to #7a4a32 with glaze #c8361f, cracks and core #ffb060 to #fff6d8; chilled shell #6a6258.
- **Animations:** idle 3 s; walk 1.6 s; slam 2.4 s (contact 0.75); sweep 2 s (contact 0.65); flame_wave 2.6 s (contact 1.0); roar 2.2 s (phase change: a shell bursts off); hit 0.4 s; stun 1.5 s (chilled); defeat 3 s (cools to grey and crumbles, the Ember Heart rolls out). Stage 2: outer shell gone, brighter; stage 3: bare core, white-hot.
- **Sockets and behaviour:** `socket_head`, `socket_drop` at the chest.
- **Budget:** ≤ 20,000; 1024 px base + 512 normal + 512 emissive; rig: biped rig, ~40 joints + armour shells.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

##### `mon_old_winterbloom` · M · Old Winterbloom (boss)
- **Where:** Pacha, the Rimepetal Mire arena; "The Trial of Frost" boss drop (Frost Heart). **Replaces:** crystal giant. **Size:** 7 m tall, body r 2.
- **Silhouette and shape:** A giant made of a frozen flower: a crown of huge ice petals around its head, petal plates down its back and arms, legs like frozen stems with root feet; it freezes the floor in rings. Unlike Old Hoarfrost (prisms and glacier), it is all petals and stems.
- **Materials and colours:** Petals #a3ecff to #e2fbff with #66c8f8 veins, stems #3d5a5e frosted #fbfbfe, heart glow #e2fbff.
- **Animations:** idle 4 s (petals chime); walk 2 s; ring_freeze 2.8 s (petals open wide, rings spread: contact 1.0); slam 2.4 s (contact 0.7); roar 2.2 s (phase change: petals snap open); hit 0.4 s; stun 1.6 s; defeat 3.2 s (petals fall one by one, the Frost Heart remains). Stage 2: half the petals frost-cracked; stage 3: crown open, heart exposed.
- **Sockets and behaviour:** `socket_head` (the crown sits above the petals), `socket_drop` at the heart.
- **Budget:** ≤ 20,000; vertex colour + 1024 px ice mask + 512 normal + 512 emissive; rig: biped rig, ~32 joints, rigid petals.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

##### `mon_stormherd` · M · The Stormherd (boss)
- **Where:** Pacha, the Stormthistle Heights arena; "The Trial of Storms" boss drop (Storm Heart). **Replaces:** big quadruped, lightning mane. **Size:** 4 m at the shoulder, 6 m long, body r 2.
- **Silhouette and shape:** A great horned grazer of the heights, ram-shouldered with curling horns of storm crystal and a mane of crackling thistle spines; it charges between Conductor Totems, which heal it. Unlike the Willowrun's Hare King, it is heavy, low and horned.
- **Materials and colours:** Hide #4b4766 to #5d5770, horns #9a9ab0 with #fffbe0 cores, mane spines #7b6bd8 with #ffe04a sparks, hooves #2a2a2e.
- **Animations:** idle 3 s; walk 1.6 s; charge 2.6 s (wind-up paw, then a straight rush, contact through 1.2 s); rear_strike 2.2 s (contact 0.8); roar 2.2 s (phase change: the mane flares); hit 0.4 s; stun 1.8 s (after hitting a broken totem); defeat 3 s. Stage 2: mane brighter, sparks off each step; stage 3: horns crackling, eyes white.
- **Sockets and behaviour:** `socket_head`, `socket_drop`, `socket_fx` at the horns (heal link from totems).
- **Budget:** ≤ 20,000; 1024 px base + 512 normal + 512 emissive; rig: quadruped rig, ~38 joints.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

##### `mon_unwritten` · M · The Unwritten (boss)
- **Where:** Pacha, the Moonlit Library arena; "The Trial of Bells" boss drop (Ink Heart). **Replaces:** floater of pages. **Size:** 5 m tall, body r 1.6.
- **Silhouette and shape:** A huge floater made of every page the Library lost: a whirling column of loose pages around a dark inkwell heart, page-arms that open like books, and a blank face of a single unwritten page. It copies your loadout; its pages take each copied spell's colour.
- **Materials and colours:** Pages #efe6cf, ink #1c1830, the heart #6b4fa0 glow, copied-spell colours on the page edges.
- **Animations:** idle 3 s (pages orbit); cast_copy 2 s (pages flip to the copied spell's colour, contact 1.0); page_storm 2.6 s (a spiral of pages, contact 1.2); roar 2 s (phase change: the column bursts and reforms); hit 0.4 s; stun 1.6 s; defeat 3.2 s (the pages fall like snow, the Ink Heart drops). Stage 2: column wider, darker ink; stage 3: pages mixed in four colours.
- **Sockets and behaviour:** `socket_head` on the face page, `socket_drop` at the inkwell.
- **Budget:** ≤ 18,000; 1024 px base + 512 emissive; rig: floater rig, ~40 joints (page chains).
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3).

##### `mon_unsung` · M · The Unsung (final boss)
- **Where:** Pacha, inside the Heartwood; "The Unsung" boss drop (the Last Verse). **Replaces:** huge floater that changes colour. **Size:** 12 m tall, body r 3.5.
- **Silhouette and shape:** A nightmare that feeds on Pacha: a vast floating shape like a drowned moon wrapped in torn shadow-cloth, a hollow ring where a face would be, long arms of smoke ending in reaching hands; its inner light turns through fire, frost and storm (one phase each). In the last phase the Grand Wizard sings beside you and each verse you hold peels a band of shadow away.
- **Materials and colours:** Shadow cloth #1a1530 to #3b2766, inner light by phase: fire #ff6a2a, frost #a3ecff, storm #ffe04a (driven by `vfx_unsung_phases`); the ring-face #fff6d8 at its rim.
- **Animations:** idle 5 s; sweep 3 s (contact 1.1); dive 2.8 s (contact 1.0); element_wave 3 s (contact 1.3, in the phase's element); call_sprouts 2.4 s (wakes Nightmare Sprouts); roar 2.8 s (phase change, the colour turns); hit 0.5 s; stun 2 s (a verse lands); defeat 5 s (the shadow tears away band by band and the Last Verse floats down). Stages 1–3 by colour; in stage 3 four shadow bands each tear off when a verse is sung.
- **Sockets and behaviour:** `socket_head` at the ring, `socket_band_1`–`_4` (verse hits), `socket_drop`. Sized for the Heartwood's 22 m arena: test the camera from the floor.
- **Budget:** ≤ 22,000; 1024 px base + 1024 emissive + 512 normal; rig: floater rig, ~50 joints.
- **Priority:** P1, effort L. **Done when:** the standard M checks (§3.3), and the camera keeps the ring-face in frame from anywhere in the arena.

##### `mon_nightcap` · M · Nightcap (hunt)
- **Where:** Pacha, the Waking Glade; "Lucid Hunts" (Nightcap Spore). **Replaces:** giant Puffcap. **Size:** 4 m tall, cap 5 m across, body r 2.
- **Silhouette and shape:** A giant Puffcap wearing a droopy cap like a nightcap, the tip ending in a pompom puffball; it snores spores that put you to sleep.
- **Materials and colours:** Cap #6b4fa0 with #e9dcff spots, pompom #f2c4e0, stalk #e8dcd0, spores #fff6d8.
- **Animations:** The Puffcap's set at boss timing: spore_cloud 2.6 s (contact 1.0); roar 2 s (a huge yawn); defeat 2.8 s (deflates, the Spore drops). Stage 2: cap tip glowing; stage 3: spores constantly.
- **Sockets and behaviour:** `socket_head`, `socket_drop`. Reuses the Puffcap's rig and clips; new mesh and texture.
- **Budget:** ≤ 16,000; 1024 px base + 512 emissive; rig: the Puffcap rig, scaled.
- **Priority:** P2, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_ink_tyrant` · M · The Ink Tyrant (hunt)
- **Where:** Pacha, the Moonlit Library; "Lucid Hunts" (Tyrant's Quill). **Replaces:** giant Inkling. **Size:** 4 m tall, body r 2.
- **Silhouette and shape:** A giant Inkling with a great quill for a crest and an ink crown dripping down its brow; it splits four times, each split smaller (the same model scaled 0.8, 0.64, 0.5).
- **Materials and colours:** Ink #1c1830 with #6b4fa0 sheen, quill #efe6cf with #c9a24a nib.
- **Animations:** The Inkling's set at boss timing plus roar 2 s; split 1.2 s. The Tyrant's Quill drops from the last split.
- **Sockets and behaviour:** `socket_head`, `socket_drop`. Reuses the Inkling's rig and clips.
- **Budget:** ≤ 14,000; 1024 px base + 512 emissive; rig: the Inkling rig, scaled.
- **Priority:** P2, effort M. **Done when:** the standard M checks (§3.3).

##### `mon_spark_of_the_herd` · M · Spark of the Herd (hunt)
- **Where:** Pacha, the Stormthistle Heights; "Lucid Hunts" (Calf's Spark). **Replaces:** a Stormherd calf. **Size:** 2 m at the shoulder, body r 1.
- **Silhouette and shape:** A Stormherd calf: gangly legs, stubby crystal horn-buds, a fluffy mane that sparks when startled; fast, alone, skittish.
- **Materials and colours:** Hide #6a6a88 (lighter than the adult), horn-buds #9a9ab0, mane #9a8ae8 with #ffe04a sparks.
- **Animations:** The Stormherd's clips on the calf's proportions (run at 0.55 s, faster) plus a skittish idle 2 s. Single stage.
- **Sockets and behaviour:** `socket_head`, `socket_drop`. Reuses the Stormherd's rig.
- **Budget:** ≤ 12,000; 1024 px base + 512 emissive; rig: the Stormherd rig, scaled.
- **Priority:** P2, effort M. **Done when:** the standard M checks (§3.3).

#### Items

§10.7 gives the tomes, sigils, staffs and hearts as templates (`itm_tome_<spell>` ×8 and so on); the ids below spell each one out from §6.5, §6.9, §6.10 and §6.8. A tome's cover is its element's colour: chill #7fc4ff, burn #ff8a2a, shock #fff06a, arcane #b48cff (the HUD status colours).

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `itm_tome_ice_lance` | I | Tome: Ice Lance | Pacha, the Spellbook; bought (Mastery 2) | icon | icon | A thick tome in a frost-blue cover with a spear-of-ice clasp. #7fc4ff, clasp #e2fbff. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_tome_emberfall` | I | Tome: Emberfall | Pacha, the Spellbook; bought (Mastery 3) | icon | icon | An orange cover with embers falling across it like rain. #ff8a2a, embers #ffb060. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_tome_thunderclap` | I | Tome: Thunderclap | Pacha, the Spellbook; bought (Mastery 3) | icon | icon | A yellow cover with a ring burst on it. #fff06a, ring #fffbe0. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_tome_moonstep` | I | Tome: Moonstep | Pacha, the Spellbook; bought (Mastery 4) | icon | icon | A violet cover with a silver crescent and a footstep shape. #b48cff, #d8dce3. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_tome_petal_ward` | I | Tome: Petal Ward | Pacha, the Spellbook; bought (Mastery 5) | icon | icon | A violet cover ringed in pink petals. #b48cff, petals #f2c4e0. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_tome_arcane_orb` | I | Tome: Arcane Orb | Pacha, the Spellbook; bought (Mastery 6) | icon | icon | A violet cover with a glowing sun-orb set in it. #b48cff, orb #e9dcff. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_tome_mote_familiar` | I | Tome: Mote Familiar | Pacha, the Spellbook; bought (Mastery 7) | icon | icon | A violet cover with a tiny light orbiting the spine. #b48cff, light #fff6d8. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_tome_starfall` | I | Tome: Starfall | Pacha, the Spellbook; bought (Mastery 9) | icon | icon | A deep violet cover scattered with falling stars, gold corners. #6b4fa0, stars #fff6d8, corners #f0c548. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_sigil_light` | I | Sigil of Light | Pacha, the Spellcourt; "The Ropes of Magic" | icon | icon + 0.4 m drop disc ≤ 300 tris | A glowing rune disc of moonstone, a cyan rune. #d9d6f0, rune #7ff4ff. | n/a; 128 PNG + 24 SVG; drop disc vertex colour + emissive | P2 · S |
| `itm_sigil_embers` | I | Sigil of Embers | Pacha, the Spellcourt; "The Ropes of Magic" | icon | icon + drop disc | The same disc with an orange flame rune. #ff8a2a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_sigil_frost` | I | Sigil of Frost | Pacha, the Spellcourt; "The Ropes of Magic" | icon | icon + drop disc | The disc with a blue snowflake rune. #7fc4ff. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_sigil_storms` | I | Sigil of Storms | Pacha, the Spellcourt; "The Ropes of Magic" | icon | icon + drop disc | The disc with a yellow chained-bolt rune. #fff06a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_sigil_weaving` | I | Sigil of Weaving | Pacha, the Spellcourt; "The Ropes of Magic" | icon | icon + drop disc | The disc with a violet rune of a staff crossed by a spark. #b48cff. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_rank_sigil_3` | I | Rank Sigil 3 | Pacha, the Spellcourt; "Mastery Trials" rank 3 | icon | icon + drop disc | A moonstone disc with the rank-3 badge mark (`ui_mastery_ranks`) and one gold band. #d9d6f0, #f0c548. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_rank_sigil_4` | I | Rank Sigil 4 | Pacha, the Spellcourt; "Mastery Trials" rank 4 | icon | icon + drop disc | The rank disc with the rank-4 mark and two bands. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_rank_sigil_5` | I | Rank Sigil 5 | Pacha, the Spellcourt; "Mastery Trials" rank 5 | icon | icon + drop disc | The rank disc with the rank-5 mark and two bands. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_rank_sigil_6` | I | Rank Sigil 6 | Pacha, the Spellcourt; "Mastery Trials" rank 6 | icon | icon + drop disc | The rank disc with the rank-6 mark and three bands. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_rank_sigil_7` | I | Rank Sigil 7 | Pacha, the Spellcourt; "Mastery Trials" rank 7 | icon | icon + drop disc | The rank disc with the rank-7 mark and three bands. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_rank_sigil_8` | I | Rank Sigil 8 | Pacha, the Spellcourt; "Mastery Trials" rank 8 | icon | icon + drop disc | The rank disc with the rank-8 mark and four bands. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_rank_sigil_9` | I | Rank Sigil 9 | Pacha, the Spellcourt; "Mastery Trials" rank 9 | icon | icon + drop disc | The rank disc with the rank-9 mark and four bands. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_rank_sigil_10` | I | Rank Sigil 10 | Pacha, the Spellcourt; "Mastery Trials" rank 10 | icon | icon + drop disc | The rank disc with the full-star mark and five bands, a violet glow. #fff6d8, #b48cff. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_staff_glowcap` | I | Glowcap Staff | Pacha; "The Ropes of Magic" reward | re-tinted staff mesh | 1.7 m staff (match `staff_sproto`'s length and grip) | A pale living-wood shaft topped by a glowing mushroom head, little caps sprouting down the shaft. Wood #c49563, cap #b48cff with #e9dcff spots. Mounts on `socket_staff` like every staff. | LOD0 ≤ 6,000 / LOD1 ≤ 2,000; vertex colour + 256 px emissive; icon 128 PNG + 24 SVG | P1 · M |
| `itm_staff_emberbloom` | I | Emberbloom Staff | Pacha; "The Trial of Embers" reward | re-tinted staff mesh | 1.7 m | A charred black shaft ending in a red flower whose heart glows like an ember. #2a2020, petals #e0472f, heart #ffb060. | LOD0 ≤ 6,000 / LOD1 ≤ 2,000; vertex colour + 256 px emissive; icon | P2 · M |
| `itm_staff_rimepetal` | I | Rimepetal Staff | Pacha; "The Trial of Frost" reward | re-tinted staff mesh | 1.7 m | A frosted stem shaft crowned with a cup of ice petals. #3d5a5e frosted #fbfbfe, petals #a3ecff. | LOD0 ≤ 6,000 / LOD1 ≤ 2,000; vertex colour + 256 px emissive; icon | P2 · M |
| `itm_staff_stormthistle` | I | Stormthistle Staff | Pacha; "The Trial of Storms" reward | re-tinted staff mesh | 1.7 m | A green spiny shaft with a crackling thistle head. #6a7a40, head #7b6bd8, sparks #ffe04a. | LOD0 ≤ 6,000 / LOD1 ≤ 2,000; vertex colour + 256 px emissive; icon | P2 · M |
| `itm_staff_bellwood` | I | Bellwood Staff | Pacha; "The Trial of Bells" reward | re-tinted staff mesh | 1.7 m | A pale shaft carved with bell bands, a small bronze bell hanging in a crook at the top. #d9c8a8, bell #d08a4a. | LOD0 ≤ 6,000 / LOD1 ≤ 2,000; vertex colour + 256 px emissive; icon | P2 · M |
| `itm_staff_dreamers_crook` | I | Dreamer's Crook | Pacha; "Lost Pages" reward | re-tinted staff mesh | 1.8 m crook | A shepherd's crook of dark wood with a small moon hanging in the hook, star beads on cords. #3a2c28, moon #f3eedb, beads #fff6d8. | LOD0 ≤ 6,000 / LOD1 ≤ 2,000; vertex colour + 256 px emissive; icon | P2 · M |
| `itm_staff_heartwood` | I | Heartwood Staff | Pacha; "The Unsung" reward | re-tinted staff mesh | 1.8 m | Living wood still growing leaves, four gems inset up the shaft (ember, frost, storm, ink). Wood #6a4a3a, leaves #9fc27a, gems #ff6a2a, #a3ecff, #ffe04a, #6b4fa0. | LOD0 ≤ 6,000 / LOD1 ≤ 2,000; vertex colour + 256 px emissive; icon | P2 · M |
| `itm_staff_fennel_7` | I | Fennel's first staff (Mastery 7) | Pacha, Fennel's workshop; bought (Mastery 7) | re-tinted staff mesh | 1.7 m | A wandwright's masterwork: a spiral-carved shaft of two woods, a moonstone head. #c49563 and #5a3e32, head #d9d6f0. Name and trait are the owner's pick (§6.9). | LOD0 ≤ 6,000 / LOD1 ≤ 2,000; vertex colour + 256 px emissive; icon | P2 · M |
| `itm_staff_fennel_9` | I | Fennel's second staff (Mastery 9) | Pacha, Fennel's workshop; bought (Mastery 9) | re-tinted staff mesh | 1.8 m | A taller staff whose head is a cage of living roots around a floating star. #5a3e32, star #fff6d8, glow #b48cff. Name and trait are the owner's pick. | LOD0 ≤ 6,000 / LOD1 ≤ 2,000; vertex colour + 256 px emissive; icon | P2 · M |
| `itm_seers_eye` | I | The Seer's Eye | Pacha; "The Wizard's Gifts" (charm) | icon | icon | A glass eye on a fine chain, violet iris, no pupil. Glass #e9dcff, iris #b48cff, chain #c9a24a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_ley_compass` | I | The Ley Compass | Pacha; "The Wizard's Gifts" | icon | icon | A brass compass with a star needle (the same needle as `ui_ley_compass`). #c9a24a, star #fff6d8. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_starlit_map` | I | The Starlit Map | Pacha; "The Wizard's Gifts" reward | icon | icon | A rolled map whose lines glow like stars. Paper #2b1d52, lines #fff6d8. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_waystone` | I | The Waystone | Pacha; "The Wizard's Gifts" | icon | icon | A smooth moonstone pebble with a faint swirl. #d9d6f0, swirl #b48cff. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_heart_ember` | I | Ember Heart | Pacha, the Emberbloom Fields; "The Trial of Embers" boss drop; a Heartwood socket | icon | icon + 0.5 m socket model ≤ 500 tris | A faceted heart of red glass with a flame inside. #e0472f, flame #ffb060. The model sits in `prop_heart_sockets`. | n/a; 128 PNG + 24 SVG; model vertex colour + emissive | P1 · S |
| `itm_heart_frost` | I | Frost Heart | Pacha, the Rimepetal Mire; "The Trial of Frost" boss drop; a socket | icon | icon + socket model | A heart of clear ice with a petal frozen inside. #a3ecff, petal #e2fbff. | n/a; 128 PNG + 24 SVG | P1 · S |
| `itm_heart_storm` | I | Storm Heart | Pacha, the Stormthistle Heights; "The Trial of Storms" boss drop; a socket | icon | icon + socket model | A heart of grey crystal with lightning caught inside. #9a9ab0, bolt #ffe04a. | n/a; 128 PNG + 24 SVG | P1 · S |
| `itm_heart_ink` | I | Ink Heart | Pacha, the Moonlit Library; "The Trial of Bells" boss drop; a socket | icon | icon + socket model | A heart-shaped inkwell of dark glass with violet light swirling. #1c1830, swirl #b48cff. | n/a; 128 PNG + 24 SVG | P1 · S |
| `itm_last_verse` | I | The Last Verse | Pacha, the Heartwood; "The Unsung" boss drop; "The Last Verse" | icon | icon + 0.6 m floating page ≤ 300 tris | A page of light with wavy lines that move (no letters). #fff6d8, lines #f0c548. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_library_page` | I | Library Page (×6) | Pacha, the hidden groves and the Library; "Lost Pages" | icon | icon + 0.4 m floating page ≤ 200 tris | A torn page whose ink lines crawl across it. #efe6cf, ink #1c1830. One icon and model for all six. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_hunt_trophy` | I | Hunt trophies (×3) | Pacha; "Lucid Hunts": Nightcap Spore, Tyrant's Quill, Calf's Spark | icon | 3 icons | Three icons under one id, as §10 lists it (`__nightcap`, `__tyrant`, `__calf` file suffixes): a pompom spore puff #f2c4e0; a great quill #efe6cf with #c9a24a nib; a crackling spark in a tuft of mane #ffe04a. | n/a; 3 × (128 PNG + 24 SVG) | P2 · S |
| `itm_starweave_robe` | I | Starweave robe | Pacha (Ley Lines reward); "Ley Lines" | icon | icon | A dark robe with stars that drift across it (the icon's stars sit off-grid as if moving). #1f2a52, stars #fff6d8. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_starweave_charm` | I | Starweave charms (×3) | Pacha; "Dream Secrets" (one per two secrets) | icon | 3 icons | Three charms under one id (`__1`, `__2`, `__3`): a star knot, a crescent clasp, a woven star disc; all #1f2a52 cloth with #fff6d8 stitching. | n/a; 3 × (128 PNG + 24 SVG) | P2 · S |

#### Effects

The eight new spells sit on the game's existing spell effects (§6.5 "Built on"), so each keeps its base effect's timing and pool and changes look. Element colours are the game's own (§2.3).

##### `vfx_spell_ice_lance` · V · Ice Lance
- **Where:** Pacha (any region once bought); the spell. **Replaces:** existing (Bolt's projectile), re-tinted. **Size:** a 1.6 m spear in flight; impact 1 m.
- **Budget:** ≤ 20 frost shards per impact; trail ≤ 12; 128 px ice streak + 64 px shard.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

##### `vfx_spell_emberfall` · V · Emberfall
- **Where:** Pacha+; the spell. **Replaces:** existing (Blast's burn), re-tinted. **Size:** a 4 m circle of falling embers for 4 s.
- **Budget:** ≤ 80 embers live; 128 px ember flipbook + the circle decal.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

##### `vfx_spell_thunderclap` · V · Thunderclap
- **Where:** Pacha+; the spell. **Replaces:** existing (Frost Nova's ring), re-tinted. **Size:** a white ring to 5 m.
- **Budget:** ≤ 40 sparks once; 256 px ring + 64 px spark.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

##### `vfx_spell_moonstep` · V · Moonstep
- **Where:** Pacha+; the spell. **Replaces:** existing (Blink trait), re-tinted. **Size:** out and in puffs 1.5 m; a 6–10 m silver line.
- **Budget:** ≤ 30 motes per end; 64 px mote + 128 px streak.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

##### `vfx_spell_petal_ward` · V · Petal Ward
- **Where:** Pacha+; the spell. **Replaces:** new. **Size:** a 1.6 m shell around the player for 6 s.
- **Budget:** ≤ 40 petals orbiting; 128 px petal atlas + a Fresnel shell.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

##### `vfx_spell_arcane_orb` · V · Arcane Orb
- **Where:** Pacha+; the spell. **Replaces:** new. **Size:** a 1 m orb travelling slowly; pulse 3 m.
- **Budget:** ≤ 30 motes trailing; pulse ring; 128 px orb + 256 px pulse ring.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

##### `vfx_spell_mote_familiar` · V · Mote Familiar
- **Where:** Pacha+; the spell. **Replaces:** new. **Size:** a 0.3 m light orbiting at 1.2 m for 20 s.
- **Budget:** ≤ 10 trail motes; 64 px mote.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

##### `vfx_spell_starfall` · V · Starfall
- **Where:** Pacha+; the spell. **Replaces:** new. **Size:** a 10 m area, stars fall for 2.5 s.
- **Budget:** ≤ 24 stars, ≤ 120 sparks; 128 px star streak + 256 px impact.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

##### `vfx_illusion_reveal` · V · Illusion reveal
- **Where:** Pacha; "The Wizard's Gifts", "Lost Pages". **Replaces:** existing. **Size:** a wall-sized shimmer.
- **Budget:** ≤ 60 motes once; dissolve mask + 64 px mote.
- **Priority:** P1, effort S. **Done when:** the standard V checks (§3.6).

##### `vfx_ley_beam` · V · Ley beam
- **Where:** All overworld regions; the 12 Ley Stones. **Replaces:** existing. **Size:** a 0.3 m beam, 30 m tall.
- **Budget:** ≤ 12 rising motes; 128 px beam gradient.
- **Priority:** P1, effort S. **Done when:** the standard V checks (§3.6).

##### `vfx_unsung_phases` · V · The Unsung's phases
- **Where:** Pacha, inside the Heartwood; "The Unsung". **Replaces:** existing. **Size:** the boss and the arena light.
- **Budget:** ≤ 80 shadow wisps; arena tint; 256 px shadow cloth flipbook.
- **Priority:** P1, effort M. **Done when:** the standard V checks (§3.6).

#### Audio

Music loops: Opus stereo 80 kbps + AAC 96 kbps, −23 LUFS integrated (as `musicBattle`), sample-exact loop points. SFX: Opus + AAC, peak −1 dBTP.

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `mus_pacha` | A | Pacha's theme | Pacha; everywhere in Pacha | existing tune | 90–120 s seamless loop | Wonder and a little strangeness: harp, celesta, wordless voices and soft hand percussion, built on the old song's melody turned inside out. | n/a; Opus + AAC | P2 · L |
| `mus_pacha_combat` | A | Pacha's fight music | Pacha; Pacha's bosses and the hunts | existing (`musicBattle`) | 60–90 s loop | Pacha's theme rescored for a fight: driving pizzicato, frame drums and choir stabs, the same key so MusicDirector can cross-fade. | n/a; Opus + AAC | P2 · L |
| `mus_unsung` | A | The Unsung | Pacha, the Heartwood; "The Unsung" | existing (`musicBattle`) | 90 s loop with three phase layers | A dark, heavy theme with a stem per phase (fire, frost, storm colours in the orchestration); in the last phase the old song's melody rises through it as the Grand Wizard sings. | n/a; Opus + AAC | P2 · L |
| `mus_old_song` | A | The old song | Sproutvale (the epilogue); "The Last Verse" | existing tune | 2–3 min, sung, not looped | The whole song at last: a simple folk melody, an old voice (Elder Pepe) and the village joining in; it quotes `sfx_bell_true`'s note and each verse's phrase. Lyrics are the owner's (§6.10); no existing song is quoted. | n/a; Opus + AAC | P2 · L |
| `amb_pacha` | A | Pacha's ambience | Pacha; everywhere in Pacha | existing (synth beds) | 40–60 s loop | Wind chimes, a soft hum, distant bells; one-shot layers for a whale-call far off (the sky-whales), a chime cluster and a spore pop. −28 LUFS; mix 0.4. | n/a; Opus stereo + AAC | P2 · M |
| `sfx_spell_ice_lance` | A | Ice Lance | Pacha+; the spell | `boltCast` and `boltHit` | cast 0.3 s + impact 0.4 s | A cold whistle and an ice crack on impact. −14 LUFS; mix 0.4. | n/a; Opus + AAC | P1 · S |
| `sfx_spell_emberfall` | A | Emberfall | Pacha+; the spell | `fireBurn` | cast 0.5 s + 4 s loop | A whoosh up, then soft crackling and pops as embers land. −16 LUFS; mix 0.45. | n/a; Opus + AAC | P1 · S |
| `sfx_spell_thunderclap` | A | Thunderclap | Pacha+; the spell | `stunHit` | 0.6 s one-shot | A close, dry thunder crack with a fizz tail. −12 LUFS; mix 0.6. | n/a; Opus + AAC | P1 · S |
| `sfx_spell_moonstep` | A | Moonstep | Pacha+; the spell | `dodge` | 0.3 s out + 0.3 s in | A silvery shimmer swallowed and released. −18 LUFS; mix 0.45. | n/a; Opus + AAC | P1 · S |
| `sfx_spell_petal_ward` | A | Petal Ward | Pacha+; the spell | `shieldUp` | form 0.5 s, hit 0.2 s, break 0.6 s | A rustle of petals forming, soft paper taps on hits, a bloom burst on breaking. −18 LUFS; mix 0.5. | n/a; Opus + AAC | P1 · S |
| `sfx_spell_arcane_orb` | A | Arcane Orb | Pacha+; the spell | `blastExplode` | cast 0.6 s + 0.3 s pulse | A deep hum that throbs with each pulse. −16 LUFS; mix 0.5. | n/a; Opus + AAC | P1 · S |
| `sfx_spell_mote_familiar` | A | Mote Familiar | Pacha+; the spell | `boltCast` | summon 0.8 s + tiny shot 0.15 s | A little bright chirp on summon, tiny pips for each shot. −20 LUFS; mix 0.35. | n/a; Opus + AAC | P1 · S |
| `sfx_spell_starfall` | A | Starfall | Pacha+; the spell | `blastExplode` | cast 1 s + 0.5 s per star | A rising shimmer, then falling whistles and bright chiming impacts. −13 LUFS; mix 0.6. | n/a; Opus + AAC | P1 · S |
| `vo_grand_wizard` | A | The Grand Wizard's voice blips | Pacha, the dream layer; every Grand Wizard line (no voice acting) | existing UI blips | 12–16 syllable blips, 0.08–0.2 s each | Warm, old, a little vain: low wooden-flute-like syllables pitched by the dialogue system, a "hmm" and a chuckle. Not a real language; no recorded words. −20 LUFS; mix 0.4. | n/a; Opus + AAC | P2 · M |

### 10.8 Life in every region

#### Residents and travellers

**Shared spec (34 people).** Each is a C asset on a shared resident kit: one humanoid rig (Mixamo names), one clip file of shared moves (`idle` 4–6 s, `talk` 2–3 s, `walk` ~1.1 s at 1.4 m/s, `react` 1 s) plus one task loop each (named in the row's CSV `animations`). ≤ 6,000 triangles, one material, a 256 px WebP base colour (the measured villager size), ≤ 160 KiB. Bodies are frog-folk unless the row says otherwise (sprout-folk for Sprout children, floret-folk for Broccoli kin); the owner may re-cast any. Each wears its region's palette (§2.3) with its placeholder tint as the main colour, so the greybox and the HD read the same from afar. Held props are §10.8 P assets on `socket_weapon` / `socket_weapon_l`. Barks anchor at `socket_head`. Effort S each once the kit exists (the kit itself is effort M, counted on `npc_dill`).

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `npc_dill` | C | Dill | Sproutvale, the village well; plays tag (with Bean) | greybox 1.1 m, green | 1.1 m | A sprout-folk child with a twig sword, a leaf cap, scabbed knees, always mid-run. Tunic #5c8026, leaf #9fc27a. Builds the resident kit (effort M with the kit). | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_bean` | C | Bean | Sproutvale, the village well; plays tag (with Dill) | greybox 1.1 m, yellow | 1.1 m | A sprout-folk child with a gap-toothed grin, a bean-pod hood, arms out when running. #f0c548 tunic, pod #9fc27a. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_baker_rye` | C | Baker Rye | Sproutvale green, the bread oven; bakes pies | greybox, flour white | 1.85 m, broad | A broad baker, flour to the elbows, a long wooden peel with a pie on it. Apron #ebdfc2, shirt #b6563a, peel #a8703a. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_fisher_reed` | C | Fisher Reed | Sproutvale, the Millrun bridge; fishes | greybox, reed green | 1.8 m, thin | A thin, still fisher in a wide reed hat, a pipe with a thread of smoke, `prop_fishing_rod` in hand. #7a8f3c hat, coat #6b4a2e. No walk: he stays put. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_postie_clover` | C | Postie Clover (traveller) | Sproutvale–Bellmere road; courier; news barks | greybox, red cap | 1.7 m | A quick courier with a red cap and `prop_satchel` bursting with letters (blank envelopes). Cap #e0472f, coat #3463b4. A brisk walk cycle (1.0 s at 1.8 m/s). | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_honey_pepe` | C | Honey Pepe the Beekeeper | Sproutvale Orchard, the honey logs; tends hives | greybox, honey yellow | 1.8 m | A beekeeper Pepe in a veiled hat and gloves, `prop_bee_smoker` puffing. Suit #e8c85a, veil #ecebe5 at 60 %. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_lark_busker` | C | Lark the Busker | Bellmere, the plaza fountain; plays the fiddle | greybox, patchwork | 1.7 m | A street fiddler in a patchwork coat (#b6563a, #3463b4, #f0c548, #8ea63a squares), a hat at her feet with coins, `prop_fiddle`. task_fiddle 4 s loop, bowing in time with `sfx_fiddle_busk`. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_coral_fishmonger` | C | Coral the Fishmonger | Bellmere harbour quay; calls the catch | greybox, sea green | 1.8 m | A loud fishmonger in rubber boots and an oilskin apron, a cleaver and a tray of fish. Apron #3f8a7a, boots #26262c, fish #9b9ea9. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_ferro_boatman` | C | Ferro the Boatman | Bellmere, the Bell Canal (route); punts the canal | greybox, striped | 1.9 m, lanky | A lanky boatman in a striped shirt (#ecebe5 / #1b2f5c) standing in `prop_punt` with a long pole; a straw boater. task_pole 3 s. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_miss_quill` | C | Miss Quill | Bellmere Old Town (route, with her class); walks a class past the landmarks | greybox, plum | 1.9 m, tall | A tall, strict teacher, hair in a bun with a quill through it, a pointer stick. Dress #6a3a5a, collar #f0ddb8. Her class is `crowd_child`. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_sweeper_tib` | C | Sweeper Tib | Bellmere market; sweeps; hints at the Jays' nest | greybox, grey | 1.4 m, small | A small, sharp-eyed sweeper leaning on `prop_broom` twice his height. Smock #9b9ea9, cap #55311c. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_tuck` | C | Tuck, the mill apprentice | Willowrun watermill; carries sacks | greybox 1.4 m, flour white | 1.4 m, scrawny | A scrawny apprentice with a `prop_sack` on each shoulder, flour everywhere. #e6d8b8, cap #8a4f36. task_carry is a laden walk. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_suds` | C | Suds the Washerwoman | Willowrun riverbank; washes laundry | greybox, blue apron | 1.8 m, strong | A strong washerwoman, sleeves rolled, `prop_washboard` in a tub. Apron #3b6f8a, dress #e6d8b8. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_dock_kid_a` | C | Dock kid (full bucket) | Willowrun river dock; fishes off the end | greybox 1.1 m | 1.1 m | A child with a full bucket of fish and a proud grin, a small `prop_fishing_rod`. Shirt #8a4f36. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_dock_kid_b` | C | Dock kid (empty bucket) | Willowrun river dock; has caught nothing, ever | greybox 1.1 m | 1.1 m | The other child, empty bucket, a sulk, the same rod. Shirt #3b6f8a. Pairs with `_a`: one proud, one glum. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_brushwell` | C | Brushwell the Painter | Maple Terraces koi bridge; paints a door that isn't there | greybox, paint-spattered | 1.7 m, elderly | An elderly painter in a beret, smock spattered with colour, a long brush, at `prop_easel` with `prop_canvas`. Smock #ddd6c6 with #e44b30 / #f08a24 / #7f9a2e spatters. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_brother_rake` | C | Brother Rake | Maple Terraces gravel garden; rakes gravel lines | greybox, grey robe | 1.8 m | A calm monk with `prop_rake`, grey robe #8a8e7e, sleeves tied back. task_rake 4 s loop, the lines following. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_pilgrim_sage` | C | Pilgrim Sage | Maple Terraces stairs (route); climbs to the temple a step at a time | greybox, white | 1.6 m, old | An old pilgrim with a staff, a wide straw hat and prayer beads. Robe #ecebe5, hat #d9b86a. A slow walk (0.8 m/s), task_rest leaning on the staff. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_herder_brindle` | C | Herder Brindle | Frostspine, Lowpine Meadow; herds goats | greybox, wool brown | 1.8 m | A weathered herder in a sheepskin coat with a crook, a whistle on a cord. Coat #a8845b with #ece3d6 fleece trim. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_old_rook` | C | Old Rook the Hermit | Frostspine, below the Eyrie; lives in a rock hollow | greybox 1.6 m, ash grey | 1.6 m, hunched | A hermit wrapped in furs under a cloak of black raven feathers, a cracked lantern. Furs #77728a, feathers #2b2b2a with #4a4762 sheen, lantern glow #ffc98a. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_ice_fisher_a` | C | Ice fisher (tall) | Frostspine, the Tarn; argues about the luckier hole | greybox, wool tints | 1.9 m, tall | A tall, thin fisher bundled in a long scarf on a stool at `bld_ice_holes`. Wool #b85a3a, scarf #e0e3f2. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_ice_fisher_b` | C | Ice fisher (round) | Frostspine, the Tarn; argues back | greybox, wool tints | 1.6 m, round | A round fisher in a huge knitted hat, arms folded. Wool #3b6f8a, hat #f0c548 bobble. Pairs with `_a`. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_easel` | C | Easel the Painter | Veilfalls, the stair top; has painted the falls 400 times | greybox, paint-spattered | 1.7 m, all elbows | A young painter, all elbows, juggling too many canvases, at `prop_easel`. Smock #e0edf3 spattered #93cfd1 and #9aae4c. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_splash` | C | Splash the Cliff-diver | Veilfalls amphitheatre; dives, climbs, dives | greybox, swim stripes | 1.8 m, wiry | A wiry diver in a striped swimsuit (#f6fafc / #3b6f8a), always dripping (a wet sheen in the base colour). task_dive 3 s (arms up, the dive is played with the view moving her). | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_knotwell` | C | Knotwell | Veilfalls rope bridge; keeps the bridge's knots | greybox, rope tan | 1.7 m | A rope-keeper with coils of plain hemp over both shoulders and knots hung from her belt; unlike Guide Hollis she carries no climbing gear. Coat #b59b6b, rope #9a8258. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_old_murmur` | C | Old Murmur | Veilfalls, behind the tall falls; talks of the world beyond sleep | greybox 1.5 m, mist white | 1.5 m | A very old woman who seems half made of mist, eyes always closed, the hem of her shawl dissolving into spray. Shawl #eff3f6 fading to clear (alpha in the base colour), skin pale. The only resident with a transparent material. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_truffle` | C | Truffle the Forager | Rootdeep, Fungus Crossing; picks and names mushrooms | greybox 1.3 m, mushroom brown | 1.3 m, round | A round forager with `prop_basket` of glowing mushrooms and a head lamp (emissive #ffc98a). Coat #7a5a42. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_wick` | C | Wick the Lamp-keeper | Rootdeep, the Lantern Hall shrine; keeps the lamps; sleeps in the cave on purpose | greybox, lamp-oil amber | 1.85 m, gaunt | A gaunt lamp-keeper with a long taper and soot on his face, a ring of keys. Coat #b8862a, soot #2a2a2e, taper flame `vfx_lantern_flame`. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_fizz` | C | Apprentice Fizz | Pacha, the Spellcourt; practises fire, mostly failing | greybox, apprentice robes | 1.6 m | A singed apprentice, hair smoking, robe hem scorched. Robe #6b4fa0 with #ff8a2a trim. task_cast plays `vfx_apprentice_fizzle`. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_mira` | C | Apprentice Mira | Pacha, the Spellcourt; studies; frost tips | greybox, apprentice robes | 1.6 m | A serious apprentice with a book open, spectacles. Robe #6b4fa0 with #7fc4ff trim. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_spud` | C | Apprentice Spud | Pacha, the Spellcourt; storm tips; a pot on his head | greybox, apprentice robes | 1.5 m | A cheerful apprentice wearing a cooking pot as a helmet, sparks in his hair. Robe #6b4fa0 with #fff06a trim. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_talking_mushrooms` | C | The Talking Mushrooms | Pacha, the Waking Glade; a bark each | small greybox ring, glowing caps | a ring 2.4 m across: five mushrooms 0.4–1.1 m tall | Five mushrooms with faces in a ring, each a different size and temper (a grump, a giggler, a sage, a worrier, a sleeper). Caps #b48cff, #7ff4ff, #f2c4e0 glowing, stalks #e8dcd0. One talk clip per mushroom so each speaks alone. | ≤ 5,000 for the ring; 256 px base + 128 px emissive | P2 · M |
| `npc_bard_tamberly` | C | Bard Tamberly (traveller) | six hubs in turn (Sproutvale, Bellmere, Willowrun, the Terraces, Tarnhollow, Mistwatch); sings a fragment of the old song | greybox, wine red | 1.75 m | A travelling bard in a feathered hat with `prop_lute` on her back, a wine-red coat #7a2a3a, gold buttons #c9a24a. task_sing 6 s (plays the lute, head back), timed to `sfx_song_fragment_<n>`. | ≤ 6,000; 256 px base (WebP) | P2 · S |
| `npc_mags_pedlar` | C | Mags the Pedlar (traveller) | Sproutvale–Bellmere–Willowrun roads; a shop on the move, with `amb_mule` | greybox, patched brown | 1.7 m, stout | A stout pedlar in a patched coat (#7a5a42 with #b6563a patches), pots and charms hanging off her belt and `prop_pedlar_cart`. Walks beside the mule. | ≤ 6,000; 256 px base (WebP) | P2 · S |

#### Crowds

**Shared spec (10 types).** Render-only, drawn instanced by AmbientCrowd: one InstancedMesh per type, so each type is **one primitive** with its held prop merged in, vertex colours only (no texture, no skin), ≤ 1,200 triangles, ≤ 30 KiB, standing on y = 0 facing +Z. Motion is the instance's own (a walk bob and a task sway in code; target: vertex alpha as a sway weight, arms 1, feet 0). Caps per quality: 6 / 12 / 20 figures (plan §5.6). Each wears its region's tints; faces are two dots and a mouth at this size. Priority P3, effort S.

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `crowd_villager` | C | Villager | Sproutvale, Bellmere; walks with a basket | greybox capsule + `prop_basket` | 1.6–1.8 m (instances scale ±8 %) | An ordinary Sprout or Pepe with a basket on one arm. Sproutvale greens and Bellmere plaster/slate tints in two colour sets. | ≤ 1,200, one primitive; vertex colour | P3 · S |
| `crowd_farmhand` | C | Farm hand | Sproutvale, the Willowrun; hoes or scythes | greybox capsule + `prop_hoe` | 1.7 m | A farmer bent over a hoe, a straw hat. Hat #d9b86a, shirt #e6d8b8, trousers #6b4a2e. | ≤ 1,200, one primitive; vertex colour | P3 · S |
| `crowd_shopper` | C | Shopper | Bellmere market; stops at stalls | greybox capsule + `prop_sack` | 1.7 m | A shopper with a cloth bag, head turned to the stalls. Bellmere coat tints #3463b4, #b6563a, #8ea63a. | ≤ 1,200, one primitive; vertex colour | P3 · S |
| `crowd_child` | C | Child | Bellmere (Miss Quill's class), Sproutvale; walks in a line or runs | greybox capsule | 1.1 m | A small child in a school smock, satchel strap. #f0ddb8 smock with slate or red collars. | ≤ 1,200, one primitive; vertex colour | P3 · S |
| `crowd_guard` | C | Guard | Bellmere keep walls; walks the wall with a spear | greybox capsule + spear | 1.85 m | A keep guard in a padded red surcoat and a steel cap, a spear over the shoulder. #b6563a, #7f8699. A spear is merged in (not a §10 prop). | ≤ 1,200, one primitive; vertex colour | P3 · S |
| `crowd_monk` | C | Monk | Maple Terraces; sweeps or bows | greybox capsule + `prop_broom` | 1.75 m | A monk in a grey robe with a bamboo broom. #8a8e7e, broom #d9b86a. | ≤ 1,200, one primitive; vertex colour | P3 · S |
| `crowd_pilgrim` | C | Pilgrim | Maple Terraces, the roads; walks with a staff and pack | greybox capsule + `prop_pack` | 1.7 m | A pilgrim in a white robe and straw hat with a staff and a small pack. #ecebe5, hat #d9b86a. | ≤ 1,200, one primitive; vertex colour | P3 · S |
| `crowd_porter` | C | Porter | Frostspine trail; bent under a big pack | greybox capsule + `prop_pack` | 1.6 m (stooped) | A porter bent forward under a towering pack, a scarf over the face. Coat #94734f, pack #a8966f. | ≤ 1,200, one primitive; vertex colour | P3 · S |
| `crowd_traveller` | C | Traveller | Mistwatch, the inns; sits, eats or warms their hands | greybox capsule (seated) | 1.1 m seated | A traveller sitting with a bowl or hands to a fire, a hooded cloak. Region tints; a seated pose only. | ≤ 1,200, one primitive; vertex colour | P3 · S |
| `crowd_lantern_spirit` | C | Lantern spirit | Pacha paths; drifts along the paths | greybox capsule | 0.6 m, floats at 1.5 m | A small floating paper lantern with a calm face of light on its side and a wisp tail. Paper #ecebe5, light #fff6d8, tail #b48cff (emissive vertex colour). | ≤ 1,200, one primitive; vertex colour | P3 · S |

#### Animals

**Shared spec (30: 29 kinds and the mule).** Render-only, as the ambient insects and birds: rigid parts (no skin), 1–6 primitives, vertex colours only, Y-up and +Z forward, real size. Ground animals ≤ 650 triangles (the birds' measured cap; the check's `life/` cap is 400, so the PR adds each name to the 650 tier), ≤ 50 KiB; motion by node clips (`Flutter`-style tracks: `idle`, `move`, `flee`, plus the row's special) and code. Caps per quality: 8 / 14 / 20 animals (plan §5.6). Priority P3, effort S, unless noted.

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `amb_hen` | M | Hen | Sproutvale village; pecks, flaps away | ground bird | 0.4 m long | A plump hen, comb and wattle red. Body #b7742f, comb #d8402a. | ≤ 650; vertex colour | P3 · S |
| `amb_rabbit` | M | Rabbit | Sproutvale Orchard; freezes, then bolts | small runner | 0.4 m long | A brown rabbit, white tail. #8a6a4a, tail #f0ddb8. | ≤ 650; vertex colour | P3 · S |
| `amb_cow` | M | Cow | Sproutvale, the Willowrun; grazes, swishes its tail | grazer | 2.2 m long, 1.4 m at the shoulder | A patched cow, black-on-cream patches, a bell. #ecebe5, patches #2b2b29, bell #c9a24a. | ≤ 650; vertex colour | P3 · S |
| `amb_crow` | M | Crow | Sproutvale scarecrows; hops and caws | ground bird | 0.45 m long | A black crow with a blue sheen. #2b2b2a, sheen #3a3a5a. | ≤ 650; vertex colour | P3 · S |
| `amb_frog` | M | Frog | Sproutvale, the Millrun; jumps into the water | crawler | 0.15 m long | A green frog with a pale throat. #5c8026, throat #e8e0a0. | ≤ 650; vertex colour | P3 · S |
| `amb_pigeon` | M | Pigeon | Bellmere plaza; the flock bursts up (`vfx_pigeon_scatter`) | ground bird | 0.32 m long | A grey pigeon with an iridescent neck. #8f979e, neck #6a4f7a. | ≤ 650; vertex colour | P3 · S |
| `amb_cat` | M | Cat | Bellmere roofs; naps and stretches | small runner | 0.5 m long | A ginger cat, white socks. #d8843a, socks #f0ddb8. | ≤ 650; vertex colour | P3 · S |
| `amb_gull` | M | Gull | Bellmere harbour; squawks on the posts | ground bird | 0.5 m long | A white gull with grey wings and a yellow beak. #f6fafc, #9b9ea9, beak #f0c548. | ≤ 650; vertex colour | P3 · S |
| `amb_canal_fish` | M | Canal fish | Bell Canal; under the surface | fish | 0.3 m long | A dull silver fish. #9b9ea9, back #5a6068. | ≤ 650; vertex colour | P3 · S |
| `amb_sheep` | M | Sheep | Willowrun knolls; grazes in a flock | grazer | 1.2 m long | A woolly sheep, black face and legs. Wool #ebe9e0, face #2b2b29. Shares its build with `prop_lost_lamb`. | ≤ 650; vertex colour | P3 · S |
| `amb_duck` | M | Duck and ducklings | Willowrun river; paddles with ducklings behind | ground bird | 0.5 m (ducklings 0.15 m) | A mallard-like duck with a green head, three yellow ducklings as a second small model in the same file. #3f6a28 head, #8a6a4a body, ducklings #f3e27a. | ≤ 650; vertex colour | P3 · S |
| `amb_deer` | M | Deer | Willowrun, Maple Terraces; lifts its head and bounds off; dips its head at the torii | grazer | 1.6 m long, 1 m at the shoulder | A slender deer with pale spots. #a8703a, spots #f0ddb8. The `bow` clip is for the torii. | ≤ 650; vertex colour | P3 · S |
| `amb_jump_fish` | M | Jumping fish | Willowrun river; leaps out and back | fish | 0.4 m long | A silvery trout-like fish with a pink stripe. #b8c0c8, stripe #e0a0a0. | ≤ 650; vertex colour | P3 · S |
| `amb_bee` | M | Bee swarm | Sproutvale Orchard honey logs; AmbientLife's insect swarm | insect swarm | 0.02 m bees, a 2 m cloud | A small striped bee, a 2-track `Flutter` clip like `orchard-butterfly`. #f0c548, #2b2b2a, wings #ecebe5 at 50 %. | ≤ 400 (insect cap); vertex colour | P3 · S |
| `amb_koi` | M | Koi | Maple Terraces ponds; circles slowly | fish | 0.45 m long | Orange and white koi, two colour variants by vertex colour sets. #f08a24 and #f7f2e8. | ≤ 650; vertex colour | P3 · S |
| `amb_egret` | M | Egret | Maple Terraces; stands on one leg | ground bird | 0.9 m tall | A white egret with black legs and a yellow beak. #f6fafc, legs #2b2b2a. | ≤ 650; vertex colour | P3 · S |
| `amb_squirrel` | M | Squirrel | Maple Terraces maples; runs up a trunk | small runner | 0.4 m with tail | A red squirrel with a bushy tail. #c25a2a, belly #f0ddb8. | ≤ 650; vertex colour | P3 · S |
| `amb_goat` | M | Mountain goat | Frostspine cliffs; stands on a ledge | grazer | 1.3 m long | A white shaggy goat with black horns. #ece3d6, horns #2b2b2a. | ≤ 650; vertex colour | P3 · S |
| `amb_marmot` | M | Marmot | Frostspine; pops up, whistles, drops down | small runner | 0.5 m long | A fat brown marmot. #8a6a4a, nose #4a3826. | ≤ 650; vertex colour | P3 · S |
| `amb_snow_hare` | M | Snow hare | Frostspine; seen only when it moves | small runner | 0.5 m long | A white hare, black ear tips. #fbfbfe, tips #2b2b2a. | ≤ 650; vertex colour | P3 · S |
| `amb_eagle` | M | Eagle | Frostspine, high; circles very high (BirdFlight) | flyer | 2 m wingspan | A brown eagle with a pale head. #6b4a2e, head #ece3d6. Flown by BirdFlight like the existing birds. | ≤ 650; vertex colour | P3 · S |
| `amb_otter` | M | Otter | Veilfalls pool; floats on its back | small runner | 1 m long | A sleek brown otter, pale chest, paws on its belly. #6b4a2e, chest #c9bfa0. | ≤ 650; vertex colour | P3 · S |
| `amb_salmon` | M | Salmon | Veilfalls cascades; leaps up the falls' steps (`vfx_salmon_splash`) | fish | 0.6 m long | A silver-red salmon. #c86a5a sides, back #4a5a5a. | ≤ 650; vertex colour | P3 · S |
| `amb_bat` | M | Bat flock | Rootdeep; scatters from your light | flyer | 0.3 m wingspan | A small dark bat. #3a3340, wings #241f29 (as the life-render placeholder). | ≤ 400; vertex colour | P3 · S |
| `amb_glow_snail` | M | Glow snail | Rootdeep walls; a snail with a glowing shell | crawler | 0.12 m long | A snail whose spiral shell glows. Body #c9bfa0, shell #7ff4ff emissive vertex colour (no light). | ≤ 400; vertex colour | P3 · S |
| `amb_cave_fish` | M | Cave fish | Rootdeep pools; pale and blind | fish | 0.25 m long | A pale, eyeless fish, almost see-through pink. #e8dcd0. | ≤ 400; vertex colour | P3 · S |
| `amb_dream_fish` | M | Dream-fish | Pacha; swims through the air | fish | 0.5 m long, floats 2–5 m up | A see-through fish with long veil fins, glowing edges, swimming in air. #e9dcff at 50 %, edges #b48cff. | ≤ 650; vertex colour | P3 · S |
| `amb_sky_whale` | M | Sky-whale | Pacha, far overhead; drifts far overhead | silhouette card | a 60 m silhouette at 400–900 m | A huge whale shape drifting far overhead with long fins like wings, lit at the edges by the moon. Body #3b2766, rim #f3eedb. Lives in the sky layer, never close. | ≤ 200 (card + a few quads); 512 px silhouette card (WebP alpha) | P3 · M |
| `amb_mote_sprite` | M | Mote-sprite | Pacha; follows you, then scatters | insect swarm, glowing | 0.05 m lights, a 1.5 m cloud | A tiny glowing light with a hint of wings. #fff6d8, wings #b48cff. AmbientLife's swarm, like the fireflies. | ≤ 400; vertex colour | P3 · S |
| `amb_mule` | M | Mags's mule | Sproutvale–Bellmere–Willowrun roads; pulls Mags's cart | grazer | 1.8 m long, 1.3 m at the shoulder | A patient grey mule with long ears, a harness and a blanket. #8f979e, harness #6b4a2e, blanket #b6563a. Listed with `prop_pedlar_cart` in §10.8; P2 because Mags is a traveller with a shop. | ≤ 650; vertex colour | P2 · S |

#### Structures

##### `bld_mistwatch_camp` · B · Mistwatch camp
- **Where:** Veilfalls, Lowveil; the Veilfalls settlement; Easel, Splash, Knotwell, Murmur. **Replaces:** greybox tents. **Size:** a 25 × 20 m camp: 3 tents, a rack, a cookfire, a lookout post.
- **Silhouette and shape:** Three canvas tents of different sizes, a drying rack hung with fish and cloth, a ring of stones around a cookfire with a pot, and a timber lookout post on stilts above the mist.
- **Materials and colours:** Canvas #e0d0ae and #c2b68c, poles #6b5238, rope #b59b6b, stones #77726a, fire #ffc24a.
- **Sockets and behaviour:** Pieces named `bld_mistwatch_camp__<piece>`.
- **Budget:** kit: tents ≤ 2,000 each, rack ≤ 800, post ≤ 1,500; vertex colour + emissive fire.
- **Priority:** P2, effort M. **Done when:** the standard B checks (§3.1).

##### `bld_rooks_hollow` · B · Rook's hollow
- **Where:** Frostspine, below the Eyrie; Old Rook's home. **Replaces:** greybox. **Size:** a 4 m rock hollow with a hide door.
- **Silhouette and shape:** A hollow under an overhang closed by a door of stitched hides on a pole frame, a raven-feather charm hanging over it, a little woodpile.
- **Materials and colours:** Rock #5d5770, hides #a8845b, feathers #2b2b2a, glow #ffc98a.
- **Budget:** LOD0 ≤ 2,000 / LOD1 ≤ 600; vertex colour + emissive.
- **Priority:** P2, effort S. **Done when:** the standard B checks (§3.1).

##### `bld_ice_holes` · B · Ice holes
- **Where:** Frostspine, the Tarn; the ice fishers. **Replaces:** flat discs. **Size:** two 0.8 m holes with stools.
- **Silhouette and shape:** Two round holes cut in the Tarn's ice with chipped rims, a stool by each, a bucket and a spare line.
- **Materials and colours:** Ice #c9cfe8 to #e0e3f2, water #1f4a5a, stools #94734f.
- **Budget:** ≤ 600 for both; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard B checks (§3.1).

##### `bld_mushroom_ring` · B · The mushroom ring
- **Where:** Pacha, the Waking Glade; the Talking Mushrooms' home. **Replaces:** greybox. **Size:** a 4 m ring of moss and stones.
- **Silhouette and shape:** A ring of moss with small stones and glowing spores where the Talking Mushrooms stand; a fairy-ring of tiny caps between them.
- **Materials and colours:** Moss #9fc27a, stones #d9d6f0, caps #b48cff.
- **Budget:** ≤ 1,500; vertex colour + emissive.
- **Priority:** P2, effort S. **Done when:** the standard B checks (§3.1).

#### Props

Held props are built to the class bodies' gun contract (§3.2): origin at the fist's grip, +Z along the shaft, +Y up, so they parent to `socket_weapon` with an identity transform. Crowd props are merged into the crowd mesh; residents' props are separate GLBs. Held: ≤ 800 triangles, vertex colour, ≤ 15 KiB.

##### `prop_broom` · P · Broom
- **Where:** crowds (monks), Sweeper Tib; held. **Replaces:** primitives. **Size:** 1.4 m (Tib's 2.6 m variant).
- **Silhouette and shape:** A bamboo broom with a bound bristle head; Tib's is a long variant twice his height. Handle #d9b86a, bristles #b5a06a.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P3, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_hoe` · P · Hoe
- **Where:** crowd_farmhand; held. **Replaces:** primitives. **Size:** 1.5 m.
- **Silhouette and shape:** A wooden-handled hoe with an iron blade. #82603c, blade #4f545b.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P3, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_rake` · P · Rake
- **Where:** Brother Rake; held. **Replaces:** primitives. **Size:** 1.6 m.
- **Silhouette and shape:** A wide wooden gravel rake with long teeth. #9c5f36.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_basket` · P · Basket
- **Where:** crowd_villager, Truffle; held. **Replaces:** primitives. **Size:** 0.4 m.
- **Silhouette and shape:** A woven basket with a handle; Truffle's variant holds glowing mushrooms. #c49563, mushrooms #7ff4ff.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P3, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_sack` · P · Sack
- **Where:** crowd_shopper, Tuck; held. **Replaces:** primitives. **Size:** 0.6 m.
- **Silhouette and shape:** A tied flour or grain sack, slumped. #e0d0ae.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P3, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_pack` · P · Pack
- **Where:** crowd_pilgrim, crowd_porter; held. **Replaces:** primitives. **Size:** 0.6–1.4 m (two sizes).
- **Silhouette and shape:** A pilgrim's small pack and a porter's towering frame pack lashed with rope. #a8966f, rope #9a8258.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P3, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_fishing_rod` · P · Fishing rod
- **Where:** Fisher Reed, the dock kids; held. **Replaces:** primitives. **Size:** 2.2 m (kids' 1.4 m).
- **Silhouette and shape:** A cane rod with a cork float on a line. #c49563, float #e0472f.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_fiddle` · P · Fiddle
- **Where:** Lark the Busker; held. **Replaces:** primitives. **Size:** 0.6 m + bow.
- **Silhouette and shape:** A worn fiddle and bow. #9c5f36, strings #ecebe5.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_lute` · P · Lute
- **Where:** Bard Tamberly; held / on the back. **Replaces:** primitives. **Size:** 0.9 m.
- **Silhouette and shape:** A round-backed lute with a ribbon. #a8703a, ribbon #7a2a3a.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_satchel` · P · Satchel
- **Where:** Postie Clover; worn. **Replaces:** primitives. **Size:** 0.5 m.
- **Silhouette and shape:** A leather satchel stuffed with blank envelopes. #7f4d2a, envelopes #f0ddb8.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_washboard` · P · Washboard and tub
- **Where:** Suds; held / set down. **Replaces:** primitives. **Size:** 0.6 m board, 0.8 m tub.
- **Silhouette and shape:** A ridged washboard and a wooden tub with suds. #8f6842, suds #f2fbfb.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_bee_smoker` · P · Bee smoker
- **Where:** Honey Pepe; held. **Replaces:** primitives. **Size:** 0.3 m.
- **Silhouette and shape:** A tin smoker with leather bellows and a puff of smoke. #9b9ea9, #7f4d2a.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_bread_oven` · P · Rye's bread oven
- **Where:** Sproutvale green; Baker Rye. **Replaces:** greybox dome. **Size:** 1.8 m across, 1.6 m tall.
- **Silhouette and shape:** A round clay bread oven on a stone plinth, a dark mouth with a warm glow, a little chimney, peels leaning against it. Note: it stands in Sproutvale's village ring, so it is critical-path (§2.7).
- **Materials and colours:** Clay #c49563, soot #3a2c28, plinth #a39d90, glow #ffb060.
- **Budget:** LOD0 ≤ 1,500 / LOD1 ≤ 450; vertex colour + emissive.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_easel` · P · Easel
- **Where:** Brushwell, Easel; set down. **Replaces:** primitives. **Size:** 1.7 m.
- **Silhouette and shape:** A wooden easel with a paint box and rag. #a8703a.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_canvas` · P · Canvas
- **Where:** Brushwell, Easel; set down. **Replaces:** primitives. **Size:** 0.8 × 0.6 m.
- **Silhouette and shape:** A canvas on a stretcher with a painting (Brushwell's: the pagoda with a door that isn't there; Easel's: the falls). 128 px painted face allowed.
- **Budget:** ≤ 800; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_punt` · P · Ferro's punt
- **Where:** Bell Canal; Ferro the Boatman. **Replaces:** a flat box. **Size:** 4.5 × 1.1 m.
- **Silhouette and shape:** A flat-bottomed canal boat with a square bow, a striped cushion and a lantern hook. Timber #8a5a32, cushion #ecebe5 / #1b2f5c.
- **Budget:** LOD0 ≤ 1,200 / LOD1 ≤ 360; vertex colour.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_pedlar_cart` · P · Mags's cart
- **Where:** the roads; Mags the Pedlar. **Replaces:** box on wheels. **Size:** 2.6 × 1.4 m, 2 m tall.
- **Silhouette and shape:** A two-wheeled cart with a canvas hood, pots, pans and charms hanging all round it, shafts for the mule. #8a5a32, hood #c2b68c, pots #9b9ea9.
- **Budget:** LOD0 ≤ 2,500 / LOD1 ≤ 750; vertex colour.
- **Priority:** P2, effort M. **Done when:** the standard P checks (§3.4).

##### `prop_laundry_line` · P · Laundry line
- **Where:** Bellmere balconies, the Willowrun bank; set dressing. **Replaces:** a line of cards. **Size:** a 6 m line.
- **Silhouette and shape:** A rope strung between posts or balconies with shirts, sheets and socks pegged on. Bellmere tints and Willowrun tints as two colour sets. Kin to the existing `bellmere_laundry_airer`.
- **Budget:** LOD0 ≤ 600 / LOD1 ≤ 200; vertex colour.
- **Priority:** P3, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_amber_fan` · P · Amber mineral fan
- **Where:** Veilfalls cliffs; "The Painter's Pigment" (×3). **Replaces:** a glowing card. **Size:** a 1.2 m fan on the cliff.
- **Silhouette and shape:** A fan of amber mineral growing from the cliff face, glowing softly. Reuse the look of `wild_amber_mineral_fans` (1,338 triangles), brighter so it reads as a goal. #f0a030, glow #ffd27a.
- **Budget:** LOD0 ≤ 1,500 / LOD1 ≤ 450; vertex colour + emissive.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

##### `prop_ring_glint` · P · The diver's ring glint
- **Where:** Veilfalls shelf, under the spray; "The Diver's Ring". **Replaces:** a sparkle. **Size:** a 0.3 m glint.
- **Silhouette and shape:** A silver glint at the bottom of the shelf: a star sparkle on a pebble, flickering through the spray. #fdf8ec, #93cfd1.
- **Budget:** ≤ 100; vertex colour + 64 px star sprite.
- **Priority:** P2, effort S. **Done when:** the standard P checks (§3.4).

#### Items

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `itm_amber_pigment` | I | Amber pigment | Veilfalls; "The Painter's Pigment" | icon | icon | A pinch of glowing amber powder in a twist of paper. #f0a030. | n/a; 128 PNG + 24 SVG | P3 · S |
| `itm_veilfalls_painting` | I | Easel's painting of the falls | Veilfalls; "The Painter's Pigment" reward (keepsake) | icon | icon | A small framed painting of the falls, the mist finally right. #93cfd1, frame #a8703a. | n/a; 128 PNG + 24 SVG | P3 · S |
| `itm_divers_ring` | I | The Diver's Ring | Veilfalls; "The Diver's Ring" reward (charm) | icon | icon | A silver ring with a blue stone. #d8dce3, stone #3a7cf0. | n/a; 128 PNG + 24 SVG | P3 · S |
| `itm_pedlar_tonic` | I | Mags's tonics | the roads; Mags's shop | icon | icon | A stoppered bottle with a twine label (blank). #9fc27a glass, cork #a8703a. | n/a; 128 PNG + 24 SVG | P2 · S |
| `itm_pedlar_charm` | I | Mags's charms | the roads; Mags's shop | icon | icon | A simple charm: a carved wooden token on a cord. #c49563, cord #b6563a. | n/a; 128 PNG + 24 SVG | P2 · S |

#### Effects and interface

##### `vfx_pigeon_scatter` · V · Pigeon scatter
- **Where:** Bellmere plaza; when you run through the pigeons. **Replaces:** particles. **Size:** a 4 m burst.
- **Look:** Grey feathers and a puff of dust as the flock bursts up. #8f979e, #ecebe5.
- **Budget:** ≤ 30 feathers once; 64 px feather atlas.
- **Priority:** P3, effort S. **Done when:** the standard V checks (§3.6).

##### `vfx_salmon_splash` · V · Salmon splash
- **Where:** Veilfalls cascades; salmon leaping. **Replaces:** particles. **Size:** a 1 m splash.
- **Look:** A splash and a ring where a salmon leaves and re-enters the water. #f6fafc, #93cfd1.
- **Budget:** ≤ 24 drops once; 64 px drop + ring.
- **Priority:** P3, effort S. **Done when:** the standard V checks (§3.6).

##### `vfx_apprentice_fizzle` · V · Apprentice fizzle
- **Where:** Pacha, the Spellcourt; the apprentices' failed spells. **Replaces:** particles. **Size:** a 1 m puff.
- **Look:** A spell that sputters into a puff of smoke with a few sparks in its element's colour (fire, frost or storm per apprentice). Smoke #6a6258.
- **Budget:** ≤ 20 sparks + 8 smoke puffs; 64 px spark + 128 px smoke.
- **Priority:** P3, effort S. **Done when:** the standard V checks (§3.6).

##### `ui_bark_bubble` · U · Bark bubble
- **Where:** HUD, over residents; every resident and traveller's bark. **Replaces:** a text bubble. **Size:** up to 260 px wide, 1–2 lines of UI text.
- **Look:** A small rounded bubble over a resident's head (`socket_head`, else body height + 0.32 m like the name tag), in the game's panel style: fill #161e12 at 82 %, ink #fdf8ec, a 1 px #d9ccb0 edge, a short tail. Font: the UI's system rounded stack. States: show, hold, fade, and a quest-giver variant with the gold accent #f0c548 edge.
- **Budget:** n/a; CSS (no image) + a 12 px tail SVG.
- **Priority:** P2, effort S. **Done when:** the standard U checks (§3.8).

#### Audio

| Id | Kind | Name | Where | Replaces | Size | Look, materials and colours | Budget | P · effort |
|---|---|---|---|---|---|---|---|---|
| `sfx_song_fragment_1` | A | Song fragment 1 (Sproutvale) | Sproutvale; Bard Tamberly | a hummed tune | 10–15 s one-shot, sung with lute | The old song's opening phrase, the one Elder Pepe won't finish. Voice and lute; −20 LUFS; mix 0.5. Each fragment is a phrase of `mus_old_song`. | n/a; Opus + AAC | P2 · S |
| `sfx_song_fragment_2` | A | Song fragment 2 (Bellmere) | Bellmere; Bard Tamberly | a hummed tune | 10–15 s | The bells phrase (the Verse of Bells' melody, the bell's note in it). | n/a; Opus + AAC | P2 · S |
| `sfx_song_fragment_3` | A | Song fragment 3 (the Willowrun) | Willowrun hamlet; Bard Tamberly | a hummed tune | 10–15 s | The storms phrase. | n/a; Opus + AAC | P2 · S |
| `sfx_song_fragment_4` | A | Song fragment 4 (the Maple Terraces) | Maple Terraces gate; Bard Tamberly | a hummed tune | 10–15 s | The embers phrase. | n/a; Opus + AAC | P2 · S |
| `sfx_song_fragment_5` | A | Song fragment 5 (Tarnhollow) | Frostspine, Tarnhollow; Bard Tamberly | a hummed tune | 10–15 s | The frost phrase (Juno's hum). | n/a; Opus + AAC | P2 · S |
| `sfx_song_fragment_6` | A | Song fragment 6 (Mistwatch) | Veilfalls, Mistwatch; Bard Tamberly | a hummed tune | 10–15 s | The bridge phrase that hints at the last verse, unresolved. | n/a; Opus + AAC | P2 · S |
| `sfx_fiddle_busk` | A | Lark's fiddle | Bellmere plaza; Lark the Busker | an existing tune | 20–30 s loop, two versions | A jaunty street tune that is a little out of tune and sad until the bell rings true, then the same tune bright and in tune. 3D-positioned; −24 LUFS; mix 0.45. | n/a; Opus + AAC | P3 · S |
| `amb_crowd_market` | A | Market crowd | Bellmere market; the busiest spot | murmur loops | 30–40 s loop | A busy market: murmur, footsteps on cobbles, a cart, distant calls (no words), a laugh. −28 LUFS; mix 0.4. | n/a; Opus stereo + AAC | P3 · S |
| `amb_crowd_temple` | A | Temple crowd | Maple Terraces; the temple gate | murmur loops | 30–40 s loop | A quiet temple: soft steps on gravel, a broom, a far bell, low voices. −30 LUFS; mix 0.35. | n/a; Opus stereo + AAC | P3 · S |
| `amb_crowd_camp` | A | Camp at night | Veilfalls Mistwatch, Tarnhollow; camps and inns | murmur loops | 30–40 s loop | A camp at night: a crackling fire, a pot lid, low talk, the falls far off. −28 LUFS; mix 0.4. | n/a; Opus stereo + AAC | P3 · S |
| `sfx_animals` | A | Animal sounds | All regions; the 30 animals | about 15 sounds | 0.2–2 s one-shots | Clucks, moos, bleats, quacks, caws, croaks, a marmot whistle, an eagle cry, a gull, bats, a splash (and the mule's bray). File per sound: `sfx_animals__<animal>_<n>`. −20 LUFS; mix 0.3–0.5. | n/a; Opus + AAC | P3 · M |

## 5. Production order

Work in four waves. Inside a wave, do P1 before P2 before P3, and inside a priority do the shared pieces first (rigs, kits, palettes), then bosses and creatures, then characters, then places, props, items, effects and sound. Any asset can ship on its own at any time (one manifest line), so the order is about value and risk, not dependencies in code.

| Wave | Groups | Assets (P1 / P2 / P3) | Effort (S / M / L) | Artist-days (target) | Repo bytes (target) |
|---|---|---|---|---|---|
| 1. Act One | 10.1 Shared, 10.2 The Dreamer's Path | 36 (27 / 9 / 0) | 24 / 8 / 4 | ≈ 78 | 5.2 MiB |
| 2. The regions | 10.3 Bellmere, 10.5 the Maple Terraces, 10.4 the Willowrun, 10.6 the Frostspine | 121 (73 / 48 / 0) | 62 / 47 / 12 | ≈ 293 | 19.9 MiB |
| 3. Pacha | 10.7 | 118 (66 / 52 / 0) | 49 / 52 / 17 | ≈ 333 | 35.4 MiB |
| 4. Life | 10.8 | 118 (0 / 62 / 56) | 113 / 5 / 0 | ≈ 128 | 10.9 MiB |
| **All** | | **393 (166 / 171 / 56)** | **248 / 112 / 33** | **≈ 832** | **71.5 MiB** |

Artist-days count S as 1, M as 3 and L as 7.5 (target); they are a sizing aid, not a schedule.

**Why this order:**

1. **Act One first.** It is the door into the whole expansion and every player sees it, in Sproutvale, the start region. It also proves the shared looks that everything after it reuses: the dream grade, `vfx_dream_touched`, the boss crown, the warded hit and rune (10.1). If the dream palette (§2.3) is wrong, it is cheap to fix here and expensive after Pacha is built on it. Its Sproutvale pieces are the ones that touch the critical path (§2.7), so they get reviewed against the budget first, while there is the most time to react.
2. **Then the regions, in level order** (Bellmere 4–9, the Maple Terraces 6–11, the Willowrun 8–13, the Frostspine 10–15, plan §5). They are played before Pacha, they sit in regions that are already HD, so a greybox there stands out most, and their four palettes are measured, not new. Each questline is self-contained, so the four can go to four artists at once. Their creatures and bosses also settle the creature rig, clip and stage conventions (§3.3) before the 24 Pacha creatures and bosses use them.
3. **Then Pacha.** It is the biggest wave (half the bytes, 40 % of the effort) and it is a new place with a new, target palette, so it gains the most from the conventions and looks proven in waves 1 and 2. Start with `world_pacha`, `sky_pacha` and the Glade (the colour key every land is judged under), then the Grand Wizard and the Spire (the story's anchor), then the four lands as four parallel tracks, each land's set, creatures, warden and boss together, then the Heartwood and the final bosses.
4. **Life last.** It is P2 and P3: no story or combat depends on it, and its placeholders (greybox villagers, instanced capsules, primitive animals) are built to be acceptable at launch. It is mostly S work on shared kits (one resident rig, one crowd primitive spec, one animal spec), so it parallelises well and suits a junior artist or an outsourced batch. Build `npc_dill` first: it makes the resident kit that the other 33 people use.

## 6. Totals

### 6.1 Counts per kind and priority

| Kind | P1 | P2 | P3 | Total | S | M | L |
|---|---|---|---|---|---|---|---|
| B (building) | 32 | 9 | 0 | **41** | 9 | 22 | 10 |
| C (character) | 16 | 42 | 10 | **68** | 45 | 22 | 1 |
| M (creature) | 47 | 6 | 29 | **82** | 31 | 34 | 17 |
| P (prop) | 21 | 20 | 6 | **47** | 43 | 4 | 0 |
| I (item) | 5 | 80 | 3 | **88** | 79 | 9 | 0 |
| V (effect) | 25 | 0 | 3 | **28** | 14 | 14 | 0 |
| A (audio) | 16 | 13 | 5 | **34** | 24 | 5 | 5 |
| U (interface) | 4 | 1 | 0 | **5** | 3 | 2 | 0 |
| **All** | **166** | **171** | **56** | **393** | **248** | **112** | **33** |

### 6.2 Estimated size against the budgets

Each asset is sized by its class's HD target (§2.7); sounds count both formats in the repository and one format as downloaded. These are estimates to plan against, not measurements.

| Kind | Repo bytes (target, MiB) | Downloaded when used (MiB) |
|---|---|---|
| B (building) | 12.6 | 12.6 |
| C (character) | 10.8 | 10.8 |
| M (creature) | 25.5 | 25.5 |
| P (prop) | 2.4 | 2.4 |
| I (item) | 3.2 | 3.2 |
| V (effect) | 2.0 | 2.0 |
| A (audio) | 15.0 | 7.5 |
| U (interface) | 0.1 | 0.1 |
| **All** | **71.5** | **64.0** |

| Class | Assets | Target per asset (KiB, repo / download) | Repo total (MiB) |
|---|---|---|---|
| boss | 20 | 800 / 800 | 15.62 |
| music | 5 | 2150 / 1075 | 10.50 |
| creature | 31 | 280 / 280 | 8.48 |
| kit | 13 | 600 / 600 | 7.62 |
| resident_c | 34 | 160 / 160 | 5.31 |
| story_c | 22 | 240 / 240 | 5.16 |
| region | 1 | 4096 / 4096 | 4.00 |
| loop | 6 | 500 / 250 | 2.93 |
| animal | 30 | 45 / 45 | 1.32 |
| staff | 9 | 150 / 150 | 1.32 |
| landmark | 6 | 200 / 200 | 1.17 |
| icon_model | 31 | 35 / 35 | 1.06 |
| sfx | 21 | 50 / 25 | 1.03 |
| vfx | 23 | 40 / 40 | 0.90 |
| icon | 48 | 18 / 18 | 0.84 |
| prop | 22 | 30 / 30 | 0.64 |
| sky | 1 | 600 / 600 | 0.59 |
| reuse_attach | 13 | 40 / 40 | 0.51 |
| vfx_big | 4 | 120 / 120 | 0.47 |
| small_bld | 12 | 35 / 35 | 0.41 |
| building | 5 | 80 / 80 | 0.39 |
| sfx_set | 1 | 400 / 200 | 0.39 |
| crowd | 10 | 30 / 30 | 0.29 |
| held_prop | 14 | 15 / 15 | 0.21 |
| ui | 5 | 30 / 30 | 0.15 |
| vo | 1 | 120 / 60 | 0.12 |
| card | 1 | 60 / 60 | 0.06 |
| reuse | 4 | 0 / 0 | 0.00 |

**Against the budgets** (measured from `npm run budgets` on the groundwork build, and `du` of its `dist/`):

| Budget or baseline | Today (measured) | Added by the HD pass (target) | Verdict |
|---|---|---|---|
| Critical path to playable (6 MiB per class) | 6,001–6,133 KiB, 11–143 KiB headroom | **0 KiB**, if the three rules in §2.7 hold (village-ring props load after Play, new sounds in subfolders, Pacha re-tints as new files) | **At risk** without the rules: one ring prop (about 30 KiB) or a single top-level sound (about 25 KiB) fails the pepe_warrior class (11 KiB headroom) |
| A world cell (120 KB) | largest 30.6 KB | Pacha cells as today's (target ≤ 60 KB) | Fine |
| A region folder (30 MiB) | 1.6–6.8 MiB per region | Pacha about 4 MiB (cells, horizon, map); the other regions gain only baked props (under 1 MiB each) | Fine |
| The whole build | `dist/` 70.8 MiB: models 28.1 MiB, world 33.3 MiB, audio 1.0 MiB, icons 0.4 MiB | **+71.5 MiB** in the repository (about +64 MiB as downloaded, one audio format) | The build roughly doubles. No check caps it, but downloads are on demand, by region |
| Audio | 1.0 MiB (both formats) | +15.0 MiB, 10.5 MiB of it music | The biggest relative jump. The owner kept all five music tracks (decided 2026-12-10), so keep music at ~96 kbps Opus |
| Models | 28.1 MiB | about +50 MiB (B, C, M, P and held I; Pacha's 4 MiB region is in `world/`) | Bosses (15.6 MiB) and kits (7.6 MiB) are most of it |

**Downloaded when a player goes there** (by the first region named in each row; shared assets download wherever first used):

| Region (first named) | Assets | Downloaded there (MiB, one audio format) |
|---|---|---|
| Pacha | 127 | 29.9 |
| Willowrun | 43 | 6.5 |
| Bellmere | 46 | 6.5 |
| Maple Terraces | 35 | 5.4 |
| Frostspine | 41 | 5.2 |
| Sproutvale | 38 | 4.7 |
| Shared (HUD, every region, the roads) | 37 | 3.0 |
| Veilfalls | 15 | 1.7 |
| Rootdeep | 11 | 1.0 |

Pacha's 30 MiB downloads over the whole of Act Two, by land and on demand (creatures by distance, as today), never in one go; no budget covers it, so the target is that no single land fetches more than 8 MiB on entry.
