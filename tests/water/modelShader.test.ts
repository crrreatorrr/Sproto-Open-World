import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { patchAuroraWater } from '../../src/world/auroraWater';
import { patchRainWater } from '../../src/world/rainWater';
import { patchFlowingWater, patchRainbow, patchSpringWater } from '../../src/world/Water';
import { STILL, waterLook } from '../../src/world/water/look';
import { HANDOVER, fallIn, modelsWithWater, takeOverWater, waterIn } from '../../src/world/water/modelShader';
import { KIND } from '../../src/world/water/modelWater';
import { layWater } from '../../src/world/water/rivers';
import { WaterSurface } from '../../src/world/water/WaterSurface';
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
    ['spore', (m: THREE.Material) => patchSpringWater(m, true), HANDOVER[0][1], 'spring-water-spores'],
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
    expect(fragmentShader.indexOf(ripple)).toBeLessThan(fragmentShader.indexOf('float wetLit'));
    for (const text of [vertexShader, fragmentShader]) for (const name of ['uniform float uWaterTime;', 'varying vec4 vWet;']) expect(times(text, name), name).toBe(1);
    // Nothing asks for the clock above the line that declares it.
    for (const text of [vertexShader, fragmentShader]) expect(text.indexOf('uWaterTime')).toBe(text.indexOf('uniform float uWaterTime;') + 'uniform float '.length);
    expect(uniforms).toHaveProperty('uRipple');
  });

  it('the mushroom’s water glows, its light runs with the water, and its pool has a ring for each landing', () => {
    const wound = () => {
      const m = new Mesh();
      m.disc(0, 0.7, 0, 2.5, 0.1);
      m.helix(1.6, 5, 0.7, 0.48);
      return m.geometry();
    };
    const spore = material('fx_water_spring'), plain = material('fx_water_spring');
    patchSpringWater(spore, true);
    patchSpringWater(plain);
    takeOverWater(spore, wound(), 'models/props/spore_fountain.glb');
    takeOverWater(plain, wound(), 'models/props/plain_fountain.glb');
    const lit = compile(spore).fragmentShader, dull = compile(plain).fragmentShader;
    expect(lit).toContain(HANDOVER[2][1]);
    expect(lit).toContain('const bool wetRings = true;');
    // The clock the engine dimples the pool by (WaterEngine.ts).
    expect(compile(spore).vertexShader).toContain('fract(uWaterTime / aWater.w + aWater.z)');
    expect(times(lit, 'crest += weight')).toBe(1);
    expect(dull).toContain('const bool wetRings = false;');
    expect(times(dull, 'crest += weight')).toBe(0);
    expect([waterIn('spore_fountain')!, waterIn('plain_fountain')!].map((w) => w.streams.every((s) => s.glows))).toEqual([true, false]);
    // The rings are part of the shader, so the two must never share a program.
    expect(spore.customProgramCacheKey()).toContain('crest += weight');
  });

  it('a mushroom that loads again with its cell is as round, and glows as much', () => {
    const load = () => {
      const m = new Mesh();
      m.disc(0, 0.7, 0, 2.5, 0.1);
      m.helix(1.6, 5, 0.7, 0.48);
      const g = m.geometry().toNonIndexed(), spore = material('fx_water_spring');
      g.computeVertexNormals();
      patchSpringWater(spore, true);
      takeOverWater(spore, g, 'models/props/again_fountain.glb');
      return { normal: [...g.getAttribute('normal').array], water: [...g.getAttribute('aWater').array], key: spore.customProgramCacheKey() };
    };
    const first = load(), known = waterIn('again_fountain')!, count = modelsWithWater(), again = load();
    expect(first.key).toContain('crest += weight');
    expect(again).toEqual(first);
    expect(waterIn('again_fountain')).toBe(known);
    expect(known.streams.length).toBeGreaterThan(0);
    expect(known.streams.every((s) => s.glows)).toBe(true);
    expect(modelsWithWater()).toBe(count);
  });

  it('rounds off a thread that has flat sides, so that it can swell without coming apart, and nothing else', () => {
    const m = new Mesh();
    m.disc(0, 0.7, 0, 2.5, 0.1);
    m.helix(1.6, 5, 0.7, 0.48);
    const g = m.geometry().toNonIndexed();
    g.computeVertexNormals();
    const normal = g.getAttribute('normal'), position = g.getAttribute('position'), before = normal.array.slice();
    takeOverWater(material('fx_water_spring'), g, 'models/props/flat_fountain.glb');
    const corners = new Map<string, THREE.Vector3[]>(), water = g.getAttribute('aWater'), v = new THREE.Vector3();
    let sharp = 0;
    for (let i = 0; i < normal.count; i++) {
      const now = v.fromBufferAttribute(normal, i).clone(), old = new THREE.Vector3().fromArray(before, i * 3);
      if (water.getX(i) !== KIND.run) expect(now).toEqual(old);
      else {
        if (now.dot(old) < 0.95) sharp++;
        const at = v.fromBufferAttribute(position, i).toArray().join();
        corners.set(at, [...(corners.get(at) ?? []), now]);
      }
    }
    expect(sharp).toBeGreaterThan(100);
    for (const all of corners.values()) for (const n of all) {
      expect(n.length()).toBeCloseTo(1, 3);
      expect(n.distanceTo(all[0])).toBe(0);
    }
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

  it('gives a fountain\'s streams a see-through part of their own, and leaves its droplets to the spray', () => {
    const m = new Mesh(), mat = material('fx_water_spring');
    m.disc(0, 0.7, 0, 2, 0.1);
    m.strip(0, 2.3, 0, 1.2, 0.8, 0.71, 0.35);
    const g = m.geometry(), all = g.index!.count, corners = g.getAttribute('position').count;
    const air = takeOverWater(mat, g, 'models/props/split_fountain.glb')!, kinds = (of: THREE.BufferGeometry) => new Set([...of.index!.array].map((i) => Math.floor(of.getAttribute('aWater').getX(i))));
    expect([...kinds(g)]).toEqual([KIND.pool]);
    expect([...kinds(air.geometry)].every((k) => k === KIND.stream || k === KIND.splash)).toBe(true);
    expect(kinds(air.geometry).has(KIND.stream)).toBe(true);
    expect(g.index!.count + air.geometry.index!.count).toBeLessThanOrEqual(all);
    // Only the corners it needs, and drawn over the pool, both sides at once.
    expect(air.geometry.getAttribute('position').count).toBeLessThan(corners);
    expect(Math.max(...air.geometry.index!.array)).toBe(air.geometry.getAttribute('position').count - 1);
    expect(air.material).toMatchObject({ name: 'fx_water', transparent: true, depthWrite: false, forceSinglePass: true });
    expect(mat.transparent).toBe(false);
    expect(takeOverWater(material('fx_water_spring'), basin(), 'models/props/still_fountain.glb')).toBeNull();
  });

  it('reads a new fountain whose water has the plain name just the same', () => {
    const m = new Mesh(), mat = material('fx_water');
    m.disc(0, 0.7, 0, 2, 0.1);
    m.strip(0, 2.3, 0, 1.2, 0.8, 0.71, 0.35);
    patchFlowingWater(mat);
    const g = m.geometry(), air = takeOverWater(mat, g, 'models/props/plain_name_fountain.glb');
    expect(waterIn('plain_name_fountain')).toMatchObject({ pools: [{}], streams: [{}] });
    expect(air).not.toBeNull();
    expect(g.getAttribute('aWater').getX(g.index!.array[0])).toBe(KIND.pool);
    const { fragmentShader } = compile(mat);
    expect(fragmentShader).not.toContain('streak');
    expect(fragmentShader).toContain('float wetLit');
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

  it('lights a ring from the same side as the rivers do', () => {
    const m = material('fx_water_spring');
    takeOverWater(m, basin(), 'models/props/lit_fountain.glb');
    const side = (text: string) => /float w(?:et)?Lit = (-?)[\d.]+ \* dot\(w(?:et)?Rip\.xy, (vec2\([^)]*\))\)/.exec(text)!.slice(1);
    const { rivers, ponds } = layWater([{ id: 'test_pond', kind: 'pool', center: [32, 32], radius: 14, y: 5 }]);
    const river: THREE.Material[] = [];
    new WaterSurface(rivers, ponds, 500).root.traverse((o) => { if (o instanceof THREE.Mesh) river.push(o.material as THREE.Material); });
    expect(side(compile(m).fragmentShader)).toEqual(side(compile(river[0]).fragmentShader));
  });

  it('never raises to a power what may be less than nought: some graphics cards answer that with a hole in the water', () => {
    const { rivers, ponds } = layWater([{ id: 'test_pond', kind: 'pool', center: [32, 32], radius: 14, y: 5 }]);
    const pool = material('fx_water_spring'), fall = material('fx_water');
    takeOverWater(pool, basin(), 'models/props/power_fountain.glb');
    takeOverWater(fall, new THREE.PlaneGeometry(6, 20), 'models/props/wf_power_fall.glb');
    const plain = THREE.ShaderLib.standard.fragmentShader;
    for (const m of [pool, fall, new WaterSurface(rivers, ponds, 500).material]) {
      const own = compile(m).fragmentShader.split('\n').filter((line) => !plain.includes(line)).join('\n');
      // Every one of them holds its base to 0 and up.
      for (const [, base] of own.matchAll(/pow\(((?:[^,()]|\((?:[^()]|\([^()]*\))*\))*),/g)) expect(base).toMatch(/^1\.0 - (?:clamp\(|wetSee$)/);
    }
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

  it('parts the water of a fall where it is drawn, not where the model had it', () => {
    const g = new THREE.PlaneGeometry(6, 20, 4, 10).translate(0, 10, 0);
    takeOverWater(material('fx_water'), g, 'models/props/wf_parted_fall.glb');
    // Low down, where the new sheets hang at their full distance from the rock.
    const at = g.getAttribute('position'), kind = g.getAttribute('aWater'), z: number[] = [];
    for (let i = 0; i < at.count; i++) if (Math.floor(kind.getX(i)) === KIND.fall && at.getY(i) < 10) z.push(at.getZ(i));
    const { lean, drawn } = fallIn('wf_parted_fall')!;
    // What is thrown into it is still carried by the water the model had.
    for (const ahead of lean) expect(ahead).toBeCloseTo(0, 5);
    for (const ahead of drawn.slice(0, 5)) {
      expect(ahead).toBeGreaterThan(Math.min(...z));
      expect(ahead).toBeLessThan(Math.max(...z));
    }
  });

  it('lights a far fall and its mist by the normals they are given, though their models have none', () => {
    // What the loader does for a model without normals.
    const m = material('fx_water'), g = new THREE.PlaneGeometry(6, 20).deleteAttribute('normal');
    m.flatShading = true;
    takeOverWater(m, g, 'models/props/wf_far_fall-lod1.glb');
    expect(m.flatShading).toBe(false);
    expect(g.getAttribute('normal').count).toBe(g.getAttribute('position').count);
  });

  it('from below, a pool has the light of the sky, not the far bank', () => {
    const { rivers, ponds } = layWater([{ id: 'deep_pond', kind: 'pool', center: [32, 32], radius: 14, y: 5 }]);
    const { fragmentShader } = compile(new WaterSurface(rivers, ponds, 500).material);
    expect(fragmentShader).toContain('gl_FrontFacing ? skyIn(');
    expect(fragmentShader).toContain('gl_FrontFacing ? min(wSkim, 0.62) : 0.3');
    // Under water the fog is the murk, so it takes the haze above instead.
    expect(fragmentShader).toMatch(/gl_FrontFacing \? skyIn\(.*, fogColor\) : uHaze \* vec3/);
    expect(fragmentShader).toContain('uniform vec3 uHaze;');
  });

  it('the rainbow is one smooth arch of light, which fog and murky water take from', () => {
    const m = material('fx_glow'), g = new THREE.BoxGeometry(16, 10, 1);
    patchRainbow(m, g);
    g.computeBoundingBox();
    expect(Object.keys(g.attributes).sort()).toEqual(['normal', 'position']);
    expect(g.index!.count).toBe(48 * 6);
    // As wide and as high as the model's, with its feet in the ground.
    expect(g.boundingBox!.max.x - g.boundingBox!.min.x).toBeCloseTo(16.3, 1);
    expect(g.boundingBox!.max.y).toBeCloseTo(10.1, 1);
    expect(g.boundingBox!.min.y).toBeCloseTo(-0.6, 3);
    expect(m).toMatchObject({ transparent: true, depthWrite: false, fog: true, blending: THREE.AdditiveBlending });
    const { fragmentShader } = compile(m);
    // Added light has no colour of the fog's to turn into: it only grows faint.
    expect(fragmentShader).not.toContain('#include <fog_fragment>');
    expect(fragmentShader).toContain('gl_FragColor.a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);');
  });

  it('makes the waves with the first water there is, long before the engine loads, and only once', () => {
    waterLook.uWaves.value = STILL;
    takeOverWater(material('cartoon_kit'), basin(), 'models/props/dry.glb');
    expect(waterLook.uWaves.value).toBe(STILL);
    takeOverWater(material('fx_water_spring'), basin(), 'models/props/first_fountain.glb');
    const waves = waterLook.uWaves.value;
    expect(waves).not.toBe(STILL);
    takeOverWater(material('fx_water_spring'), basin(), 'models/props/second_fountain.glb');
    expect(waterLook.uWaves.value).toBe(waves);
  });

  it('leaves other materials alone', () => {
    const m = material('cartoon_kit'), g = basin();
    takeOverWater(m, g, 'models/props/barrel.glb');
    expect(g.getAttribute('aWater')).toBeUndefined();
    expect(m.userData).toEqual({});
  });
});
