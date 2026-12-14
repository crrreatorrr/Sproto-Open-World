/**
 * The combat plugin (docs/audio/SOUND_ARCHITECTURE.md §3.14, WP3). Step 0: today's behaviour,
 * wrapped. presentHit's one sound, the gun synth, and the old Howler sounds of the combat-owned
 * events (§3.7). App.present* still play their own sounds until WP3 moves them here.
 */
import type { SimEvent } from '../../sim/events';
import { EVENT_OWNER, type AudioFrame, type CombatPlugin, type PluginFactory } from '../api';
import { legacyGunSound, legacyHitSound, legacyOf } from '../legacy';

/** The legacy sounds the combat-owned events play, fetched when play starts. */
const PRELOAD = ['stunHit', 'fireBurn', 'defeat', 'pillarCrumble'];

export const createCombat: PluginFactory<CombatPlugin> = (rt) => {
  let warmed = false;
  const play = (id: string, rate?: number, gain?: number) => rt.engine.play(id, { rate, gain });

  /** The combat-owned events' sounds before the overhaul (were audio/eventSounds.ts). */
  function legacyEvent(e: SimEvent, f: AudioFrame): void {
    const me = f.me;
    const mine = 'entity' in e && e.entity === me;
    switch (e.type) {
      case 'hit':
        // On top of the hit's own sound (hit()): the blows worth hearing from across the field.
        if (e.attacker !== me) return;
        if (e.strike === 'breakCrit') {
          play('bossSlam', 1.25, 0.8);
          play('stunHit', 0.7);
        } else if (e.strike === 'backstab') {
          play('pillarHit', 1.3, 0.8);
          play('stunHit', 1.2, 0.7);
        } else if (e.crit) play('shieldPerfect', 1.5, 0.35);
        return;
      case 'castStart':
        if (mine && !e.woven) play('shieldUp', 0.85, 0.3);
        return;
      case 'stagger':
        play('stunHit', mine ? 1 : 0.8, mine ? 1 : 0.7);
        return;
      case 'status':
        if (e.status === 'burn') play('fireBurn', 0.95 + Math.random() * 0.1);
        else if (e.status === 'chill') play('shieldBlock', 1.7, 0.35);
        else play('stunHit', 1.4, 0.5);
        return;
      case 'cleanse':
        if (mine) play('shieldUp', 1.5, 0.6);
        return;
      case 'lock':
        if (mine && e.target === null) play('lockBeep', 0.7, 0.6);
        return;
      case 'death':
        if (mine) play('defeat', 1, 0.8);
        else play('pillarCrumble', 1.1 + Math.random() * 0.2, 0.45);
        return;
      case 'drink':
        if (mine) play('lifePackPickup', 1, 0.7);
        return;
      case 'cue':
        if (e.cue === 'horn') play('bossRoar', 1.6, 0.55);
        else if (e.cue === 'bell') play('shieldPerfect', 1.8, 0.7);
        else if (e.cue === 'whine') play('stunCharge', 0.55 + (e.frac ?? 0) * 1.1, 0.2 + (e.frac ?? 0) * 0.35);
        else if (e.cue === 'roar' || e.cue === 'distantRoar') play('bossRoar', e.cue === 'distantRoar' ? 0.55 : 1, e.cue === 'distantRoar' ? 0.45 : 0.8);
        else if (e.cue === 'coinRing') play('shieldPerfect', 2.1, 0.85);
        else if (e.cue === 'crack') play('pillarHit', 1.4, 0.45);
        else if (e.cue === 'sizzle') play('fireBurn', 1.3, 0.4);
        else if (e.cue === 'hum') play('shieldUp', 0.5 + (e.frac ?? 0.5), 0.15 + (e.frac ?? 0) * 0.35);
        else if (e.cue === 'chord') {
          play('shieldUp', 0.7, 0.45);
          play('shieldPerfect', 1.2, 0.35);
        } else if (e.cue === 'tremor') play('pillarHit', 0.45, 0.35);
        else if (e.cue === 'sealDrop') play('ticketPickup', 0.8, 0.7);
        return;
      case 'bossSummon':
        play('bossRoar', 1.25, 0.7);
        return;
      case 'spellFx': {
        // A Pacha spell: the sound its placeholder borrows (the effect is Polish's).
        legacyOf(rt)?.expansionSound?.(`sfx_spell_${e.fx}`);
        return;
      }
      default:
        return;
    }
  }

  return {
    frame() {
      if (warmed) return;
      warmed = true;
      void rt.engine.preload(PRELOAD);
    },
    event(e, f) {
      if (EVENT_OWNER[e.type] === 'combat') legacyEvent(e, f);
    },
    hit(e, f) {
      const c = legacyHitSound(f.view, e, f.me);
      return rt.engine.play(c.id, { rate: c.rate, gain: c.volume }) !== null;
    },
    gun(e) {
      legacyGunSound(e, legacyOf(rt)?.sfx ?? 1);
    },
    flyoverCry() {
      // App still plays the drake's far cry itself (WP3 moves it here).
    },
    end() {
      warmed = false;
    },
  };
};
