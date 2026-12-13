import { describe, expect, it } from 'vitest';
import { SANDBOX } from '../../src/content/sandbox';
import type { Entity } from '../../src/sim/entity';
import type { SimWorld } from '../../src/sim/SimWorld';
import { combatWorld, idle, step, stepN, teleport } from './combatHelpers';
import { interact, standBy, ui } from './m3Helpers';
import { alive, campMembers, flatSproutvale, standAt } from './m4Helpers';

// ENM-01: adds called by an elite (Big Coin, the Jay Matriarch, the Hush Queen, the Ink Tyrant)
// outlived their caller's death, its leash and a rest, and piled up with every call.

const addsOf = (w: SimWorld, caller: Entity) => w.entities.filter((e) => e.brain?.summoned && e.brain.caller === caller.id);
const summoned = (w: SimWorld, def: string) => w.entities.filter((e) => e.brain?.def === def && e.brain.summoned && alive(e));

/** Hurt the caller below its add threshold and let it call. */
function call(w: SimWorld, caller: Entity): void {
  caller.vitals!.hp = Math.floor(caller.vitals!.hpMax * 0.3);
  step(w);
}

describe('a caller\'s adds', () => {
  it('know who called them', async () => {
    const { w } = await combatWorld({ level: { ...SANDBOX, enemies: [] } });
    const coin = w.spawnEnemy('big_coin', { x: 0, y: 0, z: 3 });
    call(w, coin);
    expect(summoned(w, 'slinger')).toHaveLength(2);
    expect(addsOf(w, coin)).toHaveLength(2);
    w.dispose();
  });

  for (const [caller, add] of [['big_coin', 'slinger'], ['jay_matriarch', 'pilfer_jay']] as const) {
    it(`${caller}: they fall with their caller`, async () => {
      const { w, p } = await combatWorld({ level: { ...SANDBOX, enemies: [] } });
      const boss = w.spawnEnemy(caller, { x: 0, y: 0, z: 3 });
      call(w, boss);
      expect(summoned(w, add).length).toBeGreaterThan(0);
      boss.vitals!.hp = 1;
      // Any death: here, a hit the caller doesn't survive.
      boss.combat!.action = { kind: 'dead', t: 0 };
      boss.vitals!.hp = 0;
      w.events.length = 0;
      stepN(w, 2, () => {
        p.vitals!.hp = p.vitals!.hpMax;
        return idle();
      });
      expect(summoned(w, add)).toHaveLength(0);
      w.dispose();
    });
  }

  it('go when their caller leashes home, and it can call again once it is whole', async () => {
    const { w, p } = await combatWorld({ level: { ...SANDBOX, enemies: [] } });
    const coin = w.spawnEnemy('big_coin', { x: 0, y: 0, z: 3 });
    stepN(w, 5);
    call(w, coin);
    expect(summoned(w, 'slinger')).toHaveLength(2);
    expect(coin.brain!.state).toBe('engage');
    // The player gets away: Big Coin walks home, healing.
    teleport(w, p, { x: 0, y: 0, z: 90 });
    for (let i = 0; i < 1200 && coin.brain!.state !== 'idle'; i++) step(w);
    expect(coin.brain!.state).toBe('idle');
    expect(coin.vitals!.hp).toBe(coin.vitals!.hpMax);
    expect(summoned(w, 'slinger')).toHaveLength(0);
    expect(coin.brain!.called).toBeFalsy();
    // Back for more: it calls a fresh pair, not a pair on top of the last.
    teleport(w, p, { x: 0, y: 0, z: 0 });
    call(w, coin);
    expect(summoned(w, 'slinger')).toHaveLength(2);
    w.dispose();
  });

  it('go with a rest, and a rest never piles a second call on the first (mill_yard)', async () => {
    const { w } = await flatSproutvale();
    const coin = campMembers(w, 'mill_yard').find((e) => e.brain!.def === 'big_coin')!;
    const slingers = () => w.entities.filter((e) => e.brain?.def === 'slinger' && !e.brain.camp && alive(e));
    for (let round = 0; round < 3; round++) {
      // Hurt by a player inside its leash (one past it couldn't wear it down).
      standAt(w, coin.tf.pos.x + 4, coin.tf.pos.z);
      call(w, coin);
      expect(slingers(), `round ${round}`).toHaveLength(2);
      standBy(w, 'shrine_first_light');
      step(w, interact());
      step(w, ui([{ kind: 'rest' }]));
      stepN(w, 3);
      expect(slingers(), `round ${round}, after the rest`).toHaveLength(0);
    }
    w.dispose();
  }, 30000);
});
