# Sproutvale details

Six original static props with authored near and distant GLBs. All measurements are metres.
Source meshes are under `art/source/env/sproutvale-details/`; `lod1/` contains
the authored simplified meshes. The Blender recipes in this folder create both variants.

| Prop | Area | Near / distant triangles | Solid core |
| --- | --- | ---: | --- |
| Sproutvale Waystone | Sprout Hollow | 1048 / 256 | Stone plinth and post; arrow and leaf overhangs are decorative |
| Orchard Cider Press | Orchard Fields | 3600 / 892 | Rotated press body |
| Watchtower Supply Rack | Watchtower Hill | 3946 / 1830 | Rotated rack frame; the pennant is decorative |
| Quarry Ore Sorter | Old Quarry | 3722 / 2368 | Rotated frame and base; handle and small loose fragments are decorative |
| Thornwood Owl Marker | Three Thornwood trail edges | 2078 / 1016 | Plinth and trunk |
| Rootdeep Glowstone | Lantern Hall and Fungus Crossing | 1296 / 532 | Root-wrapped mineral bed; elevated crystal tips are decorative |

From the repository root (Blender 4.3 tested):

```sh
A="$PWD/art/tools/env/sproutvale-details"
blender -b -t 4 -P "$A/village.py" -- /tmp/sow-details-village
blender -b --factory-startup -P "$A/watchtower_quarry.py"
blender -b -t 6 -P "$A/thornwood_rootdeep.py" -- --no-render
```

The first command writes its output to the supplied directory; the other two write
to `models/` and `raw/` next to their scripts, respectively. To refresh the source kit,
copy plain `<prop>.glb` into the source-kit root and `<prop>-lod1.glb` into its
`lod1/` subfolder as `<prop>.glb`. Remove the extra Blender output folders afterward.

```sh
node tools/build-env-props.mjs sproutvale-details
npm run check:assets
npm run bake:world -- sproutvale --check
npm run bake:world -- rootdeep --check
```

The existing placements are unchanged. To update these placements, bake each edited region
to a temporary `--out` directory, then copy only the produced files over its public region
directory so the existing `map.webp` is retained. Run the production build, budgets and
world tests after updating the kit. These are scenery props, not quest interactables or
dynamic lights; the glowstones use emissive surfaces.

## Flora and regional dressing

The same kit has a second set of authored LOD pairs for Frostspine, Veilfalls,
Willowrun, Thornwood, Rootdeep, Bellmere and the Maple Terraces. The four Frostspine
models are a rime fir, bent spruce, snowberry and snowy scree. Snow dressing is
limited to the upper mountain terrain. Only the two tree trunk cores are solid.
Veilfalls/Willowrun get irises, buttercups, fiddleheads and mossy slate; Thornwood
gets copper ferns and blooming stumps; Rootdeep gets cobalt shelves and lantern
pods; Bellmere and Maple Terraces get planters, herb crates, leaves and pebbles.
All of those near-ground details are nonblocking. The placement records are
additive and do not replace original terrain or scenery. Rebuild affected regions
from their edited placement files when changing any placement.

Four Blender recipes in this folder build the variants:
`frostspine.py`, `wetlands.py`, `forest_floor.py` and `town_garden.py`.
Use their documented output directory or call in a separate authoring copy
to keep generated raw outputs outside the working copy. Compiled game assets
remain reproducible using the same `build-env-props.mjs` call above.
