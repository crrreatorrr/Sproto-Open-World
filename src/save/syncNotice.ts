/**
 * What the player is told when the hub account's cloud save is refused for good (QA OW-025,
 * OW-ON-003). The save is still kept in this browser and marked unsynced (hub-sdk
 * `createProgressStore`), so the next visit sends it again; only saying so was missing.
 */

/** Refusals a retry cannot fix (hub-sdk 0.13.0 `isFinal`): the store stops syncing on them. */
const FINAL = new Set(['save_too_large', 'bad_save', 'session_closed']);

export function isFinalRefusal(code: string): boolean {
  return FINAL.has(code);
}

/** The refusal in the player's words: the toast, and the line in the pause menu. */
export function refusalText(code: string | null): string {
  switch (code) {
    case 'session_closed':
      return 'This hub visit ended, so your save no longer reaches the cloud. Progress is kept on this browser; re-enter from the hub to keep saving to your account.';
    case 'save_too_large':
      return 'Your hub save was refused (save too large). Progress is kept on this browser.';
    case 'bad_save':
      return 'Your hub save was refused (the hub could not read it). Progress is kept on this browser.';
    default:
      return 'Your hub save could not be sent. Progress is kept on this browser.';
  }
}

export interface SyncState {
  owner: 'device' | 'pending' | 'account';
  sync: 'local' | 'syncing' | 'synced' | 'offline' | 'error';
  refusal: string | null;
}

/**
 * Toast once per refusal: when the cloud save turns `error` with a reason not yet said. A refusal
 * that repeats on every autosave (a save that stays too large) is said once, until a sync succeeds
 * or the save changes owner.
 */
export class SyncNotices {
  private said: string | null = null;

  /** The toast to show for this state, or null. */
  next(s: SyncState): string | null {
    if (s.owner !== 'account' || s.sync === 'synced') {
      this.said = null;
      return null;
    }
    if (s.sync !== 'error') return null;
    const code = s.refusal ?? 'error';
    if (code === this.said) return null;
    this.said = code;
    return refusalText(s.refusal);
  }
}
