import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Renderer } from '../../src/render/Renderer';

/** The renderer's lights and sky, without a graphics card. */
function lights() {
  const r = Object.create(Renderer.prototype) as Renderer & { scene: THREE.Scene; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight };
  Object.assign(r, {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(),
    torch: new THREE.PointLight(), cave: false, storm: false, shadowsWanted: true, under: false, daylight: false,
    surfaceFog: { near: 80, far: 180, farPlane: 450 }, caveSky: new THREE.Color(0), localTint: new THREE.Color(),
    sunOffset: new THREE.Vector3(38, 41, -22), fogReach: [1, 1], dream: 0, dreamTarget: 0, haze: new THREE.Color(),
  });
  r.worldLook({ fog: { near: 80, far: 450, farPlane: 450 } } as never);
  return r;
}

describe('the view under water', () => {
  const context = { createLinearGradient: () => ({ addColorStop() {} }), fillRect() {} };
  beforeEach(() => { vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) }); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('closes in under the surface and opens again above it, and leaves the light of the place alone', () => {
    // The Frostspine tarn, whose district tints the light.
    const r = lights(), at = new THREE.Vector3(466, 20, 1942);
    const frame = (under: boolean) => {
      r.follow(at);
      r.dive(under);
      const fog = r.scene.fog as THREE.Fog;
      return { far: fog.far, fog: fog.color.getHex(), haze: r.haze.getHex(), light: [r.sun.intensity, r.sun.color.getHex(), r.hemi.intensity, r.hemi.color.getHex(), r.hemi.groundColor.getHex()] };
    };
    const above = frame(false), down = frame(true), still = frame(true), up = frame(false), after = frame(false);
    expect(down.far).toBeLessThan(20);
    expect(still.far).toBe(down.far);
    expect(up.far).toBe(above.far);
    for (const f of [down, still, up, after]) expect(f.light).toEqual(above.light);
    // The surface seen from below has the light of the place, not of the murk.
    expect(down.fog).not.toBe(above.fog);
    for (const f of [above, down, still, up]) expect(f.haze).toBe(above.fog);
  });
});
