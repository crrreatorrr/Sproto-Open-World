/**
 * The music plugin (docs/audio/SOUND_ARCHITECTURE.md §3.8–3.10, WP2). Step 0: today's behaviour,
 * wrapped. The old MusicDirector plays `musicBattle` through any boss fight, quickening each phase,
 * and the music-owned events (§3.7) play their old Howler sounds.
 */
import type { SimEvent } from '../../sim/events';
import { EVENT_OWNER, type AudioFrame, type MusicPlugin, type MusicState, type PluginFactory } from '../api';
import { legacyOf } from '../legacy';
import { MusicDirector } from '../MusicDirector';

/** The music under a menu (was Polish's PAUSED_MUSIC). */
const PAUSED_MUSIC = 0.5;
/** The legacy sounds the music-owned events play, fetched when play starts. */
const PRELOAD = ['roundWin', 'bossRoar', 'bossRise', 'victory'];

export const createMusic: PluginFactory<MusicPlugin> = (rt) => {
  const director = new MusicDirector();
  let fighting = false;
  let warmed = false;
  let volume = NaN;
  const play = (id: string, rate?: number, gain?: number) => rt.engine.play(id, { rate, gain });

  /** The music-owned events' sounds before the overhaul (were audio/eventSounds.ts). */
  function legacyEvent(e: SimEvent, f: AudioFrame): void {
    const mine = 'entity' in e && e.entity === f.me;
    switch (e.type) {
      case 'respawn':
        if (mine) play('bossRise', 1.25, 0.45);
        return;
      case 'levelUp':
        if (mine) play('roundWin');
        return;
      case 'bossIntro':
        play('bossRoar');
        return;
      case 'bossPhase':
        play('bossRise');
        director.phase(e.phase);
        return;
      case 'edgeWarden':
        // Its arrival roars through the `roar` cue; the burn's warning is a rising growl.
        if (e.phase === 'strike') play('bossRise', 0.8, 0.8);
        else if (e.phase === 'burn') play('bossRoar', 1.5, 0.9);
        return;
      case 'bossDefeated':
        play('victory');
        return;
      default:
        return;
    }
  }

  return {
    get state(): MusicState['state'] {
      return fighting ? 'boss_p1' : 'off';
    },
    bossFamily: null,
    lowHealth: false,
    stinger: null,
    title() {
      // No title music yet.
    },
    frame(f) {
      if (!warmed) {
        warmed = true;
        director.warm();
        void rt.engine.preload(PRELOAD);
      }
      fighting = f.view.entities.some((e) => e.boss?.state === 'intro' || e.boss?.state === 'fight');
      director.setFight(fighting);
    },
    mix(app) {
      const v = legacyOf(rt)?.settings.musicVolume ?? volume;
      if (v !== volume && Number.isFinite(v)) {
        volume = v;
        director.setVolume(v);
      }
      director.setDuck(app === 'paused' ? PAUSED_MUSIC : 1);
    },
    event(e, f) {
      if (EVENT_OWNER[e.type] === 'music') legacyEvent(e, f);
    },
    end() {
      fighting = false;
      warmed = false;
      director.stop();
    },
  };
};
