# Cutscene artwork briefs — Sproutvale

Artwork planning only. No gameplay code, no dialogue wired into the game, no captions inside pictures. Ken generates the stills in ChatGPT from these prompts. A later change can show them. This pull request does not.

On-screen name is Sproto Open World. The valley is Sproutvale. In the saga this game is Act 3, *Pieces of the escape*. The index still sorts stills by the four saga themes, because the twenty quests echo all four: a first stir, the harvest that repeats, the pieces of a way out, and a local breakthrough that should open the pass.

## What this folder is

| File | Job |
| --- | --- |
| [STYLE_GUIDE.md](STYLE_GUIDE.md) | Measured look, palette, character sheets, the style anchor |
| [EXISTING_CUTSCENES.md](EXISTING_CUTSCENES.md) | Every story surface the game already plays, with KEEP / RE-ART / EXTEND / REPLACE, and a proposed line only where shipped text fights the story |
| [CUTSCENE_INDEX.md](CUTSCENE_INDEX.md) | The set, by saga act, with the lead enemy or NPC, plus which theme each still carries |
| [IMPLEMENTATION_MAP.md](IMPLEMENTATION_MAP.md) | Hook, file, asset path, and whether it extends a surface or is new |
| [cutscenes/](cutscenes/) | One file per act. Every still has a shot, a hook, and a prompt |

`public/assets/cutscenes/` is an empty inbox (`.gitkeep` only). Finished PNG masters go there. The path a later change would load is `public/assets/ui/cutscenes/<folder>/<panel>.webp`. Nothing in `src/assets/manifest.ts` lists these files, and nothing in the game reads the inbox. Do not hotlink a chat image into the build.

## How to generate

1. Read [STYLE_GUIDE.md](STYLE_GUIDE.md). Generate the character sheets first, one chat per character. Keep that picture. Generate the Wizard Sproto sheet only for CS-01, and do not attach it to any later chat.
2. New chat per batch of one place (the plateau, the orchard, the mill, the quarry, the seam, the north cliff). Attach the sheets for whoever is in frame. Paste the style anchor, then **one** scene prompt. Do not paste two scenes into the same message.
3. Ask for a single 16:9 picture, 1920×1080. The game canvas is the window (`src/styles.css`, `.game-canvas` is `inset: 0`). There is no fixed 1280×720 buffer. 1920×1080 is the master size because the view is a widescreen perspective camera at 62°.
4. If a coin, a seal, a page, a sign, or a buckle comes back with writing, reject it and send the same prompt again with the negative block repeated. Do not paint the letters out by hand in a way that leaves a scar of text.
5. Save the PNG under `public/assets/cutscenes/<id>-<panel>.png`. The brief’s “target path” is the WebP a later change would load. This PR does not add those WebPs and does not add an image to any screen.

The caption is not part of the picture. Today the line types in the dialogue panel at the bottom (`RpgMenus`, `.screen.dialogue`) or on a toast, a boss card, or an end card. Each brief keeps faces and the key prop out of the bottom 220 pixels, and out of the lower-left 160×160 where a portrait can sit.

## Rules that bind every prompt

- Sprotos are consciousnesses trapped in a digital world. They are not robots. Draw the frog-folk, the orchard creatures, and (in CS-01 only) the wizard already in this game.
- Do not depict, name, or hint at a creator. No Egregore, no maker, no author at a desk, no face in the sky. Unease is a repeated fence, a camp that stands up again, or a ripple with no source.
- The Voice is unnamed and faceless. It is a sourceless pale ripple (`#fdf8ec` thinning to nothing). It has no body, no mouth, and no mask. It does not recolour anyone’s eyes. Magenta eyes are Arena’s signal, not this valley’s.
- Nobu is a talking mechanical hound of pale wood and quiet iron. Rivet Gunners and the Lens Warden are iron folk, genuinely mechanical. Scrapjaw is a beast of rust. The drake’s plates are metal on a dragon. Those are the machines. Everyone else is a mind or an animal or a thing.
- No text, letters, numbers, captions, bubbles, logos, watermarks, or UI in the picture. Coins are blank gold discs. Seals are cracked and blank. Books are shut or show an empty page. Signs are blank boards.
- **No player character, no hero, no protagonist figure in frame.** That line is on every prompt except CS-01. No hand, no shadow, no silhouette, no reflection, no over-the-shoulder view, and no likeness of him on a page or in a mirror. The player’s presence, when a beat needs it, is only what he leaves or what an NPC looks toward: a warm stone, an empty chair, an open lid, a path with nobody on it.
- **Exception, before the first fight only: CS-01 Harvest Dust.** The first combat in a new game is the three straw dummies (`q_wake_up`, step `dummies`). CS-01 plays on the plateau when Elder Pepe’s intro starts, before that yard. Wizard Sproto may be in those panels. No other still may show him. There is no “without the player” alternate. CS-01 is the picture with him. Every other picture is the picture without him.

## Story decisions

The writer drafts were read against an older clone. Where they differ from this repo, the still follows the repo, and the difference is named here.

Checked on `main` at `a198be6` (`feat: play the approved Sproutvale dialogue`, pull request 81):

- There is no illustrated cutscene, no panel player, and no story-art folder. Story is the dialogue panel, inspect toasts, boss barks, the boss intro card, two end cards, the rest fade, and the drake’s far flyover. See [EXISTING_CUTSCENES.md](EXISTING_CUTSCENES.md).
- Nobu, the north cliff, the stay-or-go fork, the inspect lines, and the boss barks are shipped in `src/content/story.ts`. Nobu stands at the root arch `(184, _, 368)` and again at the north cliffs `(256, _, 488)`. The quest map’s “planned only” note is stale. The stills use these hooks.
- Nobu’s mesh is still `pepe.glb` at 1.15 m, tint `#d5dde6` (`src/assets/manifest.ts`, `src/content/npcs.ts`). The comment says that frog stands in until a hound model exists. The pictures draw the hound the code is waiting on, not the frog. Do not attach a Pepe sheet to a Nobu chat.
- Rootdeep is playable: `q_collectors_map`, `q_rootdeep`, eight mouths, the Deep Warden. There is no tunnel that comes out under the Wall. Rim-Moss is handed over when the cliff is pushed (`nobu_pass`, node `push`), not found in the cave. The briefs do not invent that tunnel.
- The eighteen keepsakes are shipped: ten relics and eight totems in `KEEPSAKES` (`src/content/relics.ts`). They are not bag gear. A comment in that file mentions six saga relics that are not this list and are not placed in the valley. The shelf still shows these eighteen, with no labels.
- The first fight is the straw dummies, not the orchard grunts. The grunts are the first hostile sprout-folk, and they come after the tutorial. CS-01 is the only still before the dummies, and the only still with the player.
- The pictured player in CS-01 is Wizard Sproto (`public/assets/models/characters/player.glb`), the default class, staff in hand. Soldier Sproto, Pepe Warrior, and Pepe are the same mind in other bodies. They are not drawn. The sheet for the wizard is for CS-01 only.
- Captain Agent’s mesh is `agent.glb`: a man in a black suit and sunglasses. He is the Watch trainer. He is not Duel’s Glowie. No badge, no earpiece, no gun in his hand.
- Farmer Broccoli’s mesh is `broccoli.glb`: a floret-headed person of leaves. She is not Broccoli Head. No vape, no cannon.
- Spoken lines do not call a sproto a robot and do not name a creator. `tests/content/story-dialogue.test.ts` bans those words. The one soft clash is the Scrapjaw end card’s “sleeps easy.” The proposal is in the audit. This PR does not change the string.
- The creator is in no still. The Printer is only the iron folk standing up in the same poses, with no press and no operator. The Hatchery is not a place in this valley. Hopeglass is green glass, not an egg. The hollow echo is the Deep Warden: the giant’s body, with no mind that wakes.

## Theme coverage

Motifs are drawn in this valley’s own pictures. A loop is a repeated fence, a row of gunners, a wheel, a path with no end. Waking is a face that was mid-harvest and has stopped, or a stone that is warm with nobody touching it. The Voice is a pale ripple with no source. A knowledge object is a prop with no label. The gate is a cliff that is a wall, and the light beyond it has no one in it.

| Id | Lead | Waking | Loop | Voice | Knowledge | Wall / real world | Printer, Hatchery, or hollow echo |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CS-01 | Wizard Sproto | dust, hands, no memory | three fence posts | | | the plateau, not a door | |
| CS-02 | straw dummies | the yard teaches a body | three dummies, one drill | | | | |
| CS-03 | Shrine of First Light | a stone remembers a hand that is not drawn | | | warm stone | | |
| CS-04 | Sprout Grunts | | one row, one job | | | | |
| CS-05 | Coin Slingers | | coins at the beacon’s foot | | blank coins, older than the mud | the north is not finished | |
| CS-06 | Elder Pepe | “the first Sproto” | harvests rhyme | | | | |
| CS-07 | The Gatekeeper | | the wood stays shut | ripple, mouth closed | a key that is also a rule | no exit | |
| CS-08 | Big Coin | | the wheel held still | ripple | | | |
| CS-09 | Rivet Gunner | | the same poses at dawn | | a warm rivet | | they stand up again, no press, no operator |
| CS-10 | Lens Warden | | | | the lens aimed north | the pass, not the mill | a machine, not a mind |
| CS-11 | Bramble Colossus | | do not leave the row | | | | |
| CS-12 | Hollow Giant | a sad almost-wake | a path with no end | | | | |
| CS-13 | Watch Captain | | camps full after a rest | | | | he briefs the reprint, he does not name it |
| CS-14 | Hex Wisps | | seeds that never get woven | | a thorn with no tag | a hedge that is only a hedge | |
| CS-15 | the relic chests | | | | three lids, no labels | | |
| CS-16 | Nobu | he is already awake to doors | | | a door with no mark | | he is a machine; the door is not |
| CS-17 | The Burrowmother | | | ripple | | the wall has roots | |
| CS-18 | Old Odo | a story that was never a story | | | | | |
| CS-19 | Captain Agent | | | | | the quarry gate, still a gate | |
| CS-20 | Scrapjaw | | stay, dig, sleep | ripple, mouth a furnace | green glass in the belly, no egg | | rust, not a mind |
| CS-21 | Farmer Broccoli | she looks up | | | | the sky as a lid, not yet open | |
| CS-22 | Trader Pepe | | | | eighteen unlabeled keepsakes beside gear | | |
| CS-23 | Collector Pepe | | | | leaves that grow wrong | a hedge that is a door | |
| CS-24 | Deep Warden | | | | | | the giant’s body, no one inside |
| CS-25 | Skyfire Drake | | | ripple | a plume with no writing | the sky is a lid | metal plates on a dragon |
| CS-26 | Elder Pepe | the blessing is the warning | the best harvest he can remember | | an empty chair, a cup left | he looks at an empty path | |
| CS-27 | Nobu | | | | Rim-Moss, unlabeled | the cliff is a wall | |
| CS-28 | the salt road | | | | | salt, lamps that are not barns, no one in the light | |
| CS-29 | Pepe Bull | | another morning, the same gate | | | the bull will not cross | |
| CS-30 | the Still Cone | | a cone that does not sway | | | | |
| CS-31 | Ranger Moss | | footsteps that stop | | | a path with no destination | |
| CS-32 | Ketta the Driller | the ground tells | | | | | |
| CS-33 | the sheep decoys | | decoys that do not blink | | | the first field is the last arena | |
| CS-34 | Lantern Hall shrine | a colder memory | | | | under the valley, not out of it | |

Counts: Act 1, 6. Act 2, 10. Act 3, 13. Act 4, 5. 34 stills. 18 must, 12 should, 4 nice. All of them are new pictures. CS-20 is the still in front of Scrapjaw’s intro, and the end card stays after the quest. CS-25 is the still in front of the Drake’s intro. The Skyfire end card stays text. Several others extend a bark or a porch. None replace a picture, because the game has no story pictures.

Player in frame: **CS-01 only.**
