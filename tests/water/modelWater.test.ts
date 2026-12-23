import { describe, expect, it } from 'vitest';
import { G } from '../../src/world/water/hydraulics';
import { DRIP_HANGS, KIND, POOL as SORT, landing, readKitWater, readModelWater } from '../../src/world/water/modelWater';
import { Mesh } from './mesh';

/** The lip of a bowl at y 2.3, a crest 0.1 m higher, and the pool at 0.7. */
const LIP = 2.3, POOL = 0.7, UP = Math.sqrt(2 * G * 0.1), TIME = UP / G + Math.sqrt((2 * (LIP + 0.1 - POOL)) / G), OUT = 0.9 / TIME;

describe('the water in a model', () => {
  it('finds a pool', () => {
    const m = new Mesh();
    m.disc(0.5, POOL, -1, 2.5, 0.1);
    const { pools, streams } = m.read();
    expect(streams).toHaveLength(0);
    expect(pools).toHaveLength(1);
    expect(pools[0].r).toBeGreaterThan(2.45);
    expect(pools[0].r).toBeLessThan(2.55);
    expect(pools[0].x).toBeCloseTo(0.5, 1);
    expect(pools[0].y).toBeCloseTo(POOL, 3);
    expect(pools[0].z).toBeCloseTo(-1, 1);
  });

  it('finds a stream, and it lands where the model says', () => {
    const m = new Mesh();
    m.strip(0, LIP, 1.2, UP, OUT, TIME, 0.35);
    const [s] = m.read().streams;
    expect(Math.abs(s.vy / UP - 1)).toBeLessThan(0.05);
    expect(s.x + s.vx * s.time).toBeCloseTo(0, 1);
    expect(Math.abs(s.y + s.vy * s.time - (G * s.time ** 2) / 2 - POOL)).toBeLessThan(0.05);
    expect(Math.abs(s.z + s.vz * s.time - 2.1)).toBeLessThan(0.05);
    expect(s.width).toBeCloseTo(0.2, 1);
  });

  it('finds a jet', () => {
    const m = new Mesh(), vy = Math.sqrt(2 * G * 1.5);
    m.strip(0, 1, 0, vy, 0.4, (2 * vy) / G, 0.3, 24);
    const [s] = m.read().streams;
    expect(Math.abs(s.vy / vy - 1)).toBeLessThan(0.05);
  });

  it('speeds up as it falls', () => {
    const m = new Mesh(), rows = 16;
    const first = m.strip(0, LIP, 1.2, 0, 1, Math.sqrt((2 * (LIP - POOL)) / G), 0.35, rows);
    const { attribute } = m.read();
    const at = (row: number) => ({ y: m.position[(first + row * 2) * 3 + 1], t: attribute[(first + row * 2) * 4 + 1] });
    let last = 0;
    for (let i = 1; i <= rows; i++) {
      const speed = (at(i - 1).y - at(i).y) / (at(i).t - at(i - 1).t);
      expect(speed).toBeGreaterThan(last);
      last = speed;
    }
  });

  describe('that winds down a path of its own', () => {
    const wound = () => {
      const m = new Mesh();
      m.disc(0, POOL, 0, 2.5, 0.1);
      const thread = m.helix(1.6, 5, POOL, 0.48);
      // Half way round, where the thread is at 2.85: one drop under it, and one crystal that is nowhere near it.
      const drop = m.gem(-1.6, 2.85 - 0.2, 0, 0.772), jewel = m.gem(0.4, 2.65, 0, 0.772);
      return { m, thread, drop, jewel, read: m.read() };
    };

    it.each([2.7, 2, 1.2])('throws its drops along the thread, not over it, when it winds down gently from %s m', (top) => {
      const m = new Mesh();
      m.disc(0, POOL, 0, 2.5, 0.1);
      m.helix(1.6, top, POOL, 0.48);
      const { streams: [s] } = m.read(), end = landing(s);
      expect(s.y + Math.max(0, s.vy) ** 2 / (2 * G)).toBeLessThan(POOL + 0.5);
      expect(Math.hypot(end.x - 1.6, end.y - POOL, end.z)).toBeLessThan(0.1);
    });

    it('is a run: it gathers speed, and never flies off through the middle', () => {
      const { m, thread, read } = wound();
      const at = (row: number) => read.attribute.slice((thread + row * 6) * 4, (thread + row * 6) * 4 + 4);
      expect(at(0)[0]).toBe(KIND.run);
      const step = (row: number) => at(row)[1] - at(row - 1)[1];
      for (let i = 2; i <= 64; i++) expect(step(i), `row ${i}`).toBeGreaterThan(0);
      expect(step(4)).toBeGreaterThan(step(60) * 1.2);
      // It rubs along its path: slower than a fall of the same height, but it does get there.
      expect(at(64)[1]).toBeGreaterThan(Math.sqrt((2 * 4.3) / G) * 1.5);
      expect(at(64)[1]).toBeLessThan(12);
      // Round the thread, one side to the other.
      const round = Array.from({ length: 6 }, (_, k) => read.attribute[(thread + 32 * 6 + k) * 4 + 2]);
      expect(Math.min(...round)).toBeLessThan(0.2);
      expect(Math.max(...round)).toBeGreaterThan(0.8);
      expect(read.streams).toHaveLength(1);
      const [s] = read.streams, end = landing(s);
      expect(s.y).toBeLessThan(POOL + 1);
      expect(Math.hypot(end.x - 1.6, end.y - POOL, end.z)).toBeLessThan(0.1);
      expect(read.rings).toHaveLength(1);
      expect(m.position.length / 3).toBe(read.attribute.length / 4);
    });

    it('drips: the drop under it falls into the pool, and a crystal elsewhere stays', () => {
      const { drop, jewel, read } = wound();
      const [kind, falls, phase, period] = read.attribute.slice(drop * 4, drop * 4 + 4);
      expect(kind - KIND.drip).toBeCloseTo(0.2, 1);
      expect(falls).toBeCloseTo(2.65 + 0.2 - DRIP_HANGS - POOL, 1);
      expect(phase).toBeGreaterThanOrEqual(0);
      expect(phase).toBeLessThan(1);
      // Time to hang there before it drops.
      expect(period).toBeGreaterThan(1 + Math.sqrt((2 * falls) / G));
      expect(read.drips).toHaveLength(1);
      expect(read.drips[0]).toMatchObject({ x: expect.closeTo(-1.6, 3), z: expect.closeTo(0, 3) });
      expect(read.attribute[jewel * 4]).toBe(KIND.solid);
    });

    it('a crystal beside a long pool stays too, though the pool is as wide as that the other way', () => {
      const m = new Mesh(), pool = m.disc(0, POOL, 0, 2.5, 0.1);
      for (let i = 0; i < 33; i++) m.position[(pool + i) * 3 + 2] *= 0.4;
      m.helix(1.6, 5, POOL, 0.48);
      const over = m.gem(-1.6, 2.85 - 0.2, 0, 0.772), beside = m.gem(0, 3.925 - 0.2, 1.6, 0.772), { attribute, drips } = m.read();
      expect(Math.floor(attribute[over * 4])).toBe(KIND.drip);
      expect(attribute[beside * 4]).toBe(KIND.solid);
      expect(drips).toHaveLength(1);
    });
  });

  it('hides the droplets a model brings, and keeps its splash rings', () => {
    const m = new Mesh();
    m.disc(0, POOL, 0, 2.5, 0.1);
    const ring = m.disc(1, POOL + 0.01, 0, 0.3, 0.6), drop = m.disc(1, POOL + 0.1, 0, 0.03, 0.9);
    const { attribute, pools } = m.read();
    expect(pools).toHaveLength(1);
    expect(attribute[0]).toBe(KIND.pool);
    for (let i = 0; i < 33; i++) expect(attribute[(drop + i) * 4]).toBe(KIND.hidden);
    // Its middle is 0 and its edge 1, whatever its size.
    expect([...attribute.slice(ring * 4, ring * 4 + 3)].map((v) => Math.abs(Math.round(v * 100) / 100))).toEqual([KIND.splash + 0.17, 0, 0]);
    for (let i = 1; i < 33; i++) expect(Math.hypot(attribute[(ring + i) * 4 + 1], attribute[(ring + i) * 4 + 2])).toBeCloseTo(1, 1);
  });

  it('reads the same water wherever the model stands and however it is turned', () => {
    const m = new Mesh(), turn = 0.8, c = Math.cos(turn), n = Math.sin(turn);
    m.disc(0, POOL, 0, 2.5, 0.1);
    m.strip(0.4, LIP, 1.2, UP, OUT, TIME, 0.35);
    const [a] = m.read().streams;
    for (let i = 0; i < m.position.length; i += 3) {
      const [x, , z] = m.position.slice(i, i + 3);
      m.position[i] = 5 + x * c + z * n;
      m.position[i + 2] = -3 - x * n + z * c;
    }
    const [b] = m.read().streams;
    expect(b.x).toBeCloseTo(5 + a.x * c + a.z * n, 3);
    expect(b.z).toBeCloseTo(-3 - a.x * n + a.z * c, 3);
    expect(b.vx).toBeCloseTo(a.vx * c + a.vz * n, 3);
    expect(b.vz).toBeCloseTo(-a.vx * n + a.vz * c, 3);
    expect(Math.abs(b.vx)).toBeGreaterThan(0.5);
  });

  it('goes by the labels even when a stream fills its band, or leaves the very rim of a bowl', () => {
    const m = new Mesh();
    m.disc(0, POOL, 0, 2.5, 0.1);
    const bowl = m.disc(0, LIP, 0, 1.2, 0.1), gold = m.disc(0, 3, 0, 0.4, 0.79);
    const strip = m.strip(0, LIP, 1.2, 0, OUT, TIME, 0.25);
    for (let i = strip; i < m.uv.length / 2; i++) if (i % 2 !== strip % 2) m.uv[i * 2] = 0.5;
    // Its first two points are the bowl's own.
    m.position.splice((strip + 1) * 3, 3, ...m.position.slice((bowl + 9) * 3, (bowl + 10) * 3));
    const { attribute, pools, streams } = m.read();
    expect(pools).toHaveLength(2);
    expect(streams).toHaveLength(1);
    expect(attribute[gold * 4]).toBe(KIND.solid);
  });

  it('knows a square pool from a round one', () => {
    const m = new Mesh(), first = m.disc(0, POOL, 0, 2, 0.1);
    expect(m.read().pools[0].square).toBe(false);
    // Push the rim out to a square of 4 m by 2 m.
    for (let i = first + 1; i < m.position.length / 3; i++) {
      const [x, , z] = m.position.slice(i * 3, i * 3 + 3), out = 2 / Math.max(Math.abs(x), Math.abs(z));
      m.position[i * 3] = x * out;
      m.position[i * 3 + 2] = (z * out) / 2;
    }
    expect(m.read().pools[0]).toMatchObject({ square: true, r: 2 });
    expect(m.read().pools[0].hz).toBeCloseTo(1, 5);
  });

  it.each([
    ['runs down', 'winds all the way round something', 2 * Math.PI, 'run', 1],
    ['leaves alone', 'bends too far for a throw', 2, 'solid', 0],
  ] as const)('%s a stream that %s, and hides beads of thrown water', (_does, _what, turn, kind, streamsFound) => {
    const m = new Mesh();
    m.disc(0, POOL, 0, 2.5, 0.1);
    const spiral = m.strip(0, 4, 0, 0, 0, 0.8, 0.35, 24), bead = m.disc(0.5, 2, 0, 0.03, 0.275);
    for (let i = 0; i <= 24; i++) for (const k of [0, 1]) {
      const a = (i / 24) * turn;
      m.position[(spiral + i * 2 + k) * 3] = Math.cos(a) * (1.4 + k * 0.2);
      m.position[(spiral + i * 2 + k) * 3 + 2] = Math.sin(a) * (1.4 + k * 0.2);
    }
    const { attribute, streams } = m.read();
    expect(streams).toHaveLength(streamsFound);
    expect(attribute[spiral * 4]).toBe(KIND[kind]);
    expect(attribute[bead * 4]).toBe(KIND.hidden);
  });

  it('never spreads a splash through the wall of its pool', () => {
    const m = new Mesh();
    m.disc(0, POOL, 0, 2.5, 0.1);
    const clear = m.disc(0, POOL + 0.01, 0, 0.3, 0.6), close = m.disc(2.12, POOL + 0.01, 0, 0.3, 0.6), touching = m.disc(2.3, POOL + 0.01, 0, 0.3, 0.6);
    const { attribute } = m.read(), spread = (first: number) => attribute[first * 4] - KIND.splash;
    expect(spread(clear)).toBeCloseTo(0.17, 2);
    expect(spread(close)).toBeCloseTo(0.08, 2);
    expect(spread(touching)).toBe(0);
  });

  it.each([['ink', 0.51], ['crystal', 0.76], ['gold', 0.79]])('leaves the %s of a painted fountain alone', (_name, u) => {
    const m = new Mesh();
    m.disc(0, POOL, 0, 2.5, 0.1);
    const trim = m.strip(0, 1, 0, 4, 0.5, 0.8, u);
    const { attribute, streams } = m.read();
    expect(streams).toHaveLength(0);
    for (let i = 0; i < 34; i++) expect(attribute[(trim + i) * 4]).toBe(KIND.solid);
  });

  it('leaves standing glass alone, though it has a pool\'s label', () => {
    const m = new Mesh();
    m.disc(0, POOL, 0, 2.5, 0.1);
    const lens = m.strip(0, 7, 0, 0, 0.1, 1, 0.1);
    const { attribute, pools, streams } = m.read();
    expect([pools.length, streams.length]).toEqual([1, 0]);
    for (let i = 0; i < 34; i++) expect(attribute[(lens + i) * 4]).toBe(KIND.solid);
  });

  it('knows where each bit of pool is from the water coming in, and which sort of pool it is', () => {
    const m = new Mesh();
    const bowl = m.disc(0, LIP, 0, 1.2, 0.1), basin = m.disc(0, POOL, 0, 2.6, 0.1);
    m.strip(0, LIP, 1.2, UP, OUT, TIME, 0.35);
    const { attribute } = m.read();
    expect(attribute[basin * 4 + 1]).toBeCloseTo(0, 1);
    expect(attribute[basin * 4 + 2]).toBeCloseTo(-2.1, 1);
    expect(attribute[basin * 4 + 3]).toBe(SORT.basin);
    expect(attribute[bowl * 4 + 3]).toBe(SORT.still);
    // A ring of streams round the middle.
    const r = new Mesh(), pool = r.disc(0, POOL, 0, 2.6, 0.1);
    for (let i = 0; i < 10; i++) r.strip(Math.cos(i * 0.6283) * 1.4, LIP, Math.sin(i * 0.6283) * 1.4, 0, 0, 0.57, 0.35);
    const ring = r.read().attribute;
    expect(ring[pool * 4 + 3]).toBe(SORT.round);
    expect(Math.hypot(ring[pool * 4 + 1], ring[pool * 4 + 2])).toBeLessThan(0.05);
  });

  it('goes by shape when there are no UVs', () => {
    const m = new Mesh();
    m.disc(0, POOL, 0, 2.6, 0.1);
    m.strip(0, LIP, 1.2, UP, OUT, TIME, 0.35);
    const { pools, streams } = m.read(false);
    expect(pools).toHaveLength(1);
    expect(streams).toHaveLength(1);
    expect(pools[0].r).toBeCloseTo(2.6, 1);
    expect(Math.abs(streams[0].z + streams[0].vz * streams[0].time - 2.1)).toBeLessThan(0.1);
  });

  it('reads the scenery kits by height, whichever way their texture runs', () => {
    // A mill's V climbs as its water falls.
    const position = [0, 2, 0, 0, 1, 0, 0, 0, 0], uv = [0, 0, 0, 0.5, 0, 1];
    expect([1, 5, 9].map((i) => readKitWater('river_mill', position, uv)![i])).toEqual([0, 1, 2]);
    expect(readKitWater('wf_mist', position, uv)![0]).toBe(KIND.drift);
    expect(readKitWater('sprout_fountain', position, uv)).toBeNull();
    // The cascade starts afresh on each of its ledges.
    const ledges = readKitWater('wf_cascade_steps', position, [0, 0.45, 0, 0.56, 0, 1.6])!;
    expect(ledges[1]).toBeCloseTo(4.5, 1);
    expect(ledges[5]).toBeCloseTo(0.1, 1);
    expect(ledges[9]).toBeCloseTo(5, 1);
    // The fourth starts at 1.65, which the file holds as a hair less.
    expect(readKitWater('wf_cascade_steps', position, Float32Array.from([0, 1.65, 0, 1.76, 0, 0]))![1]).toBeLessThan(0.05);
  });

  it('never gives a broken number, whatever the mesh', () => {
    const flat = new Mesh();
    flat.strip(0, 1, 0, 0, 0, 0, 0.35);
    for (const w of [flat.read(), new Mesh().read(), readModelWater([0, 0, 0, 0, 0, 0, 0, 0, 0], [NaN, 0, 9, 9, -1, 0], [0, 1, 2])]) {
      expect([...w.attribute].every(Number.isFinite)).toBe(true);
      expect(w.streams.every((s) => Object.values(s).every(Number.isFinite))).toBe(true);
    }
  });
});
