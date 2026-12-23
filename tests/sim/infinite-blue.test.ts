import { beforeAll, describe, expect, it } from 'vitest';
import { SimWorld } from '../../src/sim/SimWorld';
import { BTN, idleInput } from '../../src/sim/commands';
import { atBlueExit, enterBlue, FountainGate, returnFromBlue } from '../../src/sim/infiniteBlue';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { worldLevel } from '../../src/content/world/level';

beforeAll(async () => {
  await initPhysics();
});

function plaza() {
  const sim = new SimWorld(worldLevel({ id: 'sproutvale', playerStart: { pos: [254, 14.82, 74.45], yaw: 0 } }));
  const player = sim.spawnPlayer(0);
  const gate = new FountainGate();
  const tap = (pressed: number = BTN.light) => gate.step(sim.view(), { ...idleInput(0), pressed, held: BTN.light });
  return { sim, player, tap };
}

describe('Sproutvale fountain', () => {
  it('counts three press edges, never repeats a hold, and ignores other attacks', () => {
    const { sim, tap } = plaza();
    expect(tap()).toBe(false);
    for (let i = 0; i < 80; i++) expect(tap(0)).toBe(false);
    expect(tap(BTN.heavy)).toBe(false);
    expect(tap()).toBe(false);
    expect(tap()).toBe(true);
    expect(tap()).toBe(false);
    sim.dispose();
  });
  it('resets on leaving or jumping, rejects Bellmere and admits both fountain heights', () => {
    const { sim, player, tap } = plaza();
    tap();
    tap();
    player.loco!.grounded = false;
    expect(tap()).toBe(false);
    player.loco!.grounded = true;
    expect(tap()).toBe(false);
    expect(tap()).toBe(false);
    for (const pos of [
      { x: 254, y: 13.5, z: 76 },
      { x: 254, y: 14.82, z: 72.8 },
      { x: 760, y: 14.82, z: 240 },
    ]) {
      player.tf.pos = pos;
      expect([tap(), tap(), tap()]).toEqual([false, false, false]);
    }
    player.tf.pos = { x: 254, y: 15.72, z: 76.45 };
    expect([tap(), tap(), tap()]).toEqual([false, false, true]);
    sim.dispose();
  });
  it('isolates the hero, keeps progression, and contains movement at the dome wall', () => {
    const { sim, player } = plaza();
    const room = enterBlue(sim);
    const visitor = room.playerEntity(0)!;
    expect(room.entities).toHaveLength(1);
    expect(room.view().interactTarget(0)).toBeNull();
    visitor.progress!.sprouts = 42;
    const cmd = { ...idleInput(Math.PI / 2), move: { x: 0, y: 1 } };
    for (let i = 0; i < 200; i++) room.tick(new Map([[0, cmd]]));
    expect(visitor.tf.pos.x).toBeGreaterThan(7);
    expect(Math.hypot(visitor.tf.pos.x, visitor.tf.pos.z)).toBeLessThan(10.5);
    expect(atBlueExit(visitor)).toBe(false);
    expect(sim.now).toBe(0);
    expect(sim.toSave({ region: 'sproutvale', savedAt: '', build: 'test' }).player.sprouts).toBe(42);
    room.dispose();
    returnFromBlue(sim);
    expect(player.tf.pos.z).toBeLessThan(72.28);
    expect(player.combat!.buffer).toBeNull();
    sim.dispose();
  });
});
