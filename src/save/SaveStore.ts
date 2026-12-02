import { SaveError, migrate } from './migrations';
import { SAVE_BAK_KEY, SAVE_KEY, type SaveFile } from './schema';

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
  const raw = storage.getItem(key);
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
    if (!hadMain) return { save: null, fromBackup: false, error: null };
    return { save: null, fromBackup: false, error: `save damaged (${mainError}); backup unusable (${e instanceof Error ? e.message : e})` };
  }
}

function fromNewerBuild(storage: StorageLike, key: string): boolean {
  try {
    read(storage, key);
    return false;
  } catch (e) {
    return e instanceof Error && e.message.includes('newer build');
  }
}

/** Write a save, keeping the current one (if it is good) as the backup first. */
export function writeSave(save: SaveFile, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    try {
      read(storage, SAVE_KEY);
      // A newer build's save already kept as the backup stays there: this build's own saves never
      // push it out (the first write of an older build moved it there, below).
      if (!fromNewerBuild(storage, SAVE_BAK_KEY)) storage.setItem(SAVE_BAK_KEY, storage.getItem(SAVE_KEY)!);
    } catch (e) {
      // No good save to keep as a backup (or none yet). One from a newer build is kept anyway,
      // so playing an older build never silently destroys newer progress.
      if (e instanceof Error && e.message.includes('newer build')) storage.setItem(SAVE_BAK_KEY, storage.getItem(SAVE_KEY)!);
    }
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false; // storage full or blocked: the game carries on
  }
}

/**
 * What the title says about a load: the backup was used, or nothing could be. A save from a newer
 * build is said as such (it is kept, not damaged); so is an account save that is kept as a backup.
 */
export function loadNotice(r: LoadResult): string {
  const newer = !!r.error && r.error.includes('newer build');
  if (r.save && r.fromBackup) return newer ? 'Your save is from a newer version of the game; loaded the backup.' : 'Your last save was damaged; loaded the backup.';
  if (r.save || !r.error) return '';
  if (r.error.startsWith('hub save')) {
    return newer
      ? 'Your hub save is from a newer version of the game. A new game here replaces it; this browser keeps a copy.'
      : "Your hub save couldn't be read. A new game replaces it; this browser keeps a copy.";
  }
  return newer ? 'Your save is from a newer version of the game; starting fresh.' : "Your save couldn't be loaded; starting fresh.";
}
