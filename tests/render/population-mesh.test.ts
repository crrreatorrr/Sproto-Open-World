import { existsSync } from 'node:fs';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { MODELS } from '../../src/assets/manifest';
import { LIFE_ANIMALS, LIFE_NPCS } from '../../src/content/packs/life';
import { CROWD_TYPES } from '../../src/content/world/crowds';
import { ANIMAL_SPECIES } from '../../src/world/animalShapes';
import { dressBatch } from '../../src/world/populationMesh';

function fixture() {
  const root = new THREE.Group();
  const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), 2);
  root.add(batch);
  const scene = new THREE.Group();
  const geometry = new THREE.SphereGeometry();
  geometry.setAttribute('color', geometry.getAttribute('normal').clone());
  scene.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial()));
  const load = vi.fn(async () => ({ scene }) as GLTF);
  return { batch, geometry, load };
}

describe('local population art', () => {
  it('covers every habitat species, crowd role and resident', () => {
    for (const name of [...Object.keys(ANIMAL_SPECIES), ...Object.keys(LIFE_ANIMALS.species), ...CROWD_TYPES.map(t => 'crowd_' + t)]) {
      expect(existsSync(`public/assets/models/life/${name}.glb`), name).toBe(true);
    }
    for (const npc of Object.values(LIFE_NPCS)) {
      expect(MODELS[npc.model as keyof typeof MODELS], npc.name).toBeDefined();
    }
  });
  it('swaps only the geometry and frees the fallback', async () => {
    const { batch, geometry, load } = fixture();
    const old = vi.spyOn(batch.geometry, 'dispose');
    const matrix = batch.instanceMatrix;
    await dressBatch(batch, 'sheep', load);
    expect(load).toHaveBeenCalledWith('assets/models/life/sheep.glb');
    expect(old).toHaveBeenCalledOnce();
    expect(batch.geometry).toBe(geometry);
    expect(batch.instanceMatrix).toBe(matrix);
  });
  it('frees a late arrival after the batch is disposed', async () => {
    const { batch, geometry, load } = fixture();
    const disposed = vi.spyOn(geometry, 'dispose');
    const promise = dressBatch(batch, 'crowd_guard', load);
    batch.removeFromParent();
    await promise;
    expect(disposed).toHaveBeenCalledOnce();
    expect(batch.geometry).not.toBe(geometry);
  });
  it('still draws the original batch when a request fails', async () => {
    const { batch } = fixture();
    const old = batch.geometry;
    await dressBatch(batch, 'goat', async () => { throw new Error('offline'); });
    expect(batch.geometry).toBe(old);
  });
});
