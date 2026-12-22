/**
 * Bellmere: "The Silent Bell" (expansion plan §5.1, §10.3), levels 4 to 9. Pure data, and only
 * `import type` from the registries, so it never takes part in an import cycle.
 *
 * Every fight is for an item (the Bell Clapper, the Silver Wing, Mortar's Keystone, Pip's Purse),
 * never a kill count. The three bosses are camp members that come back when the player rests, so a
 * boss felled early can never leave a quest without its item (they are not `unique`).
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

const NEUTRAL = { burn: 'normal', chill: 'normal', shock: 'normal' } as const;
const PLAIN = { physical: 'normal', arcane: 'normal' } as const;

const move = (m: Omit<EnemyMoveDef, 'trackUntil' | 'hitstop'> & { trackUntil?: number; hitstop?: number }): EnemyMoveDef => ({ trackUntil: 0.6, hitstop: 4, ...m });

export const BELL_ENEMIES: Record<string, EnemyDef> = {
  // A pair of these swoop in and take a purse's worth; the Sprouts come back when it dies.
  pilfer_jay: {
    id: 'pilfer_jay', name: 'Pilfer Jay', model: 'placeholder', placeholder: { shape: 'floater', color: 0x3f7fd8 },
    xp: 14, hp: 60, poise: 18, elite: false, body: { radius: 0.35, height: 0.8 }, hover: 1.3,
    defense: { physical: 0, arcane: 0 }, profile: { damage: PLAIN, status: { ...NEUTRAL, shock: 'weak' } },
    level: 4, moveSpeed: 5.2, turnRate: Math.PI * 1.8, staggerTicks: 45, aggroRange: 18, leashRange: 32, respawnTicks: 300, usesTokens: true,
    moves: [
      move({ id: 'peck', windup: 16, active: 5, recovery: 20, damage: 8, kind: 'physical', poise: 8, hitbox: { forward: 0.7, up: 0.8, radius: 0.5 }, range: 1.4, weight: 3, cooldown: 0, token: { pool: 'melee', cost: 1 } }),
      move({ id: 'swoop', windup: 26, active: 14, recovery: 28, damage: 12, kind: 'physical', poise: 12, hitbox: { forward: 0.6, up: 0.6, radius: 0.7 }, range: 7, minRange: 3, weight: 1.5, cooldown: 200, trackUntil: 0.8, decal: 'circle', leap: { distance: 6 }, token: { pool: 'melee', cost: 1 } }),
    ],
  },
  jay_matriarch: {
    id: 'jay_matriarch', name: 'Jay Matriarch', model: 'placeholder', placeholder: { shape: 'floater', color: 0x2a5fb0, glow: 0x6a4a10, scale: 1.4, boss: true },
    xp: 150, hp: 520, poise: 90, elite: true, body: { radius: 0.9, height: 1.95 }, hover: 1.4,
    defense: { physical: 2, arcane: 0 }, profile: { damage: PLAIN, status: { ...NEUTRAL, shock: 'weak' } },
    level: 5, moveSpeed: 4.2, turnRate: Math.PI * 1.1, staggerTicks: 70, aggroRange: 22, leashRange: 36, respawnTicks: 600, usesTokens: true,
    // She calls the flock: a bell, and the Pilfer Jays dive at once.
    adds: { below: 0.6, def: 'pilfer_jay', count: 3, cue: 'bell' },
    moves: [
      move({ id: 'rake', windup: 24, active: 6, recovery: 26, damage: 18, kind: 'physical', poise: 20, hitbox: { forward: 1.5, up: 1.0, radius: 1.0 }, range: 2.8, weight: 3, cooldown: 0, token: { pool: 'melee', cost: 1 } }),
      move({ id: 'dive', windup: 34, active: 16, recovery: 32, damage: 24, kind: 'physical', poise: 26, hitbox: { forward: 0.8, up: 0.6, radius: 1.1 }, range: 9, minRange: 4, weight: 1.5, cooldown: 180, trackUntil: 0.8, decal: 'circle', leap: { distance: 8 }, hyperArmor: true, token: { pool: 'melee', cost: 2 } }),
    ],
  },
  canal_lurker: {
    id: 'canal_lurker', name: 'Canal Lurker', model: 'placeholder', placeholder: { shape: 'serpent', color: 0x1f4a35 },
    xp: 24, hp: 110, poise: 34, elite: false, body: { radius: 0.5, height: 1.0 },
    defense: { physical: 1, arcane: 0 }, profile: { damage: PLAIN, status: { burn: 'normal', chill: 'resist', shock: 'weak' } },
    level: 5, moveSpeed: 3.4, turnRate: Math.PI * 1.3, staggerTicks: 55, aggroRange: 16, leashRange: 28, respawnTicks: 300, usesTokens: true,
    moves: [
      move({ id: 'bite', windup: 22, active: 6, recovery: 26, damage: 16, kind: 'physical', poise: 14, hitbox: { forward: 1.3, up: 0.6, radius: 0.8 }, range: 2.2, weight: 3, cooldown: 0, token: { pool: 'melee', cost: 1 } }),
      move({ id: 'tail_sweep', windup: 30, active: 6, recovery: 32, damage: 18, kind: 'physical', poise: 20, hitbox: { forward: 0, up: 0.4, radius: 0 }, range: 5, minRange: 0, weight: 1.5, cooldown: 140, trackUntil: 0, decal: 'circle', area: { radius: 2.6 }, token: { pool: 'melee', cost: 1 } }),
    ],
  },
  // Slow, blocky and heavy: its slam cannot be blocked, only dodged.
  cobblewalker: {
    id: 'cobblewalker', name: 'Cobblewalker', model: 'placeholder', placeholder: { shape: 'biped', color: 0x77797c },
    xp: 40, hp: 190, poise: 60, elite: false, body: { radius: 0.7, height: 2.0 },
    defense: { physical: 2, arcane: 0 }, profile: { damage: { physical: 'resist', arcane: 'weak' }, status: NEUTRAL },
    level: 6, moveSpeed: 2.2, turnRate: Math.PI * 0.8, staggerTicks: 70, aggroRange: 16, leashRange: 30, respawnTicks: 420, usesTokens: true,
    moves: [
      move({ id: 'slam', windup: 40, active: 6, recovery: 40, damage: 28, kind: 'physical', poise: 30, hitbox: { forward: 1.8, up: 0.4, radius: 1.5 }, range: 3.0, weight: 3, cooldown: 80, unblockable: true, knockback: 2, hyperArmor: true, trackUntil: 0.5, decal: 'jagged', hitstop: 7, token: { pool: 'melee', cost: 2 } }),
      move({ id: 'shove', windup: 24, active: 6, recovery: 28, damage: 14, kind: 'physical', poise: 16, hitbox: { forward: 1.4, up: 1.0, radius: 0.9 }, range: 2.2, weight: 1.5, cooldown: 0, token: { pool: 'melee', cost: 1 } }),
    ],
  },
  old_mortar: {
    id: 'old_mortar', name: 'Old Mortar', model: 'placeholder', placeholder: { shape: 'biped', color: 0x5e5a52, scale: 1.3, boss: true },
    xp: 320, hp: 1000, poise: 140, elite: true, body: { radius: 1.1, height: 3.4 },
    defense: { physical: 4, arcane: 0 }, profile: { damage: { physical: 'resist', arcane: 'weak' }, status: NEUTRAL },
    level: 8, moveSpeed: 2.6, turnRate: Math.PI * 0.7, staggerTicks: 80, aggroRange: 22, leashRange: 38, respawnTicks: 900, usesTokens: true,
    moves: [
      move({ id: 'haymaker', windup: 34, active: 6, recovery: 30, damage: 32, kind: 'physical', poise: 28, hitbox: { forward: 2.4, up: 1.6, radius: 1.4 }, range: 3.8, weight: 2.5, cooldown: 40, hyperArmor: true, hitstop: 6, token: { pool: 'melee', cost: 1 } }),
      // The slam that leaves rubble behind to hide behind.
      move({ id: 'wall_slam', windup: 48, active: 8, recovery: 46, damage: 44, kind: 'physical', poise: 40, hitbox: { forward: 0, up: 0.4, radius: 0 }, range: 11, minRange: 3, weight: 1.5, cooldown: 240, unblockable: true, hyperArmor: true, trackUntil: 0, decal: 'jagged', area: { radius: 4 }, hitstop: 9, token: { pool: 'melee', cost: 2 } }),
    ],
  },
  hush_moth: {
    id: 'hush_moth', name: 'Hush Moth', model: 'placeholder', placeholder: { shape: 'swarmMote', color: 0x8a82a8, dream: true },
    xp: 20, hp: 45, poise: 12, elite: false, body: { radius: 0.3, height: 0.7 }, hover: 1.2,
    defense: { physical: 0, arcane: 0 }, profile: { damage: PLAIN, status: { ...NEUTRAL, burn: 'weak' } },
    level: 8, moveSpeed: 4.6, turnRate: Math.PI * 1.8, staggerTicks: 40, aggroRange: 18, leashRange: 30, respawnTicks: 300, usesTokens: true,
    moves: [
      move({ id: 'flutter', windup: 14, active: 5, recovery: 22, damage: 10, kind: 'arcane', poise: 6, hitbox: { forward: 0.6, up: 0.9, radius: 0.5 }, range: 1.3, weight: 3, cooldown: 0, token: { pool: 'melee', cost: 1 } }),
    ],
  },
  hush_queen: {
    id: 'hush_queen', name: 'The Hush Queen', model: 'placeholder', placeholder: { shape: 'floater', color: 0x6c6490, glow: 0x302850, scale: 1.5, dream: true, boss: true },
    xp: 500, hp: 1150, poise: 110, elite: true, body: { radius: 1.1, height: 2.2 }, hover: 1.6,
    defense: { physical: 0, arcane: 2 }, profile: { damage: PLAIN, status: { ...NEUTRAL, burn: 'weak' } },
    level: 9, moveSpeed: 3.4, turnRate: Math.PI * 0.9, staggerTicks: 80, aggroRange: 24, leashRange: 40, respawnTicks: 900, usesTokens: true,
    // Silent waves of moths.
    adds: { below: 0.6, def: 'hush_moth', count: 4, cue: 'bell' },
    moves: [
      move({ id: 'wing_beat', windup: 28, active: 6, recovery: 30, damage: 24, kind: 'arcane', poise: 24, hitbox: { forward: 2.0, up: 1.2, radius: 1.6 }, range: 3.4, weight: 3, cooldown: 30, token: { pool: 'melee', cost: 1 } }),
      move({ id: 'hush_wave', windup: 44, active: 6, recovery: 40, damage: 30, kind: 'arcane', poise: 30, hitbox: { forward: 0, up: 0.5, radius: 0 }, range: 12, minRange: 3, weight: 1.5, cooldown: 220, unblockable: true, trackUntil: 0, decal: 'circle', area: { radius: 4 }, token: { pool: 'melee', cost: 2 } }),
    ],
  },
};

/** Each enemy's element (null is neutral); every id in BELL_ENEMIES needs one. Weak to shock reads as air or water. */
export const BELL_ELEMENTS: Record<string, SpellElement | null> = {
  pilfer_jay: 'air', jay_matriarch: 'air', canal_lurker: 'water', cobblewalker: 'earth', old_mortar: 'earth', hush_moth: 'nature', hush_queen: 'nature',
};
/** Each elite and boss's size multiple (merged into enemyScale.ts's ENEMY_SIZES); every one needs an entry. */
export const BELL_SIZES: Record<string, number> = { jay_matriarch: 1.5, old_mortar: 1.5, hush_queen: 1.5 };
/** Each fighter's AI style, named by an existing AI_STYLES key such as 'grunt_vet' or 'slinger' (merged in aiStyles.ts). */
export const BELL_AI_STYLES: Record<string, string> = {
  pilfer_jay: 'grunt_vet', jay_matriarch: 'gatekeeper', canal_lurker: 'grunt_vet', cobblewalker: 'brute', old_mortar: 'gatekeeper', hush_moth: 'grunt', hush_queen: 'gatekeeper',
};

const BODY = { radius: 0.4, height: 1.8 };
export const BELL_NPCS: Record<string, NpcDef> = {
  mayor_gilda: { id: 'mayor_gilda', name: 'Mayor Gilda Pepe', model: 'npc_mayor_gilda', dialogue: 'mayor_gilda', body: BODY },
  pip: { id: 'pip', name: 'Pip', model: 'npc_pip', dialogue: 'pip', body: { radius: 0.3, height: 1.3 } },
  wren: { id: 'wren', name: 'Harbourmistress Wren', model: 'npc_wren', dialogue: 'wren', body: BODY },
  old_tolly: { id: 'old_tolly', name: 'Old Tolly', model: 'npc_old_tolly', dialogue: 'old_tolly', body: { radius: 0.45, height: 1.7 } },
  sergeant_brass: { id: 'sergeant_brass', name: 'Sergeant Brass', model: 'npc_sergeant_brass', dialogue: 'sergeant_brass', body: { radius: 0.45, height: 1.9 } },
};

export const BELL_ITEMS: Record<string, ItemDef> = {
  itm_bell_clapper: { id: 'itm_bell_clapper', name: 'Bell Clapper', kind: 'quest', rarity: 'rare', blurb: 'Heavy, scratched, and cracked once.' },
  itm_bell_bronze: { id: 'itm_bell_bronze', name: 'Bell Bronze', kind: 'quest', rarity: 'common', blurb: 'Barnacled bronze from the canal.', stacks: true },
  itm_cobble_heart: { id: 'itm_cobble_heart', name: 'Cobble Heart', kind: 'quest', rarity: 'rare', blurb: 'A warm red stone that holds heat.' },
  itm_silver_wing: { id: 'itm_silver_wing', name: 'Silver Wing', kind: 'quest', rarity: 'epic', blurb: 'A moth wing that makes a bell ring true.' },
  itm_stolen_purse: { id: 'itm_stolen_purse', name: "Pip's Purse", kind: 'quest', rarity: 'common', blurb: 'Blue, with a little bell stitched on it.' },
  itm_mortars_keystone: { id: 'itm_mortars_keystone', name: "Mortar's Keystone", kind: 'quest', rarity: 'rare', blurb: 'A carved keystone from the keep gate arch.' },
  itm_verse_of_bells: { id: 'itm_verse_of_bells', name: 'Verse of Bells', kind: 'quest', rarity: 'epic', blurb: 'A bronze rubbing of the inscription in the old bell.' },
  // The spec says woven spells cost 10% less; no charm field does that yet, so it is woven damage for now,
  // no less than the Scholar's Knot most players already wear (QA BOSS-Q04).
  itm_tollys_tuning_fork: { id: 'itm_tollys_tuning_fork', name: "Tolly's Tuning Fork", kind: 'charm', rarity: 'epic', blurb: 'A good fork. Woven spells hit 25% harder.', charm: { wovenBonus: 0.25 } },
  itm_keep_guard_robe: { id: 'itm_keep_guard_robe', name: 'Keep Guard Robe', kind: 'robe', rarity: 'rare', blurb: 'Keep Guard issue. It does not itch. Much.', robe: { physical: 10, arcane: 5, tint: 0x8a919a } },
  itm_pips_rooftop_map: { id: 'itm_pips_rooftop_map', name: "Pip's Rooftop Map", kind: 'quest', rarity: 'rare', blurb: "Bellmere's shrines, as seen from the roofs." },
};

export const BELL_OBJECTS: Record<string, ObjectDef> = {
  bell_frame: { id: 'bell_frame', name: 'Empty Bell Frame', verb: 'Look at', model: 'tome', effects: [{ setFlag: 'bellmere.frame_seen' }] },
  rubble_pile: { id: 'rubble_pile', name: 'Rubble Pile', verb: 'Search', model: 'tome', effects: [{ give: 'itm_cobble_heart' }] },
  foundry_bellows: {
    id: 'foundry_bellows', name: 'Foundry Bellows', verb: 'Light', model: 'lever', effects: [{ setFlag: 'bellmere.bellows_lit' }],
    requires: [{ hasItem: 'itm_cobble_heart' }], refusal: 'The fire is too cool. It needs a Cobble Heart.',
  },
  casting_mould: {
    id: 'casting_mould', name: 'Casting Mould', verb: 'Pour', model: 'tome', effects: [{ setFlag: 'bellmere.bell_cast' }],
    requires: [{ flag: 'bellmere.bellows_lit' }], refusal: 'The bronze is not hot yet.',
  },
  great_bell_new: { id: 'great_bell_new', name: 'The New Bell', verb: 'Strike', model: 'lever', effects: [{ setFlag: 'bellmere.bell_struck' }] },
  great_bell_true: {
    id: 'great_bell_true', name: 'The New Bell', verb: 'Ring', model: 'lever', effects: [{ setFlag: 'bellmere.bell_rung_true' }],
    requires: [{ quest: 'q_bellmere_ring_true', status: 'active', step: 2 }], refusal: 'It rings, but not true. Something is missing.',
  },
};

export const BELL_QUESTS: Record<string, QuestDef> = {
  q_bellmere_silent_bell: {
    id: 'q_bellmere_silent_bell', title: 'The Silent Bell', giver: 'mayor_gilda', kind: 'main',
    steps: [
      { id: 'tower', text: 'Climb the clock tower.', objectives: [{ kind: 'reach', trigger: 'bell_clock_tower', label: 'Clock tower' }], marker: 'bell_clock_tower' },
      { id: 'frame', text: 'Look at the empty bell frame.', objectives: [{ kind: 'interact', object: 'bell_frame' }], marker: 'bell_frame' },
      { id: 'pip', text: 'Talk to Pip about the birds he saw.', objectives: [{ kind: 'talk', npc: 'pip', node: 'saw_birds' }], marker: 'pip' },
    ],
    rewards: [{ xp: 120 }, { currency: 25 }],
  },
  q_bellmere_sticky_feathers: {
    id: 'q_bellmere_sticky_feathers', title: 'Sticky Feathers', giver: 'pip', kind: 'main',
    prereq: [{ quest: 'q_bellmere_silent_bell', status: 'complete' }],
    steps: [
      { id: 'roofs', text: 'Go up to the market rooftops.', objectives: [{ kind: 'reach', trigger: 'bell_market_rooftops', label: 'Market rooftops' }], marker: 'bell_market_rooftops', onComplete: [{ spawnUnique: 'jay_matriarch' }] },
      { id: 'clapper', text: 'Take the Bell Clapper from the Jay Matriarch.', objectives: [{ kind: 'collect', item: 'itm_bell_clapper', count: 1 }], marker: 'bell_market_rooftops' },
      { id: 'pip', text: 'Bring the clapper to Pip.', objectives: [{ kind: 'talk', npc: 'pip', node: 'clapper_back' }], marker: 'pip' },
    ],
    rewards: [{ xp: 250 }, { currency: 40 }],
  },
  q_bellmere_tide: {
    id: 'q_bellmere_tide', title: 'What the Tide Brought', giver: 'wren', kind: 'main',
    prereq: [{ quest: 'q_bellmere_sticky_feathers', status: 'complete' }],
    steps: [
      {
        id: 'crates', text: 'Open the three sunken crates on the canal steps (the Canal Lurkers guard them).',
        objectives: [
          { kind: 'interact', object: 'sunken_crate_1', label: 'Sunken crate' },
          { kind: 'interact', object: 'sunken_crate_2', label: 'Sunken crate' },
          { kind: 'interact', object: 'sunken_crate_3', label: 'Sunken crate' },
        ],
        marker: 'sunken_crate_2',
      },
      { id: 'tolly', text: 'Bring the Bell Bronze to Old Tolly.', objectives: [{ kind: 'talk', npc: 'old_tolly', node: 'bronze_in' }], marker: 'old_tolly' },
    ],
    rewards: [{ xp: 200 }, { currency: 40 }],
  },
  q_bellmere_recasting: {
    id: 'q_bellmere_recasting', title: 'Recasting', giver: 'old_tolly', kind: 'main',
    prereq: [{ quest: 'q_bellmere_tide', status: 'complete' }],
    steps: [
      { id: 'heart', text: 'Search the rubble pile on the Old Town terraces for a Cobble Heart.', objectives: [{ kind: 'interact', object: 'rubble_pile' }], marker: 'rubble_pile' },
      { id: 'bellows', text: 'Light the foundry bellows.', objectives: [{ kind: 'interact', object: 'foundry_bellows' }], marker: 'foundry_bellows' },
      { id: 'mould', text: 'Pour the bronze into the casting mould.', objectives: [{ kind: 'interact', object: 'casting_mould' }], marker: 'casting_mould' },
    ],
    rewards: [{ xp: 250 }, { currency: 50 }],
  },
  q_bellmere_ring_true: {
    id: 'q_bellmere_ring_true', title: 'Ring It True', giver: 'mayor_gilda', kind: 'main',
    prereq: [{ quest: 'q_bellmere_recasting', status: 'complete' }],
    steps: [
      { id: 'strike', text: 'Strike the new bell in the clock tower.', objectives: [{ kind: 'interact', object: 'great_bell_new' }], marker: 'great_bell_new', onComplete: [{ spawnUnique: 'hush_queen' }] },
      { id: 'wing', text: 'Take the Silver Wing from the Hush Queen.', objectives: [{ kind: 'collect', item: 'itm_silver_wing', count: 1 }], marker: 'bell_hush_lair' },
      { id: 'ring', text: 'Ring the bell again, with the Silver Wing.', objectives: [{ kind: 'interact', object: 'great_bell_true' }], marker: 'great_bell_true' },
    ],
    // `verse.bells` is set here, once, by the quest itself (Trial of Bells reads it).
    rewards: [{ xp: 600 }, { currency: 150 }, { give: 'itm_verse_of_bells' }, { give: 'itm_tollys_tuning_fork' }, { setFlag: 'verse.bells' }],
  },
  q_bellmere_pips_purse: {
    id: 'q_bellmere_pips_purse', title: "Pip's Purse", giver: 'pip', kind: 'side',
    prereq: [{ questDone: 'q_bellmere_sticky_feathers' }],
    steps: [
      {
        id: 'nest', text: "Search the Jays' nest on the clock tower roof for Pip's Purse.",
        objectives: [{ kind: 'interact', object: 'jay_nest', label: "Jays' nest" }, { kind: 'collect', item: 'itm_stolen_purse', count: 1 }],
        marker: 'jay_nest',
      },
    ],
    rewards: [{ currency: 80 }, { xp: 120 }, { give: 'itm_pips_rooftop_map' }],
  },
  q_bellmere_keeps_watch: {
    id: 'q_bellmere_keeps_watch', title: "The Keep's Watch", giver: 'sergeant_brass', kind: 'side',
    steps: [
      { id: 'dodge', text: "Dodge a Cobblewalker's slam at the last moment, five times.", objectives: [{ kind: 'feat', feat: 'perfectDodge', count: 5, against: 'cobblewalker' }], marker: 'bell_keep_lesson', onComplete: [{ spawnUnique: 'old_mortar' }] },
      { id: 'keystone', text: "Take Mortar's Keystone from Old Mortar.", objectives: [{ kind: 'collect', item: 'itm_mortars_keystone', count: 1 }], marker: 'bell_old_mortar' },
      { id: 'brass', text: 'Show the Keystone to Sergeant Brass.', objectives: [{ kind: 'talk', npc: 'sergeant_brass', node: 'watch_done' }], marker: 'sergeant_brass' },
    ],
    rewards: [{ give: 'itm_keep_guard_robe' }, { xp: 300 }, { currency: 60 }],
  },
};

/** Each quest's log clue (merged into quests.ts's QUEST_CLUES); every quest that awards a new item needs one. */
export const BELL_QUEST_CLUES: Record<string, string> = {
  q_bellmere_ring_true: 'Old bronze keeps its words under the soot, until a true bell asks.',
  q_bellmere_pips_purse: 'A child sees the town best from the roofs.',
  q_bellmere_keeps_watch: 'The keep issues its own cloth, and it does not itch. Much.',
};

export const BELL_DIALOGUE: Record<string, DialogueGraph> = {
  mayor_gilda: {
    id: 'mayor_gilda',
    entry: [
      // `verse.bells` is set by the quest's own completion, so the one-time reading has its own marker.
      { if: [{ quest: 'q_bellmere_ring_true', status: 'complete' }, { not: { flag: 'dialogue.bellmere.verse_read' } }], node: 'verse_read' },
      { if: [{ quest: 'q_bellmere_ring_true', status: 'complete' }], node: 'after' },
      { if: [{ quest: 'q_bellmere_ring_true', status: 'active' }], node: 'ring_busy' },
      { if: [{ quest: 'q_bellmere_ring_true', status: 'available' }], node: 'ring_offer' },
      { if: [{ quest: 'q_bellmere_silent_bell', status: 'complete' }], node: 'waiting' },
      { if: [{ quest: 'q_bellmere_silent_bell', status: 'active' }], node: 'bell_busy' },
      { node: 'offer' },
    ],
    nodes: {
      offer: {
        speaker: 'Mayor Gilda Pepe',
        text: 'Sproto! Bless you. The great bell has gone quiet, and nobody in Bellmere knows what time it is. I was late to my own lunch.',
        next: 'offer2',
      },
      offer2: {
        speaker: 'Mayor Gilda Pepe',
        text: 'Would you climb the clock tower and look at the bell frame? Something is wrong up there, and I get dizzy past the second stair.',
        choices: [
          { text: "I'll take a look.", do: [{ startQuest: 'q_bellmere_silent_bell' }] },
          { text: 'Not just now.' },
        ],
      },
      bell_busy: { speaker: 'Mayor Gilda Pepe', text: 'The tower is up the main street. Mind the birds. I would say pigeons, but pigeons do not carry pockets.' },
      waiting: { speaker: 'Mayor Gilda Pepe', text: 'Pip, Harbourmistress Wren and Old Tolly are all on it. Bellmere has lost its hours, but not its good sense. Mostly.' },
      ring_offer: {
        speaker: 'Mayor Gilda Pepe',
        text: "Tolly's new bell is hung. It shines like a boiled sweet, and it still has no voice. Only a true ring will wake it.",
        next: 'ring_offer2',
      },
      ring_offer2: {
        speaker: 'Mayor Gilda Pepe',
        text: 'The moths that hushed it nest in the tower dark. Their queen wears something silver. Ring the bell, Sproto, and ring it true.',
        choices: [
          { text: "I'll ring it.", do: [{ startQuest: 'q_bellmere_ring_true' }] },
          { text: 'Give me a moment.' },
        ],
      },
      ring_busy: { speaker: 'Mayor Gilda Pepe', text: 'Strike the bell, then listen. If the moths come, they come quietly. That is worse than loudly, I think.' },
      verse_read: {
        speaker: 'Mayor Gilda Pepe',
        text: 'Did you hear it? The whole town stopped. Even the jays. And look, there is writing in the old bronze, under the soot.',
        do: [{ setFlag: 'dialogue.bellmere.verse_read' }],
        next: 'verse_read2',
      },
      verse_read2: {
        speaker: 'Mayor Gilda Pepe',
        text: "Ring once for the sleeper's sake, ring twice for the road to take, ring thrice where the quiet sleeps, and what it was owed, it keeps.",
        next: 'verse_read3',
      },
      verse_read3: {
        speaker: 'Mayor Gilda Pepe',
        text: 'My grandmother hummed that, and always stopped just there. I thought she forgot. I think she was told to.',
        next: 'verse_read4',
      },
      verse_read4: {
        speaker: 'Mayor Gilda Pepe',
        text: 'Keep the rubbing. Whatever it is a map to, I suspect you are the one who reads maps. Bellmere thanks you. So do I.',
      },
      after: { speaker: 'Mayor Gilda Pepe', text: 'The bell rings the hours again, and I was on time for lunch. I have never been so happy to be early.' },
    },
  },
  pip: {
    id: 'pip',
    entry: [
      { if: [{ quest: 'q_bellmere_pips_purse', status: 'active' }], node: 'purse_busy' },
      { if: [{ quest: 'q_bellmere_sticky_feathers', status: 'active', step: 2 }], node: 'clapper_back' },
      { if: [{ quest: 'q_bellmere_sticky_feathers', status: 'active' }], node: 'feathers_busy' },
      { if: [{ quest: 'q_bellmere_sticky_feathers', status: 'available' }], node: 'feathers_offer' },
      { if: [{ quest: 'q_bellmere_silent_bell', status: 'active', step: 2 }], node: 'saw_birds' },
      { if: [{ quest: 'q_bellmere_silent_bell', status: 'active' }], node: 'look_first' },
      { if: [{ quest: 'q_bellmere_pips_purse', status: 'available' }, { questDone: 'q_bellmere_sticky_feathers' }], node: 'purse_offer' },
      { if: [{ quest: 'q_bellmere_ring_true', status: 'complete' }], node: 'after_ring' },
      { if: [{ quest: 'q_bellmere_pips_purse', status: 'complete' }], node: 'after' },
      { node: 'intro' },
    ],
    nodes: {
      intro: { speaker: 'Pip', text: 'You are not the clockmaker. I am the bell-ringer, and the bell will not ring. Gilda is looking for someone to help.' },
      look_first: { speaker: 'Pip', text: 'The bell frame is at the very top. Go and see. It is empty, and I do not like looking at it.' },
      saw_birds: {
        speaker: 'Pip',
        text: 'I saw them! Birds with pockets! They came at dawn, and one took the clapper right off its hook and flew away.',
        next: 'saw_birds2',
      },
      saw_birds2: {
        speaker: 'Pip',
        text: 'Blue ones, with little sacks on their chests. Everyone laughs when I say it. Please do not laugh.',
        next: 'feathers_offer',
      },
      feathers_offer: {
        speaker: 'Pip',
        text: 'The big one wears a crown of coins and sits on the market rooftops. She has the clapper. Will you get it back?',
        choices: [
          { text: "I'll get it back.", do: [{ startQuest: 'q_bellmere_sticky_feathers' }] },
          { text: 'Let me get ready first.' },
        ],
      },
      feathers_busy: { speaker: 'Pip', text: 'The market rooftops. Look up, and mind your pockets. The Matriarch knows the crown suits her.' },
      clapper_back: {
        speaker: 'Pip',
        text: 'The clapper! It is heavy, and scratched, and perfect. Oh. There is a crack in it. She must have dropped it once.',
        next: 'clapper_back2',
      },
      clapper_back2: {
        speaker: 'Pip',
        text: 'Old Tolly can mend it, but he needs bronze. Harbourmistress Wren knows what the tide brings in. Ask her.',
      },
      purse_offer: {
        speaker: 'Pip',
        text: 'Um. One more thing, if you are not too busy? The jays took my purse as well. All my savings. It is in their nest on the roof.',
        choices: [
          { text: "I'll fetch it.", do: [{ startQuest: 'q_bellmere_pips_purse' }] },
          { text: 'Maybe later.' },
        ],
      },
      purse_busy: { speaker: 'Pip', text: 'The nest is on the tower roof. It is huge and rude. My purse is blue, with a bell stitched on it.' },
      after: { speaker: 'Pip', text: 'I am saving for a bigger cap. Do not tell anyone I said so. It keeps falling over my eyes.' },
      after_ring: { speaker: 'Pip', text: 'I get to ring the bell again! It sounds so true that the jays sit still. Do not tell them I said they were nice.' },
    },
  },
  wren: {
    id: 'wren',
    entry: [
      { if: [{ quest: 'q_bellmere_ring_true', status: 'complete' }], node: 'after_ring' },
      { if: [{ quest: 'q_bellmere_tide', status: 'complete' }], node: 'after' },
      { if: [{ quest: 'q_bellmere_tide', status: 'active' }], node: 'busy' },
      { if: [{ quest: 'q_bellmere_tide', status: 'available' }], node: 'offer' },
      { node: 'early' },
    ],
    nodes: {
      early: { speaker: 'Harbourmistress Wren', text: 'The tide is in, the boats are tied, and the town is lost without its bell. Pip is at the clock tower, if you want a start.' },
      offer: {
        speaker: 'Harbourmistress Wren',
        text: 'Pip says the clapper cracked. Tolly can mend it, but good bronze is hard to come by. The tide, though, brings in all sorts.',
        next: 'offer2',
      },
      offer2: {
        speaker: 'Harbourmistress Wren',
        text: 'Three old barge crates sank on the canal steps. Canal Lurkers sleep under them. Bring what is inside to Tolly. Mind the bite.',
        choices: [
          { text: "I'll fish them up.", do: [{ startQuest: 'q_bellmere_tide' }] },
          { text: 'Not yet.' },
        ],
      },
      busy: { speaker: 'Harbourmistress Wren', text: 'Three crates, on the canal steps. The Lurkers think the steps are theirs. Wait for the tail sweep, then open the lid.' },
      after: { speaker: 'Harbourmistress Wren', text: 'Bronze from the canal, and a bell from the bronze. The sea gives it back, if you ask nicely. And bring a stick.' },
      after_ring: { speaker: 'Harbourmistress Wren', text: 'I heard the bell from the far pier. First time in weeks the boats left on time. You have my spyglass, if you want it.' },
    },
  },
  old_tolly: {
    id: 'old_tolly',
    entry: [
      { if: [{ quest: 'q_bellmere_ring_true', status: 'complete' }], node: 'after_ring' },
      { if: [{ quest: 'q_bellmere_tide', status: 'active', step: 1 }], node: 'bronze_in' },
      { if: [{ quest: 'q_bellmere_recasting', status: 'active' }], node: 'recast_busy' },
      { if: [{ quest: 'q_bellmere_recasting', status: 'available' }], node: 'recast_offer' },
      { if: [{ quest: 'q_bellmere_recasting', status: 'complete' }], node: 'after' },
      { node: 'early' },
    ],
    nodes: {
      early: { speaker: 'Old Tolly', text: 'Cracked bell, cold foundry. Come back with bronze, or with a good reason. A good reason is also bronze.' },
      bronze_in: {
        speaker: 'Old Tolly',
        text: 'Bronze. Proper stuff, barnacles and all. Wren has a good eye. Fine, I will say it. Wren has a very good eye.',
        next: 'bronze_in2',
      },
      bronze_in2: {
        speaker: 'Old Tolly',
        text: 'It melts. But my fire is too cool. It wants a stone that holds heat, the kind the Cobblewalkers carry in their chests.',
        next: 'recast_offer',
      },
      recast_offer: {
        speaker: 'Old Tolly',
        text: 'Get me a Cobble Heart from the rubble on the Old Town terraces. The walkers dislike being robbed. Then light my bellows and fill the mould.',
        choices: [
          { text: "I'll fetch a heart.", do: [{ startQuest: 'q_bellmere_recasting' }] },
          { text: 'Not yet.' },
        ],
      },
      recast_busy: { speaker: 'Old Tolly', text: 'The Heart is in the rubble pile, Old Town terraces. Then the bellows. Then the mould. In that order. I mean it.' },
      after: { speaker: 'Old Tolly', text: 'The new bell hangs. A fine bell. It wants a true voice, and I cannot cast that. Gilda will tell you.' },
      after_ring: { speaker: 'Old Tolly', text: 'I heard her ring. I put down my hammer. Forty years, and I put down my hammer. Take the fork. It is a good one.' },
    },
  },
  sergeant_brass: {
    id: 'sergeant_brass',
    entry: [
      { if: [{ quest: 'q_bellmere_keeps_watch', status: 'complete' }], node: 'after' },
      { if: [{ quest: 'q_bellmere_keeps_watch', status: 'active', step: 2 }], node: 'watch_done' },
      { if: [{ quest: 'q_bellmere_keeps_watch', status: 'active', step: 1 }], node: 'mortar_busy' },
      { if: [{ quest: 'q_bellmere_keeps_watch', status: 'active' }], node: 'dodge_busy' },
      { node: 'offer' },
    ],
    nodes: {
      offer: {
        speaker: 'Sergeant Brass',
        text: 'The hero of Bellmere, is it? Good. Can you dodge? Not run. Dodge. At the last moment, with your teeth together.',
        next: 'offer2',
      },
      offer2: {
        speaker: 'Sergeant Brass',
        text: 'Cobblewalkers slam, and no shield stops it. Dodge five slams cleanly. Then we speak of Old Mortar, who used to be a wall.',
        choices: [
          { text: 'Teach me.', do: [{ startQuest: 'q_bellmere_keeps_watch' }] },
          { text: 'Not today.' },
        ],
      },
      dodge_busy: { speaker: 'Sergeant Brass', text: 'Five clean dodges. Watch its shoulders, not its fist. Tidy feet. The keep does not take sloppy feet.' },
      mortar_busy: {
        speaker: 'Sergeant Brass',
        text: 'Dodges done? Good. Old Mortar carries the keep gate arch in his chest. Bring me his Keystone. Hide behind the rubble when he slams.',
      },
      watch_done: {
        speaker: 'Sergeant Brass',
        text: 'The Keystone! The keep has its masonry back, and I have a new reason to be proud of a civilian. Do not tell the others.',
        next: 'watch_done2',
      },
      watch_done2: { speaker: 'Sergeant Brass', text: 'Take the robe. It is the Keep Guard issue. It does not itch. Much. Guards do not complain, so I will say nothing.' },
      after: { speaker: 'Sergeant Brass', text: 'Walk tall, Sproto. The keep stands because someone wanted to hold the line. Today that was you.' },
    },
  },
};

export const BELL_DROPS: Record<string, DropTable> = {
  pilfer_jay: { sprouts: [5, 20], heartChance: 0.1 },
  jay_matriarch: { sprouts: [40, 70], heartChance: 1, items: [{ item: 'itm_bell_clapper', chance: 1 }] },
  canal_lurker: { sprouts: [8, 14], heartChance: 0.15 },
  cobblewalker: { sprouts: [12, 20], heartChance: 0.2 },
  old_mortar: { sprouts: [80, 120], heartChance: 1, items: [{ item: 'itm_mortars_keystone', chance: 1 }] },
  hush_moth: { sprouts: [6, 12], heartChance: 0.1 },
  hush_queen: { sprouts: [100, 150], heartChance: 1, items: [{ item: 'itm_silver_wing', chance: 1 }] },
};

const Y = 14.5;
const ring = (def: string, n: number, r: number, from = 0): CampDef['members'] =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    return { def, at: [Math.round(Math.sin(a) * r * 10) / 10, Math.round(Math.cos(a) * r * 10) / 10] as [number, number], yaw: a };
  });

const crate = (n: number, z: number) => ({ id: `sunken_crate_${n}`, pos: [798.5, 13, z] as [number, number, number], yaw: -Math.PI / 2, chest: { id: `sunken_crate_${n}`, items: [{ item: 'itm_bell_bronze', count: 1 }], sprouts: 6 } });

/**
 * Bellmere's placements. The clock tower (786, 262) is a 31 m box, so the bell frame, the new bell and
 * the Jays' nest sit at its foot; the foundry is well north of it, and the Hush Queen's lair further still, out of reach of every earlier quest spot. y values are first guesses (the sim
 * settles every placement onto the terrain).
 */
export const BELL_REGION: Partial<RegionContent> = {
  npcs: [
    { id: 'mayor_gilda', npc: 'mayor_gilda', pos: [772, Y, 238], yaw: Math.PI * 0.5 },
    { id: 'pip', npc: 'pip', pos: [758, Y, 250], yaw: Math.PI },
    { id: 'wren', npc: 'wren', pos: [1140, 8.2, 150], yaw: Math.PI },
    { id: 'old_tolly', npc: 'old_tolly', pos: [790, Y, 308], yaw: Math.PI },
    { id: 'sergeant_brass', npc: 'sergeant_brass', pos: [1428, 30, 296], yaw: Math.PI * 0.5 },
  ],
  chests: [
    crate(1, 241), crate(2, 247.5), crate(3, 253),
    { id: 'jay_nest', pos: [779, Y, 273], yaw: 0, chest: { id: 'jay_nest', items: [{ item: 'itm_stolen_purse', count: 1 }], sprouts: 12 } },
  ],
  objects: [
    { id: 'bell_frame', pos: [781, Y, 257], yaw: 0 },
    { id: 'great_bell_new', pos: [790.5, Y, 254], yaw: 0 },
    { id: 'great_bell_true', pos: [793, Y, 256], yaw: 0 },
    { id: 'rubble_pile', pos: [649, 24, 385], yaw: 0 },
    { id: 'foundry_bellows', pos: [782, Y, 311], yaw: Math.PI },
    { id: 'casting_mould', pos: [797, Y, 311], yaw: Math.PI },
  ],
  camps: [
    { id: 'bell_market_flock', pos: [772, Y, 184], members: [{ def: 'jay_matriarch', at: [0, 0], yaw: Math.PI }, ...ring('pilfer_jay', 2, 5, 0.6)] },
    { id: 'bell_tower_nest', pos: [779, Y, 273], members: ring('pilfer_jay', 3, 4.5, 0.3) },
    { id: 'bell_canal_steps', pos: [794, 13, 248], members: [{ def: 'canal_lurker', at: [0, -5], yaw: -Math.PI / 2 }, { def: 'canal_lurker', at: [-2, 0], yaw: -Math.PI / 2 }, { def: 'canal_lurker', at: [0, 5], yaw: -Math.PI / 2 }] },
    { id: 'bell_terraces', pos: [664, 24, 396], members: ring('cobblewalker', 3, 4.5) },
    { id: 'bell_hush_lair', pos: [790, Y, 352], members: [{ def: 'hush_queen', at: [0, 0], yaw: Math.PI }, ...ring('hush_moth', 3, 5, 0.5)] },
    { id: 'bell_keep_lesson', pos: [1410, 30, 308], members: [{ def: 'cobblewalker', at: [0, 0], yaw: Math.PI }] },
    { id: 'bell_old_mortar', pos: [1316, 22, 245], members: [{ def: 'old_mortar', at: [0, 0], yaw: Math.PI }, ...ring('cobblewalker', 2, 6, 0.4)] },
  ],
  triggers: [
    { id: 'bell_clock_tower', pos: [786, Y, 262], radius: 14 },
    { id: 'bell_market_rooftops', pos: [772, Y, 190], radius: 26 },
    { id: 'bell_hush_lair', pos: [790, Y, 352], radius: 12 },
    { id: 'bell_keep_lesson', pos: [1410, 30, 308], radius: 10 },
    { id: 'bell_old_mortar', pos: [1316, 22, 245], radius: 14 },
  ],
};
