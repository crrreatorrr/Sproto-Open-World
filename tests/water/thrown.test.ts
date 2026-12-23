import { describe, expect, it } from 'vitest';
import type { Stream } from '../../src/world/water/modelWater';
import type { FallFoot } from '../../src/world/water/Spray';
import { THROWABLES, throwVelocity } from '../../src/world/water/throwables';
import { MOST, RATE, Thrown, foresee, type Item, type Stirs, type Surroundings } from '../../src/world/water/thrown';
import type { Basin } from '../../src/world/water/WaterMap';

const kind = (id: string) => THROWABLES.find((k) => k.id === id)!;

interface Lake {
  depth?: number;
  u?: number;
  w?: number;
  /** Bed under everything (m). */
  floor?: number;
  bowls?: Basin[];
  streams?: Stream[];
  falls?: FallFoot[];
  slope?: number;
  dry?: boolean;
  wall?: number;
}

/** Water everywhere, its surface at 0. */
function pool(o: Lake = {}) {
  const depth = o.depth ?? 3, floor = o.floor ?? -depth;
  const dents: { x: number; y: number; depth: number; r: number }[] = [], splashes: number[] = [], columns: number[] = [], sounds: string[] = [];
  let wakes = 0, parts = 0;
  const around: Surroundings = {
    water: (_slot, _x, _z, top, out) => {
      if (o.dry || top < 0) return false;
      Object.assign(out, { y: 0, depth, u: o.u ?? 0, w: o.w ?? 0 });
      return true;
    },
    waves: (_x, _y, _z, out) => { Object.assign(out, { h: 0, sx: o.slope ?? 0, sz: 0 }); },
    ground: () => floor,
    solid: (x, _y, _z, dx, _dy, _dz, _r, out) => {
      if (o.wall === undefined || x > o.wall || x + dx <= o.wall) return false;
      Object.assign(out, { t: (o.wall - x) / dx, nx: -1, ny: 0, nz: 0 });
      return true;
    },
    bowls: o.bowls ?? [], streams: o.streams ?? [], falls: o.falls ?? [],
  };
  const stirs: Stirs = {
    dent: (x, y, _z, r, d) => { dents.push({ x, y, r, depth: d }); },
    wake: () => { wakes++; },
    part: () => { parts++; },
    splash: (_x, _y, _z, size) => { splashes.push(size); },
    column: (_x, _y, _z, up) => { columns.push(up); },
    sound: (what) => { sounds.push(what); },
  };
  const thrown = new Thrown(around, stirs);
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) {
      thrown.update(1 / 60);
      each?.();
    }
  };
  return { thrown, run, around, dents, splashes, columns, sounds, wakes: () => wakes, parts: () => parts };
}
const up = (it: Item) => 1 - 2 * (it.qx * it.qx + it.qz * it.qz);

describe('a thrown thing', () => {
  it('flies as a throw should: with no air drag, the closed form', () => {
    const w = pool({ dry: true, floor: -1000 });
    const it = w.thrown.throw({ ...kind('stone'), air: 0 }, 0, 0, 0, 6, 8, 0);
    w.run(1);
    expect(it.x).toBeCloseTo(6, 1);
    expect(it.y).toBeCloseTo(8 - 4.905, 0);
  });

  it('floats with as much of it under as it weighs', () => {
    for (const id of ['duck', 'ball', 'bomb', 'boat']) {
      const w = pool();
      const k = { ...kind(id), fuse: undefined };
      const it = w.thrown.throw(k, 0, 0.5, 0, 0, 0, 0);
      w.run(12);
      expect(it.live, id).toBe(true);
      expect(it.under, id).toBeCloseTo(k.density, 1);
      expect(Math.abs(it.vy), id).toBeLessThan(0.05);
    }
  });

  it('sinks if it is heavier than water, no faster than drag allows, and lies on the bed until it goes', () => {
    const w = pool({ depth: 6 });
    const it = w.thrown.throw(kind('rock'), 0, 1, 0, 0, 0, 0);
    let fastest = 0;
    w.run(4, () => { if (it.under === 1) fastest = Math.max(fastest, -it.vy); });
    const k = it.kind, vt = Math.sqrt(((8 / 3) * 9.81 * k.r * (k.density - 1)) / k.water);
    expect(fastest).toBeLessThan(vt * 1.05);
    expect(it.y).toBeCloseTo(-6 + k.r, 1);
    w.run(16);
    expect(it.live).toBe(false);
    expect(w.thrown.count).toBe(0);
  });

  it('drifts at the speed of the current', () => {
    const w = pool({ u: 1.4, w: -0.5 });
    const it = w.thrown.throw(kind('duck'), 0, 0.3, 0, 0, 0, 0);
    w.run(8);
    expect(it.vx).toBeCloseTo(1.4, 1);
    expect(it.vz).toBeCloseTo(-0.5, 1);
  });

  it('slides down the face of a wave', () => {
    const w = pool({ slope: 0.1 });
    const it = w.thrown.throw(kind('duck'), 0, 0.2, 0, 0, 0, 0);
    w.run(2);
    expect(it.vx).toBeLessThan(-0.2);
  });

  it('digs a bigger crater the harder it hits, and the crater closes on a jet', () => {
    const drop = (id: string, v: number) => {
      const w = pool();
      w.thrown.throw(kind(id), 0, 0.5, 0, 0, -v, 0);
      w.run(1.5);
      return { size: Math.max(...w.splashes), dent: Math.max(...w.dents.map((d) => d.depth)), jets: w.columns.length };
    };
    const pebble = drop('stone', 6), soft = drop('rock', 1), hard = drop('rock', 10);
    expect(hard.size).toBeGreaterThan(soft.size);
    expect(soft.size).toBeGreaterThan(pebble.size);
    expect(hard.dent).toBeGreaterThan(pebble.dent * 2);
    expect(hard.dent).toBeLessThanOrEqual(0.26);
    expect(pebble.jets).toBe(1);
    expect(hard.jets).toBe(1);
  });

  it('skips a flat stone thrown low and fast, fewer times when thrown slower, and never one lobbed in', () => {
    const skips = (vx: number, vy: number) => {
      const w = pool();
      const it = w.thrown.throw(kind('stone'), 0, 1, 0, vx, vy, 0);
      w.run(6);
      expect(it.wet).toBe(true);
      // Each hop only skims it, and throws up a little water. The plunge comes once, at the end.
      expect(w.sounds.filter((s) => s !== 'skip')).toEqual(['plop']);
      expect(w.columns.length - it.skips).toBeLessThanOrEqual(1);
      return { n: it.skips, sounds: w.sounds.filter((s) => s === 'skip').length };
    };
    const fast = skips(18, 0.5), slow = skips(11, 0);
    expect(fast.n).toBeGreaterThanOrEqual(5);
    expect(fast.n).toBeLessThanOrEqual(20);
    expect(slow.n).toBeGreaterThanOrEqual(2);
    expect(slow.n).toBeLessThan(fast.n);
    expect(fast.sounds).toBe(fast.n);
    expect(skips(5, 9).n).toBe(0);
  });

  it('is carried down by a waterfall, and light things more than heavy ones', () => {
    const fall: FallFoot = { x: 0, y: 0, z: 0, width: 6, drop: 14, ax: 0, az: 1, lean: [0, 0] };
    const speed = (id: string, falls: FallFoot[]) => {
      const w = pool({ falls });
      const it = w.thrown.throw(kind(id), -0.4, 9, 0, 0, 0, 0);
      w.run(0.4);
      return { vy: it.vy, sprayed: w.splashes.length, wetted: it.inFall && w.parts() > 0 };
    };
    const dry = speed('ball', []), ball = speed('ball', [fall]), rock = speed('rock', [fall]);
    expect(ball.vy).toBeLessThan(dry.vy * 1.8);
    expect(ball.vy).toBeLessThan(rock.vy);
    expect(ball.sprayed).toBeGreaterThan(2);
    expect(ball.wetted).toBe(true);
    // It bursts in once, not at every step.
    const burst = pool({ falls: [{ ...fall, x: 3 }] });
    burst.thrown.throw(kind('rock'), 0, 8, 0, 8, 0, 0);
    burst.run(0.5);
    expect(burst.sounds.filter((q) => q === 'splash')).toHaveLength(1);
    // Off to the side of the sheet it falls as if there were none.
    const w = pool({ falls: [{ ...fall, z: 20 }] });
    const it = w.thrown.throw(kind('ball'), -0.4, 9, 0, 0, 0, 0);
    w.run(0.4);
    expect(it.vy).toBeCloseTo(dry.vy, 3);
  });

  it('is lifted by a fountain jet: a ball rises, a rock does not', () => {
    const jet: Stream = { x: 0, y: 0.5, z: 0, vx: 0, vy: 7, vz: 0, time: 1.4, width: 0.1 };
    const rise = (id: string) => {
      const w = pool({ streams: [jet] });
      const it = w.thrown.throw(kind(id), 0, 1.4, 0, 0, 0, 0);
      let top = 0;
      w.run(1.2, () => { top = Math.max(top, it.y); });
      return top;
    };
    expect(rise('ball')).toBeGreaterThan(1.9);
    expect(rise('rock')).toBeLessThan(1.5);
  });

  it('floats into the corner of a square basin, and no further', () => {
    const yaw = 0.6, bowls: Basin[] = [{ x: 0, y: 1, z: 0, r: 4, depth: 0.16, shape: { hx: 4, hz: 3, square: true, yaw } }];
    const w = pool({ dry: true, floor: 0, bowls });
    // Towards the corner at (4, 3) in the basin's own frame.
    const c = Math.cos(yaw), n = Math.sin(yaw), way = { x: 4 * c + 3 * n, z: -4 * n + 3 * c };
    const i = w.thrown.throw(kind('duck'), way.x * 0.7, 1.4, way.z * 0.7, way.x, 0, way.z);
    let far = 0;
    w.run(4, () => {
      const lx = i.x * c - i.z * n, lz = i.x * n + i.z * c;
      if (i.wet) {
        expect(Math.abs(lx)).toBeLessThan(4);
        expect(Math.abs(lz)).toBeLessThan(3);
      }
      far = Math.max(far, Math.hypot(lx, lz));
    });
    expect(far).toBeGreaterThan(4.05);
    expect(i.y).toBeGreaterThan(0.9);
  });

  it('stays in a fountain bowl, whatever lies below, and lands in the upper bowl if it is thrown there', () => {
    const bowls: Basin[] = [{ x: 0, y: 1, z: 0, r: 1.7, depth: 0.35 }, { x: 0, y: 2.2, z: 0, r: 0.9, depth: 0.2 }];
    const w = pool({ dry: true, floor: 0, bowls });
    const low = w.thrown.throw(kind('duck'), 1.1, 1.6, 0, 0.7, 0, 0.4);
    const high = w.thrown.throw(kind('ball'), 0.2, 3, 0, 0, 0, 0);
    w.run(6);
    expect(Math.hypot(low.x, low.z)).toBeLessThan(1.7);
    expect(low.level).toBe(1);
    expect(low.y).toBeGreaterThan(0.95);
    expect(high.level).toBe(2.2);
    expect(high.y).toBeGreaterThan(2.15);
  });

  it('bounces on land, comes to rest, and stops at a wall', () => {
    const w = pool({ dry: true, floor: 0, wall: 4 });
    const it = w.thrown.throw(kind('ball'), 0, 1.5, 0, 7, 2, 0);
    w.run(1.2);
    expect(it.x).toBeLessThan(4);
    expect(w.sounds).toContain('bounce');
    w.run(9);
    expect(it.y).toBeCloseTo(it.kind.r, 1);
    expect(Math.hypot(it.vx, it.vz)).toBeLessThan(0.3);
    expect(w.dents.length).toBe(0);
  });

  it('keeps a duck the right way up, and sets it upright again after a tumble', () => {
    const w = pool();
    const it = w.thrown.throw(kind('duck'), 0, 0.4, 0, 1, 0, 0);
    Object.assign(it, { qx: 0.9, qy: 0, qz: 0, qw: 0.435 });
    expect(up(it)).toBeLessThan(0);
    w.run(5);
    expect(up(it)).toBeGreaterThan(0.97);
  });

  it('goes off after its fuse, throws up a column and pushes what floats near', () => {
    const w = pool();
    const duck = w.thrown.throw(kind('duck'), 1.5, 0.1, 0, 0, 0, 0);
    w.run(2);
    const bomb = w.thrown.throw(kind('bomb'), 0, 1, 0, 0, -3, 0);
    w.run(1);
    expect(bomb.live).toBe(false);
    expect(w.sounds).toContain('burst');
    expect(Math.max(...w.columns)).toBeGreaterThan(8);
    expect(duck.x).toBeGreaterThan(1.7);
  });

  it('is not pushed through a wall, by a walker or by another thing', () => {
    const w = pool({ dry: true, floor: 0, wall: 2 });
    const duck = w.thrown.throw(kind('duck'), 1.6, 0.2, 0, 0, 0, 0), rock = w.thrown.throw(kind('rock'), 0.9, 0.3, 0, 4, 0, 0);
    w.run(0.5);
    for (let x = 0; x < 2; x += 0.05) {
      w.thrown.shove(x, 0, 0, 0.35, 1.8, 3, 0);
      w.run(1 / 60);
      expect(duck.x).toBeLessThanOrEqual(2);
      expect(rock.x).toBeLessThanOrEqual(2);
    }
  });

  it('slides along what it hits', () => {
    const w = pool({ dry: true, floor: -50, wall: 1 });
    const it = w.thrown.throw({ ...kind('ball'), air: 0 }, 0.9, 0, 0, 6, 0, 3);
    w.run(1);
    expect(it.x).toBeLessThanOrEqual(1);
    expect(it.z).toBeCloseTo(3, 1);
  });

  it('lasts as long as it is carried, and then lies for a while', () => {
    // Bars in the river it runs aground on, and is washed over.
    const w = pool({ u: 1.5, depth: 0.1, floor: 0.1 }), it = w.thrown.throw(kind('duck'), 0, 0.5, 0, 0, 0, 0);
    w.run(25);
    expect(it.live).toBe(true);
    expect(it.x).toBeGreaterThan(20);
    const dry = pool({ dry: true, floor: 0 }), lies = dry.thrown.throw(kind('duck'), 0, 0.5, 0, 0, 0, 0);
    dry.run(25);
    expect(lies.live).toBe(false);
  });

  it('is shoved by a walker, and not by the hand that threw it', () => {
    const w = pool({ dry: true, floor: 0 });
    const it = w.thrown.throw(kind('ball'), 0.5, 1, 0, 0, 0, 0);
    w.thrown.shove(0, 0, 0, 0.35, 1.8, 4, 0);
    expect(it.vx).toBe(0);
    w.run(4);
    const x = it.x;
    w.thrown.shove(x - 0.5, 0, 0, 0.35, 1.8, 4, 0);
    expect(it.vx).toBeGreaterThan(3);
  });

  it('keeps to its limit, and stays finite in rough treatment', () => {
    const jet: Stream = { x: 0, y: 0, z: 0, vx: 0, vy: 12, vz: 0, time: 2.4, width: 0.3 };
    const fall: FallFoot = { x: 0, y: 0, z: 0, width: 6, drop: 14, ax: 0, az: 1, lean: [0, 0] };
    const w = pool({ streams: [jet], falls: [fall], u: 4, slope: 0.5 });
    for (let i = 0; i < 40; i++) {
      w.thrown.throw(THROWABLES[i % THROWABLES.length], 0, 5, 0, (i % 5) * 6 - 12, 9, (i % 3) * 8 - 8);
      w.run(0.15);
      expect(w.thrown.count).toBeLessThanOrEqual(MOST);
      for (const it of w.thrown.items) if (it.live) for (const v of [it.x, it.y, it.z, it.vx, it.vy, it.vz, it.qw]) expect(Number.isFinite(v)).toBe(true);
    }
    expect(Math.max(...w.dents.map((d) => Math.abs(d.depth)))).toBeLessThanOrEqual(0.31);
  });

  it('makes no waves and takes no time when nothing is out', () => {
    const w = pool();
    w.run(1);
    expect(w.dents.length + w.wakes()).toBe(0);
  });

  it('is foreseen where it lands on a hillside, however steep', () => {
    for (const slope of [0.2, 0.5, 0.8, 1.2]) for (const held of [0, 0.2, 0.4, 0.6, 0.9]) for (const id of ['duck', 'rock']) {
      const w = pool({ dry: true }), hill = (x: number) => Math.max(0, x - 1) * slope;
      w.around.ground = hill;
      const v = throwVelocity(kind(id), { x: 1, y: 0, z: 0 }, held), path = new Float32Array(3 * 40);
      const n = foresee(kind(id), w.around, { x: 0, y: 1.6, z: 0 }, v, path, 40), end = path[(n - 1) * 3];
      const it = w.thrown.throw(kind(id), 0, 1.6, 0, v.x, v.y, v.z);
      while (it.touched < 0 && it.live) w.thrown.update(1 / 120);
      expect(n, `${id} ${slope} ${held}`).toBeLessThan(40);
      expect(Math.abs(end - it.x), `${id} ${slope} ${held}`).toBeLessThan(0.6);
    }
  });

  it('is foreseen where it lands', () => {
    const w = pool({ floor: -3 }), k = kind('rock');
    const v = throwVelocity(k, { x: 1, y: 0, z: 0 }, 1), out = new Float32Array(60 * 3);
    const n = foresee(k, w.around, { x: 0, y: 1.5, z: 0 }, v, out, 60);
    const it = w.thrown.throw(k, 0, 1.5, 0, v.x, v.y, v.z);
    let x = 0;
    for (let i = 0; i < 4 * RATE && !it.wet; i++) {
      w.thrown.update(1 / RATE + 1e-9);
      x = it.x;
    }
    expect(n).toBeGreaterThan(5);
    expect(out[(n - 1) * 3 + 1]).toBe(0);
    expect(Math.abs(out[(n - 1) * 3] - x)).toBeLessThan(0.6);
  });

  it('bounces off a steep wall of the land, and does not hop up on to it', () => {
    // Flat, then a wall 4 m high within 30 cm; from either side.
    for (const side of [1, -1]) {
      const w = pool({ dry: true });
      w.around.ground = (x) => Math.min(4, Math.max(0, (x * side - 3) * 13));
      const it = w.thrown.throw(kind('rock'), 0, 1.5, 0, 12 * side, 1, 0);
      let jump = 0, y = it.y, furthest = 0;
      w.run(3, () => {
        jump = Math.max(jump, it.y - y);
        y = it.y;
        furthest = Math.max(furthest, it.x * side);
      });
      expect(jump).toBeLessThan(0.08);
      expect(furthest).toBeLessThan(3.2);
      expect(it.x * side).toBeLessThan(3);
      expect(it.y).toBeLessThan(0.5);
    }
  });

  it('rolls up a gentle bank as it did', () => {
    const w = pool({ dry: true });
    w.around.ground = (x) => Math.max(0, (x - 1) * 0.4);
    const it = w.thrown.throw(kind('ball'), 0, 0.4, 0, 7, 0, 0);
    let highest = 0;
    w.run(2, () => { highest = Math.max(highest, it.y); });
    expect(highest).toBeGreaterThan(0.7);
  });
});
