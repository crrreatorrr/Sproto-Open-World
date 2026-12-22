import * as THREE from 'three';
import { CELL_SIZE } from '../content/world/format';

/** The four splat layers the shader knows, in its own channel order. */
const LAYERS = ['grass', 'dirt', 'rock', 'path'] as const;

/**
 * The terrain's 4-layer splat material (plan §3.4): a MeshStandardMaterial (so it takes the sun,
 * fog and shadows like everything else) whose albedo blends grass, dirt, rock and path by the
 * per-vertex splat weights. Textures are sampled in world space at two scales to break up tiling;
 * grass and dirt take their detail from the grove floor, rock and path from the stone. The layers'
 * colours are tints, because the grove textures are dark and mossy and Sproutvale is a daylight field.
 *
 * `splatLayers` is the manifest's channel order; a permutation matrix maps it onto LAYERS, so the
 * bake can reorder channels without a shader change.
 */
/** The horizon's cell mask (world/Horizon.ts): R is how far each cell's ground has faded in. */
export interface CellMaskUniforms {
  horizonMask: { value: THREE.Texture | null };
  maskOrigin: { value: THREE.Vector2 };
  maskSize: { value: THREE.Vector2 };
}

export function terrainMaterial(grass: THREE.Texture, rock: THREE.Texture, splatLayers: readonly string[], mask?: CellMaskUniforms): THREE.MeshStandardMaterial {
  for (const t of [grass, rock]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  const remap = new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  const e = remap.elements;
  LAYERS.forEach((name, row) => {
    const col = splatLayers.indexOf(name);
    // Column-major: element [col * 4 + row] is (row, col). An unknown layer name keeps its channel.
    e[(col >= 0 ? col : row) * 4 + row] = 1;
  });
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 });
  mat.name = 'terrain';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.tGrass = { value: grass };
    shader.uniforms.tRock = { value: rock };
    shader.uniforms.splatRemap = { value: remap };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 splat;\nattribute vec2 wuv;\nuniform mat4 splatRemap;\nvarying vec4 vSplat;\nvarying vec3 vWorldUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splatRemap * splat;\nvWorldUv = vec3(wuv, sin(wuv.x * 0.37 + sin(wuv.y * 0.53)) + sin(wuv.y * 0.29 - wuv.x * 0.19));');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tGrass;\nuniform sampler2D tRock;\nvarying vec4 vSplat;\nvarying vec3 vWorldUv;')
      .replace('#include <map_fragment>', SPLAT_GLSL);
    if (mask) {
      // A cell that has just loaded dithers in over the horizon mesh. The fade is read once per
      // cell, at its centre (it stands at the cell's south-west corner, whether it is a mesh of its
      // own or one of a batch, world/GroundBatch.ts), so every pixel of the
      // cell agrees, and the horizon's shader keeps exactly the pixels this one gives up.
      Object.assign(shader.uniforms, mask);
      const half = (CELL_SIZE / 2).toFixed(1);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform sampler2D horizonMask;\nuniform vec2 maskOrigin;\nuniform vec2 maskSize;\nvarying float vCellFade;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_BATCHING
  vec2 cellCorner = batchingMatrix[3].xz;
#else
  vec2 cellCorner = modelMatrix[3].xz;
#endif
  vCellFade = texture2D(horizonMask, (cellCorner + ${half} - maskOrigin) / maskSize).r;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vCellFade;')
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
  if (vCellFade < 0.999) {
    float cellNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (vCellFade <= cellNoise) discard;
  }`,
        );
    }
  };
  mat.customProgramCacheKey = () => (mask ? 'terrain-splat-v5-fade' : 'terrain-splat-v5');
  return mat;
}

// Blur the grove floor's rune circles at two rotated scales to read as grass noise.
// Match the warm/cool patches in grassScatter so the colour continues past the last blades.
const SPLAT_GLSL = /* glsl */ `
  vec2 p = vWorldUv.xy;
  vec2 q = mat2(0.799, -0.602, 0.602, 0.799) * p;
  float fine = dot(texture2D(tGrass, p * (1.0 / 1.7), 2.5).rgb, vec3(0.3333));
  float mid = dot(texture2D(tGrass, q * (1.0 / 5.3) + vec2(0.37, 0.71), 3.0).rgb, vec3(0.3333));
  float patches = dot(texture2D(tRock, q * (1.0 / 41.0)).rgb, vec3(0.3333));
  vec3 rockTex = texture2D(tRock, p * (1.0 / 6.0)).rgb;
  float rockLum = dot(rockTex, vec3(0.3333));
  float stoneLum = dot(texture2D(tRock, p * (1.0 / 13.0) + vec2(0.5, 0.25)).rgb, vec3(0.3333));
  float detail = (fine * 0.5 + mid * 0.5) - 0.3;
  vec3 grass = mix(vec3(0.24, 0.42, 0.11), vec3(0.36, 0.50, 0.15), smoothstep(0.2, 0.45, patches)) * (0.95 + 1.2 * detail);
  grass *= vec3(0.78, 0.88, 0.85) + vWorldUv.z * vec3(0.15, 0.04, -0.075);
  vec3 dirt = vec3(0.38, 0.27, 0.16) * (0.8 + 1.2 * (fine - 0.3));
  vec3 rock = mix(vec3(0.44, 0.43, 0.40) * (0.45 + 1.0 * rockLum), rockTex, 0.3);
  vec3 path = vec3(0.62, 0.53, 0.37) * (0.75 + 0.6 * (stoneLum - 0.3));
  vec4 w = max(vSplat, vec4(0.0));
  w /= max(w.r + w.g + w.b + w.a, 1e-3);
  diffuseColor.rgb *= grass * w.r + dirt * w.g + rock * w.b + path * w.a;
`;
