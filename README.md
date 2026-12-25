# Sproto Open World

A browser action RPG set in Sproutvale: fight up close with a staff and at range with spells,
take quests, beat Scrapjaw. Built with Three.js, Rapier (physics), TypeScript and Vite.

**Status: M3, RPG systems.** Play drops you into a greybox **Sproutvale**: a 512 × 512 m valley
streamed in 64 m cells as you move. It has a village plateau, Watchtower Hill, the Millrun river and
its bridge, the orchard, Thornwood and the quarry ravine. The village has the first RPG loop:
- **Elder Pepe** gives the test quest *Wake Up, Sproto*: reach the training yard, break three straw
  dummies, open the old chest, bring back the seed, then rest at the shrine.
- **Trader Pepe** sells a staff, charms and a tonic flask for Sprouts.
- **The Shrine of First Light** heals you, refills your Sprout Tonics, becomes your respawn point,
  makes power swaps free, and is the place to reset your skills.

**A new game starts with a class** (Play or New game, then pick one; the save keeps it):
- **Wizard Sproto:** the staff and every spell, paid for in mana.
- **Soldier Sproto:** Sproto Shooter's soldier with one of its guns. Gunfire takes the Arcane Bolt's
  place: it costs no mana and never runs out, and holding the button keeps firing. The other powers
  stay, and Blast and Static Snare come out of the gun as a rocket and a slug.
- **Pepe Warrior:** a melee brawler with the staff and every spell: more health, harder and heavier swings,
  and harder to stagger while swinging or blocking.
- **Pepe:** a gun and every spell as magic, Gunfire and the Arcane Bolt both.

The gun classes start with the Toy MG, Shotgun, Sniper and Bazooka and pick one on the Gear tab, like
a staff. They carry the Sprout Staff as well: a gun can't block or parry, so take the staff out for
the Watchtower's parry drill. The Raygun, Big Bullets and the Duck Gun come where a Wizard would find Moonward, Fighter's
Might and the Rootcleaver. A gun swings like a staff in melee. This build also clears every browser's
old save and settings once, on its first load, so everyone starts with the class picker.

You earn XP and levels (cap 30), wear a staff, a robe and a charm, collect loot, and the game saves
itself (Continue on the title). **The menu** (Esc or Start) has one tab each for:
- **Powers:** equip four of the spells you know. A power you swap in starts on cooldown (at least
  3 s), so a swap is never a free reset.
- **Skills:** each level gives 2 points to spend, anywhere, on the **Magic** branch (Spell Power,
  Protection, Focus) or the **Combat** branch (Attack, Defense, Stamina). 10 and 20 ranks in a branch
  unlock a perk. A shrine refunds your points for 100 Sprouts per level.
- **Gear:** compare and change your staff, robe and charm, but not in combat (an enemy targeted you
  in the last 5 s) unless you're at a shrine.
- **Quests**, **Map** (you, the shrines you found and the tracked quest's marker) and **Settings.**

The camps, the other quests and the boss come in M4 and M5. The plan is in
[docs/plans/2026-11-17-first-area-plan.md](docs/plans/2026-11-17-first-area-plan.md).

| URL | What you get |
|---|---|
| http://localhost:5180/ | Sproutvale (the streamed world) |
| http://localhost:5180/?yard=1 | The training yard: dummies and the Thornwood Brute |
| http://localhost:5180/?sandbox=1 | The wave runner: mixed waves of 5–7 enemies |
| http://localhost:5180/?god=1 | God mode, for testing: you can't die, level 99, every item, spell and relic, and the Map tab travels to any shrine or area. Nothing is saved while it is on. (Dev builds also have the switch in the menu's Settings tab.) |

On the dev server, **F9** (or LB + RB + View) opens the placement editor: move the marks in
`world-src/sproutvale/placements.json`, copy the resulting file, paste it over the original and run
`npm run bake:world -- sproutvale`. After a re-bake, `npm run bake:map` redraws the Map tab's picture.

## The Rootdeep

A cave in the same streamed world, through doors hidden in hedges and quarry walls that are already
there. A sealed door has no prompt and no map pin. After Lost Relics, Collector Pepe sends you to
the old hedge on the north side of the Orchard Fields. Inside, the sun is off, a torch follows you,
and the Map tab shows the cave (Lantern Hall, the vault, and the other halls). Rest at the Lantern
Hall shrine and Continue wakes you on that floor. The Pepe Bull stays on the surface. Mouths you
climb out of open both ways. The vault chest holds **Rootcleaver**, a greatsword in the staff slot.
`node tests/e2e/rootdeep.mjs` plays that run with a pad only.

**In the yard and the wave runner** you fight with the staff (three-hit combo, chargeable heavy,
dodge roll, block and parry) and four spells: Arcane Bolt, Blast (burns), Frost Nova (chills; three
stacks freeze) and Chain Zap (shocks). A spell cast right after a melee hit is *woven*: faster and
stronger. Tap block just before a blow lands to parry it: the attacker is stunned, and a heavy press
during the stun is a riposte for huge damage. A heavy right after an ordinary block is a guard counter.
Each enemy type has weaknesses: Sprout Grunts swarm, Coin Slingers keep their distance and
resist magic, Hex Wisps float, resist the staff and blink away, and the Brute resists magic but
freezes easily.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5180.

**Local save mode.** The game saves in the browser's localStorage, which is separate for every
port. On a dev server it also keeps the save in `~/.sproto-open-world/save.json` (the previous one
in `save.bak.json`), so every port, worktree and browser on this machine shares the same progress:
at the title the newer of the two saves wins, and every save goes to both. The title's bottom line
shows the file. `SOW_SAVE_DIR=<folder>` moves it, `SOW_LOCAL_SAVE=0 npm run dev` turns it off, and
`?localsave=0` turns it off for one tab. Automated browsers (the e2e tests) never touch it, and a
production build has no such endpoint, so it saves in the browser only.

## Controls

| Action | Keyboard and mouse | Gamepad |
|---|---|---|
| Move | WASD or arrows | Left stick |
| Look | Mouse (click to capture) | Right stick |
| Sprint | Left Shift | Left stick click |
| Jump | Space | A |
| Light attack (tap again to combo) | Left mouse | RB |
| At Sproutvale’s well, lower the bucket. Press again when it settles to take the emerald. | Left mouse or F | RB or Y |
| With the Starwell Emerald equipped, fire a green laser using Arcane Bolt mana | Left mouse | RB |
| Heavy attack (hold to charge; while falling from a height, a plunge attack) | Right mouse | RT |
| Dodge roll (with no direction held, a backstep) | C | B |
| Block (the first moment of a block parries) | Q | LB |
| Lock on / switch target | Middle mouse or T / flick the mouse | Right stick click / flick the right stick |
| Cast the spell in slot 1–4 (in Sproutvale you start with Bolt; a gun class starts with Gunfire, held to keep firing) | 1 2 3 4 (or E R Z X) | Hold LT + X / Y / B / A |
| Interact: talk, open, rest | F | Y |
| Ride or get off the Pepe Bull (west of the start) | F | Y |
| Gallop on the Pepe Bull: press once and it keeps going, at no stamina cost, until you press again or stop (holding works too) | Left Shift | Left stick click |
| Call the Pepe Bull: it runs to you, or appears nearby and runs in if it is too far away | V | D-pad ↓ |
| Fast travel: with the Brick Phone in hand (Trader Pepe sells it; wield it from Gear), Light attack opens it. Call any shrine you have touched or rested at; the others show as locked. Not in combat | Left mouse | RB |
| Throw something into the water (a skipping stone, a duck, a beach ball, a rock, a paper boat, a splash bomb): hold to aim, let go to throw. It is only for show and never runs out | 6 | D-pad ← |
| The next thing to throw | 7 | RB while D-pad ← is held |
| Drink a Sprout Tonic | H | D-pad ↑ |
| Pause / resume | Esc | Menu (Start) |
| Open the menu on Quests | J | View (Back) |
| Open the journal on Gear | I | View, then LB / RB |
| Switch menu tabs | Q / E | LB / RB |
| Menus: move, choose, back | Arrows or WASD, Enter, Esc, or the mouse | D-pad or left stick, A, B |
| Mute / unmute the sound | M | Settings → Audio → Mute |
| Send feedback (the game pauses; options, a note, a screenshot): 1–7 pick, Tab moves, Enter sends, Esc closes | N twice | — (keyboard only) |

Everything is remappable in Settings → Controls (N stays the feedback key and M the mute key), and the prompts switch to
your pad's glyphs when you use it.

### Touch

On a phone or tablet the controls are on the screen (landscape suits them best), and they change with
what you are doing. Touching the screen switches to them; a key, a mouse or a pad switches back.

| Action | Touch |
|---|---|
| Move, sprint | Put the left thumb down anywhere on the left and push; past the ring's rim you sprint |
| Look, aim | Drag anywhere else. Dragging on Fire aims while you shoot |
| Switch the locked target | Swipe sideways |
| Everything else | Its own button. Hold Heavy to charge, Block to keep the guard up, Jump for the Jetpack |
| Spells, weapon slots, talk and open | Tap the spell, the weapon or the prompt itself |
| Bull | Gallop, Charge, Jump (three quick taps take off) and Get off replace the fight's buttons |
| Throw something into the water | More, then Throw: hold to aim, drag to turn, let go. Next takes the next thing. Not with two guns in hand |
| Sproutvale's well | Attack at the rim (Fire with a gun): once for the bucket, again for the emerald |

Settings → Look and feel has the touch look speed. The feedback window is the one thing with no touch button,
as it has no pad button.

Settings → Graphics → Quality starts at **Automatic**: Low on a phone, Medium on a tablet, and High on a
computer unless it says it has little memory (`docs/qa/2026-12-23-phone-graphics.md`).

**Feedback** works as in Sproto Duel and Sproto Shooter: the hub SDK's window (`vendor/hub-sdk`,
adapter `src/hub/feedback.ts`) freezes the game, takes a screenshot with the menus and HUD on it,
and sends the note with where you are, your state and the last few milestones (deaths, quest steps,
boss phases). Notes send only from a signed-in hub visit (`#t=<ticket>`).

**The hub** (`src/hub/link.ts`, as Sproto Shooter's): the plaza's Sproto Open World ring stands
beside Sproto Shooter's. Walking into it opens this game with a one-time ticket (`#t=`), which
redeems to a game session of the same hub account you signed in with, so your hub login is your
account here too. The title shows who is signed in (or Guest, or Not signed in) and where your save
lives. **Return to Hub** on the title and pause screens
closes the session and puts you back at the ring (`/hub/#from=sproto-open-world`).

**Signing in from the game** (`src/hub/link.ts`): someone who plays without an account has **Sign in**
on the title, in the pause menu and on the Hub items screen, a hub guest has **Create account** on the
first two. Every one of them goes through `App.signIn`: it saves first, goes to the hub's own sign-in
screen and comes back to the same address; a dungeon run would be lost, so the game asks before it
leaves one, and comes back to the overworld. `src/main.ts` lets the SDK put that address back before
the app loads and reads it. When a sign-in fails while the page loads, the title and the pause menu say
so, and that the game plays without the account (`src/hub/signInFailed.ts`). When a hub session ends during play, the game says so once, and in the title and
the pause menu as long as it lasts. After six hours, or when another game was opened, it goes on
saving to the account. After a sign-out it keeps playing and saving in this browser, under that
account, and the next sign-in brings it to the cloud. The words are the hub's, as long as they are
true: they say "saved" only while no cloud save is failing, and "on this device" only while this
browser stores the save (`src/hub/sessionEnd.ts`). When that changes, the game says
the new words once.

**Pet Scrapjaw** (`src/hub/scrapjawPet.ts`) is this game's own item on the hub. An account whose save
has the beaten Scrapjaw gets it, whether the win is new, old or from another device. The game says
"earned" only once the hub has confirmed it, and until then asks again with a later save, less and less
often. God mode saves nothing, so it earns nothing; nor does the browser's own save, or the arena,
which never touches the hub.

**Saves follow the account** (`src/save/slot.ts`, `src/save/accountSave.ts`, hub-sdk
`createProgressStore`): from a hub visit the game loads and writes that account's save, kept in this
browser as `sow.account@<playerId>` and in the account's cloud save (`save.get` / `save.put`), so it
carries over to any device you sign in on. A copy played on from another replaces it; where two were
played apart, the game asks which to go on with and keeps the other in this browser. Play outside the hub keeps the browser's own `sow.save` (with its `.bak`),
and, as in the other games, that save never moves into an account; the title says so once, after the
first sign-in in a browser that has one. While a portal visit signs in the
title says so and offers no Play until it knows whose save to show. The game earns no Tickets and
grants no Relic.

**Hub items** (`src/hub/items.ts`, `src/ui/hubItems.ts`, `src/render/looks/`): what an account won in
other games and can wear here, on the title and in the pause menu. The Speed Trail, the Kennel Pup and
the Warlock Robe are looks only, drawn in code around the player. They are the account's, kept by the
hub: never in the save, and the simulation does not know of them, so a run or a fight goes the same way
with and without them. Play waits for none of it, and a list that did not load says so instead of
looking empty. On a hub without items (`items.v1`) nothing of it shows or loads for a signed-in player.

**Other players** (`src/net/presence/`, `src/render/views/OtherPlayers.ts`): on a hub that has the room, you
see who else is out in the open world, as their class, walking and riding, and they see you. They are a
picture: you walk through each other, and nothing of it reaches the simulation or the save. In a dungeon, the
yard, the arena, a dream or the Infinite Blue you are alone, and in a pause everybody stays where they are,
except whoever you hide or block there: they go at once. Near one of them **Interact** waves, where it has
nothing else to do, and "Players nearby" in the pause menu has the last ten you saw: hide them for today, ask
to be friends, block or report them (these three are the hub's). Settings → Online → **Other players** is
Everyone, Friends or Off; Off closes the line at once. Where a frame has no room for them, the painted crowd
shows fewer people first. It loads after Play and needs a hub with
`openworld.v1`; with any other hub nothing of it shows, loads or connects.

**A party that travels** (`src/app/party.ts`): friends in a party of the hub come here together, and everyone
plays their own run; one line says so. When the party goes on to another game, a card asks **Go** or **Stay
here** at a quiet moment: by touch on the card, with keys or a controller under "Party trip" in the pause
menu (it is on the title too). Go asks the hub first whether that trip still
stands, then saves and leaves as Return to Hub does. Without a hub account, or on a hub
without parties, nothing of it shows.

Dev and QA builds take `?feedbackMock`, which keeps sent notes on `window.__feedbackSent`.

**The yard (`?yard=1`):** a passive dummy and a swinging dummy (practise parrying) just ahead to the left, a
coin-shooting dummy behind you to the right (parry the coin to send it back), and the Brute further
behind you. Its slam is unblockable: red, a jagged ring on the ground and its own sound, so dodge
it. If you die you're back at the start after two seconds, and the yard resets.

**Debug overlay** (dev builds): the ` key. It shows frame and sim timing, draw calls, the sim
hash and the player's state. `[` and `]` (or the D-pad ← → on a pad) play each of the player's 18
clips.

## Layout

| Folder | What's there |
|---|---|
| `src/sim` | The pure gameplay simulation (fixed 60 Hz). `physics/` is the only Rapier user |
| `src/content` | Tuning and level data; `generated/` comes from `npm run gen:moves` |
| `src/app` | The game shell: loop, states, wiring |
| `src/input` (`touch/`: fingers), `src/ui/touch` (what they press), `src/camera`, `src/render`, `src/ui`, `src/audio` | Presentation and devices |
| `src/hub`, `vendor/hub-sdk` | The hub visit (account, sign-in, Return to Hub), this game's hub item, the feedback window's adapter and the vendored `@metaverse/hub-sdk` |
| `src/net/presence` | The other players' room: the messages, who is here, and where they are between two of them |
| `src/save` | The save file, its migrations, the browser slot and the hub account's cloud slot |
| `art/` | Blender sources and the player's melee clip pipeline (`art/README.md`) |
| `world-src/`, `public/world/` | World sources (terrain stamps, placements) and the baked cells (`npm run bake:world -- sproutvale`) |
| `src/world`, `src/workers` | The client-side streamer, terrain meshes, prop instancing and the horizon |
| `tools/` | Asset import and the move-data generator |
| `scripts/` | Asset, budget and production-build checks |
| `tests/` | Vitest suites, and `e2e/smoke.mjs` (Playwright, gamepad-only) |

`AGENTS.md` lists the checks and the rules for working in this repo.
