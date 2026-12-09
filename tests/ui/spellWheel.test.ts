import { describe, expect, it } from 'vitest';
import { wheelIndex } from '../../src/ui/SpellWheel';

describe('the quick spell wheel picks by direction', () => {
  it('0 is at the top, then clockwise; the centre picks nothing', () => {
    expect(wheelIndex(0, -1, 4)).toBe(0);
    expect(wheelIndex(1, 0, 4)).toBe(1);
    expect(wheelIndex(0, 1, 4)).toBe(2);
    expect(wheelIndex(-1, 0, 4)).toBe(3);
    expect(wheelIndex(0.1, 0.1, 9, 0.5)).toBeNull();
    expect(wheelIndex(0, 1, 0)).toBeNull();
  });

  it('nine spells: each direction lands on the nearest one', () => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      expect(wheelIndex(Math.sin(a), -Math.cos(a), 9)).toBe(i);
    }
  });
});
