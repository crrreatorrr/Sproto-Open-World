import type { SoundDef, Vec3Like } from '../api';

/**
 * Positional sound (docs/audio/SOUND_ARCHITECTURE.md §3.5): one PannerNode per spatial voice,
 * inverse distance, no Doppler.
 *
 * - **HRTF cap (AUDIO_SPEC §9):** at most `HRTF_MAX` (8) HRTF panners at once; every other panner is
 *   equal-power. At start `modelOf` gives HRTF to a boss, a def that asks for it, or a voice within
 *   `HRTF_RADIUS` m, only while a slot is free. `rebalanceHrtf` (once per frame from the engine)
 *   then hands the slots out by priority, then distance, with hysteresis so a panner rarely flips.
 * - **Distance:** `distanceModel 'inverse'`: gain = ref / (ref + rolloff · (max(d, ref) − ref)).
 *   The Web Audio spec uses `maxDistance` only in the linear model (Chrome and Safari ignore it for
 *   inverse), so `max` is not a clamp: a one-shot further than `max × CULL` at its start is culled
 *   (SoundEngine), and an emitter fades itself out towards its `max` (world/emitters.ts). With the
 *   default rolloff 1 every category sits about 20 dB under its reference level at its `max`
 *   (enemy 4/45 m: −21 dB; boss 8/120 m: −23.5 dB; default 4/60 m: −23.5 dB).
 * - **Listener:** the camera's pose, written each frame by `poseListener` without allocating.
 * - **Occlusion:** `terrainOcclusion` samples the ground under the source-to-listener line at 3
 *   points; emitters use it for a few dB (the engine has no per-voice low-pass yet).
 */
export const HRTF_RADIUS = 15;
export const HRTF_MAX = 8;
/** A voice holding an HRTF slot keeps it until a same-priority rival is this much nearer (×). */
export const HRTF_HOLD = 0.8;
/** A voice holding an HRTF slot under the radius rule keeps it out to this × `HRTF_RADIUS`. */
export const HRTF_RADIUS_HOLD = 1.2;
/** A one-shot further than max × CULL at its start is not played (accepted, dead handle). */
export const CULL = 1.1;
/** Default distances (m): reference, and the reach by group. */
export const DEFAULT_REF = 4;
export const DEFAULT_MAX = 60;
export const ENEMY_MAX = 45;
export const BOSS_MAX = 120;

/** A per-play override of the def's distances (PlayOptions.spatial). */
export interface SpatialOverride {
  ref?: number;
  max?: number;
}

export const distance = (a: Vec3Like, b: Vec3Like): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** The reach (maxDistance): the per-play override, else the def's own, else 60 m (enemy 45, boss 120). */
export function maxOf(d: Pick<SoundDef, 'spatial' | 'group'>, over?: SpatialOverride | null): number {
  return over?.max ?? d.spatial?.max ?? (d.group === 'enemy' ? ENEMY_MAX : d.group === 'boss' ? BOSS_MAX : DEFAULT_MAX);
}

/** The reference distance: the per-play override, else the def's own, else 4 m. */
export function refOf(d: Pick<SoundDef, 'spatial'>, over?: SpatialOverride | null): number {
  return over?.ref ?? d.spatial?.ref ?? DEFAULT_REF;
}

/**
 * The panning model for a voice starting `dist` m from the listener while `hrtfVoices` HRTF panners
 * play. Never HRTF once the cap is reached, whatever the def asks; `rebalanceHrtf` may promote it later.
 */
export function modelOf(d: Pick<SoundDef, 'spatial' | 'group'>, dist: number, hrtfVoices: number): PanningModelType {
  const m = d.spatial?.model ?? 'auto';
  if (m === 'equalpower' || hrtfVoices >= HRTF_MAX) return 'equalpower';
  return m === 'hrtf' || d.group === 'boss' || dist <= HRTF_RADIUS ? 'HRTF' : 'equalpower';
}

/**
 * The gain the panner's distance model gives at `d` m (Web Audio 1.0 §PannerNode): linear clamps to
 * [ref, max]; inverse and exponential clamp only below at ref. For tests and tuning.
 */
export function distanceGain(model: DistanceModelType, ref: number, max: number, rolloff: number, d: number): number {
  if (model === 'linear') {
    const dc = Math.min(Math.max(d, ref), max);
    return 1 - Math.min(rolloff, 1) * ((dc - ref) / Math.max(1e-6, max - ref));
  }
  const dc = Math.max(d, ref);
  if (model === 'exponential') return Math.pow(dc / ref, -rolloff);
  return ref / (ref + rolloff * (dc - ref));
}

export function makePanner(ctx: BaseAudioContext, d: Pick<SoundDef, 'spatial' | 'group'>, pos: Vec3Like, model: PanningModelType, over?: SpatialOverride | null): PannerNode {
  const p = ctx.createPanner();
  p.panningModel = model;
  p.distanceModel = 'inverse';
  p.refDistance = refOf(d, over);
  p.maxDistance = maxOf(d, over);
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

// ---------------------------------------------------------------- HRTF slots

/** What `rebalanceHrtf` reads of a voice (SoundEngine's Voice has these fields). */
export interface HrtfVoice {
  readonly panner: PannerNode | null;
  hrtf: boolean;
  readonly alive: boolean;
  readonly priority: number;
  readonly pos: Vec3Like | null;
  readonly def: Pick<SoundDef, 'spatial' | 'group'>;
}

/** The HRTF panners among `voices` (no allocation, unlike filter().length). */
export function countHrtf(voices: readonly { hrtf: boolean }[]): number {
  let n = 0;
  for (let i = 0; i < voices.length; i++) if (voices[i].hrtf) n++;
  return n;
}

const top: (HrtfVoice | null)[] = new Array<HrtfVoice | null>(HRTF_MAX).fill(null);
const topPri = new Float64Array(HRTF_MAX);
const topKey = new Float64Array(HRTF_MAX);

/**
 * Hand the HRTF slots to the best `HRTF_MAX` eligible voices, by priority, then distance; every other
 * panner becomes equal-power. Eligible: a panner whose def does not ask for equal-power, and that is
 * a boss's, asks for HRTF, or is within the radius. A voice already holding a slot is favoured
 * (`HRTF_HOLD`, `HRTF_RADIUS_HOLD`), so the models change only when the ranking really does. Demotes
 * before it promotes, so the cap holds at every step. Returns how many panners changed model.
 * Allocation-free; meant to run once per frame from SoundEngine.update().
 */
export function rebalanceHrtf(voices: readonly HrtfVoice[], listener: Vec3Like): number {
  let n = 0;
  for (let i = 0; i < voices.length; i++) {
    const v = voices[i];
    if (!v.panner || !v.alive || !v.pos) continue;
    const m = v.def.spatial?.model ?? 'auto';
    if (m === 'equalpower') continue;
    const d = distance(v.pos, listener);
    if (m !== 'hrtf' && v.def.group !== 'boss' && d > HRTF_RADIUS * (v.hrtf ? HRTF_RADIUS_HOLD : 1)) continue;
    const pri = v.priority;
    const key = v.hrtf ? d * HRTF_HOLD : d;
    // Insertion into the sorted top list (best first).
    let j = n < HRTF_MAX ? n : HRTF_MAX;
    while (j > 0 && (pri > topPri[j - 1] || (pri === topPri[j - 1] && key < topKey[j - 1]))) {
      if (j < HRTF_MAX) {
        top[j] = top[j - 1];
        topPri[j] = topPri[j - 1];
        topKey[j] = topKey[j - 1];
      }
      j--;
    }
    if (j < HRTF_MAX) {
      top[j] = v;
      topPri[j] = pri;
      topKey[j] = key;
      if (n < HRTF_MAX) n++;
    }
  }
  let changed = 0;
  for (let i = 0; i < voices.length; i++) {
    const v = voices[i];
    if (v.hrtf && !inTop(v, n)) {
      if (v.panner) v.panner.panningModel = 'equalpower';
      v.hrtf = false;
      changed++;
    }
  }
  for (let j = 0; j < n; j++) {
    const v = top[j]!;
    if (!v.hrtf) {
      v.panner!.panningModel = 'HRTF';
      v.hrtf = true;
      changed++;
    }
    top[j] = null;
  }
  return changed;
}

function inTop(v: HrtfVoice, n: number): boolean {
  for (let j = 0; j < n; j++) if (top[j] === v) return true;
  return false;
}

// ---------------------------------------------------------------- listener

/** The listener's last pose, kept by the mixer (fields are written in place). */
export interface ListenerStore {
  readonly pos: Vec3Like;
  readonly fwd: Vec3Like;
}

/**
 * Put the listener on the camera: copy the pose into `store` (in place) and into the context's
 * AudioListener (its AudioParams where they exist, else setPosition/setOrientation). An orientation
 * whose forward and up are (nearly) parallel or zero is skipped, keeping the last good one (Web Audio
 * leaves a degenerate orientation undefined). Allocation-free; once per frame.
 */
export function poseListener(l: AudioListener | null, store: ListenerStore | null, pos: Vec3Like, fwd: Vec3Like, up: Vec3Like): void {
  const okOrient = orientable(fwd, up);
  if (store) {
    store.pos.x = pos.x;
    store.pos.y = pos.y;
    store.pos.z = pos.z;
    if (okOrient) {
      store.fwd.x = fwd.x;
      store.fwd.y = fwd.y;
      store.fwd.z = fwd.z;
    }
  }
  if (!l) return;
  if (l.positionX) {
    l.positionX.value = pos.x;
    l.positionY.value = pos.y;
    l.positionZ.value = pos.z;
    if (!okOrient) return;
    l.forwardX.value = fwd.x;
    l.forwardY.value = fwd.y;
    l.forwardZ.value = fwd.z;
    l.upX.value = up.x;
    l.upY.value = up.y;
    l.upZ.value = up.z;
  } else {
    l.setPosition(pos.x, pos.y, pos.z);
    if (okOrient) l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
  }
}

/** Forward and up are finite, non-zero and not parallel (|f × u| > 1e-3 · |f||u|). */
function orientable(f: Vec3Like, u: Vec3Like): boolean {
  const cx = f.y * u.z - f.z * u.y;
  const cy = f.z * u.x - f.x * u.z;
  const cz = f.x * u.y - f.y * u.x;
  const c2 = cx * cx + cy * cy + cz * cz;
  const n2 = (f.x * f.x + f.y * f.y + f.z * f.z) * (u.x * u.x + u.y * u.y + u.z * u.z);
  return Number.isFinite(c2) && n2 > 0 && c2 > 1e-6 * n2;
}

// ---------------------------------------------------------------- occlusion

/** Terrain occlusion: points sampled on the source-to-listener line, and the margin (m) the ground must clear it by. */
export const OCCLUSION_SAMPLES = 3;
const OCCLUSION_MARGIN = 0.5;
/** A source's sound comes from this far above its placement (a prop stands on the ground). */
export const SOURCE_LIFT = 1.5;
/** What full occlusion costs (dB), and the low-pass it would add once voices have one (Hz). */
export const OCCLUSION_DB = -5;
export const OCCLUSION_HZ = 1500;

/** The ground's height at a point, or null where it is not loaded. */
export type GroundFn = (x: number, z: number) => number | null;

/**
 * The share (0..1) of `samples` points between the source and the listener where the terrain rises
 * above the straight line between them. Unknown ground counts as clear. Allocation-free.
 */
export function terrainOcclusion(ground: GroundFn, src: Vec3Like, listener: Vec3Like, samples = OCCLUSION_SAMPLES, lift = SOURCE_LIFT): number {
  let blocked = 0;
  const sy = src.y + lift;
  for (let i = 1; i <= samples; i++) {
    const t = i / (samples + 1);
    const h = ground(src.x + (listener.x - src.x) * t, src.z + (listener.z - src.z) * t);
    if (h !== null && h > sy + (listener.y - sy) * t + OCCLUSION_MARGIN) blocked++;
  }
  return blocked / samples;
}

/** The linear gain for an occlusion share (1 clear, 10^(OCCLUSION_DB/20) fully blocked). */
export function occlusionGain(share: number): number {
  return share <= 0 ? 1 : Math.pow(10, (OCCLUSION_DB * Math.min(1, share)) / 20);
}
