import { createProgressStore, hubVisitStarting } from '@metaverse/hub-sdk/progress';
import type { KeyValue, ProgressStore, ProgressSync } from '@metaverse/hub-sdk/core';
import { HUB_GAME_ID } from '../hub/config';
import type { HubLink } from '../hub/link';
import { ACCOUNT_SAVE_MODEL, accountSaveCloudBody, nextAccountSave, unreadBody, type AccountSave } from './accountSave';
import { isFinalRefusal } from './syncNotice';
import * as device from './SaveStore';
import type { SaveFile } from './schema';

/**
 * Whose save the game loads and writes (plan §2.8), as Sproto Shooter keeps its progress
 * (`src/save/progress.js` there):
 * - play without a hub session: this browser's own slot, `sow.save` with its `.bak` (SaveStore.ts);
 * - a hub visit: that hub account's slot, `sow.account@<playerId>` in this browser plus the
 *   account's cloud save (`save.get` / `save.put`), so the save follows the hub login to any device;
 * - while the visit is still signing in: nothing is loaded, and a write waits in memory for the
 *   account (or goes to the browser slot if the visit turns out standalone).
 *
 * A save never crosses owners: one account's save never shows in another, and the browser's save
 * never moves into an account.
 */
export type SlotOwner = 'device' | 'pending' | 'account';
export type SlotSync = ProgressSync;
export type LoadResult = device.LoadResult;

/** Key of the account copies (`${ACCOUNT_KEY}@<playerId>`); the bare key itself is never written. */
export const ACCOUNT_KEY = 'sow.account';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>;

function browserStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export interface SaveSlot {
  owner(): SlotOwner;
  /** The cloud state of an account's save; `local` otherwise. */
  sync(): SlotSync;
  loadSave(): LoadResult;
  writeSave(save: SaveFile): boolean;
  /** A hub visit is starting: hold saves until it settles. */
  hold(): void;
  /** Follow the settled visit: an account's own save, or (null, or no session) the browser's. */
  followHub(link: Pick<HubLink, 'api' | 'bankable' | 'playerId' | 'noteSessionError'> | null): Promise<void>;
  /**
   * Page exit (`pagehide`, Return to Hub): send an unsynced account save once, with `keepalive`
   * (hub-sdk 0.9.0 `flushKeepalive`), until `pageShown` says the page came back from the cache.
   */
  flushOnExit(): boolean;
  pageShown(): void;
  /**
   * The tab was hidden (src/save/exitSave.ts): send an account save to the cloud now, with a normal
   * push (the page is still alive), instead of after the push delay. Nothing outside an account.
   */
  pushNow(): Promise<void>;
  /**
   * The code of the cloud's last refusal that a retry cannot fix (`save_too_large`, `bad_save`,
   * `session_closed`; QA OW-025), until a later sync succeeds. The save is still kept in this
   * browser, marked unsynced, so the next visit sends it again.
   */
  refusal(): string | null;
  /**
   * The account's save moved on past the copy the game in play was loaded from or last wrote:
   * another device or tab played it (hub-sdk 0.13.0 `onRemote`, QA OW-ON-001). Writes are refused
   * until `resolveConflict`, so a stale session never overwrites the newer save unasked.
   */
  conflict(): boolean;
  /**
   * The player's answer. `load`: drop the session in play (the caller reloads from `loadSave`).
   * `keep`: the session in play goes on and its next write replaces the newer save, which is kept
   * in this browser as `sow.account@<playerId>.bak` first.
   */
  resolveConflict(choice: 'load' | 'keep'): void;
  subscribe(fn: () => void): () => void;
}

/** Which copy of an account save this is: its place on the save's line and when it was written. */
function copyId(v: AccountSave): string {
  const kept = unreadBody(v);
  const at = v.save ? v.save.savedAt : typeof kept?.savedAt === 'string' ? kept.savedAt : '';
  return `${v.save ? 's' : v.future ? 'f' : v.damaged ? 'd' : '-'}:${v.seq}:${at}`;
}

export function createSaveSlot(opts: { storage?: StorageLike | null; pushDelayMs?: number; retryDelayMs?: number } = {}): SaveSlot {
  const storage = opts.storage === undefined ? browserStorage() : opts.storage;
  let owner: SlotOwner = 'device';
  let held: SaveFile | null = null;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const fn of listeners) fn();
  };
  let onSyncError: ((err: unknown) => void) | null = null;
  let exitFlushed = false;
  /** The account the slot follows, for its local backup key. */
  let playerId: string | null = null;
  /** Bumped by every hold and every followHub: an attach that outlives its turn changes nothing. */
  let turn = 0;
  /** A save went to this browser's slot since the page loaded (a session plays on it). */
  let deviceWritten = false;
  /** The account copy the game in play was loaded from or last wrote (`copyId`); null before any. */
  let basis: string | null = null;
  /** That copy was overtaken by another device's or tab's (see `conflict`). */
  let stale = false;
  /** The last refusal a retry cannot fix, until a sync succeeds. */
  let refused: string | null = null;

  const kv: KeyValue | null = storage
    ? {
        getItem: (k) => storage.getItem(k),
        setItem: (k, v) => storage.setItem(k, v),
        removeItem: (k) => storage.removeItem?.(k),
      }
    : null;
  const store: ProgressStore<AccountSave> = createProgressStore<AccountSave>({
    key: ACCOUNT_KEY,
    model: ACCOUNT_SAVE_MODEL,
    storage: kv,
    pushDelayMs: opts.pushDelayMs,
    retryDelayMs: opts.retryDelayMs,
    onError: (err) => {
      const code = (err as { code?: unknown })?.code;
      console.warn('[save] cloud save failed:', code ?? err);
      if (typeof code === 'string' && isFinalRefusal(code)) refused = code;
      try {
        onSyncError?.(err);
      } catch {
        /* the store retries on its own */
      }
    },
    // A sync took the cloud's copy over this browser's: another device or tab played on.
    onRemote: (value) => {
      if (owner === 'account' && basis !== null && copyId(value) !== basis) stale = true;
    },
  });
  store.subscribe(() => {
    if (store.sync() === 'synced') refused = null;
    emit();
  });

  /** The game in play is based on a copy the account's save has moved on from. */
  function overtaken(): boolean {
    if (owner !== 'account' || basis === null) return false;
    // Another tab of this browser may have written the account's copy since.
    store.refresh();
    if (copyId(store.get()) !== basis) stale = true;
    return stale;
  }

  function toAccount(save: SaveFile): boolean {
    // Never over a newer copy from another device or tab unasked: the player picks first.
    if (overtaken()) {
      emit();
      return false;
    }
    // A copy this build can't read (a newer build's, or a damaged one) is about to be replaced:
    // keep it in this browser first, so writing over it never destroys it.
    const unread = unreadBody(store.get());
    if (unread && storage && playerId) {
      try {
        storage.setItem(`${ACCOUNT_KEY}@${playerId}.bak`, JSON.stringify(accountSaveCloudBody(store.get())));
      } catch {
        /* blocked storage: the cloud copy is all there is */
      }
    }
    basis = copyId(store.update((current) => nextAccountSave(current, save)));
    // Blocked storage still has the cloud copy, unless the cloud refused it for good.
    return store.persistent() || store.sync() !== 'error';
  }

  return {
    owner: () => owner,
    sync: () => (owner === 'account' ? store.sync() : 'local'),

    loadSave() {
      if (owner === 'device') return device.loadSave(storage);
      if (owner === 'pending') return { save: held, fromBackup: false, error: null };
      const v = store.get();
      // The game reads its save here (the title, Continue): what it plays on from now.
      basis = copyId(v);
      stale = false;
      if (v.future) return { save: null, fromBackup: false, error: 'hub save made by a newer build' };
      if (v.damaged) return { save: null, fromBackup: false, error: 'hub save damaged' };
      return { save: v.save, fromBackup: false, error: null };
    },

    writeSave(save) {
      if (owner === 'device') {
        deviceWritten = true;
        return device.writeSave(save, storage);
      }
      if (owner === 'pending') {
        held = save;
        return true;
      }
      return toAccount(save);
    },

    hold() {
      if (owner !== 'device') return;
      turn++;
      owner = 'pending';
      held = null;
      emit();
    },

    async followHub(link) {
      const mine = ++turn;
      basis = null;
      stale = false;
      refused = null;
      const api = link?.api;
      // A session already playing on this browser's save keeps it: a hub session that turns up
      // later never takes the save over mid-session.
      const free = owner !== 'device' || !deviceWritten;
      if (free && link && link.bankable && link.playerId && api?.loadSave && api.writeSave) {
        onSyncError = (err) => link.noteSessionError(err);
        try {
          await store.attach({ loadSave: () => api.loadSave!(), writeSave: (d, o) => api.writeSave!(d, o) }, link.playerId);
          if (mine !== turn) {
            // Given up on while it signed in (the save went to this browser meanwhile): too late.
            if (owner !== 'account') store.release();
            return;
          }
          playerId = link.playerId;
          owner = 'account';
          if (held) toAccount(held);
          held = null;
          emit();
          return;
        } catch (err) {
          console.warn('[save] could not attach the hub account:', err);
          if (mine !== turn) return;
        }
      }
      onSyncError = null;
      const wasHeld = held;
      owner = 'device';
      held = null;
      if (wasHeld) device.writeSave(wasHeld, storage);
      emit();
    },

    flushOnExit() {
      if (exitFlushed || owner !== 'account') return false;
      exitFlushed = true;
      return store.flushKeepalive();
    },

    pageShown() {
      exitFlushed = false;
    },

    pushNow() {
      if (owner !== 'account') return Promise.resolve();
      // A failed push is the store's to retry (and onError's to report).
      return store.flush().catch(() => {});
    },

    refusal: () => (owner === 'account' ? refused : null),

    conflict: () => owner === 'account' && stale,

    resolveConflict(choice) {
      if (!stale) return;
      stale = false;
      if (choice === 'load') {
        // The caller reloads from loadSave, which takes the newer copy as the new basis.
        basis = null;
      } else {
        const newer = store.get();
        if (storage && playerId) {
          try {
            storage.setItem(`${ACCOUNT_KEY}@${playerId}.bak`, JSON.stringify(accountSaveCloudBody(newer)));
          } catch {
            /* blocked storage: the player chose to replace it */
          }
        }
        basis = copyId(newer);
      }
      emit();
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/** This page's save slot. */
export const saveSlot: SaveSlot = createSaveSlot();

/** Load from whoever owns the save now (App's title and Continue). */
export function loadSave(): LoadResult {
  return saveSlot.loadSave();
}

/** Write to whoever owns the save now (App's autosave). */
export function writeSave(save: SaveFile): boolean {
  return saveSlot.writeSave(save);
}

/**
 * Boot, before the title reads a save: with a portal ticket in the address or a hub session cached
 * in this tab, hold the save until the visit settles, so the title never offers the browser's save
 * (or a New game over it) to someone who came from the hub.
 */
export function holdForHubVisit(slot: SaveSlot = saveSlot, hash?: string): boolean {
  let starting: boolean;
  try {
    starting = hubVisitStarting(HUB_GAME_ID, hash);
  } catch {
    starting = false;
  }
  if (starting) slot.hold();
  return starting;
}
