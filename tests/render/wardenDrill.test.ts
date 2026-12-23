import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import type { AssetLoader } from '../../src/assets/AssetLoader';
import { WardenGaze } from '../../src/render/views/wardenGaze';
import { NpcView } from '../../src/render/views/RpgViews';
import type { Entity } from '../../src/sim/entity';

afterEach(() => { vi.unstubAllGlobals(); });

it.each(['rowan', 'alder'])('%s demonstrates once in profile after the lesson closes, then returns to idle', async (id) => {
  // Canvas drawing is only for the name tag. Let the real Animator drive a stand-in weapon.
  const ctx = {
    measureText: () => ({ width: 80 }), beginPath() {}, roundRect() {}, fill() {}, fillText() {},
    createRadialGradient: () => ({ addColorStop() {} }), fillRect() {},
  };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  const model = new THREE.Group();
  // As exported by Blender, local -Y looks forward and Z points up.
  const neck = new THREE.Bone();
  neck.name = 'mixamorigHead';
  neck.rotation.x = -Math.PI / 2;
  neck.position.y = 1.7;
  const rest = neck.quaternion.clone();
  model.add(neck);
  const looking = () => new THREE.Vector3(0, -1, 0).applyQuaternion(neck.quaternion).x;
  const clip = (name: string, height: number) => new THREE.AnimationClip(name, 1, [
    new THREE.NumberKeyframeTrack('.position[y]', [0, 1], [height, height]),
  ]);
  const assets = { instance: async () => ({ real: true, root: model, clips: [clip('idle', 0), clip('attack', 1), clip('walk', 0.5), clip('turnLeft', 0.2), clip('turnRight', 0.3)], dispose() {} }) };
  const pos = { x: 0, y: 0, z: 0 };
  const e = {
    view: { model: 'npc_' + id }, npc: { id, walk: { face: 0 } },
    tf: { pos, prevPos: pos, yaw: 1, prevYaw: 1 },
  } as unknown as Entity;
  const me = { progress: {}, tf: { pos: { x: 0, y: 0, z: 2 } } } as Entity;
  const view = new NpcView(e, assets as unknown as AssetLoader);
  const frames = (n: number) => {
    for (let i = 0; i < n; i++) {
      view.update(e, 1, 1 / 60);
      view.demonstrate(e, me, 1 / 60, WardenGaze);
    }
  };
  try {
    await Promise.resolve();
    for (const sign of [1, -1]) {
      for (let j = 0; j < 30; j++) {
        e.tf.prevYaw = e.tf.yaw;
        e.tf.yaw += sign / 60;
        frames(1);
      }
      expect(model.position.y).toBeCloseTo(sign === 1 ? 0.2 : 0.3);
    }
    e.tf.yaw = e.tf.prevYaw = 0;
    for (let j = 0; j < 30; j++) {
      e.tf.prevPos = e.tf.pos;
      e.tf.pos = { ...pos, z: (j - 29) * 0.018 };
      frames(1);
    }
    expect(model.position.y).toBeCloseTo(0.5);
    e.tf.prevPos = e.tf.pos;
    me.tf.pos.x = 2;
    frames(60);
    expect(looking()).toBeGreaterThan(.55);
    expect(view.root.rotation.y).toBe(0);
    me.tf.pos.x = -2;
    frames(60);
    expect(looking()).toBeLessThan(-.55);
    me.tf.pos.z = 7;
    frames(130);
    expect(neck.quaternion.angleTo(rest)).toBeLessThan(.002);
    me.tf.pos.x = 0;
    me.tf.pos.z = -2;
    frames(60);
    expect(neck.quaternion.angleTo(rest)).toBeLessThan(.002);
    me.tf.pos.z = 2;
    e.tf.yaw = e.tf.prevYaw = 1;
    e.npc!.walk!.face = Math.PI / 2;
    me.progress!.dialogue = { npc: id, node: 'drill' };
    frames(30);
    expect(model.position.y).toBe(0);
    me.progress!.dialogue = null;
    frames(30);
    expect(model.position.y).toBe(0);
    e.tf.yaw = e.tf.prevYaw = e.npc!.walk!.face;
    frames(30);
    expect(model.position.y).toBeCloseTo(1);
    expect(neck.quaternion.angleTo(rest)).toBeLessThan(.002);
    expect(Math.abs(view.root.rotation.y)).toBeCloseTo(Math.PI / 2);
    expect(e.tf.yaw).toBe(Math.PI / 2);
    frames(60);
    expect(model.position.y).toBeCloseTo(0);
    expect(view.root.rotation.y).toBeCloseTo(Math.PI / 2);
  } finally {
    view.dispose();
  }
});
