# Sproutvale style guide

Measured from the repo on 1 Dec 2026, `main` at `a198be6`. Every ChatGPT prompt in `cutscenes/` pastes the style anchor from the bottom of this file, unchanged, so a new chat still matches the game.

The look to match is the **live valley**, not Arena’s pixel stills and not Duel’s night courts. Sproutvale is a stylized real-time 3D pastoral: hand-painted characters, gouache grain on props, ACES filmic daylight, a wide third-person camera. There are no shipped story stills to copy. The models, the terrain shader, and the UI tokens are the reference.

## Frame

| Fact | Value | Source |
| --- | --- | --- |
| View | The window. Canvas is `position: absolute; inset: 0` | `src/styles.css` `.game-canvas`; created in `src/app/App.ts` |
| Page behind the canvas | `#0f140c` | `src/styles.css` `html, body` |
| Camera | Perspective, 62° FOV, near 0.1, far up to 2200 in the valley | `src/render/Renderer.ts`; `public/world/sproutvale/region.json` fog far 820, far plane 2200 |
| Pixel ratio | `min(devicePixelRatio, cap)`, cap 1 / 1.5 / 2 by quality | `src/render/Renderer.ts`, `src/render/quality.ts` |
| Tone | ACES Filmic, exposure 1.05, output sRGB | `src/render/Renderer.ts` |
| World | 512 × 512 m, 64 m cells, one daylight | `public/world/sproutvale/region.json` |
| Cutscene master | 16:9, 1920×1080 | No fixed game buffer. This is the size to ask ChatGPT for |
| Type in the UI (never inside the picture) | `ui-rounded, 'SF Pro Rounded', 'Segoe UI', system-ui` | `src/styles.css` `:root` |
| Dialogue sits **over** the bottom of the view | Panel `min(760px, 94vw)`, `padding-bottom: 84px`, portrait 128×128 at the left | `src/styles.css` `.screen.dialogue`; `src/ui/portrait.css` |
| Boss name sits **over** the upper middle | Card at `top: 30%`, name up to 88px, 3.2s | `src/styles.css` `.boss-intro` |
| Boss bar | `bottom: 168px`, width `min(760px, 72vw)` | `.boss-bar` |

**Safe area.** The line is not painted on the picture. Keep faces, hands, and the one important prop out of the bottom 220 pixels, and out of a 160×160 block in the lower left. The top 120 pixels can be sky. Do not put a title, a name, or a letter anywhere in the picture.

## Palette pulled from code

UI, for the safe area and the mood of metal and gold. Do not draw the panel chrome inside the still.

| Hex | Role | Where |
| --- | --- | --- |
| `#fdf8ec` | Ink, and the Voice ripple | `--ink` |
| `#d8d0bc` | Dim ink | `--ink-dim` |
| `#161e12` | Panel fill, at 82% | `--panel` is `rgba(22, 30, 18, 0.82)` |
| `#f0c548` | Accent gold | `--accent`; favicon in `index.html` |
| `#2a2008` | Gold ink | `--accent-ink` |
| `#e2685a` | Danger | `--danger` |
| `#0f140c` | Page | `html, body` |
| `#2b3a1f` | Splash inner | `#splash` radial |
| `#e0472f` → `#8f1f14` | Boss bar | `.boss-bar .fill` |
| `#3a1208` | Boss-name shadow | `.boss-intro .name` |

Daylight (`src/render/Renderer.ts`, `src/render/caveLook.ts`):

| Hex | Role | Where |
| --- | --- | --- |
| `#4f8fd6` | Sky overhead | `SKY_TOP` |
| `#8fbfe6` | Sky mid | `daySkyTexture` stop 0.42 |
| `#cfe3ef` | Horizon haze, daylight fog | `DAY_HAZE` |
| `#b9cdb0` | Sky bottom, toward the hills | `daySkyTexture` stop 1 |
| `#fff4e0` | Sun | `DAY_SUN` |
| `#e8f4ff` | Hemisphere sky | `DAY_HEMI` |
| `#5a6a3a` | Hemisphere ground | `DAY_GROUND` |
| `#c4b39a` | Storm sun | `STORM_SUN` |
| `#6a6258` | Storm fog | `STORM_FOG` |
| `#050608` | Cave fog | `CAVE_FOG` |
| `#6a7a8a` | Cave hemisphere | `CAVE_HEMI` |

Sun intensity 2.8, hemisphere 1.3, on the surface. Storm drops the sun to 1.15 and the hemisphere to 0.55. The cave kills the sun and lights a torch `#ffc98a` (`Renderer.ts`).

Ground (`src/world/TerrainChunk.ts` shader, linear RGB converted to hex):

| Hex | Role | Shader |
| --- | --- | --- |
| `#3d6b1c` | Grass low | `(0.24, 0.42, 0.11)` |
| `#5c8026` | Grass high | `(0.36, 0.50, 0.15)` |
| `#614529` | Dirt | `(0.38, 0.27, 0.16)` |
| `#706e66` | Rock tint | `(0.44, 0.43, 0.40)` |
| `#9e875e` | Path | `(0.62, 0.53, 0.37)` |

Water (`src/world/Water.ts`): deep `#1f9ea8`, shallow `#58d3c4`, foam `#f2fbfb`. Flat shaded.

Shrine stand-in materials (`src/render/views/RpgViews.ts`, `ShrineView`): stone `#8c8a80`, crystal `#bff4ff` with emissive `#6fdcff`, ring `#8fe8ff`. The GLB is `models/interactables/shrine.glb`, 2.46 m (`src/assets/manifest.ts`).

Props share a 192×192 gouache grain, `public/assets/textures/environment/brush-grain.jpg` (`art/README.md`). Terrain albedo photos are `textures/grove/floor.jpg` and `stone.jpg`, 1024×1024. They tint the shader colours. They do not replace them.

Big Coin’s coin in code: `#f2c230`, emissive `#3a2a00` (`src/render/views/EnemyViews.ts`). Use that gold for every blank coin. No stamp.

## Line, light, mood

- Characters read as chunky 3D with a painted albedo. Edges are the form’s silhouette, not a black pixel outline. This is not Arena.
- Shading is the game’s: soft daylight, a contact dark under eaves and jaws, a little emissive only on shrine crystals, coins, furnace glass, and a robot’s optic.
- Light is the valley’s sun `#fff4e0`, high and slightly warm. Lamps are practical: the beacon, a mill lantern, the cave torch, the foreign lamps past the wall. No studio key, no neon.
- The loop, when a prompt asks for it, is a repeated thing in the world: three fence posts, the same pose of three gunners, a wheel that has not turned, a path that does not arrive. It is not a HUD, not scanlines, and it contains no glyphs.
- The world is a valley that is also a digital place. It should look like grass, timber, rock, and water. It should not look like a circuit board, a desktop, or a nightclub.

## What a sproto is, in the picture

Sprotos are minds in a digital world. In this valley they look like the models that are not machines:

- **Frog-folk (Pepe).** Green skin, wide mouth, red lips, white eyes. Clothes tell them apart. About 1.8 m.
- **Wizard Sproto.** Only in CS-01. Split blue and yellow head, black robe, staff. He is a consciousness in a costume, not a robot and not a human mage in a pointed hat.
- **Orchard and wood creatures.** The grunt, the slinger, the wisp, the brute, the gatekeeper, the giant. Painted bodies, cloth, fur, coins. Not metal joints.
- **Farmer Broccoli.** A person whose head is a floret. A mind, not a machine, and not Duel’s Broccoli Head.

These are machines, and they look mechanical when a prompt names them:

- **Nobu.** A small hound, shoulder about 1.15 m, pale wood and quiet iron `#d5dde6`, wooden joints, soft ears, no screen, no letters. The live mesh is a short pale Pepe (`npc_nobu` → `pepe.glb`, tint `#d5dde6` in `NPC_TINTS`). That is a stand-in. Draw the hound.
- **Rivet Gunner.** `robot_shooter.glb`. Violet armour plates, red optics. Fit 2.0 m, fight scale 1.5 (`ENEMY_SIZES`). A machine. The red is a lens, not the Voice.
- **Lens Warden.** `robot_laser.glb`. Blue and orange plating, one large lens. Fit 2.1 m, fight scale 1.5. The lens points north when the prompt says so.
- **Scrapjaw.** `scrapjaw.glb`, a car-beast of rust, dark metal, red lamps, teal scraps, orange embers in the belly. Fit 5.4 m, fight scale 1.6. Not a mind.
- **Skyfire Drake.** `drake.glb`, a dragon with olive scales, gold, and metal plates. Fit 5.0 m, fight scale 1.8. A jailer of the sky, not a sproto.
- **Burrowmother.** `burrowmother.glb`, a huge mole, dark brown fur, yellow claws. Fit 5.0 m, fight scale 1.6. A beast. Not a robot and not a villager.

The Voice is an alarm. If it is in frame at all, it is a pale ripple in empty air. No mouth, no mask, no silhouette of a speaker, no figure outside the world.

No creator, no Egregore, no person who wrote the valley, no face in the white past the wall. The light beyond the cliff is salt and lamps. Nobody stands in it.

## Who may be in the picture

**CS-01 only.** It plays before the first fight, the three straw dummies in Wake Up, Sproto. Wizard Sproto may be drawn. Use his sheet for that chat only. Do not attach it later.

**Every other still.** Enemies, non-player NPCs, animals, and objects. The foreground where a hero would stand is empty ground, or it is the prop. No hero, no hand, no shadow of a person, no silhouette, no reflection, no over-the-shoulder.

Elder Pepe leads two stills because the plan ties him to the harvest: the first crack (CS-06) and the blessing that is a warning (CS-26). Nobu leads two because the plan ties him to the thin place (CS-16) and the wall (CS-27). No other character leads more than one. The Deep Warden uses the Hollow Giant’s mesh on purpose: a hollow echo, a different lead, a different room.

## Characters

Heights are `fitHeight` in `src/assets/manifest.ts` unless a fight scale is named. Tints are `NPC_TINTS` in `src/render/views/RpgViews.ts`. Albedo notes are from the GLB base-colour images.

**Wizard Sproto** (`models/characters/player.glb`, 1.818 m, `art/README.md`). CS-01 only. Head split down the middle: viewer’s left blue, viewer’s right yellow, hair split the same way. Heavy-lidded eyes, round red nose, wide red lips. Black academic robe, white collar, red tie with two gold diagonal stripes, blue hands. Gnarled brown staff, a small grin carved in the wood, a cyan orb in a wooden claw. The grin is wood, not a second person. Mouth closed. No hat. No gun.

**Elder Pepe** (`pepe_general.glb`, 1.8 m). Green frog, olive military coat around `#3f4419`, peaked cap, a few dull medals that are shapes, not writing. Kind, tired, practical.

**Trader Pepe** (`pepe.glb`, 1.8 m). Green frog, blue clothes, red mouth. The stall is wood. He does not understand the shelf.

**Miller Pepe.** The same Pepe, tint `#e0b070` (flour). Only if a mill shot needs him in the loft. Big Coin leads that fight.

**Collector Pepe** (`pepe_tux.glb`, 1.8 m). Green frog, black jacket, white shirt, plain buttons. Fussy, not sinister.

**Ranger Moss.** Trader’s Pepe, tint `#9fc27a`. A wood colour, not a new species.

**Tansy the Weaver.** Collector’s tuxedo mesh, tint `#d8a8c8`. If she is in the briar shot she is at the edge, and the wisps lead.

**Foreman Bram, Ketta, Old Odo.** Trader’s Pepe, tint `#b8a48c` (quarry dust). Ketta leads the tremor still. Odo leads the “never a story” still. Bram does not lead one. Tell them apart by tools: Ketta a drill, Odo empty hands and a long look, flour-free dust on all three.

**Captain Agent** (`agent.glb`, 1.8 m). A man, short brown hair, black suit, white shirt, dark sunglasses, no tie pin, no badge, no earpiece, no gun. Watch trainer. He is not a spy.

**Watch Captain.** The same suited man, tint `#a8b8d8`, so the cloth reads cooler and greyer. He leads the camp-refill briefing. Do not give him Captain Agent’s warmer black.

**Farmer Broccoli** (`broccoli.glb`, 1.8 m). Floret head, leaf body, small purple eyes. Orchard, not a rug, not a vape.

**Sprout Grunt** (`grunt.glb`, 1.3 m). Brown body, blue cloth, gold bands, large eyes. A mind in a small fierce shape. Not a robot.

**Coin Slinger** (`slinger.glb`, 1.85 m). Dark coat, yellow hood, a blank gold coin. Brown face, not a helmet. **Big Coin** is `slinger_vet.glb` at 2.3 m with a larger blank coin `#f2c230`.

**Hex Wisp** (`wisp.glb`, 1.9 m). Maroon and gold robe, white cloth, a small practical flame. A robed figure, not a ghost blob and not a robot.

**Thornwood Brute** (`brute.glb`, fit 2.4 m, fight scale 1.5). Blue fur, yellow and red, the shooter’s monster body. **Bramble Colossus** is that body grown again (authored taller, then ×1.5). Briar on the shoulders. Not a machine.

**The Gatekeeper** (`gatekeeper.glb`, fit 3.2 m, fight scale 1.5). Huge blue-and-gold furred sproto, red mouth, a key that is also a bar across the wood. **Hollow Giant** is the same mesh with a slower, sadder stance, fight height about 7 m (body 4.8 m × 1.5). **Deep Warden** is that giant’s body in the vault, colder, no destination even of a path.

**Pepe Bull** (`pepe_bull.glb`, 3.4 m at the game’s scale of 2). Bright green, red nose and eyes, dark hooves, a saddle and a blanket. Wordless. It does not cross the cliff.

**Straw dummies.** Training props at the yard (`dummy_straw`). Straw, sticks, a painted blank face with no letters. Not people.

## Motifs, in this valley’s pictures

- **Waking.** A task stopped halfway. Dust still in the air. A stone warm where a hand is not.
- **Loop.** The same three posts, the same row, the same morning. Show the repetition. Do not label it.
- **Voice.** A thin ripple, `#fdf8ec`, with no body and no source. The speaker’s mouth is closed. The bark will be typed later, in the UI.
- **Knowledge.** A prop with no label: a blank coin, a shut chest, a lens, a green glass, a rivet, a feather, a seed, eighteen small things on a shelf.
- **Wall.** A cliff everyone calls a mountain. Past it, salt light and lamps that do not belong to a barn. Nobody stands in that light. No street, no bar sign, no Nassau.
- **Printer.** Only as the iron folk standing up in yesterday’s poses, rivets still warm. No press, no operator, no ink, no letters.
- **Hatchery.** Not a room here. Do not draw eggs. Hopeglass is a lump of green glass in a furnace, not a shell.
- **Hollow echo.** The Deep Warden. The giant’s silhouette, underground, with nothing behind the eyes that could wake. Not a crowd of shadows.

## Character sheets

Generate these before any scene. One chat each. Square, 1024×1024, plain background `#0f140c`, full body, neutral stance, the style anchor’s materials. Save under `public/assets/cutscenes/sheets/`. The game does not load them.

End every sheet prompt with: “reference sheet, one character, square 1024, plain background #0f140c, no scenery, no text.”

**Sheet — Wizard Sproto.** Only for the CS-01 chat. Do not attach this picture to any later batch. Full body, staff in the right hand, cyan orb lit, the split head and the black robe as above. Prompt ends with the sheet line, and with: “no soldier, no gun, no second face except the small wooden grin on the staff.”

**Sheet — Elder Pepe.** Olive coat, peaked cap, medals as plain shapes.

**Sheet — Trader Pepe.** Blue clothes, stall-keeper’s apron with no writing.

**Sheet — Collector Pepe.** Black jacket, white shirt, plain buttons.

**Sheet — Farmer Broccoli.** Floret and leaves, no vape.

**Sheet — Captain Agent.** Black suit, sunglasses, empty hands.

**Sheet — Watch Captain.** Same man, cooler grey-blue cloth `#a8b8d8`.

**Sheet — Ranger Moss.** Green-tinted Pepe `#9fc27a`, a plain cloak.

**Sheet — Tansy.** Dusty-rose tint `#d8a8c8` on the tuxedo mesh, a shuttle or a hank of thread, no pattern that is a letter.

**Sheet — Ketta.** Dusty Pepe `#b8a48c`, a drill.

**Sheet — Old Odo.** Same dust, older posture, empty hands.

**Sheet — Sprout Grunt.** Brown and blue, gold bands, 1.3 m. Put a faint ground line so the height reads.

**Sheet — Coin Slinger.** Dark coat, yellow hood, one blank gold coin.

**Sheet — Big Coin.** The slinger grown to 2.3 m, a larger blank coin.

**Sheet — Hex Wisp.** Maroon and gold robe, a small flame, no ghost tail of UI.

**Sheet — Gatekeeper.** Huge blue and gold, red mouth, a blank key held across the body.

**Sheet — Hollow Giant.** The same body, slower shoulders, eyes down the path.

**Sheet — Deep Warden.** The same body again, lit by cave torch `#ffc98a`, eyes empty. Say in the prompt that this is not a new species.

**Sheet — Bramble Colossus.** The blue brute, briar on the shoulders, several times a villager.

**Sheet — Rivet Gunner.** Violet plates, red optics, a rivet gun with no markings. A machine.

**Sheet — Lens Warden.** Blue and orange plates, one large lens, no reflection of a person in the glass. A machine.

**Sheet — Burrowmother.** Dark brown mole, yellow claws, low and huge.

**Sheet — Scrapjaw.** Rust and teeth, red lamps, a green glass deep in the belly with no shape inside it.

**Sheet — Skyfire Drake.** Olive and gold dragon, metal along the jaw, red eyes, mouth closed.

**Sheet — Nobu.** Mechanical hound, pale wood and iron `#d5dde6`, soft ears, 1.15 m at the shoulder. Not a frog. Not a Pepe.

**Sheet — Pepe Bull.** Green bull, red nose, saddle, 3.4 m. No brand on the blanket.

The straw dummies, the shrines, the chests, the cone, and the decoys do not need sheets. Describe them in the scene.

## Style anchor

Paste this at the top of every scene prompt. The scene sentence comes after it. The negative block comes last. Do not shorten it when you paste.

```
Stylized 3D game still of Sproutvale, Sproto Open World. Match the live Three.js valley: hand-painted albedo, chunky readable characters, soft gouache grain on wood and stone, ACES filmic daylight, exposure a little hot. Not pixel art, not anime, not a photograph. Sky overhead #4f8fd6, mid sky #8fbfe6, horizon haze #cfe3ef, sun #fff4e0. Grass #3d6b1c to #5c8026, dirt #614529, path #9e875e, rock #706e66, water #1f9ea8. Villagers and sprout-folk are consciousnesses with the faces already in this game. They are not robots. Machines appear only when this prompt names iron folk, Scrapjaw, the drake's plates, the Burrowmother's claws as a beast, or Nobu the hound. The Voice, if present, is a sourceless ripple of #fdf8ec with no body and no face. Wide 16:9, 1920×1080, eye-level or a little low, as the third-person camera sees a place. Faces and the one important prop sit in the middle band. The bottom 220 pixels are only ground.
```

```
NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no dialogue boxes, no quest markers, no compass, no maps with writing. No player character, no hero, no protagonist figure in frame. No hand, no shadow, no silhouette, no reflection, and no over-the-shoulder view of anyone on the player's side. Do not depict sprotos, frog-folk, or villagers as robots, androids, or metal people. No creator, no maker, no author, no god, no face in the sky, no figure outside the world. The Voice has no mouth and no mask. No writing on coins, books, signs, cloth, seals, or metal.
```

CS-01 does not use that negative. Its own negative is on the scene. It is the only prompt allowed to name Wizard Sproto.
