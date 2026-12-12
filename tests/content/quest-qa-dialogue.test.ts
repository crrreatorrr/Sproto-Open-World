import { describe, expect, it } from 'vitest';
import type { ClassId } from '../../src/content/classes';
import { DIALOGUE } from '../../src/content/dialogue';
import type { WorldState } from '../../src/sim/entity';
import { checkAll, newProgress } from '../../src/sim/systems/rpg';

/**
 * The quest QA pass's dialogue findings (docs/qa/2026-12-11-gameplay-qa-quests.md): which line a
 * character opens on in a given state. The entry rules run top to bottom and the first that holds wins.
 */
type Quests = Record<string, { status: 'active' | 'complete'; step?: number }>;

function state(quests: Quests, cls: ClassId = 'wizard') {
  const p = newProgress([], cls);
  p.level = 30;
  for (const [id, q] of Object.entries(quests)) p.quests[id] = { status: q.status, step: q.step ?? 9, progress: [] };
  const world = { flags: {} as Record<string, number> } as unknown as WorldState;
  return { p, world };
}
const opens = (npc: string, quests: Quests, cls?: ClassId) => {
  const { p, world } = state(quests, cls);
  return DIALOGUE[npc].entry.find((r) => checkAll(r.if, p, world))?.node;
};
const done = { status: 'complete' } as const;
const at = (step: number) => ({ status: 'active', step }) as const;

describe("Pip's Echo's talk with Pip (QST-02)", () => {
  const echo = { q_wake_up: done, q_deep_door: done, q_pips_echo: at(0) };

  it("comes before Pip's own offers and busy lines", () => {
    // Sticky Feathers on offer.
    expect(opens('pip', { ...echo, q_bellmere_silent_bell: done })).toBe('pe_pip');
    // Sticky Feathers under way, before the clapper is back.
    expect(opens('pip', { ...echo, q_bellmere_silent_bell: done, q_bellmere_sticky_feathers: at(1) })).toBe('pe_pip');
    // Pip's Purse under way.
    expect(opens('pip', { ...echo, q_bellmere_silent_bell: done, q_bellmere_sticky_feathers: done, q_bellmere_pips_purse: at(0) })).toBe('pe_pip');
    // The Silent Bell before its Pip step.
    expect(opens('pip', { ...echo, q_bellmere_silent_bell: at(1) })).toBe('pe_pip');
  });

  it('waits only for the talks his own quests need: the clapper handed back, and the birds he saw', () => {
    expect(opens('pip', { ...echo, q_bellmere_silent_bell: done, q_bellmere_sticky_feathers: at(2) })).toBe('clapper_back');
    expect(opens('pip', { ...echo, q_bellmere_silent_bell: at(2) })).toBe('saw_birds');
  });
});
