import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CELL_RES, CELL_SIZE, type PropKind, type RegionManifest } from '../../src/content/world/format';
import { GeometryBatch, layoutKey, lookKey } from '../../src/world/GeometryBatch';
import { GroundBatch } from '../../src/world/GroundBatch';
import { Horizon } from '../../src/world/Horizon';
import { BATCH_MAX_CAPACITY, PropInstancer } from '../../src/world/PropInstancer';
import { buildTerrainMesh } from '../../src/world/terrainMesh';

/**
 * QA PERF-01: Bellmere drew up to 296 times a frame against a budget of 200. The world's ground, its
 * horizon and the props there are only a few of are drawn in shared calls now. These check that
 * sharing loses nothing: the same triangles in the same places, the same shadow casters, and
 * everything given back when it leaves.
 */

const VIEW = [null, null, null, null, null, null] as unknown as Parameters<THREE.Object3D['onBeforeShadow']>;

/** What a batch would draw now, ignoring the view: per shown instance, its triangles and where it stands. */
function shown(b: THREE.BatchedMesh | GeometryBatch): { triangles: number; at: THREE.Vector3 }[] {
  const out: { triangles: number; at: THREE.Vector3 }[] = [];
  const m = new THREE.Matrix4();
  for (let i = 0; i < b.maxInstanceCount; i++) {
    try {
      if (!b.getVisibleAt(i)) continue;
    } catch {
      continue; // no such instance
    }
    const range = b.getGeometryRangeAt(b.getGeometryIdAt(i))!;
    b.getMatrixAt(i, m);
    out.push({ triangles: range.count / 3, at: new THREE.Vector3().setFromMatrixPosition(m) });
  }
  return out;
}

describe('one draw for the ground of every loaded cell', () => {
  const data = (cx: number, cz: number, h: number, res: 64 | 32 | 16 = 16) =>
    buildTerrainMesh(new Float32Array(CELL_RES * CELL_RES).fill(h), new Uint8Array(CELL_RES * CELL_RES * 4).fill(64), cx, cz, res);

  it('keeps every cell\'s triangles, each standing at its own corner', () => {
    const ground = new GroundBatch(new THREE.MeshStandardMaterial());
    const cells = [data(4, 4, 10), data(5, 4, 20, 32), data(-1, 7, 30, 64)];
    ground.add(4, 4, cells[0]);
    ground.add(5, 4, cells[1]);
    ground.add(-1, 7, cells[2]);
    expect(shown(ground.mesh).map((s) => s.triangles)).toEqual(cells.map((c) => c.index.length / 3));
    expect(shown(ground.mesh).map((s) => [s.at.x, s.at.z])).toEqual([[4, 4], [5, 4], [-1, 7]].map(([x, z]) => [x * CELL_SIZE, z * CELL_SIZE]));
    ground.dispose();
  });

  it('knows how high each cell reaches, so one in view is never culled', () => {
    const ground = new GroundBatch(new THREE.MeshStandardMaterial());
    const tile = ground.add(5, 6, data(5, 6, 12));
    const box = ground.mesh.getBoundingBoxAt(tile.slot.geometry, new THREE.Box3())!;
    expect(box.max.y).toBeCloseTo(12, 5);
    expect([box.min.x, box.max.x, box.min.z, box.max.z]).toEqual([0, CELL_SIZE, 0, CELL_SIZE]);
    ground.dispose();
  });

  it('a cell that leaves gives its place to the next one of its size, with the new ground in it', () => {
    const ground = new GroundBatch(new THREE.MeshStandardMaterial());
    const a = ground.add(0, 0, data(0, 0, 10));
    ground.add(1, 0, data(1, 0, 20));
    ground.remove(a);
    expect(shown(ground.mesh).map((s) => s.at.x)).toEqual([CELL_SIZE]);
    const free = ground.mesh.unusedVertexCount;
    const c = ground.add(9, 0, data(9, 0, 55));
    expect(c.slot).toEqual(a.slot);
    expect(ground.mesh.unusedVertexCount).toBe(free);
    expect(ground.mesh.getBoundingBoxAt(c.slot.geometry, new THREE.Box3())!.max.y).toBeCloseTo(55, 5);
    expect(shown(ground.mesh).map((s) => s.at.x).sort((x, y) => x - y)).toEqual([CELL_SIZE, 9 * CELL_SIZE]);
    ground.dispose();
  });

  it('grows when more cells load than it has room for', () => {
    const one = data(0, 0, 1);
    const ground = new GroundBatch(new THREE.MeshStandardMaterial(), { cells: 1, vertices: one.position.length / 3, indices: one.index.length });
    for (let i = 0; i < 5; i++) ground.add(i, 0, data(i, 0, i));
    expect(shown(ground.mesh).map((s) => s.at.x / CELL_SIZE)).toEqual([0, 1, 2, 3, 4]);
    ground.dispose();
  });
});

describe('what may share a draw', () => {
  it('equal looks do, whichever file they came from; different ones, textured and see-through ones don\'t', () => {
    const kit = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    expect(lookKey(kit())).toBe(lookKey(kit()));
    const rough = kit();
    rough.roughness = 0.5;
    expect(lookKey(rough)).not.toBe(lookKey(kit()));
    const flat = kit();
    flat.flatShading = true;
    expect(lookKey(flat)).not.toBe(lookKey(kit()));
    const textured = kit();
    textured.map = new THREE.Texture();
    expect(lookKey(textured)).toBeNull();
    const glass = kit();
    glass.transparent = true;
    expect(lookKey(glass)).toBeNull();
    // Taught something in its shader that no key describes: nobody can tell what it looks like.
    const taught = kit();
    taught.onBeforeCompile = () => {};
    expect(lookKey(taught)).toBeNull();
  });

  it('geometries stored differently don\'t', () => {
    const box = new THREE.BoxGeometry();
    const packed = new THREE.BoxGeometry();
    packed.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(72), 3, true));
    expect(layoutKey(new THREE.SphereGeometry())).toBe(layoutKey(box));
    expect(layoutKey(packed)).not.toBe(layoutKey(box));
    expect(layoutKey(box.toNonIndexed())).not.toBe(layoutKey(box));
  });

  it('a full batch makes room and keeps what is in it', () => {
    const box = new THREE.BoxGeometry(), ball = new THREE.SphereGeometry();
    const b = new GeometryBatch(new THREE.MeshStandardMaterial(), 4, 24, 36);
    b.addInstance(b.put(box));
    b.addInstance(b.put(ball));
    expect(shown(b).map((s) => s.triangles)).toEqual([box.index!.count / 3, ball.index!.count / 3]);
    b.dispose();
  });
});

describe('the horizon', () => {
  it('draws every region\'s meshes of one look in one call, where they stand', () => {
    const horizon = new Horizon({ origin: [0, 0], size: [8, 8], cellSize: CELL_SIZE } as unknown as RegionManifest);
    for (const x of [100, 500, 900]) {
      const scene = new THREE.Group();
      const part = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true }));
      part.position.set(1, 2, 3);
      scene.position.x = x;
      scene.add(part);
      horizon.attach(scene);
    }
    expect(horizon.root.children).toHaveLength(1);
    expect(shown(horizon.root.children[0] as THREE.BatchedMesh).map((s) => s.at.toArray())).toEqual([[101, 2, 3], [501, 2, 3], [901, 2, 3]]);
    horizon.dispose();
    expect(horizon.root.children).toHaveLength(0);
  });
});

describe('props there are only a few of share one draw', () => {
  const kind = (path: string, capacity: number, more: Partial<PropKind> = {}): PropKind =>
    ({ path, lod1Path: path.replace('.glb', '-lod1.glb'), collider: { kind: 'none' }, capacity, size: [6, 8], ...more });
  const KINDS: Record<string, PropKind> = {
    mill: kind('mill.glb', 2),
    forge: kind('forge.glb', 3),
    // The same model under another name.
    old_forge: kind('forge.glb', 2),
    stall: kind('stall.glb', 4),
    tree: kind('tree.glb', BATCH_MAX_CAPACITY + 1),
  };
  /** Each model's triangles differ, so a mix-up shows. */
  const SEGMENTS: Record<string, number> = { mill: 1, forge: 2, stall: 3, tree: 4 };
  const triangles = (model: string) => 12 * SEGMENTS[model] ** 2;

  /** `mill`, `forge` and `tree` in the kit's plain material; `stall` textured. */
  function setup(kinds = KINDS) {
    const p = new PropInstancer(kinds, {
      load: (path: string) => {
        const model = path.replace(/(-lod1)?\.glb$/, '').replace(/^.*\//, ''), n = SEGMENTS[model];
        const g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
        const m = new THREE.MeshStandardMaterial({ name: 'env_kit', map: model === 'stall' ? new THREE.Texture() : null });
        return Promise.resolve(new THREE.Group().add(new THREE.Mesh(g, m)));
      },
      uploadTexture: () => Promise.resolve(),
      compile: () => Promise.resolve(),
      now: () => 0,
    });
    p.configure(5, 1);
    const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 2200);
    camera.position.set(32, 3, 1);
    camera.lookAt(32, 3, 400);
    camera.updateMatrixWorld();
    const settle = async () => {
      for (let i = 0; i < 6; i++) {
        p.present(camera, 10, CELL_SIZE);
        await new Promise((r) => setTimeout(r, 0));
      }
      p.present(camera, 10, CELL_SIZE);
    };
    return { p, settle };
  }
  const drawing = (p: PropInstancer) => p.root.children.filter((o) => (o instanceof THREE.BatchedMesh ? shown(o).length > 0 : o.visible && (o as THREE.InstancedMesh).count > 0));
  const batches = (p: PropInstancer) => p.root.children.filter((o): o is THREE.BatchedMesh => o instanceof THREE.BatchedMesh);
  /** One of each close by (they cast shadows), and one of each in the next cells, too far to. */
  const PLACES = { mill: [12, 60], forge: [16, 64], old_forge: [20, 68], stall: [24, 72], tree: [28, 76] };
  const cell = () => ({ cx: 0, cz: 0, props: Object.fromEntries(Object.entries(PLACES).map(([k, zs]) => [k, zs.flatMap((z) => [32, 0, z, 0, 1])])) });

  it('one call for the plain ones; a textured model and a common one keep their own', async () => {
    const { p, settle } = setup();
    p.addCell(0, 0, cell());
    await settle();
    expect(batches(p)).toHaveLength(1);
    const names = drawing(p).map((o) => o.name);
    expect(names.filter((n) => n.startsWith('batch:'))).toEqual(['batch:env_kit']);
    expect(names.filter((n) => /mill|forge/.test(n))).toEqual([]);
    expect(names.some((n) => n.startsWith('stall:'))).toBe(true);
    expect(names.some((n) => n.startsWith('tree:'))).toBe(true);
  });

  it('displays a simplified palace on the title and loads the painted model after Play', async () => {
    const loads: string[] = [];
    const palace = kind('palace.glb', 1, { detailAfterPlay: true });
    const p = new PropInstancer({ palace }, {
      load: async (path) => {
        loads.push(path);
        return new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
      },
      uploadTexture: async () => {},
      compile: async () => {},
      now: () => 0,
    });
    const camera = new THREE.PerspectiveCamera(60, 1, .1, 500);
    p.configure(2, 1, 0, true);
    p.addCell(0, 0, { cx: 0, cz: 0, props: { palace: [0, 0, -12, 0, 1] } });
    const tick = async () => {
      p.present(camera, 1, CELL_SIZE);
      await new Promise((r) => setTimeout(r, 0));
      p.present(camera, 2, CELL_SIZE);
    };
    await tick();
    expect(loads).toEqual(['palace-lod1.glb']);
    expect(p.drawn('palace').far).toHaveLength(1);
    p.configure(2, 1, 0, false);
    await tick();
    expect(loads).toContain('palace.glb');
    expect(p.drawn('palace').casting).toHaveLength(1);
    p.dispose();
  });

  it('batches the painted buildings with one upload and releases their atlas once', async () => {
    let uploads = 0, disposals = 0;
    const p = new PropInstancer({ mill: KINDS.mill, forge: KINDS.forge }, {
      load: async () => {
        const m = new THREE.MeshStandardMaterial({ name: 'regional_gouache', map: new THREE.Texture() });
        return new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), m));
      },
      uploadTexture: async (texture) => {
        uploads++;
        texture.addEventListener('dispose', () => disposals++);
      },
      compile: async () => {},
      now: () => 0,
    });
    p.configure(5, 1);
    p.addCell(0, 0, { cx: 0, cz: 0, props: { mill: [0, 0, -12, 0, 1], forge: [1, 0, -13, 0, 1] } });
    const camera = new THREE.PerspectiveCamera(60, 1, .1, 500);
    for (let i = 0; i < 5; i++) {
      p.present(camera, 10, CELL_SIZE);
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(uploads).toBe(1);
    expect(batches(p)).toHaveLength(1);
    expect(shown(batches(p)[0])).toHaveLength(2);
    expect(disposals).toBe(0);
    p.dispose();
    expect(disposals).toBe(1);
  });

  it('a whole atlas takes the place of one that loaded halved, for the buildings already up too', async () => {
    // As after going from Low to High: the mill came in small, the forge whole, then another small one.
    const sizes: Record<string, number> = { 'mill.glb': 512, 'forge.glb': 1024, 'house.glb': 512 };
    const image: Record<string, { width: number }> = {}, uploaded: number[] = [], disposed: number[] = [];
    const width = (t: THREE.Texture) => (t.image as { width: number }).width;
    const kinds = Object.fromEntries(['mill', 'forge', 'house'].map((k) => [k, { ...KINDS.mill, path: `${k}.glb`, lod1Path: undefined }]));
    const p = new PropInstancer(kinds, {
      load: async (path) => {
        const map = new THREE.Texture((image[path] = { width: sizes[path] }) as never);
        map.addEventListener('dispose', () => disposed.push(width(map)));
        return new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'regional_gouache', map })));
      },
      uploadTexture: async (t) => void uploaded.push(width(t)),
      compile: async () => {},
      now: () => 0,
    });
    p.configure(5, 1);
    const camera = new THREE.PerspectiveCamera(60, 1, .1, 500);
    const add = async (cx: number, key: string) => {
      p.addCell(cx, 0, { cx, cz: 0, props: { [key]: [cx * CELL_SIZE, 0, -12, 0, 1] } });
      for (let i = 0; i < 5; i++) {
        p.present(camera, 10, CELL_SIZE);
        await new Promise((r) => setTimeout(r, 0));
      }
    };
    const atlas = () => (batches(p)[0].material as THREE.MeshStandardMaterial).map!;
    await add(0, 'mill');
    const first = atlas();
    expect(first.image).toBe(image['mill.glb']);
    await add(1, 'forge');
    // One batch and one texture still, now with the whole image, sent once more.
    expect(batches(p)).toHaveLength(1);
    expect(atlas()).toBe(first);
    expect(first.image).toBe(image['forge.glb']);
    expect(uploaded).toEqual([512, 1024]);
    expect(disposed[0], 'the halved one was freed').toBe(512);
    await add(2, 'house');
    expect(first.image, 'a small one never replaces it').toBe(image['forge.glb']);
    expect(uploaded).toEqual([512, 1024]);
    p.dispose();
  });

  it('every prop is in it, with its own model\'s triangles', async () => {
    const { p, settle } = setup();
    p.addCell(0, 0, cell());
    await settle();
    const got = shown(batches(p)[0]);
    for (const [key, model] of [['mill', 'mill'], ['forge', 'forge'], ['old_forge', 'forge']] as const) {
      for (const z of PLACES[key]) {
        const here = got.filter((s) => s.at.z === z);
        expect(here.length, `${key} at ${z}`).toBeGreaterThan(0);
        for (const s of here) expect(s.triangles).toBe(triangles(model));
      }
    }
    expect(p.stats().overflow).toBe(0);
  });

  it('the shadow pass draws the casters only, and the frame after it everything again', async () => {
    const { p, settle } = setup();
    p.addCell(0, 0, cell());
    await settle();
    // `old_forge` is the forge's model, so it is counted with it.
    const casting = (keys: string[]) => keys.flatMap((k) => p.drawn(k).casting.map((v) => v.z)).sort((a, b) => a - b);
    const batch = batches(p)[0], all = shown(batch).length;
    const before = casting(['mill', 'forge']);
    expect(before.length).toBeGreaterThan(0);
    expect(before.length).toBeLessThan(all);
    // three's own part of the hook works out the draw list, which needs a real renderer.
    const own = THREE.BatchedMesh.prototype.onBeforeShadow;
    THREE.BatchedMesh.prototype.onBeforeShadow = () => {};
    try {
      batch.onBeforeShadow(...VIEW);
      expect(shown(batch).map((s) => s.at.z).sort((a, b) => a - b)).toEqual(before);
      batch.onAfterShadow(...VIEW);
      expect(shown(batch)).toHaveLength(all);
    } finally {
      THREE.BatchedMesh.prototype.onBeforeShadow = own;
    }
    // An instanced model does the same with its count: the casters come first.
    const tree = p.root.children.find((o) => o.name === 'tree:detail:0') as THREE.InstancedMesh;
    const n = tree.count;
    expect(tree.castShadow).toBe(true);
    tree.onBeforeShadow(...VIEW);
    expect(tree.count).toBe(casting(['tree']).length);
    tree.onAfterShadow(...VIEW);
    expect(tree.count).toBe(n);
  });

  it('a cell that leaves takes its props out of the shared draw', async () => {
    const { p, settle } = setup();
    p.addCell(0, 0, cell());
    await settle();
    p.removeCell(0, 0);
    await settle();
    expect(drawing(p)).toHaveLength(0);
    expect(batches(p).every((b) => !b.castShadow)).toBe(true);
    p.addCell(0, 0, cell());
    await settle();
    expect(shown(batches(p)[0]).length).toBeGreaterThan(0);
  });

  it('frees everything when it is disposed', async () => {
    const { p, settle } = setup();
    p.addCell(0, 0, cell());
    await settle();
    const live = new Set<THREE.BufferGeometry>();
    for (const o of p.root.children as THREE.Mesh[]) {
      live.add(o.geometry);
      o.geometry.addEventListener('dispose', () => live.delete(o.geometry));
    }
    expect(live.size).toBeGreaterThan(2);
    p.dispose();
    expect(live.size).toBe(0);
    expect(p.root.children).toHaveLength(0);
  });
});
