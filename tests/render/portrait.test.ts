import { MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CROWD_TYPES } from '../../src/content/world/crowds';
import { MODELS } from '../../src/assets/manifest';
import { bindPortrait, isPortrait, portraitSeed, posePortrait } from '../../src/render/fx/portrait';
import layout from '../../src/render/fx/portraitLayout.json';

describe('illustrated expressions', () => {
  it('covers the 27 matching face maps and no other models', () => {
    expect(Object.keys(MODELS).filter(isPortrait)).toHaveLength(18);
    expect(CROWD_TYPES.filter(t => isPortrait('crowd_' + t))).toEqual(CROWD_TYPES.filter(t => t !== 'lanternSpirit'));
    expect(Object.keys(layout)).toHaveLength(27);
    for (const name of ['npc_nobu', 'npc_talking_mushrooms', 'npc_child', 'crowd_honey_pepe', 'sheep']) {
      expect(isPortrait(name)).toBe(false);
    }
  });

  it('every character closes both lids briefly, releases them and has time to rest', () => {
    const pose = new Vector3();
    for (const id of Object.keys(layout)) {
      const seed = portraitSeed(id);
      let closed = 0, rest = 0, smile = 0, brow = 0, bad = false;
      for (let frame = 0; frame < 20 * 60; frame++) {
        posePortrait(pose, frame / 60, seed);
        if (pose.x > .98) closed++;
        if (!pose.lengthSq()) rest++;
        if (pose.y > .9) smile++;
        if (pose.z > .9) brow++;
        if (!pose.toArray().every(n => n >= 0 && n <= 1)) bad = true;
      }
      expect(bad, id).toBe(false);
      expect(closed, id).toBeGreaterThan(4);
      expect(closed, id).toBeLessThan(35);
      expect(rest, id).toBeGreaterThan(500);
      expect(Math.min(smile, brow), id).toBeGreaterThan(5);
    }
  });

  it('lets a dialogue portrait and world instance share a program without sharing expression weights', () => {
    const a = new MeshStandardMaterial(), b = a.clone();
    const first = bindPortrait(a, 'npc_miss_quill');
    const second = bindPortrait(b, 'npc_miss_quill');
    first.set(1, .5, 0);
    expect(second.lengthSq()).toBe(0);
    expect(a.customProgramCacheKey()).toEqual(b.customProgramCacheKey());
    a.dispose();
    b.dispose();
  });
});
