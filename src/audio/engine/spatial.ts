import type { SoundDef, Vec3Like } from '../api';

/**
 * Positional sound (docs/audio/SOUND_ARCHITECTURE.md §3.5): one PannerNode per spatial voice,
 * inverse distance, no Doppler. 'auto' picks HRTF for bosses, or within 15 m while fewer than 8 HRTF
 * voices play; equal-power otherwise.
 */
export const HRTF_RADIUS = 15;
export const HRTF_MAX = 8;
/** A one-shot further than max × CULL at its start is not played (accepted, dead handle). */
export const CULL = 1.1;

export const distance = (a: Vec3Like, b: Vec3Like): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** The def's maxDistance: its own, else 60 m (enemy 45, boss 120). */
export function maxOf(d: Pick<SoundDef, 'spatial' | 'group'>): number {
  return d.spatial?.max ?? (d.group === 'enemy' ? 45 : d.group === 'boss' ? 120 : 60);
}

export function modelOf(d: Pick<SoundDef, 'spatial' | 'group'>, dist: number, hrtfVoices: number): PanningModelType {
  const m = d.spatial?.model ?? 'auto';
  if (m === 'hrtf') return 'HRTF';
  if (m === 'equalpower') return 'equalpower';
  return d.group === 'boss' || (dist <= HRTF_RADIUS && hrtfVoices < HRTF_MAX) ? 'HRTF' : 'equalpower';
}

export function makePanner(ctx: BaseAudioContext, d: Pick<SoundDef, 'spatial' | 'group'>, pos: Vec3Like, model: PanningModelType): PannerNode {
  const p = ctx.createPanner();
  p.panningModel = model;
  p.distanceModel = 'inverse';
  p.refDistance = d.spatial?.ref ?? 4;
  p.maxDistance = maxOf(d);
  p.rolloffFactor = d.spatial?.rolloff ?? 1;
  p.coneOuterGain = 1;
  place(p, pos, ctx.currentTime, false);
  return p;
}

/** Put a panner at `pos`: at once, or gliding (τ 0.02 s) for a moving source. */
export function place(p: PannerNode, pos: Vec3Like, t: number, glide = true): void {
  if (p.positionX) {
    if (glide) {
      p.positionX.setTargetAtTime(pos.x, t, 0.02);
      p.positionY.setTargetAtTime(pos.y, t, 0.02);
      p.positionZ.setTargetAtTime(pos.z, t, 0.02);
    } else {
      p.positionX.value = pos.x;
      p.positionY.value = pos.y;
      p.positionZ.value = pos.z;
    }
  } else p.setPosition(pos.x, pos.y, pos.z);
}
