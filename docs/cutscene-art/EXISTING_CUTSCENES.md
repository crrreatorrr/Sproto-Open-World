# Existing story presentation

Audit of every cutscene, intro, ending, story card, interstitial, and scripted scene in this repo, on `main` at `a198be6`. Nothing here is wired to a change. The one replacement line is a proposal for Ken. Pictures, when they are made, still contain no text.

There is no illustrated cutscene. No panel player, no video, no story WebP. Story is DOM over the live 3D valley, plus two 3D beats (the boss roar, the drake’s far pass). Verdicts below are about those surfaces. The new stills in `cutscenes/` are all new pictures. Where one should play beside a surface that already exists, the verdict is **EXTEND**: keep the hook, add a still in front of it. Nothing is **REPLACE**, because there is no picture to replace. Nothing is **RE-ART** for the same reason.

Spoken lines were checked against the locked story. They do not call a sproto a robot, and they do not name a creator. `tests/content/story-dialogue.test.ts` rejects `\b(robot|robots|simulation|program|maker|egregore|printer)\b` in the story dialogue. Iron folk stay machines under that name. The one soft clash is EX-10, the Scrapjaw card.

**Who is drawn today.** The valley draws the player’s chosen body in the world at all times: Wizard Sproto, Soldier Sproto, Pepe Warrior, or Pepe. That is gameplay, not a cutscene. The new stills do not use it, except CS-01, which is before the first fight.

**Save.** Device key `sow.save` (and `sow.save.bak`), schema 6 (`src/save/schema.ts`, `src/save/slot.ts`). Hub copies use `sow.account@<playerId>`. World flags live on `WorldState.flags`. Dialogue, shop, and `atShrine` are stripped on write. There is no cutscene-seen flag. A later still would need one if it must not replay. This PR does not add it.

## EX-01 — Boot splash

| | |
| --- | --- |
| Hook | Page load, until `boot()` in `src/main.ts` removes `#splash`. |
| Files | `index.html`; `src/styles.css` `#splash`. |
| What you see | Fullscreen radial gradient `#2b3a1f` into `#0f140c`, a spinner, the words “Loading Sproutvale…”. On failure the splash gains `failed` and the error sits in the paragraph. |
| Duration / skip | Until the chunks load. No skip. |
| Story | None. A loading line. |
| Fit | Not a story beat. |
| Verdict | **KEEP.** No still. |

## EX-02 — Title

| | |
| --- | --- |
| Hook | `App.toTitle()`, state `title`. |
| Files | `Menus.makeTitle` in `src/ui/menus.ts` (logo and tagline around the `render` that builds the screen). The valley streams behind the menu at the start pose, with the view rings pulled in. |
| What you see | Centered column. Gold wordmark “Sproto Open World”. Tagline “Sproutvale — bootstrap build”. Continue / Play / Settings / Return to Hub / Free 1v1 Arena. A hub chip. A build id. |
| Duration / skip | Until the player chooses. Pad or mouse. |
| Story | The tagline is a build label, not lore. Class pick is the next screen (`makeClasses`): Wizard Sproto, Soldier Sproto, Pepe Warrior, Pepe, one line each from `src/content/classes.ts`. |
| Fit | The valley behind the menu is the right place for CS-01 to be *about*, but the title itself should stay a menu. CS-01 plays after Play, on Elder’s intro, not on this screen. |
| Verdict | **KEEP.** Do not put a story still behind the logo. The bootstrap tagline is dev chrome, not a story error, and this PR does not edit it. |

## EX-03 — Loading veil

| | |
| --- | --- |
| Hook | Cells building collision, a teleport, the cave transition. |
| Files | `src/ui/panels.ts` `showVeil`; `src/ui/loadingVeil.ts` `loadingVeilText`; `App` holds the player behind it. |
| What you see | The splash treatment again, dimmed `rgba(10, 14, 8, 0.7)`, and “Loading Sproutvale…” or “Loading the Rootdeep…”. |
| Duration / skip | Until colliders are ready. A timeout offers Retry or Return. |
| Story | The Rootdeep name is the only lore in it, and it matches the shipped cave. |
| Verdict | **KEEP.** |

## EX-04 — Dialogue panel

| | |
| --- | --- |
| Hook | The sim sets `progress.dialogue` from `startTalk` / `enterNode` (`src/sim/systems/rpg.ts`). `App.syncSimMenus` opens the screen. |
| Files | `RpgMenus.makeDialogue` in `src/ui/rpgMenus.ts`. Graphs in `src/content/dialogue.ts`, packs `c4`, `c5`, `c6`, `m5`, `rootdeep`, and `registerStoryDialogue` in `src/content/story.ts`. Portraits: `src/render/PortraitStudio.ts` (256×256, shown at 128). Type rate `TYPE_CPS = 60`. |
| What you see | The 3D valley keeps running behind a bottom scrim. Speaker name in `#f0c548`. Line in `#fdf8ec`. Choices. Optional 3D portrait on the left. Interact skips the typewriter or advances. Back leaves. |
| Duration / skip | Untimed. No auto-advance when choices are up. |
| Story | This is the whole porch plot: Elder’s harvest, the deja branch (`wake.deja`), “the first Sproto”, Nobu, the cliff, the stay-or-go fork (`a12_fork`). The lines match the signed dialogue. They do not name a maker. |
| Fit | Right. A still for a porch beat would play **before** this panel, or sit behind it with the face out of the bottom 220 pixels. The words stay in the panel. |
| Verdict | **EXTEND** where a brief names a dialogue node. The panel itself stays. Do not paint the line into the picture. |

Opening lines, kept, not proposed for change (`elder_pepe` in `src/content/dialogue.ts`):

- `intro`: “Ah, Sproto. You slept through the whole harvest. Scrap's been rumbling up at the quarry, and I need you sharp.”
- `intro_deja`: “Harvests rhyme, that is all. Go on. The dummies will not break themselves.”
- `wake_after`: “You look awake at last. They say the first Sproto slept through a harvest too.”
- `wake_from`: “From a long sleep, and a longer harvest. Don't start at shadows.”

Nobu and the cliff (`src/content/story.ts`) are also kept. “They told the valley this was a mountain. It is a wall.” “Not a field. Salt. Lamps.” Those are the art’s brief, and they are already the game’s lines.

## EX-05 — Shrine rest

| | |
| --- | --- |
| Hook | `shrineRest` for the local player. The menu opens because `progress.atShrine` is set. |
| Files | `ScreenFades.rested` in `src/ui/ScreenFades.ts`; `src/ui/polish.css`; shrine note in `RpgMenus`; feed line in `App` “Rested: health and tonics restored”. |
| What you see | A green-teal wash over the valley, about 2.8s, under the menu. Bottom text “Rested” in `#bfeee0`, and “Your wounds close. The wilds stir again.” The menu says you will return here if you fall. |
| Duration / skip | The fade is not skippable. The menu waits for a choice. |
| Story | “The wilds stir again” is the loop said kindly. Camps refill on a rest. That is the lie made visible, and the line does not explain it away. |
| Fit | Right. CS-09 and CS-13 are about what the rest does. They do not replace this fade. |
| Verdict | **KEEP.** |

## EX-06 — Inspect toast

| | |
| --- | --- |
| Hook | First use of a shrine, chest, or object that has a line. `sayNotice` in `src/sim/systems/rpg.ts` reads `inspectLine` (`src/content/story.ts`) and emits `notice`. Flag `notice:<id>`. The Shrine of First Light also sets `wake.shrine.noticed`, and the deja wording if `wake.deja` is set. |
| Files | `src/content/story.ts` `INSPECT`; `Hud.toast`, about 5 seconds. |
| What you see | One line at the top of the HUD, over the valley. No picture. |
| Story | The lines are the signed knowledge notes: the stone is warm, the lens was watching the north, the roots left a door, the cone stands too still. No creator. |
| Fit | A still can play once, on that first interact, and the toast remains the caption under it or after it. |
| Verdict | **EXTEND** for CS-03, CS-05, CS-10, CS-15, CS-30. The toast text stays. |

## EX-07 — Boss barks

| | |
| --- | --- |
| Hook | Elite aggro (`src/sim/ai/brain.ts` reads `BOSS_BARKS`) and, for arena bosses, `bossIntro` in `App.presentBoss`, which also toasts the bark. |
| Files | `BOSS_BARKS` in `src/content/story.ts`. |
| What you see | A toast, `Speaker: TEXT`, about 5 seconds. The fight is not paused. |
| Duration / skip | No skip. It queues. |
| Story | All seven lines are the signed alarm, in the valley’s voice, mouths that are not explaining themselves. |

| Id | Toast |
| --- | --- |
| gatekeeper | NO KEY. NO EXIT. |
| big_coin | KEEP THE WHEEL STILL. |
| bramble_colossus | GROW. HOLD. DO NOT LEAVE THE ROW. |
| hollow_giant | …WHERE WAS I GOING? |
| scrapjaw | STAY. DIG. SLEEP. |
| burrowmother | MINE. THE DARK. THE WALL HAS ROOTS. |
| skyfire_drake | THE SKY IS A LID. I KEEP IT. |

| Fit | These are the Voice as a feeling, not a person. The still shows the speaker with a closed mouth and, where the brief says so, a ripple with no source. The words stay in the toast. |
| Verdict | **EXTEND.** CS-07, CS-08, CS-11, CS-12, CS-17, CS-20, CS-25. Gatekeeper, Big Coin, the Colossus, and the Hollow Giant have **no** `boss:` block, so they never get the big name card. The bark is their only introduction. |

## EX-08 — Boss intro card and bar

| | |
| --- | --- |
| Hook | The player enters `boss.arenaRadius` while the boss is idle. `src/sim/systems/boss.ts` sets `intro` and emits `bossIntro`. Drake altitude is `src/sim/systems/drake.ts`. |
| Files | `BossHud.intro` and `update` in `src/ui/BossHud.ts`. `App.presentBoss`, `App.bossFrame`. CSS `.boss-intro` (3.2s) and `.boss-bar`. |
| What you see | The name in `#fdf8ec`, huge, shadowed `#3a1208`. The subtitle in `#f0c548`. Then a red bar at the bottom. The 3D boss plays its roar. Camera scale bumps for 1.1s on a phase change. No illustrated panel. |
| Duration / skip | The CSS card is 3.2s and is not clickable (`pointer-events: none`). The sim holds the fight for `introTicks` at 60 Hz: Scrapjaw and the Burrowmother 130 (about 2.2s), the Drake 200 (about 3.3s). No skip. |
| Who gets a card | Scrapjaw, “The Quarry Beast”. The Burrowmother, “Mother of the Deep Seam” (only after `seam.awake`). Skyfire Drake, “Terror of the Orchard” (only after `drake.baited`). The same widget also serves dungeon and duel-import bosses (Mega Tinubu, Hex Sahil, and the duel roster) when those modes run. Those are not Sproutvale’s story. This set does not draw them. |
| Fit | The card is type, and it is the right type. A still in front of it would be skipped with a new control the game does not have yet. Until then the card remains the introduction. |
| Verdict | **EXTEND** for CS-17, CS-20, CS-25: the still is a proposed once-only plate before `BossHud.intro`. The card text stays. Do not draw the name in the picture. |

## EX-09 — Boss defeated

| | |
| --- | --- |
| Hook | `bossDefeated`. |
| Files | `App.presentBoss`; `Hud.waveBanner`. |
| What you see | A gold banner, “{Name} falls”, about 2.2s, over the fight. |
| Verdict | **KEEP.** The stills are before the fight or on the quest’s turn-in, not on this banner. |

## EX-10 — Scrapjaw end card

| | |
| --- | --- |
| Hook | `questComplete` for `q_scrapjaw` sets `endCardPending` (`App.presentBoss`). `bossFrame` calls `showEndCard` once no menu is open. |
| Files | `SCRAPJAW_END_CARD` in `src/content/packs/m5.ts`. `BossHud.makeEndCard` / `setEndCard`. `App.showEndCard`. |
| What you see | A paused menu, `rgba(8, 10, 6, 0.86)`, title “The Scrap Rumble”, the body below, button “Keep exploring”. Back on a pad does the same as the button. The 3D valley is underneath, hidden by the scrim. |
| Duration / skip | Untimed. Confirm to leave. Not a replay flag of its own: the quest completes once. |
| Story | Title is the quest name. Body: “Scrapjaw is beaten and Sproutvale sleeps easy. The ground may have more to say.” |
| Fit | The second sentence is the crack (the seam, Bram, the ground). “Sleeps easy” closes the book a little harder than the escape arc wants. It does not call anyone a robot and it does not name a maker. |
| Verdict | **EXTEND** with CS-20, a still of Scrapjaw before this card. The card stays the confirmation. |

**Proposed text replacement**

| Where | Current | Replacement | Reason |
| --- | --- | --- | --- |
| `SCRAPJAW_END_CARD.text` | Scrapjaw is beaten and Sproutvale sleeps easy. The ground may have more to say. | Scrapjaw is beaten. The quarry is quiet. The ground is not finished talking. | “Sleeps easy” sounds like the valley is done. The shipped second sentence already disagrees. The proposal keeps the short pastoral voice and leaves the seam open. Ken can keep the shipped line. This PR does not edit it. |

## EX-11 — Skyfire end card

| | |
| --- | --- |
| Hook | `questComplete` for `q_skyfire`. Same `showEndCard` path. `setEndCard` swaps the copy first (`App.presentBoss`). |
| Files | `SKYFIRE_END_CARD` in `src/content/packs/c6.ts`. |
| What you see | The same menu. Title “Skyfire”. Body: “The Drake is down and the Orchard breathes again. Sproutvale owes you a harvest. The north is quieter than it was.” Button “Keep exploring”. |
| Story | This already points at the north. The fork itself is Elder’s `a12_fork`, after you talk to him, not this card. The card can fire when the quest completes, which is the turn-in talk, so the card waits until that menu closes (`endCardPending` and `!inMenu`). |
| Fit | Aligned. The still of the drake is CS-25, before the fight’s card, not a replacement of this screen. The porch fork is CS-26, on `a12_fork`, with Elder looking at an empty path. |
| Verdict | **EXTEND** only by playing CS-25 earlier, at the intro, and CS-26 at the fork. The card text stays. No proposed replacement. |

## EX-12 — Quest banners and the feed

| | |
| --- | --- |
| Hook | `questStarted`, `questComplete`, `questStep`, level-up, perks. |
| Files | `App` handlers; `Hud.waveBanner`; `.feed` in `src/styles.css`. |
| What you see | A short gold banner (“Quest complete” plus the quest title, about 2.2s) and a line in the left feed. |
| Verdict | **KEEP.** Too small and too frequent for a still. |

## EX-13 — Death

| | |
| --- | --- |
| Hook | `death` for the local player. Respawn is 120 ticks (2s) at the last shrine. |
| Files | `Polish` calls `ScreenFades.died`. Subtitle when the world is streamed: “You will wake at the last shrine you rested at”. Title “You wilted” (`#b3261c`). Full black `#050303`. Wake fade 1500ms on `respawn`. |
| Duration / skip | None. |
| Story | “Wake” here is respawn copy. It rhymes with the plot and does not claim a maker. “Wilted” is the valley’s verb for a fall. |
| Verdict | **KEEP.** No still of the player on the ground. |

## EX-14 — Drake flyover

| | |
| --- | --- |
| Hook | `q_smoke_hills` active or complete, and `drake.baited` not set. `DrakeFlyover` in `src/render/views/DrakeViews.ts`, updated from the world views. `App.bossFrame` plays a cry when `takeCry()` is set. |
| What you see | The far drake mesh crosses the sky. No subtitle. |
| Story | The sky closing, before Bait and Skyfire. |
| Fit | CS-21 is Farmer looking up at that shape. The flyover stays 3D. |
| Verdict | **EXTEND** only as the reference for CS-21. Do not replace the flyover with a still every time it passes. The still is once, when the hayfires quest starts. |

## EX-15 — Tutorial toasts, dungeon toasts, sandbox, PvP, hub feedback

| | |
| --- | --- |
| Tutorial | `src/ui/tutorial.ts`. Combat hints (“Enemy! Press … to lock on.”). Not lore. **KEEP.** |
| Dungeons | Toasts in `App` (“Lockdown!”, “Boss encounter”, “Dungeon cleared”). Subtitles in `src/content/dungeons/catalog.ts` are data, not cards. **KEEP.** Out of this set. |
| Sandbox | Wave banners when `?sandbox=1`. **KEEP.** |
| PvP | `PvpArenaMode` draws VICTORY / DEFEAT / DRAW. **KEEP.** Not Sproutvale’s story. |
| Hub feedback | N twice, keyboard only. **KEEP.** Not a story surface. |

## EX-16 — Relic toasts

| | |
| --- | --- |
| Hook | `itemGained` for a keepsake. `wonToast` in `src/content/relics.ts`. |
| What you see | “Relic won: …” or the totem equivalent, optional rarity edge, about 5s. Icons are 128×128 PNG under `public/assets/icons/keepsakes/`. |
| Story | The eighteen are the knowledge props. The toast names them. The picture must not. |
| Verdict | **KEEP** the toast. CS-22 is the shelf, once, not a still per pickup. |

## What this means for the new stills

- Every brief is **new art**. The game will not show it until a later change adds a plate.
- **EXTEND** means: play the still once on the hook named in the brief, then fall through to the surface that already exists (dialogue, toast, intro card, end card).
- Do not add a second cutscene on the same hook. CS-20 is the Scrapjaw picture. CS-25 is the Drake picture. CS-26 is the fork, which is dialogue, not the end card.
- Player in the new art: CS-01 only. The world will still render the player during play. That is not these pictures.
