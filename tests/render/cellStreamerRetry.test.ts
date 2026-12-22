import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestQueue } from '../../src/assets/RequestQueue';
import { decodeCellBin } from '../../src/content/world/codec';
import type { RegionManifest } from '../../src/content/world/format';
import { CellStreamer, type StreamerHost } from '../../src/world/CellStreamer';
import { Region } from '../../src/world/RegionManifest';
import { buildTerrainMesh } from '../../src/world/terrainMesh';

/**
 * Cells that failed to load come back by themselves (QA EDGE-02), and a wrong body is thrown away
 * and fetched again, never kept and rebuilt (QA EDGE-03). The baked Sproutvale cells behind a fake
 * network, with the streamer's frames run on fake time.
 */

const PUBLIC = resolve(__dirname, '../../public');
const manifest = JSON.parse(readFileSync(resolve(PUBLIC, 'world/sproutvale/region.json'), 'utf8')) as RegionManifest;
const FRAME_MS = 50;

interface Net {
  up: boolean;
  /** Answers 200 with these bytes in place of the file, while it returns something. */
  wrong(path: string, init?: RequestInit): string | null;
  requests: { path: string; at: number; cache: string | undefined }[];
}

let net: Net;
let streamer: CellStreamer;
let builds: number;
let failBuild: (cx: number, cz: number) => boolean;
const online: (() => void)[] = [];

const start = manifest.playerStart.pos;
const focus = { x: start[0], z: start[2], vx: 0, vz: 0 };

async function run(ms: number): Promise<void> {
  for (let t = 0; t < ms; t += FRAME_MS) {
    streamer.update(focus, null);
    await vi.advanceTimersByTimeAsync(FRAME_MS);
  }
}

const missing = (): number => streamer.rings().filter((r) => !r.shown).length;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  net = { up: true, wrong: () => null, requests: [] };
  builds = 0;
  failBuild = () => false;
  online.length = 0;
  vi.stubGlobal('window', {
    addEventListener: (type: string, fn: () => void) => void (type === 'online' && online.push(fn)),
    removeEventListener: (type: string, fn: () => void) => void (type === 'online' && online.splice(online.indexOf(fn), 1)),
  });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const path = url.replace(/^\//, '').replace(/\?.*$/, '');
    net.requests.push({ path, at: Date.now(), cache: init?.cache });
    if (!net.up) throw new TypeError('Failed to fetch');
    const wrong = net.wrong(path, init);
    return new Response(wrong ?? readFileSync(resolve(PUBLIC, path)), { status: 200 });
  });
  const host: StreamerHost = {
    queue: new RequestQueue(6),
    builder: {
      inFlight: 0,
      build: async (bin: ArrayBuffer, range: { min: number; max: number }, cx: number, cz: number, res: 64 | 32 | 16) => {
        builds++;
        if (failBuild(cx, cz)) throw new Error('terrain worker: gone');
        const { heights, splat } = decodeCellBin(bin, range);
        return { heights, mesh: buildTerrainMesh(heights, splat, cx, cz, res) };
      },
    } as never,
    uploads: { geometry: (job: () => void) => job() } as never,
    props: {
      grain: new THREE.Texture(),
      load: () => new Promise(() => {}),
      uploadTexture: async () => {},
      compile: async () => {},
      now: () => Date.now(),
    } as never,
    grass: new THREE.Texture(),
    rock: new THREE.Texture(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
  streamer = new CellStreamer(new Region(manifest), host);
});

afterEach(() => {
  streamer.dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('cells that failed to load', () => {
  it('load by themselves once the network is back, with no Retry', async () => {
    net.up = false;
    await run(10_000);
    expect(streamer.rings().length).toBeGreaterThan(8);
    expect(missing()).toBe(streamer.rings().length);
    net.up = true;
    await run(14_000);
    expect(missing()).toBe(0);
  });

  it('ask gently while the network stays away', async () => {
    net.up = false;
    await run(10_000);
    const from = net.requests.length;
    await run(60_000);
    // One cell at a time, its two files with their short retries: not every missing cell at once.
    const asked = net.requests.length - from;
    expect(asked).toBeGreaterThan(0);
    expect(asked).toBeLessThan(80);
  });

  it('load at once when the browser says it is online again', async () => {
    net.up = false;
    await run(30_000);
    net.up = true;
    for (const fn of online) fn();
    await run(1_000);
    expect(missing()).toBe(0);
  });

  it('one file that is really gone does not hold the others back', async () => {
    const [cx, cz] = [Math.floor(start[0] / 64), Math.floor(start[2] / 64)];
    const gone = `world/sproutvale/cells/c_${cx}_${cz}.bin`;
    net.up = false;
    await run(10_000);
    net.up = true;
    net.wrong = (p) => (p === gone ? 'gone' : null);
    await run(40_000);
    expect(missing()).toBe(1);
  });

  it('stop listening for the network when the world goes', () => {
    expect(online).toHaveLength(1);
    streamer.dispose();
    expect(online).toHaveLength(0);
  });
});

describe('a wrong body', () => {
  for (const ext of ['bin', 'json']) {
    it(`in a .${ext} is fetched again, past the browser's own cache`, async () => {
      let bad: string | null = null;
      // The HTTP cache keeps the first answer (cells are immutable) until a request goes round it.
      net.wrong = (p, init) => {
        if (!p.endsWith(`.${ext}`)) return null;
        bad ??= p;
        if (p !== bad || init?.cache === 'reload') return null;
        return ext === 'bin' ? '<html>Sign in to the Wi-Fi</html>' : '{"error":"sign in"}';
      };
      await run(3_000);
      expect(bad).not.toBeNull();
      expect(missing()).toBe(0);
      expect(net.requests.filter((r) => r.path === bad)).toHaveLength(2);
    });
  }

  it('that cannot be built is dropped, not rebuilt every frame', async () => {
    let [bx, bz] = [NaN, NaN];
    failBuild = (cx, cz) => {
      if (Number.isNaN(bx)) [bx, bz] = [cx, cz];
      return cx === bx && cz === bz;
    };
    await run(1_000);
    const [before, fetches] = [builds, net.requests.length];
    await run(20_000);
    expect(missing()).toBe(1);
    expect(builds - before).toBeGreaterThan(0);
    expect(builds - before).toBeLessThan(8);
    expect(net.requests.length).toBeGreaterThan(fetches);
    failBuild = () => false;
    streamer.retryFailed();
    await run(1_000);
    expect(missing()).toBe(0);
  });
});
