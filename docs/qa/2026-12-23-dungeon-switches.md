# The dungeons' wall switches (2026-12-23)

An open question for the owner. Nothing about the switches has been changed.

Three dungeons have a wall switch: L01 (`L01-sw-1`), L05 (`L05-sw-bunker`) and L08 (`L08-sw-turnstile`).
Interact works one from beside it, but no prompt says so, and touch players have no button for it there.

## What a switch does now

Each one opens the door that seals when a squad's fight starts. Run through `stepDungeon`
(`src/sim/dungeon/DungeonDirector.ts`), all three behave the same:

| When it is used | What happens |
|---|---|
| Before the fight | Nothing opens, as the door isn't sealed yet. The switch is spent, so it can't open the door later. |
| During the fight | The door opens, but the fight goes on (`activeEncounterId` stays set). |
| After the fight | Nothing. Winning has already opened the door. |

**The fault is in the middle row.** While that first fight is still on, no other one can start and the dungeon
can't be finished. A player who walks on through the open door meets no later squad and no boss, and the exit
does nothing. Nothing says why. Going back and beating the first squad puts it right.

Hardly anyone will have met this, because nothing invites the press. A "Use switch" prompt was tried and taken
out again for that reason.

## To decide

1. Should the switch open the door in the middle of a fight?
2. If so, should that end the fight, so the rest of the dungeon can go on?

A prompt, and with it a touch button, can come back once that is settled.
