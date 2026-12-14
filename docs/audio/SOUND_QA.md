# Sound QA audit (2026-12-14)

This audit describes the game before the overhaul; "today" below means then. What is built now is in
[`SOUND_ARCHITECTURE.md`](SOUND_ARCHITECTURE.md).

The audio overhaul's step A (see `~/games/audio-overhaul/SESSION_BRIEF.md`). Three audits, each
with file:line references, are in [`audit/`](audit/):

- [`audit/code-and-files.md`](audit/code-and-files.md): the audio code, every call site, all 87
  `SimEvent` variants, file measurements, budgets and asset checks.
- [`audit/gameplay-events.md`](audit/gameplay-events.md): every player, enemy, UI and world moment
  that should make a sound, how it sounds today, and a top-40 list.
- [`audit/regions-and-bosses.md`](audit/regions-and-bosses.md): regions, bosses and elites (phases,
  tells, cues), story beats and music.

## What exists

| Part | Today |
|---|---|
| Engine | Howler 2.2.4. `AudioManager` plays 33 one-shot ids (`src/audio/AudioManager.ts`), lazily loaded `.webm` (Opus) + `.m4a`. No buses, limiter, voice limits, variation or spatial audio: every sound plays centred at full level. |
| Files | 33 mono placeholders imported from sproto-duel's `public/assets/audio/placeholder/*.wav` (`IMPORTED.json`). |
| Music | One loop, `musicBattle`, only during `BossDef` fights (`MusicDirector.ts`); each later phase raises the rate 4%. Title, regions, towns, dungeons, dreams and ordinary fights are silent. |
| Ambience | Seven synthesised Web Audio beds for the Sproutvale zones (`Ambience.ts`), borrowed by the other regions through `zones.ts`. Footsteps are synth ticks, one per 1.9 m of travel. |
| Guns | Synthesised oscillators (`gunSfx.ts`). `playGrappleSfx` and `playExplosionSfx` are never called. |
| Expansion ids | 44 `sfx_*`/`mus_*`/`amb_*`/`vo_*` ids declared in `src/content/expansionAssets.ts`, none with a file; only the eight `sfx_spell_*` ids are ever played. |
| Settings | Master, music, effects and ambience sliders in `localStorage` `sow.settings`. No UI or voice slider, no mute. |

## Broken or weak

- **Clipping and loudness.** 10 files fail the true-peak check, 6 go over 0 dBTP (`boltHit` and
  `clash` reach +2.0). 14 peak above −0.5 dBFS and nothing limits a stack of hits.
- **`musicBattle`** is −23.7 LUFS (target −16), mono, and ends in 0.28 s of silence, so every loop
  has a gap. It is a placeholder (from sproto-duel), kept as the fallback boss track.
- **Stand-ins.** `shieldUp` stands for 15+ meanings, `shieldPerfect` 13+, `pillarHit` 11+,
  `bossSlam` 10+. Every light staff hit and every bullet hit is `clash`, a metal sword clang. Every
  spell hit is `boltHit`. `fizzle` and `roundLose` are shipped and never played.
- **Double plays.** About 12 events sound in both `App.present` and `eventSounds.ts` (level up,
  drink, boss intro/phase/defeat, death, stagger, hit, telegraph).
- **Silent.** About 26 event types: movement tech (dash, slide, double jump, grapple; dropped at
  `SimWorld.ts:1186`), jetpack, bull hooves, chests, levers, fast travel, dreams, every dungeon
  event, `beanstalkReveal`, `react`, enemy voices (none of the 99 kinds has idle/alert/pain/death),
  wildlife and crowds, every world emitter (waterfalls, river, mill, fountains, fires, bells, shrines).
- **Wrong beds.** The Rootdeep cave and Pacha fall through to Sproutvale rectangles (birds and river
  in a cave); dungeons always play `meadow`; the Frostspine sounds like the quarry.
- **Footsteps** go by distance and zone, not animation and ground; while riding, the rider's steps
  tick at the bull's speed (up to ~9 a second).
- **Final fights.** The Pacha Wardens and the final boss, the Unsung, are elites with no `BossDef`:
  no boss bar, intro or music.
- **Unlock risk.** Howler unlocks the context only on touch/click/keydown. A gamepad-only player may
  never hear audio (gamepad is first-class in this repo).

## Events, regions and bosses

- All 87 `SimEvent` variants with fields and current sound: `audit/code-and-files.md` §7.
- Every `cue` kind (horn, bell, whine, roar, distantRoar, coinRing, crack, sizzle, hum, chord,
  tremor, sealDrop, beanstalkReveal, react), who emits it and when: `audit/regions-and-bosses.md` §2d.
- Regions: Sproutvale (7 zones), Bellmere, the Maple Terraces, the Willowrun, the Frostspine, the
  Veilfalls, the Rootdeep (caves and the Vault), Pacha (four elemental lands and the Heartwood), the
  dream layer, dungeons L01–L10, the PvP arena. No day/night clock and no weather (the drake storm
  only dims the light).
- Ten `BossDef` bosses, all three phases (phase 2 roar and falling rocks, phase 3 enrage), in five
  families: BEAST (Scrapjaw, the Burrowmother, Blue Monster, Sproto Beast), SKY (Skyfire Drake),
  TYRANT (Mega Tinubu, Bitcoin Obama & The Midget, Broccoli Head, Glowie), ARCANE (Hex Sahil). Plus
  the Pacha Wardens and the Unsung (elites today) and the Edge Warden (a world-edge threat).

## Budgets and checks that touch audio

- `scripts/check-budgets.mjs:61-62` counts every `.webm` **directly in** `dist/assets/audio` as
  critical-path bytes (459,144 B today, including the lazily loaded `musicBattle`). Subfolders are
  not counted. Headroom was 149 KiB (pepe class, 5995 of 6144 KiB). New audio therefore goes in
  subfolders and loads lazily.
- `scripts/check-assets.mjs:97-99` fails any public file not listed in the generated
  `IMPORTED.json`, so generated audio needs its own rule.
- Tests touching audio: `tests/audio/musicDirector.test.ts`, the expansion placeholder and asset
  tests, the architecture tests, and `tests/e2e/smoke.mjs:363-365`, which requires a sound on the
  frame of every hit (`audio.play()` must keep returning true synchronously).

## Measurements

`node ~/games/audio-overhaul/scripts/process-audio.mjs --check` on every legacy `.webm`; the full
table is in `audit/code-and-files.md` §4.
