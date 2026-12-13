import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAM, CameraRig } from '../../src/camera/CameraRig';
import { PLAYER_BODY } from '../../src/content/tuning';
import type { ReadonlySimView } from '../../src/sim/view';

/**
 * CAM-03: a quick turn toward a dungeon's outer wall left the camera outside it, in the void, for
 * about 0.6 s: the wall is thinner than `passThick` with clear air beyond, so it was taken for a tree
 * trunk going by, and the camera waited for it to pass. A thin thing to wait for must also stand
 * on ground the camera could be over, and end within about a metre to either side.
 */

type V = { x: number; y: number; z: number };

/**
 * A slab 0.5 m thick across the X axis at x = `at`, `long` m along Z either side of 0 (Infinity: a
 * wall), and ground at y 10 on the near side of it (or everywhere, with `groundBeyond`).
 */
function slab(at: number, long: number, groundBeyond: boolean): ReadonlySimView {
  const x0 = at - 0.5, x1 = at;
  return {
    sphereCast: (o: V, d: V, r: number) => {
      const len = Math.hypot(d.x, d.y, d.z);
      const u = { x: d.x / len, y: d.y / len, z: d.z / len };
      let best: number | null = null;
      // The slab, grown by the sphere's radius: entered along the ray, if at all.
      let t0 = 0, t1 = len;
      for (const [p, v, lo, hi] of [[o.x, u.x, x0 - r, x1 + r], [o.z, u.z, -long - r, long + r]] as const) {
        if (Math.abs(v) < 1e-9) {
          if (p < lo || p > hi) t1 = -1;
          continue;
        }
        const a = (lo - p) / v, b = (hi - p) / v;
        t0 = Math.max(t0, Math.min(a, b));
        t1 = Math.min(t1, Math.max(a, b));
      }
      if (t1 >= t0 && t0 <= len) best = t0;
      // The ground: on the player's side (x > x1) only, unless it runs on beyond.
      if (u.y < 0) {
        const t = (o.y - r - 10) / -u.y;
        const x = o.x + u.x * Math.max(0, t);
        if (t <= len && (groundBeyond || x > x1)) best = best === null ? Math.max(0, t) : Math.min(best, Math.max(0, t));
      }
      return best === null ? null : { distance: best };
    },
  } as unknown as ReadonlySimView;
}

/** Turn the view at once so the boom swings onto the slab behind the player, and track the boom for a second. */
function flick(view: ReadonlySimView, indoors = false): number[] {
  const rig = new CameraRig(new THREE.PerspectiveCamera(CAM.fov, 16 / 9, 0.1, 500));
  rig.indoors = indoors;
  const feet = new THREE.Vector3(0, 10, 0);
  // Facing −X: the camera stands out at +X, clear of the slab at x = −2.
  rig.snap(feet, -Math.PI / 2);
  const step = () => {
    rig.occluders = [{ x: 0, z: 0, yaw: rig.yaw, halfWidth: PLAYER_BODY.radius, halfLength: PLAYER_BODY.radius, top: 10 + CAM.footTop }];
    rig.update(1 / 60, feet, view, false);
  };
  for (let i = 0; i < 60; i++) step();
  // A mouse flick: facing +X, the boom now runs out through the slab.
  rig.yaw = Math.PI / 2;
  const out: number[] = [];
  for (let i = 0; i < 60; i++) {
    step();
    out.push(rig.distance);
  }
  return out;
}

describe('a thin wall the boom swings onto', () => {
  const wallIn = 2 - 0.5 - CAM.collisionRadius;

  it('an outer wall with nothing beyond it: the camera comes in front of it at once, never waits in the void', () => {
    const d = flick(slab(-2 + 0.5, Infinity, false));
    expect(d[0]).toBeLessThan(wallIn + CAM.inSlack + 0.02);
    expect(Math.max(...d)).toBeLessThan(wallIn + CAM.inSlack + 0.02);
  });

  it('a long wall with ground beyond it: it glides in at once rather than waiting for it to pass', () => {
    const d = flick(slab(-2 + 0.5, Infinity, true));
    // Gliding from the first frame: a metre in by a fifth of a second (waiting held it out at the
    // full boom for 0.3 s).
    expect(d[12]).toBeLessThan(CAM.distance - 1);
    expect(d[59]).toBeLessThan(wallIn + 0.05);
  });

  it('in a dungeon any wall is solid', () => {
    const d = flick(slab(-2 + 0.5, Infinity, true), true);
    expect(Math.max(...d)).toBeLessThan(wallIn + CAM.inSlack + 0.02);
  });

  it('something narrow on the ground still lets the camera wait for it to pass', () => {
    const d = flick(slab(-2 + 0.5, 0.3, true));
    expect(d[10]).toBeCloseTo(CAM.distance, 2);
  });
});
