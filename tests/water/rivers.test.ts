import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WaterBody } from '../../src/content/world/format';
import { KNOWN_BEDS, bedOf } from '../../src/world/water/features';
import { depthAcross, layWater } from '../../src/world/water/rivers';
import { WaterMap, type WaterPoint } from '../../src/world/water/WaterMap';

/** The water that ships: every region's list, once each. */
const bodies = [...new Map(fs.readdirSync('public/world', { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(`public/world/${d.name}/region.json`))
  .flatMap((d) => (JSON.parse(fs.readFileSync(`public/world/${d.name}/region.json`, 'utf8')) as { water?: WaterBody[] }).water ?? []).map((b) => [b.id, b])).values()];
const { rivers, ponds } = layWater(bodies);
const river = (id: string) => rivers.find((r) => r.id === id)!;
const pond = (id: string) => ponds.find((p) => p.id === id)!;

describe('the shipped rivers and pools', () => {
  it('have the depths and banks the world was carved with', () => {
    const carved = new Map<string, { depth: number; bank: number }>();
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        const bank = o.bankWidth ?? o.bank;
        if (typeof o.id === 'string' && typeof o.depth === 'number' && typeof bank === 'number') carved.set(o.id, { depth: o.depth, bank });
        Object.values(o).forEach(walk);
      }
    };
    for (const f of ['overworld.json', ...fs.readdirSync('world-src').filter((d) => fs.existsSync(`world-src/${d}/terrain.json`)).map((d) => `${d}/terrain.json`)]) walk(JSON.parse(fs.readFileSync(`world-src/${f}`, 'utf8')));
    expect(bodies.length).toBeGreaterThan(15);
    for (const b of bodies) {
      expect(KNOWN_BEDS, b.id).toContain(b.id);
      expect(bedOf(b.id), b.id).toEqual(carved.get(b.id));
    }
  });

  it('run downhill at believable speeds, with rapids in some and none in the canal', () => {
    for (const r of rivers) for (const row of r.rows) {
      expect(row.v).toBeGreaterThan(0.2);
      expect(row.v).toBeLessThan(5);
      expect(Object.values(row).every(Number.isFinite)).toBe(true);
    }
    const whitest = (id: string) => Math.max(...river(id).rows.map((r) => r.white));
    expect(whitest('willowrun')).toBeGreaterThan(0.8);
    expect(whitest('brook')).toBeGreaterThan(0.6);
    expect(whitest('bell_canal')).toBeLessThan(0.05);
  });

  it('give way where they meet a pool, at its height', () => {
    const last = river('willowrun').rows.at(-1)!;
    expect(last.fade).toBe(0);
    expect(last.y).toBeCloseTo(pond('bellmere_harbour').y, 3);
    expect(river('willowrun').rows[200].fade).toBe(1);
  });

  it('know where a waterfall comes down', () => {
    const falls = pond('veilfalls_pool').inflows.filter((i) => i.drop > 0);
    expect(falls.length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...falls.map((f) => f.drop))).toBeCloseTo(50, 0);
  });

  it('foam only where water comes in, not where a river leaves', () => {
    expect(pond('bellmere_harbour').inflows.filter((i) => i.drop === 0)).toHaveLength(1);
    for (const p of ponds) for (const i of p.inflows) for (const r of rivers) if (i.drop === 0) expect(Math.hypot(r.rows[0].x - i.x, r.rows[0].z - i.z), `${r.id} in ${p.id}`).toBeGreaterThan(1);
  });

  it('never end in a straight edge on top of a wider river', () => {
    const brook = river('brook').rows;
    expect(brook.at(-1)!.fade).toBe(0);
    expect(brook.at(-4)!.fade).toBe(1);
  });

  it('are deepest in the middle and dry on the bank', () => {
    for (const b of [...rivers, ...ponds]) {
      const edge = b.kind === 'river' ? b.half : b.r;
      expect(depthAcross(b, 0)).toBeCloseTo(b.depth, 5);
      expect(depthAcross(b, edge + b.bank)).toBeCloseTo(-0.4, 5);
      expect(Math.abs(depthAcross(b, edge - 1e-6) - depthAcross(b, edge + 1e-6))).toBeLessThan(1e-3);
    }
  });
});

describe('the water at a point', () => {
  const map = new WaterMap(rivers, ponds), p: WaterPoint = { depth: 0, u: 0, w: 0, y: 0 };

  it('is the river in the river, running downstream', () => {
    const row = river('willowrun').rows[200];
    map.focus(row.x, row.y, row.z, 12);
    expect(map.at(row.x, row.z, p)).toBe(true);
    expect(p.y).toBeCloseTo(row.y, 1);
    expect(p.u * -row.nz + p.w * row.nx).toBeGreaterThan(0.5 * row.v);
    expect(map.at(row.x + row.nx * 30, row.z + row.nz * 30, p)).toBe(false);
  });

  it('is the pool under a waterfall, not the river above it', () => {
    const fall = pond('veilfalls_pool').inflows.find((i) => i.drop > 40)!, y = pond('veilfalls_pool').y;
    map.focus(fall.x, y, fall.z, 12);
    expect(map.at(fall.x, fall.z, p)).toBe(true);
    expect(p.y).toBeCloseTo(y, 3);
    // It runs off from under the fall, and has come to rest across the pool.
    expect(p.u * fall.dx + p.w * fall.dz).toBeGreaterThan(1.2);
    expect(map.at(fall.x + fall.dx * 25, fall.z + fall.dz * 25, p)).toBe(true);
    expect(Math.hypot(p.u, p.w)).toBeLessThan(0.1);
    map.at(fall.x, fall.z, p);
    map.focus(fall.x, y + fall.drop, fall.z, 12);
    const lip = river('veil_main').rows.at(-3)!;
    expect(map.at(lip.x, lip.z, p)).toBe(true);
    expect(p.y).toBeGreaterThan(y + 40);
  });

  it('stops at the lip of a waterfall, and is not in the air beyond it', () => {
    for (const r of rivers) for (const [end, before] of [[r.rows[0], r.rows[1]], [r.rows.at(-1)!, r.rows.at(-2)!]]) {
      const l = Math.hypot(end.x - before.x, end.z - before.z), out = [(end.x - before.x) / l, (end.z - before.z) / l];
      const levelAt = (d: number): number => {
        const x = end.x + out[0] * d, z = end.z + out[1] * d;
        map.focus(x, end.y, z, 12);
        return map.at(x, z, p) ? p.y : -Infinity;
      };
      expect(levelAt(-0.5), `${r.id} at its end`).toBeGreaterThan(end.y - 0.5);
      if (end.fade > 0.5) expect(p.depth, `${r.id} at its end`).toBeLessThanOrEqual(depthAcross(r, 0));
      // Where it runs into a pool or another river, that one goes on at the same height.
      if (end.fade > 0.5) expect(levelAt(1), `${r.id} past its end`).toBeLessThan(end.y - 5);
    }
  });

  it('is the deepest pool too, seen from its bed', () => {
    const pool = pond('veilfalls_pool');
    for (const d of [0, 8, 14, 24]) {
      const bed = pool.y - depthAcross(pool, d);
      map.focus(pool.x + d, bed, pool.z, 12);
      expect(map.level, `${d} m out`).toBe(pool.y);
      expect(map.at(pool.x + d, pool.z, p)).toBe(true);
    }
    // On a rock over the water, it is the rock that counts.
    map.focus(pool.x, pool.y + 6, pool.z, 12);
    expect(map.level).toBe(pool.y + 6);
  });

  it('fills a square basin to its corners, and stops at the long side of an oblong one', () => {
    const at = { x: 0, y: 1, z: 0, depth: 0.35 }, m = new WaterMap([], []);
    m.focus(0, 0.5, 0, 12);
    m.setBasins([{ ...at, r: 4, shape: { hx: 4, hz: 4, square: true, yaw: 0 } }]);
    expect(m.at(3.8, 3.8, p)).toBe(true);
    expect(m.at(4.2, 0, p)).toBe(false);
    // Turned a quarter, its long side runs along z.
    m.setBasins([{ ...at, r: 4, shape: { hx: 4, hz: 1.5, square: false, yaw: Math.PI / 2 } }]);
    expect(m.at(0, 3.5, p)).toBe(true);
    expect(m.at(3.5, 0, p)).toBe(false);
  });

  it('is a fountain basin where there is one, and nothing far from water', () => {
    map.focus(254, 13.5, 76, 12);
    expect(map.at(254, 76, p)).toBe(false);
    map.setBasins([{ x: 254, y: 13.93, z: 76, r: 1.7, depth: 0.35 }]);
    expect(map.at(255, 76, p)).toBe(true);
    expect([p.y, p.u, p.w]).toEqual([13.93, 0, 0]);
    expect(map.at(256, 76, p)).toBe(false);
    map.setBasins([]);
  });
});
