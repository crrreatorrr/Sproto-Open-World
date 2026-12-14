/**
 * Where the player is, as the ambience hears it (docs/audio/SOUND_ARCHITECTURE.md §3.11): the zone
 * that picks the bed and the ground underfoot. Pure functions of a world position (and the mode).
 *
 * 1. `content/world/zones.zoneAt` (overworld / Rootdeep / Pacha) and `regionAt`.
 * 2. Within Sproutvale, the valley's seven places.
 * 3. In Pacha, the nearest land (`PACHA_LANDS`, from `packs/pacha/region.ts`).
 * 4. In other modes: `dungeon` or `yard`.
 */
import { regionAt } from '../content/world/regions';
import { zoneAt as worldZoneAt } from '../content/world/zones';
import type { AudioMode } from './api';

/** The parts of Sproutvale that sound different (world-src/sproutvale/terrain.json's areas, in metres). */
export type SproutvaleZone = 'village' | 'orchard' | 'hill' | 'millrun' | 'thornwood' | 'quarry' | 'meadow';

/** Pacha's places that sound different: the Glade and the Heartwood, and its four lands. */
export type PachaZone = 'pacha_glade' | 'pacha_heartwood' | 'pacha_embers' | 'pacha_mire' | 'pacha_storm' | 'pacha_library';

export type ZoneId =
  | SproutvaleZone
  | 'town' | 'harbour' | 'maple' | 'willowrun' | 'frost' | 'veilfalls'
  | 'cave' | PachaZone | 'dungeon' | 'yard';

export const SPROUTVALE_ZONES: readonly SproutvaleZone[] = ['village', 'orchard', 'hill', 'millrun', 'thornwood', 'quarry', 'meadow'];

/** What the ground is made of underfoot. */
export type Surface = 'grass' | 'dirt' | 'stone' | 'wood' | 'snow' | 'water' | 'cave' | 'sand';

/** The ground of each zone (wood and water are found by position: `world/surfaces.ts`). */
export const ZONE_SURFACE: Record<ZoneId, Surface> = {
  village: 'dirt', orchard: 'grass', hill: 'grass', millrun: 'dirt', thornwood: 'dirt', quarry: 'stone', meadow: 'grass',
  town: 'stone', harbour: 'stone', maple: 'stone', willowrun: 'grass', frost: 'snow', veilfalls: 'stone',
  cave: 'cave', dungeon: 'cave', yard: 'dirt',
  pacha_glade: 'grass', pacha_heartwood: 'grass', pacha_embers: 'dirt', pacha_mire: 'snow', pacha_storm: 'stone', pacha_library: 'stone',
};

/** Bellmere Harbour (the Map tab's label), and how far its water and gulls carry. */
const HARBOUR = { x: 1110, z: 96, r: 120 };
/** In the Frostspine, the meadows and Tarnhollow (below this height, m) are not under snow. */
const SNOWLINE = 62;

/**
 * Pacha's lands and their named places (world x, z, trigger radius), as in `packs/pacha/region.ts`'s
 * PACHA_PLACES. Copied, not imported: the Pacha pack loads only after Play, through the lazy loader
 * (tests/architecture.test.ts), and the sound runtime may not import it. tests/audio/world.test.ts
 * checks the two agree.
 */
export const PACHA_LANDS: readonly { place: string; zone: PachaZone; x: number; z: number; radius: number }[] = [
  { place: 'pacha_waking_glade', zone: 'pacha_glade', x: 5504, z: 130, radius: 85 },
  { place: 'pacha_wizards_spire', zone: 'pacha_glade', x: 5570, z: 150, radius: 14 },
  { place: 'pacha_fennel_workshop', zone: 'pacha_glade', x: 5440, z: 160, radius: 10 },
  { place: 'pacha_spellcourt', zone: 'pacha_glade', x: 5310, z: 110, radius: 26 },
  { place: 'pacha_rimepetal_mire', zone: 'pacha_mire', x: 5254, z: 420, radius: 85 },
  { place: 'pacha_emberbloom_fields', zone: 'pacha_embers', x: 5754, z: 420, radius: 85 },
  { place: 'pacha_moonlit_library', zone: 'pacha_library', x: 5320.15, z: 603.85, radius: 80 },
  { place: 'pacha_stormthistle_heights', zone: 'pacha_storm', x: 5644.43, z: 644.73, radius: 80 },
  { place: 'pacha_heartwood', zone: 'pacha_heartwood', x: 5504, z: 420, radius: 60 },
];

/** Pacha's land nearest a point (edge distance: a big land wins over a small place beside it). */
export function pachaLandAt(x: number, z: number): PachaZone {
  let best: PachaZone = 'pacha_glade';
  let bestD = Infinity;
  for (const p of PACHA_LANDS) {
    const d = Math.hypot(x - p.x, z - p.z) - p.radius;
    if (d < bestD) {
      bestD = d;
      best = p.zone;
    }
  }
  return best;
}

/** Sproutvale's seven places. Checked from the most enclosed place outward. */
export function sproutvaleZoneAt(x: number, z: number): SproutvaleZone {
  if (Math.hypot(x - 440, z - 452) < 72 || (x >= 296 && z >= 392)) return 'quarry';
  if (x >= 196 && x <= 324 && z >= 20 && z <= 132) return 'village';
  if (Math.hypot(x - 256, z - 256) < 86) return 'hill';
  if (x >= 350 && z < 340) return 'millrun';
  if (z >= 262) return 'thornwood';
  if (x <= 196) return 'orchard';
  return 'meadow';
}

/** The zone at a world position in the streamed world (App's feedback notes use it too). */
export function zoneAt(x: number, z: number): ZoneId {
  const w = worldZoneAt(x, z);
  if (w === 'rootdeep') return 'cave';
  if (w === 'pacha') return pachaLandAt(x, z);
  switch (regionAt(x, z).id) {
    case 'town':
      return Math.hypot(x - HARBOUR.x, z - HARBOUR.z) < HARBOUR.r ? 'harbour' : 'town';
    case 'zen':
      return 'maple';
    case 'river':
      return 'willowrun';
    case 'mountains':
      return 'frost';
    case 'waterfalls':
      return 'veilfalls';
    case 'rootdeep':
      return 'cave';
    default:
      return sproutvaleZoneAt(x, z);
  }
}

/** The zone for the sound runtime's mode: the world by position, a dungeon's cave, the yard. */
export function audioZone(mode: AudioMode, x: number, z: number): ZoneId {
  if (mode === 'dungeon') return 'dungeon';
  if (mode !== 'world') return 'yard';
  return zoneAt(x, z);
}

/** The ground underfoot at a height in a zone (Frostspine meadows below the snow line are grass). */
export function zoneSurface(zone: ZoneId, y: number): Surface {
  if (zone === 'frost' && y < SNOWLINE) return 'grass';
  return ZONE_SURFACE[zone];
}
