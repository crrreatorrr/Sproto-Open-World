import { describe, expect, it } from 'vitest';
import { SANDBOX } from '../../src/content/sandbox';
import { cmd, combatWorld, step, stepN } from './combatHelpers';

// ENM-02: a summoned placement waiting offstage (Pacha's Unsung, Constructs, Wardens and hunts,
// held by `enemies[].when`) kept its Rapier capsule: it couldn't be hit or locked on, yet it
// stopped the player like a wall.

const FLAG = 'test.summon';

async function heldUnsung() {
  const { w, p } = await combatWorld({ pos: { x: 0, y: 0, z: -12 }, level: { ...SANDBOX, enemies: [] } });
  w.addContent({ enemies: [{ id: 'held_unsung', def: 'unsung', pos: [0, 0, 0], yaw: 0, when: [{ flag: FLAG }] }] });
  const e = w.entities.find((x) => x.brain?.def === 'unsung')!;
  step(w);
  return { w, p, e };
}

describe('a held summon', () => {
  it('has no collider while it waits offstage, and gets it back when it is called', async () => {
    const { w, e } = await heldUnsung();
    expect(e.brain!.held).toBe(true);
    expect(w.physics.hasCharacter(e.id)).toBe(false);
    w.world.flags[FLAG] = 1;
    stepN(w, 2);
    expect(e.brain!.held).toBeFalsy();
    expect(w.physics.hasCharacter(e.id)).toBe(true);
    // And offstage again when its condition stops holding.
    w.world.flags[FLAG] = 0;
    stepN(w, 2);
    expect(e.brain!.held).toBe(true);
    expect(w.physics.hasCharacter(e.id)).toBe(false);
    w.dispose();
  });

  it('does not stop a player walking through the spot it waits on', async () => {
    const { w, p, e } = await heldUnsung();
    const forward = cmd({ move: { x: 0, y: 1 } });
    for (let i = 0; i < 60 * 6 && p.tf.pos.z < 8; i++) step(w, forward);
    expect(p.tf.pos.z, 'walked past the held Unsung').toBeGreaterThan(8);
    expect(Math.abs(p.tf.pos.x), 'not pushed aside').toBeLessThan(0.5);
    expect(e.brain!.held).toBe(true);
    w.dispose();
  });
});
