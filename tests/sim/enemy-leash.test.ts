import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/content/enemies';
import { SANDBOX, type LevelDef } from '../../src/content/sandbox';
import { resolveHit, type HitOutcome } from '../../src/sim/combat/hits';
import type { CombatCtx } from '../../src/sim/combat/playerCombat';
import type { Entity } from '../../src/sim/entity';
import type { SimWorld } from '../../src/sim/SimWorld';
import { combatWorld, idle, step, stepN } from './combatHelpers';

const level = (shapes: LevelDef['shapes']): LevelDef => ({ ...SANDBOX, shapes, enemies: [] });

/** The Grunt has lost its player out at `z`: it turns for home by itself on the next tick. */
function strand(w: SimWorld, g: Entity, z: number): void {
  g.tf.pos = { x: 0, y: 0, z };
  g.tf.prevPos = { ...g.tf.pos };
  w.physics.teleport(g.id, g.tf.pos);
  g.brain!.state = 'engage';
}

describe('going home', () => {
  it('an enemy that cannot walk home does not run at the wall forever', async () => {
    // A long wall between the Grunt and its home; the player is far beyond its sight.
    const { w } = await combatWorld({ pos: { x: 0, y: 0, z: 70 }, level: level([{ kind: 'box', pos: [0, 2, 10], half: [45, 2, 0.5] }]) });
    stepN(w, 2);
    const g = w.spawnEnemy('grunt', { x: 0, y: 0, z: 0 }, 0);
    strand(w, g, 20);
    g.vitals!.hp = 5;
    stepN(w, 1800);
    expect(g.brain!.state).toBe('idle');
    expect(Math.hypot(g.tf.pos.x, g.tf.pos.z)).toBeLessThan(1.5);
    expect(g.vitals!.hp).toBe(g.vitals!.hpMax);
    w.dispose();
  });

  it('an enemy with a clear road home walks it (it is not snapped there)', async () => {
    const { w } = await combatWorld({ pos: { x: 0, y: 0, z: 90 }, level: level([]) });
    const g = w.spawnEnemy('grunt', { x: 0, y: 0, z: 0 }, 0);
    strand(w, g, 30);
    let biggest = 0;
    step(w);
    expect(g.brain!.state).toBe('leash');
    for (let i = 0; i < 400 && g.brain!.state === 'leash'; i++) {
      const was = g.tf.pos.z;
      step(w);
      biggest = Math.max(biggest, Math.abs(g.tf.pos.z - was));
    }
    expect(g.brain!.state).toBe('idle');
    expect(biggest).toBeLessThan(0.3);
    w.dispose();
  });
});

/** A sniper's shot (a gun hit, as SimWorld's gunfire resolves it) from `p` on `e`, between ticks. */
function snipe(w: SimWorld, p: Entity, e: Entity, damage: number): HitOutcome {
  const ctx: CombatCtx = { now: w.now, entities: w.entities, get: (id) => w.get(id), events: [], motion: new Map(), frozen: new Set() };
  return resolveHit(ctx, p, e, {
    move: 'gun_shot', base: damage, kind: 'physical', poise: 8, hitstun: 4, knockdown: false, pushback: 0.35, hitstop: 0, unblockable: false,
    heavy: false, crit: false, mana: 0, from: { ...p.tf.pos, y: p.tf.pos.y + 1.4 }, projectile: true, fixedDamage: damage,
  });
}

// BOSS-04: the elites with no boss config (Wardens, the Unsung, hunts, mini-bosses) died to a
// sniper standing past their leash, never answering and never healing.
describe('sniped from past its leash', () => {
  for (const def of ['unsung', 'thrice_burnt', 'hollow_scarecrow']) {
    it(`${def} takes no damage from a player beyond its leash, and doesn't die to them`, async () => {
      const home = { x: 0, y: 0, z: -40 };
      const { w, p } = await combatWorld({ pos: { x: 0, y: 0, z: home.z + ENEMIES[def].leashRange + 8 }, level: level([]) });
      const e = w.spawnEnemy(def, home, 0);
      stepN(w, 5);
      for (let i = 0; i < 60 * 30 && e.combat!.action?.kind !== 'dead'; i++) {
        p.vitals!.hp = p.vitals!.hpMax;
        if (i % 15 === 0) {
          const hp = e.vitals!.hp;
          expect(snipe(w, p, e, 400)).toBe('dodged');
          expect(e.vitals!.hp).toBe(hp);
        }
        step(w);
      }
      expect(e.combat!.action?.kind).not.toBe('dead');
      expect(e.vitals!.hp).toBe(e.vitals!.hpMax);
      w.dispose();
    });

    it(`${def}, hurt by a player who then stepped past its leash, heals back to full`, async () => {
      const home = { x: 0, y: 0, z: -40 };
      const { w, p } = await combatWorld({ pos: { x: 0, y: 0, z: home.z + ENEMIES[def].leashRange + 8 }, level: level([]) });
      const e = w.spawnEnemy(def, home, 0);
      stepN(w, 5);
      e.vitals!.hp = Math.round(e.vitals!.hpMax * 0.4);
      stepN(w, 240, () => {
        p.vitals!.hp = p.vitals!.hpMax;
        return idle();
      });
      expect(e.brain!.target).toBeNull();
      expect(e.vitals!.hp).toBe(e.vitals!.hpMax);
      w.dispose();
    });
  }
});
