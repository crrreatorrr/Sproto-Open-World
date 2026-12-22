/**
 * Maple: the expansion's content pack, "Lanterns of the Long Night" (expansion plan §5.3, §10.5;
 * levels 6 to 11): Keeper Juniper's temple on the Maple Terraces, five main quests and two side
 * quests, six placeholder creatures and the region's placements. Pure data, and only `import type`
 * from the registries, so it never takes part in an import cycle.
 */
import type { DialogueGraph } from '../dialogue';
import type { EnemyDef } from '../enemies';
import type { ItemDef } from '../items';
import type { DropTable } from '../loot';
import type { NpcDef } from '../npcs';
import type { ObjectDef } from '../objects';
import type { QuestDef } from '../quests';
import type { SpellElement } from '../spells';
import type { RegionContent } from '../world/sproutvaleContent';

// ---- Creatures (§5.3, §10.5). All placeholders; bosses wear the crown. ----

const NORMAL = { physical: 'normal', arcane: 'normal' } as const;
const STATUS = { burn: 'normal', chill: 'normal', shock: 'normal' } as const;
const melee = { kind: 'physical' } as const;

/** The Lantern Moth: wings like lantern paper. It dives at whoever carries light. */
const LANTERN_MOTH: EnemyDef = {
  id: 'lantern_moth', name: 'Lantern Moth', model: 'placeholder',
  placeholder: { shape: 'floater', color: 0xffb347, glow: 0x6a3a00, scale: 1 },
  xp: 30, hp: 70, poise: 18, elite: false, body: { radius: 0.45, height: 1.0 }, hover: 1.4,
  defense: { physical: 0, arcane: 0 },
  // Resists burn, weak to chill.
  profile: { damage: NORMAL, status: { ...STATUS, burn: 'resist', chill: 'weak' } },
  level: 6, moveSpeed: 4.2, turnRate: Math.PI * 1.6, staggerTicks: 50, aggroRange: 16, leashRange: 30, respawnTicks: 300, usesTokens: true,
  moves: [
    { ...melee, id: 'dive', windup: 22, active: 14, recovery: 28, damage: 12, poise: 10, hitbox: { forward: 0.6, up: 0.6, radius: 0.7 }, range: 6, minRange: 2.5, weight: 3, cooldown: 120, trackUntil: 0.8, hitstop: 3, decal: 'circle', leap: { distance: 5 }, token: { pool: 'melee', cost: 1 } },
    { ...melee, id: 'flutter', windup: 20, active: 6, recovery: 26, damage: 9, poise: 8, hitbox: { forward: 0.7, up: 0.7, radius: 0.8 }, range: 1.8, weight: 2, cooldown: 0, trackUntil: 0.6, hitstop: 3, token: { pool: 'melee', cost: 1 } },
  ],
};

/** The Wick-Eater: a huge moth queen that swallows light. Weak to chill. */
const WICK_EATER: EnemyDef = {
  id: 'wick_eater', name: 'The Wick-Eater', model: 'placeholder',
  placeholder: { shape: 'floater', color: 0xd9a066, glow: 0xff8a1f, scale: 1, boss: true },
  xp: 650, hp: 1500, poise: 140, elite: true, body: { radius: 1.2, height: 2.2 }, hover: 1.2,
  defense: { physical: 4, arcane: 2 },
  profile: { damage: NORMAL, status: { ...STATUS, chill: 'weak' } },
  level: 9, moveSpeed: 3.0, turnRate: Math.PI * 0.9, staggerTicks: 80, aggroRange: 20, leashRange: 30, respawnTicks: 600, usesTokens: true,
  moves: [
    { ...melee, id: 'wing_sweep', windup: 34, active: 6, recovery: 34, damage: 30, poise: 28, hitbox: { forward: 1.6, up: 1.0, radius: 1.3 }, range: 3.2, weight: 3, cooldown: 60, trackUntil: 0.6, hitstop: 6, knockback: 2, token: { pool: 'melee', cost: 2 } },
    // The light it swallows: a dark ring on the ground. Step out of it.
    { id: 'swallow', kind: 'arcane', windup: 52, active: 6, recovery: 44, damage: 32, poise: 26, hitbox: { forward: 0, up: 0.4, radius: 0 }, range: 10, minRange: 2, weight: 2, cooldown: 240, trackUntil: 0, hitstop: 6, area: { radius: 3.2 }, decal: 'circle', token: { pool: 'melee', cost: 2 } },
    { id: 'gloom', kind: 'arcane', windup: 36, active: 40, recovery: 40, damage: 14, poise: 10, hitbox: { forward: 1, up: 1.6, radius: 0.25 }, range: 20, minRange: 6, weight: 1.5, cooldown: 200, trackUntil: 1, hitstop: 3, projectile: { speed: 9, radius: 0.35, range: 26, count: 3, interval: 14, spread: 0.2 }, token: { pool: 'ranged', cost: 1 } },
  ],
};

/** The Bamboo Stalker: stick-thin, it ambushes from the groves with fast lunges. Weak to burn. */
const BAMBOO_STALKER: EnemyDef = {
  id: 'bamboo_stalker', name: 'Bamboo Stalker', model: 'placeholder',
  placeholder: { shape: 'biped', color: 0x5f9e4a, scale: 1 },
  xp: 40, hp: 90, poise: 20, elite: false, body: { radius: 0.3, height: 2.4 },
  defense: { physical: 0, arcane: 0 },
  profile: { damage: NORMAL, status: { ...STATUS, burn: 'weak' } },
  level: 7, moveSpeed: 4.6, turnRate: Math.PI * 1.5, staggerTicks: 50, aggroRange: 16, leashRange: 30, respawnTicks: 300, usesTokens: true,
  moves: [
    { ...melee, id: 'lunge', windup: 16, active: 14, recovery: 30, damage: 16, poise: 12, hitbox: { forward: 0.8, up: 1.2, radius: 0.6 }, range: 7, minRange: 3, weight: 3, cooldown: 150, trackUntil: 0.8, hitstop: 4, decal: 'circle', leap: { distance: 6.5 }, token: { pool: 'melee', cost: 1 } },
    { ...melee, id: 'jab', windup: 18, active: 5, recovery: 24, damage: 11, poise: 10, hitbox: { forward: 1.3, up: 1.3, radius: 0.5 }, range: 2.2, weight: 2, cooldown: 0, trackUntil: 0.6, hitstop: 3, token: { pool: 'melee', cost: 1 } },
  ],
};

/** The Shadow-in-the-Bamboo: a taller, darker Stalker with the Temple Key on a cord. Weak to burn. */
const SHADOW_IN_BAMBOO: EnemyDef = {
  id: 'shadow_in_bamboo', name: 'Shadow-in-the-Bamboo', model: 'placeholder',
  placeholder: { shape: 'biped', color: 0x1f2a24, glow: 0x0b1a10, scale: 1, boss: true },
  xp: 450, hp: 1100, poise: 110, elite: true, body: { radius: 0.35, height: 2.2 },
  defense: { physical: 3, arcane: 2 },
  profile: { damage: NORMAL, status: { ...STATUS, burn: 'weak' } },
  level: 8, moveSpeed: 4.0, turnRate: Math.PI * 1.1, staggerTicks: 70, aggroRange: 20, leashRange: 30, respawnTicks: 600, usesTokens: true,
  moves: [
    { ...melee, id: 'rake', windup: 24, active: 6, recovery: 26, damage: 24, poise: 20, hitbox: { forward: 1.3, up: 1.4, radius: 1.0 }, range: 2.5, weight: 3, cooldown: 0, trackUntil: 0.65, hitstop: 5, token: { pool: 'melee', cost: 1 } },
    // It vanishes between lunges: a long wind-up you can hear, then a fast one.
    { ...melee, id: 'vanish_lunge', windup: 34, active: 16, recovery: 40, damage: 30, poise: 26, hitbox: { forward: 1, up: 1.3, radius: 0.8 }, range: 12, minRange: 4, weight: 2.5, cooldown: 180, trackUntil: 0.5, hitstop: 6, decal: 'circle', leap: { distance: 9 }, token: { pool: 'melee', cost: 2 } },
    { ...melee, id: 'cross_slash', windup: 28, active: 6, recovery: 10, damage: 18, poise: 14, hitbox: { forward: 1.3, up: 1.2, radius: 1.0 }, range: 2.5, weight: 1.5, cooldown: 120, trackUntil: 0.7, hitstop: 4, followUp: 'cross_slash2', token: { pool: 'melee', cost: 2 } },
    { ...melee, id: 'cross_slash2', chainOnly: true, windup: 18, active: 6, recovery: 34, damage: 18, poise: 16, hitbox: { forward: 1.3, up: 1.2, radius: 1.0 }, range: 2.5, weight: 0, cooldown: 0, trackUntil: 0.7, hitstop: 4, token: { pool: 'melee', cost: 2 } },
  ],
};

/** The Stone Koi: a carving that swims through the air and fires a slow arcane beam. Weak to shock. */
const STONE_KOI: EnemyDef = {
  id: 'stone_koi', name: 'Stone Koi', model: 'placeholder',
  placeholder: { shape: 'floater', color: 0xe8eef0, glow: 0x7a3f12, scale: 1 },
  xp: 45, hp: 110, poise: 30, elite: false, body: { radius: 0.6, height: 1.0 }, hover: 2.0,
  defense: { physical: 2, arcane: 0 },
  profile: { damage: NORMAL, status: { ...STATUS, shock: 'weak' } },
  level: 7, moveSpeed: 2.2, turnRate: Math.PI * 0.9, staggerTicks: 50, aggroRange: 14, leashRange: 22, respawnTicks: 300, usesTokens: true, keepRange: [8, 13],
  moves: [
    { id: 'beam', kind: 'arcane', windup: 36, active: 30, recovery: 44, damage: 14, poise: 12, hitbox: { forward: 0.8, up: 1.0, radius: 0.3 }, range: 18, weight: 3, cooldown: 100, trackUntil: 1, hitstop: 3, projectile: { speed: 5.5, radius: 0.4, range: 24 }, token: { pool: 'ranged', cost: 1 } },
    { id: 'ripple', kind: 'arcane', windup: 46, active: 6, recovery: 40, damage: 16, poise: 12, hitbox: { forward: 0, up: 0.5, radius: 0 }, range: 12, minRange: 3, weight: 1, cooldown: 260, trackUntil: 0, hitstop: 4, area: { radius: 2.6 }, decal: 'circle', token: { pool: 'ranged', cost: 1 } },
  ],
};

/** The Shrine Lion: a stone guardian with heavy, readable swipes. Resists physical, weak to arcane. */
const SHRINE_LION: EnemyDef = {
  id: 'shrine_lion', name: 'Shrine Lion', model: 'placeholder',
  placeholder: { shape: 'quadruped', color: 0x9a968c, glow: 0x2a2620, scale: 1, boss: true },
  xp: 800, hp: 1700, poise: 160, elite: true, body: { radius: 0.9, height: 2.0 },
  defense: { physical: 6, arcane: 0 },
  profile: { damage: { physical: 'resist', arcane: 'weak' }, status: STATUS },
  level: 10, moveSpeed: 3.2, turnRate: Math.PI * 0.8, staggerTicks: 90, aggroRange: 18, leashRange: 28, respawnTicks: 600, usesTokens: true,
  moves: [
    // Heavy and readable: a long wind-up, a pause, a swipe. Parry it, or slip it by a hair.
    { ...melee, id: 'swipe', windup: 40, active: 6, recovery: 38, damage: 34, poise: 34, hitbox: { forward: 1.8, up: 0.9, radius: 1.2 }, sweep: { forward: 1.8, up: 0.9 }, range: 3.2, weight: 3, cooldown: 60, trackUntil: 0.5, hitstop: 7, knockback: 2, token: { pool: 'melee', cost: 2 } },
    { ...melee, id: 'pounce', windup: 46, active: 18, recovery: 50, damage: 40, poise: 40, hitbox: { forward: 1, up: 0.8, radius: 1.3 }, range: 10, minRange: 4, weight: 2, cooldown: 240, trackUntil: 0.6, hitstop: 8, decal: 'circle', leap: { distance: 8 }, token: { pool: 'melee', cost: 2 } },
    { ...melee, id: 'stomp', windup: 50, active: 6, recovery: 46, damage: 36, poise: 30, hitbox: { forward: 0, up: 0.4, radius: 0 }, range: 6, weight: 1, cooldown: 300, trackUntil: 0, hitstop: 8, unblockable: true, area: { radius: 3.4 }, decal: 'jagged', token: { pool: 'melee', cost: 2 } },
  ],
};

export const MAPLE_ENEMIES: Record<string, EnemyDef> = {
  lantern_moth: LANTERN_MOTH,
  wick_eater: WICK_EATER,
  bamboo_stalker: BAMBOO_STALKER,
  shadow_in_bamboo: SHADOW_IN_BAMBOO,
  stone_koi: STONE_KOI,
  shrine_lion: SHRINE_LION,
};

/** Each enemy's element (null is neutral); every id in MAPLE_ENEMIES needs one. */
export const MAPLE_ELEMENTS: Record<string, SpellElement | null> = {
  lantern_moth: 'air',
  wick_eater: 'shadow',
  bamboo_stalker: 'nature',
  shadow_in_bamboo: 'nature',
  stone_koi: 'water',
  shrine_lion: 'earth',
};

/** Each elite and boss's size multiple (merged into enemyScale.ts's ENEMY_SIZES); every one needs an entry. */
export const MAPLE_SIZES: Record<string, number> = {
  wick_eater: 1.5,
  shadow_in_bamboo: 1.5,
  shrine_lion: 1.5,
};

/** Each fighter's AI style, named by an existing AI_STYLES key such as 'grunt_vet' or 'slinger' (merged in aiStyles.ts). */
export const MAPLE_AI_STYLES: Record<string, string> = {
  lantern_moth: 'grunt_vet',
  wick_eater: 'brute',
  bamboo_stalker: 'grunt',
  shadow_in_bamboo: 'grunt_vet',
  stone_koi: 'wisp',
  shrine_lion: 'gatekeeper',
};

// ---- Characters (§10.5): greybox villagers, keyed `npc_<id>`. ----

export const MAPLE_NPCS: Record<string, NpcDef> = {
  keeper_juniper: { id: 'keeper_juniper', name: 'Keeper Juniper', model: 'npc_keeper_juniper', dialogue: 'keeper_juniper', body: { radius: 0.4, height: 1.8 } },
  lamplighter_ember: { id: 'lamplighter_ember', name: 'Lamplighter Ember', model: 'npc_lamplighter_ember', dialogue: 'lamplighter_ember', body: { radius: 0.35, height: 1.5 } },
  gardener_bonsai: { id: 'gardener_bonsai', name: 'Gardener Bonsai', model: 'npc_gardener_bonsai', dialogue: 'gardener_bonsai', body: { radius: 0.35, height: 1.4 } },
  master_still: { id: 'master_still', name: 'Master Still', model: 'npc_master_still', dialogue: 'master_still', body: { radius: 0.45, height: 2.0 } },
};

// ---- Items (§10.5). ----

export const MAPLE_ITEMS: Record<string, ItemDef> = {
  itm_koi_oil: { id: 'itm_koi_oil', name: 'Koi Oil', kind: 'quest', rarity: 'rare', blurb: 'A jar of oil that glows, and looks pleased with itself.' },
  itm_temple_key: { id: 'itm_temple_key', name: 'Temple Key', kind: 'quest', rarity: 'rare', blurb: 'A lacquered key on a cord. It opens the scroll case.' },
  itm_ember_wick: { id: 'itm_ember_wick', name: 'Ember Wick', kind: 'quest', rarity: 'rare', blurb: 'A wick that burns and does not shrink. It relights the great lantern.' },
  itm_lions_pearl: { id: 'itm_lions_pearl', name: "Lion's Pearl", kind: 'quest', rarity: 'rare', blurb: 'The pearl from the Shrine Lion. It still wants to be held.' },
  itm_verse_of_embers: { id: 'itm_verse_of_embers', name: 'Verse of Embers', kind: 'quest', rarity: 'epic', blurb: 'A temple scroll: the verse that opens the Trial of Embers.' },
  itm_lamplighters_hood: { id: 'itm_lamplighters_hood', name: "Lamplighter's Hood", kind: 'robe', rarity: 'rare', blurb: 'Warm from long nights beside the lanterns.', robe: { physical: 10, arcane: 8, tint: 0xc9531f } },
  itm_still_mind_charm: { id: 'itm_still_mind_charm', name: 'Still Mind Charm', kind: 'charm', rarity: 'rare', blurb: 'A stone Master Still sat beside. Rolls cost 12% less stamina.', charm: { dodgeStamina: 0.88 } },
  itm_bamboo_pie: { id: 'itm_bamboo_pie', name: 'Bamboo Pie', kind: 'consumable', rarity: 'common', blurb: 'It heals a little better than the plain kind.', stacks: true },
};

// ---- Objects: the lanterns, the altar, the shoots (§10.5). ----

const lantern = (id: string, name: string): ObjectDef => ({
  id, name, verb: 'Light', model: 'beacon', effects: [{ setFlag: `maple.lit.${id}` }],
});
const shoot = (id: string): ObjectDef => ({ id, name: 'Bamboo Shoot', verb: 'Pick', model: 'lever', effects: [{ setFlag: `maple.picked.${id}` }] });

export const MAPLE_OBJECTS: Record<string, ObjectDef> = {
  ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`maple_lantern_${n}`, lantern(`maple_lantern_${n}`, 'Terrace Lantern')])),
  ...Object.fromEntries([1, 2, 3].map((n) => [`maple_stair_lantern_${n}`, lantern(`maple_stair_lantern_${n}`, 'Stair Lantern')])),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`maple_bamboo_shoot_${n}`, shoot(`maple_bamboo_shoot_${n}`)])),
  maple_great_lantern: {
    id: 'maple_great_lantern', name: 'Great Lantern', verb: 'Light', model: 'beacon',
    requires: [{ hasItem: 'itm_ember_wick' }], refusal: 'The great lantern is cold and dark. It needs a flame that does not go out.',
    effects: [{ setFlag: 'maple.great_lantern.lit' }],
  },
  maple_scroll_altar: {
    id: 'maple_scroll_altar', name: 'Scroll Case', verb: 'Open', model: 'tome',
    requires: [{ hasItem: 'itm_temple_key' }, { quest: 'q_maple_light_kept_out', status: 'active', step: 0 }], refusal: 'The scroll case is shut tight. It is not yet time to read it, and the key is only half the answer.',
    effects: [{ give: 'itm_verse_of_embers' }],
  },
};

// ---- Quests (§5.3). Rewards are set here; the dialogue only starts them and sets its own flags. ----

const done = (quest: string) => ({ quest, status: 'complete' as const });

export const MAPLE_QUESTS: Record<string, QuestDef> = {
  q_maple_dark_terrace: {
    id: 'q_maple_dark_terrace', title: 'The Dark Terrace', giver: 'keeper_juniper', kind: 'main',
    steps: [
      {
        id: 'lanterns', text: 'Relight the 5 lanterns on the lower terrace. The moths will snuff them out again.', marker: 'maple_lantern_1',
        objectives: [1, 2, 3, 4, 5].map((n) => ({ kind: 'interact' as const, object: `maple_lantern_${n}`, label: `Terrace lantern ${n}` })),
      },
      { id: 'report', text: 'Tell Keeper Juniper the terrace is lit.', marker: 'keeper_juniper', objectives: [{ kind: 'talk', npc: 'keeper_juniper', node: 'q1_done' }] },
    ],
    rewards: [{ xp: 120 }, { currency: 30 }],
  },
  q_maple_koi_oil: {
    id: 'q_maple_koi_oil', title: 'Oil from the Ponds', giver: 'lamplighter_ember', kind: 'main',
    prereq: [done('q_maple_dark_terrace')],
    steps: [
      {
        id: 'chest', text: "Open the koi-keeper's chest by the east pond and take the Koi Oil. The Stone Koi guard it.", marker: 'maple_koi_chest',
        objectives: [{ kind: 'interact', object: 'maple_koi_chest', label: "Koi-keeper's chest" }, { kind: 'collect', item: 'itm_koi_oil', count: 1 }],
      },
      { id: 'report', text: 'Bring the Koi Oil to Lamplighter Ember.', marker: 'lamplighter_ember', objectives: [{ kind: 'talk', npc: 'lamplighter_ember', node: 'q2_done' }] },
    ],
    rewards: [{ xp: 160 }, { currency: 40 }],
  },
  q_maple_stalked_path: {
    id: 'q_maple_stalked_path', title: 'The Stalked Path', giver: 'lamplighter_ember', kind: 'main',
    prereq: [done('q_maple_koi_oil')],
    steps: [
      {
        id: 'stairs', text: 'Light the 3 lanterns on the stairs up to the pagoda.', marker: 'maple_stair_lantern_1',
        objectives: [1, 2, 3].map((n) => ({ kind: 'interact' as const, object: `maple_stair_lantern_${n}`, label: `Stair lantern ${n}` })),
        onComplete: [{ spawnUnique: 'shadow_in_bamboo' }],
      },
      { id: 'key', text: 'Take the Temple Key back from the Shadow-in-the-Bamboo.', marker: 'maple_shadow_grove', objectives: [{ kind: 'collect', item: 'itm_temple_key', count: 1 }] },
      { id: 'report', text: 'Show Lamplighter Ember the Temple Key.', marker: 'lamplighter_ember', objectives: [{ kind: 'talk', npc: 'lamplighter_ember', node: 'q3_done' }] },
    ],
    rewards: [{ xp: 280 }, { currency: 60 }],
  },
  q_maple_pagoda_flame: {
    id: 'q_maple_pagoda_flame', title: 'The Pagoda Flame', giver: 'keeper_juniper', kind: 'main',
    prereq: [done('q_maple_stalked_path')],
    steps: [
      {
        id: 'climb', text: 'Go to the great lantern on the pagoda terrace.', marker: 'maple_pagoda_court',
        objectives: [{ kind: 'reach', trigger: 'maple_pagoda_court', label: 'The great lantern' }],
        onComplete: [{ spawnUnique: 'wick_eater' }],
      },
      { id: 'wick', text: 'Take the Ember Wick from the Wick-Eater. It swallows light, so stay near the lit lanterns.', marker: 'maple_pagoda_court', objectives: [{ kind: 'collect', item: 'itm_ember_wick', count: 1 }] },
      { id: 'light', text: 'Set the Ember Wick in the great lantern.', marker: 'maple_great_lantern', objectives: [{ kind: 'interact', object: 'maple_great_lantern' }] },
    ],
    rewards: [{ xp: 450 }, { currency: 90 }],
  },
  q_maple_light_kept_out: {
    id: 'q_maple_light_kept_out', title: 'What the Light Kept Out', giver: 'keeper_juniper', kind: 'main',
    prereq: [done('q_maple_pagoda_flame')],
    steps: [
      { id: 'altar', text: 'Open the scroll case on the temple altar with the Temple Key.', marker: 'maple_scroll_altar', objectives: [{ kind: 'interact', object: 'maple_scroll_altar' }] },
      { id: 'report', text: 'Tell Keeper Juniper what the scroll says.', marker: 'keeper_juniper', objectives: [{ kind: 'talk', npc: 'keeper_juniper', node: 'q5_done' }] },
    ],
    // The Verse of Embers opens the Trial of Embers in Pacha, so the flag is set here and not only by the dialogue.
    rewards: [{ xp: 550 }, { currency: 150 }, { give: 'itm_lamplighters_hood' }, { setFlag: 'verse.embers' }],
  },
  q_maple_bonsai_bamboo: {
    id: 'q_maple_bonsai_bamboo', title: "Bonsai's Bamboo", giver: 'gardener_bonsai', kind: 'side',
    steps: [
      {
        id: 'shoots', text: "Pick 6 bamboo shoots inside the Stalkers' grove.", marker: 'maple_bamboo_shoot_1',
        objectives: [1, 2, 3, 4, 5, 6].map((n) => ({ kind: 'interact' as const, object: `maple_bamboo_shoot_${n}`, label: `Bamboo shoot ${n}` })),
      },
      { id: 'report', text: 'Bring the shoots to Gardener Bonsai.', marker: 'gardener_bonsai', objectives: [{ kind: 'talk', npc: 'gardener_bonsai', node: 'done' }] },
    ],
    rewards: [{ give: 'itm_bamboo_pie' }, { xp: 140 }, { currency: 40 }],
  },
  q_maple_still_mind: {
    id: 'q_maple_still_mind', title: 'The Still Mind', giver: 'master_still', kind: 'side',
    steps: [
      {
        id: 'lesson', text: 'Learn from the Shrine Lion: parry 3 swipes and perfect-dodge 5 times.', marker: 'maple_lion_court',
        objectives: [
          { kind: 'feat', feat: 'parry', count: 3, against: 'shrine_lion' },
          { kind: 'feat', feat: 'perfectDodge', count: 5, against: 'shrine_lion' },
        ],
        onComplete: [{ spawnUnique: 'shrine_lion' }],
      },
      { id: 'pearl', text: "Take the Lion's Pearl from the Shrine Lion.", marker: 'maple_lion_court', objectives: [{ kind: 'collect', item: 'itm_lions_pearl', count: 1 }] },
      { id: 'report', text: "Show Master Still the Lion's Pearl.", marker: 'master_still', objectives: [{ kind: 'talk', npc: 'master_still', node: 'done' }] },
    ],
    rewards: [{ give: 'itm_still_mind_charm' }, { xp: 380 }, { currency: 80 }],
  },
};

/** Each quest's log clue, for the quests that award an item (merged into quests.ts's QUEST_CLUES). */
export const MAPLE_QUEST_CLUES: Record<string, string> = {
  q_maple_light_kept_out: 'A hood warmed by the lanterns waits for whoever lights them all.',
  q_maple_bonsai_bamboo: 'Small, neat and well kept: a pie for one who picks without bending.',
  q_maple_still_mind: 'A stone that sat beside a monk for forty winters, for one who stays calm.',
};

// ---- Dialogue: the approved draft (docs/dialogue-drafts/maple.md), as written. ----

const keeper_juniper: DialogueGraph = {
  id: 'keeper_juniper',
  entry: [
    { if: [{ quest: 'q_maple_light_kept_out', status: 'active', step: 1 }], node: 'q5_done' },
    { if: [{ quest: 'q_maple_light_kept_out', status: 'active' }], node: 'q5_busy' },
    { if: [{ quest: 'q_maple_light_kept_out', status: 'complete' }], node: 'after' },
    { if: [{ questDone: 'q_maple_pagoda_flame' }, { quest: 'q_maple_light_kept_out', status: 'available' }], node: 'q5_offer' },
    { if: [{ quest: 'q_maple_pagoda_flame', status: 'active', step: 2 }], node: 'q4_wick' },
    { if: [{ quest: 'q_maple_pagoda_flame', status: 'active' }], node: 'q4_busy' },
    { if: [{ questDone: 'q_maple_stalked_path' }, { quest: 'q_maple_pagoda_flame', status: 'available' }], node: 'q4_offer' },
    { if: [{ quest: 'q_maple_dark_terrace', status: 'active', step: 1 }], node: 'q1_done' },
    { if: [{ quest: 'q_maple_dark_terrace', status: 'active' }], node: 'q1_busy' },
    { if: [{ quest: 'q_maple_dark_terrace', status: 'complete' }], node: 'between' },
    { node: 'q1_offer' },
  ],
  nodes: {
    q1_offer: {
      speaker: 'Keeper Juniper',
      text: 'The terrace lanterns have burned since before the temple had a roof. Now the moths are snuffing them out, one by one.',
      next: 'q1_offer2',
    },
    q1_offer2: {
      speaker: 'Keeper Juniper',
      text: 'Nobody remembers why we keep them lit. Tradition is a very old kind of reason. Will you relight five on the lower terrace?',
      choices: [
        { text: 'I will light them.', do: [{ startQuest: 'q_maple_dark_terrace' }] },
        { text: 'Not just yet.' },
      ],
    },
    q1_busy: {
      speaker: 'Keeper Juniper',
      text: 'Five lanterns on the lower terrace. The moths dive at anyone carrying light, so carry it bravely.',
    },
    q1_done: {
      speaker: 'Keeper Juniper',
      text: 'Five flames, and they are staying lit. The terrace looks like itself again. Thank you.',
      next: 'q1_done2',
    },
    q1_done2: {
      speaker: 'Keeper Juniper',
      text: 'Ember is by the east pond. We are short of lamp oil, and the koi are sitting on what is left.',
      do: [{ setFlag: 'dialogue.q_maple_dark_terrace.done' }],
    },
    between: {
      speaker: 'Keeper Juniper',
      text: 'Ember will know the way. Mind the koi, though. They are prettier than they are friendly.',
    },
    q4_offer: {
      speaker: 'Keeper Juniper',
      text: 'The Stalker is beaten, and the stairs are lit. Now the great lantern on the pagoda terrace. Its flame went out first.',
      next: 'q4_offer2',
    },
    q4_offer2: {
      speaker: 'Keeper Juniper',
      text: 'A moth queen sleeps up there, fat on every light she has swallowed. Take the Ember Wick from her. It will relight the great lantern.',
      choices: [
        { text: 'I will go up.', do: [{ startQuest: 'q_maple_pagoda_flame' }] },
        { text: 'Let me rest first.' },
      ],
    },
    q4_busy: {
      speaker: 'Keeper Juniper',
      text: 'The great lantern is on the pagoda terrace. The queen swallows light, so stay near whatever is still lit.',
    },
    q4_wick: {
      speaker: 'Keeper Juniper',
      text: 'You have the Ember Wick! Do not let it go out on the walk. Set it in the great lantern, and the pagoda is ours again.',
    },
    q5_offer: {
      speaker: 'Keeper Juniper',
      text: 'The great lantern burns! I could see it from the gate. I have never seen it lit, and I have kept this temple for forty years.',
      next: 'q5_offer2',
    },
    q5_offer2: {
      speaker: 'Keeper Juniper',
      text: 'The scroll case in the temple has no key I know of. Perhaps the Stalker kept it for a reason. Try the Temple Key.',
      choices: [
        { text: 'I will open it.', do: [{ startQuest: 'q_maple_light_kept_out' }] },
        { text: 'In a moment.' },
      ],
    },
    q5_busy: {
      speaker: 'Keeper Juniper',
      text: 'The scroll altar is inside the temple. Use the Temple Key, and be gentle. The paper is older than the village.',
    },
    q5_done: {
      speaker: 'Keeper Juniper',
      text: 'So that is why. The lanterns were never for us. They keep the light of another world out of this one, a world that burns bright and wild.',
      next: 'q5_done2',
    },
    q5_done2: {
      speaker: 'Keeper Juniper',
      text: 'And here is the verse. The Verse of Embers. Listen. Light one lamp and light them all, the long night leans against the wall.',
      next: 'q5_done3',
    },
    q5_done3: {
      speaker: 'Keeper Juniper',
      text: 'Hold the flame and hold the door. What is lit is lit once more. Take it, Sproto. Where it opens, I think it is warm.',
      do: [{ setFlag: 'dialogue.q_maple_light_kept_out.done' }, { setFlag: 'verse.embers' }],
    },
    after: {
      speaker: 'Keeper Juniper',
      text: 'The lanterns burn all night, and the moths have gone back to being moths. Sit a while. The pagoda is lovely lit.',
    },
  },
};

const lamplighter_ember: DialogueGraph = {
  id: 'lamplighter_ember',
  entry: [
    { if: [{ quest: 'q_maple_stalked_path', status: 'active', step: 2 }], node: 'q3_done' },
    { if: [{ quest: 'q_maple_stalked_path', status: 'active', step: 1 }], node: 'q3_busy_key' },
    { if: [{ quest: 'q_maple_stalked_path', status: 'active' }], node: 'q3_busy_climb' },
    { if: [{ quest: 'q_maple_stalked_path', status: 'complete' }], node: 'after' },
    { if: [{ questDone: 'q_maple_koi_oil' }, { quest: 'q_maple_stalked_path', status: 'available' }], node: 'q3_offer' },
    { if: [{ quest: 'q_maple_koi_oil', status: 'active', step: 1 }], node: 'q2_done' },
    { if: [{ quest: 'q_maple_koi_oil', status: 'active' }], node: 'q2_busy' },
    { if: [{ questDone: 'q_maple_dark_terrace' }, { quest: 'q_maple_koi_oil', status: 'available' }], node: 'q2_offer' },
    { node: 'early' },
  ],
  nodes: {
    early: {
      speaker: 'Lamplighter Ember',
      text: 'Hello! Sorry, soot. Keeper Juniper wants the lower terrace lit first. Do that, then come find me. I have oil to hunt.',
    },
    q2_offer: {
      speaker: 'Lamplighter Ember',
      text: 'The terrace is lit! Mostly lit. We are nearly out of oil, and the best jar is in the koi-keeper\'s chest by the east pond.',
      next: 'q2_offer2',
    },
    q2_offer2: {
      speaker: 'Lamplighter Ember',
      text: 'The stone koi float over it, shooting slow beams. They never hurry. It is quite rude, really. Can you fetch the oil?',
      choices: [
        { text: 'Leave the koi to me.', do: [{ startQuest: 'q_maple_koi_oil' }] },
        { text: 'Give me a moment.' },
      ],
    },
    q2_busy: {
      speaker: 'Lamplighter Ember',
      text: 'The chest is on the east pond bank. Watch the beams. They are slow, but there are a lot of them.',
    },
    q2_done: {
      speaker: 'Lamplighter Ember',
      text: 'Koi Oil! It glows! Look, it is glowing in the jar. I did not know oil could look pleased with itself.',
      next: 'q2_done2',
    },
    q2_done2: {
      speaker: 'Lamplighter Ember',
      text: 'Now we can light the stair lanterns. Come and see me when you are ready for the climb.',
      do: [{ setFlag: 'dialogue.q_maple_koi_oil.done' }],
    },
    q3_offer: {
      speaker: 'Lamplighter Ember',
      text: 'Three lanterns on the climb to the pagoda, and the bamboo grove crowds the whole path. Something tall lives in there.',
      next: 'q3_offer2',
    },
    q3_offer2: {
      speaker: 'Lamplighter Ember',
      text: 'You will hear it before you see it. Light the three, and it will come for the light. It carries a temple key on a cord.',
      choices: [
        { text: 'I will light the stairs.', do: [{ startQuest: 'q_maple_stalked_path' }] },
        { text: 'Not yet.' },
      ],
    },
    q3_busy_climb: {
      speaker: 'Lamplighter Ember',
      text: 'Three lanterns up the stairs. If the bamboo goes quiet, that is when to worry.',
    },
    q3_busy_key: {
      speaker: 'Lamplighter Ember',
      text: 'It ran off with the key, did it? Rude. It will lunge between the stems. Listen for it, then dodge.',
    },
    q3_done: {
      speaker: 'Lamplighter Ember',
      text: 'The Temple Key! You took it from the Shadow itself! I only ever lit lamps, and I was scared of the bamboo anyway.',
      next: 'q3_done2',
    },
    q3_done2: {
      speaker: 'Lamplighter Ember',
      text: 'Take it to Keeper Juniper. The pagoda lantern is next. I will be right behind you. A little way behind. With oil.',
      do: [{ setFlag: 'dialogue.q_maple_stalked_path.done' }],
    },
    after: {
      speaker: 'Lamplighter Ember',
      text: 'Every stair lantern is lit and I did not lose a single one. Well. One. But I found it again.',
    },
  },
};

const gardener_bonsai: DialogueGraph = {
  id: 'gardener_bonsai',
  entry: [
    { if: [{ quest: 'q_maple_bonsai_bamboo', status: 'active', step: 1 }], node: 'done' },
    { if: [{ quest: 'q_maple_bonsai_bamboo', status: 'active' }], node: 'busy' },
    { if: [{ quest: 'q_maple_bonsai_bamboo', status: 'complete' }], node: 'after' },
    { node: 'offer' },
  ],
  nodes: {
    offer: {
      speaker: 'Gardener Bonsai',
      text: 'Farmer Broccoli is my cousin. She grows things big. I grow them right. Small, and well kept, and not eaten by Stalkers.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Gardener Bonsai',
      text: 'Six fresh bamboo shoots are coming up inside the Stalkers\' grove. I need them for a pie. Careful, they are watched.',
      choices: [
        { text: 'Six shoots, then.', do: [{ startQuest: 'q_maple_bonsai_bamboo' }] },
        { text: 'Another time.' },
      ],
    },
    busy: {
      speaker: 'Gardener Bonsai',
      text: 'Six shoots, deep in the grove. Pick them at the base. And do not step on the little ones.',
    },
    done: {
      speaker: 'Gardener Bonsai',
      text: 'Six! And not one bent. Cousin Broccoli would have brought twelve and called it a harvest. I prefer six.',
      next: 'done2',
    },
    done2: {
      speaker: 'Gardener Bonsai',
      text: 'Here, a bamboo pie. It heals a little better than the plain kind. I prune the crust myself.',
      do: [{ setFlag: 'dialogue.q_maple_bonsai_bamboo.done' }],
    },
    after: {
      speaker: 'Gardener Bonsai',
      text: 'The shoots are coming up neatly. Tell my cousin I said hello. Tell her nothing else.',
    },
  },
};

const master_still: DialogueGraph = {
  id: 'master_still',
  entry: [
    { if: [{ quest: 'q_maple_still_mind', status: 'active', step: 2 }], node: 'done' },
    { if: [{ quest: 'q_maple_still_mind', status: 'active', step: 1 }], node: 'busy_pearl' },
    { if: [{ quest: 'q_maple_still_mind', status: 'active' }], node: 'busy_lesson' },
    { if: [{ quest: 'q_maple_still_mind', status: 'complete' }], node: 'after' },
    { node: 'offer' },
  ],
  nodes: {
    offer: {
      speaker: 'Master Still',
      text: '...You move a great deal. Hm. The lion in the shrine court moves very little. It would make a good teacher.',
      next: 'offer2',
    },
    offer2: {
      speaker: 'Master Still',
      text: 'Turn three of its swipes aside. Slip five more by a hair. When you are calm enough, it will give up its pearl.',
      choices: [
        { text: 'I will learn from it.', do: [{ startQuest: 'q_maple_still_mind' }] },
        { text: 'I am not calm enough.' },
      ],
    },
    busy_lesson: {
      speaker: 'Master Still',
      text: 'Three parries. Five dodges, close ones. Do not strike first. Let the lion finish its thought.',
    },
    busy_pearl: {
      speaker: 'Master Still',
      text: 'The lesson is done. Now the pearl. Breathe out before you step in. It still wants to be held.',
    },
    done: {
      speaker: 'Master Still',
      text: 'You are quieter than you were. A little. Hm. Take this charm. It is a stone I sat beside for forty winters.',
      next: 'done2',
    },
    done2: {
      speaker: 'Master Still',
      text: 'It will not make you still. It will remind you that you can be. And rolling costs less stamina. That helps too.',
      do: [{ setFlag: 'dialogue.q_maple_still_mind.done' }],
    },
    after: {
      speaker: 'Master Still',
      text: '...Hm. You came back. Good. Sit. Say nothing. It is the hardest lesson, and I am still learning it.',
    },
  },
};

export const MAPLE_DIALOGUE: Record<string, DialogueGraph> = { keeper_juniper, lamplighter_ember, gardener_bonsai, master_still };

// ---- Drops: the three bosses always drop their quest item (the camp comes back when you rest, so a lost one is never lost for good). ----

export const MAPLE_DROPS: Record<string, DropTable> = {
  lantern_moth: { sprouts: [4, 8], heartChance: 0.15 },
  bamboo_stalker: { sprouts: [6, 10], heartChance: 0.15 },
  stone_koi: { sprouts: [7, 12], heartChance: 0.2 },
  shadow_in_bamboo: { sprouts: [60, 90], heartChance: 1, items: [{ item: 'itm_temple_key', chance: 1 }] },
  wick_eater: { sprouts: [80, 120], heartChance: 1, items: [{ item: 'itm_ember_wick', chance: 1 }] },
  shrine_lion: { sprouts: [90, 130], heartChance: 1, items: [{ item: 'itm_lions_pearl', chance: 1 }] },
};

// ---- Placements, in world metres on the Maple Terraces (world-src/zen; ground y is a first guess, the sim settles it). ----

/** A ring of `n` members `r` m from the centre. */
const ring = (def: string, n: number, r: number, from = 0): { def: string; at: [number, number]; yaw: number }[] =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    return { def, at: [Math.round(Math.sin(a) * r * 10) / 10, Math.round(Math.cos(a) * r * 10) / 10] as [number, number], yaw: a };
  });

const T = 25, G = 31, P = 37, E = 33;
const at = (id: string, x: number, y: number, z: number, yaw = 0) => ({ id, pos: [x, y, z] as [number, number, number], yaw });

export const MAPLE_REGION: Partial<RegionContent> = {
  npcs: [
    { ...at('keeper_juniper', 252, G, 992, Math.PI), npc: 'keeper_juniper' },
    // "By the east pond": the east bank of the garden's koi pond.
    { ...at('lamplighter_ember', 236, G, 946, -Math.PI / 2), npc: 'lamplighter_ember' },
    { ...at('gardener_bonsai', 203, G, 1020, Math.PI / 2), npc: 'gardener_bonsai' },
    { ...at('master_still', 405, E, 1163, Math.PI / 2), npc: 'master_still' },
  ],
  chests: [
    { ...at('maple_koi_chest', 223, G, 972, -Math.PI / 2), chest: { id: 'maple_koi_chest', items: [{ item: 'itm_koi_oil', count: 1 }], sprouts: 20 } },
  ],
  objects: [
    // The five lower-terrace lanterns stand on the zen_lantern props.
    at('maple_lantern_1', 241, T, 887), at('maple_lantern_2', 263, T, 887), at('maple_lantern_3', 246, T, 896),
    at('maple_lantern_4', 258, T, 896), at('maple_lantern_5', 263.5, G, 927),
    // The climb to the pagoda.
    at('maple_stair_lantern_1', 278.6, 32, 1008), at('maple_stair_lantern_2', 289.4, 33, 1012), at('maple_stair_lantern_3', 278.6, 35, 1016),
    at('maple_great_lantern', 264, P, 1040),
    at('maple_scroll_altar', 246, G, 997.5, Math.PI),
    // Inside the Stalkers' grove, west of the bamboo fence.
    at('maple_bamboo_shoot_1', 178, 30, 940), at('maple_bamboo_shoot_2', 165, 30, 975), at('maple_bamboo_shoot_3', 150, 30, 1010),
    at('maple_bamboo_shoot_4', 185, 30, 1050), at('maple_bamboo_shoot_5', 138, 30, 950), at('maple_bamboo_shoot_6', 142, 30, 1040),
  ],
  camps: [
    { id: 'maple_terrace_moths', pos: [223, T, 893], members: ring('lantern_moth', 3, 3.5) },
    { id: 'maple_koi_pond', pos: [213, G, 960], members: ring('stone_koi', 3, 4.5, 0.5) },
    { id: 'maple_grove_north', pos: [155, 30, 935], members: ring('bamboo_stalker', 4, 4) },
    { id: 'maple_shadow_grove', pos: [135, 30, 1000], members: [{ def: 'shadow_in_bamboo', at: [0, 0], yaw: Math.PI / 2 }] },
    { id: 'maple_grove_south', pos: [155, 30, 1062], members: ring('bamboo_stalker', 3, 4, 1.6) },
    { id: 'maple_wick_court', pos: [262, P, 1049], members: [{ def: 'wick_eater', at: [0, 0], yaw: Math.PI }, ...ring('lantern_moth', 2, 6, 0.4)] },
    { id: 'maple_lion_court', pos: [385, E, 1168], members: [{ def: 'shrine_lion', at: [0, 0], yaw: Math.PI }] },
  ],
  triggers: [
    { id: 'maple_pagoda_court', pos: [264, P, 1040], radius: 9, halfHeight: 4 },
    { id: 'maple_shadow_grove', pos: [135, 30, 1000], radius: 14 },
    { id: 'maple_lion_court', pos: [385, E, 1168], radius: 14 },
  ],
};
