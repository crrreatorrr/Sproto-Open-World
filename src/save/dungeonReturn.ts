/**
 * Leaving a Campaign Dungeon for the overworld (QA OW-001). A dungeon is its own page
 * (`?dungeon=L01`): it loads the save like the overworld does, and a clear writes it back before
 * the page goes back to the overworld. Pure.
 */
import { DUNGEON_LIST } from '../content/dungeons/catalog';
import type { SaveFile } from './schema';

const DUNGEON_SHRINES = new Set(DUNGEON_LIST.flatMap((d) => d.shrines.map((s) => s.id)));

/**
 * The save a dungeon writes on its way out: the dungeon session's own save, with the overworld's
 * region, and woken at the overworld shrine it was entered from when a dungeon shrine was the last
 * rest (the overworld has no such place). `boot` is the save the dungeon page loaded.
 */
export function dungeonReturnSave(save: SaveFile, boot: SaveFile | null): SaveFile {
  const shrine = save.player.lastShrine;
  const lastShrine = shrine && DUNGEON_SHRINES.has(shrine) ? (boot?.player.lastShrine ?? null) : shrine;
  return { ...save, region: boot?.region ?? save.region, player: { ...save.player, lastShrine } };
}

/** The overworld page for a dungeon page's address: the same address without `dungeon` and `shrine`. */
export function overworldUrl(href: string): string {
  const url = new URL(href);
  url.searchParams.delete('dungeon');
  url.searchParams.delete('shrine');
  return url.toString();
}
