/**
 * Act One, The Dreamer's Path (expansion plan §4, §10.2): Granny Nod and the Voice in the Dream,
 * three creatures (all placeholders), five quests from Sproutvale's restless nights to the Dreamgate
 * in the Rootdeep's Echo Pit. Pure data, and only `import type` from the registries, so it never
 * takes part in an import cycle (the dream layer's tuning and the Rootdeep's Dreamgate ids are plain
 * data modules).
 *
 * The dream layer (`sim/systems/dream.ts`) does the dreaming: placements with `layer: 'dream'` are
 * there only while you dream, `'waking'` ones only while you are awake. Every fight is for an item
 * (the Great Fadeling's Lucid Shard) or a guarded prize (the Star-Seed among the Fadelings, the
 * Dreamer's Cache among the grubs), never a kill count.
 *
 * Positions are world metres. Sproutvale's y values are the baked ground (a streamed world settles
 * each placement onto it anyway); the Rootdeep's floor is y 0. The dialogue is the draft's
 * (`docs/dialogue-drafts/dreamersPath.md`), as it is.
 */
import type { DialogueGraph } from '../dialogue';
import { DREAMCATCHER, LUCIDITY_BONUS_FLAG } from '../dream';
import type { EnemyDef, EnemyMoveDef } from '../enemies';
import type { ItemDef } from '../items';
import type { DropTable } from '../loot';
import type { NpcDef } from '../npcs';
import type { ObjectDef } from '../objects';
import type { Condition, QuestDef } from '../quests';
import type { SpellElement } from '../spells';
import type { ObstaclePlacement, RegionContent } from '../world/sproutvaleContent';
import type { DialoguePatch } from './c4';
import { DREAMGATE_ECHO_PIT, DREAMGATE_OPEN_FLAG, ECHO_PIT_GATE, RD_X } from './rootdeep';

/** Act One's quests, in story order. */
export const DREAM_QUEST_IDS = ['q_restless_nights', 'q_first_dream', 'q_holding_on', 'q_beyond_the_plane', 'q_deep_door'] as const;

/** The Echo Pit's shrine: it dreams only while you carry the Dream Incense (content/dream.ts DREAM_KEY_SHRINES). */
export const ECHO_PIT_SHRINE = 'shrine_echo_pit';

// ---------------------------------------------------------------- creatures (§4.3)

const DREAM_PROFILE = { damage: { physical: 'normal', arcane: 'weak' }, status: { burn: 'normal', chill: 'normal', shock: 'normal' } } as const;

/** A Fadeling's touch: it takes lucidity, not health (EnemyMoveDef.lucidity). */
const touch = (id: string, lucidity: number, extra: Partial<EnemyMoveDef> = {}): EnemyMoveDef => ({
  id, windup: 26, active: 6, recovery: 30, damage: 8, kind: 'arcane', poise: 6, hitbox: { forward: 0.9, up: 1, radius: 0.8 }, range: 1.5, weight: 3, cooldown: 40,
  trackUntil: 0.6, hitstop: 3, lucidity, token: { pool: 'melee', cost: 1 }, ...extra,
});

/** Fadeling (dream only): drifts in, and its touch drains lucidity rather than health. Weak to arcane. */
const FADELING: EnemyDef = {
  id: 'fadeling',
  name: 'Fadeling',
  model: 'placeholder',
  placeholder: { shape: 'floater', color: 0xb4b4c4, glow: 0x9a8ad0, dream: true },
  xp: 70,
  hp: 180,
  poise: 20,
  elite: false,
  body: { radius: 0.45, height: 1.6 },
  defense: { physical: 0, arcane: 0 },
  profile: DREAM_PROFILE,
  level: 6,
  moveSpeed: 2.6,
  turnRate: Math.PI * 1.2,
  staggerTicks: 50,
  aggroRange: 14,
  leashRange: 26,
  respawnTicks: 360,
  hover: 0.9,
  usesTokens: true,
  moves: [touch('touch', 10)],
};

/**
 * The Great Fadeling (dream only, boss): a big floater on Watchtower Hill. It stands there in every
 * dream and comes back after a while, so the Lucid Shard can always be fetched again. Authored at
 * 2.2 m and grown ×1.5.
 */
const GREAT_FADELING: EnemyDef = {
  id: 'great_fadeling',
  name: 'The Great Fadeling',
  model: 'placeholder',
  placeholder: { shape: 'floater', color: 0x9c9cb0, glow: 0x8a70e0, dream: true, boss: true },
  xp: 700,
  hp: 1500,
  poise: 220,
  elite: true,
  body: { radius: 0.9, height: 2.2 },
  defense: { physical: 4, arcane: 0 },
  profile: DREAM_PROFILE,
  level: 8,
  moveSpeed: 2.4,
  turnRate: Math.PI * 0.9,
  staggerTicks: 110,
  brokenDamage: 1.3,
  aggroRange: 18,
  leashRange: 36,
  respawnTicks: 900,
  hover: 1.2,
  lockPoint: { up: 1.4 },
  cameraScale: 1.25,
  moves: [
    touch('grasp', 16, { windup: 34, recovery: 40, damage: 14, poise: 16, hitbox: { forward: 1.6, up: 1.2, radius: 1.3 }, range: 3.2, hyperArmor: true, token: undefined }),
    // A ring of fog round it: step out of the circle.
    {
      id: 'fog', windup: 48, active: 8, recovery: 50, damage: 22, kind: 'arcane', poise: 20, hitbox: { forward: 0, up: 0.5, radius: 0 }, range: 6, weight: 2, cooldown: 220,
      trackUntil: 0, hitstop: 5, area: { radius: 4.5 }, decal: 'circle', lucidity: 12,
    },
    // Slow motes that drift after you.
    {
      id: 'motes', windup: 40, active: 30, recovery: 44, damage: 12, kind: 'arcane', poise: 8, hitbox: { forward: 0.6, up: 1.6, radius: 0.3 }, range: 18, minRange: 5, weight: 2, cooldown: 160,
      trackUntil: 1, hitstop: 3, lucidity: 6, projectile: { speed: 7, radius: 0.4, range: 22, count: 3, interval: 12, spread: 0.2, homing: 1.4 },
    },
  ],
};

/** Sleepwalker Grub (waking, the Echo Pit): crawls in slow packs; its bite makes you drowsy. Weak to burn. */
const SLEEPWALKER_GRUB: EnemyDef = {
  id: 'sleepwalker_grub',
  name: 'Sleepwalker Grub',
  model: 'placeholder',
  placeholder: { shape: 'blob', color: 0xd8cce8, glow: 0x9a6aff },
  xp: 90,
  hp: 300,
  poise: 40,
  elite: false,
  body: { radius: 0.6, height: 0.9 },
  defense: { physical: 2, arcane: 0 },
  profile: { damage: { physical: 'normal', arcane: 'normal' }, status: { burn: 'weak', chill: 'normal', shock: 'normal' } },
  level: 9,
  moveSpeed: 1.6,
  turnRate: Math.PI,
  staggerTicks: 60,
  aggroRange: 12,
  leashRange: 22,
  needsSight: true,
  respawnTicks: 300,
  usesTokens: true,
  moves: [
    {
      id: 'bite', windup: 30, active: 6, recovery: 34, damage: 18, kind: 'physical', poise: 12, hitbox: { forward: 1, up: 0.4, radius: 0.8 }, range: 1.6, weight: 3, cooldown: 30,
      trackUntil: 0.6, hitstop: 4, drowsy: 30, token: { pool: 'melee', cost: 1 },
    },
  ],
};

export const DREAM_ENEMIES: Record<string, EnemyDef> = {
  fadeling: FADELING,
  great_fadeling: GREAT_FADELING,
  sleepwalker_grub: SLEEPWALKER_GRUB,
};
/** Each enemy's element (null is neutral); every id in DREAM_ENEMIES needs one. */
export const DREAM_ELEMENTS: Record<string, SpellElement | null> = { fadeling: 'spirit', great_fadeling: 'spirit', sleepwalker_grub: 'earth' };
/** Each elite and boss's size multiple (merged into enemyScale.ts's ENEMY_SIZES); every one needs an entry. */
export const DREAM_SIZES: Record<string, number> = { great_fadeling: 1.5 };
/** Each fighter's AI style, named by an existing AI_STYLES key such as 'grunt_vet' or 'slinger' (merged in aiStyles.ts). */
export const DREAM_AI_STYLES: Record<string, string> = { fadeling: 'grunt_vet', great_fadeling: 'gatekeeper', sleepwalker_grub: 'grunt_vet' };

export const DREAM_DROPS: Record<string, DropTable> = {
  fadeling: { sprouts: [6, 10], heartChance: 0.15 },
  // The boss's drop is the quest item; it comes back after its respawn, so it can be fetched again.
  great_fadeling: { sprouts: [90, 140], heartChance: 1, items: [{ item: 'itm_lucid_shard', chance: 1 }] },
  sleepwalker_grub: { sprouts: [8, 12], heartChance: 0.15 },
};

// ---------------------------------------------------------------- characters (§4.2)

export const DREAM_NPCS: Record<string, NpcDef> = {
  granny_nod: { id: 'granny_nod', name: 'Granny Nod', model: 'npc_granny_nod', dialogue: 'granny_nod', body: { radius: 0.36, height: 1.5 } },
  voice_in_dream: { id: 'voice_in_dream', name: 'The Voice in the Dream', model: 'npc_voice_in_dream', dialogue: 'voice_in_dream', body: { radius: 0.45, height: 2.3 } },
};

// ---------------------------------------------------------------- items (§10.2)

export const DREAM_ITEMS: Record<string, ItemDef> = {
  itm_willow_hoop: { id: 'itm_willow_hoop', name: 'Willow Hoop', kind: 'quest', rarity: 'common', blurb: 'A bent ring of willow from the Millrun bank. A Dreamcatcher part.' },
  itm_sky_feather: { id: 'itm_sky_feather', name: 'Sky Feather', kind: 'quest', rarity: 'common', blurb: 'A feather that has seen the sky, from the beacon nest. A Dreamcatcher part.' },
  itm_moon_thread: { id: 'itm_moon_thread', name: 'Moon Thread', kind: 'quest', rarity: 'common', blurb: "Tansy's last spool. It only shows at night. A Dreamcatcher part." },
  itm_dream_journal_page: { id: 'itm_dream_journal_page', name: 'Dream Journal Page', kind: 'quest', rarity: 'rare', blurb: 'A torn page found under the moon. The ink moves when you are not looking.' },
  itm_lucid_shard: { id: 'itm_lucid_shard', name: 'Lucid Shard', kind: 'quest', rarity: 'rare', blurb: 'A clear crystal from the Great Fadeling. Hold it and you remember who you are.' },
  itm_star_seed: { id: 'itm_star_seed', name: 'Star-Seed', kind: 'quest', rarity: 'epic', blurb: 'A tiny seed with a star inside, from the edge of the Sky Tear.' },
  itm_dream_incense: { id: 'itm_dream_incense', name: 'Dream Incense', kind: 'quest', rarity: 'rare', blurb: 'A stick of violet incense. Burn it to dream where nothing dreams.' },
};

// ---------------------------------------------------------------- places

/** Where each thing stands (x, y, z). Sproutvale's y is the baked ground there. */
const AT = {
  granny: [230, 13.5, 104],
  signpost: [240, 13.5, 88],
  basket: [398, 9.9, 180],
  nest: [253, 29.8, 273],
  voice: [259, 29.4, 266],
  // The three dream signs: the Orchard's upside-down tree, the Millrun flowing uphill, the moon on Watchtower Hill.
  tree: [96, 9.9, 168],
  river: [416, 10.2, 228],
  moon: [266, 30.1, 252],
  page: [266, 30.1, 248],
  anchors: [[248, 29.5, 262], [264, 29.6, 276], [240, 30.2, 252]],
  greatFadeling: [262, 28, 284],
  fadelingsHill: [[250, 29.4, 262], [272, 30.3, 250], [236, 29.3, 270]],
  // The stairs (content/dream.ts DREAM_STAIRS) climb north from (244, 246) to (244, 255).
  skyTear: [244, 29.8, 258.2],
  seed: [240, 29.8, 259],
  fadelingsTear: [[238, 29.6, 264], [250, 29.4, 264]],
} as const satisfies Record<string, unknown>;

/** The Echo Pit (Rootdeep chamber m8): its centre, and its pieces. The floor is y 0. */
const PIT: readonly [number, number] = [RD_X + 148, 256];
const pit = (dx: number, dz: number): [number, number, number] => [PIT[0] + dx, 0, PIT[1] + dz];
const ECHO = {
  shrine: pit(-13, 6),
  nest: pit(-2, -14),
  // The dream's door stands at the wall, just behind the waking Dreamgate's own end (rootdeep.ts).
  gate: [ECHO_PIT_GATE[0] + 2, 0, ECHO_PIT_GATE[1]] as [number, number, number],
};

const DREAM_ANCHORS = ['dream_anchor_1', 'dream_anchor_2', 'dream_anchor_3'] as const;
const DREAM_SIGNS = ['prop_upside_tree', 'prop_uphill_river', 'prop_moon_low'] as const;

// ---------------------------------------------------------------- objects

const SIGN = (id: string, name: string): ObjectDef => ({ id, name, verb: 'Look at', model: id });

export const DREAM_OBJECTS: Record<string, ObjectDef> = {
  // A1: two of the Dreamcatcher's three parts. Tansy has the third.
  prop_willow_basket: {
    id: 'prop_willow_basket', name: 'Old Basket', verb: 'Search', model: 'prop_firewood_cache',
    requires: [{ quest: 'q_restless_nights', status: 'active', step: 2 }],
    refusal: 'An old basket of willow, left on the bank. Somebody may want it one day.',
    effects: [{ give: 'itm_willow_hoop' }],
  },
  prop_sky_nest: {
    id: 'prop_sky_nest', name: 'Beacon Nest', verb: 'Search', model: 'prop_beetle_nest',
    requires: [{ quest: 'q_restless_nights', status: 'active', step: 2 }],
    refusal: 'A nest of twigs and old feathers. The birds would rather you left it.',
    effects: [{ give: 'itm_sky_feather' }],
  },
  // A2: the reality check. In a dream it opens its own graph (DREAM_DIALOGUE), and is never used up.
  prop_signpost_dream: { id: 'prop_signpost_dream', name: 'Village Signpost', verb: 'Read', model: 'prop_signpost_dream', dreamNode: 'read' },
  prop_upside_tree: SIGN('prop_upside_tree', 'Upside-down Tree'),
  prop_uphill_river: SIGN('prop_uphill_river', 'Uphill River'),
  prop_moon_low: SIGN('prop_moon_low', 'Low Moon'),
  // A3: three dream anchors on Watchtower Hill. Each gives lucidity back, once a dream.
  ...Object.fromEntries(DREAM_ANCHORS.map((id): [string, ObjectDef] => [id, { id, name: 'Dream Anchor', verb: 'Hold', model: 'prop_dream_anchor', dreamAnchor: true }])),
  // A5: the Echo Pit's wall, in the dream, is a door of roots and moonlight.
  bld_dreamgate: {
    id: 'bld_dreamgate', name: 'Dreamgate', verb: 'Open', model: 'bld_dreamgate',
    requires: [{ quest: 'q_deep_door', status: 'active', step: 4 }],
    refusal: 'Roots and moonlight, woven tight. It is not ready to open.',
  },
};

/** Moonlight blocks (the dream stairs' view, `dream_stairs`): the Sky Tear's card and the Dreamgate's posts, dream only. */
const moonBlock = (id: string, [x, y, z]: readonly [number, number, number], half: [number, number, number], yaw = 0): ObstaclePlacement => ({
  id, model: 'dream_stairs', layer: 'dream', pos: [x, y, z], yaw, shape: { kind: 'box', half, yaw },
});

const at = (id: string, pos: readonly [number, number, number], yaw = 0, layer?: 'dream' | 'waking') => ({ id, pos: [pos[0], pos[1], pos[2]] as [number, number, number], yaw, ...(layer ? { layer } : {}) });

export const DREAM_REGION: Partial<RegionContent> = {
  npcs: [
    // Granny is a villager: gone while you dream. The Voice is only ever in a dream.
    { ...at('granny_nod', AT.granny, Math.PI / 2, 'waking'), npc: 'granny_nod' },
    { ...at('voice_in_dream', AT.voice, Math.PI, 'dream'), npc: 'voice_in_dream' },
  ],
  shrines: [at(ECHO_PIT_SHRINE, ECHO.shrine, Math.PI / 2)],
  chests: [
    // Chests, not one-use objects: a full bag leaves a chest shut to be opened again, so a quest item is never lost.
    { ...at('chest_dream_page', AT.page, 0, 'dream'), chest: { id: 'chest_dream_page', items: [{ item: 'itm_dream_journal_page', count: 1 }] } },
    { ...at('chest_star_seed', AT.seed, Math.PI / 2, 'dream'), chest: { id: 'chest_star_seed', items: [{ item: 'itm_star_seed', count: 1 }] } },
    { ...at('chest_dreamers_cache', ECHO.nest), chest: { id: 'chest_dreamers_cache', items: [{ item: 'itm_dream_incense', count: 1 }], sprouts: 40, model: 'prop_dreamers_cache' } },
  ],
  objects: [
    at('prop_willow_basket', AT.basket, 0.6),
    at('prop_sky_nest', AT.nest, 0),
    at('prop_signpost_dream', AT.signpost, 0, 'dream'),
    ...DREAM_SIGNS.map((id, i) => at(id, [AT.tree, AT.river, AT.moon][i], 0, 'dream')),
    ...DREAM_ANCHORS.map((id, i) => at(id, AT.anchors[i], 0, 'dream')),
    at('bld_dreamgate', ECHO.gate, -Math.PI / 2, 'dream'),
  ],
  obstacles: [
    // The Sky Tear (bld_sky_tear): a tall card of moonlight past the top of the dream stairs.
    moonBlock('bld_sky_tear', [AT.skyTear[0], AT.skyTear[1], AT.skyTear[2] + 1.6], [3, 4.5, 0.15]),
    // The Dreamgate's two posts in the Echo Pit's wall, either side of the door.
    moonBlock('dreamgate_post_n', [ECHO.gate[0], 0, ECHO.gate[2] - 3], [0.4, 2.6, 0.4]),
    moonBlock('dreamgate_post_s', [ECHO.gate[0], 0, ECHO.gate[2] + 3], [0.4, 2.6, 0.4]),
  ],
  enemies: [
    // Watchtower Hill in a dream: the Great Fadeling and the Fadelings round the anchors.
    { ...at('dream_great_fadeling', AT.greatFadeling, Math.PI, 'dream'), def: 'great_fadeling' },
    ...AT.fadelingsHill.map((p, i) => ({ ...at(`dream_fadeling_hill_${i + 1}`, p, i, 'dream'), def: 'fadeling' })),
    // The Sky Tear's edge: Fadelings sit round the Star-Seed.
    ...AT.fadelingsTear.map((p, i) => ({ ...at(`dream_fadeling_tear_${i + 1}`, p, i + 2, 'dream'), def: 'fadeling' })),
  ],
  camps: [
    // The grubs' nest in the Echo Pit, round the Dreamer's Cache.
    {
      id: 'dream_grub_nest', pos: ECHO.nest,
      members: [0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        return { def: 'sleepwalker_grub', at: [Math.round(Math.sin(a) * 35) / 10, Math.round(Math.cos(a) * 35) / 10] as [number, number], yaw: a };
      }),
    },
  ],
  triggers: [
    { id: 'dream_hilltop', pos: [AT.greatFadeling[0], AT.greatFadeling[1], AT.greatFadeling[2]], radius: 10 },
    // The top of the dream stairs: only someone standing on them (3.5 m up) is inside.
    { id: 'dream_sky_tear', pos: [244, 33.4, 255], radius: 2.2, halfHeight: 1.2 },
    { id: 'dream_echo_pit', pos: [PIT[0], 0, PIT[1]], radius: 18, halfHeight: 6 },
  ],
};

/** The Echo Pit's shrine, by name (packs/shrines.ts's SHRINE_TITLES, after Play). */
export const DREAM_SHRINE_TITLES: Record<string, string> = { [ECHO_PIT_SHRINE]: 'Echo Pit Shrine' };

// ---------------------------------------------------------------- quests (§4.4; quest-log text from the draft)

export const DREAM_QUESTS: Record<string, QuestDef> = {
  q_restless_nights: {
    id: 'q_restless_nights', title: 'Restless Nights', giver: 'elder_pepe', kind: 'main',
    // After the Elder's own Pest Control: his Act One lines come before his base-game ones, so until
    // then they would hide its offer and its busy line (a player can be level 5 before taking it).
    prereq: [{ questDone: 'q_wake_up' }, { questDone: 'q_pest_control' }, { level: 5 }],
    steps: [
      { id: 'brief', text: 'Talk to Elder Pepe about your restless nights.', objectives: [{ kind: 'talk', npc: 'elder_pepe', node: 'a1_brief' }], marker: 'elder_pepe' },
      { id: 'granny', text: 'Visit Granny Nod, the dream-reader.', objectives: [{ kind: 'talk', npc: 'granny_nod', node: 'a1_parts' }], marker: 'granny_nod' },
      {
        id: 'parts', text: 'Gather the willow hoop, the sky feather and the moon thread.',
        objectives: [{ kind: 'interact', object: 'prop_willow_basket' }, { kind: 'interact', object: 'prop_sky_nest' }, { kind: 'talk', npc: 'weaver_tansy', node: 'a1_thread' }],
      },
      { id: 'return', text: 'Bring the three parts to Granny Nod.', objectives: [{ kind: 'talk', npc: 'granny_nod', node: 'a1_done' }], marker: 'granny_nod' },
    ],
    rewards: [{ xp: 400 }, { give: DREAMCATCHER }],
  },
  q_first_dream: {
    id: 'q_first_dream', title: 'The First Dream', giver: 'granny_nod', kind: 'main',
    prereq: [{ questDone: 'q_restless_nights' }],
    steps: [
      { id: 'sleep', text: 'Sleep at the Shrine of First Light.', objectives: [{ kind: 'sleep', shrine: 'shrine_first_light' }], marker: 'shrine_first_light' },
      { id: 'signpost', text: 'In the dream, read the village signpost twice.', objectives: [{ kind: 'talk', npc: 'prop_signpost_dream', node: 'read_again', label: 'Village Signpost' }], marker: 'prop_signpost_dream', dream: true },
      {
        // One dream's Lucidity doesn't cover all three on foot: say that they keep (QA QST-05).
        id: 'signs', text: 'Find the three dream signs: the upside-down tree, the river flowing uphill and the moon on Watchtower Hill. Each sign you find stays found, and any shrine takes you back in.',
        objectives: DREAM_SIGNS.map((object) => ({ kind: 'interact' as const, object })), dream: true,
      },
      { id: 'page', text: 'Pick up the Dream Journal page that lies under the moon.', objectives: [{ kind: 'collect', item: 'itm_dream_journal_page', count: 1 }], marker: 'chest_dream_page', dream: true },
      { id: 'wake', text: 'Wake, and tell Granny Nod what you saw.', objectives: [{ kind: 'talk', npc: 'granny_nod', node: 'a2_done' }], marker: 'granny_nod' },
    ],
    rewards: [{ xp: 600 }],
  },
  q_holding_on: {
    id: 'q_holding_on', title: 'Holding On', giver: 'granny_nod', kind: 'main',
    prereq: [{ questDone: 'q_first_dream' }],
    steps: [
      { id: 'sleep', text: 'Sleep at the Watchtower Shrine. Fadelings will drift in.', objectives: [{ kind: 'sleep', shrine: 'shrine_watchtower' }], marker: 'shrine_watchtower' },
      { id: 'anchors', text: 'Touch the three dream anchors on the hill to keep your lucidity up.', objectives: DREAM_ANCHORS.map((object) => ({ kind: 'interact' as const, object })), dream: true },
      { id: 'shard', text: 'Bring down the Great Fadeling and take the Lucid Shard it drops.', objectives: [{ kind: 'collect', item: 'itm_lucid_shard', count: 1 }], marker: 'dream_hilltop', dream: true },
      { id: 'voice', text: 'Speak with the Voice in the Dream, at the beacon.', objectives: [{ kind: 'talk', npc: 'voice_in_dream', node: 'a3_voice' }], marker: 'voice_in_dream', dream: true },
    ],
    // The Dreamcatcher holds 30 more lucidity from now on (content/dream.ts maxLucidity).
    rewards: [{ xp: 900 }, { setFlag: LUCIDITY_BONUS_FLAG }],
  },
  q_beyond_the_plane: {
    id: 'q_beyond_the_plane', title: 'Beyond the Plane', giver: 'voice_in_dream', kind: 'main',
    prereq: [{ questDone: 'q_holding_on' }],
    steps: [
      { id: 'sleep', text: 'Sleep at the Watchtower Shrine. Stairs of moonlight now climb from the hilltop.', objectives: [{ kind: 'sleep', shrine: 'shrine_watchtower' }], marker: 'shrine_watchtower' },
      { id: 'stairs', text: 'Climb the dream stairs to the Sky Tear.', objectives: [{ kind: 'reach', trigger: 'dream_sky_tear', label: 'The Sky Tear' }], marker: 'dream_sky_tear', dream: true },
      { id: 'seed', text: "Take the Star-Seed that sits at the rift's edge, among the Fadelings.", objectives: [{ kind: 'collect', item: 'itm_star_seed', count: 1 }], marker: 'chest_star_seed', dream: true },
      { id: 'return', text: 'Wake, and tell Granny Nod about the other world.', objectives: [{ kind: 'talk', npc: 'granny_nod', node: 'a4_done' }], marker: 'granny_nod' },
    ],
    rewards: [{ xp: 1000 }, { currency: 150 }],
  },
  q_deep_door: {
    id: 'q_deep_door', title: 'The Deep Door', giver: 'collector_pepe', kind: 'main',
    prereq: [{ questDone: 'q_beyond_the_plane' }],
    steps: [
      { id: 'brief', text: 'Hear what Collector Pepe found on the old map.', objectives: [{ kind: 'talk', npc: 'collector_pepe', node: 'a5_brief' }], marker: 'collector_pepe' },
      { id: 'pit', text: 'Go down to the Echo Pit in the Rootdeep. The grubs there walk in their sleep.', objectives: [{ kind: 'reach', trigger: 'dream_echo_pit', label: 'The Echo Pit' }], marker: 'dream_echo_pit' },
      { id: 'cache', text: "Reach the Dreamer's Cache in the middle of the grubs' nest and take the Dream Incense.", objectives: [{ kind: 'collect', item: 'itm_dream_incense', count: 1 }], marker: 'chest_dreamers_cache' },
      { id: 'sleep', text: 'Burn the incense and sleep at the Echo Pit shrine.', objectives: [{ kind: 'sleep', shrine: ECHO_PIT_SHRINE }], marker: ECHO_PIT_SHRINE },
      {
        id: 'gate', text: "In the dream, the Echo Pit's wall is a door of roots and moonlight. Open the Dreamgate.", objectives: [{ kind: 'interact', object: 'bld_dreamgate' }], marker: 'bld_dreamgate', dream: true,
        // The waking Dreamgate opens with it (rootdeep.ts DREAMGATE_OPEN_FLAG): wake, and step through.
        onComplete: [{ setFlag: DREAMGATE_OPEN_FLAG }],
      },
      { id: 'glade', text: 'Step through to the Waking Glade.', objectives: [{ kind: 'reach', trigger: 'pacha_waking_glade', label: 'The Waking Glade' }], marker: DREAMGATE_ECHO_PIT },
    ],
    // The Dreamgate stays open in the waking world, both ways; the Glade's shrine is a respawn point (P1).
    rewards: [{ xp: 1400 }, { currency: 200 }, { setFlag: DREAMGATE_OPEN_FLAG }],
  },
};

/** Each quest's log clue (merged into quests.ts's QUEST_CLUES); every quest that awards a new item needs one. */
export const DREAM_QUEST_CLUES: Record<string, string> = {
  q_restless_nights: 'A hoop, a feather and a thread, and you sleep with your eyes open.',
};

// ---------------------------------------------------------------- dialogue (docs/dialogue-drafts/dreamersPath.md)

const GRANNY_NOD: DialogueGraph = {
  id: 'granny_nod',
  entry: [
    { if: [{ questDone: 'q_deep_door' }], node: 'after_deep' },
    { if: [{ quest: 'q_deep_door', status: 'active' }], node: 'after_a4' },
    { if: [{ questDone: 'q_beyond_the_plane' }], node: 'after_a4' },
    { if: [{ quest: 'q_beyond_the_plane', status: 'active', step: 3 }], node: 'a4_done' },
    { if: [{ quest: 'q_beyond_the_plane', status: 'active' }], node: 'a4_busy' },
    { if: [{ quest: 'q_beyond_the_plane', status: 'available' }], node: 'a4_hint' },
    { if: [{ quest: 'q_holding_on', status: 'active', step: 3 }], node: 'a3_voice_hint' },
    { if: [{ quest: 'q_holding_on', status: 'active' }], node: 'a3_busy' },
    { if: [{ quest: 'q_holding_on', status: 'available' }], node: 'a3_offer' },
    { if: [{ quest: 'q_first_dream', status: 'active', step: 4 }], node: 'a2_done' },
    { if: [{ quest: 'q_first_dream', status: 'active', step: 0 }], node: 'a2_busy_start' },
    { if: [{ quest: 'q_first_dream', status: 'active' }], node: 'a2_busy' },
    { if: [{ quest: 'q_first_dream', status: 'available' }], node: 'a2_offer' },
    { if: [{ quest: 'q_restless_nights', status: 'active', step: 3 }], node: 'a1_done' },
    { if: [{ quest: 'q_restless_nights', status: 'active', step: 2 }], node: 'a1_busy' },
    { if: [{ quest: 'q_restless_nights', status: 'active', step: 1 }], node: 'a1_parts' },
    { if: [{ quest: 'q_restless_nights', status: 'active', step: 0 }], node: 'a1_early' },
    { node: 'early' },
  ],
  nodes: {
    early: { speaker: 'Granny Nod', text: 'Mm? Oh, hello, dear. I was dreaming of soup. Come back when you have been sleeping badly. Or when Elder Pepe sends you.' },

    // A1 "Restless Nights"
    a1_early: { speaker: 'Granny Nod', text: 'Elder Pepe has not finished fretting at you yet, has he? Go on. I will be here, nodding off.' },
    a1_parts: {
      speaker: 'Granny Nod',
      text: 'So you talk in your sleep! Everyone does, dear. Mine are just louder. We shall make you a Dreamcatcher.',
      next: 'a1_parts2',
    },
    a1_parts2: {
      speaker: 'Granny Nod',
      text: 'A willow hoop, a feather that has seen the sky, and a little moon thread. The Millrun bank, the beacon, and Tansy the Weaver.',
    },
    a1_busy: { speaker: 'Granny Nod', text: "The hoop is in an old basket on the Millrun bank. The feather is in a nest on the beacon. The thread is Tansy's. Mind the birds." },
    a1_done: {
      speaker: 'Granny Nod',
      text: 'Hoop, feather, thread. Oh, lovely. Hold still while I tie it on you. There. Now you may sleep at a shrine and be awake in there.',
      next: 'a1_done2',
    },
    a1_done2: {
      speaker: 'Granny Nod',
      text: 'Dreams are shy at first, so do not mind it if it feels odd. Come to me once you have slept at the Shrine of First Light.',
      next: 'a2_offer',
    },

    // A2 "The First Dream"
    a2_offer: {
      speaker: 'Granny Nod',
      text: 'The trick is to ask yourself, in a dream, whether you are dreaming. Nobody ever does. Sleep at the Shrine of First Light and try.',
      choices: [
        { text: 'I will try.', do: [{ startQuest: 'q_first_dream' }] },
        { text: 'Not tonight.' },
      ],
    },
    a2_busy_start: { speaker: 'Granny Nod', text: 'The Shrine of First Light, dear. Touch it and choose Sleep. The Dreamcatcher does the rest. Do try not to snore.' },
    a2_busy: {
      speaker: 'Granny Nod',
      text: 'Read things twice. Signposts, clocks, your own hands. In a dream they never say the same thing twice. Then find the three signs.',
    },
    a2_done: {
      speaker: 'Granny Nod',
      text: 'There you are! Three signs found and a page from under the moon. You were lucid, dear. The hardest part of dreaming is knowing you do it.',
      next: 'a2_done2',
    },
    a2_done2: { speaker: 'Granny Nod', text: 'Keep the page, it is yours. The next dream will push back, mind. Dreams do, when you hold them still.', next: 'a3_offer' },

    // A3 "Holding On"
    a3_offer: {
      speaker: 'Granny Nod',
      text: 'A held dream is a crowded dream. Fadelings gather round anyone who stays lucid. Try the Watchtower Shrine, and stay steady.',
      choices: [
        { text: 'How do I stay steady?', next: 'a3_how' },
        { text: 'I will hold on.', do: [{ startQuest: 'q_holding_on' }] },
        { text: 'Another night.' },
      ],
    },
    a3_how: {
      speaker: 'Granny Nod',
      text: "Glowing motes, dear. Dream anchors. Touch one and you remember who you are. A Fadeling's touch does the opposite, so do not dawdle.",
      choices: [
        { text: 'I will hold on.', do: [{ startQuest: 'q_holding_on' }] },
        { text: 'Another night.' },
      ],
    },
    a3_busy: { speaker: 'Granny Nod', text: 'Three anchors on the hill, and the big grey one that keeps pulling them away. Touch them first. Fight it after.' },
    a3_voice_hint: {
      speaker: 'Granny Nod',
      text: 'There is a tall shape at the beacon, in the dream. I have seen it in the margins of old journals, and I never knew what to ask it.',
    },

    // A4 "Beyond the Plane" (the Voice gives it; Granny hints, and gets the turn-in)
    a4_hint: { speaker: 'Granny Nod', text: 'The tall one in your dream has more to show you. Sleep at the Watchtower Shrine again, and see where the stairs go.' },
    a4_busy: { speaker: 'Granny Nod', text: 'Stairs of moonlight? Do not look down, dear. If you fall in a dream, all that happens is that you wake up. Still, it is rude.' },
    a4_done: {
      speaker: 'Granny Nod',
      text: 'A rift in the sky, with floating islands and a tower of light? And a seed with a star in it? Oh, dear. Oh, my.',
      next: 'a4_done2',
    },
    a4_done2: { speaker: 'Granny Nod', text: 'That is no dream, Sproto. That is somewhere.', next: 'a4_done3' },
    a4_done3: {
      speaker: 'Granny Nod',
      text: 'The old journals draw it, too. The first Sproto kept one. It ends in the middle of a sentence, on the word "door".',
    },

    // After A4 and after A5
    after_a4: { speaker: 'Granny Nod', text: 'Go and see Collector Pepe. A man who hoards maps will know where a door is. I have only ever dreamed of them.' },
    after_deep: {
      speaker: 'Granny Nod',
      text: "You have been across, haven't you? Your eyes have a different sleep in them. Tell me when you are ready to write it all down.",
    },
  },
};

const VOICE_IN_DREAM: DialogueGraph = {
  id: 'voice_in_dream',
  entry: [
    { if: [{ quest: 'q_beyond_the_plane', status: 'active' }], node: 'a4_busy' },
    { if: [{ questDone: 'q_beyond_the_plane' }], node: 'after' },
    { if: [{ quest: 'q_holding_on', status: 'active', step: 3 }], node: 'a3_voice' },
    { if: [{ quest: 'q_holding_on', status: 'active' }], node: 'a3_early' },
    { if: [{ quest: 'q_beyond_the_plane', status: 'available' }], node: 'a4_offer' },
    { node: 'idle' },
  ],
  nodes: {
    idle: { speaker: 'The Voice in the Dream', text: 'The moon sits close tonight. Do not mind it. It only wants to be looked at.' },

    // A3 "Holding On": the last step
    a3_early: { speaker: 'The Voice in the Dream', text: 'A moment, sleeper. A held dream is a held breath. Anchors first, and then we may talk.' },
    a3_voice: {
      speaker: 'The Voice in the Dream',
      text: 'Well held, little sleeper. The moon stays where you tell it, when you remember you are the one telling.',
      do: [{ setFlag: 'dream.lucid_plus30' }],
      next: 'a3_voice2',
    },
    a3_voice2: {
      speaker: 'The Voice in the Dream',
      text: 'There is more than this world, little sleeper. You only have to look up.',
      next: 'a4_offer',
    },

    // A4 "Beyond the Plane" (given here, right after A3)
    a4_offer: {
      speaker: 'The Voice in the Dream',
      text: 'Stairs rise where no stair stood. Climb them, and tell me what hangs in the sky.',
      next: 'a4_offer_ask',
    },
    a4_offer_ask: {
      speaker: 'The Voice in the Dream',
      text: 'The way is a dream, but what waits at its end is not. Will you climb?',
      choices: [
        { text: 'I will climb.', do: [{ startQuest: 'q_beyond_the_plane' }] },
        { text: 'Who are you?', next: 'a4_who' },
        { text: 'Not yet.' },
      ],
    },
    a4_who: {
      speaker: 'The Voice in the Dream',
      text: 'A neighbour of your dreams. I looked up once, long ago. The sky has been rather smug about it ever since.',
      next: 'a4_offer_ask',
    },
    a4_busy: {
      speaker: 'The Voice in the Dream',
      text: 'The stairs end at a tear in the sky. At its edge sits a seed, and around the seed sit sleepers. Take one, and leave the others.',
    },
    after: {
      speaker: 'The Voice in the Dream',
      text: 'Wake, little sleeper. The door you want is under the roots, not in the sky. Ask the one who keeps the maps.',
    },
  },
};

/** The village signpost's dream copy (a reality check, objects.ts `dreamNode`): read it twice. Added at build; in the draft's §6. */
const PROP_SIGNPOST_DREAM: DialogueGraph = {
  id: 'prop_signpost_dream',
  entry: [{ node: 'read' }],
  nodes: {
    read: {
      speaker: 'Village Signpost',
      text: 'SPROUTVALE. The green, this way. The well, that way. The Orchard, the long way round.',
      choices: [
        { text: 'Read it again.', next: 'read_again' },
        { text: 'Leave it.' },
      ],
    },
    read_again: { speaker: 'Village Signpost', text: 'ELAVTUORPS. The way, this green. The letters will not keep still. Signposts do not do that. You are dreaming.' },
  },
};

export const DREAM_DIALOGUE: Record<string, DialogueGraph> = { granny_nod: GRANNY_NOD, voice_in_dream: VOICE_IN_DREAM, prop_signpost_dream: PROP_SIGNPOST_DREAM };

// The three characters who already have graphs get new lines only (the draft's §3–§5). Their entry
// rules go where they never hide a turn-in of another quest: each carries a guard for the turn-ins
// that come later in that graph, so an errand already under way is always handed in first.

/**
 * Elder Pepe: after the Skyfire and Elder's Garden offers and turn-ins, before Skyfire's busy line
 * (`a12_busy`), so a Skyfire under way never holds Act One back. Scrapjaw's turn-in is further down.
 */
const ELDER_GUARD: Condition = { not: { quest: 'q_scrapjaw', status: 'active', step: 3 } };
/** Collector Pepe: at the front, but never over the Lost Relics or the Rootdeep turn-in. */
const COLLECTOR_GUARDS: Condition[] = [{ not: { quest: 'q_relics', status: 'active', step: 1 } }, { not: { quest: 'q_rootdeep', status: 'active', step: 5 } }];
/** His line after A5 never hides one of his own offers. */
const COLLECTOR_OFFER_GUARDS: Condition[] = [{ not: { quest: 'q_relics', status: 'available' } }, { not: { quest: 'q_collectors_map', status: 'available' } }];
/** Tansy: at the front, but never over her own turn-in. */
const TANSY_GUARD: Condition = { not: { quest: 'q_weavers_thorns', status: 'active', step: 2 } };

/** The draft's entry rules for one graph, with the guards this placement needs appended to each `if`. */
const guarded = (rules: DialogueGraph['entry'], guards: (node: string) => Condition[]): DialogueGraph['entry'] =>
  rules.map((r) => ({ if: [...(r.if ?? []), ...guards(r.node)], node: r.node }));

export const DREAM_DIALOGUE_PATCHES: readonly DialoguePatch[] = [
  {
    graph: 'elder_pepe',
    before: 'a12_busy',
    entry: guarded([
      { if: [{ quest: 'q_restless_nights', status: 'active', step: 0 }], node: 'a1_brief' },
      { if: [{ quest: 'q_restless_nights', status: 'active' }], node: 'a1_busy' },
      { if: [{ quest: 'q_restless_nights', status: 'available' }, { level: 5 }], node: 'a1_offer' },
      { if: [{ questDone: 'q_restless_nights' }, { not: { flag: 'dialogue.a1.after' } }], node: 'a1_after' },
      { if: [{ questDone: 'q_deep_door' }, { not: { flag: 'dialogue.a5.after' } }], node: 'deep_after' },
    ], () => [ELDER_GUARD]),
    nodes: {
      a1_offer: {
        speaker: 'Elder Pepe',
        text: 'You sleep like the first Sproto, and you talk in your sleep too. Last night it was, "the moon is far too close."',
        choices: [
          { text: 'What should I do?', do: [{ startQuest: 'q_restless_nights' }], next: 'a1_brief' },
          { text: 'I was not asleep.', do: [{ startQuest: 'q_restless_nights' }], next: 'a1_joke' },
          { text: 'Not now.' },
        ],
      },
      a1_joke: { speaker: 'Elder Pepe', text: 'You were snoring on my porch, dear Sproto. The cat left. Go and ask Granny Nod.', next: 'a1_brief' },
      a1_brief: {
        speaker: 'Elder Pepe',
        text: 'Granny Nod reads dreams. Anyone can point you to her house; it is the one that is always dozing. Do not let her pour you tea.',
      },
      a1_busy: { speaker: 'Elder Pepe', text: 'Granny Nod will know what to do with a sleeper like you. Ask her about the hoop and the feather, and keep away from the tea.' },
      a1_after: {
        speaker: 'Elder Pepe',
        text: 'That hoop suits you. Do not lose it. I lost a nightcap once, and the whole barn dreamed of ducks for a week.',
        do: [{ setFlag: 'dialogue.a1.after' }],
      },
      deep_after: {
        speaker: 'Elder Pepe',
        text: 'You have the look of someone who has been somewhere. Not this hill, I take it. Well. Mind the door when you come back through.',
        do: [{ setFlag: 'dialogue.a5.after' }],
      },
    },
  },
  {
    graph: 'collector_pepe',
    before: 'rootdeep_after',
    entry: guarded([
      { if: [{ quest: 'q_deep_door', status: 'active', step: 0 }], node: 'a5_brief' },
      { if: [{ quest: 'q_deep_door', status: 'active' }], node: 'a5_busy' },
      { if: [{ quest: 'q_deep_door', status: 'available' }], node: 'a5_offer' },
      { if: [{ questDone: 'q_deep_door' }], node: 'a5_after' },
    ], (node) => (node === 'a5_after' ? [...COLLECTOR_GUARDS, ...COLLECTOR_OFFER_GUARDS] : COLLECTOR_GUARDS)),
    nodes: {
      a5_offer: {
        speaker: 'Collector Pepe',
        text: 'There is always one more mark on an old map. This one was in the margin: a pit, an echo, and the single word "sleep".',
        choices: [
          { text: 'The Echo Pit? Show me where.', do: [{ startQuest: 'q_deep_door' }], next: 'a5_brief' },
          { text: 'Another time.' },
        ],
      },
      a5_brief: {
        speaker: 'Collector Pepe',
        text: 'Down in the Rootdeep, where the echo comes back wrong. Go with your eyes open and your Dreamcatcher on. Mind the grubs.',
      },
      a5_busy: { speaker: 'Collector Pepe', text: 'The Echo Pit, deep in the Rootdeep. The grubs there walk in their sleep. There is a cache in their nest, and I want to hear what is in it.' },
      a5_after: {
        speaker: 'Collector Pepe',
        text: 'A door, in my own cave, and I never found it. I am not angry. I am a little angry. Take your time out there.',
      },
    },
  },
  {
    graph: 'weaver_tansy',
    before: 'after',
    entry: guarded([
      { if: [{ quest: 'q_restless_nights', status: 'active', step: 2 }, { not: { flag: 'dream.thread_given' } }], node: 'a1_thread' },
      { if: [{ quest: 'q_restless_nights', status: 'active', step: 2 }], node: 'a1_thread_after' },
    ], () => [TANSY_GUARD]),
    nodes: {
      a1_thread: {
        speaker: 'Tansy the Weaver',
        text: 'Moon thread, for a Dreamcatcher? I keep a spool for just that. It only shows at night, and it tangles in your dreams. Take it.',
        do: [{ give: 'itm_moon_thread' }, { setFlag: 'dream.thread_given' }],
      },
      a1_thread_after: { speaker: 'Tansy the Weaver', text: 'That is the last of the moon thread until the next full moon. Use it kindly, and do not knit it into a scarf.' },
    },
  },
];
