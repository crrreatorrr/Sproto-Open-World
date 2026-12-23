import { Color, type Material } from 'three';
import { CELL_SIZE } from '../content/world/format';
import { REGIONS, type RegionId } from '../content/world/regions';

/** sRGB shadow, midtone and sunlit foliage. A shared tree mesh can span a region boundary. */
const PALETTES: Record<RegionId, [number, number, number]> = {
  sproutvale: [0x206344, 0x79ba37, 0xdbea57],
  town:       [0x954426, 0xed8b35, 0xffd96a],
  river:      [0x10514a, 0x49af7b, 0xc0ec93],
  mountains:  [0x153248, 0x275769, 0x50878d],
  zen:        [0x881438, 0xe8322c, 0xff9843],
  waterfalls: [0x103448, 0x277072, 0xa2dbbd],
  pacha:      [0x432581, 0x9960d7, 0xf4a4ee],
  rootdeep:   [0x102866, 0x067eab, 0x54ffe3],
};

// The trees still show their species colours under the regional wash, especially evergreens
// beside autumn hardwoods. Blender can suffix the distance material with '.001'.
function originalPigment(name: string): number {
  if (/pine|spruce|fir/.test(name)) return 0.91;
  if (name.includes('willow')) return 0.8;
  if (name.includes('maple')) return 0.54;
  if (name.includes('grove_tree')) return 0.38;
  return 0.06;
}

const FINISH: Record<RegionId, string> = {
  sproutvale: 'leaves = mix(leaves, pigment, uOriginalPigment * 0.72);',
  town: 'leaves = mix(leaves, pigment, uOriginalPigment * (0.88 + 0.22 * seed));',
  river: 'leaves = mix(leaves, pigment, uOriginalPigment * 0.20);',
  zen: 'leaves = mix(leaves, pigment, uOriginalPigment);',
  mountains: 'vTreeFinish.x = snow - 0.19 * (1.0 - smoothstep(35.0, 106.0, trunk.y));',
  waterfalls: `float mist = smoothstep(0.36, 0.93, tone) * smoothstep(0.25, 1.0, exposure + 0.3 * (1.0 - uv.y));
      leaves = mix(leaves, vec3(0.55, 0.84, 0.75), 0.62 * mist);`,
  pacha: 'vTreeFinish.y = 0.09 + 0.32 * tone * tone;',
  rootdeep: 'vTreeFinish.y = 0.32 + 0.46 * tone;',
};

function linear(rgb: number): string {
  return `vec3(${new Color(rgb).toArray().map((c) => c.toFixed(4)).join(', ')})`;
}

// Generate bounds from the game's region table once. Select by the trunk, so a branch extending
// across the border stays the same colour and the two levels of detail agree during the fade.
const regions = REGIONS.map(({ id, origin, size }) => {
  const [x, z] = origin.map((n) => n * CELL_SIZE);
  const [shade, mid, light] = PALETTES[id].map(linear);
  return /* glsl */ `
    if (base.x >= ${x}.0 && base.y >= ${z}.0 && base.x < ${x + CELL_SIZE * size[0]}.0 && base.y < ${z + CELL_SIZE * size[1]}.0) {
      vec3 leaves = mix(${shade}, ${mid}, smoothstep(0.0, 0.63, tone));
      leaves = mix(leaves, ${light}, smoothstep(0.54, 1.0, tone));
      ${FINISH[id]}
      return leaves;
    }`;
}).join('\n');

const vertex = /* glsl */ `
varying vec2 vTreeFinish;
uniform float uOriginalPigment;
vec3 paintLeaves(vec3 trunk, vec3 pigment) {
  vec2 base = trunk.xz;
  // The Blender kit paints light and shade into every shoot. Retain that relief and give
  // neighbouring trees a stable colour bias independent of stream order and camera motion.
  float seed = fract(dot(base, vec2(0.1031, 0.1379))) - 0.5;
  float lightness = max(pigment.r, max(pigment.g, pigment.b));
  float exposure = clamp(normal.y, 0.0, 1.0);
  float tone = clamp(0.72 * lightness + 0.32 * exposure + 0.37 * seed, 0.0, 1.0);
  // UV.y runs from the hanging tip (0) up to the twig (1). The broad shoulders hold
  // powder, with irregular dark needles below and more of the original rime on white firs.
  float snow = 0.70 * uv.y + 0.45 * exposure + 0.19 * pigment.b + 0.12 * seed;
  ${regions}
  return pigment;
}
`;

/** Only the tree kit uses this atlas. Wood, fruit and moonstones occupy its right quarter.
 * All trees share a shader, without another texture lookup, mesh, or per-tree material. */
export function patchTreeCanopy(material: Material): void {
  if (!material.name.startsWith('canopy_')) return;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uOriginalPigment = { value: originalPigment(material.name) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertex}`)
      .replace('#include <color_vertex>', /* glsl */ `#include <color_vertex>
        vTreeFinish = vec2(0.0);
        #ifdef USE_INSTANCING
          if (uv.x < 0.75) vColor.rgb = paintLeaves(instanceMatrix[3].xyz, vColor.rgb);
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vTreeFinish;')
      .replace('#include <color_fragment>', /* glsl */ `
        float needles = diffuseColor.g;
        #include <color_fragment>
        if (vTreeFinish.x > 0.0) {
          float cover = smoothstep(0.49, 0.74, vTreeFinish.x + 0.19 * (needles - 0.6));
          vec3 ice = mix(vec3(0.49, 0.68, 0.87), vec3(1.04, 1.09, 1.14), needles);
          diffuseColor.rgb = mix(diffuseColor.rgb, ice, cover);
        }
        totalEmissiveRadiance += diffuseColor.rgb * vTreeFinish.y;`);
  };
  material.customProgramCacheKey = () => 'tree-canopy-v1';
}
