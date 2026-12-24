import type { StorageLike } from './keptCopies';
import { SAVE_KEY } from './schema';

/** Set once the player was told. Under the game's prefix, so a new data epoch forgets it with the save. */
const TOLD_KEY = 'sow.device-note';

export const DEVICE_STAYS = "You are signed in, and this is your account's game. The game you played on this device before stays on this device. It is not part of your account.";

/**
 * What the title says after the first sign-in in a browser that has a game of its own: that game is
 * not in the account, and not lost. Once per browser; '' when there is nothing to say. It only looks
 * whether `sow.save` is there and never writes it.
 */
export function deviceStaysOnce(given?: StorageLike | null): string {
  try {
    // Read the global inside the try: with site data blocked the getter itself throws.
    const storage = given === undefined ? globalThis.localStorage : given;
    if (!storage || storage.getItem(SAVE_KEY) === null || storage.getItem(TOLD_KEY) !== null) return '';
    storage.setItem(TOLD_KEY, '1');
    return DEVICE_STAYS;
  } catch {
    // Blocked or full: it would come back on every visit.
    return '';
  }
}
