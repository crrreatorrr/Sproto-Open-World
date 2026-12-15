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

Generation stopped on a 429 `daily_generation_limit_reached` (the Creator plan's daily Flows
allowance, account-wide). Every node below is already on flow `XstQWlvlXf16Mrs03CCx`, labelled with
its sound id, with the prompt and settings from `docs/audio/prompts/<group>.json`. Every pending
SFX entry (groups 02–06) now has a node; none has run, so none was charged. 07_music's nodes are in 07_music.tsv.
To resume: run them with `creative_run_flow_nodes` (at most 5 node ids per call, 4 for music,
`generations_count: 1`), log each cost with `ledger.mjs add`, then process as in
`~/games/audio-overhaul/SESSION_BRIEF.md`.

| File | Group | Notes |
|---|---|---|
| 02_player_a.tsv | player (backstep, perfect dodge, plunge, jetpack, staff swings and charge): 24 nodes, run from `sfx_player_backstep` (the roll and grapple release are done, see `../02_player_a.json`) | loops: plunge_fall, jetpack thrust/hover; `sfx_staff_sunder` is not in the manifest and `sfx_staff_hit_light_01`/`_02` are already generated (skip) |
| 02_player_b.json entries with empty `files` | pickups, chest, lever, bell, tome, beacon, stone, shrine | node ids are in `../02_player_b.json` |
| 03_spells_guns.tsv | 104 spells and guns | loops: sfx_spell_charge_loop, arcane/fire travel, fire breath, gun rocket loop |
| 04_enemies_{a,b,c}.tsv | 270 enemy, robot, wildlife, mount sounds | every entry has a node; loops: imp propeller, robot laser, swarm, mount flight |
| 05_bosses.tsv | nothing left to run (20 nodes, all to skip: the 3 shared-pack ids, 6 already generated, 11 not in the manifest); every boss sound is in `../05_bosses.json` | `sfx_boss_summon` has no node yet |
| 06_ambience.tsv | 33 beds, emitters, rain, thunder | 30 loops (`--loop`), thunder `--stereo` |
| 07_music.tsv | 07_music: 9 left (`mus_boss_warden`/`_p2`, `mus_pacha`, `mus_dream`, 5 stingers) | every boss theme the director uses is done (one take each); the warden pair is not used by the director (its elites play the arcane pair) and `stg_quest_start`/`stg_secret_found` are not in the manifest: skip those; loops `--loop --bpm` |
