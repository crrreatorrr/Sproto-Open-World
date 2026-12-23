# Touch controls and phones

Goal: the whole game is playable by touch on a phone, and runs acceptably there. Keyboard, mouse and
gamepad behave exactly as before.

## How touch reaches the game

The game already reads every action as a *binding array* (`KEYS.jump`, `GUN_KEYS.fire`, …), and those
arrays keep their identity for the life of the page. A touch button holds the array itself:

    finger → TouchSurface (which button, stick or look drag) → TouchInput (held arrays, stick, look)
           → Input.isDown / wasPressed (one extra check) → everything that already reads the game's input

So rebinding, the staff, gun and dual-gun layouts, the spell wheel and pause all work without knowing
about touch, and an action added to `KEYS` later (throwing, on the water branches) needs only a button.

- `src/input/touch/TouchInput.ts`: the state. Held and pressed arrays (counted, so two fingers on one
  action are safe), the stick, the look drag, `clear()`.
- `src/input/touch/TouchSurface.ts`: the fingers. Pointer Events, one role per finger for its whole life:
  a `[data-touch]` button, the stick (left side) or the look drag (everywhere else). A button marked
  `data-touch-look` also turns the camera while it is held, so one thumb fires and aims.
- `src/ui/touch/*`: what is on screen. Its own lazy chunk, fetched only once touch is in use.
- `InputDevice` gains `'touch'`. A phone starts on it; a touch switches to it, and a key, a mouse or a pad
  switches back. The browser's compatibility mouse events after a tap are ignored.

## Letting go

A cancelled finger lets go of its own button. Everything is released on window blur, a hidden page, a turned
screen, a menu opening, death and the loading veil. A button that disappears while held (getting off the bull,
putting the gun away) is released too.

## Layouts

Landscape first; portrait works too. The stick floats: it appears where the left thumb lands, and pushing
past its rim sprints.

| Mode | Buttons |
|---|---|
| Staff | Attack, Heavy (hold to charge), Block, Dodge, Jump, Lock, Tonic, spells 1 to 4 |
| Gun | Fire (drag to aim), Zoom, Melee (hold: heavy), Reload, and the rest as above |
| Two guns | Fire (both), Reload (both); one hand at a time is under More |
| Riding | Gallop, Charge and Block (staff) in the places of Block, Dodge and Reload |
| Flying | Boost, Dodge, Drop (three taps) |
| The row at the top | Bull, Spells (or More), Menu (quests, gear, map…), Pause |
| More | Dash, Slide and Hook once a quest has taught them, Totem while one is worn, one hand's guns, the spell wheel |
| 1v1 arena | Fire, Zoom, Jump, Dash, Slide, Reload, guns 1 to 3, Exit: that mode reads its own input (`arenaTouch.ts`) |

`src/ui/touch/touchLayout.ts` is this table as data.

The spell slots, weapon slots and interact prompt are the HUD's own, made tappable: they already show
cooldowns, ammo and names. This game has no swimming; wading is walking, so it uses the walking layout.
When `KEYS.throw` exists (the throwables branch), Throw and Next appear by themselves.

## Graphics

Settings → Graphics → Quality gains **Automatic**, the new default. It resolves to low, medium or high
from the device once, at boot; the resolution governor keeps doing the fine work. Everything that takes a
quality still receives low, medium or high, so the water code needs no change. A saved level stays, but for
High on a touch device in a save from before Automatic: any change to any setting used to save that default.

What Low cuts, what each thing costs and what Automatic picks: `docs/qa/2026-12-23-phone-graphics.md`.

## Page and menus

No page zoom, scroll, selection or long-press menu; `viewport-fit=cover` with safe-area insets around the
HUD and menus; menus readable and tappable at 667 × 375 and 844 × 390, with targets of about 44 px.

## Kept out of the way of the water work

New code goes in new files. Shared files get only hooks. No water, buoyancy or throwing code, and no changes
to `src/sim`.

## Checking it

`tests/input/touch.test.ts` and `tests/ui/touch-controls.test.ts` hold the rules above. `npm run
test:e2e:touch` plays by touch alone in a real browser, with several fingers at once, and measures every
control at six screen sizes.
