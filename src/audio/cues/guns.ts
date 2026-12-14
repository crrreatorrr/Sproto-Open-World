/**
 * Guns (docs/audio/SOUND_ARCHITECTURE.md §3.14, §3.7). A gun tick's shot, reload and dry fire. A
 * recorded `sfx_gun_*` file plays when the manifest has one (status `new`); until then the entry is
 * `synth` and the gunSfx synth plays, into the mixer's sfx group (sfx.player for my gun, sfx.enemy
 * through a panner at the muzzle for anyone else's). The tick's `hit` is the SimEvent hit's sound
 * (`sfx_bullet_hit_*`, combat.ts): here only a critical gets its tick, on the ui bus.
 */
import { Howler } from 'howler';
import type { GunType } from '../../content/guns';
import type { AudioFrame, BusId, GunAudioEvent, SfxGroup, Vec3Like } from '../api';
import { playCritSfx, playDryFireSfx, playGunshot, playHitmarkerSfx, playReloadSfx } from '../gunSfx';
import { legacyOf } from '../legacy';
import type { CueKit } from './combat';

/** What a synth stand-in plays (the `synth` entries' sound). */
export type Synth = (gain: number, dest: AudioNode) => boolean;

const RELOAD_OUT: Partial<Record<GunType, string>> = { shotgun: 'sfx_gun_shotgun_shell', raygun: 'sfx_gun_ray_charge', duckgun: 'sfx_gun_ray_charge', bazooka: 'sfx_gun_ray_charge' };
const RELOAD_IN: Partial<Record<GunType, string>> = { shotgun: 'sfx_gun_shotgun_pump', sniper: 'sfx_gun_sniper_bolt' };

export interface Guns {
  gun(e: GunAudioEvent, f: AudioFrame): void;
  /** A SimEvent hit by a gun: the bullet's impact (synth hit tick until its file exists). True when played. */
  bulletHit(id: string, pos: Vec3Like | null, mine: boolean): boolean;
}

export function createGuns(kit: CueKit): Guns {
  const { rt } = kit;

  /**
   * The node a synth voice goes into, and the gain it plays at. Step 0's mixer hands out Howler's
   * master gain for every input, which applies no effects slider, so the synth applies it itself.
   */
  function route(bus: BusId, group: SfxGroup | undefined, pos: Vec3Like | null): { dest: AudioNode; gain: number } | null {
    try {
      const input = rt.mixer.input(bus, group);
      const gain = input === legacyMaster() ? legacyOf(rt)?.sfx ?? 1 : 1;
      if (!pos) return { dest: input, gain };
      const ctx = input.context;
      const p = ctx.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = 4;
      p.maxDistance = 60;
      p.rolloffFactor = 1;
      if (p.positionX) {
        p.positionX.value = pos.x;
        p.positionY.value = pos.y;
        p.positionZ.value = pos.z;
      } else p.setPosition(pos.x, pos.y, pos.z);
      p.connect(input);
      return { dest: p, gain };
    } catch {
      return null;
    }
  }

  /** Play `id`: its file when it has one, else the synth (made in code, as before the overhaul). */
  function cue(id: string, synth: Synth, pos: Vec3Like | null, mine: boolean, bus: BusId = 'sfx'): boolean {
    if (kit.ready(id)) return kit.at(id, pos) !== null;
    const r = route(bus, bus === 'sfx' ? (mine ? 'player' : 'enemy') : undefined, mine ? null : pos);
    if (!r) return false;
    const played = synth(r.gain, r.dest);
    // A synth that found no context is still "accepted": the sound would be dropped while locked.
    return played || rt.mixer.locked;
  }

  return {
    gun(e, f) {
      const mine = e.entity === f.me;
      const pos = mine ? null : e.muzzle;
      if (e.fired) cue(`sfx_gun_${e.gunType}`, (g, d) => playGunshot(e.gunType, g, d), pos, mine);
      if (e.hit && e.crit) cue('sfx_bullet_crit', (g, d) => playCritSfx(g, d), null, mine, mine ? 'ui' : 'sfx');
      if (e.dryFire) cue('sfx_gun_empty', (g, d) => playDryFireSfx(g, d), pos, mine);
      if (e.reloadStarted) cue(RELOAD_OUT[e.gunType] ?? 'sfx_gun_reload_out', (g, d) => playReloadSfx(g, 'start', d), pos, mine);
      if (e.reloadCompleted) cue(RELOAD_IN[e.gunType] ?? 'sfx_gun_reload_in', (g, d) => playReloadSfx(g, 'end', d), pos, mine);
    },
    bulletHit(id, pos, mine) {
      return cue(id, (g, d) => playHitmarkerSfx(g, d), mine ? null : pos, mine);
    },
  };
}

/** Howler's master gain (step 0's every input), or null. */
function legacyMaster(): AudioNode | null {
  return (Howler as unknown as { masterGain?: AudioNode }).masterGain ?? null;
}
