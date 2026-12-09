import { afterEach, describe, expect, it, vi } from 'vitest';
import { failedModuleUrl, freshUrl, lazyImport, setImportUrl } from '../../src/app/lazyImport';

/** The parts of the deferred chunks' loader that need no browser (tests/e2e/lazy-import.mjs has the rest). */
describe('lazyImport', () => {
  afterEach(() => {
    setImportUrl((url) => import(/* @vite-ignore */ url));
    vi.restoreAllMocks();
  });

  it('reads the failed module from the browser messages', () => {
    expect(failedModuleUrl(new TypeError('Failed to fetch dynamically imported module: https://game.example/build/lateViews-DkK1VkOX.js'))).toBe('https://game.example/build/lateViews-DkK1VkOX.js');
    expect(failedModuleUrl(new TypeError('error loading dynamically imported module: http://localhost:5173/src/ui/gameMenu.ts?t=1'))).toBe('http://localhost:5173/src/ui/gameMenu.ts');
    expect(failedModuleUrl(new TypeError('Importing a module script failed.'))).toBeNull();
  });

  it('a fresh URL keeps the path and is new each try', () => {
    const a = freshUrl('https://g.example/build/feedback-abc.js', 1);
    expect(a.startsWith('https://g.example/build/feedback-abc.js?retry=1-')).toBe(true);
    expect(freshUrl('https://g.example/x.js?v=2', 2)).toMatch(/^https:\/\/g\.example\/x\.js\?v=2&retry=2-/);
  });

  it('retries the failed chunk under fresh URLs, and gives up after the retries', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const url = 'https://g.example/build/gameMenu-DOLZJhZY.js';
    const fail = () => Promise.reject(new TypeError(`Failed to fetch dynamically imported module: ${url}`));
    const asked: string[] = [];
    setImportUrl((u) => (asked.push(u), asked.length < 2 ? fail() : Promise.resolve({ ok: true })));
    await expect(lazyImport(fail, { label: 'x', stem: 'gameMenu', delayMs: 0, offerReload: false })).resolves.toEqual({ ok: true });
    expect(asked).toHaveLength(2);
    for (const u of asked) expect(u.startsWith(`${url}?retry=`)).toBe(true);

    asked.length = 0;
    setImportUrl((u) => (asked.push(u), fail()));
    await expect(lazyImport(fail, { label: 'x', stem: 'gameMenu', retries: 2, delayMs: 0, offerReload: false })).rejects.toThrow(/gameMenu/);
    expect(asked).toHaveLength(2);
  });
});
