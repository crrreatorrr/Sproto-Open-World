import { describe, expect, it } from 'vitest';
import { worldLight } from '../../src/render/caveLook';
import { DREAM_FADE_S, DREAM_LOOK, dreamGrade, stepGrade } from '../../src/render/dreamLook';

/**
 * The dream's colour grade (Pacha implementation plan D2): one number from 0 (awake) to 1 (dreaming)
 * that tweens, and the lights and fog it blends toward the dream's violet. No pass of its own.
 */
const BAND = { near: 90, far: 200, farPlane: 420 };
const day = worldLight({ storm: false, cave: false, shadows: true }, BAND);

describe('the dream grade', () => {
  it('at 0 is the waking look, untouched', () => {
    expect(dreamGrade(day, 0)).toEqual(day);
  });

  it('at 1 is the dream look: violet light and fog, a dream sky, the same fog band', () => {
    const g = dreamGrade(day, 1);
    expect(g.fogColor).toBe(DREAM_LOOK.fogColor);
    expect(g.hemiColor).toBe(DREAM_LOOK.hemiColor);
    expect(g.sunColor).toBe(DREAM_LOOK.sunColor);
    expect(g.sunIntensity).toBeCloseTo(DREAM_LOOK.sunIntensity, 6);
    expect(g.background).toBe('dream');
    expect([g.fogNear, g.fogFar, g.farPlane]).toEqual([day.fogNear, day.fogFar, day.farPlane]);
    expect(g.castShadow).toBe(day.castShadow);
  });

  it('halfway blends each colour channel', () => {
    const g = dreamGrade(day, 0.5);
    const mid = (a: number, b: number, s: number) => Math.round((((a >> s) & 255) + ((b >> s) & 255)) / 2);
    for (const s of [16, 8, 0]) expect((g.fogColor >> s) & 255).toBeCloseTo(mid(day.fogColor, DREAM_LOOK.fogColor, s), 0);
  });

  it('the cave is never graded (no dreaming underground)', () => {
    const cave = worldLight({ storm: false, cave: true, shadows: true }, BAND);
    expect(dreamGrade(cave, 1)).toEqual(cave);
  });

  it('tweens toward its target over the fade, and stops there', () => {
    let t = 0;
    t = stepGrade(t, 1, DREAM_FADE_S / 2);
    expect(t).toBeCloseTo(0.5, 6);
    t = stepGrade(t, 1, DREAM_FADE_S);
    expect(t).toBe(1);
    t = stepGrade(t, 0, DREAM_FADE_S / 4);
    expect(t).toBeCloseTo(0.75, 6);
    expect(stepGrade(0.2, 0, 10)).toBe(0);
  });
});
