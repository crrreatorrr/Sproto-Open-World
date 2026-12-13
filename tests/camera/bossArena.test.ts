import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAM, CameraRig } from '../../src/camera/CameraRig';
import { smoothstep } from '../../src/camera/ease';
import { PLAYER_BODY } from '../../src/content/tuning';
import type { ReadonlySimView } from '../../src/sim/view';

/**
 * CAM-04: in Scrapjaw's arena the giant's pull-back (×2.16, a 9.9 m boom) and the lock's tilt up at
 * him put the boom's end in the ground and the rocks; a held pass behind a spire then turned
 * 'solid' (the place behind was under the rocks) and the camera jumped 7.3 m in one frame.
 */

type V = { x: number; y: number; z: number };
const RATES = [60, 120, 240];
const limit = (fps: number, at60: number) => at60 * (60 / fps) ** 2;

function rigFor(feet: THREE.Vector3, yaw = 0): CameraRig {
  const rig = new CameraRig(new THREE.PerspectiveCamera(CAM.fov, 16 / 9, 0.1, 500));
  rig.snap(feet, yaw);
  return rig;
}

const body = (rig: CameraRig, feet: THREE.Vector3) => {
  rig.occluders = [{ x: feet.x, z: feet.z, yaw: rig.yaw, halfWidth: PLAYER_BODY.radius, halfLength: PLAYER_BODY.radius, top: feet.y + CAM.footTop }];
};

/** A round post standing at (cx, cz), and from `roofAt` on a roof high over everything behind it. */
function postUnderRoof(cx: number, cz: number, radius: number, roof: () => boolean): ReadonlySimView {
  return {
    sphereCast: (o: V, d: V, r: number) => {
      const len = Math.hypot(d.x, d.y, d.z);
      // The pass check's look down from over the camera's place: a roof there once it is on. And
      // under it all, the ground the player stands on (y 10).
      if (Math.hypot(d.x, d.z) < 1e-6) {
        if (d.y < 0 && o.y > 14 && roof()) return { distance: 0.5 };
        return d.y < 0 && o.y - r - 10 <= len ? { distance: Math.max(0, o.y - r - 10) } : null;
      }
      const ux = d.x / len, uz = d.z / len;
      const ox = o.x - cx, oz = o.z - cz;
      const c = ox * ox + oz * oz - (radius + r) ** 2;
      if (c <= 0) return { distance: 0 };
      const a = ux * ux + uz * uz, b = ox * ux + oz * uz;
      if (a < 1e-9 || b >= 0 || b * b - a * c <= 0) return null;
      const t = (-b - Math.sqrt(b * b - a * c)) / a;
      return t <= len ? { distance: t } : null;
    },
  } as unknown as ReadonlySimView;
}

/** Flat ground at height `y`. */
function flat(y: number): ReadonlySimView {
  return {
    sphereCast: (o: V, d: V, r: number) => {
      const len = Math.hypot(d.x, d.y, d.z);
      const s0 = o.y - y - r;
      if (s0 <= 0) return { distance: 0 };
      if (d.y >= 0) return null;
      const t = s0 / (-d.y / len);
      return t <= len ? { distance: t } : null;
    },
  } as unknown as ReadonlySimView;
}

/** Ground at y 10 and, once `on`, a wall 0.5 m thick across the whole of X between z −2.5 and −2. */
function wallBehind(on: () => boolean): ReadonlySimView {
  return {
    sphereCast: (o: V, d: V, r: number) => {
      const len = Math.hypot(d.x, d.y, d.z);
      const u = { x: d.x / len, y: d.y / len, z: d.z / len };
      let best: number | null = null;
      if (on()) {
        const lo = -2.5 - r, hi = -2 + r;
        if (o.z >= lo && o.z <= hi) return { distance: 0 };
        if (Math.abs(u.z) > 1e-9) {
          const t = ((u.z < 0 ? hi : lo) - o.z) / u.z;
          if (t >= 0 && t <= len) best = t;
        }
      }
      if (u.y < 0) {
        const t = (o.y - r - 10) / -u.y;
        if (t <= len) best = Math.min(best ?? Infinity, Math.max(0, t));
      }
      return best === null ? null : { distance: best };
    },
  } as unknown as ReadonlySimView;
}

describe('the boss camera', () => {
  it('a long glide in front of a wall starts gently: the giant\'s 10 m boom does not lurch into it', () => {
    for (const fps of RATES) {
      const dt = 1 / fps;
      const feet = new THREE.Vector3(0, 10, 0);
      const rig = rigFor(feet, 0);
      rig.distanceScale = 2.16;
      let t = 0;
      const view = wallBehind(() => t > 1);
      const pos: THREE.Vector3[] = [];
      for (let i = 0; i < fps * 2.5; i++) {
        t = i * dt;
        body(rig, feet);
        rig.update(dt, feet, view, false);
        if (t > 0.5) pos.push(rig.camera.position.clone());
      }
      let pop = 0, at = 0;
      for (let i = 1; i < pos.length - 1; i++) {
        const p = pos[i - 1].clone().add(pos[i + 1]).multiplyScalar(0.5).distanceTo(pos[i]);
        if (p > pop) { pop = p; at = i; }
      }
      // In front of the wall in the end, from a boom of nearly 10 m: an 8 m glide.
      expect(rig.distance, `${fps} Hz`).toBeLessThan(2 - CAM.collisionRadius + 0.05);
      // It lurched 10 cm in its first frames; the e2e's limit is 5 cm.
      expect(pop, `${fps} Hz, frame ${at}`).toBeLessThan(limit(fps, 0.04));
    }
  });


  it('turning the giant\'s 10 m boom onto a spire, the camera glides in front of it without a lurch', () => {
    for (const fps of RATES) {
      const dt = 1 / fps;
      const feet = new THREE.Vector3(0, 10, 0);
      // Facing −X, the camera out at +X; the lock turns the view a quarter turn in 2.2 s (up to
      // 1 rad/s, easing in and out as the lock's spring does), swinging the camera round toward +Z,
      // where a spire 2.4 m through stands 4 m from the player.
      const rig = rigFor(feet, -Math.PI / 2);
      rig.distanceScale = 2.16;
      const spire = postUnderRoof(0, 4, 1.2, () => false);
      for (let i = 0; i < fps; i++) { body(rig, feet); rig.update(dt, feet, spire, false); }
      const pos: THREE.Vector3[] = [];
      const from = rig.yaw;
      for (let i = 0; i < fps * 3.2; i++) {
        rig.yaw = from - (Math.PI / 2) * smoothstep((i + 1) * dt / 2.2);
        body(rig, feet);
        rig.update(dt, feet, spire, false);
        pos.push(rig.camera.position.clone());
      }
      let pop = 0, at = 0;
      for (let i = 1; i < pos.length - 1; i++) {
        const p = pos[i - 1].clone().add(pos[i + 1]).multiplyScalar(0.5).distanceTo(pos[i]);
        if (p > pop) { pop = p; at = i; }
      }
      // In front of the spire in the end.
      expect(rig.distance, `${fps} Hz`).toBeLessThan(4 - 1.2);
      // The look-ahead saw the spire coming and stepped the pull 7 m: a 13 cm lurch in the e2e.
      expect(pop, `${fps} Hz, frame ${at}`).toBeLessThan(limit(fps, 0.04));
    }
  });

  it('and when the wall goes, the long ease back out starts gently too', () => {
    for (const fps of RATES) {
      const dt = 1 / fps;
      const feet = new THREE.Vector3(0, 10, 0);
      const rig = rigFor(feet, 0);
      rig.distanceScale = 2.16;
      let t = 0;
      const view = wallBehind(() => t < 1.5);
      const pos: THREE.Vector3[] = [];
      for (let i = 0; i < fps * 3; i++) {
        t = i * dt;
        body(rig, feet);
        rig.update(dt, feet, view, false);
        if (t > 1.2) pos.push(rig.camera.position.clone());
      }
      let pop = 0, at = 0;
      for (let i = 1; i < pos.length - 1; i++) {
        const p = pos[i - 1].clone().add(pos[i + 1]).multiplyScalar(0.5).distanceTo(pos[i]);
        if (p > pop) { pop = p; at = i; }
      }
      // All the way back out to the giant's boom.
      expect(rig.distance, `${fps} Hz`).toBeGreaterThan(CAM.distance * 2);
      expect(pop, `${fps} Hz, frame ${at}`).toBeLessThan(limit(fps, 0.04));
    }
  });

  it('never jumps out of a pass: when what it was passing turns out to need getting in front of, it glides', () => {
    for (const fps of RATES) {
      const dt = 1 / fps;
      const feet = new THREE.Vector3(3, 10, -4);
      const yaw = 0.6;
      const rig = rigFor(feet, yaw);
      // On the boom, 2 m behind the player, from half a second in; the roof comes 0.15 s later.
      let t = 0;
      const post = postUnderRoof(3 - Math.sin(yaw) * 2, -4 - Math.cos(yaw) * 2, 0.3, () => t > 0.65);
      const pos: THREE.Vector3[] = [];
      const open = { sphereCast: () => null } as unknown as ReadonlySimView;
      for (let i = 0; i < fps; i++) { body(rig, feet); rig.update(dt, feet, open, false); }
      for (let i = 0; i < fps * 2; i++) {
        t = i * dt;
        body(rig, feet);
        rig.update(dt, feet, t > 0.5 ? post : open, false);
        pos.push(rig.camera.position.clone());
      }
      let pop = 0, at = 0;
      for (let i = 1; i < pos.length - 1; i++) {
        const p = pos[i - 1].clone().add(pos[i + 1]).multiplyScalar(0.5).distanceTo(pos[i]);
        if (p > pop) { pop = p; at = i; }
      }
      // It ends up in front of the post all the same.
      expect(rig.distance, `${fps} Hz`).toBeLessThan(2 - 0.3 - CAM.collisionRadius + 0.05);
      expect(pop, `${fps} Hz, frame ${at}`).toBeLessThan(limit(fps, 0.09));
    }
  });

  it('locked on a giant with the pull-back, the boom is lifted off the ground, not shortened by it', () => {
    const feet = new THREE.Vector3(0, 10, 0);
    const rig = rigFor(feet);
    rig.distanceScale = 2.16;
    const giant = { x: 0, y: 10, z: 3.5, radius: 1.8 * 1.6, height: 8.6 };
    rig.solid = giant;
    const chest = new THREE.Vector3(giant.x, giant.y + giant.height * 0.55, giant.z);
    const ground = flat(10);
    for (let i = 0; i < 240; i++) { body(rig, feet); rig.update(1 / 60, feet, ground, false, chest); }
    expect(rig.pitch).toBeGreaterThan(0.2);
    // The ground does not pull it in: it is as long as the reach asks for, and off the ground.
    expect(rig.distance).toBeGreaterThan(CAM.distance);
    expect(rig.camera.position.y - 10).toBeGreaterThan(0.55);
  });

  it('the pull-back stops short of the arena\'s edge, but the boom never gets shorter than its own length for it', () => {
    const home = { x: 50, z: 50, radius: 20 };
    for (const [name, yaw, want] of [['facing the middle from near the edge', Math.PI, 'capped'], ['facing out', 0, 'full']] as const) {
      // 3 m from the edge on the +Z side; yaw π looks toward the middle, so the camera is out toward the edge.
      const feet = new THREE.Vector3(home.x, 10, home.z + home.radius - 3);
      const rig = rigFor(feet, yaw);
      rig.distanceScale = 2.16;
      rig.arena = home;
      const open = { sphereCast: () => null } as unknown as ReadonlySimView;
      for (let i = 0; i < 240; i++) { body(rig, feet); rig.update(1 / 60, feet, open, false); }
      const c = rig.camera.position;
      if (want === 'capped') {
        expect(rig.distance, name).toBeCloseTo(CAM.distance, 1);
      } else {
        expect(rig.distance, name).toBeGreaterThan(CAM.distance * 2);
        expect(Math.hypot(c.x - home.x, c.z - home.z), name).toBeLessThan(home.radius);
      }
    }
  });
});
