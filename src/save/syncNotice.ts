/**
 * What the player is told when the hub account's cloud save is refused for good (QA OW-025,
 * OW-ON-003). The save is still kept in this browser and marked unsynced (hub-sdk
 * `createProgressStore`), so the next visit sends it again; only saying so was missing.
 */

/**
 * Refusals a retry cannot fix (hub-sdk 0.13.0 `isFinal`): the store stops syncing on them.
 * `session_closed` comes only after a sign-out: a session that ran out goes on saving.
 */
const FINAL = new Set(['save_too_large', 'bad_save', 'session_closed']);

export function isFinalRefusal(code: string): boolean {
  return FINAL.has(code);
}

/**
 * The refusal in the player's words: the toast, and the line in the pause menu. `here`: this browser
 * keeps the save. `session_closed` has none here: the SDK says the end of a session (`SyncState.ended`).
 */
export function refusalText(code: string | null, here = true): string {
  const kept = here ? 'Progress is kept on this browser' : "This browser's storage is full or blocked, so progress is not kept here either";
  switch (code) {
    case 'save_too_large':
      return `Your hub save was refused (save too large). ${kept}.`;
    case 'bad_save':
      return `Your hub save was refused (the hub could not read it). ${kept}.`;
    default:
      return `Your hub save could not be sent. ${kept}.`;
  }
}

export interface SyncState {
  owner: 'device' | 'pending' | 'account';
  sync: 'local' | 'syncing' | 'synced' | 'offline' | 'error';
  refusal: string | null;
  /** This browser keeps the save (src/save/slot.ts `safe`); left out, it does. */
  here?: boolean;
  /** The words for a session that has ended (src/hub/link.ts `endedText`). */
  ended?: string;
}

/**
 * Toast once per refusal: when the cloud save turns `error` with a reason not yet said. A refusal
 * that repeats on every autosave (a save that stays too large) is said once, until a sync succeeds
 * or the save changes owner. The end of the hub session is said once too, before anything else, and
 * again when what is true of the progress has changed (it reached the account, or no longer does).
 */
export class SyncNotices {
  private said: string | null = null;
  private saidEnded = '';

  /** The toast to show for this state, or null. */
  next(s: SyncState): string | null {
    if (s.owner === 'account' && s.ended && s.ended !== this.saidEnded) {
      this.saidEnded = s.ended;
      return s.ended;
    }
    if (s.owner !== 'account' || s.sync === 'synced') {
      this.said = null;
      return null;
    }
    // The SDK may say why a moment after the save was refused: `ended` comes then.
    if (s.sync !== 'error' || s.refusal === 'session_closed') return null;
    const code = s.refusal ?? 'error';
    if (code === this.said) return null;
    this.said = code;
    return refusalText(s.refusal, s.here);
  }
}
