import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Entity } from '../../src/sim/entity';
import { PaintedMaterial, paintedGeometry } from '../../src/render/painted';
import { ShrineView, TomeView } from '../../src/render/views/RpgViews';
import { LeverView } from '../../src/render/views/SwitchViews';
import { TelegraphDecal } from '../../src/render/views/TelegraphDecal';

// The glow sprites' texture is drawn on a canvas, which Node has none of.
vi.mock('../../src/render/fx/textures', async () => {
  const { Texture } = await import('three');
  return { glowTexture: () => new Texture() };
});

/** QA PERF-01: a lever and a tome drew 3 and 4 meshes a pass; their fixed parts are one mesh each now. */
const meshes = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => (o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh));
  return out;
};
const triangles = (g: THREE.BufferGeometry) => g.index!.count / 3;

describe('painted meshes', () => {
  it('keep each part\'s shape, place and surface', () => {
    const box = new THREE.BoxGeometry(), ball = new THREE.SphereGeometry(1, 8, 6);
    const g = paintedGeometry([
      { geometry: box, at: new THREE.Matrix4().makeTranslation(0, 5, 0), color: 0xff0000, roughness: 0.9 },
      { geometry: ball, color: 0x808080, roughness: 0.25, metalness: 0.5, emissive: 0x00ff00, glow: 1 },
    ]);
    const n = box.getAttribute('position').count;
    expect(triangles(g)).toBe(triangles(box) + triangles(ball));
    expect(g.getAttribute('position').getY(0)).toBeCloseTo(box.getAttribute('position').getY(0) + 5);
    const at = (name: string, i: number) => Array.from({ length: g.getAttribute(name).itemSize }, (_, k) => g.getAttribute(name).getComponent(i, k));
    expect(at('color', 0)).toEqual([1, 0, 0]);
    // As a material holds it: linear.
    at('color', n).forEach((v, k) => expect(v).toBeCloseTo(new THREE.Color(0x808080).toArray()[k], 5));
    [0.9, 0].forEach((v, k) => expect(at('aSurface', 0)[k]).toBeCloseTo(v));
    expect(at('aSurface', n)).toEqual([0.25, 0.5]);
    expect(at('aGlow', 0)).toEqual([0, 0, 0, 0]);
    expect(at('aGlow', n)).toEqual([0, 1, 0, 1]);
  });

  it('the shader still has every place the surface goes in', () => {
    const lib = THREE.ShaderLib.standard;
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
    const m = new PaintedMaterial();
    m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms);
    expect(shader.vertexShader).toContain('vSurface = aSurface;');
    for (const line of ['roughnessFactor = vSurface.x;', 'metalnessFactor = vSurface.y;', 'totalEmissiveRadiance += vGlow;']) expect(shader.fragmentShader).toContain(line);
    m.glow.set(0.1, 0.2);
    expect(shader.uniforms.uGlow.value).toBe(m.glow);
  });

  it('a lever is two meshes and a tome one, and a tome read goes dark', () => {
    expect(meshes(new LeverView().root)).toHaveLength(2);
    const tome = new TomeView();
    const [m] = meshes(tome.root);
    expect(meshes(tome.root)).toHaveLength(1);
    const e = (used: boolean) => ({ tf: { pos: { x: 0, y: 0, z: 0 }, prevPos: { x: 0, y: 0, z: 0 }, yaw: 0, prevYaw: 0 }, interactable: { used } }) as unknown as Entity;
    const glow = (m.material as PaintedMaterial).glow;
    tome.update(e(false), 1, 0.016);
    expect(glow.x).toBeGreaterThan(0.4);
    for (let i = 0; i < 300; i++) tome.update(e(true), 1, 0.05);
    expect(glow.x).toBeCloseTo(0.05, 2);
    expect(glow.y).toBeCloseTo(0, 2);
    tome.dispose();
  });
});

describe('flat, see-through effects', () => {
  it('draw once: three draws a two-sided see-through mesh twice unless told not to', () => {
    const views = { shrine: new ShrineView('s', new Set()).root, 'an area attack\'s ring': new TelegraphDecal('circle', 0xff8800).root };
    for (const [name, root] of Object.entries(views)) {
      const flat = meshes(root).map((m) => m.material as THREE.Material).filter((m) => m.transparent && m.side === THREE.DoubleSide);
      expect(flat.length, name).toBeGreaterThan(0);
      for (const m of flat) expect(m.forceSinglePass, name).toBe(true);
    }
  });
});
