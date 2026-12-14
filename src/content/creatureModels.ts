/**
 * Batch 5's creature and boss models (docs/ASSET-QA-BATCH-5.md): every expansion enemy that was a
 * placeholder now has a rigged model. Its key is the enemy's id, except the five Sigil Constructs
 * and the eight Rank Constructs, which share one model each. Pure data.
 *
 * Each model has the same clip set, made by art/tools/batch5_creature.py: idle, walk, run, hit,
 * stun, defeat and jump, and four attacks. A move plays the attack its shape asks for (`clipFor`):
 * `slam` for a heavy blow, `attack` for any other melee hit, `spell` for a shot or a circle,
 * `charge` for a rush; a leap plays `jump` (HumanoidEnemyView). Applied where the packs join
 * (packs/expansion.ts), so each pack's own table still reads as its placeholder spec.
 */
import type { EnemyDef, EnemyMoveDef } from './enemies';

/** Every batch 5 model, and how tall it was made (m): the manifest's fitHeight. */
export const CREATURE_MODEL_HEIGHTS = {
  // bosses (models/bosses)
  choir_wraith: 4.2, great_fadeling: 3.3, hare_king: 3.0, hollow_scarecrow: 3.9, hush_queen: 3.3, ink_tyrant: 4.05,
  jay_matriarch: 2.92, nightcap: 4.05, old_hoarfrost: 6.9, old_mortar: 5.1, old_mudgut: 3.0, old_winterbloom: 6.9,
  shadow_in_bamboo: 3.3, shrine_lion: 3.0, spark_of_the_herd: 3.0, stormherd: 4.05, thrice_burnt: 5.1, unsung: 10.5,
  unwritten: 5.1, wick_eater: 3.3,
  // creatures (models/enemies)
  ashbloom: 1.8, bamboo_stalker: 2.4, blight_beetle: 0.6, bog_sleeper: 2.0, canal_lurker: 1.0, cinderling: 0.8,
  cobblewalker: 2.0, conductor_totem: 3.0, fadeling: 1.6, frostmoth: 1.0, glacier_shell: 1.2, glass_moth: 1.0,
  hush_moth: 0.7, inkling: 0.9, kiln_toad: 1.4, lantern_moth: 1.0, mote: 0.4, mudback: 0.9, nightmare_sprout: 1.3,
  page_wraith: 2.0, pilfer_jay: 0.8, puffcap: 1.2, rank_construct: 2.1, rime_hawk: 1.2, scarecrow_husk: 1.9,
  sigil_construct: 1.9, sleepwalker_grub: 0.9, snowburrow: 1.1, spark_hare: 0.8, static_kite: 1.2, stone_koi: 1.0,
  thistle_imp: 1.1, whisper_wraith: 1.7,
} as const;

export type CreatureModel = keyof typeof CREATURE_MODEL_HEIGHTS;

export const CREATURE_MODELS = Object.keys(CREATURE_MODEL_HEIGHTS) as CreatureModel[];

/** The batch 5 bosses: their files are under models/bosses, the rest under models/enemies. */
export const CREATURE_BOSS_MODELS: ReadonlySet<CreatureModel> = new Set<CreatureModel>([
  'choir_wraith', 'great_fadeling', 'hare_king', 'hollow_scarecrow', 'hush_queen', 'ink_tyrant', 'jay_matriarch', 'nightcap',
  'old_hoarfrost', 'old_mortar', 'old_mudgut', 'old_winterbloom', 'shadow_in_bamboo', 'shrine_lion', 'spark_of_the_herd',
  'stormherd', 'thrice_burnt', 'unsung', 'unwritten', 'wick_eater',
]);

/** Every batch 5 model's clips. */
export const CREATURE_CLIPS = ['idle', 'walk', 'run', 'hit', 'stun', 'defeat', 'jump', 'attack', 'slam', 'spell', 'charge'] as const;

/** The model an enemy is drawn with, if batch 5 made one for it. */
export function creatureModelFor(id: string): CreatureModel | undefined {
  if (id.startsWith('sigil_construct_')) return 'sigil_construct';
  if (id.startsWith('rank_construct_')) return 'rank_construct';
  return id in CREATURE_MODEL_HEIGHTS ? (id as CreatureModel) : undefined;
}

/** The clip a move plays on a batch 5 model (none for a leap: the view scrubs `jump`). */
export function clipFor(m: EnemyMoveDef): string | undefined {
  if (m.leap) return undefined;
  if (m.charge) return 'charge';
  if (m.projectile || m.area || m.noHit) return 'spell';
  return m.hyperArmor || m.poise >= 24 ? 'slam' : 'attack';
}

/** A placeholder enemy with a batch 5 model: drawn with it, each move with its clip. Others pass through. */
export function withCreatureModel(def: EnemyDef): EnemyDef {
  const model = def.model === 'placeholder' ? creatureModelFor(def.id) : undefined;
  if (!model) return def;
  // The placeholder spec stays: it is the creature's brief, and its shape still picks its voice (audio/cues/enemyVoices.ts).
  return {
    ...def,
    model,
    moves: def.moves.map((m) => {
      const clip = m.clip ?? clipFor(m);
      return clip ? { ...m, clip } : m;
    }),
  };
}

/** A pack's enemy table with every batch 5 model applied (packs/expansion.ts): the pack's own table keeps its placeholders. */
export function withCreatureModels(enemies: Record<string, EnemyDef>): Record<string, EnemyDef> {
  return Object.fromEntries(Object.entries(enemies).map(([id, def]) => [id, withCreatureModel(def)]));
}
