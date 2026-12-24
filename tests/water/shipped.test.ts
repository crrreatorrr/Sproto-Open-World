import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { cellColliders, decodeCellBin, sampleHeight } from '../../src/content/world/codec';
import { PhysicsWorld, initPhysics } from '../../src/sim/physics/PhysicsWorld';
import type { CellData, ColliderShape, RegionManifest } from '../../src/content/world/format';
import { KIND } from '../../src/world/water/modelWater';
import { fallIn, takeOverWater } from '../../src/world/water/modelShader';
import { THROWABLES } from '../../src/world/water/throwables';
import { Solids } from '../../src/world/water/solids';
import { layWater } from '../../src/world/water/rivers';
import type { Hit, Item } from '../../src/world/water/thrown';
import { WaterEngine } from '../../src/world/water/WaterEngine';
import { WaterSurface } from '../../src/world/water/WaterSurface';

/** Things thrown into the rivers and falls that ship, with the cliffs, steps and ground that stand round them. */

const PUBLIC = 'public', REGION = 'waterfalls', CELL = 64;
const manifest = JSON.parse(fs.readFileSync(`${PUBLIC}/world/${REGION}/region.json`, 'utf8')) as RegionManifest;
const cells = new Map<string, { data: CellData; heights: Float32Array; shapes: readonly ColliderShape[] } | null>();

function cell(cx: number, cz: number) {
  const key = `${cx},${cz}`;
  if (!cells.has(key)) {
    const c = manifest.cells.find((o) => o.cx === cx && o.cz === cz);
    if (!c) cells.set(key, null);
    else {
      const { heights } = decodeCellBin(fs.readFileSync(path.join(PUBLIC, c.bin)), manifest.heightRange);
      const data = JSON.parse(fs.readFileSync(path.join(PUBLIC, c.json), 'utf8')) as CellData;
      cells.set(key, { data, heights, shapes: cellColliders(data, heights, manifest).shapes });
    }
  }
  return cells.get(key)!;
}

function ground(x: number, z: number): number | null {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), c = cell(cx, cz);
  return c ? sampleHeight(c.heights, cx, cz, x, z) : null;
}

/** The engine round (x, z), and time to run. */
function at(x: number, y: number, z: number) {
  const engine = new WaterEngine({
    bodies: manifest.water ?? [], range: 500, props: manifest.props, camera: new THREE.PerspectiveCamera(), haze: new THREE.Color(), cells: (a, b) => cell(a, b)?.data ?? null, cellChanges: () => 0,
    ground, obstacles: (a, b) => cell(a, b)?.shapes, height: () => 900, upload: () => {},
  });
  const { thrown } = engine.throwables({ arm: () => {}, hand: () => false, sound: () => {}, say: () => {}, thump: () => {} });
  const me = { id: 1, offLayer: true, progress: {}, tf: { pos: { x, y, z }, prevPos: { x, y, z }, vel: {} }, body: { radius: 0.35, height: 1.8 } };
  const view = { now: 100, entities: [me] };
  let clock = 1000;
  const run = (seconds: number) => {
    for (let i = Math.round(seconds * 60); i > 0; i--) {
      view.now++;
      engine.frame(me.tf.pos, view as never, (clock += 1 / 60), 'low', false, null);
    }
  };
  run(0.05);
  return { engine, thrown, run };
}
const FALLS = ['wf_fall_tall', 'wf_fall_mid', 'wf_cascade_steps'], laid = new Map<string, THREE.BufferGeometry>();
const kind = (id: string) => ({ ...THROWABLES.find((k) => k.id === id)!, fuse: undefined });

beforeAll(async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  for (const stem of FALLS) for (const far of ['', '-lod1']) {
    const doc = await io.read(`${PUBLIC}/assets/models/props/${stem}${far}.glb`);
    for (const node of doc.getRoot().listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
      const name = p.getMaterial()?.getName() ?? '';
      if (!name.startsWith('fx_water')) continue;
      const m = node.getWorldMatrix(), from = p.getAttribute('POSITION')!, position: number[] = [];
      for (let i = 0; i < from.getCount(); i++) {
        const [x, y, z] = from.getElement(i, [0, 0, 0]);
        for (let k = 0; k < 3; k++) position.push(m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]);
      }
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)), uv = p.getAttribute('TEXCOORD_0')!;
      g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: uv.getCount() }, (_, i) => uv.getElement(i, [0, 0])).flat(), 2));
      g.setIndex([...p.getIndices()!.getArray()!]);
      // The far model by a name of its own, or it would be taken for the near one's.
      const name2 = far ? `${stem}_far` : stem;
      takeOverWater(Object.assign(new THREE.MeshStandardMaterial(), { name }), g, `models/props/${name2}${far}.glb`);
      laid.set(name2, g);
    }
  }
}, 60000);

describe('in the rivers and falls that ship', () => {
  it.each(FALLS.flatMap((f) => [f, `${f}_far`]))('the water of %s parts where it is drawn, from its foot to its crest', (stem) => {
    const at = laid.get(stem)!.getAttribute('position'), kind = laid.get(stem)!.getAttribute('aWater'), { drawn, x, z, width, drop } = fallIn(stem)!;
    // The sheet and its veil just over and just under a height, across the middle.
    const near = (h: number): number[] => [0, 0.25].flatMap((layer) => {
      const rows = Array.from({ length: at.count }, (_, i) => i).filter((i) => kind.getX(i) === KIND.fall + layer && Math.abs(at.getX(i) - x) < width / 4);
      const over = Math.min(...rows.map((i) => at.getY(i)).filter((y) => y >= h)), under = Math.max(...rows.map((i) => at.getY(i)).filter((y) => y <= h));
      return rows.filter((i) => at.getY(i) === over || at.getY(i) === under).map((i) => at.getZ(i) - z);
    });
    // Not the crest itself, where the water lies flat over the lip. From one step of the cascade to the next it is a guess.
    const slack = stem.startsWith('wf_cascade') ? 0.35 : 0.1;
    for (let k = 0; k < drawn.length - 1; k++) {
      const there = near((k / (drawn.length - 1)) * drop);
      expect(drawn[k], `level ${k}`).toBeGreaterThan(Math.min(...there) - slack);
      expect(drawn[k], `level ${k}`).toBeLessThan(Math.max(...there) + slack);
    }
  });

  it.each(['veil_main', 'veil_west', 'lowveil_upper', 'gorge_upper', 'gorge_lower'])('what floats down %s goes over its fall, and on', (id) => {
    const rows = at(0, 0, 0).engine.rivers.find((r) => r.id === id)!.rows, end = rows[rows.length - 1];
    const w = at(end.x, end.y, end.z), row = rows.reduce((best, r) => (Math.abs(end.s - r.s - 15) < Math.abs(end.s - best.s - 15) ? r : best));
    const fall = w.engine.falls.find((f) => f.y < end.y - 3 && Math.abs(f.y + f.drop - end.y) < 1)!;
    expect(fall).toBeDefined();
    const out: { it: Item; name: string }[] = [];
    for (const lane of [-1.5, 0, 1.5]) for (const k of ['duck', 'boat', 'ball']) {
      out.push({ name: `${k} at ${lane}`, it: w.thrown.throw(kind(k), row.x + row.nx * lane, row.y + 0.4, row.z + row.nz * lane, 0, 0, 0) });
    }
    w.run(38);
    // Down in the water under the fall, and moved on from its foot. (Under gorge_upper that may be over the next one.)
    const stuck = out.filter(({ it }) => !it.live || it.y > fall.y + 1 || (!it.wet && it.y > fall.y - 0.5) || Math.hypot(it.x - fall.x, it.z - fall.z) < 2);
    expect(stuck.map(({ it, name }) => `${name}: ${[it.x, it.y, it.z].map((v) => v.toFixed(1))}`)).toEqual([]);
  }, 60000);

  it('nothing is held under at the foot of the stepped cascade', () => {
    const w = at(1120, 21.6, 1738), f = w.engine.falls.reduce((a, b) => (b.drop < a.drop ? b : a)), nx = -f.az, nz = f.ax;
    const out: { it: Item; name: string }[] = [];
    for (const k of ['duck', 'boat', 'ball']) for (const ahead of [-0.4, 0, 0.4]) {
      const side = (out.length - 4) * 0.8;
      out.push({ name: `${k} ${ahead}`, it: w.thrown.throw(kind(k), f.x + nx * ahead + f.ax * side, f.y + 1.6, f.z + nz * ahead + f.az * side, -0.5 * nx, -2, -0.5 * nz) });
    }
    w.run(10);
    const held = out.filter(({ it }) => it.y + it.kind.r < it.level || (it.x - f.x) * nx + (it.z - f.z) * nz < 2);
    expect(held.map(({ it, name }) => `${name}: ${it.y.toFixed(2)}`)).toEqual([]);
  }, 60000);

  it('things meet the same solids as the sim does: tilted steps and bridges, posts and walls', async () => {
    await initPhysics();
    // The shapes that stand in the way, each with what is round it.
    const shapes = manifest.cells.flatMap(({ cx, cz }) => cell(cx, cz)!.shapes.map((s) => ({ s, cx, cz })));
    const tilted = shapes.filter(({ s }) => s.kind === 'box' && s.tilt), rest = shapes.filter(({ s }) => !(s.kind === 'box' && s.tilt));
    const some = [...every(tilted, 24), ...every(rest, 24)];
    expect(tilted.length).toBeGreaterThan(10);
    const solids = new Solids((cx, cz) => cell(cx, cz)?.shapes, () => [], () => null), hit: Hit = { t: 0, nx: 0, ny: 0, nz: 0, deep: 0 };
    const world = new PhysicsWorld({ id: 'probe', spawn: { pos: [0, 0, 0], yaw: 0 }, shapes: [] }), laid = new Set<string>(), wrong: string[] = [];
    let compared = 0;
    for (const { s, cx, cz } of some) {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const key = `${cx + a},${cz + b}`, c = cell(cx + a, cz + b);
        if (!c || laid.has(key)) continue;
        laid.add(key);
        // Only the solids: the ground is far below.
        world.addCellBody(key, { cx: cx + a, cz: cz + b, heights: c.heights.map(() => -900), shapes: [] });
        for (const o of c.shapes) world.addCellShape(key, o);
      }
      world.step();
      const wide = s.kind === 'box' ? Math.min(s.half[0], s.half[2]) : s.radius, high = s.kind === 'box' ? s.half[1] : s.height / 2, R = 0.2;
      for (let i = 0; i < 12; i++) {
        const turn = i * 2.4, off = wide * ((i % 4) / 4), x = s.pos[0] + Math.cos(turn) * off, z = s.pos[2] + Math.sin(turn) * off;
        // Straight down onto it, and level into its side.
        const down = i % 2 === 0, from = down ? { x, y: s.pos[1] + high + 5, z } : { x: x + Math.cos(turn) * (wide * 2 + 4), y: s.pos[1] + high * 0.3, z: z + Math.sin(turn) * (wide * 2 + 4) };
        const by = down ? { x: 0, y: -8, z: 0 } : { x: x - from.x, y: 0, z: z - from.z }, long = Math.hypot(by.x, by.y, by.z);
        const theirs = world.sphereCast(from, by, R)?.distance ?? Infinity;
        if (theirs < 0.05 || theirs === Infinity) continue;
        const ours = solids.hit(from.x, from.y, from.z, by.x, by.y, by.z, R, hit) ? hit.t * long : Infinity;
        compared++;
        // A round edge gets a little further past a corner than a square one, and may miss what that grazes.
        if (ours > theirs + 0.02 || (down && ours < theirs - R * 1.5)) wrong.push(`${s.kind} at ${s.pos.map((v) => v.toFixed(1))} ${down ? 'down' : 'side'}: ${ours.toFixed(2)}, the sim ${theirs.toFixed(2)}`);
      }
    }
    world.dispose();
    expect(compared).toBeGreaterThan(200);
    expect(wrong).toEqual([]);
  }, 60000);
});

describe('the shore of the rivers that ship', () => {
  it('has its line of foam where the ground meets the water', () => {
    const { rivers, ponds } = layWater(manifest.water ?? []), surface = new WaterSurface(rivers, ponds, 500), { geometry } = surface.mesh;
    const at = geometry.getAttribute('position'), shore = geometry.getAttribute('aShore'), index = geometry.index!, cut = [...shore.array];
    while (surface.sound(ground));
    let edge = 0, off = 0, deeper = 0, dry = 0;
    for (let t = 0; t < index.count; t += 3) {
      const v = [0, 1, 2].map((k) => index.getX(t + k)), across = (get: (i: number) => number, a: number, b: number) => get(v[0]) * (1 - a - b) + get(v[1]) * a + get(v[2]) * b;
      for (let a = 0.05; a < 1; a += 0.1) for (let b = 0.05; a + b < 1; b += 0.1) {
        const y = ground(across((i) => at.getX(i), a, b), across((i) => at.getZ(i), a, b)), planned = across((i) => cut[i * 2], a, b);
        if (y === null || planned < 0) continue;
        const deep = across((i) => at.getY(i), a, b) - y, shown = across((i) => shore.getX(i), a, b);
        if (deep > 0.4) {
          deeper++;
          if (shown < 0) dry++;
        }
        if (deep < 0 || deep > 0.05) continue;
        edge++;
        if (Math.abs(shown) > 0.15) off++;
      }
    }
    surface.dispose();
    expect(edge).toBeGreaterThan(100);
    expect(off / edge).toBeLessThan(0.02);
    // And hides next to none of the water that is deep enough to miss.
    expect(dry / deeper).toBeLessThan(0.005);
  });

  it('follows the ground, and leaves no water in the air at the brink of a fall', () => {
    const { rivers, ponds } = layWater(manifest.water ?? []), surface = new WaterSurface(rivers, ponds, 500), { geometry } = surface.mesh;
    const at = geometry.getAttribute('position'), shore = geometry.getAttribute('aShore'), cut = [...shore.array];
    while (surface.sound(ground));
    let moved = 0, brink = 0;
    const wrong: string[] = [];
    for (let i = 0; i < at.count; i++) {
      const was = cut[i * 2], is = shore.getX(i), y = ground(at.getX(i), at.getZ(i));
      if (is !== was) moved++;
      if (y !== null && at.getY(i) - y > 1.5 && was <= 0) brink++;
      if (!Number.isFinite(is) || (was <= 0 && is > 0)) wrong.push(`${at.getX(i).toFixed(1)}, ${at.getZ(i).toFixed(1)}: ${was.toFixed(2)} to ${is.toFixed(2)}`);
    }
    surface.dispose();
    expect(wrong).toEqual([]);
    expect(Math.min(moved, brink)).toBeGreaterThan(20);
  });
});

/** `n` of them, spread over the whole list. */
function every<T>(list: readonly T[], n: number): T[] {
  return Array.from({ length: Math.min(n, list.length) }, (_, i) => list[Math.floor((i * list.length) / Math.min(n, list.length))]);
}
