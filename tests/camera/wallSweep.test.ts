import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAM, CameraRig } from '../../src/camera/CameraRig';
import { PLAYER_BODY } from '../../src/content/tuning';
import type { ReadonlySimView } from '../../src/sim/view';

/**
 * CAM-12: turning the view near a corridor wall, the boom swept into the wall and was pulled in at
 * once, frame by frame (4.6, 3.5, 2.4, 1.8, 1.5 m): its speed changed by half a metre a frame. The
 * pull-in now looks ahead to where the boom is turning, and starts early, on a spring.
 */

type V = { x: number; y: number; z: number };

/** Solid rock everywhere x < −`gap` (a corridor wall), and ground at y 10. */
function wall(gap: number): ReadonlySimView {
  return {
    sphereCast: (o: V, d: V, r: number) => {
      const len = Math.hypot(d.x, d.y, d.z);
      const u = { x: d.x / len, y: d.y / len, z: d.z / len };
      let best: number | null = null;
      const s0 = o.x - r + gap;
      if (s0 <= 0) return { distance: 0 };
      if (u.x < 0 && s0 / -u.x <= len) best = s0 / -u.x;
      if (u.y < 0) {
        const t = (o.y - r - 10) / -u.y;
        if (t <= len) best = Math.min(best ?? Infinity, Math.max(0, t));
      }
      return best === null ? null : { distance: best };
    },
  } as unknown as ReadonlySimView;
}

/** Turn the view at `rate` rad/s for `seconds` from facing −X (camera out at +X) round toward +X (camera into the wall). */
function sweep(fps: number, rate: number, seconds: number) {
  const rig = new CameraRig(new THREE.PerspectiveCamera(CAM.fov, 16 / 9, 0.1, 500));
  rig.indoors = true;
  const feet = new THREE.Vector3(0, 10, 0);
  const view = wall(1.6);
  rig.snap(feet, -Math.PI / 2);
  const dt = 1 / fps;
  const step = () => {
    rig.occluders = [{ x: 0, z: 0, yaw: rig.yaw, halfWidth: PLAYER_BODY.radius, halfLength: PLAYER_BODY.radius, top: 10 + CAM.footTop }];
    rig.update(dt, feet, view, false);
  };
  for (let i = 0; i < fps; i++) step();
  const pos: THREE.Vector3[] = [];
  let clipped = 0;
  for (let i = 0; i < seconds * fps; i++) {
    // The stick turns the view before the rig's update, as in the app.
    rig.yaw -= rate * dt;
    step();
    pos.push(rig.camera.position.clone());
    // The camera's sphere never goes into the wall.
    clipped = Math.max(clipped, -1.6 - (rig.camera.position.x - CAM.collisionRadius));
  }
  let pop = 0;
  for (let i = 1; i < pos.length - 1; i++) pop = Math.max(pop, pos[i - 1].clone().add(pos[i + 1]).multiplyScalar(0.5).distanceTo(pos[i]));
  return { pop, clipped, rig };
}

describe('turning the view toward a corridor wall', () => {
  it('the camera comes in smoothly as the boom sweeps onto the wall, and never into it', () => {
    for (const fps of [60, 120, 240]) {
      // A stick at 0.6 turns about 2 rad/s.
      const { pop, clipped, rig } = sweep(fps, 2, 1.6);
      expect(rig.distance, `${fps} Hz`).toBeLessThan(1.6);
      expect(clipped, `${fps} Hz`).toBeLessThan(CAM.inSlack + 0.01);
      // It lurched 0.2 m a frame here. The e2e's limit is 5 cm.
      expect(pop, `${fps} Hz`).toBeLessThan(0.05 * (60 / fps) ** 2);
    }
  });
});
