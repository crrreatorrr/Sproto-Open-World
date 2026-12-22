import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MountView } from '../../src/render/views/MountView';
import type { Entity } from '../../src/sim/entity';

/** The bull's model could not be loaded: its stand-in has no bones (QA EDGE-12). */
describe('the bull without its model', () => {
  it('shows the stand-in and moves it, without an error', () => {
    const model = { root: new THREE.Group(), clips: [], dispose() {} };
    // Resolves at once, so an error in the view's handler lands here and not in a lost promise.
    const assets = { instance: () => ({ then: (fn: (m: unknown) => void) => fn(model) }) };
    const view = new MountView(assets as never);
    const tf = { pos: { x: 3, y: 1, z: 2 }, prevPos: { x: 3, y: 1, z: 2 }, yaw: 0, prevYaw: 0 };
    view.update({ tf, mount: { speed: 5 } } as unknown as Entity, 1, 1 / 60);
    expect(view.root.children).toContain(model.root);
    expect(view.saddleLift).toBe(0);
    view.dispose();
  });
});
