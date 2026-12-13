import { describe, expect, it } from 'vitest';
import { CAM, landingJolt } from '../../src/camera/CameraRig';
import { DT, MOVE } from '../../src/content/tuning';

/**
 * CAM-14: every ordinary jump landing shook the camera and rumbled the pad (App shook for any
 * landing faster than 6 m/s, and a plain jump lands at about 8). Only a real drop jolts.
 */

/** How fast the sim's body lands after falling `drop` m from rest: stepped as locomotion steps it. */
function landingSpeed(drop: number): number {
  let y = drop, vy = 0;
  while (y > 0) {
    vy = Math.max(-MOVE.maxFall, vy - MOVE.gravity * DT);
    y += vy * DT;
  }
  return -vy;
}

describe('the landing jolt', () => {
  it('leaves a plain jump alone, on flat ground and off a kerb', () => {
    expect(landingJolt(landingSpeed(MOVE.jumpHeight))).toBeNull();
    expect(landingJolt(landingSpeed(MOVE.jumpHeight + 0.3))).toBeNull();
    expect(landingJolt(landingSpeed(1.9))).toBeNull();
  });

  it('comes on for a fall from more than about 2 m, harder the further the fall', () => {
    const two = landingJolt(landingSpeed(CAM.landJoltDrop + 0.2));
    const six = landingJolt(landingSpeed(6));
    expect(two).not.toBeNull();
    expect(six).not.toBeNull();
    expect(two!).toBeGreaterThanOrEqual(0);
    expect(six!).toBeGreaterThan(two!);
    expect(six!).toBeLessThanOrEqual(1);
  });
});
