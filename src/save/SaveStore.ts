import { SaveError, migrate } from './migrations';
import { stateText } from './keptCopies';
import { SAVE_BAK2_KEY, SAVE_BAK_KEY, SAVE_DAMAGED_KEY, SAVE_KEY, type SaveFile } from './schema';

/**
 * The one save slot in localStorage (plan §2.8). Writing keeps the previous good save as `.bak`;
 * loading falls back to it when the main save is missing, unparsable or fails migration, and says
 * so. Storage can be blocked (private mode): loading then returns nothing and writing is skipped.
 */
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function read(storage: StorageLike, key: string): SaveFile {
  return parseSave(storage.getItem(key));
}

/** A stored save's text as a save. Throws a SaveError saying why it can't be. */
export function parseSave(raw: string | null): SaveFile {
  if (raw === null) throw new SaveError('empty');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new SaveError('not valid JSON');
  }
  return migrate(parsed);
}

export interface LoadResult {
  save: SaveFile | null;
  /** The main save was damaged and the backup was used. */
  fromBackup: boolean;
  /** Why the main save (and the backup, if that failed too) couldn't be used. Null when fine or when there was simply no save. */
  error: string | null;
}

export function loadSave(storage: StorageLike | null = defaultStorage()): LoadResult {
  if (!storage) return { save: null, fromBackup: false, error: null };
  let mainError: string;
  try {
    return { save: read(storage, SAVE_KEY), fromBackup: false, error: null };
  } catch (e) {
    mainError = e instanceof Error ? e.message : String(e);
  }
  let hadMain: boolean;
  try {
    hadMain = storage.getItem(SAVE_KEY) !== null;
  } catch {
    return { save: null, fromBackup: false, error: null }; // storage that throws on read: as if blocked
  }
  try {
    const save = read(storage, SAVE_BAK_KEY);
    return { save, fromBackup: true, error: hadMain ? `save damaged (${mainError})` : null };
  } catch (e) {
    try {
      const save = read(storage, SAVE_BAK2_KEY);
      return { save, fromBackup: true, error: hadMain ? `save damaged (${mainError})` : null };
    } catch {
      /* no stand-in either */
    }
    if (!hadMain) return { save: null, fromBackup: false, error: null };
    return { save: null, fromBackup: false, error: `save damaged (${mainError}); backup unusable (${e instanceof Error ? e.message : e})` };
  }
}

export const isNewerBuild = (e: unknown): boolean => e instanceof Error && e.message.includes('newer build');

function fromNewerBuild(storage: StorageLike, key: string): boolean {
  try {
    read(storage, key);
    return false;
  } catch (e) {
    return isNewerBuild(e);
  }
}

/** Keep the save about to be replaced: the backup, before `next` is written over it. */
function keepPrevious(storage: StorageLike, next: SaveFile): void {
  const raw = storage.getItem(SAVE_KEY);
  if (raw === null) return;
  try {
    parseSave(raw);
  } catch (e) {
    // A newer build's save is kept as the backup, so playing an older build never silently destroys
    // newer progress. A damaged one is kept as it is, beside the backup (which may be a good one).
    if (isNewerBuild(e)) return storage.setItem(SAVE_BAK_KEY, raw);
    try {
      storage.setItem(SAVE_DAMAGED_KEY, raw);
    } catch {
      /* no room: it could not be read anyway */
    }
    return;
  }
  // A newer build's save already kept as the backup stays there: this build's own saves never push it
  // out (the first write of an older build moved it there, above). They get a backup of their own.
  const bak = fromNewerBuild(storage, SAVE_BAK_KEY) ? SAVE_BAK2_KEY : SAVE_BAK_KEY;
  // The same progress saved again (a page exit saves as it hides and as it leaves) is no new backup:
  // it would push out the one before it.
  if (storage.getItem(bak) !== null && stateText(JSON.parse(raw) as object) === stateText(next)) return;
  storage.setItem(bak, raw);
}

/** Write a save, keeping the current one (if it is good) as the backup first. */
export function writeSave(save: SaveFile, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    keepPrevious(storage, save);
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false; // storage full or blocked: the game carries on
  }
}

/** The account's cloud save has not been read since this browser first saw the account (QA APP-04). */
export const CLOUD_UNREAD = 'cloud save not read yet';

/**
 * What the title says about a load: the backup was used, or nothing could be. A save from a newer
 * build is said as such (it is kept, not damaged); so is an account save that is kept as a backup.
 */
export function loadNotice(r: LoadResult): string {
  const newer = !!r.error && r.error.includes('newer build');
  if (r.save && r.fromBackup) return newer ? 'Your save is from a newer version of the game; loaded the backup.' : 'Your last save was damaged; loaded the backup.';
  if (r.save || !r.error) return '';
  if (r.error === CLOUD_UNREAD) return "Your hub save couldn't be read yet. If you start a new game, you'll be asked before it replaces a save your account already has.";
  if (r.error.startsWith('hub save')) {
    return newer
      ? 'Your hub save is from a newer version of the game. A new game here replaces it; this browser keeps a copy.'
      : "Your hub save couldn't be read. A new game replaces it; this browser keeps a copy.";
  }
  return newer ? 'Your save is from a newer version of the game; starting fresh.' : "Your save couldn't be loaded; starting fresh.";
}
