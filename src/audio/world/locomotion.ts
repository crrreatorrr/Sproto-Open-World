/**
 * The player's body in the air (docs/audio/SOUND_ARCHITECTURE.md §3.12): jump, the double jump,
 * landings by how hard they hit, the Jetpack (ignition, thrust and hover loops, sputter, shut-off)
 * and the bull's flight (a wingbeat loop at the flight's speed). Loops start only once their files
 * exist; the one-shots play their manifest fallback until then.
 */
import type { Entity } from '../../sim/entity';
import type { PlayOptions, VoiceHandle } from '../api';

/** Landing bands by fall speed (m/s): below the first nothing, then light, then heavy. */
export const LAND_LIGHT_ABOVE = 2.5;
export const LAND_HEAVY_ABOVE = 9;

/** The landing sound for a fall speed, or null for a hop too small to hear. */
export function landSound(fallSpeed: number): 'sfx_player_land_light' | 'sfx_player_land_heavy' | null {
  if (fallSpeed > LAND_HEAVY_ABOVE) return 'sfx_player_land_heavy';
  if (fallSpeed > LAND_LIGHT_ABOVE) return 'sfx_player_land_light';
  return null;
}

/** A double jump: in the air, rising this much faster (m/s) in one frame, from below `DJ_FROM`. */
const DJ_KICK = 4.5;
const DJ_FROM = 2.5;
/** The Jetpack sputters below this much fuel (0..1), every 0.5–0.9 s. */
const SPUTTER_BELOW = 0.1;

export type PlaySound = (id: string, o?: PlayOptions) => VoiceHandle | null;

type Jet = 'off' | 'thrust' | 'hover';

export class Locomotion {
  private clock = 0;
  private jumpedAt = -Infinity;
  private velY = 0;
  private doubleUsed = false;
  private jet: Jet = 'off';
  private jetLoop: VoiceHandle | null = null;
  private jetLoopId: string | null = null;
  private sputterIn = 0;
  private flight: VoiceHandle | null = null;

  constructor(private readonly play: PlaySound, private readonly hasFile: (id: string) => boolean) {}

  /** The `jump` event of the player. */
  jump(): void {
    this.jumpedAt = this.clock;
    this.play('sfx_player_jump');
  }

  /** The `land` event of the player: the landing (and the caller layers one footfall). True when audible. */
  land(fallSpeed: number): boolean {
    const id = landSound(fallSpeed);
    if (!id) return false;
    this.play(id, { gain: id === 'sfx_player_land_light' ? Math.min(1, 0.55 + fallSpeed / 20) : 1 });
    return true;
  }

  /** One frame of the player. Returns true when a double jump was heard (tests). */
  frame(p: Readonly<Entity>, dt: number): boolean {
    this.clock += dt;
    let doubled = false;
    const loco = p.loco;
    const vy = p.tf.vel.y;
    if (!loco || loco.grounded || p.riding) {
      this.doubleUsed = false;
    } else if (!this.doubleUsed && p.progress?.abilities?.doubleJump && !loco.jet?.on && this.clock - this.jumpedAt > 0.1
      && this.velY < DJ_FROM && vy - this.velY > DJ_KICK) {
      this.doubleUsed = true;
      doubled = true;
      this.play('sfx_player_double_jump');
    }
    this.velY = vy;
    this.jetpack(loco?.jet, dt);
    this.fly(p);
    return doubled;
  }

  private jetpack(jet: Readonly<{ on: boolean; hover: boolean; fuel: number }> | undefined, dt: number): void {
    const next: Jet = jet?.on ? (jet.hover ? 'hover' : 'thrust') : 'off';
    if (next !== this.jet) {
      if (this.jet === 'off') this.play('sfx_jetpack_ignite');
      if (next === 'off') this.play('sfx_jetpack_off');
      this.jet = next;
    }
    const loopId = next === 'off' ? null : next === 'hover' ? 'sfx_jetpack_hover_loop' : 'sfx_jetpack_thrust_loop';
    if (loopId !== this.jetLoopId) {
      this.jetLoop?.stop(0.2);
      this.jetLoop = loopId && this.hasFile(loopId) ? this.play(loopId, { loop: true, fadeIn: 0.12 }) : null;
      this.jetLoopId = loopId;
    }
    if (jet?.on && jet.fuel < SPUTTER_BELOW) {
      this.sputterIn -= dt;
      if (this.sputterIn <= 0) {
        this.sputterIn = 0.5 + Math.random() * 0.4;
        this.play('sfx_jetpack_sputter');
      }
    } else {
      this.sputterIn = 0;
    }
  }

  private fly(p: Readonly<Entity>): void {
    const f = p.riding?.flight;
    if (!f) {
      this.flight?.stop(0.4);
      this.flight = null;
      return;
    }
    if (!this.flight && this.hasFile('sfx_mount_flight_loop')) this.flight = this.play('sfx_mount_flight_loop', { loop: true, fadeIn: 0.4 });
    this.flight?.setRate(Math.min(1.35, 0.8 + f.speed / 40), 0.2);
  }

  /** Stop the loops (back to the title). */
  end(): void {
    this.jetLoop?.stop(0.1);
    this.flight?.stop(0.1);
    this.jetLoop = this.flight = null;
    this.jetLoopId = null;
    this.jet = 'off';
    this.doubleUsed = false;
  }
}
