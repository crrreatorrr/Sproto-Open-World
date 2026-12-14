/**
 * The player's own sounds (docs/audio/SOUND_ARCHITECTURE.md §3.14): staff swings by move, guard,
 * dodges, stamina, hurt, stagger, death, the tonic, lock-on, the plunge, and what the render knows
 * before the sim says (the heavy's charge, the guard going up, the movement tech). The local player's
 * sounds are 2D on sfx.player; another player's are placed at them.
 */
import type { SimEvent } from '../../sim/events';
import type { AudioFrame, HitEvent, VoiceHandle } from '../api';
import type { CueKit } from './combat';

type Ev<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;

/** The player's hurt and its body thud happen once per this many ticks at most (a flurry of hits). */
const HURT_GAP = 6;
/** The hazard's thud repeats at most this often (a dungeon hazard reports every tick). */
const HAZARD_GAP = 30;
/** Seconds into the `defeat` clip when the body meets the ground. */
const BODYFALL_AT = 0.85;
/** The tonic: cork now, gulp, then the warmth. */
const GULP_AT = 0.15;
const SHIMMER_AT = 0.5;

export interface PlayerCues {
  swing(e: Ev<'swing'>, f: AudioFrame): void;
  block(e: Ev<'block'>, f: AudioFrame): void;
  parry(e: Ev<'parry'>, f: AudioFrame): void;
  dodgePerfect(e: Ev<'dodgePerfect'>, f: AudioFrame): void;
  dodge(e: Ev<'dodge'>, f: AudioFrame): void;
  noStamina(e: Ev<'noStamina'>, f: AudioFrame): void;
  /** The local player's stagger. */
  stagger(e: Ev<'stagger'>, f: AudioFrame): void;
  /** The local player's death. */
  death(e: Ev<'death'>, f: AudioFrame): void;
  lock(e: Ev<'lock'>, f: AudioFrame): void;
  drink(e: Ev<'drink'>, f: AudioFrame): void;
  plunge(e: Ev<'plunge'>, f: AudioFrame): void;
  totemPlaced(e: Ev<'totemPlaced'>, f: AudioFrame): void;
  /** A hit on the local player: the hurt voice is the accepted sound (hit() returns it). */
  hurt(e: HitEvent, f: AudioFrame): VoiceHandle | null;
  hazard(f: AudioFrame): void;
  frame(f: AudioFrame): void;
  end(): void;
}

export function createPlayerCues(kit: CueKit): PlayerCues {
  let charge: VoiceHandle | null = null;
  let charged = false;
  let fall: VoiceHandle | null = null;
  let guard = false;
  let dashing = false;
  let sliding = false;
  let hooked = false;

  const stop = (h: VoiceHandle | null, fade = 0.05): null => {
    h?.stop(fade);
    return null;
  };

  return {
    swing(e, f) {
      const who = f.view.get(e.entity);
      if (!who || who.brain) return;
      const a = who.combat?.action;
      const id = e.heavy ? (a?.kind === 'attack' && a.charged ? 'sfx_staff_swing_charged' : 'sfx_staff_swing_heavy')
        : e.move === 'light3' || e.move === 'light4' ? 'sfx_staff_swing_finisher' : 'sfx_staff_swing_light';
      kit.on(id, e.entity, f);
      if (e.entity === f.me) {
        charge = stop(charge);
        charged = false;
      }
    },
    block(e, f) {
      kit.on(e.guardBreak ? 'sfx_guard_break' : 'sfx_guard_block', e.target, f);
    },
    parry(e, f) {
      kit.on('sfx_guard_parry', e.target, f);
    },
    dodgePerfect(e, f) {
      kit.on('sfx_player_dodge_perfect', e.entity, f);
    },
    dodge(e, f) {
      const a = f.view.get(e.entity)?.combat?.action;
      kit.on(a?.kind === 'dodge' && a.back ? 'sfx_player_backstep' : 'sfx_player_roll', e.entity, f);
    },
    noStamina(e, f) {
      if (e.entity === f.me) kit.play('sfx_player_no_stamina');
    },
    stagger(e, f) {
      kit.on('sfx_player_stagger', e.entity, f);
    },
    death(e, f) {
      kit.on('sfx_player_death', e.entity, f);
      kit.on('sfx_player_bodyfall', e.entity, f, { at: kit.later(BODYFALL_AT) });
      charge = stop(charge);
      fall = stop(fall);
    },
    lock(e, f) {
      if (e.entity !== f.me) return;
      // WP4's ui ids (world.json): the lock is combat's moment, its sound a ui tick.
      kit.play(e.target === null ? 'ui_lock_off' : 'ui_lock_on');
    },
    drink(e, f) {
      if (e.entity !== f.me) return;
      kit.play('sfx_tonic_uncork');
      kit.play('sfx_tonic_gulp', { at: kit.later(GULP_AT) });
      kit.play('sfx_heal_shimmer', { at: kit.later(SHIMMER_AT) });
    },
    plunge(e, f) {
      if (e.entity === f.me) fall = stop(fall, 0.02);
      kit.on('sfx_player_plunge_impact', e.entity, f);
    },
    totemPlaced(e, f) {
      // The totem's thunk is WP4's file (world.json); it was silent before the overhaul.
      kit.at('sfx_totem_place', e.entity === f.me ? null : e.pos);
    },
    hurt(e, f) {
      if (!kit.gate('hurt', HURT_GAP, f.view.now)) return kit.play('sfx_player_hit_thud', { gain: 0.6 }) ?? kit.play('sfx_player_hurt');
      const h = e.damage > 0 ? kit.play('sfx_player_hurt') : null;
      const thud = kit.play('sfx_player_hit_thud');
      return h ?? thud;
    },
    hazard(f) {
      if (kit.gate('hazard', HAZARD_GAP, f.view.now)) kit.play('sfx_player_hit_thud', { gain: 0.7 });
    },
    frame(f) {
      const p = f.player;
      const a = p?.combat?.action;
      // The heavy's charge: a rising loop while it is held, a ping when it is full.
      const charging = a?.kind === 'attack' && a.charging;
      if (charging && !charge?.alive && !charge) charge = kit.play('sfx_staff_charge');
      if (!charging && charge) charge = stop(charge, 0.08);
      const full = a?.kind === 'attack' && a.charged;
      if (full && !charged) kit.play('sfx_staff_charged_ping');
      charged = !!full;
      // The guard going up (the block clip reaches 'raised' about 7 ticks in).
      const blocking = a?.kind === 'block';
      if (blocking && !guard) kit.play('sfx_guard_raise');
      guard = blocking;
      // The plunge's fall, until it lands (plunge()).
      if (a?.kind === 'plunge' && !fall) fall = kit.play('sfx_player_plunge_fall');
      else if (a?.kind !== 'plunge' && fall) fall = stop(fall);
      // The shooter's movement tech, read from the pose the render was given (no SimEvent yet).
      const input = f.playerView?.input;
      const nowDash = !!input?.dashing;
      const nowSlide = !!input?.sliding;
      const nowHook = !!input?.grapple;
      if (nowDash && !dashing) kit.play('sfx_player_dash');
      if (nowSlide && !sliding) kit.play('sfx_player_slide');
      if (nowHook && !hooked) {
        kit.play('sfx_grapple_fire');
        kit.play('sfx_grapple_attach', { at: kit.later(0.08) });
        kit.play('sfx_grapple_zip', { at: kit.later(0.16) });
      } else if (!nowHook && hooked) kit.play('sfx_grapple_release');
      dashing = nowDash;
      sliding = nowSlide;
      hooked = nowHook;
    },
    end() {
      charge = stop(charge);
      fall = stop(fall);
      charged = guard = dashing = sliding = hooked = false;
    },
  };
}
