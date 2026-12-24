import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { layWater } from '../../src/world/water/rivers';
import { RippleField } from '../../src/world/water/RippleField';
import { Gaps } from '../../src/world/water/sheet';
import type { Stream } from '../../src/world/water/modelWater';
import type { FallFoot, Spray } from '../../src/world/water/Spray';
import { Waders } from '../../src/world/water/Waders';
import { dryFeet, wading } from '../../src/world/water/wading';
import { WaterMap } from '../../src/world/water/WaterMap';

const LEVEL = 5, DT = 1 / 60;

/** A walker in a round pond, their feet `deep` under its surface. */
function setup(deep = 0.4, extra: Record<string, unknown> = { progress: {} }) {
  const { rivers, ponds } = layWater([{ id: 'test_pond', kind: 'pool', center: [32, 32], radius: 14, y: LEVEL }]);
  const map = new WaterMap(rivers, ponds), field = new RippleField(64);
  map.focus(32, LEVEL - deep, 32, 8);
  field.follow(32, 32, map.sample);
  const spray = { splash: vi.fn(), drip: vi.fn(), column: vi.fn() }, slots = Array.from({ length: 4 }, () => new THREE.Vector4());
  const gaps = new Gaps(slots), waders = new Waders(map, spray as unknown as Spray, gaps), press = vi.spyOn(field, 'press');
  const e = { id: 3, tf: { pos: { x: 32, y: LEVEL - deep, z: 32 }, prevPos: { x: 32, y: LEVEL - deep, z: 32 }, vel: { x: 0, y: 0, z: 0 } }, body: { radius: 0.35, height: 1.8 }, ...extra };
  let now = 100, tick = 0;
  return {
    e, map, field, spray, press, slots, gaps, waders,
    run: (seconds: number, vx = 0, vz = 0, falls: FallFoot[] = [], vy = 0, streams: Stream[] = []) => {
      for (let i = Math.round(seconds / DT); i > 0; i--) {
        e.tf.prevPos = { ...e.tf.pos };
        e.tf.pos.x += vx * DT;
        e.tf.pos.y += vy * DT;
        e.tf.pos.z += vz * DT;
        waders.frame({ now: ++tick, entities: [e] } as never, field, falls, streams, 1, (now += DT), 1);
        gaps.frame(DT);
        field.step();
      }
    },
  };
}
afterEach(dryFeet);

describe('walking in water', () => {
  it('puts a foot through the surface each step, left and right in turn', () => {
    const w = setup();
    w.run(1.5, 0, 3);
    const steps = w.press.mock.calls;
    // Three metres a second in strides of about 1.1 m.
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(steps.length).toBeLessThanOrEqual(6);
    const sides = steps.map(([x]) => Math.sign(x - 32));
    for (let i = 1; i < sides.length; i++) expect(sides[i]).toBe(-sides[i - 1]);
    expect(w.spray.splash.mock.calls.length).toBe(steps.length);
    expect(w.field.peak).toBeGreaterThan(0.01);
  });

  it('splashes harder at a run than at a walk', () => {
    const size = (speed: number) => {
      const w = setup();
      w.run(1.2, 0, speed);
      return Math.max(...w.spray.splash.mock.calls.map((c) => c[3] as number));
    };
    expect(size(7)).toBeGreaterThan(size(2) * 1.8);
  });

  it('to the chest it swirls, with a smaller splash than at the knee', () => {
    const size = (deep: number) => {
      const w = setup(deep);
      w.run(1.5, 0, 3);
      expect(w.field.peak).toBeGreaterThan(0.005);
      return Math.max(...w.spray.splash.mock.calls.map((c) => c[3] as number));
    };
    expect(size(1.2)).toBeLessThan(size(0.4) * 0.6);
  });

  it('splashes once for every jump in, from any height, however many ticks a frame has', () => {
    const missed: string[] = [];
    for (const deep of [0.15, 0.4, 1.2]) for (const ticks of [1, 2, 3]) for (let i = 0; i < 24; i++) {
      const w = setup(deep), bed = LEVEL - deep, p = w.e.tf.pos;
      let vy = 0;
      p.y = LEVEL + 0.4 + i * 0.013;
      for (let f = 0; f < 40; f++) {
        for (let t = 0; t < ticks; t++) {
          vy -= 24 * DT;
          w.e.tf.prevPos = { ...p };
          p.y = Math.max(bed, p.y + vy * DT);
          if (p.y === bed) vy = 0;
        }
        w.waders.frame({ now: f * ticks, entities: [w.e] } as never, w.field, [], [], ticks, 100 + f * ticks * DT, 1);
      }
      if (w.spray.splash.mock.calls.length !== 1) missed.push(`${deep} ${ticks} ${i}: ${w.spray.splash.mock.calls.length}`);
    }
    expect(missed).toEqual([]);
  });

  it('under water is in the water: no drops fall there, and the steps sound wet', () => {
    const w = setup(3.4);
    w.run(1, 0, 2);
    expect(wading.depth).toBeCloseTo(3.4, 2);
    expect(w.spray.drip).not.toHaveBeenCalled();
    expect(w.press).not.toHaveBeenCalled();
    w.e.tf.pos.y = LEVEL + 0.2;
    w.run(0.5);
    expect(w.spray.drip).toHaveBeenCalled();
  });

  it('makes no steps standing still', () => {
    const w = setup();
    w.run(1);
    expect(w.press).not.toHaveBeenCalled();
  });

  it('jumping in makes a crown', () => {
    const w = setup(-1.5);
    w.run(0.5, 0, 0, [], -5);
    expect(w.spray.splash).toHaveBeenCalled();
    expect(Math.max(...w.spray.splash.mock.calls.map((c) => c[3] as number))).toBeGreaterThan(0.4);
  });

  it('drips after climbing out, less and less, and then is dry', () => {
    const w = setup(0.6);
    w.run(0.5, 0, 2);
    w.e.tf.pos.x += 40;
    w.run(1);
    const soon = w.spray.drip.mock.calls.length;
    expect(soon).toBeGreaterThan(8);
    w.run(1);
    expect(w.spray.drip.mock.calls.length - soon).toBeLessThan(soon);
    w.run(4);
    const dry = w.spray.drip.mock.calls.length;
    w.run(1);
    expect(w.spray.drip.mock.calls.length).toBe(dry);
  });

  it('tells the footsteps how deep the player stands, and only the player', () => {
    const w = setup(0.4);
    w.run(0.1);
    expect(wading.depth).toBeCloseTo(0.4, 5);
    w.e.tf.pos.x += 40;
    w.run(0.1);
    expect(wading.depth).toBe(0);
    const other = setup(0.4, { brain: {} });
    other.run(0.1);
    expect(wading.depth).toBe(0);
  });

  it('opens a waterfall round whoever stands under it, and splashes off their head', () => {
    const w = setup(0.4), fall: FallFoot = { x: 32, y: LEVEL, z: 32, width: 6, drop: 10, ax: 1, az: 0, lean: [0, 0], drawn: [0, 0] };
    w.run(0.3, 0, 0, [fall]);
    expect(w.slots.some((s) => s.w > 0.4 && Math.abs(s.x - 32) < 0.1)).toBe(true);
    expect(w.spray.splash.mock.calls.some((c) => (c[1] as number) > LEVEL + 1)).toBe(true);
  });
});

describe('in a fountain', () => {
  // As the sim has it: solid right across, 10 cm over the water.
  const BASIN = { x: 32, y: LEVEL, z: 32, r: 3, depth: 0.35 };
  const JET = { x: 32, y: LEVEL, z: 30.5, vx: 0, vy: 6, vz: 1.4, time: 1.22, width: 0.12 };
  function fountain() {
    const w = setup(-0.1);
    w.map.setBasins([BASIN]);
    w.field.follow(32, 32, w.map.sample);
    return w;
  }

  it('lets the player down into the water, whose floor the sim has above it', () => {
    const w = fountain();
    w.run(0.1);
    expect(wading.depth).toBeCloseTo(0.28, 2);
    expect(wading.sunk).toBeCloseTo(0.38, 2);
    w.run(0.8, 2);
    expect(w.press).toHaveBeenCalled();
    expect(w.field.peak).toBeGreaterThan(0.005);
  });

  it('brings them up again towards the rim, and as they jump', () => {
    const w = fountain();
    expect(w.map.sink(32, LEVEL + 0.1, 32 + 2.95, true)).toBe(0);
    let last = w.map.sink(32, LEVEL + 0.1, 32, true);
    for (let d = 2; d < 3; d += 0.02) {
      const s = w.map.sink(32, LEVEL + 0.1, 32 + d, true);
      expect(last - s).toBeLessThan(0.02 + 0.1 * Number(s === 0));
      last = s;
    }
    let shown = -Infinity;
    for (let h = 0; h < 2; h += 0.02) {
      const y = h - w.map.sink(32, LEVEL + h, 32, false);
      expect(y).toBeGreaterThanOrEqual(shown - 1e-9);
      if (h > 0) expect(y - shown).toBeLessThan(0.06);
      shown = y;
    }
    expect(w.map.sink(32, LEVEL + 1.5, 32, false)).toBe(0);
  });

  it('leaves them on top of the stone in the middle, when that is what they stand on', () => {
    const w = fountain();
    w.e.tf.pos.y = LEVEL + 0.6;
    w.run(0.1);
    expect(wading.sunk).toBe(0);
    expect(w.map.sink(32, LEVEL + 0.6, 32, false)).toBeGreaterThan(0.3);
  });

  it('walking in over the rim is no jump', () => {
    const w = fountain();
    w.e.tf.pos.x = 32 + 3.6;
    w.run(0.1);
    w.run(1.2, -3);
    expect(wading.sunk).toBeGreaterThan(0.3);
    expect(Math.max(0, ...w.spray.splash.mock.calls.map((c) => c[3] as number))).toBeLessThan(0.5);
  });

  it('a bull on its own wades too, with no body in the sim', () => {
    const w = setup(0.4, { mount: { rider: null }, body: undefined });
    w.run(1.5, 0, 6);
    expect(w.press).toHaveBeenCalled();
    expect(w.spray.splash).toHaveBeenCalled();
    const ridden = setup(0.4, { mount: { rider: 7 }, body: undefined });
    ridden.run(1, 0, 6);
    expect(ridden.press).not.toHaveBeenCalled();
  });

  it('lets the bull down as far as its rider', () => {
    const w = fountain();
    Object.assign(w.e, { riding: { state: 'riding' } });
    w.run(0.1);
    expect(wading.bull).toBeGreaterThan(0.3);
    expect(wading.bull).toBe(wading.sunk);
    Object.assign(w.e, { riding: undefined, progress: undefined, mount: { rider: null } });
    w.run(0.1);
    expect(wading.bull).toBeGreaterThan(0.3);
    expect(wading.sunk).toBe(0);
  });

  it('leaves the bull where it stands while someone climbs on or off', () => {
    const w = fountain(), bull = { id: 9, tf: { pos: { x: 60, y: LEVEL, z: 60 } }, mount: { rider: 3 } };
    const see = () => w.waders.frame({ now: 1, entities: [w.e, bull] } as never, w.field, [], [], 1, 200, 1);
    // The rider is in the basin, the bull on dry ground beside it; then the other way round.
    Object.assign(w.e, { riding: { state: 'mounting', mount: 9 } });
    see();
    expect(wading.sunk).toBeGreaterThan(0.3);
    expect(wading.bull).toBe(0);
    [w.e.tf.pos, bull.tf.pos] = [bull.tf.pos, w.e.tf.pos];
    w.e.tf.prevPos = w.e.tf.pos;
    see();
    expect(wading.sunk).toBe(0);
    expect(wading.bull).toBeGreaterThan(0.3);
    // Off again: the bull has no rider from the first moment, and speaks for itself.
    Object.assign(w.e, { riding: { state: 'dismounting', mount: 9 } });
    Object.assign(bull, { mount: { rider: null }, body: undefined });
    Object.assign(bull.tf, { prevPos: bull.tf.pos });
    see();
    expect(wading.bull).toBeGreaterThan(0.3);
  });

  it('parts a jet a long way from where it leaves the stone', () => {
    const w = fountain(), streams = Array.from({ length: 80 }, (_, i) => ({ ...JET, x: 32 + 40 * Math.sin(i), z: 32 + 40 * Math.cos(i), vx: -8 * Math.sin(i), vz: -8 * Math.cos(i), time: 5, vy: 24.5 }));
    w.run(0.2, 0, 0, [], 0, streams);
    expect(w.slots.some((g) => g.w > 0)).toBe(true);
  });

  it('splashes in from a jump, once', () => {
    const w = fountain();
    w.e.tf.pos.y = LEVEL + 1.4;
    w.run(0.26, 0, 0, [], -5);
    w.run(0.3);
    expect(w.spray.splash.mock.calls.length).toBe(1);
  });

  it('parts a jet that comes down on someone, and leaves one that misses alone', () => {
    const w = fountain();
    w.run(0.3, 0, 0, [], 0, [{ ...JET, x: 34 }]);
    expect(w.slots.every((g) => g.w === 0)).toBe(true);
    w.run(0.3, 0, 0, [], 0, [JET]);
    const gap = w.slots.find((g) => g.w > 0)!;
    expect(gap.x).toBeCloseTo(32);
    expect(gap.y).toBeGreaterThan(LEVEL);
    expect(gap.y).toBeLessThan(LEVEL + 1.8);
    expect(w.spray.splash).toHaveBeenCalled();
    w.run(1.5, 0, 0);
    expect(w.slots.every((g) => g.w === 0)).toBe(true);
  });
});
