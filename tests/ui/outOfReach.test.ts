import { describe, expect, it } from 'vitest';
import { OUT_OF_REACH_TOAST, OutOfReach, TAG_GAP_SEC } from '../../src/ui/outOfReach';

// NEW-1: a hit from past an enemy's leash shows "Too far" over it, not ten times a second, and the
// first one in a session says why.
describe('out of reach feedback', () => {
  it('tags each target at most once per gap, and toasts only the first time', () => {
    const r = new OutOfReach();
    expect(r.hit(7, 0)).toEqual({ tag: true, toast: OUT_OF_REACH_TOAST });
    expect(r.hit(7, 0.1)).toEqual({ tag: false, toast: null });
    expect(r.hit(8, 0.1)).toEqual({ tag: true, toast: null });
    expect(r.hit(7, TAG_GAP_SEC + 0.01)).toEqual({ tag: true, toast: null });
  });

  it('a new world forgets the tags but not that it has explained', () => {
    const r = new OutOfReach();
    r.hit(7, 0);
    r.clear();
    expect(r.hit(7, 0.1)).toEqual({ tag: true, toast: null });
  });
});
