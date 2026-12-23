import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cellColliders } from '../../src/content/world/codec';
import { CELL_RES } from '../../src/content/world/format';
import { initPhysics, PhysicsWorld } from '../../src/sim/physics/PhysicsWorld';

let world: PhysicsWorld;
beforeAll(initPhysics);
afterEach(() => world?.dispose());

/** Drive the shipped Rapier character controller in a real streamed cell. */
function load(model: string, y = 0, yaw = 0, scale = 1) {
  world = new PhysicsWorld({ id: 'probe', spawn: { pos: [32, 0, 32], yaw: 0 }, shapes: [] });
  const shapes = cellColliders({ cx: 0, cz: 0, props: { prop: [32, y, 32, yaw, scale] } },
    new Float32Array(CELL_RES ** 2), { props: { prop: { path: `models/props/${model}.glb`, collider: { kind: 'none' }, capacity: 1 } } });
  world.addCellBody('0,0', shapes);
  for (const shape of shapes.shapes) world.addCellShape('0,0', shape);
  world.step();
}

function walk(x: number, y: number, z: number, dx: number, dz: number, ticks: number, stopZ = -Infinity) {
  const feet = { x, y, z };
  world.addCharacter(1, { height: 1.72, radius: 0.34 }, feet);
  world.step();
  for (let i = 0; i < ticks; i++) {
    const { moved } = world.moveCharacter(1, feet, { x: dx, y: -0.012, z: dz });
    feet.x += moved.x; feet.y += moved.y; feet.z += moved.z;
    if (feet.z <= stopZ) break;
    world.step();
  }
  return feet;
}

describe('streamed environment collision', () => {
  it('blocks a rotated, scaled torii pillar on a fast approach and allows passage through its centre', () => {
    load('zen_torii', 0, Math.PI / 2, 1.5);
    expect(walk(24, 0, 32 - 2.35 * 1.5, 1.25, 0, 14).x).toBeLessThan(32);
    expect(walk(24, 0, 32, 0.2, 0, 70).x).toBeGreaterThan(37);
  });
  it.each(['river_bridge', 'town_bridge'])('%s leaves its arch open and its stone abutment solid', (model) => {
    load(model);
    expect(walk(32, 0, 24, 0, 0.2, 80).z).toBeGreaterThan(38);
    expect(walk(39, 0, 24, 0, 1.7, 12).z).toBeLessThan(31);
  });
  it.each([['wf_rope_bridge', 3], ['mtn_rope_bridge', 2]] as const)('%s carries the player through its sag and contains sideways movement', (model, sag) => {
    load(model, 7);
    const feet = walk(22, 7 - sag + 1, 32, 0.1, 0, 105);
    expect(feet.x).toBeGreaterThan(31);
    expect(feet.y).toBeCloseTo(7 - sag, 0);
    expect(walk(32, feet.y, 32, 0, 0.18, 40).z).toBeLessThan(33);
  });
  it.each([['town_stairs', 3], ['zen_temple_steps', 1.5], ['mtn_steps', 1.5], ['wf_stone_steps', 2.5]] as const)('%s can be climbed from its low end', (model, height) => {
    load(model);
    const far = model === 'town_stairs' ? 3 : model === 'wf_stone_steps' ? 2 : 1.5;
    const start = 32 + far + 0.5;
    const feet = walk(32, 0, start, 0, -0.05, 300, 32 - far + 0.16);
    expect(feet.z).toBeLessThan(32 - far + 0.55);
    expect(feet.y).toBeGreaterThan(height - 0.55);
  });
  it.each([['zen_teahouse', 2.46, 1.24], ['zen_belfry', 0.97, 1.08]] as const)(
    '%s lets the player climb the apron steps and stops them at the door or bell', (model, offset, scale) => {
      load(model, 0, 0, scale);
      const feet = walk(32, 0, 39, 0, -0.05, 180);
      expect(feet.y).toBeCloseTo(0.8 * scale, 1);
      expect(feet.z).toBeCloseTo(32 + offset * scale + 0.34, 1);
    });
  it('lets the player walk under the lake bell but stops them at each stone pier', () => {
    load('mountains_bellgate');
    expect(walk(32, 0, 35, 0, -0.05, 120).z).toBeLessThan(30);
    for (const x of [32 - 2.55, 32 + 2.55]) {
      expect(walk(x, 0, 35, 0, -0.05, 120).z).toBeCloseTo(32 + 0.79 + 0.34, 1);
    }
  });
  it('climbs the curved zen bridge and stops at its handrail', () => {
    load('zen_bridge');
    const rider = walk(27.2, 0, 32, 0.06, 0, 115);
    expect(rider.x).toBeGreaterThan(31.5);
    expect(rider.y).toBeGreaterThan(1.3);
    expect(walk(32, 1.82, 32, 0, 0.12, 45).z).toBeLessThan(33.2);
  });
  it('supports a dock crossing and leaves the space between the pilings open underneath', () => {
    load('river_dock', 2.5);
    const crossed = walk(29.4, 3.33, 32, 0.12, 0, 38);
    expect(crossed.x).toBeGreaterThan(33.5);
    expect(crossed.y).toBeCloseTo(3.31, 1);
    expect(walk(27, 0, 32, 0.14, 0, 74).x).toBeGreaterThan(36);
    expect(walk(27, 1.5, 33.3, 0.15, 0, 22).x).toBeLessThan(29.15);
  });
  it('carries feet over the stepping stones with open gaps between their surfaces', () => {
    load('zen_stepping_stones', 1);
    const stoneZ = 32 + 0.7 * Math.sin(0.4);
    const first = walk(29.4, 1.27, stoneZ, 0.01, 0, 12);
    expect(first.y).toBeCloseTo(1.18, 1);
    const floor = world.raycast({ x: 30.05, y: 2, z: stoneZ }, { x: 0, y: -1, z: 0 }, 3);
    expect(floor?.point.y).toBeCloseTo(0);
  });
  it.each([
    ['wf_basalt_columns', 0, 0, 6], ['wf_basalt_columns', 0.4, 2.35, 0.9],
    ['wf_rim_slabs', 0, 0, 0.28], ['wf_cascade_steps', 0, 4, 2.4], ['wf_cascade_steps', 0, -4, 12],
  ] as const)('%s has a solid top at the height of its visible stone (%s,%s)', (model, x, z, top) => {
    load(model);
    expect(world.raycast({ x: 32 + x, y: 16, z: 32 + z }, { x: 0, y: -1, z: 0 }, 18)?.point.y).toBeCloseTo(top, 1);
  });
  it('preserves the open space between four separately placed pine trunks', () => {
    load('grove_pines');
    expect(walk(27, 0, 24, 0, 1, 8).z).toBeLessThan(31);
    expect(walk(35.5, 0, 24, 0, 0.25, 64).z).toBeGreaterThan(37);
  });
  it.each(['grove_hay', 'grove_pumpkin', 'grove_scarecrow'])('blocks a dash through %s', (model) => {
    load(model);
    expect(walk(32, 0, 26, 0, 1.8, 9).z).toBeLessThan(32);
  });
});
