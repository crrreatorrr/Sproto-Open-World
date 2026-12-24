import { createProgressStore, hubVisitStarting } from '@metaverse/hub-sdk/progress';
import type { KeyValue, ProgressStore, ProgressSync } from '@metaverse/hub-sdk/core';
import { HUB_GAME_ID } from '../hub/config';
import type { HubLink } from '../hub/link';
import type { ProgressSafe } from '../hub/sdkNext';
import { ACCOUNT_SAVE_MODEL, accountSaveCloudBody, copyId, mergeAccountSave, nextAccountSave, normalizeAccountSave, standing, unreadBody, type AccountSave } from './accountSave';
import { dropSettled, putCopy, readCopies, removeCopy, stateText, type KeptCopy, type StorageLike } from './keptCopies';
import { migrate } from './migrations';
import { isFinalRefusal } from './syncNotice';
import * as device from './SaveStore';
import { SAVE_KEY, SAVE_OTHER_KEY, type SaveFile } from './schema';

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
 *
 * Nor does a copy silently replace progress it has not seen (QA APP-01, APP-02, APP-04, APP-05). The
 * browser's save is compared, before each write, with the text this page loaded or last wrote; an
 * account's copy says which browsers wrote it (`by`, accountSave.ts). Where two were played apart the
 * player picks (`conflict`), and what could not be asked about is kept aside (`kept`, keptCopies.ts).
 */
export type SlotOwner = 'device' | 'pending' | 'account';
export type SlotSync = ProgressSync;
export type LoadResult = device.LoadResult;

/** Key of the account copies (`${ACCOUNT_KEY}@<playerId>`); the bare key itself is never written. */
export const ACCOUNT_KEY = 'sow.account';

/** This browser's own id on the account copies it writes (`AccountSave.by`). */
const WRITER_KEY = 'sow.writer';

const randomId = (): string => Math.random().toString(36).slice(2, 12);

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
   * The save moved on past the copy the game in play was loaded from or last wrote: another tab, or
   * for an account another device, played it (hub-sdk 0.13.0 `onRemote`, QA OW-ON-001, APP-01). Writes are refused
   * until `resolveConflict`, so a stale session never overwrites the newer save unasked.
   */
  conflict(): boolean;
  /** The conflict, looked for now: for a caller about to load the save again over a session. */
  checkConflict(): boolean;
  /**
   * The player's answer. `load`: drop the session in play (the caller reloads from `loadSave`).
   * `keep`: the session in play goes on and its next write replaces the newer save, which is kept
   * in this browser first (`sow.account@<playerId>.bak`, or a kept copy of the browser's own save).
   */
  resolveConflict(choice: 'load' | 'keep'): void;
  /**
   * The session in play can't be written (`conflict`): keep what it holds beside the save. `ask`: the
   * page may be leaving with nobody to ask, so the next title does; false when the player dropped it.
   * Nothing is kept of a session with no progress since it last loaded or saved.
   */
  keepAside(save: SaveFile, ask?: boolean): void;
  /** Progress kept aside that the player has not been asked about yet. */
  kept(): SaveFile | null;
  /**
   * The player's answer about `kept`, at the title: go on with it (stamped `savedAt`), or with the
   * save as it is. The other one stays in this browser. False when it could not be written.
   */
  resolveKept(useKept: boolean, savedAt: string): boolean;
  /** A `storage` event: another tab wrote `key` (null: storage was cleared). */
  storedElsewhere(key: string | null): void;
  /** Whether this browser keeps anything at all (QA APP-11). */
  storable(): boolean;
  /** Where the latest progress is safe: the last write to this browser went in, and nothing keeps it from the cloud. */
  safe(): ProgressSafe;
  subscribe(fn: () => void): () => void;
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
  /** The account's login still takes saves: a sign-out elsewhere ends that before any save is refused. */
  let reachesCloud = (): boolean => true;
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
  /** The browser save's text this page loaded or last wrote; null when there was none, undefined before any. */
  let deviceBasis: string | null | undefined;
  /** What the session in play last loaded or wrote (`stateText`): more than this is its own progress. */
  let sessionState: string | null = null;
  /** This session's id among the kept copies: it keeps one, however often it is told to. */
  let session = randomId();
  /** The session in play wrote the account's copy in this browser. */
  let sessionWrote = false;
  /** This account's cloud save was read, or found missing, at least once in this visit. */
  let cloudRead = false;
  /** A copy that found no room in the storage: asked about in this visit all the same. */
  let unstored: KeptCopy | null = null;
  let canStore: boolean | null = null;
  /** Whether the last write to the browser's own save went in; null before any. */
  let deviceKept: boolean | null = null;
  /**
   * A send to the cloud failed, and none has arrived since. The store's `syncing` cannot say so: it
   * stands for the first try and for each repeat of a failed one.
   */
  let cloudFailed = false;
  /** Writes made while the storage refuses them must not pass for this browser's stored ones. */
  const pageWriter = randomId();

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
    const now = store.sync();
    if (now === 'synced') refused = null;
    if (now !== 'syncing') cloudFailed = now === 'offline' || now === 'error';
    emit();
  });

  const text = (key: string): string | null => {
    try {
      return storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const otherKey = () => (owner === 'account' ? `${ACCOUNT_KEY}@${playerId}.other` : SAVE_OTHER_KEY);

  /** This browser's id, made once. */
  function writer(): string {
    if (!store.persistent()) return pageWriter;
    const id = text(WRITER_KEY);
    if (id && id.length <= 32) return id;
    try {
      storage?.setItem(WRITER_KEY, pageWriter);
    } catch {
      /* the page's own id does */
    }
    return pageWriter;
  }

  function keepCopy(key: string, copy: KeptCopy): void {
    if (putCopy(storage, key, copy)) return;
    console.warn('[save] no room to keep a copy aside');
    if (copy.ask) unstored = copy;
  }

  /** Another tab wrote the browser's save since this page loaded or wrote it. */
  function deviceMoved(): boolean {
    if (deviceBasis === undefined) return false;
    const raw = text(SAVE_KEY);
    // Nothing there (erased, or unreadable storage) is nothing to lose.
    if (raw === null || raw === deviceBasis) return false;
    try {
      // Saved again with no more progress in it: a tab that only looked.
      if (sessionState === null || stateText(device.parseSave(raw)) !== sessionState) return true;
    } catch (e) {
      // A newer build's save is progress; a damaged one is kept by the write itself.
      return device.isNewerBuild(e);
    }
    deviceBasis = raw;
    return false;
  }

  /**
   * The cloud's copy as the store may merge it. The store's own rule (the higher `seq` wins) holds only
   * between copies of one line, so what each was played on from is looked at first: the one that should
   * win gets the higher `seq`, and when the two were played apart the cloud's wins and this browser's
   * is kept for the player to choose.
   */
  function reconcile(id: string, data: Record<string, unknown> | null): Record<string, unknown> | null {
    cloudRead = true;
    const theirs = normalizeAccountSave(data);
    let local: unknown = null;
    try {
      local = JSON.parse(text(`${ACCOUNT_KEY}@${id}`) ?? 'null');
    } catch {
      /* unreadable: the store's own copy is all there is */
    }
    const ours = mergeAccountSave(normalizeAccountSave(local), store.get());
    if (copyId(ours) === '-' || copyId(theirs) === '-') return data;
    // Any copy that can be read wins over a damaged one (accountSave.ts).
    if (theirs.damaged && !ours.damaged) return data;
    const unsynced = text(`${ACCOUNT_KEY}@${id}:unsynced`) === '1' || (!store.persistent() && sessionWrote);
    const at = standing(ours, theirs, unsynced);
    if (at === 'same') return { ...data, seq: Math.max(theirs.seq, ours.seq) };
    if (at === 'ahead') return { ...data, seq: Math.min(theirs.seq, ours.seq - 1) };
    const body = ours.save ?? unreadBody(ours);
    if (at === 'split' && body) {
      const mine = sessionWrote && copyId(ours) === basis;
      keepCopy(`${ACCOUNT_KEY}@${id}.other`, { id: mine ? session : randomId(), ask: true, save: body as unknown as Record<string, unknown> });
    }
    return { ...data, seq: Math.max(theirs.seq, ours.seq + 1) };
  }

  /** The game in play is based on a copy the save has moved on from. */
  function overtaken(): boolean {
    if (owner === 'device') {
      if (deviceMoved()) stale = true;
      return stale;
    }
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
    const state = stateText(save);
    // The same progress saved again (a page exit) is no write of its own: the cloud may never hear of it.
    const by = state === sessionState && sessionWrote ? undefined : writer();
    basis = copyId(store.update((current) => nextAccountSave(current, save, by)));
    sessionState = state;
    sessionWrote = true;
    // Blocked storage still has the cloud copy, unless the cloud refused it for good or the account signed out.
    return store.persistent() || (reachesCloud() && store.sync() !== 'error');
  }

  /** The kept copy to ask about, as this build reads it; one the save already holds needs no question. */
  function pendingCopy(): { id: string; save: SaveFile } | null {
    if (owner === 'pending') return null;
    const all = [...(unstored ? [unstored] : []), ...readCopies(storage, otherKey())];
    for (const c of all) {
      if (!c.ask) continue;
      try {
        const save = migrate(c.save);
        if (stateText(save) !== sessionState) return { id: c.id, save };
        removeCopy(storage, otherKey(), c.id);
        if (unstored?.id === c.id) unstored = null;
      } catch {
        /* a newer build's: left for it */
      }
    }
    return null;
  }

  const slot: SaveSlot = {
    owner: () => owner,
    sync: () => (owner === 'account' ? store.sync() : 'local'),

    loadSave() {
      if (owner === 'pending') return { save: held, fromBackup: false, error: null };
      // The game reads its save here (the title, Continue): what it plays on from now.
      stale = false;
      sessionWrote = false;
      session = randomId();
      if (owner === 'device') {
        deviceBasis = text(SAVE_KEY);
        const r = device.loadSave(storage);
        sessionState = r.save && stateText(r.save);
        return r;
      }
      basis = null;
      // Another tab of this browser may have written the account's copy since.
      store.refresh();
      const v = store.get();
      basis = copyId(v);
      sessionState = v.save && stateText(v.save);
      if (v.future) return { save: null, fromBackup: false, error: 'hub save made by a newer build' };
      if (v.damaged) return { save: null, fromBackup: false, error: 'hub save damaged' };
      return { save: v.save, fromBackup: false, error: v.save || cloudRead ? null : device.CLOUD_UNREAD };
    },

    writeSave(save) {
      if (owner === 'device') {
        deviceWritten = true;
        // Never over a newer save from another tab unasked: the player picks first.
        if (overtaken()) {
          emit();
          return false;
        }
        const ok = device.writeSave(save, storage) || (dropSettled(storage, SAVE_OTHER_KEY) && device.writeSave(save, storage));
        if (ok) {
          deviceBasis = text(SAVE_KEY);
          sessionState = stateText(save);
        }
        const { here } = slot.safe();
        deviceKept = ok;
        if (here !== ok) emit();
        return ok;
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
      cloudRead = false;
      unstored = null;
      const api = link?.api;
      // A session already playing on this browser's save keeps it: a hub session that turns up
      // later never takes the save over mid-session.
      const free = owner !== 'device' || !deviceWritten;
      if (free && link && link.bankable && link.playerId && api?.loadSave && api.writeSave) {
        onSyncError = (err) => link.noteSessionError(err);
        reachesCloud = () => link.bankable;
        try {
          const id = link.playerId;
          await store.attach({
            loadSave: async () => {
              const r = await api.loadSave!();
              return mine === turn ? { ...r, data: reconcile(id, r.data) } : r;
            },
            writeSave: async (d, o) => {
              try {
                return await api.writeSave!(d, o);
              } catch (err) {
                // Another device wrote since the read: the refusal brings its copy, which the store merges.
                const refusal = err as { code?: unknown; details?: { data?: unknown } } | null;
                const theirs = refusal?.code === 'save_conflict' && refusal.details?.data;
                if (theirs && typeof theirs === 'object' && mine === turn) refusal.details = { ...refusal.details, data: reconcile(id, theirs as Record<string, unknown>) };
                throw err;
              }
            },
            // Leaving for the hub: the store sends its last save while the session is still open (hub-sdk 0.16.0).
            onBeforeExit: (fn) => api.onBeforeExit?.(fn) ?? (() => {}),
          }, id);
          if (mine !== turn) {
            // Given up on while it signed in (the save went to this browser meanwhile): too late.
            if (owner !== 'account') store.release();
            return;
          }
          playerId = link.playerId;
          owner = 'account';
          // Saved before the account's save was known: beside it, never over it.
          if (held && copyId(store.get()) !== '-') keepCopy(otherKey(), { id: randomId(), ask: true, save: held as unknown as Record<string, unknown> });
          else if (held) toAccount(held);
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
      if (wasHeld && text(SAVE_KEY) !== null) keepCopy(otherKey(), { id: randomId(), ask: true, save: wasHeld as unknown as Record<string, unknown> });
      else if (wasHeld) device.writeSave(wasHeld, storage);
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

    conflict: () => owner !== 'pending' && stale,

    checkConflict: () => overtaken(),

    resolveConflict(choice) {
      if (!stale) return;
      stale = false;
      // What it writes next goes over the newer save: a write of its own, whatever it holds.
      sessionState = null;
      sessionWrote = false;
      if (choice === 'load') {
        // The caller reloads from loadSave, which takes the newer copy as the new basis.
        basis = null;
      } else if (owner === 'device') {
        const raw = text(SAVE_KEY);
        try {
          keepCopy(SAVE_OTHER_KEY, { id: randomId(), ask: false, save: device.parseSave(raw) as unknown as Record<string, unknown> });
        } catch {
          /* gone, or one this build can't read: the write itself keeps that (SaveStore.ts) */
        }
        deviceBasis = raw;
        removeCopy(storage, SAVE_OTHER_KEY, session);
        if (unstored?.id === session) unstored = null;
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
        removeCopy(storage, otherKey(), session);
        if (unstored?.id === session) unstored = null;
      }
      emit();
    },

    keepAside(save, ask = true) {
      if (owner === 'pending') return;
      const again = unstored?.id === session || readCopies(storage, otherKey()).some((c) => c.id === session);
      if (stateText(save) === sessionState && !again) return;
      if (unstored?.id === session) unstored = null;
      keepCopy(otherKey(), { id: session, ask, save: save as unknown as Record<string, unknown> });
    },

    kept: () => pendingCopy()?.save ?? null,

    resolveKept(useKept, savedAt) {
      const c = pendingCopy();
      if (!c) return true;
      const key = otherKey();
      if (useKept) {
        // The save it replaces stays in this browser (for an account as `.bak`).
        if (owner === 'account') {
          try {
            storage?.setItem(`${ACCOUNT_KEY}@${playerId}.bak`, JSON.stringify(accountSaveCloudBody(store.get())));
          } catch {
            /* blocked storage: the player chose to replace it */
          }
        } else {
          try {
            keepCopy(key, { id: randomId(), ask: false, save: device.parseSave(text(SAVE_KEY)) as unknown as Record<string, unknown> });
          } catch {
            /* nothing this build can read there */
          }
        }
        if (!slot.writeSave({ ...c.save, savedAt })) return false;
        removeCopy(storage, key, c.id);
      } else putCopy(storage, key, { id: c.id, ask: false, save: c.save as unknown as Record<string, unknown> });
      if (unstored?.id === c.id) unstored = null;
      return true;
    },

    storedElsewhere(key) {
      const mine = owner === 'device' ? key === null || key === SAVE_KEY : owner === 'account' && store.watches(key);
      // The account's store tells its listeners itself, before the check below is done.
      if (mine && !stale && overtaken()) emit();
    },

    storable() {
      if (canStore !== null) return canStore;
      try {
        storage!.setItem('sow.probe', '1');
        storage!.removeItem?.('sow.probe');
        canStore = true;
      } catch {
        canStore = false;
      }
      return canStore;
    },

    safe() {
      // How the last write went says more than a probe does.
      const here = owner === 'account' ? store.persistent() && (sessionWrote || slot.storable()) : (deviceKept ?? slot.storable());
      return { here, cloud: owner === 'account' && !cloudFailed };
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return slot;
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
