import * as THREE from 'three';
import type { WishingWell } from './WishingWell';
import { patchSporeGlaze, sporeHalos } from './SporeLight';
import { patchFlowingWater, patchRainbow, patchSpringWater, patchVertexColorGlow } from './Water';
import { patchRainWater } from './rainWater';
import { patchPaving } from './TerrainChunk';
import { patchAuroraWater } from './auroraWater';
import { patchTreeCanopy } from './treeCanopy';
import type { Priority } from '../assets/RequestQueue';
import type { CellData, PropKind } from '../content/world/format';
import { cellKey } from '../content/world/format';
import { layoutKey, lookKey } from './GeometryBatch';
import { PropBatch } from './PropBatch';
import { fadeMaterial, isGrained, type PropFadeShared } from './propFade';
import { PLACEHOLDER_PATH, loadPlaceholders } from '../render/placeholderLoader';
import { takeOverWater } from './water/modelShader';
import { ALOFT_M, ALOFT_OFF_M, MAX_VIEW_RINGS, NEAR_SHADOW_M, coverageM, distanceToCell, farDistanceToCell, propRanges, propTiers, type PropRange } from './rings';

/** A template nobody uses is kept this long in case it comes straight back (plan §3.3). */
export const TEMPLATE_GRACE_MS = 10_000;
/** A model is asked for when the camera is this far short of where it will first be drawn (San Andreas: 50 m). */
export const STREAM_AHEAD_M = 50;
/** The camera moves this far before cells are sorted into levels of detail again (m). */
const RECLASSIFY_M = 2;
/** What a sort allows for the camera moving before the next one (m). */
const SORT_SLACK_M = RECLASSIFY_M + 1;
/** The bake sizes `capacity` for a 7 × 7 window of cells (tools/bake-world.ts CAPACITY_WINDOW). */
const CAPACITY_WINDOW = 7;

/**
 * A model the bake places at most this many times in a window of cells is drawn in the batch of its
 * look (world/PropBatch.ts), with every other such model; one there are more of is instanced on its
 * own. A batch still costs the GPU one small draw per prop, so a forest doesn't belong in one.
 */
export const BATCH_MAX_CAPACITY = 32;

/** The two models a prop kind is drawn with: the detailed one up close, the simple one beyond. */
type Model = 'detail' | 'far';

/** What the instancer needs from the outside: loading, and GPU warm-up spread over frames. */
export interface PropHost {
  grain?: THREE.Texture;
  districtLight?: THREE.Texture;
  load(path: string, priority: Priority): Promise<THREE.Group>;
  /** Queue a texture upload (world/UploadBudget.ts). */
  uploadTexture(tex: THREE.Texture): Promise<void>;
  /** Compile an object's programs without stalling (renderer.compileAsync). */
  compile(obj: THREE.Object3D): Promise<void>;
  now(): number;
}

interface Template {
  path: string;
  refs: number;
  zeroSince: number | null;
  state: 'loading' | 'ready' | 'failed';
  parts: Part[];
  disposed: boolean;
}

/** A sub-mesh of a model. Its `material` is the fading copy everything that draws it uses. */
interface Part {
  geometry: THREE.BufferGeometry;
  source: THREE.Material | THREE.Material[];
  material: THREE.Material | THREE.Material[];
  /** Where it is when it shares a draw with other models: its batch, and its geometry's id there. */
  batch: { in: PropBatch; geometry: number } | null;
}

/**
 * One model's props in view, whichever kinds place it: an InstancedMesh per sub-mesh, sharing the
 * instance buffers, or its sub-meshes' instances in their batches. The ones that cast shadows come
 * first, so the shadow pass draws just those.
 */
interface Slot {
  id: string;
  model: Model;
  template: Template;
  meshes: THREE.InstancedMesh[];
  geometries: THREE.BufferGeometry[];
  /** Per batched part, the instance ids it has taken so far. */
  batched: { part: Part; ids: number[] }[];
  matrix: THREE.InstancedBufferAttribute;
  born: THREE.InstancedBufferAttribute;
  /** Per instance x, y: fades in between these distances; z, w: fades out between these (m). */
  fade: THREE.InstancedBufferAttribute;
  capacity: number;
  count: number;
  /** How many of them cast shadows (the first ones). */
  casters: number;
  /** What the buffers hold now (see `signature`). */
  sig: number;
}

/** One cell's props of one kind. */
interface CellKind {
  /** A small integer naming this (cell, kind) for slot signatures. */
  id: number;
  key: string;
  state: KindState;
  cell: PropCell;
  n: number;
  /** n × 16 floats, column-major, ready to copy into a slot. */
  matrices: Float32Array;
  minY: number;
  maxY: number;
  /** How far its props reach past the cell's own square (m): the cull box grows by this. */
  reach: number;
  /** Seconds at which the detailed and the simple set first showed this cell (-1: not yet). */
  bornHd: number;
  bornFar: number;
  tiers: { near: boolean; hd: boolean; far: boolean };
  /**
   * The cell lies across a swap distance: only its props on the right side of it go in the set
   * (`hd`: closer than the detailed model's reach; `far`: beyond where the simple one starts).
   */
  splitHd: boolean;
  splitFar: boolean;
  /** Template paths this cell keeps alive. */
  wantHd: boolean;
  wantFar: boolean;
  visible: boolean;
}

interface PropCell {
  key: string;
  cx: number;
  cz: number;
  kinds: Map<string, CellKind>;
}

interface KindState {
  key: string;
  kind: PropKind;
  range: PropRange;
  hdPath: string;
  farPath: string;
  cells: Set<CellKind>;
  /** Its props' fade distances with each model (see `Slot.fade`), and a number that changes when they do. */
  fades: Record<Model, THREE.Vector4>;
  fadeVersion: number;
}

/** A set being written: how many instances it has so far, and how many didn't fit. */
interface Fill {
  slot: Slot;
  count: number;
  dropped: number;
}

const BLACK = new THREE.Color(0);
const COURTYARD = new Set([
  'sprout_piazza', 'sprout_walk', 'sprout_standard', 'sprout_bed', 'sprout_blossom', 'sprout_apple', 'sprout_produce',
  'bellmere_mosaic', 'bellmere_standard', 'bellmere_urn',
  'river_baker_cottage', 'river_fruit_cart', 'river_flower_rail',
  'zen_teahouse', 'zen_belfry', 'zen_lantern_screen',
  'mountains_bellgate', 'mountains_beacon', 'mountains_starrail',
  'wf_telescope', 'wf_moon_rug', 'wf_crystal_lantern',
  'pacha_bookshop', 'pacha_mosaic', 'pacha_moonlamp',
  'rootdeep_cap_shop', 'rootdeep_living_arch', 'rootdeep_honeybells',
].map(name => `models/props/${name}.glb`));
const isFacade = (path: string) => (COURTYARD.has(path) && path.startsWith('models/props/sprout_')) ||
  /_(?:mosaic|bookshop|cap_shop|living_arch|teahouse|belfry|bellgate|house(?:_\w+)?|cottage|palace|inn|barn|silo|pagoda|temple|tower|workshop|tent|stall|spire|well|fountain|shed)\.glb$/.test(path);

const SCRATCH_A = new THREE.Vector4(), SCRATCH_B = new THREE.Vector4();

/** Kinds that never cast: the quarry's rock walls alone cost 158k shadow triangles. */
const NO_SHADOW: ReadonlySet<string> = new Set(['quarry_rock', 'bellmere_mosaic', 'pacha_mosaic', 'wf_moon_rug', 'sprout_piazza', 'sprout_walk']);

/** Water casts no shadow: light goes through it, and a pool's would fall inside its own basin. That saves a draw each. */
const isWater = (p: Part): boolean => !Array.isArray(p.source) && p.source.name.startsWith('fx_water');

/**
 * The global prop instancer. ONE InstancedMesh per model across every loaded cell and every kind that
 * places it, so draw calls scale with models, not cells; and the models there are only a few of share
 * one draw per look (world/PropBatch.ts). The way San Andreas drew its map objects, fitted to WebGL:
 *
 * - **A draw distance per kind, by size** (world/rings.ts `propRanges`): the detailed model out to
 *   `hd`, the simple one from there to `far`. Small things stop early; big ones reach as far as ground
 *   is loaded, and never further, so nothing appears out of thin air.
 * - **Fades, not pops** (world/propFade.ts): each prop is dithered in and out by its own distance to
 *   the camera, in the shader. A cell that straddles a swap distance feeds both models and each prop
 *   shows as exactly one. A cell that has just loaded dithers in over a moment.
 * - **Only what the camera can see is drawn.** Every frame the cells in view are worked out and each
 *   model's buffers hold just those cells' props. Buffers are rewritten only when what they hold changes.
 * - **Few shadow casters.** Only props near the camera, of kinds tall enough to matter, cast. They come
 *   first in their model's buffers, and the shadow pass draws no further.
 *
 * Templates are refcounted by the cells that want them, asked for 50 m before they are needed, and
 * disposed 10 s after the last cell lets go.
 */
export class PropInstancer {
  readonly root = new THREE.Group();
  well?: WishingWell;
  private wellTemplate?: Template;
  private readonly templates = new Map<string, Template>();
  private readonly slots = new Map<string, Slot>();
  /** The shared draws, by look and vertex layout. */
  private readonly batches = new Map<string, PropBatch>();
  /** How often the bake places each model in a window of cells, over every kind that uses it. */
  private readonly capacity: Record<Model, Map<string, number>> = { detail: new Map(), far: new Map() };
  private readonly cells = new Map<string, PropCell>();
  private readonly kinds = new Map<string, KindState>();
  private readonly shared: PropFadeShared = { cam: { value: new THREE.Vector3() }, time: { value: 0 } };
  // Near buildings carry the same atlas in their standalone GLBs. Share its upload,
  // material batches and lifetime across streaming cells, like the global brush grain.
  private readonly atlases = new Map<string, THREE.Texture>();
  private readonly uploads = new Map<THREE.Texture, Promise<void>>();
  private title = false;
  private readonly frustum = new THREE.Frustum();
  private readonly projView = new THREE.Matrix4();
  private readonly box = new THREE.Box3();
  private readonly origin = new THREE.Vector3(Infinity, 0, Infinity);
  private rings = 2;
  private scale = 1;
  /** Models are asked for this far short of where they are first drawn (m). */
  private ahead = STREAM_AHEAD_M;
  private aloft = false;
  /** Cells, templates or settings changed: sort every cell into its sets again. */
  private dirty = true;
  /** Bumped at every sort: a cell split by distance may hold different props on each side now. */
  private sortVersion = 0;
  /** The simple model is standing in for the detailed one (see `standIn`), per kind, at the last sort. */
  private readonly standing = new Set<string>();
  private nextId = 1;
  /** Instances that didn't fit their set's capacity (should stay 0; the bake sizes capacities). */
  overflow = 0;
  private readonly warned = new Set<string>();
  /** Scratch: what each set should hold this frame. */
  private readonly sources = new Map<string, CellKind[]>();

  constructor(private readonly table: Readonly<Record<string, PropKind>>, private readonly host: PropHost) {
    if (host.grain) this.shared.grain = { value: host.grain };
    this.root.name = 'props';
    for (const kind of Object.values(table)) {
      for (const [model, path] of [['detail', kind.path], ['far', kind.lod1Path ?? kind.path]] as const) {
        const sum = this.capacity[model];
        sum.set(path, (sum.get(path) ?? 0) + Math.max(1, kind.capacity));
      }
    }
  }

  /**
   * How far the world is shown: rings of cells loaded, the draw-distance scale (world/rings.ts), and
   * how far ahead of need models are asked for (0 behind the title, which has a download budget).
   */
  configure(rings: number, scale: number, ahead = STREAM_AHEAD_M, title = false): void {
    if (rings === this.rings && scale === this.scale && ahead === this.ahead && title === this.title) return;
    this.title = title;
    this.rings = rings;
    this.scale = scale;
    this.ahead = ahead;
    for (const k of this.kinds.values()) k.range = this.rangeOf(k.key, k.kind);
    this.dirty = true;
  }

  /** Counters for the overlay and the lap test. `instances` is what is drawn this frame. */
  stats(): { templates: number; ready: number; slots: number; instances: number; placed: number; overflow: number } {
    let instances = 0;
    for (const s of this.slots.values()) instances += s.count;
    let ready = 0;
    for (const t of this.templates.values()) if (t.state === 'ready') ready++;
    let placed = 0;
    for (const k of this.kinds.values()) for (const c of k.cells) placed += c.n;
    return { templates: this.templates.size, ready, slots: this.slots.size, instances, placed, overflow: this.overflow };
  }

  private rangeOf(key: string, kind: PropKind): PropRange {
    const r = propRanges(kind, this.scale, coverageM(this.rings), this.title);
    // Keep the court visible across the square. Its smaller decorations can
    // switch to their distant meshes sooner than the buildings behind them.
    if (COURTYARD.has(kind.path)) r.far = Math.max(r.far, Math.min(140 * this.scale, coverageM(this.rings)));
    if (isFacade(kind.path)) {
      r.hd = Math.max(r.hd, Math.min(96 * this.scale, coverageM(this.rings) * 0.8, r.far - r.edge));
      r.band = 10;
    }
    // Keep the silhouette of crop rows and the colour of planted borders
    // across the village using only their small distant meshes.
    if (/^(grove_crops|grove_hedge|grove_pumpkin|mtn_wildflowers|wet_buttercup_bank|wet_iris_clump|town_planter|zen_azalea|zen_shrub)$/.test(key) && kind.lod1Path) {
      r.far = Math.max(r.far, Math.min(120 * this.scale, coverageM(this.rings)));
      r.edge = 17;
    }
    // These beds have thousands of triangles per clump. Retain the painted
    // petals up close and use the matching silhouettes across the square.
    if (kind.lod1Path && /^(mtn_wildflowers|frostspine_snowberry|wet_iris_clump|wet_fiddlehead_patch|wet_buttercup_bank|zen_azalea)$/.test(key)) {
      r.hd = Math.min(r.hd, 22 * this.scale);
      // Low: in Tarnhollow these beds alone were half of all it drew.
      if (this.scale < 1 && !this.title) r.hd *= 0.7;
      r.band = Math.min(r.band, 5 * this.scale);
    }
    return NO_SHADOW.has(key) ? { ...r, casts: false } : r;
  }

  addCell(cx: number, cz: number, data: CellData): void {
    const key = cellKey(cx, cz);
    if (this.cells.has(key)) this.removeCell(cx, cz);
    const cell: PropCell = { key, cx, cz, kinds: new Map() };
    for (const [k, packed] of Object.entries(data.props)) {
      const kind = this.table[k];
      if (!kind) {
        this.warnOnce(k, `[props] cell ${key} places unknown prop "${k}"`);
        continue;
      }
      const n = Math.floor(packed.length / 5);
      if (n < 1) continue;
      let state = this.kinds.get(k);
      if (!state) {
        state = { key: k, kind, range: this.rangeOf(k, kind), hdPath: kind.path, farPath: kind.lod1Path ?? kind.path, cells: new Set(), fades: { detail: new THREE.Vector4(), far: new THREE.Vector4() }, fadeVersion: 0 };
        this.kinds.set(k, state);
      }
      const matrices = new Float32Array(n * 16);
      let minY = Infinity, maxY = -Infinity, maxScale = 1;
      for (let i = 0; i < n; i++) {
        const p = i * 5;
        const x = packed[p], y = packed[p + 1], z = packed[p + 2], yaw = packed[p + 3], sc = packed[p + 4];
        const c = Math.cos(yaw) * sc, sn = Math.sin(yaw) * sc;
        const o = i * 16;
        // T · Ry(yaw) · S(scale), column-major (the same yaw sense as the sim's box colliders).
        matrices[o] = c;
        matrices[o + 2] = -sn;
        matrices[o + 5] = sc;
        matrices[o + 8] = sn;
        matrices[o + 10] = c;
        matrices[o + 12] = x;
        matrices[o + 13] = y;
        matrices[o + 14] = z;
        matrices[o + 15] = 1;
        // A model's origin isn't always at its base (vines hang, a peak's skirt goes underground).
        const tall = (kind.size?.[1] ?? 12) * sc;
        minY = Math.min(minY, y - tall * 0.5);
        maxY = Math.max(maxY, y + tall);
        maxScale = Math.max(maxScale, sc);
      }
      const ck: CellKind = {
        id: this.nextId++, key: k, state, cell, n, matrices, minY: minY - 2, maxY: maxY + 2, reach: Math.max(4, (kind.size?.[0] ?? 12) * 0.75 * maxScale), bornHd: -1, bornFar: -1,
        tiers: { near: false, hd: false, far: false }, splitHd: false, splitFar: false, wantHd: false, wantFar: false, visible: false,
      };
      cell.kinds.set(k, ck);
      state.cells.add(ck);
    }
    this.cells.set(key, cell);
    this.dirty = true;
  }

  removeCell(cx: number, cz: number): void {
    const key = cellKey(cx, cz);
    const cell = this.cells.get(key);
    if (!cell) return;
    for (const ck of cell.kinds.values()) {
      const state = this.kinds.get(ck.key)!;
      this.want(ck, state, false, false, 'later');
      state.cells.delete(ck);
      if (state.cells.size === 0) this.kinds.delete(ck.key);
    }
    this.cells.delete(key);
    this.dirty = true;
  }

  /**
   * Once a frame, with the camera this frame is drawn from: sort cells into their sets if the camera
   * has moved, work out which cells are in view, and rewrite the buffers of any set whose contents
   * changed. `seconds` is a running clock for the fades; `aloft` is the camera's height over the
   * ground (m), or null when it isn't known.
   */
  present(camera: THREE.PerspectiveCamera, seconds: number, cellSize: number, aloft: number | null = null): void {
    const cam = camera.position;
    this.shared.cam.value.copy(cam);
    this.shared.time.value = seconds;
    // Unknown height keeps what was; the two thresholds keep a hover at the line from flickering.
    const high = aloft === null ? this.aloft : aloft > (this.aloft ? ALOFT_OFF_M : ALOFT_M);
    if (high !== this.aloft) {
      this.aloft = high;
      this.dirty = true;
    }
    const moved = Math.hypot(cam.x - this.origin.x, cam.z - this.origin.z);
    if (this.dirty || !(moved < RECLASSIFY_M)) {
      this.dirty = false;
      this.origin.set(cam.x, 0, cam.z);
      this.classify(cam.x, cam.z, cellSize, seconds);
      this.sortVersion++;
    }
    this.projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projView);
    this.fill(cellSize, seconds);
    const now = this.host.now();
    for (const t of [...this.templates.values()]) {
      if (t.refs === 0 && t.zeroSince !== null && now - t.zeroSince >= TEMPLATE_GRACE_MS) this.disposeTemplate(t);
    }
  }

  /** Which sets each cell's props feed, which models that needs, and each set's fade distances. */
  private classify(x: number, z: number, cellSize: number, seconds: number): void {
    for (const state of this.kinds.values()) {
      const r = state.range;
      const hdReady = this.templates.get(state.hdPath)?.state === 'ready';
      const farReady = this.templates.get(state.farPath)?.state === 'ready';
      const standIn = this.standIn(state);
      if (standIn) this.standing.add(state.key);
      else this.standing.delete(state.key);
      for (const ck of state.cells) {
        const dmin = distanceToCell(x, z, ck.cell.cx, ck.cell.cz, cellSize);
        const dmax = farDistanceToCell(x, z, ck.cell.cx, ck.cell.cz, cellSize);
        // The shader fades by the live camera, which moves up to RECLASSIFY_M before the next sort:
        // a cell counts as that much nearer and that much further than it measures now.
        const lo = Math.max(0, dmin - SORT_SLACK_M), hi = dmax + SORT_SLACK_M;
        const t = propTiers(lo, hi, r, standIn);
        ck.tiers.near = t.near && hdReady;
        ck.tiers.hd = t.hd && hdReady;
        ck.tiers.far = t.far && farReady;
        ck.splitHd = hi > r.hd;
        ck.splitFar = hi > r.far || (!standIn && lo < r.hd - r.band);
        if ((ck.tiers.near || ck.tiers.hd) && ck.bornHd < 0) ck.bornHd = seconds;
        if (ck.tiers.far && ck.bornFar < 0) ck.bornFar = seconds;
        // Ask for each model a little before it is first drawn (SA5), the close ones first.
        // (From the air the detailed models stay wanted: landing needs them at once.)
        const defer = this.title && !!state.kind.detailAfterPlay && !!state.kind.lod1Path;
        const wantHd = !defer && dmin < r.hd + this.ahead;
        const wantFar = dmin < r.far + this.ahead && (defer || this.aloft || dmax > r.hd - r.band - this.ahead || state.farPath === state.hdPath);
        this.want(ck, state, wantHd, wantFar, dmin < NEAR_SHADOW_M ? 'now' : 'later');
      }
      this.setFades(state);
    }
  }

  /** While the detailed model is loading, or from high up, the simple one stands in for it up close. */
  private standIn(state: KindState): boolean {
    return (this.aloft && !isFacade(state.kind.path)) || (this.templates.get(state.hdPath)?.state !== 'ready' && this.templates.get(state.farPath)?.state === 'ready');
  }

  /** A kind's fade distances: the detailed model out to `hd`, the simple one from there to `far`. */
  private setFades(state: KindState): void {
    const r = state.range;
    // A landmark has no far distance: it is drawn wherever its cell is loaded.
    const out0 = Number.isFinite(r.far) ? r.far - r.edge : 1e9, out1 = Number.isFinite(r.far) ? r.far : 2e9;
    const standIn = this.standIn(state);
    const detail = SCRATCH_A.set(-2, -1, r.hd - r.band, r.hd);
    const far = SCRATCH_B.set(standIn ? -2 : r.hd - r.band, standIn ? -1 : r.hd, out0, out1);
    if (state.fadeVersion && detail.equals(state.fades.detail) && far.equals(state.fades.far)) return;
    state.fades.detail.copy(detail);
    state.fades.far.copy(far);
    state.fadeVersion = this.nextId++;
  }

  private want(ck: CellKind, state: KindState, hd: boolean, far: boolean, priority: Priority): void {
    if (hd !== ck.wantHd) {
      if (hd) this.retain(state.hdPath, priority);
      else this.release(state.hdPath);
      ck.wantHd = hd;
    }
    if (far !== ck.wantFar) {
      if (far) this.retain(state.farPath, priority);
      else this.release(state.farPath);
      ck.wantFar = far;
    }
  }

  /** Put this frame's visible props into each set, rewriting only the sets that changed. */
  private fill(cellSize: number, seconds: number): void {
    for (const list of this.sources.values()) list.length = 0;
    const box = this.box;
    for (const state of this.kinds.values()) {
      for (const ck of state.cells) {
        const reach = ck.reach;
        const t = ck.tiers;
        if (!t.near && !t.hd && !t.far) continue;
        const x0 = ck.cell.cx * cellSize, z0 = ck.cell.cz * cellSize;
        box.min.set(x0 - reach, ck.minY, z0 - reach);
        box.max.set(x0 + cellSize + reach, ck.maxY, z0 + cellSize + reach);
        ck.visible = this.frustum.intersectsBox(box);
        // Shadow casters count whether or not the camera faces them.
        if (t.near || (t.hd && ck.visible)) this.source('detail', state.hdPath).push(ck);
        if (t.far && ck.visible) this.source('far', state.farPath).push(ck);
      }
    }
    for (const [id, list] of this.sources) {
      let slot = this.slots.get(id);
      if (!slot) {
        if (!list.length) continue;
        const bar = id.indexOf('|');
        slot = this.makeSlot(id, id.slice(0, bar) as Model, id.slice(bar + 1)) ?? undefined;
        if (!slot) continue;
      }
      const sig = this.signature(list, slot.model);
      if (sig === slot.sig) continue;
      slot.sig = sig;
      this.write(slot, list, seconds);
      if (slot.template === this.wellTemplate) {
        this.well?.place(slot.count ? new THREE.Matrix4().fromArray(slot.matrix.array) : undefined);
      }
    }
  }

  private source(model: Model, path: string): CellKind[] {
    const id = `${model}|${path}`;
    let list = this.sources.get(id);
    if (!list) {
      list = [];
      this.sources.set(id, list);
    }
    return list;
  }

  /**
   * A number that changes when a set's contents would: which cells feed it, in order, each kind's
   * fade distances, and (for cells split by distance to the camera) which split. Two independent
   * 32-bit hashes folded into one double, so a false "unchanged" is out of the question in practice.
   */
  private signature(list: readonly CellKind[], model: Model): number {
    let a = 2166136261, b = 5381;
    const mix = (n: number): void => {
      a = Math.imul(a ^ n, 16777619);
      b = (Math.imul(b, 33) + n) | 0;
    };
    for (const ck of list) {
      mix(ck.id);
      mix(ck.state.fadeVersion);
      // A cell behind the camera gives only its casters.
      if (model === 'detail') mix(ck.tiers.hd && ck.visible ? 1 : 2);
      // A cell split per prop by distance holds whatever the last sort put on this side.
      if (model === 'far' ? ck.splitFar : ck.splitHd || ck.tiers.near) mix(this.sortVersion);
    }
    return (a >>> 0) * 2097152 + ((b >>> 0) & 2097151) + list.length + 1;
  }

  private write(slot: Slot, list: readonly CellKind[], seconds: number): void {
    const out: Fill = { slot, count: 0, dropped: 0 };
    if (slot.model === 'far') {
      for (const ck of list) this.fillFar(out, ck, seconds);
      slot.casters = 0;
    } else {
      // The casters first (they cast whether or not the camera faces them), then the rest in view.
      for (const ck of list) if (ck.tiers.near) this.fillDetail(out, ck, seconds, true);
      slot.casters = out.count;
      for (const ck of list) if (ck.tiers.hd && ck.visible) this.fillDetail(out, ck, seconds, false);
    }
    if (out.dropped > 0) {
      this.overflow += out.dropped;
      this.warnOnce(`cap:${slot.id}`, `[props] ${slot.id} is over its capacity ${slot.capacity}; ${out.dropped} instances hidden`);
    }
    const count = (slot.count = out.count);
    if (slot.meshes.length) {
      for (const attr of [slot.matrix, slot.born, slot.fade]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
    for (const mesh of slot.meshes) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.castShadow = slot.casters > 0 && !mesh.userData.water;
    }
    const matrices = slot.matrix.array as Float32Array, fades = slot.fade.array as Float32Array;
    for (const { part, ids } of slot.batched) {
      const { in: batch, geometry } = part.batch!, casters = isWater(part) ? 0 : slot.casters;
      while (ids.length < count) ids.push(batch.addInstance(geometry));
      for (let i = 0; i < ids.length; i++) {
        if (i < count) batch.show(ids[i], matrices, i * 16, fades, i * 4, slot.born.array[i], i < casters);
        else batch.hide(ids[i]);
      }
    }
  }

  /** The simple model: a cell's props beyond where it starts, out to the far distance. */
  private fillFar(out: Fill, ck: CellKind, seconds: number): void {
    const stamp = ck.bornFar < 0 ? seconds : ck.bornFar, fade = ck.state.fades.far;
    if (!ck.splitFar) {
      this.putCell(out, ck, stamp, fade);
      return;
    }
    // The shader fades by the live camera, which is up to RECLASSIFY_M from where this sort stood.
    const r = ck.state.range;
    const from = this.standing.has(ck.key) ? 0 : Math.max(0, r.hd - r.band - SORT_SLACK_M), to = r.far + SORT_SLACK_M;
    for (let i = 0; i < ck.n; i++) {
      const d2 = this.distance2(ck, i);
      if (d2 >= from * from && d2 <= to * to) this.putOne(out, ck, i, stamp, fade);
    }
  }

  /** The detailed model, within its reach: the props close by that cast shadows, or all the others. */
  private fillDetail(out: Fill, ck: CellKind, seconds: number, casters: boolean): void {
    const stamp = ck.bornHd < 0 ? seconds : ck.bornHd, fade = ck.state.fades.detail;
    if (!ck.splitHd && !ck.tiers.near) {
      this.putCell(out, ck, stamp, fade);
      return;
    }
    const hd = ck.state.range.hd + SORT_SLACK_M;
    for (let i = 0; i < ck.n; i++) {
      const d2 = this.distance2(ck, i);
      const close = ck.tiers.near && d2 < NEAR_SHADOW_M * NEAR_SHADOW_M;
      if (close === casters && d2 <= hd * hd) this.putOne(out, ck, i, stamp, fade);
    }
  }

  /** A prop's distance on the ground from where the camera was at the last sort, squared. */
  private distance2(ck: CellKind, i: number): number {
    const dx = ck.matrices[i * 16 + 12] - this.origin.x, dz = ck.matrices[i * 16 + 14] - this.origin.z;
    return dx * dx + dz * dz;
  }

  private putCell(out: Fill, ck: CellKind, born: number, fade: THREE.Vector4): void {
    const { slot, count } = out;
    const fit = Math.min(ck.n, slot.capacity - count);
    out.dropped += ck.n - fit;
    if (fit <= 0) return;
    (slot.matrix.array as Float32Array).set(fit === ck.n ? ck.matrices : ck.matrices.subarray(0, fit * 16), count * 16);
    (slot.born.array as Float32Array).fill(born, count, count + fit);
    for (let i = count; i < count + fit; i++) fade.toArray(slot.fade.array, i * 4);
    out.count += fit;
  }

  private putOne(out: Fill, ck: CellKind, i: number, born: number, fade: THREE.Vector4): void {
    const { slot, count } = out;
    if (count >= slot.capacity) {
      out.dropped++;
      return;
    }
    (slot.matrix.array as Float32Array).set(ck.matrices.subarray(i * 16, i * 16 + 16), count * 16);
    slot.born.array[count] = born;
    fade.toArray(slot.fade.array, count * 4);
    out.count++;
  }

  private makeSlot(id: string, model: Model, path: string): Slot | null {
    const t = this.templates.get(path);
    if (!t || t.state !== 'ready') return null;
    // The bake's capacity covers a 7 × 7 window of cells; the simple set may span more rings than
    // that. It is sized for the widest view there is, whatever the view is now: a set made behind
    // the title (two rings) is still there when play opens the view.
    const span = 2 * MAX_VIEW_RINGS + 3;
    const windows = model === 'far' ? Math.ceil(span / CAPACITY_WINDOW) ** 2 : 1;
    const capacity = (this.capacity[model].get(path) ?? 1) * windows;
    const attribute = (size: number): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    const slot: Slot = {
      id, model, template: t, meshes: [], geometries: [], batched: [], matrix: attribute(16), born: attribute(1), fade: attribute(4),
      capacity, count: 0, casters: 0, sig: 0,
    };
    t.parts.forEach((p, i) => {
      if (p.batch) {
        slot.batched.push({ part: p, ids: [] });
        return;
      }
      const geometry = instancedGeometry(p.geometry, slot.born, slot.fade);
      slot.geometries.push(geometry);
      const mesh = new THREE.InstancedMesh(geometry, p.material, capacity);
      mesh.instanceMatrix = slot.matrix;
      mesh.count = 0;
      mesh.visible = false;
      // The buffers hold only the cells in view (and the casters close by).
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.userData.water = isWater(p);
      // Falling water, over the pool behind it (1.5) and under the ground telegraphs (2).
      if (!Array.isArray(p.source) && p.source.name === 'fx_water') mesh.renderOrder = 1.6;
      // Light in the spray, so over that.
      if (path.includes('/wf_rainbow')) mesh.renderOrder = 1.7;
      // The casters come first: the shadow pass stops after them.
      mesh.onBeforeShadow = () => { mesh.count = slot.casters; };
      mesh.onAfterShadow = () => { mesh.count = slot.count; };
      mesh.name = `${path.slice(path.lastIndexOf('/') + 1).replace(/\.glb$/, '')}:${model}:${i}`;
      this.root.add(mesh);
      slot.meshes.push(mesh);
    });
    this.slots.set(id, slot);
    return slot;
  }

  /**
   * What a kind's models are drawn as now, by where each prop stands (tests and debugging): `casting`
   * and `detail` the detailed model with and without a shadow, `far` the simple one. Kinds of one model
   * share its set, so each of them lists the others' props too.
   */
  drawn(key: string): { casting: THREE.Vector3[]; detail: THREE.Vector3[]; far: THREE.Vector3[] } {
    const out = { casting: [] as THREE.Vector3[], detail: [] as THREE.Vector3[], far: [] as THREE.Vector3[] };
    const kind = this.table[key];
    for (const [id, list] of [[`detail|${kind.path}`, 'detail'], [`far|${kind.lod1Path ?? kind.path}`, 'far']] as const) {
      const slot = this.slots.get(id);
      for (let i = 0; slot && i < slot.count; i++) {
        out[list === 'detail' && i < slot.casters ? 'casting' : list].push(new THREE.Vector3().fromArray(slot.matrix.array, i * 16 + 12));
      }
    }
    return out;
  }

  /** The batch a part belongs in, or null when it is drawn on its own. */
  private batchFor(t: Template, p: Part): PropBatch | null {
    const most = Math.max(this.capacity.detail.get(t.path) ?? 0, this.capacity.far.get(t.path) ?? 0);
    // The single moving windlass needs live position/normal buffers.
    if (t.path.endsWith('/sprout_well.glb') && !Array.isArray(p.source) && p.source.name === 'sprout_gouache') return null;
    if (most > BATCH_MAX_CAPACITY || Array.isArray(p.source)) return null;
    const look = lookKey(p.source, this.atlases.get(p.source.name));
    if (look === null) return null;
    const key = `${look}|${isGrained(p.source) ? 'grain' : ''}|${layoutKey(p.geometry)}`;
    let batch = this.batches.get(key);
    if (!batch) {
      batch = new PropBatch(key, p.source, this.shared);
      this.batches.set(key, batch);
      this.root.add(batch.mesh);
    }
    return batch;
  }

  private retain(path: string, priority: Priority): void {
    let t = this.templates.get(path);
    if (!t) {
      t = { path, refs: 0, zeroSince: null, state: 'loading', parts: [], disposed: false };
      this.templates.set(path, t);
      void this.loadTemplate(t, priority);
    }
    t.refs++;
    t.zeroSince = null;
  }

  private release(path: string): void {
    const t = this.templates.get(path);
    if (!t) return;
    t.refs = Math.max(0, t.refs - 1);
    if (t.refs === 0) t.zeroSince = this.host.now();
  }

  private async loadTemplate(t: Template, priority: Priority): Promise<void> {
    let scene: THREE.Group;
    try {
      // An expansion placeholder (`placeholder:<id>`, content/expansionAssets.ts) is built by the
      // deferred placeholder chunk, or loads its real file or re-used mesh through the same host.
      if (t.path.startsWith(PLACEHOLDER_PATH)) {
        const m = await loadPlaceholders();
        scene = await m.placeholderPropScene(t.path.slice(PLACEHOLDER_PATH.length), (path) => this.host.load(path, priority));
      } else scene = await this.host.load(t.path, priority);
    } catch (err) {
      t.state = 'failed';
      console.warn(`[props] ${t.path} failed to load; its instances stay hidden`, err);
      return;
    }
    if (t.disposed) return;
    scene.updateMatrixWorld(true);
    const textures = new Set<THREE.Texture>();
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      // Bake the sub-mesh's place in the prop into its geometry, so every sub-mesh takes the
      // same instance matrix and can share one instance buffer. Quantized GLBs store positions
      // as normalized Int16 with the scale on the node: writing metres back into that format
      // clamps every coordinate to ±1 (a 10 m tree became a 2 m block), so go to floats first.
      const g = floatAttributes(mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld);
      mesh.geometry.dispose();
      t.parts.push({ geometry: g, source: mesh.material, material: mesh.material, batch: null });
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        // The environment kits' flowing water (waterfall sheets, mist, foam) runs on the world's water clock.
        if (m.name === 'fx_water') patchFlowingWater(m);
        if (m.name === 'fx_water_spring') {
          if (t.path.endsWith('/zen_fountain.glb')) patchRainWater(m);
          else if (t.path.endsWith('/mountains_fountain.glb')) patchAuroraWater(m);
          else patchSpringWater(m, t.path.endsWith('/rootdeep_fountain.glb'));
        }
        if (m.name === 'spore_glow') patchSporeGlaze(m);
        // Their glow follows the vertex colours (glTF exports it as flat white).
        if (m.name === 'fx_glow') (t.path.includes('/wf_rainbow') ? patchRainbow : patchVertexColorGlow)(m, g);
        // The lantern pods, gills and crystal insets are self-lit. Their
        // pigments stay distinct in the cool cave fill without point lights.
        if (t.path.includes('/rootdeep_') && m instanceof THREE.MeshStandardMaterial && !m.emissive.equals(BLACK)) {
          m.emissiveIntensity = /amber|lantern/i.test(m.name) ? 3.6 : 2.4;
        }
        patchTreeCanopy(m);
        if (this.host.districtLight && /(?:town_cobble_patch|bellmere_mosaic|pacha_mosaic|sprout_piazza|sprout_walk)(-lod1)?\.glb$/.test(t.path)) patchPaving(m, this.host.districtLight, t.path.includes('/town_cobble_patch'));
        if ((m.name === 'regional_gouache' || m.name === 'sprout_gouache') && m instanceof THREE.MeshStandardMaterial && m.map) {
          const atlas = this.atlases.get(m.name);
          if (!atlas) {
            this.atlases.set(m.name, m.map);
            this.uploads.set(m.map, this.host.uploadTexture(m.map));
          } else if (m.map !== atlas) {
            // The first came in halved, on Low (assets/halfTextures.ts), and this one is whole. Its image goes
            // into the shared texture, so what is drawn with that already sharpens too. `dispose` frees the
            // old one, and must come first: the image's size can't change on the GPU.
            if (widthOf(m.map) > widthOf(atlas)) {
              atlas.dispose();
              atlas.source = m.map.source;
              atlas.needsUpdate = true;
              this.uploads.set(atlas, this.host.uploadTexture(atlas));
            }
            m.map.dispose();
            m.map = atlas;
          }
        }
        for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v);
      }
      // Last: it builds on what the model's own shader paints, and moves the water itself.
      const air = takeOverWater(mesh.material, g, t.path);
      if (air) t.parts.push({ ...air, source: air.material, batch: null });
    });
    if (t.path.endsWith('/sprout_well.glb')) {
      const paint = t.parts.find(p => !Array.isArray(p.source) && p.source.name === 'sprout_gouache');
      if (paint) {
        try {
          const [{ WishingWell }, gem] = await Promise.all([
            import('./WishingWell'), this.host.load('models/interactables/wish_gem.glb', priority),
          ]);
          const well = new WishingWell(paint.geometry, gem);
          if (t.disposed) {
            well.dispose();
            return;
          }
          gem.traverse(obj => {
            if (obj instanceof THREE.Mesh && obj.material.map) textures.add(obj.material.map);
          });
          this.wellTemplate = t;
          this.well = well;
          this.root.add(well.root);
        } catch (err) {
          console.warn('[props] well interaction unavailable', err);
        }
      }
    }
    if (t.path.endsWith('/rootdeep_fountain.glb')) {
      const { geometry, material } = sporeHalos();
      t.parts.push({ geometry, material, source: material, batch: null });
    }
    await Promise.all([...textures].map((tex) => this.uploads.get(tex) ?? this.host.uploadTexture(tex)));
    if (t.disposed) {
      // Disposed while its uploads were queued: they have just put the textures back on the GPU.
      for (const tex of textures) if (!this.uploads.has(tex)) tex.dispose();
      return;
    }
    // Compile the programs the sets will draw with (instanced or batched, with the fade), not on first draw.
    const warm = new THREE.Group();
    const born = new THREE.InstancedBufferAttribute(new Float32Array(1), 1), fade = new THREE.InstancedBufferAttribute(new Float32Array(4), 4);
    const compiling: Promise<void>[] = [];
    for (const p of t.parts) {
      const batch = this.batchFor(t, p);
      if (batch) {
        p.batch = { in: batch, geometry: batch.addGeometry(p.geometry) };
        compiling.push(this.host.compile(batch.mesh));
        continue;
      }
      p.material = Array.isArray(p.source) ? p.source.map((m) => fadeMaterial(m, this.shared)) : fadeMaterial(p.source, this.shared);
      const mesh = new THREE.InstancedMesh(instancedGeometry(p.geometry, born, fade), p.material, 1);
      mesh.receiveShadow = true;
      warm.add(mesh);
    }
    if (this.wellTemplate === t && this.well) compiling.push(this.host.compile(this.well.root));
    compiling.push(this.host.compile(warm));
    // A failed warm-up only means the first draw compiles it.
    await Promise.allSettled(compiling);
    if (t.disposed) return;
    t.state = 'ready';
    this.dirty = true;
  }

  private disposeTemplate(t: Template): void {
    t.disposed = true;
    if (t === this.wellTemplate) {
      this.well?.dispose();
      this.well = this.wellTemplate = undefined;
    }
    this.templates.delete(t.path);
    for (const [id, s] of this.slots) {
      if (s.template !== t) continue;
      for (const m of s.meshes) {
        m.removeFromParent();
        m.dispose();
      }
      // The sets' geometries share the template's vertex buffers, which go with it just below.
      for (const g of s.geometries) g.dispose();
      this.slots.delete(id);
      for (const { part, ids } of s.batched) for (const i of ids) part.batch!.in.release(i);
    }
    const mats = new Set<THREE.Material>();
    for (const p of t.parts) {
      p.geometry.dispose();
      if (p.batch) {
        p.batch.in.removeGeometry(p.batch.geometry);
        if (p.batch.in.empty) {
          this.batches.delete(p.batch.in.key);
          p.batch.in.dispose();
        }
      }
      for (const m of [p.source, p.material].flat()) mats.add(m);
    }
    for (const m of mats) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture && !this.uploads.has(v)) v.dispose();
      m.dispose();
    }
    this.dirty = true;
  }

  private warnOnce(id: string, msg: string): void {
    if (this.warned.has(id)) return;
    this.warned.add(id);
    console.warn(msg);
  }

  dispose(): void {
    for (const c of [...this.cells.values()]) this.removeCell(c.cx, c.cz);
    for (const t of [...this.templates.values()]) this.disposeTemplate(t);
    for (const map of this.atlases.values()) map.dispose();
    this.atlases.clear();
    this.uploads.clear();
  }
}

/** How wide a texture's image is (px), or 0 before it has one. */
const widthOf = (tex: THREE.Texture): number => (tex.image as { width?: number } | null)?.width ?? 0;

/**
 * A geometry for one instanced set: the model's own vertex buffers (shared, not copied) plus the
 * set's per-instance `aBorn` and `aFade`. It must be disposed together with the model's geometry, never before
 * it: disposing frees the shared buffers.
 */
function instancedGeometry(source: THREE.BufferGeometry, born: THREE.InstancedBufferAttribute, fade: THREE.InstancedBufferAttribute): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setIndex(source.index);
  for (const [name, attr] of Object.entries(source.attributes)) g.setAttribute(name, attr);
  for (const group of source.groups) g.addGroup(group.start, group.count, group.materialIndex);
  g.boundingBox = source.boundingBox;
  g.boundingSphere = source.boundingSphere;
  g.setAttribute('aBorn', born);
  g.setAttribute('aFade', fade);
  return g;
}

/** Replace quantized (normalized integer or interleaved) position and normal attributes with plain Float32 copies. */
export function floatAttributes(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name) as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    if (!a) continue;
    const plain = !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && a.array instanceof Float32Array && !a.normalized;
    if (plain) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) {
      out[i * a.itemSize] = a.getX(i);
      if (a.itemSize > 1) out[i * a.itemSize + 1] = a.getY(i);
      if (a.itemSize > 2) out[i * a.itemSize + 2] = a.getZ(i);
      if (a.itemSize > 3) out[i * a.itemSize + 3] = a.getW(i);
    }
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  return g;
}
