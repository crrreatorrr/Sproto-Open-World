import { describe, expect, it } from 'vitest';
import { MOUNT } from '../../src/content/mounts';
import { CELL_RES, type CellColliders, type ColliderShape } from '../../src/content/world/format';
import { worldLevel } from '../../src/content/world/level';
import { idleInput, type InputCommand } from '../../src/sim/commands';
import type { Entity } from '../../src/sim/entity';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { startMount } from '../../src/sim/systems/riding';
import { step, stepN } from './combatHelpers';

/**
 * Getting on the bull right beside a wall. The rider's collider grows to the bull's width in the saddle:
 * grown into the wall, it went through a fence, or into a cliff and down through the ground (QA EDGE-13).
 */

const X = 96, Z = 96, GROUND = 10;
/** The near face of the wall ahead (+Z). */
const FACE = Z + 0.37;
const box = (x: number, z: number, hx: number, hz: number): ColliderShape => ({ kind: 'box', pos: [x, GROUND + 2, z], half: [hx, 2, hz], yaw: 0 });

async function seated(shapes: ColliderShape[]): Promise<{ w: SimWorld; p: Entity }> {
  await initPhysics();
  const w = new SimWorld(worldLevel({ id: 'tight', playerStart: { pos: [X, GROUND + 0.1, Z], yaw: 0 } }), 1);
  const p = w.spawnPlayer(0);
  for (let cx = 0; cx < 3; cx++) for (let cz = 0; cz < 3; cz++) {
    w.loadCell({ cx, cz, heights: new Float32Array(CELL_RES * CELL_RES).fill(GROUND), shapes: cx === 1 && cz === 1 ? shapes : [] } as CellColliders);
  }
  stepN(w, 20);
  w.populateWorld({ npcs: [], shrines: [], chests: [], enemies: [], camps: [], objects: [], obstacles: [], triggers: [], mounts: [{ id: 'pepe_bull', pos: [X, GROUND, Z], yaw: 0 }] } as never);
  const bull = w.entities.find((e) => e.mount)!;
  startMount(w.events, p, bull);
  stepN(w, MOUNT.mountTicks + 3);
  expect(p.riding?.state).toBe('riding');
  return { w, p };
}

const ride = (yaw: number): InputCommand => ({ ...idleInput(yaw), move: { x: 0, y: 1 } });

describe('getting on the bull beside a wall', () => {
  it('a garden fence it stands against still stops it, and it can turn and ride away', async () => {
    const { w, p } = await seated([{ kind: 'box', pos: [X, GROUND + 0.45, FACE + 0.1], half: [8, 0.55, 0.1], yaw: 0 }]);
    for (let i = 0; i < 30; i++) step(w, idleInput(0));
    // Stood off it, not thrown back by it.
    expect(Math.abs(p.tf.pos.z - Z)).toBeLessThan(MOUNT.rideRadius);
    expect(p.tf.pos.y).toBeLessThan(GROUND + 0.1);
    for (let i = 0; i < 120; i++) step(w, ride(0));
    expect(p.tf.pos.z).toBeLessThan(FACE);
    expect(p.tf.pos.y).toBeGreaterThan(GROUND - 0.1);
    for (let i = 0; i < 120; i++) step(w, ride(Math.PI));
    expect(p.tf.pos.z).toBeLessThan(Z - 5);
  });

  it('stands off the wall to full width, and a snapshot taken there replays the same', async () => {
    const { w, p } = await seated([box(X, FACE + 2, 8, 2)]);
    expect(p.riding?.squeezed).toBeUndefined();
    expect(FACE - p.tf.pos.z).toBeGreaterThanOrEqual(MOUNT.rideRadius);
    const snap = w.snapshot();
    const run = () => { for (let i = 0; i < 90; i++) step(w, ride(i / 40)); return w.hash(); };
    const first = run();
    w.restore(snap);
    expect(run()).toBe(first);
  });

  it('in an alley too narrow for the bull, the rider stays narrow and can ride out', async () => {
    const { w, p } = await seated([box(X - 1.5, Z, 1, 4), box(X + 1.5, Z, 1, 4)]);
    expect(p.riding?.squeezed).toBe(true);
    for (let i = 0; i < 180; i++) step(w, ride(0));
    expect(p.tf.pos.z).toBeGreaterThan(Z + 6);
    expect(p.riding?.squeezed).toBeUndefined();
    expect(p.tf.pos.y).toBeGreaterThan(GROUND - 0.1);
  });
});
