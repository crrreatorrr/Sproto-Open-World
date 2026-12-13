import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/content/enemies';
import { SANDBOX } from '../../src/content/sandbox';
import { flatDist } from '../../src/sim/combat/geometry';
import { applyAffix } from '../../src/sim/systems/affixes';
import { combatWorld, idle, step } from './combatHelpers';

// ENM-11: a Colossal (twice the body, twice the swing: content/enemyScale affixedMove) chose its
// melee by the move's range as written, so a ×2 Grunt walked up to a normal Grunt's swipe range
// before it swung, hugging the player with a blow that reaches twice as far.

const SWIPE = ENEMIES.grunt.moves.find((m) => m.id === 'swipe')!;

/** The gap (centre to the player's body) at which a Grunt starts its swipe, and whether it lands. */
async function swipeFrom(colossal: boolean): Promise<{ gap: number; landed: boolean }> {
  const { w, p } = await combatWorld({ pos: { x: 0, y: 0, z: 0 }, level: { ...SANDBOX, enemies: [], shapes: [] } });
  const g = w.spawnEnemy('grunt', { x: 0, y: 0, z: 9 }, Math.PI);
  if (colossal) applyAffix(g, 'colossal');
  // A body resized by an affix takes a new collider, as the world's own roll gives it.
  if (colossal) w.physics.addCharacter(g.id, g.body!, g.tf.pos);
  let gap = -1;
  let landed = false;
  for (let i = 0; i < 60 * 10 && !landed; i++) {
    g.brain!.cooldowns.leap = 9999;
    p.vitals!.hp = p.vitals!.hpMax;
    const evs = step(w, idle());
    const a = g.combat!.action;
    if (gap < 0 && a?.kind === 'attack' && a.move === 'swipe') gap = flatDist(g.tf.pos, p.tf.pos) - p.body!.radius;
    landed = evs.some((x) => x.type === 'hit' && x.attacker === g.id && x.target === p.id);
  }
  w.dispose();
  return { gap, landed };
}

describe('a Colossal\'s reach', () => {
  it('a plain Grunt swipes from inside its swipe range, and lands it', async () => {
    const r = await swipeFrom(false);
    expect(r.gap).toBeGreaterThan(0);
    expect(r.gap).toBeLessThanOrEqual(SWIPE.range + 0.05);
    expect(r.landed).toBe(true);
  });

  it('a Colossal Grunt swipes from its own (doubled) reach, not hugging the player, and lands it', async () => {
    const r = await swipeFrom(true);
    expect(r.gap, 'starts its swipe past a normal Grunt\'s range').toBeGreaterThan(SWIPE.range + 0.3);
    expect(r.gap).toBeLessThanOrEqual(SWIPE.range * 2 + 0.05);
    expect(r.landed).toBe(true);
  });
});
