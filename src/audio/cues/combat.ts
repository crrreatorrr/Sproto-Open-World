/**
 * The combat cues' shared kit (docs/audio/SOUND_ARCHITECTURE.md §3.14, WP3), and a hit's impact.
 *
 * Every cue is a manifest id (art/audio/manifest/combat.json). A sound with no file yet is `pending`
 * there, with a `fallback` to the legacy sound this moment made before the overhaul, so the game is
 * never quieter than it was. The player's own sounds are 2D (sfx.player); everyone else's are placed
 * where they happen (the def's SpatialDef, enemies 45 m, bosses HRTF to 120 m).
 */
import { SPELLS, type SpellElement, type SpellId } from '../../content/spells';
import type { EntityId } from '../../sim/entity';
import type { AudioFrame, AudioRuntime, HitEvent, PlayOptions, SoundStatus, Vec3Like, VoiceHandle } from '../api';
import { HARD, voiceOf } from './enemyVoices';

/** A legacy Howler sound and how it played (the stand-in for a cue a sibling WP owns). */
export interface LegacyCue { id: string; rate?: number; gain?: number }

export interface CueKit {
  readonly rt: AudioRuntime;
  /** Play a manifest id as given (2D unless `o.pos`). Null when unknown or rejected. Never throws. */
  play(id: string, o?: PlayOptions): VoiceHandle | null;
  /** At `pos`, or 2D when there is none. */
  at(id: string, pos: Vec3Like | null | undefined, o?: PlayOptions): VoiceHandle | null;
  /** At an entity's chest, 2D for the local player (its own sounds never pan with the camera). */
  on(id: string, entity: EntityId | null | undefined, f: AudioFrame, o?: PlayOptions): VoiceHandle | null;
  /** A loop that follows an entity until it is gone (then the engine stops it). */
  follow(id: string, entity: EntityId, o?: PlayOptions): VoiceHandle | null;
  /**
   * `id` once it has its files; until then (pending, or not in the manifest yet) the legacy sound
   * this very call made before the overhaul, or else `id`'s own fallback. For a moment whose old
   * sound varied by call (a spell's cast, the hum's pitch), which one manifest fallback can't say.
   */
  cueOr(id: string, legacy: LegacyCue | null, pos?: Vec3Like | null, o?: PlayOptions): VoiceHandle | null;
  /** Whether `id` is in the manifest with its files on disk. */
  ready(id: string): boolean;
  /** True at most once per `ticks` sim ticks for `key` (a per-entity pain, a hazard's thud). */
  gate(key: string, ticks: number, now: number): boolean;
  /** The context time `s` seconds from now (for `PlayOptions.at`). */
  later(s: number): number;
  reset(): void;
}

/** Statuses with files on disk (the rest play their fallback). */
const HAS_FILES: ReadonlySet<SoundStatus> = new Set<SoundStatus>(['existing', 'new', 'generated']);

/** Where an entity's voice comes from: its chest. */
export function chest(f: AudioFrame, id: EntityId | null | undefined): Vec3Like | null {
  if (id == null) return null;
  const e = f.view.get(id);
  if (!e) return null;
  return { x: e.tf.pos.x, y: e.tf.pos.y + (e.body?.height ?? 1.6) * 0.6, z: e.tf.pos.z };
}

export function createKit(rt: AudioRuntime): CueKit {
  const gates = new Map<string, number>();
  const play = (id: string, o?: PlayOptions): VoiceHandle | null => {
    try {
      return rt.engine.play(id, o);
    } catch {
      return null;
    }
  };
  const at = (id: string, pos: Vec3Like | null | undefined, o?: PlayOptions) => play(id, pos ? { ...o, pos } : o);
  const ready = (id: string): boolean => {
    const d = rt.engine.def(id);
    return d !== undefined && d !== null && HAS_FILES.has(d.status);
  };
  const asLegacy = (l: LegacyCue, pos: Vec3Like | null | undefined, o?: PlayOptions) =>
    at(l.id, pos, { ...o, rate: (l.rate ?? 1) * (o?.rate ?? 1), gain: (l.gain ?? 1) * (o?.gain ?? 1) });
  return {
    rt,
    play,
    at,
    on(id, entity, f, o) {
      if (entity == null || entity === f.me) return play(id, o);
      return at(id, chest(f, entity), o);
    },
    follow(id, entity, o) {
      const where = (): Vec3Like | null => {
        const f = rt.frame;
        return f ? chest(f, entity) : null;
      };
      const pos = where();
      return pos ? play(id, { ...o, pos, follow: where }) : null;
    },
    cueOr(id, legacy, pos, o) {
      return ready(id) || !legacy ? at(id, pos, o) : asLegacy(legacy, pos, o);
    },
    ready,
    gate(key, ticks, now) {
      const last = gates.get(key);
      if (last !== undefined && now - last < ticks && now >= last) return false;
      gates.set(key, now);
      return true;
    },
    later(s) {
      return rt.engine.now() + s;
    },
    reset() {
      gates.clear();
    },
  };
}

// ---------------------------------------------------------------------------------------- impacts

/** A spell's element, folded onto the five impact sets. */
export type ImpactElement = 'arcane' | 'fire' | 'ice' | 'lightning' | 'nature';
const ELEMENT_IMPACT: Readonly<Record<SpellElement, ImpactElement>> = {
  arcane: 'arcane', spirit: 'arcane', shadow: 'arcane', light: 'arcane',
  fire: 'fire', ice: 'ice', water: 'ice', lightning: 'lightning', air: 'lightning', nature: 'nature', earth: 'nature',
};
export function spellElement(spell: string): ImpactElement {
  const el = (SPELLS as Partial<Record<string, { element?: SpellElement }>>)[spell]?.element;
  return el ? ELEMENT_IMPACT[el] : 'arcane';
}
export const isSpell = (move: string): move is SpellId => move in SPELLS;

/** The sim names a gun's hits after the gun (SimWorld: `gun_shot`, `gun_shock_chain`). */
export const isGunHit = (move: string): boolean => move.startsWith('gun_');

/** Damage that ticks over and over sounds softer (render/fx/powerSpark isSoftPowerHit). */
const SOFT = new Set(['emberBreath', 'brambleWall']);

/**
 * A hit's impact: what struck what (render-independent, so the test can call it). `mine`: the local
 * player struck it (2D); else it is placed at the hit. The caller layers the victim's voice.
 */
export function impactId(e: HitEvent, f: AudioFrame): string {
  const v = voiceOf(f.view.get(e.target));
  const hard = v !== null && HARD.has(v);
  if (isGunHit(e.move)) return hard ? 'sfx_bullet_hit_metal' : 'sfx_bullet_hit_flesh';
  if (isSpell(e.move)) return `sfx_spell_${spellElement(e.move)}_impact`;
  if (v === 'dummy') return 'sfx_dummy_hit';
  if (e.strike === 'breakCrit') return 'sfx_staff_hit_breakcrit';
  if (e.strike === 'backstab') return 'sfx_staff_hit_backstab';
  if (e.crit) return 'sfx_staff_hit_crit';
  if (hard || e.affinity === 'resist') return 'sfx_staff_hit_hard';
  if (e.heavy) return 'sfx_staff_hit_heavy';
  return 'sfx_staff_hit_light';
}

/** How the impact plays: dull when resisted, bright when weak (plan §4.6), soft for ticking damage. */
export function impactOptions(e: HitEvent): PlayOptions {
  const rate = e.affinity === 'resist' ? 0.85 : e.affinity === 'weak' || e.weakSpot ? 1.12 : 1;
  return SOFT.has(e.move) ? { rate, gain: 0.35 } : { rate };
}
