import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import type { AssetLoader } from '../../src/assets/AssetLoader';
import { NpcView } from '../../src/render/views/RpgViews';
import { NPCS } from '../../src/content/npcs';
import { KCC, PLAYER_BODY } from '../../src/content/tuning';
import type { Entity } from '../../src/sim/entity';

afterEach(() => { vi.unstubAllGlobals(); });

it.each(['nobu', 'nobu_pass'])('%s greets a nearby visitor, tracks them, then settles and can greet again', async id => {
  const ctx = {
    measureText: () => ({ width: 80 }), beginPath() {}, roundRect() {}, fill() {}, fillText() {},
    createRadialGradient: () => ({ addColorStop() {} }), fillRect() {},
  };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  // A ramp in place of the tail measures the real mixer's blend and playback time.
  const root = new THREE.Group();
  const clip = (name: string, values: number[]) => new THREE.AnimationClip(name, 6, [
    new THREE.NumberKeyframeTrack('.position[y]', [0, 6], values),
  ]);
  const assets = { instance: async () => ({
    real: true, root, clips: [clip('idle', [0, 0]), clip('greet', [1, 7])], dispose() {},
  }) };
  const pos = { x: 10, y: 2, z: 20 };
  const e = { view: { model: 'npc_nobu' }, npc: { id }, tf: { pos, prevPos: pos, yaw: 0, prevYaw: 0 } } as unknown as Entity;
  const me = { tf: { pos: { ...pos } } } as Entity;
  const view = new NpcView(e, assets as unknown as AssetLoader);
  const step = (x: number, n: number, height = 0) => {
    me.tf.pos.x = pos.x + x;
    me.tf.pos.y = pos.y + height;
    for (let i = 0; i < n; i++) {
      view.update(e, 1, 1/60);
      view.greet(e, me, 1/60);
    }
  };
  try {
    await Promise.resolve();
    // With the player at the capsule boundary, keep the furthest point
    // of the greeting muzzle clear of the front of the robe.
    const body = NPCS[id].body;
    const separation = body.radius + PLAYER_BODY.radius + KCC.offset;
    const robeDepth = 0.24;
    const noseReach = 0.78 + root.position.z;
    const clearance = separation - robeDepth - noseReach;
    expect(clearance).toBeGreaterThan(0.02);
    expect(body.height / 2 - body.radius).toBeGreaterThanOrEqual(0.01);
    step(5, 60);
    step(1, 30, 6);
    expect(root.position.y).toBe(0);
    step(4, 7);
    expect(root.position.y).toBeGreaterThan(0);
    expect(root.position.y).toBeLessThan(1);
    step(5, 66);
    expect(root.position.y).toBeCloseTo(2.2);
    expect(view.root.rotation.y).toBeCloseTo(Math.PI / 2, 2);
    step(0, 5);
    expect(view.root.rotation.y).toBeCloseTo(Math.PI / 2, 2);
    step(-3, 75);
    expect(Math.sin(view.root.rotation.y)).toBeCloseTo(-1);
    expect(root.position.y).toBeGreaterThan(3);
    step(7, 160);
    expect(root.position.y).toBeCloseTo(0);
    expect(view.root.rotation.y).toBeCloseTo(0);
    step(3, 31);
    expect(root.position.y).toBeCloseTo(1.5);
    expect(e.tf.yaw).toBe(0);
    expect(e.tf.pos).toEqual({ x: 10, y: 2, z: 20 });
  } finally {
    view.dispose();
  }
});
