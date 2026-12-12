import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAM, CameraRig, type CameraMode } from '../../src/camera/CameraRig';
import { PLAYER_BODY } from '../../src/content/tuning';
import type { ReadonlySimView } from '../../src/sim/view';

/**
 * CAM-02: with a wall close behind, the boom pulled in under about 1.5 m and the player left the
 * screen: the pivot rode above the head (1.95 m) and the centre ray's rise and the close-up rise
 * put the camera higher still, looking level, so the body was below the bottom of the view.
 */

/**
 * A wall behind the player: anything cast across further than `at` m stops there (the boom, and
 * nothing shorter). Straight up or down there is nothing: no ground, no ceiling.
 */
const wallAt = (at: number) => ({
  sphereCast: (_o: unknown, d: { x: number; y: number; z: number }) => (Math.hypot(d.x, d.z) > 1e-6 && Math.hypot(d.x, d.y, d.z) > at ? { distance: at } : null),
}) as unknown as ReadonlySimView;

/** Settle the rig behind the player with the wall in place, and say where the head and chest are in the picture. */
function framed(mode: CameraMode, pitch: number, wall: number) {
  const camera = new THREE.PerspectiveCamera(CAM.fov, 16 / 9, 0.1, 500);
  const rig = new CameraRig(camera);
  const feet = new THREE.Vector3(5, 10, -3);
  rig.setCameraMode(mode);
  rig.snap(feet, 0.4);
  rig.pitch = pitch;
  const r = PLAYER_BODY.radius;
  for (let i = 0; i < 120; i++) {
    rig.occluders = [{ x: feet.x, z: feet.z, yaw: rig.yaw, halfWidth: r, halfLength: r, top: feet.y + CAM.footTop }];
    rig.update(1 / 60, feet, wallAt(wall), false);
  }
  camera.updateMatrixWorld();
  const at = (up: number) => new THREE.Vector3(feet.x, feet.y + up, feet.z).project(camera);
  return { rig, feet, head: at(1.6), chest: at(1.3) };
}

const onScreen = (p: THREE.Vector3) => Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && p.z < 1;

describe('pulled in close by a wall, the camera still shows the player', () => {
  for (const mode of ['orbit', 'ots'] as const) {
    it(`${mode}: with a 0.5 m boom the head and chest are on screen, at every pitch the player looks`, () => {
      for (const pitch of [-0.4, -0.12, 0, 0.3]) {
        const { rig, head, chest } = framed(mode, pitch, 0.5 + 0.02);
        expect(rig.distance, `pitch ${pitch}`).toBeLessThan(0.55);
        expect(onScreen(head), `pitch ${pitch}: head at ${head.x.toFixed(2)}, ${head.y.toFixed(2)}`).toBe(true);
        expect(onScreen(chest), `pitch ${pitch}: chest at ${chest.x.toFixed(2)}, ${chest.y.toFixed(2)}`).toBe(true);
      }
    });
  }

  it('the centre of the screen passes beside the player, not through them', () => {
    for (const pitch of [-0.4, -0.12, 0, 0.3]) {
      const { rig, feet } = framed('orbit', pitch, 0.52);
      const ray = rig.aimRay()!;
      // Where the ray passes the player, it is clear of their body sideways.
      const flat = Math.hypot(ray.dir.x, ray.dir.z);
      const fx = ray.dir.x / flat, fz = ray.dir.z / flat;
      const along = (feet.x - ray.from.x) * fx + (feet.z - ray.from.z) * fz;
      const px = ray.from.x + fx * along, pz = ray.from.z + fz * along;
      expect(Math.hypot(px - feet.x, pz - feet.z), `pitch ${pitch}`).toBeGreaterThan(PLAYER_BODY.radius);
    }
  });

  it('with room behind it, the framing is as it was', () => {
    const { rig } = framed('orbit', -0.12, 100);
    expect(rig.distance).toBeCloseTo(CAM.distance, 2);
    expect(rig.shoulderOffset).toBeCloseTo(CAM.shoulder, 3);
    expect(rig.camera.position.y - 10).toBeGreaterThan(CAM.height + CAM.clearMargin);
  });
});
