# Regional architecture

These Blender scripts make 99 models. The world manifests place 98. The quest and portal views draw Rootdeep’s Dreamgate when its layer or unlock state calls for it.

| Script | Regions | Models | Design details |
| --- | --- | ---: | --- |
| bellmere.py | Bellmere | 15 | Star windows, brass trim, peaked roofs and timber frames |
| highlands.py | Maple Terraces, Frostspine | 10 | Crescent finials and lanterns in the terraces, snowy eaves and carved beams in the mountains |
| waterways.py | Willowrun, Veilfalls | 14 | Mill wheels and waterside cottages, raised lookouts and rope spans |
| pacha.py | Pacha, Rootdeep | 19 | Twisting spires, bookshops, moon lamps, an inlaid fountain court, mushroom roofs and a root arch with luminous crystals |
| palace.py | Sproutvale | 1 | Bell cupola, twin turrets, sprout crest and glazed gallery |
| orchard.py | Sproutvale | 2 | Leaf-roofed cottage and timber harvest barn |
| harvest.py | Sproutvale | 2 | Grain silo and raised water tower |
| village.py | Sproutvale | 1 | Striped produce stall |
| blossom.py | Sproutvale | 7 | Inlaid plaza, walk, pennant lamp, curved flower bed, two orchard trees and a vegetable plot |
| springs.py | Sproutvale, Bellmere, Willowrun | 5 | Glass Orchard, Pearl Tide and roofed wells |
| folios.py | Pacha | 1 | Folded Pages with a gilded star and parchment spillways |
| suspended_rain.py | Maple Terraces | 1 | Suspended Rain with a bronze cube above a square pool |
| spores.py | Rootdeep | 1 | Drifting Spores with an opal canopy and spiral cascades |
| aurora_lens.py | Frostspine | 1 | Aurora Lens with running water and moving light under glass |
| oculus.py | Veilfalls | 1 | Mistwatch’s circular fountain with six spillways and a central jet |
| pearl_market.py | Bellmere | 3 | Blue compass mosaic, double pearl pennants and a glazed flower urn |
| willowrun.py | Willowrun | 3 | Wheat medallion bakery, market cart and planted rail |
| maple.py | Maple Terraces | 3 | Tea house, bronze bell pavilion and lantern screen |
| tarnhollow.py | Frostspine | 3 | Snow-capped bell gate, blue beacon and alpine star rail |
| mistwatch.py | Veilfalls | 3 | Brass telescope, crescent rug and a cluster of crystal lanterns |
| rootdeep.py | Rootdeep | 3 | Mushroom shop, living arch and glowing honeybells |

## Rebuild

Run from the repository root with dependencies installed. Set BLENDER to the Blender executable if it is outside your PATH. The scripts clear their temporary scenes, so run them in background processes.

```sh
export BLENDER="${BLENDER:-blender}"
for kit in bellmere highlands waterways pacha orchard harvest palace village springs blossom folios suspended_rain aurora_lens spores oculus pearl_market willowrun maple tarnhollow mistwatch rootdeep; do
  "$BLENDER" --background --factory-startup --python-exit-code 1 --python "art/tools/env/enchanted/$kit.py" || exit 1
done
node tools/build-greybox-props.mjs --list-only
node tools/build-env-props.mjs enchanted
for region in town mountains river waterfalls zen pacha sproutvale rootdeep; do
  npm run bake:world -- "$region" && node tools/bake-map.mjs "$region" || exit 1
done
npm run bake:districts
npm run assets:placeholders
npm run check:assets
npm test -- tests/render/enchanted-buildings.test.ts tests/render/portalShown.test.ts
```

Keep the model names and landmark flags in `art/source/env/enchanted/props.json` aligned with the generators. The building field associates a model with a placeholder catalogue entry. Full models have a 4,000 triangle cap, or 10,000 for landmarks. The build uses authored distant meshes from `lod1/` when available, simplifies the others and bakes contact shadows into both versions.

Sproutvale retains the placement keys for the six existing village props and uses dedicated sprout_ model paths. The palace has its own placement on the south side of the green. Check the map icons, sound emitters and colliders when adding a new key.

## Painted surfaces

Outside Sproutvale, the near meshes share a 512 × 512 greyscale texture, `gouache.jpg`, generated with OpenAI image generation and compressed for the game. Its four quadrants in reading order are wood, plaster, slate and fieldstone. Keep each swatch at the same average brightness if you replace it. The `regional_gouache` material identifies this exact atlas to the instancer. It uploads one copy per world session and allows opaque meshes with the same vertex layout to share a draw.

Sproutvale uses a 1024 × 1024 atlas named `orchard.jpg` with painted wood grain, limewash, leaf shingles and cut stone. It uses the same generation method and a separate `sprout_gouache` material so both atlases can coexist. Each of the fifteen models has a hand-built distant version. The `detailAfterPlay` flag keeps only that version in the title scene. After Play, normal distance rules apply.

The regional scripts paint gradients in the Col layer. Before export, `gouache.py` orients UVs along beams and roof courses, selects the swatch by palette, slope and extent, and compensates for the mid-tone of the paper. Window and crystal glows use their own vertex pigments. Distant meshes carry colour alone. Hand-built distant meshes skip the UV pass, and the automatic simplifier removes the image and its brightness compensation before welding.

Run `npm test -- tests/render/enchanted-buildings.test.ts tests/render/worldBatches.test.ts` to check the embedded map, distant files, shared upload and disposal.

## Fountain and well water

The near meshes use one extra material called `fx_water_spring`. Keep its UVs during compression. The U coordinate selects the effect. Ordinary pools use 0.01–0.23, jets 0.29–0.46, splash discs 0.53–0.73 and spray 0.81–0.99. Palace Green uses the remaining gaps. Its sunlit pools use 0.239–0.247, broad spillways 0.255–0.279, frosted glass 0.755, lamp light 0.764, cut gems 0.772 and polished gold 0.791. Keep all ornaments stationary in the vertex shader. Jet V is the elapsed fraction of a parabolic flight. Droplets share one UV across every vertex of a drop so the shader moves them together. The vertex and fragment patches in `src/world/Water.ts` run on the shared water clock. Distant meshes use painted water without the shader.

Keep the glass (0.755), star (0.758) and lamp (0.764) UV values distinct when adjusting the shared shader. The instancer selects `rainWater.ts` for `zen_fountain` and `auroraWater.ts` for `mountains_fountain`. Both use the world water clock.

Drifting Spores uses the Rootdeep variant of `patchSpringWater`. Its spiral streams occupy 0.47–0.494. Its lip, gills and floating caps reuse part of the glass and lamp range, so keep the two shader cache keys distinct.

### Pearl Tide in Bellmere

Run Blender in background mode with `-P art/tools/env/enchanted/springs.py -- bellmere_fountain` to generate both levels from `pearl.py`. Follow with `node tools/build-env-props.mjs enchanted` and `npm run bake:districts` to update the compressed meshes and market lighting. Use `bellmere_fountain` at the existing market location, facing +Z at scale 1.25.

The asymmetric porcelain scroll supports two offset shell basins. Each dolphin feeds a different level. The upper spill turns on a porcelain shelf before entering the lower shell. The two spills below it fall into the main pool. Gilt and pearl use the existing gold and crystal UV ranges. The high-resolution sculpt uses the same profiles at increased sampling density and is excluded from the runtime assets.

### Folded Pages

Run `blender -b --factory-startup --python-exit-code 1 -P art/tools/env/enchanted/folios.py` from the repository root to rebuild both Pacha fountain meshes. Each spread in `BOOKS` uses points on the 1672 × 941 reference and authored depths in metres. The outer edges anchor the gilded cover panels. The gutter and head control the page slope and the spillway landings. When moving a book, check the overlap with the next volume and the water path in `Folios.fountain`. The gold spiral uses U = 0.512 and the luminous eight-point star uses U = 0.758.

After rebuilding, run `node tools/build-env-props.mjs enchanted`, `npm run bake:world -- pacha`, `node tools/bake-map.mjs pacha` and `npm run bake:districts` in order.

### The Oculus in Veilfalls

Run `blender -b --factory-startup --python-exit-code 1 -P art/tools/env/enchanted/oculus.py` to rebuild the near and distant meshes, then `node tools/build-env-props.mjs enchanted`. The three concrete forks carry a circular header. Six openings face out at 60° intervals. The near mesh shares the regional atlas and the spring shader. The amber joints use U = 0.765.

Mistwatch’s fountain uses the key `wf_oculus_fountain` at (1360, 1591) with an apron radius of 4.28 m. Move the `mistwatch_spring` terrain circle with it if the location changes. Rebuild the region with `npm run bake:world -- waterfalls`, `node tools/bake-map.mjs waterfalls` and `npm run bake:districts`.
