import * as THREE from 'three';
import { tiles } from './districtLight.json';
import { CELL_SIZE } from '../content/world/format';

/** The four splat layers the shader knows, in its own channel order. */
const LAYERS = ['grass', 'dirt', 'rock', 'path'] as const;

/**
 * The terrain's 4-layer splat material (plan §3.4): a MeshStandardMaterial (so it takes the sun,
 * fog and shadows like everything else) whose albedo blends grass, dirt, rock and path by the
 * per-vertex splat weights. Textures are sampled in world space at two scales to break up tiling;
 * the meadow tile paints both the grass strokes and the mottling at the
 * edges of the paths. The district texture holds static ground shade and lantern spill.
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

export function terrainMaterial(grass: THREE.Texture, rock: THREE.Texture, splatLayers: readonly string[], mask?: CellMaskUniforms, districtLight?: THREE.Texture): THREE.MeshStandardMaterial {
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
    shader.uniforms.tDistrict = { value: districtLight ?? null };
    shader.uniforms.tGrass = { value: grass };
    shader.uniforms.tRock = { value: rock };
    shader.uniforms.splatRemap = { value: remap };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 splat;\nattribute vec2 wuv;\nuniform mat4 splatRemap;\nvarying vec4 vSplat;\nvarying vec3 vWorldUv;\nflat varying vec4 vDistrict;\nvarying vec4 vSlope;' + finishVaryings)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlope = vec4(position.y, normal.y, normal.x, normal.z); vDistrict = vec4(-100.0, -100.0, 1.0, 0.0); vec2 delta;\n' + terrainProjection + '\nvSplat = splatRemap * splat;\nvWorldUv = vec3(wuv, sin(wuv.x * 0.37 + sin(wuv.y * 0.53)) + sin(wuv.y * 0.29 - wuv.x * 0.19));');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tDistrict;\nuniform sampler2D tGrass;\nuniform sampler2D tRock;\nvarying vec4 vSplat;\nvarying vec3 vWorldUv;\nflat varying vec4 vDistrict;\nvarying vec4 vSlope;' + finishVaryings)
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
  mat.customProgramCacheKey = () => (mask ? 'terrain-splat-v7-fade' : 'terrain-splat-v7');
  return mat;
}

// Linear colour multipliers for the local meadow and road, followed by
// the length of the paving stones in metres. Assigned once per vertex.
const finishes: Record<string, readonly [number, number, number, number, number, number, number]> = {
  sproutvale: [0.84, 0.97, 0.83, 1.02, 0.83, 0.81, 0.82],
  town:       [1.05, 0.80, 0.71, 1.08, 0.91, 0.76, 0.76],
  river:      [0.83, 1.04, 0.80, 0.99, 0.91, 0.78, 1.02],
  zen:        [1.02, 0.79, 0.71, 1.00, 0.84, 0.85, 1.30],
  mountains:  [0.66, 0.87, 1.62, 0.73, 0.87, 1.10, 1.06],
  waterfalls: [0.62, 0.92, 1.26, 0.71, 0.85, 0.91, 1.32],
  pacha:      [0.74, 0.86, 1.29, 1.03, 0.82, 1.29, 0.91],
  rootdeep:   [0.75, 0.94, 1.56, 0.82, 0.81, 1.28, 1.14],
};
const finishVaryings = 'flat varying vec3 vMeadow; flat varying vec4 vRoad;';
// Resolve the tile and surface finish together at the vertex. Raised paving
// only needs the tile coordinates to share the ground's light and shade.
function districtProjection(terrain: boolean): string {
  const defaults = terrain ? 'vMeadow = vec3(1.0); vRoad = vec4(1.0);' : '';
  return defaults + tiles.map(([name, x, z, size], i) => {
    const [r, g, b, ...road] = finishes[name];
    const origin = `vec2(${Number(x).toFixed(2)}, ${Number(z).toFixed(2)})`;
    const width = Number(size).toFixed(2);
    return /* glsl */ `
  delta = (wuv - ${origin}) / ${width};
  if (max(abs(delta.x), abs(delta.y)) < 0.6) {
    vDistrict = vec4(${origin}, ${width}, ${i}.0);
    ${terrain ? `vMeadow = vec3(${r}, ${g}, ${b}); vRoad = vec4(${road.join(', ')});` : ''}
  }`;
  }).join('\n');
}
const terrainProjection = districtProjection(true);
const pavingProjection = districtProjection(false);

const districtSample = /* glsl */ `
  vec2 localUv = (p - vDistrict.xy) / vDistrict.z;
  vec2 uv = clamp(localUv + 0.5, 0.005, 0.995);
  vec2 tile = vec2(mod(vDistrict.w, 4.0), floor(vDistrict.w * 0.25));
  vec2 shade = texture2D(tDistrict, (uv + tile) * vec2(0.25, 0.5)).gr;
  float edge = 1.0 - smoothstep(0.42, 0.485, max(abs(localUv.x),abs(localUv.y)));
  shade *= edge;
`;

const SPLAT_GLSL = /* glsl */ `
  vec2 p = vWorldUv.xy;
  vec2 q = mat2(0.799, -0.602, 0.602, 0.799) * p;
${districtSample}
  float fine = texture2D(tGrass, p / 11.0).r - 0.5;
  float mid = texture2D(tGrass, q / 32.0 + vec2(0.37, 0.71)).r - 0.5;
  float wash = texture2D(tGrass, p / 83.0).r - 0.5;
  vec3 rockTex = texture2D(tRock, p / 6.0).rgb;
  float rockLum = dot(rockTex, vec3(0.3333));
  float stoneLum = dot(texture2D(tRock, p / 13.0 + vec2(0.5, 0.25)).rgb, vec3(0.3333));
  float patches = smoothstep(-0.15, 0.15, mid * 0.36 + wash * 0.7 + vWorldUv.z * 0.031);
  vec3 grass = mix(vec3(0.086, 0.261, 0.088), vec3(0.31, 0.46, 0.068), patches);
  grass *= max(0.42, 1.0 + fine * 0.70 + mid * 0.34);
  vec3 dirt = vec3(0.38, 0.236, 0.115) * (0.91 + 0.55 * mid + 0.59 * fine);
  vec3 rock = mix(vec3(0.44, 0.43, 0.40) * (0.45 + rockLum), rockTex, 0.3);
  // Vertical faces use elevation for one axis. Top-down UVs used to
  // stretch a single texel all the way up the rim of the world.
  float steep = 1.0 - smoothstep(0.25, 0.85, abs(vSlope.y));
  vec3 cliff = mix(texture2D(tRock, vec2(p.x, vSlope.x) / 11.0).rgb,
                   texture2D(tRock, vec2(p.y, vSlope.x) / 11.0).rgb, abs(vSlope.z));
  rock = mix(rock, mix(vec3(0.174,0.27,0.26), vec3(0.50,0.59,0.47), clamp(cliff.g + wash,0.0,1.0)), steep);
  vec3 path = mix(vec3(0.49, 0.306, 0.181), vec3(0.84, 0.657, 0.407), smoothstep(-0.46, 0.41, mid + 0.7 * wash));
  path *= 0.94 + 0.31 * fine + 0.39 * (stoneLum - 0.3);
  // Use the meadow grain to weather the road, without another texture lookup.
  vec2 course = p / (vec2(1.0, 0.683) * vRoad.w);
  float footprint = max(fwidth(course.x), fwidth(course.y));
  grass *= mix(vec3(1.0), vMeadow, edge);
  if (edge > 0.0 && vSplat.a > 0.12) {
    course += vec2(fine, mid) * 0.14;
    course.x += 0.5 * mod(floor(course.y), 2.0);
    vec2 joint = abs(fract(course) - 0.5);
    float gap = 0.5 - max(joint.x, joint.y);
    float mortar = (1.0 - smoothstep(0.0, 0.055 + 0.4 * footprint, gap))
                   * (1.0 - smoothstep(0.09, 0.32, footprint));
    float tone = fract(dot(floor(course), vec2(0.75488, 0.56984)));
    float wear = edge * smoothstep(0.12, 0.87, vSplat.a);
    path *= mix(vec3(1.0), vRoad.rgb *
                (0.9 + tone * 0.15 - 0.28 * mortar), wear);
  }
  vec4 w = max(vSplat, vec4(0.0));
  // Break the ruled path edge with flecks of grass but keep the centre clear.
  float fringe = min(w.a,w.r) * clamp(3.0 * fine + mid, -0.9, 0.9);
  w.a += fringe;
  w.r -= fringe;
  w /= max(w.r + w.g + w.b + w.a, 1e-3);
  vec3 tint = grass * w.r + dirt * w.g + rock * w.b + path * w.a;
  // Cool contact colour in the occluded portions of sunlit grass.
  tint *= mix(vec3(1.0), vec3(0.23, 0.35, 0.59), shade.r);
  diffuseColor.rgb *= tint;
  totalEmissiveRadiance += vec3(0.37, 0.158, 0.044) * max(0.0, shade.g - shade.r);
`;

// The plaza and paved streets sit above the ground. Project the same light
// sheet onto the stones or the shadows would end at the kerb.
export function patchPaving(material: THREE.Material, light: THREE.Texture, limestone = false): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tDistrict = { value: light };
    const varyings = 'flat varying vec4 vDistrict; varying vec2 streetXZ;';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + varyings)
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
          streetXZ = (instanceMatrix * vec4(transformed, 1.0)).xz;
        #elif defined(USE_BATCHING)
          streetXZ = (batchingMatrix * vec4(transformed, 1.0)).xz;
        #else
          streetXZ = (modelMatrix * vec4(transformed, 1.0)).xz;
        #endif
        vec2 wuv = streetXZ;
        vec2 delta;
        vDistrict = vec4(-100.0, -100.0, 1.0, 0.0);
        ${pavingProjection}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tDistrict;\n' + varyings)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 p = streetXZ;
        ${districtSample}
        ${limestone ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.89, 0.62, 0.39), 0.38 * edge);' : ''}
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.31, 0.40, 0.61), shade.r);`);
  };
  material.customProgramCacheKey = () => limestone ? 'market-limestone-v1' : 'street-light-v1';
}
