import * as THREE from 'three';
import type { AssetLoader } from '../assets/AssetLoader';
import { TEXTURES } from '../assets/manifest';
import { cellOf, type CellColliders, type CellData } from '../content/world/format';
import { regionAt } from '../content/world/regions';
import { paintedProbe } from '../render/painted';
import { deviceQuality, type QualityChoice } from '../render/autoQuality';
import type { Renderer } from '../render/Renderer';
import type { ReadonlySimView } from '../sim/view';
import type { AmbientCrowd } from '../world/AmbientCrowd';
import type { AmbientLife } from '../world/AmbientLife';
import { CellStreamer, type CellSink, type CellView } from '../world/CellStreamer';
import { GrassField } from '../world/GrassField';
import { loadWorld, propPath, type Region, type WorldManifest } from '../world/RegionManifest';
import { VEIL_TIMEOUT_MS, viewRings, viewScale, withRetry, type ViewQuality } from '../world/rings';
import { TerrainBuilder } from '../world/TerrainBuilder';
import { textureBytes, type UploadBudget } from '../world/UploadBudget';
import { WaterLayer, waterClock } from '../world/Water';
import { waterLook } from '../world/water/look';
import type { Hand, Stage } from '../world/water/Throwing';
import type { WaterEngine } from '../world/water/WaterEngine';
import { lazyImport } from './lazyImport';

export type GroundState = 'ready' | 'loading' | 'timeout';

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/**
 * The streamed world around the game shell (M2): loads the region manifest, owns the cell
 * streamer, the terrain workers and the per-frame upload budget, and tracks the loading veil's
 * timeout (plan §2.9). Streaming starts on the title screen around the player start, so Play finds
 * its cells already fetched and meshed and only waits for the sim to build colliders.
 */
export class WorldSession {
  region: Region | null = null;
  streamer: CellStreamer | null = null;
  private builder: TerrainBuilder | null = null;
  private districtLight: THREE.Texture | null = null;
  private brushGrain: THREE.Texture | null = null;
  private grass: GrassField | null = null;
  private water: WaterLayer | null = null;
  /** Takes over from `water` once play has started: src/world/water/WaterEngine.ts. */
  private waterEngine: WaterEngine | null = null;
  private waterAsked = false;
  /** What throwing things needs from the app (the arm, sound, a toast). Without it nothing can be thrown. */
  stage: Stage | null = null;
  /** When to ask for it again (s) after a failed download, and how many have failed. */
  private waterAfter = 0;
  private waterTries = 0;
  private life: AmbientLife | null = null;
  private crowd: AmbientCrowd | null = null;
  private crowdAt = 0;
  /** The draw calls the other players leave to the crowd (App). */
  crowdRoom = Infinity;
  private lifeLoading = false;
  private lifeAfter = Infinity;
  /** Overworld horizons still to load once play starts. */
  private farHorizons: string[] = [];
  private loading: Promise<Region> | null = null;
  /** When the veil went up for missing ground (performance.now ms), or null. */
  private veilSince: number | null = null;
  private readonly lookDir = new THREE.Vector3();

  /** `uploads` is the app's per-frame GPU upload budget; the app runs it once a frame. */
  constructor(private readonly renderer: Renderer, private readonly assets: AssetLoader, readonly uploads: UploadBudget, private grassOn = true) {}

  private quality: ViewQuality = 'high';
  private playing = false;
  private cave = false;
  private flying = false;

  /** The graphics quality: how many rings of the world are shown, and how far each prop is drawn. */
  setQuality(choice: QualityChoice): void {
    this.quality = deviceQuality(choice);
    this.grass?.setQuality(this.quality);
    this.applyView();
  }

  /**
   * Behind the title only the nearest two rings stream (the title has a download budget, and Play
   * needs just the ground under the player). In play the view opens to what the quality allows.
   */
  setPlaying(on: boolean): void {
    this.playing = on;
    this.lifeAfter = on ? performance.now() / 1000 + 3 : Infinity;
    if (!on && this.life) this.life.root.visible = false;
    this.applyView();
  }

  /** In the Rootdeep the cave's own fog ends at 180 m: more rings would load cave nobody can see. */
  setCave(on: boolean): void {
    if (on === this.cave) return;
    this.cave = on;
    this.applyView();
  }

  private applyView(): void {
    const wide = this.playing && !this.cave;
    // Behind the title: the shortest draw distances, and no model asked for ahead of need.
    if (this.playing) this.streamer?.setView(wide ? viewRings(this.quality) : viewRings('low'), viewScale(this.quality));
    else this.streamer?.setView(viewRings('low'), viewScale('low'), 0, true);
  }

  /** The player is flying the mount: from high up, props are drawn as their simple models. */
  setFlying(on: boolean): void {
    this.flying = on;
  }

  /** The Grass setting. */
  setGrass(on: boolean): void {
    this.grassOn = on;
    if (this.grass) this.grass.enabled = on;
  }

  /** Load every region as one world (3 retries) and set up streaming. Safe to call again after a failure. */
  load(): Promise<Region> {
    this.loading ??= withRetry(() => loadWorld(), sleep).then(
      (region) => {
        this.setup(region);
        return region;
      },
      (err: unknown) => {
        this.loading = null;
        throw err;
      },
    );
    return this.loading;
  }

  private setup(region: Region): void {
    this.region = region;
    const m = region.manifest;
    this.renderer.worldLook({ fog: m.fog });
    this.builder = new TerrainBuilder();
    const grass = this.assets.texture(TEXTURES.meadow, false);
    this.districtLight = this.assets.texture(TEXTURES.districtLight, false);
    // The bake lays its sheets out in increasing world Z.
    this.districtLight.flipY = false;
    const rock = this.assets.texture(TEXTURES.stone);
    const grain = this.assets.texture(TEXTURES.brushGrain, false);
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    this.brushGrain = grain;
    waterLook.uGrain.value = grain;
    const streamer = new CellStreamer(region, {
      queue: this.assets.queue,
      builder: this.builder,
      uploads: this.uploads,
      grass,
      districtLight: this.districtLight,
      rock,
      sleep,
      props: {
        districtLight: this.districtLight,
        grain,
        // A prop that fails keeps trying: its instances stay hidden only until the file arrives.
        load: (path, priority) => this.assets.gltf(propPath(path), priority, true).then((g) => g.scene),
        uploadTexture: (tex) =>
          new Promise<void>((resolve) =>
            this.uploads.texture(() => {
              // Settle whatever happens: an upload that throws must not leave the prop loading forever.
              try {
                this.renderer.renderer.initTexture(tex);
              } finally {
                resolve();
              }
            }, textureBytes(tex)),
          ),
        compile: (obj) => this.renderer.compile(obj),
        now: () => performance.now(),
      },
    });
    this.streamer = streamer;
    this.applyView();
    this.renderer.scene.add(streamer.root);
    // Warm the terrain program before the first cell lands (it would compile on its first draw).
    void this.renderer.compile(streamer.groundMesh);
    // Levers and tomes are built in code, so no model load warms their program.
    void this.renderer.compile(paintedProbe());
    const field = new GrassField(Math.max(0, m.splatLayers.indexOf('grass')), m.props, m.heightRange);
    field.enabled = this.grassOn;
    field.setQuality(this.quality);
    this.grass = field;
    streamer.root.add(field.root);
    void this.renderer.compile(field.root);
    // Rivers, pools and falls: a few meshes for the whole world, resident like the horizon.
    if (m.water?.length) {
      // Past the fog's far edge the water is fully fogged: those tiles aren't drawn.
      const water = new WaterLayer(m.water, m.fog.far);
      this.water = water;
      streamer.root.add(water.root);
      void this.renderer.compile(water.root);
    }
    // The horizons are resident for the whole session: one per overworld region. Only the start
    // region's loads behind the title (scripts/check-budgets.mjs and the loading e2e count it); the
    // rest wait for Play (loadFarHorizons), since the fog hides most of a neighbour's far ground.
    const horizons = (m as Partial<WorldManifest>).horizons ?? [m.horizon];
    const [sx, , sz] = m.playerStart.pos;
    const startHorizon = `world/${regionAt(sx, sz).id}/`;
    this.farHorizons = horizons.filter((path) => !path.startsWith(startHorizon));
    for (const path of horizons) if (path.startsWith(startHorizon)) this.loadHorizon(path, 'now');
  }

  /** The other regions' horizons, once play has started (at low priority, behind the cells). */
  loadFarHorizons(): void {
    const paths = this.farHorizons;
    this.farHorizons = [];
    for (const path of paths) this.loadHorizon(path, 'later');
  }

  private loadHorizon(path: string, priority: 'now' | 'later'): void {
    const streamer = this.streamer;
    if (!streamer) return;
    this.assets.gltf(path, priority).then(
      (g) => {
        if (this.streamer !== streamer) return;
        streamer.horizon.attach(g.scene);
        void this.renderer.compile(streamer.horizon.root);
      },
      (err: unknown) => console.warn(`[world] horizon ${path} failed to load; distant terrain there stays empty`, err),
    );
  }

  /** The manifest's player start. */
  get start(): { pos: [number, number, number]; yaw: number } | null {
    return this.region?.manifest.playerStart ?? null;
  }

  /**
   * One frame of streaming around `focus` (the app has already spent this frame's upload budget).
   * What the camera faces is asked for first.
   */
  frame(focus: { x: number; z: number; vx: number; vz: number }, view: (CellView & Pick<ReadonlySimView, 'now' | 'entities'>) | null, hand: Hand | null = null): void {
    const streamer = this.streamer;
    if (!streamer) return;
    const now = performance.now() / 1000;
    waterClock.value = now;
    const cam = this.renderer.camera;
    cam.getWorldDirection(this.lookDir);
    streamer.update(focus, view, { x: cam.position.x, z: cam.position.z, dx: this.lookDir.x, dz: this.lookDir.z });
    this.water?.update(focus.x, focus.z);
    if (view && this.playing && !this.waterAsked && now >= this.waterAfter && this.region?.manifest.water?.length) this.loadWater(streamer);
    this.waterEngine?.frame(focus, view, now, this.quality, this.flying, hand);
    this.grass?.update(focus.x, focus.z, now, streamer);
    const hideLife = !view || !this.playing || this.flying || this.veilSince !== null || now < this.lifeAfter;
    if (!hideLife && !this.life && !this.lifeLoading) {
      this.lifeLoading = true;
      // Optional art starts after Play, outside the critical boot transfer and GPU warm-up.
      void Promise.all([import('../world/AmbientLife'), import('../world/AmbientCrowd')]).then(([{ AmbientLife }, { AmbientCrowd }]) => {
        if (this.streamer !== streamer) return;
        this.crowd = new AmbientCrowd(streamer.root, { load: (path) => this.assets.gltf(path, 'later'), ground: this.lifeGround, isLoaded: this.crowdLoaded });
        this.life = new AmbientLife((path) => this.assets.gltf(path, 'later'), (obj) => this.renderer.compile(obj), this.lifeCells, undefined, streamer.obstacles);
        streamer.root.add(this.life.root);
      }).catch((err: unknown) => {
        this.lifeAfter = performance.now() / 1000 + 30;
        console.warn('[world] optional wildlife could not start', err);
      }).finally(() => { this.lifeLoading = false; });
    }
    this.life?.update(focus.x, focus.z, this.cave, this.quality, hideLife, now, this.lifeGround);
    this.crowd?.update(this.crowdAt ? Math.min(0.1, now - this.crowdAt) : 0, focus, this.quality, hideLife, this.crowdRoom);
    this.crowdAt = now;
  }

  /** The water engine comes after Play, and the plain water stays until it is ready to draw. */
  private loadWater(streamer: CellStreamer): void {
    this.waterAsked = true;
    const m = streamer.region.manifest, gl = this.renderer.renderer;
    void lazyImport(() => import('../world/water/WaterEngine'), { label: 'the water', stem: 'WaterEngine', offerReload: false }).catch((err: unknown) => {
      // The connection dropped: ask again later. Not for ever, since a new deploy may have replaced the file.
      if (++this.waterTries < 5) {
        this.waterAsked = false;
        this.waterAfter = performance.now() / 1000 + 30;
      }
      throw err;
    }).then(async ({ WaterEngine, layWater }) => {
      // Working out the flow and building the mesh are some 25 ms each, so a frame goes between them.
      const laid = layWater(m.water ?? []);
      await sleep(0);
      if (this.streamer !== streamer) return;
      const engine = new WaterEngine({
        bodies: m.water ?? [],
        range: m.fog.far,
        props: m.props,
        camera: this.renderer.camera,
        haze: this.renderer.haze,
        cells: this.lifeCells,
        cellChanges: () => streamer.counters.loaded + streamer.counters.unloaded * 4096 + streamer.counters.collidersLoaded * 4096 ** 2,
        ground: this.lifeGround,
        obstacles: streamer.obstacles,
        height: () => gl.domElement.height,
        upload: (tex) => gl.initTexture(tex),
      }, laid);
      await sleep(0);
      const thrown = this.stage ? engine.throwables(this.stage).objects : [], objects = [...engine.objects, ...thrown];
      // Any of it may first show in the cave, or above ground with the sun's shadows or (once the graphics are set
      // to Low) without. One after the other: three.js waits on a material's newest program only.
      for (const [cave, shadows] of [[true, false], [false, false], [false, true]]) await Promise.all(objects.map((o) => this.renderer.compileFor(o, cave, shadows)));
      await Promise.all(objects.map((o) => this.renderer.compile(o)));
      if (this.streamer !== streamer) return engine.dispose();
      this.water?.root.removeFromParent();
      this.water?.dispose();
      this.water = null;
      this.waterEngine = engine;
      streamer.root.add(...objects);
    }).catch((err: unknown) => console.warn('[world] the water engine could not start; the plain water stays', err));
  }

  /** The painted crowd's draw calls now. */
  get crowdDraws(): number {
    return this.crowd?.stats().draws ?? 0;
  }

  /** How far under where the sim has them a body is drawn that stands in a fountain (m; 0 until the water engine runs). */
  sinkAt(x: number, y: number, z: number, stands: boolean): number {
    return this.waterEngine?.sink(x, y, z, stands) ?? 0;
  }

  /** Whether there is water to throw things into yet. */
  get canThrow(): boolean {
    return !this.flying && !!this.waterEngine?.throwing;
  }

  /** Calls off a throw being aimed: the player is somewhere else now. */
  dropThrow(): void {
    this.waterEngine?.throwing?.drop();
  }

  private readonly lifeGround = (x: number, z: number): number | null => this.heightAt(x, z);
  /** A crowd figure is drawn only where its cell's terrain is showing. */
  private readonly crowdLoaded = (x: number, z: number): boolean => {
    const [cx, cz] = cellOf(x, z);
    return !!this.streamer?.grassSource(cx, cz);
  };
  private readonly lifeCells = (cx: number, cz: number): CellData | null => this.streamer?.grassSource(cx, cz)?.json ?? null;

  /**
   * Just before the draw, with the camera where this frame shows it: the props in view go into
   * their instance buffers and the fades move on (world/PropInstancer.ts).
   */
  present(): void {
    const s = this.streamer;
    if (!s) return;
    const cam = this.renderer.camera;
    cam.updateMatrixWorld();
    this.waterEngine?.throwing?.present();
    this.renderer.dive(this.waterEngine?.under ?? false);
    // Height over the ground only counts in flight: on foot the camera can hang over a cliff's drop.
    const ground = this.flying ? s.heightAt(cam.position.x, cam.position.z) : null;
    const aloft = !this.flying ? 0 : ground === null ? null : cam.position.y - ground;
    s.props.present(cam, performance.now() / 1000, s.region.cellSize, aloft);
  }

  /**
   * Send colliders to `sim`. Cells `hold` names keep theirs back until `releaseHeld()`: the expansion's
   * regions, until its packs are in, so their ground never stands without its content (the veil
   * shows there meanwhile).
   */
  attach(sim: CellSink, hold?: (cx: number, cz: number) => boolean): void {
    this.held = hold ? new HeldCells(sim, hold) : null;
    this.streamer?.attach(this.held ?? sim);
    this.veilSince = null;
  }

  /** The held cells' colliders go to the sim now, and every later one goes straight through. */
  releaseHeld(): void {
    this.held?.release();
  }

  detach(): void {
    this.streamer?.detach();
    this.held = null;
    this.veilSince = null;
  }

  private held: HeldCells | null = null;

  /**
   * Whether the player may play: the ground around them has colliders (plan §3.2). While not, the
   * veil shows, and it lifts only when the whole 3 × 3 is ready; after 15 s it times out and the app
   * offers Retry / Return to start.
   */
  ground(view: CellView, pos: { x: number; z: number }): GroundState {
    const s = this.streamer;
    if (!s || s.groundReady(view, pos.x, pos.z, this.veilSince === null)) {
      this.veilSince = null;
      return 'ready';
    }
    const now = performance.now();
    this.veilSince ??= now;
    return now - this.veilSince >= VEIL_TIMEOUT_MS ? 'timeout' : 'loading';
  }

  /** Back from a pause: nothing loads colliders meanwhile, so the veil's 15 s start over. */
  restartVeilClock(): void {
    if (this.veilSince !== null) this.veilSince = performance.now();
  }

  /** The veil's Retry: failed cells fetch again and the 15 s clock restarts. */
  retry(): void {
    this.streamer?.retryFailed();
    this.veilSince = null;
  }

  heightAt(x: number, z: number): number | null {
    return this.streamer?.heightAt(x, z) ?? null;
  }

  /** The debug overlay's world lines: counters and a 7 × 7 ring map around the player. */
  overlayLines(pos: { x: number; z: number } | null): string[] {
    const s = this.streamer;
    if (!s) return [this.loading ? 'world: loading manifest' : 'world: none'];
    const k = s.counters;
    const p = s.props.stats();
    const lines = [
      `cells ${k.loaded} shown  active ${k.active}  visual ${k.visual}  pending ${k.pending}  cached ${k.cached}`,
      `loader queue ${k.queued} waiting + ${k.inFlight} running   uploads ${this.uploads.pending}   builds ${this.builder?.inFlight ?? 0}`,
      `fetched ${k.fetched} (prefetched ${k.prefetched})  unloaded ${k.unloaded}  retries ${k.retries}  failed ${k.failed}`,
      `colliders +${k.collidersLoaded} −${k.collidersUnloaded}   props ${p.instances} in ${p.slots} meshes, templates ${p.ready}/${p.templates}, overflow ${p.overflow}`,
    ];
    if (pos) {
      const [px, pz] = cellOf(pos.x, pos.z);
      const byKey = new Map(s.rings().map((r) => [r.key, r]));
      lines.push('rings (A active, V visual, lower case: loading, @ you, + colliders)');
      for (let dz = 3; dz >= -3; dz--) {
        let row = '  ';
        for (let dx = -3; dx <= 3; dx++) {
          const cx = px + dx, cz = pz + dz;
          const r = byKey.get(`${cx},${cz}`);
          let ch = this.region!.has(cx, cz) ? '·' : ' ';
          if (r) ch = r.level === 'active' ? (r.shown ? 'A' : 'a') : r.shown ? 'V' : 'v';
          if (dx === 0 && dz === 0) ch = '@';
          row += ch + (r?.colliders ? '+' : ' ');
        }
        lines.push(row);
      }
    }
    return lines;
  }

  /** Counters for the QA API and the lap test. */
  qa(): Record<string, unknown> | null {
    const s = this.streamer;
    if (!s) return null;
    return {
      region: this.region!.manifest.id,
      counters: { ...s.counters },
      props: s.props.stats(),
      wildlife: this.life?.stats() ?? { visible: 0, draws: 0, loaded: 0 },
      mushroomAtmosphere: this.life?.groveStats() ?? { spores: 0, glow: 0 },
      uploads: this.uploads.pending,
      horizon: s.horizon.loaded,
      rings: s.rings(),
    };
  }

  dispose(): void {
    this.life?.dispose();
    this.life = null;
    this.crowd?.dispose();
    this.crowd = null;
    this.districtLight?.dispose();
    this.districtLight = null;
    this.brushGrain?.dispose();
    this.brushGrain = null;
    this.grass?.dispose();
    this.water?.dispose();
    this.water = null;
    this.waterEngine?.dispose();
    this.waterEngine = null;
    this.renderer.dive(false);
    this.grass = null;
    this.streamer?.dispose();
    this.streamer = null;
    this.builder?.dispose();
    this.builder = null;
    this.uploads.clear();
  }
}

/** A sim's cell sink that keeps some cells' colliders back until it is released. */
class HeldCells implements CellSink {
  private readonly waiting = new Map<string, CellColliders>();
  private open = false;

  constructor(private readonly sim: CellSink, private readonly hold: (cx: number, cz: number) => boolean) {}

  loadCell(c: CellColliders): void {
    if (!this.open && this.hold(c.cx, c.cz)) this.waiting.set(`${c.cx},${c.cz}`, c);
    else this.sim.loadCell(c);
  }

  unloadCell(cx: number, cz: number): boolean | void {
    if (this.waiting.delete(`${cx},${cz}`)) return true;
    return this.sim.unloadCell(cx, cz);
  }

  release(): void {
    if (this.open) return;
    this.open = true;
    for (const c of this.waiting.values()) this.sim.loadCell(c);
    this.waiting.clear();
  }
}
