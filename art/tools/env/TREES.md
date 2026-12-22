# Sproutvale trees

The Blender kit supplies one design for each existing tree prop. Each GLB contains a single mesh with one double-sided, alpha-tested material. Vertex colours control the palette and shading. The embedded atlas holds a leafy shoot on the left and bark on the right. Both tiers use the same trunk anchors and main branch paths. The distance tier omits fine forks, folds and fruit.

## Rebuild

Run from the repository root after `npm ci`. Tested with Blender 5.2.3. Set `BLENDER` to the executable if necessary.

```sh
node tools/build-trees.mjs ../Sproutvale.blend
```

The optional argument saves a packed, editable scene with a lineup camera. Pan right for the other species. Toggle the Close and Distance collections to compare tiers. The game reads the compressed models from `public/assets/models/props`. To repack only the source GLBs in `art/source/env/trees`, run `node tools/build-env-props.mjs trees`. The tree kit takes precedence over older regional sources and sibling imports.

Edit the leader and branch control points in `trees.py` and the texture patterns in `tree_atlas.mjs`. Keep the four pine cluster bases aligned with the posts in `src/content/world/propSolids.ts`. The Heartwood exterior follows the existing solid collider.

## Placement

The world bake checks canopy spacing after the original scatter pass. A hand-placed tree or row is always kept. A seeded tree is dropped only when a previously kept tree of that type is closer than the sum of their scaled spacing radii. This preserves the original scatter seeds, the other props and the coordinates of every surviving tree.

After changing dimensions or spacing, rebuild each affected region and its map.

```sh
for region in sproutvale mountains river town waterfalls zen pacha; do
  npm run bake:world -- "$region" && npm run bake:map -- "$region" || exit 1
done
npm run check:assets
npm run build && npm run budgets
npm run test:world
```
