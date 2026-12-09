import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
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
