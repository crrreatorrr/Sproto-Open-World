import type * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Overlay, type OverlayStats } from '../../src/debug/Overlay';

/**
 * QA E2E-02: the lap's long tasks. The debug overlay was handed a hash of the whole sim every frame,
 * open or not: half of each long frame in dev and QA builds.
 */
describe('the debug overlay', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('hashes the sim only while it is open', () => {
    vi.stubGlobal('document', { createElement: () => ({ className: '', textContent: '', classList: { toggle: () => {} } }) });
    const overlay = new Overlay({ appendChild: () => {} } as unknown as HTMLElement);
    const hash = vi.fn(() => 0xabcd);
    const stats: Omit<OverlayStats, 'fps'> = {
      frameMs: 1, simMs: 1, ticks: 1, hash, device: '', pos: null, grounded: true, speed: 0, clip: '', combat: [], world: [], heapMb: null,
      frame: { calls: 0, triangles: 0, shadowCalls: 0, shadowTriangles: 0 } as OverlayStats['frame'],
      firstDraw: { frames: 0, programs: 0, textures: 0 },
    };
    const renderer = { info: { memory: { geometries: 0, textures: 0 } } } as unknown as THREE.WebGLRenderer;
    overlay.update(0.016, renderer, stats);
    expect(hash).not.toHaveBeenCalled();
    overlay.toggle();
    overlay.update(0.016, renderer, stats);
    expect(hash).toHaveBeenCalledTimes(1);
    expect(overlay.root.textContent).toContain('abcd');
  });
});
