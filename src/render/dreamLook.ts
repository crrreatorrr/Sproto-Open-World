/**
 * The dream's colour grade (expansion plan §4.1: a violet sky, a moon far too close). One number,
 * 0 awake to 1 dreaming, tweens over `DREAM_FADE_S`; `dreamGrade` blends the composed world light
 * toward the dream's look by it. It moves the lights, the fog and the sky the renderer already
 * paints, so it costs no pass of its own at any quality. Plain numbers: no three.js.
 */
import type { ComposedLook } from './caveLook';

/** Seconds the grade takes to come up or go. */
export const DREAM_FADE_S = 1.2;

/** The dream's light: moonlit violet, the sun dimmed to a cold glow, fog the colour of the sky. */
export const DREAM_LOOK = {
  sunColor: 0xb9a6ff,
  sunIntensity: 1.3,
  hemiColor: 0xb7a2ff,
  hemiGround: 0x3a2a5a,
  hemiIntensity: 1.05,
  fogColor: 0x6a4fa8,
} as const;

/** A composed look, with the dream's own sky once the grade is more than half up. */
export type GradedLook = Omit<ComposedLook, 'background'> & { background: ComposedLook['background'] | 'dream' };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function mixColor(a: number, b: number, t: number): number {
  let out = 0;
  for (const s of [16, 8, 0]) out |= Math.round(mix((a >> s) & 255, (b >> s) & 255, t)) << s;
  return out;
}

/** The world light graded `t` of the way to the dream. Underground nobody dreams: the cave is left alone. */
export function dreamGrade(look: ComposedLook, t: number): GradedLook {
  if (t <= 0 || look.background === 'cave') return look;
  const k = Math.min(1, t);
  return {
    ...look,
    sunColor: mixColor(look.sunColor, DREAM_LOOK.sunColor, k),
    sunIntensity: mix(look.sunIntensity, DREAM_LOOK.sunIntensity, k),
    hemiColor: mixColor(look.hemiColor, DREAM_LOOK.hemiColor, k),
    hemiGround: mixColor(look.hemiGround, DREAM_LOOK.hemiGround, k),
    hemiIntensity: mix(look.hemiIntensity, DREAM_LOOK.hemiIntensity, k),
    fogColor: mixColor(look.fogColor, DREAM_LOOK.fogColor, k),
    background: k >= 0.5 ? 'dream' : look.background,
  };
}

/** The grade `dt` seconds on toward `target` (0 or 1). */
export function stepGrade(t: number, target: number, dt: number): number {
  const step = dt / DREAM_FADE_S;
  return target > t ? Math.min(target, t + step) : Math.max(target, t - step);
}
