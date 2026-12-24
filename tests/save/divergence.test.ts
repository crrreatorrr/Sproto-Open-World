import fs from 'node:fs';
import path from 'node:path';
import { HubSdkError } from '@metaverse/hub-sdk/core';
import { describe, expect, it, vi } from 'vitest';
import type { HubApi, HubLink } from '../../src/hub/link';
import { accountSaveCloudBody, normalizeAccountSave } from '../../src/save/accountSave';
import { bindExitSave } from '../../src/save/exitSave';
import { loadNotice } from '../../src/save/SaveStore';
import { ACCOUNT_KEY, createSaveSlot, type SaveSlot } from '../../src/save/slot';
import { SAVE_BAK_KEY, SAVE_KEY, SAVE_SCHEMA, type SaveFile } from '../../src/save/schema';

/**
 * No tab, device, title page left open or cloud outage replaces progress it has not seen (QA APP-01,
 * APP-02, APP-04, APP-05, APP-10). Where two histories split, the player is asked; what a closing tab
 * could not ask about, and what a choice replaced, is kept aside in this browser.
 */
class FakeStorage {
  readonly data = new Map<string, string>();
  /** Bytes the storage holds; a write past it throws, as a browser's quota does. */
  quota = Infinity;
  getItem(k: string): string | null {
    return this.data.has(k) ? this.data.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    let used = v.length;
    for (const [key, text] of this.data) if (key !== k) used += text.length;
    if (used > this.quota) throw new Error('QuotaExceededError');
    this.data.set(k, String(v));
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

const fixture = (v = SAVE_SCHEMA): SaveFile => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', `save-v${v}.json`), 'utf8'));
let clock = Date.parse('2026-12-21T10:00:00.000Z');
const now = () => new Date((clock += 1000)).toISOString();
const saveWith = (sprouts: number): SaveFile => ({ ...fixture(), savedAt: now(), player: { ...fixture().player, sprouts } });
const sprouts = (raw: string | null) => (raw === null ? null : JSON.parse(raw).player.sprouts);
const stored = (st: FakeStorage) => sprouts(st.getItem(SAVE_KEY));
const loaded = (s: SaveSlot) => s.loadSave().save?.player.sprouts;

/** A hub account's cloud save with compare-and-set; `down` makes every call fail. */
function hub(data: Record<string, unknown> | null = null) {
  const cloud = { data, version: data ? 1 : 0, down: false, puts: 0 };
  const current = () => JSON.parse(JSON.stringify({ data: cloud.data, updatedAt: cloud.version, ...(cloud.data ? { version: `v${cloud.version}` } : {}) }));
  const api: HubApi = {
    init: () => Promise.resolve({} as never),
    exit: () => {},
    reportEvent: () => Promise.resolve({ ok: true } as never),
    getSession: () => null,
    loadSave: () => (cloud.down ? Promise.reject(new HubSdkError('network', 'down')) : Promise.resolve(current())),
    writeSave: (d, opts) => {
      if (cloud.down) return Promise.reject(new HubSdkError('network', 'down'));
      if (opts?.ifVersion !== undefined && opts.ifVersion !== (cloud.data ? `v${cloud.version}` : '')) {
        return Promise.reject(new HubSdkError('save_conflict', 'changed', 409, undefined, undefined, undefined, current()));
      }
      cloud.data = JSON.parse(JSON.stringify(d));
      cloud.version += 1;
      cloud.puts += 1;
      return Promise.resolve(current());
    },
  };
  const link = { api, bankable: true, playerId: 'p1' } as unknown as HubLink;
  return { cloud, link };
}
const inCloud = (c: { data: Record<string, unknown> | null }) => normalizeAccountSave(c.data).save?.player.sprouts;
/** A cloud body as the live build writes it: no `by`. */
const legacy = (seq: number, n: number) => ({ v: 1, seq, save: saveWith(n) }) as unknown as Record<string, unknown>;
const visit = async (h: ReturnType<typeof hub>, storage = new FakeStorage()) => {
  const slot = createSaveSlot({ storage, pushDelayMs: 600_000, retryDelayMs: 600_000 });
  slot.hold();
  await slot.followHub(h.link);
  return slot;
};
vi.spyOn(console, 'warn').mockImplementation(() => {});

describe('two tabs on this browser’s save (APP-01)', () => {
  function twoTabs() {
    const st = new FakeStorage();
    st.setItem(SAVE_KEY, JSON.stringify(saveWith(45)));
    const a = createSaveSlot({ storage: st });
    const b = createSaveSlot({ storage: st });
    a.loadSave();
    b.loadSave();
    b.writeSave(saveWith(5000));
    b.writeSave(saveWith(9000));
    return { st, a, b };
  }

  it('the stale tab is refused, however often it tries, and the backup is left alone', () => {
    const { st, a, b } = twoTabs();
    expect(a.writeSave(saveWith(46))).toBe(false);
    expect(a.writeSave(saveWith(46))).toBe(false);
    expect(a.conflict()).toBe(true);
    expect(b.conflict()).toBe(false);
    expect(stored(st)).toBe(9000);
    expect(sprouts(st.getItem(SAVE_BAK_KEY))).toBe(5000);
  });

  it('"load" takes the newer save and plays on from it', () => {
    const { st, a } = twoTabs();
    a.writeSave(saveWith(46));
    a.keepAside(saveWith(46), false);
    a.resolveConflict('load');
    expect(loaded(a)).toBe(9000);
    expect(a.writeSave(saveWith(9001))).toBe(true);
    expect(stored(st)).toBe(9001);
    // The dropped session is kept in the browser, and not asked about again.
    expect(st.getItem('sow.save.other')).toContain('"sprouts":46');
    expect(a.kept()).toBeNull();
  });

  it('"keep" replaces the newer save, which stays recoverable through later writes', () => {
    const { st, a, b } = twoTabs();
    a.writeSave(saveWith(46));
    a.resolveConflict('keep');
    for (let i = 47; i < 52; i++) expect(a.writeSave(saveWith(i))).toBe(true);
    expect(stored(st)).toBe(51);
    expect(st.getItem('sow.save.other')).toContain('"sprouts":9000');
    // The other tab is the stale one now.
    expect(b.writeSave(saveWith(9002))).toBe(false);
  });

  it('a stale tab that closes keeps its own progress aside, and the next title can take either', () => {
    for (const other of [false, true]) {
      const { st, a } = twoTabs();
      expect(a.writeSave(saveWith(300))).toBe(false);
      a.keepAside(saveWith(300));
      a.keepAside(saveWith(300)); // hidden, then left: one copy
      const next = createSaveSlot({ storage: st });
      expect(loaded(next)).toBe(9000);
      expect(next.kept()!.player.sprouts).toBe(300);
      expect(next.resolveKept(other, now())).toBe(true);
      expect(next.kept()).toBeNull();
      expect(loaded(next)).toBe(other ? 300 : 9000);
      expect(st.getItem('sow.save.other')).toContain(`"sprouts":${other ? 9000 : 300}`);
    }
  });

  it('however many tabs closed unasked, every one is asked about in turn', () => {
    const { st } = twoTabs();
    const lost = [301, 302, 303, 304, 305, 306, 307];
    for (const n of lost) {
      const tab = createSaveSlot({ storage: st });
      tab.loadSave();
      const other = createSaveSlot({ storage: st });
      other.loadSave();
      other.writeSave(saveWith(9000 + n));
      expect(tab.writeSave(saveWith(n))).toBe(false);
      tab.keepAside(saveWith(n));
    }
    const title = createSaveSlot({ storage: st });
    title.loadSave();
    const asked: number[] = [];
    for (let kept = title.kept(); kept; kept = title.kept()) {
      asked.push(kept.player.sprouts);
      expect(title.resolveKept(false, now())).toBe(true);
    }
    expect(asked.sort()).toEqual(lost);
    // What was answered is a backup, of which the last few stay.
    expect(JSON.parse(st.getItem('sow.save.other')!).copies).toHaveLength(3);
  });

  it('a stale tab with nothing of its own leaves nothing to ask about', () => {
    const { a, st } = twoTabs();
    a.keepAside(saveWith(45));
    expect(createSaveSlot({ storage: st }).kept()).toBeNull();
  });

  it('is told by the storage event at once, and works the same without one', () => {
    const { a } = twoTabs();
    const told = vi.fn();
    a.subscribe(told);
    a.storedElsewhere('sow.settings');
    expect(a.conflict()).toBe(false);
    a.storedElsewhere(SAVE_KEY);
    expect(a.conflict()).toBe(true);
    expect(told).toHaveBeenCalled();
  });

  it('a new game started from an empty title asks when another tab has made a save since', () => {
    const st = new FakeStorage();
    const a = createSaveSlot({ storage: st });
    expect(a.loadSave().save).toBeNull();
    const b = createSaveSlot({ storage: st });
    b.loadSave();
    b.writeSave(saveWith(70));
    expect(a.writeSave(saveWith(0))).toBe(false);
    expect(stored(st)).toBe(70);
  });

  it('a tab that only looked (the same state, saved again) is no conflict', () => {
    const { a, b } = twoTabs();
    a.loadSave();
    b.writeSave(saveWith(9000));
    expect(a.writeSave(saveWith(9100))).toBe(true);
  });
});

describe('a title left open (APP-02)', () => {
  it('reads the save again: the newer one, and plays on from it', () => {
    const st = new FakeStorage();
    st.setItem(SAVE_KEY, JSON.stringify(saveWith(45)));
    const title = createSaveSlot({ storage: st });
    title.loadSave();
    const b = createSaveSlot({ storage: st });
    b.loadSave();
    b.writeSave(saveWith(9000));
    expect(loaded(title)).toBe(9000);
    expect(title.writeSave(saveWith(9001))).toBe(true);
  });

  it('an account’s title reads what another tab of this browser wrote', async () => {
    const h = hub(legacy(3, 100));
    const st = new FakeStorage();
    const title = await visit(h, st);
    expect(loaded(title)).toBe(100);
    const b = await visit(h, st);
    b.loadSave();
    b.writeSave(saveWith(900));
    expect(loaded(title)).toBe(900);
    expect(title.writeSave(saveWith(901))).toBe(true);
  });
});

describe('the ordinary single tab', () => {
  it('new game, Continue, reload, quit: never refused, never asked', () => {
    const st = new FakeStorage();
    let slot = createSaveSlot({ storage: st });
    slot.loadSave();
    for (let i = 1; i < 5; i++) expect(slot.writeSave(saveWith(i))).toBe(true);
    slot = createSaveSlot({ storage: st });
    expect(loaded(slot)).toBe(4);
    expect(slot.writeSave(saveWith(5))).toBe(true);
    // New game over it, as the title offers.
    slot.loadSave();
    expect(slot.writeSave(saveWith(0))).toBe(true);
    expect(sprouts(st.getItem(SAVE_BAK_KEY))).toBe(5);
    expect(slot.conflict()).toBe(false);
    expect(slot.kept()).toBeNull();
    expect([...st.data.keys()].sort()).toEqual([SAVE_KEY, SAVE_BAK_KEY].sort());
  });

  it('one exit (hidden, then left) rotates the backup once', () => {
    const st = new FakeStorage();
    const slot = createSaveSlot({ storage: st });
    slot.loadSave();
    slot.writeSave(saveWith(1));
    slot.writeSave(saveWith(2));
    const doc = Object.assign(new EventTarget(), { hidden: true });
    const win = new EventTarget();
    bindExitSave(() => void slot.writeSave(saveWith(3)), slot, { window: win, document: doc });
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('pagehide'));
    expect(stored(st)).toBe(3);
    expect(sprouts(st.getItem(SAVE_BAK_KEY))).toBe(2);
  });

  it('an old save (every schema, no stamp) loads and is saved over without a question', () => {
    for (let v = 1; v <= SAVE_SCHEMA; v++) {
      const st = new FakeStorage();
      st.setItem(SAVE_KEY, JSON.stringify(fixture(v)));
      const slot = createSaveSlot({ storage: st });
      expect(slot.loadSave().save!.schema).toBe(SAVE_SCHEMA);
      expect(slot.writeSave(saveWith(8))).toBe(true);
    }
  });

  it('a save erased meanwhile holds nothing to lose: the session saves', () => {
    const st = new FakeStorage();
    st.setItem(SAVE_KEY, JSON.stringify(saveWith(1)));
    const slot = createSaveSlot({ storage: st });
    slot.loadSave();
    st.data.clear();
    expect(slot.writeSave(saveWith(2))).toBe(true);
  });
});

describe('storage that fails, and saves this build can’t read (APP-10)', () => {
  it('a full storage refuses the save without calling it a conflict, and the stored save stays', () => {
    const st = new FakeStorage();
    st.setItem(SAVE_KEY, JSON.stringify(saveWith(1)));
    const slot = createSaveSlot({ storage: st });
    slot.loadSave();
    st.quota = 0;
    expect(slot.writeSave(saveWith(2))).toBe(false);
    expect(slot.conflict()).toBe(false);
    expect(stored(st)).toBe(1);
    st.quota = Infinity;
    expect(slot.writeSave(saveWith(2))).toBe(true);
  });

  it('copies kept aside give way when the storage is full: they never block a save', () => {
    const st = new FakeStorage();
    st.setItem(SAVE_KEY, JSON.stringify(saveWith(1)));
    const slot = createSaveSlot({ storage: st });
    slot.loadSave();
    slot.keepAside(saveWith(99), false);
    const size = JSON.stringify(saveWith(1)).length;
    st.quota = Math.floor(size * 2.5);
    expect(slot.writeSave(saveWith(2))).toBe(true);
    expect(stored(st)).toBe(2);
  });

  it('storage that throws on everything never throws out of the slot', () => {
    const boom = () => {
      throw new Error('SecurityError');
    };
    const slot = createSaveSlot({ storage: { getItem: boom, setItem: boom, removeItem: boom } });
    expect(slot.loadSave().save).toBeNull();
    expect(slot.writeSave(saveWith(1))).toBe(false);
    expect(slot.conflict()).toBe(false);
    slot.keepAside(saveWith(1));
    slot.storedElsewhere(null);
    expect(slot.storable()).toBe(false);
    expect(createSaveSlot({ storage: null }).storable()).toBe(false);
    expect(createSaveSlot({ storage: new FakeStorage() }).storable()).toBe(true);
  });

  it('a damaged save with no backup is kept through every write of the new game', () => {
    const st = new FakeStorage();
    st.setItem(SAVE_KEY, '{"schema": 7, "pla');
    const slot = createSaveSlot({ storage: st });
    expect(slot.loadSave().save).toBeNull();
    for (let i = 0; i < 3; i++) expect(slot.writeSave(saveWith(i))).toBe(true);
    expect(st.getItem('sow.save.damaged')).toBe('{"schema": 7, "pla');
  });

  it('a newer build’s save in the backup no longer leaves the player’s own save without one', () => {
    const st = new FakeStorage();
    const newer = JSON.stringify({ ...saveWith(500), schema: SAVE_SCHEMA + 1 });
    st.setItem(SAVE_KEY, newer);
    const slot = createSaveSlot({ storage: st });
    slot.loadSave();
    for (let i = 1; i < 4; i++) expect(slot.writeSave(saveWith(i))).toBe(true);
    expect(st.getItem(SAVE_BAK_KEY)).toBe(newer);
    st.setItem(SAVE_KEY, 'broken');
    const r = createSaveSlot({ storage: st }).loadSave();
    expect(r.fromBackup).toBe(true);
    expect(r.save!.player.sprouts).toBe(2);
  });

  it('a newer build’s save written by another tab is asked about, not replaced', () => {
    const st = new FakeStorage();
    st.setItem(SAVE_KEY, JSON.stringify(saveWith(1)));
    const slot = createSaveSlot({ storage: st });
    slot.loadSave();
    st.setItem(SAVE_KEY, JSON.stringify({ ...saveWith(500), schema: SAVE_SCHEMA + 1 }));
    expect(slot.writeSave(saveWith(2))).toBe(false);
    expect(slot.conflict()).toBe(true);
  });

  it('garbage in the kept copies is ignored', () => {
    for (const raw of ['{', '[]', '{"v":1,"copies":[null,{"id":1},{"id":"x","ask":true,"save":{"schema":7}}]}']) {
      const st = new FakeStorage();
      st.setItem('sow.save.other', raw);
      const slot = createSaveSlot({ storage: st });
      expect(slot.kept()).toBeNull();
      expect(slot.writeSave(saveWith(1))).toBe(true);
    }
  });
});

describe('the cloud save (APP-04, APP-05)', () => {
  it('a game begun while the cloud could not be read never wins by its write count', async () => {
    const h = hub(legacy(12, 99999));
    h.cloud.down = true;
    const st = new FakeStorage();
    const slot = await visit(h, st);
    const title = slot.loadSave();
    expect(title.save).toBeNull();
    expect(loadNotice(title)).toMatch(/couldn't be read/);
    for (let i = 0; i < 60; i++) expect(slot.writeSave(saveWith(i))).toBe(true);
    h.cloud.down = false;
    await slot.pushNow();
    expect(inCloud(h.cloud)).toBe(99999);
    expect(slot.conflict()).toBe(true);
    expect(slot.writeSave(saveWith(61))).toBe(false);
    slot.resolveConflict('keep');
    expect(slot.writeSave(saveWith(61))).toBe(true);
    await slot.pushNow();
    expect(inCloud(h.cloud)).toBe(61);
    expect(st.getItem(`${ACCOUNT_KEY}@p1.bak`)).toContain('"sprouts":99999');
    expect(slot.kept()).toBeNull();
  });

  it('the same, when the page closed before the cloud came back: the next title asks', async () => {
    const h = hub(legacy(12, 99999));
    h.cloud.down = true;
    const st = new FakeStorage();
    const slot = await visit(h, st);
    slot.loadSave();
    for (let i = 0; i < 60; i++) slot.writeSave(saveWith(i));
    h.cloud.down = false;
    slot.flushOnExit();
    await Promise.resolve();
    expect(inCloud(h.cloud)).toBe(99999);
    const next = await visit(h, st);
    expect(loaded(next)).toBe(99999);
    expect(next.kept()!.player.sprouts).toBe(59);
    expect(inCloud(h.cloud)).toBe(99999);
  });

  it('a device offline for long and diverged asks, whichever side wrote more', async () => {
    for (const writes of [2, 12]) {
      const h = hub(legacy(100, 1000));
      const a = await visit(h);
      const b = await visit(h);
      a.loadSave();
      b.loadSave();
      for (let i = 0; i < 5; i++) b.writeSave(saveWith(50000 + i));
      await b.pushNow();
      h.cloud.down = true;
      for (let i = 0; i < writes; i++) a.writeSave(saveWith(1001 + i));
      h.cloud.down = false;
      await a.pushNow();
      expect(a.conflict()).toBe(true);
      expect(inCloud(h.cloud)).toBe(50004);
      a.resolveConflict('load');
      expect(loaded(a)).toBe(50004);
      expect(a.writeSave(saveWith(50010))).toBe(true);
      await a.pushNow();
      expect(inCloud(h.cloud)).toBe(50010);
      // The other device takes that quietly: nothing of its own is unsynced.
      await b.pushNow();
      expect(loaded(b)).toBe(50010);
      expect(b.kept()).toBeNull();
    }
  });

  it('a device offline and simply ahead is sent without a question', async () => {
    for (const start of [null, legacy(100, 1000)]) {
      const h = hub(start);
      const st = new FakeStorage();
      let a = await visit(h, st);
      a.loadSave();
      h.cloud.down = true;
      for (let i = 0; i < 3; i++) a.writeSave(saveWith(1001 + i));
      a = await visit(h, st);
      expect(loaded(a)).toBe(1003);
      h.cloud.down = false;
      a = await visit(h, st);
      expect(a.kept()).toBeNull();
      expect(loaded(a)).toBe(1003);
      expect(a.conflict()).toBe(false);
      expect(inCloud(h.cloud)).toBe(1003);
    }
  });

  it('the everyday switch between two devices (each closed by its tab) is never asked about', async () => {
    const h = hub(legacy(1, 0));
    const stores = [new FakeStorage(), new FakeStorage()];
    for (let round = 1; round < 7; round++) {
      const slot = await visit(h, stores[round % 2]);
      expect(slot.kept()).toBeNull();
      expect(loaded(slot)).toBe(round === 1 ? 0 : (round - 1) * 10);
      slot.writeSave(saveWith(round * 10));
      await slot.pushNow();
      // The exit save, sent with keepalive: the store keeps it marked unsynced (nobody hears the answer).
      slot.writeSave(saveWith(round * 10));
      expect(slot.flushOnExit()).toBe(true);
      await Promise.resolve();
      expect(slot.conflict()).toBe(false);
    }
  });

  it('two signed-in tabs: the stale one is refused, and closing it keeps its progress aside', async () => {
    const h = hub(legacy(5, 777));
    const st = new FakeStorage();
    const a = await visit(h, st);
    const b = await visit(h, st);
    a.loadSave();
    b.loadSave();
    b.writeSave(saveWith(800));
    await b.pushNow();
    expect(a.writeSave(saveWith(1500))).toBe(false);
    a.keepAside(saveWith(1500));
    a.flushOnExit();
    expect(inCloud(h.cloud)).toBe(800);
    const next = await visit(h, st);
    expect(loaded(next)).toBe(800);
    expect(next.kept()!.player.sprouts).toBe(1500);
    expect(next.resolveKept(true, now())).toBe(true);
    await next.pushNow();
    expect(inCloud(h.cloud)).toBe(1500);
    expect(st.getItem(`${ACCOUNT_KEY}@p1.bak`)).toContain('"sprouts":800');
  });

  it('a copy the live build left unsynced loads, and is asked about only when the cloud differs', async () => {
    const mine = legacy(8, 300);
    const st = new FakeStorage();
    st.setItem(`${ACCOUNT_KEY}@p1`, JSON.stringify(mine));
    st.setItem(`${ACCOUNT_KEY}@p1:unsynced`, '1');
    const same = await visit(hub(mine), st);
    expect(loaded(same)).toBe(300);
    expect(same.kept()).toBeNull();
    st.setItem(`${ACCOUNT_KEY}@p1:unsynced`, '1');
    const h = hub(legacy(5, 900));
    const differs = await visit(h, st);
    expect(loaded(differs)).toBe(900);
    expect(differs.kept()!.player.sprouts).toBe(300);
  });

  it('the stamp is optional, small and ignored when damaged; the body stays version 1', async () => {
    const h = hub();
    const st = new FakeStorage();
    const slot = await visit(h, st);
    slot.loadSave();
    for (let i = 0; i < 40; i++) slot.writeSave(saveWith(i));
    await slot.pushNow();
    expect(h.cloud.data!.v).toBe(1);
    expect(h.cloud.data!.seq).toBe(40);
    expect((h.cloud.data!.save as SaveFile).schema).toBe(SAVE_SCHEMA);
    expect(JSON.stringify(h.cloud.data!.by).length).toBeLessThan(64);
    for (const by of ['x', [1], [['a']], [['a', -1]], { a: 1 }, null]) {
      const v = normalizeAccountSave({ ...h.cloud.data!, by });
      expect(v.save!.player.sprouts).toBe(39);
      expect(v.by).toBeUndefined();
      expect('by' in accountSaveCloudBody(v)).toBe(false);
    }
    // However many devices play it, the stamp stays bounded.
    let v = normalizeAccountSave(h.cloud.data);
    const { nextAccountSave } = await import('../../src/save/accountSave');
    for (let i = 0; i < 100; i++) v = nextAccountSave(v, saveWith(i), `device${i}`);
    expect(v.by!.length).toBeLessThanOrEqual(16);
  });
});
