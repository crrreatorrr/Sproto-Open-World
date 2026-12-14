# Pending generations (ElevenLabs daily Flows limit, 2026-12-14)

Generation stopped on a 429 `daily_generation_limit_reached` (the Creator plan's daily Flows
allowance, account-wide). Every node below is already on flow `XstQWlvlXf16Mrs03CCx`, labelled with
its sound id, with the prompt and settings from `docs/audio/prompts/<group>.json`. Every pending
SFX entry (groups 02–06) now has a node; none has run, so none was charged. 07_music's nodes are in 07_music.tsv.
To resume: run them with `creative_run_flow_nodes` (at most 5 node ids per call, 4 for music,
`generations_count: 1`), log each cost with `ledger.mjs add`, then process as in
`~/games/audio-overhaul/SESSION_BRIEF.md`.

| File | Group | Notes |
|---|---|---|
| 02_player_a.tsv | player (roll, backstep, perfect dodge, plunge, jetpack, staff swings/hits) | loops: plunge_fall, jetpack thrust/hover |
| 02_player_b.json entries with empty `files` | pickups, chest, lever, bell, tome, beacon, stone, shrine | node ids are in `../02_player_b.json` |
| 03_spells_guns.tsv | 104 spells and guns | loops: sfx_spell_charge_loop, arcane/fire travel, fire breath, gun rocket loop |
| 04_enemies_{a,b,c}.tsv | 270 enemy, robot, wildlife, mount sounds | every entry has a node; loops: imp propeller, robot laser, swarm, mount flight |
| 05_bosses.tsv | all boss sounds (127 nodes) | every entry has a node; loops: burrow_loop, glowie drone and minigun |
| 06_ambience.tsv | 33 beds, emitters, rain, thunder | 30 loops (`--loop`), thunder `--stereo` |
| 07_music.tsv | 07_music: 21 left (11 boss themes, mus_pacha, mus_dream, 8 stingers) | mus_boss_beast is done (one take); `mus_boss_unsung` runs with 2 takes; loops `--loop --bpm`; ~7,500 credits |
