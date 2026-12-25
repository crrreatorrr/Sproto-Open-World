import type * as THREE from 'three';
import { SRGBColorSpace } from 'three';
import { CELL_SIZE, type CellData, type ColliderShape, type PropKind, type WaterBody } from '../../content/world/format';
import { QUALITY, type QualityLevel } from '../../render/quality';
import type { ReadonlySimView } from '../../sim/view';
import { gridTexture, sendGrid } from './FarRipples';
import { ROUND_ROOFS, stemOf } from './features';
import { len } from './hydraulics';
import { STILL, makeWaves, waterHit, waterLook } from './look';
import { fallIn, modelsWithWater, waterIn, type ModelFall } from './modelShader';
import { landing, type Drip, type ModelWater, type Pool, type Stream } from './modelWater';
import { RippleField, STEP } from './RippleField';
import { depthAcross, layWater, type Pond, type River } from './rivers';
import { Gaps } from './sheet';
import { Spray, placeStream, type FallFoot, type Placement } from './Spray';
import { Throwing, type Hand, type Stage } from './Throwing';
import { Waders } from './Waders';
import { WaterMap, acrossBasin, type Basin, type WaterPoint } from './WaterMap';
import { WaterSurface, setStreakClock } from './WaterSurface';

/**
 * The world's water, once play has started. It draws the rivers and pools, runs the ripples near the
 * player, and throws the spray of the fountains and waterfalls close by. Only for show: nothing here is
 * read by the sim. WorldSession calls `frame` once a frame.
 */

export interface WaterHost {
  bodies: readonly WaterBody[];
  /** Metres to where the fog hides everything. */
  range: number;
  props: Readonly<Record<string, PropKind>>;
  camera: THREE.PerspectiveCamera;
  /** The colour of the haze over the ground, above water or under it. */
  haze: THREE.Color;
  cells(cx: number, cz: number): CellData | null;
  /** Changes whenever a cell loads or unloads, or gets its solid shapes. */
  cellChanges(): number;
  ground(x: number, z: number): number | null;
  /** The solid shapes of a loaded cell. */
  obstacles?(cx: number, cz: number): readonly ColliderShape[] | undefined;
  /** The canvas's height in pixels. */
  height(): number;
  upload(texture: THREE.Texture): void;
}

/** Cells along a side of the ripple grid. */
const GRID: Record<QualityLevel, number> = { low: 64, medium: 80, high: 96 };
/** Fountains and falls further than this (m) throw no spray. */
const NEAR = 60;
const NEAR_FALL = 110;
/** Look again for what is near after moving this far (m). */
const WALKED = 6;
/** The curtain of the Zen fountain alone is 80 threads. */
const MAX_STREAMS = 96;
/** The figure in the middle of a fountain is about this wide, as a share of its basin. */
const POST = 0.2;
/** A pool deeper than this in the middle (m) hides what is far off from a camera under its surface. No river is. */
const MURKY = 1.5;
/** What sinks in a well goes down this far (m), out of sight. Its ripples are those of a shallow pool. */
const WELL = 2.5;

export { layWater };

type View = Pick<ReadonlySimView, 'now' | 'entities'>;

/** A model with water, where it stands, and how far off (m). */
interface Source {
  at: Placement;
  water?: ModelWater;
  fall?: ModelFall;
  /** How wide it is, if it is a rock (m). */
  rock?: number;
  stem: string;
  d: number;
}

export class WaterEngine {
  readonly surface: WaterSurface;
  readonly spray = new Spray();
  /** What to compile, and then add to the scene. */
  readonly objects: readonly THREE.Object3D[];
  readonly rivers: readonly River[];
  readonly ponds: readonly Pond[];
  /** Gaps in the falling water, round whoever stands in it. */
  readonly gaps = new Gaps(waterLook.uGaps.value);
  /** Things to throw (`throwables`). */
  throwing: Throwing | null = null;
  private readonly waders: Waders;
  private readonly map: WaterMap;
  private field = new RippleField(GRID.high);
  private texture: THREE.DataTexture | null = null;
  private quality: QualityLevel | null = null;
  private last = 0;
  private owed = 0;
  private tick = -1;
  /** When the sim last moved: while the game is paused, nothing stirs the water. */
  private tickedAt = -Infinity;
  /** The model each prop uses, by the prop's name in the cells, and how wide the rocks that stand in rivers are (m). */
  private readonly stems = new Map<string, string>();
  private readonly rocks = new Map<string, number>();
  /** The cells when the last of the ground near the water was measured. */
  private sounded = -1;
  /** The cells and models at the last scan, where that was, and what it found. */
  private readonly scanned = { x: Infinity, z: Infinity, cells: -1, models: -1, found: '' };
  /** Where the grid was last looked at, and the ground there (null: its cell is still loading). */
  private readonly lookAt = { x: Infinity, z: Infinity, ground: null as number | null };
  /** The height the whole grid was last looked up from. */
  private level = 0;
  /** The whole grid needs looking up; the texture needs sending; no water is in reach. */
  private stale = true;
  private unsent = true;
  private dry = false;
  /** Where streams land in a basin, and where falls come down. */
  private landings: { x: number; z: number; width: number }[] = [];
  falls: FallFoot[] = [];
  streams: Stream[] = [];
  /** The pools that ripple, one a fountain, and every bowl near by. */
  basins: Basin[] = [];
  bowls: Basin[] = [];
  /** Goes up each time those change. */
  gathered = 0;
  /** Drips over a basin, in the world, and how many have landed from each (-1: not counted yet). */
  private drips: (Drip & { landed: number })[] = [];
  private readonly point: WaterPoint = { depth: 0, u: 0, w: 0, y: 0 };
  private luck = 7;

  constructor(private readonly host: WaterHost, { rivers, ponds } = layWater(host.bodies)) {
    this.rivers = rivers;
    this.ponds = ponds;
    for (const key in host.props) {
      const { path, collider } = host.props[key];
      if (path) this.stems.set(key, stemOf(path));
      if (key.startsWith('river_boulder') && collider?.kind === 'cylinder') this.rocks.set(key, collider.radius);
    }
    makeWaves();
    this.map = new WaterMap(rivers, ponds);
    this.surface = new WaterSurface(rivers, ponds, host.range);
    this.objects = [this.surface.root, this.spray.mesh];
    this.waders = new Waders(this.map, this.spray, this.gaps);
  }

  /**
   * The camera is under the surface of a deep pool, wherever in it. In a river it only skims the surface, and the
   * view stays clear. Asks the pools themselves, as nothing near is looked up in flight.
   */
  get under(): boolean {
    const c = this.host.camera.position;
    for (const p of this.ponds) {
      if (p.depth <= MURKY || c.y >= p.y || c.y < p.y - p.depth - 1) continue;
      if (depthAcross(p, len(p.x - c.x, p.z - c.z)) > 0) return true;
    }
    return false;
  }

  /** How far down into a fountain near the player a body at (x, y, z) is drawn (`WaterMap.sink`). */
  sink(x: number, y: number, z: number, stands: boolean): number {
    return this.map.sink(x, y, z, stands);
  }

  /** Adds the things to throw. */
  throwables(stage: Stage): Throwing {
    return this.throwing = new Throwing(this, this.host, stage);
  }

  /** The ripple grid round the player, if it lies over the water at (x, y, z). */
  near(x: number, y: number, z: number): RippleField | null {
    const p = this.point;
    return this.field.wet > 0 && this.field.covers(x, z) && this.map.at(x, z, p) && Math.abs(p.y - y) < 1 ? this.field : null;
  }

  /** `away`: flying high over it all. The rivers still run, and nothing near needs working out. */
  frame(focus: { x: number; z: number }, view: View | null, now: number, quality: QualityLevel, away: boolean, hand: Hand | null = null): void {
    this.surface.update(focus.x, focus.z);
    const cells = this.host.cellChanges();
    if (cells !== this.sounded && !this.surface.sound(this.host.ground)) this.sounded = cells;
    setStreakClock(now);
    // As three.js gives a shader the fog's.
    this.host.haze.getRGB(waterLook.uHaze.value, SRGBColorSpace);
    const dt = Math.max(0, now - this.last);
    this.last = now;
    // From its first frame, and not before: until then its shaders may still be compiling.
    waterHit.splash = this.hit;
    if (quality !== this.quality) this.resize(quality);
    this.spray.frame(now, this.host.camera, this.host.height());
    if (away || !view) {
      this.calm();
      this.spray.mesh.visible = false;
      waterLook.uHit.value.w = 0;
      return;
    }
    this.scan(focus, quality);
    const ticks = this.tick < 0 ? 0 : view.now - this.tick;
    this.tick = view.now;
    if (ticks > 0) this.tickedAt = now;
    const live = now - this.tickedAt < 0.25, inReach = this.follow(focus);
    if (live) waterLook.uHit.value.z += dt;
    if (ticks > 0) this.waders.frame(view, inReach ? this.field : null, this.falls, this.streams, Math.min(ticks, 3), now, QUALITY[quality].particles);
    this.throwing?.frame(view, hand, view.entities.find((e) => e.progress) ?? null, now, dt, live, quality);
    if (live) this.gaps.frame(dt);
    if (!inReach) return;
    // Two steps at most: after a hitch the water runs slow for a moment, and the frame does not.
    this.owed = Math.min(this.owed + dt, 2.5 * STEP);
    this.dripping(now, live);
    let stepped = false;
    while (this.owed >= STEP) {
      this.owed -= STEP;
      if (live) this.stir();
      stepped ||= this.field.awake;
      this.field.step();
    }
    if (stepped || this.unsent) this.show();
  }

  /** Something drops into still water: a well's bucket. A crown of drops, a hollow that rocks the pool, and rings. */
  private readonly hit = (x: number, y: number, z: number, size: number): void => {
    this.spray.crown(x, y, z, 0.34, size, QUALITY[this.quality ?? 'low'].particles, this.last);
    this.field.press(x, z, 0.5, 0.05 + 0.1 * size, 0.4 + 0.4 * size);
    waterLook.uHit.value.set(x, z, 0, size);
  };

  /** For the debug tools and tests. */
  stats(): { cells: number; wet: number; awake: boolean; peak: number; streams: number; falls: number; landings: number; drips: number } {
    const f = this.field;
    return { cells: f.n, wet: f.wet, awake: f.awake, peak: f.peak, streams: this.streams.length, falls: this.falls.length, landings: this.landings.length, drips: this.drips.length };
  }

  private resize(quality: QualityLevel): void {
    this.quality = quality;
    waterLook.uFine.value = quality === 'low' ? 0 : 1;
    this.field = new RippleField(GRID[quality]);
    this.lookAt.x = this.scanned.x = Infinity;
    this.scanned.found = '';
    this.texture?.dispose();
    waterLook.uRipple.value = this.texture = gridTexture(this.field, (t) => this.host.upload(t));
    waterLook.uRippleBox.value.set(0, 0, 0, -1e6);
  }

  /** Keep the grid round the player. False when there is no water in reach, and nothing more to do. */
  private follow(focus: { x: number; z: number }): boolean {
    const { x, z } = focus, at = this.lookAt, walked = len(x - at.x, z - at.z) > 1;
    if (walked || at.ground === null) {
      const ground = this.host.ground(x, z);
      if (walked || ground !== null) {
        this.map.focus(x, ground ?? this.map.level, z, this.field.size / 2);
        at.x = x;
        at.z = z;
      }
      at.ground = ground;
      // Water counts by how high it is over the player, so a climb changes which is near.
      if (Math.abs(this.map.level - this.level) > 2) this.stale = true;
    }
    this.dry = !this.map.any && this.field.wet === 0;
    if (this.dry) {
      waterLook.uRippleBox.value.z = 0;
      this.stale = true;
      return false;
    }
    if (this.field.follow(x, z, this.map.sample)) this.unsent = true;
    // Also after a move, which only looks up the cells that are new.
    if (this.stale) {
      this.field.refresh(this.map.sample);
      this.level = this.map.level;
      this.stale = false;
      this.unsent = true;
    }
    return true;
  }

  /** Send the grid to the graphics card. */
  private show(): void {
    this.unsent = false;
    sendGrid(this.field, this.texture!, waterLook.uRippleBox.value, this.map.level);
  }

  private calm(): void {
    if (this.field.awake) this.field.rest();
    waterLook.uRippleBox.value.z = 0;
    this.unsent = true;
    this.tick = -1;
    this.waders.clear();
    this.gaps.clear();
    this.throwing?.calm();
  }

  /**
   * Find the fountains and falls in the loaded cells, when those change or the player has walked on. Cells load
   * far more often than anything near changes, so nothing else happens unless this finds something new.
   */
  private scan(focus: { x: number; z: number }, quality: QualityLevel): void {
    const last = this.scanned, cells = this.host.cellChanges(), models = modelsWithWater();
    if (cells === last.cells && models === last.models && len(focus.x - last.x, focus.z - last.z) < WALKED) return;
    const sources: Source[] = [];
    let found = `${models}`;
    const cx = Math.floor(focus.x / CELL_SIZE), cz = Math.floor(focus.z / CELL_SIZE), reach = Math.ceil(NEAR_FALL / CELL_SIZE);
    for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
      const props = this.host.cells(cx + dx, cz + dz)?.props;
      for (const key in props) {
        const stem = this.stems.get(key);
        if (!stem) continue;
        const a = props[key], water = waterIn(stem), fall = fallIn(stem), rock = this.rocks.get(key);
        if (!water && !fall && !rock) continue;
        for (let i = 0; i + 4 < a.length; i += 5) {
          const d = len(a[i] - focus.x, a[i + 2] - focus.z);
          if (d > (fall ? NEAR_FALL : NEAR)) continue;
          sources.push({ at: { x: a[i], y: a[i + 1], z: a[i + 2], yaw: a[i + 3], scale: a[i + 4] }, water, fall, rock, stem, d });
        }
      }
    }
    // The same ones in another order are nothing new.
    sources.sort((p, q) => p.at.x - q.at.x || p.at.z - q.at.z);
    for (const { at } of sources) found += `,${at.x},${at.y},${at.z}`;
    Object.assign(last, { x: focus.x, z: focus.z, cells, models });
    if (found === last.found) return;
    last.found = found;
    this.gather(sources.sort((p, q) => p.d - q.d), quality);
  }

  /** Take in the fountains and falls in reach, nearest first. */
  private gather(sources: readonly Source[], quality: QualityLevel): void {
    const streams = sources.flatMap(({ water, at }) => water?.streams.map((s) => placeStream(s, at)) ?? []);
    // Too many: thin them evenly, so no fountain runs dry on one side.
    const step = Math.max(1, streams.length / MAX_STREAMS);
    this.streams = Array.from({ length: Math.min(MAX_STREAMS, streams.length) }, (_, i) => streams[Math.floor(i * step)]);
    this.falls = sources.flatMap(({ fall, at }) => (fall ? [placeFall(fall, at)] : []));
    // What the rivers and pools draw foam round, nearest first. The steps of a cascade spread their water wide.
    const stirs = sources.flatMap(({ fall, rock, at }) => {
      if (rock) return [[at.x, at.y, at.z, -rock * at.scale]];
      const f = fall && placeFall(fall, at);
      return f ? [[f.x, f.y, f.z, Math.min(3.6, f.width * 0.42)]] : [];
    });
    waterLook.uStirs.value.forEach((v, i) => v.fromArray(stirs[i] ?? [0, 0, 0, 0]));
    this.drips = sources.flatMap(({ water, at }) => water?.drips.map((d) => ({ ...d, ...turned(d, at), landed: -1 })) ?? []);
    const basins: Basin[] = [], bowls: Basin[] = [];
    for (const { water, at, stem } of sources) {
      if (!water) continue;
      const top = at.y + at.scale * water.streams.reduce((y, s) => Math.max(y, s.y), -Infinity);
      const glows = water.streams.some((s) => s.glows), well = water.streams.length === 0;
      // The widest pool is the one that ripples; the bowls above it only glint.
      const widest = water.pools.reduce<Pool | null>((w, p) => (!w || p.r > w.r ? p : w), null);
      for (const p of water.pools) {
        const o = placePool(p, at);
        o.glows = glows;
        bowls.push(well ? { ...o, depth: WELL * at.scale, roof: { yaw: at.yaw, round: ROUND_ROOFS.has(stem) } } : o);
        if (p !== widest) continue;
        basins.push(o);
        if (top > o.y) o.post = { r: o.r * POST, top };
      }
    }
    this.basins = basins;
    this.bowls = bowls;
    this.gathered++;
    this.landings = this.streams.map((s) => ({ ...landing(s), width: s.width })).filter((l) => basins.some((b) => Math.abs(b.y - l.y) < 0.4 && acrossBasin(b, l.x, l.z) < 1));
    this.map.setBasins(basins);
    this.spray.setSources(this.streams, this.falls, QUALITY[quality].particles);
    this.spray.glowing = bowls.filter((b) => b.glows);
    this.stale = true;
  }

  /** A dimple under each drip at the moment it lands: the shader that draws it goes by the same clock. */
  private dripping(now: number, live: boolean): void {
    for (const d of this.drips) {
      const landed = Math.floor(now / d.period + d.phase), before = d.landed;
      if (landed === before) continue;
      d.landed = landed;
      if (live && before >= 0 && this.field.covers(d.x, d.z)) this.field.press(d.x, d.z, 0.28, 0.014);
    }
  }

  /** What stirs the water by itself: fountains, falls, and now and then a fish. */
  private stir(): void {
    const f = this.field;
    if (this.landings.length > 0) {
      // Each stream lands in lumps, a few a second, out of step with the others.
      for (let n = Math.min(1.5, this.landings.length * 0.09); n > this.random(); n--) {
        const l = this.landings[Math.floor(this.random() * this.landings.length)];
        f.press(l.x + (this.random() - 0.5) * 0.2, l.z + (this.random() - 0.5) * 0.2, 0.3 + 0.1 * this.random(), 0.012 + 0.02 * this.random(), 0.05);
      }
    }
    for (const l of this.falls) if (f.covers(l.x, l.z)) f.churn(l.x, l.z, Math.max(1, l.width * 0.5), 0.05, 0.06, 1);
    if (this.random() < STEP / 3) {
      const x = f.x0 + this.random() * f.size, z = f.z0 + this.random() * f.size;
      if (f.covers(x, z) && this.map.at(x, z, this.point) && this.point.depth > 0.4 && this.point.u === 0 && this.point.w === 0) f.press(x, z, 0.28, 0.025);
    }
  }

  private random(): number {
    this.luck = (Math.imul(this.luck, 1103515245) + 12345) & 0x7fffffff;
    return this.luck / 0x80000000;
  }

  dispose(): void {
    this.throwing?.dispose();
    this.waders.clear();
    this.gaps.clear();
    if (waterHit.splash === this.hit) waterHit.splash = null;
    waterLook.uHit.value.w = 0;
    this.surface.root.removeFromParent();
    this.surface.dispose();
    this.spray.dispose();
    this.texture?.dispose();
    this.texture = null;
    waterLook.uRipple.value = STILL;
    for (const v of waterLook.uStirs.value) v.set(0, 0, 0, 0);
    waterLook.uRippleBox.value.set(0, 0, 0, -1e6);
  }
}

/** A point of a model, where its prop stands. */
function turned(p: { x: number; z: number }, at: Placement): { x: number; z: number } {
  const c = Math.cos(at.yaw) * at.scale, n = Math.sin(at.yaw) * at.scale;
  return { x: at.x + p.x * c + p.z * n, z: at.z - p.x * n + p.z * c };
}

function placePool(p: Pool, at: Placement): Basin {
  return {
    ...turned(p, at), y: at.y + p.y * at.scale, r: p.r * at.scale,
    depth: Math.min(0.35, Math.max(0.12, p.y * 0.8)) * at.scale,
    shape: { hx: p.hx * at.scale, hz: p.hz * at.scale, square: p.square, yaw: at.yaw },
  };
}

function placeFall(f: ModelFall, at: Placement): FallFoot {
  return {
    ...turned(f, at), y: at.y, width: f.width * at.scale, drop: f.drop * at.scale,
    ax: Math.cos(at.yaw), az: -Math.sin(at.yaw), lean: f.lean.map((z) => z * at.scale), drawn: f.drawn.map((z) => z * at.scale),
  };
}
