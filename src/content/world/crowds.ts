/**
 * Crowd placements: render-only figures that walk a path or loop a task (spec §5.6, §10.8). Pure
 * data (no three, no DOM). Nothing here is talked to or fought. Every region but Pacha has one or
 * more (WS-C6); each path is on dry ground clear of props (tests/content/life.test.ts).
 */

/** The ten crowd types of spec §10.8 (`crowd_villager` ... `crowd_lantern_spirit`). */
export const CROWD_TYPES = [
  'villager', 'farmhand', 'shopper', 'child', 'guard', 'monk', 'pilgrim', 'porter', 'traveller', 'lanternSpirit',
] as const;
export type CrowdType = typeof CROWD_TYPES[number];

/**
 * What a figure does along its path: `walk` goes round the loop; the rest work in place, moving
 * slowly back and forth along the path.
 */
export type CrowdTask = 'walk' | 'sweep' | 'hoe' | 'fish' | 'sit' | 'carry' | 'browse';

export interface CrowdSpot {
  id: string;
  type: CrowdType;
  /** World [x, z] points in metres. Three or more points make a closed loop. */
  path: [number, number][];
  /** Figures on this spot; they are spread evenly along the path. */
  count: number;
  task: CrowdTask;
}

export const CROWD_SPOTS: readonly CrowdSpot[] = [
  // Sproutvale: the village green round the Elder and the merchant (marks: elder_pepe 262,68).
  { id: 'sproutvale_green_villagers', type: 'villager', path: [[255, 62], [270.5, 62], [270.5, 78], [261, 79], [258, 83], [254, 84.3], [250, 83], [247.2, 79], [248.1, 74], [251, 71.6], [255, 71]], count: 3, task: 'walk' },
  { id: 'sproutvale_green_children', type: 'child', path: [[256, 69], [259, 69], [259, 71.6], [256, 71.6]], count: 2, task: 'walk' },
  { id: 'sproutvale_field_hands', type: 'farmhand', path: [[166, 120], [182, 120], [182, 130], [166, 130]], count: 2, task: 'hoe' },
  // Bellmere: the market round the town start (760, 224).
  { id: 'bellmere_market_shoppers', type: 'shopper', path: [[750, 218], [772, 218], [772, 234], [750, 234]], count: 4, task: 'browse' },
  { id: 'bellmere_plaza_villagers', type: 'villager', path: [[748, 214], [776, 214], [776, 238], [748, 238]], count: 3, task: 'walk' },
  // Sproutvale: two farm hands in the Orchard rows, villagers at the Shrine of First Light (240, 62).
  { id: 'sproutvale_orchard_hands', type: 'farmhand', path: [[100, 196], [116, 196]], count: 2, task: 'hoe' },
  { id: 'sproutvale_shrine_villagers', type: 'villager', path: [[230, 54], [248, 54], [248, 58], [230, 58]], count: 2, task: 'walk' },
  // Bellmere: Miss Quill's class walks her loop by the clock tower (packs/life.ts); guards east of the keep.
  { id: 'bellmere_quill_class', type: 'child', path: [[803.6, 295.6], [798.7, 300.6], [793.8, 295.6], [798.7, 290.7]], count: 4, task: 'walk' },
  { id: 'bellmere_keep_guards', type: 'guard', path: [[1454, 280], [1454, 312]], count: 2, task: 'walk' },
  // The Willowrun: farmers hoeing the east fields.
  { id: 'willowrun_field_hands', type: 'farmhand', path: [[1268, 623], [1316, 623]], count: 3, task: 'hoe' },
  // The Maple Terraces: monks sweeping the gravel terrace, pilgrims on the temple stair, a line at the temple gate.
  { id: 'maple_terrace_monks', type: 'monk', path: [[226, 938], [266, 938]], count: 3, task: 'sweep' },
  { id: 'maple_stair_pilgrims', type: 'pilgrim', path: [[251.6, 894], [251.6, 934], [252.4, 934], [252.4, 894]], count: 3, task: 'walk' },
  { id: 'maple_gate_line', type: 'pilgrim', path: [[240, 991], [254, 991]], count: 3, task: 'browse' },
  // The Frostspine: porters on the Frost Trail, people warming their hands at Tarnhollow's fires.
  { id: 'frostspine_trail_porters', type: 'porter', path: [[302, 1700], [318, 1760], [340, 1820], [319, 1761]], count: 3, task: 'carry' },
  { id: 'tarnhollow_fire_warmers', type: 'traveller', path: [[376, 1942], [384, 1942]], count: 3, task: 'sit' },
  // The Veilfalls: travellers resting at Mistwatch (world-src/waterfalls), and someone cooking at its fire.
  { id: 'mistwatch_resters', type: 'traveller', path: [[1355, 1599], [1359, 1602]], count: 2, task: 'sit' },
  { id: 'mistwatch_cook', type: 'traveller', path: [[1363.5, 1601.5], [1365, 1601.5]], count: 1, task: 'carry' },
  // The Rootdeep: two travellers resting beside the Lantern Hall fountain.
  { id: 'rootdeep_lantern_resters', type: 'traveller', path: [[4255, 175.3], [4255.2, 179.1]], count: 2, task: 'sit' },
];
