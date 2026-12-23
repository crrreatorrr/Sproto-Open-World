/**
 * Life in every region (expansion plan §5.6, §10.8; WS-C6): the residents and travellers of every
 * region but Pacha, Mistwatch's two errands, and the ambient animals. Pure data, and only
 * `import type` from the registries, so it never takes part in an import cycle.
 *
 * Residents walk an L1 route (content/life.ts, sim/systems/wander.ts) and bark once as you pass.
 * Every route was found on the baked world (tests/content/life-routes.test.ts checks it): dry, level,
 * clear of props and out of every camp's sight. The dialogue is the draft as written
 * (docs/dialogue-drafts/life.md), pending the owner's review. A `<id>_barks` graph picks a
 * resident's bark by its entry rules (sim/systems/wander.ts). Bard Tamberly's stop is the sim's
 * travel flag, `travel.bard_tamberly`: absent at home in Sproutvale, then 1–6 for her stops in
 * order (the draft's `bard.stop`, one lower).
 *
 * Crowds are in world/crowds.ts. Mistwatch's tents are greyboxed in world-src/waterfalls.
 */
import type { DialogueGraph } from '../dialogue';
import type { EnemyDef } from '../enemies';
import type { ItemDef } from '../items';
import type { DropTable, MerchantDef } from '../loot';
import type { NpcDef } from '../npcs';
import type { ObjectDef } from '../objects';
import type { QuestDef } from '../quests';
import type { SpellElement } from '../spells';
import type { AmbientAnimals } from '../world/ambient';
import type { RegionContent } from '../world/sproutvaleContent';

export const LIFE_ENEMIES: Record<string, EnemyDef> = {};
/** Each enemy's element (null is neutral); every id in LIFE_ENEMIES needs one. */
export const LIFE_ELEMENTS: Record<string, SpellElement | null> = {};
/** Each elite and boss's size multiple (merged into enemyScale.ts's ENEMY_SIZES); every one needs an entry. */
export const LIFE_SIZES: Record<string, number> = {};
/** Each fighter's AI style, named by an existing AI_STYLES key such as 'grunt_vet' or 'slinger' (merged in aiStyles.ts). */
export const LIFE_AI_STYLES: Record<string, string> = {};
export const LIFE_DROPS: Record<string, DropTable> = {};

// ---------------------------------------------------------------- residents and travellers

type Task = NonNullable<NpcDef['route']>['task'];
/** A resident: an `npc_<id>` villager of its own height, on its loop, with one bark. */
const resident = (
  id: string, name: string, height: number, radius: number, points: [number, number][], task: Task,
  timing: number | { pause: number; speed: number }, extra: Partial<NpcDef> = {},
): NpcDef => ({
  id, name, model: `npc_${id}`, dialogue: id, body: { radius, height },
  route: { points, ...(typeof timing === 'number' ? { pause: timing } : timing), ...(task ? { task } : {}) },
  bark: 'bark', ...extra,
});

/** The world flag of Bard Tamberly's stop (content/life.ts `travelFlag`). */
const BARD_STOP = 'travel.bard_tamberly';

export const LIFE_NPCS: Record<string, NpcDef> = {
  // Sproutvale.
  // Round the village well, playing tag with Bean (the training yard keeps them off the well itself).
  dill: resident('dill', 'Dill', 1.1, 0.3, [[248, 75.5], [248, 72.5], [251, 72.5], [251, 75.5]], 'play', 1),
  bean: resident('bean', 'Bean', 1.1, 0.3, [[260, 75], [260, 78], [257.8, 78], [257.8, 75]], 'play', 1),
  // By the honey logs in the Orchard.
  honey_pepe: resident('honey_pepe', 'Honey Pepe', 1.8, 0.4, [[132.2, 224], [129.2, 224]], 'carry', 4),
  // On the green; the bread oven (prop_bread_oven) waits for world-src/sproutvale.
  baker_rye: resident('baker_rye', 'Baker Rye', 1.8, 0.4, [[232.3, 85.3], [235.3, 85.3]], 'carry', 4),
  // On the Millrun bridge.
  fisher_reed: resident('fisher_reed', 'Fisher Reed', 1.8, 0.4, [[406.3, 152.2], [405.7, 152.2]], 'fish', 8),
  // Bellmere.
  // At the plaza fountain.
  lark_busker: resident('lark_busker', 'Lark', 1.8, 0.4, [[766.6, 244], [766, 244]], 'play', 8),
  // On the harbour quay.
  coral_fishmonger: resident('coral_fishmonger', 'Coral', 1.8, 0.4, [[1131.9, 154.7], [1128.9, 154.7]], 'carry', 4),
  // The towpath of the Bell Canal.
  ferro_boatman: resident('ferro_boatman', 'Ferro', 1.8, 0.4, [[854.1, 173], [846.1, 173]], 'carry', 3),
  // The Old Town by the clock tower; her class is a crowd (crowds.ts).
  miss_quill: resident('miss_quill', 'Miss Quill', 1.8, 0.4, [[803.6, 295.6], [798.7, 300.6], [793.8, 295.6], [798.7, 290.7]], undefined, 2),
  // In the market.
  sweeper_tib: resident('sweeper_tib', 'Sweeper Tib', 1.8, 0.4, [[762.1, 218.1], [760, 216]], 'sweep', 4),
  // The Willowrun.
  // Between the watermill and the cart.
  tuck: resident('tuck', 'Tuck', 1.4, 0.35, [[1137, 1007], [1131, 1007]], 'carry', 3),
  // On the riverbank above the mill.
  suds: resident('suds', 'Suds', 1.8, 0.4, [[1102, 975], [1100, 975]], 'sweep', 4),
  // The river dock.
  dock_kid_a: resident('dock_kid_a', 'Dock Kid', 1.1, 0.3, [[1109.6, 958], [1109, 958]], 'fish', 8),
  dock_kid_b: resident('dock_kid_b', 'Dock Kid', 1.1, 0.3, [[1110.3, 955.5], [1110.9, 955.5]], 'fish', 8),
  // The Maple Terraces.
  // By the koi bridge.
  brushwell: resident('brushwell', 'Brushwell', 1.8, 0.4, [[189.1, 959.4], [189.5, 959]], 'paint', 8),
  // The gravel garden.
  brother_rake: resident('brother_rake', 'Brother Rake', 1.8, 0.4, [[253, 966], [247, 966]], 'sweep', 4),
  // On a landing of the temple stair.
  pilgrim_sage: resident('pilgrim_sage', 'Pilgrim Sage', 1.8, 0.4, [[261, 912], [258, 912]], 'sit', 6),
  // The Frostspine.
  // Two short circuits on opposite sides of the mountain clearing above West Ridge Shrine.
  rowan: resident('rowan', 'Rowan', 2.25, 0.75, [
    [118, 2066], [119.6, 2064.4], [119.3, 2068], [117.2, 2069.1],
  ], undefined, { pause: 8, speed: 1.08 }),
  alder: resident('alder', 'Alder', 2.4, 0.8, [
    [108, 2066], [106, 2064.2], [105.6, 2067], [107.6, 2068.6],
  ], undefined, { pause: 11, speed: 1.03 }),
  // The Lowpine Meadow.
  herder_brindle: resident('herder_brindle', 'Herder Brindle', 1.8, 0.4, [[346, 1712], [346, 1718], [340, 1718], [340, 1712]], undefined, 3),
  // A ledge below the Eyrie.
  old_rook: resident('old_rook', 'Old Rook', 1.6, 0.4, [[322.6, 2220], [322, 2220]], 'sit', 8),
  // On the shore of the Tarn.
  ice_fisher_a: resident('ice_fisher_a', 'Tall Ice Fisher', 1.8, 0.4, [[440.6, 1942], [440, 1942]], 'fish', 8),
  ice_fisher_b: resident('ice_fisher_b', 'Round Ice Fisher', 1.8, 0.4, [[443.6, 1951], [443, 1951]], 'fish', 8),
  // The Veilfalls.
  // At the stair top.
  easel: resident('easel', 'Easel', 1.8, 0.4, [[1232.6, 1730], [1232, 1730]], 'paint', 8),
  // On the amphitheatre shelf.
  splash: resident('splash', 'Splash', 1.8, 0.4, [[1159.6, 1681.2], [1155.6, 1681.2]], 'play', 3),
  // By the rope bridge.
  knotwell: resident('knotwell', 'Knotwell', 1.8, 0.4, [[1090.7, 1740.5], [1088.7, 1740.5]], 'carry', 4),
  // On the shelf behind the spray of the tall falls.
  old_murmur: resident('old_murmur', 'Old Murmur', 1.5, 0.4, [[1187, 1747.6], [1186.4, 1747.6]], 'sit', 8),
  // The Rootdeep.
  // The passage north of Fungus Crossing (its camp fills the crossing).
  truffle: resident('truffle', 'Truffle', 1.3, 0.35, [[4346.8, 402.8], [4344, 400]], 'carry', 4),
  // The Lantern Hall shrine.
  wick: resident('wick', 'Wick', 1.8, 0.4, [[4272, 174], [4268, 174]], 'carry', 4),
  // Travellers: the route is offsets from wherever they stand; each shrine rest sends them on a stop.
  // Sproutvale to Bellmere and back.
  postie_clover: resident('postie_clover', 'Postie Clover', 1.8, 0.4, [[3, 0], [3, 2.5], [0, 0]], undefined, 3, { travel: { stops: ['life_postie_bellmere', 'life_postie_sproutvale'] } }),
  // Sproutvale, Bellmere and the Willowrun hamlet; a shop on the move.
  mags_pedlar: resident('mags_pedlar', 'Mags', 1.8, 0.4, [[2.5, 0], [0, 0]], undefined, 5, { travel: { stops: ['life_mags_bellmere', 'life_mags_willowrun', 'life_mags_sproutvale'] }, merchant: 'mags_pedlar' }),
  // Sproutvale (home), then Bellmere, the Willowrun hamlet, the Maple gate, Tarnhollow and Mistwatch.
  bard_tamberly: resident('bard_tamberly', 'Bard Tamberly', 1.8, 0.4, [[0.6, 0], [0, 0]], 'play', 10, { travel: { stops: ['life_bard_bellmere', 'life_bard_willowrun', 'life_bard_maple', 'life_bard_tarnhollow', 'life_bard_mistwatch', 'life_bard_sproutvale'] } }),
};

// ---------------------------------------------------------------- Mistwatch's errands (no kill counts)

export const LIFE_ITEMS: Record<string, ItemDef> = {
  itm_amber_pigment: { id: 'itm_amber_pigment', name: 'Amber Pigment', kind: 'quest', rarity: 'common', blurb: 'A pinch of amber powder. It glows like sunrise through spray.', stacks: true },
  // A keepsake in name: kept in the bag (the relic shelf is for the base game's set).
  itm_veilfalls_painting: { id: 'itm_veilfalls_painting', name: "Easel's Painting", kind: 'quest', rarity: 'rare', blurb: 'The Veilfalls, and for once the mist looks like mist.' },
  itm_divers_ring: { id: 'itm_divers_ring', name: "Diver's Ring", kind: 'quest', rarity: 'common', blurb: 'Silver, with a blue stone. Splash\'s gran\'s.' },
  itm_splash_charm: { id: 'itm_splash_charm', name: "Splash's Charm", kind: 'charm', rarity: 'rare', blurb: 'Lucky through every dive. Rolls cost 15% less stamina.', charm: { dodgeStamina: 0.85 } },
  // Mags's cart (§5.6: tonics and simple charms, at fair prices).
  itm_pedlar_tonic: { id: 'itm_pedlar_tonic', name: "Mags's Tonic Flask", kind: 'charm', rarity: 'common', blurb: '+1 Sprout Tonic charge. Sweet, and a little fizzy.', charm: { tonicCharges: 1 }, price: 90 },
  itm_pedlar_charm: { id: 'itm_pedlar_charm', name: "Pedlar's Charm", kind: 'charm', rarity: 'common', blurb: '+5% defense. Honest work, mostly.', charm: { defense: 1.05 }, price: 60 },
};

export const LIFE_MERCHANTS: Record<string, MerchantDef> = {
  mags_pedlar: { id: 'mags_pedlar', stock: { itm_pedlar_tonic: 1, itm_pedlar_charm: 1 } },
};

const fan = (n: number): ObjectDef => ({ id: `amber_fan_${n}`, name: 'Amber Mineral Fan', verb: 'Gather', model: 'prop_amber_fan', effects: [{ give: 'itm_amber_pigment' }] });
export const LIFE_OBJECTS: Record<string, ObjectDef> = {
  amber_fan_1: fan(1),
  amber_fan_2: fan(2),
  amber_fan_3: fan(3),
  ring_glint: { id: 'ring_glint', name: 'Glint', verb: 'Search', model: 'prop_ring_glint', effects: [{ give: 'itm_divers_ring' }] },
};

export const LIFE_QUESTS: Record<string, QuestDef> = {
  q_painters_pigment: {
    id: 'q_painters_pigment', title: "The Painter's Pigment", giver: 'easel', kind: 'side',
    steps: [
      {
        id: 'fans', text: 'Find three amber mineral fans on the Veilfalls cliffs.', clue: 'shimmer',
        objectives: [1, 2, 3].map((n) => ({ kind: 'interact' as const, object: `amber_fan_${n}` })),
      },
      { id: 'return', text: 'Bring the pigment to Easel.', objectives: [{ kind: 'talk', npc: 'easel', node: 'pigment_done' }], marker: 'easel' },
    ],
    rewards: [{ give: 'itm_veilfalls_painting' }, { currency: 120 }, { xp: 80 }],
  },
  q_divers_ring: {
    id: 'q_divers_ring', title: "The Diver's Ring", giver: 'splash', kind: 'side',
    steps: [
      { id: 'glint', text: 'Find the glint under the spray at the bottom of the shelf.', objectives: [{ kind: 'interact', object: 'ring_glint' }], marker: 'ring_glint' },
      { id: 'return', text: 'Return the ring to Splash.', objectives: [{ kind: 'talk', npc: 'splash', node: 'ring_done' }], marker: 'splash' },
    ],
    rewards: [{ currency: 100 }, { xp: 70 }, { give: 'itm_splash_charm' }],
  },
};
/** Each quest's log clue (merged into quests.ts's QUEST_CLUES); every quest that awards a new item needs one. */
export const LIFE_QUEST_CLUES: Record<string, string> = {
  q_painters_pigment: 'A painter at the stair top would trade a picture of the falls for the colour of sunrise.',
  q_divers_ring: 'A diver who lost something under the spray still has a lucky charm to spare.',
};

// ---------------------------------------------------------------- placements

const at = (id: string, pos: [number, number, number], yaw = 0) => ({ id, npc: id, pos, yaw });
const stop = (id: string, pos: [number, number, number]) => ({ id, pos, radius: 3 });

export const LIFE_REGION: Partial<RegionContent> = {
  npcs: [
    at('dill', [251, 13.6, 75.5]),
    at('bean', [257.8, 13.6, 75]),
    at('honey_pepe', [129.2, 9.6, 224]),
    at('baker_rye', [235.3, 13.6, 85.3]),
    at('fisher_reed', [405.7, 7.1, 152.2]),
    at('lark_busker', [766, 14.6, 244]),
    at('coral_fishmonger', [1128.9, 8.2, 154.7]),
    at('ferro_boatman', [846.1, 12.1, 173]),
    at('miss_quill', [798.7, 15, 290.7]),
    at('sweeper_tib', [760, 14.6, 216]),
    at('tuck', [1131, 8.9, 1007]),
    at('suds', [1100, 11.7, 975]),
    at('dock_kid_a', [1109, 8.5, 958]),
    at('dock_kid_b', [1110.9, 8, 955.5]),
    at('brushwell', [189.5, 28.1, 959]),
    at('brother_rake', [247, 31.1, 966]),
    at('pilgrim_sage', [258, 28.1, 912]),
    at('rowan', [118, 135.83, 2066], -Math.PI * 0.9),
    at('alder', [108, 134.41, 2066], Math.PI * 0.9),
    at('herder_brindle', [340, 44.8, 1712]),
    at('old_rook', [322, 112.1, 2220]),
    at('ice_fisher_a', [440, 54.5, 1942]),
    at('ice_fisher_b', [443, 54.1, 1951]),
    at('easel', [1232, 66.6, 1730]),
    at('splash', [1155.6, 20.4, 1681.2]),
    at('knotwell', [1088.7, 43, 1740.5]),
    at('old_murmur', [1186.4, 22.3, 1747.6]),
    at('truffle', [4344, 0.1, 400]),
    at('wick', [4268, 0.1, 174]),
    at('postie_clover', [292, 13.6, 70]),
    at('mags_pedlar', [300, 13.6, 96]),
    at('bard_tamberly', [273, 13.6, 78]),
  ],
  objects: [
    // On the amphitheatre shelf, at the stair top, and by the basin camp past the gorge (the guarded one).
    { id: 'amber_fan_1', pos: [1163, 22.4, 1690], yaw: 0 },
    { id: 'amber_fan_2', pos: [1222, 67.39, 1742], yaw: 0 },
    { id: 'amber_fan_3', pos: [1034, 64.28, 1801], yaw: 0 },
    { id: 'ring_glint', pos: [1190, 22.4, 1752], yaw: 0 },
  ],
  // The travellers' stops (NpcDef.travel), in each one's order.
  triggers: [
    stop('life_postie_bellmere', [769, 14.6, 247.6]),
    stop('life_postie_sproutvale', [295, 13.6, 70]),
    stop('life_mags_bellmere', [600, 10.9, 186]),
    stop('life_mags_willowrun', [726, 10, 640]),
    stop('life_mags_sproutvale', [303, 13.6, 96]),
    stop('life_bard_bellmere', [768, 14.6, 232]),
    stop('life_bard_willowrun', [748, 10.3, 650]),
    stop('life_bard_maple', [190, 13.1, 604]),
    stop('life_bard_tarnhollow', [380, 54.2, 1922]),
    stop('life_bard_mistwatch', [1366, 17.2, 1592]),
    stop('life_bard_sproutvale', [271.8, 13.6, 81]),
  ],
};

// ---------------------------------------------------------------- animals (render-only; world/ambient.ts)

/**
 * The ground, water and cave animals of §5.6 and §10.8, in the six shapes of §9. AmbientLife draws
 * the nearest within its per-quality cap (8 / 14 / 20). Each habitat sits on dry ground, or a fish's
 * wholly in its water under the baked surface (tests/content/life.test.ts). Not here: the Rootdeep's
 * cave fish (the cave has no pools), the mule (Mags walks alone until her cart exists), and the
 * Veilfalls' herons (BirdFlight's own species).
 */
const sp = (shape: AmbientAnimals['species'][string]['shape'], size: number, body: number, accent: number) => ({ shape, size, body, accent });
export const LIFE_ANIMALS: AmbientAnimals = {
  species: {
    rabbit: sp('smallRunner', 0.4, 0x8a6a4a, 0xe0d4c0),
    bee: sp('flyer', 0.06, 0xf0c020, 0x2a2420),
    cow: sp('grazer', 1.8, 0xf2efe6, 0x3a2e2a),
    crow: sp('groundBird', 0.4, 0x1e1e24, 0x3a3a42),
    frog: sp('crawler', 0.12, 0x4f9a3a, 0x2f6a2a),
    cat: sp('smallRunner', 0.5, 0xd8843a, 0xf0d0a0),
    gull: sp('groundBird', 0.45, 0xf0f0f0, 0xe8b030),
    canal_fish: sp('fish', 0.35, 0x9aa4a8, 0x6a747a),
    sheep: sp('grazer', 1.2, 0xf0ece0, 0x2a2a2a),
    duck: sp('groundBird', 0.4, 0x7a5a3a, 0x2f7a4a),
    deer: sp('grazer', 1.5, 0xa0703a, 0xf0e0c0),
    jump_fish: sp('fish', 0.45, 0x8a9a7a, 0xc0c8b0),
    egret: sp('groundBird', 0.7, 0xf8f8f4, 0xe0b020),
    squirrel: sp('smallRunner', 0.3, 0xc0502a, 0xf0c090),
    goat: sp('grazer', 1.2, 0xe8e0d0, 0x6a5a4a),
    marmot: sp('smallRunner', 0.45, 0x8a6a40, 0x4a3a2a),
    snow_hare: sp('smallRunner', 0.45, 0xf4f6f8, 0x2a2a2a),
    eagle: sp('flyer', 1, 0x5a3a24, 0xf0f0ea),
    otter: sp('smallRunner', 0.9, 0x6a4a2a, 0xd8c0a0),
    salmon: sp('fish', 0.6, 0xd8705a, 0xc0c8c8),
    glow_snail: sp('crawler', 0.15, 0x6a5a4a, 0x9fffd0),
  },
  habitats: [
    // Sproutvale: the Orchard, the honey logs, the barn, the scarecrows and the Millrun.
    { species: 'rabbit', x: 112, z: 192, radius: 5, count: 3 },
    { species: 'bee', x: 131, z: 219, radius: 1.5, count: 4, height: 1.2 },
    { species: 'cow', x: 206, z: 112, radius: 6, count: 2 },
    { species: 'crow', x: 170, z: 136, radius: 3, count: 3 },
    { species: 'crow', x: 50, z: 92, radius: 3, count: 2 },
    { species: 'frog', x: 410, z: 132, radius: 2, count: 3 },
    // Bellmere: the Old Town, the harbour and the Bell Canal.
    { species: 'cat', x: 782, z: 296, radius: 4, count: 2 },
    { species: 'gull', x: 1132, z: 146, radius: 5, count: 2 },
    { species: 'canal_fish', x: 808, z: 247, radius: 2.5, count: 1, surface: 12.2 },
    { species: 'canal_fish', x: 950, z: 152, radius: 2.5, count: 1, surface: 7 },
    // The Willowrun: Bo's knolls, the pasture, the river and the birch knolls.
    { species: 'sheep', x: 1236, z: 1140, radius: 8, count: 5 },
    { species: 'cow', x: 1170, z: 1110, radius: 6, count: 3 },
    { species: 'duck', x: 1098, z: 1068, radius: 3, count: 4 },
    { species: 'deer', x: 1215, z: 1200, radius: 6, count: 3 },
    { species: 'jump_fish', x: 1080, z: 1060, radius: 4, count: 3, surface: 7.8 },
    { species: 'jump_fish', x: 989, z: 774, radius: 4, count: 2, surface: 7.4 },
    // The Maple Terraces: by the koi ponds, at the torii and in the maples.
    { species: 'egret', x: 224, z: 958, radius: 2, count: 2 },
    { species: 'deer', x: 252, z: 922, radius: 4, count: 2 },
    { species: 'squirrel', x: 306, z: 992, radius: 4, count: 3 },
    // The Frostspine: the cliffs, the Lowpine Meadow, the high slopes and the sky.
    { species: 'goat', x: 285, z: 1800, radius: 8, count: 3 },
    { species: 'marmot', x: 360, z: 1690, radius: 6, count: 3 },
    { species: 'snow_hare', x: 420, z: 2100, radius: 6, count: 2 },
    { species: 'eagle', x: 380, z: 2000, radius: 30, count: 1, height: 40 },
    // The Veilfalls: the Lowveil pool and the cascade pools.
    { species: 'otter', x: 1398, z: 1593, radius: 2, count: 2 },
    { species: 'salmon', x: 1150, z: 1745, radius: 6, count: 4, surface: 21.6 },
    { species: 'salmon', x: 1420, z: 1606, radius: 6, count: 3, surface: 18.6 },
    // The Rootdeep: on the Lantern Hall walls, and in the passage north of Fungus Crossing.
    { species: 'glow_snail', x: 4262, z: 182, radius: 3, count: 4, cave: true },
    { species: 'glow_snail', x: 4344, z: 412, radius: 2, count: 3, cave: true },
    // Bellmere greens, canal banks and roadside meadows.
    { species: 'sheep', x: 843, z: 222, radius: 4, count: 2 },
    { species: 'duck', x: 890, z: 174, radius: 3, count: 2 },
    { species: 'rabbit', x: 672, z: 352, radius: 3, count: 2 },
    { species: 'deer', x: 1050, z: 399, radius: 5, count: 2 },
    { species: 'squirrel', x: 904, z: 267, radius: 2.5, count: 2 },
  ],
};

// ---------------------------------------------------------------- dialogue (docs/dialogue-drafts/life.md, as written)

export const LIFE_DIALOGUE: Record<string, DialogueGraph> = {
  dill: {
    id: 'dill',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Dill', text: "Bean's it! No, YOU'RE it! Wait, who's it?" },
      hello: {
        speaker: 'Dill',
        text: "Shh! I'm hiding from Bean. Not hiding well. Bean has a twig sword and I have a very fast nose.",
        next: 'tip',
      },
      tip: {
        speaker: 'Dill',
        text: "The well sounds different when you sleep at the shrine. Deeper. Like it has a floor somewhere else. Don't tell Bean I told you.",
      },
    },
  },
  bean: {
    id: 'bean',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Bean', text: 'Tag! Tag! No tag-backs! That is the rule!' },
      hello: {
        speaker: 'Bean',
        text: 'I lost a tooth and the tooth fairy left a button. A BUTTON. I am writing her a letter.',
        next: 'tip',
      },
      tip: {
        speaker: 'Bean',
        text: 'My twig sword beat a Grunt once. Well, the Grunt was asleep. Gran says you hit sleepers hard and quick. Ha!',
      },
    },
  },
  honey_pepe: {
    id: 'honey_pepe',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Honey Pepe', text: 'Hush. The bees are humming a different tune today.' },
      hello: {
        speaker: 'Honey Pepe',
        text: 'Easy now, no sudden waving. The bees go quiet whenever someone nearby is dreaming. Never fails. Spooky, but polite.',
        next: 'smoke',
      },
      smoke: {
        speaker: 'Honey Pepe',
        text: 'Smoke settles them, and it settles those violet grubs in the Rootdeep too. Anything slow and sleepy hates a good burn.',
        next: 'tip',
      },
      tip: {
        speaker: 'Honey Pepe',
        text: 'And if a stone ever hums at you louder than my hives do, put your hand on it. Humming means it wants company.',
      },
    },
  },
  rowan: {
    id: 'rowan',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Rowan', text: 'Step lightly, friend. There are fresh tracks here.' },
      hello: {
        speaker: 'Rowan',
        text: 'I’m Rowan, trail warden. See those prints in the grass? A hare crossed the ridge before dawn.',
        choices: [
          { text: 'How can you tell?', next: 'tracks' },
          { text: 'Can I see you shoot?', next: 'drill' },
        ],
      },
      drill: {
        speaker: 'Rowan',
        text: 'Stand clear of the bow. Watch my fingers as I let the string go.',
      },
      tracks: {
        speaker: 'Rowan',
        text: 'The long prints land ahead of the little ones. She stopped under that pine, then doubled back downhill.',
      },
    },
  },
  alder: {
    id: 'alder',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Alder', text: 'Hold a moment. Listen for the crows.' },
      hello: {
        speaker: 'Alder',
        text: 'I’m Alder. We rarely get visitors this high above West Ridge Shrine. The crows told me you were coming.',
        choices: [
          { text: 'How did they tell you?', next: 'watch' },
          { text: 'Show me your spear drill.', next: 'drill' },
        ],
      },
      drill: {
        speaker: 'Alder',
        text: 'Give me room. Watch how quickly the tip comes back to guard.',
      },
      watch: {
        speaker: 'Alder',
        text: 'One took flight, then another, all the way up the slope. A hawk would have sent them all up at once.',
      },
    },
  },
  baker_rye: {
    id: 'baker_rye',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Baker Rye', text: 'Fresh from the oven! Mind the crust, it bites back.' },
      hello: {
        speaker: 'Baker Rye',
        text: "Flour to the elbows, as usual. I know every pie Farmer Broccoli has promised you. Every. Single. One. She tells me daily.",
        next: 'tip',
      },
      tip: {
        speaker: 'Baker Rye',
        text: "Odd thing: on cold mornings there's a stone out past the green that hums back at my oven. Warm as a loaf. Go lay a hand on it.",
      },
    },
  },
  fisher_reed: {
    id: 'fisher_reed',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Fisher Reed', text: 'The river runs backward in dreams. I checked.' },
      hello: {
        speaker: 'Fisher Reed',
        text: 'Caught nothing today. Fish do not bite when the water is thinking about leaving. It runs backward in dreams, you know.',
        next: 'tip',
      },
      tip: {
        speaker: 'Fisher Reed',
        text: 'Follow the road to Bellmere, and look for the clock tower. Its bell has been quiet a good long while.',
      },
    },
  },
  postie_clover: {
    id: 'postie_clover',
    entry: [
      { if: [{ questDone: 'q_frost_the_frozen_song' }], node: 'frost_done' },
      { node: 'hello' },
    ],
    nodes: {
      bark: { speaker: 'Postie Clover', text: "Letters! Letters! Bellmere's bell has gone quiet, did you hear?" },
      hello: {
        speaker: 'Postie Clover',
        text: "Postie Clover, sir or madam or Sproto! Can't stop, I'm due in Bellmere by the time my tea goes cold. Hold this a second.",
        next: 'route',
      },
      route: {
        speaker: 'Postie Clover',
        text: "I run Sproutvale to Bellmere and back. Mags the Pedlar takes the long road to the Willowrun hamlet; I always say hello to her mule.",
        next: 'news',
      },
      news: {
        speaker: 'Postie Clover',
        text: "News is my other trade. Ask me again after you've done a few things round the map. People write the oddest letters about you.",
      },
      frost_done: {
        speaker: 'Postie Clover',
        text: "You did it, didn't you? Every town has one of your letters now. Even Tarnhollow, and I swear that road is longer than my legs.",
        next: 'route',
      },
    },
  },
  postie_clover_barks: {
    id: 'postie_clover_barks',
    entry: [
      { if: [{ questDone: 'q_bellmere_ring_true' }, { questDone: 'q_willowrun_first_storm' }, { questDone: 'q_maple_light_kept_out' }, { questDone: 'q_frost_the_frozen_song' }], node: 'all_done' },
      { if: [{ questDone: 'q_frost_the_frozen_song' }], node: 'frost_done' },
      { if: [{ quest: 'q_frost_up_the_trail', status: 'active' }], node: 'frost_active' },
      { if: [{ questDone: 'q_frost_up_the_trail' }], node: 'frost_active' },
      { if: [{ questDone: 'q_maple_light_kept_out' }], node: 'lanterns_done' },
      { if: [{ quest: 'q_maple_dark_terrace', status: 'active' }], node: 'lanterns_active' },
      { if: [{ questDone: 'q_maple_dark_terrace' }], node: 'lanterns_active' },
      { if: [{ questDone: 'q_willowrun_first_storm' }], node: 'mill_done' },
      { if: [{ quest: 'q_willowrun_wilting_season', status: 'active' }], node: 'mill_active' },
      { if: [{ questDone: 'q_willowrun_wilting_season' }], node: 'mill_active' },
      { if: [{ questDone: 'q_bellmere_ring_true' }], node: 'bell_done' },
      { if: [{ quest: 'q_bellmere_silent_bell', status: 'active' }], node: 'bell_active' },
      { if: [{ questDone: 'q_bellmere_silent_bell' }], node: 'bell_active' },
      { node: 'bark' },
    ],
    nodes: {
      bark: { speaker: 'Postie Clover', text: "Letters! Letters! Bellmere's bell has gone quiet, did you hear?" },
      bell_active: { speaker: 'Postie Clover', text: "Bellmere's bell is still silent! Mayor Gilda needs hands!" },
      bell_done: { speaker: 'Postie Clover', text: "Bellmere's bell rings true again! Best news in a year!" },
      mill_active: { speaker: 'Postie Clover', text: "Willowrun's mill stands still. No storm in a whole year!" },
      mill_done: { speaker: 'Postie Clover', text: 'A STORM in the Willowrun! Hazel is dancing in the rain!' },
      lanterns_active: { speaker: 'Postie Clover', text: "Maple Terraces' lanterns are going out, one by one." },
      lanterns_done: { speaker: 'Postie Clover', text: 'The Terrace lanterns glow again! Keeper Juniper sends thanks!' },
      frost_active: { speaker: 'Postie Clover', text: "Climbers lost in the Frostspine! Marrow's holding the fire." },
      frost_done: { speaker: 'Postie Clover', text: 'The ice has sung, and the climbers are home! Marrow cried!' },
      all_done: { speaker: 'Postie Clover', text: 'Every town has its song back. I have never had so much mail.' },
    },
  },
  lark_busker: {
    id: 'lark_busker',
    entry: [
      { if: [{ questDone: 'q_bellmere_ring_true' }], node: 'true_hello' },
      { node: 'hello' },
    ],
    nodes: {
      bark: { speaker: 'Lark', text: 'A coin for a tune? Even a bent one will do!' },
      hello: {
        speaker: 'Lark',
        text: "I play to the hours, but the hours have gone missing. So it's all off-beat. Funny how a silent bell makes a fiddle shy.",
        next: 'tip',
      },
      tip: {
        speaker: 'Lark',
        text: 'Mind your purse in the market. Those jays have pockets, and a good zap makes them drop whatever they pinched.',
      },
      true_hello: {
        speaker: 'Lark',
        text: 'The bell rings true and my fiddle finally has a key to sit in! I should pay YOU a coin. I will not, but I should.',
        next: 'true_tip',
      },
      true_tip: {
        speaker: 'Lark',
        text: 'I only half-know a tune the bell reminds me of. A song about a first sleeper. Ask the Bard if she passes through.',
      },
    },
  },
  lark_busker_barks: {
    id: 'lark_busker_barks',
    entry: [
      { if: [{ questDone: 'q_bellmere_ring_true' }], node: 'true_bark' },
      { node: 'bark' },
    ],
    nodes: {
      bark: { speaker: 'Lark', text: 'A coin for a tune? Even a bent one will do!' },
      true_bark: { speaker: 'Lark', text: 'Hear that? The fiddle finally agrees with the bell!' },
    },
  },
  coral_fishmonger: {
    id: 'coral_fishmonger',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Coral', text: 'Catch of the day! Mostly fish! Some of it was a boot!' },
      hello: {
        speaker: 'Coral',
        text: "Haddock, herring, one very grumpy eel. You buying or staring? Staring costs extra, I'm joking, mostly.",
        next: 'tip',
      },
      tip: {
        speaker: 'Coral',
        text: "Keep off the canal edge. Canal Lurkers shrug off the cold, but a good bolt of lightning makes 'em let go quick.",
      },
    },
  },
  ferro_boatman: {
    id: 'ferro_boatman',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Ferro', text: 'Mind the pole! And the canal! And the lurker!' },
      hello: {
        speaker: 'Ferro',
        text: "Up the canal, down the canal, and I've never once fallen in. Well. Once. That was a Tuesday.",
        next: 'tip',
      },
      tip: {
        speaker: 'Ferro',
        text: "Crates wash up on the canal steps, cold and heavy. And upstream, past where my pole won't reach, there's a stone that hums. I steer clear.",
      },
    },
  },
  miss_quill: {
    id: 'miss_quill',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Miss Quill', text: "Eyes front, class! Today's lesson: look both ways!" },
      hello: {
        speaker: 'Miss Quill',
        text: "Children, this is the Old Town. We name every landmark twice, so that nobody can say they were not told. Yes, you, at the back.",
        next: 'tip',
      },
      tip: {
        speaker: 'Miss Quill',
        text: "And for those who ask: the stone walkers on the terraces are slow, but they are heavy, and a cobble holds up to a blade. Arcane does better.",
      },
    },
  },
  sweeper_tib: {
    id: 'sweeper_tib',
    entry: [
      { if: [{ questDone: 'q_bellmere_pips_purse' }], node: 'purse_after' },
      { if: [{ quest: 'q_bellmere_pips_purse', status: 'active' }], node: 'purse_busy' },
      { node: 'hello' },
    ],
    nodes: {
      bark: { speaker: 'Sweeper Tib', text: 'Sweep, sweep. I see who dropped what, and who picked it up.' },
      purse_busy: {
        speaker: 'Sweeper Tib',
        text: "Looking for Pip's purse? Blue, a bell stitched on it. I saw the jays haul it up. The nest is on the clock tower roof. Mind the beaks.",
      },
      purse_after: {
        speaker: 'Sweeper Tib',
        text: "Pip has his purse back, and he counts it twice a day on the plaza steps. I sweep round him. A fair price for the entertainment.",
      },
      hello: {
        speaker: 'Sweeper Tib',
        text: "Sweepers see everything and say nothing. Except to you, because you look like you'd do something about it.",
        next: 'tip',
      },
      tip: {
        speaker: 'Sweeper Tib',
        text: "Whoever pinched the purses, they went up. Follow the feathers to the clock tower roof. A big, messy nest of twigs and coins.",
      },
    },
  },
  tuck: {
    id: 'tuck',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Tuck', text: 'Sack here, sack there, sack on my head. Mind your feet!' },
      hello: {
        speaker: 'Tuck',
        text: "Mill's stopped, so I carry flour by hand. The Millwright says it builds character. It builds backache.",
        next: 'tip',
      },
      tip: {
        speaker: 'Tuck',
        text: "Don't go near the weir. The mud things there spit and slow you down. Freeze them, they crack like old biscuits. And the beetles hate fire.",
      },
    },
  },
  suds: {
    id: 'suds',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Suds', text: "River's sulking again. Wash day or no wash day." },
      hello: {
        speaker: 'Suds',
        text: "I know this river's moods. Slow, flat, tired. A year with no storm will do that to a river. Hands are raw, though!",
        next: 'tip',
      },
      tip: {
        speaker: 'Suds',
        text: "Hares round the knolls carry sparks off. Cornered, they burst. A cold snap catches them out. Millwright Hazel's mill is down the bank.",
      },
    },
  },
  dock_kid_a: {
    id: 'dock_kid_a',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Dock Kid', text: "Got another one! That's seven! Ha!" },
      hello: {
        speaker: 'Dock Kid',
        text: "Seven fish! The trick is patience. And a better spot. And a lucky stick. I'm not telling you which stick.",
        next: 'tip',
      },
      tip: {
        speaker: 'Dock Kid',
        text: "Big old Mudgut sits in the weir. Everyone knows. Nobody has ever got a fish out of there. Or got anything out of him, either.",
      },
    },
  },
  dock_kid_b: {
    id: 'dock_kid_b',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Dock Kid', text: 'Nothing yet. Nothing again. Nothing forever.' },
      hello: {
        speaker: 'Dock Kid',
        text: "I've never caught a thing. Not a minnow. The fish see me coming and leave, which is rude.",
        next: 'tip',
      },
      tip: {
        speaker: 'Dock Kid',
        text: "I did catch something once, in a dream. Fell asleep at the shrine, and the pond had a whole other bank. It was a good one, too.",
      },
    },
  },
  brushwell: {
    id: 'brushwell',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Brushwell', text: "Not the pagoda. The door. There's always a door." },
      hello: {
        speaker: 'Brushwell',
        text: "I came to paint the pagoda and I paint it well. Then my brush paints a door. Round, with a light behind it. I never planned it.",
        next: 'door',
      },
      door: {
        speaker: 'Brushwell',
        text: "Behind it, there are floating islands and pink fog. I have never seen them. Yet I know how the fog smells. Is that not strange?",
        next: 'tip',
      },
      tip: {
        speaker: 'Brushwell',
        text: "The koi ponds hide stone things, too. They rise slowly and stare. Strike them with lightning. They are clumsy about it.",
      },
    },
  },
  brother_rake: {
    id: 'brother_rake',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Brother Rake', text: 'A line. Then another. Then wipe it all away.' },
      hello: {
        speaker: 'Brother Rake',
        text: "Each line is a thought, and I rake it flat. It is tiring, but the gravel never complains. That is its lesson.",
        next: 'tip',
      },
      tip: {
        speaker: 'Brother Rake',
        text: "In the bamboo, thin things lunge from the green. They fear fire. And the stone lion at the shrine? Blades bounce off it. Use arcane.",
      },
    },
  },
  pilgrim_sage: {
    id: 'pilgrim_sage',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Pilgrim Sage', text: 'One step. Breathe. Another. The temple is patient.' },
      hello: {
        speaker: 'Pilgrim Sage',
        text: "Seventy years I have climbed these stairs. The lanterns on each landing keep me company. Do not let the moths take them.",
        next: 'tip',
      },
      tip: {
        speaker: 'Pilgrim Sage',
        text: "Those moths shrug off flame, of course; they are drawn to it. Cold stops them. At the top you'll find Keeper Juniper, in a saffron robe.",
      },
    },
  },
  herder_brindle: {
    id: 'herder_brindle',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Herder Brindle', text: "Stay off the north trail. It's iced over solid." },
      hello: {
        speaker: 'Herder Brindle',
        text: "My goats know every trail by smell. The north way is glass today, so we take the south. You should follow the goats.",
        next: 'tip',
      },
      tip: {
        speaker: 'Herder Brindle',
        text: "Tarnhollow is up the Frost Trail, and the inn's fire will warm you. Watch for ground that shakes. Something burrows. Fire makes it flee.",
      },
    },
  },
  old_rook: {
    id: 'old_rook',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Old Rook', text: "Shh. Do you hear it? No? Then it's not for you yet." },
      hello: {
        speaker: 'Old Rook',
        text: "Every night the ice sings. Three voices, I think. Maybe four. They do not agree. Come closer. Not too close.",
        next: 'warn',
      },
      warn: {
        speaker: 'Old Rook',
        text: "Some of the voices are not ice at all. Pale, thin, hard to see until they are near. A blade goes through them. Arcane does not.",
        next: 'tip',
      },
      tip: {
        speaker: 'Old Rook',
        text: "Sleep by a shrine up here, if you dare. The ice remembers things in dreams. I wake with the taste of snow in my mouth.",
      },
    },
  },
  ice_fisher_a: {
    id: 'ice_fisher_a',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Tall Ice Fisher', text: "My hole's luckier. I can feel it in my boots." },
      hello: {
        speaker: 'Tall Ice Fisher',
        text: "Don't listen to him. Three fish this morning to his one. Mine is the better hole, and the better stool.",
        next: 'tip',
      },
      tip: {
        speaker: 'Tall Ice Fisher',
        text: "Hawks dive from the cliffs in a straight line. Dodge sideways and zap them. They hate lightning, and I hate the noise they make.",
      },
    },
  },
  ice_fisher_b: {
    id: 'ice_fisher_b',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Round Ice Fisher', text: 'Luck is a round hole. Mine is round, yours is lumpy.' },
      hello: {
        speaker: 'Round Ice Fisher',
        text: "He has a lumpy hole and a lumpy opinion. Mine is warm, round, and full of fish. That is just science.",
        next: 'tip',
      },
      tip: {
        speaker: 'Round Ice Fisher',
        text: "Big crystal fellow lives past the gorge. Cold does nothing to him, but fire melts him good. Don't tell my friend, he'd steal the idea.",
      },
    },
  },
  easel: {
    id: 'easel',
    entry: [
      { if: [{ questDone: 'q_painters_pigment' }], node: 'after' },
      { if: [{ quest: 'q_painters_pigment', status: 'active', step: 1 }], node: 'pigment_done' },
      { if: [{ quest: 'q_painters_pigment', status: 'active' }], node: 'busy' },
      { node: 'hello' },
    ],
    nodes: {
      bark: { speaker: 'Easel', text: 'Four hundred paintings and the mist is STILL wrong.' },
      hello: {
        speaker: 'Easel',
        text: "I've painted these falls four hundred times, and the mist never looks like mist. It looks like soup. White soup. I need a new colour.",
        next: 'offer',
      },
      offer: {
        speaker: 'Easel',
        text: "There is a mineral on the cliffs, amber, in little fans. Ground fine, it makes a glow like sunrise through spray. Fetch me three?",
        choices: [
          { text: "I'll find them.", do: [{ startQuest: 'q_painters_pigment' }] },
          { text: 'Not just now.' },
        ],
      },
      busy: {
        speaker: 'Easel',
        text: "Amber fans, three of them, on the cliffs by the falls. One sits near a camp, so tread softly. No need to fight anyone. I'm a painter.",
      },
      pigment_done: {
        speaker: 'Easel',
        text: "Three fans of amber! Look at that glow! Wait, let me grind, let me mix... there! The mist is finally mist. Here, a painting for you.",
      },
      after: {
        speaker: 'Easel',
        text: "My mist looks like mist now! Do you know what that means? I have to paint something else. How rude of the falls.",
      },
    },
  },
  splash: {
    id: 'splash',
    entry: [
      { if: [{ questDone: 'q_divers_ring' }], node: 'after' },
      { if: [{ quest: 'q_divers_ring', status: 'active', step: 1 }], node: 'ring_done' },
      { if: [{ quest: 'q_divers_ring', status: 'active' }], node: 'busy' },
      { node: 'hello' },
    ],
    nodes: {
      bark: { speaker: 'Splash', text: "Whoo! Again! Whoo! Mind the splash, it's a big one!" },
      hello: {
        speaker: 'Splash',
        text: "Dive, climb, dive! That's my day. Lost my ring in the pool, though. Silver, with a blue stone, from my gran. It fell off mid-flip.",
        next: 'offer',
      },
      offer: {
        speaker: 'Splash',
        text: "I think it's down at the bottom, under the spray from the shelf. The water's too fierce for me today. Could you take a look?",
        choices: [
          { text: "I'll look for it.", do: [{ startQuest: 'q_divers_ring' }] },
          { text: 'Another time.' },
        ],
      },
      busy: {
        speaker: 'Splash',
        text: "Under the spray, at the bottom of the shelf. A little glint, silver and blue. You can't miss it. Well. You might. But try!",
      },
      ring_done: {
        speaker: 'Splash',
        text: "My RING! Gran would be thrilled! And I owe you. Take this charm. Brought me luck through every dive, so far.",
      },
      after: {
        speaker: 'Splash',
        text: "Ring's back on my finger, and I haven't fallen off the shelf since. Well. I did on purpose. Wheee!",
      },
    },
  },
  knotwell: {
    id: 'knotwell',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Knotwell', text: 'Every knot is tied. Do not ask me to test them.' },
      hello: {
        speaker: 'Knotwell',
        text: "I keep the bridge. Check the knots daily, retie the loose ones. Cross it? Never. I trust the knots. I do not trust the bridge.",
        next: 'tip',
      },
      tip: {
        speaker: 'Knotwell',
        text: "People who cross it say there's a stone out on the far side that hums when you pass. I only ever hear it from here. Rather faint.",
      },
    },
  },
  old_murmur: {
    id: 'old_murmur',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Old Murmur', text: 'Mmm. A sleeper stands at my door. Come in, child.' },
      hello: {
        speaker: 'Old Murmur',
        text: "I talk about the world on the other side of sleep. Floating islands, pink fog, a tower of light. People think I am a mist. Perhaps I am.",
        next: 'dream',
      },
      dream: {
        speaker: 'Old Murmur',
        text: "Sleep by the shrine near the falls, child. The water has a second door. Something is waiting just behind the spray.",
        next: 'tip',
      },
      tip: {
        speaker: 'Old Murmur',
        text: "And the stones: they hum because they remember a path. Put a hand on one and listen. It will tell you where the next one is.",
      },
    },
  },
  truffle: {
    id: 'truffle',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Truffle', text: "That's a Grumble Cap. That's a Sulky Stem. Hello, you!" },
      hello: {
        speaker: 'Truffle',
        text: "I name every mushroom I pick. This one is Doreen. That one is Sir Gill. I don't eat them. Mostly I apologise to them.",
        next: 'tip',
      },
      tip: {
        speaker: 'Truffle',
        text: "The violet grubs near the Echo Pit crawl slow and bite sleepy. Burn them. Not the mushrooms, though. Sir Gill is nervous.",
      },
    },
  },
  wick: {
    id: 'wick',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Wick', text: 'Mind the lamps. They remember who lit them.' },
      hello: {
        speaker: 'Wick',
        text: "I keep these lamps burning, and I sleep down here on purpose. Everyone asks why. The dreams are better when the dark is close.",
        next: 'tip',
      },
      tip: {
        speaker: 'Wick',
        text: "Sleep at the Lantern Hall shrine. The lamps burn violet in dreams, and some of them point somewhere. I follow them. You might too.",
      },
    },
  },
  bard_tamberly: {
    id: 'bard_tamberly',
    entry: [
      { if: [{ flag: BARD_STOP, value: 5 }], node: 'stop6' },
      { if: [{ flag: BARD_STOP, value: 4 }], node: 'stop5' },
      { if: [{ flag: BARD_STOP, value: 3 }], node: 'stop4' },
      { if: [{ flag: BARD_STOP, value: 2 }], node: 'stop3' },
      { if: [{ flag: BARD_STOP, value: 1 }], node: 'stop2' },
      { node: 'stop1' },
    ],
    nodes: {
      bark: { speaker: 'Bard Tamberly', text: 'Tuning my lute. Care to hear a verse or two?' },

      stop1: {
        speaker: 'Bard Tamberly',
        text: "Tamberly, bard of the roads. I collect an old song, one piece per town. Nobody here knows the whole thing. Shall I try this one?",
        next: 'stop1_song',
      },
      stop1_song: {
        speaker: 'Bard Tamberly',
        text: '"The first one slept through the harvest, / dreamed past the hill. / He found a way home through the lanterns, / and sang it, sings it still."',
        next: 'stop1_end',
      },
      stop1_end: {
        speaker: 'Bard Tamberly',
        text: "That's where it starts, they say. I'll be on the road. A piece in every town, if the song lets me finish.",
      },

      stop2: {
        speaker: 'Bard Tamberly',
        text: "Bellmere! Good echo in this square. This bit I learned from the bell itself, or from a drunk bell-ringer. Hard to say which.",
        next: 'stop2_song',
      },
      stop2_song: {
        speaker: 'Bard Tamberly',
        text: '"Ring it once for the way in, / ring it true for the way through. / A bell that has lost its tongue, my love, / is a door that is waiting for you."',
        next: 'stop2_end',
      },
      stop2_end: {
        speaker: 'Bard Tamberly',
        text: "There's a bit missing between the two lines. I can hum it, but I can't sing it. That's how the song works.",
      },

      stop3: {
        speaker: 'Bard Tamberly',
        text: "The Willowrun hamlet, and not a cloud in the sky. I only know this bit because a farmer once hummed it at me. Badly. Beautifully.",
        next: 'stop3_song',
      },
      stop3_song: {
        speaker: 'Bard Tamberly',
        text: '"Call down the storm on the hilltop, / let the stone have its say. / What the sky holds back in the winter / the river will carry away."',
        next: 'stop3_end',
      },
      stop3_end: {
        speaker: 'Bard Tamberly',
        text: "It's not a pretty tune. It sounds like thunder, a long way off. I suppose that's the idea.",
      },

      stop4: {
        speaker: 'Bard Tamberly',
        text: "Terraces' gate! I love a stair that makes me earn my lute. A monk taught me this one, and made me promise to sing it quietly.",
        next: 'stop4_song',
      },
      stop4_song: {
        speaker: 'Bard Tamberly',
        text: '"Lamp by lamp up the long, long stair, / keep one small flame for the night. / The light that burns on the other side / is not the same light."',
        next: 'stop4_end',
      },
      stop4_end: {
        speaker: 'Bard Tamberly',
        text: "I never found out what the 'other side' is. The monk smiled and went back to sweeping. Monks are good at that.",
      },

      stop5: {
        speaker: 'Bard Tamberly',
        text: "Tarnhollow, where my fingers freeze on the strings! The fire's good, though. A climber gave me this, in exchange for a coat.",
        next: 'stop5_song',
      },
      stop5_song: {
        speaker: 'Bard Tamberly',
        text: '"Under the ice, a choir of three, / each voice a different way. / Listen hard, but do not answer / till the ice has had its say."',
        next: 'stop5_end',
      },
      stop5_end: {
        speaker: 'Bard Tamberly',
        text: "I tried to answer once. My lute went flat for a week. Whatever sings up there, it likes to finish its own verse.",
      },

      stop6: {
        speaker: 'Bard Tamberly',
        text: "Mistwatch, the last stop on my road. This is the part the old ones never sang out loud. Hush. Come closer. Let the falls hide us.",
        next: 'stop6_song',
      },
      stop6_song: {
        speaker: 'Bard Tamberly',
        text: '"And when the song is whole, my dear, / sing it low and sing it slow, / for something sleeps beneath the tune / that wants to follow you home."',
        next: 'stop6_end',
      },
      stop6_end: {
        speaker: 'Bard Tamberly',
        text: "That's the whole of what I have. Six pieces, six towns. Somebody ought to put them in order. Somebody sleepy, I think.",
      },
    },
  },
  mags_pedlar: {
    id: 'mags_pedlar',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Mags', text: "Tonics! Charms! Pots! Fair prices, and the mule's not for sale!" },
      hello: {
        speaker: 'Mags',
        text: "Mags the Pedlar, and that's Biscuit, my mule. He's seen every road. He has opinions about most of them, and shares them loudly.",
        next: 'tip',
      },
      tip: {
        speaker: 'Mags',
        text: "A tip, free: carry tonics. Everyone says it, but nobody listens until the second boss. I stock a few, and some simple charms.",
        next: 'wares',
      },
      wares: {
        speaker: 'Mags',
        text: 'Fair prices. Everything on my cart is honest, apart from the pots, which are merely very old. Take a look?',
        choices: [
          { text: 'Show me your wares.', do: [{ openShop: 'mags_pedlar' }] },
          { text: 'Not today.' },
        ],
      },
    },
  },
};
