import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { HitFx } from '../../src/render/fx/HitFx';
import { QUALITY, applyQuality, smallTextures } from '../../src/render/quality';
import { smallScreenCap, type Renderer } from '../../src/render/Renderer';

describe('what a graphics quality costs', () => {
  function stand() {
    const sun = new THREE.DirectionalLight();
    sun.shadow.mapSize.set(1024, 1024);
    const dispose = vi.fn();
    sun.shadow.map = { dispose } as unknown as THREE.WebGLRenderTarget;
    const r = { sun, setPixelCap: vi.fn(), setFogReach: vi.fn(), setShadows: vi.fn() };
    return { r, dispose, apply: (q: 'low' | 'medium' | 'high') => applyQuality(r as unknown as Renderer, {} as HitFx, q) };
  }

  it('Low lets go of the shadow map, though Medium\'s is the same size', () => {
    const { r, dispose, apply } = stand();
    apply('medium');
    expect(dispose).not.toHaveBeenCalled();
    apply('low');
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(r.sun.shadow.map).toBeNull();
  });

  it('halves textures only on Low, and not when the settings row steps through it', () => {
    // Every level the row shows, then Settings closing on the last one: what is loaded small on the way.
    const steps = (start: boolean, ...levels: ('low' | 'medium' | 'high')[]) => {
      const seen: boolean[] = [];
      let small = start;
      for (const level of levels) seen.push((small = smallTextures(small, level, false)));
      return [...seen, smallTextures(small, levels.at(-1)!, true)];
    };
    expect(steps(false, 'low', 'medium', 'high'), 'a computer, from Automatic to High').toEqual([false, false, false, false]);
    expect(steps(false, 'low'), 'and to Low').toEqual([false, true]);
    // Leaving Low, the higher quality asks for more models at once: they load whole.
    expect(steps(true, 'low', 'medium', 'high'), 'a phone, from Automatic to High').toEqual([true, false, false, false]);
    expect(steps(true, 'medium', 'low'), 'and back to Low').toEqual([false, false, true]);
  });

  it('gives a phone\'s small window a sharper picture than one pixel per CSS pixel, and no other window', () => {
    expect(smallScreenCap(844, 390)).toBeCloseTo(1.35, 2);
    // Never past Medium's, however small.
    expect(smallScreenCap(568, 320)).toBe(QUALITY.medium.pixelRatio);
    for (const [w, h] of [[1024, 768], [1280, 720], [1920, 1080]]) expect(smallScreenCap(w, h), `${w} × ${h}`).toBeLessThan(QUALITY.low.pixelRatio);
  });
});
