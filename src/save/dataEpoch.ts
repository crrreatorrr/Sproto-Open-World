/**
 * A one-time wipe of the game's local data. When the build's epoch moves on, everything this game keeps
 * in localStorage (the save and its backup, every hub account's copy, settings and controls) is deleted
 * once, so every player starts a fresh account. The classes epoch made everyone pick a class.
 *
 * An epoch clears this browser only. A hub account's cloud save is not touched: it comes back at the
 * next hub visit, as it would on a new device. To retire cloud saves too, raise DATA_EPOCH_SCHEMA and
 * have the account save (src/save/accountSave.ts) read an older one as no save, as the disk file does.
 */
export const DATA_EPOCH_KEY = 'sow.epoch';
export const DATA_EPOCH = 'classes-1';
/**
 * The first save schema of this epoch. An older save belongs to the data the epoch wiped: local
 * save mode's disk file (src/save/DiskSave.ts) ignores one, so it can't bring a wiped save back.
 */
export const DATA_EPOCH_SCHEMA = 5;
/** Every key the game owns starts with this: `sow.save`, `sow.account@<playerId>` and its `:unsynced` and `.bak`, … */
export const GAME_KEY_PREFIX = 'sow.';
/** The game's fixed keys (the account copies are per player, so they are found by GAME_KEY_PREFIX). */
export const GAME_KEYS = ['sow.save', 'sow.save.bak', 'sow.settings', 'sow.controls'] as const;

/** The fixed keys, and every other key under the game's prefix but the epoch's own. */
function gameKeys(storage: Storage): Set<string> {
  const keys = new Set<string>(GAME_KEYS);
  const n = typeof storage.length === 'number' && typeof storage.key === 'function' ? storage.length : 0;
  for (let i = 0; i < n; i++) {
    const key = storage.key(i);
    if (key !== null && key.startsWith(GAME_KEY_PREFIX) && key !== DATA_EPOCH_KEY) keys.add(key);
  }
  return keys;
}

/** Wipe the game's data if this browser's epoch is older than the build's. Returns true when it did. */
export function enterDataEpoch(given?: Storage | null): boolean {
  try {
    // Read the global inside the try: with site data blocked the getter itself throws.
    const storage = given === undefined ? globalThis.localStorage : given;
    if (!storage || storage.getItem(DATA_EPOCH_KEY) === DATA_EPOCH) return false;
    // Collected first: removing keys while walking key(i) would skip some.
    for (const key of gameKeys(storage)) storage.removeItem(key);
    storage.setItem(DATA_EPOCH_KEY, DATA_EPOCH);
    return true;
  } catch {
    // Blocked storage: nothing was kept anyway.
    return false;
  }
}
