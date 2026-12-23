import * as THREE from 'three';

/** Uniforms every prop material shares: where the camera is, and a running clock in seconds. */
export interface PropFadeShared {
  grain?: { value: THREE.Texture };
  cam: { value: THREE.Vector3 };
  time: { value: number };
}

/** How long a prop that has just arrived takes to dither in (s). */
export const APPEAR_SECONDS = 0.4;

const VERTEX_PARS = /* glsl */ `
uniform vec3 uPropCam;
uniform float uPropTime;
#ifdef USE_BATCHING
uniform highp sampler2D uPropData;
#else
attribute float aBorn;
attribute vec4 aFade;
#endif
varying vec2 vPropFade;
`;

/**
 * Each instance's own distance to the camera on the ground plane decides how much of it shows:
 * in between propF.x and .y (vPropFade.x), out between .z and .w, and in over a moment after it
 * arrives (together, vPropFade.y). One that doesn't show at all is thrown out of the view here, so
 * it costs no pixels. The distances and the arrival are the instance's own: attributes of an
 * instanced set, a row of `uPropData` in a batch (world/PropBatch.ts).
 */
const VERTEX_MAIN = /* glsl */ `
#if defined( USE_BATCHING ) || defined( USE_INSTANCING )
#ifdef USE_BATCHING
  int propRow = int(getIndirectIndex(gl_DrawID));
  vec4 propF = texelFetch(uPropData, ivec2(0, propRow), 0);
  float propBorn = texelFetch(uPropData, ivec2(1, propRow), 0).x;
  float propD = distance(batchingMatrix[3].xz, uPropCam.xz);
#else
  vec4 propF = aFade;
  float propBorn = aBorn;
  float propD = distance(instanceMatrix[3].xz, uPropCam.xz);
#endif
  vPropFade.x = clamp((propD - propF.x) / max(propF.y - propF.x, 0.001), 0.0, 1.0);
  vPropFade.y = clamp((propF.w - propD) / max(propF.w - propF.z, 0.001), 0.0, 1.0)
    * clamp((uPropTime - propBorn) * ${(1 / APPEAR_SECONDS).toFixed(3)}, 0.0, 1.0);
  if (vPropFade.x <= 0.0 || vPropFade.y <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#else
  vPropFade = vec2(1.0);
#endif
`;

/**
 * A screen-door fade: each pixel has a fixed threshold. A model fading out keeps the pixels whose
 * threshold is under its fade; the model fading in over the same distances keeps exactly the other
 * pixels. So while a prop swaps its detailed model for its simple one, every pixel of it is drawn by
 * one of the two: no holes and no doubling. Both write depth, so nothing needs sorting and no
 * transparent pass is added (San Andreas faded with alpha, which needs both).
 */
const FRAGMENT_MAIN = /* glsl */ `
  if (vPropFade.x < 0.999 || vPropFade.y < 0.999) {
    float propNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (vPropFade.y <= propNoise || vPropFade.x <= 1.0 - propNoise) discard;
  }
`;

/** Whether a prop's material takes the brush grain (glows, water and see-through parts don't). */
export function isGrained(m: THREE.Material): boolean {
  return !m.transparent && !/glow|water|emiss/i.test(m.name);
}

/**
 * A copy of a prop's material that fades by distance and on arrival, each instance by its own
 * distances (x, y: in; z, w: out). `data` holds them for a batch (world/PropBatch.ts).
 * Whatever the material was already taught (flowing water, vertex-colour glow) is kept.
 */
export function fadeMaterial<T extends THREE.Material>(base: T, shared: PropFadeShared, data?: { value: THREE.Texture | null }): T {
  const m = base.clone();
  const before = base.onBeforeCompile;
  const custom = base.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey;
  const baseKey = custom ? base.customProgramCacheKey() : '';
  const grain = isGrained(base) ? shared.grain : undefined;
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    if (grain) {
      // The instancer has already transformed positions to local metres. Two oblique axes
      // give roofs, walls and tree trunks detail without adding UVs to each GLB.
      shader.uniforms.uBrushGrain = grain;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vBrushUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBrushUv = vec2(position.x + 0.39 * position.y, position.z + 0.73 * position.y) * 0.84;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uBrushGrain;\nvarying vec2 vBrushUv;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.64 + 0.46 * texture2D(uBrushGrain, vBrushUv).r + 0.26 * texture2D(uBrushGrain, vBrushUv * 0.27).r;');
    }
    shader.uniforms.uPropCam = shared.cam;
    shader.uniforms.uPropTime = shared.time;
    if (data) shader.uniforms.uPropData = data;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPropFade;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FRAGMENT_MAIN}`);
  };
  m.customProgramCacheKey = () => `${baseKey}|prop-fade-v5|${grain ? 1 : 0}`;
  return m;
}
