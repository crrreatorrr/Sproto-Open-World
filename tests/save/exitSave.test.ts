import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { HubApi, HubLink } from '../../src/hub/link';
import { normalizeAccountSave } from '../../src/save/accountSave';
import { bindExitSave } from '../../src/save/exitSave';
import { createSaveSlot } from '../../src/save/slot';
import { SAVE_SCHEMA, type SaveFile } from '../../src/save/schema';

/**
 * Saving when the page goes away (QA OW-014). Hiding the tab paused the game but wrote nothing, so a
 * background tab the browser discarded, an OS shutdown or a crash after it lost up to five minutes of
 * play: only `pagehide` saved.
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

/** A window and a document the test can fire page events at. */
function page() {
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const win = new EventTarget();
  const hide = () => {
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  const show = () => {
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  const leave = () => win.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: false }));
  const back = () => win.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  return { on: { window: win, document: doc }, hide, show, leave, back };
}

const fakeSlot = () => ({ flushOnExit: vi.fn(() => true), pageShown: vi.fn(), pushNow: vi.fn(() => Promise.resolve()) });

describe('saving when the page goes away (QA OW-014)', () => {
  it('hiding the tab saves the game and sends an account save at once; showing it again saves nothing', () => {
    const p = page();
    const save = vi.fn();
    const slot = fakeSlot();
    bindExitSave(save, slot, p.on);
    p.hide();
    expect(save).toHaveBeenCalledTimes(1);
    expect(slot.pushNow).toHaveBeenCalledTimes(1);
    // A hidden page is still alive: a normal push, not the unload-time keepalive.
    expect(slot.flushOnExit).not.toHaveBeenCalled();
    p.show();
    expect(save).toHaveBeenCalledTimes(1);
    p.hide();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('leaving the page saves and sends the account save with keepalive; coming back from the cache re-arms it', () => {
    const p = page();
    const save = vi.fn();
    const slot = fakeSlot();
    bindExitSave(save, slot, p.on);
    p.leave();
    expect(save).toHaveBeenCalledTimes(1);
    expect(slot.flushOnExit).toHaveBeenCalledTimes(1);
    p.back();
    expect(slot.pageShown).toHaveBeenCalledTimes(1);
  });

  it('a save that throws still sends what the account already has', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const p = page();
    const slot = fakeSlot();
    bindExitSave(() => {
      throw new Error('no sim');
    }, slot, p.on);
    p.hide();
    p.leave();
    expect(slot.pushNow).toHaveBeenCalledTimes(1);
    expect(slot.flushOnExit).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });

  it('unbinding stops it', () => {
    const p = page();
    const save = vi.fn();
    const off = bindExitSave(save, fakeSlot(), p.on);
    off();
    p.hide();
    p.leave();
    expect(save).not.toHaveBeenCalled();
  });

  it("with a hub account, hiding the tab puts the save in the cloud without waiting for the store's push delay", async () => {
    const fixture = (): SaveFile => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', `save-v${SAVE_SCHEMA}.json`), 'utf8'));
    const cloud = { data: null as Record<string, unknown> | null, puts: [] as boolean[] };
    const api: HubApi = {
      init: () => Promise.resolve({} as never),
      exit: () => {},
      reportEvent: () => Promise.resolve({ ok: true } as never),
      getSession: () => null,
      loadSave: () => Promise.resolve({ data: cloud.data, updatedAt: 0 }),
      writeSave: (data, opts) => {
        cloud.data = JSON.parse(JSON.stringify(data));
        cloud.puts.push(!!opts?.keepalive);
        return Promise.resolve({ data: cloud.data, updatedAt: 2 });
      },
    };
    // A push delay far longer than the test: only the hide can send it.
    const slot = createSaveSlot({ storage: new FakeStorage(), pushDelayMs: 600_000 });
    await slot.followHub({ api, bankable: true, playerId: 'player-1' } as unknown as HubLink);
    const p = page();
    let sprouts = 100;
    bindExitSave(() => slot.writeSave({ ...fixture(), player: { ...fixture().player, sprouts } }), slot, p.on);
    sprouts = 4321;
    p.hide();
    await vi.waitFor(() => expect(normalizeAccountSave(cloud.data).save?.player.sprouts).toBe(4321));
    expect(cloud.puts).toEqual([false]);
    await vi.waitFor(() => expect(slot.sync()).toBe('synced'));
    // Closing the hidden tab saves once more (a new savedAt), and that goes with keepalive.
    p.leave();
    expect(cloud.puts).toEqual([false, true]);
  });

  it("outside the hub, the push is nothing (the browser's save was written by the save itself)", async () => {
    const slot = createSaveSlot({ storage: new FakeStorage() });
    await expect(slot.pushNow()).resolves.toBeUndefined();
  });
});
