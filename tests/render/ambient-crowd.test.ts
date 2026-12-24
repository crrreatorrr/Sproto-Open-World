import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { CROWD_SPOTS, CROWD_TYPES, type CrowdSpot } from '../../src/content/world/crowds';
import { AmbientCrowd, CROWD_CAP } from '../../src/world/AmbientCrowd';

const spot = (id: string, type: CrowdSpot['type'], at: [number, number], count: number): CrowdSpot => ({
  id, type, count, task: 'walk', path: [[at[0] - 4, at[1] - 4], [at[0] + 4, at[1] - 4], [at[0] + 4, at[1] + 4], [at[0] - 4, at[1] + 4]],
});
const crowd = (spots: readonly CrowdSpot[], isLoaded?: (x: number, z: number) => boolean, ground?: (x: number, z: number) => number | null) => {
  const scene = new THREE.Scene();
  return { scene, crowd: new AmbientCrowd(scene, { spots, isLoaded, ground }) };
};
const drawn = (scene: THREE.Scene): THREE.Vector3[] => {
  const out: THREE.Vector3[] = [];
  scene.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isInstancedMesh || !m.visible) return;
    const mat = new THREE.Matrix4();
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, mat); out.push(new THREE.Vector3().setFromMatrixPosition(mat)); }
  });
  return out;
};
const meshes = (scene: THREE.Scene) => {
  const out: THREE.InstancedMesh[] = [];
  scene.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh && o.visible && (o as THREE.InstancedMesh).count > 0) out.push(o as THREE.InstancedMesh); });
  return out;
};

describe('ambient crowd', () => {
  it('keeps expressions on the same walkers when the nearest instance changes', async () => {
    const scene = new THREE.Scene();
    const c = new AmbientCrowd(scene, {
      spots: [spot('green', 'villager', [50, 50], 2)],
      load: async () => paintedFigure(),
    });
    const west = { x: 34, z: 34 }, east = { x: 66, z: 66 };
    c.update(0, west, 'high');
    const [batch] = meshes(scene);
    expect(batch.geometry.hasAttribute('portraitPose')).toBe(false);
    await vi.waitFor(() => expect(batch.geometry.hasAttribute('portraitPose')).toBe(true));
    const poses = batch.geometry.getAttribute('portraitPose') as THREE.InstancedBufferAttribute;
    expect(poses.isInstancedBufferAttribute).toBe(true);
    expect(poses.itemSize).toBe(3);
    expect(poses.count).toBe(CROWD_CAP.high);
    const pose = (i: number) => new THREE.Vector3().fromBufferAttribute(poses, i);
    // A neutral expression can match briefly. Sample until a smile or blink differs.
    for (let i = 0; i < 100 && pose(0).equals(pose(1)); i++) c.update(0.05, west, 'high');
    const [a, b] = drawn(scene), first = pose(0), second = pose(1);
    expect(first).not.toEqual(second);
    c.update(0, east, 'high');
    expect(drawn(scene)).toEqual([b, a]);
    expect([pose(0), pose(1)]).toEqual([second, first]);
    expect(c.stats()).toEqual({ figures: 2, draws: 1 });
    const version = poses.version;
    c.update(0.1, west, 'high', true);
    expect(poses.version).toBe(version);
    c.dispose();
  });

  it('leaves lantern spirits and failed loads without face attributes', async () => {
    const scene = new THREE.Scene();
    const c = new AmbientCrowd(scene, {
      spots: [spot('lights', 'lanternSpirit', [50, 50], 1), spot('guard', 'guard', [53, 50], 1)],
      load: async path => {
        if (path.includes('guard')) throw new Error('offline');
        return paintedFigure();
      },
    });
    c.update(0, { x: 50, z: 50 }, 'high');
    const fallback = meshes(scene)[0].material;
    await vi.waitFor(() => expect(meshes(scene).some(m => m.material !== fallback)).toBe(true));
    c.update(1, { x: 50, z: 50 }, 'high');
    for (const batch of meshes(scene)) expect(batch.geometry.hasAttribute('portraitPose')).toBe(false);
    c.dispose();
  });

  it('the figure count never passes the cap for each quality', () => {
    expect(CROWD_CAP).toEqual({ low: 6, medium: 12, high: 20 });
    const many = CROWD_TYPES.map((t, i) => spot(`s${i}`, t, [100 + i * 3, 100], 8));
    for (const q of ['low', 'medium', 'high'] as const) {
      const { crowd: c, scene } = crowd(many);
      c.update(0.1, { x: 110, z: 100 }, q);
      expect(c.stats().figures).toBe(CROWD_CAP[q]);
      expect(drawn(scene)).toHaveLength(CROWD_CAP[q]);
      c.dispose();
    }
  });

  it('a figure steps aside when the player is within 1.5 m', () => {
    const { crowd: c, scene } = crowd([spot('a', 'villager', [50, 50], 1)]);
    c.update(0.1, { x: 0, z: 0 }, 'high');
    c.update(0.1, { x: 50, z: 50 }, 'high');
    const free = drawn(scene)[0];
    // Stand right next to where it walks, a few frames running.
    const player = { x: free.x + 0.4, z: free.z };
    for (let i = 0; i < 20; i++) c.update(0.05, player, 'high');
    const [figure] = drawn(scene);
    expect(Math.hypot(figure.x - player.x, figure.z - player.z)).toBeGreaterThanOrEqual(1.5 - 1e-6);
    c.dispose();
  });

  it('a figure far from the player stays on its path', () => {
    const { crowd: c, scene } = crowd([spot('a', 'villager', [50, 50], 1)]);
    c.update(0.1, { x: 50, z: 50 }, 'high');
    const [p] = drawn(scene);
    expect(Math.abs(p.x - 50)).toBeLessThanOrEqual(4.01);
    expect(Math.abs(p.z - 50)).toBeLessThanOrEqual(4.01);
    c.dispose();
  });

  it('figures in an unloaded cell are not drawn', () => {
    const spots = [spot('near', 'villager', [50, 50], 2), spot('gone', 'shopper', [60, 50], 2)];
    const { crowd: c, scene } = crowd(spots, (x) => x < 55);
    c.update(0.1, { x: 55, z: 50 }, 'high');
    const points = drawn(scene);
    expect(points).toHaveLength(2);
    expect(points.every((p) => p.x < 55)).toBe(true);
    // Far from every spot nothing is drawn either.
    c.update(0.1, { x: 2000, z: 2000 }, 'high');
    expect(c.stats().figures).toBe(0);
    expect(drawn(scene)).toHaveLength(0);
    c.dispose();
  });

  it('draw calls are at most one per type in view', () => {
    const spots = [
      spot('a', 'villager', [50, 50], 5), spot('b', 'villager', [54, 50], 5),
      spot('c', 'guard', [50, 54], 3), spot('d', 'monk', [900, 900], 4),
    ];
    const { crowd: c, scene } = crowd(spots);
    c.update(0.1, { x: 52, z: 52 }, 'high');
    expect(c.stats().draws).toBe(2);
    expect(meshes(scene)).toHaveLength(2);
    c.dispose();
  });

  it("a figure's height comes from the ground, not the player", () => {
    const hill = (x: number) => 20 + x * 0.1;
    const { crowd: c, scene } = crowd([spot('a', 'villager', [50, 50], 3)], undefined, (x) => hill(x));
    c.update(0.1, { x: 50, z: 50, y: 99 }, 'high');
    const points = drawn(scene);
    expect(points).toHaveLength(3);
    for (const p of points) expect(Math.abs(p.y - hill(p.x))).toBeLessThan(0.1);
    // A jump changes nothing; ground that is not loaded draws nothing.
    c.update(0.1, { x: 50, z: 50, y: 140 }, 'high');
    for (const p of drawn(scene)) expect(Math.abs(p.y - hill(p.x))).toBeLessThan(0.1);
    c.dispose();
    const none = crowd([spot('a', 'villager', [50, 50], 3)], undefined, () => null);
    none.crowd.update(0.1, { x: 50, z: 50 }, 'high');
    expect(drawn(none.scene)).toHaveLength(0);
    none.crowd.dispose();
  });

  it('draws nothing while hidden', () => {
    const { crowd: c, scene } = crowd([spot('a', 'villager', [50, 50], 3)]);
    c.update(0.1, { x: 50, z: 50 }, 'high', true);
    expect(c.stats()).toEqual({ figures: 0, draws: 0 });
    expect(drawn(scene)).toHaveLength(0);
    c.update(0.1, { x: 50, z: 50 }, 'high', false);
    expect(drawn(scene)).toHaveLength(3);
    c.dispose();
  });

  it('gives way to other players a type at a time, after a moment, and is back only after a good while', () => {
    const { crowd: c, scene } = crowd([spot('near', 'villager', [50, 50], 3), spot('far', 'shopper', [70, 50], 4)]);
    const at = { x: 48, z: 50 }, types = () => meshes(scene).map((m) => m.name);
    const frames = (seconds: number, room: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) c.update(1 / 60, at, 'high', false, room); };
    frames(1, 2);
    expect(c.stats()).toEqual({ figures: 7, draws: 2 });
    // One heavy frame, even a few of them, is nothing.
    frames(0.2, 0);
    frames(1, 2);
    expect(c.stats().draws).toBe(2);
    // The nearest stay.
    frames(1, 1);
    expect([types(), c.stats()]).toEqual([['crowd:villager'], { figures: 3, draws: 1 }]);
    frames(1, 0);
    expect(c.stats()).toEqual({ figures: 0, draws: 0 });
    // Room again, but only now and then: nobody comes back for a moment.
    for (let i = 0; i < 5; i++) { frames(3, 5); frames(0.1, 0); }
    expect(c.stats().draws).toBe(0);
    frames(7, Infinity);
    expect(c.stats()).toEqual({ figures: 7, draws: 2 });
    c.dispose();
  });

  it('a painted type fades out and in by dots, and keeps its expressions', async () => {
    const scene = new THREE.Scene();
    const c = new AmbientCrowd(scene, { spots: [spot('green', 'villager', [50, 50], 2)], load: async () => paintedFigure() });
    const at = { x: 34, z: 34 };
    c.update(0, at, 'high');
    const [batch] = meshes(scene);
    await vi.waitFor(() => expect(batch.geometry.hasAttribute('portraitPose')).toBe(true));
    const material = batch.material as THREE.Material, uniforms: Record<string, THREE.IUniform> = {};
    const shader = { uniforms, vertexShader: '#include <uv_vertex>', fragmentShader: '#include <map_fragment>\n#include <clipping_planes_fragment>' };
    material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toMatch(/vPortrait[\s\S]*uShown < 1\.0[\s\S]*discard/);
    expect(material.customProgramCacheKey()).toMatch(/^sow-portrait\|/);
    const seen: number[] = [], frames = (n: number, room: number) => { for (let i = 0; i < n; i++) { c.update(1 / 60, at, 'high', false, room); seen.push(uniforms.uShown.value); } };
    frames(60, 0);
    frames(480, 9);
    for (const [i, v] of seen.entries()) if (i) expect(Math.abs(v - seen[i - 1])).toBeLessThan(0.05);
    expect([seen[0], Math.min(...seen), seen.at(-1)]).toEqual([1, 0, 1]);
    c.dispose();
  });

  it('draws the sample spots, and disposes what it made', () => {
    const scene = new THREE.Scene();
    const c = new AmbientCrowd(scene);
    expect(CROWD_SPOTS.length).toBeGreaterThanOrEqual(2);
    c.update(0.1, { x: 260, z: 70 }, 'medium');
    expect(c.stats().figures).toBeGreaterThan(0);
    c.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

function paintedFigure(): GLTF {
  const scene = new THREE.Group();
  const geometry = new THREE.BoxGeometry();
  geometry.setAttribute('color', geometry.getAttribute('normal').clone());
  scene.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: new THREE.Texture() })));
  return { scene } as GLTF;
}
