import { describe, expect, it } from 'vitest';
import { SANDBOX, type LevelDef } from '../../src/content/sandbox';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { SimWorld } from '../../src/sim/SimWorld';
import { combatWorld, step } from './combatHelpers';

// ENM-04: Lantern Moths on the Maple terrace lip, 2.7 m above the player, stood engaged for 25 s
// and more without ever attacking or giving up: one walking in for a step-in the ledge wouldn't let
// it make, one refusing its dive because the ground below was deeper than a walking step.

/** A terrace `top` m high whose lip runs along z = 4; the player stands below it at z = 1.5. */
const terrace = (top: number): LevelDef => ({ ...SANDBOX, enemies: [], shapes: [{ kind: 'box', pos: [0, top / 2, 10], half: [12, top / 2, 6] }] });

async function mothOnTheLip(top: number, seed = 1): Promise<{ w: SimWorld; p: Entity; e: Entity }> {
  const { w, p } = await combatWorld({ pos: { x: 0, y: 0, z: 1.5 }, level: terrace(top), seed });
  const e = w.spawnEnemy('lantern_moth', { x: 0, y: top + 0.05, z: 5.2 }, Math.PI);
  return { w, p, e };
}

/** Run `ticks` with the player standing still and immortal; returns every event. */
function run(w: SimWorld, p: Entity, ticks: number, each?: () => void): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    p.vitals!.hp = p.vitals!.hpMax;
    each?.();
    out.push(...step(w));
  }
  return out;
}

const telegraphs = (evs: readonly SimEvent[], e: Entity) => evs.filter((x) => x.type === 'telegraph' && x.entity === e.id);

describe('an enemy above a ledge', () => {
  it('drops a step-in the ledge won\'t let it make, and attacks from where it stands', async () => {
    const { w, p, e } = await mothOnTheLip(2.7);
    let forced = false;
    const evs = run(w, p, 60 * 4, () => {
      // It has rolled a step-in for its short Flutter (as moth 697 had): 1.6 m it can't walk.
      if (!forced && e.brain!.state === 'engage') {
        e.brain!.stepIn = 1.6;
        forced = true;
      }
    });
    expect(forced).toBe(true);
    expect(telegraphs(evs, e).length, 'it attacked').toBeGreaterThan(0);
    w.dispose();
  });

  it('dives down onto the player on the ground below a 2.7 m terrace', async () => {
    const { w, p, e } = await mothOnTheLip(2.7);
    const evs = run(w, p, 60 * 4, () => {
      if (e.brain!.state === 'engage' && e.brain!.stepIn === undefined) e.brain!.stepIn = 0;
    });
    expect(telegraphs(evs, e).map((x) => x.type === 'telegraph' && x.move)).toContain('dive');
    // And it came down to fight.
    expect(e.tf.pos.y).toBeLessThan(1);
    w.dispose();
  });

  it('above a drop too deep to leap, gives up within about 5 s and goes home, letting go of the player', async () => {
    const { w, p, e } = await mothOnTheLip(8);
    let engagedAt = -1;
    let leashedAt = -1;
    run(w, p, 60 * 10, () => {
      if (engagedAt < 0 && e.brain!.state === 'engage') engagedAt = w.now;
      if (engagedAt >= 0 && leashedAt < 0 && e.brain!.state === 'leash') leashedAt = w.now;
    });
    expect(engagedAt).toBeGreaterThanOrEqual(0);
    expect(leashedAt, 'it gave up').toBeGreaterThan(engagedAt);
    expect((leashedAt - engagedAt) / 60).toBeLessThan(6);
    w.dispose();
  });

  it('never stands engaged on the lip for long without attacking or giving up (several seeds)', async () => {
    for (const seed of [1, 2, 3, 4]) {
      const { w, p, e } = await mothOnTheLip(2.7, seed);
      let idle = 0, worst = 0;
      run(w, p, 60 * 20, () => {
        const busy = e.combat!.action !== null || e.brain!.state !== 'engage';
        idle = busy ? 0 : idle + 1;
        worst = Math.max(worst, idle);
      });
      expect(worst / 60, `seed ${seed}`).toBeLessThan(6);
      w.dispose();
    }
  });
});
