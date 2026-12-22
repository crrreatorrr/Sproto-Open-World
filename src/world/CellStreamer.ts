import * as THREE from 'three';
import type { Priority, RequestQueue, Ticket } from '../assets/RequestQueue';
import { CELL_BIN_BYTES, cellColliders, sampleHeight } from '../content/world/codec';
import { cellKey, cellOf, type CellColliders, type CellData, type CellEntry } from '../content/world/format';
import { FarTerrain } from './FarTerrain';
import { Horizon } from './Horizon';
import { PropInstancer, type PropHost } from './PropInstancer';
import { publicUrl, type Region } from './RegionManifest';
import { FAILED_AGAIN_MS, RETRY_DELAYS_MS, groundCells, planRings, prefetchCells, prefetchSeconds, withRetry, type CellLevel, type CellXZ } from './rings';
import type { TerrainBuilder } from './TerrainBuilder';
import { TerrainChunk, terrainMaterial } from './TerrainChunk';
import type { UploadBudget } from './UploadBudget';

/**
 * The sim's side of streaming, exactly as SimWorld exposes it (the app never touches Rapier):
 * colliders go in through loadCell (queued, built at the top of a tick, ≤ 96 per tick) and out
 * through unloadCell.
 */
export interface CellSink {
  loadCell(c: CellColliders): void;
  /** False when the sim refuses (an anchored cell: someone stands on it); its colliders stay. */
  unloadCell(cx: number, cz: number): boolean | void;
}

/** What the streamer reads from the ReadonlySimView. */
export interface CellView {
  cellAnchors(): [number, number][];
  cellReady(cx: number, cz: number): boolean;
  readonly waitingForGround: boolean;
}

export interface StreamerHost {
  queue: RequestQueue;
  builder: TerrainBuilder;
  uploads: UploadBudget;
  props: PropHost;
  grass: THREE.Texture;
  rock: THREE.Texture;
  sleep(ms: number): Promise<void>;
}

interface Payload {
  bin: ArrayBuffer;
  json: CellData;
}

interface Fetch {
  promise: Promise<Payload>;
  tickets: Ticket<unknown>[];
  priority: Priority;
  cancelled: boolean;
}

interface Cell {
  cx: number;
  cz: number;
  key: string;
  entry: CellEntry;
  level: CellLevel;
  priority: Priority;
  anchored: boolean;
  data: Payload | null;
  fetching: boolean;
  failed: boolean;
  /** How often it has failed since it was asked for: the least tried goes first when failed cells are tried again. */
  fails: number;
  heights: Float32Array | null;
  chunk: TerrainChunk | null;
  /** When this cell's ground first showed (host clock, ms): it dithers in from then. */
  shownAt: number;
  /** Terrain resolution this cell should show (world/rings.ts `terrainRes`). */
  res: 64 | 32 | 16;
  /** Resolution being built in the worker (0: none). */
  building: number;
  colliders: boolean;
  shapes?: CellColliders['shapes'];
  props: boolean;
  /** Bumped when the cell unloads, so late async results for it are dropped. */
  gen: number;
}

/**
 * Raw cell payloads kept after a cell unloads (and prefetched ones), about 25 KiB each: enough for
 * the widest view (13 × 13 cells with its hysteresis ring) and what was just left behind.
 */
const CACHE_CELLS = 260;
/** Worker builds in flight at once. */
const MAX_BUILDS = 4;
/** Prefetch only while the shared queue is this short, so it never delays a needed cell. */
const PREFETCH_QUEUE_LIMIT = 6;
/** Cells this coarse are far ground: merged per block instead of drawn one by one. */
const FAR_RES = 16;
const FAR_BLOCKS_PER_FRAME = 6;
/** A cell's ground takes this long to dither in over the horizon (ms). */
export const CELL_FADE_MS = 400;

export interface StreamerCounters {
  /** Cells with terrain showing, and by level. */
  loaded: number;
  active: number;
  visual: number;
  /** Cells wanted but without data yet. */
  pending: number;
  /** Cell fetches waiting in the shared queue, and running. */
  queued: number;
  inFlight: number;
  fetched: number;
  prefetched: number;
  unloaded: number;
  retries: number;
  failed: number;
  builds: number;
  collidersLoaded: number;
  collidersUnloaded: number;
  cached: number;
}

/**
 * Streams a region's cells around the player (plan §3.2–3.4): ring policy from world/rings.ts,
 * fetches through the shared NOW/LATER queue with 3 retries, decode and meshing in
 * terrain.worker.ts, ≤ 4 geometry uploads per frame, colliders into the sim for Active cells, and
 * props into the global instancer. The horizon fills every cell without terrain.
 */
export class CellStreamer {
  readonly root = new THREE.Group();
  readonly props: PropInstancer;
  readonly horizon: Horizon;
  private readonly terrain = new THREE.Group();
  private readonly material: THREE.MeshStandardMaterial;
  /** Far cells' coarse ground, drawn a 256 m block at a time (world/FarTerrain.ts). */
  private readonly farMaterial: THREE.MeshStandardMaterial;
  private readonly far: FarTerrain;
  private readonly cells = new Map<string, Cell>();
  private readonly cache = new Map<string, Payload>();
  private readonly fetches = new Map<string, Fetch>();
  private sink: CellSink | null = null;
  private maskDirty = true;
  /** What the last plan was made from, the cells it wants (in request order), and whether to plan again. */
  private planKey = '';
  private planUnsettled = true;
  private readonly wanted: Cell[] = [];
  /**
   * Failed cells come back by themselves: one at a time is tried again (`probe`), further apart each
   * time it fails too, and once one shows its ground the rest are asked for as well. So a network
   * that is away is asked gently, and one missing file doesn't hold the others back.
   */
  private probe: Cell | null = null;
  private probeAt = 0;
  private probeFails = 0;
  /** No looking ahead before this (host clock, ms): a prefetch just failed. */
  private prefetchAt = 0;
  private readonly onOnline = (): void => this.retryFailed();
  /** Rings of cells shown around the player (world/rings.ts `viewRings`). */
  private shownRings = 2;
  readonly counters: StreamerCounters = {
    loaded: 0, active: 0, visual: 0, pending: 0, queued: 0, inFlight: 0, fetched: 0, prefetched: 0, unloaded: 0, retries: 0, failed: 0, builds: 0,
    collidersLoaded: 0, collidersUnloaded: 0, cached: 0,
  };

  constructor(readonly region: Region, private readonly host: StreamerHost) {
    const m = region.manifest;
    this.root.name = 'world';
    this.terrain.name = 'terrain';
    this.horizon = new Horizon(m);
    this.material = terrainMaterial(host.grass, host.rock, m.splatLayers, this.horizon.uniforms);
    this.farMaterial = terrainMaterial(host.grass, host.rock, m.splatLayers, this.horizon.uniforms, true);
    this.far = new FarTerrain(this.terrain, this.farMaterial);
    this.props = new PropInstancer(m.props, host.props);
    this.root.add(this.terrain, this.props.root, this.horizon.root);
    window.addEventListener('online', this.onOnline);
  }

  /** The terrain materials (a cell's own mesh, and merged far ground), for warming their programs before the first cell shows. */
  get terrainMaterials(): THREE.Material[] {
    return [this.material, this.farMaterial];
  }

  /** Start sending colliders to a sim (a new SimWorld has none, so every Active cell goes again). */
  attach(sink: CellSink): void {
    this.sink = sink;
    for (const c of this.cells.values()) c.colliders = false;
  }

  /** The sim is going away: forget what it had. */
  detach(): void {
    this.sink = null;
    for (const c of this.cells.values()) c.colliders = false;
  }

  /** How far the world is shown: rings of cells, and the props' draw-distance scale (the graphics quality). */
  setView(rings: number, scale: number, ahead?: number): void {
    this.shownRings = rings;
    this.props.configure(rings, scale, ahead);
  }

  /**
   * One frame of streaming around `focus` (the player, or the title camera's spot). `view` is the
   * sim's view while playing (anchors). `look` is where the camera is and which way it faces on the
   * ground plane: what is in front of it is asked for first.
   */
  update(focus: { x: number; z: number; vx: number; vz: number }, view: CellView | null, look?: { x: number; z: number; dx: number; dz: number }): void {
    const cs = this.region.cellSize;
    const players: CellXZ[] = [cellOf(focus.x, focus.z)];
    const anchors = view ? view.cellAnchors() : [];
    // The plan only changes when the player crosses into another cell, an anchor moves, the camera
    // turns to another eighth of the compass or the view setting changes: until then last frame's
    // stands, and the cells it wants are only moved along.
    let planKey = `${players[0][0]},${players[0][1]}|${this.shownRings}`;
    for (const a of anchors) planKey += `|${a[0]},${a[1]}`;
    if (look) planKey += `|${Math.floor(look.x / cs)},${Math.floor(look.z / cs)},${Math.round(Math.atan2(look.dz, look.dx) / (Math.PI / 4))}`;
    if (planKey !== this.planKey || this.planUnsettled) {
      const current = new Map<string, CellLevel>();
      for (const c of this.cells.values()) current.set(c.key, c.level);
      const plan = planRings({ players, anchors, current, inRegion: this.region.has, rings: this.shownRings, view: look });
      // A plan that changed a cell's level may read differently next frame (the hysteresis ring
      // goes by what is loaded): plan once more, then it has settled.
      let changed = plan.unload.length > 0;
      for (const k of plan.unload) this.unload(this.cells.get(k)!);
      this.wanted.length = 0;
      for (const w of plan.want) {
        let c = this.cells.get(w.key);
        if (!c) {
          c = this.makeCell(w.cx, w.cz, w.level);
          this.cells.set(w.key, c);
          changed = true;
        }
        if (c.level !== w.level) changed = true;
        c.level = w.level;
        c.res = w.res;
        c.anchored = w.anchored;
        if (c.priority !== w.priority) {
          c.priority = w.priority;
          if (w.priority === 'now') this.promote(c.key);
        }
        this.wanted.push(c);
      }
      this.planKey = planKey;
      this.planUnsettled = changed;
    }

    this.tryFailed();
    for (const c of this.wanted) this.pump(c);

    // Prefetch along the velocity, further at speed: raw data only, into the cache.
    if (this.host.queue.queued < PREFETCH_QUEUE_LIMIT && this.host.props.now() >= this.prefetchAt) {
      const skip = new Set<string>([...this.cells.keys(), ...this.cache.keys(), ...this.fetches.keys()]);
      const ahead = prefetchSeconds(Math.hypot(focus.vx, focus.vz));
      for (const [cx, cz] of prefetchCells({ x: focus.x, z: focus.z }, { x: focus.vx, z: focus.vz }, cs, this.region.has, skip, ahead)) {
        if (this.host.queue.queued >= PREFETCH_QUEUE_LIMIT) break;
        this.request(cx, cz, 'later').then(
          () => this.counters.prefetched++,
          () => (this.prefetchAt = this.host.props.now() + FAILED_AGAIN_MS[0]),
        );
      }
    }

    // Far ground whose cells came or went is merged again, a few blocks a frame.
    this.far.flush(FAR_BLOCKS_PER_FRAME);
    if (this.maskDirty) {
      // While any cell is still fading in, the mask is written again next frame.
      this.maskDirty = false;
      const now = this.host.props.now();
      const shown: [number, number, number][] = [];
      for (const c of this.cells.values()) {
        if (!c.chunk) continue;
        // Far ground shows once its block has been merged: the fade starts then.
        if (this.far.has(c.chunk) && !this.far.shown(c.chunk)) c.shownAt = now;
        const fade = Math.min(1, (now - c.shownAt) / CELL_FADE_MS);
        if (fade < 1) this.maskDirty = true;
        shown.push([c.cx, c.cz, fade]);
      }
      this.horizon.setLoaded(shown);
    }
    this.count();
  }

  private makeCell(cx: number, cz: number, level: CellLevel): Cell {
    const key = cellKey(cx, cz);
    return {
      cx, cz, key, entry: this.region.entry(cx, cz)!, level, priority: 'later', anchored: false, data: null, fetching: false, failed: false, fails: 0,
      heights: null, chunk: null, shownAt: 0, res: level === 'active' ? 64 : 32, building: 0, colliders: false, props: false, gen: 0,
    };
  }

  /** Move one cell along: fetch, build at its level's resolution, colliders, props. */
  private pump(c: Cell): void {
    if (!c.data && !c.fetching && !c.failed) {
      const cached = this.cache.get(c.key);
      if (cached) {
        this.touch(c.key, cached);
        c.data = cached;
      } else this.fetchFor(c);
    }
    const res = c.res;
    if (c.data && !c.building && c.chunk?.res !== res && this.host.builder.inFlight < MAX_BUILDS) this.build(c, res);

    const sink = this.sink;
    if (sink) {
      if (c.level === 'active' && c.heights && c.data && !c.colliders) {
        const payload = cellColliders(c.data.json, c.heights, this.region.manifest);
        c.shapes = payload.shapes;
        sink.loadCell(payload);
        c.colliders = true;
        this.counters.collidersLoaded++;
      } else if (c.level === 'visual' && c.colliders && !c.anchored && sink.unloadCell(c.cx, c.cz) !== false) {
        c.colliders = false;
        this.counters.collidersUnloaded++;
      }
    }
    // Props arrive with the terrain, so nothing floats over the horizon mesh.
    if (c.chunk && c.data && !c.props) {
      this.props.addCell(c.cx, c.cz, c.data.json);
      c.props = true;
    }
  }

  private fetchFor(c: Cell): void {
    c.fetching = true;
    const gen = c.gen;
    this.request(c.cx, c.cz, c.priority).then(
      (p) => {
        if (c.gen !== gen) return;
        c.fetching = false;
        c.data = p;
      },
      (err: unknown) => {
        if (c.gen !== gen) return;
        c.fetching = false;
        if (err instanceof Error && (err.name === 'CancelledError' || err.name === 'AbortError')) return;
        this.fail(c);
        console.warn(`[world] cell ${c.key} failed to load after ${RETRY_DELAYS_MS.length} retries`, err);
      },
    );
  }

  private fail(c: Cell): void {
    c.failed = true;
    c.fails++;
    this.counters.failed++;
    const now = this.host.props.now();
    if (c === this.probe) {
      this.probe = null;
      this.probeFails++;
    } else if (this.probeAt > now) return;
    this.probeAt = now + FAILED_AGAIN_MS[Math.min(this.probeFails, FAILED_AGAIN_MS.length - 1)];
  }

  /** Give the next failed cell another go, when it is time. */
  private tryFailed(): void {
    if (this.probe || this.host.props.now() < this.probeAt) return;
    let next: Cell | null = null;
    for (const c of this.wanted) if (c.failed && (!next || c.fails < next.fails)) next = c;
    if (!next) return;
    next.failed = false;
    this.probe = next;
  }

  /** Fetch a cell's .bin and .json (two queued requests, each retried), shared by cells and prefetch. */
  private request(cx: number, cz: number, priority: Priority): Promise<Payload> {
    const key = cellKey(cx, cz);
    const have = this.cache.get(key);
    if (have) return Promise.resolve(have);
    const existing = this.fetches.get(key);
    if (existing) {
      if (priority === 'now') this.promote(key);
      return existing.promise;
    }
    const entry = this.region.entry(cx, cz)!;
    const f: Fetch = { promise: null!, tickets: [], priority, cancelled: false };
    const get = <T>(path: string, read: (r: Response) => Promise<T>): Promise<T> => {
      let tries = 0;
      return withRetry(
        () => {
          // A wrong body stays in the browser's cache (cells are immutable there): go round it.
          const cache = tries++ ? 'reload' : 'default';
          const t = this.host.queue.run(async (signal) => {
            const r = await fetch(publicUrl(path, entry.v), { signal, cache });
            if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
            return read(r);
          }, f.priority);
          f.tickets.push(t);
          return t.promise;
        },
        this.host.sleep,
        () => !f.cancelled,
        RETRY_DELAYS_MS,
        () => this.counters.retries++,
      );
    };
    // An answer can be 200 and still not be the file (a Wi-Fi sign-in page, a cut-off download).
    const bin = get(entry.bin, async (r) => {
      const b = await r.arrayBuffer();
      if (b.byteLength !== CELL_BIN_BYTES) throw new Error(`${entry.bin}: ${b.byteLength} bytes, not ${CELL_BIN_BYTES}`);
      return b;
    });
    const json = get(entry.json, async (r) => {
      const d = (await r.json()) as CellData | null;
      if (d?.cx !== cx || d.cz !== cz || !d.props) throw new Error(`${entry.json}: not cell ${key}`);
      return d;
    });
    f.promise = Promise.all([bin, json]).then(
      ([bin, json]) => {
        this.fetches.delete(key);
        const p = { bin, json };
        this.touch(key, p);
        this.counters.fetched++;
        return p;
      },
      (err: unknown) => {
        this.fetches.delete(key);
        throw err;
      },
    );
    this.fetches.set(key, f);
    return f.promise;
  }

  private promote(key: string): void {
    const f = this.fetches.get(key);
    if (!f || f.priority === 'now') return;
    f.priority = 'now';
    for (const t of f.tickets) t.promote();
  }

  /** LRU insert. */
  private touch(key: string, p: Payload): void {
    this.cache.delete(key);
    this.cache.set(key, p);
    while (this.cache.size > CACHE_CELLS) {
      const oldest = this.cache.keys().next().value!;
      this.cache.delete(oldest);
    }
  }

  private build(c: Cell, res: 64 | 32 | 16): void {
    c.building = res;
    const gen = c.gen;
    this.counters.builds++;
    this.host.builder.build(c.data!.bin, this.region.manifest.heightRange, c.cx, c.cz, res).then(
      (r) => {
        if (c.gen !== gen) return;
        c.fails = 0;
        if (c === this.probe) this.retryFailed();
        c.heights = r.heights;
        // The mesh goes up within the per-frame upload budget; colliders don't wait for it.
        this.host.uploads.geometry(() => {
          c.building = 0;
          if (c.gen !== gen) return;
          const chunk = new TerrainChunk(c.cx, c.cz, r.mesh, this.material);
          // A first mesh fades in; a finer or coarser one for the same cell just takes its place.
          if (!c.chunk) c.shownAt = this.host.props.now();
          if (c.chunk) {
            this.far.remove(c.chunk);
            c.chunk.dispose();
          }
          c.chunk = chunk;
          // Coarse (far) ground goes into its block's mesh; nearer ground is drawn as its own.
          if (chunk.res === FAR_RES) this.far.add(chunk);
          else this.terrain.add(chunk.mesh);
          this.maskDirty = true;
        });
      },
      (err: unknown) => {
        if (c.gen !== gen) return;
        c.building = 0;
        // Nothing to keep: the next try fetches the cell again.
        c.data = null;
        this.cache.delete(c.key);
        this.fail(c);
        console.warn(`[world] cell ${c.key} could not be built`, err);
      },
    );
  }

  private unload(c: Cell): void {
    c.gen++;
    const f = this.fetches.get(c.key);
    if (f && c.fetching && f.priority === 'later') {
      // Still waiting in the queue for a cell that's gone: drop it (a running request finishes
      // into the cache).
      f.cancelled = true;
      for (const t of f.tickets) t.cancel();
    }
    if (c.chunk) {
      this.far.remove(c.chunk);
      c.chunk.dispose();
      c.chunk = null;
      this.maskDirty = true;
    }
    if (c.props) this.props.removeCell(c.cx, c.cz);
    if (c.colliders && this.sink && this.sink.unloadCell(c.cx, c.cz) !== false) this.counters.collidersUnloaded++;
    if (c === this.probe) this.probe = null;
    this.cells.delete(c.key);
    this.counters.unloaded++;
  }

  /** Every cell that failed its retries gets another go now (the veil's Retry, or the network is back). */
  retryFailed(): void {
    this.probe = null;
    this.probeAt = 0;
    this.probeFails = 0;
    this.prefetchAt = 0;
    for (const c of this.cells.values()) c.failed = false;
  }

  /**
   * The ground around the player has colliders in the sim (plan §3.2: Loading → Playing needs the
   * whole 3 × 3; `playing` asks only for what is near, see `groundCells`). Cells outside the region
   * don't count.
   */
  groundReady(view: CellView, x: number, z: number, playing = false): boolean {
    if (view.waitingForGround) return false;
    return groundCells(x, z, playing).every(([cx, cz]) => !this.region.has(cx, cz) || view.cellReady(cx, cz));
  }

  /** Reuse the fixed shapes while their cell is resident. */
  readonly obstacles = (cx: number, cz: number) => this.cells.get(cellKey(cx, cz))?.shapes;

  /** Terrain height (m) at a world point, if its cell's heights are decoded. */
  heightAt(x: number, z: number): number | null {
    const [cx, cz] = cellOf(x, z);
    const c = this.cells.get(cellKey(cx, cz));
    return c?.heights ? sampleHeight(c.heights, cx, cz, x, z) : null;
  }

  /** A cell's raw payload once its terrain is showing, for the grass to scatter over. */
  grassSource(cx: number, cz: number): { bin: ArrayBuffer; json: CellData } | null {
    const c = this.cells.get(cellKey(cx, cz));
    return c?.chunk && c.data ? c.data : null;
  }

  /** Loaded cells by level, for the overlay's ring view. */
  rings(): { key: string; cx: number; cz: number; level: CellLevel; shown: boolean; colliders: boolean }[] {
    return [...this.cells.values()].map((c) => ({ key: c.key, cx: c.cx, cz: c.cz, level: c.level, shown: !!c.chunk, colliders: c.colliders }));
  }

  private count(): void {
    const k = this.counters;
    k.loaded = k.active = k.visual = k.pending = 0;
    for (const c of this.cells.values()) {
      if (c.chunk) k.loaded++;
      if (c.level === 'active') k.active++;
      else k.visual++;
      if (!c.data) k.pending++;
    }
    k.queued = this.host.queue.queued;
    k.inFlight = this.host.queue.active;
    k.cached = this.cache.size;
  }

  dispose(): void {
    window.removeEventListener('online', this.onOnline);
    this.wanted.length = 0;
    for (const c of [...this.cells.values()]) this.unload(c);
    for (const f of this.fetches.values()) {
      f.cancelled = true;
      for (const t of f.tickets) t.cancel();
    }
    this.fetches.clear();
    this.cache.clear();
    this.props.dispose();
    this.far.dispose();
    this.horizon.dispose();
    this.material.dispose();
    this.farMaterial.dispose();
    this.root.removeFromParent();
  }
}
