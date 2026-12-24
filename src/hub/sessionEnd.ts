import { SESSION_ENDED_TEXT, type HubSessionState } from '@metaverse/hub-sdk/core';

export type HubSessionEnd = Extract<HubSessionState, { status: 'ended' }>;

/** Where the player's progress is safe (src/save/slot.ts `safe`): what may be said when the session ends goes by it. */
export interface ProgressSafe {
  /** This browser has it: its storage works, and the last write went in. */
  here: boolean;
  /** Nothing keeps it from the account's cloud save: no send has failed since the last one that arrived. */
  cloud: boolean;
}

/** This game's own words where none of the SDK's would be true: they all say that the progress is saved somewhere. */
export const ENDED_NOT_IN_ACCOUNT = 'Your hub session has ended. Your latest progress is on this browser and not in your account yet. Sign in again to keep earning rewards.';
export const ENDED_KEPT_NOWHERE = 'Your hub session has ended, and this browser keeps no progress: what you play now is lost when you leave. After you sign in again, your progress is saved.';

/**
 * The words for an ended session, and the one place that picks them: the toast, the title and the pause
 * menu all show these. `savesContinue` says that later saves go on, not that the last one arrived, and
 * the SDK's `device` that this browser keeps it, which one with full or blocked storage does not. So they
 * go by where the progress is `safe` now.
 */
export function sessionEndedText(state: HubSessionEnd, safe: ProgressSafe): string {
  if (state.savesContinue && safe.cloud) return SESSION_ENDED_TEXT.saved;
  if (!safe.here) return ENDED_KEPT_NOWHERE;
  if (state.savesContinue) return ENDED_NOT_IN_ACCOUNT;
  return state.atLoad ? SESSION_ENDED_TEXT.loaded : SESSION_ENDED_TEXT.device;
}
