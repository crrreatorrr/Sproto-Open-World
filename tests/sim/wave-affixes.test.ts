import { afterAll, describe, expect, it } from 'vitest';
import { CAMP_AFFIX_POOLS } from '../../src/content/packs/c4';
import { PEST_CAMP } from '../../src/content/packs/encounterTune';
import { step, stepN } from './combatHelpers';
import { interact, standBy, ui } from './m3Helpers';
import { campMembers, flatSproutvale } from './m4Helpers';

// ENM-10: a camp's later waves rolled their affixes one enemy at a time (SimWorld
// releasePendingWaves), skipping rollCampAffixes' champion rule: one Colossal per camp. Latent with
// today's pools, so the test gives the wave camp a pool that rolls Colossal.

const pool = CAMP_AFFIX_POOLS[PEST_CAMP];
afterAll(() => {
  CAMP_AFFIX_POOLS[PEST_CAMP] = pool;
});

describe('a wave camp\'s affixes', () => {
  it('keep one Colossal for the whole camp, the later wave included', async () => {
    CAMP_AFFIX_POOLS[PEST_CAMP] = ['colossal'];
    const { w } = await flatSproutvale();
    const colossal = () => campMembers(w, PEST_CAMP).filter((e) => e.brain!.affix === 'colossal');
    // Rest until this camp's roll comes up Colossal (half the generations leave a camp plain).
    for (let i = 0; i < 8 && colossal().length === 0; i++) {
      standBy(w, 'shrine_first_light');
      step(w, interact());
      step(w, ui([{ kind: 'rest' }]));
      stepN(w, 3);
    }
    expect(colossal()).toHaveLength(1);
    const wave = (n: number) => campMembers(w, PEST_CAMP).filter((e) => e.brain!.wave === n);
    for (const e of wave(1)) e.combat!.action = { kind: 'dead', t: 0 };
    step(w);
    expect(wave(2).length).toBeGreaterThan(0);
    expect(colossal(), 'one Colossal in the camp, not one per later-wave enemy').toHaveLength(1);
    w.dispose();
  }, 30000);
});
