# Spell attunement, spell stats and the quick wheel

A short design (agreed with the owner in chat on 2026-12-08).

## Intent

Make the magic feel like a soulslike's: you collect spells, choose a prepared set at a shrine, and
switch them onto your cast buttons anywhere, mid-fight included. Each spell says what it is for and
how it compares, so the shrine choice is an informed one.

## What the owner asked for

- **Attunement at shrines.** At a shrine you choose up to **9** of the spells you know: your
  attuned set. Only a shrine changes it.
- **Switch anywhere.** Any attuned spell can go on any of the 4 cast buttons, anywhere, through a
  **quick wheel** that does not pause the game.
- **A category per spell** (Damage, Stun, Heal, Defense, Mobility, Buff) and stats out of 100:
  **Mana use**, the **category rating**, **Speed**, **Range** and **Cooldown**.
- **Spells are bought or unlocked.** Unlocking (quests, found tomes) already works. Buying spells is
  for Pacha, the magical world, which is not built yet: no spells go on sale in this change. A
  tome item (`teaches`) already teaches its spell when bought, so Pacha can use that.

## Approaches considered

1. **Quick wheel (picked by the owner).** Hold a button, choose from the 9 with the stick or mouse,
   press a cast button to put it there. The game keeps running. More work (a new overlay and
   input routing), but suits the soulslike direction.
2. **Pause-menu only.** The existing Powers tab limited to the 9. Smaller, but no mid-fight switch.

## Rules (all in the sim, validated there)

- `Progress.attuned`: at most `ATTUNE_SLOTS` (9) known spells, no duplicates. The loadout is always
  a subset of it.
- `attuneSpell { spell, on }`: refused away from a shrine, for a spell you don't know, and when all
  9 are full. Taking a spell out of the set also empties its cast button.
- `equipSpell` puts only an attuned spell on a button. At a shrine, equipping a known spell that is
  not attuned attunes it first (when there is room).
- A newly learned spell joins the set when there is room, then a free button as before.
- The swap rule is unchanged: away from a shrine, a spell brought onto a button waits
  max(remaining, max(its cooldown, 3 s)); at a shrine swaps are free.
- Saves: schema v7 adds `attuned`. An older save gets its loadout's spells first, then the rest it
  knows, up to 9.

## Elements

Every spell that hits enemies has an element; support spells (Mirror Ward, Healing Bloom, Seeker
Swarm) have none. The owner named Fire, Earth, Water, Air, Spirit and Lightning; I added Ice,
Nature, Arcane, Shadow and Light. Today's spells use Arcane (Bolt), Fire (Blast, Ember Breath), Ice
(Frost Nova), Lightning (Chain Zap, Static Snare) and Nature (Bramble Wall, Vine Pull, Sprout
Surge); the rest wait for Pacha's spells. Elements are shown on the card only: no enemy is weak or
resistant to one yet.

## Stats (my calls)

- Mana use, Speed, Range and Cooldown are computed from each spell's real numbers
  (`src/content/spellStats.ts`), so they stay true when a spell is retuned.
  - Mana use: cost ÷ 40 mana. Surge-meter spells show "Surge" instead.
  - Speed: from the release time (4 ticks = 100, each tick slower −3).
  - Range: reach ÷ 30 m. Spells centred on you show "Self".
  - Cooldown: seconds ÷ 22 s (longer = higher), with the seconds shown.
- The category rating is authored per spell (`SpellDef.category.rating`): Defense, Mobility and Buff
  have no single number to compute it from, so all six are set by hand for consistency. A test keeps
  every stat within 0–100.

## The quick wheel (my calls on input)

- **Pad:** hold the spell modifier (LT, or LB with a gun) and press **D-pad Left**. The wheel stays
  open while the modifier is held. The right stick picks a spell; a face button (X / Y / B / A, the
  same as casting slots 1–4) puts it on that slot. Releasing the modifier closes it.
- **Keyboard:** hold **L** (rebindable). The mouse picks; the cast keys of the current layout put it
  on that slot. Releasing L closes it.
- While it is open, the camera doesn't turn and the cast buttons don't cast. Movement still works.
- It shows each attuned spell in a ring, with the picked spell's card beside it.

## Where things are shown

- Powers tab: the 4 buttons, the attuned set (n / 9), and at a shrine the whole spell book to
  attune from. Each spell has a stat card.
- The shrine menu's "Powers" entry becomes "Attune spells".
- The quick wheel.

## Non-goals

- New spells. Selling spells (Pacha). Co-op specifics beyond the sim rules holding per player.
- Spell boosters (upgrading a spell's stats): raised by the owner, then set aside.
