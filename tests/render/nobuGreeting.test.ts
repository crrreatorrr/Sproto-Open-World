import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import type { AssetLoader } from '../../src/assets/AssetLoader';
import { NpcView } from '../../src/render/views/RpgViews';
import { NPCS } from '../../src/content/npcs';
import { KCC, PLAYER_BODY } from '../../src/content/tuning';
import { CELL_RES, cellOf } from '../../src/content/world/format';
import { SPROUTVALE_CONTENT } from '../../src/content/world/sproutvaleContent';
import { stand, tick1, village, VILLAGE_Y } from '../sim/m3Helpers';

afterEach(() => { vi.unstubAllGlobals(); });

it.each(['nobu', 'nobu_pass'])('%s greets a nearby visitor, tracks them, then settles and can greet again', async id => {
  const { w } = await village({ populate: false });
  const placed = SPROUTVALE_CONTENT.npcs.find(n => n.id === id)!;
  const [x, , z] = placed.pos;
  const [cx, cz] = cellOf(x, z);
  w.loadCell({ cx, cz, heights: new Float32Array(CELL_RES * CELL_RES).fill(VILLAGE_Y), shapes: [] });
  w.populateWorld({ npcs: [{ ...placed, pos: [x, VILLAGE_Y, z] }], shrines: [], chests: [], enemies: [], triggers: [] });
  const e = w.entities.find(n => n.npc?.id === id)!;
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
    real: true, root, clips: [clip('idle', [0, 0]), clip('greet', [1, 7]), clip('walk', [-1, -7])], dispose() {},
  }) };
  const view = new NpcView(e, assets as unknown as AssetLoader);
  const step = (offset: number, ticks: number) => {
    stand(w, e.tf.pos.x + offset, e.tf.pos.z);
    for (let i = 0; i < ticks; i++) {
      tick1(w);
      view.update(e, 1, 1/60);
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
    step(9, 60);
    expect(root.position.y).toBeLessThan(-1);
    const stopped = { ...e.tf.pos };
    step(4, 12);
    expect(root.position.y).toBeGreaterThan(-1);
    expect(root.position.y).toBeLessThan(1.2);
    step(5, 61);
    expect(root.position.y).toBeCloseTo(1 + 73 / 60);
    expect(view.root.rotation.y).toBeCloseTo(Math.PI / 2, 2);
    step(-3, 75);
    expect(Math.sin(view.root.rotation.y)).toBeCloseTo(-1);
    expect(root.position.y).toBeGreaterThan(3);
    expect(e.tf.pos).toEqual(stopped);
    step(9, 90);
    expect(root.position.y).toBeLessThan(-1);
    expect(Math.hypot(e.tf.pos.x - stopped.x, e.tf.pos.z - stopped.z)).toBeGreaterThan(0.5);
    step(3, 31);
    expect(root.position.y).toBeCloseTo(1 + 31 / 60);
  } finally {
    view.dispose();
    w.dispose();
  }
});
