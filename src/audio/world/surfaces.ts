/**
 * The ground underfoot (docs/audio/SOUND_ARCHITECTURE.md §3.12): the zone's surface, or wood on a
 * bridge or a dock (the deck props of the loaded cells), and the footstep sound for it.
 */
import { CELL_SIZE, type CellData } from '../../content/world/format';
import type { Vec3Like } from '../api';
import { zoneSurface, type Surface, type ZoneId } from '../zones';

/** The footstep sound per surface (the generated `sfx_fs_<surface>` sets; sand has none yet, so dirt). */
export const FOOTSTEP_ID: Record<Surface, string> = {
  grass: 'sfx_fs_grass', dirt: 'sfx_fs_dirt', stone: 'sfx_fs_stone', wood: 'sfx_fs_wood',
  snow: 'sfx_fs_snow', water: 'sfx_fs_water', cave: 'sfx_fs_cave', sand: 'sfx_fs_dirt',
};

/**
 * Walkable wooden decks among the region props, by cell prop key: half the deck's length (its
 * local x, the model's long side: `size[0] / 2` in the region manifest) and half its width, in
 * metres at scale 1.
 */
export const WOOD_DECKS: Readonly<Record<string, { halfLength: number; halfWidth: number }>> = {
  grove_bridge: { halfLength: 4.4, halfWidth: 2 },
  river_bridge: { halfLength: 11, halfWidth: 3 },
  river_dock: { halfLength: 3.1, halfWidth: 2.5 },
  town_bridge: { halfLength: 8.1, halfWidth: 2.9 },
  zen_bridge: { halfLength: 4.6, halfWidth: 1.8 },
  mtn_rope_bridge: { halfLength: 22.5, halfWidth: 1.6 },
  wf_rope_bridge: { halfLength: 27.4, halfWidth: 1.6 },
  pacha_root_bridge: { halfLength: 15, halfWidth: 3 },
};

/** Standing this high above the ground at a deck's anchor (m) is standing on the deck, not beside it. */
const ON_DECK = 0.12;

/** A deck from the loaded cells under this point, or false. Checks the point's cell and its neighbours. */
export function onWoodDeck(pos: Vec3Like, cells: ((cx: number, cz: number) => CellData | null) | null): boolean {
  if (!cells) return false;
  const cx0 = Math.floor(pos.x / CELL_SIZE), cz0 = Math.floor(pos.z / CELL_SIZE);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const c = cells(cx0 + dx, cz0 + dz);
      if (!c) continue;
      for (const key in c.props) {
        const deck = WOOD_DECKS[key];
        if (!deck) continue;
        const a = c.props[key];
        for (let i = 0; i + 4 < a.length; i += 5) {
          const [x, y, z, yaw, scale] = [a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]];
          if (pos.y < y + ON_DECK) continue;
          // Into the deck's own frame (three's Y rotation: local x = (cos, 0, −sin)).
          const ox = pos.x - x, oz = pos.z - z;
          const lx = ox * Math.cos(yaw) - oz * Math.sin(yaw);
          const lz = ox * Math.sin(yaw) + oz * Math.cos(yaw);
          if (Math.abs(lx) <= deck.halfLength * scale && Math.abs(lz) <= deck.halfWidth * scale) return true;
        }
      }
    }
  }
  return false;
}

/** The surface at a position in a zone: a deck's wood, else the zone's ground. */
export function surfaceAt(zone: ZoneId, pos: Vec3Like, cells: ((cx: number, cz: number) => CellData | null) | null): Surface {
  if (zone !== 'cave' && zone !== 'dungeon' && onWoodDeck(pos, cells)) return 'wood';
  return zoneSurface(zone, pos.y);
}
