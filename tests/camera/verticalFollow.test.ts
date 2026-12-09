import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAM, CameraRig } from '../../src/camera/CameraRig';
import { MOVE, PLAYER_BODY } from '../../src/content/tuning';
import type { ReadonlySimView } from '../../src/sim/view';

const open = { sphereCast: () => null } as unknown as ReadonlySimView;
const DT = 1 / 60;

/**
 * Walk the rig along z with the feet at `heightAt(frame)`, the player's own body in the way of the
 * centre ray as it is in the game (the app sets it every frame). Returns the camera's height per frame.
 */
function walk(heightAt: (i: number) => number, frames: number): { cam: number[]; feet: number[] } {
  const rig = new CameraRig(new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 500));
  const feet = new THREE.Vector3(0, heightAt(0), 0);
  const me = () => [{ x: feet.x, z: feet.z, yaw: 0, halfWidth: PLAYER_BODY.radius, halfLength: PLAYER_BODY.radius, top: feet.y + CAM.footTop }];
  rig.occluders = me();
  rig.snap(feet, 0);
  for (let i = 0; i < 60; i++) rig.update(DT, feet, open, false);
  const cam: number[] = [], ys: number[] = [];
  for (let i = 0; i < frames; i++) {
    feet.set(0, heightAt(i), i * 5 * DT);
    rig.occluders = me();
    rig.update(DT, feet, open, false);
    cam.push(rig.camera.position.y);
    ys.push(feet.y);
  }
  return { cam, feet: ys };
}

/** The largest frame-to-frame change of velocity (m per frame²) over the last `tail` frames. */
function roughness(y: number[], tail: number): number {
  let worst = 0;
  for (let i = y.length - tail; i < y.length; i++) worst = Math.max(worst, Math.abs(y[i] - 2 * y[i - 1] + y[i - 2]));
  return worst;
}

describe('the camera follows the ground without passing its bumps on', () => {
  // Uneven ground under the feet: a steady slope with 5 mm of noise, a new value every frame.
  const bumpy = (slope: number) => (i: number) => 10 + slope * i * 5 * DT + (i % 2 ? 0.005 : -0.005);

  it('smooths foot-height noise going downhill', () => {
    const { cam, feet } = walk(bumpy(-0.2), 240);
    expect(roughness(cam, 120)).toBeLessThan(roughness(feet, 120) * 0.2);
  });

  it('smooths foot-height noise going uphill', () => {
    const { cam, feet } = walk(bumpy(0.2), 240);
    expect(roughness(cam, 120)).toBeLessThan(roughness(feet, 120) * 0.2);
  });

  it('stays close on a steady slope, up or down', () => {
    for (const slope of [-0.3, 0.3]) {
      const { cam, feet } = walk((i) => 10 + slope * i * 5 * DT, 240);
      const settled = cam[0] - feet[0];
      expect(Math.abs(cam[239] - feet[239] - settled), `slope ${slope}`).toBeLessThan(0.35);
    }
  });

  it('never trails a long fall by more than the lead it is allowed', () => {
    // 20 m/s straight down for a second.
    const { cam, feet } = walk((i) => 100 - 20 * i * DT, 60);
    const settled = cam[0] - feet[0];
    // (Walking forward, the body is a little ahead of the pivot, which asks for a few cm more rise.)
    expect(cam[59] - feet[59] - settled).toBeLessThan(CAM.dropMaxLead + 0.06);
    expect(cam[59] - feet[59] - settled).toBeGreaterThan(0);
  });

  it('still keeps the centre of the screen off the player through a jump', () => {
    // Up at 6 m/s: the pivot may trail, but never so far that the aim ray meets the head.
    const rig = new CameraRig(new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 500));
    const feet = new THREE.Vector3(0, 0, 0);
    rig.snap(feet, 0);
    for (let i = 0; i < 40; i++) {
      feet.y = 6 * i * DT;
      rig.occluders = [{ x: 0, z: 0, yaw: 0, halfWidth: PLAYER_BODY.radius, halfLength: PLAYER_BODY.radius, top: feet.y + CAM.footTop }];
      rig.update(DT, feet, open, false);
      const ray = rig.aimRay()!;
      // The ray's height where it passes over the player's middle.
      const s = Math.hypot(ray.from.x, ray.from.z) / Math.hypot(ray.dir.x, ray.dir.z);
      expect(ray.from.y + ray.dir.y * s - (feet.y + CAM.footTop), `frame ${i}`).toBeGreaterThan(0);
    }
  });
});

/** QA OW-004: the Deep Seam floor is at y −6; the camera used to be held at y 0.3, 6 m above the player. */
describe('the camera keeps its offset below y 0', () => {
  it('sits as far above feet at y −6 as above feet at y 10', () => {
    const high = walk(() => 10, 60);
    const low = walk(() => -6, 60);
    expect(low.cam[59] - low.feet[59]).toBeCloseTo(high.cam[59] - high.feet[59], 3);
  });

  it('casts the aim ray from there too', () => {
    const rays = [10, -6].map((y) => {
      const rig = new CameraRig(new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 500));
      const feet = new THREE.Vector3(0, y, 0);
      rig.snap(feet, 0);
      for (let i = 0; i < 60; i++) rig.update(DT, feet, open, false);
      return rig.aimRay()!.from.y - y;
    });
    expect(rays[1]).toBeCloseTo(rays[0], 3);
  });
});

describe('the camera rides a long climb or fall without shaking (Jetpack)', () => {
  /**
   * Feet moving at `speed` m/s for `seconds`, the rig stepped at the frame lengths `dts` cycles
   * through. Returns the camera's height over the feet on each frame after the first second: on a
   * steady climb or fall that gap must settle and stay put, not jitter frame to frame.
   */
  function gaps(speed: number, dts: readonly number[], seconds = 3): number[] {
    const rig = new CameraRig(new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 500));
    const feet = new THREE.Vector3(0, 200, 0);
    rig.snap(feet, 0);
    for (let i = 0; i < 30; i++) rig.update(DT, feet, open, false);
    const out: number[] = [];
    let t = 0;
    for (let i = 0; t < seconds; i++) {
      const dt = dts[i % dts.length];
      t += dt;
      feet.y += speed * dt;
      rig.occluders = [{ x: 0, z: 0, yaw: 0, halfWidth: PLAYER_BODY.radius, halfLength: PLAYER_BODY.radius, top: feet.y + CAM.footTop }];
      rig.update(dt, feet, open, false);
      if (t > 1) out.push(rig.camera.position.y - feet.y);
    }
    return out;
  }

  /** Shake: the gap changing direction from one frame to the next, or jumping in one frame (m). */
  function shake(g: number[]): { reversals: number; worstStep: number } {
    let reversals = 0, worstStep = 0;
    for (let i = 1; i < g.length; i++) {
      const step = g[i] - g[i - 1];
      worstStep = Math.max(worstStep, Math.abs(step));
      if (i > 1) {
        const before = g[i - 1] - g[i - 2];
        if (Math.abs(step) > 1e-3 && Math.abs(before) > 1e-3 && Math.sign(step) !== Math.sign(before)) reversals++;
      }
    }
    return { reversals, worstStep };
  }
  const rates: [string, number[]][] = [
    ['60 fps', [1 / 60]],
    ['30 fps', [1 / 30]],
    ['uneven frames', [1 / 60, 1 / 20, 1 / 45, 1 / 15]],
  ];

  for (const [name, dts] of rates) {
    for (const speed of [7.5, -32, -40]) {
      it(`${speed > 0 ? 'up' : 'down'} at ${Math.abs(speed)} m/s, ${name}`, () => {
        const s = shake(gaps(speed, dts));
        expect(s.reversals).toBe(0);
        expect(s.worstStep).toBeLessThan(0.01);
      });
    }
  }
});

describe('flying the Jetpack, the camera holds the aim', () => {
  /** Climb at 7.5 m/s for a second, then slow to a hover under gravity (as the sim does), at uneven frame lengths. */
  function climbThenHover(jetFlight: boolean): { gaps: number[]; steps: number[]; clearOfHead: boolean } {
    const rig = new CameraRig(new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 500));
    const feet = new THREE.Vector3(0, 100, 0);
    rig.snap(feet, 0);
    for (let i = 0; i < 30; i++) rig.update(DT, feet, open, false);
    rig.jetFlight = jetFlight;
    const dts = [1 / 60, 1 / 30, 1 / 45, 1 / 60, 1 / 20];
    const gaps: number[] = [];
    /** How fast the gap changes on each frame (m/s). */
    const steps: number[] = [];
    let clearOfHead = true;
    let t = 0, vy = 7.5;
    for (let i = 0; t < 2; i++) {
      const dt = dts[i % dts.length];
      t += dt;
      if (t > 1) vy = Math.max(0, vy - MOVE.gravity * dt);
      feet.y += vy * dt;
      rig.occluders = [{ x: 0, z: 0, yaw: 0, halfWidth: PLAYER_BODY.radius, halfLength: PLAYER_BODY.radius, top: feet.y + CAM.footTop }];
      rig.update(dt, feet, open, false);
      if (t > 0.3) {
        gaps.push(rig.camera.position.y - feet.y);
        if (gaps.length > 1) steps.push(Math.abs(gaps[gaps.length - 1] - gaps[gaps.length - 2]) / dt);
      }
      const ray = rig.aimRay()!;
      const s = Math.hypot(ray.from.x, ray.from.z) / Math.hypot(ray.dir.x, ray.dir.z);
      // (The take-off itself is a jump, with the jump's camera: measured from a moment into the climb.)
      if (t > 0.3 && ray.from.y + ray.dir.y * s <= feet.y + CAM.footTop) clearOfHead = false;
    }
    return { gaps, steps, clearOfHead };
  }

  it('keeps the camera close through the climb and into the hover, so the crosshair stays put on the body', () => {
    const air = climbThenHover(true);
    const ground = climbThenHover(false);
    const range = (g: number[]) => Math.max(...g) - Math.min(...g);
    expect(range(air.gaps)).toBeLessThan(0.25);
    expect(range(air.gaps)).toBeLessThan(range(ground.gaps) * 0.6);
  });

  it('never steps or shakes, and the centre of the screen stays off the player', () => {
    const air = climbThenHover(true);
    // The gap eases (well under a metre a second), never steps; and no faster than on the ground's follow.
    expect(Math.max(...air.steps)).toBeLessThan(1);
    expect(Math.max(...air.steps)).toBeLessThanOrEqual(Math.max(...climbThenHover(false).steps) * 1.5);
    expect(air.clearOfHead).toBe(true);
  });
});
