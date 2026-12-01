# Act 1 — Waking

The valley’s first stir. A mind notices the harvest was already going. Prompts are self-contained. Paste one prompt, get one 1920×1080 picture.

Shared presentation, unless a scene says otherwise: there is no cutscene player yet. A later change would show the still full-screen, Next and Skip, then the dialogue or the toast that already exists. Untimed. Once per save. Bottom 220 pixels are ground only, so the dialogue panel can sit there later. The words stay in that panel. They are not in the picture.

Who may be drawn. **CS-01 only.** It plays before the three straw dummies, which are the first fight (`q_wake_up`, step `dummies`). Wizard Sproto may be in those three panels. From CS-02 on, the picture is enemies, NPCs, and objects. No hero, no hand, no shadow, no silhouette, no reflection.

---

## CS-01 — Harvest Dust

**Act 1. Must. New.**

**Player in frame: yes.** The only still before the first fight. No alternate version.

**Lead: Wizard Sproto.** Elder Pepe is on the porch and is not the subject.

**Story beat.** Sproto comes to on the plateau with harvest dust on the air and no memory of yesterday. The feeling is a mind that does not belong to the program, not a borrowed body. Plan: game story “Start”; dialogue `intro`. The line stays in the panel.

**Where it is implemented.** New plate, once, on a new game, before Elder’s first line. `startTalk` (`src/sim/systems/rpg.ts`) opens `elder_pepe` node `intro` (`src/content/dialogue.ts`). Elder stands at `[262, _, 68]` (`src/content/world/sproutvaleContent.ts`). The Pepe Bull is just east, at `[272, _, 58]`. Before: the class pick and the fade-in on the plateau, the player already in the world. After: the dialogue panel, then step `yard` and step `dummies` (the first fight). Skip would skip the still only, and still open `intro`. Not replayed. Caption sits in the dialogue panel, not on the art.

**Image spec.** Three stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/assets/cutscenes/cs-01-01-dust.png` | `public/assets/ui/cutscenes/wake/01-dust.webp` |
| 2 | `public/assets/cutscenes/cs-01-02-posts.png` | `public/assets/ui/cutscenes/wake/02-posts.webp` |
| 3 | `public/assets/cutscenes/cs-01-03-porch.png` | `public/assets/ui/cutscenes/wake/03-porch.webp` |

**Motif.** Harvest dust, and three fence posts that are the same post. He has just noticed he is here.

**Shot 1.** Dawn. Wizard Sproto small in the left third, looking at his open hands. Dust in the sun. The cottage and Elder are far right, soft. Three matching fence posts recede down the path.

**Shot 2.** Closer on the path. The same three posts, the same puff of dust frozen in three copies. His face is in frame, mouth closed, not angry. No second person.

**Shot 3.** Elder Pepe on the porch, olive coat and peaked cap, kind and practical, a little out of focus. Wizard Sproto at the step, staff vertical, mouth closed, listening. The bull’s green shoulder is at the edge, not the subject. Bottom band is the step and the grass.

### Prompts

**CS-01 panel 1**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, chunky readable characters, soft gouache grain on wood and stone, ACES filmic daylight, exposure a little hot. Not pixel art, not anime, not a photograph. Sky overhead #4f8fd6, mid sky #8fbfe6, horizon haze #cfe3ef, sun #fff4e0. Grass #3d6b1c to #5c8026, dirt #614529, path #9e875e, rock #706e66, water #1f9ea8. Villagers and sprout-folk are consciousnesses with the faces already in this game. They are not robots. The Voice, if present, is a sourceless ripple of #fdf8ec with no body and no face. Wide 16:9, 1920×1080, eye-level or a little low. Faces and the one important prop sit in the middle band. The bottom 220 pixels are only ground.

Scene: dawn on the Sprout Hollow plateau. Wizard Sproto stands small at the left, 1.8 m, head split blue on the viewer’s left and yellow on the viewer’s right, spiky hair split the same way, heavy-lidded eyes, round red nose, red lips closed, black academic robe, white collar, red tie with two gold diagonal stripes, blue hands, gnarled brown staff with a small wooden grin and a cyan orb. He looks at his open hands, lost. Harvest dust in the sun. A timber cottage far right, a green frog in an olive military coat and peaked cap on the porch, not the subject. Three identical fence posts down a dirt path. Motif: a mind that has just noticed it is here.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes. No player other than Wizard Sproto. No soldier, no gun, no Pepe player body, no second hero. Do not depict him or the frog as a robot. No creator, no maker, no author, no god, no face in the sky. The Voice has no mouth and no mask. No writing on cloth, signs, medals, or the staff.

**CS-01 panel 2**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, chunky readable characters, soft gouache grain on wood and stone, ACES filmic daylight, exposure a little hot. Not pixel art, not anime, not a photograph. Sky overhead #4f8fd6, mid sky #8fbfe6, horizon haze #cfe3ef, sun #fff4e0. Grass #3d6b1c to #5c8026, dirt #614529, path #9e875e. Wide 16:9, 1920×1080. The bottom 220 pixels are only the path.

Scene: close on a dirt path. Wizard Sproto’s split blue-and-yellow face, black robe, red tie, mouth closed, looking down. Three identical puffs of harvest dust hang in a row, as if one step never finished. Three matching fence posts. No second character. Motif: a loop in the dust.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player other than Wizard Sproto. No soldier, no gun, no second hero. Do not depict him as a robot. No creator, no face in the sky. No writing.

**CS-01 panel 3**

Stylized 3D game still of Sproutvale, Sproto Open World. Hand-painted 3D, gouache grain, ACES daylight, sky #4f8fd6 to haze #cfe3ef, sun #fff4e0, grass #3d6b1c. Wide 16:9, 1920×1080. Bottom 220 pixels are the porch step and grass only.

Scene: Elder Pepe, a green frog in an olive coat #3f4419 and a peaked cap, stands on a timber porch, kind, practical, medals that are plain shapes. Wizard Sproto is at the step below him, split blue-and-yellow head, black robe, red tie with two gold stripes, blue hands, staff with a cyan orb, mouth closed, listening. A bright green bull’s shoulder and red nose peek at the right edge, saddled, not the subject. Harvest dust. Motif: someone is about to give him a job, and the job is older than this morning.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player other than Wizard Sproto. No soldier, no gun. Do not depict either of them as a robot. No creator, no face in the sky. No writing on the medals or the cottage.

**Continuity.** Next is CS-02, the yard, and he is not in it. The three posts do not appear again. The dust does, once, on Elder’s porch in CS-06, with nobody standing in it.

---

## CS-02 — Three Straw

**Act 1. Should. New.**

**Player in frame: no.**

**Lead: the straw dummies.**

**Story beat.** The yard teaches a body. It does not wake a mind. Plan: quest 1, Wake Up, Sproto. The first fight is these three dummies. This still is the fight’s picture, so the fighter is not drawn.

**Where it is implemented.** New plate, once, when the player reaches trigger `training_yard` (`q_wake_up` step `yard` in `src/content/quests.ts`). Dummies `straw_1` `straw_2` `straw_3` at about `[252–260, _, 96–98]`, plus swinging dummy `swing_1`, in `sproutvaleContent.ts`. Before: the path north from the porch. After: the fight, three breaks, then the chest. The chest and the seed are not this picture. Skip skips the still, not the quest.

**Image spec.** One still. Master `public/assets/cutscenes/cs-02-01-straw.png`. Later `public/assets/ui/cutscenes/yard/01-straw.webp`.

**Motif.** Three straw men in a row, painted faces with no letters, waiting for a drill they have done before. The near ground is empty.

**Shot.** Morning yard, packed dirt `#9e875e`, a timber rail, three straw dummies facing the camera’s empty foreground. Stick arms, blank painted smiles, no words. A fourth dummy mid-swing, frozen. A closed chest by the rail, dark timber and a brass latch, shut. No person.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, chunky readable characters, soft gouache grain on wood and stone, ACES filmic daylight, exposure a little hot. Not pixel art, not anime, not a photograph. Sky overhead #4f8fd6, mid sky #8fbfe6, horizon haze #cfe3ef, sun #fff4e0. Grass #3d6b1c to #5c8026, dirt #614529, path #9e875e, rock #706e66. Wide 16:9, 1920×1080. The bottom 220 pixels are only packed dirt.

Scene: a training yard north of a cottage. Three straw dummies in a row, stick limbs, blank painted faces with no letters, facing an empty foreground. A fourth dummy is frozen mid-swing. A shut timber chest with a brass latch sits by the rail. No person, no weapon on the ground, no footprints that read as a hero. Motif: a drill that has been waiting.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict sprotos, frog-folk, or villagers as robots, androids, or metal people. No creator, no maker, no author, no god, no face in the sky, no figure outside the world. The Voice has no mouth and no mask. No writing on coins, books, signs, cloth, seals, or metal.

**Continuity.** The chest opens later, off screen. CS-03 is the shrine, still with no one touching it.

---

## CS-03 — Warm Stone

**Act 1. Must. Extends EX-06.**

**Player in frame: no.**

**Lead: the Shrine of First Light.**

**Story beat.** The stone is warm, as if a hand has just left it. The hand is not drawn. Plan: quest 1 shrine step; inspect `shrine_first_light`. The toast stays the caption.

**Where it is implemented.** First interact with object `shrine_first_light` at `[240, _, 62]`. `sayNotice` (`src/sim/systems/rpg.ts`) toasts `inspectLine` (`src/content/story.ts`). Sets `notice:shrine_first_light` and `wake.shrine.noticed`. If `wake.deja` is set the toast is the deja line; the picture is the same, because a hand is not in either version. Before: the yard path. After: the toast, then the shrine menu if they rest. The rest fade (EX-05) still plays on the rest. This still is the first look, once.

**Image spec.** Two stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/assets/cutscenes/cs-03-01-warm.png` | `public/assets/ui/cutscenes/shrine/01-warm.webp` |
| 2 | `public/assets/cutscenes/cs-03-02-three.png` | `public/assets/ui/cutscenes/shrine/02-three.webp` |

**Motif.** A crystal that remembers, and nobody in the ring.

**Shot 1.** The shrine alone: grey stone `#8c8a80`, a pale crystal `#bff4ff` glowing `#6fdcff`, a faint ring on the grass. The top of the stone is warm, a soft lighter patch, not a handprint and not a symbol. Empty grass in front.

**Shot 2.** Three shrines of that same design, composed in one frame (the game never shows all three at once; this is the garden’s idea, not a map). First Light in sun, the watchtower shrine with the valley behind it, the quarry-gate shrine in cooler shade. All three crystals lit. No pilgrims.

### Prompts

**CS-03 panel 1**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache grain on stone, ACES filmic daylight, sky #4f8fd6 to haze #cfe3ef, sun #fff4e0, grass #3d6b1c. Wide 16:9, 1920×1080. Bottom 220 pixels are grass only.

Scene: a wayside shrine, 2.5 m of grey stone #8c8a80, a crystal #bff4ff with a soft glow #6fdcff, a faint blue ring on the grass. The capstone has a warm patch, as if someone just left, but there is no hand, no print, and no person. Timber cottages far behind, soft. Motif: the stone remembers. The one who touched it is not in the picture.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict sprotos, frog-folk, or villagers as robots, androids, or metal people. No creator, no maker, no author, no god, no face in the sky, no figure outside the world. The Voice has no mouth and no mask. No writing on coins, books, signs, cloth, seals, or metal.

**CS-03 panel 2**

Stylized 3D game still of Sproutvale, Sproto Open World. Hand-painted 3D, ACES daylight, sky #4f8fd6, grass #3d6b1c to #5c8026, rock #706e66. Wide 16:9, 1920×1080. Bottom 220 pixels are grass and stone.

Scene: three matching shrines in one wide view, each grey stone with a glowing pale crystal. One in full sun by cottages, one on a hill with the valley spread below and the far north cliffs unfinished, one in a ravine’s cooler shade by a heavy gate. No people. Motif: three stones that have met the same absent hand.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection. No creator, no face in the sky. No writing. No robots.

**Continuity.** The watchtower shrine’s “far north” returns as a real cliff in CS-27. The quarry gate returns with Captain Agent in CS-19.

---

## CS-04 — The Rows

**Act 1. Must. New.**

**Player in frame: no.**

**Lead: Sprout Grunts.** Farmer Broccoli is in the rows, smaller, and does not lead.

**Story beat.** Busy work. The fields must always need clearing. Plan: quest 2, Pest Control. Eight grunts. She is an orchard ally, not Broccoli Head.

**Where it is implemented.** New plate, once, the first time a `grunt` aggros during `q_pest_control` step `grunts` (`src/content/quests.ts`). Farmer stands at `[174, _, 124]`. Orchard camps are in `sproutvaleContent.ts` (south camp and the scarecrow ring). Before: the east path. After: the fight, then her `pest_done` line. No boss card.

**Image spec.** One still. Master `public/assets/cutscenes/cs-04-01-rows.png`. Later `public/assets/ui/cutscenes/orchard/01-rows.webp`.

**Motif.** One row, one job, the same trample.

**Shot.** Orchard, low trees, green fruit, dirt rows. Five or six Sprout Grunts, 1.3 m, brown bodies, blue cloth, gold bands, large eyes, all facing the same way down a row, mid-step together. Farmer Broccoli at the far end, floret head, leaf body, purple eyes, a basket with no mark, watching them, not fighting. Empty foreground.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache grain, ACES daylight, sky #4f8fd6 to haze #cfe3ef, sun #fff4e0, grass #3d6b1c, dirt #614529. Wide 16:9, 1920×1080. Bottom 220 pixels are the dirt row only.

Scene: an orchard in rows. Six small Sprout Grunts, brown bodies, blue cloth, gold bands, large eyes, 1.3 m, walking in exact step down one row, all facing the same way. At the far end a broccoli-headed person of green florets and leaves, purple eyes, holds a plain basket and watches. She is not a machine and has no tool that smokes. The near row is empty. Motif: the field must always need clearing.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict sprotos, frog-folk, or villagers as robots, androids, or metal people. No creator, no maker, no author, no god, no face in the sky, no figure outside the world. The Voice has no mouth and no mask. No writing on coins, books, signs, cloth, seals, or metal.

**Continuity.** She looks up, later, in CS-21. The grunts do not return as a lead.

---

## CS-05 — Older Than the Mud

**Act 1. Should. New.**

**Player in frame: no.**

**Lead: Coin Slingers.**

**Story beat.** They throw coins from a drowned kingdom, and they do not want the beacon lit. The coins are older than the mud. Plan: quest 3, Light the Watchtower. Elder’s later line, “Not this hill,” is not this picture.

**Where it is implemented.** New plate, once, when `q_watchtower` is taken or the first slinger on the hill aggros. Beacon object `watchtower_beacon` at `[256, 32, 270]`. Shrine of the watchtower nearby. Captain Agent is the giver and is not in this frame, so he can lead CS-19. Before: the hill path. After: the fight, then the beacon. Inspect toast for the beacon can follow, unchanged.

**Image spec.** One still. Master `public/assets/cutscenes/cs-05-01-coins.png`. Later `public/assets/ui/cutscenes/watchtower/01-coins.webp`.

**Motif.** Blank gold coins at the foot of a dead beacon. The far north is a soft unfinished cliff.

**Shot.** A stone watchtower, beacon pan cold and dark. Two or three Coin Slingers, dark coats, yellow hoods, brown faces, each holding a blank gold disc `#f2c230`. More blank coins piled at the pan’s foot, no stamps. Behind them the valley looks finished. The far north cliffs do not.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache grain, ACES daylight, sky #4f8fd6, haze #cfe3ef, sun #fff4e0, grass #5c8026, rock #706e66. Wide 16:9, 1920×1080. Bottom 220 pixels are stone and coins only, and the coins have no marks.

Scene: a hilltop watchtower, its beacon pan cold and dark. Three coin slingers in dark coats and yellow hoods, brown faces, not helmets, each with a blank gold coin #f2c230. A scatter of the same blank coins at the pan’s foot, older-looking than the mud on them, with no stamp, no face, no numeral. The valley behind is complete and green. The far northern cliffs fade unfinished into haze. No one in the foreground. Motif: a light they do not want lit, and a north that is not done.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict sprotos, frog-folk, or villagers as robots, androids, or metal people. No creator, no maker, no author, no god, no face in the sky, no figure outside the world. The Voice has no mouth and no mask. No writing on coins, books, signs, cloth, seals, or metal.

**Continuity.** The unfinished north becomes the wall in CS-27. The coins, as a keepsake, sit unlabeled on the shelf in CS-22.

---

## CS-06 — The First Sproto

**Act 1. Must. Extends EX-04.**

**Player in frame: no.**

**Lead: Elder Pepe.** He looks at an empty step.

**Story beat.** “You look awake at last. They say the first Sproto slept through a harvest too.” Plan: Elder’s after-line, the first crack. The line stays in the panel. He does not name a maker. Harvests rhyme.

**Where it is implemented.** Once, before node `wake_after`. Entry rule: `q_wake_up` complete and flag `dialogue.q_wake_up.after` unset (`src/content/dialogue.ts`). Choosing either reply sets that flag. Before: the shrine path, quest complete banner maybe already gone. After: the two choices, then the orchard offer. The empty step is where someone would stand. He is the subject.

**Image spec.** Two stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/assets/cutscenes/cs-06-01-step.png` | `public/assets/ui/cutscenes/elder/01-step.webp` |
| 2 | `public/assets/cutscenes/cs-06-02-rhyme.png` | `public/assets/ui/cutscenes/elder/02-rhyme.webp` |

**Motif.** One elder, and a morning that has happened before. Dust on the step, and no one standing in it.

**Shot 1.** Elder on the porch, olive coat, cap in his hands, looking down at an empty step. A little harvest dust on the board. A cup set down. His mouth is closed, about to speak. The path in front is empty.

**Shot 2.** Wider. The same porch, and behind it the same three cottages and the same line of laundry, repeated a little too exactly, like a second copy of the morning further down the hill. He has not turned to see it. No people in the copy except the sense of the buildings.

### Prompts

**CS-06 panel 1**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache grain, ACES daylight, sky #4f8fd6 to haze #cfe3ef, sun #fff4e0, grass #3d6b1c. Wide 16:9, 1920×1080. Bottom 220 pixels are the step and the grass, empty.

Scene: Elder Pepe, a green frog in an olive military coat and peaked cap held in his hands, stands on a timber porch and looks down at an empty step. A clay cup sits on the rail. A little harvest dust lies on the board where someone was, and no one is there. His mouth is closed. Kind, tired, not afraid. Motif: he is about to say this has happened before, and he thinks that is only a rhyme.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand of a second person, no shadow of a hero, no silhouette, no reflection, and no over-the-shoulder view. Do not depict frog-folk as robots. No creator, no maker, no author, no god, no face in the sky. The Voice has no mouth and no mask. No writing on medals, the cup, or the cottage.

**CS-06 panel 2**

Stylized 3D game still of Sproutvale, Sproto Open World. Hand-painted 3D, ACES daylight, sky #4f8fd6, haze #cfe3ef, grass #3d6b1c to #5c8026. Wide 16:9, 1920×1080. Bottom 220 pixels are grass.

Scene: the same elder frog on his porch, small in the left third, looking at his cup. Down the hill the cottages and a line of laundry repeat, the same three houses twice, too exact, a morning copied. No people in the repeated houses. No one on the path. Motif: harvests rhyme.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection. No creator, no face in the sky. No writing. No robots.

**Continuity.** He returns in CS-26, after the drake, with the same cup and a line about the best harvest he can remember. The repeated houses are the tell. Do not put the player on the step in either still.
