/**
 * Frostspine, "The Lost Climbers" (expansion plan §5.4, §10.6): five climbers' tales, five new
 * creatures (all placeholders), the Verse of Frost. Pure data, and only `import type` from the
 * registries, so it never takes part in an import cycle.
 *
 * World positions are metres in the Frostspine's rectangle (x 0..768, z 1536..2560); the sim settles
 * each placement onto the baked ground, so the y given is only a guess.
 */
import type { DialogueGraph } from '../dialogue';
import type { EnemyDef, EnemyMoveDef } from '../enemies';
import type { ItemDef } from '../items';
import type { DropTable } from '../loot';
import type { NpcDef } from '../npcs';
import type { ObjectDef } from '../objects';
import type { QuestDef } from '../quests';
import type { SpellElement } from '../spells';
import type { CampDef, RegionContent } from '../world/sproutvaleContent';

/** The flag Juno's quest sets when it completes (read by the Trial of Frost). */
export const VERSE_FROST_FLAG = 'verse.frost';

// ---------------------------------------------------------------- creatures

const NO_AFFINITY = { physical: 'normal', arcane: 'normal' } as const;

/** Snowburrow: bites from close, and bursts up under you on a ground telegraph. Weak to burn. */
const SNOWBURROW: EnemyDef = {
  id: 'snowburrow',
  name: 'Snowburrow',
  model: 'placeholder',
  placeholder: { shape: 'quadruped', color: 0xf2f6fa },
  xp: 150,
  hp: 520,
  poise: 60,
  elite: false,
  body: { radius: 0.6, height: 1.1 },
  defense: { physical: 2, arcane: 0 },
  profile: { damage: NO_AFFINITY, status: { burn: 'weak', chill: 'resist', shock: 'normal' } },
  level: 10,
  moveSpeed: 3.6,
  turnRate: Math.PI * 1.3,
  staggerTicks: 60,
  aggroRange: 16,
  leashRange: 30,
  respawnTicks: 300,
  usesTokens: true,
  moves: [
    { id: 'claw', windup: 22, active: 6, recovery: 26, damage: 30, kind: 'physical', poise: 14, hitbox: { forward: 1.2, up: 0.6, radius: 0.8 }, range: 2.2, weight: 3, cooldown: 0, trackUntil: 0.6, hitstop: 4, token: { pool: 'melee', cost: 1 } },
    // Cracks in the snow, then it comes up under your feet: step out of the ring.
    {
      id: 'burst', windup: 50, active: 6, recovery: 44, damage: 40, kind: 'physical', poise: 24, hitbox: { forward: 0, up: 0.3, radius: 0 }, range: 12, minRange: 3, weight: 2, cooldown: 240,
      trackUntil: 0, hitstop: 6, area: { radius: 2.6 }, decal: 'jagged', unblockable: true, token: { pool: 'melee', cost: 2 },
    },
  ],
};

/** Rime Hawk: dives from the cliffs in a straight, dodgeable line. Resists chill, weak to shock. */
const RIME_HAWK: EnemyDef = {
  id: 'rime_hawk',
  name: 'Rime Hawk',
  model: 'placeholder',
  placeholder: { shape: 'floater', color: 0xa9d8ff },
  xp: 140,
  hp: 300,
  poise: 30,
  elite: false,
  body: { radius: 0.5, height: 1.2 },
  defense: { physical: 0, arcane: 0 },
  profile: { damage: NO_AFFINITY, status: { burn: 'normal', chill: 'resist', shock: 'weak' } },
  level: 11,
  moveSpeed: 5,
  turnRate: Math.PI * 1.4,
  staggerTicks: 50,
  aggroRange: 22,
  leashRange: 36,
  respawnTicks: 300,
  hover: 2.2,
  usesTokens: true,
  moves: [
    // It stops tracking early, so the line is fixed well before it lands.
    { id: 'dive', windup: 40, active: 24, recovery: 50, damage: 34, kind: 'physical', poise: 16, hitbox: { forward: 1.2, up: 1, radius: 0.9 }, range: 16, minRange: 5, weight: 3, cooldown: 150, trackUntil: 0.35, hitstop: 5, charge: { speed: 13 }, token: { pool: 'melee', cost: 1 } },
    { id: 'peck', windup: 20, active: 5, recovery: 24, damage: 20, kind: 'physical', poise: 10, hitbox: { forward: 0.9, up: 1, radius: 0.7 }, range: 2.2, weight: 1.5, cooldown: 60, trackUntil: 0.6, hitstop: 3, token: { pool: 'melee', cost: 1 } },
  ],
};

/** Whisper Wraith (dream-touched): unseen until you are close, and it sings to slow you. Weak to arcane. */
const WHISPER_WRAITH: EnemyDef = {
  id: 'whisper_wraith',
  name: 'Whisper Wraith',
  model: 'placeholder',
  placeholder: { shape: 'floater', color: 0xdfeeff, glow: 0x9fc8ff, dream: true },
  xp: 170,
  hp: 360,
  poise: 30,
  elite: false,
  body: { radius: 0.5, height: 1.7 },
  defense: { physical: 0, arcane: 0 },
  profile: { damage: { physical: 'normal', arcane: 'weak' }, status: { burn: 'normal', chill: 'resist', shock: 'normal' } },
  level: 13,
  moveSpeed: 3,
  turnRate: Math.PI * 1.2,
  staggerTicks: 50,
  aggroRange: 9,
  leashRange: 24,
  needsSight: true,
  respawnTicks: 300,
  hover: 1.2,
  usesTokens: true,
  keepRange: [6, 10],
  moves: [
    {
      id: 'song', windup: 34, active: 1, recovery: 40, damage: 18, kind: 'arcane', poise: 10, hitbox: { forward: 0.6, up: 1.4, radius: 0.3 }, range: 14, weight: 3, cooldown: 100, trackUntil: 1, hitstop: 3,
      projectile: { speed: 8, radius: 0.5, range: 16, homing: 1.2, status: { id: 'chill', stacks: 1 } }, token: { pool: 'ranged', cost: 1 },
    },
    { id: 'wail', windup: 44, active: 6, recovery: 38, damage: 22, kind: 'arcane', poise: 14, hitbox: { forward: 0, up: 0.5, radius: 0 }, range: 8, minRange: 2, weight: 1.5, cooldown: 220, trackUntil: 0, hitstop: 4, area: { radius: 3 }, decal: 'circle', token: { pool: 'ranged', cost: 1 } },
  ],
};

const FREEZE = { id: 'chill', stacks: 1 } as const;
const voice = (id: string, extra: Partial<EnemyMoveDef>): EnemyMoveDef => ({
  id, windup: 46, active: 30, recovery: 50, damage: 26, kind: 'arcane', poise: 18, hitbox: { forward: 0.6, up: 2, radius: 0.3 }, range: 26, weight: 3, cooldown: 120, hyperArmor: true, trackUntil: 1, hitstop: 4, ...extra,
});

/** The Choir Wraith: three voices, one a phase. Silence each in turn. Authored at 1.5 m and grown ×1.65. */
const CHOIR_WRAITH: EnemyDef = {
  id: 'choir_wraith',
  name: 'The Choir Wraith',
  model: 'placeholder',
  placeholder: { shape: 'floater', color: 0xc8d8f0, glow: 0x8fb0ff, dream: true, boss: true },
  xp: 1800,
  hp: 4200,
  poise: 300,
  elite: true,
  body: { radius: 1.1, height: 2.8 },
  defense: { physical: 6, arcane: 0 },
  profile: { damage: { physical: 'normal', arcane: 'weak' }, status: { burn: 'normal', chill: 'resist', shock: 'normal' } },
  level: 14,
  moveSpeed: 3,
  turnRate: Math.PI * 0.8,
  staggerTicks: 120,
  brokenDamage: 1.3,
  aggroRange: 30,
  leashRange: 55,
  respawnTicks: 600,
  hover: 1.5,
  lockPoint: { up: 1.8 },
  cameraScale: 1.3,
  moves: [
    // First voice, from the front: three shots in a fan.
    voice('voice_fan', { phases: [1, 2, 3], projectile: { speed: 11, radius: 0.5, range: 30, count: 3, interval: 10, spread: 0.14, status: FREEZE, reflectBonus: { hpFrac: 0.03, stagger: 60 } } }),
    // Second voice, from all round: a ring you step out of.
    voice('voice_ring', { phases: [2, 3], windup: 56, active: 6, recovery: 46, damage: 40, hitbox: { forward: 0, up: 0.5, radius: 0 }, range: 14, minRange: 0, area: { radius: 6 }, decal: 'circle', unblockable: true, trackUntil: 0, weight: 2.5, cooldown: 200 }),
    // Third voice, from behind and above: slow shots that turn toward you.
    voice('voice_chase', { phases: [3], damage: 22, weight: 3, cooldown: 160, projectile: { speed: 9, radius: 0.5, range: 32, count: 4, interval: 14, spread: 0.2, homing: 2.2, status: FREEZE, reflectBonus: { hpFrac: 0.03, stagger: 60 } } }),
    { id: 'roar', chainOnly: true, kind: 'arcane', windup: 30, active: 40, recovery: 30, damage: 0, poise: 0, hitbox: { forward: 0, up: 3, radius: 0.1 }, range: 0, weight: 0, cooldown: 0, hyperArmor: true, trackUntil: 1, hitstop: 0, noHit: true },
  ],
  boss: {
    title: 'Three Voices on the Ridge',
    arenaRadius: 24,
    introTicks: 120,
    phase2: 0.66,
    phase3: 0.33,
    enrage: 1.15,
    summon: { def: 'whisper_wraith', count: 0, below: 0 },
    roar: 'roar',
    stunTicks: 0,
    gapTicks: 40,
    rocks: { ticks: 0, fuse: 1, radius: 1, damage: 0 },
    burnPatch: { radius: 0, ticks: 0 },
    // `spawnUnique: choir_wraith` (the Eyrie step of Voices on the Ridge) wakes it.
    wakeFlag: 'unique:choir_wraith',
  },
};

/** Old Hoarfrost: ice slams that leave patches. Resists chill and physical, weak to burn. Authored at 4.6 m and grown ×1.7. */
const OLD_HOARFROST: EnemyDef = {
  id: 'old_hoarfrost',
  name: 'Old Hoarfrost',
  model: 'placeholder',
  placeholder: { shape: 'crystal', color: 0xb8e4ff, glow: 0x3d9bff, boss: true },
  xp: 2800,
  hp: 6500,
  poise: 420,
  elite: true,
  body: { radius: 1.6, height: 4.6 },
  defense: { physical: 22, arcane: 12 },
  profile: { damage: { physical: 'resist', arcane: 'normal' }, status: { burn: 'weak', chill: 'resist', shock: 'normal' } },
  level: 15,
  moveSpeed: 2.6,
  turnRate: Math.PI * 0.8,
  staggerTicks: 160,
  brokenDamage: 1.3,
  aggroRange: 30,
  leashRange: 50,
  respawnTicks: 600,
  // The glowing blue heart, in its chest.
  weakSpots: [{ forward: 0.8, up: 2.8, radius: 1, mult: 1.6 }],
  lockPoint: { up: 3 },
  cameraScale: 1.7,
  moves: [
    { id: 'smash', phases: [1, 2, 3], windup: 44, active: 8, recovery: 50, damage: 46, kind: 'physical', poise: 40, hitbox: { forward: 3, up: 1.6, radius: 2.2 }, range: 5, weight: 3, cooldown: 90, knockback: 2, trackUntil: 0.55, hitstop: 8 },
    // The ice slam: a ring round its feet, and from phase 3 it leaves a patch behind.
    {
      id: 'slam', windup: 54, active: 8, recovery: 56, damage: 52, kind: 'physical', poise: 50, hitbox: { forward: 0, up: 0.6, radius: 5.6 }, range: 7, weight: 2.5, cooldown: 260, unblockable: true, hyperArmor: true,
      trackUntil: 0, decal: 'jagged', hitstop: 10, burnPatch: true,
    },
    { id: 'shards', phases: [2, 3], kind: 'arcane', windup: 46, active: 50, recovery: 56, damage: 24, poise: 18, hitbox: { forward: 2, up: 4, radius: 0.3 }, range: 26, minRange: 8, weight: 2, cooldown: 300, hyperArmor: true, trackUntil: 1, hitstop: 4, projectile: { speed: 15, radius: 0.5, range: 30, count: 5, interval: 10, spread: 0.18, status: FREEZE, reflectBonus: { hpFrac: 0.03, stagger: 70 } } },
    { id: 'roar', chainOnly: true, kind: 'physical', windup: 30, active: 36, recovery: 30, damage: 0, poise: 0, hitbox: { forward: 0, up: 3, radius: 0.1 }, range: 0, weight: 0, cooldown: 0, hyperArmor: true, trackUntil: 1, hitstop: 0, noHit: true, shove: { radius: 12, distance: 3 } },
  ],
  boss: {
    title: 'The Ice Giant of the Gorge',
    arenaRadius: 22,
    introTicks: 150,
    phase2: 0.65,
    phase3: 0.3,
    enrage: 1.2,
    summon: { def: 'snowburrow', count: 0, below: 0 },
    roar: 'roar',
    stunTicks: 0,
    gapTicks: 30,
    rocks: { ticks: 0, fuse: 1, radius: 1, damage: 0 },
    burnPatch: { radius: 4.5, ticks: 420 },
    wakeFlag: 'unique:old_hoarfrost',
  },
};

export const FROST_ENEMIES: Record<string, EnemyDef> = {
  snowburrow: SNOWBURROW,
  rime_hawk: RIME_HAWK,
  whisper_wraith: WHISPER_WRAITH,
  choir_wraith: CHOIR_WRAITH,
  old_hoarfrost: OLD_HOARFROST,
};

/** Each enemy's element (null is neutral); every id in FROST_ENEMIES needs one. */
export const FROST_ELEMENTS: Record<string, SpellElement | null> = {
  snowburrow: 'ice',
  rime_hawk: 'air',
  whisper_wraith: 'spirit',
  choir_wraith: 'spirit',
  old_hoarfrost: 'ice',
};

/** Bosses stand 1.6 to 2 times their authored size (enemyScale.ts). */
export const FROST_SIZES: Record<string, number> = { choir_wraith: 1.65, old_hoarfrost: 1.7 };

/** Each fighter's AI style, named by an existing AI_STYLES key. */
export const FROST_AI_STYLES: Record<string, string> = {
  snowburrow: 'grunt_vet',
  rime_hawk: 'grunt_vet',
  whisper_wraith: 'wisp',
  // Bosses are driven by the boss brain; the style only covers footwork between moves.
};

export const FROST_DROPS: Record<string, DropTable> = {
  snowburrow: { sprouts: [10, 16], heartChance: 0.2 },
  rime_hawk: { sprouts: [10, 16], heartChance: 0.2 },
  whisper_wraith: { sprouts: [14, 22], heartChance: 0.25 },
  // A boss's drop is the quest item: the fight is for it.
  choir_wraith: { sprouts: [150, 220], heartChance: 1, items: [{ item: 'itm_frozen_locket', chance: 1 }] },
  old_hoarfrost: { sprouts: [260, 360], heartChance: 1, items: [{ item: 'itm_heart_of_hoarfrost', chance: 1 }] },
};

// ---------------------------------------------------------------- characters

const BODY = { radius: 0.4, height: 1.8 };

export const FROST_NPCS: Record<string, NpcDef> = {
  guide_hollis: { id: 'guide_hollis', name: 'Guide Hollis', model: 'npc_guide_hollis', dialogue: 'guide_hollis', body: BODY },
  innkeeper_marrow: { id: 'innkeeper_marrow', name: 'Innkeeper Marrow', model: 'npc_innkeeper_marrow', dialogue: 'innkeeper_marrow', body: { radius: 0.5, height: 1.9 } },
  climber_juno: { id: 'climber_juno', name: 'Climber Juno', model: 'npc_climber_juno', dialogue: 'climber_juno', body: { radius: 0.38, height: 1.7 } },
  old_flint: { id: 'old_flint', name: 'Old Watcher Flint', model: 'npc_old_flint', dialogue: 'old_flint', body: { radius: 0.4, height: 1.7 } },
  cook_pottage: { id: 'cook_pottage', name: 'Cook Pottage', model: 'npc_cook_pottage', dialogue: 'cook_pottage', body: { radius: 0.5, height: 1.5 } },
};

// ---------------------------------------------------------------- items

export const FROST_ITEMS: Record<string, ItemDef> = {
  itm_junos_journal: { id: 'itm_junos_journal', name: "Juno's Journal", kind: 'quest', rarity: 'common', blurb: 'Frost-stiff. The last page says the ice sings near the Eyrie at dusk.' },
  itm_frozen_locket: { id: 'itm_frozen_locket', name: "Juno's Frozen Locket", kind: 'quest', rarity: 'rare', blurb: "A locket in ice. Juno's grandmother is inside." },
  itm_heart_of_hoarfrost: { id: 'itm_heart_of_hoarfrost', name: 'Heart of Hoarfrost', kind: 'quest', rarity: 'epic', blurb: 'A glowing blue heart. It hums along with the ice.' },
  itm_verse_of_frost: { id: 'itm_verse_of_frost', name: 'Verse of Frost', kind: 'quest', rarity: 'epic', blurb: 'A shard of the singing ice. It remembers a song.' },
  itm_junos_crampons: { id: 'itm_junos_crampons', name: "Juno's Crampons", kind: 'charm', rarity: 'epic', blurb: 'They never slipped on her. Rolls cost 10% less stamina.', charm: { dodgeStamina: 0.9 } },
  itm_tarnhollow_stew: { id: 'itm_tarnhollow_stew', name: 'Tarnhollow Stew', kind: 'consumable', rarity: 'rare', blurb: 'Sticks to the ribs and a little to the elbows. A bigger tonic, for good.' },
};

// ---------------------------------------------------------------- places

const Y = 60;

/** Where each thing stands (x, z). */
const AT = {
  hollis: [306, 1650], marrow: [432, 1895], pottage: [446, 1896], flint: [486, 2250], juno: [334, 2236],
  packs: [[200, 1790], [236, 1850], [176, 1905]],
  woodpiles: [[240, 2030], [262, 2085], [226, 2125], [272, 2155], [240, 2185]],
  cache: [478, 2278], fire: [464, 2272], ice: [446, 2432],
  cairns: [[236, 2300], [150, 2380], [300, 2470], [560, 2450]],
} as const;
export const FROST_CAIRN_CACHE_AT = AT.cairns[3];

const PACKS = AT.packs.map((_, i) => `prop_abandoned_pack_${i + 1}`);
const WOODPILES = AT.woodpiles.map((_, i) => `prop_woodpile_${i + 1}`);
const CAIRNS = AT.cairns.map((_, i) => `frost_cairn_${i + 1}`);

export const FROST_OBJECTS: Record<string, ObjectDef> = {
  ...Object.fromEntries(PACKS.map((id, i): [string, ObjectDef] => [id, {
    id, name: 'Abandoned Pack', verb: 'Search', model: 'prop_abandoned_pack',
    requires: [{ quest: 'q_frost_tracks_in_snow', status: 'active', step: 0 }],
    refusal: 'Somebody left it in a hurry. Marrow would want to hear about it first.',
    // The journal is in the last pack.
    ...(i === PACKS.length - 1 ? { effects: [{ give: 'itm_junos_journal' }] } : {}),
  }])),
  prop_firewood_cache: {
    id: 'prop_firewood_cache', name: 'Firewood Cache', verb: 'Open', model: 'prop_firewood_cache',
    requires: [{ quest: 'q_frost_watch_fire', status: 'active', step: 0 }],
    refusal: "Dry wood, under a tarp. It isn't yours to burn yet.",
  },
  bld_signal_fire: {
    id: 'bld_signal_fire', name: 'Signal Fire', verb: 'Light', model: 'beacon',
    requires: [{ quest: 'q_frost_watch_fire', status: 'active', step: 1 }],
    refusal: 'The brazier is cold, and there is no wood in it.',
    effects: [{ setFlag: 'frost.watch.lit' }],
  },
  ...Object.fromEntries(WOODPILES.map((id): [string, ObjectDef] => [id, {
    id, name: 'Woodpile', verb: 'Gather', model: 'prop_woodpile',
    requires: [{ quest: 'q_frost_firewood', status: 'active', step: 0 }],
    refusal: "Somebody's firewood. Cook Pottage would know whose.",
  }])),
  bld_singing_ice: {
    id: 'bld_singing_ice', name: 'Singing Ice', verb: 'Quiet', model: 'bld_singing_ice',
    requires: [{ quest: 'q_frost_the_frozen_song', status: 'active', step: 2 }, { hasItem: 'itm_heart_of_hoarfrost' }],
    refusal: 'The ice hums on. It wants the heart of the giant that sleeps beside it.',
    effects: [{ give: 'itm_verse_of_frost' }],
  },
  prop_cairn_cache: {
    id: 'prop_cairn_cache', name: 'Cairn Cache', verb: 'Open', model: 'prop_cairn_cache',
    requires: [{ quest: 'q_frost_hollis_route', status: 'active', step: 1 }],
    refusal: 'A cache under the last cairn. Walk the whole route first.',
    effects: [{ currency: 60 }],
  },
};

const ring = (def: string, n: number, r: number, from = 0): CampDef['members'] =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    return { def, at: [Math.round(Math.sin(a) * r * 10) / 10, Math.round(Math.cos(a) * r * 10) / 10] as [number, number], yaw: a };
  });

const npcAt = (id: string, [x, z]: readonly [number, number], yaw: number) => ({ id, npc: id, pos: [x, Y, z] as [number, number, number], yaw });
const objectAt = (id: string, [x, z]: readonly [number, number], yaw = 0) => ({ id, pos: [x, Y, z] as [number, number, number], yaw });

export const FROST_REGION: Partial<RegionContent> = {
  npcs: [
    npcAt('guide_hollis', AT.hollis, Math.PI),
    npcAt('innkeeper_marrow', AT.marrow, Math.PI),
    npcAt('cook_pottage', AT.pottage, Math.PI),
    npcAt('old_flint', AT.flint, Math.PI / 2),
    npcAt('climber_juno', AT.juno, -Math.PI / 2),
  ],
  objects: [
    ...PACKS.map((id, i) => objectAt(id, AT.packs[i], i * 1.7)),
    objectAt('prop_firewood_cache', AT.cache, 0),
    objectAt('bld_signal_fire', AT.fire, 0),
    ...WOODPILES.map((id, i) => objectAt(id, AT.woodpiles[i], i * 1.1)),
    objectAt('bld_singing_ice', AT.ice, 0),
    objectAt('prop_cairn_cache', AT.cairns[3], 0),
  ],
  camps: [
    // Snowburrow ground: the abandoned packs lie beside the burrows.
    { id: 'frost_burrows_a', pos: [212, Y, 1800], members: ring('snowburrow', 2, 4) },
    { id: 'frost_burrows_b', pos: [244, Y, 1862], members: ring('snowburrow', 2, 4, 1) },
    { id: 'frost_burrows_c', pos: [168, Y, 1915], members: ring('snowburrow', 2, 4, 2) },
    // The forest climb, under the hawks.
    { id: 'frost_hawks_climb_a', pos: [252, Y, 2065], members: ring('rime_hawk', 2, 5) },
    { id: 'frost_hawks_climb_b', pos: [236, Y, 2150], members: ring('rime_hawk', 2, 5, 1) },
    // The Ruined Watch is their nest.
    { id: 'frost_hawks_watch', pos: [490, Y, 2285], members: ring('rime_hawk', 3, 5) },
    // Dream-touched wraiths, on the way up to the Eyrie and toward the saddle.
    { id: 'frost_wraiths_stair', pos: [270, Y, 2350], members: ring('whisper_wraith', 2, 5) },
    { id: 'frost_wraiths_rim', pos: [392, Y, 2380], members: ring('whisper_wraith', 2, 5, 1) },
    // The bosses.
    { id: 'frost_choir', pos: [305, Y, 2282], members: [{ def: 'choir_wraith', at: [0, 0], yaw: Math.PI / 2, unique: 'choir_wraith' }] },
    { id: 'frost_hoarfrost', pos: [426, Y, 2455], members: [{ def: 'old_hoarfrost', at: [0, 0], yaw: Math.PI, unique: 'old_hoarfrost' }] },
  ],
  triggers: [
    { id: 'frost_lowpine_meadow', pos: [330, Y, 1735], radius: 14 },
    { id: 'frost_tarnhollow', pos: [392, Y, 1932], radius: 20 },
    { id: 'frost_eyrie', pos: [326, Y, 2246], radius: 20 },
    { id: 'frost_gorge_saddle', pos: [426, Y, 2408], radius: 14 },
    ...CAIRNS.map((id, i) => ({ id, pos: [AT.cairns[i][0], Y, AT.cairns[i][1]] as [number, number, number], radius: 6 })),
  ],
};

// ---------------------------------------------------------------- quests (expansion plan §5.4)

const reachLabel = (trigger: string, label: string) => ({ kind: 'reach' as const, trigger, label });

export const FROST_QUESTS: Record<string, QuestDef> = {
  q_frost_up_the_trail: {
    id: 'q_frost_up_the_trail', title: 'Up the Frost Trail', giver: 'guide_hollis', kind: 'main',
    steps: [
      { id: 'meadow', text: 'Climb to the Lowpine Meadow.', objectives: [reachLabel('frost_lowpine_meadow', 'Lowpine Meadow')], marker: 'frost_lowpine_meadow' },
      { id: 'tarnhollow', text: 'Follow the trail to Tarnhollow.', objectives: [reachLabel('frost_tarnhollow', 'Tarnhollow')], marker: 'frost_tarnhollow' },
      { id: 'marrow', text: 'Talk to Innkeeper Marrow about the lost climbers.', objectives: [{ kind: 'talk', npc: 'innkeeper_marrow', node: 'q1_done' }], marker: 'innkeeper_marrow' },
    ],
    rewards: [{ xp: 700 }, { currency: 40 }],
  },
  q_frost_tracks_in_snow: {
    id: 'q_frost_tracks_in_snow', title: 'Tracks in the Snow', giver: 'innkeeper_marrow', kind: 'main',
    prereq: [{ questDone: 'q_frost_up_the_trail' }],
    steps: [
      {
        id: 'packs', text: "Search the 3 abandoned packs on the snowburrow slope for Juno's Journal.", clue: 'footprints',
        objectives: [...PACKS.map((object) => ({ kind: 'interact' as const, object })), { kind: 'collect', item: 'itm_junos_journal', count: 1 }],
      },
      { id: 'marrow', text: "Show Juno's Journal to Innkeeper Marrow.", objectives: [{ kind: 'talk', npc: 'innkeeper_marrow', node: 'q2_done' }], marker: 'innkeeper_marrow' },
    ],
    rewards: [{ xp: 900 }, { currency: 60 }],
  },
  q_frost_watch_fire: {
    id: 'q_frost_watch_fire', title: 'The Watch Fire', giver: 'old_flint', kind: 'main',
    prereq: [{ questDone: 'q_frost_tracks_in_snow' }],
    steps: [
      { id: 'cache', text: 'Find the firewood cache in the Ruined Watch. The Rime Hawks nest there.', objectives: [{ kind: 'interact', object: 'prop_firewood_cache' }], marker: 'prop_firewood_cache' },
      { id: 'fire', text: 'Light the signal fire at the top of the Watch.', objectives: [{ kind: 'interact', object: 'bld_signal_fire' }], marker: 'bld_signal_fire' },
    ],
    rewards: [{ xp: 1000 }, { currency: 70 }],
  },
  q_frost_voices_on_ridge: {
    id: 'q_frost_voices_on_ridge', title: 'Voices on the Ridge', giver: 'old_flint', kind: 'main',
    prereq: [{ questDone: 'q_frost_watch_fire' }],
    steps: [
      { id: 'eyrie', text: 'Climb to the Eyrie shelf.', objectives: [reachLabel('frost_eyrie', 'The Eyrie')], marker: 'frost_eyrie', onComplete: [{ spawnUnique: 'choir_wraith' }] },
      { id: 'locket', text: "Take Juno's Frozen Locket back from the Choir Wraith.", objectives: [{ kind: 'collect', item: 'itm_frozen_locket', count: 1 }], marker: 'frost_eyrie' },
      { id: 'juno', text: 'Return the locket to Climber Juno.', objectives: [{ kind: 'talk', npc: 'climber_juno', node: 'q4_done' }], marker: 'climber_juno' },
    ],
    rewards: [{ xp: 1600 }, { currency: 120 }, { skillPoints: 1 }],
  },
  q_frost_the_frozen_song: {
    id: 'q_frost_the_frozen_song', title: 'The Frozen Song', giver: 'climber_juno', kind: 'main',
    prereq: [{ questDone: 'q_frost_voices_on_ridge' }],
    steps: [
      { id: 'saddle', text: 'Go down to the gorge saddle.', objectives: [reachLabel('frost_gorge_saddle', 'Gorge Saddle')], marker: 'frost_gorge_saddle', onComplete: [{ spawnUnique: 'old_hoarfrost' }] },
      { id: 'heart', text: 'Take the Heart of Hoarfrost from Old Hoarfrost.', objectives: [{ kind: 'collect', item: 'itm_heart_of_hoarfrost', count: 1 }], marker: 'frost_gorge_saddle' },
      { id: 'ice', text: 'Bring the Heart of Hoarfrost to the singing ice.', objectives: [{ kind: 'interact', object: 'bld_singing_ice' }], marker: 'bld_singing_ice' },
      { id: 'juno', text: 'Tell Climber Juno the song has stopped.', objectives: [{ kind: 'talk', npc: 'climber_juno', node: 'q5_done' }], marker: 'climber_juno' },
    ],
    // The Verse of Frost is delivered by this quest's own completion.
    rewards: [{ xp: 2600 }, { currency: 250 }, { give: 'itm_junos_crampons' }, { setFlag: VERSE_FROST_FLAG }, { skillPoints: 1 }],
  },
  q_frost_firewood: {
    id: 'q_frost_firewood', title: 'Firewood for Tarnhollow', giver: 'cook_pottage', kind: 'side',
    steps: [
      { id: 'wood', text: 'Gather 5 woodpiles on the forest climb, under the Rime Hawks.', clue: 'footprints', objectives: WOODPILES.map((object) => ({ kind: 'interact' as const, object })) },
      { id: 'pottage', text: 'Bring the firewood to Cook Pottage.', objectives: [{ kind: 'talk', npc: 'cook_pottage', node: 'done' }], marker: 'cook_pottage' },
    ],
    // The stew is the tonic upgrade: the flask is what the sim counts.
    rewards: [{ xp: 700 }, { give: 'itm_tarnhollow_stew' }, { give: 'tonic_upgrade' }],
  },
  q_frost_hollis_route: {
    id: 'q_frost_hollis_route', title: "Hollis's Old Route", giver: 'guide_hollis', kind: 'side',
    prereq: [{ questDone: 'q_frost_up_the_trail' }],
    steps: [
      {
        id: 'cairns', text: "Check the 4 cairns on Hollis's old route along the high ridges.",
        objectives: CAIRNS.map((trigger, i) => reachLabel(trigger, `Cairn ${i + 1}`)),
      },
      { id: 'cache', text: 'Open the cairn cache under the last cairn.', objectives: [{ kind: 'interact', object: 'prop_cairn_cache' }], marker: 'prop_cairn_cache' },
    ],
    // The cairns stay marked: `frost.cairns.pinned` is the map-pin flag.
    rewards: [{ xp: 900 }, { setFlag: 'frost.cairns.pinned' }],
  },
};

// ---------------------------------------------------------------- dialogue (docs/dialogue-drafts/frostspine.md)

const guide_hollis: DialogueGraph = {
  id: 'guide_hollis',
  entry: [
    { if: [{ quest: 'q_frost_up_the_trail', status: 'active', step: 0 }], node: 'q1_busy_meadow' },
    { if: [{ quest: 'q_frost_up_the_trail', status: 'active' }], node: 'q1_busy' },
    { if: [{ quest: 'q_frost_hollis_route', status: 'active' }], node: 'route_busy' },
    { if: [{ quest: 'q_frost_hollis_route', status: 'complete' }], node: 'after_route' },
    { if: [{ quest: 'q_frost_up_the_trail', status: 'complete' }, { quest: 'q_frost_hollis_route', status: 'available' }], node: 'route_offer' },
    { node: 'q1_offer' },
  ],
  nodes: {
    q1_offer: {
      speaker: 'Guide Hollis',
      text: 'Three climbers went up a week ago. None came down. I know every rope on this mountain, and I do not like what it is not telling me.',
      next: 'q1_offer2',
    },
    q1_offer2: {
      speaker: 'Guide Hollis',
      text: 'Go up the trail to Tarnhollow. Marrow keeps the inn, and she hears everything. Tell her I sent you.',
      choices: [
        { text: 'I will find them.', do: [{ startQuest: 'q_frost_up_the_trail' }] },
        { text: 'Tell me more first.', next: 'q1_more' },
        { text: 'Not just yet.' },
      ],
    },
    q1_more: {
      speaker: 'Guide Hollis',
      text: 'Quiet, since the Drake fell. Quiet enough that climbers started to hear the ice sing. That is when it got worse.',
      next: 'q1_offer2',
    },
    q1_busy_meadow: {
      speaker: 'Guide Hollis',
      text: 'Keep to the trail. The meadow is the easy part. Past it, the snow starts to have opinions.',
    },
    q1_busy: {
      speaker: 'Guide Hollis',
      text: 'Tarnhollow is up the trail, a long walk. Look for the smoke. Marrow always has the chimney going.',
    },
    route_offer: {
      speaker: 'Guide Hollis',
      text: 'You walk like someone who listens to the ground. Good. Four cairns on the high ridges mark my old route. I have not walked it in years.',
      next: 'route_offer2',
    },
    route_offer2: {
      speaker: 'Guide Hollis',
      text: 'Check each one. I left a cache under the last. If the cairns are still standing, the route is still good.',
      choices: [
        { text: 'I will walk it for you.', do: [{ startQuest: 'q_frost_hollis_route' }] },
        { text: 'Maybe later.' },
      ],
    },
    route_busy: {
      speaker: 'Guide Hollis',
      text: 'Four cairns, high up. Stay on the ridge and keep the wind on your left. The cache is under the last one.',
    },
    after_route: {
      speaker: 'Guide Hollis',
      text: 'You walked my old route and came back with your fingers. That puts you ahead of most.',
    },
  },
};

const innkeeper_marrow: DialogueGraph = {
  id: 'innkeeper_marrow',
  entry: [
    { if: [{ quest: 'q_frost_the_frozen_song', status: 'complete' }], node: 'after_song' },
    { if: [{ quest: 'q_frost_tracks_in_snow', status: 'complete' }], node: 'after' },
    { if: [{ quest: 'q_frost_tracks_in_snow', status: 'active', step: 1 }], node: 'q2_done' },
    { if: [{ quest: 'q_frost_tracks_in_snow', status: 'active' }], node: 'q2_busy' },
    { if: [{ quest: 'q_frost_up_the_trail', status: 'active', step: 2 }], node: 'q1_done' },
    { if: [{ questDone: 'q_frost_up_the_trail' }, { quest: 'q_frost_tracks_in_snow', status: 'available' }], node: 'q2_offer' },
    { node: 'early' },
  ],
  nodes: {
    early: {
      speaker: 'Innkeeper Marrow',
      text: 'Sit, sit. Soup is on, and so is the kettle. Guide Hollis sends me all her strays. You look like one of her good ones.',
    },
    q1_done: {
      speaker: 'Innkeeper Marrow',
      text: 'Hollis sent you? Then you are here about the climbers. Bless her. She would climb it herself, and her knees say no.',
      next: 'q1_done2',
    },
    q1_done2: {
      speaker: 'Innkeeper Marrow',
      text: 'Three of them signed my book and went up. One was a girl called Juno. Orange coat. She ate three bowls and laughed at all my jokes.',
      next: 'q2_offer',
    },
    q2_offer: {
      speaker: 'Innkeeper Marrow',
      text: 'The snowburrows have been digging up the lower slope. Climbers drop their packs when something bursts out from under them. Find them.',
      next: 'q2_offer2',
    },
    q2_offer2: {
      speaker: 'Innkeeper Marrow',
      text: 'Three packs, if I count right. One should have Juno\'s journal. She writes everything down. Will you look?',
      choices: [
        { text: 'I will search the slope.', do: [{ startQuest: 'q_frost_tracks_in_snow' }] },
        { text: 'After some soup.' },
      ],
    },
    q2_busy: {
      speaker: 'Innkeeper Marrow',
      text: 'Three packs, in the snowburrow ground. Watch the snow for little cracks. That is the moment before the digging.',
    },
    q2_done: {
      speaker: 'Innkeeper Marrow',
      text: 'Her journal! Let me see. Stiff as a board. "The ice sings near the Eyrie at dusk. I will go and listen."',
      next: 'q2_done2',
    },
    q2_done2: {
      speaker: 'Innkeeper Marrow',
      text: 'Of course she did. Old Flint watches the high ridge from the Ruined Watch. He will want to see this. And eat something first.',
      do: [{ setFlag: 'dialogue.q_frost_tracks_in_snow.done' }],
    },
    after: {
      speaker: 'Innkeeper Marrow',
      text: 'Flint is at the Ruined Watch, up the ridge. Take a roll for the road. Do not argue, it is already in your pack.',
    },
    after_song: {
      speaker: 'Innkeeper Marrow',
      text: 'Juno and her friends are back, all three, and ate me out of stew. Best week the inn has had. Sit. You are family now.',
    },
  },
};

const climber_juno: DialogueGraph = {
  id: 'climber_juno',
  entry: [
    { if: [{ quest: 'q_frost_the_frozen_song', status: 'active', step: 3 }], node: 'q5_done' },
    { if: [{ quest: 'q_frost_the_frozen_song', status: 'active', step: 2 }], node: 'q5_busy_ice' },
    { if: [{ quest: 'q_frost_the_frozen_song', status: 'active' }], node: 'q5_busy' },
    { if: [{ quest: 'q_frost_the_frozen_song', status: 'complete' }], node: 'after' },
    { if: [{ questDone: 'q_frost_voices_on_ridge' }, { quest: 'q_frost_the_frozen_song', status: 'available' }], node: 'q5_offer' },
    { if: [{ quest: 'q_frost_voices_on_ridge', status: 'active', step: 2 }], node: 'q4_done' },
    { if: [{ quest: 'q_frost_voices_on_ridge', status: 'active' }], node: 'q4_busy' },
    { node: 'meet' },
  ],
  nodes: {
    meet: {
      speaker: 'Climber Juno',
      text: 'Hm hm hm... oh! Sorry. Please stay back from the ledge. It sings louder near the edge. Louder, and nearer.',
    },
    q4_busy: {
      speaker: 'Climber Juno',
      text: 'It took my locket. Three faces, three voices, all at once. Silence one voice at a time. They cannot sing the same note twice.',
    },
    q4_done: {
      speaker: 'Climber Juno',
      text: 'My locket! My grandmother is in that. I thought I had lost her, and the song ate everything else.',
      next: 'q4_done2',
    },
    q4_done2: {
      speaker: 'Climber Juno',
      text: 'Hm hm hm... Sorry. I keep humming it. I never learned this tune. It just lives in my head, like a splinter.',
      next: 'q4_done3',
    },
    q4_done3: {
      speaker: 'Climber Juno',
      text: 'My friends are asleep in the tent. They heard it first, and it slowed them. They will not wake while the song goes on.',
      do: [{ setFlag: 'dialogue.q_frost_voices_on_ridge.done' }],
      next: 'q5_offer',
    },
    q5_offer: {
      speaker: 'Climber Juno',
      text: 'The singing ice is down past the gorge saddle. Something huge sleeps beside it. It keeps a blue heart that hums along.',
      next: 'q5_offer2',
    },
    q5_offer2: {
      speaker: 'Climber Juno',
      text: 'Take its heart, and the ice will quiet. Then maybe the tune will leave my head. Will you go? I would come, but my legs are still ice.',
      choices: [
        { text: 'I will end the song.', do: [{ startQuest: 'q_frost_the_frozen_song' }] },
        { text: 'Let me rest first.' },
      ],
    },
    q5_busy: {
      speaker: 'Climber Juno',
      text: 'Down to the gorge saddle. Hug the wall, and stay off the frost patches. The giant\'s slams leave them behind.',
    },
    q5_busy_ice: {
      speaker: 'Climber Juno',
      text: 'The heart is yours? I can hear it from here. Go to the singing ice. Let it hear the heart. Then let it be quiet.',
    },
    q5_done: {
      speaker: 'Climber Juno',
      text: 'It stopped. The tune stopped. It is so quiet in my head, I miss it a little. Is that strange?',
      next: 'q5_done2',
    },
    q5_done2: {
      speaker: 'Climber Juno',
      text: 'Now I know where I learned it. It is a verse, the Verse of Frost. Where the ice sings, hum it low. Frost keeps what the fire lets go.',
      next: 'q5_done3',
    },
    q5_done3: {
      speaker: 'Climber Juno',
      text: 'Sleep the song beneath the snow, and wake it when the warm winds blow. Keep it for me. Take these, too. They never slipped on me.',
      do: [{ setFlag: 'dialogue.q_frost_the_frozen_song.done' }],
    },
    after: {
      speaker: 'Climber Juno',
      text: 'My friends woke at dusk, hungry and cross. Marrow is feeding them. I am taking the long way down. With ropes. Many ropes.',
    },
  },
};

const old_flint: DialogueGraph = {
  id: 'old_flint',
  entry: [
    { if: [{ quest: 'q_frost_voices_on_ridge', status: 'complete' }], node: 'after' },
    { if: [{ quest: 'q_frost_voices_on_ridge', status: 'active' }], node: 'q4_busy' },
    { if: [{ questDone: 'q_frost_watch_fire' }, { quest: 'q_frost_voices_on_ridge', status: 'available' }], node: 'q4_offer' },
    { if: [{ quest: 'q_frost_watch_fire', status: 'active' }], node: 'q3_busy' },
    { if: [{ questDone: 'q_frost_tracks_in_snow' }, { quest: 'q_frost_watch_fire', status: 'available' }], node: 'q3_offer' },
    { node: 'early' },
  ],
  nodes: {
    early: {
      speaker: 'Old Watcher Flint',
      text: 'Hm. Another climber. I have watched this ridge fifty years, and it has never once said thank you.',
    },
    q3_offer: {
      speaker: 'Old Watcher Flint',
      text: 'Juno\'s journal, eh? Dusk, near the Eyrie. Aye. I saw a light up there three nights ago, and I could not reach it.',
      next: 'q3_offer2',
    },
    q3_offer2: {
      speaker: 'Old Watcher Flint',
      text: 'The Ruined Watch has a signal fire. Wood is in the cache, but the Rime Hawks have made it their nest. Light the fire. Then you will see.',
      choices: [
        { text: 'I will light it.', do: [{ startQuest: 'q_frost_watch_fire' }] },
        { text: 'Not yet.' },
      ],
    },
    q3_busy: {
      speaker: 'Old Watcher Flint',
      text: 'Hawks dive in a straight line. Always have. Wait for the shriek, step aside, and light your fire.',
    },
    q4_offer: {
      speaker: 'Old Watcher Flint',
      text: 'Fire is lit. Aye, I see it. And I see the Eyrie light, too. Someone is up there, alive.',
      next: 'q4_offer2',
    },
    q4_offer2: {
      speaker: 'Old Watcher Flint',
      text: 'But the ridge is full of voices, three at a time. That is no wind. Go gently, and bring them home. Bring yourself home, too.',
      choices: [
        { text: 'I will climb to the Eyrie.', do: [{ startQuest: 'q_frost_voices_on_ridge' }] },
        { text: 'Give me a moment.' },
      ],
    },
    q4_busy: {
      speaker: 'Old Watcher Flint',
      text: 'The Eyrie shelf. Climb along the ridge. If you hear one voice, there are two more. Keep the wind in your face.',
    },
    after: {
      speaker: 'Old Watcher Flint',
      text: 'The ridge has been quiet since you went up. I do not trust a quiet ridge. But it is a better quiet than the old one.',
    },
  },
};

const cook_pottage: DialogueGraph = {
  id: 'cook_pottage',
  entry: [
    { if: [{ quest: 'q_frost_firewood', status: 'active', step: 1 }], node: 'done' },
    { if: [{ quest: 'q_frost_firewood', status: 'active' }], node: 'busy' },
    { if: [{ quest: 'q_frost_firewood', status: 'complete' }], node: 'after' },
    { node: 'offer' },
  ],
  nodes: {
    offer: {
      speaker: 'Cook Pottage',
      text: 'Oh, thank goodness. A pair of arms! The stew is two logs from burning dry, and Marrow has gone out for turnips.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Cook Pottage',
      text: 'Five woodpiles on the forest climb. The hawks think they are theirs. Bring me the wood, and I will make you something warm.',
      choices: [
        { text: 'Five woodpiles, coming up.', do: [{ startQuest: 'q_frost_firewood' }] },
        { text: 'Later, perhaps.' },
      ],
    },
    busy: {
      speaker: 'Cook Pottage',
      text: 'Five woodpiles on the forest climb. Watch the sky, dear. The hawks do not share.',
    },
    done: {
      speaker: 'Cook Pottage',
      text: 'Five! And all dry! The stew is saved. Marrow will weep with joy, and then ask what took so long.',
      next: 'done2',
    },
    done2: {
      speaker: 'Cook Pottage',
      text: 'Take a bowl, Tarnhollow stew. It sticks to the ribs and a little to the elbows. Mind your sleeves.',
      do: [{ setFlag: 'dialogue.q_frost_firewood.done' }],
    },
    after: {
      speaker: 'Cook Pottage',
      text: 'The kettle sings, the stew sings, and the mountain, thankfully, does not. Not here. Another bowl?',
    },
  },
};

export const FROST_DIALOGUE: Record<string, DialogueGraph> = { guide_hollis, innkeeper_marrow, climber_juno, old_flint, cook_pottage };

/** The quest-log hints for the two quests that award something new. */
export const FROST_QUEST_CLUES: Record<string, string> = {
  q_frost_the_frozen_song: 'Whoever hums it down off the ice never slips again.',
  q_frost_firewood: 'A bowl in Tarnhollow sticks to the ribs, and to the elbows.',
};
