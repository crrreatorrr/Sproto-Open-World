/**
 * Everything the streamed world spawns: Sproutvale and the Rootdeep together.
 * `SPROUTVALE_CONTENT` itself stays the valley, because its tests count that region alone.
 */
import { DUNGEON_PORTALS, OVERWORLD_MIX_CAMPS, OVERWORLD_QUEST_SPOTS, WEAPON_BOX_SHOPS } from '../packs/overworldMix';
import { PACHA_REGION } from '../packs/pacha';
import { ROOTDEEP_CONTENT } from '../packs/rootdeep';
import { EXTRA_SHRINE_PLACEMENTS } from '../packs/shrines';
import { SPROUTVALE_CONTENT, type Placement, type RegionContent } from './sproutvaleContent';

function join<T>(...lists: (readonly T[] | undefined)[]): T[] {
  return lists.flatMap((l) => l ?? []);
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
  npcs: [...join(SPROUTVALE_CONTENT.npcs, ROOTDEEP_CONTENT.npcs, PACHA_REGION.npcs), ...WEAPON_BOX_PLACEMENTS],
  shrines: [...join(SPROUTVALE_CONTENT.shrines, ROOTDEEP_CONTENT.shrines, PACHA_REGION.shrines), ...EXTRA_SHRINE_PLACEMENTS],
  chests: [...join(SPROUTVALE_CONTENT.chests, ROOTDEEP_CONTENT.chests, PACHA_REGION.chests), ...OVERWORLD_QUEST_SPOTS.chests],
  mounts: join(SPROUTVALE_CONTENT.mounts, ROOTDEEP_CONTENT.mounts, PACHA_REGION.mounts),
  objects: [...join(SPROUTVALE_CONTENT.objects, ROOTDEEP_CONTENT.objects, PACHA_REGION.objects), ...OVERWORLD_QUEST_SPOTS.objects],
  obstacles: join(SPROUTVALE_CONTENT.obstacles, ROOTDEEP_CONTENT.obstacles, PACHA_REGION.obstacles),
  enemies: join(SPROUTVALE_CONTENT.enemies, ROOTDEEP_CONTENT.enemies, PACHA_REGION.enemies),
  camps: [...join(SPROUTVALE_CONTENT.camps, ROOTDEEP_CONTENT.camps, PACHA_REGION.camps), ...OVERWORLD_MIX_CAMPS],
  triggers: join(SPROUTVALE_CONTENT.triggers, ROOTDEEP_CONTENT.triggers, PACHA_REGION.triggers),
  portals: [...join(SPROUTVALE_CONTENT.portals, ROOTDEEP_CONTENT.portals, PACHA_REGION.portals), ...DUNGEON_PORTAL_PLACEMENTS],
};
