# Act 2 — The lies

The valley keeps everyone busy. Camps stand back up. A path does not end. A key is a rule. Prompts are self-contained. Paste one, get one 1920×1080 picture.

No still in this file shows the player. The lead is the enemy or the NPC named on the scene. The near ground is empty. Mouths that have a bark are closed. The bark is typed later, in a toast.

Shared presentation: a later change shows the still once, Next and Skip, then the bark or the porch line. Skip skips the still only. Bottom 220 pixels are ground.

---

## CS-07 — No Key

**Act 2. Must. Extends EX-07.**

**Player in frame: no.**

**Lead: the Gatekeeper.**

**Story beat.** He shuts Thornwood. “NO KEY. NO EXIT.” Plan: quest 4. The key is a rule of the valley, not only a door. The toast stays the caption.

**Where it is implemented.** Once, on the first aggro of `gatekeeper`. Bark from `BOSS_BARKS` via `src/sim/ai/brain.ts`. He has no boss-intro card. Model `gatekeeper.glb`, fit 3.2 m, fight scale 1.5 (`ENEMY_SIZES`). The clearing is in the Thornwood content. Before: the wood path. After: the fight, then the Quarry Key. Proposed once-flag `cutscene:cs-07`, not in the save today.

**Image spec.** One still. Master `public/assets/cutscenes/cs-07-01-key.png`. Later `public/assets/ui/cutscenes/thornwood/01-key.webp`.

**Motif.** A huge blue-and-gold body, a blank key held across the path, a pale ripple in the air, mouth closed.

**Shot.** Thornwood, dark trunks, a root arch far behind (that arch is CS-16’s place; here it is only depth). The Gatekeeper fills the middle, blue and gold fur, red mouth shut. A plain key, no teeth that form a letter, barred across the path. A thin ripple of `#fdf8ec` in the air beside his head, with no source. Empty path in front.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache grain, ACES daylight broken by trees, sky #4f8fd6 only in scraps, haze #cfe3ef, grass going to dirt #614529 and rock #706e66. Wide 16:9, 1920×1080. Bottom 220 pixels are the empty path.

Scene: a huge furred figure, blue and gold, red mouth closed, several times a person, stands in a dark wood and holds a plain iron key across the path like a bar. The key has no letters. A thin pale ripple #fdf8ec hangs in the air beside his head and comes from nowhere. No one on the near path. Motif: no key, no exit, and the rule is the pose, not a caption.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict sprotos or this furred figure as a robot. No creator, no maker, no author, no god, no face in the sky, no figure outside the world. The Voice has no mouth and no mask. No writing on the key or the trees.

**Continuity.** The same body, sadder and walking, is CS-12. The same body underground and empty is CS-24. Do not swap their moods.

---

## CS-08 — Keep the Wheel Still

**Act 2. Should. Extends EX-07.**

**Player in frame: no.**

**Lead: Big Coin.**

**Story beat.** He jams the mill, the valley’s daily rhythm. Plan: quest 6. Bark: “KEEP THE WHEEL STILL.”

**Where it is implemented.** Once, on Big Coin’s aggro. Model `slinger_vet.glb` at 2.3 m. Mill lever is at `[436, _, 242]`. Miller Pepe can be a small flour-tinted shape in the loft, not the lead. No boss card. Before: the bridge path. After: the fight, then the lever.

**Image spec.** One still. Master `public/assets/cutscenes/cs-08-01-wheel.png`. Later `public/assets/ui/cutscenes/mill/01-wheel.webp`.

**Motif.** A wheel that is not turning. A blank gold coin big enough to jam it. Mouth closed. A ripple over the water, with no speaker.

**Shot.** The mill, timber, a stopped wheel, spray. Big Coin, dark coat, yellow hood, brown face, both hands on a large blank coin `#f2c230` wedged in the paddles. A flour-dusted green frog in the loft window, small. Empty yard in front.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache grain on timber, ACES daylight, sky #4f8fd6, water #1f9ea8 and #58d3c4. Wide 16:9, 1920×1080. Bottom 220 pixels are wet stone, empty.

Scene: an old mill, its wheel stopped. A large coin-slinger, 2.3 m, dark coat, yellow hood, brown face, mouth closed, wedges a big blank gold coin #f2c230 into the paddles. No stamp on the coin. A thin pale ripple #fdf8ec over the mill race, with no source. A small green frog dusted flour-gold #e0b070 watches from a loft, not the subject. No one in the yard. Motif: the day’s rhythm, held still.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict the slinger or the frog as robots. No creator, no maker, no face in the sky. The Voice has no mouth and no mask. No writing on the coin, the wheel, or the mill.

**Continuity.** The lens in the loft is CS-10, and it is not looking at this wheel.

---

## CS-09 — They Never Tire

**Act 2. Must. New.**

**Player in frame: no.**

**Lead: a Rivet Gunner.** Two more match him. They are machines.

**Story beat.** They shoot straight and never get tired. Rest at a shrine and the camps are full again. Plan: quests 8 and 10, the loop made visible. This is the Printer only as a rhyme: the same poses, rivets still warm. No press, no operator, no name.

**Where it is implemented.** Once, when Watch Captain offers `q_iron_gallery` (`a3_offer` / `a3_brief` in `src/content/packs/c4.ts`). The picture is the yard, not his face. He leads CS-13 instead, so he is not in this frame. Gunners: `robot_shooter.glb`, violet plates, red optics, fit 2.0 m, scale 1.5. Salvage yard in the east orchard. Before: his briefing. After: the line, then the camps. The shrine-rest fade is unchanged.

**Image spec.** Two stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/assets/cutscenes/cs-09-01-row.png` | `public/assets/ui/cutscenes/iron/01-row.webp` |
| 2 | `public/assets/cutscenes/cs-09-02-dawn.png` | `public/assets/ui/cutscenes/iron/02-dawn.webp` |

**Motif.** Three machines in a pose, and the same three at dawn, rivets warm, as if they never left.

**Shot 1.** Day. A salvage yard, scrap timber, no signs. Three Rivet Gunners, violet armour, red optics, rivet guns with no markings, standing in identical posture, facing an empty lane.

**Shot 2.** The same yard at the next dawn, sun low `#fff4e0`. The same three postures. A faint shrine-crystal glow `#6fdcff` on the horizon, not a person. One rivet on the ground still dull-red with heat. No bodies of the fallen. No operator.

### Prompts

**CS-09 panel 1**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache grain, ACES daylight, sky #4f8fd6, grass #3d6b1c, dirt #614529. Wide 16:9, 1920×1080. Bottom 220 pixels are the empty lane.

Scene: a salvage yard of timber and scrap, no signs. Three mechanical soldiers in violet plate armour with red optic lenses, rivet-guns that have no markings, standing in the exact same posture in a row, facing an empty foreground. They are machines. They are not frog-folk and not the wizard. No person operates them. Motif: they do not get tired.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no maker, no author, no god, no face in the sky, no operator, no press, no factory worker. The Voice has no mouth and no mask. No writing on the armour or the guns. Red optics are lenses, not a magic eye.

**CS-09 panel 2**

Stylized 3D game still of Sproutvale, Sproto Open World. Hand-painted 3D, dawn, low sun #fff4e0, sky #8fbfe6 to #cfe3ef, grass #3d6b1c. Wide 16:9, 1920×1080. Bottom 220 pixels are dirt and one warm rivet.

Scene: the same salvage yard at dawn. The same three violet machines stand in yesterday’s postures, as if they never fell. A single iron rivet on the ground still glows a dull red. On the horizon a tiny pale crystal glow #6fdcff, a shrine far away, no person beside it. No corpses. No operator. Motif: rest, and they are back.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection. No creator, no operator, no press. No writing. The machines stay machines.

**Continuity.** Watch Captain says this out loud in CS-13. Do not draw him here.

---

## CS-10 — Not the Mill

**Act 2. Must. Extends EX-06.**

**Player in frame: no.**

**Lead: the Lens Warden.**

**Story beat.** The eye was not sweeping the mill for bandits. It was watching the north. Plan: quest 9. Inspect: “The glass is still warm. It was not watching the mill. It was watching the north.”

**Where it is implemented.** Once, on the first Study of object `mill_lens` (`src/content/packs/c4.ts`), which sets `mill.lens.studied` and toasts the inspect line. The Warden is the picture even if the toast is about the dropped lens: the still shows him in the loft, lens turned north, and the loose lens on a beam is the same glass. Model `robot_laser.glb`, blue and orange, one large lens, fit 2.1 m, scale 1.5. Before: the loft ladder. After: the toast, and the fight if he is still up. The glass of the lens reflects sky and the north cliff only. Not a person.

**Image spec.** One still. Master `public/assets/cutscenes/cs-10-01-lens.png`. Later `public/assets/ui/cutscenes/mill/02-lens.webp`.

**Motif.** A machine’s lens aimed at the unfinished north, not at the wheel below. Warm glass. No face in the reflection.

**Shot.** Mill loft, dust, the stopped wheel small below (CS-08’s outcome, wheel free or still, it does not matter). The Lens Warden stands in profile, lens pointed out a north window. Through the window: haze and a cliff. The lens reflects that cliff and the sky, nothing else. A loose round glass on the beam, still warm, blank.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache dust, ACES daylight, sky #4f8fd6, haze #cfe3ef. Wide 16:9, 1920×1080. Bottom 220 pixels are loft boards.

Scene: inside a mill loft. A mechanical warden, blue and orange plating, one large circular lens for a face, stands in profile and aims that lens out a north window, not down at the mill wheel. Through the window a hazy cliff, unfinished. The lens reflects only sky and cliff. A separate round glass lies on a beam, faintly warm, blank, no etching. He is a machine. No person in the loft. Motif: it was watching the north.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection of a person, and no over-the-shoulder view. No creator, no maker, no face in the sky or in the lens. No writing on the glass. The warden is a machine. The Voice has no mouth and no mask.

**Continuity.** The cliff he watches is CS-27.

---

## CS-11 — Do Not Leave the Row

**Act 2. Should. Extends EX-07.**

**Player in frame: no.**

**Lead: the Bramble Colossus.**

**Story beat.** A grown jailer of the fields. Bark: “GROW. HOLD. DO NOT LEAVE THE ROW.” Plan: quest 11, Pumpkin Strength.

**Where it is implemented.** Once, on aggro. Model is the brute mesh, briar on the shoulders, fight scale 1.5, authored already tall. Camps are the bramble camps in the Thornwood / field edge. No boss card. Before: the pumpkin rows. After: the fight.

**Image spec.** One still. Master `public/assets/cutscenes/cs-11-01-row.png`. Later `public/assets/ui/cutscenes/bramble/01-row.webp`.

**Motif.** A body of blue fur and briar, planted in a row like a crop that will not be harvested. Mouth closed. Pumpkins plain, no faces carved into letters.

**Shot.** A row of pumpkins, orange, uncarved. The Colossus stands in the row as if it grew there, blue fur, yellow and red marks, briar across the shoulders, several times a person. Thralls are smaller brutes half-hidden in the leaves, same colours, not a new species. Empty furrow in front.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache leaves, ACES daylight, sky #4f8fd6, grass #3d6b1c, dirt #614529. Wide 16:9, 1920×1080. Bottom 220 pixels are the empty furrow.

Scene: a field of plain uncarved pumpkins. A colossal blue-furred brute with yellow and red marks and living briar on its shoulders stands in the row as if planted there, mouth closed, several times a person’s height. Two smaller brutes of the same colours crouch in the leaves. No machines. No one in the near furrow. Motif: grow, hold, do not leave the row.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict these creatures as robots. No creator, no face in the sky. No carved letters on the pumpkins. The Voice has no mouth and no mask.

**Continuity.** Not the orchard grunts of CS-04, and not Farmer’s look-up in CS-21.

---

## CS-12 — Where Was I Going

**Act 2. Must. Extends EX-07.**

**Player in frame: no.**

**Lead: the Hollow Giant.**

**Story beat.** He walks west on a path with no destination. Bark: “…WHERE WAS I GOING?” Plan: quest 12. Sad, slow, almost awake, still looping.

**Where it is implemented.** Once, on aggro. Same mesh as the Gatekeeper, body about 7 m after scale (authored 4.8 m × 1.5). West Thornwood. Ranger Moss is the giver and leads CS-31, so he is not in this frame. No boss card. Before: the west path. After: the fight.

**Image spec.** Two stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/assets/cutscenes/cs-12-01-west.png` | `public/assets/ui/cutscenes/giant/01-west.webp` |
| 2 | `public/assets/cutscenes/cs-12-02-again.png` | `public/assets/ui/cutscenes/giant/02-again.webp` |

**Motif.** One walker, and the path in front of him is the path behind him.

**Shot 1.** A huge blue-and-gold figure, shoulders rounded, eyes on the ground, walking west. The path does not arrive at anything. Trees repeat.

**Shot 2.** The same pose further on, or the same bend twice in one frame: he has not gotten anywhere. Mouth closed. No ripple needed. The sadness is the walking.

### Prompts

**CS-12 panel 1**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, ACES daylight under trees, sky scraps #4f8fd6, dirt path #9e875e, rock #706e66. Wide 16:9, 1920×1080. Bottom 220 pixels are the path, empty in front of him.

Scene: a huge blue-and-gold furred giant, the gatekeeper’s body but slower, shoulders down, eyes on the ground, walking west on a path that fades into more path. Mouth closed. No key in his hands. No one else. Motif: he has forgotten where he was going, and the path has no end.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict him as a robot. No creator, no face in the sky. The Voice has no mouth and no mask. No writing.

**CS-12 panel 2**

Stylized 3D game still of Sproutvale, Sproto Open World. Hand-painted 3D, wood daylight, path #9e875e. Wide 16:9, 1920×1080. Bottom 220 pixels are path.

Scene: the same giant seen small, and the bend of the path repeats, the same tree twice, so he is walking a loop without a seam you could point at. Mouth closed. No other person. Motif: a loop big enough to feel like a journey.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection. No creator. No robots. No writing.

**Continuity.** CS-24 puts this silhouette in a vault and takes the sadness out of the eyes. CS-31 is the ranger looking at where the prints stop, without the giant.

---

## CS-13 — The Camps Are Full

**Act 2. Should. Extends EX-04.**

**Player in frame: no.**

**Lead: the Watch Captain.**

**Story beat.** “Iron folk, the old ones called them. They do not sleep. Rest at a shrine and they come back as if they never left.” He talks like a briefing. He does not name a press. Plan: quest 10, the Watch Captain’s wake, which is only a briefing.

**Where it is implemented.** Once, before node `a3_folk` in the Watch Captain’s graph (`src/content/packs/c4.ts`). The choice “What are they?” reaches it. He uses `agent.glb` with tint `#a8b8d8`, cooler than Captain Agent. Before: the iron-gallery talk. After: the line. The gunners are not in this frame (they led CS-09).

**Image spec.** One still. Master `public/assets/cutscenes/cs-13-01-brief.png`. Later `public/assets/ui/cutscenes/watch/01-brief.webp`.

**Motif.** A man briefing an empty road. Far behind him, three tiny violet shapes stand up in a row. He does not point at a map.

**Shot.** Watch Captain, black suit cooled to grey-blue, sunglasses, no badge, no earpiece, no gun, mouth closed, looking down an empty road toward a far salvage yard. The yard is a smudge of three violet figures. A shrine glint on the roadside, no one resting at it.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, ACES daylight, sky #4f8fd6, haze #cfe3ef, grass #3d6b1c, path #9e875e. Wide 16:9, 1920×1080. Bottom 220 pixels are the empty road.

Scene: a man in a cool grey-blue suit #a8b8d8, white shirt, dark sunglasses, short brown hair, no badge, no earpiece, no gun, stands at the edge of a road and looks toward a far yard. His mouth is closed. The near road is empty. Far off, three tiny violet machines stand in a row. A shrine’s pale glint is beside the road with nobody at it. Motif: he is about to say they come back, and he will say it like a briefing.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no maker, no spy gadget, no clipboard with writing. The Voice has no mouth and no mask. No writing.

**Continuity.** Captain Agent, warmer black suit, is a different man and leads only CS-19.

---

## CS-14 — The Briar

**Act 2. Should. New.**

**Player in frame: no.**

**Lead: Hex Wisps.**

**Story beat.** They swallow the seeds that would let the valley weave its own walls. Plan: quest 13, The Weaver’s Thorns. Tansy may be at the edge. The wisps lead.

**Where it is implemented.** Once, when `q_weavers_thorns` is offered (Tansy’s graph in `c4.ts`). Wisps are `wisp.glb`, 1.9 m, maroon and gold robes, a small flame. Before: her porch. After: the wood. Surgebriar, if it is picked up later, is a sprig with no label, and it belongs on the shelf in CS-22, not as a second still.

**Image spec.** One still. Master `public/assets/cutscenes/cs-14-01-briar.png`. Later `public/assets/ui/cutscenes/briar/01-briar.webp`.

**Motif.** Robed figures in the thorns, a small honest flame, a hedge that is only a hedge. Seeds on the ground, plain.

**Shot.** Thornwood edge. Two Hex Wisps, maroon and gold robes, white cloth, brown hair, each with a small flame, standing in briar that has swallowed a scatter of plain seeds. At the far left, Tansy, a frog in a dusty-rose tint `#d8a8c8`, a hank of thread with no pattern, watching. Empty foreground.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, gouache thorns, ACES daylight, sky #4f8fd6, dirt #614529. Wide 16:9, 1920×1080. Bottom 220 pixels are briar and soil.

Scene: the edge of a dark wood. Two robed figures, maroon and gold cloth, white sleeves, brown hair, each holding a small real flame, stand in a briar patch. Plain seeds are caught in the thorns. A green frog in dusty-rose cloth #d8a8c8 stands far left with a hank of undyed thread, watching, not the subject. No one in the near foreground. Motif: the seeds that would weave a wall are being swallowed by the hedge.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict the wisps or the frog as robots. They are not ghosts made of UI. No creator, no face in the sky. No writing on the thread or the robes. The Voice has no mouth and no mask.

**Continuity.** A hedge that is a door is CS-23, Collector’s, not this briar.

---

## CS-30 — Too Still

**Act 2. Nice. Extends EX-06.**

**Player in frame: no.**

**Lead: the Still Cone.**

**Story beat.** A cone standing too still in the rows. Nobu would bite it. He is not in this frame, so he is not leading a third still. Plan: the cone, and Nobu’s `cone` line, which plays only if the cone was used. The picture is the cone.

**Where it is implemented.** Once, with the inspect toast `still_cone` at `[158, _, 206]` (`sproutvaleContent.ts`, `story.ts`). The object’s model is a lever stand-in (`objects.ts`). Draw a field cone, not a UI lever: a plain tapered marker, no letters, standing in a row that is otherwise moving in the wind. Before: the orchard. After: the toast. Nobu’s line is a separate talk if `used:still_cone` and not `nobu.cone`.

**Image spec.** One still. Master `public/assets/cutscenes/cs-30-01-cone.png`. Later `public/assets/ui/cutscenes/orchard/02-cone.webp`.

**Motif.** Everything in the row leans with the wind except one cone.

**Shot.** Orchard rows, grass bent, leaves blurred a little. One matte cone, pale, unmarked, perfectly upright, no shadow that is a person. No hound. No farmer.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, ACES daylight, sky #4f8fd6, grass #3d6b1c bent as if in a wind. Wide 16:9, 1920×1080. Bottom 220 pixels are the row.

Scene: an orchard row in a breeze, leaves and grass leaning. One plain field cone stands perfectly upright and unmarked, matte and pale, too still. No letters, no stripes that form a character. No person, no animal. Motif: something in the rows is not part of the weather.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no face in the sky. No writing on the cone. No robots.

**Continuity.** Nobu’s dislike is in his lines, not in this picture.

---

## CS-31 — The Footsteps Stop

**Act 2. Nice. Extends EX-04.**

**Player in frame: no.**

**Lead: Ranger Moss.**

**Story beat.** After the giant, the path is quiet and the ranger almost misses the footsteps. Plan: quest 12’s after, the missing journey. The giant is not in frame.

**Where it is implemented.** Once, on Ranger Moss’s turn-in after `q_hollow_giant` (his graph in `c4.ts`). He is the trader’s Pepe with tint `#9fc27a`. Before: the west path. After: his line. Prints in the dirt are the giant’s, huge, and they simply stop. Not a hero’s boots.

**Image spec.** One still. Master `public/assets/cutscenes/cs-31-01-prints.png`. Later `public/assets/ui/cutscenes/giant/03-prints.webp`.

**Motif.** Huge prints that end in the middle of a path. A ranger looking at the end of them.

**Shot.** Ranger Moss, green-tinted frog, plain cloak, at the side of a west path. A line of enormous prints stops in the middle of the dirt. Beyond the last print, unmarked path. His mouth is closed. Empty foreground.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, ACES daylight under trees, path #9e875e, grass #3d6b1c. Wide 16:9, 1920×1080. Bottom 220 pixels are the path.

Scene: a green-tinted frog in a plain cloak #9fc27a stands at the side of a forest path and looks at a line of enormous footprints that stop in the middle of the dirt. Past the last print the path is blank. His mouth is closed. No giant in frame. No person-sized prints. No one in the foreground. Motif: the footsteps ended, and he almost misses them.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict the frog as a robot. No creator, no face in the sky. No writing. The Voice has no mouth and no mask.

**Continuity.** The giant’s own walk is CS-12. Do not redraw him here.
