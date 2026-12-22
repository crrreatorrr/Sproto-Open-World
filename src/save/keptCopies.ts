import { CLASSES } from '../content/classes';
import type { SaveFile } from './schema';

/**
 * Saves kept aside in this browser when two histories of one adventure split (QA APP-01, APP-04,
 * APP-05): beside the save itself, in `sow.save.other` or `sow.account@<playerId>.other`.
 *
 *   { "v": 1, "copies": [ { "id": "…", "ask": true, "save": { …a save file… } }, … ] }   newest first
 *
 * `ask`: a tab closed, or a device came back online, with progress the save doesn't have and nobody
 * could be asked: the next title asks which to go on with. The others are what the player chose to
 * replace, kept so that nothing chosen in a hurry is gone for good. An older build never reads the key.
 */
export interface KeptCopy {
  id: string;
  ask: boolean;
  save: Record<string, unknown>;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>;

/**
 * The most copies kept of what the player chose to replace; a save is 1 to 12 KB. One they haven't been
 * asked about is never dropped: the title asks about each in turn, and only the browser's own limit
 * (about 5 MB) ends their number.
 */
const MAX_SETTLED = 3;

const isTable = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** JSON with its keys in a fixed order: a cloud save can come back with them in another. */
function stable(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => (isTable(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v));
}

/** What a save holds, without when and by which build it was written: equal texts are the same progress. */
export function stateText(save: object): string {
  return stable({ ...save, savedAt: '', build: '' });
}

export function readCopies(storage: StorageLike | null, key: string): KeptCopy[] {
  try {
    const v: unknown = JSON.parse(storage?.getItem(key) ?? 'null');
    if (!isTable(v) || !Array.isArray(v.copies)) return [];
    return v.copies.filter((c: unknown): c is KeptCopy => isTable(c) && typeof c.id === 'string' && isTable(c.save)).map((c) => ({ id: c.id, ask: c.ask === true, save: c.save }));
  } catch {
    return [];
  }
}

function write(storage: StorageLike | null, key: string, copies: KeptCopy[]): boolean {
  if (!storage) return false;
  try {
    if (!copies.length && storage.removeItem) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify({ v: 1, copies }));
    return true;
  } catch {
    return false;
  }
}

/** Keep a copy (in place of the one with its id). False when the storage is blocked or full. */
export function putCopy(storage: StorageLike | null, key: string, copy: KeptCopy): boolean {
  const all = [copy, ...readCopies(storage, key).filter((c) => c.id !== copy.id)];
  const settled = all.filter((c) => !c.ask).slice(0, MAX_SETTLED);
  if (write(storage, key, all.filter((c) => c.ask || settled.includes(c)))) return true;
  // No room: the replaced ones go first, never one the player hasn't been asked about.
  return write(storage, key, all.filter((c) => c === copy || c.ask));
}

export function removeCopy(storage: StorageLike | null, key: string, id: string): void {
  const all = readCopies(storage, key);
  if (all.some((c) => c.id === id)) write(storage, key, all.filter((c) => c.id !== id));
}

/** Make room for a save: drop the copies the player already chose to replace. True when there were any. */
export function dropSettled(storage: StorageLike | null, key: string): boolean {
  const all = readCopies(storage, key);
  return all.some((c) => !c.ask) && write(storage, key, all.filter((c) => c.ask));
}

/** One line telling two saves apart: `Wizard Sproto, level 5, 300 Sprouts, saved 21/12/2026, 14:03`. */
export function saveSummary(save: SaveFile): string {
  const p = save.player;
  const at = new Date(save.savedAt);
  const when = Number.isNaN(at.getTime()) ? '' : `, saved ${at.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}`;
  return `${CLASSES[p.class ?? 'wizard'].name}, level ${p.level}, ${p.sprouts} Sprouts${when}`;
}
