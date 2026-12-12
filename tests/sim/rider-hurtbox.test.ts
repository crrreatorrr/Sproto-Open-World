import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENEMIES, type EnemyDef } from '../../src/content/enemies';
import { MOUNT } from '../../src/content/mounts';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { SimWorld } from '../../src/sim/SimWorld';
import { forceEnemyAttack, step, stepN } from './combatHelpers';
import { interact } from './m3Helpers';
import { flatSproutvale, standAt } from './m4Helpers';

// ENM-05 (the hurtbox half): a mounted player was hit on the capsule left on the ground. A Grunt's
// swipe (its top 1.35 m up) landed on the legs inside the bull while the rider sat up on its back,
// and a blow at the rider's height passed over them.

/** A Grunt whose swipe lands at the height of the rider on the bull's back. */
const TALL = 'test_tall_swiper';
beforeAll(() => {
  const g = ENEMIES.grunt;
  const swipe = g.moves.find((m) => m.id === 'swipe')!;
  ENEMIES[TALL] = { ...g, id: TALL, moves: [{ ...swipe, hitbox: { ...swipe.hitbox, up: 3.0 } }] } as EnemyDef;
});
afterAll(() => {
  delete ENEMIES[TALL];
});

const bullOf = (w: SimWorld) => w.entities.find((e) => e.mount)!;

/** On foot, or up on the bull, at the bull's spot; and an enemy at its side facing the player. */
async function setUp(mounted: boolean, def: string): Promise<{ w: SimWorld; p: Entity; e: Entity }> {
  const { w, p } = await flatSproutvale();
  const bull = bullOf(w);
  standAt(w, bull.tf.pos.x - 2, bull.tf.pos.z, bull.tf.pos);
  if (mounted) {
    step(w, interact());
    stepN(w, MOUNT.mountTicks + 1);
    expect(p.riding?.state).toBe('riding');
  }
  // Just outside the bull's wide collider, at its side (on foot, the side away from the bull).
  const at = { x: p.tf.pos.x - MOUNT.rideRadius - 0.5, y: p.tf.pos.y, z: p.tf.pos.z };
  const e = w.spawnEnemy(def, at, -Math.PI / 2);
  e.tf.yaw = e.tf.prevYaw = Math.atan2(p.tf.pos.x - at.x, p.tf.pos.z - at.z);
  return { w, p, e };
}

/** Swing `move` once at the player, who stands still; returns whether it landed (hit, block or parry). */
function swingAt(w: SimWorld, p: Entity, e: Entity, move: string): boolean {
  forceEnemyAttack(e, move);
  const evs: SimEvent[] = [];
  for (let i = 0; i < 60; i++) {
    p.vitals!.hp = p.vitals!.hpMax;
    evs.push(...step(w));
  }
  return evs.some((x) => x.type === 'hit' && x.attacker === e.id && x.target === p.id);
}

describe('a rider\'s hurt volume', () => {
  it('a Grunt\'s low swipe lands on a player on foot', async () => {
    const { w, p, e } = await setUp(false, 'grunt');
    expect(swingAt(w, p, e, 'swipe')).toBe(true);
    w.dispose();
  });

  it('a Grunt\'s low swipe passes under a rider up on the bull\'s back', async () => {
    const { w, p, e } = await setUp(true, 'grunt');
    expect(swingAt(w, p, e, 'swipe')).toBe(false);
    w.dispose();
  });

  it('a blow at the rider\'s height lands on the rider, and passes over a player on foot', async () => {
    const up = await setUp(true, TALL);
    expect(swingAt(up.w, up.p, up.e, 'swipe')).toBe(true);
    up.w.dispose();
    const down = await setUp(false, TALL);
    expect(swingAt(down.w, down.p, down.e, 'swipe')).toBe(false);
    down.w.dispose();
  });

  it('a Slinger\'s shot still finds a rider (it aims at the rider, up on the bull)', async () => {
    const { w, p } = await setUp(true, 'grunt');
    const s = w.spawnEnemy('slinger', { x: p.tf.pos.x + 9, y: p.tf.pos.y, z: p.tf.pos.z }, 0);
    let hit = false;
    for (let i = 0; i < 60 * 8 && !hit; i++) {
      p.vitals!.hp = p.vitals!.hpMax;
      hit = step(w).some((x) => x.type === 'hit' && x.attacker === s.id && x.target === p.id);
    }
    expect(hit).toBe(true);
    w.dispose();
  });
});
