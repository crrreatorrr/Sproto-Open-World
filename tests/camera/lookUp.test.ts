import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAM, CameraRig, type CameraMode } from '../../src/camera/CameraRig';
import { PLAYER_BODY } from '../../src/content/tuning';
import type { ReadonlySimView } from '../../src/sim/view';

/**
 * CAM-08: looking up, the 4.6 m boom tipped the camera's place under the ground, so the ground cast
 * pulled the boom in and the camera sat 0.27 m off the grass (and on slopes a few cm under the drawn
 * terrain). Looking up now shortens the boom, and the camera keeps its clearance off the ground.
 */

/** The ground: a plane through `at` whose slope rises `deg`° toward −Z (behind a player facing +Z). */
function ground(at: THREE.Vector3, deg: number): { view: ReadonlySimView; heightAt: (z: number) => number } {
  const a = (deg * Math.PI) / 180;
  const n = { x: 0, y: Math.cos(a), z: Math.sin(a) };
  const side = (p: { x: number; y: number; z: number }) => n.x * (p.x - at.x) + n.y * (p.y - at.y) + n.z * (p.z - at.z);
  const view = {
    sphereCast: (o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, r: number) => {
      const len = Math.hypot(d.x, d.y, d.z);
      const s0 = side(o) - r;
      if (s0 <= 0) return { distance: 0 };
      const dn = (n.x * d.x + n.y * d.y + n.z * d.z) / len;
      if (dn >= 0) return null;
      const t = s0 / -dn;
      return t <= len ? { distance: t } : null;
    },
  } as unknown as ReadonlySimView;
  return { view, heightAt: (z) => at.y - Math.tan(a) * (z - at.z) };
}

function lookingUp(mode: CameraMode, pitch: number, slope: number) {
  const camera = new THREE.PerspectiveCamera(CAM.fov, 16 / 9, 0.1, 500);
  const rig = new CameraRig(camera);
  const feet = new THREE.Vector3(0, 10, 0);
  const g = ground(feet, slope);
  rig.setCameraMode(mode);
  rig.snap(feet, 0);
  rig.pitch = pitch;
  const r = PLAYER_BODY.radius;
  for (let i = 0; i < 120; i++) {
    rig.occluders = [{ x: feet.x, z: feet.z, yaw: rig.yaw, halfWidth: r, halfLength: r, top: feet.y + CAM.footTop }];
    rig.update(1 / 60, feet, g.view, false);
  }
  camera.updateMatrixWorld();
  const p = camera.position;
  return { rig, clearance: p.y - g.heightAt(p.z), head: new THREE.Vector3(0, 10 + 1.6, 0).project(camera) };
}

describe('looking up', () => {
  for (const mode of ['orbit', 'ots'] as const) {
    it(`${mode}: the camera keeps about 0.6 m off the ground, flat and on a slope rising behind`, () => {
      for (const slope of [0, 15, 25]) {
        for (const pitch of [0.3, 0.5, CAM.maxPitch]) {
          const { clearance, head } = lookingUp(mode, pitch, slope);
          expect(clearance, `${slope}°, pitch ${pitch}`).toBeGreaterThan(0.55);
          // The lift that keeps it off a steep slope puts the player low in the picture; up to 15° the head stays in it.
          if (slope <= 15) expect(Math.abs(head.y) <= 1 && Math.abs(head.x) <= 1, `${slope}°, pitch ${pitch}: head at ${head.x.toFixed(2)}, ${head.y.toFixed(2)}`).toBe(true);
        }
      }
    });
  }

  it('the boom shortens as the view tips up, and not at all looking level or down', () => {
    expect(lookingUp('orbit', -0.12, 0).rig.distance).toBeCloseTo(CAM.distance, 2);
    expect(lookingUp('orbit', 0, 0).rig.distance).toBeCloseTo(CAM.distance, 2);
    const up = lookingUp('orbit', CAM.maxPitch, 0).rig.distance;
    expect(up).toBeLessThan(CAM.distance * 0.7);
    expect(up).toBeGreaterThan(1.5);
  });
});
