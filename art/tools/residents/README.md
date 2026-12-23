# People and wildlife

[Residents](../../../docs/concepts/residents.webp) and [wildlife](../../../docs/concepts/wildlife.webp) are the original design sheets for this set. The villagers follow the human character brief. Existing game IDs, names and dialogue stay the same, including the beekeeper's ID `npc_honey_pepe`.

## Rebuild

From the repository root with npm dependencies installed and Blender 5.2 available, run

```sh
npm run build:residents -- ../Living-World.blend
npm run check:assets
npm run assets:placeholders -- --check
```

Omit the optional path to skip saving the editable scene. The runner starts a fresh background Blender process. It uses the standard macOS application path or `blender` on PATH elsewhere. Set `BLENDER` to override the executable. The Blender file groups the original meshes and rigs in three collections. Switch to Material Preview to see the packed clothing and wildlife maps and companion lights. The scene keeps the denser wildlife sources. The exporter reduces temporary copies for the game and removes duplicate faces after simplification. On a villager, switch the active NLA track from idle to walk to preview the other action.

`forms.py` builds geometry, bakes occlusion into vertex paint and exports in-place motion with the model's feet at ground height. `people.py` defines the costume and hand props for each resident. `palette.json` holds coat, lining, hair, complexion, height and build in concept-sheet order. `weave.mjs` samples the folded linen, leather, straw and combed hair in `garments.webp`. It shades individual clothing panels and applies embroidered borders and role-specific motifs. The texture baker and `forms.py` share the UV layout in `islands.json`. `carving.py` supplies the low-cost shapes for wildlife and crowds.

`visage.py` shapes the cheeks, nose, chin and ears of the 18 villagers, both wardens and nine human crowd roles. `people.py` and `crowd.py` build the hairstyles and facial hair. `portraits.mjs` samples soft skin tones from the portrait studies in `portraits-1.webp` through `portraits-3.webp` and blends the edges into the skin. `expressions.mjs` draws the illustrated eyes, brows, cheek colour and smiles over this underpainting. The finished portrait and hair share the clothing map. Each source sheet contains nine portraits. When replacing a painting, update its landmarks in `studies` in coordinates relative to its 418 × 418 tile. The resting face is painted. The game animates it with `src/render/fx/portrait.ts` using the same eye spacing, height and openness as the texture baker in `src/render/fx/portraitLayout.json`. If the 116 × 114 portrait island moves, update its origin, dimensions and skin sample in the shader together.

### Expressions in motion

Villagers blink and briefly lift their brows or smile as they idle, walk and appear in the dialogue window. The monk and round ice fisher close their eyes when smiling. `posePortrait` uses elapsed seconds and an identity seed. It writes three weights for eyelids, smile and brows. The number of frames elapsed does not affect the pose. Each named character owns a material copy that shares the original texture. The crowd passes those same weights in the `portraitPose` instance attribute. The seed belongs to the spot and figure, so changes in distance order leave the expression with its owner.

The motion is a Three.js material effect. Standalone GLB and Blender previews show the open-eyed resting face. The game and the accompanying HTML viewer show the animated expressions. The lantern spirit and the two companions use their own designs.

`pelts.mjs` crops the source paintings in `coats.webp`, `furs.webp` and `markings.webp`. `fur.mjs` colours mammals, `plumage.mjs` paints wings, scales, shells and skin, and `eyes.mjs` draws the irises. `pelt.py` maps the upper 144 rows onto flanks or wings. The lower rows hold details for the head, fins, breast, paws and eyes. The white corner preserves painted highlights on metal, horn and beaks. `crowd.json` supplies the dyes for the crowd costumes. Each crowd role has its own props, pose and palette. The traveller is seated. `wildlife.py` lists species and defines the rigged Akita and mushrooms. `build.py` lays out the Blender file and exports Y-up, +Z-forward GLBs in metres. `build.mjs` compresses them with meshoptimizer and generates the owned file inventory in `files.json`.

### Frostspine wardens and Nobu

The [initial concept sheet](../../../docs/concepts/wardens.webp) established the two wardens’ faces and builds. Rowan, the 2.25 m chestnut archer, now wears a fitted teal tunic with a gold sash and carries a recurve bow with three fletched arrows in a leather quiver. The bow stays upright and faces local +Z even as she turns her shoulders. The string stays behind the grip and the arrow clears the offset riser. The sash ties follow the hips and the ponytail swings clear of the quiver. Alder, the 2.4 m dapple grey sentinel, wears silver plate, a heraldic cloak and leg guards. He lifts his planted spear, steps into the thrust and recovers. Both centaurs use the resident portrait layout with more restrained expressions. In `centaur.py`, each has four independently planted hooves with articulated knees and hocks, a moving upper body and tail, and a head pivot above the withers for the dialogue camera. The apron region of the atlas holds the dapples.

Find Rowan near X 118, Z 2066 and Alder near X 108, Z 2066 above West Ridge Shrine. They walk separate four-stop circuits through the grass. Rowan pauses eight seconds per stop and Alder eleven. Each remains within 3.2 metres of home. Choose the second reply at the greeting and close the lesson. The warden turns in profile, demonstrates once and resumes the route. The demonstrations have no hit detection or damage.

The walk covers 1.08 metres in 24 frames. Touchdowns on frames 0, 6, 12 and 18 alternate left hind, left fore, right hind and right fore. Each hoof stays planted for 14 frames. For turns, the feet counter-rotate through 0.81 radians per cycle. Playback follows interpolated travel and rotation. In game, `hoofContacts.ts` samples the slope below each raised hoof and holds the position and orientation fixed at touchdown. The knee or hock follows half the correction. The hooves return to idle in separate short steps. To check the sole vertices on both rigs, run `npm test -- tests/render/hoofContacts.test.ts`. Preview one of `walk`, `turnLeft` or `turnRight` at a time in the NLA editor, frames 0–23 at 24 fps.

The wardens’ 12-second idle loops alternate between resting on different legs and adjusting a forehoof or hind hoof. The timing differs for each warden. Two brief swishes travel from the tail base to the tip. Each ear pivots independently, with occasional paired flicks. In game, `wardenGaze.ts` layers a head turn over the idle as the player approaches within five metres. Tracking fades behind the shoulders and during attacks. The spear pivots on its butt and the bow stays upright. Preview the full loop on frames 0–287 at 24 fps.

Both models have a three-second `attack` clip authored by `warden_motion.py`. Rowan steps back with her right hind hoof, plants her left forehoof on frame 27 and draws the string 37 cm from rest. She releases on frame 43. The shaft is part of her skinned mesh. It follows the string and then travels on a ballistic arc before resetting inside the quiver. Alder sets his left hind hoof, pushes forward and plants his right forehoof at frame 28. His spear reaches full extension at frame 29. Keep the spear fixed relative to the left hand throughout the clip. Both wardens recover one hoof at a time. To preview either clip in Blender, mute the idle track and unmute attack in the NLA editor.

[Nobu](../../../docs/concepts/nobu.webp) is a white male Akita wearing a blue handkerchief. He stays within four metres of X 184, Z 368 or X 256, Z 488. The fur texture generator in `companions.mjs` samples the white coat in this painting. Update the flank and forehead sample positions if the composition changes. The hem and embroidered stitches use a separate part of the same atlas.

Nobu’s 12-second idle in `akita_motion.py` includes a listening tilt, ear movement, a soft smile and three unevenly spaced blinks. The upper and lower lids meet along a curved line, with more travel on the upper lid. The rig samples this clip at 24 fps so short blinks survive the dialogue portrait’s 12 Hz refresh. Preview frames 34, 69 and 146 for a quick blink, the tilt and the longer smiling blink.

Both routes in `src/content/npcs.ts` use a 0.72 m/s walk. The four-beat gait in `akita_walk.py` covers 0.55744 metres per cycle at game scale. The renderer sets the playback rate from actual movement.

At each arrival the simulation chooses an ordinary pause, a 2.75-second double sniff or a 3-second look around. An eleven-stop sequence shifts the gestures along both routes on successive laps. The bib has a separate joint so it can swing clear of the front legs. The renderer tilts the model to the terrain under the paws.

Nobu stops and turns to greet a player within 4.5 metres. The six-second `greet` loop includes a wag, an ear lift and a smiling blink. His dialogue portrait also uses `greet`. When the conversation ends and visitors move beyond 6 metres, he turns back and resumes his route. A greeting cancels a sniff or glance for that stop.

### Wildlife animation

The 25 habitat animals and the lost lamb each have a skin and two in-place loops. `fauna.py` assigns joint pivots and blends the vertices around bends. `animal_rig.py` builds the bone axes and converts local poses to Blender actions at 24 fps. `mammal_motion.py` solves foot placement and hop arcs. `wildlife_motion.py` handles bird steps, wing strokes, fish spines, frogs and snails.

| Second track | Animals |
| --- | --- |
| walk | Cow, deer, sheep, goat, lost lamb, cat, otter, hen, pigeon, duck, crow, gull, egret |
| hop | Rabbit, snow hare, squirrel, marmot, frog |
| swim | Koi, canal fish, jump fish, salmon |
| fly | Eagle, bat, bee |
| crawl | Glow snail |

Select the armature in Blender and enable one track at a time in the NLA Editor. The first track is `idle`. Locomotion stays in place so the world can steer each animal without accumulating root travel. The nine older bird and insect models keep their separate `Flutter` actions and wing pivots.

The exporter reduces a temporary mesh in the bind pose so the game skin never includes a baked idle pose. The original topology stays editable. `npm run check:assets` checks the game models for motion, normalized joint weights, the right animation names, and the existing mesh and texture limits.

## Game integration

- 18 resident models each carry an idle and a walk animation. Rowan and Alder have idle and attack clips. Nobu has idle, walk, greet, sniff and look clips. The Talking Mushrooms carry an idle. The game loads these from the model manifest. All 22 have one skin and one painted material per model.
- 25 wildlife species and 10 crowd types share the existing per-type instance batches. The first visible batch requests its GLB on the low-priority queue. The original primitive stays visible while loading or if the request fails. The batch keeps its transforms, visibility range and population limits. A textured batch owns one Lambert material and one map, released together on disposal. The shared fallback material stays available for other batches. The renderer blends the wildlife idle and locomotion clips by speed. Each visible slot has its own phase. The `animalRig` module loads on demand and writes joint matrices into a texture shared by the batch, including its shadow passes. Distant poses update at 24 Hz beyond 16 m and 12 Hz beyond 30 m.
- The four Willowrun Gather objects reuse the same small lamb via `prop_lost_lamb`. Each lamb plays its own idle until gathered. The expansion registry provides the fallback.
- The asset checks apply the triangle budgets from the [HD asset inventory](../../../docs/art/2026-12-08-pacha-hd-assets.csv). The cap is 6,000 triangles for each named NPC, 1,200 per crowd type, 800 for the quest lamb, 400 for the bat, bee and glow snail, and 650 for the other ambient animals. The 18 named villagers, both wardens, 10 crowd figures and 26 animals including the lamb each combine one 256 × 256 embedded WebP with painted vertex colours. Both animated companions use a 256 × 256 WebP colour map. The Talking Mushrooms also use a 128 × 128 PNG light mask. `companions.mjs` bakes both maps against the same UV layout in `wildlife.py`. The larger source paintings stay out of the game build.

Use `npm run test:world -- tests/world/ambientLife.test.ts` to check habitat changes and disposal. The standard tests cover content resolution, all 25 habitat models and all 10 crowd roles. The controller runs in `tests/e2e/life.mjs` and `tests/e2e/willowrun.mjs` exercise dialogue, patrols and gathering the lambs.
