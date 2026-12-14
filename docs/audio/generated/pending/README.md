# Pending generations (ElevenLabs daily Flows limit, 2026-12-14)

Generation stopped on a 429 `daily_generation_limit_reached` (the Creator plan's daily Flows
allowance, account-wide). Every node below is already on flow `XstQWlvlXf16Mrs03CCx`, labelled with
its sound id, with the prompt and settings from `docs/audio/prompts/<group>.json`. None has run, so
none was charged. To resume: run them with `creative_run_flow_nodes` (at most 10–20 node ids per
call, `generations_count: 1`), log each cost with `ledger.mjs add`, then process as in
`~/games/audio-overhaul/SESSION_BRIEF.md`.

| File | Group | Notes |
|---|---|---|
| 02_player_a.tsv | player (roll, backstep, perfect dodge, plunge, jetpack, staff swings/hits) | loops: plunge_fall, jetpack thrust/hover |
| 02_player_b.json entries with empty `files` | pickups, chest, lever, bell, tome, beacon, stone, shrine | node ids are in `../02_player_b.json` |
| 03_spells_guns.tsv | 104 spells and guns | loops: sfx_spell_charge_loop, arcane/fire travel, fire breath, gun rocket loop |
| 04_enemies_{a,b,c}.tsv | 270 enemy, robot, wildlife, mount sounds | 7 of part a have no node yet (see ../04_enemies_a.json); loops: imp propeller, robot laser, swarm, mount flight |
| 05_bosses.tsv | first 20 of 127 boss sounds | entries 20–126 not added yet |
| 06_ambience.tsv | 33 beds, emitters, rain, thunder | 30 loops (`--loop`), thunder `--stereo` |
| (none) | 07_music: 22 boss themes, mus_pacha, mus_dream, stingers | no nodes added yet (~8,000 credits) |
