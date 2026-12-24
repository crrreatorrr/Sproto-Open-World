# Water physics engine: design

Status: built on `claude/water-physics`, and given a livelier look on `claude/water-alive` (2026-12-24). The owner asked for a water physics engine for the open world,
realistic for waterfalls, rivers and fountains, at a low resource cost.

The owner's later directions, which win over anything below:

- Semi-realistic is enough. Water should look cool and full of life before it is exact.
- The engine replaces the water animation that models bring with them.
- New fountain models keep coming: `docs/superpowers/plans/2026-12-23-fountain-water.md` says how to add one.

## What it replaces

`src/world/Water.ts` draws the rivers and pools as ribbons and discs, moved by two sine waves. Each river
had one fixed speed, waterfall streaks scrolled at a constant speed, each fountain model animated itself,
and nothing reacted to the player. That file still draws the water behind the title and until the engine
has loaded, and its painted fountain shaders still give each fountain its colours and light.

## Goals

1. Rivers whose speed, depth and white water follow from the slope of the water surface.
2. Waterfalls that accelerate under gravity, break into spray and disturb the pool they land in.
3. Fountains whose jets follow real trajectories and ripple their basin.
4. Ripples, wakes and splashes from the player, mounts and enemies.
5. Every model's water moves by the engine, including fountains added later.
6. Low cost: see Budgets.

## Not in scope

- No change to `src/sim`, saves or balance. Water does not push, slow or drown anyone.
- No rebake of `public/world`, and no change to any model.

## Approaches

| | What | For | Against |
|---|---|---|---|
| A | Full fluid simulation (SPH/FLIP, or shallow water over the whole world) | Emergent behaviour | Tens of milliseconds a frame, or huge textures. Fails "low resource" |
| B | Better scrolling shaders only | Cheapest | Nothing reacts, and the motion is still invented |
| **C** | **Solve the steady flow once at load, simulate only what is close and disturbed, and compute airborne water in closed form on the GPU** | Real equations, near-zero idle cost, testable | Far water does not react (it is in fog, or too small to see) |

C is what was built. Each kind of water uses the equation that governs it.

## The engine

    src/world/water/
      hydraulics.ts    pure: open-channel flow, free fall with drag, jets
      rivers.ts        pure: lays out the 9 rivers and 12 pools of the baked world, and where they join
      RippleField.ts   pure: waves and foam on a grid that follows the player
      WaterMap.ts      pure: which water is at (x, z): depth, surface height, current
      features.ts      pure data: river depths, which the baked world does not hold
      modelWater.ts    pure: finds the pools and streams in a model's water mesh
      look.ts          what every water material shares: colours, grain, ripples, waves, the sky it mirrors
      kitWater.ts      pure: smooth sheets, puffs of mist and rings of foam in the place of the kits' own
      modelShader.ts   takes over every `fx_water*` material, and draws the pools and winding threads
      airShader.ts     draws what falls through the air, and the foam where it lands
      waveMap.ts       a small tile of waves and cells, made at the start, that all of it reads
      WaterSurface.ts  the rivers and pools, in one draw
      Spray.ts         every airborne drop and puff of mist, in one instanced draw
      WaterEngine.ts   owns the above; WorldSession calls it once a frame

"Pure" means no `three`, DOM, clock or `Math.random`, so it is unit-tested in Node. `WaterEngine` and what
only it uses load after Play. `modelShader.ts`, `airShader.ts`, `modelWater.ts`, `kitWater.ts`, `waveMap.ts`
and `look.ts` load with the first models.

### Rivers: steady open-channel flow, solved once at load

The bake gives the height of the free surface along each river, so the steady Saint-Venant momentum
equation gives the speed directly:

    v dv/ds = g S - g n^2 v^2 / h^(4/3),    h = q / v

`S` is the surface slope, `q` the discharge per metre of width (constant along the river) and `n`
Manning's roughness. `q = flow * depth`, and `n` is found by bisection so the river's average speed is
its authored `flow`. Water then runs fast and thin down a steep reach and slow and deep on the flat: the
Willowrun goes from 0.9 to 3.1 m/s.

- Across the channel the speed follows the carved bed, fastest where it is deepest.
- The Froude number `Fr = v / sqrt(g h)` decides the white water. The scale is eased for looks: foam starts
  at 0.52 and is full at 1.02, where a real river would need about 0.7 and 1.5.
- Near `Fr = 1`, standing waves of wavelength `2 pi v^2 / g` hold still while the water runs through them.
- The surface detail is carried by the local velocity in two sets that take turns, so it never shears apart.
- Small waves ride the current the same way, over a slower bed that the wind pushes. Their slopes decide where the
  water mirrors the sky and where the banks. The sky is made from the fog's colour, so it follows the storm, the dream
  and the caves by itself. On a shallow bed the waves gather the light into a moving web (not on low quality).
- The shore is where the ground really rises out of the water. The flow goes by the shape the bed was cut to, but once a
  cell's ground has loaded, the depth over it is measured and the surface drawn by that. The depth runs straight from
  corner to corner and the ground does not, so a dry corner gets what brings the shore to where the ground meets the
  water. What was cut dry stays dry, and where the ground drops away under a brink the water ends where it was cut to,
  so none hangs in the air. One line of foam stays at the edge and others lap in, as wide along a steep bank as on a beach.
- The nearest eight rocks and falls (`uStirs`) stir the surface: a rock has a collar of foam and two lines that trail
  off downstream, as strong as the current there, and a fall sends rings outward from its foot.
- Where a river meets a pool, one fades into the other, and the pool's rim is cut away where the ground
  drops below it.

### Near water: waves in a moving window

A grid of 0.25 m cells follows the player. Each cell holds the height `eta` and the potential `phi`, whose
slope is the water's velocity. A step has two halves, each on finished numbers:

    1. the river's current U carries eta, phi and the foam
    2. phi <- phi - g eta dt,    eta <- eta - div(H grad phi) dt

Doing both in one sum was tried first: they feed each other, and a splash in a 3 m/s river grew without
end. Rings drift downstream, a body standing in a current leaves a wake, banks reflect and the rim of the
window absorbs. `H` is the depth that gives the right speed to waves of the size a body makes,
`H = tanh(k0 h) / k0`: plain `h` would run short ripples about three times too fast.

The height that counts is the water's surface over the player, not the ground under them: the bed of the
Veilfalls pool is 3.5 m down.

It runs 60 steps a second, two a frame at most. With no water in the window, or no motion left, it does
nothing at all. Bodies disturb the water only when the simulation has ticked, so a paused game adds no waves.

### Waterfalls: free fall with drag

The sheet's pattern is drawn against the time since the water left the edge, not against distance, so it
speeds up and stretches as it falls. Each kit model has its own reading: the cascade is five short drops, not
one long one. At the foot, the engine churns the pool and throws drops and slow puffs of mist.

The kits draw a fall as stacks of flat strips, and mist as heaps of faceted balls. Moving, those look like bricks and
rocks. So `kitWater.ts` reads where the model's sheet hangs and lays a smooth one there, a little clear of the rock, with
a thin veil before it. In the place of each ball of mist it puts a soft puff that faces the camera, swells, rises
and fades. The files are not changed. Water of a shape it does not know keeps its own mesh, and falls from its highest point.

### Fountains

`modelWater.ts` sorts the parts of a model's water mesh and fits a throw to each stream. The streams
and their splashes become a part of their own, which is see-through (one more draw call for a fountain). To
make up for that, no water in a model casts a shadow any more: light goes through it, and a pool's fell in its own basin. On the
graphics card, `airShader.ts` draws each stream against its flight time: clear in the middle, bright at its rims, swaying
and tearing into beads as it drops.

A painted fountain has its own shader (`patchSpringWater`, `patchAuroraWater`, `patchRainWater`), which
also paints its glass, lamps, gold, ink, aurora and reflections. The engine runs after it and builds on
it: the paint stays, except the lines that moved the water and, in the spring fountains, the sparkle and the light on the
floor, which the mirrored sky and the wave map replace (`HANDOVER` in `modelShader.ts`).
`tests/water/modelShader.test.ts` fails if one of those lines changes and no longer matches.

A stream that winds, such as the threads round the Rootdeep mushroom, is not thrown but runs down its own
path: falling speeds it up and rubbing slows it, so its speed follows the slope. Drops let go along it and
dimple the pool where they land. A stream that neither winds nor fits a throw keeps the motion and glow its
own shader gives it.

The widest pool of a fountain is part of the ripple grid, to its corners if it is square. A basin with
streams all round its middle also gets rings that run outward together, a bowl has the rings of its own
stream, and a well has a slow drip. When its bucket goes in, the well splashes and rings by the same clock that
moves the bucket. Water that glows by itself (the Rootdeep mushroom) keeps its glow in every drop knocked out of it.

### Spray: closed-form trajectories

Each drop's position is a formula of time (a throw with linear drag), evaluated in the vertex shader. The
CPU writes a drop once, when it comes into range, and never touches it again. A source's drops follow from
where it stands, so they stay on course when something else nearby loads. Cells load far more often than
fountains do, so the engine works out what is near only when that has really changed.

### Things to throw, and walking in water

Asked for on 2026-12-23: items to throw that ripple and affect all types of water, and walking in water too.
Only for show, like the rest: the sim never hears of them, so saves, damage and quests are the same with
or without them, and walking through water is as fast as before.

**The items** (`throwables.ts`, six, no limit on how many you throw, at most 12 out at once): a Skipping
Stone, a Rubber Duck, a Beach Ball, a Big Rock, a Paper Boat and a Splash Bomb. Hold 6 (D-pad Left) to aim,
longer for further, and let go to throw; 7 (RB while D-pad Left is held) picks the next. That press of RB
does nothing else until it is let go. The camera steps to the side while aiming, and the throw is turned to
land on the middle of the screen. If someone has bound D-pad Left to a gun action, that action keeps it, and
items are thrown from the keyboard only. By touch, Throw and Next are under More wherever there is water: hold
Throw to aim, drag that thumb to turn, and lift it to throw. With two guns in hand neither button is there,
because the guns' own fill the arc.

**How they move** (`thrown.ts`, pure, 120 steps a second): a ball of its own density. Buoyancy by the share of
it under the surface, drag against the current, a push down the slope of every wave. So a duck rides ripples
and drifts downstream with no rule that says so. A flat stone hitting at a low angle skips, and pays for it in
speed: seven or eight hops and about 45 m at full strength.

They bounce off the shapes the sim stands on (`solids.ts`), tilted steps and bridges too, and off a steep bank.
What is wedged between a cliff and a bank, and gets nowhere for a second, counts as lying still.
Three kinds of shape are wrong for water and are replaced: a fountain's solid drum (here a rim to land on and a
post), the cliff boxes that reach over the last metres of a river, and boxes that hardly reach its surface. The
wells are one cylinder up to the roof in the sim: here they are a stone rim that also holds things in, a gable roof
(in Bellmere a cone), and water 2.5 m deep. A river stops short of the edge
it falls over, so its current is carried on to that edge (`Throwing.brink`), and light things are washed off
the steps of a cascade and away from its foot. `shipped.test.ts` floats ducks, boats and balls down every river
that ends in a fall, and compares the shapes with the sim's own.

**What the water does back**, one row per kind of water:

| Water | A thing in it | Someone walking in it |
|---|---|---|
| River, pool, spring | crater, crown of drops, the jet as the crater closes, rings, a wake; carried by the current | a bow wave and a wake by speed and depth, splashing steps, drips on the way out |
| Waterfall | bursts in, is driven down and under, comes up and is washed out; the sheet has a hole that runs down and closes | the sheet opens round them and splashes off their head |
| Fountain basin | the same as a pool, held in by the rim and the post in the middle | the same: they are drawn standing in it to their shins |
| Fountain jet | pushed by the momentum of the water that meets it: a ball rides up, a rock does not; the jet parts | the jet breaks on them and splashes back |

Throws land further off than the ripple grid reaches (12 m from the player on high quality, 8 m on low), so a
second one, 16 m a side with the same cells (`FarRipples.ts`), wakes where one lands and sleeps when it is calm. It stays with whatever
splashed last; other things far off drift without rings until they splash.

A skipping stone splashes more than so small a stone would, or its hops could not be seen from where it was thrown.

Low waves are shaded more strongly than their height would give, or a wader's wake of 1 to 2 cm would not show.

The place of a waterfall's sheet is measured from its model at nine heights (`leanOf` in `sheet.ts`), not
worked out: the kits' sheets lean back towards the rock, which no falling curve would do. Thrown things are carried
by that sheet. The gap that a body makes opens in the water that is drawn, a little in front of it (`drawn`).

The sim's fountains are solid right across, 3 to 18 cm over their water, so a player in one stood on the
surface. The sim keeps that; the player, and the bull under them, are only drawn lower (`WaterMap.sink`), and
come up out of the water towards the rim and in a jump.

In a pool more than 1.5 m deep, a low camera goes under. The surface is then drawn from below as well (the same
draw), lit by the haze above it (`Renderer.haze`), and the fog turns to deep water (`Renderer.dive`). It goes by the pool, not by the depth
right under the camera, so the view changes only at the surface. In the rivers and the shallow pools the camera only
skims the surface, and the view stays clear.

On foot, the rocks at the base of the big falls stop the player two or three metres in front of the sheet.
Things thrown reach it; a player does with a jetpack.

## Budgets

Measured in the running game with all of it together (rivers, falls, fountains, wading and throwing), on an M5 Pro
that was busy with other work, so these are on the high side.

| | Budget | Measured |
|---|---|---|
| Processor, per frame, high quality | 0.5 ms | 0.44 ms running in a river, 0.12 ms in a pond, 0.19 ms in the Sproutvale fountain, 0.14 ms in the mushroom's; standing, 0.5 ms by the Lowveil falls, 0.44 ms by the cascade, 0.08 ms on dry land |
| The same, low quality | 0.5 ms | 0.26 ms, 0.17 ms, 0.16 ms, 0.12 ms; 0.25 ms, 0.23 ms, 0.07 ms |
| Added by twelve things out at once, the most there can be | none set | 0.1 to 0.5 ms, so 0.74 ms in all by the Lowveil falls: over the 0.5 ms above, for as long as they are out |
| Garbage, per frame | none set | 3 to 6 KiB wading, 35 to 70 KiB with twelve things out |
| Extra draw calls | 2 | 2 by the Sproutvale fountain, 1 elsewhere; 1 to 3 more with twelve things out. The see-through part of a fountain is one more, and its water's shadow one less. By the falls and rivers there are 2 to 5 fewer than before 2026-12-24, as a see-through sheet is drawn once and not twice |
| Graphics card, per frame, against the water before 2026-12-24 | none set | at seven places, 0.4 ms less to 0.5 ms more on high quality (the most at the foot of a big fall) and 0.2 ms less to 0.1 ms more on low. The same place varies by some 0.4 ms from run to run, and once by 1 ms |
| Frame time at 1280 x 720, high quality | 16.7 ms | 16.7 ms at every place looked at |
| Deferred code (gzip), one download with the things to throw | 30 KiB (27 until 2026-12-24) | 29 KiB |
| Starting up, once, after Play | no long freeze | about 7 ms for the flow and 15 ms for the mesh, in separate frames |
| Making the tile of waves, once, with the first model that has water | no long freeze | about 12 ms |
| Reading a fountain's water, the first time it loads | no long freeze | 1 to 6 ms, up to 15 ms for the first one of all |

Quality sets the window (low 64 x 64, medium 80 x 80, high 96 x 96 cells) and the drops drawn (the
game's own particle scale: low 0.45, medium 0.75, high 1).

## Tests

`tests/water/` runs in `npm test`. Each law is checked against its closed-form answer: discharge is constant
along a river, a ring travels at the predicted speed, volume is conserved, energy never grows, a fall takes
the time gravity says, a jet reaches `v^2 / 2g`. The limits are loose (about 15%): they are there to catch
broken water, not to prove it exact. `fountains.test.ts` reads every fountain and well the game ships.
The look and the frame cost are checked in the running game, before and after.
