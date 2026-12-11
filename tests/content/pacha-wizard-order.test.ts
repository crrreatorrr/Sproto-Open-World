import { describe, expect, it } from 'vitest';
import { DIALOGUE } from '../../src/content/dialogue';
import { registerExpansion } from '../../src/content/expansionRegistry';
import type { WorldState } from '../../src/sim/entity';
import { checkAll, checkCondition, newProgress } from '../../src/sim/systems/rpg';

/**
 * The Grand Wizard's talk order (final QA, 2026-12-11). Most players reach Pacha with the four
 * regional verses already sung. His reaction to each verse pitches its trial, so it must wait until
 * that trial can be taken: before the fix, a player arriving with the verses heard four pitches that
 * ended on "Back." before the Ropes of Magic were offered at all.
 */
registerExpansion();
const VERSES = ['embers', 'frost', 'storms', 'bells'] as const;
const RANK = { embers: 2, frost: 3, storms: 4, bells: 5 } as const;

function player(opts: { ropes: boolean; rank: number; verses: readonly string[]; heard?: readonly string[] }) {
  const p = newProgress([], 'wizard');
  p.level = 22;
  for (const q of ['q_wake_up', 'q_pest_control', 'q_restless_nights', 'q_first_dream', 'q_holding_on', 'q_beyond_the_plane', 'q_deep_door', 'q_waking_in_pacha']) {
    p.quests[q] = { status: 'complete', step: 9, progress: [] };
  }
  if (opts.ropes) p.quests.q_ropes_of_magic = { status: 'complete', step: 9, progress: [] };
  const world = { flags: { 'act1.done': 1 } as Record<string, number> } as unknown as WorldState;
  for (let r = 2; r <= opts.rank; r++) world.flags[`mastery.${r}`] = 1;
  for (const v of opts.verses) world.flags[`verse.${v}`] = 1;
  for (const v of opts.heard ?? []) world.flags[`wiz.heard.${v}`] = 1;
  return { p, world };
}
const firstNode = ({ p, world }: ReturnType<typeof player>) => DIALOGUE.grand_wizard.entry.find((r) => checkAll(r.if, p, world))?.node;

describe("the Grand Wizard's talk order", () => {
  it('a player who arrives with all four verses is offered the Ropes of Magic first', () => {
    expect(firstNode(player({ ropes: false, rank: 1, verses: VERSES }))).toBe('ropes_offer');
  });

  it('after the lessons, the Verse of Embers comes first, then the Gifts; each later verse waits for its rank', () => {
    expect(firstNode(player({ ropes: true, rank: 2, verses: VERSES }))).toBe('verse_embers');
    expect(firstNode(player({ ropes: true, rank: 2, verses: VERSES, heard: ['embers'] }))).toBe('g_offer');
    expect(firstNode(player({ ropes: true, rank: 3, verses: VERSES, heard: ['embers'] }))).toBe('verse_frost');
    expect(firstNode(player({ ropes: true, rank: 5, verses: VERSES, heard: ['embers', 'frost', 'storms'] }))).toBe('verse_bells');
  });

  it('whenever he reacts to a verse, that trial can be taken there and then', () => {
    for (const ropes of [false, true]) {
      for (let rank = 1; rank <= 6; rank++) {
        for (let mask = 0; mask < 16; mask++) {
          const verses = VERSES.filter((_, i) => mask & (1 << i));
          const s = player({ ropes, rank, verses });
          const node = firstNode(s);
          const v = VERSES.find((x) => node === `verse_${x}`);
          if (!v) continue;
          expect(checkCondition({ quest: `q_trial_${v}`, status: 'available' }, s.p, s.world), `${node} at rank ${rank}`).toBe(true);
          expect(rank).toBeGreaterThanOrEqual(RANK[v]);
          // And the pitch ends on the offer: "I will take it on." is open in its second node.
          const take = DIALOGUE.grand_wizard.nodes[`trial_${v}2`].choices!.find((c) => c.text === 'I will take it on.')!;
          expect(checkAll(take.if, s.p, s.world), `${v}: I will take it on.`).toBe(true);
        }
      }
    }
  });

  // PLAY-001 (the playthrough test, 2026-12-11): with The Unsung under way, his busy line came first
  // and the Tyrant's Quill could not be handed in until the Unsung was beaten.
  it("a hunt's trophy is handed in while another of his quests is under way", () => {
    const HUNTS = [['itm_nightcap_spore', 'h1_done'], ['itm_tyrants_quill', 'h2_done'], ['itm_calfs_spark', 'h3_done']] as const;
    const underWay = [
      ...[0, 1, 2].map((step) => ['q_the_unsung', step] as const),
      ...[0, 1, 2, 3].map((step) => ['q_wizards_gifts', step] as const),
    ];
    HUNTS.forEach(([trophy, node], step) => {
      for (const [quest, at] of underWay) {
        const s = player({ ropes: true, rank: 6, verses: VERSES, heard: VERSES });
        s.p.quests.q_lucid_hunts = { status: 'active', step, progress: [] };
        s.p.quests[quest] = { status: 'active', step: at, progress: [] };
        s.p.inventory[trophy] = 1;
        expect(firstNode(s), `${quest} step ${at}, holding ${trophy}`).toBe(node);
      }
    });
  });
});
