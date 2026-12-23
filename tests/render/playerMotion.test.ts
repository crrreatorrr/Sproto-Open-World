import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Animator, type LocomotionPose } from '../../src/render/anim/Animator';
import { MOVE } from '../../src/content/tuning';

function rig() {
  const root = new THREE.Group();
  const hips = new THREE.Bone(),
    chest = new THREE.Bone();
  hips.name = 'Hips';
  chest.name = 'Spine';
  root.add(hips);
  hips.add(chest);
  const clips = Object.entries({
    idle: 1,
    walk: 0.78,
    run: 0.56,
    run_back: 0.5,
    strafe_l: 0.4,
    strafe_r: 0.4,
    jump: 0.8,
    aim: 0.5,
    hold: 0.5,
    cast: 1,
    slide: 0.5,
    dash: 0.23,
  }).map(
    ([name, seconds]) =>
      new THREE.AnimationClip(
        name,
        seconds,
        [hips, chest].map((b) => new THREE.VectorKeyframeTrack(b.name + '.position', [0, seconds], [0, 0, 0, 1, 0, 0])),
      ),
  );
  const animator = new Animator(root, clips);
  const move = (speed: number, extra: Partial<LocomotionPose> = {}) =>
    animator.locomotion({ grounded: true, verticalSpeed: 0, speed, sprinting: false, ...extra });
  return { animator, move, hips, chest };
}

describe('playable character motion', () => {
  it('uses walk and run at authored speed, with hysteresis on a partial stick', () => {
    const { animator, move } = rig();
    move(1.8);
    expect(animator.locomotionPhase()).toMatchObject({ clip: 'walk', rate: 1 });
    move(2.7);
    expect(animator.currentClip).toBe('walk');
    move(MOVE.runSpeed);
    expect(animator.locomotionPhase()).toMatchObject({ clip: 'run', rate: 1 });
    move(2.7);
    expect(animator.currentClip).toBe('run');
    move(MOVE.sprintSpeed, { sprinting: true, strafe: { x: 1, z: 0 } });
    expect(animator.locomotionPhase()?.rate).toBeCloseTo(1.5);
    move(0);
    expect(animator.currentClip).toBe('idle');
  });

  it('matches a slow diagonal strafe while keeping the chest facing forward', () => {
    const { animator, move, hips, chest } = rig();
    const expected = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(0.3, 0.4));
    for (let i = 0; i < 100; i++) {
      move(0.5, { strafe: { x: 0.4, z: 0.3 } });
      animator.update(1 / 60);
    }
    expect(animator.currentClip).toBe('strafe_r');
    expect(animator.locomotionPhase()?.rate).toBeCloseTo(0.5 / MOVE.runSpeed);
    expect(hips.quaternion.angleTo(expected)).toBeLessThan(1e-5);
    expect(chest.getWorldQuaternion(new THREE.Quaternion()).angleTo(new THREE.Quaternion())).toBeLessThan(1e-5);
    move(0);
    animator.update(1 / 60);
    expect(hips.quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-5);
  });

  it('leans into a carried run, releases through the aim fade and never accumulates pitch', () => {
    const { animator, move, chest } = rig();
    move(MOVE.runSpeed);
    animator.upper('hold', 0, 0.1);
    for (let i = 0; i < 60; i++) animator.update(1 / 60);
    expect(chest.rotation.x).toBeCloseTo(0.22);
    animator.upper('aim', 0, 0.1);
    animator.update(0.05);
    expect(chest.rotation.x).toBeCloseTo(0.11);
    animator.update(0.1);
    expect(chest.rotation.x).toBeCloseTo(0);
    animator.upper('hold', 0, 0.1);
    move(MOVE.runSpeed, { strafe: { x: -MOVE.runSpeed, z: 0 } });
    animator.update(0.2);
    expect(chest.rotation.x).toBeCloseTo(0.125);
    move(0);
    animator.update(0.2);
    expect(chest.rotation.x).toBeCloseTo(0);
  });

  it('keeps the planted foot through turns, overlay changes and different stride lengths', () => {
    const { animator, move } = rig();
    move(1.8);
    animator.update(0.29);
    const phase = animator.locomotionPhase()!.phase;
    move(5.2);
    expect(animator.locomotionPhase()?.phase).toBeCloseTo(phase);
    animator.upper('aim', 0);
    move(4, { strafe: { x: -4, z: 0 } });
    expect(animator.currentClip).toBe('strafe_l');
    move(4, { strafe: { x: -3, z: 3.1 } });
    expect(animator.currentClip).toBe('strafe_l');
    animator.upper('cast', 0.1);
    move(4, { strafe: { x: 0, z: -4 } });
    expect(animator.currentClip).toBe('run_back');
    animator.upperOff();
    expect(animator.locomotionPhase()?.phase).toBeCloseTo(phase);
  });

  it('holds a long fall before the impact frames and resumes sooner on a moving landing', () => {
    const { animator, move, hips } = rig();
    move(0, { grounded: false });
    animator.update(0.1);
    expect(hips.position.x).toBeCloseTo(0.375);
    move(0, { grounded: false, verticalSpeed: -20 });
    animator.update(1);
    expect(hips.position.x).toBeCloseTo(0.75);
    move(0, { landedTicks: 5 });
    animator.update(0);
    expect(hips.position.x).toBeGreaterThan(0.8);
    move(5, { landedTicks: 6 });
    expect(animator.currentClip).toBe('run');
  });

  it('hands off between an evasion, a shot and free locomotion without clamping the legs', () => {
    const { animator, move, chest } = rig();
    animator.scrub('slide', 0.3);
    animator.update(0.3);
    animator.loop('dash');
    animator.update(0.2);
    animator.upper('aim', 0.25);
    move(5.2);
    animator.update(0.2);
    expect(chest.position.x).toBeCloseTo(0.5);
    expect(animator.locomotionPhase()?.phase).toBeCloseTo(0.2 / 0.56);
    animator.playOnce('cast');
    move(0);
    expect(animator.currentClip).toBe('cast');
    animator.update(1.1);
    move(0);
    expect(animator.currentClip).toBe('idle');
  });
});
