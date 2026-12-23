import { expect, it } from 'vitest';
import * as THREE from 'three';
import { regionAt, REGIONS } from '../../src/content/world/regions';
import { tiles } from '../../src/world/districtLight.json';
import { patchPaving, terrainMaterial } from '../../src/world/TerrainChunk';
import { fadeMaterial } from '../../src/world/propFade';

it('reserves a separate square on the light sheet for each region', () => {
  expect(tiles).toHaveLength(4 * 2);
  expect(tiles.map(([name]) => name).sort()).toEqual(REGIONS.map(r => r.id).sort());
  for (const [name, x, z, width] of tiles) {
    expect(regionAt(+x, +z).id).toBe(name);
    expect(+width).toBeGreaterThan(0);
    for (const [other, a, b, size] of tiles) {
      if (name === other) continue;
      expect(Math.max(Math.abs(+x - +a), Math.abs(+z - +b))).toBeGreaterThan((+width + +size) / 2);
    }
  }
});

it('projects the same sheet on terrain and raised paving through the prop fade', () => {
  const sheet = new THREE.Texture();
  const ground = terrainMaterial(new THREE.Texture(), new THREE.Texture(), ['grass', 'dirt', 'rock', 'path'], undefined, sheet);
  const stones = new THREE.MeshStandardMaterial();
  patchPaving(stones, sheet);
  const limestone = new THREE.MeshStandardMaterial();
  patchPaving(limestone, sheet, true);
  expect(limestone.customProgramCacheKey()).not.toBe(stones.customProgramCacheKey());
  const paving = fadeMaterial(stones, { cam: { value: new THREE.Vector3() }, time: { value: 0 } });
  for (const material of [ground, paving, limestone]) {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
    const shader = { vertexShader, fragmentShader, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.uniforms.tDistrict.value).toBe(sheet);
    expect(shader.fragmentShader).toContain('texture2D(tDistrict');
    expect(shader.vertexShader).toContain('flat varying vec4 vDistrict');
    expect(shader.vertexShader).not.toMatch(/undefined|NaN/);
    if (material === ground) {
      expect(shader.vertexShader.match(/vMeadow = vec3/g)).toHaveLength(tiles.length + 1);
    } else {
      expect(shader.vertexShader).not.toContain('vMeadow');
    }
    if (material === paving) expect(shader.vertexShader).toContain('vPropFade');
    material.dispose();
  }
  sheet.dispose();
  stones.dispose();
});
