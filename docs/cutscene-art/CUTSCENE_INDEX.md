# Cutscene index

34 stills. All of them are new pictures. The game has no story art to re-draw. CS-20 plays before Scrapjaw’s intro; the end card stays after the quest. CS-25 plays before the Drake’s intro. Several others extend a bark, a toast, or a porch. Acts are the saga’s themes inside this valley. The valley itself is Act 3 of the saga. Later games own the real lies, the real portal, and the creator. Theme coverage is in [README.md](README.md).

Priority: **must** is the spine. **should** is the set a full pass wants. **nice** is a strong beat that can wait.

**Before the first fight:** CS-01 only. The first fight is the three straw dummies (`q_wake_up`, step `dummies`). Wizard Sproto may be in CS-01. Every other row is an enemy, an NPC, an animal, or an object. No player, no hand, no shadow, no silhouette.

| ID | Player in frame |
| --- | --- |
| CS-01 | yes, Wizard Sproto, before the straw dummies |
| CS-02 through CS-34 | no |

**Leads.** One lead each, except two pairs the plan ties together: Elder Pepe (CS-06 and CS-26, the harvest), and Nobu (CS-16 and CS-27, the thin place and the wall). The Deep Warden (CS-24) uses the Hollow Giant’s mesh on purpose. He is a different lead, in the vault, not a second giant still.

| ID | Title | Act | Lead | Where | Trigger | Priority | Hook |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CS-01 | Harvest Dust | 1 Waking | Wizard Sproto | Sprout Hollow plateau | Elder’s `intro`, before the yard | must | NEW. Player allowed |
| CS-02 | Three Straw | 1 Waking | straw dummies | Training yard | Reach `training_yard` | should | NEW |
| CS-03 | Warm Stone | 1 Waking | Shrine of First Light | Village shrine | First interact, `notice:shrine_first_light` | must | EXTEND EX-06 |
| CS-04 | The Rows | 1 Waking | Sprout Grunts | Orchard Fields | `q_pest_control` step `grunts` | must | NEW |
| CS-05 | Older Than the Mud | 1 Waking | Coin Slingers | Watchtower Hill | `q_watchtower`, beacon dark | should | NEW |
| CS-06 | The First Sproto | 1 Waking | Elder Pepe | Elder’s porch | `wake_after`, after the shrine | must | EXTEND EX-04 |
| CS-07 | No Key | 2 The lies | The Gatekeeper | Thornwood clearing | Aggro, bark | must | EXTEND EX-07 |
| CS-08 | Keep the Wheel Still | 2 The lies | Big Coin | Old Mill | Aggro, bark | should | EXTEND EX-07 |
| CS-09 | They Never Tire | 2 The lies | Rivet Gunner | Salvage yard | `q_iron_gallery` offer | must | NEW |
| CS-10 | Not the Mill | 2 The lies | Lens Warden | Mill loft | `q_lens_flare` / lens inspect | must | EXTEND EX-06 |
| CS-11 | Do Not Leave the Row | 2 The lies | Bramble Colossus | Bramble camp | Aggro, bark | should | EXTEND EX-07 |
| CS-12 | Where Was I Going | 2 The lies | Hollow Giant | West Thornwood | Aggro, bark | must | EXTEND EX-07 |
| CS-13 | The Camps Are Full | 2 The lies | Watch Captain | His post | `a3_folk` | should | EXTEND EX-04 |
| CS-14 | The Briar | 2 The lies | Hex Wisps | Thornwood edge | `q_weavers_thorns` | should | NEW |
| CS-15 | Three Lids | 3 Escape pieces | the relic chests | Mill, root arch, beanstalk | `q_relics` | must | EXTEND EX-06 |
| CS-16 | No Mark | 3 Escape pieces | Nobu | Root arch | First talk, `nobu.met` | must | EXTEND EX-04 |
| CS-17 | The Wall Has Roots | 3 Escape pieces | The Burrowmother | Deep Seam floor | `seam.awake`, then intro | must | EXTEND EX-08 |
| CS-18 | A New Story | 3 Escape pieces | Old Odo | Pit rim | After the Burrowmother | should | EXTEND EX-04 |
| CS-19 | The Offer | 3 Escape pieces | Captain Agent | Quarry ravine | `q_scrapjaw` offer | should | EXTEND EX-04 |
| CS-20 | Stay, Dig, Sleep | 3 Escape pieces | Scrapjaw | Old Quarry | Boss intro | must | EXTEND EX-08 and EX-10 |
| CS-21 | Look Up | 3 Escape pieces | Farmer Broccoli | Orchard | `q_smoke_hills` start | should | EXTEND EX-14 |
| CS-22 | Eighteen | 3 Escape pieces | Trader Pepe | His stall | After several keepsakes exist | should | NEW |
| CS-23 | Leaves Grow Wrong | 3 Escape pieces | Collector Pepe | North orchard hedge | `q_collectors_map` | must | EXTEND EX-04 |
| CS-24 | No One Inside | 3 Escape pieces | Deep Warden | Rootdeep vault | Vault fight | must | NEW |
| CS-25 | The Sky Is a Lid | 4 Breakthrough | Skyfire Drake | Orchard arena | `drake.baited`, then intro | must | EXTEND EX-08 |
| CS-26 | Best Harvest | 4 Breakthrough | Elder Pepe | His porch | `a12_fork` | must | EXTEND EX-04 |
| CS-27 | It Is a Wall | 4 Breakthrough | Nobu | North cliffs | `nobu_pass` after Skyfire | must | EXTEND EX-04 |
| CS-28 | Not a Field | 4 Breakthrough | the salt road | Past the cliff | `hub.road.taken` | must | NEW |
| CS-29 | Another Morning | 4 Breakthrough | Pepe Bull | Village gate | `wall.stay` | should | NEW |
| CS-30 | Too Still | 2 The lies | the Still Cone | Orchard rows | `notice:still_cone` | nice | EXTEND EX-06 |
| CS-31 | The Footsteps Stop | 2 The lies | Ranger Moss | West path | After the giant | nice | EXTEND EX-04 |
| CS-32 | The Ground Tells | 3 Escape pieces | Ketta the Driller | Seam ramp | `q_tremors` | nice | EXTEND EX-04 |
| CS-33 | Sheep That Do Not Blink | 3 Escape pieces | the sheep decoys | Orchard | `q_bait` | nice | NEW |
| CS-34 | Colder Than First Light | 3 Escape pieces | Lantern Hall shrine | Rootdeep | First rest there | should | NEW |

Counts: Act 1, 6. Act 2, 10. Act 3, 13. Act 4, 5.

Must: 18. Should: 12. Nice: 4.

CS-30 and CS-31 sit in Act 2 with the other loops. CS-32, CS-33, and CS-34 sit in Act 3 with the other pieces. The table is grouped by id; the act column is the sort that matters.

Files: [act-1-waking.md](cutscenes/act-1-waking.md), [act-2-the-lies.md](cutscenes/act-2-the-lies.md), [act-3-escape-pieces.md](cutscenes/act-3-escape-pieces.md), [act-4-breakthrough.md](cutscenes/act-4-breakthrough.md).

Not illustrated, on purpose:

- Title, splash, veil, death, rest fade, quest banners, tutorial, PvP, sandbox, hub feedback. They stay UI.
- Duel-import bosses and dungeon bosses. Same intro widget, different games.
- A tunnel under the Wall. The repo does not have one. CS-17 and CS-27 are the underside the game actually has.
- Sprotel, HUB Bar’s interior, the Egregore, the Printer as a machine, the Hatchery as a room. Those are other games. CS-28 stops at salt and lamps, with nobody in the light.
- One still per keepsake. CS-22 is the shelf.
