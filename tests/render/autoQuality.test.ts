import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveQuality, type DeviceEnv } from '../../src/render/autoQuality';

const phone = (o: Partial<DeviceEnv> = {}): DeviceEnv => ({ coarsePointer: true, shortSide: 390, ...o });
const tablet = (o: Partial<DeviceEnv> = {}): DeviceEnv => ({ coarsePointer: true, shortSide: 820, ...o });
const computer = (o: Partial<DeviceEnv> = {}): DeviceEnv => ({ coarsePointer: false, shortSide: 900, ...o });

describe('the Automatic graphics quality', () => {
  it('leaves a quality the player chose alone, whatever the device', () => {
    for (const level of ['low', 'medium', 'high'] as const) {
      for (const env of [phone(), tablet(), computer({ memory: 1 })]) expect(resolveQuality(level, env)).toBe(level);
    }
  });

  it('is Low on every phone', () => {
    // An iPhone says nothing about its memory. The largest phones are still phones, however strong.
    expect(resolveQuality('auto', phone())).toBe('low');
    expect(resolveQuality('auto', phone({ shortSide: 440 }))).toBe('low');
    expect(resolveQuality('auto', phone({ shortSide: 480, memory: 8 }))).toBe('low');
  });

  it('is Medium at most on a tablet, and Low on one with little memory', () => {
    expect(resolveQuality('auto', tablet())).toBe('medium');
    expect(resolveQuality('auto', tablet({ shortSide: 1032, memory: 8 }))).toBe('medium');
    expect(resolveQuality('auto', tablet({ shortSide: 600, memory: 4 }))).toBe('low');
  });

  it('is High on a computer, whatever memory it reports: some browsers make that up', () => {
    for (const memory of [undefined, 0.5, 2, 4, 8]) expect(resolveQuality('auto', computer({ memory }))).toBe('high');
    // A small window or a small screen is not a phone: it has a mouse.
    expect(resolveQuality('auto', computer({ shortSide: 390 }))).toBe('high');
  });
});

describe('reading the device', () => {
  afterEach(() => vi.unstubAllGlobals());

  const load = async () => {
    vi.resetModules();
    return (await import('../../src/render/autoQuality')).deviceQuality;
  };

  it('goes by the pointer and the shorter side of the screen, and is settled for the visit', async () => {
    let coarse = true;
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' && coarse }));
    vi.stubGlobal('screen', { width: 844, height: 390 });
    vi.stubGlobal('navigator', { hardwareConcurrency: 6 });
    const deviceQuality = await load();
    expect(deviceQuality('auto')).toBe('low');
    // A mouse plugged into the phone in the middle of play changes nothing until the next visit.
    coarse = false;
    expect(deviceQuality('auto')).toBe('low');
    expect(deviceQuality('medium')).toBe('medium');
    expect((await load())('auto')).toBe('high');
  });

  it('is the same on every visit in Brave, which makes up a new memory size for each', async () => {
    const visit = async (coarse: boolean, brave: boolean, deviceMemory: number) => {
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' && coarse }));
      vi.stubGlobal('screen', { width: 1180, height: 820 });
      vi.stubGlobal('navigator', { deviceMemory, ...(brave ? { brave: {} } : {}) });
      return (await load())('auto');
    };
    for (const memory of [0.5, 1, 2, 4, 8]) {
      expect(await visit(false, true, memory), `a computer that says ${memory} GB`).toBe('high');
      expect(await visit(true, true, memory), `a tablet that says ${memory} GB`).toBe('medium');
    }
    // Another browser's word on a tablet still counts.
    expect(await visit(true, false, 4)).toBe('low');
  });

  it('is High where nothing can be read', async () => {
    vi.stubGlobal('matchMedia', undefined);
    vi.stubGlobal('screen', undefined);
    vi.stubGlobal('navigator', undefined);
    expect((await load())('auto')).toBe('high');
  });
});
