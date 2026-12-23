import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { patchAuroraWater } from '../../src/world/auroraWater';
import { patchRainWater } from '../../src/world/rainWater';
import { patchFlowingWater, patchSpringWater } from '../../src/world/Water';
import { HANDOVER, fallIn, modelsWithWater, takeOverWater, waterIn } from '../../src/world/water/modelShader';
import { Mesh } from './mesh';

const basin = () => {
  const m = new Mesh();
  m.disc(0, 0.7, 0, 2, 0.1);
  return m.geometry();
};
const material = (name: string) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.name = name;
  return m;
};
const compile = (m: THREE.Material) => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard, shader = { vertexShader, fragmentShader, uniforms: {} as Record<string, unknown> };
  m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
  return shader;
};
const times = (text: string, bit: string) => text.split(bit).length - 1;

describe('water that comes with a model', () => {
  it.each([
    ['spring', patchSpringWater, HANDOVER[0][1], 'spring-water'],
    ['aurora', patchAuroraWater, HANDOVER[0][1], 'aurora-lens'],
    ['rain', patchRainWater, HANDOVER[1][1], 'maple-suspended-rain'],
  ])('the %s fountains keep their light, and the physics makes the ripples', (_name, paint, ripple, key) => {
    const m = material('fx_water_spring'), g = basin();
    paint(m);
    takeOverWater(m, g, `models/props/${key}.glb`);
    expect(g.getAttribute('aWater').itemSize).toBe(4);
    expect(m.transparent).toBe(false);
    expect(m.customProgramCacheKey()).toContain(key);
    expect(m.customProgramCacheKey()).toContain('model-water');
    const { vertexShader, fragmentShader, uniforms } = compile(m);
    expect(times(fragmentShader, ripple)).toBe(1);
    expect(fragmentShader).toContain('.xz + wetBend;');
    // The ripples are worked out before the painted shader asks for them, and the water goes over it.
    expect(fragmentShader.indexOf('float wetRipple')).toBeLessThan(fragmentShader.indexOf(ripple));
    expect(fragmentShader.indexOf(ripple)).toBeLessThan(fragmentShader.indexOf('float froth'));
    // The droplets the model brings are folded away after its own shader has moved them.
    expect(vertexShader.indexOf('transformed.y +=')).toBeLessThan(vertexShader.indexOf('transformed = vec3(0.0)'));
    for (const text of [vertexShader, fragmentShader]) for (const name of ['uniform float uWaterTime;', 'varying vec4 vWet;']) expect(times(text, name), name).toBe(1);
    expect(uniforms).toHaveProperty('uRipple');
  });

  it('knows where the foot of a waterfall is', () => {
    const g = new THREE.PlaneGeometry(6, 20).translate(2, 10, -3);
    takeOverWater(material('fx_water'), g, 'models/props/wf_test_fall.glb');
    expect(fallIn('wf_test_fall')).toMatchObject({ x: 2, z: -3, width: 6, drop: 20 });
  });

  it('puts together the water of a model that keeps it in two meshes, once', () => {
    const streams = new Mesh(), before = modelsWithWater();
    streams.strip(0, 2.3, 0, 1.2, 0.8, 0.71, 0.35);
    for (let again = 0; again < 2; again++) {
      takeOverWater(material('fx_water_spring'), basin(), 'models/props/two_fountain.glb');
      takeOverWater(material('fx_water_spring'), streams.geometry(), 'models/props/two_fountain.glb');
    }
    expect(waterIn('two_fountain')!.pools).toHaveLength(1);
    expect(waterIn('two_fountain')!.streams).toHaveLength(1);
    expect(modelsWithWater()).toBe(before + 2);
  });

  it('reads a fountain once, however often its cell comes back', () => {
    const [first, again] = [0, 1].map(() => {
      const g = basin();
      takeOverWater(material('fx_water_spring'), g, 'models/props/back_fountain.glb');
      return g.getAttribute('aWater').array;
    });
    expect(again).toBe(first);
  });

  it('kits\' falls lose their old scrolling streaks', () => {
    const m = material('fx_water'), g = basin();
    patchFlowingWater(m);
    takeOverWater(m, g, 'models/props/wf_fall_mid.glb');
    const { fragmentShader } = compile(m);
    expect(fragmentShader).not.toContain('streak');
    expect(fragmentShader).toContain('fallSeconds(d)');
    expect([m.transparent, m.depthWrite]).toEqual([true, false]);
  });

  it('is taught once, and a far model does not replace what the near one knows', () => {
    const m = material('fx_water_spring');
    takeOverWater(m, basin(), 'models/props/some_fountain.glb');
    const taught = m.onBeforeCompile, known = waterIn('some_fountain');
    expect(known!.pools).toHaveLength(1);
    takeOverWater(m, basin(), 'models/props/some_fountain-lod1.glb');
    expect(m.onBeforeCompile).toBe(taught);
    expect(waterIn('some_fountain')).toBe(known);
  });

  it('leaves other materials alone', () => {
    const m = material('cartoon_kit'), g = basin();
    takeOverWater(m, g, 'models/props/barrel.glb');
    expect(g.getAttribute('aWater')).toBeUndefined();
    expect(m.userData).toEqual({});
  });
});
