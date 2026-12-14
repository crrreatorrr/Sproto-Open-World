/**
 * Which voice an enemy has (docs/audio/SOUND_ARCHITECTURE.md §3.14, audit gameplay-events §3): a
 * family from its model, its placeholder shape, or a word in its def id. Each family names one set
 * of `sfx_en_<family>_{alert,attack,pain,death}` ids in art/audio/manifest/combat.json. Bosses with
 * a sound plan of their own are `BOSS_KEY` (bosses.ts), not a family.
 */
import { ENEMIES, type EnemyDef, type PlaceholderShape } from '../../content/enemies';
import type { Entity } from '../../sim/entity';

export const ENEMY_FAMILIES = [
  'sprout', 'imp', 'brute', 'golem', 'coin', 'spirit', 'robot', 'agent', 'bird', 'moth', 'critter', 'beast',
  'blob', 'serpent', 'crystal', 'husk', 'ember',
] as const;
export type EnemyFamily = (typeof ENEMY_FAMILIES)[number];
/** A family, or a training dummy (wood and straw: no voice). */
export type EnemyVoice = EnemyFamily | 'dummy';

/** By the model the enemy draws (EnemyDef.model). */
const BY_MODEL: Readonly<Record<string, EnemyVoice>> = {
  dummy: 'dummy',
  grunt: 'sprout', grunt_vet: 'sprout',
  midget_stage3: 'imp',
  brute: 'brute',
  gatekeeper: 'golem',
  slinger: 'coin', slinger_vet: 'coin', big_coin: 'coin', obama_stage3: 'coin',
  wisp: 'spirit',
  robot_shooter: 'robot', robot_laser: 'robot',
  agent_stage1: 'agent', agent_stage2: 'agent', agent_stage3: 'agent',
  broccoli_stage1: 'blob', broccoli_stage2: 'blob', broccoli_stage3: 'blob',
  tinubu_stage1: 'beast', tinubu_stage2: 'beast', tinubu_stage3: 'beast',
  sahil_stage1: 'spirit', sahil_stage2: 'spirit', sahil_stage3: 'spirit',
  scrapjaw: 'beast', burrowmother: 'beast', drake: 'beast',
};

/** A word in the def id that says more than the placeholder's shape (audit §3.2). */
const BY_NAME: readonly (readonly [RegExp, EnemyFamily])[] = [
  [/jay|hawk|kite|swift|crow/, 'bird'],
  [/moth|mote/, 'moth'],
  [/cinder|ember|burnt/, 'ember'],
  [/beetle|hare|grub|snowburrow/, 'critter'],
  [/scarecrow|husk/, 'husk'],
  [/imp|bamboo|stalker|midget/, 'imp'],
  [/cobble|mortar|giant|colossus|deep_warden|gatekeeper/, 'golem'],
  [/koi|lurker|sleeper/, 'serpent'],
  [/lion|toad|herd|stormherd/, 'beast'],
  [/wraith|fadeling|unwritten|page|ink/, 'spirit'],
  [/sprout|floret|thrall|digger|ashbloom/, 'sprout'],
  [/construct|totem|shell|hoarfrost|winterbloom/, 'crystal'],
  [/puffcap|nightcap|mud|blob/, 'blob'],
];

/** By the placeholder's shape, when nothing else says. */
const BY_SHAPE: Readonly<Record<PlaceholderShape, EnemyFamily>> = {
  blob: 'blob', biped: 'husk', quadruped: 'beast', floater: 'spirit', serpent: 'serpent', crystal: 'crystal',
  rootedPlant: 'sprout', swarmMote: 'moth',
};

const cache = new Map<string, EnemyVoice>();

/** The voice of an enemy def. Every def has one (the default is `sprout`, the commonest foe). */
export function voiceOfDef(def: EnemyDef): EnemyVoice {
  const hit = cache.get(def.id);
  if (hit) return hit;
  const named = BY_NAME.find(([re]) => re.test(def.id))?.[1];
  const v: EnemyVoice = def.dummy ? 'dummy'
    : def.model !== 'placeholder' ? BY_MODEL[def.model] ?? named ?? 'sprout'
    : named ?? (def.placeholder ? BY_SHAPE[def.placeholder.shape] : 'sprout');
  cache.set(def.id, v);
  return v;
}

/** The voice of an entity with a brain; null for anything else (players, projectiles, props). */
export function voiceOf(e: Readonly<Entity> | undefined): EnemyVoice | null {
  const id = e?.brain?.def;
  const def = id ? ENEMIES[id] : undefined;
  return def ? voiceOfDef(def) : null;
}

/** Families whose bodies are hard: a staff rings on them rather than thuds, and bullets spark. */
export const HARD: ReadonlySet<EnemyVoice> = new Set<EnemyVoice>(['golem', 'robot', 'crystal']);

/** Bigger bodies swing lower and step heavier. */
export const HEAVY_BODY: ReadonlySet<EnemyVoice> = new Set<EnemyVoice>(['brute', 'golem', 'beast']);
