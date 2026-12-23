import { describe, expect, it } from 'vitest';
import { CELL, RippleField, STEP, waveDepth, type SampleWater } from '../../src/world/water/RippleField';
import { G } from '../../src/world/water/hydraulics';

const water = (depth: number, u = 0, w = 0): SampleWater => (_x, _z, out) => {
  out.depth = depth;
  out.u = u;
  out.w = w;
  return true;
};
function field(sample: SampleWater, n = 96): RippleField {
  const f = new RippleField(n);
  f.follow(0, 0, sample);
  return f;
}
const run = (f: RippleField, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) f.step();
};
/** Middle of the waves, weighted by their energy. */
function middle(f: RippleField): { x: number; z: number } {
  let e = 0, x = 0, z = 0;
  for (let k = 0; k < f.eta.length; k++) {
    const h = f.eta[k] ** 2;
    e += h;
    x += h * (f.x0 + ((k % f.n) + 0.5) * CELL);
    z += h * (f.z0 + (Math.floor(k / f.n) + 0.5) * CELL);
  }
  return { x: x / e, z: z / e };
}

describe('waves near the player', () => {
  it('spread at the speed water waves have', () => {
    const f = field(water(2));
    f.press(0, 0, 0.6, 0.1);
    // The ring's energy sits at a radius that grows by its speed.
    const radius = () => Math.sqrt(f.eta.reduce((s, h, k) => s + h * h * (((k % f.n) + 0.5 - f.n / 2) ** 2 + (Math.floor(k / f.n) + 0.5 - f.n / 2) ** 2), 0) / f.eta.reduce((s, h) => s + h * h, 0)) * CELL;
    run(f, 1.5);
    const a = radius();
    run(f, 2);
    expect((radius() - a) / 2 / Math.sqrt(G * waveDepth(2))).toBeGreaterThan(0.8);
    expect((radius() - a) / 2 / Math.sqrt(G * waveDepth(2))).toBeLessThan(1.15);
  });

  it.each([0, 30, 45, 90, 200])('a splash dies away in a fast river (%i degrees)', (deg) => {
    const a = (deg * Math.PI) / 180;
    const f = field(water(1, 3 * Math.cos(a), 3 * Math.sin(a)));
    f.press(0, 0, 0.5, 0.1);
    let last = Infinity;
    for (let i = 0; i < 6 && f.awake; i++) {
      run(f, 5);
      expect(f.peak).toBeLessThan(last);
      last = f.peak;
    }
    expect(f.peak).toBeLessThan(0.005);
  });

  it('a splash dies away where the current changes across the river', () => {
    const f = field((x, _z, out) => {
      const a = x / 7;
      out.depth = 1.3 * (1 - 0.8 * a * a);
      out.u = 0.4;
      out.w = 3.1 * Math.max(0, 1 - a * a);
      return Math.abs(a) < 1;
    });
    f.press(-3, 0, 0.5, 0.1);
    run(f, 5);
    expect(f.peak).toBeLessThan(0.03);
    run(f, 15);
    expect(f.peak).toBeLessThan(0.005);
  });

  it('the river carries rings downstream', () => {
    const f = field(water(1, 1.5, 0));
    f.press(-3, 0, 0.6, 0.1);
    const a = middle(f);
    run(f, 1.5);
    const b = middle(f);
    expect((b.x - a.x) / 1.5).toBeGreaterThan(1.2);
    expect((b.x - a.x) / 1.5).toBeLessThan(1.8);
    expect(Math.abs(b.z - a.z)).toBeLessThan(0.1);
  });

  it('makes and loses no water', () => {
    // A closed pond, clear of the soaking rim.
    const f = field((x, z, out) => {
      out.depth = 1;
      out.u = out.w = 0;
      return Math.hypot(x, z) < 6;
    });
    f.press(1, 0, 0.6, 0.1);
    f.move(-2, 0, 0.35, 0.5, 5, 0, STEP);
    const sum = () => f.eta.reduce((s, h) => s + h, 0);
    expect(Math.abs(sum())).toBeLessThan(1e-4);
    run(f, 3);
    expect(Math.abs(sum())).toBeLessThan(1e-3);
  });

  it.each([1.5, 5.2, 7.8, 17])('a body at %d m/s makes a wake, never a wall of water', (speed) => {
    const f = field(water(1.2));
    let highest = 0;
    for (let x = -6; x < 6; x += speed * STEP) {
      f.move(x, 0, speed > 10 ? 0.9 : 0.35, speed > 10 ? 0.9 : 0.5, speed, 0, STEP);
      f.step();
      highest = Math.max(highest, f.peak);
    }
    expect(highest).toBeGreaterThan(0.02);
    expect(highest).toBeLessThan(0.25);
  });

  it('goes to sleep, and a sleeping field costs nothing', () => {
    const f = field(water(1));
    f.press(0, 0, 0.5, 0.06);
    run(f, 25);
    expect(f.awake).toBe(false);
    expect(f.eta.every((h) => h === 0)).toBe(true);
  });

  it('keeps its waves where they are in the world when it moves', () => {
    const f = field(water(1));
    f.press(2, 1, 0.6, 0.1);
    const before = f.heightAt(2, 1);
    expect(f.follow(6, 3, water(1))).toBe(true);
    expect(f.heightAt(2, 1)).toBeCloseTo(before, 6);
  });

  it('foam drifts with the river, fades, and is never negative', () => {
    const f = field(water(1, 1, 0));
    f.churn(-4, 0, 0.6, 0.02, 0.8);
    const foamAt = () => f.foam.reduce((s, v, k) => s + v * (f.x0 + ((k % f.n) + 0.5) * CELL), 0) / f.foam.reduce((s, v) => s + v, 0);
    const a = foamAt(), thick = f.foam.reduce((s, v) => s + v, 0);
    run(f, 2);
    expect(foamAt() - a).toBeGreaterThan(1.6);
    expect(f.foam.reduce((s, v) => s + v, 0)).toBeLessThan(thick * 0.6);
    expect(f.foam.every((v) => v >= 0)).toBe(true);
  });

  it('writes still water as exactly flat', () => {
    const f = field(water(1), 16), out = new Uint8Array(16 * 16 * 4);
    f.write(out);
    for (let i = 0; i < out.length; i += 4) expect([out[i], out[i + 1], out[i + 2], out[i + 3]]).toEqual([128, 128, 0, 128]);
  });

  it('does not lean the last faint ripples one way', () => {
    const f = field(water(1), 32), out = new Uint8Array(32 * 32 * 4);
    // Slopes of a tenth of a step, up and down in turn.
    f.eta.forEach((_, k) => { f.eta[k] = 1e-4 * Math.sin(k % 32) * Math.sin(k / 32); });
    f.write(out);
    let sum = 0;
    for (let i = 0; i < out.length; i += 4) sum += out[i] - 128 + (out[i + 1] - 128);
    expect(Math.abs(sum) / (32 * 32)).toBeLessThan(0.1);
  });

  it('leaves a trail of foam behind a runner, and none behind a stroller', () => {
    const trail = (speed: number) => {
      const f = new RippleField(64);
      f.follow(0, 0, (_x, _z, o) => { o.depth = 1; o.u = o.w = 0; return true; });
      for (let i = 0; i < 60; i++) {
        f.move(-speed / 2 + (speed * i) / 60, 0, 0.35, 0.5, speed, 0, STEP);
        f.step();
      }
      return f.peakFoam;
    };
    expect(trail(5)).toBeGreaterThan(0.12);
    expect(trail(1)).toBe(0);
  });

  it.each([0, 1.4])('goes to sleep after a walk through a %d m/s current, too', (u) => {
    const f = field(water(1, u));
    for (let i = 0; i < 240; i++) {
      const x = (i * 5.2) / 60;
      f.follow(x, 0, water(1, u));
      f.move(x, 0, 0.35, 0.5, 5.2, 0, STEP);
      f.step();
    }
    expect(f.peakFoam).toBeGreaterThan(0.05);
    run(f, 40);
    expect(f.awake).toBe(false);
  });

  it('a fall keeps the pool white at its foot, and nowhere far off', () => {
    const f = field(water(2));
    for (let i = 0; i < 300; i++) {
      f.churn(0, 0, 2, 0.05, 0.06, 1);
      f.step();
    }
    const foam = (x: number) => f.foam[(f.n / 2) * f.n + Math.floor((x - f.x0) / CELL)];
    expect(foam(0)).toBeGreaterThan(0.9);
    expect(foam(3)).toBeLessThan(foam(1));
    expect(foam(6)).toBe(0);
  });
});
