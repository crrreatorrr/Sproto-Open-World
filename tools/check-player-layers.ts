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
  // Test travel between the cardinal clips with a raised weapon. Let the
  // initial turn settle, then track each planted ankle over a full cycle.
  const feet: THREE.Object3D[] = [];
  template.traverse((o) => {
    if (/Foot$/.test(o.name)) feet.push(o);
  });
  assert.equal(feet.length, 2);
  let worstSlip = 0;
  for (const speed of [0.75, 5.2]) {
    for (let i = 0; i < 8; i++) {
      const angle = ((i + 0.5) * Math.PI) / 4;
      const x = speed * Math.sin(angle),
        z = speed * Math.cos(angle);
      const samples: THREE.Vector3[][] = [];
      for (let k = 0; k < 300; k++) {
        animator.upper('aim', 0);
        animator.locomotion({ grounded: true, verticalSpeed: 0, speed, sprinting: false, strafe: { x, z } });
        frame();
        if (k < 30) continue;
        const aim = socket.getWorldDirection(new THREE.Vector3());
        assert(Math.abs(Math.atan2(aim.x, aim.z)) < 0.002, body + ' diagonal aim drift');
        samples.push(feet.map((f) => f.getWorldPosition(new THREE.Vector3())));
        const phase = animator.locomotionPhase()!;
        if (samples.length > (60 * animator.duration(phase.clip)) / phase.rate) break;
      }
      for (let foot = 0; foot < 2; foot++) {
        const low = Math.min(...samples.map((row) => row[foot].y));
        let slip = 0,
          count = 0;
        for (let k = 1; k < samples.length; k++) {
          const a = samples[k - 1][foot],
            b = samples[k][foot];
          if (Math.max(a.y, b.y) > low + 0.014) continue;
          slip += Math.hypot(60 * (b.x - a.x) - x, 60 * (b.z - a.z) + z);
          count++;
        }
        assert(count > 0);
        worstSlip = Math.max(worstSlip, slip / count);
      }
    }
  }
  console.log({ body, worstSlip });
  assert(worstSlip < 0.2, body + ' diagonal foot slip');
  animator.dispose();
}
