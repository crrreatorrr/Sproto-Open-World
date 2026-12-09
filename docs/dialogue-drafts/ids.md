# Content ids for the Pacha expansion: the single table

Status: draft, checked 2026-12-08. Every content builder works from this file. It records the ids as the seven drafts in this folder now use them (`dreamersPath.md`, `bellmere.md`, `willowrun.md`, `maple.md`, `frostspine.md`, `pacha.md`, `life.md`). Where a draft and this file disagree, this file is right and the draft is stale.

Rules the drafts follow:

1. **Quest ids** belong to the pack that owns the region: `q_bellmere_*`, `q_willowrun_*`, `q_maple_*`, `q_frost_*`, plus the Dreamer's Path and Pacha ids. Any other file that refers to a quest uses the owner's id.
2. **Graph ids** are the spec's npc id without `npc_` (`npc_wren` is graph `wren`). Additions to a graph that already exists use its real id: `elder_pepe`, `collector_pepe` and `weaver_tansy` are in `src/content` (`dialogue.ts`, `packs/c4.ts`); `granny_nod` and `pip` are defined by `dreamersPath.md` and `bellmere.md`, and `pacha.md` adds nodes to them.
3. **Verse flags** are `verse.bells`, `verse.storms`, `verse.embers` and `verse.frost`, each set once, by its questline's last quest's own `rewards` in the regional pack (see the decisions at the end). The giver's verse node only plays the reading; its one-time showing uses its own once-flag (`dialogue.bellmere.verse_read`, `willowrun.verse_sung`).
4. **Mastery flags** are `mastery.<n>` for n = 2 to 10, set by the sim (implementation plan, Task G1).
5. **Shops** are `grand_wizard` and `mags_pedlar` (and `fennel`, see the merchants table). **Shrine** id for the Waking Glade is `shrine_pacha_glade`.

## Quests (57)

Pack is the draft that defines the quest. Giver is the graph whose `startQuest` begins it. "Kind" is main (with its place in the line) or side; Act One and the Pacha story quests are all main-line, Pacha's extras are side.

| Quest id | Pack | Title | Giver (graph id) | Kind |
|---|---|---|---|---|
| `q_restless_nights` | dreamersPath | Restless Nights | `elder_pepe` (Elder Pepe) | main A1 |
| `q_first_dream` | dreamersPath | The First Dream | `granny_nod` (Granny Nod) | main A2 |
| `q_holding_on` | dreamersPath | Holding On | `granny_nod` (Granny Nod) | main A3 |
| `q_beyond_the_plane` | dreamersPath | Beyond the Plane | `voice_in_dream` (The Voice in the Dream) | main A4 |
| `q_deep_door` | dreamersPath | The Deep Door | `collector_pepe` (Collector Pepe) | main A5 |
| `q_bellmere_silent_bell` | bellmere | The Silent Bell | `mayor_gilda` (Mayor Gilda Pepe) | main 1 |
| `q_bellmere_sticky_feathers` | bellmere | Sticky Feathers | `pip` (Pip) | main 2 |
| `q_bellmere_tide` | bellmere | What the Tide Brought | `wren` (Harbourmistress Wren) | main 3 |
| `q_bellmere_recasting` | bellmere | Recasting | `old_tolly` (Old Tolly) | main 4 |
| `q_bellmere_ring_true` | bellmere | Ring It True | `mayor_gilda` (Mayor Gilda Pepe) | main 5 |
| `q_bellmere_pips_purse` | bellmere | Pip's Purse | `pip` (Pip) | side |
| `q_bellmere_keeps_watch` | bellmere | The Keep's Watch | `sergeant_brass` (Sergeant Brass) | side |
| `q_willowrun_wilting_season` | willowrun | Wilting Season | `granny_fern` (Granny Fern) | main 1 |
| `q_willowrun_samples` | willowrun | Samples | `doctor_sprig` (Doctor Sprig) | main 2 |
| `q_willowrun_wheel` | willowrun | The Wheel Without Water | `hazel` (Millwright Hazel) | main 3 |
| `q_willowrun_lightning` | willowrun | Catch the Lightning | `hazel` (Millwright Hazel) | main 4 |
| `q_willowrun_first_storm` | willowrun | The First Storm in a Year | `granny_fern` (Granny Fern) | main 5 |
| `q_willowrun_bos_flock` | willowrun | Bo's Flock | `shepherd_bo` (Shepherd Bo) | side |
| `q_willowrun_ferrymans_toll` | willowrun | The Ferryman's Toll | `ferryman_lute` (Ferryman Lute) | side |
| `q_maple_dark_terrace` | maple | The Dark Terrace | `keeper_juniper` (Keeper Juniper) | main 1 |
| `q_maple_koi_oil` | maple | Oil from the Ponds | `lamplighter_ember` (Lamplighter Ember) | main 2 |
| `q_maple_stalked_path` | maple | The Stalked Path | `lamplighter_ember` (Lamplighter Ember) | main 3 |
| `q_maple_pagoda_flame` | maple | The Pagoda Flame | `keeper_juniper` (Keeper Juniper) | main 4 |
| `q_maple_light_kept_out` | maple | What the Light Kept Out | `keeper_juniper` (Keeper Juniper) | main 5 |
| `q_maple_bonsai_bamboo` | maple | Bonsai's Bamboo | `gardener_bonsai` (Gardener Bonsai) | side |
| `q_maple_still_mind` | maple | The Still Mind | `master_still` (Master Still) | side |
| `q_frost_up_the_trail` | frostspine | Up the Frost Trail | `guide_hollis` (Guide Hollis) | main 1 |
| `q_frost_tracks_in_snow` | frostspine | Tracks in the Snow | `innkeeper_marrow` (Innkeeper Marrow) | main 2 |
| `q_frost_watch_fire` | frostspine | The Watch Fire | `old_flint` (Old Watcher Flint) | main 3 |
| `q_frost_voices_on_ridge` | frostspine | Voices on the Ridge | `old_flint` (Old Watcher Flint) | main 4 |
| `q_frost_the_frozen_song` | frostspine | The Frozen Song | `climber_juno` (Climber Juno) | main 5 |
| `q_frost_firewood` | frostspine | Firewood for Tarnhollow | `cook_pottage` (Cook Pottage) | side |
| `q_frost_hollis_route` | frostspine | Hollis's Old Route | `guide_hollis` (Guide Hollis) | side |
| `q_waking_in_pacha` | pacha | Waking in Pacha | `grand_wizard` (The Grand Wizard) | main P1 |
| `q_ropes_of_magic` | pacha | The Ropes of Magic | `grand_wizard` (The Grand Wizard) | main P2 |
| `q_wizards_gifts` | pacha | The Wizard's Gifts | `grand_wizard` (The Grand Wizard) | main P3 |
| `q_trial_embers` | pacha | The Trial of Embers | `grand_wizard` (The Grand Wizard) | main P4 |
| `q_trial_frost` | pacha | The Trial of Frost | `grand_wizard` (The Grand Wizard) | main P5 |
| `q_trial_storms` | pacha | The Trial of Storms | `grand_wizard` (The Grand Wizard) | main P6 |
| `q_trial_bells` | pacha | The Trial of Bells | `grand_wizard` (The Grand Wizard) | main P7 |
| `q_the_unsung` | pacha | The Unsung | `grand_wizard` (The Grand Wizard) | main P8 |
| `q_last_verse` | pacha | The Last Verse | `elder_pepe` (Elder Pepe) | main P9 |
| `q_lost_pages` | pacha | Lost Pages | `fennel` (Wandwright Fennel) | side |
| `q_pips_echo` | pacha | Pip's Echo | `echo_of_pip` (The Echo of Pip) | side |
| `q_lucid_hunts` | pacha | Lucid Hunts | `grand_wizard` (The Grand Wizard) | side |
| `q_ley_lines` | pacha | Ley Lines | `grand_wizard` (The Grand Wizard) | side |
| `q_dream_secrets` | pacha | Dream Secrets | `granny_nod` (Granny Nod) | side |
| `q_painters_pigment` | life | The Painter's Pigment | `easel` (Easel) | side |
| `q_divers_ring` | life | The Diver's Ring | `splash` (Splash) | side |
| `q_mastery_trial_3` | pacha | Mastery Trial: Rank 3 | `grand_wizard` (The Grand Wizard) | side |
| `q_mastery_trial_4` | pacha | Mastery Trial: Rank 4 | `grand_wizard` (The Grand Wizard) | side |
| `q_mastery_trial_5` | pacha | Mastery Trial: Rank 5 | `grand_wizard` (The Grand Wizard) | side |
| `q_mastery_trial_6` | pacha | Mastery Trial: Rank 6 | `grand_wizard` (The Grand Wizard) | side |
| `q_mastery_trial_7` | pacha | Mastery Trial: Rank 7 | `grand_wizard` (The Grand Wizard) | side |
| `q_mastery_trial_8` | pacha | Mastery Trial: Rank 8 | `grand_wizard` (The Grand Wizard) | side |
| `q_mastery_trial_9` | pacha | Mastery Trial: Rank 9 | `grand_wizard` (The Grand Wizard) | side |
| `q_mastery_trial_10` | pacha | Mastery Trial: Rank 10 | `grand_wizard` (The Grand Wizard) | side |

Gating that is quest data and not dialogue: `q_trial_embers` needs `verse.embers` and `mastery.2`; `q_trial_frost` needs `verse.frost` and `mastery.3`; `q_trial_storms` needs `verse.storms` and `mastery.4`; `q_trial_bells` needs `verse.bells` and `mastery.5`; `q_the_unsung` needs all four Hearts and `mastery.6`; `q_mastery_trial_<n>` needs `mastery.<n>`; `q_last_verse` starts when `q_the_unsung` is done.

## NPCs and dialogue graphs

Graph id = spec npc id without `npc_`. Model is `npc_<graph id>` unless the spec says otherwise. "Adds to" means the graph is defined elsewhere and this pack only adds `entry` rules (at the front) and nodes.

| Graph id | Pack | Character | Notes |
|---|---|---|---|
| `granny_nod` | dreamersPath | Granny Nod | defined in dreamersPath; pacha adds `lv_page`, `ds_*` before her `after_deep` rule |
| `voice_in_dream` | dreamersPath | The Voice in the Dream |  |
| `elder_pepe` | game | Elder Pepe | existing (`dialogue.ts`). Adds: dreamersPath (A1, `a1_*`, `a5_after`) and pacha (`lv_*`, at the very front) |
| `collector_pepe` | game | Collector Pepe | existing (`dialogue.ts`). Adds: dreamersPath (A5, `a5_*`) |
| `weaver_tansy` | game | Tansy the Weaver | existing (`packs/c4.ts`). Adds: dreamersPath (`a1_thread`, `a1_thread_after`) |
| `mayor_gilda` | bellmere | Mayor Gilda Pepe |  |
| `pip` | bellmere | Pip | defined in bellmere; pacha adds `pe_pip`, `pe_pip_busy` |
| `wren` | bellmere | Harbourmistress Wren | Harbourmistress Wren (spec `npc_wren`) |
| `old_tolly` | bellmere | Old Tolly |  |
| `sergeant_brass` | bellmere | Sergeant Brass |  |
| `hazel` | willowrun | Millwright Hazel | Millwright Hazel Pepe (spec `npc_hazel`) |
| `granny_fern` | willowrun | Granny Fern |  |
| `doctor_sprig` | willowrun | Doctor Sprig |  |
| `shepherd_bo` | willowrun | Shepherd Bo |  |
| `ferryman_lute` | willowrun | Ferryman Lute |  |
| `keeper_juniper` | maple | Keeper Juniper |  |
| `lamplighter_ember` | maple | Lamplighter Ember |  |
| `gardener_bonsai` | maple | Gardener Bonsai |  |
| `master_still` | maple | Master Still |  |
| `guide_hollis` | frostspine | Guide Hollis |  |
| `innkeeper_marrow` | frostspine | Innkeeper Marrow |  |
| `climber_juno` | frostspine | Climber Juno |  |
| `old_flint` | frostspine | Old Watcher Flint |  |
| `cook_pottage` | frostspine | Cook Pottage |  |
| `grand_wizard` | pacha | The Grand Wizard | also the merchant `grand_wizard`; the Voice in the Dream is him (never said until `unsung_done`) |
| `fennel` | pacha | Wandwright Fennel | also the merchant `fennel` |
| `echo_of_pip` | pacha | The Echo of Pip |  |
| `fizz` | pacha | Fizz |  |
| `mira` | pacha | Mira |  |
| `spud` | pacha | Spud |  |
| `talking_mushrooms` | pacha | Morel | four speakers in one graph (Morel, Button, Parasol, Stump); the spec says five mushrooms, see Open points |
| `dill` | life | Dill |  |
| `bean` | life | Bean |  |
| `honey_pepe` | life | Honey Pepe |  |
| `baker_rye` | life | Baker Rye |  |
| `fisher_reed` | life | Fisher Reed |  |
| `postie_clover` | life | Postie Clover |  |
| `postie_clover_barks` | life | Postie Clover | bark-only graph, picks the bark by quest state |
| `lark_busker` | life | Lark |  |
| `lark_busker_barks` | life | Lark | bark-only graph, picks the bark by quest state |
| `coral_fishmonger` | life | Coral |  |
| `ferro_boatman` | life | Ferro |  |
| `miss_quill` | life | Miss Quill |  |
| `sweeper_tib` | life | Sweeper Tib | reacts to `q_bellmere_pips_purse` |
| `tuck` | life | Tuck |  |
| `suds` | life | Suds |  |
| `dock_kid_a` | life | Dock Kid |  |
| `dock_kid_b` | life | Dock Kid |  |
| `brushwell` | life | Brushwell |  |
| `brother_rake` | life | Brother Rake |  |
| `pilgrim_sage` | life | Pilgrim Sage |  |
| `herder_brindle` | life | Herder Brindle |  |
| `old_rook` | life | Old Rook |  |
| `ice_fisher_a` | life | Tall Ice Fisher |  |
| `ice_fisher_b` | life | Round Ice Fisher |  |
| `easel` | life | Easel |  |
| `splash` | life | Splash |  |
| `knotwell` | life | Knotwell |  |
| `old_murmur` | life | Old Murmur |  |
| `truffle` | life | Truffle |  |
| `wick` | life | Wick |  |
| `bard_tamberly` | life | Bard Tamberly | moves hub to hub; stop picked by the flag `bard.stop` |
| `mags_pedlar` | life | Mags | also the merchant `mags_pedlar` |

## Flags

Sets and reads are dialogue nodes (`graph.node`, or `graph entry` for an entry rule) unless said otherwise.

| Flag | Set by | Read by |
|---|---|---|
| `verse.bells` | `q_bellmere_ring_true` rewards (reading once-flag: `dialogue.bellmere.verse_read`) | `mayor_gilda entry` (one-shot reading); `grand_wizard entry` (`verse_bells`), `grand_wizard.hunts_info2`; quest data: `q_trial_bells` prerequisite |
| `verse.embers` | `q_maple_light_kept_out` rewards | `grand_wizard entry` (`verse_embers`); quest data: `q_trial_embers` prerequisite |
| `verse.frost` | the Frostspine's last quest's rewards | `grand_wizard entry` (`verse_frost`); quest data: `q_trial_frost` prerequisite |
| `verse.storms` | `q_willowrun_first_storm` rewards (song once-flag: `willowrun.verse_sung`) | `granny_fern entry` (one-shot song); `grand_wizard entry` (`verse_storms`), `grand_wizard.hunts_info2`; quest data: `q_trial_storms` prerequisite |
| `mastery.2` | the sim, when rank 2 is reached (G1) | quest data: `q_trial_embers`; the shop's `after` gates |
| `mastery.3` | the sim, when rank 3 is reached (G1) | `grand_wizard.work_menu`; `grand_wizard.mt_menu`; quest data: `q_mastery_trial_3`, `q_trial_frost`; the shop's `after` gates |
| `mastery.4` | the sim, when rank 4 is reached (G1) | `grand_wizard.mt_menu`; quest data: `q_mastery_trial_4`, `q_trial_storms`; the shop's `after` gates |
| `mastery.5` | the sim, when rank 5 is reached (G1) | `grand_wizard.mt_menu`; quest data: `q_mastery_trial_5`, `q_trial_bells`; the shop's `after` gates |
| `mastery.6` | the sim, when rank 6 is reached (G1) | `grand_wizard.mt_menu`; quest data: `q_mastery_trial_6`, `q_the_unsung`; the shop's `after` gates |
| `mastery.7` | the sim, when rank 7 is reached (G1) | `grand_wizard.mt_menu`; `grand_wizard.mt_menu2`; quest data: `q_mastery_trial_7`; the shop's `after` gates |
| `mastery.8` | the sim, when rank 8 is reached (G1) | `grand_wizard.mt_menu2`; quest data: `q_mastery_trial_8`; the shop's `after` gates |
| `mastery.9` | the sim, when rank 9 is reached (G1) | `grand_wizard.mt_menu2`; quest data: `q_mastery_trial_9`; the shop's `after` gates |
| `mastery.10` | the sim, when rank 10 is reached (G1) | `grand_wizard.mt_menu2`; quest data: `q_mastery_trial_10`; the shop's `after` gates |
| `bard.stop` | the sim, value 1 to 6, when Tamberly moves | `bard_tamberly entry` |
| `dialogue.a1.after` | `elder_pepe.a1_after` | `elder_pepe entry` |
| `dialogue.a5.after` | `elder_pepe.a5_after` | `elder_pepe entry` |
| `dream.lucid_plus30` | `voice_in_dream.a3_voice`; or the `q_holding_on` reward instead (open point) | the sim (Dreamcatcher lucidity cap) |
| `dream.thread_given` | `weaver_tansy.a1_thread` | `weaver_tansy entry` |
| `story.wizard_is_first_sproto` | `grand_wizard.reveal4` | nothing yet |
| `wiz.heard.bells` | `grand_wizard.verse_bells` | `grand_wizard entry` |
| `wiz.heard.embers` | `grand_wizard.verse_embers` | `grand_wizard entry` |
| `wiz.heard.frost` | `grand_wizard.verse_frost` | `grand_wizard entry` |
| `wiz.heard.ley` | `grand_wizard.ley_done` | `grand_wizard entry` |
| `wiz.heard.storms` | `grand_wizard.verse_storms` | `grand_wizard entry` |
| `wiz.heard.unsung` | `grand_wizard.unsung_offer` | `grand_wizard entry` |
| `dialogue.q_frost_firewood.done` | `cook_pottage.done2` | nothing yet |
| `dialogue.q_frost_the_frozen_song.done` | `climber_juno.q5_done3` | nothing yet |
| `dialogue.q_frost_tracks_in_snow.done` | `innkeeper_marrow.q2_done2` | nothing yet |
| `dialogue.q_frost_voices_on_ridge.done` | `climber_juno.q4_done3` | nothing yet |
| `dialogue.q_maple_bonsai_bamboo.done` | `gardener_bonsai.done2` | nothing yet |
| `dialogue.q_maple_dark_terrace.done` | `keeper_juniper.q1_done2` | nothing yet |
| `dialogue.q_maple_koi_oil.done` | `lamplighter_ember.q2_done2` | nothing yet |
| `dialogue.q_maple_light_kept_out.done` | `keeper_juniper.q5_done3` | nothing yet |
| `dialogue.q_maple_stalked_path.done` | `lamplighter_ember.q3_done2` | nothing yet |
| `dialogue.q_maple_still_mind.done` | `master_still.done2` | nothing yet |

Flags the drafts set once each: every flag above with a dialogue setter has exactly one setter. The `dialogue.q_*.done` flags are for later entry rules and nothing reads them yet.

## Items the dialogue gives or checks

| Item id | Gives / checks (graph.node) | Comes from |
|---|---|---|
| `itm_moon_thread` | gives `weaver_tansy.a1_thread` | dreamersPath (spec id) |
| `itm_nightcap_spore` | checks `grand_wizard entry`, `grand_wizard.hunts_info2` | pacha (made up; the spec says `itm_hunt_trophy` x3); the hunt boss drops it |
| `itm_tyrants_quill` | checks `grand_wizard entry`, `grand_wizard.hunts_info2` | pacha (made up; the spec says `itm_hunt_trophy` x3); the hunt boss drops it |
| `itm_calfs_spark` | checks `grand_wizard entry`, `grand_wizard.hunts_info2` | pacha (made up; the spec says `itm_hunt_trophy` x3); the hunt boss drops it |
| `itm_sigil_light` | checks `grand_wizard.l0` | pacha (spec `itm_sigil_<lesson>`); the lesson Construct drops it |
| `itm_sigil_embers` | checks `grand_wizard.l1` | pacha (spec `itm_sigil_<lesson>`); the lesson Construct drops it |
| `itm_sigil_frost` | checks `grand_wizard.l2` | pacha (spec `itm_sigil_<lesson>`); the lesson Construct drops it |
| `itm_sigil_storms` | checks `grand_wizard.l3` | pacha (spec `itm_sigil_<lesson>`); the lesson Construct drops it |
| `itm_sigil_weaving` | checks `grand_wizard.l4` | pacha (spec `itm_sigil_<lesson>`); the lesson Construct drops it |
| `itm_seers_eye` | gives `grand_wizard.g_eye`; checks `grand_wizard.teach_menu` | pacha (spec id); given at `g_eye` |
| `itm_ley_compass` | checks `grand_wizard.work_menu` | pacha (spec id); a reward in the Glade cache of `q_wizards_gifts` |
| `itm_rank_sigil_3` | checks `grand_wizard.mt_3` | pacha (spec `itm_rank_sigil_<n>`); the Rank Construct drops it |
| `itm_rank_sigil_4` | checks `grand_wizard.mt_4` | pacha (spec `itm_rank_sigil_<n>`); the Rank Construct drops it |
| `itm_rank_sigil_5` | checks `grand_wizard.mt_5` | pacha (spec `itm_rank_sigil_<n>`); the Rank Construct drops it |
| `itm_rank_sigil_6` | checks `grand_wizard.mt_6` | pacha (spec `itm_rank_sigil_<n>`); the Rank Construct drops it |
| `itm_rank_sigil_7` | checks `grand_wizard.mt_7` | pacha (spec `itm_rank_sigil_<n>`); the Rank Construct drops it |
| `itm_rank_sigil_8` | checks `grand_wizard.mt_8` | pacha (spec `itm_rank_sigil_<n>`); the Rank Construct drops it |
| `itm_rank_sigil_9` | checks `grand_wizard.mt_9` | pacha (spec `itm_rank_sigil_<n>`); the Rank Construct drops it |
| `itm_rank_sigil_10` | checks `grand_wizard.mt_10` | pacha (spec `itm_rank_sigil_<n>`); the Rank Construct drops it |

Other item ids named in the drafts, in quest steps and rewards (not touched by dialogue): see each draft's quest tables. They follow the spec ids (`itm_verse_of_bells`, `itm_verse_of_storms`, `itm_verse_of_embers`, `itm_verse_of_frost`, `itm_last_verse`, `itm_heart_<element>`, `itm_staff_<name>` and so on). Made-up ids the builder must create: `itm_splash_charm`, `itm_amber_pigment`, `itm_divers_ring`, `itm_veilfalls_painting` (life), `itm_nightcap_spore`, `itm_tyrants_quill`, `itm_calfs_spark` (pacha).

## Merchants

| Shop id | Pack | Opened by | Stock |
|---|---|---|---|
| `grand_wizard` | pacha | `grand_wizard.ropes_done3` (first time), `grand_wizard.hub` ("The Spellbook", once `q_ropes_of_magic` is done). `MERCHANTS.grand_wizard` in the implementation plan | Pacha spells, as tomes; the best open at Mastery 7 to 10 (`mastery.<n>` gates) |
| `fennel` | pacha | `fennel.hello`, `fennel.after` | two staffs, Mastery 7 and 9 (spec §6.9). Not named in the implementation plan, see Open points |
| `mags_pedlar` | life | `mags_pedlar.wares` | tonics, simple charms, pots. Roams Sproutvale, Bellmere and the Willowrun hamlet |

## Shrines

| Shrine id | Pack | Notes |
|---|---|---|
| `shrine_pacha_glade` | pacha | the Waking Glade shrine. Step `shrine` of `q_waking_in_pacha` (`interact`); a respawn point; the Waystone's destination; `q_deep_door` ends by stepping through to the Glade |
| `shrine_first_light` | game (`packs/c5.ts`) | the Shrine of First Light: Granny Nod's `q_first_dream` starts by sleeping here |
| `shrine_watchtower` | game (`packs/c5.ts`) | the Watchtower Shrine: `q_holding_on` and `q_beyond_the_plane` start by sleeping here |
| `shrine_rootdeep_lantern` | game (`packs/rootdeep.ts`) | the Lantern Hall shrine Wick talks about |
| (Echo Pit shrine) | dreamersPath | `q_deep_door` step 3 sleeps at "the Echo Pit shrine"; no id yet, see Open points |

## Other ids the dialogue uses

`spawnUnique` ids (pacha): `sigil_light`, `sigil_embers`, `sigil_frost`, `sigil_storms`, `sigil_weaving` (the five lesson Constructs); `hunt_nightcap`, `hunt_ink_tyrant`, `hunt_spark`; `rank_construct_3` to `rank_construct_10`. Bosses spawned by quest steps and not by dialogue are in each regional draft's open points (the Jay Matriarch, the Hush Queen, the Shadow-in-the-Bamboo, the Wick-Eater, the Shrine Lion `shrine_lion`, the Choir Wraith, Old Hoarfrost).

Quest-step object ids (life): `amber_fan_1`, `amber_fan_2`, `amber_fan_3`, `ring_glint`.

## The Unfinished Song: the four verses and the Last Verse

One song, five verses. Each is four lines in two rhymed couplets, seven or eight syllables a line, four beats. The four regional verses are given to the player in this order, and Elder Pepe sings them in this order in `q_last_verse` (`elder_pepe.lv_v1` to `lv_v4`, then `lv_last`).

| Verse | Flag | Delivered by | Text |
|---|---|---|---|
| Bells | `verse.bells` | `mayor_gilda.verse_read2` | Ring once for the sleeper's sake, / ring twice for the road to take, / ring thrice where the quiet sleeps, / and what it was owed, it keeps. |
| Storms | `verse.storms` | `granny_fern.verse_sung2` | Let the thunder come home again, / to the field it forgot, and then / the rain knows the road to go, / when the sleeper does not know. |
| Embers | `verse.embers` | `keeper_juniper.q5_done2`, `q5_done3` | Light one lamp and light them all, / the long night leans against the wall. / Hold the flame and hold the door. / What is lit is lit once more. |
| Frost | `verse.frost` | `climber_juno.q5_done2`, `q5_done3` | Where the ice sings, hum it low. / Frost keeps what the fire lets go. / Sleep the song beneath the snow, / and wake it when the warm winds blow. |
| The Last Verse | none (the item `itm_last_verse`, taken from the Unsung) | `elder_pepe.lv_last` | Not this hill, though the hill is dear; / home is a door, and a door is near. / Sing it through till the song is done, / and the sleeper wakes to the sun. |

The Last Verse keeps the Elder's old line from the game ("Not this hill. That is all the old song says", `elder_pepe.coins_home`) as its first half, and answers the "sleeper" of the Bells and Storms verses in its last line. Bard Tamberly's six fragments in `life.md` only hint at the verses, so they stay as written.

## Open points

Only what a builder has to decide. Points the id pass settled (the quest ids in `life.md`, Pip's graph id, the verse shapes and flags, Sweeper Tib and Pip's Purse) are not repeated; the drafts say "resolved" where they used to ask.

**Ids and wiring (new from this pass)**

1. **When the verse flag is set.** `verse.*` is set by the node where the giver delivers the verse, which for Bells and Storms is the first talk after the quest completes. A player who finishes `q_bellmere_ring_true` or `q_willowrun_first_storm` and never talks to Gilda or Fern again holds the verse item but not the flag, so the Library or the Heights stay shut. Keep it, or set the flag from the quest reward and drop it from the node (it must stay set in one place only).
2. **The Echo Pit shrine has no id.** `q_deep_door` step 3 sleeps there. Pick one (the Rootdeep has `shrine_rootdeep_lantern` and `shrine_rootdeep_crossing`; neither is obviously the pit).
3. **`fennel` as a merchant.** The implementation plan's P2 names only `grand_wizard`; the spec has Fennel selling two staffs (Mastery 7 and 9). Add `fennel` to `PACHA_MERCHANTS`, or sell the staffs another way.
4. **Five mushrooms or four.** The spec's asset list says a ring of five; `pacha.md` writes four (Morel, Button, Parasol, Stump). Add a fifth voice or fix the model.
5. **A stray empty file**, `docs/dialogue-drafts/illowrun.md` (probably a typo of `willowrun.md`), is in the folder. Delete it.

**Quest and step shape (bellmere, willowrun, maple, frostspine)**

6. **Boss spawns are quest data, not dialogue.** Where the spec has `spawnUnique` then `collect`, the drafts merge them into one quest-log line, and the spawn is the step's `onStart` (or the Shrine Lion's from Master Still's accept choice, if preferred). Only `pacha.md` spawns from dialogue.
7. **Added closing talk steps.** Maple Quests 3 and 5, Frost Quests 2 and 5 end with a `talk` step the spec does not have, so the giver can react. Drop them if a quest should end at the object.
8. **Where each verse item comes from.** Embers and Frost: the altar or the singing ice (`interact`), then the giver recites. Bells and Storms: the quest reward, read on the next talk. Confirm one rule for all four.
9. **Gating.** Hazel's `wheel_offer` has no prerequisite in dialogue; gate `q_willowrun_wheel` on `q_willowrun_samples` in the quest data. Sergeant Brass's offer has none either (levels 4 to 9 are tuned in the quest data). Hollis's meadow `reach` step finishes at once if the trigger covers where she stands. "Hollis's Old Route" opens after `q_frost_up_the_trail` by the drafts' choice, not the spec's.
10. **Small calls.** Is the ferry a permanent shortcut (willowrun 7)? Are Juno's two friends alive and asleep (frostspine 5)? Is `q_maple_light_kept_out`'s Hood a surprise (maple 6)?

**The Dreamer's Path**

11. **A1 offer is pushy.** The Elder's A1 rules sit at the front, so a level 5 player who says "Not now" sees the offer every talk and hides his older lines. Move them or add a "declined" flag. The rule also repeats `{ level: 5 }` in case `available` does not check level.
12. **`dream.lucid_plus30`** is set by `voice_in_dream.a3_voice` because there is no lucidity effect type. The sim must read it, or the `q_holding_on` reward should set it. If the quest reward does not give `itm_dreamcatcher`, add `{ give: 'itm_dreamcatcher' }` to `granny_nod.a1_done`.
13. **A3 chains into A4** (`a3_voice` flows into `a4_offer`); "Not yet" repeats the offer. `a4_who` ("I looked up once") is a deliberate hint and may be cut. `q_deep_door` is offered after A4 even if the player skipped the Rootdeep quests.

**Pacha**

14. **The reveal** is in `unsung_done`, not `q_last_verse`; confirm, and confirm the timeline (he made the song, the Unsung followed it, he came back and stayed).
15. **The Wizard spawns the lesson, hunt and Rank Constructs** from his menus (`spawnUnique`); that needs no duplicate while one is alive. Remove the effects if the world should spawn them. The hunt choices for the Ink Tyrant and the calf test `verse.bells` and `verse.storms`.
16. **Effects dialogue cannot apply:** Mastery XP (the hunts give plain `xp`), rank 2, the Spellbook opening, a skill point, a charm per two dream secrets, the Starweave robe. They belong in quest rewards. Reward numbers for hunts and ranks are placeholders.
17. **Engine limits:** `w1_hello` starts a quest from a node `do` before any choice; the hub menus have up to five choices (existing graphs have three). Split them or give one-choice nodes if the UI cannot.
18. **Starlit Map:** §6.6 says after four Ley Stones, §6.10 says as the reward of `q_wizards_gifts`; the drafts follow §6.10. `q_lost_pages` has a turn-in node (`lp_done`) the spec lacks. The Unsung fight has no boss barks (`story.ts` has `BOSS_BARKS`).

**Life**

19. **Bark graphs.** `postie_clover_barks` and `lark_busker_barks` exist because a graph has one `entry`; a `barkEntry` field would fold them back in (the nodes are the same).
20. **`bard.stop`** is set by the sim, 1 to 6, and the drafts assume `{ flag, value }` tests equality. If it is "at least", reverse the rules and use one flag per stop.
21. **Names and charms.** `itm_splash_charm` has no effect or name; the amber pigment is given by each fan (or handed over by Easel instead); the mule's name "Biscuit" is only in dialogue; the Frostspine has a dream hint (Old Rook) but no Ley Stone hint; reward numbers (120 / 80, 100 / 70) are suggestions.
22. **Pacha spoilers early.** Brushwell and Old Murmur describe the Sky Tear vista before the player has been to Pacha. Gate them on `q_wake_up` complete, or accept the hint.

## Orchestrator decisions (2026-12-08)

- **Verse flags** (open point 1): each `verse.<x>` flag is set by its questline's last quest's `rewards` / `onComplete` in the quest data, not only by the giver's next talk, so finishing the quest always opens its trial. Gilda's and Fern's verse nodes still play on the next talk, and setting a flag that is already set is harmless.
- **`fennel` shop**: kept. Fennel sells the Pacha staffs (P3). Pacha spells stay `grand_wizard` only.
- **Echo Pit shrine id**: decided by the Pacha region work (P1), and recorded here when it lands.
- **Mushrooms**: the spec says five, so the P5 build adds a fifth with one bark.
- These drafts go into the packs as they are. The owner reviews all dialogue later, together.
