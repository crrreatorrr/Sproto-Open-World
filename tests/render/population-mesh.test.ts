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

function animated() {
  const map = new THREE.Texture();
  const { batch, geometry, material } = fixture(map);
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => +(i % 4 === 0)), 4));
  const scene = new THREE.Group();
  const animal = new THREE.SkinnedMesh(geometry, material);
  const bone = new THREE.Bone();
  bone.name = 'Hips';
  animal.add(bone);
  scene.add(animal);
  const skeleton = new THREE.Skeleton([bone]);
  animal.bind(skeleton);
  const track = (axis: string) => new THREE.NumberKeyframeTrack('Hips.position[' + axis + ']', [0, .5, 1], [0, 1, 0]);
  const animations = [new THREE.AnimationClip('idle', 1, [track('y')]), new THREE.AnimationClip('hop', 1, [track('z')])];
  return { batch, map, skeleton, geometry, animations, load: async () => ({ scene, animations }) as GLTF };
}

function palette(material: THREE.Material) {
  const shader = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '#include <skinning_pars_vertex>' };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
  expect(shader.vertexShader).toContain('gl_InstanceID');
  return shader.uniforms.poses.value;
}

describe('instanced wildlife rigs', () => {
  it.each([['rabbit', .4, .43], ['frog', .12, 1.9]] as const)(
    'finishes one %s hop if the target disappears in midair', async (species, size, stride) => {
      const { batch, load } = animated();
      const pose = (await dressBatch(batch, species, load))!;
      const slot = { x: 0, z: 0, heading: 0, seed: 0, dist2: 3, state: 'graze' as const };
      for (let i = 0; i < 30; i++) {
        pose.step(slot, 0, i < 7 ? 1 : 0, .05, size, i * .05);
        pose(0, slot, i * .05, .05, size, 0);
        if (species === 'frog' && i < 3) expect(slot.z).toBe(0);
        if (i === 6) expect(slot.z).toBeGreaterThan(0);
        if (i >= 21) expect(slot.z).toBeCloseTo(stride * size, 6);
      }
      expect(slot.x).toBe(0);
      batch.dispose();
    });

  it('matches foot phase to distance even while accelerating and takes the short turn across π', async () => {
    const { batch, load, animations } = animated();
    animations[1].name = 'walk';
    const pose = (await dressBatch(batch, 'deer', load))!;
    const slot = { x: 0, z: 0, heading: 0, seed: 0, dist2: 3, state: 'graze' as const };
    const data = palette(batch.material).image.data!;
    for (let i = 1; i <= 10; i++) {
      pose.step(slot, 0, 1, .05, 1.5, i * .05);
      pose(0, slot, i * .05, .05, 1.5, 0);
      // The synthetic walk rises at two units per cycle, blended with an idle with no z travel.
      const phase = slot.z / (1.5 * .45);
      expect(phase).toBeGreaterThan(0);
      expect(data[14]).toBeCloseTo(2 * phase * (1 - Math.exp(-i * .5)), 5);
    }
    slot.heading = Math.PI - .1;
    pose.step(slot, -Math.PI + .1, 1, .05, 1.5, .55);
    expect(slot.heading).toBeGreaterThan(Math.PI - .1);
    expect(slot.heading).toBeLessThan(Math.PI);
    batch.dispose();
  });

  it('samples native clips independently, follows the animal across row swaps and throttles distant poses', async () => {
    const { batch, skeleton, load } = animated();
    const pose = (await dressBatch(batch, 'rabbit', load))!;
    const tex = palette(batch.material);
    expect(palette(batch.customDepthMaterial!)).toBe(tex);
    expect(palette(batch.customDistanceMaterial!)).toBe(tex);
    expect(tex.image.width).toBe(4);
    expect(tex.image.height).toBe(2);
    const a = { x: 0, z: 0, seed: 0, dist2: 1024, state: 'graze' as const };
    const b = { ...a, seed: .3 };
    pose(0, a, 0, 0, 1, 0);
    pose(1, b, 0, 0, 1, 0);
    const data = tex.image.data!;
    expect(data[13]).toBe(0);
    expect(data[29]).toBeCloseTo(.6);
    const uploaded = tex.version;
    pose(0, a, .04, .04, 1, 0);
    expect(tex.version).toBe(uploaded);
    pose(0, b, .04, .04, 1, 0);
    expect(tex.version).toBeGreaterThan(uploaded);
    expect(data[13]).toBeGreaterThan(.6);
    b.z = .45;
    pose(0, b, .29, .25, 1, 0);
    expect(data[14]).toBeGreaterThan(.2);
    expect(data[13]).toBeLessThan(.1);
    const dispose = [tex, skeleton, batch.customDepthMaterial!, batch.customDistanceMaterial!].map(m => vi.spyOn(m, 'dispose'));
    batch.dispose();
    batch.dispose();
    for (const spy of dispose) expect(spy).toHaveBeenCalledOnce();
  });

  it('keeps the fallback and frees a skin missing its move clip', async () => {
    const { batch, map, animations, geometry, load } = animated();
    const dispose = vi.spyOn(map, 'dispose');
    animations.pop();
    expect(await dressBatch(batch, 'rabbit', load)).toBeUndefined();
    expect(batch.geometry).not.toBe(geometry);
    expect(dispose).toHaveBeenCalledOnce();
  });
});
