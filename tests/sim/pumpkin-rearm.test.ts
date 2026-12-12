import { describe, expect, it } from 'vitest';
import type { Entity } from '../../src/sim/entity';
import type { SimWorld } from '../../src/sim/SimWorld';
import { step, stepN } from './combatHelpers';
import { interact, standBy, ui } from './m3Helpers';
import { flatSproutvale } from './m4Helpers';

// ENM-12: a pumpkin carrier got its pumpkin back on every rest (SimWorld reset re-armed `carry`
// from `carryHome` unconditionally), so kill, rest and kill again farmed Stolen Pumpkins forever,
// long after Farmer Broccoli had his five.

const PUMPKIN = 'stolen_pumpkin';
const carriers = (w: SimWorld): Entity[] => w.entities.filter((e) => e.brain?.carryHome === PUMPKIN);

function rest(w: SimWorld): void {
  standBy(w, 'shrine_first_light');
  step(w, interact());
  step(w, ui([{ kind: 'rest' }]));
  stepN(w, 3);
}

/** Every carrier loses its pumpkin (knocked off or killed for it), then the player rests. */
function stripAndRest(w: SimWorld): number {
  for (const e of carriers(w)) e.brain!.carry = undefined;
  rest(w);
  return carriers(w).filter((e) => e.brain!.carry === PUMPKIN).length;
}

describe('pumpkin carriers after a rest', () => {
  it('carry again while Pumpkin Thieves still wants pumpkins', async () => {
    const { w, p } = await flatSproutvale();
    expect(carriers(w).length).toBeGreaterThan(0);
    // Not yet taken: the pumpkins are still out there to be found.
    expect(stripAndRest(w)).toBe(carriers(w).length);
    p.progress!.quests.q_pumpkins = { status: 'active', step: 0, progress: [2] };
    p.progress!.inventory[PUMPKIN] = 2;
    expect(stripAndRest(w)).toBe(carriers(w).length);
    w.dispose();
  });

  it('don\'t once the player holds the five, or the quest is done', async () => {
    const { w, p } = await flatSproutvale();
    p.progress!.quests.q_pumpkins = { status: 'active', step: 0, progress: [5] };
    p.progress!.inventory[PUMPKIN] = 5;
    expect(stripAndRest(w)).toBe(0);
    p.progress!.quests.q_pumpkins = { status: 'active', step: 1, progress: [0] };
    expect(stripAndRest(w)).toBe(0);
    p.progress!.quests.q_pumpkins = { status: 'complete', step: 1, progress: [1] };
    p.progress!.inventory[PUMPKIN] = 0;
    expect(stripAndRest(w)).toBe(0);
    w.dispose();
  });
});
