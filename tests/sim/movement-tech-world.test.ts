import { beforeAll, describe, expect, it } from 'vitest';
import { SANDBOX } from '../../src/content/sandbox';
import { resolveHit } from '../../src/sim/combat/hits';
import { BTN, idleInput, type InputCommand } from '../../src/sim/commands';
import { defaultAbilities } from '../../src/sim/entity';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { ctxOf } from './m1bHelpers';

/** Movement tech as the running world plays it (QA SIM-03 to SIM-06): the evaluator alone was tested before. */

beforeAll(async () => {
  await initPhysics();
});

function world() {
  const w = new SimWorld(SANDBOX, 1);
  w.spawnPlayer(0);
  const p = w.playerEntity(0)!;
  p.progress!.abilities = { ...defaultAbilities(), dash: true, doubleJump: true, slide: true };
  const cmd = (o: Partial<InputCommand> = {}): InputCommand => ({ ...idleInput(0), ...o });
  const tick = (o: Partial<InputCommand> = {}) => w.tick(new Map([[0, cmd(o)]]));
  for (let i = 0; i < 10; i++) tick();
  return { w, p, tick };
}

describe('dash (SIM-03)', () => {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]] as const;
  for (const camYaw of [0, 1.1, -2.4]) {
    for (const [x, y] of dirs) {
      it(`goes the way the stick walks: (${x}, ${y}) at camera yaw ${camYaw}`, () => {
        const go = (dash: boolean) => {
          const { w, p, tick } = world();
          const from = { ...p.tf.pos };
          for (let i = 0; i < 12; i++) tick({ camYaw, move: { x, y }, pressed: dash && i === 0 ? BTN.dash : 0 });
          const d = { x: p.tf.pos.x - from.x, z: p.tf.pos.z - from.z };
          w.dispose();
          return d;
        };
        const walk = go(false), dash = go(true);
        const cos = (walk.x * dash.x + walk.z * dash.z) / (Math.hypot(walk.x, walk.z) * Math.hypot(dash.x, dash.z));
        expect(cos).toBeGreaterThan(0.98);
        expect(Math.hypot(dash.x, dash.z)).toBeGreaterThan(Math.hypot(walk.x, walk.z) * 2);
      });
    }
  }
});

describe('dash protects and is refused like any other move', () => {
  const blow = { move: 'test', base: 20, kind: 'physical', poise: 0, hitstun: 18, knockdown: false, pushback: 0, hitstop: 0, unblockable: false, heavy: false, crit: false, mana: 0, from: { x: 0, y: 0, z: 5 }, projectile: false } as const;

  it('has its i-frames, and only those (SIM-05)', () => {
    const lands = (after: number) => {
      const { w, p, tick } = world();
      const foe = w.spawnEnemy('grunt', { x: 0, y: 0, z: 30 });
      tick({ pressed: BTN.dash });
      for (let i = 1; i < after; i++) tick();
      const hp = p.vitals!.hp;
      resolveHit(ctxOf(w), foe, p, blow);
      const hurt = p.vitals!.hp < hp;
      w.dispose();
      return hurt;
    };
    expect([1, 4, 7].map(lands)).toEqual([false, false, false]);
    expect(lands(9)).toBe(true);
  });

  it('does not start in a stagger (SIM-06)', () => {
    const { w, p, tick } = world();
    p.combat!.action = { kind: 'stagger', t: 0, dur: 40 };
    tick({ move: { x: 0, y: 1 }, pressed: BTN.dash });
    expect(w.movementTech(0)!.dashTicks).toBe(0);
    expect(w.movementTech(0)!.dashCdTicks).toBe(0);
    w.dispose();
  });
});

describe('double jump (SIM-04)', () => {
  const apex = (ability: boolean, second: number | null) => {
    const { w, p, tick } = world();
    p.progress!.abilities!.doubleJump = ability;
    const y0 = p.tf.pos.y;
    let top = 0;
    for (let i = 0; i < 90; i++) {
      tick({ pressed: i === 0 || i === second ? BTN.jump : 0 });
      top = Math.max(top, p.tf.pos.y - y0);
    }
    w.dispose();
    return top;
  };

  it('is still there after the jump off the ground', () => {
    const one = apex(false, null);
    expect(apex(true, null)).toBeCloseTo(one, 5);
    for (const at of [10, 20, 30]) expect(apex(true, at), `second press at tick ${at}`).toBeGreaterThan(one + 0.25);
  });

  it('comes back on landing, and there is one per airtime', () => {
    const { w, p, tick } = world();
    const ys: number[] = [];
    for (let i = 0; i < 40; i++) {
      tick({ pressed: i === 0 || i === 15 || i === 25 ? BTN.jump : 0 });
      ys.push(p.tf.vel.y);
    }
    expect(ys[15]).toBeGreaterThan(ys[14]);
    expect(ys[25]).toBeLessThan(ys[24]);
    for (let i = 0; i < 90; i++) tick();
    expect(p.loco!.grounded).toBe(true);
    expect(w.movementTech(0)!.doubleJumpUsed).toBe(false);
    w.dispose();
  });
});

describe('slide-hop', () => {
  it('jumps out of a slide with the boost', () => {
    const { w, p, tick } = world();
    for (let i = 0; i < 40; i++) tick({ move: { x: 0, y: 1 }, held: BTN.sprint });
    tick({ move: { x: 0, y: 1 }, held: BTN.sprint, pressed: BTN.slide });
    for (let i = 0; i < 6; i++) tick({ move: { x: 0, y: 1 }, held: BTN.sprint });
    expect(w.movementTech(0)!.slidingTicks).toBeGreaterThan(0);
    tick({ move: { x: 0, y: 1 }, held: BTN.sprint, pressed: BTN.jump });
    expect(w.movementTech(0)!.slidingTicks).toBe(0);
    expect(w.movementTech(0)!.slideHopCdTicks).toBeGreaterThan(20);
    tick({ move: { x: 0, y: 1 } });
    expect(p.loco!.grounded).toBe(false);
    expect(p.tf.vel.y).toBeGreaterThan(0);
    w.dispose();
  });
});
