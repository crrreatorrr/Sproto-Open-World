import { describe, expect, it } from 'vitest';
import type { ClassId } from '../../src/content/classes';
import { DIALOGUE } from '../../src/content/dialogue';
import { QUESTS, type QuestStep } from '../../src/content/quests';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import type { WorldState } from '../../src/sim/entity';
import { checkAll, newProgress } from '../../src/sim/systems/rpg';

/**
 * The quest QA pass's content findings (docs/qa/2026-12-11-gameplay-qa-quests.md). For dialogue:
 * which line a character opens on in a given state (the entry rules run top to bottom and the first
 * that holds wins).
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

// QST-08: each busy line matched every step of its quest, so it still talked about the step just done.
describe('busy lines follow the step', () => {
  const pest = { q_wake_up: done, q_pest_control: done, q_watchtower: done, q_thornwood: done };

  it("Elder Pepe: the dummies, then the chest beside them", () => {
    expect(opens('elder_pepe', { q_wake_up: at(0) })).toBe('busy');
    expect(opens('elder_pepe', { q_wake_up: at(1) })).toBe('busy');
    expect(opens('elder_pepe', { q_wake_up: at(2) })).toBe('chest_busy');
    expect(DIALOGUE.elder_pepe.nodes.chest_busy.text).toMatch(/chest/);
  });

  it('Captain Agent: Scrapjaw, then the Elder', () => {
    for (const step of [0, 1, 2]) expect(opens('captain_agent', { ...pest, q_scrapjaw: at(step) })).toBe('scrapjaw_busy');
    expect(opens('captain_agent', { ...pest, q_scrapjaw: at(3) })).toBe('scrapjaw_tell');
    expect(DIALOGUE.captain_agent.nodes.scrapjaw_tell.text).toMatch(/Elder/);
  });

  it('Miller Pepe: Big Coin, then the lever', () => {
    expect(opens('miller_pepe', { q_mill: at(0) })).toBe('busy');
    expect(opens('miller_pepe', { q_mill: at(1) })).toBe('busy');
    expect(opens('miller_pepe', { q_mill: at(2) })).toBe('lever_busy');
    expect(DIALOGUE.miller_pepe.nodes.lever_busy.text).toMatch(/lever/);
  });
});

// QST-09 and QST-10: a gun class (the Soldier, Pepe) was told about a staff it never got, and given
// no hint that a gun can't block.
describe('the gun classes hear about guns', () => {
  it("QST-09: Collector Pepe names the Raygun a gun class gets, and the Moonward staff a staff class gets", () => {
    const back = { q_relics: at(1) };
    expect(opens('collector_pepe', back, 'wizard')).toBe('relics_done');
    expect(opens('collector_pepe', back, 'pepe_warrior')).toBe('relics_done');
    for (const cls of ['soldier', 'pepe'] as const) expect(opens('collector_pepe', back, cls), cls).toBe('relics_done_gun');
    const gun = DIALOGUE.collector_pepe.nodes.relics_done_gun;
    expect(gun.text).toMatch(/Raygun/);
    expect(gun.text).not.toMatch(/staff/i);
    // Both go on to the lantern, which is what the quest's turn-in waits for.
    expect(gun.next).toBe('relics_lantern');
    expect(DIALOGUE.collector_pepe.nodes.relics_done.next).toBe('relics_lantern');
  });

  it("QST-10: Captain Agent's parry tip tells a gun class to take up the staff", () => {
    const drill = { q_wake_up: done, q_pest_control: done, q_watchtower: at(0) };
    expect(opens('captain_agent', drill, 'wizard')).toBe('parry_tip');
    expect(opens('captain_agent', drill, 'soldier')).toBe('parry_tip_gun');
    expect(DIALOGUE.captain_agent.nodes.parry_tip_gun.text).toMatch(/staff/i);
  });
});

describe('dream steps (QST-04)', () => {
  const layers = new Map<string, string>();
  for (const key of ['npcs', 'shrines', 'chests', 'objects', 'enemies', 'portals'] as const) {
    for (const pl of WORLD_CONTENT[key] as { id: string; layer?: string }[]) if (pl.layer) layers.set(pl.id, pl.layer);
  }
  const places = (s: QuestStep) => [
    ...s.objectives.map((o) => (o.kind === 'interact' ? o.object : o.kind === 'talk' ? o.npc : o.kind === 'reach' ? o.trigger : o.kind === 'sleep' ? o.shrine : '')),
    s.marker ?? '',
  ].filter(Boolean);
  const steps = Object.values(QUESTS).flatMap((q) => q.steps.map((s) => [`${q.id}.${s.id}`, s] as const));

  it('every step that sends you to a place only a dream has is marked as a dream step (a clue step says so itself)', () => {
    const missing = steps.filter(([, s]) => !s.clue && !s.dream && places(s).some((id) => layers.get(id) === 'dream')).map(([id]) => id);
    expect(missing).toEqual([]);
  });

  it('a dream step sends you nowhere that is gone in a dream, and is no sleep step itself', () => {
    for (const [id, s] of steps.filter(([, x]) => x.dream)) {
      expect(places(s).filter((pl) => layers.get(pl) === 'waking'), id).toEqual([]);
      expect(s.objectives.some((o) => o.kind === 'sleep'), id).toBe(false);
    }
  });

  it("The First Dream, Holding On, Beyond the Plane and The Deep Door's dream steps are all marked", () => {
    const dream = steps.filter(([, s]) => s.dream).map(([id]) => id);
    expect(dream).toEqual(expect.arrayContaining([
      'q_first_dream.signpost', 'q_first_dream.signs', 'q_first_dream.page',
      'q_holding_on.anchors', 'q_holding_on.shard', 'q_holding_on.voice',
      'q_beyond_the_plane.stairs', 'q_beyond_the_plane.seed', 'q_deep_door.gate',
    ]));
  });
});

describe('step text says what counts', () => {
  // QST-05: the three signs are 673 m apart, more than one dream's Lucidity covers on foot.
  it('The First Dream says each sign found stays found, and any shrine takes you back in', () => {
    const signs = QUESTS.q_first_dream.steps.find((s) => s.id === 'signs')!;
    expect(signs.text).toMatch(/stays found/);
    expect(signs.text).toMatch(/any shrine/);
  });

  // QST-06: a shrine step counts when the shrine is touched (its menu opens), before Rest is chosen.
  it('a step done by touching a shrine never asks you to rest there', () => {
    const shrines = new Set(WORLD_CONTENT.shrines.map((s) => s.id));
    const touch = Object.values(QUESTS).flatMap((q) =>
      q.steps.filter((s) => s.objectives.some((o) => o.kind === 'interact' && shrines.has(o.object))).map((s) => [`${q.id}.${s.id}`, s.text] as const));
    expect(touch.length).toBeGreaterThanOrEqual(3);
    for (const [id, text] of touch) expect(text, id).not.toMatch(/\brest\b/i);
  });
});

