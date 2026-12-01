# Giant groves & habitat scenery

This kit adds four giant fungi (two Thornwood silhouettes, two Rootdeep silhouettes),
ice and maple foliage, riverbanks/set pieces, and small signs of life in the
outer orchard and Bellmere. All static meshes use authored near/far LODs.

| Area | Highlights |
| --- | --- |
| Thornwood, Beanstalk trail | Sunset parasols and split trumpet mushrooms |
| Rootdeep, Lantern Hall | Arched chandelier fungi and oversized turquoise bubble gills |
| Upper Frostspine | Hoarfrost roots and prism ice |
| Willowrun and Veilfalls | Alder arches with separately colliding stem flares, mist bromeliads, amber mineral fans |
| Bellmere, Maple Terraces, outer Orchard | Laundry, bird feeders, curled seedpods, maple thicket, bamboo leaf clusters, honey logs |

The giant fungi have narrow trunk collision. Caps stay off designated path
clearance and are not represented by invisible walls. Alder root arches use two
visible companion feet as blockers rather than a solid collider across the opening.
For comparison renders and concept art, use the art review included with the playtest.

Blender authoring scripts in this folder produce raw `<prop>.glb`
and `<prop>-lod1.glb` files. Keep raw near files at the kit root
and the far GLBs in its `lod1/` subfolder without the suffix. Check each
script's output location or arguments at the top; run in an authoring
copy or supply an explicit output directory when supported.

Recompile the shared kit with `node tools/build-env-props.mjs giant-groves`, then
run the world bakers for any of the seven affected regions. Use a scratch
`--out` to retain independently built `map.webp` files. See
`src/world/GroveAtmosphere.ts`: streamed prop tuples drive pooled, render-only
drifting spores. One soft, non-shadowing light is reused near the Rootdeep
fungi. It does not change the player torch, terrain or scene collision.
