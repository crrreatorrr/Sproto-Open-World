/**
 * Footsteps (docs/audio/SOUND_ARCHITECTURE.md §3.12): the player's feet land when the locomotion
 * loop's phase crosses a measured contact (`render/anim/footContacts.ts`); with no animator (the
 * player's view not loaded yet) the old stride rule, one step per 1.9 m. The surface picks the set
 * (`sfx_fs_<surface>`), the gait the loudness. While riding, the bull's hooves play instead, by its
 * gait, and the rider's feet are silent.
 */
import { contactsCrossed, footContacts } from '../../render/anim/footContacts';
import type { Entity } from '../../sim/entity';
import type { PlayOptions } from '../api';
import type { Surface } from '../zones';
import { FOOTSTEP_ID } from './surfaces';

/** Metres of ground covered per footfall without an animator, and the slowest speed that makes any (m/s). */
export const STRIDE = 1.9;
export const STEP_MIN_SPEED = 1.2;
/** Footstep loudness by gait. */
export const STEP_GAIN = { walk: 0.6, run: 0.8, sprint: 1 } as const;
/** Below this speed (m/s) the player walks. */
const WALK_BELOW = 3.5;

/** The bull's gaits: below `below` m/s, `cycle` m per stride of `beats` hoof falls. */
export const HOOF_GAITS = [
  { gait: 'walk', below: 3, cycle: 1.6, beats: 4 },
  { gait: 'trot', below: 7, cycle: 2.4, beats: 2 },
  { gait: 'gallop', below: Infinity, cycle: 3.6, beats: 3 },
] as const;
export type HoofGait = (typeof HOOF_GAITS)[number]['gait'];
/** The bull's legs are still below this speed (m/s). */
const HOOF_MIN_SPEED = 0.6;
/** A stop: from above this speed (m/s) to standing, within `SNORT_WINDOW` s. */
const SNORT_FROM = 4;
const SNORT_WINDOW = 1.5;

/** The bull's gait at a speed (a loop, not `find`: it runs every riding frame). */
export function hoofGait(speed: number): (typeof HOOF_GAITS)[number] {
  for (const g of HOOF_GAITS) if (speed < g.below) return g;
  return HOOF_GAITS[HOOF_GAITS.length - 1];
}

/** The step gain for a gait. */
export function stepGain(speed: number, sprinting: boolean): number {
  return sprinting ? STEP_GAIN.sprint : speed < WALK_BELOW ? STEP_GAIN.walk : STEP_GAIN.run;
}

/** Where the feet are: the animator's locomotion phase (null when none plays), and the body's model key. */
export interface LegsSource {
  phase: { clip: string; phase: number; rate: number } | null;
  body?: string;
}

export type PlaySound = (id: string, o?: PlayOptions) => unknown;

/**
 * The player's feet and the bull's hooves, one frame at a time. `hasFile` says whether an id has a
 * file yet (the hooves stand in with heavy footfalls until theirs exist).
 */
export class Footsteps {
  private stride = 0.6;
  private lastClip: string | null = null;
  private lastPhase = 0;
  private hoof = 0;
  private fastAt = -Infinity;
  private clock = 0;

  constructor(private readonly play: PlaySound, private readonly hasFile: (id: string) => boolean) {}

  /** One frame for the player `p` on `surface`. Returns how many steps (or hooves) it played (tests). */
  frame(p: Readonly<Entity>, legs: LegsSource, surface: Surface, dt: number, mountSpeed: number | null): number {
    this.clock += dt;
    if (p.riding) {
      this.lastClip = null;
      this.stride = 0.6;
      return p.riding.state === 'riding' && !p.riding.flight && mountSpeed !== null ? this.hooves(mountSpeed, surface, dt) : 0;
    }
    this.hoof = 0;
    const loco = p.loco;
    const speed = loco?.speed ?? 0;
    const action = p.combat?.action?.kind;
    if (!loco?.grounded || speed < STEP_MIN_SPEED || (action && action !== 'cast')) {
      // The next step lands soon after the player sets off.
      this.stride = 0.6;
      this.lastClip = null;
      return 0;
    }
    const gain = stepGain(speed, loco.sprinting);
    const ph = legs.phase;
    if (ph) {
      const contacts = footContacts(ph.clip, legs.body);
      const crossed = ph.clip === this.lastClip ? contactsCrossed(contacts, this.lastPhase, ph.phase) : 0;
      this.lastClip = ph.clip;
      this.lastPhase = ph.phase;
      this.stride = 0.6;
      if (crossed > 0) {
        this.step(surface, gain);
        return 1;
      }
      return 0;
    }
    this.lastClip = null;
    this.stride += (speed / STRIDE) * dt;
    if (this.stride < 1) return 0;
    this.stride -= Math.floor(this.stride);
    this.step(surface, gain);
    return 1;
  }

  /** One footfall on a surface (landings layer one too). */
  step(surface: Surface, gain: number): void {
    this.play(FOOTSTEP_ID[surface], { gain });
  }

  private hooves(speed: number, surface: Surface, dt: number): number {
    if (speed > SNORT_FROM) this.fastAt = this.clock;
    if (speed < HOOF_MIN_SPEED) {
      if (this.clock - this.fastAt < SNORT_WINDOW) {
        this.fastAt = -Infinity;
        this.play('sfx_mount_snort');
      }
      this.hoof = 0.5;
      return 0;
    }
    const g = hoofGait(speed);
    this.hoof += (speed / (g.cycle / g.beats)) * dt;
    if (this.hoof < 1) return 0;
    this.hoof -= Math.floor(this.hoof);
    const gallop = g.gait === 'gallop';
    const id = gallop ? 'sfx_mount_hoof_gallop' : 'sfx_mount_hoof_walk';
    const gain = gallop ? 1 : g.gait === 'trot' ? 0.85 : 0.7;
    // Until the hooves have files, a heavy, slowed footfall on the same ground stands in.
    if (this.hasFile(id)) this.play(id, { gain });
    else this.play(FOOTSTEP_ID[surface], { gain: gain * 0.9, rate: 0.62 });
    return 1;
  }
}
