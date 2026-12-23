import { describe, expect, it } from 'vitest';
import { G, dropRise, fallDistance, fallSpeed, fallTime, flightTime, froude, jetSpeed, solveChannel, whiteness } from '../../src/world/water/hydraulics';

/** A river that is level, drops 6 m in 60, and is level again. */
const rows = Array.from({ length: 161 }, (_, i) => {
  const s = i * 2.5;
  return { s, y: 20 - 0.004 * s - 6 * Math.min(1, Math.max(0, (s - 170) / 60)) };
});

describe('rivers', () => {
  const c = solveChannel(rows, 1.4, 1.2);

  it('carry the same water everywhere, at the authored speed on average', () => {
    c.v.forEach((v, i) => expect(v * c.h[i]).toBeCloseTo(1.4 * 1.2, 3));
    let run = 0;
    for (let i = 1; i < rows.length; i++) run += ((c.v[i] + c.v[i - 1]) / 2) * 2.5;
    expect(run / 400).toBeCloseTo(1.4, 1);
  });

  it('run fast, thin and white down a drop, slow and deep on the level', () => {
    const level = 40, steep = 88;
    expect(c.v[steep]).toBeGreaterThan(c.v[level] * 1.8);
    expect(c.h[steep]).toBeLessThan(c.h[level] / 1.8);
    expect(whiteness(c.fr[steep])).toBeGreaterThan(0.5);
    expect(whiteness(c.fr[level])).toBe(0);
    expect(c.fr[steep]).toBeCloseTo(froude(c.v[steep], c.h[steep]), 4);
  });

  it('give sane numbers for a dead level river', () => {
    const flat = solveChannel([{ s: 0, y: 5 }, { s: 50, y: 5 }, { s: 100, y: 5 }], 1, 1);
    expect([...flat.v, ...flat.h, ...flat.fr].every((n) => Number.isFinite(n) && n > 0)).toBe(true);
  });
});

describe('falling water', () => {
  it('falls freely at first and levels off at its top speed', () => {
    expect(fallDistance(0.3, 20)).toBeCloseTo((G * 0.09) / 2, 2);
    expect(fallSpeed(2000, 20)).toBeCloseTo(20, 3);
    for (const d of [0.01, 1, 16, 50]) expect(fallDistance(fallTime(d, 20), 20)).toBeCloseTo(d, 4);
  });

  it('a jet reaches the height it was given, a little less through air', () => {
    const v = jetSpeed(1.5);
    expect(dropRise(v, 0, v / G)).toBeCloseTo(1.5, 5);
    expect(dropRise(v, 0.5, v / G)).toBeLessThan(1.5);
  });

  it.each([[4, 0.4, 1], [0, 0, 2], [-3, 20, 0.5], [2, 36, 1], [6, 1.1, 0]])('a drop thrown at %d m/s with drag %d lands %d m down when it says', (vy, k, drop) => {
    expect(dropRise(vy, k, flightTime(vy, k, drop))).toBeCloseTo(-drop, 3);
  });
});
