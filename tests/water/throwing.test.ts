import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ColliderShape, WaterBody } from '../../src/content/world/format';
import { STILL, waterLook } from '../../src/world/water/look';
import { THROWABLES } from '../../src/world/water/throwables';
import type { Hand, Stage, Throwing } from '../../src/world/water/Throwing';
import { WaterEngine } from '../../src/world/water/WaterEngine';

const POND: WaterBody = { id: 'test_pond', kind: 'pool', center: [32, 32], radius: 30, y: 5 };
const open: { engine: WaterEngine }[] = [];
afterEach(() => open.splice(0).forEach((o) => o.engine.dispose()));

async function setup() {
  const cell: { shapes?: ColliderShape[]; changes: number } = { changes: 0 };
  const engine = new WaterEngine({
    bodies: [POND], range: 500, props: {}, camera: new THREE.PerspectiveCamera(), haze: new THREE.Color(), cells: () => null, cellChanges: () => cell.changes,
    ground: () => 4.4, obstacles: (cx, cz) => (cx === 0 && cz === 0 ? cell.shapes : undefined), height: () => 900, upload: () => {},
  });
  open.push({ engine });
  const stage = { arm: vi.fn(), hand: vi.fn(() => false), sound: vi.fn(), say: vi.fn(), thump: vi.fn() } satisfies Stage;
  const toys: Throwing = engine.throwables(stage);
  const me = { id: 1, progress: {}, tf: { pos: { x: 32, y: 4.4, z: 14 }, prevPos: { x: 32, y: 4.4, z: 14 }, vel: {} }, body: { radius: 0.35, height: 1.8 } };
  const view = { now: 100, entities: [me] }, hand: Hand = { free: true, down: false, pressed: false, next: false, from: { x: 32, y: 6.4, z: 9 }, dir: { x: 0, y: 0.1, z: 0.995 } };
  let clock = 1000, away = false;
  const run = (seconds: number, paused = false) => {
    for (let i = Math.round(seconds * 60); i > 0; i--) {
      if (!paused) view.now++;
      engine.frame({ x: me.tf.pos.x, z: me.tf.pos.z }, view as never, (clock += 1 / 60), 'high', away, paused ? null : hand);
      toys.present();
      hand.pressed = hand.next = false;
    }
  };
  // The first frame of all has no length.
  run(0.05);
  return {
    engine, stage, toys, hand, me, run, cell,
    out: () => toys.thrown.items.filter((i) => i.live),
    away: (on: boolean) => { away = on; },
    skip: (seconds: number) => { clock += seconds; },
    toss: (seconds: number) => {
      hand.down = hand.pressed = true;
      run(seconds);
      hand.down = false;
      run(0.3);
    },
  };
}

describe('throwing', () => {
  it('holds, aims, and throws on letting go', async () => {
    const w = await setup();
    w.hand.down = w.hand.pressed = true;
    w.run(0.5);
    expect(w.out()).toHaveLength(0);
    const dots = w.toys.view.root.getObjectByName('thrown_aim') as THREE.InstancedMesh;
    expect(dots.visible).toBe(true);
    expect(dots.count).toBeGreaterThan(4);
    expect(w.stage.arm).toHaveBeenLastCalledWith('back', expect.any(Number));
    w.hand.down = false;
    w.run(0.1);
    // The arm is still swinging.
    expect(w.out()).toHaveLength(0);
    expect(w.stage.arm).toHaveBeenLastCalledWith('throw', expect.any(Number));
    w.run(0.2);
    expect(w.out()).toHaveLength(1);
    expect(dots.visible).toBe(false);
  });

  it('a longer hold throws further', async () => {
    const reach = async (hold: number) => {
      const w = await setup();
      w.toss(hold);
      const [it] = w.out();
      return Math.hypot(it.vx, it.vz);
    };
    expect(await reach(0.9)).toBeGreaterThan((await reach(0.02)) * 1.5);
  });

  it('comes down on the middle of the screen, wherever the camera stands', async () => {
    const w = await setup();
    w.hand.from = { x: 31.1, y: 6.4, z: 9 };
    w.toss(0.6);
    const [it] = w.out();
    for (let i = 0; i < 180 && it.touched < 0; i++) w.run(1 / 60);
    // The camera looks along x = 31.1, and the thrower stands at 32.
    expect(it.touched).toBeGreaterThanOrEqual(0);
    expect(it.x).toBeCloseTo(31.1, 0);
  });

  it('a tap within one frame still throws', async () => {
    const w = await setup();
    w.hand.pressed = true;
    w.run(0.4);
    expect(w.out()).toHaveLength(1);
  });

  it('is called off, not let go, by a menu or a sword stroke', async () => {
    const w = await setup();
    w.hand.down = w.hand.pressed = true;
    w.run(0.4);
    w.hand.free = false;
    w.run(0.1);
    w.hand.free = true;
    w.hand.down = false;
    w.run(0.5);
    expect(w.out()).toHaveLength(0);
    expect(w.stage.arm).toHaveBeenLastCalledWith('down', 0);
  });

  it('ripples the water it lands in, past the grid round the player', async () => {
    const w = await setup();
    w.hand.next = true;
    w.toss(0.9);
    const [it] = w.out();
    w.run(1.5);
    expect(it.wet).toBe(true);
    expect(Math.hypot(it.x - w.me.tf.pos.x, it.z - w.me.tf.pos.z)).toBeGreaterThan(13);
    expect(w.toys.far.field.awake).toBe(true);
    expect(waterLook.uFarBox.value.z).toBeGreaterThan(0);
    expect(w.stage.sound).toHaveBeenCalledWith('sfx_fs_water', expect.objectContaining({ pos: expect.anything() }));
  });

  it('stays with what last splashed, though something else floats elsewhere', async () => {
    const w = await setup(), far = w.toys.far.field, moved = vi.spyOn(far, 'refresh'), followed = vi.spyOn(far, 'follow');
    // Two ducks, out of reach of the player's grid and of each other's.
    const duck = THROWABLES.find((k) => k.id === 'duck')!;
    w.toys.thrown.throw(duck, 20, 6, 32, 0, 0, 0);
    w.run(2);
    const [first] = w.out();
    w.toys.thrown.throw(duck, 44, 6, 32, 0, 0, 0);
    w.run(2);
    expect(w.out().every((d) => d.wet)).toBe(true);
    expect(far.covers(44, 32)).toBe(true);
    moved.mockClear();
    followed.mockClear();
    w.run(6);
    expect(first.live).toBe(true);
    expect(followed.mock.calls.length + moved.mock.calls.length).toBeLessThan(3);
    expect(far.covers(w.out()[1].x, w.out()[1].z)).toBe(true);
  });

  it('its far ripples spread as fast on any screen', async () => {
    const steps = async (hz: number) => {
      const w = await setup(), step = vi.spyOn(w.toys.far.field, 'step'), view = { now: 1000, entities: [w.me] };
      for (let i = 0; i < hz; i++) w.toys.frame(view as never, null, w.me as never, 2000 + i / hz, 1 / hz, true, 'high');
      return step.mock.calls.length;
    };
    for (const hz of [30, 60, 144]) expect(Math.abs((await steps(hz)) - 60)).toBeLessThanOrEqual(1);
  });

  it('stands still while the game is paused', async () => {
    const w = await setup();
    w.toss(0.5);
    const [it] = w.out();
    // The water runs on for a quarter of a second after the last tick.
    w.run(0.3, true);
    const at = [it.x, it.y, it.z];
    w.run(1, true);
    expect([it.x, it.y, it.z]).toEqual(at);
  });

  it('is called off by a pause, also when the last frame before it ran no tick', async () => {
    const w = await setup();
    w.hand.down = w.hand.pressed = true;
    w.run(0.5);
    // The tab was hidden for a while: seconds later the pause menu is up, and nothing has ticked.
    w.skip(5);
    w.run(1, true);
    expect(w.stage.arm).toHaveBeenLastCalledWith('down', 0);
    const dots = w.toys.view.root.getObjectByName('thrown_aim') as THREE.InstancedMesh;
    expect(dots.visible).toBe(false);
    w.hand.down = false;
    w.run(1);
    expect(w.out()).toHaveLength(0);
  });

  it('throws what was aimed, though the next thing is picked while the arm swings', async () => {
    const w = await setup();
    w.hand.down = w.hand.pressed = true;
    w.run(0.3);
    w.hand.down = false;
    w.run(0.1);
    w.hand.next = true;
    w.run(0.3);
    expect(w.out().map((i) => i.kind.id)).toEqual([THROWABLES[0].id]);
    w.toss(0.3);
    expect(w.out().map((i) => i.kind.id).sort()).toEqual([THROWABLES[0].id, THROWABLES[1].id].sort());
  });

  it('loses no press: taps four times a second all throw, and one made in a roll waits for its end', async () => {
    const w = await setup();
    for (let n = 0; n < 6; n++) {
      w.hand.down = w.hand.pressed = true;
      w.run(0.1);
      w.hand.down = false;
      w.run(0.15);
    }
    w.run(0.3);
    expect(w.out()).toHaveLength(6);

    const r = await setup();
    r.hand.free = false;
    r.hand.down = r.hand.pressed = true;
    r.run(0.4);
    r.hand.free = true;
    r.run(0.3);
    expect(r.stage.arm).toHaveBeenLastCalledWith('back', expect.any(Number));
    r.hand.down = false;
    r.run(0.3);
    expect(r.out()).toHaveLength(1);
    // Let go before the roll ends: forgotten.
    r.hand.free = false;
    r.hand.down = r.hand.pressed = true;
    r.run(0.1);
    r.hand.down = false;
    r.run(0.2);
    r.hand.free = true;
    r.run(0.5);
    expect(r.out()).toHaveLength(1);
  });

  it('meets the walls of a cell that got its shapes after something flew there', async () => {
    const w = await setup();
    const land = () => { const { x, z } = w.out().at(-1)!; return [x, z]; };
    w.toss(0.3);
    w.run(0.6);
    expect(land()[1]).toBeGreaterThan(17);
    w.toys.thrown.clear();
    w.cell.shapes = [{ kind: 'box', pos: [32, 6, 17], half: [6, 4, 0.5], yaw: 0 }];
    w.cell.changes++;
    w.toss(0.3);
    w.run(0.6);
    expect(land()[1]).toBeLessThan(16.5);
  });

  it('goes through all six things, and says which', async () => {
    const w = await setup(), said: string[] = [];
    for (let i = 0; i < THROWABLES.length; i++) {
      w.hand.next = true;
      w.run(0.1);
      said.push(w.stage.say.mock.lastCall![0] as string);
    }
    expect(new Set(said).size).toBe(THROWABLES.length);
    expect(said.at(-1)).toBe(THROWABLES[0].name);
  });

  it('keeps nothing out in flight, nor in the scene when it goes', async () => {
    const w = await setup();
    w.toss(0.5);
    w.away(true);
    w.run(0.1);
    expect(w.out()).toHaveLength(0);
    w.toss(0.5);
    expect(w.out()).toHaveLength(0);
    w.engine.dispose();
    expect(waterLook.uFar.value).toBe(STILL);
    expect(waterLook.uFarBox.value.z).toBe(0);
  });

  it('draws nothing until something is out, and then all of it in one go', async () => {
    const w = await setup(), things = w.toys.view.root.getObjectByName('thrown_things') as THREE.BatchedMesh;
    const shown = () => Array.from({ length: things.instanceCount }, (_, i) => i).filter((i) => things.getVisibleAt(i));
    w.run(0.1);
    expect(w.toys.view.root.children.filter((o) => o.visible)).toEqual([]);
    w.toss(0.3);
    w.hand.next = true;
    w.run(0.05);
    w.toss(0.1);
    expect(w.toys.view.root.children.filter((o) => o.visible)).toEqual([things]);
    expect(shown().length).toBe(w.out().length);
    // Each with its own shape.
    expect(new Set(shown().map((i) => things.getGeometryIdAt(i))).size).toBe(2);
    w.toys.thrown.clear();
    w.run(0.1);
    expect(shown()).toEqual([]);
    expect(things.visible).toBe(false);
  });
});
