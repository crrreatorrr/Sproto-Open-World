# Pending generations (ElevenLabs daily Flows limit, 2026-12-14)

Second turn (2026-12-14): 9 boss themes, 3 boss stingers and 30 boss SFX takes generated (4,531 credits), then
the daily limit again. The next batch was `sfx_boss_burrow_pain_02`, `sfx_boss_burrow_death`, `sfx_boss_burrow_tremor`,
`sfx_boss_drake_intro`, `sfx_boss_drake_roar_01` (refused whole, not charged).

Third turn (2026-12-14): 41 boss SFX takes generated (103 credits), from `sfx_boss_burrow_pain_02` to
`sfx_boss_broccoli_mortar`, then the daily limit again. In the last batch only `sfx_boss_broccoli_mortar` ran;
`sfx_boss_broccoli_exhale`, `sfx_boss_broccoli_death`, `sfx_boss_glowie_intro` and `sfx_boss_glowie_drone_loop` were
refused, not charged. The player sounds (02) have not started.

Fourth turn (2026-12-15): the last 35 boss SFX, `sfx_elite_hush_wave`, `sfx_grapple_release` and the three
player rolls generated (40 takes, 103 credits), then the daily limit. The next batch, `sfx_player_backstep`,
`sfx_player_dodge_perfect`, `sfx_player_plunge_fall`, `sfx_player_plunge_impact`, `sfx_jetpack_ignite`, was refused
whole (not charged).

Fifth turn (2026-12-15): 180 takes (269 credits): the rest of the player sounds (21), the pickups, progression,
interactables and shrine sounds (19), the 61 pending spell and status sounds (with the rocket explosions) and the
first 79 enemy sounds, from `sfx_en_sprout_alert_01` to `sfx_en_agent_death_01`. Then the daily limit: the next batch,
`sfx_en_agent_death_02`, `sfx_en_bird_alert_01`/`_02`, `sfx_en_bird_attack_01`/`_02`, was refused whole (not charged).
`sfx_en_agent_death` plays its one take until `_02` exists. The 32 gun and bullet nodes in 03 are skipped: those
entries are `synth`, played by the code.

Sixth turn (2026-12-16): the daily limit came on the first batch. `sfx_en_agent_death_02`, `sfx_en_bird_alert_01`/`_02`
and `sfx_en_bird_attack_01` generated (4 takes, 5 credits); `sfx_en_bird_attack_02` was refused (not charged).
`sfx_en_agent_death` now has both takes; `sfx_en_bird_attack` plays its one take until `_02`/`_03` exist.

Seventh turn (2026-12-16): 42 takes (50 credits): the rest of the bird voices (`sfx_en_bird_attack` now has all three
takes), the moth, critter and beast voices, and the blob alerts and attacks. Then the daily limit: the next batch,
`sfx_en_blob_pain_01`–`_03` and `sfx_en_blob_death_01`/`_02`, was refused whole (not charged).

Eighth turn (2026-12-16): 35 takes (42 credits): the blob pain and death voices, the serpent, crystal and husk voices,
and `sfx_en_ember_alert_01`. Then the daily limit, mid-batch: `sfx_en_husk_death_02` and `sfx_en_ember_alert_02` were
refused (not charged). `sfx_en_husk_death` and `sfx_en_ember_alert` play their one take until `_02` exists.

Ninth turn (2026-12-16): 1 take (2 credits), `sfx_en_husk_death_02`, so `sfx_en_husk_death` plays both takes (its first
file is renamed back to `sfx_en_husk_death_01`). The daily limit refused `sfx_en_ember_alert_02` in the same batch (not
charged), so `sfx_en_ember_alert` still plays its one take.

Tenth turn (2026-12-16): 15 takes (22 credits): `sfx_en_ember_alert_02` (so `sfx_en_ember_alert` plays both takes; its
first file is renamed back to `sfx_en_ember_alert_01`), the rest of the ember voices, `sfx_en_spirit_sing_01`–`_03`,
`sfx_en_spirit_pages`, `sfx_en_robot_laser_charge` and `sfx_en_spore_puff_01`. The daily limit refused
`sfx_en_robot_rivet_01`/`_02` in the last batch (not charged); `sfx_en_spore_puff_02` was not run, so `sfx_en_spore_puff`
plays its one take until it exists.

Eleventh turn (2026-12-16): 80 takes (2,331 credits), with no daily limit: `sfx_en_spore_puff_02` (its first file is
renamed back to `sfx_en_spore_puff_01`), the 16 enemy stand-in takes (`sfx_enemy_*` swings, tell, projectiles, spawn and
stagger, the robot rivets and seed pops), the training dummy, camp horn, add-call bell, coin ring and whine charge, the
mount set (18 takes), all 33 ambience rows (beds, emitters, crowds, rain, singing ice and thunder), `mus_pacha`,
`mus_dream`, `stg_level_up`, `stg_quest_complete` and `stg_region_discover`. Every node that has a manifest entry has
now run. Five beds needed a second processing pass (four over −3 dBTP, `amb_dream`'s seam), and `amb_valley_village`
a sixth; see their records in `../06_ambience.json`.

Set up for the twelfth turn (2026-12-16, nothing run): 20 new nodes, one per sound that still has no file,
estimated at 1,260 credits. `mus_pacha_combat` is at 152 BPM in G Lydian, double `mus_pacha`'s 76: its 40 bars
last as long as `mus_pacha`'s 20, so the two share a bar grid. The boss intro stingers are in their own theme's key,
and the dream stingers are in `mus_dream`'s E-flat major. `mus_old_song` is sung, wordless, with custom `ooh`/`la`
lyrics. Queue: `sfx_enemy_slam`, `sfx_enemy_tell_charge`, `sfx_boss_summon`, `sfx_tinnitus`, the five boss intros,
`stg_edge_warning`, `mus_pacha_combat`, `mus_old_song`, the six spells, then the dream stingers.

Twelfth turn (2026-12-16): 6 takes (97 credits): `sfx_enemy_slam`, `sfx_enemy_tell_charge`, `sfx_tinnitus` and
the beast, sky and tyrant intro stings. The daily limit refused `sfx_boss_summon` in the second batch (not
charged); the other four in that batch ran. Left to run, in this order: `sfx_boss_summon`, the arcane and unsung
intro stings, `stg_edge_warning`, `mus_pacha_combat`, `mus_old_song`, the six spells, the two dream stingers
(14 nodes, about 1,162 credits).

Thirteenth turn (2026-12-16): the 14 takes (1,158 credits), with no daily limit: `sfx_boss_summon`, the arcane
and unsung intro stings, `stg_edge_warning`, `mus_pacha_combat`, `mus_old_song`, the six spells and the two dream
stingers. Every sound in the manifest now has its file. `mus_pacha_combat`'s take was 41.98 bars, so it was
processed with a two-bar seam crossfade (`--xfade-bars 2`): 40 bars, as long as `mus_pacha`'s 20.

Every node with a manifest entry has run. The rows left in these TSVs are nodes on flow
`XstQWlvlXf16Mrs03CCx` that are not to run (see the table). Generation is limited by the Creator plan's daily
Flows allowance (a 429 `daily_generation_limit_reached`, account-wide, not charged). To run one: `creative_run_flow_nodes`
(at most 5 node ids per call, 4 for music, `generations_count: 1`), log each cost with `ledger.mjs add`, then
process as in `~/games/audio-overhaul/SESSION_BRIEF.md`.

| File | Group | Notes |
|---|---|---|
| 02_player_a.tsv | nothing left to run (3 nodes, all to skip) | `sfx_staff_sunder` is not in the manifest and `sfx_staff_hit_light_01`/`_02` are already generated |
| 02_player_b.json entries with empty `files` | only `sfx_xp_gain`, which is not in the manifest (skip) | every other entry is generated |
| 03_spells_guns.tsv | 43 left, none to run: 32 guns and bullets (`synth`: the code plays them) and 11 not in the manifest (arcane/fire travel, gun rocket loop, terrain hits, whiz, shells, swap) | the spells are done, see `../03_spells_guns.json` |
| 04_enemies_{a,b,c}.tsv | 52 left, none to run: none is in the manifest (the animal calls, the extra robot, bird, ember and swarm sounds) | loops: imp propeller, robot laser, swarm, mount flight |
| 05_bosses.tsv | 20 left, none to run (the 3 shared-pack ids, 6 already generated, 11 not in the manifest); every boss sound is in `../05_bosses.json` | `sfx_tinnitus` is filed here with the boss tension cues |
| 06_ambience.tsv | nothing left: every row is in `../06_ambience.json` | thunder is on the ambience bus, so it went to `audio/ambience` |
| 07_music.tsv | 4 left, none to run: `mus_boss_warden`/`_p2`, `stg_quest_start` and `stg_secret_found` | every boss theme the director uses is done (one take each); the warden pair is not used by the director (its elites play the arcane pair) and `stg_quest_start`/`stg_secret_found` are not in the manifest: skip those; loops `--loop --bpm` |
