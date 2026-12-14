/**
 * The world plugin (docs/audio/SOUND_ARCHITECTURE.md §3.11–3.13, WP4). Step 0: today's behaviour,
 * wrapped. The synth beds of Ambience by zone, footsteps by distance travelled (were Polish's), the
 * menus' sounds, and the old Howler sounds of the world-owned events (§3.7).
 */
import type { Entity } from '../../sim/entity';
import type { SimEvent } from '../../sim/events';
import { EVENT_OWNER, type AudioFrame, type PluginFactory, type WorldPlugin } from '../api';
import { Ambience } from '../Ambience';
import { legacyOf, legacyUiSound } from '../legacy';
import { ZONE_SURFACE, zoneAt, type ZoneId } from '../zones';

/** How often the player's zone is looked up (s). */
const ZONE_EVERY = 0.5;
/** Metres of ground covered per footfall, and the slowest speed that makes any (m/s). */
const STRIDE = 1.9;
const STEP_MIN_SPEED = 1.2;
/** The beds under a menu, and under a boss fight. */
const PAUSED_BED = 0.35;
const BOSS_BED = 0.45;
/** The legacy sounds the world-owned events play, fetched when play starts. */
const PRELOAD = ['ticketPickup'];

export const createWorld: PluginFactory<WorldPlugin> = (rt) => {
  const ambience = new Ambience();
  let zone: ZoneId = 'meadow';
  let zoneClock = 0;
  let stride = 0;
  let fighting = false;
  let started = false;
  let volumes = '';
  const play = (id: string, rate?: number, gain?: number) => rt.engine.play(id, { rate, gain });

  function footsteps(p: Readonly<Entity>, dt: number): void {
    const speed = p.loco?.speed ?? 0;
    const action = p.combat?.action?.kind;
    if (!p.loco?.grounded || speed < STEP_MIN_SPEED || (action && action !== 'cast')) {
      // The next step lands soon after the player sets off.
      stride = 0.6;
      return;
    }
    stride += (speed / STRIDE) * dt;
    if (stride < 1) return;
    stride -= 1;
    ambience.footstep(ZONE_SURFACE[zone], p.loco.sprinting ? 1 : 0.75);
  }

  /** The world-owned events' sounds before the overhaul (were audio/eventSounds.ts). */
  function legacyEvent(e: SimEvent, f: AudioFrame): void {
    const mine = 'entity' in e && e.entity === f.me;
    if (!mine) return;
    switch (e.type) {
      case 'jump':
        play('dodge', 1.35, 0.35);
        return;
      case 'land':
        if (e.fallSpeed > 2.5) play('pillarHit', 1.5, Math.min(0.6, e.fallSpeed / 22));
        return;
      case 'itemGained':
        play('ticketPickup');
        return;
      case 'equip':
        play('shieldUp', 1.25, 0.5);
        return;
      case 'spellLearned':
        play('spellLearned');
        return;
      case 'perk':
        play('ultReady');
        return;
      case 'skillPoints':
        play('ultReady', 1.2, 0.6);
        return;
      case 'talk':
        play('uiHover', 0.9, 0.7);
        return;
      case 'dialogueEnd':
        play('uiClick', 0.85, 0.5);
        return;
      case 'questProgress':
        play('uiHover', 1.3, 0.8);
        return;
      case 'interact':
        if (e.kind === 'shrine') play('shieldUp', 0.6, 0.6);
        else if (e.kind === 'npc') play('uiClick', 1, 0.4);
        else if (e.kind === 'object') play('uiClick', 0.7, 0.6);
        return;
      default:
        return;
    }
  }

  return {
    ui(kind) {
      const c = legacyUiSound(kind);
      if (c) play(c.id, c.rate, c.volume);
    },
    frame(f) {
      if (!started) {
        started = true;
        zoneClock = 0;
        void rt.engine.preload(PRELOAD);
      }
      // The beds' graph needs the audio context: built on the first frame it exists.
      ambience.start();
      fighting = f.view.entities.some((e) => e.boss?.state === 'intro' || e.boss?.state === 'fight');
      const p = f.player;
      if (!p) return;
      zoneClock -= f.dt;
      if (zoneClock <= 0) {
        zoneClock = ZONE_EVERY;
        zone = f.mode === 'world' ? zoneAt(p.tf.pos.x, p.tf.pos.z) : 'meadow';
        ambience.setZone(zone);
      }
      ambience.frame(f.dt);
      footsteps(p, f.dt);
    },
    mix(app) {
      const s = legacyOf(rt)?.settings;
      const key = s ? `${s.ambienceVolume}/${s.sfxVolume}` : '';
      if (s && key !== volumes) {
        volumes = key;
        ambience.setVolumes(s.ambienceVolume, s.sfxVolume);
      }
      const bed = app === 'playing' ? 1 : app === 'paused' ? PAUSED_BED : 0;
      ambience.setDuck(bed * (fighting ? BOSS_BED : 1));
    },
    event(e, f) {
      if (EVENT_OWNER[e.type] === 'world') legacyEvent(e, f);
    },
    end() {
      fighting = false;
      started = false;
    },
  };
};
