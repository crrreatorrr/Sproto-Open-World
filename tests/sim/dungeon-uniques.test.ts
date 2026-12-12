import { beforeAll, describe, expect, it } from 'vitest';
import { getDungeon } from '../../src/content/dungeons/catalog';
import { SANDBOX } from '../../src/content/sandbox';
import { kill } from '../../src/sim/combat/hits';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { ctxOf } from './m1bHelpers';
import { tick1 } from './m3Helpers';

/**
 * BOSS-12: L08's boss is the real Glowie, and killing it wrote its bare def id (`glowie`) into
 * `world.killedUniques`, which the dungeon's return save carries to the overworld. A dungeon's squad is
 * played again on every visit: none of it is a unique.
 */

beforeAll(async () => {
  await initPhysics();
});

describe('a dungeon boss is not a unique (BOSS-12)', () => {
  it("killing L08's Glowie leaves the world's killed uniques as they were", () => {
    const w = new SimWorld(SANDBOX, 1);
    w.spawnPlayer(0);
    w.startDungeon('L08');
    for (let i = 0; i < 3; i++) tick1(w);
    const p = w.playerEntity(0)!;
    const enc = getDungeon('L08').encounters.find((e) => e.boss)!;
    const before = new Set(w.entities.map((e) => e.id));
    w.teleportPlayer(0, { x: enc.triggerPos[0], y: enc.triggerPos[1] + 0.1, z: enc.triggerPos[2] });
    for (let i = 0; i < 3; i++) tick1(w);
    const squad = w.entities.filter((e) => !before.has(e.id) && e.brain);
    const glowie = squad.find((e) => e.brain!.def === 'glowie');
    expect(glowie, 'the real Glowie is the boss').toBeDefined();
    for (const e of squad) {
      expect(e.brain!.unique, e.brain!.def).toBeUndefined();
      if (e.combat!.action?.kind !== 'dead') kill(ctxOf(w), e, p);
    }
    for (let i = 0; i < 5; i++) {
      p.vitals!.hp = p.vitals!.hpMax;
      tick1(w);
    }
    expect(glowie!.combat!.action?.kind).toBe('dead');
    expect(w.world.killedUniques).toEqual([]);
    w.dispose();
  });
});
