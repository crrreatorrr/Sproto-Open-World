/**
 * The Willowrun, "The Stormless Mill" (expansion plan §5.2, §10.4): Granny Fern, Doctor Sprig,
 * Millwright Hazel, Shepherd Bo and Ferryman Lute, seven creatures (all placeholders), five main
 * quests that end in the Verse of Storms and two side quests. Pure data, and only `import type`
 * from the registries, so it never takes part in an import cycle.
 *
 * Every fight is for an item: the three bosses drop the quest item (chance 1), and the rest is a
 * guarded chest or object. Positions are world metres in the river region (x 512-1536, z 512-1536);
 * the sim settles each placement onto the terrain, so y is a first guess.
 */
import type { DialogueGraph } from '../dialogue';
import type { EnemyDef, EnemyMoveDef, PlaceholderSpec } from '../enemies';
import type { ItemDef } from '../items';
import type { DropTable } from '../loot';
import type { NpcDef } from '../npcs';
import type { ObjectDef } from '../objects';
import type { QuestDef } from '../quests';
import type { SpellElement } from '../spells';
import type { CampDef, RegionContent } from '../world/sproutvaleContent';

// ---------------------------------------------------------------- creatures

const NORMAL = { physical: 'normal', arcane: 'normal' } as const;
const G = 10;

/** The fields every Willowrun creature shares; each overrides what it needs. */
function creature(
  id: string, name: string, level: number, placeholder: PlaceholderSpec,
  o: Pick<EnemyDef, 'hp' | 'poise' | 'xp' | 'body' | 'moveSpeed' | 'moves'> & Partial<EnemyDef>,
): EnemyDef {
  return {
    id, name, model: 'placeholder', placeholder, level,
    elite: false, defense: { physical: 0, arcane: 0 },
    profile: { damage: NORMAL, status: { burn: 'normal', chill: 'normal', shock: 'normal' } },
    turnRate: Math.PI * 1.3, staggerTicks: 50, aggroRange: 18, leashRange: 34, respawnTicks: 300, usesTokens: true,
    ...o,
  };
}

const melee = (id: string, windup: number, damage: number, o: Partial<EnemyMoveDef> = {}): EnemyMoveDef => ({
  id, windup, active: 6, recovery: 24, damage, kind: 'physical', poise: 12, hitbox: { forward: 1.0, up: 0.8, radius: 0.8 },
  range: 2.0, weight: 3, cooldown: 0, trackUntil: 0.6, hitstop: 4, token: { pool: 'melee', cost: 1 }, ...o,
});
/** A circle on the target's feet (the decal shows it). */
const circle = (id: string, windup: number, damage: number, radius: number, o: Partial<EnemyMoveDef> = {}): EnemyMoveDef => ({
  id, windup, active: 6, recovery: 34, damage, kind: 'arcane', poise: 14, hitbox: { forward: 0, up: 0.5, radius: 0 },
  range: 12, minRange: 2.5, weight: 1.5, cooldown: 220, trackUntil: 0, hitstop: 4, area: { radius }, decal: 'circle',
  token: { pool: 'ranged', cost: 1 }, ...o,
});

export const WILLOW_ENEMIES: Record<string, EnemyDef> = {
  // Small and brown, in swarms. Its rot patches hurt to stand in. Weak to burn.
  blight_beetle: creature('blight_beetle', 'Blight Beetle', 8, { shape: 'quadruped', color: 0x6b4a2a, scale: 0.6 }, {
    hp: 90, poise: 15, xp: 40, body: { radius: 0.35, height: 0.6 }, moveSpeed: 4.6,
    profile: { damage: NORMAL, status: { burn: 'weak', chill: 'normal', shock: 'normal' } },
    moves: [
      melee('nip', 16, 14, { range: 1.4, hitbox: { forward: 0.7, up: 0.3, radius: 0.5 } }),
      circle('rot_patch', 36, 16, 2.0),
    ],
  }),
  // Thin and straw-coloured. It stands still among the scarecrows until you come close. Burn weak, chill resisted.
  scarecrow_husk: creature('scarecrow_husk', 'Scarecrow Husk', 9, { shape: 'biped', color: 0xc9b458, scale: 1 }, {
    hp: 130, poise: 25, xp: 55, body: { radius: 0.35, height: 1.9 }, moveSpeed: 3.4, aggroRange: 6, leashRange: 14,
    profile: { damage: NORMAL, status: { burn: 'weak', chill: 'resist', shock: 'normal' } },
    moves: [
      melee('claw', 22, 18, { range: 1.9, hitbox: { forward: 1.0, up: 1.1, radius: 0.7 } }),
      melee('straw_flail', 30, 22, { range: 2.6, weight: 1.5, cooldown: 120, hitbox: { forward: 1.6, up: 1.1, radius: 1.1 } }),
    ],
  }),
  // Huge, with lightning caged in its chest, let out in lines. Weak to burn.
  hollow_scarecrow: creature('hollow_scarecrow', 'The Hollow Scarecrow', 12, { shape: 'biped', color: 0x9a8440, glow: 0xffe060, boss: true }, {
    hp: 1500, poise: 140, xp: 700, elite: true, body: { radius: 0.9, height: 2.6 }, moveSpeed: 3.0, staggerTicks: 80, aggroRange: 22, leashRange: 36, respawnTicks: 900,
    defense: { physical: 3, arcane: 0 },
    profile: { damage: NORMAL, status: { burn: 'weak', chill: 'normal', shock: 'resist' } },
    moves: [
      melee('smash', 36, 32, { range: 3.4, poise: 30, hyperArmor: true, hitbox: { forward: 2.0, up: 1.0, radius: 1.3 }, cooldown: 60, token: { pool: 'melee', cost: 2 } }),
      melee('sweep', 30, 24, { range: 3.6, weight: 2, cooldown: 120, hitbox: { forward: 1.8, up: 1.2, radius: 1.5 }, token: { pool: 'melee', cost: 2 } }),
      {
        id: 'lightning_line', windup: 44, active: 28, recovery: 40, damage: 10, kind: 'arcane', poise: 8, hitbox: { forward: 0.7, up: 1.8, radius: 0.2 },
        range: 18, minRange: 4, weight: 2, cooldown: 200, trackUntil: 0.5, hitstop: 2,
        projectile: { speed: 28, radius: 0.3, range: 22, count: 8, interval: 3, spread: 0.02 }, token: { pool: 'ranged', cost: 1 },
      },
      circle('bolt_fall', 52, 28, 3.0, { cooldown: 280, range: 14 }),
    ],
  }),
  // A lumpy blob with reeds. Spits mud that slows (Chill). Resists physical; weak to chill.
  mudback: creature('mudback', 'Mudback', 10, { shape: 'blob', color: 0x7a5a38, scale: 1 }, {
    hp: 200, poise: 30, xp: 60, body: { radius: 0.6, height: 0.9 }, moveSpeed: 2.6,
    profile: { damage: { physical: 'resist', arcane: 'normal' }, status: { burn: 'normal', chill: 'weak', shock: 'normal' } },
    moves: [
      melee('slam', 26, 20, { range: 1.8, hitbox: { forward: 0.9, up: 0.4, radius: 0.9 } }),
      {
        id: 'mud_spit', windup: 28, active: 1, recovery: 36, damage: 8, kind: 'physical', poise: 6, hitbox: { forward: 0.6, up: 0.7, radius: 0.25 },
        range: 14, minRange: 3, weight: 2.5, cooldown: 80, trackUntil: 1, hitstop: 3,
        projectile: { speed: 13, radius: 0.35, range: 18, status: { id: 'chill', stacks: 1 } }, token: { pool: 'ranged', cost: 1 },
      },
    ],
  }),
  // A Mudback the size of a cart, with a key in its belly. Sits in the weir; rolls to crush. Weak to chill.
  old_mudgut: creature('old_mudgut', 'Old Mudgut', 10, { shape: 'blob', color: 0x6a4c30, boss: true }, {
    hp: 1400, poise: 150, xp: 600, elite: true, body: { radius: 1.1, height: 2.0 }, moveSpeed: 2.6, staggerTicks: 90, aggroRange: 20, leashRange: 32, respawnTicks: 900,
    defense: { physical: 4, arcane: 0 },
    profile: { damage: { physical: 'resist', arcane: 'normal' }, status: { burn: 'normal', chill: 'weak', shock: 'normal' } },
    moves: [
      melee('belly_slam', 38, 30, { range: 3.2, poise: 30, hyperArmor: true, hitbox: { forward: 1.8, up: 0.5, radius: 1.5 }, cooldown: 60, token: { pool: 'melee', cost: 2 } }),
      melee('roll', 40, 36, { range: 12, minRange: 4, weight: 2, cooldown: 240, hyperArmor: true, knockback: 3, charge: { speed: 9 }, trackUntil: 0.8, hitbox: { forward: 1.2, up: 0.6, radius: 1.5 }, token: { pool: 'melee', cost: 2 } }),
      circle('crush', 50, 32, 3.5, { kind: 'physical', decal: 'jagged', cooldown: 260, range: 10, token: { pool: 'melee', cost: 2 } }),
    ],
  }),
  // Fast and yellow, with sparks for whiskers; dream-touched. Bursts in a shock ring when cornered. Resists shock; weak to chill.
  spark_hare: creature('spark_hare', 'Spark Hare', 11, { shape: 'quadruped', color: 0xf0d040, glow: 0xffe880, dream: true, scale: 0.8 }, {
    hp: 110, poise: 15, xp: 70, body: { radius: 0.35, height: 0.8 }, moveSpeed: 6.2, turnRate: Math.PI * 1.8,
    profile: { damage: NORMAL, status: { burn: 'normal', chill: 'weak', shock: 'resist' } },
    moves: [
      melee('bite', 14, 16, { range: 1.5, hitbox: { forward: 0.8, up: 0.4, radius: 0.55 } }),
      circle('shock_ring', 26, 20, 3.0, { range: 3.5, minRange: 0, cooldown: 200 }),
    ],
  }),
  // A huge hare with a mane of lightning. Leaps between the knolls and calls lightning down. Weak to chill.
  hare_king: creature('hare_king', 'The Hare King', 11, { shape: 'quadruped', color: 0xe8c030, glow: 0xfff0a0, boss: true, dream: true }, {
    hp: 1300, poise: 120, xp: 650, elite: true, body: { radius: 0.8, height: 2.0 }, moveSpeed: 5.0, staggerTicks: 80, aggroRange: 24, leashRange: 40, respawnTicks: 900,
    defense: { physical: 2, arcane: 2 },
    profile: { damage: NORMAL, status: { burn: 'normal', chill: 'weak', shock: 'resist' } },
    moves: [
      melee('kick', 24, 28, { range: 2.8, hitbox: { forward: 1.6, up: 0.8, radius: 1.1 }, cooldown: 50, token: { pool: 'melee', cost: 2 } }),
      {
        id: 'leap', windup: 34, active: 16, recovery: 30, damage: 32, kind: 'physical', poise: 24, hitbox: { forward: 0.8, up: 0.6, radius: 1.2 },
        range: 12, minRange: 4, weight: 2, cooldown: 160, trackUntil: 0.8, hitstop: 5, decal: 'circle', leap: { distance: 8 }, token: { pool: 'melee', cost: 2 },
      },
      circle('call_lightning', 48, 30, 3.0, { cooldown: 240, range: 16 }),
    ],
  }),
};

/** Each enemy's element (null is neutral); every id in WILLOW_ENEMIES needs one. */
export const WILLOW_ELEMENTS: Record<string, SpellElement | null> = {
  blight_beetle: 'nature', scarecrow_husk: null, hollow_scarecrow: 'nature', mudback: 'earth', old_mudgut: 'earth', spark_hare: 'lightning', hare_king: 'lightning',
};
/** Each elite and boss's size multiple (merged into enemyScale.ts's ENEMY_SIZES); every one needs an entry. */
export const WILLOW_SIZES: Record<string, number> = { hollow_scarecrow: 1.5, old_mudgut: 1.5, hare_king: 1.5 };
/** Each fighter's AI style, named by an existing AI_STYLES key such as 'grunt_vet' or 'slinger' (merged in aiStyles.ts). */
export const WILLOW_AI_STYLES: Record<string, string> = {
  blight_beetle: 'grunt', scarecrow_husk: 'grunt_vet', mudback: 'brute', spark_hare: 'grunt',
  hollow_scarecrow: 'gatekeeper', old_mudgut: 'brute', hare_king: 'gatekeeper',
};

export const WILLOW_DROPS: Record<string, DropTable> = {
  blight_beetle: { sprouts: [6, 10], heartChance: 0.1 },
  scarecrow_husk: { sprouts: [10, 16], heartChance: 0.2 },
  mudback: { sprouts: [10, 16], heartChance: 0.2 },
  spark_hare: { sprouts: [10, 16], heartChance: 0.2 },
  hollow_scarecrow: { sprouts: [150, 200], heartChance: 1, items: [{ item: 'itm_caged_lightning', chance: 1 }] },
  old_mudgut: { sprouts: [120, 170], heartChance: 1, items: [{ item: 'itm_weir_key', chance: 1 }] },
  hare_king: { sprouts: [130, 180], heartChance: 1, items: [{ item: 'itm_storm_spark_jar', chance: 1 }] },
};

// ---------------------------------------------------------------- characters

const BODY = { radius: 0.4, height: 1.8 };
export const WILLOW_NPCS: Record<string, NpcDef> = {
  hazel: { id: 'hazel', name: 'Millwright Hazel', model: 'npc_hazel', dialogue: 'hazel', body: BODY },
  granny_fern: { id: 'granny_fern', name: 'Granny Fern', model: 'npc_granny_fern', dialogue: 'granny_fern', body: { radius: 0.4, height: 1.5 } },
  doctor_sprig: { id: 'doctor_sprig', name: 'Doctor Sprig', model: 'npc_doctor_sprig', dialogue: 'doctor_sprig', body: BODY },
  shepherd_bo: { id: 'shepherd_bo', name: 'Shepherd Bo', model: 'npc_shepherd_bo', dialogue: 'shepherd_bo', body: { radius: 0.4, height: 1.6 } },
  ferryman_lute: { id: 'ferryman_lute', name: 'Ferryman Lute', model: 'npc_ferryman_lute', dialogue: 'ferryman_lute', body: BODY },
};

// ---------------------------------------------------------------- items

export const WILLOW_ITEMS: Record<string, ItemDef> = {
  itm_blight_shell: { id: 'itm_blight_shell', name: 'Blight Shell', kind: 'quest', rarity: 'common', blurb: 'Rotten from the inside.' },
  itm_husk_straw: { id: 'itm_husk_straw', name: 'Husk Straw', kind: 'quest', rarity: 'common', blurb: 'Dry, not rotten.' },
  itm_weir_key: { id: 'itm_weir_key', name: 'Weir Key', kind: 'quest', rarity: 'rare', blurb: 'Heavy. Opens the sluice.' },
  itm_storm_spark_jar: { id: 'itm_storm_spark_jar', name: 'Storm Spark Jar', kind: 'quest', rarity: 'rare', blurb: 'Sparks, and they want out.' },
  itm_caged_lightning: { id: 'itm_caged_lightning', name: 'Caged Lightning', kind: 'quest', rarity: 'epic', blurb: 'The last storm in the valley.' },
  itm_verse_of_storms: { id: 'itm_verse_of_storms', name: 'Verse of Storms', kind: 'quest', rarity: 'epic', blurb: 'A rubbing of the storm stone\'s runes.' },
  // The spec's perk (Chain Zap jumps 1 more time) needs a sim hook; for now it is a plain robe.
  itm_ferns_rain_shawl: { id: 'itm_ferns_rain_shawl', name: "Fern's Rain Shawl", kind: 'robe', rarity: 'epic', blurb: 'Old, and it knows weather.', robe: { physical: 10, arcane: 14, tint: 0x4a7a3a } },
  itm_wool_charm: { id: 'itm_wool_charm', name: 'Wool Charm', kind: 'charm', rarity: 'rare', blurb: 'Rolls cost 10% less stamina.', charm: { dodgeStamina: 0.9 } },
};

// ---------------------------------------------------------------- objects

const take = (id: string, name: string, verb: string, item: string): ObjectDef => ({ id, name, verb, model: 'tome', effects: [{ give: item }] });
const lamb = (n: number): ObjectDef => ({ id: `willow_lamb_${n}`, name: 'Lost Lamb', verb: 'Gather', model: 'tome' });

export const WILLOW_OBJECTS: Record<string, ObjectDef> = {
  willow_beetle_nest: take('willow_beetle_nest', 'Beetle Nest', 'Search', 'itm_blight_shell'),
  willow_scarecrow_post: take('willow_scarecrow_post', 'Empty Scarecrow Post', 'Search', 'itm_husk_straw'),
  willow_weir_lever: {
    id: 'willow_weir_lever', name: 'Sluice Lever', verb: 'Pull', model: 'lever', effects: [{ setFlag: 'willowrun.sluice_open' }],
    requires: [{ quest: 'q_willowrun_wheel', status: 'active', step: 2 }], refusal: 'The sluice will not turn without the Weir Key.',
  },
  willow_mill_rod: {
    id: 'willow_mill_rod', name: 'Lightning Rod', verb: 'Fix the jar to', model: 'lever', effects: [{ setFlag: 'willowrun.rod_charged' }],
    requires: [{ quest: 'q_willowrun_lightning', status: 'active', step: 1 }], refusal: 'You have no jar of sparks.',
  },
  willow_storm_stone: {
    id: 'willow_storm_stone', name: 'Storm Stone', verb: 'Give lightning to', model: 'beacon', effects: [{ setFlag: 'willowrun.storm_broken' }],
    requires: [{ quest: 'q_willowrun_first_storm', status: 'active', step: 2 }], refusal: 'The stone is silent. It wants the caged lightning.',
  },
  willow_lamb_1: lamb(1), willow_lamb_2: lamb(2), willow_lamb_3: lamb(3), willow_lamb_4: lamb(4),
  willow_ferry: {
    id: 'willow_ferry', name: 'Ferry', verb: 'Cast off', model: 'lever', effects: [{ setFlag: 'willowrun.ferry' }],
    requires: [{ quest: 'q_willowrun_ferrymans_toll', status: 'active', step: 1 }], refusal: 'The ferry has no pole yet.',
  },
};

// ---------------------------------------------------------------- quests

export const WILLOW_QUESTS: Record<string, QuestDef> = {
  q_willowrun_wilting_season: {
    id: 'q_willowrun_wilting_season', title: 'Wilting Season', giver: 'granny_fern', kind: 'main',
    steps: [
      { id: 'fields', text: 'Walk out to the blighted fields.', objectives: [{ kind: 'reach', trigger: 'willow_blight_fields' }], marker: 'willow_blight_fields' },
      { id: 'chest', text: 'Open the seed chest in the barn the Blight Beetles have overrun.', objectives: [{ kind: 'interact', object: 'willow_seed_chest' }], marker: 'willow_seed_chest' },
      { id: 'report', text: 'Tell Doctor Sprig what you saw.', objectives: [{ kind: 'talk', npc: 'doctor_sprig', node: 'wilting_report' }], marker: 'doctor_sprig' },
    ],
    rewards: [{ xp: 250 }, { currency: 40 }],
  },
  q_willowrun_samples: {
    id: 'q_willowrun_samples', title: 'Samples', giver: 'doctor_sprig', kind: 'main',
    prereq: [{ quest: 'q_willowrun_wilting_season', status: 'complete' }],
    steps: [
      { id: 'shell', text: 'Take a Blight Shell from the beetle nest in the furrows.', objectives: [{ kind: 'collect', item: 'itm_blight_shell', count: 1 }], marker: 'willow_beetle_nest' },
      { id: 'straw', text: 'Take Husk Straw from an empty scarecrow post among the Husks.', objectives: [{ kind: 'collect', item: 'itm_husk_straw', count: 1 }], marker: 'willow_scarecrow_post' },
      {
        id: 'bring', text: 'Bring the samples to Doctor Sprig.', marker: 'doctor_sprig',
        objectives: [
          { kind: 'talk', npc: 'doctor_sprig', node: 'samples_done' },
          { kind: 'collect', item: 'itm_blight_shell', count: 1, consume: true },
          { kind: 'collect', item: 'itm_husk_straw', count: 1, consume: true },
        ],
      },
    ],
    rewards: [{ xp: 300 }, { currency: 50 }],
  },
  q_willowrun_wheel: {
    id: 'q_willowrun_wheel', title: 'The Wheel Without Water', giver: 'hazel', kind: 'main',
    prereq: [{ quest: 'q_willowrun_samples', status: 'complete' }],
    steps: [
      { id: 'weir', text: 'Go to the weir.', objectives: [{ kind: 'reach', trigger: 'willow_weir' }], marker: 'willow_weir', onComplete: [{ spawnUnique: 'old_mudgut' }] },
      { id: 'key', text: 'Take the Weir Key that Old Mudgut swallowed.', objectives: [{ kind: 'collect', item: 'itm_weir_key', count: 1, consume: true }], marker: 'willow_weir' },
      {
        id: 'lever', text: 'Pull the sluice lever.', marker: 'willow_weir_lever',
        objectives: [{ kind: 'interact', object: 'willow_weir_lever' }],
      },
    ],
    rewards: [{ xp: 450 }, { currency: 80 }, { skillPoints: 1 }],
  },
  q_willowrun_lightning: {
    id: 'q_willowrun_lightning', title: 'Catch the Lightning', giver: 'hazel', kind: 'main',
    prereq: [{ quest: 'q_willowrun_wheel', status: 'complete' }],
    steps: [
      {
        id: 'jar', text: 'Take the Storm Spark Jar from the Hare King on the birch knolls.', marker: 'willow_birch_knolls',
        objectives: [{ kind: 'collect', item: 'itm_storm_spark_jar', count: 1, consume: true }],
      },
      {
        id: 'rod', text: "Fix the jar to the mill's lightning rod.", marker: 'willow_mill_rod',
        objectives: [{ kind: 'interact', object: 'willow_mill_rod' }],
      },
    ],
    rewards: [{ xp: 550 }, { currency: 90 }, { skillPoints: 1 }],
  },
  q_willowrun_first_storm: {
    id: 'q_willowrun_first_storm', title: 'The First Storm in a Year', giver: 'granny_fern', kind: 'main',
    prereq: [{ quest: 'q_willowrun_lightning', status: 'complete' }],
    steps: [
      { id: 'climb', text: 'Climb to the storm stone on the hilltop.', objectives: [{ kind: 'reach', trigger: 'willow_storm_hill' }], marker: 'willow_storm_hill', onComplete: [{ spawnUnique: 'hollow_scarecrow' }] },
      { id: 'lightning', text: 'Take the Caged Lightning from the Hollow Scarecrow.', objectives: [{ kind: 'collect', item: 'itm_caged_lightning', count: 1, consume: true }], marker: 'willow_storm_hill' },
      {
        id: 'give', text: 'Give the lightning to the storm stone.', marker: 'willow_storm_stone',
        objectives: [{ kind: 'interact', object: 'willow_storm_stone' }],
      },
    ],
    // The quest's own completion sets verse.storms (the Pacha trial of Storms reads it).
    rewards: [{ setFlag: 'verse.storms' }, { xp: 900 }, { currency: 150 }, { skillPoints: 1 }, { give: 'itm_verse_of_storms' }, { give: 'itm_ferns_rain_shawl' }],
  },
  q_willowrun_bos_flock: {
    id: 'q_willowrun_bos_flock', title: "Bo's Flock", giver: 'shepherd_bo', kind: 'side',
    steps: [{
      id: 'lambs', text: 'Find the four lost lambs in the birch knolls, each among Scarecrow Husks.', marker: 'willow_birch_knolls',
      objectives: [1, 2, 3, 4].map((n) => ({ kind: 'interact' as const, object: `willow_lamb_${n}`, label: `Lost lamb ${n}` })),
    }],
    rewards: [{ give: 'itm_wool_charm' }, { xp: 200 }, { currency: 40 }],
  },
  q_willowrun_ferrymans_toll: {
    id: 'q_willowrun_ferrymans_toll', title: "The Ferryman's Toll", giver: 'ferryman_lute', kind: 'side',
    steps: [
      { id: 'crate', text: 'Open the rope crate at the ford among the Mudbacks.', objectives: [{ kind: 'interact', object: 'willow_rope_crate' }], marker: 'willow_rope_crate' },
      { id: 'ferry', text: 'Cast off the ferry.', objectives: [{ kind: 'interact', object: 'willow_ferry' }], marker: 'willow_ferry' },
    ],
    rewards: [{ currency: 120 }, { xp: 250 }],
  },
};

/** Quest-log clues for the two quests that award an item (merged into quests.ts's QUEST_CLUES). */
export const WILLOW_QUEST_CLUES: Record<string, string> = {
  q_willowrun_first_storm: 'The hilltop stone still sings for a hand that brings it thunder.',
  q_willowrun_bos_flock: 'A lamb in the knolls left a tuft of wool that keeps a body light on its feet.',
};

// ---------------------------------------------------------------- dialogue (docs/dialogue-drafts/willowrun.md)

export const WILLOW_DIALOGUE: Record<string, DialogueGraph> = {
  hazel: {
    id: 'hazel',
    entry: [
      { if: [{ quest: 'q_willowrun_first_storm', status: 'complete' }], node: 'after_storm' },
      { if: [{ quest: 'q_willowrun_lightning', status: 'complete' }], node: 'waiting' },
      { if: [{ quest: 'q_willowrun_lightning', status: 'active' }], node: 'lightning_busy' },
      { if: [{ quest: 'q_willowrun_lightning', status: 'available' }], node: 'lightning_offer' },
      { if: [{ quest: 'q_willowrun_wheel', status: 'active' }], node: 'wheel_busy' },
      { if: [{ quest: 'q_willowrun_wheel', status: 'available' }], node: 'wheel_offer' },
      { node: 'early' },
    ],
    nodes: {
      early: {
        speaker: 'Millwright Hazel',
        text: 'I fix wheels. This one wants water, and the river is asleep. Doctor Sprig is gathering clues. Start with her.',
      },
      wheel_offer: {
        speaker: 'Millwright Hazel',
        text: 'Ah, you are the one my brother talks about. He talks about everything, mind. The river is silted at the weir, and Old Mudgut sits in it.',
        next: 'wheel_offer2',
      },
      wheel_offer2: {
        speaker: 'Millwright Hazel',
        text: 'He swallowed the Weir Key, and the sluice will not turn without it. Get the key, pull the lever, and the wheel gets its water.',
        choices: [
          { text: "I'll see to the weir.", do: [{ startQuest: 'q_willowrun_wheel' }] },
          { text: 'Not just yet.' },
        ],
      },
      wheel_busy: { speaker: 'Millwright Hazel', text: 'The weir is down the river. Old Mudgut rolls when he is cross, so stand clear. The lever is on the sluice.' },
      lightning_offer: {
        speaker: 'Millwright Hazel',
        text: 'Do you hear that? The wheel turns! Slow, but it turns. A wheel is only half a mill. The other half is the copper rod on the roof.',
        next: 'lightning_offer2',
      },
      lightning_offer2: {
        speaker: 'Millwright Hazel',
        text: 'It has caught no lightning in a year. The Spark Hares hoard it, and their king keeps the best. Bring me a jar of his sparks.',
        choices: [
          { text: "I'll catch some.", do: [{ startQuest: 'q_willowrun_lightning' }] },
          { text: 'Later.' },
        ],
      },
      lightning_busy: { speaker: 'Millwright Hazel', text: 'The Hare King lives on the birch knolls. He leaps and he calls down sparks. Keep the jar tight, and your hat tighter.' },
      waiting: { speaker: 'Millwright Hazel', text: 'The rod hums! It does not do that for nothing. Fern is up at the storm stone. She has been waiting for this since I was small.' },
      after_storm: { speaker: 'Millwright Hazel', text: 'Rain on the roof, and the wheel turning, and my brother shouting about it from the next valley. Best day in a year.' },
    },
  },
  granny_fern: {
    id: 'granny_fern',
    entry: [
      { if: [{ quest: 'q_willowrun_first_storm', status: 'complete' }, { not: { flag: 'willowrun.verse_sung' } }], node: 'verse_sung' },
      { if: [{ quest: 'q_willowrun_first_storm', status: 'complete' }], node: 'after' },
      { if: [{ quest: 'q_willowrun_first_storm', status: 'active' }], node: 'storm_busy' },
      { if: [{ quest: 'q_willowrun_first_storm', status: 'available' }], node: 'storm_offer' },
      { if: [{ quest: 'q_willowrun_wilting_season', status: 'complete' }], node: 'waiting' },
      { if: [{ quest: 'q_willowrun_wilting_season', status: 'active' }], node: 'wilting_busy' },
      { node: 'offer' },
    ],
    nodes: {
      offer: {
        speaker: 'Granny Fern',
        text: 'Ah, little sprout. Come closer, my ears jingle louder than I hear. The fields are wilting, and no storm has crossed this valley in a year.',
        next: 'offer2',
      },
      offer2: {
        speaker: 'Granny Fern',
        text: 'Beetles in the barn, rot in the furrows. See if the seed chest is still safe. Then tell Doctor Sprig what you saw.',
        choices: [
          { text: "I'll look at the fields.", do: [{ startQuest: 'q_willowrun_wilting_season' }] },
          { text: 'Let me think.' },
        ],
      },
      wilting_busy: { speaker: 'Granny Fern', text: 'Seed chest first, then Sprig. Do not stand in the rot patches. They bite through boots.' },
      waiting: { speaker: 'Granny Fern', text: 'Sprig and Hazel are on the trail of it. Rot, and rust, and no rain. It is one trouble wearing three hats.' },
      storm_offer: {
        speaker: 'Granny Fern',
        text: 'The rod on the mill hums, and I hear it up here. There is a stone on the hilltop that used to call the storms. It is time it did again.',
        next: 'storm_offer2',
      },
      storm_offer2: {
        speaker: 'Granny Fern',
        text: 'The Hollow Scarecrow carries the last of the lightning, caged in its chest. Bring it to the stone, and let the sky sing.',
        choices: [
          { text: "I'll bring it.", do: [{ startQuest: 'q_willowrun_first_storm' }] },
          { text: 'Not yet.' },
        ],
      },
      storm_busy: { speaker: 'Granny Fern', text: 'The stone is on the hilltop. The Scarecrow lets out his lightning in lines. Do not stand in the line.' },
      verse_sung: {
        speaker: 'Granny Fern',
        text: 'Rain! On my face! I had forgotten how it feels. And listen, the stone is singing. I think it never stopped.',
        do: [{ setFlag: 'verse.storms' }, { setFlag: 'willowrun.verse_sung' }],
        next: 'verse_sung2',
      },
      verse_sung2: {
        speaker: 'Granny Fern',
        text: 'Let the thunder come home again, to the field it forgot, and then the rain knows the road to go, when the sleeper does not know.',
        next: 'verse_sung3',
      },
      verse_sung3: {
        speaker: 'Granny Fern',
        text: 'My mother hummed it, and stopped there, and would not say why. I do not think she was afraid. I think she was keeping something safe.',
        next: 'verse_sung4',
      },
      verse_sung4: { speaker: 'Granny Fern', text: 'Take the rubbing, sprout. Take the shawl too. It is old, and it knows weather. Keep it dry.' },
      after: { speaker: 'Granny Fern', text: 'Hear that? Rain on the roof. I am going to sit here and be wet on purpose. Go on, you have a road to walk.' },
    },
  },
  doctor_sprig: {
    id: 'doctor_sprig',
    entry: [
      { if: [{ quest: 'q_willowrun_first_storm', status: 'complete' }], node: 'after_storm' },
      { if: [{ quest: 'q_willowrun_samples', status: 'active', step: 2 }], node: 'samples_done' },
      { if: [{ quest: 'q_willowrun_samples', status: 'active' }], node: 'samples_busy' },
      { if: [{ quest: 'q_willowrun_samples', status: 'available' }], node: 'samples_offer' },
      { if: [{ quest: 'q_willowrun_wilting_season', status: 'active', step: 2 }], node: 'wilting_report' },
      { if: [{ quest: 'q_willowrun_samples', status: 'complete' }], node: 'after' },
      { node: 'early' },
    ],
    nodes: {
      early: { speaker: 'Doctor Sprig', text: 'Mind the jars. And your boots. Rot sticks to everything, and it does not wash off with kind words.' },
      wilting_report: {
        speaker: 'Doctor Sprig',
        text: 'Beetles in the seed barn? And the chest is safe? Splendid, splendid. Fern was right to send you. She is always right, which is tiresome.',
        next: 'samples_offer',
      },
      samples_offer: {
        speaker: 'Doctor Sprig',
        text: 'I need samples. A shell from the beetle nest in the furrows, and a handful of straw from an empty scarecrow post among the Husks.',
        choices: [
          { text: "I'll gather them.", do: [{ startQuest: 'q_willowrun_samples' }] },
          { text: 'Give me a moment.' },
        ],
      },
      samples_busy: { speaker: 'Doctor Sprig', text: 'Shell from the nest, straw from a bare post. The Husks stand still until you come close. Do not come close. Grab and go.' },
      samples_done: {
        speaker: 'Doctor Sprig',
        text: 'Hm. The shell is rotten from the inside. The straw is not rotten, it is dry. Fascinating. Dry and rotten, on one field.',
        next: 'samples_done2',
      },
      samples_done2: {
        speaker: 'Doctor Sprig',
        text: 'This rot grows where a storm should have been. Take it to Hazel at the mill. If anyone can make water move, it is her.',
      },
      after: { speaker: 'Doctor Sprig', text: 'Hazel has my findings. I have a headache. Both are signs that science is going well.' },
      after_storm: { speaker: 'Doctor Sprig', text: 'It rained, and the rot is already green at the edges! I have forty new jars to label. Best problem I have had.' },
    },
  },
  shepherd_bo: {
    id: 'shepherd_bo',
    entry: [
      { if: [{ quest: 'q_willowrun_bos_flock', status: 'complete' }], node: 'after' },
      { if: [{ quest: 'q_willowrun_bos_flock', status: 'active' }], node: 'busy' },
      { node: 'offer' },
    ],
    nodes: {
      offer: {
        speaker: 'Shepherd Bo',
        text: 'Hm? Oh. Sproto. I was not asleep. I was resting my eyes. One at a time. Anyway, four of the lambs are gone.',
        next: 'offer2',
      },
      offer2: {
        speaker: 'Shepherd Bo',
        text: 'They wandered into the birch knolls. The scarecrows there stare at me, and I do not like it. The turnip ones move when I blink.',
        choices: [
          { text: "I'll bring them home.", do: [{ startQuest: 'q_willowrun_bos_flock' }] },
          { text: 'Sorry, not now.' },
        ],
      },
      busy: { speaker: 'Shepherd Bo', text: 'Four lambs, in the birch knolls. Each one stands near a scarecrow, for comfort. Mind the turnips. Do not blink.' },
      after: { speaker: 'Shepherd Bo', text: 'Four lambs, all counted twice. Count again if you do not believe me. It helps me nod off. Rest. I mean, rest my eyes.' },
    },
  },
  ferryman_lute: {
    id: 'ferryman_lute',
    entry: [
      { if: [{ quest: 'q_willowrun_ferrymans_toll', status: 'complete' }], node: 'after' },
      { if: [{ quest: 'q_willowrun_ferrymans_toll', status: 'active' }], node: 'busy' },
      { node: 'offer' },
    ],
    nodes: {
      offer: {
        speaker: 'Ferryman Lute',
        text: 'The ferry does not cross. The pole is in the crate, and the crate is at the ford. The ford has Mudbacks. Mudbacks have opinions.',
        next: 'offer2',
      },
      offer2: {
        speaker: 'Ferryman Lute',
        text: 'Fetch the rope crate, and the ferry runs again. You ride free, and so does everyone, for good.',
        choices: [
          { text: "I'll get your crate.", do: [{ startQuest: 'q_willowrun_ferrymans_toll' }] },
          { text: 'Another time.' },
        ],
      },
      busy: { speaker: 'Ferryman Lute', text: 'The rope crate is at the ford, past the reeds. Mud slows you. Chill makes it brittle. Then the ferry is yours to cast off.' },
      after: { speaker: 'Ferryman Lute', text: 'The river is quiet and the ropes are taut. Step aboard whenever you like. Saves the long walk round.' },
    },
  }
};

// ---------------------------------------------------------------- the region

const ring = (def: string, n: number, r: number, from = 0): CampDef['members'] =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    return { def, at: [Math.round(Math.sin(a) * r * 10) / 10, Math.round(Math.cos(a) * r * 10) / 10] as [number, number], yaw: a };
  });

export const WILLOW_REGION: Partial<RegionContent> = {
  npcs: [
    { id: 'granny_fern', npc: 'granny_fern', pos: [738, G, 668], yaw: Math.PI * 0.5 },
    { id: 'doctor_sprig', npc: 'doctor_sprig', pos: [758, G, 620], yaw: Math.PI },
    { id: 'hazel', npc: 'hazel', pos: [1128, G, 1021], yaw: Math.PI },
    { id: 'shepherd_bo', npc: 'shepherd_bo', pos: [1240, G, 1108], yaw: Math.PI },
    { id: 'ferryman_lute', npc: 'ferryman_lute', pos: [1104, G, 962], yaw: Math.PI * 0.5 },
  ],
  chests: [
    { id: 'willow_seed_chest', pos: [646, G, 596], yaw: 0, chest: { id: 'willow_seed_chest', items: [], sprouts: 20 } },
    { id: 'willow_rope_crate', pos: [912, G, 688], yaw: 0, chest: { id: 'willow_rope_crate', items: [], sprouts: 20 } },
  ],
  objects: [
    { id: 'willow_beetle_nest', pos: [650, G, 704], yaw: 0 },
    { id: 'willow_scarecrow_post', pos: [616, G, 758], yaw: 0 },
    { id: 'willow_weir_lever', pos: [1042, G, 804], yaw: 0 },
    { id: 'willow_mill_rod', pos: [1136, G, 1022], yaw: 0 },
    { id: 'willow_storm_stone', pos: [700, 24, 1088.5], yaw: 0 },
    { id: 'willow_lamb_1', pos: [1205, G, 1170], yaw: 0 },
    { id: 'willow_lamb_2', pos: [1250, G, 1200], yaw: 0 },
    { id: 'willow_lamb_3', pos: [1220, G, 1215], yaw: 0 },
    { id: 'willow_lamb_4', pos: [1262, G, 1165], yaw: 0 },
    { id: 'willow_ferry', pos: [1108, G, 950], yaw: 0 },
  ],
  camps: [
    { id: 'willow_beetle_barn', pos: [640, G, 586], members: ring('blight_beetle', 5, 5) },
    { id: 'willow_beetle_furrows', pos: [654, G, 712], members: ring('blight_beetle', 5, 5, 0.5) },
    { id: 'willow_husks_posts', pos: [620, G, 764], members: ring('scarecrow_husk', 4, 5) },
    { id: 'willow_weir', pos: [1034, G, 820], members: [{ def: 'old_mudgut', at: [0, 0], yaw: Math.PI, unique: 'old_mudgut' }, ...ring('mudback', 2, 8, 1)] },
    { id: 'willow_ford', pos: [905, G, 692], members: ring('mudback', 4, 5) },
    { id: 'willow_storm_hill', pos: [700, 24, 1060], members: [{ def: 'hollow_scarecrow', at: [0, 0], yaw: Math.PI, unique: 'hollow_scarecrow' }] },
    { id: 'willow_lamb_husks_1', pos: [1205, G, 1176], members: ring('scarecrow_husk', 2, 3) },
    { id: 'willow_lamb_husks_2', pos: [1250, G, 1206], members: ring('scarecrow_husk', 2, 3, 1) },
    { id: 'willow_lamb_husks_3', pos: [1220, G, 1221], members: ring('scarecrow_husk', 2, 3, 2) },
    { id: 'willow_lamb_husks_4', pos: [1262, G, 1171], members: ring('scarecrow_husk', 2, 3, 3) },
    { id: 'willow_hare_king', pos: [1210, G, 1330], members: [{ def: 'hare_king', at: [0, 0], yaw: Math.PI, unique: 'hare_king' }, ...ring('spark_hare', 4, 8)] },
  ],
  triggers: [
    { id: 'willow_blight_fields', pos: [630, G, 720], radius: 45 },
    { id: 'willow_weir', pos: [1030, G, 812], radius: 25 },
    { id: 'willow_storm_hill', pos: [695, 24, 1082], radius: 32 },
    { id: 'willow_birch_knolls', pos: [1215, G, 1300], radius: 90 },
  ],
};
