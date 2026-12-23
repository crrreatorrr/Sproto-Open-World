/** What the world's files leave out about its water. Pure data: tests/water/rivers.test.ts. */

/** How a body of water was carved (metres): its depth, and the width of the slope from its bed up to the ground. */
export interface Bed {
  depth: number;
  bank: number;
}

/**
 * From world-src/<region>/terrain.json. The bake carves with these but does not write them to
 * public/world, and the test fails if the two ever differ.
 */
const BEDS: Record<string, Bed> = {
  willowrun: { depth: 1.3, bank: 6 },
  brook: { depth: 0.7, bank: 3 },
  bell_canal: { depth: 1.2, bank: 2.5 },
  veil_main: { depth: 0.9, bank: 3 },
  veil_west: { depth: 0.8, bank: 2.5 },
  lowveil_upper: { depth: 0.8, bank: 2.4 },
  lowveil_out: { depth: 0.7, bank: 2.2 },
  gorge_upper: { depth: 0.7, bank: 2 },
  gorge_lower: { depth: 0.6, bank: 1.6 },
  veilfalls_pool: { depth: 3.5, bank: 8 },
  bellmere_harbour: { depth: 2.2, bank: 8 },
  frost_tarn: { depth: 2.6, bank: 6 },
  mill_pond: { depth: 1.2, bank: 4 },
  bell_basin: { depth: 1.4, bank: 2.5 },
  veil_spring: { depth: 2, bank: 3 },
  veil_tarn: { depth: 1.8, bank: 3 },
  lowveil_pool: { depth: 2.2, bank: 4 },
  gorge_pool: { depth: 1.4, bank: 2 },
  koi_pond_s: { depth: 0.9, bank: 2.5 },
  koi_pond_n: { depth: 0.9, bank: 2.5 },
  east_court_basin: { depth: 0.6, bank: 1.5 },
};

export function bedOf(id: string): Bed {
  return BEDS[id] ?? { depth: 0.8, bank: 2.5 };
}
export const KNOWN_BEDS: readonly string[] = Object.keys(BEDS);

/** The wells whose roof is a cone. The others have a gable. */
export const ROUND_ROOFS: ReadonlySet<string> = new Set(['bellmere_well']);

/** The ripple grid's texture: a slope of ±SLOPE_RANGE fills a byte. */
export const SLOPE_RANGE = 0.5;

/** The name a model goes by here: `models/props/zen_fountain-lod1.glb` is `zen_fountain`. */
export function stemOf(path: string): string {
  return (path.split('/').pop() ?? path).replace(/\.glb$/, '').replace(/-lod\d+$/, '');
}
