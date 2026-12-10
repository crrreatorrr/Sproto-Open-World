/**
 * Saves and the expansion that loads after Play (src/app/expansion.ts). Until its packs are
 * registered, an id the base game doesn't know may be one of theirs: a save that names one is held
 * as it is (migrations.ts lets go of nothing), and a world started from it waits for the packs. Pure.
 */
import { DUNGEON_LIST } from '../content/dungeons/catalog';
import { inExpansionRegion, isExpansionRegistered } from '../content/expansionState';
import { ITEMS } from '../content/items';
import { QUESTS } from '../content/quests';
import { SPELLS } from '../content/spells';
import { WORLD_CONTENT } from '../content/world/worldContent';
import type { SaveFile } from './schema';

const DUNGEON_SHRINES = new Set(DUNGEON_LIST.flatMap((d) => d.shrines.map((s) => s.id)));
const isTable = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Whether a save names content the base game doesn't have while the expansion isn't registered:
 * an item held, worn or on the weapon bar, a quest (in progress, done or tracked), or a spell known
 * (Pacha's, bought from the Grand Wizard). Reads a
 * validated save's shape only, so it is safe on any save `validate` passed.
 */
export function holdsExpansionIds(s: SaveFile): boolean {
  if (isExpansionRegistered()) return false;
  const p = s.player;
  const item = (id: unknown) => typeof id === 'string' && !Object.hasOwn(ITEMS, id);
  if (Object.keys(p.inventory).some(item)) return true;
  if (isTable(p.equipment) && [p.equipment.staff, p.equipment.robe, p.equipment.charm].some((id) => id != null && item(id))) return true;
  const guns = new Set((p.guns ?? []).map((g) => g.uid));
  if ((p.weapons ?? []).some((id) => id !== null && !guns.has(id) && item(id))) return true;
  if (Object.keys(p.quests).some((id) => !Object.hasOwn(QUESTS, id))) return true;
  if (p.spells.some((id) => !Object.hasOwn(SPELLS, id))) return true;
  return !!p.tracked && !Object.hasOwn(QUESTS, p.tracked);
}

/**
 * Whether a world started from this save must wait for the expansion: it names expansion content, or
 * it wakes at a shrine the base world doesn't have or one in a region the expansion fills.
 */
export function saveNeedsExpansion(s: SaveFile): boolean {
  if (isExpansionRegistered()) return false;
  if (holdsExpansionIds(s)) return true;
  const shrine = s.player.lastShrine;
  if (!shrine || DUNGEON_SHRINES.has(shrine)) return false;
  const at = WORLD_CONTENT.shrines.find((x) => x.id === shrine);
  return !at || inExpansionRegion(at.pos[0], at.pos[2]);
}
