# Water physics engine: design

Status: built on `claude/water-physics`. The owner asked for a water physics engine for the open world,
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
      look.ts          the colours, the grain and the ripple texture every water material shares
      modelShader.ts   moves the water of every `fx_water*` material
      WaterSurface.ts  the rivers and pools, in one draw
      Spray.ts         every airborne drop and puff of mist, in one instanced draw
      WaterEngine.ts   owns the above; WorldSession calls it once a frame

"Pure" means no `three`, DOM, clock or `Math.random`, so it is unit-tested in Node. `WaterEngine` and what
only it uses load after Play. `modelShader.ts`, `modelWater.ts` and `look.ts` load with the first models.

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
one long one. Mist only drifts. At the foot, the engine churns the pool and throws drops and slow puffs of mist.

### Fountains

`modelWater.ts` sorts the parts of a model's water mesh and fits a throw to each stream. On the graphics card,
`modelShader.ts` then draws each stream against its flight time, swaying and tearing into beads as it drops.

A painted fountain has its own shader (`patchSpringWater`, `patchAuroraWater`, `patchRainWater`), which
also paints its glass, lamps, gold, ink, aurora and reflections. The engine runs after it and builds on
it: the paint stays, and only the lines that moved the water are replaced (`HANDOVER` in `modelShader.ts`).
`tests/water/modelShader.test.ts` fails if one of those lines changes and no longer matches.

A stream that no throw fits, such as the threads that wind round the Rootdeep mushroom, keeps the motion and
glow its own shader gives it.

The widest pool of a fountain is part of the ripple grid, to its corners if it is square. A basin with
streams all round its middle also gets rings that run outward together, a bowl has the rings of its own
stream, and a well has a slow drip.

### Spray: closed-form trajectories

Each drop's position is a formula of time (a throw with linear drag), evaluated in the vertex shader. The
CPU writes a drop once, when it comes into range, and never touches it again. A source's drops follow from
where it stands, so they stay on course when something else nearby loads. Cells load far more often than
fountains do, so the engine works out what is near only when that has really changed.

## Budgets

Measured on an M5 Pro that was busy with other work, so these are on the high side.

| | Budget | Measured |
|---|---|---|
| Processor, per frame, high quality | 0.5 ms | 0.40 ms running in a river, 0.29 ms by the big falls, 0.07 ms by a fountain, 0 away from water |
| The same, low quality | 0.5 ms | 0.19 ms, 0.14 ms, 0.05 ms, 0 |
| Extra draw calls | 2 | 1 (`main` 178, this branch 179, by the Sproutvale fountain) |
| Frame time at 1280 x 720, high quality | 16.7 ms | 16.7 ms at every place looked at |
| Deferred code (gzip) | 14 KiB | 13 KiB |
| Starting up, once, after Play | no long freeze | about 7 ms for the flow and 15 ms for the mesh, in separate frames |
| Reading a fountain's water, the first time it loads | no long freeze | 1 to 6 ms, up to 15 ms for the first one of all |

Quality sets the window (low 64 x 64, medium 80 x 80, high 96 x 96 cells) and the drops drawn (the
game's own particle scale: low 0.45, medium 0.75, high 1).

## Tests

`tests/water/` runs in `npm test`. Each law is checked against its closed-form answer: discharge is constant
along a river, a ring travels at the predicted speed, volume is conserved, energy never grows, a fall takes
the time gravity says, a jet reaches `v^2 / 2g`. The limits are loose (about 15%): they are there to catch
broken water, not to prove it exact. `fountains.test.ts` reads every fountain and well the game ships.
The look and the frame cost are checked in the running game, before and after.
