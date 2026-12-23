import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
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
          expect(region, key).not.toBe('sproutvale');
          expect(prop.lod1Path).toBe(`models/props/${name}-lod1.glb`);
          buildings.add(name);
        }
        keys.set(key, name);
      }
    }
    expect([...buildings].sort()).toEqual(kit.filter(k => k !== 'rootdeep_dreamgate').sort());
    expect(LATE_OBJECT_MODELS.has('bld_dreamgate')).toBe(true);
  });

  it('keeps both levels available without a greybox override', () => {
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
        for (const mesh of doc.meshes) for (const part of mesh.primitives) {
          expect(part.attributes.COLOR_0, file).toBeDefined();
        }
      }
    }
  });
});
