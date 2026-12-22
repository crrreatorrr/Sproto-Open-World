# Natural props

Run `npm run build:nature` from the repository root with the project dependencies installed and Blender 5.2 available. On macOS the tool looks for Blender in Applications. On other platforms it uses `blender` on PATH. Set `BLENDER` to override the executable.

Run this pass last after reimporting assets or rebuilding the environment or greybox kits. Those pipelines also produce some of the same filenames. The shipped game uses the committed GLBs directly. No Blender installation is needed for normal game builds.

## Editing the kit

- `bounds.json` is the allowlist and target placement envelope of each model, in glTF metres, ordered min X, Y, Z then max X, Y, Z. Existing placements, collision shapes, instance IDs and the distance switching logic stay in the game.
- `sculpt.py` builds one procedural design for each prop and a simplified distance mesh. Change the recipes here for reproducible edits. Positions are authored in Blender axes, then fitted to each placement envelope and exported Y-up. The Pigment layer holds colour and short-range ambient occlusion.
- The glowing mushrooms are 1.342 m tall at unit scale. With the median Pacha placement scale of 1.342 the tallest cap reaches the player’s 1.8 m height. Run `npm run bake:world -- pacha` after changing the model dimensions to refresh draw-distance metadata.
- `botany.png`, `terrain.png` and `minerals.png` are original painted material sheets generated with OpenAI image generation from the prop concept. Each has four square surface swatches. UVs are assigned in Blender. The Node packer crops and compresses the sampled region of each sheet for the near mesh. Far meshes use vertex colour only.
- To inspect all objects in Blender, run `npm run build:nature -- ../Natural-Props.blend`. The optional gallery file packs the texture sheets, shows the full-detail collection, and hides the distance collection. Gallery objects are scaled individually for inspection after export. The file is a generated snapshot and will be replaced on the next run with the same path.

The build round-trips the compressed models and checks their bounds within 5 mm, pigment, texture count, a maximum of 4,000 triangles per near mesh and a lower count for each distance mesh. A failed check stops the build before publication. Run `npm run build && npm run budgets && npm run check:assets` after changing the kit. The Grove models are part of the critical transfer to playable.
