import { describe, expect, it } from 'vitest';
import { Gaps, inSheet, leanOf } from '../../src/world/water/sheet';
import type { FallFoot } from '../../src/world/water/Spray';

/** Ten metres of water, six wide: its crest hangs 2 m in front of its foot. */
const FALL: FallFoot = { x: 0, y: 5, z: 0, width: 6, drop: 10, ax: 1, az: 0, lean: [0, 1, 2], drawn: [0, 1, 2] };

describe('a waterfall’s sheet', () => {
  it('hangs where its model has it, at every height', () => {
    expect(inSheet(FALL, 0, 14, 1.8, 0.2)).toBeCloseTo(1, 5);
    expect(inSheet(FALL, 0, 10, 1, 0.2)).toBeCloseTo(5, 5);
    expect(inSheet(FALL, 0, 5.2, 0, 0.2)).toBeCloseTo(9.8, 5);
    expect(inSheet(FALL, 0, 5.2, 2, 0.2)).toBe(-1);
    expect(inSheet(FALL, 0, 14, 0.5, 0.2)).toBe(-1);
  });

  it('turns with its model', () => {
    // A quarter turn: what was in front of it is now to its +x side.
    const turned = { ...FALL, ax: 0, az: -1 };
    expect(inSheet(turned, 1.8, 14, 0, 0.2)).toBeCloseTo(1, 5);
    expect(inSheet(turned, -1.8, 14, 0, 0.2)).toBe(-1);
    expect(inSheet(turned, 1.8, 14, 2.9, 0.2)).toBeGreaterThan(0);
    expect(inSheet(turned, 1.8, 14, 3.1, 0.2)).toBe(-1);
  });

  it('is measured from the model’s corners, not from the spray heaped round its foot', () => {
    const at: number[] = [];
    for (let y = 0; y <= 40; y += 0.5) for (const x of [-3, -1, 0, 1, 3]) for (const thick of [-0.3, 0, 0.3]) at.push(x, y, 0.4 + (y / 40) * 1.5 + thick);
    for (let i = 0; i < 300; i++) at.push((i % 7) - 3, (i % 4) * 0.5, 2.3 - (i % 10) * 0.1);
    const lean = leanOf(at, 40, 0, 0.1, 9);
    expect(lean).toHaveLength(9);
    lean.slice(1).forEach((z, k) => expect(z + 0.1).toBeCloseTo(0.4 + ((k + 1) / 8) * 1.5, 1));
    expect(lean[0]).toBe(lean[1]);
  });

  it('ends at its sides, above its lip and below its foot', () => {
    expect(inSheet(FALL, 2.9, 7, 0.4, 0.2)).toBeGreaterThan(0);
    expect(inSheet(FALL, 3.1, 7, 0.4, 0.2)).toBe(-1);
    expect(inSheet(FALL, 0, 15.1, 2, 0.2)).toBe(-1);
    expect(inSheet(FALL, 0, 4.5, 0, 0.2)).toBe(-1);
  });
});

describe('gaps in it', () => {
  const setup = () => {
    const out = Array.from({ length: 4 }, () => ({ v: [0, 0, 0, 0], set(x: number, y: number, z: number, w: number) { this.v = [x, y, z, w]; } }));
    return { gaps: new Gaps(out), open: () => out.filter((o) => o.v[3] > 0).map((o) => o.v) };
  };

  it('stay with the body that makes them, run down when it leaves, and close', () => {
    const { gaps, open } = setup();
    for (let i = 0; i < 10; i++) {
      gaps.hold(1, i * 0.1, 6, 0, 0.5);
      gaps.frame(1 / 60);
    }
    expect(open()).toHaveLength(1);
    expect(open()[0]).toEqual([0.9, 6, 0, 0.5]);
    for (let i = 0; i < 30; i++) gaps.frame(1 / 60);
    expect(open()[0][1]).toBeLessThan(5);
    expect(open()[0][3]).toBeLessThan(0.4);
    for (let i = 0; i < 60; i++) gaps.frame(1 / 60);
    expect(open()).toHaveLength(0);
  });

  it('open in the sheet itself, wherever in it the body is', () => {
    const { gaps, open } = setup();
    gaps.hold(1, 0.5, 10, 1.6, 0.3, FALL);
    gaps.frame(1 / 60);
    const [[x, y, z, r]] = open();
    expect([x, y]).toEqual([0.5, 10]);
    expect(z).toBeCloseTo(1, 5);
    expect(r).toBeGreaterThan(0.6);
  });

  it('open in the water that is drawn, where that hangs clear of the model’s own', () => {
    const { gaps, open } = setup();
    gaps.hold(1, 0.5, 10, 1.6, 0.3, { ...FALL, drawn: [0.3, 1.3, 2.3] });
    gaps.frame(1 / 60);
    expect(open()[0][2]).toBeCloseTo(1.3, 5);
  });

  it('a fifth body takes the place of the one longest gone', () => {
    const { gaps, open } = setup();
    for (const who of [1, 2, 3, 4]) {
      gaps.hold(who, who, 6, 0, 0.5);
      gaps.frame(1 / 60);
    }
    gaps.hold(5, 5, 6, 0, 0.5);
    gaps.frame(1 / 60);
    expect(open().map((v) => v[0]).sort()).toEqual([2, 3, 4, 5]);
  });
});
