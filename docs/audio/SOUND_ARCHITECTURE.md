# Sound architecture

Status: built, 2026-12-14 (commit e749069). Owner: the audio lead. Spec:
`~/games/audio-overhaul/AUDIO_SPEC.md` (§3 buses, §4 engine, §5 music, §7 manifest, §8 tests, §9
shared values). Audits: [`SOUND_QA.md`](SOUND_QA.md) and [`audit/`](audit/) (`code-and-files.md` =
**AC**, `gameplay-events.md` = **AE**, `regions-and-bosses.md` = **AW**). Every sound id and its
trigger: [`SOUND_MAP.md`](SOUND_MAP.md).

This document began as the contract for four parallel work packages (§9). It now describes the
code. Where the code and this document disagree, the code is right and this document is a bug.
`src/audio/api.ts` is the source of truth for every type and signature named here.

## 1. Before the overhaul (short)

[`SOUND_QA.md`](SOUND_QA.md) has the full audit. In short:

- Howler played 33 mono placeholder one-shots from sproto-duel, with no buses, limiter, voice caps
  or spatial audio. 10 files failed true peak.
- The only music was `musicBattle`, in `BossDef` fights, 4% faster per phase.
- Seven synth beds for Sproutvale, borrowed by every other region (birds in the cave). Footsteps
  were synth ticks every 1.9 m, also while riding.
- `App.present*` and `eventSounds.ts` both played about 12 events. About 30 event types were silent.
- A gamepad-only player might never hear audio.

## 2. Problems this design fixes

1. Nothing limited the mix, and nothing ducked.
2. Events had several owners (double plays) or none (silence).
3. Nothing was positional.
4. Music existed only for bosses, and nothing reacted to boss intros, phases, the final blow or low
   health.
5. Beds were wrong outside Sproutvale and were not files. There were no world emitters.
6. Footsteps followed distance, not the animation, and ticked while riding.
7. A gamepad-only session could stay silent.
8. There was no manifest, and no test tied files, triggers and code together.
9. New audio files would fail `check:assets`.

## 3. Architecture

### 3.1 Signal graph (one `AudioContext`: `Howler.ctx`)

```
            ┌─ music    [userGain]→[duckGain]→[lowpass]─────────────┐
            ├─ ambience [userGain]→[duckGain]───────────────────────┤
 voices ──▶ ├─ sfx      [userGain]→[duckGain]◀─ player|enemy|boss|world [groupGain = duck stage]
            │                       ▲ Howler.masterGain (legacy Howls, gun synth)
            ├─ ui       [userGain]──────────────────────────────────┤   (never ducked)
            └─ voice    [userGain]→[duckGain]───────────────────────┤
                                                                    ▼
      master [userGain]→[mute]→[visibility]→ DynamicsCompressor (§3.4) → destination
```

- A spatial voice is `AudioBufferSourceNode → GainNode → PannerNode → group or bus input`. A 2D voice
  skips the panner. Gain nodes are pooled (up to 32 spare).
- Each sfx group's gain is its duck stage. The group feeds the sfx bus's user gain.
- `Howler.masterGain` is disconnected from the destination and connected to the sfx bus's duck
  stage once the graph exists. Legacy Howls and the gun synth apply their own volumes, then pass the
  sfx ducks, master, mute, visibility and the limiter. Howler's own volume is 1 from then on.
- `Howler.autoSuspend = false`, set by `AudioManager` before Howler can create its context. The
  mixer suspends the context itself (§3.17).
- The synth beds (`Ambience.ts`) are built into `mixer.input('ambience')`, and only once the graph
  exists.
- The mixer builds its graph ("attaches") in Howler's context, never creating it. It attaches on
  unlock and on every rendered frame until it succeeds. Before that it records the sliders, mute,
  holds and low-pass requests and applies them on attach.

### 3.2 Modules

"Chunk" says where a module loads. **boot** is the App chunk, on the critical path. **SR** is the
deferred chunk `SoundRuntime-*`, loaded by `import()` from `requestIdleCallback` at `App.start` (a
200 ms `setTimeout` on Safari) while the title shows. Nothing waits for it.

| File | Chunk | Responsibility |
|---|---|---|
| `src/audio/api.ts` | types | The contract (§3.3). Type-only apart from `BUSES`, `SFX_GROUPS`, `EVENT_OWNER` and `DUNGEON_OWNER`. |
| `src/audio/AudioManager.ts` | boot | The facade App and Polish hold. Legacy Howler `play()`, the sounds played before SR loads, settings and mute, unlock and resume, the closed-context rebuild, the `?audiolog=1` log, loading SR. Never throws. |
| `src/audio/unlock.ts` | boot | Gesture, pad, visibility and `pageshow` listeners (§3.16). |
| `src/audio/gunSfx.ts` | boot | The gun synth. Plays into the node it is given, or Howler's master before SR. |
| `src/audio/zones.ts` | boot | Audio zones and surfaces. App imports `zoneAt` for feedback notes. |
| `src/audio/SoundRuntime.ts` | SR entry | `createRuntime()`: the mixer, the engine, the three plugins (music, combat, world), scopes, and the frame and event dispatch. Each plugin call is caught on its own. |
| `src/audio/engine/Mixer.ts` | SR | Buses, groups, limiter, keyed ducks and holds, the music low-pass stack, mute, listener, visibility. |
| `src/audio/engine/SoundEngine.ts` | SR | Manifest lookup, play, voice limits and stealing, variants, jitter, fallbacks, scopes, streams. |
| `src/audio/engine/spatial.ts` | SR | Panners, the HRTF cap, distance helpers, the listener pose, terrain occlusion. |
| `src/audio/engine/loader.ts` | SR | Fetch queue, decode cache, the decoded-music LRU. |
| `src/audio/engine/stream.ts` | SR | Streamed loops: two media elements crossfading at the seam. |
| `src/audio/engine/format.ts` | SR | Format detection, file paths, which statuses have files, loop points. |
| `src/audio/generated/soundTable.ts` | SR (generated) | The runtime manifest table, written by `npm run gen:sounds`. Never edited by hand. |
| `src/audio/legacy.ts` | SR | The step-0 bridge, reduced to `bindLegacy` and `legacyOf`: the effects volume (gun synth before the mixer attaches) and the expansion sound hook (§9). |
| `src/audio/music/*` | SR | MusicDirector v2, transitions, boss tension, low health, stingers, track chains. |
| `src/audio/cues/*` | SR | Combat, player, enemy, boss, spell and gun cues. |
| `src/audio/world/*`, `src/audio/Ambience.ts` | SR | Beds and the synth life layer, emitters, the storm, footsteps, locomotion, menu sounds, world-owned events. |
| `src/audio/expansionSounds.ts` | placeholder chunk | Pacha placeholder sounds. Reached only through `AudioManager.expansionSound`, a hook Polish sets, because SR must never reach `placeholderLoader` statically. |
| `tools/gen-sound-table.mjs` | tool | Fragments → `soundTable.ts` and `art/audio/sound_manifest.json`. `--check` fails if either is stale. |
| `tools/audio-qa.mjs` | tool | `npm run qa:audio`: measures every audio file with ffmpeg (§5). |
| `tools/measure-foot-contacts.ts` | tool | Measures foot contacts from the class GLBs (§3.12). |

`eventSounds.ts` and the old `MusicDirector.ts` are deleted.

Before SR loads, `AudioManager` plays the legacy sounds itself: a hit's clash, hurt, pillar or bolt
sound, the menu sounds, the gun synth and the flyover cry. Everything else is dropped.

### 3.3 The contract: `src/audio/api.ts`

Read the file for the full types. The shapes that matter most:

- **Mixer:** `input(bus, group?)`, `setVolume(bus | 'master', slider)`,
  `duck(target, db, hold, attack?, release?, key?)`, `hold(key, target, db, attack?, release?)`
  returning its release, `lowpass(key, hz | null, ramp?)`, `setListener(pos, fwd, up)`, `hidden`,
  `locked`, `onLockChange(fn)`. `DuckTarget` is a bus, `sfx.<group>` or `'all-but-player'` (music,
  ambience, voice and the enemy, boss and world groups).
- **SoundStatus:** `'existing' | 'new' | 'generated' | 'planned' | 'pending' | 'synth'` (§3.6).
- **SoundDef:** `id`, `status`, `bus`, `group?`, `dir`, `variants`, `loop`, `priority`,
  `maxInstances`, `gainDb`, `pitchJitter`, `gainJitterDb`, `minGapMs`, `scope`, `scopes?` (further
  scopes that load it), `ducksMusic?`, `spatial?: { model?, ref?, max?, rolloff? }`,
  `music?: { bpm, beatsPerBar, bars, lead?, loopEnd? }`,
  `fallback?: { legacy, rate?, gain?, loop? }`, `sets?` (surface → 1-based variant indices).
- **PlayOptions:** `rate`, `gain`, `pos`, `follow`, `at`, `offset` (for a music loop: loop time,
  wrapped to the loop), `fadeIn`, `loop`, `variant` (1-based or a `sets` key), `priority`, and
  `spatial: { ref?, max? }`, a per-play override of the def's distances.
- **VoiceHandle:** `alive`, `startedAt`, `position()`, `stop(fade?)`, `setGain(linear, ramp?)` (the
  same scale as `PlayOptions.gain`), `setRate`, `setPosition`, `onEnded`.
- **SoundEngine:** `play`, `stream`, `loadScope`, `releaseScope(scope, grace?)`, `preload`, `ready`,
  `stopAll`, `now`, `stats`, plus the optional `streamMusic` (set once) and `loopLength(id)` (the
  decoded loop, §3.5).
- **AudioFrame:** `view`, `me`, `player`, `playerView`, `dt`, `app`, `mode`, `camera`, `cells`,
  `region`, and `ground?` (the terrain height where its cell has loaded, for occlusion).
- **AudioPlugin:** `frame?(f)` (once per rendered frame that ran a play frame), `mix?(app)` (every
  rendered frame in every app state; the hub feedback window counts as `'paused'`), `event?(e, f)`,
  `dungeon?(e, f)`, `end?()`, `settings?(s)`.
- **MusicPlugin** adds `title()` and the `MusicState` fields. **CombatPlugin** adds `hit(e, f)`,
  `gun(e, f)` and `flyoverCry(pos)`. **WorldPlugin** adds `ui(kind)`.
- **AudioSettings:** master, music, sfx, ambience, ui and voice volumes, `muted` and `flash`.

`AudioManager`, the boot facade App and Polish call:

```ts
play(id: SoundId, rate?, volume?, pos?): boolean          // legacy Howler; pos is not used (centred)
cue(id: string, o?: PlayOptions): boolean                  // manifest id; false only when unknown or rejected
hit(view, e: HitEvent, me): boolean                        // synchronous: presentHit's one sound
gun(view, e: GunAudioEvent, me): void
flyover(pos?): void                                        // the Drake's far cry
event(view, e, me): void;  dungeon(view, e): void
frame(f: Omit<AudioFrame, 'app'>): void;  mix(app): void   // Polish.frame / Polish.mix
ui(kind: UiSound): void
applySettings(s: Settings): void
title(): void;  end(): void
unlock(): void                                             // a gesture, a pad press, Play or Continue
resume(why: 'visible' | 'pageshow' | 'interrupted'): void  // outside a gesture; never creates a context
load(): Promise<void>                                      // import('./SoundRuntime') once; one retry
readonly runtime: AudioRuntime | null;  readonly locked: boolean
```

`SoundRuntime` adds `onFrame`, `onMix`, `onEvent`, `onDungeon`, `flyover(pos | null)` and `attach()`.
`AudioRuntime.frame` is the last frame; events between frames use it.

### 3.4 Mixer

- **Gains:** a slider at 0..1 sets `gain = v²` times the bus trim. Trims: music −4 dB, ambience
  −2 dB, sfx 0, ui −3 dB, voice 0 (`BUS_TRIM_DB`). Slider changes ramp over 50 ms.
- **Mute:** its own gain after master, ramped over 20 ms (§3.15). The sliders are untouched.
- **Limiter:** a `DynamicsCompressorNode` last before the destination: threshold −6 dB, knee 0,
  ratio 8, attack 3 ms, release 250 ms (`LIMITER`).
- **Ducks:** every bus but ui, and every sfx group, has a duck stage. Requests are keyed. The
  deepest active request on a stage wins; ducks never multiply and never overwrite each other. A
  request that deepens the stage uses its own attack; when requests end, the stage comes up with
  their release. Ramps cancel, pin the current value, then `setTargetAtTime` with τ = time / 3
  (Firefox has no `cancelAndHoldAtTime`).
  - `duck()` is transient. A duck with the same key while one runs extends it and keeps the deeper
    dB. The default key is the attack/release pair.
  - `hold()` lasts until its release is called. Re-using a key replaces it.
- **Who ducks what:**

  | Key | By | Target | Values |
  |---|---|---|---|
  | `impact` | engine, a def with `ducksMusic` | music | its dB; 30 ms attack, 250 ms hold, 300 ms release |
  | `voice` | engine, any voice-bus voice | music | −6 dB, held while it plays |
  | `finalBlow` | music director | music, ambience −30 dB; enemy, boss, world groups and voice −12 dB | 10 ms, 220 ms hold, 300 ms |
  | `pause.*` | music director, app paused | music −8 dB, ambience −10 dB, sfx −12 dB | 150 ms attack, 400 ms release |
  | `boss.ambience` | music director, a boss fight | ambience | −7 dB |
  | `tension.*` | boss tension | music | per boss (§3.9) |
  | `tinnitus` | boss tension | all-but-player | by the flash setting (§3.9) |

  The stinger duck (−8 dB, 50 ms attack, 500 ms release) and the boss intro dip are not mixer ducks.
  They are dips on the director's own music tracks (§3.8), so a stinger on the music bus never
  ducks itself.
- **Low-pass stack:** one `BiquadFilterNode` (lowpass, Q 0.7) on the music bus, open at 22 kHz.
  Requests are keyed and the lowest cutoff wins: `pause` 900 Hz, `lowHealth` 1200 Hz, `dream`
  2200 Hz, `dreamLucid` 1500 Hz, `tension` (a wind-up), `tension.under` 900 Hz, `tinnitus`.
  Ambience has no low-pass.
- **Listener:** set once per frame from `SoundRuntime` with the camera pose, without allocating. A
  degenerate orientation (forward parallel to up) is skipped. The pose comes from Polish's frame,
  read before App moves the camera, so it is one frame old.
- **Lock:** `locked` is `ctx.state !== 'running'`. `onLockChange` fires on `statechange` and once per
  frame.

### 3.5 SoundEngine

- **Format:** new files (`dir` ≠ legacy) are `.ogg` when `canPlayType('audio/ogg; codecs=opus')`,
  else `.m4a`. Legacy files are `.webm` when `canPlayType('audio/webm; codecs=opus')`, else `.m4a`.
  A failed fetch or decode retries once in the other format, then the id plays its fallback.
- **Paths:** `BASE_URL + 'assets/audio/' + (dir === 'legacy' ? '' : dir + '/') + id + (variants > 1 ?
  '_' + pad2(i) : '') + ext`.
- **Statuses:** `existing`, `new` and `generated` have files and play. `planned`, `pending` and
  `synth` play their fallback, or nothing (§3.6).
- **Loading:**
  - Fetch queue: 2 at a time, `fetch(url, { priority: 'low' })`. Only the boot scope fetches before
    the first play frame (`App.startLateLoads`); the rest waits for it.
  - Nothing is fetched before the mixer's graph exists (after the first gesture). Before it no
    sound can play, and the title's download budget (`tests/e2e/loading.mjs`, 2900 KiB) has no
    room for the title music (907 KiB). The title music starts once its fetch and decode finish.
  - Cache: decoded buffers by URL. Fetched bytes are dropped after decoding. A buffer a voice plays
    or waits for is never evicted.
- **Scopes:**

  | Scope | Loaded | Released (grace) |
  |---|---|---|
  | `boot` | when the runtime is built, at the title | never |
  | `play` | the first play frame | quit (30 s) |
  | `late` | once `play` has loaded | quit (30 s) |
  | `region:<id>` | when the player's region changes to it | when it changes away (90 s: 30 s plus 60 s hysteresis) |
  | `boss:<family>` | a boss of the family in intro or fight, an idle one within 80 m, or an elite of it within 80 m (music director) | 60 s after the fight or after it leaves range |
  | `dream` | `dreamStart` | `dreamEnd` (30 s) |
  | `dungeon` | dungeon mode | leaving it (30 s) |

  `late` holds what play needs only after its first minutes: every enemy voice and enemy layer
  (`sfx_en_*`, `sfx_enemy_*`, camp calls), the boss-wide sounds and `stg_boss_intro`/`stg_victory`,
  the jetpack, the mount, shrine and progression cues, rain, thunder and the emitters. It keeps
  `play` under its 2 MiB budget with room for the pending takes. A late sound played before its
  scope has loaded is fetched then, and plays its fallback meanwhile (or within the 250 ms queue).

  A def's `scopes` lists further scopes that load it (`mus_explore_willowrun` for the river and
  the waterfalls). A buffer is dropped only when no loaded scope lists its id and nothing plays or
  waits for it.
- **Never decoded:**
  - Beds: a non-spatial ambience loop is always `stream()`ed (two media elements, 2 s seam
    crossfade). It costs no decode memory.
  - Music on a low-memory device: when `navigator.deviceMemory ≤ 4`, `streamMusic` is set once and
    music loops are streamed. The legacy `musicBattle` loop is always decoded.
- **Decoded music:** about 27 MB per 70 s stereo track at 48 kHz. At most 3 music buffers stay
  decoded (`MUSIC_RESIDENT`), least recently used first out; playing and queued tracks are pinned.
- **Play:**
  - A `dir: 'legacy'` one-shot plays through `AudioManager.play` (Howler).
  - One-shots need the graph. Without it they play their fallback.
  - A one-shot while the context is locked is dropped (accepted, dead handle).
  - A one-shot whose file is still loading plays its fallback now if it has one, else waits up to
    250 ms (`QUEUE_MS`), then is dropped.
  - A loop waits, with no deadline, until its file has decoded and the graph exists. It starts even
    while the context is locked, so it is in place when the context runs.
  - `minGapMs` (default 25) drops a one-shot of the same id within that window; the drop counts as
    accepted. Loops have no gap.
- **Voices:**
  - Caps: per id `maxInstances` (default 4), per sfx group (player 12, enemy 14, boss 8, world 10),
    per bus (music 6, ambience 14, sfx 40, ui 6, voice 2), and 32 voices in all (`VOICE_CAP`).
    Streams are not counted.
  - `admit()` checks each scope in turn and picks victims first: per id, the oldest of that id at
    any priority; per group, bus and the global cap, the lowest-priority voice (≤ the new one's),
    then the oldest. Music is never a victim of the global cap.
  - Victims stop, with a 15 ms fade (`STEAL_FADE`), only once the new voice is accepted. With no
    victim the play is rejected (null). Priority 80 and above (player and boss hits) is never
    rejected: it returns a dead handle.
  - Counters per bus, group and id; no `filter()` per play. Per-frame lists are walked backwards in
    place, without copies.
- **Variation:** variants round-robin from a shuffle bag, never the same one twice in a row (across
  bags too). A `sets` key narrows the pool. Rate is `o.rate × (1 + U(−j, j))`; gain is
  `10^((gainDb + U(−g, g))/20) × o.gain`.
- **Loops and loop time:**
  - `loopOf()` gives a music loop's points in buffer seconds: it starts after the format's encoder
    lead-in (`music.lead`), and ends at the shortest of `lead + bars × beatsPerBar × 60 / bpm`, an
    explicit `loopEnd` and the decoded buffer's length. A file a few ms short, or a `loopEnd`
    measured shorter than its bars (`mus_explore_frostspine`, 75.729 s against 75.789 s), never loops
    past its real end.
  - `loopLength(id)` is that loop's length once decoded (NaN before). It is the bar grid's truth
    (§3.8).
  - `position()` of a music loop is loop time: from the loop start (lead excluded), wrapped to the
    loop length. A `PlayOptions.offset` into a music loop is loop time too, taken modulo its length.
  - `setRate` re-anchors `position()` so it stays exact through a rate ramp. `fadeIn` starts at `at`.
  - A legacy loop (`musicBattle`) is decoded and played by the engine on its own bus, with its
    `gainDb` (+7.7 dB, to sit near the new tracks).
- **Fallbacks:**
  - A one-shot with no file, a failed file, or no graph plays `fallback.legacy` through
    `AudioManager.play` with the fallback's rate and gain. It plays centred (Howler's `pos` is not
    used) and through the sfx bus, whatever the def's bus. With no fallback it is a silent no-op,
    noted once in dev.
  - A loop with no file is silent, unless its fallback has `loop: true`: then the engine decodes and
    loops that legacy file on the def's bus. No manifest entry uses `loop: true` yet.
  - The music director and the world plugin have their own chains for music and beds (§3.8,
    §3.11).
- **Spatial** (`engine/spatial.ts`):
  - A def with `spatial` (even `{}`) and a `pos` (or `follow`) gets a `PannerNode`:
    `distanceModel 'inverse'`, `refDistance` = ref (default 4 m), `maxDistance` = max (default 60 m,
    enemy group 45 m, boss group 120 m), rolloff 1, no cone, no Doppler. `PlayOptions.spatial`
    overrides ref and max per play.
  - The inverse model does not stop at `maxDistance` (the Web Audio spec uses it only in the linear
    model). So `max` is a reach, not a clamp. A one-shot further than `1.1 × max` at its start is
    culled (accepted, dead handle). Loops are not culled; emitters fade themselves out (§3.11). At
    `max` each default sits about 20 dB under its reference level.
  - **HRTF cap:** at most 8 HRTF panners at once; every other panner is equal-power. A voice starts
    HRTF only while a slot is free and it is a boss voice, its def asks for `'hrtf'`, or it is
    within 15 m. Each frame `rebalanceHrtf` hands the 8 slots out by priority, then distance. A slot
    holder counts as 20% nearer and keeps its slot out to 18 m, so models rarely flip. It demotes
    before it promotes, so the cap holds at every step. A def with `model: 'equalpower'` never gets
    a slot.
  - Loops and long one-shots with `follow` move each frame (`setTargetAtTime`, τ 0.02 s). A
    `follow` that returns null stops the voice.
  - Streams with a `pos` get an equal-power panner.
- **Occlusion:** `terrainOcclusion` samples the ground at 3 points on the source-to-listener line
  (source lifted 1.5 m, 0.5 m margin). Full occlusion costs −5 dB. Only emitters use it, as gain:
  voices have no filter node, so there is no occlusion low-pass yet.
- **Sync contract:** `AudioManager.play`, `cue` and `hit` return synchronously. `hit()` returns true
  on the frame of every hit (`tests/e2e/smoke.mjs`).
- **Never throws:** every engine, facade and plugin entry is wrapped. An error drops that call and
  is shown once in dev.

### 3.6 Manifest

- **Source of truth:** the JSON fragments `art/audio/manifest/{core,music,combat,world}.json`, one
  per work package. Each entry has the AUDIO_SPEC §7 fields plus the runtime fields of §3.3. They
  live outside `public/` (not shipped) and outside `src/` (not bundled).
- **`source`:** the generation record: `generator`, `model`, `prompt`, `settings`, `flow_id`,
  `generation_id` or `generation_ids[]` (one per variant), `credits`. The shared-pack sounds add
  `pack` and `pack_id`. Never a signed URL.
- **Generated outputs** (`npm run gen:sounds`; `-- --check` fails when either is stale):
  - `src/audio/generated/soundTable.ts`: `SOUND_DEFS`, runtime fields only, with each field left out
    where it equals `SOUND_DEFAULTS` (priority 50, maxInstances 4, pitchJitter 0.03, gainJitterDb
    1.5, …). `soundDef()` fills the defaults in; a missing `minGapMs` becomes 25.
  - `art/audio/sound_manifest.json`: every entry merged, with `files`, in the AUDIO_SPEC §7 shape.
- **Statuses** (491 entries after the eleventh generation turn, 2026-12-16):

  | Status | Meaning | At run time | Count |
  |---|---|---|---|
  | `existing` | a legacy flat file (`dir: 'legacy'`, camelCase id) | plays | 33 |
  | `new` | an owned file generated during the overhaul, or a shared-pack copy | plays | 86 |
  | `generated` | an owned file from the resumed generation | plays | 333 |
  | `pending` | no file yet | fallback or nothing | 15 |
  | `planned` | no file yet | fallback or nothing | 5 |
  | `synth` | made in code (the guns) | the code's synth | 19 |

  `pending` and `planned` behave the same. A pending or planned id with a fallback plays its legacy
  stand-in; without one it is silent (§11 counts them). Once its files exist and its status turns
  `generated` (or `new`), it plays with no code change.
- **Ids:** `<category>_<event>[_<variant>]`, matching `/^(mus|amb|sfx|ui|stg|vo)_[a-z0-9_]+$/`.
  Legacy entries keep their camelCase ids (`clash`, `musicBattle`); there are 33: the 32 `SOUNDS`
  plus `musicBattle` (`music: { bpm: 0, bars: 0, beatsPerBar: 4, loopEnd: 15.978 }`; `bpm: 0` means no
  tempo). Legacy entries keep `gainDb` 0, because `AudioManager.play` applies the old per-sound
  volume, except `musicBattle`, which the engine plays (§3.5).
- **Triggers:** `sim.<type>…`, `gun.…`, `dungeon.…`, `ui.…`, `anim.…`, `music.<state>`,
  `emitter.<prop>`, `bed.<zone>`, or the SOUND_MAP's `event[cond]` notation. Each trigger string
  belongs to one entry (§7).
- **Example entry:**

```json
{ "id": "sfx_guard_block", "status": "generated", "bus": "sfx", "group": "player", "dir": "sfx",
  "variants": 3, "loop": false, "priority": 80, "maxInstances": 4, "pitchJitter": 0.06,
  "scope": "play", "spatial": {}, "fallback": { "legacy": "shieldBlock" },
  "triggers": ["block[!guardBreak]"],
  "source": { "generator": "elevenlabs", "model": "eleven_text_to_sound_v3", "prompt": "…",
              "settings": { "duration_seconds": 0.5, "prompt_influence": 0.5, "loop": false },
              "flow_id": "…", "generation_ids": ["…", "…", "…"], "credits": 3 } }
```

- **`check-assets.mjs` rule:** a file in a subfolder of `public/assets/audio/` must be
  `<id>[_NN].ogg|.m4a` of an entry with status `new` or `generated`, a matching `dir`, and
  `source.generator === "elevenlabs"` with a generation id per variant. Every such entry must have
  both formats of every variant. The flat `public/assets/audio/*` stays tracked by `IMPORTED.json`.
- **Not merged yet:** the resumed generations in `docs/audio/generated/*.json` (bosses, music,
  player, enemies, ambience) are merged into the fragments after this pass, followed by
  `gen:sounds`, `qa:audio` and `check:assets`.

### 3.7 Event ownership: one owner per moment

`EVENT_OWNER` and `DUNGEON_OWNER` (in `api.ts`) give each SimEvent and DungeonEvent type the one
plugin that may play a sound for it. Other plugins may observe an event (boss tension reads
`telegraph`, `bossImpact`, `rockLand`, `cue` and `hit`). A test parses `src/sim/events.ts` and fails
on any type without an owner.

`App.present*`, `presentBoss`, `powerFeedback` and the flyover keep their visuals and play nothing.
`presentHit` calls `this.audio.hit(...)`.

| Owner | SimEvent types |
|---|---|
| **music** | `bossIntro`, `bossPhase`, `bossDefeated`, `levelUp`, `questComplete`, `dreamStart`, `dreamEnd`, `respawn`, `edgeWarden`, `wave`, `waveClear` |
| **combat** | `swing`, `hit`, `block`, `parry`, `dodgePerfect`, `dodge`, `outOfReach`, `noStamina`, `stagger`, `telegraph`, `fire`, `death`, `castStart`, `cast`, `noMana`, `cooldown`, `explode`, `nova`, `zap`, `power`, `status`, `statusEnd`, `cleanse`, `frozen`, `interrupt`, `blink`, `spellFx`, `boltCharge`, `plunge`, `bossSummon`, `bossImpact`, `rockLand`, `lock`, `cue`, `totemPlaced`, `drink`, `bark`, `spawn` |
| **world** | `jump`, `land`, `mount`, `mountFlight`, `mountCall`, `interact`, `gateOpened`, `portalTravel`, `travel`, `phoneOpen`, `talk`, `dialogueEnd`, `npcBark`, `notice`, `shrineRest`, `questStarted`, `questStep`, `questProgress`, `pickup`, `itemGained`, `currency`, `bought`, `refused`, `equip`, `relicEquipped`, `totemEquipped`, `jetPart`, `spellLearned`, `spellEquipped`, `spellAttuned`, `skillSpent`, `skillPoints`, `skillsReset`, `perk`, `masteryRank` |
| **silent** | `xp`, `godMode`, `trigger` |

Dungeon events: `encounterStarted`, `encounterCleared` and `dungeonCleared` go to music.
`checkpointActivated`, `doorStateChanged`, `switchActivated`, `geyserBoost` and `playerRespawn` go
to world. `hazardDamage` goes to combat. `returnToOverworld` is silent.

The owner may play another plugin's ids for its moment. The music plugin plays the boss intro
cries and deaths, `sfx_sleep`, `sfx_wake`, `sfx_dream_break`, `sfx_player_respawn` (on `respawn`),
`sfx_door_seal` (on a lockdown `encounterStarted`) and the Edge Warden's strike and burn.

The double plays of AE §1.9 resolve to one sound each: one level-up stinger, one drink cue, one
enemy death, one stagger, boss intro, phase and defeat by the music plugin only, the SimEvent hit
for a bullet (`sfx_bullet_hit_*`; the gun tick's `hit` adds only a crit tick on the ui bus), and
`itemGained` alone for a pickup with an item.

### 3.8 MusicDirector v2 (`music/MusicDirector.ts`)

**Inputs.** One `frame()` per play frame, `mix(app)` every rendered frame, and the events it owns.

- **Region:** `f.region`, else `regionAt(pos)` in the world. Dungeon mode uses the dungeon chain;
  the yard and sandbox use Sproutvale's track. The dream comes from `f.view.dreaming`.
- **Bosses:** a `BossDef` boss with `boss.state` `intro` or `fight`; an elite boss (no `BossDef`,
  a plan with `hpPhases`) with `brain.target === me`, `brain.state === 'engage'` and within 40 m
  (it lets go beyond 55 m); a dungeon boss encounter (family tyrant).
- **In combat:** `view.now − player.combat.targetedAt < GEAR_LOCK_TICKS` (5 s, the Gear tab's rule),
  or a dungeon encounter running. Combat ends 8 s after the last targeting.
- **Health:** `player.vitals.hp / hpMax`.

**Track chains** (`music/tracks.ts`). The first id with a file plays; an id with no file is
skipped, so a theme plays itself once generated.

| Key | Chain |
|---|---|
| menu | `mus_title` |
| sproutvale, town, zen | `mus_explore_sproutvale`, `mus_town_bellmere`, `mus_explore_maple` |
| river, waterfalls | `mus_explore_willowrun` |
| mountains | `mus_explore_frostspine` |
| rootdeep, dungeons | `mus_dungeon_rootdeep` |
| pacha | `mus_pacha` → `mus_explore_maple` |
| dream | `mus_dream`, else the region track at rate 0.94 with `lowpass('dream', 2200)` |
| combat | `mus_combat` → `musicBattle` (Pacha: `mus_pacha_combat` first) |
| boss base | `mus_boss_<family>` → `musicBattle` → `mus_combat` (Unsung: `mus_unsung` first) |
| boss p2 | `mus_boss_<family>_p2` (Unsung: `mus_unsung_p2`); none: the base quickens ×1.04 |

**Timing** (`music/transitions.ts`, AUDIO_SPEC §9):

```
pos  = the playing track's position(): loop time, lead excluded
grid = from the decoded loop when known: barLen = loopLength / bars, beatLen = barLen / beatsPerBar
       else bars × beatsPerBar × 60 / bpm (and loopEnd when shorter)
next(q) = the first k·q (or the loop end, which is bar 1 again) at least 0.1 s ahead, ÷ rate
```

- A `bar` transition whose bar is more than 2.5 s away goes on the next beat instead.
- A track with no tempo (no grid, `musicBattle`, a streamed track) changes now, with a 1.5 s
  equal-power crossfade.
- Equal-power moves are 6 linear steps on a sin/cos curve, run by the director's scheduler.
- An explore track resumes from its kept place, rounded down to its bar.

**Transition table.** "−18 dB / 0.3 s" means the playing tracks dip 18 dB over 0.3 s.

| # | From → to | Trigger | When | Fades | Notes |
|---|---|---|---|---|---|
| 1 | off → menu | `title()`, the context running, `mus_title` decoded | now | in 2.0 s | The village bed plays under it at −10 dB (world plugin). |
| 2 | menu → explore | the first play frame | title's bar | title out 1.5 s; explore in 1.5 s from that bar | No title playing (a pad-only run still locked): `off → explore`, in over 2.0 s once decoded. |
| 3 | explore(r1) → explore(r2) | the target track stable ≥ 3 s and decoded | bar | equal-power 4 s | Same track id: no change (river ↔ waterfalls). |
| 4 | explore → combat | in combat, no boss | beat | explore to 0 over 0.75 s (keeps running); combat in 0.5 s from bar 1 | |
| 5 | combat → explore | 8 s after the last targeting | combat's bar | combat out 3 s; explore back over 2.5 s | Same voice if it still runs, else from its kept place. |
| 6 | explore, combat → boss_intro | `bossIntro`, or a frame sees a boss (above) | now | −18 dB / 0.3 s (elites and dungeon bosses −12) | `stg_boss_intro_<family>` → `stg_boss_intro`; the boss's intro cry at the boss; ambience hold −7 dB; `boss:<family>` loads. |
| 7 | boss_intro → boss_p1 | the boss's state turns `fight` (elites and dungeon bosses: 1.5 s after engaging) | now + 0.05 s | old tracks out 0.3 s | Base theme from bar 1 with `sfx_boss_intro_impact` at the same time. |
| 8 | boss_p1 → boss_p1 | `bossPhase` below the final phase (elites: health below 0.66) | a bar (below) | theme +1.5 dB from the bar | `sfx_boss_phase_riser` ends on the bar, `sfx_boss_phase_hit` on it. |
| 9 | boss_p1 → boss_p2 | the final phase (`BossDef` phase 3; elites: health below 0.33) | as #8 | equal-power 0.4 s | p2 starts at p1's place modulo p2's loop. No p2 file: the base rate ×1.04 over 0.25 s. |
| 10 | boss_* → victory | `bossDefeated`, the elite's death, or a boss `encounterCleared` | now | `finalBlow` (§3.4); every track out 0.8 s | 220 ms later: the boss's death at the boss, then `stg_victory`. |
| 11 | victory → explore / combat | the stinger's end + 1 s | now | in 3 s | Combat if still targeted. The Unsung: `mus_old_song` instead, when it exists. |
| 12 | any → defeat | `death` of me | now | music out 0.4 s | `stg_defeat`; low health and the fight cleared. |
| 13 | defeat → explore | `respawn` of me, a dungeon `playerRespawn`, or 5 s alive | now + 1 s | in 2.5 s | `respawn` plays `sfx_player_respawn` (fallback `bossRise`). |
| 14 | boss_* → explore / combat | no boss seen for 1 s and no defeat (fled, reset) | the theme's bar | out 2.5 s, in 2.5 s | |
| 15 | any → off | `end()` (quit to title) | now | out 1.0 s | Every dip, hold and low-pass released; boss scopes released. |
| 16 | explore ↔ dream | `dreamStart` / `dreamEnd` of me | now | equal-power 2 s | `sfx_sleep` + `stg_dream_enter`; `sfx_wake` (or `sfx_dream_break` when hurt) + `stg_dream_wake`. Lucidity below 30 adds `lowpass('dreamLucid', 1500)`. |
| 17 | dungeon | `encounterStarted` → combat (and `sfx_door_seal` for a lockdown); a boss encounter → #6 as a tyrant; `encounterCleared` → combat ends by #5, a boss by #10; `dungeonCleared` → `stg_quest_complete` | | | |

**Phase timing.** A generated riser is scheduled to end on the first bar at least 4.1 s ahead (its
4.0 s plus 0.1 s). With no generated riser the legacy rise plays at once and the change goes on the
next bar at least 0.1 s ahead.

**Other moments.**

- `levelUp` and `questComplete` of me, `waveClear`: `stg_level_up`, `stg_quest_complete`.
- First arrival in a place this session (3 s there; never the first place): `stg_region_discover`.
- The Edge Warden: `appear` (mine) plays `stg_edge_warning` and dips the tracks −8 dB until
  `leave` (1.5 s release); `strike` plays the legacy `bossRise` (rate 0.8); `burn` plays
  `sfx_boss_edge_burn_charge` at once (fallback `bossRoar`).
- `wave` plays nothing.

**Modifiers.** These compose with any state.

- **Pause:** music −8 dB with `lowpass('pause', 900)`, ambience −10 dB, effects −12 dB (§3.4). The
  context keeps running (§3.17).
- **Title:** the bed at −10 dB under `mus_title`.
- **Boss fight:** ambience −7 dB.
- **Stinger:** the tracks dip −8 dB in 50 ms while one plays, back over 500 ms.
- **Low health:** §3.10. **Voice:** automatic (§3.4).

**Stingers** (`music/stingers.ts`, music bus, 2D, one at a time).

- Priority, highest first: boss intro (100) > victory (90) > defeat (80) > edge warning (70) >
  quest complete (60) > level up (50) > region discover (40) > dream enter and wake (30).
- A higher one cuts the playing one (a fade of 0.2 s). An equal one queues (at most one waits). A
  lower one is dropped. The same stinger again within 1.5 s is dropped.
- An id with no file plays its fallback if it has one, else the stinger is skipped. A flow that
  waits on it (victory) goes on either way.

**Streamed music.** On a low-memory device music is streamed: it starts now from the top, with no
grid, no rate change and no kept place. Every transition on it is a 1.5 s equal-power crossfade now.

**Log.** Each transition logs `rt.log('music', '<from>→<to>', { from, to, reason, at, track, … })`.
That is the QA log's "director state log" when `QA_LOG_ENABLED`, and goes to `window.__audioLog`
with `?audiolog=1` (§3.16).

### 3.9 BossTension (`music/bossTension.ts`)

`BOSS_AUDIO` gives every `BossDef` boss and every elite boss a plan: its family, `hpPhases` for
elites (0.66, 0.33), the intro dip, its intro cry, its death, specials, and an epilogue (the
Unsung). A `BossDef` boss without a row is a plain tyrant. The flow sfx (intro impact, riser, phase
hit, intro cries, deaths, tinnitus, the Edge Warden's burn) are entries in `music.json`, because
they are timed with the music. Each boss's own attack sounds and pain are the combat plugin's
(`cues/bosses.ts`), and a boss with a plan there gets no enemy alert or death sound.

Specials, each from an event the combat plugin owns:

| Special | Does |
|---|---|
| `telegraph` → `lowpass` | the music low-passes for the wind-up |
| `telegraph` → `riser` | a generated riser ends with the wind-up (started part-way in if the wind-up is shorter) |
| `telegraph` → `duck` | the music holds down for the wind-up |
| `telegraph` → `hitDuck` | a 250 ms music duck as the wind-up ends |
| `telegraph` → `rate` | the theme speeds up through the wind-up, drops at the hit, settles over 1 s |
| `bossImpact`, `rockLand` → `duck` | a short music duck, with a minimum gap |
| `cue` → `duck` | the Drake's reflected `crack`: −4 dB |
| `under` → `lowpass` | 900 Hz while the Burrowmother is under ground |
| `hitMe` → `tinnitus` | Glowie's flashbang hitting me |

| Boss | Family | Specials |
|---|---|---|
| `scrapjaw` | beast | `slam` lowpass 1.8 kHz; `rockLand` −4; `bossImpact` −4 |
| `burrowmother` | beast | under 900 Hz; `burrow_rise` riser and hit duck −4 |
| `skyfire_drake` | sky | `dive` riser and duck −3; `crack` −4 |
| `mega_tinubu` | tyrant | `inferno_stomp` hit duck −4; `caldera_rush` duck −3 |
| `hex_sahil` | arcane | `void_sigil_storm`, `arcane_nova` lowpass 1.5 kHz |
| `duel_obama` | tyrant | `pump_and_dump` rate 1.06 → 0.9; `liquidation` hit duck −4 |
| `broccoli_head` | tyrant | `big_exhale` lowpass 2 kHz; `hotbox` duck −3 |
| `glowie` | tyrant | `flashbang` tinnitus; `full_auto` duck −3 |
| `blue_monster`, `sproto_beast` | beast | `rockLand` −4; `monster_wave` / `beast_slam` lowpass 1.8 kHz |
| `thrice_burnt`, `old_winterbloom`, `stormherd`, `unwritten` | arcane (elites) | `flame_wave` / `ring_freeze` lowpass 1.5 kHz |
| `great_fadeling` | arcane (elite) | `fog` lowpass 1.2 kHz |
| `unsung` | unsung (elite, −18 dB intro) | `shadow_hands` duck −3; its colour changes are its health phases (riser and hit at each); epilogue `mus_old_song` |

**Tinnitus by "Screen flashes"** (`TINNITUS_BY_FLASH`, from `AudioSettings.flash`):

| flash | all-but-player duck | hold | music low-pass | ring (`sfx_tinnitus`) |
|---|---|---|---|---|
| full | −14 dB | 1.6 s | 700 Hz | full |
| reduced | −8 dB | 0.8 s | 1400 Hz | half |
| off | −4 dB | 0.4 s | none | none |

**Cries at the boss.** Intro cries and deaths play at the boss and follow it while it lives; the
death plays where it was last seen. A dungeon boss has no position: its sounds are centred. A
`BossDef` boss whose cry has no file plays the legacy `bossRoar` through Howler, centred.

### 3.10 LowHealth (`music/lowHealth.ts`)

- **Enter:** alive, app `playing` or `paused`, and `hp/hpMax < 0.25`. **Exit:** above 0.30, on
  death, on respawn, or on `end()`.
- **While active:**
  - `lowpass('lowHealth', 1200)`, in over 0.4 s, out over 0.8 s.
  - `sfx_lowhealth_heartbeat` loops on sfx.player (2D). It enters at −8 dB and swells to 0 dB as
    health runs out; its rate goes from 0.95 to 1.25.
  - The heartbeat fades in over 0.5 s and out over 0.8 s, and drops a further −12 dB while paused.

### 3.11 Ambience (`world/beds.ts`, `world/emitters.ts`, `Ambience.ts`)

- **Zone key** (`zones.ts` `audioZone`): the world zone and region, then Sproutvale's 7 zones,
  Bellmere's town and harbour, Maple, Willowrun, Frostspine, Veilfalls, the Rootdeep cave, Pacha's
  six lands, and `dungeon` or `yard` in other modes. The cave and Pacha no longer fall through to
  Sproutvale. Checked every 0.5 s; a jump over 40 m (a teleport) changes the bed at once.
- **Beds:** one streamed loop per zone on the ambience bus, 2D. A new zone's bed takes over after
  2 s there, crossfading over 3 s. Ids are in `BEDS` and SOUND_MAP.md. Dungeons use
  `amb_dungeon`, else the Rootdeep's cave bed.
- **Pending beds:** every bed file is `planned` today. A bed with no file plays the synth bed of its
  nearest Sproutvale zone (`SynthBed`), as before the overhaul. Once its file exists, the synth plays
  only the "life" one-shots over it at −6 dB, or none for a bed without life (the cave, dungeons).
- **Dream:** `amb_dream` over the region bed when it exists; until then the region bed at −4 dB.
- **Title:** the village bed at −10 dB under `mus_title`.
- **Storm:** while the drake is baited and alive, `amb_rain` streams and `sfx_thunder` strikes
  every 12–30 s, both only once their files exist.
- **Emitters** (`world/emitters.ts`): positional loops on sfx.world.
  - Candidates: the prop placements of the loaded cells (`EMITTERS`, by prop stem: waterfalls,
    river foam, the mill wheel while `mill.running`, fountains, koi ponds, fires, the beacon while
    lit, ember vents, market stalls, singing ice, wind chimes), shrine entities in the view
    (`amb_em_shrine_hum`), and a few fixed points (`FIXED_EMITTERS`: Tarnhollow's and Mistwatch's
    fires and camp, the Maple temple). Fixed points are heard only while cells are streamed.
  - Every 0.25 s: same-key candidates within `cluster` m merge at their centroid; the 8 lowest by
    distance ÷ reach (`max`) play, a playing one counting 10% nearer; the rest fade out over 1 s.
    Selection reuses its objects: no allocation per frame.
  - Each plays with its own ref and max (`PlayOptions.spatial`), at full level out to 0.75 × max,
    silent at 1.1 × max, because the inverse model never reaches silence. Terrain occlusion takes up
    to 5 dB off (§3.5).
  - The town clock tower strikes `sfx_bell_true` every 60–120 s once the Bell quest is done, within
    220 m.
  - An emitter whose file is pending is silent and never played. Every emitter loop is `planned`
    today. Emitter loops stop when the player leaves the world.

### 3.12 Footsteps and locomotion (`world/footsteps.ts`, `world/locomotion.ts`)

- **Contacts:** `Animator.locomotionPhase()` gives the active locomotion loop's phase. A step fires
  when the phase crosses a contact in `render/anim/footContacts.ts` (measured from the class GLBs'
  foot bones by `tools/measure-foot-contacts.ts`). With no animator, one step per 1.9 m above
  1.2 m/s.
- **Surface** (`world/surfaces.ts`): the zone's ground, or wood on a bridge or dock deck of the
  loaded cells (`WOOD_DECKS`). Checked every 0.15 s. The id is `sfx_fs_<surface>` (sand uses dirt).
  Nothing returns `water` yet.
- **Gait:** walk 0.6, run 0.8, sprint 1.0 gain; walk below 3.5 m/s.
- **Riding:** the rider's feet are silent. The bull's hooves play by gait: walk below 3 m/s (1.6 m
  per 4 beats), trot below 7 (2.4 m per 2), gallop (3.6 m per 3). A stop from above 4 m/s within
  1.5 s snorts.
- **Air** (`locomotion.ts`): jump, double jump (from the rise in velocity), landings by fall speed
  (light above 2.5 m/s, heavy above 9), the Jetpack (ignition, thrust and hover loops, sputter below
  10% fuel, shut-off) and the bull's flight loop. Loops start only once their files exist.
- **Movement tech** (dash, slide, grapple) is read from `playerView.input` by the combat plugin
  (`cues/player.ts`); the sim emits no events for it.

### 3.13 UI and interaction sounds (`world/ui.ts`, `world/rpg.ts`)

- **`ui(kind)`:** `move` → `ui_move`, `tab` → `ui_tab`, `adjust` → `ui_slider_tick`, `confirm` →
  `ui_confirm`, `back` → `ui_back`, `error` → `ui_error`, `pauseOpen`/`menuOpen` → `ui_menu_open`,
  `pauseClose`/`menuClose` → `ui_menu_close`, `toast` → `ui_toast` (gain 0.7). All on the ui bus, 2D,
  never ducked.
- **MenuNav:** `onMove` passes `'move'`, `'tab'` or `'adjust'`; confirm and back come from its own
  callbacks.
- **Pause:** the world plugin's `mix` plays the open and close from the app state's edges. A confirm
  within 250 ms (Resume chosen) covers the close.
- **Per-screen menu sounds** (`menuStepSound` in `src/ui/rpgMenus.ts`, called by App's MenuNav
  hooks with the item in focus, so the pad and the keyboard hear the same thing):
  - The Brick Phone: every move and confirm is `ui_phone_key`; confirming a shrine's CALL row
    (`data-shrine`) is `ui_phone_ring`. There is no incoming call.
  - The Map tab: moving onto a row with a pin (`data-pin`) is `ui_map_pin`.
  - Elsewhere: the usual `ui_move` and `ui_confirm`.
- **App cues:** `ui_class_select`, `ui_title_start`, `ui_spell_wheel_open`, `ui_map_open` and
  `ui_dialogue_blip` are played by App through `audio.cue`.
- **World-owned events** (`rpg.ts`): pickups and currency, chests and quest objects (by object id
  or model), shrines, quests, shops, gear and spells, gates, portals and fast travel, and the
  dungeon's doors, switches, geysers and respawns. Ids are in SOUND_MAP.md.

### 3.14 Combat, characters, enemies (`src/audio/cues/*`)

- **Player** (`player.ts`, 2D, sfx.player): swings, guard raise, block, parry, dodges, hurt, death
  and body fall, the tonic's layers, lock-on, the plunge fall loop, movement tech.
- **Hits** (`combat.ts` `impactId`): `sfx_staff_hit_{light,heavy,hard,crit,breakcrit,backstab}` by
  strike and target, bullet hits `sfx_bullet_hit_{flesh,metal}`, spell hits by element.
- **Enemies** (`enemies.ts`, `enemyVoices.ts`; spatial, sfx.enemy, 45 m): 17 voice families from
  the enemy's model, placeholder shape or def id, each with `sfx_en_<family>_{alert,attack,pain,death}`.
  Alert is derived from `brain.state` turning `engage` on me (presentation only). At most 6 enemy
  vocals at once, pain at most every 36 ticks per entity.
- **Bosses** (`bosses.ts`; sfx.boss, HRTF, 120 m): roars, wind-ups, signature attacks and pain per
  boss, and loops that follow the boss (burrow rumble, Glowie's drone and minigun).
- **Guns** (`guns.ts`): the `sfx_gun_*` entries are `synth`, so `gunSfx.ts` plays into
  `mixer.input('sfx', 'player')` for my gun, and through a panner at the muzzle into sfx.enemy for
  anyone else's. A recorded file takes over once its entry has one. A crit adds a tick on the ui
  bus. The gun synth's own throttle stays.
- **Spells** (`spells.ts`): wind-ups, releases, statuses, powers and Pacha spells. A Pacha spell fx
  the manifest does not know yet plays through `AudioManager.expansionSound`.
- **Flyover:** the Drake's far cry, at its position (`CombatPlugin.flyoverCry`), or flat
  (`sfx_boss_drake_flyover`) with none.
- **Never quieter than before:** a combat cue with no file plays the legacy sound that moment made
  before the overhaul.

### 3.15 Settings

- **Fields** (`src/ui/settings.ts`): `uiVolume` (default 0.8), `voiceVolume` (default 1) and `muted`
  (default false), sanitised like the others. Audio also reads `flash` (§3.9). The key stays
  `sow.settings`; an old save loads the defaults. The data epoch is unchanged.
- **Rows** (Settings → Audio): Master volume, Music, Effects, Ambience, Menu sounds, Mute. Mute sits
  last, so a stray A on the first row cannot silence the game. There is no Voices row until a voice
  line exists; `voiceVolume` is still kept and saved.
- **Mute:** persisted as `muted`, separate from master. The M key toggles it while playing or paused
  (not while a field takes typing, not with modifiers, not with the feedback window), with a toast.
  With the pad: Settings → Audio → Mute. The mixer's mute gain (§3.4) does the work; with no mixer,
  master goes to 0. Before the mixer attaches, Howler's master is 0 and the legacy effects volume
  is 0.
- **Apply:** `AudioManager.applySettings(s)` → the runtime's `applySettings` → `setMuted`,
  `setVolume` for master and the five buses, and each plugin's `settings()`. Before SR loads it
  stores the values, and Howler plays at master × the effects volume.

### 3.16 Unlock and robustness (`unlock.ts`, `AudioManager.ts`)

- **No context before a gesture.** Nothing creates the context at boot. Legacy preloads before it
  wait for `unlock()`, and so do the new engine's fetches (§3.5). Context creation is inside
  `AudioManager.unlock()`, which runs inside the gesture, and every step is caught: with no Web
  Audio the game runs with Howler's HTML5 fallback or silent.
- **Gestures:** `pointerdown`, `keydown`, `touchend` and `click` on `window` (capture, passive). They
  are never removed. Each calls `unlock()` whenever the context is locked: missing, or in any state
  but `'running'` (`'suspended'`, iOS `'interrupted'`, `'closed'`).
- **`unlock()`:** notes the state for the log; rebuilds a closed context (below); makes Howler
  create its context if there is none; runs Howler's own one-time unlock at once (`_unlockAudio`);
  attaches the mixer if SR has loaded; loads the deferred legacy preloads; resumes the context
  unless it is running or closed or the page is hidden.
- **Howler's context swap:** Howler 2.2.4's unlock, which its first Howl would otherwise run, closes
  any context not at 44.1 kHz (most desktops run at 48 kHz) and builds another. Run late, it left
  the mixer's graph on the closed context: the new music and sounds were silent and their clock
  stayed at 0. `unlock()` runs it before the mixer attaches (`tests/audio/robustness.test.ts`).
- **Pad:** `unlock.ts` reads `navigator.getGamepads()` from its own `requestAnimationFrame`. While
  locked, any button edge (up → down) is a gesture; buttons held when polling starts, or when the
  context locks again, don't count. While running it only reads `locked()`. Browsers may not count a
  pad press as user activation.
- **Hint:** while `audio.locked` and the last input device is the pad, the title shows one quiet
  line: "Sound is off until you click or press a key." (`src/ui/menus.ts`, `audioLocked` from App).
  It needs no input and clears when the context runs.
- **Without a gesture:** `visibilitychange` (to visible), `pageshow` (the back-forward cache) and an
  iOS `'interrupted'` state call `resume(why)`. It resumes only a context that has run once, is not
  running and is not closed, on a visible page. It never creates a context.
- **Closed context** (the hub took the page's audio, or the browser closed it): silent until the next
  gesture. That gesture's `unlock()` drops the runtime (stops its voices, ends its plugins), unloads
  every Howl, detaches the dead context from Howler, lets Howler build a new one, and loads a new
  runtime into it.
- **iOS silent switch:** respected. `navigator.audioSession` is never touched.
- **Never throws:** every `AudioManager` method catches and returns a safe value, with a one-time
  dev warning. A legacy file that fails to load is marked broken and never re-queued.
- **No clock for gameplay:** nothing outside `src/audio` reads the audio clock, and the runtime
  exposes none (AUDIO_SPEC §9 rule 4; `tests/audio/robustness.test.ts`).
- **`?audiolog=1`:** the URL flag (any build, never on by default) keeps `window.__audioLog`, an
  array of `{ t, from, to, reason, data? }` capped at 2000 entries. `t` is seconds since page load.
  It records the director's transitions, context states (`ctx:suspended → ctx:running`), resumes
  and the closed-context rebuild; any other runtime log is `{ from: kind, to: what }`.

### 3.17 Visibility and pause

- **Hidden:** the visibility gain ramps to 0 over 50 ms, then `ctx.suspend()`. **Visible:** the
  mixer resumes the context only if its hide suspended it, then ramps the gain to 1 over 150 ms
  once it runs.
- Sources keep their place, so music carries on where it was. A fight that starts in a hidden tab
  stays silent until the tab is shown.
- **Pause does not suspend.** The pause holds, the pause low-pass and the heartbeat's pause dip need
  the context running, and loops (the heartbeat, boss loops, fires) keep going quietly under the
  menu. Pause values: §3.8 modifiers.

## 4. How it respects the repo rules

- **Purity:** `src/sim` and `src/content` import nothing from `src/audio`
  (`tests/architecture.test.ts`). Audio reads `content` (pure data) and sim **types** only.
- **The view only:** audio sees the sim through `ReadonlySimView`, `SimEvent`, `Entity`,
  `DungeonEvent` and `GunAudioEvent` (redeclared from `GunTickEvent`). The architecture test bars
  `audio/` from importing `SimWorld`.
- **Commands:** audio sends no commands, is never authoritative and never branches gameplay.
- **Deferred chunk:** `audio/SoundRuntime.ts` is in `DEFERRED` in `tests/architecture.test.ts`, and
  `SoundRuntime` is in `optional` in `check-budgets.mjs`, whose static-import guard fails any static
  import of SR from the boot chunk.
- **Gamepad first:** every audio row works with the pad (sliders through `MenuNav.adjust`, Mute as a
  toggle). Unlock: §3.16. The hub feedback window stays keyboard-only and counts as paused.
- **Generated files:** `soundTable.ts` and `art/audio/sound_manifest.json` are generated
  (`npm run gen:sounds`). `IMPORTED.json` is untouched; owned audio passes by the §3.6 rule.
- **No sibling reads:** nothing reads a sibling repo at run time or in tests. The shared-pack files
  are copied in; QA measurements are committed (§5).

## 5. Asset and loudness QA

`tools/audio-qa.mjs` (`npm run qa:audio`) is a by-hand run that needs ffmpeg. It writes
`docs/audio/qa-measure.json` with one entry per file: `sha256`, `lufs`, `truePeak`, `samplePeak`,
`leadSilenceMs`, `seamClick`/`seamStep`/`seamJumpDb` (loops) and `aacLeadSec` (m4a).
`tests/audio/assetQa.test.ts` checks the committed file without ffmpeg: every audio file has an
entry with its current sha256, and every owned file meets the target of its manifest kind.

| Kind | Target |
|---|---|
| music bus, loops | −16 ±1 LUFS |
| music bus, all | ≤ −1.5 dBTP |
| ambience, loops | −24 ±2 LUFS |
| ambience, all | ≤ −3 dBTP |
| sfx | ≤ −1 dBFS sample peak |
| ui | ≤ −3 dBFS sample peak |
| sfx one-shots | leading silence < 5 ms (not `sfx_boss_phase_riser`, which is scheduled to end on a bar) |
| loops | no seam click |

A seam click is a sample step across the seam larger than 1.5× the file's 99.9th-percentile step
(and at least 0.02). The seam's level jump is information only: a loud downbeat after a quiet bar
end is music. The legacy flat files are placeholders from sproto-duel: measured, not held to the
targets. Every `aacLeadSec` measures 0, so no manifest entry sets `music.lead`.

## 6. Budget impact

| Budget | Before | After | Notes |
|---|---|---|---|
| Title shell (gzip, ≤ 150 KiB) | unchanged | unchanged | `main.ts` and the entry are untouched. |
| Critical to playable (≤ 6 MiB) | 459,144 B of flat `.webm` audio counted | unchanged rule | Only flat `.webm` files count. Owned audio lives in subfolders and loads by scope. |
| Deferred sound runtime (gzip) | — | **≤ 48 KiB** (was 40) | Measured 41 KiB at the overhaul's commit and 43.9 KiB after the architecture pass (spatial voices and occlusion, the director's fixes, voice stealing, the revive path). The generated table (486 entries then) is about 6 KiB of it; a denser format saves under 0.5 KiB. Loading the table as a fetched JSON would bring the chunk back under 40 KiB. 48 is the measurement plus about 10%. Nothing waits for the chunk. |
| Audio per scope (ogg) | — | boot ≤ 512 KiB of effects (the title track reported beside it), play ≤ 2 MiB, late ≤ 3 MiB, each `region:*` and `boss:*` ≤ 3 MiB, dream ≤ 2 MiB, dungeon reported | `check-budgets` sums the `.ogg` of every `new` and `generated` entry by scope, from `dist/` (run `npm run build` first); a sound in several scopes counts in each. |
| Region payloads (≤ 30 MiB under `world/`) | — | unchanged | Audio is not under `world/`. |
| Repo size | 0.9 MB audio | about 65 MB after the eleventh generation turn (music 37 MB, ambience 14 MB, sfx 12 MB, stingers 0.5 MB, ui 0.4 MB); 20 sounds are left | Each player downloads one format, by scope, on demand. |
| Memory | about 1 MB decoded | music ≤ 81 MB decoded (3 resident), sfx scopes about 15–25 MB, beds streamed | Low-memory devices stream music. |

Spec §2.3: the one raised budget is the sound runtime row, written up here and in
`scripts/check-budgets.mjs`.

## 7. Tests

| Test | Asserts |
|---|---|
| `tests/audio/manifest.test.ts` | `gen:sounds --check` clean; ids unique and named per §3.6; the legacy entries are exactly `SOUNDS` plus `musicBattle`; both formats of every variant of every entry with files; every owned file is an entry; fallbacks only to known legacy ids; music loops have a tempo block, stingers the music bus; `EVENT_OWNER` matches `src/sim/events.ts` and `DUNGEON_OWNER` every DungeonEvent; each trigger in one entry; every literal id in `cue('…')`, `play('…')` and `stream('…')` under `src/audio` and `src/app` is in the table. |
| `tests/audio/assetQa.test.ts` | §5. |
| `tests/audio/engine.test.ts` | Fake graph, fetch and clock: caps and stealing (victims picked first, 15 ms fade, global cap, music spared), rejections, round-robin, jitter, `minGapMs`, queue and lock behaviour, fallbacks and loop fallbacks, scopes and grace, the music LRU, loop points and loop time, the distance cull. |
| `tests/audio/mixer.test.ts` | Topology to the limiter with §9 values, the Howler reroute, keyed deepest-wins ducks with their own envelopes, holds, the low-pass stack, v² sliders, mute, the hidden-tab fade and suspend. |
| `tests/audio/spatial.test.ts` | Panners, the HRTF cap and hysteresis, distance gains, per-play overrides, the listener pose, occlusion. |
| `tests/audio/unlock.test.ts` | Gestures and pad edges resume from any non-running state; listeners stay; visible and `pageshow` resume without a gesture. |
| `tests/audio/robustness.test.ts` | The real AudioManager and runtime over fake Howler and Web Audio with every file missing: a session with no throw and no console noise; every public method survives a throwing runtime; recovery from suspended, interrupted and closed; mute; `?audiolog=1`; gameplay never reads the audio clock. |
| `tests/audio/musicDirector.test.ts` | Rows 1–5, 12, 13 and 15–17, the bar maths, region and combat hysteresis, kept places, stingers. |
| `tests/audio/musicSpec9.test.ts` | §9 music timing, the decoded grid, gridless crossfades, p1 → p2 with the place carried, cries at the boss, tinnitus by flash, the Drake's crack, the Unsung's phases, per-family stings. |
| `tests/audio/bossTension.test.ts` | explore → boss_intro → boss_p1 → phase 2 (riser on a bar) → boss_p2 → victory with the final blow; fallbacks; specials; every `BossDef` boss has a plan; elites by health. |
| `tests/audio/lowHealth.test.ts` | Enter and exit thresholds, the low-pass, the heartbeat's curves. |
| `tests/audio/combatCues.test.ts` | Every combat-owned event has its cue and nothing else plays; a hit sounds once; positions; `hit()` always accepted; enemy vocal caps; every id played is in the table. |
| `tests/audio/world.test.ts` | Zone keys per region, surfaces and decks, contact footsteps, no steps while riding, hooves by gait, menu kinds, world events; every id the world plays is in the table. |
| `tests/audio/spatialEmitters.test.ts` | Emitter selection, hysteresis, per-play reach, edge fade, occlusion, pending files stay silent. |
| `tests/audio/quality.test.ts` | Synths go into the mixer's nodes, never the destination; the gun throttle; the world plugin leaves scopes to the runtime and stops emitters outside the world; the synth bed leaves the hidden tab to the mixer. |
| `tests/ui/settings.test.ts`, `tests/ui/menu-audio.test.ts` | Old saves get the new defaults; M mutes; the phone and map menu sounds. |
| `tests/architecture.test.ts` | SR deferred; `audio/` sees only the view. |
| `tests/e2e/smoke.mjs` | Every hit has a sound; after Play the QA log has a music `→explore` entry (not `menu→explore`: a pad-only headless run may never unlock, so the director goes `off→explore`); no console errors. |

By-hand runs before a PR that touches audio (spec §8): a browser playtest (title → Sproutvale →
a camp fight → Scrapjaw) with `?audiolog=1` and no console errors; `npm run test:e2e:playthrough`
when menus or settings change; `npm run qa:audio` when files change.

## 8. Risks and open questions

- **Pad unlock:** browsers may refuse to resume from a pad press. The hint line is the fallback.
  Verify on Chrome, Firefox and Safari.
- **AAC loops in Safari:** priming and padding can click at the seam. `qa:audio` measures
  `aacLeadSec` (0 so far) and the seam click; `music.lead` is there if a file needs it.
- **Memory:** about 81 MB of decoded music at worst. The `deviceMemory` switch streams music
  instead.
- **Repo growth:** about +75 MB of audio in git at the full set. The owner's note says assets stay
  in git.
- **Elite bosses** (Wardens, the Great Fadeling, the Unsung) are detected by presentation only. A
  real `BossDef` would be a gameplay task.
- **PvP arena** (`PvpArenaMode.ts`) stays silent. It is out of scope.

## 9. How it was built

Step 0 put the seams in place without changing the sound: `api.ts`, `SoundRuntime.ts`, the three
plugin stubs, the manifest fragments, `gen:sounds`, and the final form of `Polish.ts` (`apply` →
`applySettings`, `event` → `audio.event`, `frame` → `audio.frame` with the camera, `cells`, `mode`
and `playerView`, `mix` → `audio.mix`) and App's seams (MenuNav kinds, Play and Continue unlock,
title, load at idle, quit, dungeon, gun, `presentHit`). Four work packages then each owned their
files: WP1 the engine, mixer, manifest tools, unlock and settings; WP2 music; WP3 combat cues and
App's `present*`; WP4 the world plugin, MenuNav and the foot contacts. A six-agent pass then
aligned the code with AUDIO_SPEC §9 (§10 lists where it differs).

What remains of step 0:

- `AudioPlugin.mix` exists because App runs no play frame while paused or at the title.
- `src/audio/legacy.ts`, the step-0 bridge, is down to `bindLegacy` and `legacyOf`: the effects
  volume and the expansion sound hook. Delete it when no cue imports it.
- `QaEntry.kind` (`debug/qaLog.ts`) has `'music' | 'audio'` for `rt.log`.

## 10. Deviations from AUDIO_SPEC §9

Each is deliberate. 18 in all.

**Manifest field names.** The runtime fields predate §9; renaming them means changing the
generator, the table, four fragments and every plugin and test for no change in behaviour.

1. **`music`:** we use `{ bpm, beatsPerBar, bars, lead?, loopEnd? }`, not `loopSeconds`. `loopEnd`
   is a position in the buffer (it differs from a length when a format has a lead-in), and only
   files shorter than their bars need it (`mus_explore_frostspine`, `musicBattle`). `bpm: 0` with
   `bars: 0` means no tempo. The decoded loop is the grid's truth either way (§3.5).
2. **`duck`:** we use `ducksMusic: <dB>`, the impact form only (250 ms hold, 30 ms attack, 300 ms
   release; 19 entries). The voice duck is not a field: any voice on the voice bus holds music
   −6 dB. There is no `{ db, holdMs }` form, because nothing needs another hold.
3. **`spatial`:** absent means 2D; an object `{ model?, ref?, max?, rolloff? }` means 3D (`{}` takes
   the defaults). There is no `"2d"` screen-x pan: this is a 3D game, and the player's own sounds are
   2D by playing without a position.
4. **`fallback`:** an object `{ legacy, rate?, gain?, loop? }`, absent for none. The rate and gain
   reproduce the pre-overhaul sound exactly. There is no `"synth:<name>"`: synth sounds are status
   `synth` and the code plays them (the guns).
5. **Statuses and case:** three statuses beyond §7 (`generated`, `pending`, `planned`, §3.6). Runtime
   fields are camelCase; the `source` block keeps the snake_case of AUDIO_SPEC §7 and the generation
   tools (`flow_id`, `generation_id`, `duration_seconds`, `prompt_influence`).

**Shared pack.**

6. The intro impact, phase hit and riser are copied in as status `new`, not `existing`:
   `check:assets` accepts a file in an audio subfolder only for `new` or `generated` with an
   ElevenLabs source. The source block carries `pack` and `pack_id`. The riser's id is
   `sfx_boss_phase_riser` (the pack's `sfx_boss_riser`).
7. The heartbeat is our own `sfx_lowhealth_heartbeat`, generated before the pack existed. It enters
   at §9's −8 dB, then swells to 0 dB and rate 1.25 as health runs out, so the danger is heard
   growing.

**Mixer and modifiers.**

8. **Pause** also ducks effects −12 dB: loops keep running under the menu (the heartbeat, boss
   loops, fires).
9. **Pause does not suspend the context:** the pause holds, the 900 Hz low-pass and the heartbeat's
   pause dip need it running. Only a hidden tab suspends.
10. **Final blow** also ducks the voice bus −12 dB, so nothing but the player's own sounds stays at
    level. "Non-player sfx" is the enemy, boss and world groups; the killing hit is in the player
    group and is exempt.
11. **The stinger duck and the boss intro dip** are dips on the director's music tracks, not holds
    on the music bus: a stinger plays on the music bus and must not duck itself. The values are
    §9's (stinger −8 dB, 50 ms, 500 ms).
12. **Elite and dungeon boss intros** dip −12 dB, not −18: they have no intro state, so the dip
    lands on a fight already under way.
13. **Before the mixer graph exists,** Howler's master gain (legacy sounds, the gun synth) still
    goes straight to the destination, and `mixer.input()` with no graph returns Howler's master.
    The graph lives in the deferred sound runtime (budget, §6) and is built on the first frame or
    gesture after the chunk loads. That leaves only the title's first moments, or a runtime that
    failed to load, without the limiter.

**Voices.**

14. **Music is never a victim of the global cap** (only of its own bus cap): a stolen loop is a hole
    in the score. `minGapMs` applies to one-shots only: restarting a loop is not a repeat.

**Music timing.**

15. **Low-memory devices** (`deviceMemory ≤ 4`) stream music: no bar quantisation, no rate changes,
    no kept place. Every transition there is a 1.5 s equal-power crossfade now. Media elements give
    no sample-accurate position or scheduled start, and a decoded track costs about 27 MB.
16. **A phase change with a generated riser** goes on the first bar at least 4.1 s ahead, not
    0.1 s, so the 4 s riser can end on it. Intro → p1 starts the theme now + 0.05 s, unquantised:
    the old tracks go and the theme's bar 1 is its own downbeat.

**Unlock and debugging.**

17. **The pad poll keeps running** for the page's life (one `locked()` read per frame while the
    context runs), so a pad can unlock again after an iOS interruption or a hub hand-back. A
    **closed context is rebuilt only inside the next gesture**: a context made outside one would
    start suspended and earn the browser's autoplay warning.
18. **`?audiolog=1` entries** may carry a `data` field, and the log also records context states,
    resumes and the closed-context rebuild, capped at 2000 entries. iOS and hub problems need the
    context's life in the same log as the music.

## 11. Spec items not built yet

From AUDIO_SPEC (§1–§9), its review (`ARCHITECTURE_REVIEW.md`) and the pass's open items, at
e749069:

**Files** (the biggest gap; generation stopped on the provider's daily limit,
`docs/audio/generated/pending/README.md`):

- **Boss themes (§5):** every family's pair exists (beast, sky, tyrant, arcane, `mus_unsung`,
  `mus_unsung_p2`; one take each). Missing: the epilogue `mus_old_song`. The warden family's
  `mus_boss_warden`/`_p2` nodes are on the flow but not run: the warden elites use the arcane pair
  (`bossTension.ts`).
- **Boss SFX:** every boss and elite sound with a flow node exists (the intro impact and phase
  riser/hit are shared-pack copies). `sfx_boss_summon` has a prompt in the manifest but no node: it
  plays its `bossRoar` stand-in. `pending/05_bosses.tsv` keeps only nodes to skip.
- **Other music:** `mus_pacha`, `mus_pacha_combat` and `mus_dream` (the chains fall back, §3.8).
- **Stingers:** `stg_boss_intro`, `stg_victory` and `stg_defeat` exist; 11 `stg_*` do not. Level
  up and quest complete play legacy stand-ins; the rest are skipped. The five per-family intro stings are in the manifest as
  `planned`.
- **Beds and emitters:** every bed, crowd and emitter loop is `planned`. Beds play the synth
  stand-ins; emitters, rain and crowds are silent.
- **Player and spells:** every player, pickup, shrine, spell and status sound with a flow node
  exists, except `sfx_staff_sunder` and `sfx_xp_gain` (prompts with nodes, but not in the
  manifest). The gun and bullet entries stay `synth`: their flow nodes are not run, because the
  code plays them.
- **Ungenerated sounds by status** (20 of 491):

  | Status | One-shots with a fallback (play a legacy stand-in) | One-shots with none (silent) | Loops (silent) |
  |---|---|---|---|
  | `pending` (15) | 9 | 4 | 2 |
  | `planned` (5) | 0 | 5 | 0 |
  | **Total** | **9** | **9** | **2** |

  The 2 loops are music (`mus_pacha_combat` and `mus_old_song`, covered by the director's chains).
  The 9 with a fallback are `sfx_boss_summon`, `sfx_enemy_slam`, `sfx_enemy_tell_charge` and six
  spell sounds. The 9 silent one-shots are music-bus cues: the five boss intros, `stg_edge_warning`,
  the two dream stingers and `sfx_tinnitus`. Each of the 20 has a flow node now, not run yet. Every bed, emitter,
  crowd, the rain and the thunder has its file. The 19 `synth` guns play their synth.
- **The resumed generations** in `docs/audio/generated/*.json` are not merged into the fragments
  yet.

**Engine and mixer:**

- **Looped fallbacks:** `fallback.loop` works, but no entry uses it, so every pending loop is
  silent at the engine.
- **The voice bus (§3):** nothing plays on it (no `vo_*` entries), so the voice duck never fires and
  the Voices row is hidden. Player vocals are effort sounds on sfx.player; there are no per-class
  voices.
- **Occlusion low-pass:** occlusion is gain only, for emitters only; voices have no filter node.
- **Region look-ahead:** the next region's scope does not load ahead of its edge (designed at 96 m).
- **Legacy fallbacks are centred:** `AudioManager.play` ignores `pos`, so a legacy stand-in for a
  spatial sound plays in the middle.
- **Stream rate:** `StreamHandle` has no rate, so the dream bed is only quieter, not slowed.

**Music:**

- **Stingers (§5):** no level-start, checkpoint or new-record stinger; the yard's `wave` plays
  nothing; there is no `stg_miniboss`.
- **The Edge Warden's burn** plays at once, not as a riser timed to end with the burn.
- **Discovery** is per session; it is not saved.
- **Stinger loudness (§9):** nothing checks that `stg_*` lands within ±3 LU of −16 LUFS; `qa:audio`
  holds non-loop music files to true peak only.

**World:**

- **Water footsteps:** there is no water query, so `sfx_fs_water` never plays.
- **Animals:** no `sfx_animal_*` entries, and no positions of visible animals to place them.
- **Pacha land beds and dungeon beds** (`amb_dungeon`) have no files; dungeons use the Rootdeep's.
- **Movement tech** is read from the player view, not sim events; the grapple's attach and zip are
  timed guesses.

**Tests and QA (§8):**

- **Coverage:** each plugin's test checks the ids its scripted events play, and the manifest test
  checks literal ids under `src/audio` and `src/app`. No single test proves that every id any code
  path can build (template ids such as `sfx_en_<family>_death`, or ids in `src/ui`) is in the
  table.
- **Asset QA** is our own `qa:audio`, not `process-audio.mjs --check`. The legacy flat
  placeholders still fail true peak (they are fallbacks only).
- **Browser playtest** (menu → first level → a boss, no console errors, director log): a by-hand
  run, not automated. The smoke test checks only `→explore`.
- **Cross-game conformance kit** (review, "Cross-game"): not built in this repo.
