import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { REGIONS } from '../../src/content/world/regions';
import type { RegionManifest } from '../../src/content/world/format';
import { fadeMaterial } from '../../src/world/propFade';
import { patchTreeCanopy } from '../../src/world/treeCanopy';

const shared = { cam: { value: new THREE.Vector3() }, time: { value: 0 }, grain: { value: new THREE.Texture() } };

function compile(name: string) {
  const source = new THREE.MeshStandardMaterial({ name });
  patchTreeCanopy(source);
  const material = fadeMaterial(source, shared);
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const shader = { vertexShader, fragmentShader, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return { ...shader, key: material.customProgramCacheKey() };
}

it('keeps the canopy pass compatible with grain and distance fades on both tree tiers', () => {
  const near = compile('canopy_river_willow');
  const far = compile('canopy_river_willow.001');
  const pine = compile('canopy_mtn_pine');
  const other = compile('town_house_red');
  expect(near.key).toBe(far.key);
  expect(near.key).toBe(pine.key);
  expect(near.uniforms.uOriginalPigment.value).toBe(far.uniforms.uOriginalPigment.value);
  expect(near.uniforms.uOriginalPigment.value).not.toBe(pine.uniforms.uOriginalPigment.value);
  expect(near.key).not.toBe(other.key);
  expect(other.vertexShader).not.toContain('paintLeaves');
  expect(near.vertexShader).toContain('if (uv.x < 0.75) vColor.rgb = paintLeaves(instanceMatrix[3].xyz');
  expect(near.vertexShader).toContain('vPropFade.x =');
  expect(near.fragmentShader).toContain('texture2D(uBrushGrain');
  expect(near.fragmentShader).toContain('totalEmissiveRadiance += diffuseColor.rgb');
});

it('ships canopy materials, leaf UVs and vertex colours at both distances in every region', () => {
  const kit = new Set(readdirSync('art/source/env/trees').filter((f) => f.endsWith('.glb')));
  for (const region of REGIONS) {
    const manifest = JSON.parse(readFileSync('public/' + region.manifest, 'utf8')) as RegionManifest;
    const trees = Object.values(manifest.props).filter((kind) =>
      kind.capacity > 0 && kit.has(kind.path.slice(kind.path.lastIndexOf('/') + 1)));
    expect(trees.length, region.id).toBeGreaterThan(0);
    for (const tree of trees) {
      expect(tree.lod1Path, tree.path).toBeDefined();
      for (const file of [tree.path, tree.lod1Path]) {
        const glb = readFileSync('public/assets/' + file);
        const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
        const part = json.meshes[0].primitives[0];
        expect(json.materials[part.material].name, file).toMatch(/^canopy_/);
        expect(part.attributes, file).toHaveProperty('TEXCOORD_0');
        expect(part.attributes, file).toHaveProperty('COLOR_0');
      }
    }
  }
});
