import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/content/enemies';
import { SANDBOX } from '../../src/content/sandbox';
import { TICK_HZ } from '../../src/content/tuning';
import { idleInput } from '../../src/sim/commands';
import { combatWorld, step, teleport } from './combatHelpers';

/**
 * BOSS-01, BOSS-02: a boss with a player standing anywhere from its body out to where it stops
 * walking (`CLOSE_ENOUGH × size`) keeps attacking. Glowie, Broccoli Head, Hex Sahil, Blue Monster
 * and Mega Tinubu froze for good once their one close move had gone twice running, and the Sproto
 * Beast parked in its 6.0–7.75 m gap with nothing in reach.
 */

/** An empty yard: nothing in the way of a boss. */
const YARD = { ...SANDBOX, enemies: [], shapes: [], ground: { size: 400, color: 0 } };
/** boss.ts's `CLOSE_ENOUGH`: it walks up to this × its size, then stops. */
const CLOSE_ENOUGH = 3.8;
/** Every boss that fights on foot (the Drake flies its own fight). */
const FOOT_BOSSES = Object.values(ENEMIES).filter((d) => d.boss && !d.drake).map((d) => d.id);
/** How long the player stands at each spot. */
const HOLD = 12 * TICK_HZ;
/** The longest a boss may go without starting an attack. */
const MAX_QUIET = 5 * TICK_HZ;

describe('a hugged boss keeps fighting (BOSS-01, BOSS-02)', () => {
  it.each(FOOT_BOSSES)('%s: a player held at any gap up to where it stops walking sees an attack every few seconds, in every phase', async (id) => {
    const def = ENEMIES[id];
    const cfg = def.boss!;
    const close = CLOSE_ENOUGH * (def.size ?? 1);
    const failures: string[] = [];
    for (const phase of [1, 2, 3] as const) {
      const { w, p } = await combatWorld({ level: YARD, pos: { x: 0, y: 0, z: 9 } });
      if (cfg.wakeFlag) w.world.flags[cfg.wakeFlag] = 1;
      const boss = w.spawnEnemy(id, { x: 0, y: 0, z: 0 }, 0);
      const tick = () => {
        p.vitals!.hp = p.vitals!.hpMax;
        return step(w, idleInput(p.tf.yaw));
      };
      for (let i = 0; i < 900 && boss.boss!.state !== 'fight'; i++) tick();
      expect(boss.boss!.state, `${id}: the fight starts`).toBe('fight');
      // Straight into the phase, without the roar and its rocks; no adds to shove the player about.
      boss.vitals!.hp = phase === 1 ? boss.vitals!.hpMax : boss.vitals!.hpMax * (phase === 2 ? cfg.phase2 : cfg.phase3) - 1;
      boss.boss!.phase = phase;
      boss.boss!.summoned = true;
      const pr = p.body?.radius ?? 0.35;
      const br = boss.body?.radius ?? 1;
      for (let gap = br + 0.1; gap <= close + 1e-6; gap += 0.4) {
        // The player stands still on one spot, `gap` from the boss as it is now.
        const dx = p.tf.pos.x - boss.tf.pos.x, dz = p.tf.pos.z - boss.tf.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        const spot = { x: boss.tf.pos.x + (dx / d) * (gap + pr), y: 0, z: boss.tf.pos.z + (dz / d) * (gap + pr) };
        teleport(w, p, spot);
        let quiet = 0, worst = 0;
        for (let i = 0; i < HOLD; i++) {
          if (Math.hypot(p.tf.pos.x - spot.x, p.tf.pos.z - spot.z) > 0.3) teleport(w, p, spot);
          const started = tick().some((e) => e.type === 'telegraph' && e.entity === boss.id && e.move !== cfg.roar);
          quiet = started ? 0 : quiet + 1;
          worst = Math.max(worst, quiet);
        }
        if (worst > MAX_QUIET) failures.push(`phase ${phase} gap ${gap.toFixed(1)} m: ${(worst / TICK_HZ).toFixed(1)} s without an attack (recent ${boss.brain!.recent.join(',')})`);
      }
      w.dispose();
    }
    expect(failures).toEqual([]);
  }, 300_000);
});
