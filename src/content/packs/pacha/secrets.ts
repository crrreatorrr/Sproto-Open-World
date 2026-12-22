/**
 * What the Grand Wizard's finding tools find (expansion plan §6.6, §6.10's side quests): Pacha's
 * hidden groves and the Library Pages, the Ley Stones, the dream secrets, the Starweave set, and
 * "Pip's Echo". P5b's half of Pacha's quests; P5a's (`quests.ts`, `gifts.ts`, `wizard.ts`) has the
 * main chain, the Glade's grove (`illusion_glade`, `grove_cache_glade`), the first Ley Stone
 * (`ley_sproutvale_1`, with `cache_ley_sproutvale_1`) and the Grand Wizard's graph. Wandwright Fennel,
 * who gives "Lost Pages", is in fennel.ts. The lines here for the Grand Wizard, Pip and Granny Nod
 * join their graphs by `dialoguePatches` (each spliced in before an existing rule and guarded, so it
 * never hides another quest's turn-in).
 *
 * - **Groves:** each of the four lands' groves (a hedge ring baked in world-src/pacha) has an
 *   illusion wall on its open side (`hidden: 'illusion'`, which never stands), a Grove Cache that
 *   the Seer's Eye must show before it opens, and a Grove Heart (a flower tagged `grove`, for the
 *   Starlit Map). The Glade's grove is P5a's; its Library Page is in a cache of its own here.
 * - **Library Pages:** one in each grove's cache and one behind a shelf in the Moonlit Library that
 *   is not there. Wandwright Fennel's "Lost Pages" wants all six.
 * - **Ley Stones:** two in each waking region (`ley_<region>_<n>`, tagged `ley`), each with a
 *   Wizard's Cache beside it (`cache_ley_<region>_<n>`). "Ley Lines" asks for all twelve.
 * - **Dream secrets:** one in each waking region near a shrine: a ring of moonlight there only in a
 *   dream (`layer: 'dream'`), round a Dream Cache that is a dream's alone too. Granny Nod's "Dream
 *   Secrets" gives a Starweave charm for each region pair (south, middle, north): the last as its reward.
 *
 * Every cache holds Sprouts and Magic Mastery XP (`ChestDef.masteryXp`), tuned for levels 20–30.
 * Every spot was found on the baked world (tests/content/pacha-secrets.test.ts walks to each one):
 * flat, dry, clear of props and out of every camp's sight. In Sproutvale and the west of Bellmere
 * they keep 160 m from where the camps e2e measures draw calls. Dialogue and quest-log text are the
 * draft's (docs/dialogue-drafts/pacha.md), pending the owner's review.
 *
 * Pure data; only `import type` from the registries.
 */
import type { DialogueGraph } from '../../dialogue';
import type { ItemDef } from '../../items';
import type { NpcDef } from '../../npcs';
import type { ObjectDef } from '../../objects';
import type { Condition, QuestDef } from '../../quests';
import type { ChestDef } from '../../loot';
import type { ObstaclePlacement, Placement, RegionContent } from '../../world/sproutvaleContent';
import type { DialoguePatch } from '../c4';

// ---------------------------------------------------------------- ids

/** The base game's finding tools (content/items.ts). */
const LEY_COMPASS = 'ley_compass';

export const LIBRARY_PAGE = 'itm_library_page';
export const STARWEAVE_ROBE = 'itm_starweave_robe';
export const STARWEAVE_CHARMS = ['itm_starweave_charm_1', 'itm_starweave_charm_2', 'itm_starweave_charm_3'] as const;
/** The Echo of Pip's reward: mana back for every woven spell. */
export const ECHO_CHARM = 'itm_echo_charm';
export const DREAMERS_CROOK = 'itm_staff_dreamers_crook';

export const SECRET_QUEST_IDS = ['q_lost_pages', 'q_pips_echo', 'q_ley_lines', 'q_dream_secrets'] as const;

/** The waking regions, as the ids name them. */
export type SecretRegion = 'sproutvale' | 'bellmere' | 'willowrun' | 'maple' | 'frostspine' | 'veilfalls';

/** Cache contents (Sprouts, Mastery XP) by kind, for levels 20–30 (content/mastery.ts's table reaches rank 10 at 24,000). */
const WIZARDS_CACHE = { sprouts: 120, masteryXp: 150 } as const;
const GROVE_CACHE = { sprouts: 200, masteryXp: 250 } as const;
const DREAM_CACHE = { sprouts: 180, masteryXp: 200 } as const;
const CACHE_MODEL = 'prop_pacha_caches';

type Pos = [number, number, number];

// ---------------------------------------------------------------- the groves (Pacha, §6.2 and §6.6)

/** A land's grove: its illusion wall on the hedge ring's open side, its cache and its heart, at the back. */
interface Grove {
  land: 'embers' | 'frost' | 'storms' | 'bells';
  /** The baked illusion hedge (world-src/pacha/placements.json `pacha_illusion_hedge`) and its yaw. */
  wall: [number, number, number];
  yaw: number;
  cache: Pos;
  heart: Pos;
}

/** The hedge's collider at its 1.15 scale (pacha_hedge_wall's half [6, 1.6, 0.8]). */
const HEDGE_HALF: [number, number, number] = [6.9, 1.84, 0.92];

export const PACHA_GROVES: readonly Grove[] = [
  { land: 'embers', wall: [5843.2, 40, 330], yaw: Math.PI / 2, cache: [5853.2, 40, 331.5], heart: [5850.5, 40, 327.5] },
  { land: 'frost', wall: [5176.8, 40, 330], yaw: Math.PI / 2, cache: [5166.8, 40, 331.5], heart: [5169.5, 40, 327.5] },
  { land: 'storms', wall: [5699.43, 83.7, 657.93], yaw: 0, cache: [5698, 83.7, 668.2], heart: [5702, 83.7, 665.5] },
  { land: 'bells', wall: [5176.8, 40, 720], yaw: Math.PI / 2, cache: [5166.8, 40, 721.5], heart: [5169.5, 40, 717.5] },
];

/** The Glade grove's Library Page (P5a's grove: its wall and its tools' cache are `illusion_glade`, `grove_cache_glade`). */
export const GLADE_PAGE_CACHE = { id: 'grove_page_glade', pos: [5608.5, 40.8, 68.6] as Pos };

/** The Moonlit Library's page: behind a shelf that is not there, in the gap between the west wall's two shelves. */
export const LIBRARY_PAGE_CACHE = { id: 'cache_library_page', pos: [5295.7, 46, 602.85] as Pos };
const LIBRARY_ILLUSION: ObstaclePlacement = {
  id: 'illusion_library', model: 'bld_illusion_wall', hidden: 'illusion', pos: [5297.05, 46, 602.85], yaw: Math.PI / 2,
  shape: { kind: 'box', half: [5, 2, 0.5], yaw: Math.PI / 2 },
};

/** Every Library Page's cache, in "Lost Pages" order: the five groves, then the Library. */
export const PAGE_CACHES: readonly string[] = [GLADE_PAGE_CACHE.id, ...PACHA_GROVES.map((g) => `grove_cache_${g.land}`), LIBRARY_PAGE_CACHE.id];

// ---------------------------------------------------------------- the Ley Stones (§6.6)

export interface LeySite {
  id: string;
  region: SecretRegion;
  stone: Pos;
  cache: Pos;
}

/**
 * Each stone, and its Wizard's Cache 2.5 m to the east (west where a tree stands there), facing the stone.
 * `ley_sproutvale_1` is P5a's ("The Wizard's Gifts" sends you to it).
 */
export const LEY_SITES: readonly LeySite[] = ([
  // Sproutvale: past the quarry's east rim, 177 m from the nearest shrine.
  ['sproutvale', 2, 492, 11.9, 420],
  // Bellmere: the southern fields, and the far east beyond the keep.
  ['bellmere', 1, 920, 10.3, 78],
  ['bellmere', 2, 1508, 12.4, 150],
  // The Maple Terraces: the west wall's foot, and the east edge.
  ['maple', 1, 42, 22, 806],
  ['maple', 2, 492, 17.2, 950],
  // The Willowrun: the east bank's woods, and the north-west woods.
  ['willowrun', 1, 1472, 17.1, 752],
  ['willowrun', 2, 926, 12.7, 1292],
  // The Frostspine: the south-west pines, and the high east forest.
  ['frostspine', 1, 156, 48.9, 1590, -1],
  ['frostspine', 2, 666, 120.8, 2328],
  // The Veilfalls: the east shelf, and the western slope.
  ['veilfalls', 1, 1500, 58.5, 1830],
  ['veilfalls', 2, 960, 76.1, 2142, -1],
] as const).map(([region, n, x, y, z, side = 1]) => ({ id: `ley_${region}_${n}`, region, stone: [x, y, z], cache: [x + 2.5 * side, y, z] }));

/** All twelve stones "Ley Lines" asks for: P5a's first, then these. */
export const LEY_STONE_IDS: readonly string[] = ['ley_sproutvale_1', ...LEY_SITES.map((s) => s.id)];

// ---------------------------------------------------------------- the dream secrets (§6.6)

export interface DreamSecret {
  region: SecretRegion;
  name: string;
  /** The shrine to sleep at, the nearest one. */
  shrine: string;
  cache: Pos;
  /** Moonlight blocks (the dream stairs' look): [dx, dz, half x, height above ground, half z, yaw]. */
  blocks: readonly (readonly [number, number, number, number, number, number])[];
}

/** A post of moonlight, `h` m tall. */
const post = (dx: number, dz: number, h = 3): [number, number, number, number, number, number] => [dx, dz, 0.3, h, 0.3, 0];
/** A wall of moonlight `w` m long, `h` m tall. */
const wall = (dx: number, dz: number, w: number, h: number, yaw = 0): [number, number, number, number, number, number] => [dx, dz, w / 2, h, 0.15, yaw];

export const DREAM_SECRETS: readonly DreamSecret[] = [
  // A lane of posts out of the south fields, in the Shrine of First Light's dreams.
  { region: 'sproutvale', name: 'The Moonlit Lane', shrine: 'shrine_first_light', cache: [318, 12.8, 18], blocks: [post(-2.5, -3), post(2.5, -3), post(-2.5, 3), post(2.5, 3)] },
  // Over the North Gardens: a garden of moonlight walls, as if a roof had grown one.
  { region: 'bellmere', name: 'The Roof Garden', shrine: 'shrine_north_gardens', cache: [842, 15.2, 324], blocks: [wall(0, 3.5, 6, 1.5), wall(-3.5, 0, 6, 1.5, Math.PI / 2), wall(3.5, 0, 6, 1.5, Math.PI / 2)] },
  // Beside the gravel garden: three tiers of a pagoda's ghost.
  { region: 'maple', name: 'The Floating Pagoda', shrine: 'shrine_garden', cache: [288, 22, 890], blocks: [post(-3, -3, 5), post(3, -3, 5), post(-3, 3, 5), post(3, 3, 5)] },
  // By the cliffside shrine: two tall piers of a bridge that ends in the air.
  { region: 'willowrun', name: 'The Cloud Bridge', shrine: 'shrine_cliffside', cache: [974, 10.9, 1094], blocks: [wall(-3.5, 0, 2, 6, Math.PI / 2), wall(3.5, 0, 2, 6, Math.PI / 2)] },
  // Below the Eyrie: a stair of moonlight that climbs to nowhere.
  { region: 'frostspine', name: 'The Stair to Nowhere', shrine: 'shrine_eyrie', cache: [276, 112, 2244], blocks: [[3.5, -1.5, 0.8, 1, 0.6, 0], [3.5, 0, 0.8, 2, 0.6, 0], [3.5, 1.5, 0.8, 3, 0.6, 0]] },
  // Under the amphitheatre: a veil of moonlight that is not water.
  { region: 'veilfalls', name: 'Behind the Veil', shrine: 'shrine_amphitheatre', cache: [1188, 20, 1638], blocks: [wall(0, 3.5, 7, 4)] },
];

export const dreamCacheId = (r: SecretRegion): string => `cache_dream_${r}`;

// ---------------------------------------------------------------- items

export const SECRET_ITEMS: Record<string, ItemDef> = {
  [LIBRARY_PAGE]: { id: LIBRARY_PAGE, name: 'Library Page', kind: 'quest', rarity: 'rare', blurb: 'A torn page. The words on it will not keep still.', stacks: true },
  [STARWEAVE_ROBE]: {
    id: STARWEAVE_ROBE, name: 'Starweave Robe', kind: 'robe', rarity: 'epic', blurb: 'Stars drift across it. Woven from the light the Ley Stones hold.',
    robe: { physical: 14, arcane: 20, tint: 0x1a1a40 },
  },
  [STARWEAVE_CHARMS[0]]: { id: STARWEAVE_CHARMS[0], name: 'Starweave Knot', kind: 'charm', rarity: 'epic', blurb: 'Woven spells hit 25% harder.', charm: { wovenBonus: 0.25 } },
  [STARWEAVE_CHARMS[1]]: { id: STARWEAVE_CHARMS[1], name: 'Starweave Thread', kind: 'charm', rarity: 'epic', blurb: '+4 mana per melee hit.', charm: { manaPerHit: 4 } },
  [STARWEAVE_CHARMS[2]]: { id: STARWEAVE_CHARMS[2], name: 'Starweave Star', kind: 'charm', rarity: 'epic', blurb: '+15% defense.', charm: { defense: 1.15 } },
  [ECHO_CHARM]: { id: ECHO_CHARM, name: 'Echo Charm', kind: 'charm', rarity: 'epic', blurb: '+6 mana for each woven spell. It hums a little, in bronze.', charm: { manaPerWoven: 6 } },
};

// ---------------------------------------------------------------- objects

const LEY_STONE = (id: string): ObjectDef => ({ id, name: 'Ley Stone', verb: 'Touch', model: 'prop_ley_stone', tag: 'ley' });
const GROVE_HEART = (id: string): ObjectDef => ({ id, name: 'Grove Heart', verb: 'Touch', model: 'prop_pacha_flora', tag: 'grove' });

export const SECRET_OBJECTS: Record<string, ObjectDef> = {
  ...Object.fromEntries(LEY_SITES.map((s) => [s.id, LEY_STONE(s.id)])),
  ...Object.fromEntries(PACHA_GROVES.map((g) => [`grove_heart_${g.land}`, GROVE_HEART(`grove_heart_${g.land}`)])),
  // "Pip's Echo": the great bell, rung once more for the echo. The main quest's bells are used up by then.
  pip_echo_bell: {
    id: 'pip_echo_bell', name: 'The Great Bell', verb: 'Ring', model: 'lever',
    requires: [{ quest: 'q_pips_echo', status: 'active', step: 1 }], refusal: 'The bell hangs still. It is listening for someone.',
  },
};

// ---------------------------------------------------------------- characters

export const SECRET_NPCS: Record<string, NpcDef> = {
  // Pacha's echo of Bellmere's bell-ringer: a see-through greybox 1.3 m tall (§6.7).
  echo_of_pip: { id: 'echo_of_pip', name: 'The Echo of Pip', model: 'npc_echo_of_pip', dialogue: 'echo_of_pip', body: { radius: 0.3, height: 1.3 } },
};

// ---------------------------------------------------------------- placements

const at = (id: string, [x, y, z]: Pos, yaw = 0, extra: Partial<Placement> = {}): Placement => ({ id, pos: [x, y, z], yaw, ...extra });
const cache = (id: string, contents: { sprouts: number; masteryXp: number }, items: ChestDef['items'] = []): ChestDef => ({ id, items, ...contents, model: CACHE_MODEL });

export const SECRET_REGION: Partial<RegionContent> = {
  npcs: [
    // In the Waking Glade, on its north side, looking towards the Spire.
    { ...at('echo_of_pip', [5530, 40, 195], Math.PI * 0.8), npc: 'echo_of_pip' },
  ],
  chests: [
    // The groves' caches: hidden until the Seer's Eye shows them.
    ...PACHA_GROVES.map((g) => ({ ...at(`grove_cache_${g.land}`, g.cache, g.yaw + Math.PI, { hidden: 'illusion' }), chest: cache(`grove_cache_${g.land}`, GROVE_CACHE, [{ item: LIBRARY_PAGE, count: 1 }]) })),
    { ...at(GLADE_PAGE_CACHE.id, GLADE_PAGE_CACHE.pos, Math.PI, { hidden: 'illusion' }), chest: cache(GLADE_PAGE_CACHE.id, GROVE_CACHE, [{ item: LIBRARY_PAGE, count: 1 }]) },
    { ...at(LIBRARY_PAGE_CACHE.id, LIBRARY_PAGE_CACHE.pos, Math.PI / 2, { hidden: 'illusion' }), chest: cache(LIBRARY_PAGE_CACHE.id, GROVE_CACHE, [{ item: LIBRARY_PAGE, count: 1 }]) },
    // The Wizard's Caches, beside their stones.
    ...LEY_SITES.map((s) => ({ ...at(`cache_${s.id}`, s.cache, s.cache[0] > s.stone[0] ? -Math.PI / 2 : Math.PI / 2), chest: cache(`cache_${s.id}`, WIZARDS_CACHE) })),
    // The Dream Caches: there only while you dream.
    ...DREAM_SECRETS.map((d) => ({ ...at(dreamCacheId(d.region), d.cache, 0, { layer: 'dream' }), chest: cache(dreamCacheId(d.region), DREAM_CACHE) })),
  ],
  objects: [
    ...LEY_SITES.map((s) => at(s.id, s.stone)),
    ...PACHA_GROVES.map((g) => at(`grove_heart_${g.land}`, g.heart)),
    // In Bellmere's bell yard, a few steps from the new bell (far enough that each is the one you face).
    at('pip_echo_bell', [786, 14.5, 248]),
  ],
  obstacles: [
    ...PACHA_GROVES.map((g): ObstaclePlacement => ({
      id: `illusion_${g.land}`, model: 'bld_illusion_wall', hidden: 'illusion', pos: g.wall, yaw: g.yaw, shape: { kind: 'box', half: HEDGE_HALF, yaw: g.yaw },
    })),
    LIBRARY_ILLUSION,
    // An obstacle's box sinks 1 m into the ground (sim/physics): a block `h` m tall has half height (h + 1) / 2.
    ...DREAM_SECRETS.flatMap((d) => d.blocks.map(([dx, dz, hx, h, hz, yaw], i): ObstaclePlacement => ({
      id: `dream_secret_${d.region}_${i + 1}`, model: 'dream_stairs', layer: 'dream', pos: [d.cache[0] + dx, d.cache[1], d.cache[2] + dz], yaw,
      shape: { kind: 'box', half: [hx, (h + 1) / 2, hz], yaw },
    }))),
  ],
  triggers: [
    // Each dream secret's place, for the map and the Starlit Map's sense of where you have dreamt.
    ...DREAM_SECRETS.map((d) => ({ id: `dream_secret_${d.region}`, pos: d.cache, radius: 8 })),
  ],
};

// ---------------------------------------------------------------- quests (§6.10; quest-log text from the draft)

const DREAM_PAIRS: readonly [string, SecretRegion, SecretRegion, string][] = [
  ['secrets_south', 'sproutvale', 'bellmere', 'Sleep at shrines in Sproutvale and Bellmere, find their dream secrets, and open each Dream Cache.'],
  ['secrets_middle', 'maple', 'willowrun', 'Sleep at shrines in the Maple Terraces and the Willowrun, find their dream secrets, and open each Dream Cache.'],
  ['secrets_north', 'frostspine', 'veilfalls', 'Sleep at shrines in the Frostspine and the Veilfalls, find their dream secrets, and open each Dream Cache.'],
];

export const SECRET_QUESTS: Record<string, QuestDef> = {
  q_lost_pages: {
    id: 'q_lost_pages', title: 'Lost Pages', giver: 'fennel', kind: 'side',
    prereq: [{ questDone: 'q_wizards_gifts' }],
    steps: [
      {
        id: 'pages', text: 'Find the six Library Pages: one in each hidden grove, one behind an illusion wall in the Library.', clue: 'shimmer', marker: 'pacha_moonlit_library',
        objectives: [{ kind: 'collect', item: LIBRARY_PAGE, count: 6 }],
      },
      {
        id: 'return', text: 'Bring the pages to Wandwright Fennel.', marker: 'fennel',
        objectives: [{ kind: 'collect', item: LIBRARY_PAGE, count: 6, consume: true }, { kind: 'talk', npc: 'fennel', node: 'lp_done' }],
      },
    ],
    rewards: [{ xp: 2500 }, { give: DREAMERS_CROOK }],
  },
  q_pips_echo: {
    id: 'q_pips_echo', title: "Pip's Echo", giver: 'echo_of_pip', kind: 'side',
    // Its giver is in Pacha: not on offer (nor led to) before the way there opens (QA QST-03).
    prereq: [{ questDone: 'q_deep_door' }],
    steps: [
      { id: 'pip', text: 'Find the boy who rings the bell: talk to Pip in Bellmere.', objectives: [{ kind: 'talk', npc: 'pip', node: 'pe_pip' }], marker: 'pip' },
      { id: 'bell', text: 'Ring the great bell in Bellmere.', objectives: [{ kind: 'interact', object: 'pip_echo_bell' }], marker: 'pip_echo_bell' },
      { id: 'return', text: 'Tell the Echo of Pip what the bell sounded like.', objectives: [{ kind: 'talk', npc: 'echo_of_pip', node: 'pe_done' }], marker: 'echo_of_pip' },
    ],
    rewards: [{ xp: 1800 }, { give: ECHO_CHARM }],
  },
  q_ley_lines: {
    id: 'q_ley_lines', title: 'Ley Lines', giver: 'grand_wizard', kind: 'side',
    prereq: [{ hasItem: LEY_COMPASS }],
    steps: [
      {
        // The Ley Compass is the guide: the quest compass stays dark.
        id: 'stones', text: 'Touch all twelve Ley Stones in the waking world, two in each region.', clue: 'shimmer',
        objectives: LEY_STONE_IDS.map((object) => ({ kind: 'interact' as const, object, label: 'Ley Stone' })),
      },
    ],
    rewards: [{ xp: 4000 }, { masteryXp: 600 }, { give: STARWEAVE_ROBE }],
  },
  q_dream_secrets: {
    id: 'q_dream_secrets', title: 'Dream Secrets', giver: 'granny_nod', kind: 'side',
    prereq: [{ questDone: 'q_deep_door' }],
    // A charm for every two secrets: a step for each pair of regions, the last pair's charm the quest's
    // reward. A cache opened early still counts.
    steps: DREAM_PAIRS.map(([id, a, b, text], i) => ({
      id, text, clue: 'shimmer' as const,
      objectives: [a, b].map((r) => ({ kind: 'interact' as const, object: dreamCacheId(r), label: 'Dream Cache' })),
      ...(i < DREAM_PAIRS.length - 1 ? { onComplete: [{ give: STARWEAVE_CHARMS[i] }] } : {}),
    })),
    rewards: [{ xp: 3000 }, { currency: 500 }, { give: STARWEAVE_CHARMS[DREAM_PAIRS.length - 1] }],
  },
};

/** Each quest's log clue (quests.ts's QUEST_CLUES): every quest that awards a new item has one. */
export const SECRET_QUEST_CLUES: Record<string, string> = {
  q_lost_pages: 'A staff that wants to be a book, and a moon caught in its crook.',
  q_pips_echo: 'A little bronze is left over when a bell stops ringing.',
  q_ley_lines: 'Twelve stones hum one light, and it can be worn.',
  q_dream_secrets: 'What the waking world does not have, the dream will lend you, two by two.',
};

// ---------------------------------------------------------------- dialogue (docs/dialogue-drafts/pacha.md, as written)

export const ECHO_OF_PIP: DialogueGraph = {
  id: 'echo_of_pip',
  entry: [
    { if: [{ quest: 'q_pips_echo', status: 'active', step: 2 }], node: 'pe_done' },
    { if: [{ quest: 'q_pips_echo', status: 'active' }], node: 'pe_busy' },
    { if: [{ quest: 'q_pips_echo', status: 'available' }], node: 'pe_offer' },
    { if: [{ questDone: 'q_pips_echo' }], node: 'after' },
    { node: 'idle' },
  ],
  nodes: {
    idle: { speaker: 'The Echo of Pip', text: 'Ding. Dong. Ding... No. It was not like that. Have you seen the boy who rings the bell?' },
    pe_offer: {
      speaker: 'The Echo of Pip',
      text: 'I am looking for the boy who rings the bell. I have his sound, but I forgot his face. Do you know him?',
      choices: [
        { text: 'I will find him.', do: [{ startQuest: 'q_pips_echo' }], next: 'pe_brief' },
        { text: 'Who are you?', next: 'pe_who' },
        { text: 'Not now.' },
      ],
    },
    pe_who: {
      speaker: 'The Echo of Pip',
      text: 'I am what is left when a bell stops ringing, and someone is still listening. Pacha keeps those. I do not know whose I am.',
      next: 'pe_offer',
    },
    pe_brief: {
      speaker: 'The Echo of Pip',
      text: 'He lives where the bell is. In Bellmere. Ask him, and ring it for me, and come back, and tell me what it sounded like.',
    },
    pe_busy: { speaker: 'The Echo of Pip', text: 'Bellmere. The boy who rings the bell. Ask him, then ring it. Please. I can almost remember.' },
    pe_done: {
      speaker: 'The Echo of Pip',
      text: 'Oh. Oh, that is the sound. It is me. I mean, it is him. I am very glad. I think I am going to go now. Ding...',
    },
    after: { speaker: 'The Echo of Pip', text: 'Ding. Dong. A little more bronze in the evening. Thank you.' },
  },
};

export const SECRET_DIALOGUE: Record<string, DialogueGraph> = { echo_of_pip: ECHO_OF_PIP };

/** Granny's "Dream Secrets" lines never cover "The Last Verse"'s page (P5a's `lv_page`, also before `after_deep`). */
const NOT_LAST_PAGE: Condition = { not: { quest: 'q_last_verse', status: 'active', step: 1 } };

export const SECRET_DIALOGUE_PATCHES: readonly DialoguePatch[] = [
  // The Grand Wizard: after every turn-in, busy line and offer of his own, just before his hub.
  {
    graph: 'grand_wizard',
    before: 'hub',
    entry: [
      { if: [{ questDone: 'q_ley_lines' }, { not: { flag: 'wiz.heard.ley' } }], node: 'ley_done' },
      { if: [{ hasItem: LEY_COMPASS }, { quest: 'q_ley_lines', status: 'available' }], node: 'ley_info' },
    ],
    nodes: {
      ley_info: {
        speaker: 'The Grand Wizard',
        text: 'Twelve Ley Stones in your world, two to a region, each hiding a cache. Touch them all, and the Starweave robe is yours.',
        choices: [
          { text: 'I will find them.', if: [{ quest: 'q_ley_lines', status: 'available' }], do: [{ startQuest: 'q_ley_lines' }] },
          { text: 'Back.', next: 'work_menu' },
        ],
      },
      ley_done: {
        speaker: 'The Grand Wizard',
        text: 'Twelve stones, and not one sulked! The Starweave robe is woven from the same light they hold. It suits you. Stars drift across it. Mind the hem.',
        do: [{ setFlag: 'wiz.heard.ley' }],
      },
    },
  },
  // Pip the Bell-ringer. The Echo's talk step comes first of all, after only the talks his own
  // Bellmere quests are waiting on (the clapper handed back, the birds he saw), so his other lines
  // never hide it (QA QST-02). Its busy line waits behind his own, ahead of the purse's offer.
  {
    graph: 'pip',
    before: 'purse_busy',
    entry: [
      {
        if: [
          { quest: 'q_pips_echo', status: 'active', step: 0 },
          { not: { quest: 'q_bellmere_sticky_feathers', status: 'active', step: 2 } },
          { not: { quest: 'q_bellmere_silent_bell', status: 'active', step: 2 } },
        ],
        node: 'pe_pip',
      },
    ],
    nodes: {},
  },
  {
    graph: 'pip',
    before: 'purse_offer',
    entry: [{ if: [{ quest: 'q_pips_echo', status: 'active', step: 1 }], node: 'pe_pip_busy' }],
    nodes: {
      pe_pip: {
        speaker: 'Pip the Bell-ringer',
        text: 'An echo of me, in another world? Looking for me? Ha! Tell it that is easy. Ring the bell, and it will hear.',
      },
      pe_pip_busy: { speaker: 'Pip the Bell-ringer', text: 'Go on, give the big bell a ring. Gently. I am not supposed to say that to anyone. Say it was your idea.' },
    },
  },
  // Granny Nod: before `after_deep`, the rule every later visit lands on.
  {
    graph: 'granny_nod',
    before: 'after_deep',
    entry: [
      { if: [{ quest: 'q_dream_secrets', status: 'active' }, NOT_LAST_PAGE], node: 'ds_busy' },
      { if: [{ quest: 'q_dream_secrets', status: 'available' }, NOT_LAST_PAGE], node: 'ds_offer' },
      { if: [{ questDone: 'q_dream_secrets' }, NOT_LAST_PAGE, { not: { flag: 'granny.heard.secrets' } }], node: 'ds_after' },
    ],
    nodes: {
      ds_offer: {
        speaker: 'Granny Nod',
        text: 'Now that you sleep so well, dear, I have a favour. Six places that exist only in dreams, one in each region. Each hides a cache.',
        choices: [
          { text: 'I will find them.', do: [{ startQuest: 'q_dream_secrets' }], next: 'ds_brief' },
          { text: 'How do I find a dream place?', next: 'ds_how' },
          { text: 'Another night.' },
        ],
      },
      ds_how: {
        speaker: 'Granny Nod',
        text: 'Sleep at a shrine in each region, and look for what the waking world does not have. Stairs to a cliff top. A garden above a roof.',
        next: 'ds_offer',
      },
      ds_brief: {
        speaker: 'Granny Nod',
        text: 'Six in all. For every two you find, the caches give a little something woven from the stars. Mind your lucidity.',
      },
      ds_busy: { speaker: 'Granny Nod', text: 'Six dream secrets, one in each region. Sleep at a shrine, and look for what is not there when you wake.' },
      ds_after: {
        speaker: 'Granny Nod',
        text: 'All six! You have more of the dream in you than I ever had. I shall want to hear about every one, slowly, with tea.',
        do: [{ setFlag: 'granny.heard.secrets' }],
      },
    },
  },
];
