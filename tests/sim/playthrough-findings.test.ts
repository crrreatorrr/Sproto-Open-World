import { describe, expect, it } from 'vitest';
import { WIZARD } from '../../src/content/packs/pacha/wizard';
import { converse, newGame, prog } from './playthroughHelpers';

/**
 * What the whole-game playthrough (tests/sim/playthroughStory.ts) turned up on the way, each pinned
 * on its own so it can be fixed and checked without the two-minute run. A finding still open is an
 * `it.fails` naming it; once its fix is on main it becomes a plain `it`.
 */
describe('the playthrough’s findings', () => {
  // PLAY-001 (fixed in #130): the Grand Wizard's "The Unsung is under way" line (`unsung_busy`) came
  // ahead of the Lucid Hunts' turn-ins (`h1_done`–`h3_done`) in his entry rules
  // (src/content/packs/pacha/wizard.ts), so a hunt's trophy could not be handed in until the Unsung
  // was beaten. The turn-ins now come before every busy line.
  it('PLAY-001: a hunt trophy is handed in while The Unsung is under way', async () => {
    const w = await newGame('wizard');
    const p = prog(w);
    for (const q of ['q_wake_up', 'q_deep_door', 'q_waking_in_pacha', 'q_ropes_of_magic']) p.quests[q] = { status: 'complete', step: 9, progress: [] };
    p.quests.q_lucid_hunts = { status: 'active', step: 1, progress: [0, 0] };
    p.inventory.itm_tyrants_quill = 1;
    p.quests.q_the_unsung = { status: 'active', step: 0, progress: [0] };
    const heard = converse(w, WIZARD);
    expect(heard[0], `the Wizard opens with ${heard[0]}`).toBe('h2_done');
    expect(p.quests.q_lucid_hunts.step).toBe(2);
    w.dispose();
  }, 120_000);
});
