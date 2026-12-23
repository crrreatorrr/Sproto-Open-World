# Regional architecture

These Blender scripts make 58 models. The world manifests place 57. The quest and portal views draw Rootdeep’s Dreamgate when its layer or unlock state calls for it.

| Script | Regions | Models | Design details |
| --- | --- | ---: | --- |
| bellmere.py | Bellmere | 17 | Star windows, brass trim, peaked roofs and timber frames |
| highlands.py | Maple Terraces, Frostspine | 10 | Crescent finials and lanterns in the terraces, snowy eaves and carved beams in the mountains |
| waterways.py | Willowrun, Veilfalls | 15 | Mill wheels and waterside cottages, raised lookouts and rope spans |
| pacha.py | Pacha, Rootdeep | 16 | Twisting spires, mushroom roofs and a root arch with luminous crystals |

## Rebuild

Run from the repository root with dependencies installed. Set BLENDER to the Blender executable if it is outside your PATH. The scripts clear their temporary scenes, so run them in background processes.

```sh
export BLENDER="${BLENDER:-blender}"
for kit in bellmere highlands waterways pacha; do
  "$BLENDER" --background --factory-startup --python-exit-code 1 --python "art/tools/env/enchanted/$kit.py" || exit 1
done
node tools/build-greybox-props.mjs --list-only
node tools/build-env-props.mjs enchanted
for region in town mountains river waterfalls zen pacha; do
  npm run bake:world -- "$region" && node tools/bake-map.mjs "$region" || exit 1
done
npm run assets:placeholders
npm run check:assets
npm test -- tests/render/enchanted-buildings.test.ts tests/render/portalShown.test.ts
```

Keep the model names and landmark flags in `art/source/env/enchanted/props.json` aligned with the generators. The building field associates a model with a placeholder catalogue entry. Full models have a 4,000 triangle cap, or 10,000 for landmarks. The build uses authored distant meshes from `lod1/` when available, simplifies the others and bakes contact shadows into both versions.

Sproutvale keeps its original shared files. Give a regional replacement its own key and path if an existing prop is also used in Sproutvale. Check the map icons, sound emitters and colliders when adding a new key.
