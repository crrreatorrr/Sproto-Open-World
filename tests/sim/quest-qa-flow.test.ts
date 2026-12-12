import { describe, expect, it } from 'vitest';
import { WIZARD } from '../../src/content/packs/pacha/wizard';
import { converse, has, newGame, playQuest, prog, statusOf, wear } from './playthroughHelpers';

/**
 * The quest QA pass (docs/qa/2026-12-11-gameplay-qa-quests.md): a quest flow that the whole-game
 * playthrough never walks, because it takes the quests in their usual order.
 */
describe('quest flows out of the usual order', () => {
  // QST-01: with The Unsung under way, the Grand Wizard opened on its busy line and its hub had no way
  // to The Wizard's Gifts, so the Gifts (and Lost Pages after them) waited for the Unsung's end.
  it('QST-01: The Wizard’s Gifts are offered, played and handed in while The Unsung is under way', async () => {
    const w = await newGame('wizard');
    const p = prog(w);
    for (const q of ['q_wake_up', 'q_deep_door', 'q_waking_in_pacha', 'q_ropes_of_magic', 'q_trial_embers', 'q_trial_frost', 'q_trial_storms', 'q_trial_bells']) {
      p.quests[q] = { status: 'complete', step: 9, progress: [] };
    }
    for (const v of ['embers', 'frost', 'storms', 'bells', 'unsung']) w.world.flags[`wiz.heard.${v}`] = 1;
    p.quests.q_the_unsung = { status: 'active', step: 0, progress: [0] };
    expect(statusOf(w, 'q_wizards_gifts')).toBeUndefined();

    converse(w, WIZARD, { start: 'q_wizards_gifts' });
    expect(statusOf(w, 'q_wizards_gifts')).toBe('active');
    // The offer goes straight on to the Eye: the first step is done in the same talk.
    expect(has(w, 'charm_seers_eye')).toBe(true);
    wear(w, 'charm_seers_eye');
    await playQuest(w, 'q_wizards_gifts');
    expect(statusOf(w, 'q_wizards_gifts')).toBe('complete');
    expect(has(w, 'starlit_map')).toBe(true);
    // The Unsung is where it was.
    expect(p.quests.q_the_unsung).toMatchObject({ status: 'active', step: 0 });
    w.dispose();
  }, 180_000);

  // QST-02: Pip's Echo's first step is a talk with Pip, but his own quests' lines (Pip's Purse under
  // way, Sticky Feathers on offer) came first, and the step could not be done.
  it("QST-02: Pip hears about his Echo while Pip's Purse is under way", async () => {
    const w = await newGame('wizard');
    const p = prog(w);
    for (const q of ['q_wake_up', 'q_deep_door', 'q_bellmere_silent_bell', 'q_bellmere_sticky_feathers']) p.quests[q] = { status: 'complete', step: 9, progress: [] };
    p.quests.q_bellmere_pips_purse = { status: 'active', step: 0, progress: [0, 0] };
    p.quests.q_pips_echo = { status: 'active', step: 0, progress: [0] };
    const heard = converse(w, 'pip');
    expect(heard[0], `Pip opens with ${heard[0]}`).toBe('pe_pip');
    expect(p.quests.q_pips_echo.step).toBe(1);
    // Then his own line again.
    expect(converse(w, 'pip')[0]).toBe('purse_busy');
    w.dispose();
  }, 120_000);
});
