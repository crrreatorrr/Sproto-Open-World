# Ambient insects

Run `python3 art/tools/ambient-life/build.py <output-directory>` to author
the four GLBs in that directory.
Copy the exports into `public/assets/models/life/`. Assets are rigid local
geometry with vertex palettes and a two-track `Flutter` clip, under 400
triangles each. The firefly has an emissive material, not a dynamic light.

`src/world/AmbientLife.ts` owns habitat anchors and render-side flight motion.
It asynchronously loads only habitat species near the player, only after
Play, in bounded instanced batches. Wildlife does not exist in the simulation,
cannot block movement or target spells and does not affect quest or save state.
See `tests/world/ambientLife.test.ts` and the model/budget checks.

Both generators use `flight.py` to sample the wing sweep, twist and lift over a
complete stroke. The bird tracks also include a delayed tail adjustment. A
glide in the game fades the stroke toward the spread-wing bind pose. The
pitch follows the slope of each climb and dive within the species' range.

## Birds

`python3 art/tools/ambient-life/build_birds.py <output-directory>` creates five
habitat birds. Their meshes are under 650 triangles, rigid Y-up/+Z-forward with
independent wing and tail tracks in the `Flutter` clip. Install under
`public/assets/models/life/` beside the insects. `src/world/BirdFlight.ts` sets
distinct motion for ptarmigan, kingfisher, heron, owl and swift. The population
cap is shared with insects, with priority for both at overlapping habitats.

## Matching ground speed to animation

The [resident tools](../residents/README.md) export the ground animals.
For a straight walk, set each stride in `src/world/animalRig.ts` so the foot
travels backwards at ground speed throughout stance. The deer advances 0.45
model lengths per cycle. Most animals are one unit long. The lost lamb exports
at 0.7 units long. Adjust runtime stride together with the foot targets.
The frog travels during the leap and holds position in the crouch. Bounding
mammals advance through push-off and touchdown. When an animal stops hopping,
it completes its last landing before blending back to idle.
