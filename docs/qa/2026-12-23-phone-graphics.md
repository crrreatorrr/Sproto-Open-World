# What the picture costs on a phone (2026-12-23)

For `docs/plans/2026-12-23-touch-and-phones-plan.md`: what to cut on Low, the quality a phone starts on.
Measured with `node tests/e2e/graphics-cost.mjs`, by hand.

**These are a Mac's numbers, not a phone's.** They come from an 844 × 390 page at three device pixels per
CSS pixel in headless Chromium, on an Apple M5 Pro. What carries over is the order: which things cost most.
The milliseconds do not. The machine was also very busy with other work (load average 100 to 200), so small
differences in time mean nothing: the GPU column gives two runs to show how far they swing. Draw calls,
triangles and megabytes are counts, and don't depend on the machine.

## In short

- **The game's own JavaScript takes three to four times as long as the GPU here**, and it goes with the number
  of draw calls, not with pixels. People and enemies are the most of those: 72 of 121 in the open valley.
- **What the GPU spends most on depends on the place.** In the market it is the props' triangles: three quarters
  of them all, most in flower beds, azaleas, shrubs and paving in their detailed form. In the valley it is
  pixels: half the pixel ratio saves about a third, and no antialiasing about a quarter.
- **Textures are most of the memory**, and before this change every quality loaded the same ones.
- **Low now draws 885k triangles in the market**, on its new layout, and holds 86 MB of textures instead of 144.
  On the old layout, which the tables further down measured, it went from 1,489k to 898k.
- **The GPU's time on Low is no lower than it was**, and may be higher in the market. What the cuts saved went
  into a sharper picture, which a phone needed. The gain is in triangles and memory.
- High and Medium draw the same as before: the same draw calls, triangles and memory. The 1v1 arena is the
  exception. It used to draw at up to two pixels per CSS pixel on every quality, and now goes by the setting
  like the rest of the game: 1.5 on Medium and 1 on Low (up to 1.5 on a small screen).

## After the new market and district layout

Later the same day `main` gained new stalls, planting and lights in all eight districts (#173). The numbers
in the other sections were measured before it. The most triangles, and the most draw calls, of four views from
the middle of each district, without the market's caps filled:

| Low | Old layout | New layout | New layout, beds swapped sooner | High, new layout |
|---|---|---|---|---|
| Sproutvale | 709k, 99 | 704k, 99 | **676k, 99** | 1,218k, 183 |
| Bellmere, Pearl Market | 882k, 106 | 921k, 107 | **863k, 106** | 2,096k, 151 |
| Willowrun | 542k, 71 | 605k, 71 | **550k, 71** | 1,109k, 102 |
| Tarnhollow | 779k, 63 | 910k, 62 | **769k, 62** | 1,628k, 97 |
| Mistwatch | 576k, 78 | 510k, 76 | **463k, 75** | 1,073k, 111 |
| Maple Terraces | 923k, 95 | 966k, 94 | **940k, 94** | 2,728k, 127 |
| Pacha | 651k, 83 | 645k, 83 | **645k, 83** | 1,477k, 105 |
| Lantern Hall | 478k, 67 | 405k, 70 | **395k, 70** | 411k, 68 |

- With the caps filled, as in the tables below, Low in the market went from 898k to 943k with the new layout,
  and is 885k now, in 112 draw calls. The limit is 200 draw calls (`tests/e2e/camps.mjs`). There is none for
  triangles. Textures are unchanged at 86 MB.
- The rise was mostly flower beds: in Tarnhollow they were half of all Low drew. So on Low the six heavy
  clumps `src/world/PropInstancer.ts` lists (wildflowers, snowberries, azaleas, irises, fiddleheads,
  buttercups) now swap to their simple model 10 m from the camera, not 14. Nothing is moved or left out, and
  High and Medium draw the layout as it was made.
- Maple Terraces is now the heaviest place on Low, for its bamboo.

## One thing at a time, from High

Change against High. Market: Bellmere's, with the crowd and animals at their caps (166 draw calls, 2,225k
triangles). Valley: Sproutvale, over the open country (121 draw calls, 746k triangles).

| Turned off or down | Market: GPU, two runs | JS | Draw calls | Triangles | Valley: GPU, two runs | JS | Draw calls | Triangles |
|---|---|---|---|---|---|---|---|---|
| Shadows off | −6%, −10% | −7% | −38 | −339k | −10%, −9% | −1% | −18 | −63k |
| Shadow map 1024, not 2048 | −8%, −4% | 0 | 0 | 0 | −2%, −5% | 0 | 0 | 0 |
| Props to Low's old distances | −13% | 0 | −3 | −354k | −27% | −6% | −8 | −170k |
| Two rings of the world, not five | −8%, −13% | 0 | −3 | −153k | +1%, −23% | 0 | −3 | −136k |
| Grass off | +7%, +1% | −2% | −1 | −1k | −5%, +5% | 0 | −3 | −110k |
| No crowd, animals or birds | −15%, 0 | −15% | −23 | −36k | +5%, −11% | 0 | 0 | 0 |
| Sparks at 45%, in a fight | 0, +1% | 0 | 0 | 0 | +7%, 0 | 0 | 0 | 0 |
| Pixel ratio 1.5, not 2 | −7%, −12% | 0 | 0 | 0 | −27%, −21% | 0 | 0 | 0 |
| Pixel ratio 1, not 2 | −10%, −7% | 0 | 0 | 0 | −33%, −31% | 0 | 0 | 0 |
| No antialiasing | −22%, −24% | 0 | 0 | 0 | −20%, −28% | 0 | 0 | 0 |

The game has no post effects. Hiding whole parts of the world, in an earlier run, counts only:

| Hidden | Market: draw calls | Triangles | Valley: draw calls | Triangles |
|---|---|---|---|---|
| Props | −53 | −1,699k | −22 | −252k |
| People, enemies and the player | −64 | −243k | −72 | −262k |
| Horizon | −2 | −125k | −2 | −25k |
| Ground | −1 | −82k | −2 | −65k |
| Water | −1 | −7k | 0 | 0 |

## The qualities, before and after

GPU and JS are against High in the same run. Low after is from a later run, on a newer `main`.

| | GPU | JS | Draw calls | Triangles | Canvas | Canvas memory | Textures |
|---|---|---|---|---|---|---|---|
| **Market** | | | | | | | |
| High | | | 166 | 2,225k | 1688 × 780 | 50 MB | 199 MB |
| Medium | −20% | −3% | 159 | 2,066k | 1266 × 585 | 28 MB | 175 MB |
| Low before | −36% | −13% | 113 | 1,489k | 844 × 390 | 13 MB | 144 MB |
| **Low after** | −25% | −16% | 112 | **898k** | 1139 × 526 | 23 MB | **86 MB** |
| **Valley** | | | | | | | |
| High | | | 121 | 746k | 1688 × 780 | 50 MB | 201 MB |
| Medium | −8% | +6% | 117 | 651k | 1266 × 585 | 28 MB | 177 MB |
| Low before | −44% | −7% | 95 | 489k | 844 × 390 | 13 MB | 148 MB |
| **Low after** | −44% | −5% | 95 | **420k** | 1139 × 526 | 23 MB | **90 MB** |

Buffers are 42 to 46 MB on every quality.

Memory on Low is from a page started on Low, as a phone's is. It counts what the page asks WebGL to hold. The
browser also keeps the decoded images, which shrink with the textures and are not counted.

## What Low does now

It already drew two rings of the world, kept props to 120 m, had no shadows and threw fewer sparks. New:

- **Small props swap to their simple model at half the distance** (`src/world/rings.ts` `propRanges`): flower
  beds, azaleas, shrubs, paving. Trees and houses keep theirs: a tree is about 2,000 triangles, and the
  simple one looks bare up close. Nothing is drawn less far.
- **No props are kept for the shadow pass.** Those are drawn even behind the camera, and Low has no shadows.
- **Grass grows to 60% of the distance** (`src/world/GrassField.ts`), as thick as before near the player.
- **Models' textures over 512 px load at half size** (`src/assets/halfTextures.ts`). A change of quality in play
  counts only for models loaded after it. Going from Low to High, the world's props stay soft until the player
  has left the area and come back, and characters until a reload. The settings screen doesn't say so, because
  its rows have no place for a note. Going to Low counts once Settings closes, so stepping through Low to
  another level halves nothing. Sproutvale's buildings share one texture, so there the first building to load
  whole sharpens them all (`src/world/PropInstancer.ts`).
- **The shadow map is let go** when Medium turns to Low.
- **A small window gets a sharper picture** (`src/render/Renderer.ts` `smallScreenCap`): 1.35 pixels per CSS pixel
  at 844 × 390, not 1, which is 1.8 times the pixels. One was blurred on a phone. This spends the GPU time
  the other cuts saved. If frames are slow, the game still lowers the resolution by itself, as it did.
  For this the pixel ratio is now worked out again on every resize, on all qualities. On Medium and High
  the size of the window makes no difference to it, but a window moved to a screen of another density now
  takes that screen's ratio when it is resized.

Antialiasing stays. It can't change without a reload, and at this resolution edges crawl without it.

## What Automatic picks

`src/render/autoQuality.ts`, read once per visit:

| Device | Quality |
|---|---|
| Touch, short side under 600 CSS pixels (phones) | Low |
| Touch, 4 GB of memory or less, where the browser says | Low |
| Any other touch device (tablets) | Medium |
| Computer with 2 GB or less | Low |
| Computer with 4 GB or less and four cores or fewer | Medium |
| Any other computer, or one that doesn't say | High |

Safari and Firefox don't report memory, so an old iPad gets Medium. Brave makes up the memory and the cores,
anew each visit, so there they count as not said: any tablet gets Medium and any computer High.

A quality saved before Automatic existed is kept, with one exception. Any change to any setting used to save
the old default, High, with it, so on a touch device a High in a save that old is read as Automatic
(`src/ui/settings.ts` `savedQuality`). A player who did choose High there has to choose it once more.

## Not measured

- **A real phone.** Heat, a phone's memory limit and its slower processor are all untested.
- The page over the picture (the HUD and touch buttons).
- Sharing the GPU's time between vertices and pixels: a phone's may weigh them differently.
- Regions other than these two spots.

## Left alone

- **People and enemies** are the next largest cost, but they are drawn to 120 m because the sniper reaches
  150: drawing them less far on Low would hide what a player can shoot.
- **The shrubs' simple model** is plain, and on Low it now shows from about 14 m. A better one is art work.
- **Water** is drawn out to the region's own fog (820 m), though on Low the fog is solid at about 197 m. It is
  one draw call and at most 7k triangles today, so it hardly matters until the water gets dearer.
