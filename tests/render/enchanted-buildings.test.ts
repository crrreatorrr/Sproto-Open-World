import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EMITTERS } from '../../src/audio/world/emitters';
import { propProfile } from '../../src/content/world/propSolids';
import type { RegionManifest } from '../../src/content/world/format';
import { LATE_OBJECT_MODELS } from '../../src/render/views/lateViewModels';

const read = (path: string) => JSON.parse(fs.readFileSync(path, 'utf8'));
const kit = Object.keys(read('art/source/env/enchanted/props.json'));
const world = (region: string): RegionManifest => read(`public/world/${region}/region.json`);

describe('regional architecture', () => {
  it('loads each regional building through a unique world key, with both distance levels', () => {
    const keys = new Map<string, string>();
    const buildings = new Set<string>();
    for (const region of ['sproutvale', 'town', 'mountains', 'waterfalls', 'river', 'zen', 'pacha', 'rootdeep']) {
      for (const [key, prop] of Object.entries(world(region).props)) {
        const name = prop.path.split('/').pop()!.replace(/\.glb$/, '');
        // RegionManifest keeps the first model it sees for a shared key.
        if (kit.includes(name) || (keys.has(key) && kit.includes(keys.get(key)!))) {
          expect(keys.get(key) ?? name, key).toBe(name);
          expect(name.startsWith('sprout_'), key).toBe(region === 'sproutvale');
          expect(!!prop.detailAfterPlay, key).toBe(region === 'sproutvale');
          expect(prop.lod1Path).toBe(`models/props/${name}-lod1.glb`);
          buildings.add(name);
        }
        keys.set(key, name);
      }
    }
    expect([...buildings].sort()).toEqual(kit.filter(k => k !== 'rootdeep_dreamgate').sort());
    expect(LATE_OBJECT_MODELS.has('bld_dreamgate')).toBe(true);
  });

  it('leaves the gaps between the eight Palace Green pillars clear above the rim', () => {
    const spring = world('sproutvale').props.fountain;
    expect(spring.path).toBe('models/props/sprout_fountain.glb');
    const shapes = propProfile(spring)!;
    const blocked = (r: number, angle: number, height: number) => shapes.some(s =>
      s.kind === 'cylinder' && Math.abs(height - s.pos[1]) < s.height / 2 &&
      Math.hypot(r * Math.sin(angle) - s.pos[0], r * Math.cos(angle) - s.pos[2]) < s.radius,
    );
    for (let i = 0; i < 8; i++) {
      const at = i * Math.PI / 4;
      expect(blocked(2.96, at + Math.PI / 8, 3)).toBe(true);
      expect(blocked(2.96, at, 3)).toBe(false);
      expect(blocked(4.5, at, 1.28)).toBe(true);
      expect(blocked(5.4, at, 0.1)).toBe(false);
    }
  });

  it('keeps Mistwatch’s pool solid and the spaces between its three forks open', () => {
    const region = world('waterfalls');
    const key = 'wf_oculus_fountain';
    const placements = region.cells.flatMap(c => read('public/' + c.json).props[key] ?? []);
    expect(placements).toHaveLength(5);
    expect(EMITTERS[key].sound).toBe('amb_em_fountain');
    const profile = propProfile(region.props[key])!;
    const feet = profile.filter(s => s.kind === 'cylinder' && Math.abs(s.pos[1] - 1.7) < s.height / 2);
    expect(feet).toHaveLength(3);
    for (const s of feet) {
      expect(Math.hypot(s.pos[0], s.pos[2])).toBeCloseTo(1.57);
      expect(s.kind === 'cylinder' && s.radius < 0.6).toBe(true);
    }
    expect(profile.filter(s => s.kind === 'box' && Math.abs(s.tilt ?? 0) > 0.9)).toHaveLength(6);
    expect(profile.some(s => s.kind === 'cylinder' && s.radius === 3.8 && s.height === 0.92)).toBe(true);
  });

  it('keeps both levels available without a greybox override', () => {
    const paint = (file: string) => fs.readFileSync('art/tools/env/enchanted/' + file + '.jpg');
    const orchard = paint('orchard'), regional = paint('gouache');
    const env = read('art/source/env/ENV_PROPS.json').props;
    const grey = read('art/source/greybox/GREYBOX_PROPS.json').props;
    for (const name of kit) {
      expect(env[name]?.kit, name).toBe('enchanted');
      expect(grey[name], name).toBeUndefined();
      for (const suffix of ['', '-lod1']) {
        const file = `public/assets/models/props/${name}${suffix}.glb`;
        const data = fs.readFileSync(file);
        const doc = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
        expect(doc.asset.version, file).toBe('2.0');
        if (/(fountain|well)$/.test(name)) {
          const index = doc.materials.findIndex((m: { name: string }) => m.name === 'fx_water_spring');
          if (name === 'rootdeep_fountain' && !suffix) {
            const glaze = doc.materials.findIndex((m: { name: string }) => m.name === 'spore_glow');
            expect(glaze).toBeGreaterThanOrEqual(0);
            const texture = doc.materials[glaze].pbrMetallicRoughness.baseColorTexture.index;
            const view = doc.bufferViews[doc.images[doc.textures[texture].source].bufferView];
            const start = 28 + data.readUInt32LE(12) + (view.byteOffset ?? 0);
            expect(data.subarray(start, start + view.byteLength).equals(paint('spore_glaze'))).toBe(true);
            const shell = doc.meshes[0].primitives.find((part: { material: number }) => part.material === glaze);
            expect(shell?.attributes.TEXCOORD_0).toBeDefined();
          }
          if (suffix) expect(index, file).toBe(-1);
          else {
            const water = doc.meshes[0].primitives.find((part: { material: number }) => part.material === index);
            expect(water?.attributes.TEXCOORD_0, file).toBeDefined();
          }
        }
        if (!suffix) {
          // All near buildings batch with the same atlas, including its UV transform.
          const sprout = name.startsWith('sprout_');
          const atlas = sprout ? orchard : regional;
          const material = doc.materials.findIndex((m: { name: string }) => m.name === (sprout ? 'sprout_gouache' : 'regional_gouache'));
          expect(material, name).toBeGreaterThanOrEqual(0);
          expect(doc.materials[material].pbrMetallicRoughness.baseColorTexture).toEqual({ index: 0 });
          const view = doc.bufferViews[doc.images[doc.textures[0].source].bufferView];
          const start = 28 + data.readUInt32LE(12) + (view.byteOffset ?? 0);
          expect(data.subarray(start, start + view.byteLength).equals(atlas), name).toBe(true);
          for (const part of doc.meshes[0].primitives) {
            if (part.material === material) expect(part.attributes.TEXCOORD_0, name).toBeDefined();
          }
        } else {
          expect(doc.images, name).toBeUndefined();
        }
        for (const mesh of doc.meshes) for (const part of mesh.primitives) {
          expect(part.attributes.COLOR_0, file).toBeDefined();
        }
      }
    }
  });
});
