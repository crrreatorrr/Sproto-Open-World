import * as THREE from 'three';
import { TICK_HZ } from '../../content/tuning';
import { END, ROPE_Z, wellPose } from '../WellRig';
import { waterHit } from './look';

/**
 * The moment the well's bucket meets the water. The bucket's motion is all WellRig's (`wellPose`): this
 * only reads from it when, and how fast, the bucket goes in, and tells the water.
 */

/** The bucket's foot hangs at 1.071 m in the model, and the water stands at 0.897. */
const WATER = 0.897;
const TOUCH = 1.071 - WATER;

/** The first tick with the foot in the water, from the start of a use. */
export const HIT = ((): number => {
  for (let i = 1; i < END * TICK_HZ; i++) if (wellPose(i / TICK_HZ).drop >= TOUCH) return i;
  return Infinity;
})();
const SPEED = HIT === Infinity ? 0 : (wellPose(HIT / TICK_HZ).drop - wellPose((HIT - 1) / TICK_HZ).drop) * TICK_HZ;

const at = new THREE.Vector3();

/** The well went from tick `was` to `now`. One that is found half-way (the player came back to it) makes no splash. */
export function splashBucket(was: number, now: number, well: THREE.Object3D): void {
  if (was >= HIT || now < HIT || now - was > 6) return;
  const scale = well.scale.x;
  at.set(0, WATER, ROPE_Z).multiplyScalar(scale).applyQuaternion(well.quaternion).add(well.position);
  waterHit.splash?.(at.x, at.y, at.z, Math.min(1, SPEED * scale * 0.75));
}
