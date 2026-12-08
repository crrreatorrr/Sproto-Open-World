/**
 * Everything the streamed world spawns: Sproutvale, the Rootdeep, and every expansion pack's region.
 * `SPROUTVALE_CONTENT` itself stays the valley, because its tests count that region alone.
 */
import { DUNGEON_PORTALS, OVERWORLD_MIX_CAMPS, WEAPON_BOX_SHOPS } from '../packs/overworldMix';
import { BELL_REGION } from '../packs/bellmere';
import { DREAM_REGION } from '../packs/dreamersPath';
import { FROST_REGION } from '../packs/frostspine';
import { LIFE_REGION } from '../packs/life';
import { MAPLE_REGION } from '../packs/maple';
import { PACHA_REGION } from '../packs/pacha';
import { WILLOW_REGION } from '../packs/willowrun';
import { ROOTDEEP_CONTENT } from '../packs/rootdeep';
import { EXTRA_SHRINE_PLACEMENTS } from '../packs/shrines';
import { SPROUTVALE_CONTENT, type Placement, type RegionContent } from './sproutvaleContent';

function join<T>(...lists: (readonly T[] | undefined)[]): T[] {
  return lists.flatMap((l) => l ?? []);
}

/** Every region the world streams, the valley first. */
const SOURCES: readonly Partial<RegionContent>[] = [
  SPROUTVALE_CONTENT, ROOTDEEP_CONTENT,
  DREAM_REGION, BELL_REGION, WILLOW_REGION, MAPLE_REGION, FROST_REGION, LIFE_REGION, PACHA_REGION,
];

/** One field of every region, in order. */
function all<K extends keyof RegionContent>(key: K): NonNullable<RegionContent[K]> {
  return join(...SOURCES.map((s) => s[key] as readonly unknown[] | undefined)) as NonNullable<RegionContent[K]>;
}

const DUNGEON_PORTAL_PLACEMENTS: Placement[] = DUNGEON_PORTALS.map((p) => ({
  id: p.id,
  pos: [p.pos[0], p.pos[1], p.pos[2]],
  yaw: p.yaw,
}));

const WEAPON_BOX_PLACEMENTS = WEAPON_BOX_SHOPS.map((b) => ({
  id: b.id,
  npc: b.id,
  pos: [b.pos[0], b.pos[1], b.pos[2]] as [number, number, number],
  yaw: b.yaw,
}));

export const WORLD_CONTENT: RegionContent = {
  npcs: [...all('npcs'), ...WEAPON_BOX_PLACEMENTS],
  shrines: [...all('shrines'), ...EXTRA_SHRINE_PLACEMENTS],
  chests: all('chests'),
  mounts: all('mounts'),
  objects: all('objects'),
  obstacles: all('obstacles'),
  enemies: all('enemies'),
  camps: [...all('camps'), ...OVERWORLD_MIX_CAMPS],
  triggers: all('triggers'),
  portals: [...all('portals'), ...DUNGEON_PORTAL_PLACEMENTS],
};
