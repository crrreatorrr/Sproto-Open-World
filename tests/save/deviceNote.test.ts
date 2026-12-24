import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEVICE_STAYS, deviceStaysOnce } from '../../src/save/deviceNote';
import { SAVE_KEY } from '../../src/save/schema';

/** What the title says after the first sign-in: this device's game stays on this device. */
function storage(data: Record<string, string>) {
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v), removeItem: (k: string) => void delete data[k] };
}
afterEach(() => vi.unstubAllGlobals());

describe('this device’s game stays here', () => {
  it('is said once, and the save is not touched', () => {
    const s = storage({ [SAVE_KEY]: '{"any": "bytes"}' });
    expect(deviceStaysOnce(s)).toBe(DEVICE_STAYS);
    expect(deviceStaysOnce(s)).toBe('');
    expect(s.data[SAVE_KEY]).toBe('{"any": "bytes"}');
    expect(Object.keys(s.data).filter((k) => k !== SAVE_KEY)).toEqual(['sow.device-note']);
  });

  it('has nothing to say, and stores nothing, without a game on this device', () => {
    const s = storage({});
    expect(deviceStaysOnce(s)).toBe('');
    expect(s.data).toEqual({});
  });

  it('says nothing where it could not remember that it did', () => {
    const s = { ...storage({ [SAVE_KEY]: '{}' }), setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(deviceStaysOnce(s)).toBe('');
    vi.stubGlobal('localStorage', undefined);
    expect(deviceStaysOnce()).toBe('');
  });
});
