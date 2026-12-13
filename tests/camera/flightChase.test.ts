import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAM, CameraRig } from '../../src/camera/CameraRig';
import type { ReadonlySimView } from '../../src/sim/view';

/**
 * CAM-13: on the bull's take-off the chase camera came on at full strength. Its ease counted from
 * the player's last look input only, so after a while without touching the view it was already
 * eased in when the flight began: the view started turning at once (a 0.87° step in one frame).
 */

const open = { sphereCast: () => null } as unknown as ReadonlySimView;

/** The view's turn (degrees) frame by frame, taking off at 1 s with the bull heading `heading`. */
function takeOff(fps: number, heading: number): number[] {
  const rig = new CameraRig(new THREE.PerspectiveCamera(CAM.fov, 16 / 9, 0.1, 500));
  const feet = new THREE.Vector3(0, 10, 0);
  rig.riding = true;
  rig.snap(feet, 0);
  const dt = 1 / fps;
  const yaws: number[] = [];
  for (let i = 0; i < fps * 3; i++) {
    rig.flight = i >= fps ? { yaw: heading, pitch: 0.2 } : null;
    rig.update(dt, feet, open, false);
    yaws.push(rig.yaw);
  }
  return yaws;
}

describe('the bull\'s chase camera', () => {
  it('eases in from the take-off, not from the last look input', () => {
    for (const fps of [60, 120, 240]) {
      const yaws = takeOff(fps, 1.5);
      // A change of turn rate in one frame, in degrees per frame, against the frames either side.
      let step = 0;
      for (let i = 1; i < yaws.length - 1; i++) step = Math.max(step, Math.abs(yaws[i + 1] - 2 * yaws[i] + yaws[i - 1]) / 2);
      // Smooth: the e2e allows 0.6° (tests/e2e/camera.mjs); a step at take-off was 1.75° here.
      const limit = 0.15 * (60 / fps) ** 2;
      expect((step * 180) / Math.PI, `${fps} Hz`).toBeLessThan(limit);
      // Not before the chase is due, and on its way round by the end.
      expect(yaws[fps + Math.round(CAM.flyChaseAfter * fps * 0.9)], `${fps} Hz`).toBeCloseTo(0, 3);
      expect(yaws[yaws.length - 1], `${fps} Hz`).toBeGreaterThan(0.3);
    }
  });
});
