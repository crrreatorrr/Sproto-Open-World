import { describe, expect, it } from 'vitest';
import { SANDBOX } from '../../src/content/sandbox';
import type { Entity } from '../../src/sim/entity';
import { combatWorld, idle, step } from './combatHelpers';

// ENM-13: the sim's cost grew with the square of the enemies engaged on one player. Each enemy's
// token check (brain.ts tokensInUse, several a tick) and its target pick scanned every entity in the
// world, so N enemies cost N × (every entity) a tick: 16 ms a tick with 80 engaged on the live map.
// Wall-clock is noisy (CI, a shared machine), so this counts the work: reads of the entity list.

/** Wrap the world's entity list (kept in place: SimWorld splices and pushes it) to count element reads. */
function counted(entities: Entity[]): { list: Entity[]; reads: () => number } {
  let n = 0;
  const list = new Proxy(entities, {
    get(t, k, r) {
      if (typeof k === 'string' && k.length && k.charCodeAt(0) >= 48 && k.charCodeAt(0) <= 57) n++;
      return Reflect.get(t, k, r);
    },
  });
  return { list, reads: () => n };
}

/** Entity-list reads in one tick with `n` enemies engaged on the player, among `crowd` bystanders. */
async function readsPerTick(n: number, crowd: number): Promise<{ reads: number; engaged: number }> {
  const { w, p } = await combatWorld({ level: { ...SANDBOX, enemies: [], shapes: [] } });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 3 + (i % 5) * 1.5;
    w.spawnEnemy(i % 3 === 0 ? 'slinger' : 'grunt', { x: Math.sin(a) * r, y: 0, z: Math.cos(a) * r }, a + Math.PI);
  }
  // Far-off enemies that never engage: the rest of a live map's brains.
  for (let i = 0; i < crowd; i++) w.spawnEnemy('dummy_passive', { x: -90 + (i % 30) * 6, y: 0, z: 80 + Math.floor(i / 30) * 4 }, 0);
  for (let i = 0; i < 90; i++) {
    p.vitals!.hp = p.vitals!.hpMax;
    step(w, idle());
  }
  const engaged = w.entities.filter((e) => e.brain?.state === 'engage').length;
  const c = counted(w.entities);
  (w as { entities: Entity[] }).entities = c.list;
  const ticks = 30;
  for (let i = 0; i < ticks; i++) {
    p.vitals!.hp = p.vitals!.hpMax;
    step(w, idle());
  }
  w.dispose();
  return { reads: c.reads() / ticks, engaged };
}

describe('the cost of a crowd engaged on one player', () => {
  it('each engaged enemy costs the same however big the world is, not a scan of it', async () => {
    const CROWD = 600;
    const none = await readsPerTick(0, CROWD);
    const busy = await readsPerTick(80, CROWD);
    expect(busy.engaged).toBeGreaterThanOrEqual(72);
    // The world's own passes over its list (every system, once a tick) grow by one read each per
    // enemy added: some tens. Scanning the world for each token check and target pick is thousands.
    const perEnemy = (busy.reads - none.reads) / 80;
    const world = 80 + CROWD + 1;
    expect(perEnemy, `${none.reads.toFixed(0)} → ${busy.reads.toFixed(0)} reads a tick`).toBeLessThan(world / 4);
  }, 60000);
});
