import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { resizeAspect } from '../../src/render/Renderer';

describe('the camera aspect on resize', () => {
  it('a zero-width or zero-height window keeps the last projection instead of filling it with NaN', () => {
    expect(resizeAspect(1280, 720)).toBeCloseTo(16 / 9);
    expect(resizeAspect(0, 720)).toBeNull();
    expect(resizeAspect(1280, 0)).toBeNull();
    expect(resizeAspect(NaN, 720)).toBeNull();
    // What an aspect of 0 did to the projection before.
    const cam = new THREE.PerspectiveCamera(60, 0, 0.1, 100);
    cam.updateProjectionMatrix();
    expect(cam.projectionMatrix.elements.every(Number.isFinite)).toBe(false);
  });
});
