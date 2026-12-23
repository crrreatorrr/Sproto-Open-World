import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { AmbientLife, LIFE_MAX } from '../../src/world/AmbientLife';

const ground = () => 13.5;
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function fixture(): GLTF {
  const scene = new THREE.Group();
  for (const name of ['Body', 'Wing_L', 'Wing_R']) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .1), new THREE.MeshBasicMaterial());
    m.name = name;
    scene.add(m);
  }
  const axes = [0, 0.08, 0, 0, -0.08, 0, 0, 0.08, 0];
  const clip = new THREE.AnimationClip('Flutter', .4, [
    new THREE.VectorKeyframeTrack('Wing_L.position', [0, .2, .4], axes),
    new THREE.VectorKeyframeTrack('Wing_R.position', [0, .2, .4], axes.map((x) => -x)),
  ]);
  return { scene, animations: [clip] } as GLTF;
}

function asset(path: string): GLTF {
  if (!/\/(hen|glow_snail)\.glb$/.test(path)) return fixture();
  const geometry = new THREE.BoxGeometry();
  geometry.setAttribute('color', geometry.getAttribute('normal').clone());
  const scene = new THREE.Group();
  scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
  return { scene, animations: [] } as unknown as GLTF;
}

function helper() {
  const load = vi.fn(async (path: string) => asset(path));
  const warm = vi.fn(async () => {});
  const life = new AmbientLife(load, warm);
  return { life, load, warm };
}

describe('ambient wildlife', () => {
  it('does not request life while hidden, in an empty habitat, or before height arrives', async () => {
    const { life, load } = helper();
    life.update(243, 66, false, 'high', true, 1, ground);
    life.update(5200, 66, false, 'high', false, 2, ground);
    life.update(243, 66, false, 'high', false, 3, () => null);
    await settle();
    expect(load).not.toHaveBeenCalled();
    expect(life.stats()).toEqual({ visible: 0, draws: 0, loaded: 0 });
    life.dispose();
  });

  it('shares one batch per body/wings, with animated wing matrices and no shadows', async () => {
    const { life, load, warm } = helper();
    life.update(243, 66, false, 'low', false, 1, ground);
    await settle();
    expect(load.mock.calls.map(([path]) => path).sort()).toEqual([
      'assets/models/life/hen.glb', 'assets/models/life/orchard-butterfly.glb',
    ]);
    const hen = life.root.getObjectByName('animal:hen') as THREE.InstancedMesh;
    expect(hen.geometry).toBeInstanceOf(THREE.BoxGeometry);
    expect(warm).toHaveBeenCalledOnce();
    life.update(243, 66, false, 'low', false, 1.05, ground);
    const meshes = life.root.children[0].children as THREE.InstancedMesh[];
    expect(meshes.every((m) => m.isInstancedMesh && !m.castShadow && !m.receiveShadow)).toBe(true);
    expect(life.stats()).toEqual({ visible: 2, draws: 3, loaded: 1 });
    const parts = () => {
      const m = new THREE.Matrix4(), v = new THREE.Matrix4();
      meshes[0].getMatrixAt(0, m);
      meshes[1].getMatrixAt(0, v);
      return m.invert().multiply(v).elements.map((x) => Math.round(x * 1000));
    };
    const at = parts();
    life.update(243, 66, false, 'low', false, 1.12, ground);
    expect(parts()).not.toEqual(at);
    life.dispose();
    expect(life.root.children.length).toBe(0);
  });

  it('caps creature count and replaces the habitat across a cave transition', async () => {
    const { life, load } = helper();
    life.update(243, 66, false, 'high', false, 1, ground);
    await settle();
    life.update(243, 66, false, 'high', false, 1.02, ground);
    expect(life.stats().visible).toBeLessThanOrEqual(LIFE_MAX);
    life.update(4276, 178, true, 'high', false, 1.03, ground);
    expect(life.stats().visible).toBe(0);
    await settle();
    life.update(4276, 178, true, 'high', false, 1.06, ground);
    expect(load.mock.calls.slice(-2).map(([path]) => path).sort()).toEqual([
      'assets/models/life/glow_snail.glb', 'assets/models/life/rootdeep-firefly.glb',
    ]);
    expect(life.stats().visible).toBeGreaterThan(0);
    expect(life.stats().visible).toBeLessThanOrEqual(LIFE_MAX);
    expect(life.stats().draws).toBe(3);
    life.update(4276, 178, true, 'high', true, 1.08, ground);
    expect(life.stats().visible).toBe(0);
    expect(life.root.visible).toBe(false);
    life.dispose();
  });

  it('applies Low density immediately, even within a cached habitat scan', async () => {
    const { life } = helper();
    life.update(260, 77, false, 'high', false, 1, ground);
    await settle();
    life.update(260, 77, false, 'high', false, 1.05, ground);
    expect(life.stats().visible).toBeGreaterThan(3);
    life.update(260, 77, false, 'low', false, 1.08, ground);
    expect(life.stats().visible).toBeLessThanOrEqual(3);
    life.dispose();
  });

  it('keeps both an alpine bird and insect near a shared site on Low', async () => {
    const { life, load } = helper();
    life.update(375, 1936, false, 'low', false, 1, ground);
    await settle();
    life.update(375, 1936, false, 'low', false, 1.07, ground);
    expect(load).toHaveBeenCalledWith('assets/models/life/frostspine-ptarmigan.glb');
    expect(load).toHaveBeenCalledWith('assets/models/life/frostspine-moth.glb');
    expect(life.root.children.filter((o) => o.visible).length).toBe(2);
    expect(life.stats().visible).toBeLessThanOrEqual(3);
    life.update(4276, 178, true, 'low', false, 1.12, ground);
    // No surface bird or insect shows in the cave. The ground-animal group (WS-L3) stays in the
    // tree: the Rootdeep's own glow snails (life pack, 4262, 182) are the only animals it draws here.
    const animals = life.root.getObjectByName('Ambient animals');
    expect(life.root.children.filter((o) => o !== animals).every((o) => !o.visible)).toBe(true);
    const drawn = (animals?.children ?? []).filter((o) => (o as THREE.InstancedMesh).count > 0).map((o) => o.name);
    expect(drawn.every((n) => n === 'animal:glow_snail')).toBe(true);
    life.dispose();
  });

  it('does not attach a model if the world was disposed during asynchronous loading', async () => {
    const loaded = fixture();
    const geometry = (loaded.scene.children[0] as THREE.Mesh).geometry;
    const released = vi.spyOn(geometry, 'dispose');
    const hen = asset('assets/models/life/hen.glb');
    const releasedHen = vi.spyOn((hen.scene.children[0] as THREE.Mesh).geometry, 'dispose');
    const life = new AmbientLife(async path => path.endsWith('/hen.glb') ? hen : loaded, async () => {});
    life.update(243, 66, false, 'high', false, 1, ground);
    life.dispose();
    await settle();
    expect(life.root.children.length).toBe(0);
    expect(life.stats().loaded).toBe(0);
    expect(released).toHaveBeenCalledOnce();
    expect(releasedHen).toHaveBeenCalledOnce();
  });
});
