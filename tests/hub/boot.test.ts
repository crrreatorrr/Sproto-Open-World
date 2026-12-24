import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The start of the page (src/main.ts). A return from the hub's sign-in brings the address the player
 * left, and App reads the address while its module loads: the hub visit has to put it back first.
 * The arena never touches the hub, and a page without a fragment loads as before.
 */
const log = vi.hoisted(() => [] as string[]);
const page = { location: { search: '', hash: '' }, back: '', broken: false };

vi.mock('../../src/app/PvpArenaMode', () => ({ startPvpArena: () => void log.push('arena starts') }));
vi.mock('../../src/debug/qa', () => ({ installQa: () => {} }));
vi.mock('../../src/debug/placementEditor', () => ({ installPlacementEditor: () => {} }));

async function boot(search: string, hash: string): Promise<string[]> {
  log.length = 0;
  Object.assign(page.location, { search, hash });
  vi.resetModules();
  // Registered again for every start: a module that a start loads is logged each time.
  vi.doMock('../../src/hub/link', () => {
    log.push('hub loads');
    return {
      beginPageVisit: () => {
        log.push('visit begins');
        if (page.broken) throw new Error('no storage');
        page.location.search = page.back;
        page.location.hash = '';
      },
    };
  });
  vi.doMock('../../src/app/App', () => {
    log.push(`app reads "${page.location.search}${page.location.hash}"`);
    return { startPhysics: () => Promise.resolve(), App: class { start() { log.push('app starts'); } } };
  });
  await import('../../src/main');
  await vi.waitFor(() => expect(log.some((l) => l.endsWith('starts'))).toBe(true));
  return [...log];
}

describe('the start of the page', () => {
  beforeEach(() => {
    Object.assign(page, { back: '', broken: false });
    vi.stubGlobal('window', { location: page.location, addEventListener() {} });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {}, length: 0, key: () => null });
    vi.stubGlobal('document', { addEventListener() {}, getElementById: () => null });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('back from the hub’s sign-in, App loads with the address the player left', async () => {
    page.back = '?seed=3';
    expect(await boot('', '#t=ticket&state=abc')).toEqual(['hub loads', 'visit begins', 'app reads "?seed=3"', 'app starts']);
  });

  it('without a fragment the hub is not loaded before the game', async () => {
    expect(await boot('?seed=3', '')).toEqual(['app reads "?seed=3"', 'app starts']);
  });

  it('a visit that cannot begin does not stop the game', async () => {
    page.broken = true;
    expect(await boot('', '#t=ticket')).toEqual(['hub loads', 'visit begins', 'app reads "#t=ticket"', 'app starts']);
  });

  it('the arena starts without the hub, even with a ticket in the address', async () => {
    expect(await boot('?pvp=1', '#t=ticket&state=abc')).toEqual(['arena starts']);
  });

  it('nothing the arena imports reaches the hub', () => {
    const src = path.join(__dirname, '../../src');
    const seen = new Set<string>();
    const outside: string[] = [];
    const walk = (file: string): void => {
      if (seen.has(file)) return;
      seen.add(file);
      const code = fs.readFileSync(file, 'utf8').replace(/^\s*import type .*$/gm, '');
      for (const [, spec] of code.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
        if (!spec.startsWith('.')) {
          outside.push(spec);
          continue;
        }
        const base = path.resolve(path.dirname(file), spec);
        const hit = [`${base}.ts`, path.join(base, 'index.ts')].find((f) => fs.existsSync(f));
        if (hit) walk(hit);
      }
    };
    walk(path.join(src, 'app/PvpArenaMode.ts'));
    expect(seen.size).toBeGreaterThan(20);
    expect([...seen].filter((f) => f.startsWith(path.join(src, 'hub')))).toEqual([]);
    expect(outside.filter((s) => s.startsWith('@metaverse/'))).toEqual([]);
  });
});
