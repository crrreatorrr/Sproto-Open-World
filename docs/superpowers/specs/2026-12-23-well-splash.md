# The well's splash

When the Starwell's bucket goes into the water, the water answers: a small crown of drops, a patch of
foam and a few rings that run out to the wall. Nothing else about the well changes. The bucket, rope,
crank and emerald are animated by `WellRig.ts` and `WishingWell.ts` exactly as before.

## How it works

1. `WishingWell.tick` calls `splashBucket(before, now, root)` (`src/world/water/wellSplash.ts`).
2. `wellSplash.ts` works out once, from `wellPose`, the tick on which the bucket's foot reaches the
   water, and how fast it is going. When the well passes that tick it calls `waterHit.splash`. It reads
   the animation and never writes to it, so a new timing or a longer rope needs no change here.
3. `WaterEngine` answers `waterHit.splash` with `Spray.crown`, one press on the ripple grid, and
   `uHit`, which draws the rings in the model's own water (`modelShader.ts`).

Once a use, on the way down only. A player who comes back to a well that is already at work sees no
late splash. If the water engine has not loaded, nothing listens and nothing breaks.

If the model changes, two numbers in `wellSplash.ts` have to follow it: the height of the water (0.897)
and of the bucket's foot (1.071), both in model metres.

## Where it is

In the well's own files it is two lines, both in `WishingWell.ts`: the import, and the call to
`splashBucket` just before `this.ticks = ticks`. In the engine it is `waterHit` and `uHit` (`look.ts`),
`hit` (`WaterEngine.ts`), `crown` (`Spray.ts`) and the rings (`modelShader.ts`).
