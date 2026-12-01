# Act 3 — Pieces of the escape

This is the valley’s own act. Relics, a hound who finds doors, a seam, a quarry beast, a hedge that is a door, a vault with no one inside. Prompts are self-contained. Paste one, get one 1920×1080 picture.

No still in this file shows the player. What he would have touched is a warm lid, an open chest, a lens, a green glass. He is not drawn.

Shared presentation: a later change shows the still once, Next and Skip, then the talk, the toast, or the boss card. Bottom 220 pixels are ground.

---

## CS-15 — Three Lids

**Act 3. Must. Extends EX-06.**

**Player in frame: no.**

**Lead: the three relic chests.**

**Story beat.** The first map of secrets. Mill waterfall, Thornwood root arch, the beanstalk’s foot. Plan: quest 7, Lost Relics. The inspect lines stay toasts. Nothing in the chests has a label.

**Where it is implemented.** The chests are `relic_mill` `[420, _, 232]`, `relic_rootarch` `[176, _, 360]`, `relic_beanstalk` `[106, _, 400]` (`sproutvaleContent.ts`). Inspect text is in `story.ts`. The still plays once, on the turn-in to Collector Pepe, or on the third `notice:relic_*`. He leads CS-23, so he is not the subject here. A composed triptych is acceptable: the game never frames all three at once. Say so in the continuity, not in the picture.

**Image spec.** One still, three lids in one frame. Master `public/assets/cutscenes/cs-15-01-lids.png`. Later `public/assets/ui/cutscenes/relics/01-lids.webp`.

**Motif.** Three shut or just-open chests in three different lights, maple and iron and brass, no monogram. Water, roots, and a stalk that is too tall.

**Shot.** Left: a chest in waterfall spray, latch unrusted. Middle: a chest grown around by roots that stop short of the lid, leaving a door. Right: a chest at the foot of a beanstalk that rises out of frame. All slightly open. Inside, darkness and a glint, no readable object, no hand.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache grain, ACES daylight, water #1f9ea8, grass #3d6b1c, rock #706e66. Wide 16:9, 1920×1080. Bottom 220 pixels are spray, roots, and soil.

Scene: three timber chests with iron bands and brass latches, no monogram, arranged across one wide picture. The left chest sits in a waterfall’s spray, latch bright. The middle chest is wrapped by roots that stop before the lid, as if told to leave a door. The right chest sits at the foot of a beanstalk that leaves the top of the frame. Each lid is a little open on darkness and one glint. No hands, no people, no labels. Motif: what the valley hid in plain sight.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no maker, no face in the sky. No writing on the chests. The Voice has no mouth and no mask.

**Continuity.** Nobu stands at the middle chest’s arch in CS-16. Do not put him in this one.

---

## CS-16 — No Mark

**Act 3. Must. Extends EX-04.**

**Player in frame: no.**

**Lead: Nobu.**

**Story beat.** A pale hound of wood and quiet iron. “No mark. That is how you know it is a door.” Plan: Nobu at the thin place. He is a machine. The door is not.

**Where it is implemented.** Once, before graph `nobu` node `greet` (`src/content/story.ts`). He stands at `[184, _, 368]`, by the root arch, yaw facing the path. Sets `nobu.met`. The live mesh is a 1.15 m pale Pepe. Draw the hound instead. Before: the wood path. After: the line, then the choice about the bull. The bull is not in this frame.

**Image spec.** Two stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/assets/cutscenes/cs-16-01-hound.png` | `public/assets/ui/cutscenes/nobu/01-hound.webp` |
| 2 | `public/assets/cutscenes/cs-16-02-door.png` | `public/assets/ui/cutscenes/nobu/02-door.webp` |

**Motif.** A mechanical hound looking at a root arch that has no sign, no keyhole, no mark.

**Shot 1.** Nobu in the middle, shoulder 1.15 m, pale wood and iron `#d5dde6`, soft ears, wooden joints, no screen. He looks at the camera’s empty side, then the arch is behind him. Mouth closed, because he does not bark a caption.

**Shot 2.** The arch fills the frame. Nobu sits at its foot, small, looking through it. The far side is more wood, not a reward room. No mark anywhere on the timber.

### Prompts

**CS-16 panel 1**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache grain, ACES daylight under trees, sky scraps #4f8fd6, dirt #614529. Wide 16:9, 1920×1080. Bottom 220 pixels are the path, empty.

Scene: a small mechanical hound, shoulder about 1.15 m, pale wood and quiet iron #d5dde6, soft ears, visible wooden joints, no screen and no collar tag. He sits before a root arch and looks toward an empty path. He is a machine. He is not a frog and not a person in armour. The arch has no sign and no keyhole. Motif: he knows a thin place, and he is not explaining it.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no maker, no face in the sky. No writing on the hound or the arch. The Voice has no mouth and no mask. Do not draw him as a Pepe.

**CS-16 panel 2**

Stylized 3D game still of Sproutvale, Sproto Open World. Hand-painted 3D, wood daylight, rock and root #706e66 and brown timber. Wide 16:9, 1920×1080. Bottom 220 pixels are roots and dirt.

Scene: a root arch seen straight on, no mark, no keyhole, the far side only more trees. A small pale wood-and-iron hound sits at the left foot of the arch, looking through. No person beside him. Motif: no mark, and that is how you know it is a door.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection. No creator. No writing. The hound is a machine, not a frog.

**Continuity.** He is at the cliff in CS-27, same hound, different place. Do not use a frog sheet.

---

## CS-17 — The Wall Has Roots

**Act 3. Must. Extends EX-08.**

**Player in frame: no.**

**Lead: the Burrowmother.**

**Story beat.** Mother of the Deep Seam. “MINE. THE DARK. THE WALL HAS ROOTS.” Plan: quest 16. There is a below. The far tunnel under the Wall is not in the repo. This pit is the underside the game has.

**Where it is implemented.** Once, before `BossHud.intro`, when she wakes. Flag `seam.awake` (`src/content/packs/c5.ts`, `WAKE_FLAG`). Intro title “Mother of the Deep Seam”, `introTicks` 130. Model `burrowmother.glb`, dark brown mole, yellow claws, fit 5 m, scale 1.6. Arena on the pit floor near `[388, 469]`. Before: the ramp. After: the name card, then the fight. Ketta leads CS-32 and is not in this frame.

**Image spec.** Two stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/assets/cutscenes/cs-17-01-dark.png` | `public/assets/ui/cutscenes/seam/01-dark.webp` |
| 2 | `public/assets/cutscenes/cs-17-02-roots.png` | `public/assets/ui/cutscenes/seam/02-roots.webp` |

**Motif.** A beast in the dark, and roots in the pit wall that do not belong to a tree you can see. Mouth closed. A pale ripple in the dust. Torch light `#ffc98a`, cave fog `#050608`.

**Shot 1.** The pit, low, torch-warm against near-black. The Burrowmother’s shoulders and yellow claws, huge, mouth shut. Empty ramp in the foreground.

**Shot 2.** Close on the rock wall behind her. Roots packed into the stone, running sideways, as if the cliff above has a underside. No face in the roots. She is only a dark mass at the edge.

### Prompts

**CS-17 panel 1**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live cave: hand-painted albedo, torch light #ffc98a, fog #050608, no daylight sun. Wide 16:9, 1920×1080. Bottom 220 pixels are the empty pit floor.

Scene: a deep quarry pit. A huge mole beast, dark brown fur, yellow claws, low and vast, mouth closed, fills the middle. A thin pale ripple #fdf8ec in the dust, with no source. The near ramp is empty. She is a beast, not a robot and not a villager. Motif: the dark is hers, and the wall has roots.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no maker, no face in the dark. The Voice has no mouth and no mask. No writing on the rock.

**CS-17 panel 2**

Stylized 3D game still of Sproutvale’s cave. Torch #ffc98a, fog #050608, rock #706e66. Wide 16:9, 1920×1080. Bottom 220 pixels are stone.

Scene: a close view of a pit wall. Thick roots are packed into the rock and run sideways, with no tree in frame. The edge of a huge dark-furred shoulder is at the right, out of focus. No face, no person. Motif: the wall has roots.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection. No creator, no face in the roots. No writing.

**Continuity.** Old Odo, after, is CS-18. The cliff above this is not yet CS-27. Do not draw a tunnel that opens on salt. That road is CS-28, and it is not underground.

---

## CS-18 — A New Story

**Act 3. Should. Extends EX-04.**

**Player in frame: no.**

**Lead: Old Odo.**

**Story beat.** She was “never a story,” and now he needs a new one. He does not know the names of other worlds. Plan: quest 16’s after, Old Odo.

**Where it is implemented.** Once, on his turn-in after the Burrowmother, graph `miner_odo` in `c5.ts`. He is a dusty Pepe, tint `#b8a48c`, empty hands. The pit is behind him, quiet. Before: the ramp. After: his line.

**Image spec.** One still. Master `public/assets/cutscenes/cs-18-01-odo.png`. Later `public/assets/ui/cutscenes/seam/03-odo.webp`.

**Motif.** An old frog with nothing in his hands, looking into a pit that has gone still. The story he knew is over, and he has not found the next one.

**Shot.** Old Odo at the rim, dust-coloured, older posture, mouth closed, looking down. The pit is a dark oval. No beast. No drill (that is Ketta, CS-32). Empty ground beside him.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live valley at a quarry rim: hand-painted albedo, ACES daylight, sky #4f8fd6, rock #706e66, dust. Wide 16:9, 1920×1080. Bottom 220 pixels are the rim, empty beside him.

Scene: an old green frog dusted quarry-grey #b8a48c, empty hands, stands at the rim of a dark pit and looks down. His mouth is closed. The pit is only dark. No beast, no tool, no second person. Motif: the old story is over, and he does not have the next sentence yet.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand of anyone else, no shadow of a hero, no silhouette, no reflection, and no over-the-shoulder view. Do not depict him as a robot. No creator, no face in the pit. No writing. The Voice has no mouth and no mask.

**Continuity.** Ketta and the drill are CS-32, before this quiet.

---

## CS-19 — The Offer

**Act 3. Should. Extends EX-04.**

**Player in frame: no.**

**Lead: Captain Agent.**

**Story beat.** He offers Scrapjaw. He is a Watch trainer, not a spy. Plan: quest 17, The Scrap Rumble. The beast is CS-20, so he is the only person here, and the quarry is behind him.

**Where it is implemented.** Once, when Captain Agent’s graph offers `q_scrapjaw` (`registerScrapjawDialogue` in `src/content/packs/m5.ts`). He stands at `[268, _, 84]` in the village, but the picture may put him at the ravine mouth, which is where the quest points. Draw him there, looking at the gate, so the offer has a place. Mesh `agent.glb`, black suit, sunglasses, no badge, no earpiece, no gun. Before: the talk. After: the quest steps, shrine, gate, boss.

**Image spec.** One still. Master `public/assets/cutscenes/cs-19-01-offer.png`. Later `public/assets/ui/cutscenes/quarry/01-offer.webp`.

**Motif.** A trainer looking at a closed quarry gate. The road is empty beside him. He is not pointing at a person.

**Shot.** The ravine, the quarry gate shut, a shrine’s crystal off to the side. Captain Agent in a black suit and sunglasses, mouth closed, facing the gate. Empty path.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live valley: hand-painted albedo, ACES daylight, sky #4f8fd6, rock #706e66, path #9e875e. Wide 16:9, 1920×1080. Bottom 220 pixels are the empty path.

Scene: a ravine and a heavy closed quarry gate. A man in a black suit, white shirt, dark sunglasses, short brown hair, no badge, no earpiece, no gun, stands looking at the gate, mouth closed. A shrine’s pale crystal glows off to one side, nobody at it. The path beside him is empty. Motif: he is about to send someone in, and that someone is not in the picture.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no spy gadget, no clipboard. No writing on the gate. The Voice has no mouth and no mask.

**Continuity.** The thing behind the gate is CS-20. The Watch Captain in the cooler suit is CS-13, not this man.

---

## CS-20 — Stay, Dig, Sleep

**Act 3. Must. Extends EX-08 and EX-10.**

**Player in frame: no.**

**Lead: Scrapjaw.**

**Story beat.** The quarry beast of rust and teeth. Bark: “STAY. DIG. SLEEP.” Hopeglass is green in the belly, not an egg and not a word. Plan: quest 17. The end card still comes after the turn-in. Its text proposal is in the audit. The picture does not include that text.

**Where it is implemented.** Once, before `BossHud.intro` in the Old Quarry. Title “The Quarry Beast”, `introTicks` 130, `cameraScale` 1.55 (`m5.ts`). Model `scrapjaw.glb`, fit 5.4 m, scale 1.6. Flag later `boss.scrapjaw.dead`. Four breakable pillars. Before: the opened gate. After: the name card and the fight. The end card is `showEndCard` when `q_scrapjaw` completes, after Elder’s thanks, and it stays a menu.

**Image spec.** Two stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/assets/cutscenes/cs-20-01-rust.png` | `public/assets/ui/cutscenes/quarry/02-rust.webp` |
| 2 | `public/assets/cutscenes/cs-20-02-glass.png` | `public/assets/ui/cutscenes/quarry/03-glass.webp` |

**Motif.** Rust, a furnace mouth closed, a pale ripple, and a lump of green glass with nothing inside it. Not a hatchery. Not a face.

**Shot 1.** The quarry bowl, rock pillars, the beast of dark metal and rust, red lamps, teeth, mouth shut. Empty arena floor in front. A ripple `#fdf8ec` over the dust.

**Shot 2.** Close on the belly: orange embers and one piece of green glass, smooth, no inclusion, no embryo, no letters. The rest of the beast is out of focus.

### Prompts

**CS-20 panel 1**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live quarry: hand-painted albedo, ACES daylight, rock #706e66, sky #4f8fd6 going dusty. Wide 16:9, 1920×1080. Bottom 220 pixels are the empty arena floor.

Scene: an old quarry with four rock pillars. A huge beast of rust and dark metal, red lamps, teeth, mouth closed, stands in the bowl. A thin pale ripple #fdf8ec hangs over the dust with no source. No person. He is a machine-beast, not a sproto and not a villager. Motif: stay, dig, sleep.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no maker, no face in the sky. The Voice has no mouth and no mask. No writing on the metal. No egg, no nursery.

**CS-20 panel 2**

Stylized 3D game still of Sproutvale. Close, hand-painted metal, orange ember light, rock dark. Wide 16:9, 1920×1080. Bottom 220 pixels are rusted plate.

Scene: inside the open belly of a rusted beast, a single lump of smooth green glass among orange embers. The glass is empty. No shape inside it, no letters, no shell, no face. The beast’s jaw is out of focus at the edge, teeth, mouth not speaking. Motif: the green the old folk called hope, and time has not written on it.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player character, no hero, no protagonist figure in frame. No hand, no reflection of a person. No creator, no egg, no embryo, no hatchery. No writing.

**Continuity.** The end card’s words are UI, after the quest, not this glass. The drake is a different jailer, CS-25.

---

## CS-21 — Look Up

**Act 3. Should. Extends EX-14.**

**Player in frame: no.**

**Lead: Farmer Broccoli.**

**Story beat.** The sky starts to close. She is the one who teaches looking up. Plan: quest 18, Smoke on the Hills. The flyover stays 3D and can repeat. This still is once.

**Where it is implemented.** Once, when `q_smoke_hills` starts (Farmer’s graph in `c6.ts`). Haystacks and the far drake. She is `broccoli.glb`. The drake is a distant shape, not the lead (he leads CS-25). Before: her porch or the field. After: the hay, then Bait.

**Image spec.** One still. Master `public/assets/cutscenes/cs-21-01-lookup.png`. Later `public/assets/ui/cutscenes/orchard/03-lookup.webp`.

**Motif.** A floret-headed farmer, face turned up. Smoke on a haystack. A small dragon-shape in the haze, not yet the fight.

**Shot.** Orchard, one haystack smouldering, no people fighting it. Farmer Broccoli in the middle, leaves and floret, purple eyes, looking up, mouth closed. High in the haze, a small olive-and-gold shape with a glint of metal. Empty foreground.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live orchard: hand-painted albedo, ACES daylight, sky #4f8fd6 going hazy #cfe3ef, grass #3d6b1c. Wide 16:9, 1920×1080. Bottom 220 pixels are grass.

Scene: a broccoli-headed person of green florets and leaves, purple eyes, stands in an orchard and looks up, mouth closed. A haystack smoulders beside her, smoke, no one else. High in the haze a small olive-and-gold dragon shape, a glint of metal, far away. The foreground is empty. Motif: look up. The sky is starting to close.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict her as a robot or give her a smoking tool. No creator, no face in the sky. No writing. The Voice has no mouth and no mask.

**Continuity.** The drake close and loud is CS-25. The decoys are CS-33.

---

## CS-22 — Eighteen

**Act 3. Should. New.**

**Player in frame: no.**

**Lead: Trader Pepe.**

**Story beat.** Eighteen keepsakes sit beside the shipped gear, and they are knowledge. He sells wood. He does not understand the shelf. Plan: the knowledge-item catalog. Ten relics and eight totems, `KEEPSAKES` in `src/content/relics.ts`. No labels. Not the six saga relics that file only mentions.

**Where it is implemented.** No shelf exists. A later check, the first time his shop opens and the save holds four or more keepsake ids, could show this once. Today the shop is `merchant_village` and the toast is “Relic won.” The still does not replace those toasts. Trader at `[246, _, 74]`, `pepe.glb`.

**Image spec.** One still. Master `public/assets/cutscenes/cs-22-01-shelf.png`. Later `public/assets/ui/cutscenes/stall/01-shelf.webp`.

**Motif.** A stall shelf. Eighteen small unlabeled things, and beside them a plain staff and a folded robe, which are gear, not the point. He looks at the shelf, not at a customer.

**The eighteen, none with writing:** blank gold coins; a gauntlet closed on a plain key; a lump of green glass; a coiled strap; a cracked blank seal; a round lens; a small leather bellows; one iron rivet; a thorny sprig; a green-gold feather; a warm hearth-stone; a short stake; a dark lantern with blank glass; a flat turnstone; a seed; a second, rougher stake; a quench pail; a post with a plain ribbon.

**Shot.** Trader Pepe, green frog, blue clothes, behind his stall. The shelf is the subject, crowded, every object distinct, none lettered. He is puzzled, mouth closed. No customer.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live village: hand-painted albedo, gouache wood, ACES daylight, sky #4f8fd6, sun #fff4e0. Wide 16:9, 1920×1080. Bottom 220 pixels are the stall boards.

Scene: a green frog in blue clothes stands behind a wooden stall, mouth closed, looking at his own shelf. On the shelf, eighteen distinct unlabeled objects and, at the end, a plain wooden staff and a folded dark robe. The objects are: a stack of blank gold coins, a gauntlet closed on a plain key, a lump of green glass, a coiled strap, a cracked blank disc, a round lens, small leather bellows, one iron rivet, a thorny sprig, a green-gold feather, a warm little stone, a short stake, a dark lantern with empty glass, a flat stone, a seed, a rougher stake, a wooden pail, and a short post with a plain ribbon. No letters, prices, or tags. No customer. Motif: things that remember, sitting beside ordinary gear.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict the frog as a robot. No creator, no face in the lantern glass. No writing on any object. The Voice has no mouth and no mask.

**Continuity.** Each object can appear in its own scene as a prop. This is the only shelf.

---

## CS-23 — Leaves Grow Wrong

**Act 3. Must. Extends EX-04.**

**Player in frame: no.**

**Lead: Collector Pepe.**

**Story beat.** After the three relics, one of them was a map. The leaves grow wrong where the door is hidden. Plan: The Collector’s Last Map, shipped as `q_collectors_map`. Eight mouths exist. This still is the north hedge, not all eight.

**Where it is implemented.** Once, on his offer. Quest in `src/content/packs/rootdeep.ts`. Hedge trigger `old_hedge_wall` near `[79, _, 231]`. Diggers are a camp, not the lead. Flag `rootdeep.door.revealed` comes after the diggers, on the door step. He is `pepe_tux.glb`. Before: the stall or his porch. After: the hedge. Draw him at the hedge so the door is in frame.

**Image spec.** One still. Master `public/assets/cutscenes/cs-23-01-hedge.png`. Later `public/assets/ui/cutscenes/rootdeep/01-hedge.webp`.

**Motif.** A neat frog in a black jacket looking at a hedge whose leaves grow against the wind. A door that is only leaves. No motes that form a glyph.

**Shot.** North edge of the orchard. Collector Pepe, black jacket, white shirt, plain buttons, looking at a hedge. A patch of leaves points the wrong way, a seam of darker green, no sign. Empty grass in front. Maybe one digger’s shovel stuck in the ground, no digger, so the lead stays the collector.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live orchard edge: hand-painted albedo, ACES daylight, sky #4f8fd6, grass #3d6b1c, hedge green darker than the grass. Wide 16:9, 1920×1080. Bottom 220 pixels are grass.

Scene: a green frog in a black jacket and white shirt, plain buttons, stands looking at a tall hedge. One patch of leaves grows against the wind, a vertical seam of darker green, like a door that is only foliage. A shovel stands in the dirt with no one holding it. No diggers, no second person. Motif: the leaves grow wrong, and that is the map.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict him as a robot. No creator, no glowing runes, no writing in the leaves. The Voice has no mouth and no mask.

**Continuity.** Under the hedge, the cold shrine is CS-34 and the warden is CS-24.

---

## CS-24 — No One Inside

**Act 3. Must. New.**

**Player in frame: no.**

**Lead: the Deep Warden.**

**Story beat.** A hollow echo. The giant’s body, in the vault, with no mind that wakes. Plan: Rootdeep’s warden. He is not the Hollow Giant having a second still. Same mesh, on purpose, different room, empty eyes.

**Where it is implemented.** Once, before the vault fight. Camp `rd_vault`, enemy `deep_warden`, a variant of `hollow_giant` (`rootdeep.ts`). No `boss:` card, so no name plate. Quest step `warden` on `q_rootdeep`. Cave light: torch `#ffc98a`, fog `#050608`. Scale 1.5 like the giant. Before: the vault gate. After: the fight, then the Rootcleaver chest, which is not this picture.

**Image spec.** One still. Master `public/assets/cutscenes/cs-24-01-warden.png`. Later `public/assets/ui/cutscenes/rootdeep/02-warden.webp`.

**Motif.** The blue-and-gold giant, underground, eyes with nothing behind them. Not sad. Not walking. Standing in a room that ends.

**Shot.** A rock vault, torchlight, the huge furred body filling it, eyes dull, mouth closed, no path behind him because the wall is there. Empty floor in front. No eggs, no press, no second giant.

### Prompt

Stylized 3D game still of Sproutvale’s Rootdeep. Hand-painted albedo, torch #ffc98a, fog #050608, rock. Wide 16:9, 1920×1080. Bottom 220 pixels are the vault floor, empty.

Scene: a closed rock vault. A huge blue-and-gold furred giant stands against the far wall, the same body as a walker of the woods, but his eyes are dull and empty and he is not walking. Mouth closed. Torchlight, no daylight. No second figure, no eggs, no machine press. Motif: the body is here, and no one is inside it.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict him as a robot. No creator, no maker, no operator, no hatchery. The Voice has no mouth and no mask. No writing on the walls.

**Continuity.** CS-12 is this body outdoors and sad. Do not reuse that path here.

---

## CS-32 — The Ground Tells

**Act 3. Nice. Extends EX-04.**

**Player in frame: no.**

**Lead: Ketta the Driller.**

**Story beat.** Tremors. The ground tells on what sleeps under the quarry. Plan: quest 15. She is a driller, not the beast.

**Where it is implemented.** Once, on her briefing during `q_tremors` (`miner_ketta` in `c5.ts`). Dusty Pepe `#b8a48c` with a drill. The ramp down to the seam. Before: Foreman’s send-off, who does not get his own still. After: the ramp. Old Odo is CS-18, later, without the drill.

**Image spec.** One still. Master `public/assets/cutscenes/cs-32-01-drill.png`. Later `public/assets/ui/cutscenes/seam/04-drill.webp`.

**Motif.** A drill resting on stone that is already cracked. Dust in the air. She listens, she does not lecture.

**Shot.** Ketta at the top of a ramp, drill point-down on a cracked flagstone, mouth closed, dust hanging. The ramp goes down into dark. Empty beside her.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the quarry: hand-painted albedo, ACES daylight, rock #706e66, sky #4f8fd6, dust in the sun #fff4e0. Wide 16:9, 1920×1080. Bottom 220 pixels are cracked stone.

Scene: a green frog dusted grey #b8a48c stands at the head of a descending ramp, a plain iron drill resting point-down on a cracked flagstone. Her mouth is closed. Dust hangs in the light. The ramp falls into dark. No one beside her. Motif: the ground is already saying something.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict her as a robot. The drill is a tool, not her body. No creator, no writing on the drill. The Voice has no mouth and no mask.

**Continuity.** The dark at the bottom of the ramp is CS-17.

---

## CS-33 — Sheep That Do Not Blink

**Act 3. Nice. New.**

**Player in frame: no.**

**Lead: the sheep decoys.**

**Story beat.** The valley prepares to look up, using copies. Plan: quest 19, Bait. Three sheep decoys, then the post. The first fields and the last fight are the same ground.

**Where it is implemented.** Once, when `q_bait` step `decoys` starts (`c6.ts`). Three decoys around the orchard, then `drake_bait_post`. Farmer led CS-21, so she is not in this frame. The drake is not in it either.

**Image spec.** One still. Master `public/assets/cutscenes/cs-33-01-decoys.png`. Later `public/assets/ui/cutscenes/orchard/04-decoys.webp`.

**Motif.** Three sheep that are too still, wool the right colour, eyes that do not blink, standing where real sheep would have run from the smoke.

**Shot.** The open orchard, a burnt haystack in the distance, three decoy sheep in a perfect little group, stitched seams visible, no brands. A bare post nearby with nothing on it yet. Empty grass in front.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the orchard: hand-painted albedo, ACES daylight, sky #4f8fd6, grass #3d6b1c. Wide 16:9, 1920×1080. Bottom 220 pixels are grass.

Scene: an open field. Three decoy sheep stand in a too-perfect group, wool convincing, stitched seams visible if you look, eyes that do not blink, no brands and no tags. A burnt haystack far off. A bare wooden post with nothing hung on it. No person, no dragon. Motif: copies set out to call something down.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no writing on the sheep or the post. The Voice has no mouth and no mask.

**Continuity.** What they call is CS-25.

---

## CS-34 — Colder Than First Light

**Act 3. Should. New.**

**Player in frame: no.**

**Lead: the Lantern Hall shrine.**

**Story beat.** The cave shrine remembers a hand the way First Light does, and it is colder. Plan: `q_rootdeep` step `lantern`. Not a way out. A memory, underground.

**Where it is implemented.** Once, on the first rest at `shrine_rootdeep_lantern` (`rootdeep.ts`, placed with `world(168, 168)`). The ordinary rest fade still plays. This still is before it, once. Same shrine design as the valley, crystal dimmer, torch light instead of sun.

**Image spec.** One still. Master `public/assets/cutscenes/cs-34-01-lantern.png`. Later `public/assets/ui/cutscenes/rootdeep/03-lantern.webp`.

**Motif.** The same stone as CS-03, in the dark, crystal dim, a cold patch on the cap where a warm one was, still with no hand.

**Shot.** A low hall, fog `#050608`, one torch `#ffc98a`. The shrine, stone `#8c8a80`, crystal barely lit. The capstone’s patch is cool, not warm. Empty floor.

### Prompt

Stylized 3D game still of Sproutvale’s Rootdeep. Hand-painted stone, torch #ffc98a, fog #050608. Wide 16:9, 1920×1080. Bottom 220 pixels are the hall floor.

Scene: a low rock hall. A wayside shrine of grey stone #8c8a80 and a pale crystal, the crystal only barely glowing, colder than a sunny shrine. A cool patch on the capstone, not a print, not a symbol. One torch. No person. Motif: the same memory, and it is cold down here.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no face in the crystal. No writing. The Voice has no mouth and no mask.

**Continuity.** First Light in the sun is CS-03. Do not make this one warm.
