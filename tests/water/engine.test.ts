import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CellData, PropKind, WaterBody } from '../../src/content/world/format';
import { patchSpringWater } from '../../src/world/Water';
import { STILL, waterHit, waterLook } from '../../src/world/water/look';
import { fallIn, takeOverWater, waterIn } from '../../src/world/water/modelShader';
import { landing } from '../../src/world/water/modelWater';
import { RippleField } from '../../src/world/water/RippleField';
import { placeStream } from '../../src/world/water/Spray';
import { WaterEngine } from '../../src/world/water/WaterEngine';
import { Mesh } from './mesh';

const POND: WaterBody = { id: 'test_pond', kind: 'pool', center: [32, 32], radius: 14, y: 5 };

/** A basin with 24 streams falling into it from a ring above. */
const model = new Mesh();
model.disc(0, 0.7, 0, 2.5, 0.1);
for (let i = 0; i < 24; i++) model.strip(-1.5 + i * 0.13, 2.3, 0, 1.2, 0.8, 0.71, 0.35);
const water = new THREE.MeshStandardMaterial();
water.name = 'fx_water_spring';
takeOverWater(water, model.geometry(), 'models/props/test_fountain.glb');

/** One that glows, with a thread winding down into it, and one drop under the thread. */
const dripping = new Mesh();
dripping.disc(0, 0.7, 0, 2.5, 0.1);
dripping.helix(1.6, 5, 0.7, 0.48);
dripping.gem(-1.6, 2.65, 0, 0.772);
const thread = new THREE.MeshStandardMaterial();
thread.name = 'fx_water_spring';
patchSpringWater(thread, true);
takeOverWater(thread, dripping.geometry(), 'models/props/drip_fountain.glb');

/** A pool nothing runs into. */
const well = new Mesh();
well.disc(0, 0.9, 0, 1.2, 0.1);
const still = new THREE.MeshStandardMaterial();
still.name = 'fx_water_spring';
takeOverWater(still, well.geometry(), 'models/props/test_well.glb');

function setup({ bodies = [POND], ground = (x: number) => (x > 200 ? 10 : 4.4) }: { bodies?: WaterBody[]; ground?: (x: number, z: number) => number | null } = {}) {
  const cells = new Map<string, CellData>();
  let changes = 0;
  const engine = new WaterEngine({
    bodies,
    range: 500,
    props: { fountain: { path: 'models/props/test_fountain.glb' }, drip_fountain: { path: 'models/props/drip_fountain.glb' }, well: { path: 'models/props/test_well.glb' }, barrel: { path: 'models/props/barrel.glb' }, wf_stir_fall: { path: 'models/props/wf_stir_fall.glb' }, wf_turned_fall: { path: 'models/props/wf_turned_fall.glb' }, river_boulder: { path: 'models/props/river_boulder.glb', collider: { kind: 'cylinder', radius: 1.05, height: 1 } } } as unknown as Record<string, PropKind>,
    camera: new THREE.PerspectiveCamera(), haze: new THREE.Color(),
    cells: (x, z) => cells.get(`${x},${z}`) ?? null,
    cellChanges: () => changes,
    // The fountains stand on a hill, east of the pond.
    ground,
    height: () => 900,
    upload: () => {},
  });
  const body = (x: number, y: number, z: number, extra = {}) => ({ id: 1, tf: { pos: { x, y, z }, prevPos: { x, y, z }, vel: { x: 9, y: 0, z: 9 } }, body: { radius: 0.35, height: 1.8 }, ...extra });
  type Fake = ReturnType<typeof body>;
  const view = { now: 100, entities: [] as Fake[] };
  let clock = 1000;
  return {
    engine, cells, view, body,
    load: (x: number, z: number, props: Record<string, number[]> | null) => {
      if (props) cells.set(`${x},${z}`, { props } as unknown as CellData);
      else cells.delete(`${x},${z}`);
      changes++;
    },
    /** Run `n` frames; `each` moves things before every one. */
    run: (n: number, focus: { x: number; z: number }, each: (i: number) => void = () => { view.now++; }) => {
      for (let i = 0; i < n; i++) {
        each(i);
        engine.frame(focus, view as never, (clock += 1 / 60), 'low', false);
      }
    },
  };
}
const engines: WaterEngine[] = [];
const start = (world?: Parameters<typeof setup>[0]) => {
  const s = setup(world);
  engines.push(s.engine);
  return s;
};
afterEach(() => engines.splice(0).forEach((e) => e.dispose()));

const FOUNTAIN = [300, 10, 300, 0.7, 1.25];

describe('the water engine', () => {
  it('finds a fountain when its cell loads, and forgets it when the cell goes', () => {
    const w = start(), at = { x: 302, z: 300 };
    w.run(2, at);
    expect(w.engine.stats().streams).toBe(0);
    w.load(4, 4, { fountain: FOUNTAIN });
    w.run(30, at);
    expect(w.engine.stats().streams).toBeGreaterThan(5);
    expect(w.engine.stats().landings).toBeGreaterThan(3);
    expect(w.engine.stats().awake).toBe(true);
    expect(w.engine.spray.mesh.visible).toBe(true);
    w.load(4, 4, null);
    w.run(2, at);
    expect(w.engine.stats()).toMatchObject({ streams: 0, landings: 0, wet: 0 });
  });

  it('says how far down a body stands in a fountain near by, for whoever is no entity of the sim', () => {
    const w = start(), at = { x: 302, z: 300 }, water = 10 + 0.7 * 1.25;
    w.run(2, at);
    expect(w.engine.sink(301, water + 0.1, 300, true)).toBe(0);
    w.load(4, 4, { fountain: FOUNTAIN });
    w.run(2, at);
    expect(w.engine.sink(301, water + 0.1, 300, true)).toBeGreaterThan(0.2);
    expect(w.engine.sink(310, water + 0.1, 300, true)).toBe(0);
  });

  const drops = (w: ReturnType<typeof start>) => ['aFrom', 'aToss', 'aDrop'].map((n) => w.engine.spray.mesh.geometry.getAttribute(n) as THREE.BufferAttribute);

  it('says when the camera is under the surface of deep water, and not in a ford', () => {
    const camera = (w: ReturnType<typeof start>) => (w.engine as unknown as { host: { camera: THREE.Camera } }).host.camera.position;
    // The pool under the Veilfalls is 3 m deep and more. Most water is 0.8 m.
    const deep = start({ bodies: [{ ...POND, id: 'veilfalls_pool' }] }), ford = start({ bodies: [{ id: 'ford', kind: 'river', points: [[0, 32, 5], [32, 32, 5], [64, 32, 5]], halfWidth: 4, flow: 1 }] });
    deep.run(3, { x: 32, z: 32 });
    camera(deep).set(32, 5.5, 32);
    expect(deep.engine.under).toBe(false);
    camera(deep).y = 4;
    expect(deep.engine.under).toBe(true);
    // On the bank, however low.
    camera(deep).set(60, 4, 32);
    expect(deep.engine.under).toBe(false);
    ford.run(3, { x: 32, z: 32 });
    expect(ford.engine.stats().wet).toBeGreaterThan(0);
    camera(ford).set(32, 4.8, 32);
    expect(ford.engine.under).toBe(false);
  });

  it('keeps the view clear all across the deepest river, and closed in all across a deep pool', () => {
    const camera = (w: ReturnType<typeof start>) => (w.engine as unknown as { host: { camera: THREE.Camera } }).host.camera.position;
    const river = start({ bodies: [{ id: 'willowrun', kind: 'river', points: [[0, 32, 5], [32, 32, 5], [64, 32, 5]], halfWidth: 7, flow: 1 }] });
    river.run(3, { x: 32, z: 32 });
    expect(river.engine.stats().wet).toBeGreaterThan(0);
    for (let z = 24; z <= 40; z += 0.25) {
      camera(river).set(32, 4.6, z);
      expect(river.engine.under).toBe(false);
    }
    const pool = start({ bodies: [{ ...POND, id: 'veilfalls_pool' }] });
    pool.run(3, { x: 32, z: 32 });
    // Out from the middle and up the bank, swaying: under all the way to the edge, and out once.
    const seen: boolean[] = [];
    for (let i = 0; i <= 700; i++) {
      camera(pool).set(32 + i * 0.06, 4.6, 32 + 0.6 * Math.sin(i / 10));
      seen.push(pool.engine.under);
    }
    expect(seen[0]).toBe(true);
    expect(seen.at(-1)).toBe(false);
    expect(seen.lastIndexOf(true)).toBe(seen.indexOf(false) - 1);
  });

  it('knows the pool a flyer goes down into, though they took off far from it', () => {
    const w = start({ bodies: [{ ...POND, id: 'veilfalls_pool' }] }), camera = (w.engine as unknown as { host: { camera: THREE.Camera } }).host.camera.position;
    w.run(3, { x: 400, z: 400 });
    camera.set(32, 4, 32);
    w.engine.frame({ x: 32, z: 32 }, w.view as never, 1e4, 'high', true);
    expect(w.engine.under).toBe(true);
  });

  it('takes no notice of far cells, and drops in the air stay on course when something near changes', () => {
    const w = start(), at = { x: 302, z: 300 };
    w.load(4, 4, { fountain: FOUNTAIN });
    w.run(5, at);
    const sent = drops(w).map((a) => a.version), were = drops(w).map((a) => a.array.slice());
    w.load(9, 9, { barrel: [600, 10, 600, 0, 1] });
    w.run(2, at);
    w.run(2, { x: 309, z: 300 });
    expect(drops(w).map((a) => a.version)).toEqual(sent);
    // A second one further off: the first keeps its drops, though each now gets fewer.
    w.load(5, 4, { fountain: [330, 10, 300, 0, 1] });
    w.run(2, at);
    expect(drops(w)[0].version).toBeGreaterThan(sent[0]);
    expect([...drops(w)[0].array.slice(0, 12)]).toEqual([...were[0].slice(0, 12)]);
  });

  it('fills a basin that turns up just as the grid moves', () => {
    const w = start(), fresh = start();
    w.run(5, { x: 296, z: 300 });
    w.load(4, 4, { fountain: FOUNTAIN });
    w.run(5, { x: 300, z: 300 });
    fresh.load(4, 4, { fountain: FOUNTAIN });
    fresh.run(5, { x: 300, z: 300 });
    expect(fresh.engine.stats().wet).toBeGreaterThan(200);
    expect(w.engine.stats().wet).toBe(fresh.engine.stats().wet);
  });

  it('gives every side of a crowded fountain its spray', () => {
    const w = start();
    w.load(4, 4, { fountain: [...FOUNTAIN, 306, 10, 300, 0, 1, 300, 10, 306, 0, 1, 306, 10, 306, 0, 1, 303, 10, 303, 0, 1] });
    w.run(2, { x: 302, z: 300 });
    // Five of them are too many streams, and each keeps most of its own.
    expect(w.engine.stats().streams).toBe(96);
  });

  it('throws drops that glow from the water that does, and from no other', () => {
    for (const [prop, sign] of [['fountain', 1], ['drip_fountain', -1]] as const) {
      const w = start();
      w.load(4, 4, { [prop]: FOUNTAIN });
      w.run(2, { x: 302, z: 300 });
      const drop = drops(w)[2].array, thrown = Array.from({ length: drop.length / 4 }, (_, i) => i * 4).filter((i) => drop[i] > 0);
      expect(thrown.length).toBeGreaterThan(3);
      expect(thrown.every((i) => Math.sign(drop[i + 1]) === sign), prop).toBe(true);
    }
  });

  it('dimples the pool where a drip lands, when it lands', () => {
    const w = start(), at = { x: 302, z: 300 };
    w.load(4, 4, { drip_fountain: FOUNTAIN });
    w.run(1, at);
    expect(w.engine.stats()).toMatchObject({ drips: 1 });
    const all = vi.spyOn(RippleField.prototype, 'press'), { period, phase, x, z } = waterIn('drip_fountain')!.drips[0];
    const landings = (from: number, to: number) => Math.floor(to / period + phase) - Math.floor(from / period + phase);
    const n = 600, before = 1000 + 1 / 60;
    w.run(n, at);
    expect(landings(before, before + n / 60)).toBeGreaterThan(1);
    // The thread itself stirs the pool too, and presses harder.
    const press = all.mock.calls.filter(([, , , depth]) => depth === 0.014);
    all.mockRestore();
    expect(press).toHaveLength(landings(before, before + n / 60));
    const p = new THREE.Vector3(x, 0, z).multiplyScalar(FOUNTAIN[4]).applyAxisAngle(new THREE.Vector3(0, 1, 0), FOUNTAIN[3]);
    expect(press[0][0]).toBeCloseTo(300 + p.x, 3);
    expect(press[0][1]).toBeCloseTo(300 + p.z, 3);
    // Paused: the drops hang where they are, and so does the pool.
    w.run(30, at, () => {});
    const still = vi.spyOn(RippleField.prototype, 'press');
    w.run(n, at, () => {});
    expect(still.mock.calls.filter(([, , , depth]) => depth === 0.014)).toHaveLength(0);
    still.mockRestore();
    w.load(4, 4, null);
    w.run(1, at);
    expect(w.engine.stats()).toMatchObject({ drips: 0 });
  });

  it('lets a wader make waves, and only while the game runs', () => {
    const w = start(), at = { x: 32, z: 32 }, me = w.body(32, 4.4, 32);
    w.view.entities = [me];
    // Paused: the sim's clock stands still, though the wader's last step still reads as movement.
    me.tf.prevPos.x -= 5 / 60;
    w.run(60, at, () => {});
    expect(w.engine.stats().peak).toBe(0);
    w.run(40, at, () => {
      w.view.now++;
      me.tf.prevPos.x = me.tf.pos.x;
      me.tf.pos.x += 5 / 60;
    });
    expect(w.engine.stats().peak).toBeGreaterThan(0.02);
    expect(w.engine.stats().peak).toBeLessThan(0.28);
  });

  it('leaves alone what stands still, flies over, waits offstage, or carries a rider', () => {
    for (const change of [{}, { fly: true }, { offLayer: true }, { mount: { rider: 7 } }]) {
      const w = start(), me = w.body(32, 'fly' in change ? 6 : 4.4, 32, change);
      w.view.entities = [me];
      const moves = Object.keys(change).length > 0;
      w.run(20, { x: 32, z: 32 }, () => {
        w.view.now++;
        me.tf.prevPos.x = me.tf.pos.x;
        if (moves) me.tf.pos.x += 5 / 60;
      });
      expect(w.engine.stats().peak, JSON.stringify(change)).toBeLessThan(0.03);
    }
  });

  it('splashes when someone jumps in', () => {
    const w = start(), me = w.body(32, 6, 32);
    w.view.entities = [me];
    w.run(30, { x: 32, z: 32 }, () => {
      w.view.now++;
      me.tf.prevPos.y = me.tf.pos.y;
      me.tf.pos.y = Math.max(4.4, me.tf.pos.y - 8 / 60);
    });
    expect(w.engine.spray.mesh.visible).toBe(true);
    expect(w.engine.stats().peak).toBeGreaterThan(0.01);
  });

  it('splashes in the middle of the deepest pool, whose bed is far down', () => {
    // 3.5 m deep: the ground under the player is the bed.
    const w = start({ bodies: [{ id: 'veilfalls_pool', kind: 'pool', center: [32, 32], radius: 34, y: 21.6 }], ground: () => 18.1 }), me = w.body(32, 24, 32);
    w.view.entities = [me];
    w.run(40, { x: 32, z: 32 }, () => {
      w.view.now++;
      me.tf.prevPos.y = me.tf.pos.y;
      me.tf.pos.y = Math.max(20.4, me.tf.pos.y - 9 / 60);
    });
    expect(w.engine.stats().wet).toBeGreaterThan(1000);
    expect(w.engine.stats().peak).toBeGreaterThan(0.01);
    expect(waterLook.uRippleBox.value.w).toBe(21.6);
  });

  it('lets a splash come down though the player walks on, and then draws nothing', () => {
    const w = start(), me = w.body(32, 4.4, 32);
    w.view.entities = [me];
    let hidden = 0;
    w.run(90, me.tf.pos, () => {
      w.view.now++;
      me.tf.prevPos.x = me.tf.pos.x;
      me.tf.pos.x += 6 / 60;
      if (w.view.now > 120 && !w.engine.spray.mesh.visible) hidden++;
    });
    expect(hidden).toBe(0);
    w.run(120, me.tf.pos, () => { me.tf.prevPos.x = me.tf.pos.x; w.view.now++; });
    expect(w.engine.spray.mesh.visible).toBe(false);
  });

  it('does nothing far from water', () => {
    const w = start();
    w.run(5, { x: 900, z: 900 });
    expect(w.engine.stats()).toMatchObject({ wet: 0, awake: false });
    expect(waterLook.uRippleBox.value.z).toBe(0);
  });

  it('answers when something drops into a well, for as long as it runs', () => {
    const w = start(), at = { x: 32, z: 32 };
    // Built, but not running yet.
    expect(waterHit.splash).toBeNull();
    w.run(30, at);
    expect(w.engine.stats().peak).toBe(0);
    waterHit.splash!(32, 5, 32, 0.8);
    w.run(6, at);
    expect(w.engine.stats().peak).toBeGreaterThan(0.01);
    expect(w.engine.spray.mesh.visible).toBe(true);
    const hit = waterLook.uHit.value;
    expect([hit.x, hit.y, hit.w]).toEqual([32, 32, 0.8]);
    expect(hit.z).toBeCloseTo(6 / 60, 3);
    // Paused: the rings wait with everything else.
    w.run(60, at, () => {});
    const held = hit.z;
    w.run(60, at, () => {});
    expect(hit.z).toBe(held);
    // Gone flying: the rings are over, not waiting for the player to land.
    w.engine.frame(at, null, 9, 'high', true);
    expect(hit.w).toBe(0);
    waterHit.splash!(32, 5, 32, 0.8);
    w.engine.dispose();
    expect(waterHit.splash).toBeNull();
    expect(hit.w).toBe(0);
  });

  it('throws up drops that shine where the water does, and only there', () => {
    const w = start(), at = { x: 302, z: 300 }, shining = () => (drops(w)[2].array as Float32Array).filter((v, i) => i % 4 === 1 && v < 0).length;
    w.load(4, 4, { fountain: FOUNTAIN, drip_fountain: [320, 10, 300, 0, 1] });
    w.run(5, at);
    const before = shining();
    w.engine.spray.splash(300, 10.9, 300, 0.8, 0, 0, 1, 1001);
    expect(shining()).toBe(before);
    w.engine.spray.splash(321, 10.7, 300, 0.8, 0, 0, 1, 1001);
    expect(shining()).toBeGreaterThan(before + 10);
    // Over it, and a moment later down in the air beside it.
    const now = shining();
    w.engine.spray.splash(324, 10.7, 300, 0.8, 0, 0, 1, 1001);
    expect(shining()).toBe(now);
  });

  it('is deep in a well, for what is thrown into it, and ripples there as before', () => {
    const w = start(), at = { x: 302, z: 300 };
    w.load(4, 4, { fountain: FOUNTAIN, well: [310, 10, 300, 0, 1] });
    w.run(5, at);
    const deep = (all: readonly { x: number; depth: number }[], x: number) => all.find((b) => b.x === x)!.depth;
    expect(deep(w.engine.bowls, 310)).toBeGreaterThan(1.5);
    expect(deep(w.engine.basins, 310)).toBeLessThan(0.5);
    expect(deep(w.engine.bowls, 300)).toBeLessThan(0.5);
  });

  it('tells the rivers where rocks stand and falls come down, nearest first, and forgets them when they go', () => {
    const fall = new THREE.MeshStandardMaterial(), w = start(), here = { x: 32, z: 32 };
    fall.name = 'fx_water';
    takeOverWater(fall, new THREE.PlaneGeometry(6, 20).translate(0, 10, 0), 'models/props/wf_stir_fall.glb');
    const stirs = () => waterLook.uStirs.value.filter((v) => v.w !== 0).map((v) => v.toArray());
    // Under nought is a rock, and how wide it is where it stands.
    w.load(0, 0, { river_boulder: [40, 4.9, 32, 0, 2, 34, 4.9, 32, 0, 1], wf_stir_fall: [32, 5, 20, 0, 1] });
    w.run(2, here);
    expect(stirs()).toEqual([[34, 4.9, 32, -1.05], [40, 4.9, 32, -2.1], [32, 5, 20, 6 * 0.42]]);
    w.load(0, 0, null);
    w.run(2, here);
    expect(stirs()).toEqual([]);
  });

  it('draws the shore where the ground rises out of the water, once its cell has loaded', () => {
    let loaded = false;
    // A bank like a wall, 3 m nearer than the pond was cut to.
    const w = start({ ground: (x, z) => (loaded ? (Math.hypot(x - 32, z - 32) < 11 ? 4 : 7) : null) }), here = { x: 32, z: 32 };
    const { geometry } = w.engine.surface.mesh, at = geometry.getAttribute('position'), shore = geometry.getAttribute('aShore'), before = [...shore.array];
    w.run(2, here);
    expect([...shore.array]).toEqual(before);
    loaded = true;
    w.load(0, 0, null);
    // A cell a frame, and the pond lies in four at most.
    w.run(5, here);
    const rings = new Map<number, number>();
    for (let i = 0; i < at.count; i++) {
      const d = Math.hypot(at.getX(i) - 32, at.getZ(i) - 32), ring = Math.round(d * 100) / 100;
      if (d < 10.9) expect(shore.getX(i)).toBeCloseTo(1, 5);
      else expect(shore.getX(i)).toBeLessThan(0);
      expect(shore.getY(i)).toBe(before[i * 2 + 1]);
      if (Math.abs(at.getZ(i) - 32) < 0.01 && at.getX(i) > 32) rings.set(ring, shore.getX(i));
    }
    // Along a line out from the middle, the depth comes to nothing at the foot of the wall: neither under it nor short of it.
    const out = [...rings].sort((a, b) => a[0] - b[0]), k = out.findIndex(([, depth]) => depth < 0), [[d0, wet], [d1, dry]] = [out[k - 1], out[k]];
    expect(Math.abs(d0 + ((d1 - d0) * wet) / (wet - dry) - 11)).toBeLessThan(0.3);
  });

  it('measures a shore again when the cell beside it comes later', () => {
    // The same wall, and the pond lies over the corner of four cells.
    const loaded = new Set<string>(), wall = (x: number, z: number) => (loaded.has(`${Math.floor(x / 64)},${Math.floor(z / 64)}`) ? (Math.hypot(x - 64, z - 64) < 11 ? 4 : 7) : null);
    const shores = (order: string[][]) => {
      loaded.clear();
      const w = start({ bodies: [{ ...POND, center: [64, 64] }], ground: wall });
      for (const some of order) {
        for (const c of some) loaded.add(c);
        w.load(0, 0, null);
        w.run(12, { x: 64, z: 64 });
        for (const depth of w.engine.surface.mesh.geometry.getAttribute('aShore').array) expect(depth).toBeGreaterThanOrEqual(-4);
      }
      return [...w.engine.surface.mesh.geometry.getAttribute('aShore').array];
    };
    const all = ['0,0', '1,0', '0,1', '1,1'];
    expect(shores(all.map((c) => [c]))).toEqual(shores([all]));
  });

  it('parts a turned and scaled fall round whoever stands in it, where its water is drawn', () => {
    const fall = new THREE.MeshStandardMaterial(), w = start(), yaw = 0.7, scale = 1.3;
    fall.name = 'fx_water';
    takeOverWater(fall, new THREE.PlaneGeometry(6, 20, 4, 10).translate(0, 10, 0), 'models/props/wf_turned_fall.glb');
    w.load(0, 0, { wf_turned_fall: [32, 5, 20, yaw, scale] });
    w.view.entities.push(w.body(32, 5, 20));
    w.run(4, { x: 32, z: 20 });
    // Its sheet hangs straight down, so it is as far forward at any height but the crest.
    const forward = fallIn('wf_turned_fall')!.drawn[1] * scale, gap = waterLook.uGaps.value.find((g) => g.w > 0)!;
    expect(forward).toBeGreaterThan(0.1);
    expect(gap.x).toBeCloseTo(32 + Math.sin(yaw) * forward, 1);
    expect(gap.z).toBeCloseTo(20 + Math.cos(yaw) * forward, 1);
  });

  it('hangs no water in the air where the ground falls away beside a river', () => {
    // A ledge that ends 10 m from the middle of the pond, with 30 m of air below it.
    const w = start({ ground: (x, z) => (Math.hypot(x - 32, z - 32) < 10 ? 4 : -25) }), { geometry } = w.engine.surface.mesh;
    const shore = geometry.getAttribute('aShore'), at = geometry.getAttribute('position'), cut = [...shore.array];
    w.load(0, 0, null);
    w.run(6, { x: 32, z: 32 });
    let edge = 0, middle = 0;
    for (let i = 0; i < at.count; i++) {
      if (Math.hypot(at.getX(i) - 32, at.getZ(i) - 32) < 10.1) continue;
      const was = cut[i * 2], is = shore.getX(i);
      // It ends where it was cut to, and what is well inside that looks no deeper than a metre more.
      if (was < 0.3) expect(is, `${++edge}`).toBe(was);
      else expect(is - was, `${++middle}`).toBeLessThanOrEqual(1);
    }
    expect(edge).toBeGreaterThan(10);
  });

  it('gives back what the shared materials borrowed', () => {
    const w = setup();
    w.run(2, { x: 32, z: 32 });
    expect(waterLook.uRipple.value).not.toBe(STILL);
    w.engine.dispose();
    expect(waterLook.uRipple.value).toBe(STILL);
    // The waves are every model's, with or without an engine.
    expect(waterLook.uWaves.value).not.toBe(STILL);
  });
});

describe('a fountain turned and scaled', () => {
  it('lands its water where the model does', () => {
    const s = { x: 0.2, y: 2, z: 1.2, vx: 0.3, vy: 1.4, vz: 1.2, time: 0.74, width: 0.2 }, at = { x: 300, y: 10, z: 300, yaw: 0.7, scale: 1.25 };
    const l = landing(s), o = landing(placeStream(s, at));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(at.x, at.y, at.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), at.yaw), new THREE.Vector3().setScalar(at.scale));
    const p = new THREE.Vector3(l.x, l.y, l.z).applyMatrix4(m);
    expect(Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z)).toBeLessThan(0.01);
    expect(placeStream(s, at).time).toBeGreaterThan(s.time);
  });
});
