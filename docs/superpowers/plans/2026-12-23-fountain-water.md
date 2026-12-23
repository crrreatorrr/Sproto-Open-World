# Fountain water: how to add one, and what was built

**Goal:** any fountain model added to the game gets moving water from the water engine, with no code
written for that model.

**Spec:** `docs/superpowers/specs/2026-12-23-water-physics-design.md`

**Status:** built on `claude/water-physics`. It drives all 7 fountains (Sproutvale, Bellmere, Pacha, zen,
mountains, the Oculus at Mistwatch and the Rootdeep mushroom) and all 8 wells.

## Adding a fountain model

1. Give the water its own material, with a name that starts with `fx_water`. The painted fountains use
   `fx_water_spring`, which also gives them the painted light in the pool.
2. Model each pool as one flat disc (any outline), and each stream as one strip or tube from where it
   leaves to where it lands. A jet is a stream that goes up first. End each stream at the water, or up to
   40 cm above or below it, or it will not ripple the pool.
3. Keep all the water in one mesh, so the engine can tell which stream lands in which pool.
4. Label the parts with their U. Without labels the engine goes by shape: flat is a pool, steep is a stream.
5. Name the file `<something>_fountain.glb`, `_well.glb` or `_spring.glb` and run `npx vitest run tests/water`.
   It reads the new model by itself and says what it could not make sense of.

| Part | U | V | What the engine does |
|---|---|---|---|
| Pool | 0 to 0.25 | any | Ripples, foam and glints. The widest pool reacts to the player |
| Stream or jet | 0.25 to 0.5 | 0 where it leaves, 1 where it lands | Moves it by gravity, with drops coming off it |
| Glowing ink | 0.5 to 0.525 | any | Leaves it alone |
| Splash ring | 0.525 to 0.75 | any | Turns it into froth that breaks into rings |
| Glass, lamps, gold | 0.75 to 0.8 | any | Leaves it alone |
| Droplet | 0.8 to 1 | any | Hides it and throws its own drops |

Good to know:

- A part has one label. Two parts with different labels may touch, like a bowl and the water that leaves its rim.
- A piece of a stream smaller than 40 cm is taken for a frozen drop: the engine hides it and throws moving ones.
- A "pool" more than 30 cm tall is not water to the engine, and is left alone (the glass of the mountains fountain).
- A stream that winds (V along it, and 1.5 m or more further than straight as seen from above) slides down its own
  path, at a speed that follows the slope. The Rootdeep mushroom has two.
- One that neither winds nor fits a throw is left to the model's own shader.
- A crystal under 0.2 m, hanging within 0.4 m below such a stream and over a pool, becomes a drip: it swells, lets go
  and lands, again and again.
- Water painted to glow (`patchSpringWater(m, true)`, for dark places) stays lit: streams, splashes and flying drops
  shine, and each landing sends its own rings of light across the pool.
- No animation clips and no droplets are needed.
- Any number of streams works. The spray draws drops for the nearest 96.
- Turn and scale are free: the flight is worked out again at the size the fountain has in the world.
- Things thrown at a fountain meet the shapes the sim already has for it. A cylinder or box that stands under the
  pool and reaches its water becomes a rim to land on, with the water open inside it. Other shapes stay solid.
- A shape that reaches more than 1 m over the water counts as a whole well: a stone rim, an open middle and a gable
  roof, in the proportions of the wells the game has. If the roof is a cone, as in Bellmere, add the model's name to
  `ROUND_ROOFS` in `features.ts`. For a well of another shape, change `WELL` or `ROUND` in `solids.ts`.
- A far model (`-lod1`) needs no water material. If it has one, it moves the same way.
- A new painted shader works if it goes on before `takeOverWater` in `PropInstancer.ts`. If it moves its own
  ripples, add the line to `HANDOVER` in `modelShader.ts` and a case to `tests/water/modelShader.test.ts`.

## Rules it was built to

- The engine replaces a model's own water animation. The two never run together.
- Semi-realistic: lively and good-looking comes before exact.
- `src/sim`, `src/content`, `public/world` and the models do not change.
- At most 2 extra draw calls for the whole engine, and as little garbage per frame as possible (the design note has
  what was measured).
- No shader compiles inside a draw.

## What was built

- [x] **Read the water out of a model** (`modelWater.ts`, `tests/water/modelWater.test.ts`): welds the mesh,
  splits it into parts, sorts them by label or shape, and fits a throw to each stream from its start,
  highest point and end.
- [x] **Replace the model's animation** (`modelShader.ts`, `tests/water/modelShader.test.ts`): called from
  `PropInstancer` for every mesh, after the painted shaders, and built on top of what they paint.
- [x] **Basins that ripple, jets that splash** (`WaterMap.ts`, `Spray.ts`): the streams of a turned and scaled
  fountain land where its model says.
- [x] **Connect it to the world** (`WaterEngine.ts`, `tests/water/engine.test.ts`): fountains come and go with
  their cells, and a paused game adds no waves.
- [x] **Check the shipped models** (`tests/water/fountains.test.ts`): every fountain and well, now and later.
- [x] **See it in the game**: before and after, as stills and motion strips, at low, medium and high quality.

Two things from the first plan changed on the way. The hand-made jets for the old `fountain.glb` are gone, because
no region uses that model any more. Splash rings are no longer hidden: the engine moves them.
