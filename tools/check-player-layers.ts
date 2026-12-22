// Exercise the same root pinning, leg/torso mixer and aiming correction as the game.
// Run with npx vite-node tools/check-player-layers.ts after rebuilding the four bodies.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import { Animator } from '../src/render/anim/Animator';
import { squareGun } from '../src/render/anim/gunPose';
import { loadPlayerRig } from './loadPlayerRig';

const aimed = new Set(['aim', 'shoot', 'aim_1h', 'shoot_1h', 'dual', 'dual_shoot_r', 'dual_shoot_l']);
const gaits = ['walk', 'run', 'run_back', 'strafe_l', 'strafe_r'];
for (const body of ['player', 'soldier', 'pepe_player', 'pepe_warrior']) {
  const { template, clips } = await loadPlayerRig(body);
  const animator = new Animator(template, clips);
  const socket = template.getObjectByName('socket_weapon')!;
  const overlays = clips.filter((c) => /^(aim|shoot|hold|reload|dual|cast)/.test(c.name));
  assert.equal(overlays.length, 16);
  let frames = 0,
    maxYaw = 0;
  const frame = () => {
    animator.update(1 / 60);
    squareGun(template, animator.upperClip);
    template.updateMatrixWorld(true);
    template.traverse((o) => {
      assert(o.matrixWorld.elements.every(Number.isFinite), o.name);
      assert(Math.abs(o.quaternion.length() - 1) < 0.002, o.name);
    });
    frames++;
  };
  for (const clip of gaits) {
    const speed = clip === 'walk' ? 1.8 : 5.2;
    const strafe =
      clip === 'run_back'
        ? { x: 0, z: -1 }
        : clip.startsWith('strafe')
          ? { x: clip === 'strafe_l' ? -1 : 1, z: 0 }
          : undefined;
    for (const { name, duration } of overlays) {
      for (let i = 0; i < 38; i++) {
        const before = animator.locomotionPhase()?.phase;
        if (i < 27) animator.upper(name, (i / 26) * duration);
        else animator.upperOff();
        animator.locomotion({ grounded: true, speed, verticalSpeed: 0, sprinting: false, strafe });
        assert.equal(animator.currentClip, clip);
        assert.equal(animator.upperClip, i < 27 ? name : null);
        if (before !== undefined) assert(Math.abs(before - animator.locomotionPhase()!.phase) < 1e-5);
        frame();
        if (i > 6 && i < 27 && aimed.has(name)) {
          const dir = socket.getWorldDirection(new THREE.Vector3());
          maxYaw = Math.max(maxYaw, Math.abs(Math.atan2(dir.x, dir.z)));
        }
      }
    }
  }
  for (const speed of [0, 1.8, 5.2, 7.8]) {
    for (let i = 0; i < 120; i++) {
      const airborne = i < 90;
      animator.locomotion({
        grounded: !airborne,
        speed,
        verticalSpeed: airborne ? 9 - i * 0.37 : 0,
        landedTicks: airborne ? 0 : i - 89,
        sprinting: speed > 6,
      });
      if (airborne) assert.equal(animator.currentClip, 'jump');
      frame();
    }
    assert.notEqual(animator.currentClip, 'jump');
  }
  console.log({ body, combinations: gaits.length * overlays.length, frames, maxYawDeg: (maxYaw * 180) / Math.PI });
  assert(maxYaw < 0.002, body + ' aim drift');
  animator.dispose();
}
