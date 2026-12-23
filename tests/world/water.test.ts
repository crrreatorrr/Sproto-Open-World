import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { patchAuroraWater } from '../../src/world/auroraWater';
import { patchRainWater } from '../../src/world/rainWater';
import type { WaterBody } from '../../src/content/world/format';
import { WaterLayer, patchFlowingWater, patchSpringWater, waterClock, patchVertexColorGlow, waterPieces } from '../../src/world/Water';

/**
 * The world's water (src/world/Water.ts): rivers become ribbons cut into ~64 m pieces that follow
 * the surface height, a steep drop turns pale (a falling sheet), pools are discs at their level.
 * The layer draws them all at once, in a part per 256 m tile, and hides tiles past its range.
 */
const river: WaterBody = {
  id: 'r',
  kind: 'river',
  // 200 m of river at 10 m, then a 20 m fall over 4 m, then 40 m more at -10 m.
  points: [[0, 0, 10], [100, 0, 10], [200, 0, 10], [204, 0, -10], [244, 0, -10]],
  halfWidth: 6,
  flow: 1.2,
};
const pool: WaterBody = { id: 'p', kind: 'pool', center: [50, 50], radius: 12, y: 3 };

describe('WaterLayer', () => {
  const meshes = waterPieces([river, pool]).map((p) => Object.assign(new THREE.Mesh(p.geometry), { name: p.name }));

  it('cuts a river into pieces and draws a pool as one disc', () => {
    const pieces = meshes.filter((m) => m.name.startsWith('r_'));
    expect(pieces.length).toBeGreaterThanOrEqual(4);
    expect(meshes.filter((m) => m.name === 'p')).toHaveLength(1);
  });

  it('keeps the ribbon on the surface height and as wide as the river', () => {
    const first = meshes.find((m) => m.name === 'r_0')!;
    first.geometry.computeBoundingBox();
    const b = first.geometry.boundingBox!;
    expect(b.min.y).toBeCloseTo(10.02, 1);
    expect(b.max.z - b.min.z).toBeCloseTo(12, 0);
  });

  it('turns pale where the surface falls steeply', () => {
    const brightness = (m: THREE.Mesh) => {
      const c = m.geometry.getAttribute('color');
      let sum = 0;
      for (let i = 0; i < c.count; i++) sum += c.getX(i) + c.getY(i) + c.getZ(i);
      return sum / c.count;
    };
    const calm = meshes.find((m) => m.name === 'r_0')!;
    const fall = meshes.find((m) => {
      const p = m.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getX(i) > 200 && p.getX(i) < 204) return m.name.startsWith('r_');
      return false;
    })!;
    expect(brightness(fall)).toBeGreaterThan(brightness(calm));
  });

  it('sits a pool flat at its level', () => {
    const disc = meshes.find((m) => m.name === 'p')!;
    disc.geometry.computeBoundingBox();
    expect(disc.geometry.boundingBox!.max.y - disc.geometry.boundingBox!.min.y).toBeLessThan(0.001);
  });

  it('draws the pieces in one call, a part per 256 m tile', () => {
    // The river crosses x 0..244 (one tile) with the pool; a second pool sits two tiles east.
    const far: WaterBody = { id: 'q', kind: 'pool', center: [600, 50], radius: 10, y: 3 };
    const layer = new WaterLayer([river, pool, far]);
    expect(layer.root.children).toEqual([layer.mesh]);
    expect(layer.tiles.map((t) => t.name).sort()).toEqual(['water_0_0', 'water_2_0']);
    const merged = layer.mesh.getGeometryRangeAt(layer.mesh.getGeometryIdAt(layer.tiles.find((t) => t.name === 'water_0_0')!.instance))!;
    const pieces = waterPieces([river, pool]);
    expect(merged.vertexCount).toBe(pieces.reduce((n, p) => n + p.geometry.getAttribute('position').count, 0));
    expect(merged.indexCount).toBe(pieces.reduce((n, p) => n + p.geometry.index!.count, 0));
    expect(layer.mesh.geometry.getAttribute('waterFlow')).toBeTruthy();
    layer.dispose();
  });

  it('hides tiles past its range and shows them again on the way back', () => {
    const far: WaterBody = { id: 'q', kind: 'pool', center: [1500, 50], radius: 10, y: 3 };
    const layer = new WaterLayer([pool, far], 400);
    const visible = (name: string) => layer.mesh.getVisibleAt(layer.tiles.find((t) => t.name === name)!.instance);
    layer.update(50, 50);
    expect(visible('water_0_0')).toBe(true);
    expect(visible('water_5_0')).toBe(false);
    layer.update(1200, 50);
    expect(visible('water_0_0')).toBe(false);
    expect(visible('water_5_0')).toBe(true);
    layer.dispose();
  });

  it('patches a kit water material once and keeps it transparent', () => {
    const m = new THREE.MeshStandardMaterial();
    patchFlowingWater(m);
    const hook = m.onBeforeCompile;
    patchFlowingWater(m);
    expect(m.onBeforeCompile).toBe(hook);
    expect(m.transparent).toBe(true);
  });

  it('animates the spring mesh on the world clock without a transparent pass', () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true });
    patchSpringWater(m);
    const hook = m.onBeforeCompile;
    patchSpringWater(m);
    expect(m.onBeforeCompile).toBe(hook);
    expect(m.transparent).toBe(false);
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
    hook.call(m, shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(shader.uniforms).toHaveProperty('uWaterTime', waterClock);
    expect(shader.vertexShader).toContain('transformed.y +=');
    expect(shader.fragmentShader).toContain('vSpringUv');
    expect(shader.fragmentShader.indexOf('#include <normal_fragment_begin>')).toBeLessThan(
      shader.fragmentShader.indexOf('float facet ='),
    );
  });

  it('separates the mushroom pulses from canopy glass and lanterns with overlapping UVs', () => {
    const orchard = new THREE.MeshStandardMaterial({ vertexColors: true });
    const hall = new THREE.MeshStandardMaterial({ vertexColors: true });
    patchSpringWater(orchard);
    patchSpringWater(hall, true);
    expect(hall.customProgramCacheKey()).not.toBe(orchard.customProgramCacheKey());
    for (const material of [orchard, hall]) {
      const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
      material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
      expect(shader.uniforms).toHaveProperty('uWaterTime', waterClock);
      const variant = 'const bool spores = ' + (material === hall);
      expect(shader.vertexShader).toContain(variant);
      expect(shader.fragmentShader).toContain(variant);
    }
  });

  it('keeps the Maple rain curtain on its own program and the shared clock', () => {
    const curtain = new THREE.MeshStandardMaterial({ vertexColors: true });
    const spring = new THREE.MeshStandardMaterial({ vertexColors: true });
    patchSpringWater(spring);
    patchRainWater(curtain);
    const hook = curtain.onBeforeCompile;
    patchRainWater(curtain);
    expect(curtain.onBeforeCompile).toBe(hook);
    expect(curtain.transparent).toBe(false);
    expect(curtain.customProgramCacheKey()).not.toBe(spring.customProgramCacheKey());
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
    hook.call(curtain, shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(shader.uniforms).toHaveProperty('uRainTime', waterClock);
    expect(shader.vertexShader).toContain('vRainUV = uv');
    expect(shader.fragmentShader).toContain('reflect(-eye');
  });

  it('shares the spring clock and spray with the moving aurora in the glass', () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true });
    patchAuroraWater(m);
    const hook = m.onBeforeCompile;
    patchAuroraWater(m);
    expect(m.onBeforeCompile).toBe(hook);
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
    hook.call(m, shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(shader.uniforms).toHaveProperty('uWaterTime', waterClock);
    expect(shader.vertexShader).toContain('transformed.y +=');
    expect(shader.fragmentShader).toContain('vSpringPoint.y > 2.7');
    expect(shader.fragmentShader).toContain('float curtain');
    expect(m.transparent).toBe(false);
  });

  it('tints a kit glow material by its vertex colours, once', () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff });
    patchVertexColorGlow(m);
    const hook = m.onBeforeCompile;
    patchVertexColorGlow(m);
    expect(m.onBeforeCompile).toBe(hook);
    const shader = { fragmentShader: 'void main() {\n#include <color_fragment>\n}', vertexShader: '', uniforms: {} };
    hook.call(m, shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance *= vColor.rgb');
  });
});
