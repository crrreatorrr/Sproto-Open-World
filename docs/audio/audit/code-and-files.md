# Sproto-Open-World: audio code & files audit

Repo: `/Users/kenhiraoka/games/Sproto-Open-World/.claude/worktrees/audio-immersive-sound-db1b17` (branch `claude/audio-immersive-sound-db1b17`, clean, at 0bf3d11). Paths below are relative to the repo. Spec: `~/games/audio-overhaul/AUDIO_SPEC.md`. Audit date: 2026-12-14.

## 0. TL;DR

- Engine: Howler 2.2.4 (`package.json:38`). It has 33 file-backed one-shots (`AudioManager.SOUNDS`), plus one music loop (`musicBattle`, boss fights only). Ambience is synthesised live with Web Audio (noise, oscillators), and so are guns, footsteps and the gun UI ticks. No other music exists: nothing plays in menus, exploration or ordinary combat.
- All 66 audio files (33 × .webm/.m4a) are **mono, 64k Opus / 80k AAC placeholders** that `tools/import-sibling-assets.mjs` imports from **sproto-duel `public/assets/audio/placeholder/*.wav`** (commit 55506275).
- There are **no buses** beyond Howler master and an ambience gain node. There is no ducking (only menu-state volume multipliers), no limiter, no voice caps or priority, no spatial audio (`pos`/Panner is never used, and every sound plays at full level wherever it happens), no low-health filter and no stingers. Variation is ad-hoc `rate` jitter on a few calls.
- A few files are heavily reused as pitch-shifted stand-ins: `shieldUp` (≥15 meanings), `shieldPerfect` (≥13), `pillarHit` (≥11), `bossSlam` (≥10), `uiClick` (8). Two shipped files are never played: `fizzle` and `roundLose`.
- The expansion registry declares 44 audio ids (`sfx_*`/`mus_*`/`amb_*`/`vo_*`). None has a real file (`EXPANSION_FILES = {}`). Only the 8 `sfx_spell_*` ids are triggered by any code. The `mus_*`/`amb_*` plans (music, ambience) have no consumer at all.
- Budget: `check-budgets.mjs` counts **every `.webm` directly in `dist/assets/audio`** as critical-path bytes (not recursive, so subfolders are excluded). Today that is 459,144 B, including the lazily loaded music (182 KB) and two unused files. The last recorded headroom is **5995 of 6144 KiB** (pepe class).
- `check-assets.mjs` fails any file under `public/assets` that is not in `IMPORTED.json`, `OWN`, or a few owned patterns. **New audio files added outside the import pipeline will fail `npm run check:assets`** unless the script is extended.

---

## 1. `src/audio/*`: what each file does

### 1.1 `AudioManager.ts` (106 lines)
- `SOUNDS` table (`:6-42`): 33 ids, each with a base `volume`. `SoundId = keyof typeof SOUNDS` (`:43`).
  - M0/M1: uiClick .5, uiHover .25, dodge .5, clash .6, hurt .6.
  - M1a: shieldBlock .6, shieldPerfect .75, shieldUp .45, boltCast .35, noMana .4, rugWhoosh .45, carpetWhoosh .55, lockBeep .35, stunCharge .7, bossSlam .7, pillarHit .65, roundLose .6.
  - M1b: boltHit .5, blastExplode .7.
  - M6: bossRoar .7, bossRise .6, victory .6, defeat .5, roundWin .55, spellLearned .55, ultReady .45, ticketPickup .4, lifePackPickup .45, fireBurn .4, stunHit .55, fizzle .4, pillarCrumble .55.
- `class AudioManager`:
  - `play(id, rate=1, volume=1): boolean` (`:58`) creates the Howl lazily, then calls `h.play()`, `h.rate(rate,n)` and `h.volume(SOUNDS[id].volume*volume*this.sfx,n)`. It is wrapped in try/catch and returns false on throw. There is no instance cap, no priority, no position and no pitch/gain jitter.
  - `preload(ids)` (`:72`) creates the Howls (Howl `preload:true`).
  - `howl(id)` (`:82`) uses `src: [${BASE}assets/audio/${id}.webm, .m4a]`.
  - `volume` (master) and `sfx` (effects) fields. `setMaster(v)` (`:91`) calls `Howler.volume(v)` only when the value changes. Its comment says that leaving master at 1 means the context is not created early. `setEffects(v)` (`:98`) sets `sfx`.
  - `gunshot(type, volume)` (`:103`) calls `playGunshot(type, sfx*volume)`. **It is unused**: App calls `playGunshot` directly.
- Callers: `src/app/App.ts:4` (`readonly audio = new AudioManager()`, `:189`), passed to `Polish` (`:352`) and `powerFeedback` (`:1919`). The types are imported by `Polish.ts:2`, `powerFeedback.ts:1`, `eventSounds.ts:3` and `expansionSounds.ts:4`.

### 1.2 `MusicDirector.ts` (125 lines): boss track only
- A single Howl, `assets/audio/musicBattle.{webm,m4a}`, `loop:true`. `LEVEL=0.6`, `FADE_IN_MS=1800`, `FADE_OUT_MS=2200`, `PHASE_RATE=0.04` (`:4-8`).
- `warm()` (`:48`) creates the Howl. `setFight(on)` (`:61`) is called every frame and acts only on a change: `begin()` fades in (and reuses a voice that is still fading out), `fadeOut()` fades out, then stops on the `fade` event.
- `phase(n)` (`:99`) changes **playback rate** to `1+(n-1)*0.04`, so it is pitched up and faster. There is no second track.
- `setVolume(v)` is the music slider. `setDuck(k)` is the menu duck (0.5 when paused). `stop()` is used on quit to the title.
- Visibility: the constructor adds a `visibilitychange` listener (`:29`). `setHidden` pauses or resumes the voice. A fight that starts while the tab is hidden stays paused (`:83`). Covered by `tests/audio/musicDirector.test.ts` (QA OW-020).
- Owned by `Polish` (`Polish.ts:53`). `begin()` calls `warm()` (`:89`). `frame()` calls `setFight(any boss in intro|fight)` (`:203-204`). The `bossPhase` event calls `phase()` (`:163`). `apply()` calls `setVolume` (`:80`). `mix()` calls `setDuck(paused?0.5:1)` (`:232`). `end()` calls `stop()` (`:99`).

### 1.3 `Ambience.ts` (269 lines): synthesised zone beds plus footsteps
- `BEDS: Record<ZoneId, Bed>` (`:21-29`): wind gain and low-pass cut, water, drone gain and Hz, `life[]` (birds/crickets/hawk/creak/owl/pebbles), interval `every`.
- `start()` (`:70`) needs `Howler.usingWebAudio && Howler.ctx`. It sets **`Howler.autoSuspend = false`** (`:74`), then builds the graph into `Howler.masterGain`:
  - a 4 s mono noise buffer looped through a LP filter into windGain (with an LFO gust at 0.11 Hz), and through a BP filter into waterGain;
  - a triangle drone into droneGain;
  - everything feeds `bus`. A separate `fx` gain carries the footsteps.
- `setZone(z)` (`:132`) blends with `setTargetAtTime` (τ 1.4 s). `setVolumes(amb, sfx)` (`:146`). `setDuck(k)` (`:155`).
- `applyBus()` (`:161`) sets the bus to 0 when `document.hidden`. The constructor adds a `visibilitychange` listener (`:66`).
- `frame(dt)` (`:169`) schedules random "life" one-shots through a `StereoPannerNode` with random pan ±0.8 (`:203`). This is the only panning in the game.
- `footstep(surface, loud)` (`:184`) plays a filtered noise burst, with cut by surface (stone 2600, dirt 1300, grass 800, ×0.85–1.15 jitter).
- Uses `Math.random` (allowed, since it is not sim code).
- Owned by `Polish` (`:54`). `begin()` calls `start()`. `frame()` calls `setZone(zoneAt(...))` every 0.5 s (`:205-209`) and `ambience.frame(dt)`. `footsteps()` calls `footstep(ZONE_SURFACE[zone], sprint?1:0.75)` with a stride of 1.9 m and a minimum speed of 1.2 m/s (`:215-227`). `mix()` sets the bed duck: 1 in play, 0.35 when paused, 0 at the title, ×0.45 during a boss fight (`:233-234`).

### 1.4 `gunSfx.ts` (179 lines): synthesised gun sounds (ported from Sproto Shooter)
- Oscillators and a 1 s noise buffer go straight to `Howler.masterGain` (`out()`, `:25`).
- `throttle(name,max,win)` (`:14`) uses `performance.now()`. It is the **only voice limiting** in the game: shot max 3 per 50 ms, reload 2/100 ms, empty 1/300 ms, crit 2/60 ms, hit 3/50 ms, grapple 2/100 ms, boom 3/80 ms.
- `jitter(x, 8%)` is used on some frequencies.
- `withAudio()` (`:74`) calls `ctx.resume()` if the context is suspended (`:78`). This is the only explicit resume in `src`.
- Exports: `playGunshot(type)` (mg, shotgun, sniper, handgun, machinepistol, bazooka, raygun, bigbullets, duckgun), `playReloadSfx(start|end)`, `playDryFireSfx`, `playCritSfx`, `playHitmarkerSfx`, `playGrappleSfx` (**unused**), `playExplosionSfx` (**unused**).
- Callers: `App.ts:1704-1739`, which loops over `sim.gunEvents`. The volume passed is `this.settings.sfxVolume`.

### 1.5 `eventSounds.ts` (127 lines)
- `EVENT_SOUNDS` (`:6`): stunHit, fireBurn, ticketPickup, roundWin, bossRoar, bossRise, defeat, victory, pillarCrumble. These are preloaded at `Polish.begin` (`:88`).
- `eventSound(e, audio, me)` (`:12`) supplies the sounds `App.present` leaves out. It is called first in `Polish.event` (`Polish.ts:123`). Full mapping in §2.2.

### 1.6 `expansionSounds.ts` (70 lines): part of the deferred `ExpansionPlaceholders` chunk
- `expansionSoundPlan(id, files=EXPANSION_FILES)` (`:25`) returns one of:
  - `{via:'file',base}`
  - `{via:'sfx',sound,rate,volume}`
  - `{via:'music',base:'audio/musicBattle',rate}`
  - `{via:'ambience',zone}`
- `playExpansionSound(audio,id,rate,volume)` (`:41`) plays a file or an sfx alias. **Music and ambience plans return false, and no caller handles them.**
- `playFile` (`:54`) caches Howls in a module `Map`. Its volume is `0.5*volume*audio.sfx`. Files are `assets/<base>.{webm,m4a}`.
- Re-exported by `src/render/ExpansionPlaceholders.ts:5`. The only caller is `Polish.ts:151` (`placeholders()?.playExpansionSound(audio, 'sfx_spell_'+e.fx)` on `spellFx`), so it is silent until the chunk has loaded.
- `tests/architecture-placeholders.test.ts:29` pins it inside the deferred chunk.

### 1.7 `zones.ts` (30 lines)
- `ZoneId` covers village, orchard, hill, millrun, thornwood, quarry and meadow. `Surface` is grass/dirt/stone. `ZONE_SURFACE` (`:9`).
- `zoneAt(x,z)` (`:14`) uses hard-coded Sproutvale rectangles and circles. Past 512 m it maps regions to the nearest valley zone: town→village, river/waterfalls→millrun, mountains→quarry, zen→orchard. **Other regions fall through to the Sproutvale rules**, so most expansion regions get meadow/thornwood/etc. beds.
- Callers: `Polish.ts:5,208`; `App.ts:6,2653` (feedback-note context). This is not the same as `src/content/world/zones.ts` `zoneAt` (overworld/pacha/rootdeep).

### 1.8 Settings, persistence, context start, visibility
- **Settings:** `src/ui/settings.ts` stores everything under one localStorage key, **`sow.settings`** (`:28`), as JSON. Fields `masterVolume` (default 1), `musicVolume` (.7), `sfxVolume` (1) and `ambienceVolume` (.7) are clamped 0..1 (`:57-60`). The UI rows are in the Audio group, `src/ui/settingsRows.ts:83-86` (Master volume, Music, Effects, Ambience). **There is no mute toggle and no UI or voice slider**; UI sounds follow Effects.
- **Applying them:** `App.applySettings` (`App.ts:522-530`) calls `Polish.apply` (`Polish.ts:72-82`):
  - master → `Howler.volume`
  - sfx → `AudioManager.sfx` and the Ambience fx gain
  - music → `MusicDirector`
  - ambience → the Ambience bus
- **AudioContext:** Howler creates it lazily on the first `new Howl` (`AudioManager.preload(COMBAT_SOUNDS)` at entering play, `App.ts:817`, or the first menu `uiHover`/`uiClick`). Howler's auto-unlock listens only to `touchstart`/`touchend`/`click`/`keydown` (`node_modules/howler/dist/howler.js:409-412`). **Gamepad input is not a user gesture**, so a pad-only session may keep a suspended context. Only `gunSfx.withAudio` calls `ctx.resume()`. This needs a browser check, because "gamepad is first-class" is a repo rule.
- **Visibility:** MusicDirector pauses its voice and Ambience zeroes its bus. Howler one-shots, gunSfx and Ambience fx are not handled, but no frames run in a hidden tab, so new one-shots are unlikely. The context is never suspended on hide.
- **Pause:** `Polish.mix` sets music ×0.5 and beds ×0.35. SFX are not ducked. The feedback window calls `mix('paused')` (`App.ts:2640`).

---

## 2. Every call site (file:line → SoundId(rate, vol) ← event)

Event dispatch, `App.afterTick` (`App.ts:1676-1680`): for each `view.events`, `present()` → `presentBoss()` → `polish.event()`, and `polish.event` calls `eventSound()` first. Several events therefore sound in **two places at once** (marked ★). `present` falls through `default` → `presentSpell` → `default` → `presentRpg`. `presentRpg` only handles events whose `entity === me`.

### 2.1 `src/app/App.ts`

| line | sound | event / condition |
|---|---|---|
| 437 | uiHover | menu nav move (`nav.onMove`) |
| 439 | uiClick | menu confirm |
| 442 | uiClick(.8,.7) | menu back |
| 817 | preload COMBAT_SOUNDS (`:126-129`: clash, hurt, dodge, shieldBlock, shieldPerfect, shieldUp, rugWhoosh, carpetWhoosh, pillarHit, lockBeep, stunCharge, bossSlam, boltCast, boltHit, blastExplode, noMana) | entering play |
| 1352 | bossSlam(.5,.35) | the far-off drake flyover cry (`world.flyover.takeCry()`), per frame |
| 1379 | bossSlam(.7) | ★`bossIntro` (presentBoss) |
| 1385 | bossSlam(.6) | ★`bossPhase` |
| 1391 | pillarHit(.5 pillar / .65) | `bossImpact` |
| 1400 | bossSlam(.5) | ★`bossDefeated` |
| 1406 | pillarHit(.9) | `rockLand` |
| 1412 | bossSlam(1.3,.7) | `gateOpened` |
| 1417 | stunCharge(.8) | ★`telegraph` when the move is charge/dive/burrow-rise (stacks with 1844 if also unblockable) |
| 1708 | playGunshot(type) | gunEvent `fired` (any entity, no distance falloff) |
| 1726/1727 | playCritSfx / playHitmarkerSfx | gunEvent `hit` (crit / normal) |
| 1733 | playDryFireSfx | gunEvent `dryFire` |
| 1735/1738 | playReloadSfx start/end | gunEvent `reloadStarted` / `reloadCompleted` |
| 1752 | rugWhoosh(.8) | `mount` start/dismount (me) |
| 1765 | carpetWhoosh / rugWhoosh (.94–1.06) | `swing` by me, heavy / light |
| 1771 | bossSlam | `swing` by enemy with an unblockable move |
| 1772 | rugWhoosh(.72 brute / .86) | `swing` by enemy |
| 1780 | shieldBlock(.95–1.05) | `block` |
| 1781 | clash(.6) | `block` guardBreak |
| 1801-1802 | shieldPerfect(1.1) + clash(1.9,.9) | `parry` |
| 1817 | shieldUp(1.35,.8) | `dodgePerfect` |
| 1822 | dodge(.95–1.05) | `dodge` (anyone) |
| 1835 | noMana(1.2,.7) | `noStamina` (me) |
| 1840 | pillarHit(.6) | ★`stagger` (not me, not parried) |
| 1844 | stunCharge | ★`telegraph` unblockable |
| 1850 | boltCast(.85 arcane / 1.6, .6) | `fire`: an enemy projectile (spells skip it) |
| 1858 | pillarHit(.75) | ★`death` of a non-player |
| 1919 | powerFeedback(...) | `power` (see 2.3) |
| 1923 | bossSlam(1.15,.8) | `plunge` |
| 1950 | shieldUp(1.7,.7) | `castStart` woven (me) |
| 1958 | shieldUp(1.1+frac,.6) | `boltCharge` (me) |
| 1963-1965 | boltCast (1/1.15 woven; .62,1.2 blast; 1.45,.9 snare) | `cast` bolt/blast/staticSnare. Other spells are silent here. |
| 1972 | noMana | `noMana` (me) |
| 1979 | uiHover(.7,.8) | `cooldown` (me) |
| 1985 | blastExplode(.95–1.05) | `explode` |
| 1995-1996 | shieldPerfect(.6) + shieldBlock(1.5,.6) | `nova` |
| 2005-2006 | boltHit(1.5) + boltCast(1.9,.6) | `zap` |
| 2018 | shieldBlock(.55) | `frozen` |
| 2028 | clash(1.35,.8) | `interrupt` |
| 2033 | shieldUp(1.6,.6) | `blink` |
| 2039 | shieldUp(.8) | `wave` |
| 2044 | shieldPerfect(1.2) | `waveClear` |
| 2069 | shieldPerfect(1.3) | ★`levelUp` (me) |
| 2076 | victory(.55) | ★`itemGained`, an epic keepsake |
| 2090 | uiClick(.8) | `bought` |
| 2100 | noMana(1.1,.6) | `refused` |
| 2103 | shieldUp(.7,.6) | ★`drink` |
| 2106 | uiHover(.8 heart / 1.5) | `pickup` |
| 2109 | shieldBlock(.6) | `interact` chest |
| 2141 | shieldPerfect(.8) | `shrineRest` |
| 2149 | shieldUp(1.1) | `questStarted` |
| 2155 | uiClick(1.3) | `questStep` |
| 2161 | shieldPerfect(1.1) | `questComplete` |
| 2175 | uiClick(1.1) | `skillSpent` / `skillsReset` / `spellEquipped` |
| 2219 | hurt(1) or boltHit / pillarHit / clash (rate .7 resist, 1.12 weak, 1.2 crit, else .95–1.05; vol .35 for soft DoT) | ★`hit` (presentHit). Logs `qa('sound')`, which the smoke test asserts (`tests/e2e/smoke.mjs:363-365`). |

### 2.2 `src/audio/eventSounds.ts` (called from `Polish.event`, so for every event)

| line | sound | event / condition |
|---|---|---|
| 19-20 | bossSlam(1.25,.8) + stunHit(.7) | ★`hit` by me, strike breakCrit |
| 22-23 | pillarHit(1.3,.8) + stunHit(1.2,.7) | ★`hit` by me, backstab |
| 24 | shieldPerfect(1.5,.35) | ★`hit` by me, crit |
| 27 | dodge(1.35,.35) | `jump` (me) |
| 30 | pillarHit(1.5, ≤.6) | `land` (me, fallSpeed>2.5) |
| 33 | shieldUp(.85,.3) | `castStart` not woven (me) |
| 36 | stunHit(1 / .8, 1 / .7) | ★`stagger` (me / other) |
| 39-41 | fireBurn(.95–1.05) / shieldBlock(1.7,.35) chill / stunHit(1.4,.5) other | `status` |
| 44 | shieldUp(1.5,.6) | `cleanse` (me) |
| 47 | lockBeep(.7,.6) | `lock` released (me) |
| 50/51 | defeat(1,.8) / pillarCrumble(1.1–1.3,.45) | ★`death` me / other |
| 54 | bossRise(1.25,.45) | `respawn` (me) |
| 57 | roundWin | ★`levelUp` (me) |
| 60 | ticketPickup | ★`itemGained` (me, every item) |
| 63 | shieldUp(1.25,.5) | `equip` (me) |
| 66 | spellLearned | `spellLearned` (me) |
| 69 | ultReady | `perk` (me) |
| 72 | ultReady(1.2,.6) | `skillPoints` (me) |
| 75 | lifePackPickup(1,.7) | ★`drink` (me) |
| 78 | uiHover(.9,.7) | `talk` (me) |
| 81 | uiClick(.85,.5) | `dialogueEnd` (me) |
| 84 | uiHover(1.3,.8) | `questProgress` (me) |
| 88/89/90 | shieldUp(.6,.6) / uiClick(1,.4) / uiClick(.7,.6) | `interact` shrine / npc / object (me) |
| 93 | bossRoar | ★`bossIntro` |
| 96 | bossRise | ★`bossPhase` |
| 100/101 | bossRise(.8,.8) / bossRoar(1.5,.9) | `edgeWarden` strike / burn |
| 104 | bossRoar(1.6,.55) | `cue` horn |
| 105 | shieldPerfect(1.8,.7) | `cue` bell |
| 106 | stunCharge(.55+frac*1.1, .2+frac*.35) | `cue` whine |
| 107 | bossRoar(1 / .55, .8 / .45) | `cue` roar / distantRoar |
| 108 | shieldPerfect(2.1,.85) | `cue` coinRing |
| 109 | pillarHit(1.4,.45) | `cue` crack |
| 110 | fireBurn(1.3,.4) | `cue` sizzle |
| 111 | shieldUp(.5+frac, .15+frac*.35) | `cue` hum |
| 113-114 | shieldUp(.7,.45) + shieldPerfect(1.2,.35) | `cue` chord |
| 115 | pillarHit(.45,.35) | `cue` tremor |
| 116 | ticketPickup(.8,.7) | `cue` sealDrop |
| 119 | bossRoar(1.25,.7) | `bossSummon` |
| 122 | victory | ★`bossDefeated` |

### 2.3 `src/app/powerFeedback.ts` (`power` event, by `e.fx`)

| fx | sounds (lines) |
|---|---|
| ward | shieldUp(1.3) (`:21`) |
| wardReflect | shieldPerfect(1.2) (`:25`) |
| wardBlock | shieldBlock(1.3) (`:32`) |
| snareRoot | boltHit(1.6) + stunCharge(1.7,.45) (`:36-37`) |
| swarm | shieldUp(1.75,.8) (`:40`) |
| wall | pillarHit(.7) + rugWhoosh(.6) (`:44-45`) |
| wallStun | bossSlam(1.15) + pillarHit(.8) (`:52-53`) |
| wallEnd | rugWhoosh(.5,.5) (`:58`) |
| vine | rugWhoosh(1.45) + boltHit(.75,.7) (`:61-62`) |
| bloom | shieldPerfect(1.5,.6) (`:66`) |
| emberStart | blastExplode(1.5,.5) (`:70`) |
| emberPulse | carpetWhoosh(.7,.4) (`:74`) |
| surgeReady | shieldPerfect(1.35,.8), mine only (`:79`) |
| surge | blastExplode(.7) + bossSlam(1.25,.8) (`:84-85`) |

### 2.4 `src/app/Polish.ts`
- `:88` preload EVENT_SOUNDS. `:89` `music.warm()`. `:90` `ambience.start()`.
- `:151` `playExpansionSound('sfx_spell_'+fx)` on `spellFx` (Pacha spells).
- `:163` `music.phase` on `bossPhase`. `:204` `music.setFight`.
- `:209` `ambience.setZone`. `:211` `ambience.frame`. `:226` `ambience.footstep`.
- `:232-234` duck.
- No `src/render` or `src/ui` file plays audio directly. `src/render/ExpansionPlaceholders.ts:5` only re-exports.

### 2.5 Reuse of stand-ins

| SoundId | distinct meanings (approx.) |
|---|---|
| shieldUp | ≥15: perfect dodge, woven cast, non-woven cast, bolt charge, blink, wave start, drink, quest start, equip, cleanse, shrine interact, cue hum, cue chord, ward, swarm, plus 4 expansion aliases |
| shieldPerfect | ≥13: parry, nova, wave clear, level up, shrine rest, quest done, crit hit, cue bell, cue coinRing, cue chord, wardReflect, bloom, surgeReady, plus 4 expansion aliases |
| pillarHit | ≥11: heavy hit, boss impact, rock land, enemy stagger, enemy death, backstab, landing, cue crack, cue tremor, wall, wallStun |
| bossSlam | ≥10: boss intro, boss phase, boss defeated, gate opened, plunge, unblockable enemy swing, drake cry, breakCrit, wallStun, surge, plus `sfx_thunder` |
| uiClick / uiHover | menus, bought, quest step, skill or spell slot, dialogue end, npc/object interact, talk, quest progress, cooldown, pickup, plus 5 animal and spell aliases |
| bossRoar | boss intro, horn, roar, distant roar, summon, edge-warden burn, plus `sfx_animal_moo` |
| stunHit / stunCharge | stagger, status, breakCrit, backstab / telegraph, whine, snare, plus eagle/gull |
| rugWhoosh / carpetWhoosh | swings, mount, wall, vine, emberPulse, bats, splash |
| boltCast | all player spells (bolt, blast, snare), enemy projectiles, zap |
| never played | **fizzle**, **roundLose** (shipped, and counted in budgets) |

Silent events, with no sound anywhere: `mountFlight`, `spawn`, `outOfReach`, `statusEnd`, `totemPlaced`, `relicEquipped`, `totemEquipped`, `currency`, `jetPart`, `mountCall`, `portalTravel`, `travel`, `phoneOpen`, `godMode`, `trigger`, `notice`, `bark`, `npcBark`, `dreamStart`, `dreamEnd`, `masteryRank`, `spellAttuned`, `xp`, `edgeWarden` appear/leave, `cue` react/beanstalkReveal, `mount` seated/off. The `cast` event is also silent for spells other than bolt, blast and staticSnare. All `DungeonEvent`s are silent (see §7).

---

## 3. Expansion audio ids (`src/content/expansionAssets.ts`, `src/assets/expansionFiles.ts`)

- The `SoundPlaceholder` type (`expansionAssets.ts:80-83`) is `sfx` (ShippedSound, rate, volume), `music` (track `'musicBattle'`, rate) or `ambience` (bed: AmbienceBed). `ShippedSound` (`:70-74`) mirrors `SoundId`, and `AmbienceBed` (`:77`) mirrors `ZoneId`. Both are compile-time checked in `expansionSounds.ts:14-15`.
- `EXPANSION_FILES` (`src/assets/expansionFiles.ts:11`) is **`{}`, so no audio id has a real file**. A real file would be a line like `sfx_x: 'audio/<path-no-ext>'` resolving to `public/assets/<path>.{webm,m4a}`, played at `0.5*vol*sfx`.

| id | § | placeholder | triggered by code? |
|---|---|---|---|
| sfx_sleep | 10.1 | sfx shieldUp ×0.6, vol .6 | no |
| sfx_wake | 10.1 | sfx shieldUp ×1.5, vol .7 | no |
| sfx_warded_thud | 10.1 | sfx shieldBlock ×0.8 | no |
| mus_dream | 10.1 | **ambience** meadow | no (no music/ambience consumer) |
| sfx_dreamgate | 10.2 | sfx shieldPerfect ×0.55, vol .8 | no |
| sfx_bell_true | 10.3 | sfx shieldPerfect ×1.2 | no |
| sfx_thunder | 10.4 | sfx bossSlam ×0.55, vol .9 | no |
| sfx_rain | 10.4 | **ambience** millrun | no |
| sfx_singing_ice | 10.6 | sfx shieldPerfect ×1.6, vol .7 | no |
| mus_pacha | 10.7 | **ambience** orchard | no |
| mus_pacha_combat | 10.7 | music musicBattle ×0.92 | no |
| mus_unsung | 10.7 | music musicBattle ×0.85 | no |
| mus_old_song | 10.7 | sfx spellLearned ×0.7 | no |
| amb_pacha | 10.7 | ambience hill | no |
| sfx_spell_ice_lance | 10.7 | sfx boltCast ×1.2 | **yes** (`spellFx`, `Polish.ts:151`) |
| sfx_spell_emberfall | 10.7 | sfx fireBurn ×0.9 | yes |
| sfx_spell_thunderclap | 10.7 | sfx blastExplode ×1.3 | yes |
| sfx_spell_moonstep | 10.7 | sfx dodge ×1.4 | yes |
| sfx_spell_petal_ward | 10.7 | sfx shieldUp ×1.1 | yes |
| sfx_spell_arcane_orb | 10.7 | sfx boltCast ×0.7 | yes |
| sfx_spell_mote_familiar | 10.7 | sfx uiHover ×1.6 | yes |
| sfx_spell_starfall | 10.7 | sfx blastExplode ×0.8 | yes |
| vo_grand_wizard | 10.7 | sfx uiHover ×0.7 | no |
| sfx_song_fragment_1…6 | 10.8 | sfx spellLearned ×(0.83, 0.91, 0.99, 1.07, 1.15, 1.23), vol .7 | no |
| sfx_fiddle_busk | 10.8 | sfx ultReady ×0.9, vol .6 | no |
| amb_crowd_market | 10.8 | ambience village | no |
| amb_crowd_temple | 10.8 | ambience orchard | no |
| amb_crowd_camp | 10.8 | ambience quarry | no |
| sfx_animal_cluck | 10.8 | uiHover ×1.8, vol .5 | no |
| sfx_animal_moo | 10.8 | bossRoar ×1.9, .5 | no |
| sfx_animal_bleat | 10.8 | uiHover ×1.3, .5 | no |
| sfx_animal_quack | 10.8 | lockBeep ×0.6, .5 | no |
| sfx_animal_caw | 10.8 | stunHit ×1.8, .5 | no |
| sfx_animal_croak | 10.8 | lockBeep ×0.4, .5 | no |
| sfx_animal_marmot_whistle | 10.8 | lockBeep ×1.6, .5 | no |
| sfx_animal_eagle_cry | 10.8 | stunCharge ×1.8, .5 | no |
| sfx_animal_gull | 10.8 | stunCharge ×1.6, .5 | no |
| sfx_animal_bats | 10.8 | rugWhoosh ×1.6, .5 | no |
| sfx_animal_splash | 10.8 | carpetWhoosh ×0.7, .5 | no |

Counts:
- **44 audio ids** (kind A), out of 220 expansion assets in total (I 94, P 53, V 28, A 44, U 1). Measured with `expansionCounts()`.
- By prefix: 34 `sfx_*`, 5 `mus_*`, 4 `amb_*`, 1 `vo_*`.
- By placeholder route: 35 sfx alias, 2 music alias (`mus_pacha_combat`, `mus_unsung`), 7 ambience alias (`mus_dream`, `sfx_rain`, `mus_pacha`, `amb_pacha`, `amb_crowd_market`, `amb_crowd_temple`, `amb_crowd_camp`).
- 0 real files. 8 triggered (the spells). 36 have no trigger in code.
- Naming quirks: `sfx_rain` is an ambience bed; `mus_dream` and `mus_pacha` route to ambience beds; `mus_old_song` is a one-shot.
- Tests:
  - `tests/content/expansionAssets.test.ts:77-84` asserts every sfx/music placeholder base exists as `public/assets/audio/<base>.webm`.
  - `tests/render/expansionPlaceholders.test.ts:221-233` asserts every A id has a plan, plus `file` override behaviour (it uses `audio/expansion/bell_true` as the example path).

---

## 4. File measurements (`process-audio.mjs --check`, .webm only; musicBattle as `--kind music`)

All files are **mono, 48 kHz**, Opus 64k (`.m4a` is AAC ~80k mono). LUFS −70 means the file is shorter than the 400 ms gating block, so integrated loudness cannot be measured. "Clip risk" means sample peak > −0.5 dBFS.

| file | dur s | bytes | LUFS-I | TP dBTP | sample pk | lead sil | problems |
|---|---|---|---|---|---|---|---|
| blastExplode | 1.108 | 9164 | −10.3 | **+0.5** | 0.0 | 0 | TP over; clip |
| boltCast | 0.168 | 2103 | n/a | −0.4 | −0.6 | 0 | TP > −1 (script ok) |
| boltHit | 0.258 | 2691 | n/a | **+2.0** | 0.0 | 0 | TP over; clip |
| bossRise | 1.608 | 15262 | −10.9 | −0.1 | −0.2 | 0 | TP; clip |
| bossRoar | 1.808 | 15353 | −7.6 | **+0.6** | 0.0 | 0 | TP over; clip; very loud |
| bossSlam | 1.608 | 13430 | −13.7 | −0.2 | −0.2 | 0 | TP; clip |
| carpetWhoosh | 0.908 | 8955 | −11.7 | −0.1 | −0.1 | 0 | TP; clip |
| clash | 0.608 | 4663 | −12.0 | **+2.0** | 0.0 | 0 | TP over; clip |
| defeat | 2.208 | 21666 | −15.2 | −1.1 | −1.1 | 0 | – |
| dodge | 0.308 | 3633 | n/a | −0.2 | −0.3 | 0 | TP; clip |
| fireBurn | 0.358 | 3542 | n/a | −0.8 | −0.8 | 0 | – |
| fizzle | 0.228 | 2428 | n/a | −0.6 | −0.9 | 0 | unused |
| hurt | 0.288 | 2861 | n/a | −0.4 | −0.4 | 0 | clip risk |
| lifePackPickup | 1.208 | 11317 | −14.6 | −0.7 | −0.8 | 0 | – |
| lockBeep | 0.758 | 9253 | −10.1 | −0.4 | −0.4 | 0 | clip risk |
| **musicBattle** | 16.258 | 181819 | **−23.7** | −2.8 | −2.8 | 0 | 7.7 LU under the −16 target; **mono**; **0.28 s trailing silence** (15.978–16.257 s), so `--loop` reports a seam jump of 81.9 dB and there is a gap at every loop; only a 16 s loop |
| noMana | 0.208 | 2489 | n/a | −1.1 | −1.1 | 0 | – |
| pillarCrumble | 1.608 | 13975 | −19.2 | −1.1 | −1.1 | 0 | – |
| pillarHit | 0.258 | 2527 | n/a | **+0.1** | 0.0 | 0 | TP over; clip |
| roundLose | 1.008 | 10467 | −14.9 | −0.4 | −0.4 | 0 | clip risk; unused |
| roundWin | 0.908 | 9922 | −14.4 | −1.1 | −1.1 | 0 | – |
| rugWhoosh | 0.428 | 4765 | −12.6 | −0.4 | −0.5 | 0 | – |
| shieldBlock | 0.458 | 5298 | −20.2 | −1.0 | −1.1 | 0 | – |
| shieldPerfect | 0.908 | 9993 | −18.5 | −0.4 | −0.4 | 0 | clip risk |
| shieldUp | 0.558 | 5930 | −16.5 | −1.0 | −1.0 | 0 | – |
| spellLearned | 2.208 | 22935 | −15.4 | −0.9 | −1.0 | 0 | – |
| stunCharge | 0.248 | 3290 | n/a | −0.7 | −0.7 | 0 | – |
| stunHit | 0.608 | 5957 | −18.0 | **+0.4** | 0.0 | 0 | TP over; clip |
| ticketPickup | 1.408 | 17772 | −14.1 | −0.9 | −1.0 | 0 | – |
| uiClick | 0.098 | 1935 | n/a | −0.7 | −0.7 | 0 | hotter than the UI −3 dBFS target |
| uiHover | 0.058 | 1308 | n/a | −1.0 | −1.0 | 0 | hotter than the UI −3 dBFS target |
| ultReady | 0.708 | 8571 | −14.0 | −0.9 | −0.9 | 0 | – |
| victory | 2.208 | 23870 | −16.5 | −1.0 | −1.0 | 0 | – |

- Summary: 10 files fail the script's TP check (> −1 dBTP): blastExplode, boltHit, bossRise, bossRoar, bossSlam, carpetWhoosh, clash, dodge, pillarHit, stunHit. 6 of those have true-peak overs above 0 dBTP: boltHit +2.0, clash +2.0, bossRoar +0.6, blastExplode +0.5, stunHit +0.4, pillarHit +0.1.
- 14 files have a sample peak > −0.5 dBFS. These are peak-normalised placeholders, and stacking them with no limiter will clip.
- No leading silence anywhere (all 0 ms).
- Too quiet: only musicBattle (−23.7 LUFS). Among sfx, shieldBlock (−20.2) and pillarCrumble (−19.2) are on the soft side next to bossRoar (−7.6), a 12 dB spread.
- Totals: .webm 459,144 B; .m4a 453,367 B.
- Raw output: `/private/tmp/claude-501/s/826082576411/scratchpad/measure.jsonl`.

---

## 5. Gaps against AUDIO_SPEC §3–§5

| spec item | status in repo |
|---|---|
| Buses music/ambience/sfx/ui/voice, each with a gain | **Missing.** There is Howler master (`Howler.volume`), per-Howl volume × `AudioManager.sfx`, Howl volume in MusicDirector, and the Ambience `bus` and `fx` gains. UI uses the sfx slider. No voice. No sfx sub-groups (player/enemy/boss/world). |
| Sliders persisted (master, music, sfx, +voice) | Partly: master, music, sfx and ambience are in `sow.settings`. No voice or UI slider. |
| Mute toggle | **Missing** (spec says "remains"; there never was one). |
| Ducking (music −6 dB under voice, −4 dB / 250 ms under impacts; 30/300 ms) | **Missing.** Only state multipliers: pause gives music ×0.5 and beds ×0.35; a boss fight gives beds ×0.45; the title gives beds 0. |
| Master limiter (DynamicsCompressor −6 dB, 8:1) | **Missing.** Everything goes `Howler.masterGain → destination`, and hot placeholder peaks stack. |
| One AudioContext, resumed on first gesture, iOS suspended | There is one context (Howler's). Only Howler's built-in unlock (touch/click/keydown) runs, and **gamepad-only play may never unlock it**. Only `gunSfx` calls `resume()`. |
| Decode once, scope preload/unload (`boot`, `level:<id>`, `boss:<id>`) | Partial and ad-hoc: Howls are cached forever. Preloading happens at play start: COMBAT_SOUNDS (`App.ts:817`), EVENT_SOUNDS (`Polish.ts:88`) and `music.warm()`. **No scopes and no unloading.** Expansion `playFile` Howls are also cached forever. |
| Voice limits (max 4/sound, per-bus cap, priority, steal-oldest) | **Missing** for Howler sounds: unbounded `h.play()`. Only gunSfx has time-window throttles. |
| Variation (round-robin variants, ±3%/±6% pitch, ±1.5 dB gain) | **Missing** as a system. All sounds have 1 variant. Some calls hand-roll rate jitter (swing, block, dodge, explode, hit, fireBurn, pillarCrumble). Gain jitter: none. |
| Spatial (PannerNode/HRTF, distance rolloff) | **Missing.** No `Howl.pos()`, `Howler.pos()`, `orientation` or `stereo` calls in `src`. Enemy swings, blocks, gunshots and deaths across the field play at full level, centred. The only panning is the random ±0.8 `StereoPannerNode` on ambient "life" chirps. The game is 3D, so the spec asks for Panner nodes. Note: Howler 2.2.4's `dist/howler.js` already bundles the spatial plugin. |
| Tab hidden: suspend or duck | Partial: music pauses and the ambience bus goes to 0. The context is not suspended, and one-shots and gun synth are not handled. |
| Fallback: missing id → legacy or silent no-op, logged once | `play()` swallows throws. Howler load errors are silent (no `onloaderror`, no dev log). The expansion ids fall back to aliases, which is good. |
| Music states: menu, explore, combat, boss_intro, boss_p1, boss_p2, low_health, victory, defeat | **Only "boss fight on/off".** No menu, explore or combat music. No boss intro dip or sting sequencing (the `bossIntro` sound is bossSlam + bossRoar, while the music just fades in over 1.8 s). The phase change is a +4% rate bump, not a crossfade to an intense theme. Victory and defeat are one-shots on the sfx path (`victory` on bossDefeated, `defeat` on own death) and do not duck the music, which just fades over 2.2 s. |
| Quantised transitions / tempo metadata | **Missing.** No bpm metadata; fixed 1.8 s / 2.2 s fades. |
| Low-health (<25%) music LP 1.2 kHz + heartbeat | **Missing.** No filter node on music, no heartbeat. |
| Final blow near-silence, then death SFX + victory sting | **Missing.** |
| Stingers on the music bus (level start, checkpoint, victory, defeat, record) | **Missing.** `victory`, `defeat`, `roundWin`, `spellLearned` and `ultReady` are sfx one-shots. Dungeon checkpoint, encounter and cleared events are silent. |
| Per-level ambience and music identity | Ambience: 7 synthesised Sproutvale beds; other regions are mapped to the nearest bed (`zones.ts:16-22`) or fall through. No recorded beds, no 3D emitters, no per-region music. The expansion `mus_*`/`amb_*` ids exist but nothing plays them. |
| Manifest (`sound_manifest.json`) | **None.** The ids are in TS (`AudioManager.SOUNDS`, `expansionAssets.ts`). |
| Spec file naming (`sfx_…`, snake_case) / folder | Existing files are camelCase in a flat `public/assets/audio/`. The expansion ids already follow the spec naming. |

---

## 6. Size and transfer budgets; asset tracking; tests

### 6.1 `scripts/check-budgets.mjs`
- `:61-62`: `critical.push(...fs.readdirSync(path.join(DIST,'assets/audio')).filter(f => f.endsWith('.webm')).map(f => 'assets/audio/'+f))`.
  - **Every `.webm` directly in `dist/assets/audio`** counts as critical-to-playable, at raw size (`size()`, no gzip).
  - `readdirSync` is not recursive, so **files in subfolders (`dist/assets/audio/<sub>/x.webm`) are excluded**. A directory whose name ends in `.webm` would break `statSync`-based size, but that is not a real risk.
  - `.m4a` files are never counted.
- The count includes `musicBattle.webm` (181,819 B, loaded lazily via `warm()` at play start, but not needed to reach playable) and the unused `fizzle`/`roundLose` (12,895 B). Today's total is 459,144 B (~448 KiB).
- The budget line is `critical to playable (<class>)` ≤ 6 MiB (6144 KiB), checked per class (`:118-123`). The last recorded figure is **pepe 5995 / 6144 KiB, about 149 KiB of headroom** (`docs/qa/2026-12-13-gameplay-qa-fix-verification.md:203`). Adding even one more top-level .webm music track (~180 KB at the current rate) would fail it.
- Practical routes:
  - put new or lazy audio in subfolders (e.g. `assets/audio/music/`, `assets/audio/sfx/`), which the script already ignores; or
  - change the script to count only `COMBAT_SOUNDS` + `EVENT_SOUNDS`, plus a separate audio allowance. Under spec §2.3 this must be documented with the old and new numbers.
- There is no other audio rule in check-budgets. JS chunk budgets: placeholders ≤ 16 KiB gzip (`expansionSounds.ts` is inside the chunk).

### 6.2 `scripts/check-assets.mjs`
- `:97-99`: every file under `public/assets` (recursive `walk`, skipping dotfiles) must be one of the following, else it is reported as `… is not tracked in IMPORTED.json` and the check exits 1:
  - in `IMPORTED.json` `files`,
  - in the `OWN` set (`:66`; no audio there),
  - a life model, an owned LOD1, a keepsake icon (`icons/keepsakes/*.png|svg`), or an env/greybox prop.
- **No rule on audio formats or names** beyond tracking: no extension, loudness or naming check.
- **Adding generated audio under `public/assets/audio/**` without registering it fails `npm run check:assets`.** Options:
  - extend `OWN` or add an `ownedAudio(rel)` predicate (as for keepsake icons) that keys off a committed generation record or manifest; or
  - add an entry to `IMPORTED.json`. But that file is generated (`npm run import:assets`), and AGENTS.md says it must not be hand-edited.
- `tools/import-sibling-assets.mjs`:
  - `:161-171` lists 33 sounds from `DUEL = 'sproto-duel'` (`:46`), path `public/assets/audio/placeholder/<id>.wav`: 19 for M0/M1 and 14 for M6, including musicBattle.
  - `:511-530` transcodes with ffmpeg: `.webm` `libopus 64k`, `.m4a` `aac 80k`, **`-ac 1` (mono, including the music)**.
  - It skips existing files unless forced. `IMPORTED.json` records repo, path, commit `555062752f61…` and `sourceSha256` for all 66 audio files.
  - The source folder is literally named "placeholder", so **all current audio is placeholder per its own source**.

### 6.3 Tests touching audio (`grep -ril audio tests`)
- `tests/audio/musicDirector.test.ts`: 3 tests with mocked Howler (hidden-tab pause/resume, no fight, start while hidden).
- `tests/render/expansionPlaceholders.test.ts:221-233`: sound plans; `playExpansionSound` calls `audio.play`.
- `tests/content/expansionAssets.test.ts:77-84`: every borrowed sound base exists as `.webm`.
- `tests/architecture-placeholders.test.ts:29`: `audio/expansionSounds.ts` must stay in the deferred chunk.
- `tests/architecture.test.ts:115-117` and `tests/sim/m3-architecture.test.ts:17`: the sim must not import `audio/`.
- `tests/e2e/smoke.mjs:363-365`: every `hit` must log a `sound` QA stamp on its frame (from `presentHit`'s `audio.play` return value). Any refactor must keep `play()` returning true synchronously. `:138` covers the Audio settings tab.
- `tests/e2e/moonlit-menus.mjs:47-49`: the Audio settings group exists.

---

## 7. `src/sim/events.ts`: the full `SimEvent` union (`:17-164`)

Shared types:
- `MeleeStrike = 'breakCrit'|'backstab'` (`:9`).
- `PowerFxId` = ward | wardReflect | wardBlock | snareRoot | swarm | wall | wallStun | wallEnd | vine | bloom | emberStart | emberPulse | surgeReady | surge (`:12-14`).

"Sound now" is where it currently plays (A = App.ts, E = eventSounds, P = powerFeedback, Po = Polish). "—" means silent.

| # | type | fields | sound now |
|---|---|---|---|
| 1 | jump | entity | E (me) |
| 2 | mountFlight | entity, mount, phase: takeoff/landed/dropped | — |
| 3 | land | entity, fallSpeed, pos | E (me, >2.5) |
| 4 | spawn | entity | — |
| 5 | swing | entity, move, heavy | A |
| 6 | hit | attacker, target, move, damage, kind: DamageKind, affinity: Affinity, elemental?, warded?: true, crit, heavy, pos, hitstop, reflected?, sourceMove?, weakSpot?, strike?: MeleeStrike | A presentHit + E |
| 7 | block | attacker, target, damage, guardBreak, pos | A |
| 8 | parry | attacker, target, projectile: bool, pos, stun? | A |
| 9 | dodgePerfect | entity, attacker | A |
| 10 | dodge | entity | A |
| 11 | outOfReach | attacker, target, pos | — (toast and "far" number) |
| 12 | noStamina | entity | A |
| 13 | stagger | entity, ticks, reason?: 'parried' | A + E |
| 14 | telegraph | entity, move, ticks, unblockable, decal?: circle/jagged, at?, radius? | A (unblockable; charge/dive/burrow) |
| 15 | fire | entity, projectile | A (non-spell projectiles) |
| 16 | death | entity, killer \| null | A + E |
| 17 | respawn | entity | E (me) |
| 18 | lock | entity, target \| null | A (lock) / E (unlock) |
| 19 | castStart | entity, spell: SpellId, release, woven | A (woven) / E (not woven) |
| 20 | cast | entity, spell, woven | A (bolt, blast, staticSnare only) |
| 21 | noMana | entity, spell | A |
| 22 | cooldown | entity, spell | A |
| 23 | explode | entity, spell \| null, pos, radius | A |
| 24 | nova | entity, pos, radius | A |
| 25 | zap | entity, points: Vec3[], targets: EntityId[] | A |
| 26 | power | fx: PowerFxId, entity, pos, to?, target?, radius? | P |
| 27 | status | entity, status: StatusId, stacks, affinity | E |
| 28 | statusEnd | entity, status | — |
| 29 | frozen | entity, ticks | A |
| 30 | interrupt | entity, by | A |
| 31 | blink | entity, from, to | A |
| 32 | spellFx | fx: string, entity, pos, radius? | Po (`sfx_spell_<fx>`) |
| 33 | boltCharge | entity, frac 0..1 | A |
| 34 | plunge | entity, pos, radius, hits | A |
| 35 | wave | wave, loop, enemies | A |
| 36 | waveClear | wave | A |
| 37 | xp | entity, amount, total | — |
| 38 | levelUp | entity, level, points | A + E |
| 39 | itemGained | entity, item, count, keepsake?: {kind: relic/totem, first, text} | E (+A for an epic keepsake) |
| 40 | relicEquipped | entity, item \| null, socket | — |
| 41 | totemEquipped | entity, item \| null, swapped | — |
| 42 | totemPlaced | entity, item, pos | — |
| 43 | currency | entity, amount, total | — |
| 44 | equip | entity, item, slot: staff/robe/charm | E |
| 45 | jetPart | entity, item, count | — |
| 46 | bought | entity, merchant, item, price | A |
| 47 | refused | entity, action, reason, code?: 'dreaming' | A |
| 48 | drink | entity, charges | A + E |
| 49 | pickup | entity, kind: sprouts/heart/item, item?, amount | A |
| 50 | mount | entity, mount, phase: start/seated/dismount/off | A (start, dismount) |
| 51 | mountCall | entity, mount, phase: coming/appeared/arrived/failed | — |
| 52 | interact | entity, object, kind: shrine/chest/npc/object/portal | A (chest) / E (shrine, npc, object) |
| 53 | portalTravel | entity, portal, to, shrine? | — |
| 54 | phoneOpen | entity | — |
| 55 | godMode | entity, on | — |
| 56 | travel | entity, x, z, shrine? | — |
| 57 | trigger | entity, trigger | — |
| 58 | talk | entity, npc, node | E |
| 59 | notice | entity, text | — |
| 60 | bark | entity, speaker, text | — |
| 61 | npcBark | npc, node (no entity) | — |
| 62 | dialogueEnd | entity, npc | E |
| 63 | shrineRest | entity, shrine | A |
| 64 | dreamStart | entity, shrine | — |
| 65 | dreamEnd | entity, reason: lucidity/wake/hurt, shrine | — |
| 66 | questStarted | entity, quest | A |
| 67 | questProgress | entity, quest, step, progress: number[] | E |
| 68 | questStep | entity, quest, step | A |
| 69 | questComplete | entity, quest | A |
| 70 | spellLearned | entity, spell | E |
| 71 | spellEquipped | entity, slot, spell \| null, cooldown, free | A |
| 72 | spellAttuned | entity, spell, on | — |
| 73 | skillSpent | entity, skill, rank | A |
| 74 | skillPoints | entity, amount, total | E |
| 75 | skillsReset | entity, refunded, cost | A |
| 76 | masteryRank | entity, rank, points | — |
| 77 | perk | entity, perk | E |
| 78 | cleanse | entity, status | E |
| 79 | bossIntro | boss | A + E (+ music fade-in from the boss state) |
| 80 | bossPhase | boss, phase | A + E (+ music rate) |
| 81 | bossSummon | boss, count | E |
| 82 | bossImpact | boss, pos, pillar | A |
| 83 | bossDefeated | boss | A + E (music fades out) |
| 84 | rockLand | pos, radius | A |
| 85 | edgeWarden | entity, warden, phase: appear/strike/burn/leave | E (strike, burn) |
| 86 | gateOpened | gate | A |
| 87 | cue | cue: horn/bell/whine/roar/crack/sizzle/coinRing/sealDrop/beanstalkReveal/distantRoar/hum/chord/tremor/react; entity?, pos?, frac?, hook? | E (all except beanstalkReveal and react) |

Notes:
- 87 variants in all.
- Events that carry a position (usable for 3D panning): land, hit, block, parry, outOfReach, telegraph (at?), explode, nova, zap points, power, blink, spellFx, plunge, totemPlaced, bossImpact, rockLand, cue (pos?). The others carry an `entity`, which can be resolved via `view.get(id).tf.pos`.
- No event carries the player's HP crossing a threshold. A low-health state must be derived each frame from `view` (vitals.hp / hpMax).

Separate (non-SimEvent) channels on `SimWorld`:
- `gunEvents: GunTickEvent[]` (`SimWorld.ts:203`; type in the same file at `:150-167`): entity, gunType, fired, hand, hit, crit, reloadStarted, reloadCompleted, dryFire, recoil, muzzle (Vec3), tracers.
- `dungeonEvents: DungeonEvent[]` (`src/sim/dungeon/DungeonDirector.ts:38+`): checkpointActivated, encounterStarted (boss?), encounterCleared (boss?), doorStateChanged, switchActivated, geyserBoost, hazardDamage, playerRespawn, dungeonCleared, returnToOverworld. These are handled at `App.ts:1688-1702` with toasts only, **so all are silent**.
