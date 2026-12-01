# Act 4 — Breakthrough

A local one. The sky’s lid comes off the orchard, and the cliff turns out to be a wall. Nobody steps into a white void. Nobody meets a maker. The light past the wall has no one in it.

Prompts are self-contained. Paste one, get one 1920×1080 picture. No still in this file shows the player. Elder looks at an empty path. Nobu looks at salt light. The road is empty.

Shared presentation: a later change shows the still once, Next and Skip, then the intro card or the dialogue. Bottom 220 pixels are ground.

---

## CS-25 — The Sky Is a Lid

**Act 4. Must. Extends EX-08.**

**Player in frame: no.**

**Lead: the Skyfire Drake.**

**Story beat.** Jailer of the sky. Bark: “THE SKY IS A LID. I KEEP IT.” Plan: quest 20. When it falls, the next quiet thing is the wall, not a closed book. The end card (EX-11) stays, and its text already says the north is quieter.

**Where it is implemented.** Once, before `BossHud.intro`, after `drake.baited` (`src/content/packs/c6.ts`). Title “Terror of the Orchard”, `introTicks` 200. Model `drake.glb`, olive and gold, metal on the jaw, fit 5 m, scale 1.8. The arena is the orchard field. Before: the bait post. After: the name card and the fight. `boss.drake.dead` comes later. The far flyover (EX-14) is a different, smaller pass and keeps happening on its own until the bait.

**Image spec.** Two stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/assets/cutscenes/cs-25-01-lid.png` | `public/assets/ui/cutscenes/sky/01-lid.webp` |
| 2 | `public/assets/cutscenes/cs-25-02-open.png` | `public/assets/ui/cutscenes/sky/02-open.webp` |

**Motif.** A dragon between the orchard and the sky, mouth closed, a pale ripple under the belly. Then the same field with the sky simply open, and one green-gold feather on the grass, no body, no person.

**Shot 1.** Low, from the grass. The drake fills the upper half, olive scales, gold, metal plates along the jaw, red eyes, wings holding the haze down like a lid. Mouth shut. Ripple `#fdf8ec` in the air under him, no source. Empty grass below.

**Shot 2.** The same field, no drake. Sky `#4f8fd6` clear. One feather on the grass, green and gold, no quill-mark. The north cliffs are visible and ordinary, not yet revealed as a wall. That reveal is Nobu’s, in CS-27.

### Prompts

**CS-25 panel 1**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live orchard: hand-painted albedo, ACES daylight pressed under haze #cfe3ef, grass #3d6b1c. Wide 16:9, 1920×1080. Bottom 220 pixels are empty grass.

Scene: seen from the grass, a huge olive-and-gold dragon with metal plates along the jaw and red eyes holds its wings across the sky like a lid. Mouth closed. A thin pale ripple #fdf8ec hangs under the belly and comes from nowhere. No person, no sheep, no farmer. The dragon is a beast with metal, not a robot pilot and not a sproto. Motif: the sky is a lid, and he keeps it.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no face in the sky besides the dragon’s own closed mouth. No rider. No writing on the plates. The Voice has no mouth and no mask.

**CS-25 panel 2**

Stylized 3D game still of Sproutvale, Sproto Open World. Hand-painted 3D, open daylight, sky #4f8fd6, mid #8fbfe6, haze #cfe3ef, grass #3d6b1c to #5c8026. Wide 16:9, 1920×1080. Bottom 220 pixels are grass and one feather.

Scene: the same orchard, empty, the sky simply open and blue. One green-and-gold feather lies on the grass, no mark on the quill. Far north, ordinary cliffs in the haze. No dragon, no person, no smoke. Motif: the lid is gone, and the cliffs are the next quiet thing.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection. No creator, no face in the sky. No writing on the feather.

**Continuity.** Elder’s blessing is CS-26. The cliffs become a wall only when Nobu says so, in CS-27.

---

## CS-26 — Best Harvest

**Act 4. Must. Extends EX-04.**

**Player in frame: no.**

**Lead: Elder Pepe.** Plan-tied with CS-06. He is allowed a second still because the harvest is his.

**Story beat.** “Blue sky, full barns and no smoke. Best harvest I can remember.” He means a blessing. It is also the warning: he cannot remember another because they were the same. Plan: the fork, shipped as `a12_fork`. The choices stay in the panel. The picture is him, the cup, the empty chair, the empty path.

**Where it is implemented.** Once, before node `a12_fork` in `src/content/story.ts`. It is spliced into Elder’s entry when `q_skyfire` is complete and neither `wall.stay` nor `wall.go` is set. Sets `wall.offered`. Choices set `wall.stay` or `wall.go`. Before: the Skyfire end card has already been dismissed, or is waiting until this menu closes (the card and the talk can stack; the still belongs to the talk). After: the three choices. Do not draw the button “Keep exploring.”

**Image spec.** Two stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/assets/cutscenes/cs-26-01-blessing.png` | `public/assets/ui/cutscenes/elder/03-blessing.webp` |
| 2 | `public/assets/cutscenes/cs-26-02-chair.png` | `public/assets/ui/cutscenes/elder/04-chair.webp` |

**Motif.** Blue sky, full barns, no smoke, and a chair with a cup and no one in it. He looks at the path as if someone were on it.

**Shot 1.** Elder on the porch, olive coat, cap on, looking out, mouth closed, pleased. Behind him: blue sky, barns, no smoke. The repeated-houses tell from CS-06 is faint, easy to miss.

**Shot 2.** The empty chair and the cup, his hand not on it. He stands at the rail looking at an empty path toward the north. The path has no walker.

### Prompts

**CS-26 panel 1**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live village: hand-painted albedo, ACES daylight, sky a clear #4f8fd6, grass #5c8026, sun #fff4e0. Wide 16:9, 1920×1080. Bottom 220 pixels are the porch and the grass.

Scene: Elder Pepe, a green frog in an olive military coat and peaked cap, stands on a timber porch and looks out, mouth closed, pleased and tired. Behind him a blue sky, full barns, no smoke. Very faintly the cottages down the hill repeat, the same roofs twice, easy to miss. No one else on the porch. Motif: the best harvest he can remember.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand of a second person, no shadow of a hero, no silhouette, no reflection, and no over-the-shoulder view. Do not depict him as a robot. No creator, no face in the sky. No writing on the barns. The Voice has no mouth and no mask.

**CS-26 panel 2**

Stylized 3D game still of Sproutvale, Sproto Open World. Hand-painted 3D, clear daylight, sky #4f8fd6, path #9e875e. Wide 16:9, 1920×1080. Bottom 220 pixels are the empty path.

Scene: the same elder stands at the porch rail and looks down an empty north path. A wooden chair holds a clay cup and no one. His mouth is closed. The path has no walker, no footprints that form a person. Motif: he is offering a choice to someone who is not in the picture.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection. No creator. No writing. No robots.

**Continuity.** If the path is taken, CS-27 is the hound at the cliff. If the chair is kept, CS-29 is the bull and another morning. Do not show both outcomes in this still.

---

## CS-27 — It Is a Wall

**Act 4. Must. Extends EX-04.**

**Player in frame: no.**

**Lead: Nobu.** Plan-tied with CS-16. Same hound, the cliff this time.

**Story beat.** “They told the valley this was a mountain. It is a wall.” After Skyfire he can smell salt. The way stays shut without a light that shows what you walked past. Rim-Moss greens only when the valley is behind you. Plan: the pass. The push and the moss are his lines. The picture is the cliff and the hound.

**Where it is implemented.** Once, the first time `nobu_pass` is talked to after `q_skyfire` is complete. He stands at `[256, _, 488]`. Nodes `early` (before the drake: “The sky is not quiet yet”), `shut`, `push` (needs `totem_seekers_lantern` or already `rim_moss`), `beyond`. The still that matters is after the drake: the cliff, the hound, salt light. If the lantern is in frame it is dark glass, no writing, and it can sit on the ground. It is not held by a person. Giving `rim_moss` happens on the choice “Push.” The moss can be a green film on the stone at his feet, unlabeled.

**Image spec.** Two stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/assets/cutscenes/cs-27-01-cliff.png` | `public/assets/ui/cutscenes/wall/01-cliff.webp` |
| 2 | `public/assets/cutscenes/cs-27-02-salt.png` | `public/assets/ui/cutscenes/wall/02-salt.webp` |

**Motif.** A cliff that is too straight to be a mountain. A mechanical hound. A thin salt brightness in a crack. A dark lantern on the ground. Moss just starting, with no letters.

**Shot 1.** Nobu, pale wood and iron, at the foot of a cliff that has courses too even, like a wall someone called a mountain. He looks at the stone. Empty grass where a person would stand. A dark lantern lies on its side, blank glass.

**Shot 2.** The same cliff, a vertical crack. Through it, not a field: a pale salt brightness and two or three warm lamps that do not belong to a barn. Nobu’s head is in the near corner, looking through. No one in the brightness. No street, no sign, no bar.

### Prompts

**CS-27 panel 1**

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live north rim: hand-painted albedo, ACES daylight, sky #4f8fd6, haze #cfe3ef, rock #706e66, grass #3d6b1c. Wide 16:9, 1920×1080. Bottom 220 pixels are grass, a lantern, and the hound’s paws.

Scene: a small mechanical hound of pale wood and quiet iron #d5dde6, soft ears, wooden joints, no screen, sits at the foot of a cliff. The cliff’s courses are too even, a wall that has been called a mountain. A dark lantern with blank glass lies on its side in the grass. The grass beside the hound is empty. He looks at the stone, mouth closed. He is a machine. He is not a frog. Motif: they said this was a mountain.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no maker, no face in the sky. No writing on the lantern or the stone. The Voice has no mouth and no mask. Do not draw the hound as a Pepe.

**CS-27 panel 2**

Stylized 3D game still of Sproutvale, Sproto Open World. Hand-painted 3D, the cliff in daylight #4f8fd6, and through a crack a different light: salt-pale, with warm lamps that are not the valley’s sun. Wide 16:9, 1920×1080. Bottom 220 pixels are stone and a little green moss with no pattern.

Scene: a vertical crack in a too-even cliff. Through it, brightness like salt air and two or three warm lamps that do not belong to any barn. No street, no sign, no person in that brightness. In the near corner the head of a small pale wood-and-iron hound, looking through. A film of green moss on the stone by the crack, no letters in it. Motif: it is a wall, and past it is not a field.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection of a person. No creator, no face in the bright, no one standing in the lamps. No bar sign, no street name, no map. The hound is a machine, not a frog.

**Continuity.** Walking through is CS-28, and the hound does not have to be the subject there. Rim-Moss is this green film, not a labeled sprig.

---

## CS-28 — Not a Field

**Act 4. Must. New.**

**Player in frame: no.**

**Lead: the salt road.** Nobu may be a small shape stopped at the near end. He does not lead this one. No one is in the light.

**Story beat.** “Not a field. Salt. Lamps. A friend of yours pours there, I think.” The friend is not drawn and not named in the picture. Plan: the handoff toward a bar between worlds. This game stops at the road. No Sprotel, no door of a club, no Nassau, no creator.

**Where it is implemented.** Once, after the choice “Walk on.” on node `beyond`, which sets `hub.road.taken` (`story.ts`). Before: the crack in CS-27. After: node `taken`, and the valley is still playable. There is no new zone past the cliff in the repo. The still is the promise, not a level.

**Image spec.** One still. Master `public/assets/cutscenes/cs-28-01-salt.png`. Later `public/assets/ui/cutscenes/wall/03-salt.webp`.

**Motif.** A road that is not a field. Salt in the air, a pale brightness, lamps of a kind the barns do not use. The near end is the valley’s grass, stopping clean. Empty road. If the hound is there he is small, stopped, not crossing in this frame, so the road itself leads.

**Shot.** From the crack, looking out. Grass ends. A pale road, wind, a smell you cannot paint except as salt haze. Three lamps, warm, no signs under them. No building that is a bar. No figure in the light. A tiny hound-shape at the near lip, optional and small.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World, at the moment the valley ends. Hand-painted 3D, ACES. The near ground is still grass #3d6b1c. Beyond it the light goes salt-pale, not the valley sky, with warm lamps that are not #fff4e0 sun. Wide 16:9, 1920×1080. Bottom 220 pixels are the lip of grass, empty.

Scene: looking out from a crack in a cliff. Valley grass stops clean. A pale road runs into salt haze. Three warm lamps stand along it with no signs, no buildings, no bar, no street. No person anywhere in the light. At the near lip, very small, a pale wood-and-iron hound has stopped and is not the subject. Motif: not a field. Salt. Lamps. No one waiting in them.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no maker, no author, no god, no face in the bright, no one standing under the lamps. No bar sign, no door with a name, no city skyline. The Voice has no mouth and no mask. The hound, if visible, is a tiny machine at the lip, not a frog, and not a guide walking ahead.

**Continuity.** This is as far as Sproutvale’s pictures go. The next games own the room, the car, and the portal.

---

## CS-29 — Another Morning

**Act 4. Should. New.**

**Player in frame: no.**

**Lead: the Pepe Bull.**

**Story beat.** Stay, and the valley takes you back kindly. Pie, another morning, the hearth. The bull does not find doors. Plan: the stay branch, `wall_stay`. A living loop, not a punishment.

**Where it is implemented.** Once, after the choice that sets `wall.stay` and plays `wall_stay` (`story.ts`). The bull is at `[272, _, 58]`, `pepe_bull.glb`, 3.4 m, green, red nose, saddle. Elder already led CS-26, so the porch is only background. The picture is the bull at the gate on a morning that matches CS-06’s morning a little too well.

**Image spec.** One still. Master `public/assets/cutscenes/cs-29-01-morning.png`. Later `public/assets/ui/cutscenes/stay/01-morning.webp`.

**Motif.** A green bull at a gate, saddled, not crossing. The same laundry line as the rhyming morning. A pie cooling on a sill, no one fetching it. Smoke nowhere. Full barns.

**Shot.** The village gate at dawn. The Pepe Bull, bright green, red nose and eyes, dark hooves, blanket with no brand, stands side-on, facing the village, not the north. A pie on a windowsill. Laundry. Empty road north, out of focus. No rider.

### Prompt

Stylized 3D game still of Sproutvale, Sproto Open World. Match the live village at dawn: hand-painted albedo, ACES, low sun #fff4e0, sky #8fbfe6 to #4f8fd6, grass #3d6b1c. Wide 16:9, 1920×1080. Bottom 220 pixels are the road, empty.

Scene: a bright green cartoon bull, red nose and eyes, dark hooves, a saddle and a plain blanket with no brand, about 3.4 m, stands at a village gate facing the cottages, not the north road. A pie cools on a sill. A line of laundry. Barns full, no smoke. The north road is empty and soft. No rider, no person. Motif: another morning, and the bull will not cross.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. No creator, no rider, no face in the sky. No writing on the blanket or the pie. The Voice has no mouth and no mask.

**Continuity.** The other choice is CS-27 and CS-28. This still is only the stay.
