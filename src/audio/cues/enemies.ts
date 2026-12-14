/**
 * Enemies (docs/audio/SOUND_ARCHITECTURE.md §3.14): swings, telegraphs, shots, staggers and deaths,
 * placed where they happen (sfx.enemy, 45 m), and a voice per family (enemyVoices.ts): alert when
 * one turns on the player, a shout as it winds up, pain, death. Voices are capped at 6 at once and
 * one per enemy, and pain at one per 0.6 s per enemy. Bosses with a plan of their own are bosses.ts.
 */
import { ENEMIES, type EnemyMoveDef } from '../../content/enemies';
import type { Entity, EntityId } from '../../sim/entity';
import type { SimEvent } from '../../sim/events';
import type { AudioFrame, HitEvent, Vec3Like, VoiceHandle } from '../api';
import { chest, type CueKit } from './combat';
import { HEAVY_BODY, voiceOf, type EnemyFamily } from './enemyVoices';

type Ev<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;

/** At most this many enemy voices at once (and one per enemy). */
export const MAX_ENEMY_VOCALS = 6;
/** Pain at most once per this many ticks per enemy (0.6 s). */
export const PAIN_GAP = 36;
/** An enemy turning on the player is heard within this distance (m). */
const AGGRO_RANGE = 45;
/** A spawn is heard within this distance (m): camp waves and adds, not the world streaming in. */
const SPAWN_RANGE = 30;
const SPAWN_GAP = 20;

/** The move behind an enemy's event. */
export function moveOf(e: Readonly<Entity> | undefined, move: string): EnemyMoveDef | undefined {
  const id = e?.brain?.def;
  return id ? ENEMIES[id]?.moves.find((m) => m.id === move) : undefined;
}

/** Telegraphs with a sound of their own (the rest get the family's attack shout). */
const TELL_BY_MOVE: Readonly<Record<string, string>> = {
  lens_flare: 'sfx_en_robot_laser_charge', thermal_focus: 'sfx_en_robot_laser_charge',
  puff: 'sfx_en_spore_puff', spore_cloud: 'sfx_en_spore_puff', yawn: 'sfx_en_spore_puff',
  voice_fan: 'sfx_en_spirit_sing', voice_ring: 'sfx_en_spirit_sing', voice_chase: 'sfx_en_spirit_sing', song: 'sfx_en_spirit_sing', wail: 'sfx_en_spirit_sing',
  page_bolt: 'sfx_en_spirit_pages', page_circle: 'sfx_en_spirit_pages', page_storm: 'sfx_en_spirit_pages',
};
/** The choir's sung attacks: the pitch says which one (low fan, mid ring, high chase). */
const SING_VARIANT: Readonly<Record<string, number>> = { voice_fan: 1, voice_ring: 2, voice_chase: 3 };
/** Swings with a sound of their own. */
const SWING_BY_MOVE: Readonly<Record<string, string>> = { hush_wave: 'sfx_elite_hush_wave' };
/** Shots with a sound of their own. */
const FIRE_BY_MOVE: Readonly<Record<string, string>> = { seed: 'sfx_en_seed_pop', seed_bomb: 'sfx_en_seed_pop' };

export interface EnemyCues {
  swing(e: Ev<'swing'>, f: AudioFrame): void;
  telegraph(e: Ev<'telegraph'>, f: AudioFrame): void;
  fire(e: Ev<'fire'>, f: AudioFrame, move: string | undefined): void;
  stagger(e: Ev<'stagger'>, f: AudioFrame): void;
  death(e: Ev<'death'>, f: AudioFrame): void;
  spawn(e: Ev<'spawn'>, f: AudioFrame): void;
  /** The victim's voice on a hit (the impact is combat.ts's). */
  pain(e: HitEvent, f: AudioFrame): void;
  /** A family voice for `entity` (alert, attack, pain, death), within the caps. */
  vocal(id: string, entity: EntityId, f: AudioFrame, variant?: number): VoiceHandle | null;
  /** Watches for enemies turning on the player (presentation only: the sim emits nothing). */
  frame(f: AudioFrame, engaged: (e: Readonly<Entity>, f: AudioFrame) => boolean): void;
  end(): void;
}

export function createEnemyCues(kit: CueKit): EnemyCues {
  const vocals = new Map<EntityId, VoiceHandle>();
  const brains = new Map<EntityId, string>();
  let sweep = 0;

  function vocal(id: string, entity: EntityId, f: AudioFrame, variant?: number): VoiceHandle | null {
    const mine = vocals.get(entity);
    if (mine?.alive) return null;
    let live = 0;
    for (const [k, h] of vocals) {
      if (h.alive) live++;
      else vocals.delete(k);
    }
    if (live >= MAX_ENEMY_VOCALS) return null;
    const h = kit.at(id, chest(f, entity), variant !== undefined ? { variant } : undefined);
    if (h) vocals.set(entity, h);
    return h;
  }

  const fam = (f: AudioFrame, id: EntityId): EnemyFamily | null => {
    const v = voiceOf(f.view.get(id));
    return v && v !== 'dummy' ? v : null;
  };

  return {
    vocal,
    swing(e, f) {
      const who = f.view.get(e.entity);
      const mv = moveOf(who, e.move);
      const v = voiceOf(who);
      const pos = chest(f, e.entity);
      const own = SWING_BY_MOVE[e.move];
      if (own) kit.at(own, pos);
      // The unblockable slam hits the ground: a slam, not a whoosh. Bigger bodies swing lower.
      else if (mv?.unblockable) kit.at('sfx_enemy_slam', pos);
      else if (v && HEAVY_BODY.has(v)) kit.at('sfx_enemy_swing_heavy', pos);
      else kit.at('sfx_enemy_swing_light', pos);
    },
    telegraph(e, f) {
      const who = f.view.get(e.entity);
      const mv = moveOf(who, e.move);
      const pos = chest(f, e.entity);
      // One shared warning layer for anything that can't be blocked; a charge or a dive roars as it digs in.
      if (e.unblockable) kit.at('sfx_enemy_tell_unblockable', pos);
      else if (mv?.charge || mv?.dive || mv?.burrow === 'rise') kit.at('sfx_enemy_tell_charge', pos);
      const own = TELL_BY_MOVE[e.move];
      if (own) {
        vocal(own, e.entity, f, SING_VARIANT[e.move]);
        return;
      }
      const v = fam(f, e.entity);
      if (v) vocal(`sfx_en_${v}_attack`, e.entity, f);
    },
    fire(e, f, move) {
      const pr = f.view.get(e.projectile);
      const pos: Vec3Like | null = pr ? pr.tf.pos : chest(f, e.entity);
      const own = move ? FIRE_BY_MOVE[move] : undefined;
      if (own) kit.at(own, pos);
      else if (fam(f, e.entity) === 'robot') kit.at('sfx_en_robot_rivet', pos);
      else if (pr?.projectile?.kind === 'arcane') kit.at('sfx_enemy_projectile_arcane', pos);
      else kit.at('sfx_enemy_projectile', pos);
    },
    stagger(e, f) {
      kit.at('sfx_enemy_stagger', chest(f, e.entity));
    },
    death(e, f) {
      vocals.get(e.entity)?.stop(0.05);
      vocals.delete(e.entity);
      const v = voiceOf(f.view.get(e.entity));
      const pos = chest(f, e.entity);
      if (v === 'dummy') kit.at('sfx_dummy_break', pos);
      else kit.at(`sfx_en_${v ?? 'sprout'}_death`, pos);
    },
    spawn(e, f) {
      const who = f.view.get(e.entity);
      if (!who?.brain) return;
      const c = f.camera.pos;
      if (Math.hypot(who.tf.pos.x - c.x, who.tf.pos.z - c.z) > SPAWN_RANGE) return;
      if (kit.gate('spawn', SPAWN_GAP, f.view.now)) kit.at('sfx_enemy_spawn', who.tf.pos);
    },
    pain(e, f) {
      if (e.damage <= 0) return;
      const v = fam(f, e.target);
      if (!v || !kit.gate(`pain:${e.target}`, PAIN_GAP, f.view.now)) return;
      vocal(`sfx_en_${v}_pain`, e.target, f);
    },
    frame(f, engaged) {
      const p = f.player;
      if (!p) return;
      const me = f.me;
      for (const e of f.view.entities) {
        const b = e.brain;
        if (!b) continue;
        const was = brains.get(e.id);
        brains.set(e.id, b.state);
        if (was === undefined || was === 'engage' || b.state !== 'engage' || b.target !== me) continue;
        if (Math.hypot(e.tf.pos.x - p.tf.pos.x, e.tf.pos.z - p.tf.pos.z) > AGGRO_RANGE) continue;
        if (engaged(e, f)) continue;
        const v = voiceOf(e);
        if (v && v !== 'dummy') vocal(`sfx_en_${v}_alert`, e.id, f);
      }
      // Forget enemies that have left the sim, now and then.
      if (++sweep >= 300) {
        sweep = 0;
        for (const id of brains.keys()) if (!f.view.get(id)) brains.delete(id);
      }
    },
    end() {
      for (const h of vocals.values()) h.stop(0.05);
      vocals.clear();
      brains.clear();
      sweep = 0;
    },
  };
}
