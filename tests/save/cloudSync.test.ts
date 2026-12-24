import fs from 'node:fs';
import path from 'node:path';
import { HubSdkError } from '@metaverse/hub-sdk/core';
import { describe, expect, it, vi } from 'vitest';
import type { HubApi, HubLink } from '../../src/hub/link';
import { accountSaveCloudBody, normalizeAccountSave, type AccountSave } from '../../src/save/accountSave';
import { ACCOUNT_KEY, createSaveSlot } from '../../src/save/slot';
import { SyncNotices, refusalText } from '../../src/save/syncNotice';
import { SAVE_SCHEMA, type SaveFile } from '../../src/save/schema';

/**
 * The account's cloud save against hub-sdk 0.13.0 and a hub with compare-and-set saves:
 * - a refusal a retry cannot fix is said, and the save stays queued for the next visit (QA OW-025);
 * - a session whose save was played on from another device or tab never writes over it unasked
 *   (QA OW-024 / OW-ON-001, the SDK's `onRemote`).
 */

class FakeStorage {
  readonly data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.has(k) ? this.data.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, String(v));
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

const fixture = (): SaveFile => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', `save-v${SAVE_SCHEMA}.json`), 'utf8'));
let clock = Date.parse('2026-12-08T10:00:00.000Z');
/** A save with these Sprouts, written a second after the last one. */
const saveWith = (sprouts: number): SaveFile => ({ ...fixture(), savedAt: new Date((clock += 1000)).toISOString(), player: { ...fixture().player, sprouts } });
const copy = (seq: number, sprouts: number): AccountSave => ({ seq, save: saveWith(sprouts) });

/**
 * One hub account's cloud save as the 0.13.0 server keeps it: a version per write, and a write
 * naming an older version (`ifVersion`) refused with `save_conflict` and the current copy.
 */
function versionedCloud() {
  const cloud = {
    data: null as Record<string, unknown> | null,
    version: 0,
    puts: 0,
    refuse: null as string | null,
  };
  const current = () => ({ data: cloud.data, updatedAt: cloud.data ? cloud.version : 0, ...(cloud.data ? { version: `v${cloud.version}` } : {}) });
  const api: HubApi = {
    init: () => Promise.resolve({} as never),
    exit: () => {},
    getSession: () => null,
    loadSave: () => Promise.resolve(JSON.parse(JSON.stringify(current()))),
    writeSave: (data, opts) => {
      if (cloud.refuse) return Promise.reject(new HubSdkError(cloud.refuse, `refused: ${cloud.refuse}`, 400));
      const have = cloud.data ? `v${cloud.version}` : '';
      if (opts?.ifVersion !== undefined && opts.ifVersion !== have) {
        return Promise.reject(new HubSdkError('save_conflict', 'the save changed', 409, undefined, undefined, undefined, JSON.parse(JSON.stringify(current()))));
      }
      cloud.data = JSON.parse(JSON.stringify(data));
      cloud.version += 1;
      cloud.puts += 1;
      return Promise.resolve(JSON.parse(JSON.stringify(current())));
    },
  };
  return { cloud, api };
}

const account = (api: HubApi, playerId = 'player-1') =>
  ({ api, bankable: true, playerId, noteSessionError: vi.fn(() => false) }) as unknown as HubLink;
const sproutsIn = (cloud: { data: Record<string, unknown> | null }) => normalizeAccountSave(cloud.data).save?.player.sprouts;

describe('a cloud save the hub refuses for good (QA OW-025)', () => {
  it('is said with its reason, stays unsynced in this browser, and is sent again on the next visit', async () => {
    const storage = new FakeStorage();
    const { cloud, api } = versionedCloud();
    cloud.refuse = 'save_too_large';
    const slot = createSaveSlot({ storage, pushDelayMs: 0, retryDelayMs: 60_000 });
    await slot.followHub(account(api));
    expect(slot.refusal()).toBeNull();
    expect(slot.writeSave(saveWith(70))).toBe(true);
    await vi.waitFor(() => expect(slot.sync()).toBe('error'));
    expect(slot.refusal()).toBe('save_too_large');
    // Kept here and still marked unsynced: nothing was lost, the next visit retries.
    expect(slot.loadSave().save!.player.sprouts).toBe(70);
    expect(storage.getItem(`${ACCOUNT_KEY}@player-1:unsynced`)).not.toBeNull();
    expect(cloud.puts).toBe(0);

    cloud.refuse = null;
    const next = createSaveSlot({ storage, pushDelayMs: 0 });
    await next.followHub(account(api));
    await vi.waitFor(() => expect(next.sync()).toBe('synced'));
    expect(sproutsIn(cloud)).toBe(70);
    expect(next.refusal()).toBeNull();
  });

  it('a session that ended (hub-sdk 0.13.0 session_closed) is said as such', async () => {
    const storage = new FakeStorage();
    const { cloud, api } = versionedCloud();
    const slot = createSaveSlot({ storage, pushDelayMs: 0, retryDelayMs: 60_000 });
    await slot.followHub(account(api));
    cloud.refuse = 'session_closed';
    slot.writeSave(saveWith(5));
    await vi.waitFor(() => expect(slot.refusal()).toBe('session_closed'));
    expect(slot.sync()).toBe('error');
    expect(refusalText(slot.refusal())).toMatch(/visit ended/);
  });

  it('the toast comes once per refusal, and again only after a sync went through', () => {
    const n = new SyncNotices();
    expect(n.next({ owner: 'account', sync: 'syncing', refusal: null })).toBeNull();
    const first = n.next({ owner: 'account', sync: 'error', refusal: 'save_too_large' });
    expect(first).toMatch(/refused \(save too large\)/);
    expect(first).toMatch(/kept on this browser/);
    // Every later autosave is refused the same way: said once.
    expect(n.next({ owner: 'account', sync: 'syncing', refusal: 'save_too_large' })).toBeNull();
    expect(n.next({ owner: 'account', sync: 'error', refusal: 'save_too_large' })).toBeNull();
    // A different reason is said.
    expect(n.next({ owner: 'account', sync: 'error', refusal: 'bad_save' })).toMatch(/could not read it/);
    // A sync that went through re-arms it.
    expect(n.next({ owner: 'account', sync: 'synced', refusal: null })).toBeNull();
    expect(n.next({ owner: 'account', sync: 'error', refusal: 'save_too_large' })).toMatch(/too large/);
    // The browser's own save has no cloud to refuse it.
    expect(new SyncNotices().next({ owner: 'device', sync: 'local', refusal: null })).toBeNull();
  });

  it('the end of the session is said once in the hub’s words, not with the refusal of the save beside it', () => {
    const n = new SyncNotices();
    const ended = 'Your hub session has ended.';
    expect(n.next({ owner: 'account', sync: 'syncing', refusal: null, ended })).toBe(ended);
    expect(n.next({ owner: 'account', sync: 'error', refusal: 'session_closed', ended })).toBeNull();
    expect(n.next({ owner: 'account', sync: 'synced', refusal: null, ended })).toBeNull();
    // Another refusal is still news.
    expect(n.next({ owner: 'account', sync: 'error', refusal: 'save_too_large', ended })).toMatch(/too large/);
    // Refused a moment before the SDK says why: its words follow, so nothing else is said first.
    const m = new SyncNotices();
    expect(m.next({ owner: 'account', sync: 'error', refusal: 'session_closed', ended: '', tellsEnd: true })).toBeNull();
    expect(m.next({ owner: 'account', sync: 'error', refusal: 'session_closed', ended, tellsEnd: true })).toBe(ended);
    // This browser's own save has no session, and an SDK without the words keeps the old ones.
    expect(new SyncNotices().next({ owner: 'device', sync: 'local', refusal: null, ended })).toBeNull();
    expect(new SyncNotices().next({ owner: 'account', sync: 'error', refusal: 'session_closed', ended: '' })).toBe(refusalText('session_closed'));
  });

  it('the end of the session is said again when something else is true of the progress', () => {
    const n = new SyncNotices();
    const say = (ended: string) => n.next({ owner: 'account', sync: 'offline', refusal: null, ended });
    expect([say('saved'), say('saved'), say('not in the account'), say('not in the account'), say('saved')]).toEqual(['saved', null, 'not in the account', null, 'saved']);
  });

  it('a refusal does not say “kept on this browser” where nothing is stored', () => {
    for (const code of ['session_closed', 'save_too_large', 'bad_save', null]) {
      expect(refusalText(code)).toMatch(/Progress is kept on this browser/);
      expect(refusalText(code, false)).not.toMatch(/is kept on this browser/);
      expect(new SyncNotices().next({ owner: 'account', sync: 'error', refusal: code, here: false })).toBe(refusalText(code, false));
    }
  });
});

describe('where the latest progress is safe', () => {
  it('a failed send counts until one has arrived, also while it is tried again', async () => {
    const { cloud, api } = versionedCloud();
    const slot = createSaveSlot({ storage: new FakeStorage(), pushDelayMs: 0, retryDelayMs: 5 });
    await slot.followHub(account(api));
    expect(slot.safe()).toEqual({ here: true, cloud: true });
    const seen: [string, boolean][] = [];
    slot.subscribe(() => void seen.push([slot.sync(), slot.safe().cloud]));
    cloud.refuse = 'maintenance';
    slot.writeSave(saveWith(5));
    // Several tries, each of them `syncing` first.
    await vi.waitFor(() => expect(seen.filter(([sync]) => sync === 'offline').length).toBeGreaterThan(2));
    const failed = seen.findIndex(([sync]) => sync === 'offline');
    expect(seen.slice(failed).some(([sync]) => sync === 'syncing')).toBe(true);
    expect(seen.slice(failed).every(([, safe]) => !safe)).toBe(true);
    cloud.refuse = null;
    await vi.waitFor(() => expect(slot.sync()).toBe('synced'));
    expect(slot.safe()).toEqual({ here: true, cloud: true });
  });

  it('this browser has it only when its last write went in, for the account’s save and for its own', async () => {
    for (const owner of ['account', 'device'] as const) {
      const storage = new FakeStorage();
      const slot = createSaveSlot({ storage, pushDelayMs: 60_000 });
      if (owner === 'account') await slot.followHub(account(versionedCloud().api));
      slot.writeSave(saveWith(1));
      expect(slot.safe().here).toBe(true);
      const heard = vi.fn();
      slot.subscribe(heard);
      const set = vi.spyOn(storage, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      slot.writeSave(saveWith(2));
      expect(slot.safe().here).toBe(false);
      expect(heard).toHaveBeenCalled();
      set.mockRestore();
      slot.writeSave(saveWith(3));
      expect(slot.safe().here).toBe(true);
    }
    // Signed out elsewhere, before any save is refused: a write that this browser drops is saved nowhere.
    const link = { ...account(versionedCloud().api) } as { bankable: boolean };
    const slot = createSaveSlot({ storage: null, pushDelayMs: 60_000 });
    await slot.followHub(link as unknown as HubLink);
    expect(slot.writeSave(saveWith(4))).toBe(true);
    link.bankable = false;
    expect(slot.writeSave(saveWith(5))).toBe(false);
    // Before any write: whether it could.
    expect(createSaveSlot({ storage: null }).safe().here).toBe(false);
  });
});

describe('a save played on from another device (QA OW-024 / OW-ON-001)', () => {
  /** Device A and device B on one account: each its own browser, one cloud. */
  async function twoDevices() {
    const { cloud, api } = versionedCloud();
    cloud.data = accountSaveCloudBody(copy(1, 100));
    cloud.version = 1;
    const a = createSaveSlot({ storage: new FakeStorage(), pushDelayMs: 0, retryDelayMs: 60_000 });
    const b = createSaveSlot({ storage: new FakeStorage(), pushDelayMs: 0, retryDelayMs: 60_000 });
    await a.followHub(account(api));
    await b.followHub(account(api));
    // Both Continue from the same cloud save.
    expect(a.loadSave().save!.player.sprouts).toBe(100);
    expect(b.loadSave().save!.player.sprouts).toBe(100);
    return { cloud, a, b };
  }

  it('the stale device stops writing instead of putting its old state over the newer save', async () => {
    const { cloud, a, b } = await twoDevices();
    // B plays on and saves twice.
    b.writeSave(saveWith(222));
    await vi.waitFor(() => expect(b.sync()).toBe('synced'));
    b.writeSave(saveWith(223));
    await vi.waitFor(() => expect(sproutsIn(cloud)).toBe(223));
    await vi.waitFor(() => expect(b.sync()).toBe('synced'));
    // A, still on its session from 100, autosaves: its push meets B's newer copy, which wins.
    a.writeSave(saveWith(150));
    await a.pushNow();
    expect(sproutsIn(cloud)).toBe(223);
    // Before 0.13.0's onRemote was used, A's next autosave put its stale state (151) over 223.
    a.writeSave(saveWith(151));
    await a.pushNow();
    expect(sproutsIn(cloud)).toBe(223);
    // A is told, and keeps refusing until the player picks.
    expect(a.conflict()).toBe(true);
    expect(a.writeSave(saveWith(152))).toBe(false);
    expect(b.conflict()).toBe(false);

    // "Load the newer save": A reloads B's copy and saves on from there.
    a.resolveConflict('load');
    expect(a.loadSave().save!.player.sprouts).toBe(223);
    expect(a.conflict()).toBe(false);
    expect(a.writeSave(saveWith(224))).toBe(true);
    await vi.waitFor(() => expect(sproutsIn(cloud)).toBe(224));
  });

  it('"Keep playing this one" replaces the newer save only once asked, keeping it as a backup', async () => {
    const storage = new FakeStorage();
    const { cloud, api } = versionedCloud();
    cloud.data = accountSaveCloudBody(copy(1, 100));
    cloud.version = 1;
    const a = createSaveSlot({ storage, pushDelayMs: 0, retryDelayMs: 60_000 });
    const b = createSaveSlot({ storage: new FakeStorage(), pushDelayMs: 0, retryDelayMs: 60_000 });
    await a.followHub(account(api));
    await b.followHub(account(api));
    a.loadSave();
    b.loadSave();
    b.writeSave(saveWith(500));
    await vi.waitFor(() => expect(sproutsIn(cloud)).toBe(500));
    // A finds out on its own push (a tab hidden, the store's retry), before its next write.
    await a.pushNow();
    expect(a.conflict()).toBe(true);
    expect(a.writeSave(saveWith(400))).toBe(false);
    a.resolveConflict('keep');
    expect(normalizeAccountSave(JSON.parse(storage.getItem(`${ACCOUNT_KEY}@player-1.bak`)!)).save!.player.sprouts).toBe(500);
    expect(a.writeSave(saveWith(400))).toBe(true);
    await vi.waitFor(() => expect(sproutsIn(cloud)).toBe(400));
    expect(a.conflict()).toBe(false);
  });

  it('a second tab of the same browser that played on is caught at the next write', async () => {
    const storage = new FakeStorage();
    const { cloud, api } = versionedCloud();
    cloud.data = accountSaveCloudBody(copy(1, 100));
    cloud.version = 1;
    const tab1 = createSaveSlot({ storage, pushDelayMs: 0 });
    const tab2 = createSaveSlot({ storage, pushDelayMs: 0 });
    await tab1.followHub(account(api));
    await tab2.followHub(account(api));
    tab1.loadSave();
    tab2.loadSave();
    tab2.writeSave(saveWith(300));
    await vi.waitFor(() => expect(sproutsIn(cloud)).toBe(300));
    expect(tab1.writeSave(saveWith(120))).toBe(false);
    expect(tab1.conflict()).toBe(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(sproutsIn(cloud)).toBe(300);
  });

  it('a newer cloud copy taken at the title is no conflict: nothing is in play yet', async () => {
    const { cloud, api } = versionedCloud();
    const storage = new FakeStorage();
    // This browser last saw seq 1; the cloud has moved on to seq 4.
    storage.setItem(`${ACCOUNT_KEY}@player-1`, JSON.stringify(accountSaveCloudBody(copy(1, 10))));
    cloud.data = accountSaveCloudBody(copy(4, 40));
    cloud.version = 4;
    const slot = createSaveSlot({ storage, pushDelayMs: 0 });
    slot.hold();
    await slot.followHub(account(api));
    expect(slot.conflict()).toBe(false);
    expect(slot.loadSave().save!.player.sprouts).toBe(40);
    expect(slot.writeSave(saveWith(41))).toBe(true);
    await vi.waitFor(() => expect(sproutsIn(cloud)).toBe(41));
  });
});

describe('leaving for the hub (hub-sdk 0.16.0 onBeforeExit)', () => {
  /** The SDK's `exit`: it runs the callbacks while the session is open, then closes it. */
  function leavingCloud() {
    const { cloud, api } = versionedCloud();
    const before = new Set<() => void>();
    let open = true;
    const write = api.writeSave!;
    return {
      cloud,
      before,
      api: {
        ...api,
        writeSave: (d, o) => (open ? write(d, o) : Promise.reject(new HubSdkError('session_closed', 'closed', 401))),
        onBeforeExit: (fn) => {
          before.add(fn);
          return () => before.delete(fn);
        },
        exit: () => {
          for (const fn of before) fn();
          open = false;
        },
      } as HubApi,
    };
  }

  it('sends the last save before the session closes, with no flush asked for by the game', async () => {
    const { cloud, api } = leavingCloud();
    const slot = createSaveSlot({ storage: new FakeStorage(), pushDelayMs: 60_000 });
    await slot.followHub(account(api));
    expect(slot.writeSave(saveWith(81))).toBe(true);
    expect(sproutsIn(cloud)).not.toBe(81);
    api.exit('return');
    await vi.waitFor(() => expect(sproutsIn(cloud)).toBe(81));
  });

  it('sends it once when the game flushes too', async () => {
    const { cloud, api } = leavingCloud();
    const slot = createSaveSlot({ storage: new FakeStorage(), pushDelayMs: 60_000 });
    await slot.followHub(account(api));
    slot.writeSave(saveWith(82));
    const puts = cloud.puts;
    slot.flushOnExit();
    api.exit('return');
    await vi.waitFor(() => expect(sproutsIn(cloud)).toBe(82));
    expect(cloud.puts).toBe(puts + 1);
  });
});
