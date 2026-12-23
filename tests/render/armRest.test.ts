import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ArmRest, reachArm, type ArmBones } from '../../src/render/anim/gunPose';

/** An arm held out by a clip that stands still, as a gun is held. */
function holding() {
  const body = new THREE.Group(), upper = new THREE.Bone(), lower = new THREE.Bone(), hand = new THREE.Bone();
  Object.assign(upper, { name: 'upper' });
  Object.assign(lower, { name: 'lower' });
  body.add(upper.add(lower.add(hand)));
  lower.position.y = hand.position.y = 0.3;
  const pose = (x: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), x).toArray();
  const track = (name: string, x: number) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, [0, 1], [...pose(x), ...pose(x)]);
  const mixer = new THREE.AnimationMixer(body);
  mixer.clipAction(new THREE.AnimationClip('hold', 1, [track('upper', 0.9), track('lower', 0.7)])).play();
  mixer.update(0);
  const arm: ArmBones = { upper, lower, hand }, up = new THREE.Vector3(0.4, 5, 1);
  return { mixer, arm, palm: () => hand.getWorldPosition(new THREE.Vector3()), reach: (w: number) => reachArm(arm, up, w) };
}

describe('an arm that reaches for something', () => {
  it('goes back to holding the gun afterwards, though the clip stands still', () => {
    const { mixer, arm, palm, reach } = holding(), rest = new ArmRest(), held = palm();
    for (let i = 0; i < 60; i++) {
      rest.restore();
      mixer.update(1 / 60);
      // Out, and back in: the last few frames ask for no reach at all.
      const weight = Math.sin(Math.min(1, i / 50) * Math.PI);
      if (weight < 0.01) continue;
      rest.keep(arm);
      reach(weight);
      if (i === 25) expect(palm().distanceTo(held)).toBeGreaterThan(0.2);
    }
    expect(palm().distanceTo(held)).toBeLessThan(1e-3);
  });

  it('keeps the clip’s pose, not another reach’s, when two bend it in one frame', () => {
    const { arm, palm, reach } = holding(), rest = new ArmRest(), held = palm();
    rest.keep(arm);
    reach(0.5);
    rest.keep(arm);
    reach(1);
    rest.restore();
    expect(palm().distanceTo(held)).toBeLessThan(1e-3);
  });
});
