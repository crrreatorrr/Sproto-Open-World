/**
 * Pacha's region (spec §6.1–6.2, §10.7): the Glade's shrine, a trigger volume on every named place,
 * and the four root walls that seal the lands. The terrain, the bridges and the greybox buildings
 * are baked from `world-src/pacha/*` (`npm run bake:world -- pacha`); the Dreamgate between the
 * Rootdeep's Echo Pit and the Glade is in `packs/rootdeep.ts` with the cave's other mouths.
 *
 * The map, in world x, z (Pacha is cells 80–91 × 0–11; +x is drawn on the left of the Map tab):
 * the Heartwood's hill at the centre, a mist chasm around it crossed by four root bridges, a
 * ledge around that (the Mistwalk), then a second chasm with one stone bridge into each land. The
 * Rimepetal Mire is west (low x), the Emberbloom Fields east, the Moonlit Library north-west and
 * the Stormthistle Heights north-east, up high. The Waking Glade and the Spellcourt are in the
 * south, open to the ledge. Every way out of a chasm comes up on the Glade's side.
 *
 * Pure data, and only `import type` from the registries. `index.ts` makes this `PACHA_REGION`.
 */
import type { AreaDef } from '../../world/areas';
import type { ObstaclePlacement, Placement, RegionContent } from '../../world/sproutvaleContent';
import { PACHA_SIZE, PACHA_X, PACHA_Z } from '../../world/zones';

/** Pacha's rectangle, from `zones.ts`. */
export const PACHA_BOUNDS = { minX: PACHA_X, minZ: PACHA_Z, maxX: PACHA_X + PACHA_SIZE, maxZ: PACHA_Z + PACHA_SIZE } as const;

/** The shrine beside the Dreamgate's Pacha end: a rest, a respawn point and the Waystone's stop. */
export const PACHA_GLADE_SHRINE = 'shrine_pacha_glade';

export const PACHA_SHRINES: readonly { id: string; name: string; pos: [number, number, number] }[] = [
  { id: PACHA_GLADE_SHRINE, name: 'Waking Glade Shrine', pos: [5486, 40, 86] },
];

/** The four lands, by the verse that opens each one's root wall. */
export type PachaVerse = 'embers' | 'frost' | 'storms' | 'bells';

export interface PachaPlace {
  /** Trigger id, for `reach` objectives. */
  id: string;
  name: string;
  pos: [number, number, number];
  radius: number;
  /** Labelled on the Map tab. Hidden groves and the Wardens' rings are not. */
  map: boolean;
}

const place = (id: string, name: string, x: number, y: number, z: number, radius: number, map = true): PachaPlace =>
  ({ id, name, pos: [x, y, z], radius, map });

/** Every named place of the map (spec §6.2) and of the asset list (§10.7), each with its trigger. */
export const PACHA_PLACES: readonly PachaPlace[] = [
  place('pacha_waking_glade', 'The Waking Glade', 5504, 40, 130, 85),
  place('pacha_wizards_spire', "The Wizard's Spire", 5570, 40, 150, 14),
  place('pacha_fennel_workshop', "Fennel's Workshop", 5440, 40, 160, 10),
  place('pacha_spellcourt', 'The Spellcourt', 5310, 40, 110, 26),
  place('pacha_rimepetal_mire', 'Rimepetal Mire', 5254, 30, 420, 85),
  place('pacha_emberbloom_fields', 'Emberbloom Fields', 5754, 42, 420, 85),
  place('pacha_moonlit_library', 'Moonlit Library', 5320.15, 46, 603.85, 80),
  place('pacha_stormthistle_heights', 'Stormthistle Heights', 5644.43, 80, 644.73, 80),
  place('pacha_heartwood', 'The Heartwood', 5504, 65, 420, 60),
  // Each Warden's ring, at its land's centre.
  place('pacha_ring_embers', "The Thrice-Burnt's Ring", 5754, 42, 420, 15, false),
  place('pacha_ring_frost', "Old Winterbloom's Ring", 5254, 30, 420, 15, false),
  place('pacha_ring_storms', "The Stormherd's Ring", 5644.43, 80, 644.73, 15, false),
  place('pacha_ring_bells', "The Unwritten's Ring", 5320.15, 46, 603.85, 15, false),
  // The five hidden groves, each behind an illusion hedge (§6.6): one in each land and one in the Glade.
  place('pacha_grove_glade', 'Glade Grove', 5612, 40, 72, 6, false),
  place('pacha_grove_embers', 'Ember Grove', 5850, 40, 330, 6, false),
  place('pacha_grove_frost', 'Rime Grove', 5170, 40, 330, 6, false),
  place('pacha_grove_storms', 'Storm Grove', 5699.43, 80, 664.73, 6, false),
  place('pacha_grove_bells', 'Library Grove', 5170, 40, 720, 6, false),
];

/** `gate:<id>`: the flag that opens a root wall, set by an `openGate` effect. */
export const rootWallFlag = (verse: PachaVerse): string => `gate:pacha_wall_${verse}`;

/**
 * The root walls (bld_root_walls), one on the land's end of each stone bridge: 24 m across and 8 m
 * deep, so the chasm's rim beside the deck is covered too. A wall stands until its verse's quest
 * opens it (`{ openGate: 'pacha_wall_<verse>' }`), and then it is gone for good.
 */
export const PACHA_ROOT_WALLS: readonly (ObstaclePlacement & { verse: PachaVerse })[] = ([
  ['embers', 5648, 420, 90],
  ['frost', 5360, 420, -90],
  ['storms', 5605.82, 521.82, 45],
  ['bells', 5402.18, 521.82, -45],
] as const).map(([verse, x, z, deg]) => {
  const yaw = (deg * Math.PI) / 180;
  return {
    id: `pacha_wall_${verse}`, verse, model: 'pacha_root_wall', pos: [x, 40, z], yaw,
    shape: { kind: 'box', half: [12, 5, 4], yaw }, openFlag: rootWallFlag(verse),
  };
});

const shrines: Placement[] = PACHA_SHRINES.map((s) => ({ id: s.id, pos: s.pos, yaw: 0 }));

/** The shrines' display names (packs/shrines.ts's SHRINE_TITLES, after Play). */
export const PACHA_SHRINE_TITLES: Record<string, string> = Object.fromEntries(PACHA_SHRINES.map((s) => [s.id, s.name]));

/** The map's labels and god mode's warps (world/areas.ts's PACHA_AREAS, after Play). Hidden groves are left off. */
export const PACHA_MAP_AREAS: readonly AreaDef[] = PACHA_PLACES.filter((p) => p.map).map((p) => ({ name: p.name, x: p.pos[0], z: p.pos[2] }));

/** What the game spawns in Pacha. Creatures, people and quests come in their own packs. */
export const PACHA_PLACEMENTS: Partial<RegionContent> = {
  shrines,
  obstacles: PACHA_ROOT_WALLS.map(({ verse: _verse, ...wall }) => wall),
  triggers: PACHA_PLACES.map((p) => ({ id: p.id, pos: p.pos, radius: p.radius })),
};
