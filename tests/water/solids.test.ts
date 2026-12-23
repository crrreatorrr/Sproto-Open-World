import { describe, expect, it } from 'vitest';
import type { ColliderShape } from '../../src/content/world/format';
import { Solids } from '../../src/world/water/solids';
import type { Hit } from '../../src/world/water/thrown';
import type { Basin } from '../../src/world/water/WaterMap';

function setup(shapes: ColliderShape[], bowls: Basin[] = [], water: number | null = null) {
  const s = new Solids((cx, cz) => (cx === 0 && cz === 0 ? shapes : undefined), () => bowls, () => water);
  const hit: Hit = { t: 0, nx: 0, ny: 0, nz: 0, deep: 0 };
  return (from: number[], by: number[], r = 0.2) => (s.hit(from[0], from[1], from[2], by[0], by[1], by[2], r, hit) ? { ...hit } : null);
}
const wall: ColliderShape = { kind: 'box', pos: [30, 2, 30], half: [4, 2, 0.5], yaw: 0 };

describe('what a thrown thing hits', () => {
  it('a wall, from the front, at the ball’s own edge', () => {
    const h = setup([wall])([30, 1, 28], [0, 0, 4])!;
    expect(h.t).toBeCloseTo((2 - 0.5 - 0.2) / 4, 5);
    expect(h.nz).toBeCloseTo(-1, 5);
    expect(Math.abs(h.nx) + Math.abs(h.ny)).toBeCloseTo(0, 5);
  });

  it('a wall turned a quarter round', () => {
    const h = setup([{ ...wall, yaw: Math.PI / 2 }])([28, 1, 30], [4, 0, 0])!;
    expect(h.t).toBeCloseTo(1.3 / 4, 5);
    expect(h.nx).toBeCloseTo(-1, 5);
  });

  it('nothing when it flies over, falls short, or starts deep inside', () => {
    const hit = setup([wall]);
    expect(hit([30, 4.5, 28], [0, 0, 4])).toBeNull();
    expect(hit([30, 1, 28], [0, 0, 1])).toBeNull();
    expect(hit([30, 1, 30], [0, 0, 4])).toBeNull();
  });

  it('puts back what is a little way into it, by the shortest way', () => {
    const hit = setup([wall]), h = hit([30, 1, 29.4], [0, 0, 0.02])!;
    expect(h.t).toBe(0);
    expect(h.nz).toBeCloseTo(-1, 5);
    expect(h.deep).toBeCloseTo(0.1, 5);
    const post = setup([{ kind: 'cylinder', pos: [30, 1, 30], radius: 1, height: 2 }])([28.9, 1, 30], [0.02, 0, 0])!;
    expect(post.nx).toBeCloseTo(-1, 5);
    expect(post.deep).toBeCloseTo(0.1, 5);
  });

  it('a sloping box where it really is, on its own slope', () => {
    // Up along +x at 0.4 rad, then turned a quarter round: up along -z.
    const tilt = 0.4, slab: ColliderShape = { kind: 'box', pos: [30, 1, 30], half: [4, 0.1, 1], yaw: 0, tilt };
    for (const d of [-2, 0, 2]) {
      const h = setup([slab])([30 + d, 5, 30], [0, -6, 0], 0)!, turned = setup([{ ...slab, yaw: Math.PI / 2 }])([30, 5, 30 - d], [0, -6, 0], 0)!;
      expect(5 - 6 * h.t).toBeCloseTo(1 + 0.1 / Math.cos(tilt) + d * Math.tan(tilt), 4);
      expect([h.nx, h.ny, h.nz].map((v) => +v.toFixed(4) + 0)).toEqual([-Math.sin(tilt), Math.cos(tilt), 0].map((v) => +v.toFixed(4)));
      expect(turned.t).toBeCloseTo(h.t, 5);
      expect(turned.nz).toBeCloseTo(Math.sin(tilt), 4);
    }
    expect(setup([slab])([33, 1, 30], [-0.5, 0, 0], 0.1)).toBeNull();
  });

  it('the rim of a square basin from outside and from its water, turned as it is, and not from above', () => {
    const yaw = 0.5, hit = setup([], [{ x: 30, y: 1, z: 30, r: 4, depth: 0.2, shape: { hx: 4, hz: 2, square: true, yaw } }]);
    const c = Math.cos(yaw), n = Math.sin(yaw), out = (d: number) => [30 + d * n, 1, 30 + d * c];
    const h = hit(out(4), [-3 * n, 0, -3 * c])!;
    expect(h.t).toBeCloseTo((4 - 2.16 - 0.2) / 3, 5);
    expect(h.nx).toBeCloseTo(n, 5);
    expect(h.nz).toBeCloseTo(c, 5);
    const inner = hit(out(0), [3 * n, 0, 3 * c])!;
    expect(inner.t).toBeCloseTo((2 - 0.2) / 3, 5);
    expect(inner.nx).toBeCloseTo(-n, 5);
    expect(inner.nz).toBeCloseTo(-c, 5);
    expect(hit([30, 3, 30], [0, -2.5, 0])).toBeNull();
  });

  it('a post from the side, and its flat top', () => {
    const hit = setup([{ kind: 'cylinder', pos: [30, 1, 30], radius: 1, height: 2 }]);
    expect(hit([27, 1, 30], [3, 0, 0])!.t).toBeCloseTo((3 - 1.2) / 3, 5);
    const top = hit([30, 3, 30], [0, -2, 0])!;
    expect(top.ny).toBe(1);
    expect(top.t).toBeCloseTo(0.4, 5);
  });

  it('a cliff stands on dry land, and is not there over the river that runs out of it', () => {
    const cliff: ColliderShape = { kind: 'box', pos: [30, 10, 30], half: [10, 20, 4], yaw: 0 };
    expect(setup([cliff])([30, 12, 24], [0, 0, 3])).not.toBeNull();
    expect(setup([cliff], [], 11.8)([30, 12, 24], [0, 0, 3])).toBeNull();
  });

  it('a river runs over a sill that hardly reaches its surface', () => {
    const sill: ColliderShape = { kind: 'box', pos: [30, 0, 30], half: [4, 5, 1], yaw: 0 };
    expect(setup([sill], [], 4.9)([30, 5, 28], [0, 0, 2])).toBeNull();
    expect(setup([sill], [], 4)([30, 4.1, 28], [0, 0, 2])).not.toBeNull();
    expect(setup([sill])([30, 4.9, 28], [0, 0, 2])).not.toBeNull();
  });

  describe('a fountain', () => {
    // Bellmere's basin, whose collider is a solid drum right over the water.
    const drum: ColliderShape = { kind: 'cylinder', pos: [30, 0.5, 30], radius: 4, height: 1.02 };
    const basin: Basin = { x: 30, y: 0.9, z: 30, r: 3.8, depth: 0.35, post: { r: 0.8, top: 5 } };

    it('lets things into its water from above', () => {
      expect(setup([drum], [basin])([32, 2, 30], [0, -1.2, 0])).toBeNull();
    });

    it('stops what comes against its stone from outside, and from inside, but not over the top', () => {
      const hit = setup([drum], [basin]);
      expect(hit([25, 0.4, 30], [2, 0, 0])!.nx).toBeCloseTo(-1, 5);
      const inner = hit([32.5, 0.9, 30], [2, 0, 0])!;
      expect(inner.nx).toBeCloseTo(-1, 5);
      expect(32.5 + 2 * inner.t).toBeCloseTo(30 + 3.8 - 0.2, 5);
      expect(hit([32.5, 1.3, 30], [2, 0, 0])).toBeNull();
    });

    it('has a figure in the middle, as high as its highest stream', () => {
      const hit = setup([drum], [basin]);
      expect(hit([32, 3, 30], [-2, 0, 0])!.nx).toBeCloseTo(1, 5);
      expect(hit([32, 5.5, 30], [-2, 0, 0])).toBeNull();
    });

    it('stops a stone that rolls against its foot, and lets things under an upper bowl', () => {
      // The Aurora Lens: its water is a metre over the ground.
      const base: ColliderShape = { kind: 'cylinder', pos: [30, 1, 30], radius: 3, height: 2 }, low: Basin = { x: 30, y: 1.9, z: 30, r: 2.9, depth: 0.4 };
      const upper: Basin = { x: 30, y: 4, z: 30, r: 1.5, depth: 0.2 };
      const hit = setup([base], [low, upper]);
      expect(hit([26, 0.035, 30], [2, 0, 0], 0.1)!.nx).toBeCloseTo(-1, 5);
      expect(hit([28, 2.6, 30], [2, 0, 0], 0.1)).toBeNull();
    });

    it('may stand on a square base (the Zen fountain)', () => {
      const base: ColliderShape = { kind: 'box', pos: [30, 0.14, 30], half: [4.4, 0.14, 4.4], yaw: 0 };
      expect(setup([base], [{ x: 30, y: 0.2, z: 30, r: 4.1, depth: 0.16 }])([32, 1, 30], [0, -0.9, 0])).toBeNull();
    });

    it('puts nothing in the pool out of it, close to the edge of a square one too', () => {
      const base: ColliderShape = { kind: 'box', pos: [30, 0.1, 30], half: [4.4, 0.1, 4.4], yaw: 0 };
      const pool: Basin = { x: 30, y: 0.2, z: 30, r: 4.1, depth: 0.16, shape: { hx: 4.1, hz: 4.1, square: true, yaw: 0 } };
      const hit = setup([base], [pool]);
      for (const x of [33.9, 34, 34.05]) {
        const h = hit([x, 0.25, 30], [0.01, 0, 0], 0.3)!;
        expect([h.t, h.deep, h.nx]).toEqual([0, 0, -1]);
        // And it may always go back in.
        expect(hit([x, 0.25, 30], [-0.01, 0, 0], 0.3)).toBeNull();
      }
    });

    it('has a rim to land on, all the way round and no further', () => {
      const hit = setup([drum], [basin]), down = (x: number) => hit([x, 2, 30], [0, -1.5, 0], 0.1);
      const on = down(33.9)!;
      expect(on.ny).toBe(1);
      expect(2 - 1.5 * on.t).toBeCloseTo(1.01 + 0.1, 5);
      expect(down(33.6)).toBeNull();
      expect(down(34.2)).toBeNull();
    });

    it('keeps what stands over its water: a stem, a cap, a crown', () => {
      const cap: ColliderShape = { kind: 'cylinder', pos: [30, 5.5, 30], radius: 2.4, height: 0.7 };
      const h = setup([drum, cap], [basin])([32, 7, 30], [0, -2, 0], 0.1)!;
      expect(h.ny).toBe(1);
      expect(7 - 2 * h.t).toBeCloseTo(5.95, 5);
      // Thrown up against it from below.
      const under = setup([drum, cap], [basin])([32, 4, 30], [0, 2, 0], 0.1)!;
      expect(under.ny).toBe(-1);
      expect(4 + 2 * under.t).toBeCloseTo(5.05, 5);
    });
  });

  it('a well has a stone rim, a gable roof, and nothing between them', () => {
    const drum: ColliderShape = { kind: 'cylinder', pos: [30, 1.5, 30], radius: 1.5, height: 3 };
    const hit = setup([drum], [{ x: 30, y: 0.9, z: 30, r: 1.06, depth: 2.5 }]);
    // Down through the open side: into the water, or on the stone.
    expect(hit([30, 2, 30], [0, -1, 0], 0.1)).toBeNull();
    expect(hit([31.3, 2, 30], [0, -1, 0], 0.1)!.ny).toBe(1);
    expect(hit([28, 2, 30], [2, 0, 0], 0.1)).toBeNull();
    expect(hit([28, 0.6, 30], [2, 0, 0], 0.1)!.nx).toBeCloseTo(-1, 5);
    // The stone is 1.1 m high: a ball that clears it goes in.
    expect(hit([28.2, 1.3, 30], [1, 0, 0], 0.1)).toBeNull();
    expect(hit([28.2, 1, 30], [1, 0, 0], 0.1)).not.toBeNull();
    // The roof sheds it to its own side.
    const left = hit([29.3, 5, 30], [0, -4, 0], 0.1)!, right = hit([30.7, 5, 30], [0, -4, 0], 0.1)!;
    expect(left.nx).toBeLessThan(-0.3);
    expect(right.nx).toBeGreaterThan(0.3);
    expect(5 - 4 * left.t).toBeGreaterThan(2.5);
  });

  it('a round roof from any side, above and below (the Bellmere well)', () => {
    const drum: ColliderShape = { kind: 'cylinder', pos: [30, 1.5, 30], radius: 1.65, height: 3 };
    const well: Basin = { x: 30, y: 1, z: 30, r: 1.17, depth: 2.5, roof: { yaw: 0, round: true } }, hit = setup([drum], [well]);
    const height = (d: number, a: number) => { const h = hit([30 + d * Math.cos(a), 5, 30 + d * Math.sin(a)], [0, -4, 0], 0.01); return h ? 5 - 4 * h.t : null; };
    for (const a of [0, 0.8, 1.57, 2.5, 4]) {
      // As its model stands: 3.28 a metre out, 2.93 at 1.6, and nothing past 1.95.
      expect(Math.abs(height(1, a)! - 3.3)).toBeLessThan(0.1);
      expect(Math.abs(height(1.6, a)! - 2.95)).toBeLessThan(0.1);
      expect(height(2, a)).toBeNull();
    }
    const over = hit([31, 5, 30], [0, -4, 0], 0.1)!, below = hit([31, 2, 30], [0, 3, 0], 0.1)!;
    expect(over.nx).toBeGreaterThan(0.3);
    expect(over.ny).toBeGreaterThan(0.7);
    expect(below.ny).toBeLessThan(-0.7);
  });

  it('a gable roof the way its well is turned', () => {
    const drum: ColliderShape = { kind: 'cylinder', pos: [30, 1.5, 30], radius: 1.65, height: 3 };
    const at = (yaw: number) => setup([drum], [{ x: 30, y: 1, z: 30, r: 1.17, depth: 2.5, roof: { yaw, round: false } }]);
    const down = (hit: ReturnType<typeof setup>, x: number, z: number) => hit([30 + x, 5, 30 + z], [0, -3, 0], 0.01);
    // Its slopes run out 1.7 m to each side, and only 1.2 m along the ridge.
    expect(down(at(0), 1.5, 0)).not.toBeNull();
    expect(down(at(0), 0, 1.5)).toBeNull();
    expect(down(at(Math.PI / 2), 1.5, 0)).toBeNull();
    expect(down(at(Math.PI / 2), 0, 1.5)).not.toBeNull();
  });

  it('the face of a cliff whose middle is far off, in another cell', () => {
    const cliff: ColliderShape = { kind: 'box', pos: [30, 10, 46], half: [10, 31, 50], yaw: 0 };
    const s = new Solids((cx, cz) => (cx === 0 && cz === 0 ? [cliff] : []), () => [], () => null), hit: Hit = { t: 0, nx: 0, ny: 0, nz: 0, deep: 0 };
    expect(s.hit(30, 5, 98, 0, 0, -4, 0.2, hit)).toBe(true);
    expect(hit.nz).toBeCloseTo(1, 5);
  });

  it('looks the shapes up once for things that lie apart, not again for each of them', () => {
    let asked = 0;
    const s = new Solids(() => (asked++, [wall]), () => [], () => null), hit: Hit = { t: 0, nx: 0, ny: 0, nz: 0, deep: 0 };
    const round = () => { for (let i = 0; i < 12; i++) s.hit(5 + i * 5, 1, 30, 0.1, 0, 0, 0.2, hit); };
    round();
    const first = asked;
    round();
    expect(asked).toBe(first);
    s.forget();
    round();
    expect(asked).toBe(first * 2);
  });
});
