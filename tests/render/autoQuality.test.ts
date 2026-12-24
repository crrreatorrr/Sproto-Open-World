import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveQuality, type DeviceEnv } from '../../src/render/autoQuality';

const phone = (o: Partial<DeviceEnv> = {}): DeviceEnv => ({ coarsePointer: true, shortSide: 390, ...o });
const tablet = (o: Partial<DeviceEnv> = {}): DeviceEnv => ({ coarsePointer: true, shortSide: 820, ...o });
const computer = (o: Partial<DeviceEnv> = {}): DeviceEnv => ({ coarsePointer: false, shortSide: 900, ...o });

describe('the Automatic graphics quality', () => {
  it('leaves a quality the player chose alone, whatever the device', () => {
    for (const level of ['low', 'medium', 'high'] as const) {
      for (const env of [phone(), tablet(), computer({ memory: 1, cores: 1 })]) expect(resolveQuality(level, env)).toBe(level);
    }
  });

  it('is Low on every phone', () => {
    // An iPhone says nothing about its memory. The largest phones are still phones, however strong.
    expect(resolveQuality('auto', phone({ cores: 6 }))).toBe('low');
    expect(resolveQuality('auto', phone({ shortSide: 440 }))).toBe('low');
    expect(resolveQuality('auto', phone({ shortSide: 480, memory: 8, cores: 8 }))).toBe('low');
  });

  it('is Medium at most on a tablet, and Low on one with little memory', () => {
    expect(resolveQuality('auto', tablet({ cores: 8 }))).toBe('medium');
    expect(resolveQuality('auto', tablet({ shortSide: 1032, memory: 8, cores: 10 }))).toBe('medium');
    expect(resolveQuality('auto', tablet({ shortSide: 600, memory: 4, cores: 8 }))).toBe('low');
  });

  it('stays High on a computer', () => {
    expect(resolveQuality('auto', computer({ memory: 8, cores: 8 }))).toBe('high');
    // Safari and Firefox don't tell the memory, and Firefox's privacy mode says two cores to everyone.
    expect(resolveQuality('auto', computer({ cores: 2 }))).toBe('high');
    expect(resolveQuality('auto', computer())).toBe('high');
    // A small window or a small screen is not a phone: it has a mouse.
    expect(resolveQuality('auto', computer({ shortSide: 390 }))).toBe('high');
    expect(resolveQuality('auto', computer({ memory: 4, cores: 8 }))).toBe('high');
  });

  it('drops on a computer that says it is clearly weak', () => {
    expect(resolveQuality('auto', computer({ memory: 4, cores: 4 }))).toBe('medium');
    expect(resolveQuality('auto', computer({ memory: 2, cores: 8 }))).toBe('low');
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

  it('is the same on every visit in Brave, which makes up new numbers for each', async () => {
    const visit = async (coarse: boolean, brave: boolean, deviceMemory: number, hardwareConcurrency: number) => {
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' && coarse }));
      vi.stubGlobal('screen', { width: 1180, height: 820 });
      vi.stubGlobal('navigator', { deviceMemory, hardwareConcurrency, ...(brave ? { brave: {} } : {}) });
      return (await load())('auto');
    };
    for (const [memory, cores] of [[0.5, 2], [2, 8], [4, 4], [8, 2]]) {
      expect(await visit(false, true, memory, cores), `a computer that says ${memory} GB`).toBe('high');
      expect(await visit(true, true, memory, cores), `a tablet that says ${memory} GB`).toBe('medium');
    }
    // Any other browser's word still counts, on a weak computer as on a tablet.
    expect(await visit(false, false, 2, 8)).toBe('low');
    expect(await visit(false, false, 4, 4)).toBe('medium');
    expect(await visit(true, false, 4, 8)).toBe('low');
  });

  it('is High where nothing can be read', async () => {
    vi.stubGlobal('matchMedia', undefined);
    vi.stubGlobal('screen', undefined);
    vi.stubGlobal('navigator', undefined);
    expect((await load())('auto')).toBe('high');
  });
});
