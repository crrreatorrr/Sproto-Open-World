/**
 * Crowd placements: render-only figures that walk a path or loop a task (spec §5.6, §10.8). Pure
 * data (no three, no DOM). Nothing here is talked to or fought. The full placement of every
 * region is a later content task; these are the first samples.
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
  { id: 'sproutvale_green_villagers', type: 'villager', path: [[250, 62], [270, 62], [272, 78], [252, 80]], count: 3, task: 'walk' },
  { id: 'sproutvale_green_children', type: 'child', path: [[256, 70], [264, 70], [264, 76], [256, 76]], count: 2, task: 'walk' },
  { id: 'sproutvale_field_hands', type: 'farmhand', path: [[166, 120], [182, 120], [182, 130], [166, 130]], count: 2, task: 'hoe' },
  // Bellmere: the market round the town start (760, 224).
  { id: 'bellmere_market_shoppers', type: 'shopper', path: [[750, 218], [772, 218], [772, 234], [750, 234]], count: 4, task: 'browse' },
  { id: 'bellmere_plaza_villagers', type: 'villager', path: [[748, 214], [776, 214], [776, 238], [748, 238]], count: 3, task: 'walk' },
];
