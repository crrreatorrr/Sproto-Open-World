/**
 * The save file (plan §2.8): one slot in localStorage (`sow.save`, previous good write in
 * `sow.save.bak`). JSON: about 1 KB new, about 5 KB with every quest done, under 12 KB topped up past
 * anything play reaches (tests/sim/quests-playthrough.test.ts), inside the hub's 16,384-byte cloud
 * save. Enemy positions are never saved. Pure.
 */
import type { Progress, WorldState } from '../sim/entity';

export const SAVE_KEY = 'sow.save';
export const SAVE_BAK_KEY = 'sow.save.bak';
/** The backup's stand-in while `.bak` holds a newer build's save. */
export const SAVE_BAK2_KEY = 'sow.save.bak2';
/** The text of a save that could not be read, kept as it was when a new game replaced it. */
export const SAVE_DAMAGED_KEY = 'sow.save.damaged';
/** Copies kept aside when two histories split (src/save/keptCopies.ts). */
export const SAVE_OTHER_KEY = 'sow.save.other';
export const SAVE_SCHEMA = 7;

export interface SaveFile {
  schema: number;
  /** ISO time, set by the app (the sim has no clock). */
  savedAt: string;
  build: string;
  region: string;
  /** The player's whole RPG state (dialogue, shop and shrine menus are not resumed). */
  player: Omit<Progress, 'dialogue' | 'shop' | 'atShrine'>;
  world: WorldState;
}
