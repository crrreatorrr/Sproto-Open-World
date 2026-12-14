The game's sound, rebuilt. A Web Audio engine and mixer, a bar-quantised music director, and combat, world and menu cues. All of it is aligned to the cross-game AUDIO_SPEC §9 and comes with the first generated music and sounds. Howler stays as the legacy path and the fallback.

## What changed
- **Mixer** (`src/audio/engine/Mixer.ts`)
  - Buses: music, ambience, sfx (with player, enemy, boss and world groups), ui and voice.
  - A §9 limiter, and keyed ducks where the deepest wins and each request keeps its own attack and release.
  - A separate mute gain, plus fades when the tab is hidden or shown.
  - Howler's master is routed through the mixer, so legacy sounds duck and mute too.
- **Engine** (`SoundEngine.ts`)
  - Voices: a global cap of 32, victims picked before anything is stolen, a 15 ms steal fade, a 25 ms `minGapMs`, and pooled gains.
  - Scopes are refcounted with a grace period.
  - Music: loop lengths and positions come from the decoded loop, at most 3 tracks are decoded at once, and music is streamed on low-memory devices. Ambience beds are never decoded.
- **Music director** (`src/audio/music/`)
  - §9 timing: changes land on the next bar at least 0.1 s ahead, on the beat when the bar is more than 2.5 s away, and as a 1.5 s equal-power crossfade when there is no tempo.
  - Boss phase 1 to phase 2 goes on the bar and keeps the place in the music.
  - §9 values for stingers, pause and the final blow.
  - Boss tension and the riser, the low-health heartbeat, and a tinnitus effect that follows the screen-flash setting.
- **Spatial:** at most 8 HRTF panners, with hysteresis. Each play can set its own ref and max distance. Emitters are ranked by reach and fade at the edge, and there is cheap terrain occlusion.
- **Robustness:**
  - No audio context is created before a gesture, and the gesture listeners and pad poll are never removed.
  - The context resumes from any state but running, and a closed context is rebuilt on the next gesture.
  - Nothing from audio throws into gameplay.
  - `?audiolog=1` keeps a log of state changes and transitions.
- **Fixed in the playtest:** Howler 2.2.4's first Howl closes any context not at 44.1 kHz and builds a new one. That left the mixer on a dead context, so the new engine was silent. `AudioManager.unlock()` now runs Howler's swap before the mixer attaches, and a regression test covers it.
- **Fixed by the e2e run:** the title downloaded 3,906 KiB against the 2,900 KiB budget in `tests/e2e/loading.mjs`. The title music alone is 907 KiB. The loader now fetches nothing until the audio context exists, after the first gesture, so the title downloads 2,856 KiB. The title music starts about 0.5 s after the first gesture.
- **Settings:**
  - A Mute row and an M key, saved separately from the master volume.
  - New sounds for map pins and the Brick Phone.
  - The Voices row is hidden.
- **Content:**
  - Sounds are listed in `art/audio/manifest/*.json`.
  - `npm run gen:sounds` writes `src/audio/generated/soundTable.ts` and `art/audio/sound_manifest.json` (491 sounds).
  - `npm run qa:audio` measures loudness and seam clicks, and `tests/audio/assetQa.test.ts` checks the results.
- **Generated so far:**
  - 8 music loops and `mus_boss_beast`.
  - The first SFX: UI, movement, footsteps, pickups, guard and boss impacts.
  - 3 sounds from the shared pack: intro impact, phase hit and the 4 s phase riser.
- **Docs:**
  - `docs/audio/SOUND_ARCHITECTURE.md` matches the code. It has a "Deviations from AUDIO_SPEC §9" section (18 items) and a "Spec items not built yet" section.
  - `SOUND_MAP.md` triggers are updated.

## Budgets
| Budget | Old | New | Measured |
|---|---|---|---|
| Deferred sound runtime (gzip) | 40 KiB | **48 KiB** | 44 KiB |
| Critical path to playable | 6144 KiB | 6144 KiB (unchanged) | wizard 6013, soldier 6030, pepe_warrior 6128, pepe 5996 |

The sound runtime loads after the first frame, off the critical path, so the raise doesn't affect gameplay. The reason is in `scripts/check-budgets.mjs` and §6 of the architecture doc.

## Still pending (later PRs)
- 341 of the 491 sounds have no file yet: 273 pending and 68 planned.
  - 165 one-shots play a legacy stand-in.
  - 123 one-shots are silent.
  - All 53 loops are silent; the synth beds stand in for ambience.
- Music still to generate:
  - 9 boss themes, all 5 phase-2 tracks and `mus_old_song`.
  - The 14 stingers.
- After the music: the boss and player SFX, then spells and guns, enemies and ambience. About 600 SFX in all.
- These wait on ElevenLabs' daily generation limit and will come in later PRs from a fresh branch.
- Credits spent so far: 5,641 of the 18,056 cap.

## Checks (local)
- `npm run lint`, `npm run typecheck`: clean.
- `npm test`: 3,317 of 3,317 pass on the final commit. An earlier run caught two failures, the M3 write rule on a director field and the placeholder report; both are fixed.
- `npm run build`, `npm run check:assets`, `npm run budgets`, `npm run gen:moves -- --check`, `npm run gen:sounds -- --check`, `npm run bake:world -- rootdeep --check`: all pass.
- `npm run test:e2e`: the smoke test passes; the rest of the suite was still running when this was written.
- Browser playtest with `?audiolog=1`:
  - The title music starts on the first gesture.
  - Continue moves the music to explore on the bar.
  - Quit to title returns to the title track.
  - The console shows no errors.
- Not run: `test:e2e:playthrough`, the camera, busy and camps-all GPU runs, and a boss fight in the browser (the e2e boss scripts cover the boss flows headlessly).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
