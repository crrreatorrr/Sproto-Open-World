import { afterEach, describe, expect, it } from 'vitest';
import { DATA_EPOCH, DATA_EPOCH_KEY, enterDataEpoch } from '../../src/save/dataEpoch';

/** The one-time wipe runs first thing at boot (src/main.ts), so it must never throw. */
describe('enterDataEpoch', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  afterEach(() => {
    if (had) Object.defineProperty(globalThis, 'localStorage', had);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('wipes the game keys once and stamps the epoch', () => {
    const data = new Map<string, string>([['sow.save', '{}'], ['other', 'x']]);
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    } as unknown as Storage;
    expect(enterDataEpoch(storage)).toBe(true);
    expect(data.has('sow.save')).toBe(false);
    expect(data.get('other')).toBe('x');
    expect(data.get(DATA_EPOCH_KEY)).toBe(DATA_EPOCH);
    expect(enterDataEpoch(storage)).toBe(false);
  });

  it("wipes the hub accounts' copies too, by the game's key prefix (QA OW-022)", () => {
    // A full Storage (length/key), as the browser's: the account keys are per player and not a fixed list.
    const data = new Map<string, string>([
      ['sow.save', '{}'], ['sow.save.bak', '{}'], ['sow.settings', '{}'], ['sow.controls', '{}'],
      ['sow.account@p1', '{"v":1,"seq":4}'], ['sow.account@p1:unsynced', '1'], ['sow.account@p1.bak', '{}'],
      ['sow.account@p2', '{"v":1,"seq":9}'],
      ['sow.epoch', 'an-older-epoch'],
      ['other', 'x'], ['hub.session', 'y'], ['sowing', 'z'],
    ]);
    const storage = {
      get length() {
        return data.size;
      },
      key: (i: number) => [...data.keys()][i] ?? null,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    } as unknown as Storage;
    expect(enterDataEpoch(storage)).toBe(true);
    expect([...data.keys()].sort()).toEqual(['hub.session', 'other', 'sow.epoch', 'sowing']);
    expect(data.get(DATA_EPOCH_KEY)).toBe(DATA_EPOCH);
  });

  it('blocked storage (reading window.localStorage throws a SecurityError) does not throw', () => {
    // Chrome with site data blocked, or a sandboxed iframe: the getter itself throws. Boot calls this
    // before its own try, so a throw here left the splash up forever.
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
    expect(() => enterDataEpoch()).not.toThrow();
    expect(enterDataEpoch()).toBe(false);
  });
});
