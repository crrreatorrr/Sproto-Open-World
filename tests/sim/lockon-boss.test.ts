import { describe, expect, it } from 'vitest';
import { LOCK } from '../../src/content/combat';
import { BTN, combatWorld, press, step, stepN } from './combatHelpers';
import { bossWorld, startFight, tickAlive } from './bossHelpers';

/**
 * CAM-11: Scrapjaw's lock dropped while the player circled him, behind the arena's rock spires. Line
 * of sight was one ray chest to chest, so a rock up to a giant's waist hid all of him, and the lock
 * broke a second later even inside the sealed arena.
 */

describe('lock-on and tall bodies', () => {
  it('a tall body is seen over a wall that hides its chest, not only chest to chest', async () => {
    const { w, p } = await combatWorld();
    const tall = w.spawnEnemy('dummy_passive', { x: 0, y: 0, z: 8 }, Math.PI);
    tall.body = { ...tall.body!, height: 6 };
    // 2.5 m high across the way at z 4: the chest-to-chest ray meets it at about 2.1 m, a ray to the
    // upper body clears it.
    w.physics.addBarrier(9001, { x: 0, y: 1.25, z: 4 }, [3, 1.25, 0.1], 0);
    w.physics.step();
    step(w, press(BTN.lock));
    expect(p.combat!.lock).toBe(tall.id);
    w.dispose();
  });

  it('a body the player\'s size behind the same wall stays hidden', async () => {
    const { w, p } = await combatWorld();
    w.spawnEnemy('dummy_passive', { x: 0, y: 0, z: 8 }, Math.PI);
    w.physics.addBarrier(9001, { x: 0, y: 1.25, z: 4 }, [3, 1.25, 0.1], 0);
    w.physics.step();
    step(w, press(BTN.lock));
    expect(p.combat!.lock).toBeNull();
    w.dispose();
  });
});

describe('lock-on in a sealed boss arena', () => {
  it('holds on the boss out of sight behind the arena\'s rocks for as long as the fight goes on', async () => {
    const { w, p, boss } = await bossWorld('scrapjaw');
    startFight(w, p, boss);
    const yaw = Math.atan2(boss.tf.pos.x - p.tf.pos.x, boss.tf.pos.z - p.tf.pos.z);
    p.vitals!.hp = p.vitals!.hpMax;
    step(w, press(BTN.lock, { camYaw: yaw }));
    expect(p.combat!.lock).toBe(boss.id);
    // Walls all round the player, higher than the boss: wherever he goes he is out of sight.
    const { x, y, z } = p.tf.pos;
    w.physics.addBarrier(9001, { x: x + 1.2, y, z }, [0.1, 20, 1.4], 0);
    w.physics.addBarrier(9002, { x: x - 1.2, y, z }, [0.1, 20, 1.4], 0);
    w.physics.addBarrier(9003, { x, y, z: z + 1.2 }, [1.4, 20, 0.1], 0);
    w.physics.addBarrier(9004, { x, y, z: z - 1.2 }, [1.4, 20, 0.1], 0);
    w.physics.step();
    for (let i = 0; i < LOCK.losGraceTicks * 3; i++) tickAlive(w, p);
    expect(boss.boss!.state).toBe('fight');
    expect(p.combat!.lock).toBe(boss.id);
    w.dispose();
  }, 30000);

  it('outside a fight the same walls still break it', async () => {
    const { w, p } = await combatWorld();
    const tall = w.spawnEnemy('dummy_passive', { x: 0, y: 0, z: 6 }, Math.PI);
    step(w, press(BTN.lock));
    expect(p.combat!.lock).toBe(tall.id);
    for (const [id, dx, dz, hx, hz] of [[9001, 1.2, 0, 0.1, 1.4], [9002, -1.2, 0, 0.1, 1.4], [9003, 0, 1.2, 1.4, 0.1], [9004, 0, -1.2, 1.4, 0.1]] as const) {
      w.physics.addBarrier(id, { x: p.tf.pos.x + dx, y: 0, z: p.tf.pos.z + dz }, [hx, 20, hz], 0);
    }
    w.physics.step();
    stepN(w, LOCK.losGraceTicks + 2);
    expect(p.combat!.lock).toBeNull();
    w.dispose();
  });
});
