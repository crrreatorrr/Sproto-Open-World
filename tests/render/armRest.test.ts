import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ArmRest, BodyTurn, reachArm, type ArmBones } from '../../src/render/anim/gunPose';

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

describe('the body turned to a throw', () => {
  const RATE = 14, DT = 1 / 60, deg = Math.PI / 180;
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

  it('goes on from where it was drawn when a blow turns the player about in one step', () => {
    const body = new BodyTurn(), aim = 170 * deg;
    for (let i = 0; i < 120; i++) body.step(0, aim, RATE, DT);
    let last = aim;
    // The sim faces the aim at once, and the throw is called off.
    for (let i = 0; i < 60; i++) {
      const drawn = aim + body.step(aim, 0, RATE, DT);
      expect(Math.abs(wrap(drawn - last))).toBeLessThan(5 * deg);
      last = drawn;
    }
    expect(Math.abs(wrap(last - aim))).toBeLessThan(0.5 * deg);
  });

  it('takes the short way round when the aim passes behind it', () => {
    const body = new BodyTurn();
    for (let i = 0; i < 120; i++) body.step(0, 150 * deg, RATE, DT);
    let last = body.step(0, 150 * deg, RATE, DT);
    for (let a = 151; a <= 210; a++) {
      const drawn = body.step(0, wrap(a * deg), RATE, DT);
      expect(Math.abs(wrap(drawn - last))).toBeLessThan(3 * deg);
      last = drawn;
    }
    expect(Math.abs(wrap(last - 210 * deg))).toBeLessThan(8 * deg);
  });

  it('does nothing for a player who throws nothing', () => {
    const body = new BodyTurn();
    for (let i = 0; i < 50; i++) expect(body.step(i * 0.7, 0, RATE, DT)).toBe(0);
  });
});
