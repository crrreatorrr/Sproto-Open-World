# Gameplay QA: camera movement (2026-12-11)

Build `0.0.1+8b6769e` (main after PR #131). Read-only QA: no code or gameplay changes. Screenshots are
in [`2026-12-11-gameplay-qa-camera/`](2026-12-11-gameplay-qa-camera/).

## Summary

The camera is smooth wherever it has room. On open ground, `npm run test:e2e:camera` passes all 41
scenarios (staff and gun), and my own runs found no pops while walking, running, sprinting, dodging,
jumping, on the Jetpack, riding, flying the bull, locking on, switching targets, losing a target to
death, in dialogue handoffs, pause/resume and window resizes. Pitch limits, invert Y and both
sensitivities behave as the code says.

It goes wrong when something gets close behind the player. The camera's answer to a wall is to pull in,
and the rig does not then look after the player:

- **Close in, the player vanishes.** Below about 1.5 m of boom the player drops off the bottom of
  the screen (the pivot rides above the head, plus the centre-ray rise and the close-up rise). In 30 of 43
  pulled-in poses the head was off-screen (CAM-02).
- **The parked Pepe Bull is a wall to the camera.** Its solid box is in the world collision group,
  so a bull standing behind you (after calling it, or after a knock-back) crushes the camera into
  your head (CAM-01).
- **Dungeon outer walls let the camera out.** A quick turn toward a thin outer wall is read as
  "a tree trunk going by". The camera then waits in the void behind the wall for about 0.6 s: blank screen (CAM-03).
- **Scrapjaw's arena.** The pull-back for giants (×2.16, a 9.9 m boom) plus the lock tilting up at
  the boss drive the camera into the ground and the rocks. It snapped 7.3 m in one frame and then sat
  0–0.6 m from the pivot with the player off-screen (CAM-04).
- **The HUD and the camera both use the bottom-centre of the screen.** The spell bar, Surge meter, ride
  prompts and above all the boss bar sit over the player at the default framing (CAM-05).

**Bugs: 15.** S1: 0, S2: 5, S3: 6, S4: 4.

**Load caveat.** Three sibling QA sessions were running dev servers and browsers on this machine at the same
time. The Claude browser pane was hidden (this session's window was not on screen), so it ran at about 10 fps
and I used it only for functional checks. Every timing number comes from a headless Chromium on the
machine's GPU (Metal), driven by a scratch Playwright harness with a simulated standard pad. Frame times
there held at 16.7 ms median, with almost no long frames. Still, treat the absolute pop sizes as
indicative, not exact.

## How it was tested

- `npx vitest run tests/camera`: **5 files, 51 tests, all pass** (aimRay, clearCentre, otsCamera,
  smoothness, verticalFollow).
- `CAMERA_GPU=1 node tests/e2e/camera.mjs`: **ok, 41/41**, no console errors. Worst position pop
  3.6 cm (gun: fire while running side to side) against the 5 cm limit. Worst turn pop 0.44°
  against 0.6°. The gun's zoomed scenarios all sit at 2.8 cm. Run alongside three other sessions'
  servers.
- A scratch harness (not in the repo; a copy is in the session notes folder, see the hand-over)
  boots the dev server (`qa-camera` came up on port 5202 because 5201 was taken) with
  `?localsave=0` (and `?god=1` where noted), picks a class with the pad, and records the camera after
  every `rig.update`. It measures pops the same way as `tests/e2e/camera.mjs`. For collision it probes the
  world through `sim.view()`: a ray from the camera to the player's head (occlusion), sphere casts
  around the camera (near-plane clip), the terrain height under the camera, and screen projection of
  the player's head and chest.
- The mouse was simulated with synthetic `mousemove` events (`movementX/Y`) and `input.locked` forced on.
  Headless Chromium has no real pointer lock.
- The user's real save in `~/.sproto-open-world` was never touched (`SOW_LOCAL_SAVE=0` and
  `?localsave=0`).

## Test matrix

| Area | What | Input | Result |
|---|---|---|---|
| Follow, open ground | walk, run, sprint, strafe, circles, start/stop, run at camera, jump, dodge, hill, slope (e2e, staff + gun) | pad | Pass (41/41) |
| Follow, own runs | walk / run / sprint / diagonal sprint / strafe-jump, OTS and orbit | pad | Pass, but every ordinary jump landing shakes (CAM-14) |
| Slopes, stairs | hill and slope (e2e), dungeon L01/L05 ramps walked | pad | Pass on slopes. There are no true stair sets in Sproutvale to test |
| Orbit, pad | yaw rate: half stick 0.66 rad/s, full 5.0 rad/s (edge ramp), sensitivity 3 → 16.8 rad/s, 0.2 → 1.1 rad/s | pad | Pass (see ideas: 3× is very fast) |
| Orbit, mouse | 2.2 rad per 1000 px at sensitivity 1, 6.6 at 3. A steady 600 px/s pan: worst pop 4.3 cm, turn 0.57° on the first frame only | mouse (synthetic) | Pass |
| Pitch limits | stick and mouse: +0.65 / −0.75 rad (3P). Scope: ±1.4 | pad, mouse | Pass. Leaving the scope snaps (CAM-06) |
| Invert Y | pad and mouse both flip. One shared toggle | pad, mouse | Pass (see ideas) |
| Framing by pitch | head and feet projected at pitch −0.75…+0.65, orbit and OTS | pad | Player low on screen, under the HUD (CAM-05). Looking up puts the camera in the grass (CAM-08) |
| Collision: village | barn, shed, silo, water tower, stall, well; 12 yaws × 3 pitches each | — | Stall canopy and hedge hide the player (CAM-09). Close pull-ins lose the player (CAM-02) |
| Collision: landmarks | Watchtower, Frost Beacon, Thornwood, hedge, bridge, giant scarecrow, Frost Gate, hoist, quarry, Deep Seam | — | Mostly clean. Camera under the terrain mesh by 3–6 cm at full look-up (CAM-08) |
| Trees / canopies | 4 forest spots, looking down | — | No real clipping. Pine canopies show as dark slabs at the top edge (minor) |
| Rootdeep cave | fast travel to the Lantern Hall shrine, sweep of 6 spots × 24 poses | — | Walls occlude at one spot. Camera pinned to the wall at pitch −0.7 (near-plane 0). Arrival smooth under the veil |
| Dungeons L01, L05 | spawn and corridor sweeps, corridor walk with turns, flick toward walls | pad, flick | Camera waits outside the outer wall, blank (CAM-03). Wall pull-in jerks (CAM-12). Player off-screen when close (CAM-02) |
| Lock-on | acquire, pitch input while locked, stick flick switch R/L, target killed (lock passes on), run away, far lock (9 m) | pad | Smooth (worst turn pop 0.56°). Pitch input is fought (CAM-07) |
| Lock-on, mouse | horizontal mouse while locked switches target above 300 px/s | mouse (code + synthetic) | Works. Threshold is low (ideas) |
| Guns: OTS / ADS | MG hip ↔ ADS while running: worst pop 2.8 cm | pad | Pass |
| Guns: aim alignment | sim's aim ray vs drawn centre ray: standing 0, running 1 cm, sprint 6 cm, firing 1.4 cm at 5 m / 14.7 cm at 20 m, strafe-jump 14.6 cm. Wall test: sim aim point = drawn crosshair hit exactly | pad | Pass (one-frame staleness: CAM-15) |
| Sniper scope | scope1 FOV 12°, scope2 4°, look limits ±1.4, step out | pad | Exit snaps pitch (CAM-06). Scope2 is very narrow (ideas) |
| Spells, centre aim | Arcane Bolt aim follows the same ray (`resolveAim`); crosshair state from `aimTarget` | pad | Pass (code + tests/camera/aimRay, clearCentre) |
| Bull: call | call from 96 m away, bull appears and runs in | pad | Bull's box crushes the camera (CAM-01) |
| Bull: ride | mount, gallop and turns, 3× jump take-off, bank, climb, dive, drop, dismount | pad | Smooth. Chase camera starts hard on take-off (CAM-13). Rider under the HUD (CAM-05) |
| Jetpack | take off, climb, turn, land | pad | Pass (worst pop 2.5 cm) |
| Fast travel | god travel to Watchtower and Rootdeep shrines | UI command | Snaps cleanly behind the veil. Keeps the old yaw. Pitch reset |
| Teleport (QA) | `__qa.teleport` everywhere above | — | Snaps. Teleporting into a building puts the player inside it (QA tool only) |
| Death / respawn | killed by the Thornwood veterans (no god) while locked and looking up | pad | Pass: one clean cut, pitch reset, lock and shake cleared |
| Load from save | save, reload, Continue | pad | Pass: Continue wakes you at the respawn point, camera behind the player, pitch −0.12 |
| Dialogue | Elder Pepe from 70° off: camera swings to the speaker; stick ignored; closes | pad | Smooth. Panel covers both characters (CAM-10) |
| Shop | not separately: Trader uses the same dialogue framing | — | See "not tested" |
| Pause | Start for 3 s mid-run, resume | pad | Pass, no pop on resume |
| Resize | 800×600, 1920×1080, 600×900, 2560×720, back. Also resize while sprinting | — | Aspect correct, no pop. Fixed vertical FOV (ideas) |
| Boss arena: Scrapjaw | approach, lock, circle-strafe, close in, back off, unlocked sweep | pad | Snaps and buries the camera (CAM-04). Boss bar over the player (CAM-05). Lock lost behind spires (CAM-11) |
| Boss arena: Burrowmother | arena entry | pad | Burrowed and idle, so not lockable: framing not testable |

## Bugs

Severity: S1 blocker/crash, S2 major, S3 minor, S4 polish. File and line references are against `8b6769e`.

| ID | Sev | Title |
|---|---|---|
| CAM-01 | S2 | A parked Pepe Bull behind the player crushes the camera into the player's head |
| CAM-02 | S2 | When a wall pulls the camera in close, the player leaves the screen |
| CAM-03 | S2 | After a quick turn the camera waits outside a dungeon's outer wall (blank screen ~0.6 s) |
| CAM-04 | S2 | Scrapjaw fight: the giant pull-back plus the lock's upward tilt bury the camera, snapping 7 m in one frame |
| CAM-05 | S2 | The bottom-centre HUD (boss bar, spell bar, Surge, ride prompts) covers the player at the default framing |
| CAM-06 | S3 | Leaving the sniper scope while looking steeply up or down snaps the view up to 43° in one frame |
| CAM-07 | S3 | Locked on, the player's pitch input is sprung away and snaps back on release |
| CAM-08 | S3 | Looking up drops the camera to grass level (0.27 m), slightly under the terrain mesh on slopes |
| CAM-09 | S3 | Props with gaps (market stall canopy, hedge foliage) stay between the camera and the player |
| CAM-10 | S3 | Dialogue framing puts the player and the speaker behind the dialogue panel |
| CAM-11 | S3 | Scrapjaw's lock drops while circling, behind the arena's rock spires |
| CAM-12 | S4 | Turning near a corridor wall: the pull-in lurches (0.5 m/frame change of speed) |
| CAM-13 | S4 | Bull take-off: the chase camera starts at full strength (turn-rate step 0.87°) |
| CAM-14 | S4 | Every ordinary jump landing shakes the camera and rumbles the pad |
| CAM-15 | S4 | The aim ray is one frame behind the drawn camera |

### CAM-01 (S2): a parked Pepe Bull behind the player crushes the camera into the player's head

- **Repro:** god mode, Wizard (orbit camera). Teleport to (300, 150) facing north (`__qa.teleport(300,150)`,
  `rig.yaw = 0`). Press D-pad ↓ to call the bull. It appears behind the camera, runs in and stops about 3 m
  away. A Coin Slinger's shots then knock the player back toward it (any step back does the same).
  Alternatively, stand 2–3 m from the parked bull and turn the camera so the bull is behind you.
- **Expected:** the camera stays behind the player, looking past the bull or around it as for any
  character. Characters are not world colliders.
- **Actual:** the boom stops on the bull's box. Over about 1.5 s the camera walks in from 4.6 m to
  0.16 m and stays there: the view is from inside the player's head, and neither the player nor
  the bull is on screen. A cast along the boom hits a vertical surface 0.54 m behind the pivot, 2.4 m
  above the feet, facing the bull. Walking past the bull also gave a 16 cm one-frame pop as the boom
  grazed its box.
- **Evidence:** [cam01-bull-called-camera-in-head.jpg](2026-12-11-gameplay-qa-camera/cam01-bull-called-camera-in-head.jpg).
  Log, 0.5 s apart after the call: `dist 4.6 … 4.6, hitstun → 0.83 → 0.51 → 0.45 → 0.16 → 0.16`, bull
  at 2.9–3.1 m. Boom ray hit `distance 0.54, normal (0.73, 0, 0.69)`.
- **Suspected cause:** `src/sim/physics/PhysicsWorld.ts:262`. The standing mount's solid box is created
  in `GROUP.WORLD` so characters bump into it. `CameraRig.update` casts the boom with
  `view.sphereCast` (`src/camera/CameraRig.ts:706`), whose default mask is `GROUP.WORLD`
  (`PhysicsWorld.ts:446`), so the camera treats the bull as a wall. The comment at `CameraRig.ts:456-457`
  ("The world's colliders don't include characters") no longer holds.
- **Proposed fix:** put mount bodies in a group of their own that characters collide with but the
  camera's casts leave out (give `sphereCast` a mask without it). Or hand the bull to the rig as a
  `CameraSolid`-style soft body: keep out of its volume without pulling in along the boom.

### CAM-02 (S2): when a wall pulls the camera in close, the player leaves the screen

- **Repro:** stand with your back 0.5–1.5 m from any wall: the village shed at (222, 100) with the camera
  turned toward the shed (yaw 2.4–4.3), the well at (256, 87.5) with yaw π, the hedge at (120.3, 197.8),
  or a dungeon corridor. Pitch anywhere from −0.4 to +0.3.
- **Expected:** a pulled-in camera still shows the player, as an over-the-shoulder close-up.
- **Actual:** in 43 sampled poses with the boom under 2.2 m, the head was below the screen's bottom
  edge in 30 and the chest in 36. At 0.4 m the head projects to y ≈ 1100–1500 px on a 720 px screen.
  The view shows only the ground ahead, so the player can't see their character or its
  attacks.
- **Evidence:** [cam02-wall-pullin-player-offscreen.jpg](2026-12-11-gameplay-qa-camera/cam02-wall-pullin-player-offscreen.jpg)
  (shed, boom 0.41 m, no player anywhere in view). Dungeon L01 settled at 0.21–1.33 m with the player
  gone.
- **Suspected cause:** the pivot is `CAM.height` 1.95 m above the feet (`CameraRig.ts:13-14`,
  `:621`). On top of that come the centre-ray rise that keeps the crosshair 0.35 m over the player
  (`clearRise`, `:573-575`, adding 0.39–0.5 m here) and the close-up rise of up to 0.6 m (`:729-743`).
  With a short boom, all three put the camera over the player's head looking level, so the body is
  beyond the bottom of the 62° view.
- **Proposed fix:** blend the pivot height down toward the chest (about 1.3 m) as the boom shortens,
  and drop the clear rise when close. Below about 1.5 m, swap the "centre ray passes over the player"
  rule for a shoulder offset, so the centre ray goes beside the player instead of over them. Optionally
  tilt the pitch down a little when pulled in. Add a test: with the boom at 0.5 m, the head projects inside the
  screen.

### CAM-03 (S2): after a quick turn the camera waits outside a dungeon's outer wall

- **Repro:** `?dungeon=L01`, Wizard. Walk the corridors (6 × [forward 1.8 s, then a half-second
  right turn]), ending at about (0.4, −11.6). Turn the view fast toward the nearest outer wall (yaw 0: a
  mouse flick does it in one frame; a full stick turn at 5 rad/s moves the boom end 0.38 m a frame,
  past `passStep`).
- **Expected:** the camera stops at the wall as it does for any solid, or glides in at once.
- **Actual:** for about 570 ms the camera stays at full length 4.6 m on the far side of the wall.
  The ray to the player's head is blocked 3 m from the camera, and the screen shows the empty
  clear colour with only the HUD. Then it glides in to 1.2–1.3 m (and the player is off-screen, CAM-02).
- **Evidence:** [cam03-dungeon-camera-outside-wall-blank.jpg](2026-12-11-gameplay-qa-camera/cam03-dungeon-camera-outside-wall-blank.jpg).
  Sampling every 60 ms after the flick: `occluded` for 65…570 ms at dist 4.6 → 4.4, then 0.
- **Suspected cause:** `CameraRig.blockedBy` (`src/camera/CameraRig.ts:493-516`). A dungeon's outer wall is
  under `passThick` (1.6 m) and has clear air beyond it, so it is classed `'thin'` (`:505-511`), like
  a tree trunk going by. The camera then waits `passGrace` 0.3 s and glides at `passResponse`
  (`:712-713`, `:720`). The only check that the far side is a real place is the roof cast
  (`:514-515`), and a dungeon has no roof over its void.
- **Proposed fix:** also require ground under the camera's place (cast down a few metres; the void
  outside a dungeon has none). Make "thin" mean narrow sideways too: cast left and right at the
  hit, since a trunk ends within a metre and a wall doesn't. In dungeon mode, treat world walls as solid.

### CAM-04 (S2): Scrapjaw fight: the giant pull-back plus the lock's upward tilt bury the camera

- **Repro:** god mode, teleport to (440, 440) in the Old Quarry arena (Scrapjaw is already in `fight`).
  Face the boss, walk in, lock on (RS), circle-strafe right for 6 s, close in, then back off.
- **Expected:** a pulled-back boss camera that keeps the player and the boss in view, and eases
  around rocks and terrain.
- **Actual:** the boom grows to 9.9 m (`scaleNow` 2.16), and the lock tilts the view up to +0.40 at
  Scrapjaw's chest, so the far end of the boom is about 1.6 m below the player's feet. While strafing,
  the camera was held at 9.4 m through a "passing" spell and then **jumped 7.3 m in one frame**
  (frame 233: dist 9.43 → 2.15, pull 0.5 → 7.79). In later samples the boom was 0.56, 0.04 and 0 m
  with the player projected off-screen (y −459 … −2334 px).
- **Evidence:** pop log (`frame 232 pop 3.65 m passing=true; frame 233 pop 7.27 m dist 2.15`).
  [cam04-scrapjaw-strafe.jpg](2026-12-11-gameplay-qa-camera/cam04-scrapjaw-strafe.jpg),
  [cam05-boss-bar-covers-player.jpg](2026-12-11-gameplay-qa-camera/cam05-boss-bar-covers-player.jpg).
- **Suspected cause:**
  - `reach = baseDist × scaleNow` (`CameraRig.ts:696-699`), with `cameraScale = max(def, height /
    CAMERA_FROM)` (`src/content/enemyScale.ts:79`).
  - The lock's pitch goal (`CameraRig.ts:635-640`) tilts that long boom down into the ground.
  - Once the pass check turns `'solid'` (the place behind is under the rock spires, so the `passSky`
    roof cast hits), the pull goes "in at once but for the slack" (`:721-723`), and a held pass of
    several metres becomes a single-frame jump.
- **Proposed fix:**
  - Never jump out of a `passing` state: glide in at `passResponse` unless the camera's place is inside
    a collider.
  - With a long boom, raise the pivot or lower the pitch goal, so the boom end keeps a ground clearance
    (cast down from the boom end, and lift it rather than shorten it).
  - Cap the pull-back by the arena's free radius.
  - Add an e2e scenario: lock Scrapjaw and circle.

### CAM-05 (S2): the bottom-centre HUD covers the player at the default framing

- **Repro:** any play. At pitch −0.12 the orbit camera puts the player's feet at y ≈ 646 px and head at
  ≈ 430 px (720 px screen). The spell bar spans ≈ 600–660, the Surge meter ≈ 570, and the hint row 690.
  In a boss fight the boss bar (≈ 515–550) is added on top. On the bull the ride prompt ("Y Dismount / LS
  Gallop", "LS Cruise") lands on the rider.
- **Expected:** the character, its feet and its attacks readable at all times, and especially in a boss fight.
- **Actual:** the player's legs and torso sit under the Surge meter and spell bar in every orbit
  screenshot. Locked on Scrapjaw the boss bar crosses the player's chest, so almost nothing of the player
  shows. Mounted, the bull's head and the rider sit under the ride prompt.
- **Evidence:** [cam05-boss-bar-covers-player.jpg](2026-12-11-gameplay-qa-camera/cam05-boss-bar-covers-player.jpg),
  [cam05-mounted-hud-overlap.jpg](2026-12-11-gameplay-qa-camera/cam05-mounted-hud-overlap.jpg).
  Measured head/feet by pitch (orbit): −0.75 → 430/540, −0.12 → 430/646, +0.3 → 439/715, +0.65 → 470/907.
- **Suspected cause:** framing, by design: "The pivot rides just above the head, so the character
  stands centred, a little below the middle of the screen" (`CameraRig.ts:13-14`). The HUD
  clusters are laid out over that same area (BossHud, spell bar, ride prompt).
- **Proposed fix:** decide on a safe zone. Either lift the character on screen with a vertical
  projection offset (`camera.setViewOffset` or a shifted principal point, which keeps the aim ray
  through the screen centre), or move the boss bar to the top and the spell bar to a bottom corner, as in
  the genre. At the least, fade HUD elements that overlap the player's projected box.

### CAM-06 (S3): leaving the sniper scope while looking steeply up or down snaps the view

- **Repro:** Soldier, god mode. Equip the Sniper (`sendUi({kind:'equip', item:'gun_sniper'})`), press LT
  twice (scope1, then scope2), hold the right stick down for 2.5 s (pitch −1.12; the limit is −1.4),
  then step out of the scope (LT).
- **Expected:** the view eases back into the third-person pitch range.
- **Actual:** the pitch goes from −1.12 to −0.75 in one frame (21°). From the +1.4 limit it would
  be +1.4 → +0.65 (43°).
- **Evidence:** harness: `scopeDown: {pitchScoped: -1.123, after: ["ots", -0.75]}`.
- **Suspected cause:** `setCameraMode` calls `clampPitch()` at once (`CameraRig.ts:307-314`,
  `:410-414`). App sets the mode every frame from the sim's zoom (`src/app/App.ts:1231`).
- **Proposed fix:** on leaving an eye-level mode, ease the pitch into range on a spring (like
  `lockPitch`) over about 0.2 s instead of clamping. Or clamp the scope's pitch to the 3P range.

### CAM-07 (S3): locked on, the player's pitch input is sprung away

- **Repro:** orchard camp (141, 186), lock a grunt (RS), push the right stick up and hold it for 1 s, then let go.
- **Expected:** per the rig's own doc, "the player keeps pitch control within the lock clamp"
  (`CameraRig.ts:597-600`). The aim should stay where the player put it.
- **Actual:** the pitch moves −0.42 → −0.20 while the stick is held and holds there against the spring.
  On release it springs back to the target (−0.61) within about 0.3 s. You can't look up at a tall
  enemy's head or over a crowd while locked.
- **Evidence:** `lockPitchInput: {p0: -0.421, pMid: -0.2, pEnd: -0.208, pAfter: -0.606}`.
- **Suspected cause:** every frame the lock takes the current pitch as the spring's position and pulls it
  toward the target pitch at `lockYawResponse` 10/s (`CameraRig.ts:639-640`). Input only fights the spring.
- **Proposed fix:** keep a player pitch offset that input changes and the lock adds to its goal,
  clamped to the lock range. Decay it slowly, or keep it until the lock changes. Or change the doc, if the
  current behaviour is intended.

### CAM-08 (S3): looking up drops the camera to grass level

- **Repro:** anywhere on grass, pitch the view to the +0.65 limit (stick or mouse up).
- **Expected:** a low but clear angle up at the sky or a tall enemy.
- **Actual:** the camera falls to 0.27 m above the feet (the boom pulled in from 4.6 m to 3.8 m by the
  ground), so near grass blades fill the screen. On slopes it ends up 3–6 cm under the rendered terrain
  height (silo at (298, 46); quarry at (440, 452)), with a near-plane sphere of 0.014–0.044 m.
- **Evidence:** [cam08-look-up-camera-in-grass.jpg](2026-12-11-gameplay-qa-camera/cam08-look-up-camera-in-grass.jpg).
  Framing at +0.65: `camY 0.27, dist 3.79`.
- **Suspected cause:** `CAM.maxPitch` 0.65 with a 4.6 m boom puts the camera's place underground, and the
  0.25 m `collisionRadius` (`CameraRig.ts:18-19`) is all that keeps it off the ground. The grass is not a
  collider. The physics heightfield and the rendered terrain differ by a few cm.
- **Proposed fix:** shorten the boom as the pitch rises (the usual look-up curve: the camera slides in
  along the ground toward the feet) and keep a ground clearance of about 0.6 m. Thin out or fade
  grass within about 1 m of the camera.

### CAM-09 (S3): props with gaps stay between the camera and the player

- **Repro:** (a) stand at (244, 80) beside the market stall, camera yaw 0 (north), pitch −0.12. (b) the
  hedge at (120.3, 197.8), yaw 0.
- **Expected:** the player visible: the camera comes in front of the prop, or the prop fades.
- **Actual:** (a) the camera stays behind the stall's striped canopy, which covers the lower two-thirds of the
  screen; the ray from camera to head is blocked 3.5 m short. (b) the hedge's foliage blobs fill the
  bottom of the screen around the player (the ray is blocked 2.4 m short). Both are the intended
  "grazed: it can still see past it" case (`CameraRig.ts:486-504`), but what the eye sees is the prop.
- **Evidence:** [cam09-stall-canopy-hides-player.jpg](2026-12-11-gameplay-qa-camera/cam09-stall-canopy-hides-player.jpg),
  [cam09-hedge-foliage-hides-player.jpg](2026-12-11-gameplay-qa-camera/cam09-hedge-foliage-hides-player.jpg).
- **Suspected cause:** `blockedBy` judges "can see past" with 3 cm casts against the colliders
  (`:501-504`). The rendered canopy and foliage are bigger than, or not in, the collision shapes.
- **Proposed fix:** render-side occlusion fade: dither or fade any prop mesh that the camera-to-head
  segment passes through (a per-frame raycast against the prop instances, or a screen-space mask). This
  keeps the collision logic as it is.

### CAM-10 (S3): dialogue framing puts the player and the speaker behind the panel

- **Repro:** walk up to Elder Pepe (262, 68) with the camera 70° off, press Y.
- **Expected:** a two-shot with both heads above the dialogue panel.
- **Actual:** the camera swings smoothly (worst turn pop 0.09°) but frames the pair low. The panel
  (y ≈ 445–635 px) covers the player completely and the Elder below the chin.
- **Evidence:** [cam10-dialogue-panel-covers-both.jpg](2026-12-11-gameplay-qa-camera/cam10-dialogue-panel-covers-both.jpg).
- **Suspected cause:** `App.speakerPoint` (`src/app/App.ts:1563-1575`) aims the lock path at a point
  1.3 m to the side of the speaker at 0.85 of its height. With the normal pivot height and 4.6 m boom, the
  pair lands in the lower half of the screen, where the panel is.
- **Proposed fix:** while in dialogue, use a vertical projection offset (or aim lower and raise the pivot)
  so the heads sit in the upper 40%. Optionally shorten the boom for a closer two-shot.

### CAM-11 (S3): Scrapjaw's lock drops while circling, behind the arena's rock spires

- **Repro:** CAM-04's setup: lock Scrapjaw at about 3 m and circle-strafe right.
- **Expected:** the hard lock holds through the arena's dressing, at least while the boss is within
  break range.
- **Actual:** the lock dropped after about 2 s of strafing (33 of 48 samples unlocked) at 5–8 m. The
  camera then free-orbits away from the boss and the HUD shows "Enemy! Press RS to lock on."
- **Evidence:** [cam11-scrapjaw-lock-lost.jpg](2026-12-11-gameplay-qa-camera/cam11-scrapjaw-lock-lost.jpg).
- **Suspected cause:** `lockOn` breaks after `losGraceTicks` 60 (1 s) without line of sight
  (`src/sim/combat/lockon.ts:16-22`, `:51-53`). Line of sight is one chest-to-chest ray against world
  colliders, and the spires around Scrapjaw block it.
- **Proposed fix:** for bosses (and bodies taller than the player), test several points up the body,
  or skip the line-of-sight break inside the boss arena. Cross-check with the bosses QA session.

### CAM-12 (S4): turning near a corridor wall, the pull-in lurches

- **Repro:** `?dungeon=L01` or `L05`. Walk the corridors turning with the right stick at 0.6.
- **Expected:** the camera slides in as the boom meets the wall, with no sudden change of speed.
- **Actual:** pops of 0.50–0.55 m per frame (change of speed, measured as in the e2e) over 4–5
  frames as the boom sweeps into a wall (4.6 → 3.5 → 2.4 → 1.8 → 1.5 m). That is ten times the e2e's
  5 cm limit, though it reads as a fast zoom rather than a cut.
- **Evidence:** L01 walk `frame 261-265 pop 0.552/0.538/0.303/0.175/0.051`; L05 `frame 673-675 pop
  0.50/0.43/0.37`.
- **Suspected cause:** the "pull in at once but for the slack" rule (`CameraRig.ts:721-723`, `inResponse` 40,
  `inSlack` 0.1). It is right for not seeing through walls, but it starts only when the boom is
  already blocked.
- **Proposed fix:** predictive collision: also cast the boom where it will be in about 100 ms (from the
  yaw speed), and start pulling in early on the spring. Or cast a fatter sphere for the "coming" check.

### CAM-13 (S4): bull take-off, the chase camera starts at full strength

- **Repro:** mount the bull (stand at about (274.3, 55.7) and press Y), gallop, then A A A to fly, without
  touching the view.
- **Expected:** the chase camera eases in from the take-off.
- **Actual:** a turn-rate step of 0.87° in one frame about 0.3 s after take-off (above the e2e's 0.6°
  limit).
- **Evidence:** `takeoff: turnPop 0.87 at frame 19-20`.
- **Suspected cause:** the chase eases in by `smoothstep((sinceLook − flyChaseAfter)/flyChaseEase)`
  (`CameraRig.ts:614-615`). `sinceLook` counts from the last look input, not from the start of the flight, so
  after any spell without looking it is already at full strength when the flight begins.
- **Proposed fix:** also ease by the time since `flight` became non-null, `min(sinceLook, sinceFlight)`.

### CAM-14 (S4): every ordinary jump landing shakes the camera

- **Repro:** jump on flat ground.
- **Expected:** a shake for a real drop. An ordinary hop lands cleanly.
- **Actual:** the e2e run counts 24–26 frames "shaken by a blow" in each jump scenario with no enemy
  near. My own runs show the same on flat ground. The pad rumbles on every landing too.
- **Evidence:** `tests/e2e/camera.mjs` output: `staff: run and jump (216 frames, 24 shaken by a blow …)`.
- **Suspected cause:** `App.ts:1733-1738` shakes for any landing faster than 6 m/s. A plain jump
  (`jumpHeight` 1.15 m, `src/content/tuning.ts:37`) lands faster than that.
- **Proposed fix:** set the threshold above a plain jump's landing speed (or relative to it), e.g. shake only for
  falls from more than about 2 m.

### CAM-15 (S4): the aim ray is one frame behind the drawn camera

- **Repro:** Soldier, compare `commands.take`'s aim ray with the rendered camera's centre ray each frame
  while sprinting diagonally, strafe-jumping and firing.
- **Expected:** the shot leaves along the ray through the crosshair as drawn.
- **Actual:** the two rays are parallel but offset by up to 6.2 cm sprinting and about 14.6 cm when strafe-jumping.
  Firing adds an angular difference of about 0.5° (14.7 cm at 20 m), because recoil is applied after
  the shot's ray was taken. Irrelevant at range, and borderline on a small target at 3–5 m.
- **Evidence:** harness `alignSprintDiag maxOff 6.2 cm`, `alignStrafeJump 14.6 cm`, `alignFire 1.4 cm @5 m / 14.7 cm @20 m`.
- **Suspected cause:** `App.ts:1171` takes `rig.aimRay()` (built from last frame's pivot,
  `CameraRig.ts:442-453`) before this frame's `rig.update` at `App.ts:1238`. Landing shake is
  deliberately left out of the ray.
- **Proposed fix:** none needed for guns at range. If wanted, build the aim ray from the pivot
  predicted for this frame (`goal` before the spring), or step the rig before taking commands.

## Improvement ideas (camera feel, not bugs)

1. **Camera options.** Settings has no distance, FOV or shake-in-aim options. Add a field of view
   slider (55–90), a distance slider, and separate invert Y for mouse and stick (one toggle drives both
   today: `settingsRows.ts:68`).
2. **Ultra-wide and portrait.** The vertical FOV is fixed at 62°, so 2560×720 gets about 130° across with
   stretched edges, and 600×900 about 43° with the HUD over everything. Use Hor+ with a cap: keep the
   horizontal FOV within a band and adjust the vertical one.
   [idea-ultrawide-2560x720.jpg](2026-12-11-gameplay-qa-camera/idea-ultrawide-2560x720.jpg),
   [idea-portrait-600x900.jpg](2026-12-11-gameplay-qa-camera/idea-portrait-600x900.jpg).
3. **Mouse lock-switch threshold.** 300 px/s (`CommandBuilder.ts:13`) is a slow, small hand movement on
   a high-DPI mouse: an adjustment can switch targets. Scale it with the mouse sensitivity, or require a
   flick (a speed spike that stops).
4. **Lock-on framing.** At 2–4 m from a grunt the lock looks down 25–30° and puts the player low,
   under the HUD. Frame both bodies (the midpoint at a fixed screen height), and add a small lateral
   offset so the player isn't directly between the camera and the target.
5. **Boss cameras.** Base the pull-back on the arena: cap the boom by the arena radius, and raise the
   camera instead of lengthening the boom when the boss is tall. A short "boss intro" framing would
   also hide the pull-back ease.
6. **Scope2 FOV.** 4° (12 × ⅓) is extreme. With look speed scaled by the FOV it turns at 12°/s on the
   stick. Consider 6–8° or a dedicated scope sensitivity.
   [idea-scope2-fov4.jpg](2026-12-11-gameplay-qa-camera/idea-scope2-fov4.jpg).
7. **Pad sensitivity range.** At 3× a full stick spins 16.8 rad/s (960°/s). Cap the top or make the
   extra edge-ramp yaw not scale with sensitivity.
8. **Fast travel arrival yaw.** The camera keeps its pre-travel yaw. Face the shrine's exit or the player's
   heading on arrival.
9. **Occlusion fade for the player.** When anything (prop, foliage, NPC) covers the player's
   silhouette, draw an outline or fade the occluder (also CAM-09).
10. **Ride camera.** Raise the riding framing a little so the bull's head and the rider clear the HUD,
    and widen the FOV slightly at a gallop, as sprint does on foot.
11. **Beanstalk reveal cue** (`App.ts:1767-1769`) sets `rig.yaw` instantly: a hard cut in play. Ease it
    on a spring, or cut under a short fade. Code reading only; the cue was not triggered in this pass.
12. **Recentre button.** A tap of the lock button with no target in front could recentre the camera behind the
    player, as is common in the genre. Today it does nothing without a target.

## Not tested, or not fully

- **Real devices.** No physical gamepad or real pointer lock. Both were simulated: a standard-mapping
  pad object, and synthetic `mousemove` events with `input.locked` forced. Mouse acceleration and OS
  pointer settings are untested.
- **Frame pacing under load.** The browser pane was hidden (about 10 fps), so all timing is from headless GPU
  Chromium while three sibling sessions were running. Real-window behaviour at 120/144 Hz was not measured.
  The 60/120/240 Hz unit tests in `tests/camera/smoothness.test.ts` pass.
- **Skyfire Drake** (needs the bait quest; the flyover never came in range), **Burrowmother**
  (burrowed and idle, so not lockable) and the **Pacha** region and its creatures.
- **Rootdeep** beyond the Lantern Hall area, and dungeons other than L01 and L05.
- **Shop screens** and the other menus' camera beyond the Elder's dialogue and the pause screen. The shop
  uses the same speaker framing in code.
- **Cutscene cues** (`beanstalkReveal`), the Edge Warden, and the dream sequence's wake-up snap (read in
  code: it snaps like fast travel).
- **The fast-travel arrival frame.** One rendered frame puts the camera about 200 m up before the player is
  dropped to the ground. This is behind the loading veil, but I could not confirm the veil is opaque on
  that exact frame.
- **True staircases.** None found in Sproutvale. Slopes, kerbs and dungeon ramps were covered.
- **`npm run test:e2e`** (the full smoke test) and the other checks in `AGENTS.md` were not run: this was a
  read-only QA, and only the camera suites apply.
