import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { JetpackModel } from '../../src/render/views/JetpackModel';

/** The Jetpack's look: its flames burn long at full thrust, short in a hover, and go out. */

const DT = 1 / 60;

function rig() {
  const scene = new THREE.Scene();
  const pivot = new THREE.Group();
  scene.add(pivot);
  const pack = new JetpackModel();
  pivot.add(pack.root);
  const run = (flame: Parameters<JetpackModel['update']>[1], seconds: number) => {
    for (let t = 0; t < seconds; t += DT) pack.update(true, flame, pivot, undefined, DT);
  };
  const plumes = () => {
    const out: THREE.Mesh[] = [];
    pack.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.material instanceof THREE.ShaderMaterial && (m.geometry as THREE.CylinderGeometry).parameters?.radiusTop > 0.05) out.push(m);
    });
    return out;
  };
  return { scene, pivot, pack, run, plumes };
}

describe('the Jetpack model', () => {
  it('shows nothing unworn, and no flame until the jet burns', () => {
    const { pack, pivot, run, plumes } = rig();
    pack.update(false, 'thrust', pivot, undefined, DT);
    expect(pack.root.visible).toBe(false);
    run(null, 0.5);
    expect(pack.root.visible).toBe(true);
    expect(plumes().every((p) => !p.visible)).toBe(true);
  });

  it('a flame from each nozzle at full thrust, longer than a hover\'s, and out when the jet stops', () => {
    const { run, plumes, scene } = rig();
    run('thrust', 1);
    const thrust = plumes();
    expect(thrust.length).toBe(2);
    expect(thrust.every((p) => p.visible)).toBe(true);
    const long = Math.min(...thrust.map((p) => p.scale.y));
    // Sparks fly into the world, not along with the pack.
    const sparks = scene.children.find((o) => (o as THREE.Points).isPoints);
    expect(sparks?.visible).toBe(true);
    run('hover', 1);
    const short = Math.max(...plumes().map((p) => p.scale.y));
    expect(short).toBeLessThan(long * 0.7);
    run(null, 1);
    expect(plumes().every((p) => !p.visible)).toBe(true);
  });

  it('flares on ignition', () => {
    const { run, plumes } = rig();
    run('thrust', 0.15);
    const lit = Math.max(...plumes().map((p) => p.scale.x));
    run('thrust', 1);
    const steady = Math.max(...plumes().map((p) => p.scale.x));
    expect(lit).toBeGreaterThan(steady);
  });

  it('disposes cleanly, sparks and all', () => {
    const { pack, run, scene } = rig();
    run('thrust', 0.5);
    pack.dispose();
    expect(scene.children.some((o) => (o as THREE.Points).isPoints)).toBe(false);
  });
});
