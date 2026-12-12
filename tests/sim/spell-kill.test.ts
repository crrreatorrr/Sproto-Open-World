import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../../src/sim/events';
import { spellKill } from '../../src/sim/systems/mastery';
import { onKill } from '../../src/sim/systems/rpg';
import { combatWorld } from './combatHelpers';
import { rpgCtx } from './m3Helpers';

// ENM-07: Mastery counted a spell kill by the killing hit's move (systems/mastery.ts spellKill);
// the `when: 'spell'` drops (the seed-bearing Wisp's Thorn Seed) by any arcane hit on the enemy that
// tick. A staff kill after a Bolt the same tick, or a gun's arcane shock chain, dropped the seed.

const hit = (attacker: number, target: number, move: string, kind: 'physical' | 'arcane'): SimEvent => ({
  type: 'hit', attacker, target, move, damage: 9, kind, affinity: 'normal', crit: false, heavy: false,
  pos: { x: 0, y: 1, z: 0 }, hitstop: 0,
} as SimEvent);

async function seedDrops(hits: (p: number, e: number) => SimEvent[]): Promise<{ seed: boolean; mastery: boolean }> {
  const { w, p } = await combatWorld();
  const e = w.spawnEnemy('wisp_seeded', { x: 0, y: 0, z: 6 }, 0);
  const events = [...hits(p.id, e.id), { type: 'death', entity: e.id, killer: p.id } as SimEvent];
  const mastery = spellKill(events, events.length - 1);
  const ctx = rpgCtx(w, events);
  onKill(ctx, p, e);
  w.dispose();
  return { seed: ctx.spawned.some((s) => s.pickup.item === 'thorn_seed'), mastery };
}

describe('a spell kill means one thing', () => {
  it('a Bolt that lands the kill drops the seed, and counts for Mastery', async () => {
    expect(await seedDrops((p, e) => [hit(p, e, 'bolt', 'arcane')])).toEqual({ seed: true, mastery: true });
  });

  it('a staff swing that lands the kill after a Bolt the same tick is not a spell kill', async () => {
    expect(await seedDrops((p, e) => [hit(p, e, 'bolt', 'arcane'), hit(p, e, 'light1', 'physical')])).toEqual({ seed: false, mastery: false });
  });

  it('a gun\'s arcane shock chain is not a spell', async () => {
    expect(await seedDrops((p, e) => [hit(p, e, 'gun_shock_chain', 'arcane')])).toEqual({ seed: false, mastery: false });
  });

  it('a kill landed by someone else\'s spell is not the killer\'s spell kill', async () => {
    expect(await seedDrops((p, e) => [hit(p, e, 'light1', 'physical'), hit(999, e, 'bolt', 'arcane')])).toEqual({ seed: false, mastery: false });
  });
});
