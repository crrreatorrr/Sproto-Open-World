import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAM, CameraRig } from '../../src/camera/CameraRig';
import type { ReadonlySimView } from '../../src/sim/view';

const open = { sphereCast: () => null } as unknown as ReadonlySimView;
const RATES = [60, 120, 240];

function rigAt(feet: THREE.Vector3): CameraRig {
  const rig = new CameraRig(new THREE.PerspectiveCamera(CAM.fov, 16 / 9, 0.1, 500));
  rig.snap(feet, 0);
  return rig;
}

/**
 * CAM-06: stepping out of the sniper scope while looking steeply up or down snapped the pitch into
 * the third-person range in one frame (+1.4 to +0.65 is 43°): setCameraMode clamped it at once.
 */
describe('leaving the scope looking steeply up or down', () => {
  for (const [name, start, bound] of [['down', -1.12, CAM.minPitch], ['up', CAM.fpsMaxPitch, CAM.maxPitch]] as const) {
    it(`eases the view ${name} into range over about 0.2 s instead of snapping`, () => {
      for (const fps of RATES) {
        const dt = 1 / fps;
        const feet = new THREE.Vector3(0, 10, 0);
        const rig = rigAt(feet);
        rig.setCameraMode('ots');
        rig.setCameraMode('scope2');
        rig.pitch = start;
        for (let i = 0; i < fps / 2; i++) rig.update(dt, feet, open, false);
        expect(rig.pitch).toBeCloseTo(start, 6);
        const pitches: number[] = [rig.pitch];
        for (let i = 0; i < fps; i++) {
          // As the app does: the mode every frame, then the rig.
          rig.setCameraMode('ots');
          // The player still pushes the stick the way they were looking: it must not take the view further out.
          rig.rotatePad(0, name === 'down' ? 1 : -1, dt);
          rig.update(dt, feet, open, false);
          pitches.push(rig.pitch);
        }
        let worst = 0;
        for (let i = 1; i < pitches.length; i++) worst = Math.max(worst, Math.abs(pitches[i] - pitches[i - 1]));
        // It moved 0.37 or 0.75 rad in one frame. Now no more than a seventh of the way at 60 Hz.
        expect(worst, `${fps} Hz`).toBeLessThan(Math.abs(start - bound) * 0.15 * (60 / fps));
        // In range within a quarter of a second, and it stays there.
        const at = Math.round(0.3 * fps);
        expect(Math.abs(pitches[at] - bound), `${fps} Hz`).toBeLessThan(0.02);
        for (const p of pitches) expect(Math.sign(p - pitches[0]) * Math.sign(bound - start)).toBeGreaterThanOrEqual(0);
        expect(rig.pitch, `${fps} Hz`).toBeCloseTo(bound, 3);
      }
    });
  }

  it('a pitch already in range is left alone by the switch', () => {
    const feet = new THREE.Vector3(0, 10, 0);
    const rig = rigAt(feet);
    rig.setCameraMode('scope1');
    rig.pitch = 0.3;
    rig.setCameraMode('ots');
    expect(rig.pitch).toBe(0.3);
  });
});

/**
 * CAM-07: locked on, every frame the lock took the current pitch as its spring's place and pulled it
 * to the target's pitch, so the player's pitch input only fought the spring, and on release the view
 * sprang back to the target.
 */
describe('pitch input while locked on', () => {
  it('moves the view and keeps it there, within the lock range', () => {
    for (const fps of RATES) {
      const dt = 1 / fps;
      const feet = new THREE.Vector3(0, 10, 0);
      const rig = rigAt(feet);
      const enemy = new THREE.Vector3(0, 11, 6);
      for (let i = 0; i < fps; i++) rig.update(dt, feet, open, false, enemy);
      const settled = rig.pitch;
      // Stick up for half a second.
      for (let i = 0; i < fps / 2; i++) {
        rig.rotatePad(0, -0.5, dt);
        rig.update(dt, feet, open, false, enemy);
      }
      const held = rig.pitch;
      expect(held - settled, `${fps} Hz`).toBeGreaterThan(0.25);
      // Let go: the view stays where the player put it.
      for (let i = 0; i < fps; i++) rig.update(dt, feet, open, false, enemy);
      expect(Math.abs(rig.pitch - held), `${fps} Hz`).toBeLessThan(0.02);
      // Pushing on, it stops at the top of the lock range.
      for (let i = 0; i < fps * 2; i++) {
        rig.rotatePad(0, -1, dt);
        rig.update(dt, feet, open, false, enemy);
      }
      expect(rig.pitch, `${fps} Hz`).toBeLessThanOrEqual(CAM.lockMaxPitch + 1e-6);
      expect(rig.pitch, `${fps} Hz`).toBeGreaterThan(CAM.lockMaxPitch - 0.02);
      // The lock still turns the view as the target moves (the offset rides on its pitch).
      const before = rig.pitch;
      for (let i = 0; i < fps; i++) rig.update(dt, feet, open, false, new THREE.Vector3(0, 9.5, 6));
      expect(rig.pitch, `${fps} Hz`).toBeLessThan(before - 0.2);
    }
  });

  it('let go of the lock, the view keeps its pitch, and the next lock starts from the target again', () => {
    const fps = 60, dt = 1 / fps;
    const feet = new THREE.Vector3(0, 10, 0);
    const rig = rigAt(feet);
    const enemy = new THREE.Vector3(0, 11, 3);
    for (let i = 0; i < fps; i++) rig.update(dt, feet, open, false, enemy);
    const settled = rig.pitch;
    for (let i = 0; i < 30; i++) {
      rig.rotatePad(0, -0.5, dt);
      rig.update(dt, feet, open, false, enemy);
    }
    const held = rig.pitch;
    for (let i = 0; i < fps; i++) rig.update(dt, feet, open, false, null);
    expect(Math.abs(rig.pitch - held)).toBeLessThan(0.02);
    for (let i = 0; i < fps; i++) rig.update(dt, feet, open, false, enemy);
    expect(rig.pitch).toBeCloseTo(settled, 2);
  });
});
