/**
 * What hub SDK 0.17.0 adds for one login in every game, as far as this game uses it: signing in from
 * the game, how a session ended, the item for a reached goal, and what a hub can do. The vendored
 * 0.16.1 has none of it, so every member is optional here and callers check for it: without it there is
 * no Sign in, no reward, nobody else in the world, and the texts of before. Once 0.17.0 is vendored, the SDK's own types can replace these.
 *
 * Read the module as `sdk.name` only. Passing the namespace on would keep the whole SDK in the build.
 */
import * as sdk from '@metaverse/hub-sdk/core';
import type { HubSdk } from '@metaverse/hub-sdk/core';
import type { HUB_GAME_ID } from './config';

type Game = typeof HUB_GAME_ID;

export type HubSessionState =
  | { status: 'none' }
  | { status: 'live' }
  /**
   * `savesContinue`: the cloud save still works, only earning stopped. False after a sign-out.
   * `atLoad`: it was over before this page loaded, so the page plays this device's own save.
   */
  | { status: 'ended'; savesContinue: boolean; atLoad?: boolean };

export type HubSessionEnd = Extract<HubSessionState, { status: 'ended' }>;

/** Where the player's progress is safe (src/save/slot.ts `safe`): what may be said when the session ends goes by it. */
export interface ProgressSafe {
  /** This browser has it: its storage works, and the last write went in. */
  here: boolean;
  /** Nothing keeps it from the account's cloud save: no send has failed since the last one that arrived. */
  cloud: boolean;
}

/** `init`'s answer, with what 0.17.0 adds to it. */
export type HubInit = Awaited<ReturnType<HubSdk['init']>> & {
  account?: { guest?: boolean };
  /** The items this account had as the page loaded. Empty: the hub could not read them. */
  items?: readonly string[];
  /** Those of `items` that are new: the SDK sent a waiting report while the page loaded. Not in its first previews. */
  newItems?: readonly string[];
};

/** The members of the SDK itself. */
export interface HubSdkNext {
  signIn?(gameId: Game, back?: { search?: string; hash?: string }): void;
  sessionState?(): HubSessionState;
  onSessionState?(listener: (state: HubSessionState) => void): () => void;
  getInventory?(): Promise<{ items: readonly { id: string }[] }>;
  /** What the hub of this session can do. False without a live session. */
  supports?(feature: string): boolean;
}

interface CoreNext {
  beginHubVisit?(gameId: Game, env: { hubUrl: string }): unknown;
  /** `loaded` is the last one the SDK got: its first previews have only the other two. */
  SESSION_ENDED_TEXT?: Readonly<Record<'saved' | 'device', string> & { loaded?: string }>;
}

/**
 * The SDK looks at how this page load began, and puts back the address a sign-in left from. Call it
 * before anything reads the address. With an SDK that cannot, nothing happens.
 */
export function beginVisit(gameId: Game, hubUrl: string): void {
  (sdk as unknown as CoreNext).beginHubVisit?.(gameId, { hubUrl });
}

/** Whether a player can sign in from this game and come back to it. */
export function canSignInHere(api: HubSdkNext): boolean {
  return typeof (sdk as unknown as CoreNext).beginHubVisit === 'function' && typeof api.signIn === 'function';
}

/** This game's own words where none of the SDK's would be true: they all say that the progress is saved somewhere. */
export const ENDED_NOT_IN_ACCOUNT = 'Your hub session has ended. Your latest progress is on this browser and not in your account yet. Sign in again to keep earning rewards.';
export const ENDED_KEPT_NOWHERE = 'Your hub session has ended, and this browser keeps no progress: what you play now is lost when you leave. After you sign in again, your progress is saved.';

/**
 * The words for an ended session ('' with an SDK that has none), and the one place that picks them: the
 * toast, the title and the pause menu all show these. `savesContinue` says that later saves go on, not
 * that the last one arrived, and `device` that this browser keeps it, which one with full or blocked
 * storage does not. So they go by where the progress is `safe` now.
 */
export function sessionEndedText(state: HubSessionEnd, safe: ProgressSafe): string {
  const text = (sdk as unknown as CoreNext).SESSION_ENDED_TEXT;
  if (!text) return '';
  if (state.savesContinue && safe.cloud) return text.saved;
  if (!safe.here) return ENDED_KEPT_NOWHERE;
  if (state.savesContinue) return ENDED_NOT_IN_ACCOUNT;
  return (state.atLoad && text.loaded) || text.device;
}

/** An item the hub confirmed, with the SDK's line about it: "You earned X. Use it in ...". */
export interface EarnedItem {
  text: string;
}

/** The SDK's goals. They live in its `/inventory` entry, with the names of 0.17.0. */
export interface GoalCalls {
  reportGoal(api: object, init: HubInit, goal: 'openworld.boss_defeated'): Promise<string[]>;
  announceEarned(api: object, init: HubInit, show: (item: EarnedItem) => void, granted: readonly string[]): Promise<void>;
}

/** Empty with 0.16.1, which has no such file: a plain import of the entry would not build there. */
const inventoryEntry = import.meta.glob<GoalCalls>('../../vendor/hub-sdk/dist/entry/inventory.js');

/** The SDK's goals, in a chunk of their own; null with an SDK that has none. */
export async function loadGoals(): Promise<GoalCalls | null> {
  const [load] = Object.values(inventoryEntry);
  return load ? load() : null;
}
