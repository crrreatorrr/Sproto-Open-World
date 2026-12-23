/**
 * The world plugin (docs/audio/SOUND_ARCHITECTURE.md §3.11–3.13, WP4): the zone's bed (a streamed
 * file, or the synth bed while its file is pending) with the synth life layer, emitters, the storm,
 * footsteps by foot contact and surface, the bull's hooves, jump, land, the Jetpack and the bull's
 * flight, the menus' sounds, and every world-owned event's sound (§3.7).
 */
import type { AppState } from '../../app/App';
import type { Entity } from '../../sim/entity';
import type { SimEvent } from '../../sim/events';
import { DUNGEON_OWNER, EVENT_OWNER, type AudioFrame, type PlayOptions, type PluginFactory, type VoiceHandle, type WorldPlugin } from '../api';
import { Ambience } from '../Ambience';
import { audioZone, type Surface, type ZoneId } from '../zones';
import { Beds, DREAM_GAIN, hasFile, TITLE_ZONE } from './beds';
import { Emitters } from './emitters';
import { Footsteps, type LegsSource } from './footsteps';
import { Locomotion } from './locomotion';
import { dungeonCues, rpgEventCues, type Cue, type RpgContext } from './rpg';
import { surfaceAt } from './surfaces';
import { wading } from '../../world/water/wading';
import { UiSounds } from './ui';

/** How often the player's zone (s) and the ground underfoot (s) are looked up. */
const ZONE_EVERY = 0.5;
const SURFACE_EVERY = 0.15;
/** A move this far (m) in one frame is a teleport: the bed changes at once. */
const TELEPORT = 40;
/** The bed under the title music: −10 dB. */
const TITLE_GAIN = 0.316;
/** The storm: the drake is baited and alive (App's `renderer.setStorm`). */
const stormOn = (flags: Readonly<Record<string, number>>) => (flags['drake.baited'] ?? 0) > 0 && (flags['boss.drake.dead'] ?? 0) === 0;
const THUNDER_EVERY: readonly [number, number] = [12, 30];

export const createWorld: PluginFactory<WorldPlugin> = (rt) => {
  const engine = rt.engine;
  const ambience = new Ambience();
  const beds = new Beds(engine, ambience);
  const has = (id: string) => hasFile(engine, id);

  /**
   * Play a manifest id. A pending id with no fallback is a silent no-op here (not the engine's
   * once-per-id log): its sound simply does not exist yet.
   */
  const cue = (id: string, o?: PlayOptions): VoiceHandle | null => {
    const d = engine.def(id);
    if (!d || (!hasFile(engine, id) && !d.fallback)) return null;
    return engine.play(id, o);
  };
  const play = (c: Cue) => cue(c.id, { gain: c.gain, rate: c.rate, pos: c.pos });

  const ui = new UiSounds(cue);
  const footsteps = new Footsteps(cue, has);
  const locomotion = new Locomotion(cue, has);
  const emitters = new Emitters(cue, has);

  /**
   * Whether the mixer's bus graph stands (WP1's WebMixer once attached). The synth bed is built only
   * into it: the ambience bus applies the slider, the pause and boss holds (WP2, §3.4) and the hidden
   * tab's fade (§3.17), so the synth never applies them itself.
   */
  const graphed = (): boolean => (rt.mixer as { attached?: boolean }).attached !== false;

  let started = false;
  let zone: ZoneId = TITLE_ZONE;
  let zoneClock = 0;
  let surface: Surface = 'grass';
  let surfaceClock = 0;
  /** Water over the soles sounds like water, whatever is under it. */
  const underfoot = (): Surface => (wading.depth > 0.04 ? 'water' : surface);
  let fresh = true;
  /** The player's position last frame (reused: no allocation per frame), valid once `hasLast`. */
  const last = { x: 0, y: 0, z: 0 };
  let hasLast = false;
  /** The feet handed to the footsteps each frame (reused). */
  const legs: LegsSource = { phase: null, body: undefined };
  let emitting = false;
  let dreaming = false;
  let storm = false;
  let rain: ReturnType<typeof engine.stream> = null;
  let thunderIn = THUNDER_EVERY[0];
  let revealed: ReadonlySet<string> | null = null;

  /** Build the synth graph once the context exists (after unlock). */
  function startSynth(): void {
    if (ambience.started) return;
    try {
      // Into the ambience bus once the graph stands (never into Howler's master, which would skip it).
      if (rt.mixer.ctx && graphed()) ambience.start(rt.mixer.input('ambience'));
    } catch {
      // Audio is optional.
    }
  }

  function frameStorm(f: AudioFrame): void {
    const on = f.mode === 'world' && stormOn(f.view.world.flags);
    if (on !== storm) {
      storm = on;
      rain?.stop(2);
      rain = on && has('amb_rain') ? engine.stream('amb_rain', { fadeIn: 2 }) : null;
      ambience.setRain(on && !rain ? 1 : 0);
      thunderIn = THUNDER_EVERY[0] * 0.5;
    }
    if (!on) return;
    thunderIn -= f.dt;
    if (thunderIn > 0) return;
    thunderIn = THUNDER_EVERY[0] + Math.random() * (THUNDER_EVERY[1] - THUNDER_EVERY[0]);
    if (has('sfx_thunder')) cue('sfx_thunder');
    else ambience.thunder(0.7 + Math.random() * 0.3);
  }

  /** An illusion wall the Seer's Eye has just shown. */
  function frameRevealed(f: AudioFrame): void {
    const now = f.view.revealed;
    if (revealed && now !== revealed) {
      for (const id of now) {
        if (revealed.has(id)) continue;
        const p = f.view.locate(id);
        cue('sfx_illusion_wall', p ? { pos: { x: p.x, y: p.y, z: p.z } } : undefined);
        break;
      }
    }
    revealed = now;
  }

  function mountSpeed(f: AudioFrame, p: Readonly<Entity>): number | null {
    const m = p.riding ? f.view.get(p.riding.mount) : undefined;
    return m?.mount ? m.mount.speed : null;
  }

  return {
    ui(kind) {
      ui.ui(kind);
    },

    frame(f) {
      // The play, region and dungeon scopes are the runtime's (SoundRuntime.scopes, §3.5).
      if (!started) {
        started = true;
        fresh = true;
      }
      startSynth();
      dreaming = f.view.dreaming;
      const p = f.player;
      if (p) {
        const pos = p.tf.pos;
        const jumped = hasLast && Math.hypot(pos.x - last.x, pos.z - last.z) > TELEPORT;
        last.x = pos.x;
        last.y = pos.y;
        last.z = pos.z;
        hasLast = true;
        zoneClock -= f.dt;
        if (zoneClock <= 0 || jumped || fresh) {
          zoneClock = ZONE_EVERY;
          zone = audioZone(f.mode, pos.x, pos.z);
        }
        surfaceClock -= f.dt;
        if (surfaceClock <= 0 || jumped || fresh) {
          surfaceClock = SURFACE_EVERY;
          surface = surfaceAt(zone, pos, f.cells);
        }
        beds.update(zone, dreaming, f.dt, 1, jumped || fresh);
        fresh = false;
        const pv = f.playerView;
        legs.phase = pv?.animator?.locomotionPhase() ?? null;
        legs.body = pv?.body;
        footsteps.frame(p, legs, underfoot(), f.dt, mountSpeed(f, p));
        locomotion.frame(p, f.dt);
      }
      ambience.frame(f.dt);
      if (f.mode === 'world' || f.mode === 'dungeon') {
        emitters.frame(f.dt, f.camera.pos, f.cells, f.view, f.ground);
        emitting = true;
      } else if (emitting) {
        // Out of the world (the yard, the sandbox): its loops stop, and their buffers can go.
        emitters.stop();
        emitting = false;
      }
      frameStorm(f);
      frameRevealed(f);
    },

    mix(app: AppState) {
      ui.mix(app);
      if (app === 'title') {
        startSynth();
        // The village's bed under the title music.
        beds.update(TITLE_ZONE, false, 0, TITLE_GAIN, true);
      }
      // Paused and the boss fight are the ambience bus's holds (WP2), not the synth's.
      const state = app === 'playing' || app === 'paused' ? 1 : app === 'title' ? TITLE_GAIN : 0;
      ambience.setLevel(state * (dreaming && app !== 'title' ? DREAM_GAIN : 1));
    },

    event(e: SimEvent, f: AudioFrame) {
      if (EVENT_OWNER[e.type] !== 'world') return;
      const mine = 'entity' in e && e.entity === f.me;
      switch (e.type) {
        case 'jump':
          if (mine) locomotion.jump();
          return;
        case 'land':
          // The bull's landing is mountFlight's.
          if (mine && !f.player?.riding && locomotion.land(e.fallSpeed)) footsteps.step(underfoot(), 0.7);
          return;
        case 'mount':
          if (!mine) return;
          if (e.phase === 'start') cue('sfx_mount_saddle');
          else if (e.phase === 'dismount') cue('sfx_mount_dismount');
          else if (e.phase === 'seated') cue('sfx_mount_snort');
          return;
        case 'mountFlight':
          if (mine) cue(e.phase === 'takeoff' ? 'sfx_mount_takeoff' : 'sfx_mount_land');
          return;
        case 'mountCall':
          if (!mine) return;
          if (e.phase === 'coming') cue('sfx_mount_call_whistle');
          else if (e.phase === 'arrived') cue('sfx_mount_bellow');
          return;
        default: {
          const c: RpgContext = { me: f.me, view: f.view, at: f.player?.tf.pos ?? null };
          for (const x of rpgEventCues(e, c)) play(x);
        }
      }
    },

    dungeon(e, f) {
      if (DUNGEON_OWNER[e.type] !== 'world') return;
      for (const x of dungeonCues(e, { me: f.me, view: f.view, at: f.player?.tf.pos ?? null })) play(x);
    },

    end() {
      beds.stop();
      emitters.stop();
      emitting = false;
      locomotion.end();
      ui.end();
      rain?.stop(1);
      rain = null;
      storm = false;
      ambience.setRain(0);
      started = false;
      dreaming = false;
      revealed = null;
      hasLast = false;
    },
  };
};
