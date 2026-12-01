# Implementation map

Nothing in this table is wired. Paths are where a later change would point. The “Today” column is what the game already does on that beat. The still would play once, then fall through to Today.

There is no cutscene player. A later change would show a 16:9 image, full screen, with Next and Skip, then call the function that already runs. Skip ends the still, not the quest. Faces stay out of the bottom 220 pixels.

Proposed once-flag, not added here: `cutscene:<id>` on `WorldState.flags`, saved with the rest of the flags in `sow.save` (`src/save/schema.ts`, schema 6). Without it, a bark still would replay on every aggro, which is too often. Dialogue nodes that already fire once (`dialogue.q_*`, `nobu.met`, `wall.offered`) do not need a second flag.

Asset masters: `public/assets/cutscenes/<file>.png` (inbox, `.gitkeep` only). Later WebP: `public/assets/ui/cutscenes/<folder>/<file>.webp`. No manifest stem is added here.

Player in the picture: CS-01 only.

| ID | Today | Still plays | Beside | Flag already in the game | New |
| --- | --- | --- | --- | --- | --- |
| CS-01 | `startTalk` → Elder `intro` (`src/sim/systems/rpg.ts`, graph `elder_pepe` in `src/content/dialogue.ts`) | Once, before the first line, on a new game, before step `dummies` | `intro`, then the yard | none; quest not started yet | NEW |
| CS-02 | Reach trigger `training_yard` (`q_wake_up` step `yard`) | Once, on that reach, before the dummies | step `dummies` | quest step | NEW |
| CS-03 | `sayNotice` → toast (`rpg.ts`, `inspectLine`) | Once, under or before the toast | `shrine_first_light` | `notice:shrine_first_light`, `wake.shrine.noticed` | EXTEND EX-06 |
| CS-04 | Orchard camps, tag `grunt` (`q_pest_control` step `grunts`) | Once, the first time a grunt aggros on that step | Farmer’s `pest_done` later | quest step | NEW |
| CS-05 | Coin Slingers on the hill; beacon object `watchtower_beacon` | Once, on the quest offer or the first slinger | `q_watchtower` | quest | NEW |
| CS-06 | Elder node `wake_after` | Once, before the line | `wake_from` / `pest_offer` | `dialogue.q_wake_up.after` | EXTEND EX-04 |
| CS-07 | Bark toast on aggro (`brain.ts`, `BOSS_BARKS.gatekeeper`) | Once, before the toast | the fight | `notice` does not cover this; use `cutscene:cs-07` | EXTEND EX-07 |
| CS-08 | Bark on Big Coin aggro | Once, before the toast | the mill fight | `cutscene:cs-08` | EXTEND EX-07 |
| CS-09 | Watch Captain `a3_offer` / `a3_brief` (`src/content/packs/c4.ts`) | Once, on the offer, the yard in the picture | “they never get tired” | quest `q_iron_gallery` | NEW |
| CS-10 | Lens inspect `mill_lens`, and the Lens Warden fight | Once, on the inspect. The warden is the subject | “It was watching the north.” | `notice:mill_lens`, `mill.lens.studied` if set by the object | EXTEND EX-06 |
| CS-11 | Bark on the Colossus | Once | `q_pumpkin_strength` | `cutscene:cs-11` | EXTEND EX-07 |
| CS-12 | Bark on the Hollow Giant | Once | `q_hollow_giant` | `cutscene:cs-12` | EXTEND EX-07 |
| CS-13 | Watch Captain `a3_folk` | Once, before the line | the refill briefing | dialogue node once | EXTEND EX-04 |
| CS-14 | `q_weavers_thorns` offer, Tansy’s graph in `c4.ts` | Once, on the offer | Tansy’s porch | quest | NEW |
| CS-15 | Inspect on `relic_mill`, `relic_rootarch`, `relic_beanstalk` | Once, on the third chest, or on the turn-in | `q_relics` | `notice:relic_*` | EXTEND EX-06 |
| CS-16 | `registerStoryDialogue` graph `nobu`, node `greet` | Once, before the line | `door` | `nobu.met` | EXTEND EX-04 |
| CS-17 | `bossIntro` when `seam.awake` (`c5.ts` `WAKE_FLAG`) | Once, before `BossHud.intro` | title “Mother of the Deep Seam” | `seam.awake`, `boss.burrowmother.dead` later | EXTEND EX-08 |
| CS-18 | Old Odo’s after-lines in `c5.ts` | Once, after the kill, on the rim | “never a story” | quest `q_deep_seam` turn-in | EXTEND EX-04 |
| CS-19 | Captain Agent offers `q_scrapjaw` (`m5.ts` `registerScrapjawDialogue`) | Once, on the offer | the ravine | quest start | EXTEND EX-04 |
| CS-20 | `BossHud.intro` “The Quarry Beast”; later `showEndCard` | Once, before the intro. The end card stays after the turn-in | `SCRAPJAW_END_CARD` | `boss.scrapjaw.dead` | EXTEND EX-08, EX-10 |
| CS-21 | `q_smoke_hills` starts; `DrakeFlyover` may already be crossing | Once, on the quest start, not on every pass | Farmer’s hay lines | quest | EXTEND EX-14 |
| CS-22 | No shelf function. Keepsakes are flags in `relics.ts` | Once, the first time the stall is opened with 4 or more keepsakes. Needs a small new check | Trader’s shop | none today | NEW |
| CS-23 | Collector’s `q_collectors_map` (`rootdeep.ts`) | Once, on the offer | hedge `old_hedge_wall`, flag `rootdeep.door.revealed` | quest | EXTEND EX-04 |
| CS-24 | Deep Warden aggro in the vault (`rootdeep.ts` camp `rd_vault`) | Once, before the fight. He has no `boss:` card | `q_rootdeep` step `warden` | `cutscene:cs-24` | NEW |
| CS-25 | `bossIntro` after `drake.baited` (`c6.ts`) | Once, before `BossHud.intro` | “Terror of the Orchard”; end card stays at the turn-in | `drake.baited`, `boss.drake.dead` | EXTEND EX-08 |
| CS-26 | Elder `a12_fork` (`story.ts`) | Once, before the choices | Stay / go | `wall.offered`, then `wall.stay` or `wall.go` | EXTEND EX-04 |
| CS-27 | Graph `nobu_pass`, nodes `early` or `shut` / `push` | Once, the first time the cliff is talked to after Skyfire | “It is a wall.” | `q_skyfire` complete | EXTEND EX-04 |
| CS-28 | Choice “Walk on.” sets `hub.road.taken` | Once, after that choice, before control returns | `taken` | `hub.road.taken` | NEW |
| CS-29 | Choice “Stay…” sets `wall.stay`, node `wall_stay` | Once, after that choice | the bull at `[272, _, 58]` | `wall.stay` | NEW |
| CS-30 | Inspect `still_cone` | Once, with the toast | Nobu’s `cone` line is separate, if `used:still_cone` | `notice:still_cone` | EXTEND EX-06 |
| CS-31 | Ranger Moss after `q_hollow_giant` | Once, on the turn-in | the empty path | quest complete | EXTEND EX-04 |
| CS-32 | Ketta during `q_tremors` (`c5.ts`) | Once, on her briefing | the ramp | quest | EXTEND EX-04 |
| CS-33 | `q_bait` step `decoys` | Once, on the first decoy | `drake_bait_post` | quest | NEW |
| CS-34 | Rest at `shrine_rootdeep_lantern` (`q_rootdeep` step `lantern`) | Once, on that rest, after the ordinary rest fade | the cave shrine | quest step | NEW |

Neighbouring systems that stay put: `BossHud` card and bar, `ScreenFades` death and rest, `Hud` toasts and banners, `DrakeFlyover`, the dialogue panel, the end-card menu. Portraits stay 3D. Class select stays a menu.

Masters, until a WebP step exists, live in `public/assets/cutscenes/` under the filenames in each brief. The game will not see them there.
