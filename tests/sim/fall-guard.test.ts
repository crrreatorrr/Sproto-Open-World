import { describe, expect, it } from 'vitest';
import { MOVE } from '../../src/content/tuning';
import { SANDBOX } from '../../src/content/sandbox';
import type { Entity } from '../../src/sim/entity';
import { BTN, combatWorld, press, step, stepN, teleport } from './combatHelpers';
import { alive } from './m4Helpers';

// ENM-08: `fallGuard` sent everything that fell out of the world to the player's spawn point: an
// enemy knocked off the edge turned up beside the Shrine of First Light.

const BELOW = { x: 30, y: MOVE.killY - 5, z: 30 };

describe('falling out of the world', () => {
  it('an enemy goes back to its own home, not to the player\'s spawn', async () => {
    const { w } = await combatWorld({ pos: { x: 0, y: 0, z: 0 }, level: { ...SANDBOX, enemies: [] } });
    const home = { x: -20, y: 0, z: 40 };
    const g = w.spawnEnemy('grunt', home, 0);
    teleport(w, g, BELOW);
    step(w);
    expect(Math.hypot(g.tf.pos.x - home.x, g.tf.pos.z - home.z)).toBeLessThan(0.5);
    expect(g.tf.pos.y).toBeGreaterThan(MOVE.killY);
    w.dispose();
  });

  it('a player still goes back to the spawn point', async () => {
    const { w, p } = await combatWorld({ pos: { x: 12, y: 0, z: 12 }, level: { ...SANDBOX, enemies: [] } });
    teleport(w, p, BELOW);
    step(w);
    const [x, , z] = SANDBOX.spawn.pos;
    expect(Math.hypot(p.tf.pos.x - x, p.tf.pos.z - z)).toBeLessThan(0.5);
    w.dispose();
  });

  it('a loose projectile or pickup that falls is gone, not dropped at the spawn', async () => {
    const { w, p } = await combatWorld({ pos: { x: 0, y: 0, z: 0 }, level: { ...SANDBOX, enemies: [] } });
    // A Bolt in flight.
    step(w, press(BTN.spell1));
    let bolt: Entity | undefined;
    for (let i = 0; i < 30 && !bolt; i++) {
      step(w);
      bolt = w.entities.find((e) => e.projectile && e.projectile.owner === p.id);
    }
    expect(bolt).toBeDefined();
    bolt!.tf.pos = { ...BELOW };
    step(w);
    expect(w.get(bolt!.id)).toBeUndefined();

    // What a kill drops.
    const g = w.spawnEnemy('grunt', { x: 0, y: 0, z: 25 }, 0);
    g.vitals!.hp = 0.001;
    g.statuses = { burn: { ticks: 10, perTick: 1, source: p.id } };
    teleport(w, p, { x: 0, y: 0, z: 22 });
    for (let i = 0; i < 5 && alive(g); i++) step(w);
    teleport(w, p, { x: 0, y: 0, z: 0 });
    const loot = w.entities.filter((e) => e.pickup);
    expect(loot.length).toBeGreaterThan(0);
    for (const e of loot) e.tf.pos = { ...BELOW };
    stepN(w, 1);
    for (const e of loot) expect(w.get(e.id), `pickup ${e.pickup!.kind}`).toBeUndefined();
    w.dispose();
  });
});
