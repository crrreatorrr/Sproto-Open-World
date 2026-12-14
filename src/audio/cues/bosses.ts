/**
 * Bosses' own sounds (docs/audio/SOUND_ARCHITECTURE.md §3.14, §3.9): each boss's roars, wind-ups,
 * signature attacks and pain, placed at the boss (sfx.boss, HRTF, 120 m), plus the loops a few of
 * them carry (the Burrowmother under the ground, Glowie's drone and minigun). Every boss's and
 * elite's intro cry, phase hits and death are the music plugin's (music/bossTension.ts BOSS_AUDIO,
 * WP2): a boss with a plan here gets no enemy alert or death sound, so nothing plays twice.
 */
import type { Entity, EntityId } from '../../sim/entity';
import type { SimEvent } from '../../sim/events';
import type { AudioFrame, BossFamily, HitEvent, Vec3Like, VoiceHandle } from '../api';
import { chest, type CueKit } from './combat';

type Ev<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;

/** A move's sounds: its wind-up, its swing (the active frame) and its shot. A `loop` swing runs while the move does. */
interface MoveSounds { tell?: string; swing?: string; fire?: string; loop?: 'tell' | 'swing' }
export interface BossPlan {
  family: BossFamily;
  roar?: string;
  pain?: string;
  /** Pain at most once per this many ticks (default 36 = 0.6 s). */
  painGap?: number;
  moves: Readonly<Record<string, MoveSounds>>;
}

const BEAST_SMASH: MoveSounds = { swing: 'sfx_boss_beast_smash' };
const BEAST_SLAM: MoveSounds = { swing: 'sfx_boss_beast_slam' };

/** Every boss with a sound plan, by plan key (`BOSS_KEY`). */
export const BOSS_PLANS: Readonly<Record<string, BossPlan>> = {
  scrapjaw: {
    family: 'beast', roar: 'sfx_boss_scrapjaw_roar', pain: 'sfx_boss_scrapjaw_pain',
    moves: {
      bite: { tell: 'sfx_boss_scrapjaw_bite_tell', swing: 'sfx_boss_scrapjaw_bite' },
      smash: { swing: 'sfx_boss_scrapjaw_smash' }, smash_a: { swing: 'sfx_boss_scrapjaw_smash' }, smash_b: { swing: 'sfx_boss_scrapjaw_smash' },
      slam: { tell: 'sfx_boss_scrapjaw_slam_tell', swing: 'sfx_boss_scrapjaw_slam' },
      charge: { tell: 'sfx_boss_scrapjaw_charge_tell', swing: 'sfx_boss_scrapjaw_charge' },
      charge_a: { tell: 'sfx_boss_scrapjaw_charge_tell', swing: 'sfx_boss_scrapjaw_charge' },
      charge_b: { tell: 'sfx_boss_scrapjaw_charge_tell', swing: 'sfx_boss_scrapjaw_charge' },
      scrap_throw: { fire: 'sfx_boss_scrapjaw_throw' },
    },
  },
  burrowmother: {
    family: 'beast', roar: 'sfx_boss_burrow_roar', pain: 'sfx_boss_burrow_pain',
    moves: {
      smash: BEAST_SMASH, smash_a: BEAST_SMASH, smash_b: BEAST_SMASH, slam: BEAST_SLAM,
      charge: { tell: 'sfx_boss_beast_rush' }, charge_a: { tell: 'sfx_boss_beast_rush' }, charge_b: { tell: 'sfx_boss_beast_rush' },
      burrow_sink: { swing: 'sfx_boss_burrow_sink' }, burrow_rise: { swing: 'sfx_boss_burrow_erupt' },
      spit_volley: { fire: 'sfx_boss_burrow_spit' }, spit_far: { fire: 'sfx_boss_burrow_spit' },
    },
  },
  drake: {
    family: 'sky', roar: 'sfx_boss_drake_roar', pain: 'sfx_boss_drake_pain',
    moves: {
      volley: { tell: 'sfx_boss_drake_inhale', fire: 'sfx_boss_drake_fireball' },
      barrage: { tell: 'sfx_boss_drake_inhale', fire: 'sfx_boss_drake_fireball' },
      lance: { tell: 'sfx_boss_drake_lance_charge', fire: 'sfx_boss_drake_fireball' },
      dive: { tell: 'sfx_boss_drake_dive', swing: 'sfx_boss_drake_dive_impact' },
      dive_a: { tell: 'sfx_boss_drake_dive', swing: 'sfx_boss_drake_dive_impact' },
      dive_b: { tell: 'sfx_boss_drake_dive', swing: 'sfx_boss_drake_dive_impact' },
    },
  },
  beast: {
    family: 'beast', roar: 'sfx_boss_beast_roar', pain: 'sfx_boss_beast_pain',
    moves: {
      monster_smash: BEAST_SMASH, monster_string: BEAST_SMASH, monster_string2: BEAST_SMASH, monster_string3: BEAST_SMASH,
      beast_punch: BEAST_SMASH, beast_punch2: BEAST_SMASH, beast_kick: BEAST_SMASH, beast_boot: BEAST_SMASH,
      monster_wave: BEAST_SLAM, beast_slam: BEAST_SLAM,
      monster_rush: { tell: 'sfx_boss_beast_rush' }, beast_rush: { tell: 'sfx_boss_beast_rush' },
      monster_spit: { fire: 'sfx_boss_beast_spit' }, beast_missiles: { fire: 'sfx_boss_tyrant_missile_launch' },
    },
  },
  tinubu: {
    family: 'tyrant', roar: 'sfx_boss_tinubu_roar', pain: 'sfx_boss_tyrant_pain',
    moves: {
      sovereign_cleave: { swing: 'sfx_boss_tinubu_cleave' }, inferno_stomp: { swing: 'sfx_boss_tinubu_stomp' },
      caldera_rush: { tell: 'sfx_boss_tinubu_rush' }, missile_salvo: { fire: 'sfx_boss_tyrant_missile_launch' },
    },
  },
  obama: {
    family: 'tyrant', pain: 'sfx_boss_tyrant_pain',
    moves: {
      coin_burst: { fire: 'sfx_boss_obama_coins' }, green_candles: { swing: 'sfx_boss_obama_coins' },
      phone_swat: { tell: 'sfx_boss_obama_phone_ring', swing: 'sfx_boss_obama_phone_swat' },
      shill_calls: { tell: 'sfx_boss_obama_phone_ring' },
      pump_and_dump: { tell: 'sfx_boss_obama_pump', swing: 'sfx_boss_obama_dump' },
      liquidation: { swing: 'sfx_boss_obama_liquidation' },
    },
  },
  broccoli: {
    family: 'tyrant', pain: 'sfx_boss_tyrant_pain',
    moves: {
      vape_bolt: { tell: 'sfx_boss_broccoli_vape' }, floret_spray: { tell: 'sfx_boss_broccoli_vape' },
      stalk_whip: { swing: 'sfx_boss_broccoli_whip' }, floret_mortar: { fire: 'sfx_boss_broccoli_mortar' },
      big_exhale: { swing: 'sfx_boss_broccoli_exhale' }, hotbox: { swing: 'sfx_boss_broccoli_exhale' },
    },
  },
  glowie: {
    family: 'tyrant', pain: 'sfx_boss_tyrant_pain',
    moves: {
      drone_strike: { tell: 'sfx_boss_glowie_drone_loop', swing: 'sfx_boss_glowie_drone_strike', loop: 'tell' },
      flashbang: { swing: 'sfx_boss_glowie_flashbang' },
      full_auto: { tell: 'sfx_boss_glowie_spinup', swing: 'sfx_boss_glowie_minigun_loop', loop: 'swing' },
      baton: { swing: 'sfx_boss_glowie_baton' },
    },
  },
  hex: {
    family: 'arcane', pain: 'sfx_boss_hex_pain',
    moves: {
      hex_volley: { fire: 'sfx_boss_hex_volley' },
      void_sigil_storm: { tell: 'sfx_boss_hex_sigil_tell', swing: 'sfx_boss_hex_sigil_burst' },
      arcane_nova: { tell: 'sfx_boss_hex_nova_inhale', swing: 'sfx_boss_hex_nova' },
    },
  },
  warden: {
    family: 'arcane',
    moves: {
      flame_wave: { tell: 'sfx_boss_warden_burnt_roar', swing: 'sfx_boss_warden_flame_wave' },
      ring_freeze: { swing: 'sfx_boss_warden_ring_freeze' }, petals: { fire: 'sfx_boss_warden_petals' },
      charge: { tell: 'sfx_boss_warden_whinny' }, mane_bolts: { fire: 'sfx_boss_warden_whinny' },
      ink_chase: { swing: 'sfx_boss_warden_ink' },
    },
  },
  unsung: {
    family: 'unsung', pain: 'sfx_boss_unsung_pain', painGap: 48,
    moves: { shadow_hands: { swing: 'sfx_boss_unsung_hands' }, moon_tears: { swing: 'sfx_boss_unsung_tears' } },
  },
  // The dream's Great Fadeling: an elite with music of its own, no sounds of its own yet.
  fadeling: { family: 'arcane', moves: {} },
};

/** The enemy def ids with a plan. */
export const BOSS_KEY: Readonly<Record<string, string>> = {
  scrapjaw: 'scrapjaw', burrowmother: 'burrowmother', skyfire_drake: 'drake',
  blue_monster: 'beast', sproto_beast: 'beast', mega_tinubu: 'tinubu', duel_obama: 'obama',
  broccoli_head: 'broccoli', glowie: 'glowie', hex_sahil: 'hex',
  thrice_burnt: 'warden', old_winterbloom: 'warden', stormherd: 'warden', unwritten: 'warden', unsung: 'unsung',
  great_fadeling: 'fadeling',
};

export const planOf = (e: Readonly<Entity> | undefined): BossPlan | null => {
  const id = e?.brain?.def;
  const k = id ? BOSS_KEY[id] : undefined;
  return k ? BOSS_PLANS[k] ?? null : null;
};

/** The Unsung's element wave takes the colour of its phase: fire, then frost, then storm. */
function unsungWave(e: Readonly<Entity> | undefined): string {
  const v = e?.vitals;
  const frac = v && v.hpMax > 0 ? v.hp / v.hpMax : 1;
  return frac > 2 / 3 ? 'sfx_boss_unsung_wave_fire' : frac > 1 / 3 ? 'sfx_boss_unsung_wave_frost' : 'sfx_boss_unsung_wave_storm';
}

export interface BossCues {
  /** True when the boss plan played the swing (else the enemy cues do). */
  swing(e: Ev<'swing'>, f: AudioFrame): boolean;
  /** The plan's own tell, on top of the shared unblockable/charge layer (enemies.ts). True when the plan has one. */
  telegraph(e: Ev<'telegraph'>, f: AudioFrame): boolean;
  fire(e: Ev<'fire'>, f: AudioFrame, move: string | undefined): boolean;
  /** True for a boss with a plan: its death is the music's (BossTension), so the enemy cues stay quiet. */
  death(e: Ev<'death'>, f: AudioFrame): boolean;
  pain(e: HitEvent, f: AudioFrame): boolean;
  /** The blow that fells a boss or an elite: a huge 2D impact over the hit (the music's death sequence follows). */
  finalBlow(e: HitEvent, f: AudioFrame): void;
  /** A boss turning on the player: true when it has a plan (its intro is the music's; no enemy alert). */
  engage(e: Readonly<Entity>, f: AudioFrame): boolean;
  roarCue(e: Ev<'cue'>, f: AudioFrame): void;
  distantRoar(pos: Vec3Like | null): void;
  crack(pos: Vec3Like | null): void;
  tremor(pos: Vec3Like | null): void;
  summon(e: Ev<'bossSummon'>, f: AudioFrame): void;
  impact(e: Ev<'bossImpact'>): void;
  rockLand(e: Ev<'rockLand'>): void;
  flyoverCry(pos: Vec3Like): void;
  frame(f: AudioFrame): void;
  end(): void;
}

/** The Burrowmother while she is under the ground, if she is (a loop, not `find`: it runs every frame). */
function burrowing(entities: readonly Readonly<Entity>[]): Readonly<Entity> | undefined {
  for (const x of entities) if (x.brain?.def === 'burrowmother' && x.boss?.under) return x;
  return undefined;
}

export function createBossCues(kit: CueKit): BossCues {
  /** Bosses already felled (one final blow each). */
  const felled = new Set<EntityId>();
  /** Running loops, by `${entity}:${move}`. */
  const loops = new Map<string, { h: VoiceHandle; entity: EntityId; move: string }>();
  let burrow: { h: VoiceHandle | null; entity: EntityId } | null = null;

  const startLoop = (id: string, entity: EntityId, move: string) => {
    const k = `${entity}:${move}`;
    if (loops.get(k)?.h.alive) return;
    const h = kit.follow(id, entity);
    if (h) loops.set(k, { h, entity, move });
  };
  const stopLoop = (entity: EntityId, move: string) => {
    const k = `${entity}:${move}`;
    loops.get(k)?.h.stop(0.08);
    loops.delete(k);
  };

  return {
    swing(e, f) {
      const who = f.view.get(e.entity);
      const plan = planOf(who);
      if (!plan) return false;
      const pos = chest(f, e.entity);
      if (e.move.endsWith('roar')) {
        // A boss's own roar; one with none yet (its intro cry is the music's) roars as they all did.
        kit.at(plan.roar ?? 'bossRoar', pos);
        return true;
      }
      if (e.move === 'element_wave') {
        kit.at(unsungWave(who), pos);
        return true;
      }
      const s = plan.moves[e.move];
      if (!s?.swing) return false;
      if (s.loop === 'tell') stopLoop(e.entity, e.move);
      if (s.loop === 'swing') startLoop(s.swing, e.entity, e.move);
      else kit.at(s.swing, pos);
      return true;
    },
    telegraph(e, f) {
      const s = planOf(f.view.get(e.entity))?.moves[e.move];
      if (!s?.tell) return false;
      if (s.loop === 'tell') startLoop(s.tell, e.entity, e.move);
      else kit.at(s.tell, chest(f, e.entity));
      return true;
    },
    fire(e, f, move) {
      const id = move ? planOf(f.view.get(e.entity))?.moves[move]?.fire : undefined;
      if (!id) return false;
      kit.at(id, f.view.get(e.projectile)?.tf.pos ?? chest(f, e.entity));
      return true;
    },
    death(e, f) {
      for (const l of loops.values()) if (l.entity === e.entity) stopLoop(l.entity, l.move);
      if (burrow?.entity === e.entity) {
        burrow.h?.stop(0.1);
        burrow = null;
      }
      return planOf(f.view.get(e.entity)) !== null;
    },
    pain(e, f) {
      const plan = planOf(f.view.get(e.target));
      if (!plan) return false;
      if (plan.pain && e.damage > 0 && kit.gate(`pain:${e.target}`, plan.painGap ?? 36, f.view.now)) kit.at(plan.pain, chest(f, e.target));
      return true;
    },
    finalBlow(e, f) {
      const who = f.view.get(e.target);
      if (!who || (!who.boss && !planOf(who)) || (who.vitals?.hp ?? 1) > 0 || felled.has(e.target)) return;
      felled.add(e.target);
      kit.play('sfx_boss_final_blow');
    },
    engage(e) {
      return planOf(e) !== null;
    },
    roarCue(e, f) {
      const who = e.entity != null ? f.view.get(e.entity) : undefined;
      // A boss's phase roar is its queued `roar` move's swing (above): the cue would roar twice.
      if (planOf(who)?.roar) return;
      const pos = e.pos ?? chest(f, e.entity);
      kit.at(who?.warden ? 'sfx_boss_edge_appear' : 'sfx_boss_beast_roar', pos);
    },
    distantRoar(pos) {
      kit.at('sfx_boss_drake_distant_roar', pos);
    },
    crack(pos) {
      kit.at('sfx_boss_drake_crack', pos);
    },
    tremor(pos) {
      kit.at('sfx_boss_burrow_tremor', pos);
    },
    summon(e, f) {
      kit.at('sfx_boss_summon', chest(f, e.boss));
    },
    impact(e) {
      kit.at('sfx_boss_pillar_impact', e.pos, { rate: e.pillar ? 0.85 : 1.05 });
    },
    rockLand(e) {
      kit.at('sfx_boss_rock_fall', e.pos);
    },
    flyoverCry(pos) {
      kit.at('sfx_boss_drake_flyover', pos);
    },
    frame(f) {
      // The Burrowmother's dig follows her under the ground.
      const under = burrow ? f.view.get(burrow.entity) : burrowing(f.view.entities);
      if (under?.boss?.under) {
        if (!burrow || burrow.entity !== under.id) burrow = { h: null, entity: under.id };
        if (!burrow.h) burrow.h = kit.follow('sfx_boss_burrow_loop', under.id);
      } else if (burrow) {
        burrow.h?.stop(0.3);
        burrow = null;
      }
      // A move's loop ends with the move (or when its body has gone). Deleting the entry being
      // visited is safe in a Map's iteration, so no copy is made each frame.
      if (loops.size === 0) return;
      for (const l of loops.values()) {
        const a = f.view.get(l.entity)?.combat?.action;
        if (!(a?.kind === 'attack' && a.move === l.move)) stopLoop(l.entity, l.move);
      }
    },
    end() {
      for (const l of loops.values()) l.h.stop(0.05);
      loops.clear();
      felled.clear();
      burrow?.h?.stop(0.05);
      burrow = null;
    },
  };
}

