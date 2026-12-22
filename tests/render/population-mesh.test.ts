import { existsSync } from 'node:fs';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { MODELS } from '../../src/assets/manifest';
import { LIFE_ANIMALS, LIFE_NPCS } from '../../src/content/packs/life';
import { CROWD_TYPES } from '../../src/content/world/crowds';
import { ANIMAL_SPECIES } from '../../src/world/animalShapes';
import { dressBatch } from '../../src/world/populationMesh';

function fixture(map: THREE.Texture | null = null) {
  const root = new THREE.Group();
  const fallback = new THREE.MeshLambertMaterial({ vertexColors: true });
  const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(), fallback, 2);
  root.add(batch);
  const scene = new THREE.Group();
  const geometry = new THREE.SphereGeometry();
  geometry.setAttribute('color', geometry.getAttribute('normal').clone());
  const material = new THREE.MeshStandardMaterial({ map });
  scene.add(new THREE.Mesh(geometry, material));
  const load = vi.fn(async () => ({ scene }) as GLTF);
  return { batch, geometry, load, fallback, material };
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
    const { batch, geometry, load, fallback } = fixture();
    const old = vi.spyOn(batch.geometry, 'dispose');
    const matrix = batch.instanceMatrix;
    await dressBatch(batch, 'sheep', load);
    expect(load).toHaveBeenCalledWith('assets/models/life/sheep.glb');
    expect(old).toHaveBeenCalledOnce();
    expect(batch.geometry).toBe(geometry);
    expect(batch.material).toBe(fallback);
    expect(batch.instanceMatrix).toBe(matrix);
  });
  it.each(['deer', 'crowd_guard'])('applies %s paint and keeps the atlas local to its batch', async name => {
    const map = new THREE.Texture();
    const close = vi.fn();
    map.image = { close };
    const { batch, geometry, load, fallback, material } = fixture(map);
    const matrix = batch.instanceMatrix;
    const releaseFallback = vi.spyOn(fallback, 'dispose');
    const releaseMaterial = vi.spyOn(material, 'dispose');
    const releaseMap = vi.spyOn(map, 'dispose');
    await dressBatch(batch, name, load);
    expect(batch.instanceMatrix).toBe(matrix);
    expect(batch.geometry).toBe(geometry);
    expect(batch.material).toBeInstanceOf(THREE.MeshLambertMaterial);
    expect(batch.material.map).toBe(map);
    expect(batch.material.vertexColors).toBe(true);
    expect(fallback.map).toBeNull();
    expect(releaseMaterial).toHaveBeenCalledOnce();
    expect(releaseMap).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    const releasePaint = vi.spyOn(batch.material, 'dispose');
    batch.dispose();
    batch.dispose();
    expect(releasePaint).toHaveBeenCalledOnce();
    expect(releaseMap).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(releaseFallback).not.toHaveBeenCalled();
  });
  it('frees a late arrival after the batch is disposed', async () => {
    const map = new THREE.Texture();
    const { batch, geometry, load, fallback } = fixture(map);
    const releaseMap = vi.spyOn(map, 'dispose');
    const disposed = vi.spyOn(geometry, 'dispose');
    const promise = dressBatch(batch, 'crowd_guard', load);
    batch.dispose();
    batch.removeFromParent();
    await promise;
    expect(disposed).toHaveBeenCalledOnce();
    expect(releaseMap).toHaveBeenCalledOnce();
    expect(batch.geometry).not.toBe(geometry);
    expect(batch.material).toBe(fallback);
  });
  it('keeps vertex paint and frees unusable maps on meshes without UVs', async () => {
    const map = new THREE.Texture();
    const { batch, geometry, load, fallback } = fixture(map);
    geometry.deleteAttribute('uv');
    const releaseMap = vi.spyOn(map, 'dispose');
    await dressBatch(batch, 'cow', load);
    expect(batch.geometry).toBe(geometry);
    expect(batch.material).toBe(fallback);
    expect(releaseMap).toHaveBeenCalledOnce();
  });
  it('still draws the original batch when a request fails', async () => {
    const { batch } = fixture();
    const old = batch.geometry;
    await dressBatch(batch, 'goat', async () => { throw new Error('offline'); });
    expect(batch.geometry).toBe(old);
  });
});
