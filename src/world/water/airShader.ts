import * as THREE from 'three';
import { waterClock } from '../Water';
import { FOAM, GAPS_GLSL, GRAIN_MEAN, SHALLOW, WAVES_GLSL, waterLook } from './look';
import { GAPS } from './sheet';

/**
 * Water in the air, and the foam where it lands: waterfalls, mist, the streams of the fountains and their splashes.
 * All of it is one see-through material. The pattern on falling water is drawn against the time since it left the
 * edge, not the distance, so it speeds up and stretches on the way down as real water does.
 */

/** Where a vertex is in the world, for any way a prop is drawn, and how much its prop is scaled. */
export const PLACE_GLSL = `
  mat4 wetPlace = modelMatrix;
#ifdef USE_BATCHING
  wetPlace = wetPlace * batchingMatrix;
#endif
#ifdef USE_INSTANCING
  wetPlace = wetPlace * instanceMatrix;
#endif
  float wetScale = length(wetPlace[1].xyz);`;

/** Seconds to fall d metres, leaving the edge at 2 m/s and never passing 20. */
const FALL_GLSL = `
float fallSeconds(float d) {
  float v = sqrt(1.0 - 0.99 * exp(-0.04905 * d));
  return 1.01937 * log((1.0 + v) * 0.9 / ((1.0 - v) * 1.1));
}`;

const SHARED = '\nuniform float uWaterTime;\nvarying vec4 vWet;\nvarying vec4 vWetAt;\nvarying vec3 vWetUv;';

/**
 * In its order:
 * - a sheet (4) ruffles, more the further it has dropped, and the ruffles go down it with the water.
 * - a puff of mist (5) is born small, swells, rises, and drifts off on the wind; its corners face the camera.
 * - a splash (6) spreads wider than the model's own ring.
 * - a stream (1) sways, and is pinched into beads on the way down.
 */
const VERTEX = `
  vWet = aWater;
  vWetUv = vec3(uv, 1.0);
  transformed = position;${PLACE_GLSL}
  float wetTurn = mod(uWaterTime, 50.0);
  vec3 wetPush = vec3(0.0);
  if (aWater.x > 3.5 && aWater.x < 4.5) {
    float drop = aWater.y * wetScale, across = aWater.z * wetScale, tau = fallSeconds(drop) - wetTurn;
    transformed += normal * (1.0 - exp(-drop / 6.0)) * (0.13 * sin(tau * 5.026548 + across * 1.3) + 0.08 * sin(tau * 8.796459 - across * 2.3));
  } else if (aWater.x > 4.5 && aWater.x < 5.5) {
    float turn = uWaterTime / (4.5 + 3.5 * aWater.w) + aWater.w * 7.13, life = fract(turn), other = fract(sin(floor(turn) * 12.9898 + aWater.w * 78.233) * 43758.5453);
    vec2 size = aWater.yz * (0.7 + 0.65 * life) * wetScale;
    vec3 middle = (wetPlace * vec4(position, 1.0)).xyz;
    wetPush = vec3(0.45 * other + 0.35, 0.0, 0.6 * other - 0.25) * size.x * life + vec3(0.0, size.y * (0.75 * life - 0.1), 0.0);
    wetPush += vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * uv.x * size.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * uv.y * size.y;
    // Seconds along, how it differs from the last, how far over its foot, and how much of it there is.
    vWet = vec4(5.0, aWater.w + other, position.y * wetScale + wetPush.y, sin(3.14159 * life));
    vWet.w *= smoothstep(1.0, 4.0, distance(middle, cameraPosition) / max(1.0, size.x * 0.6));
  } else if (aWater.x > 5.5 && aWater.x < 6.4) {
    transformed += (aWater.x - 6.0) * vec3(aWater.y, 0.0, aWater.z);
  } else if (aWater.x < 1.5) {
    float tau = aWater.y * sqrt(wetScale) - wetTurn, loose = 1.0 - exp(-1.3 * aWater.z);
    transformed += normal * loose * (0.012 * sin(tau * 37.699112 + aWater.w * 40.0) - 0.004);
    transformed.xz += 0.02 * min(aWater.z, 1.5) *
      vec2(sin(aWater.y * 9.0 - uWaterTime * 7.0 + aWater.w * 40.0), cos(aWater.y * 8.0 - uWaterTime * 6.0 + aWater.w * 70.0));
  }
  vec4 wetAt = wetPlace * vec4(transformed, 1.0);
  if (aWater.x < 1.5) wetPush = roundGaps(wetAt.xyz);
  wetAt.xyz += wetPush;
  transformed += wetPush * mat3(wetPlace) / (wetScale * wetScale);
  vWetAt = vec4(wetAt.xyz, wetScale);
#include <morphtarget_vertex>`;

/** Once the normal is known. `wetLight` is what the water gives off: a little that it scatters, or a glow. */
const FRAGMENT = `
  float wetScale = vWetAt.w, wetDist = length(vViewPosition);
  // Whole turns of every pattern below fit in 50 s, so the wrap never shows.
  float wetTime = mod(uWaterTime, 50.0);
  vec3 wetLight = emissive, wetTint = diffuseColor.rgb;
  const vec2 wetSun = vec2(0.70, -0.55);
  if (vWet.x < 1.5) {
    // A stream: clear in the middle, bright at its rims, with white strands that tear it into beads.
    float loose = 1.0 - exp(-1.1 * vWet.z * wetScale), tau = vWet.y * sqrt(wetScale) - wetTime, side = vWet.w * 7.0 + (vWetAt.x + vWetAt.z) * 1.7;
    float face = abs(dot(normal, normalize(vViewPosition)));
    vec4 lump = wavesAt(vec2(side * 0.31, tau * 0.9));
    float n = wetGrain(vec2(side, tau * 0.6)) + 0.5 * (lump.w - 0.5);
    float white = smoothstep(-0.02, 0.22, n + 0.12 * loose), rim = 1.0 - smoothstep(0.15, 0.75, face);
    vec3 glass = mix(wetTint, ${SHALLOW}, 0.45) * (0.72 + 0.7 * lump.w);
    diffuseColor.rgb = mix(glass, ${FOAM}, max(0.85 * white, 0.55 * rim));
    diffuseColor.a = mix(0.62, 0.95, max(white, rim)) * smoothstep(0.02, 0.30, face) * smoothstep(-0.34, -0.14, n + 0.30 * (1.0 - loose));
    totalEmissiveRadiance = wetLight * diffuseColor.rgb * (0.8 + 0.9 * white);
  } else if (vWet.x < 4.5) {
    float veil = step(4.1, vWet.x), d = vWet.y * wetScale, across = vWet.z * wetScale + veil * 5.3, tau = fallSeconds(d) - wetTime;
    float loose = 1.0 - exp(-d / 7.0), over = vWet.w * wetScale;
    // Metres in from the edge of the sheet.
    float rim = (1.0 - abs(vWetUv.x)) * vWetUv.y * wetScale;
    // Lumps that fall together, the strands they are made of, and fine threads.
    vec4 lump = wavesAt(vec2(across * 0.075, tau * 0.36));
    vec4 clot = wavesAt(vec2(across * 0.17 + 0.37, tau * 0.62));
    float strand = wetGrain(vec2(across * 0.21, tau * 0.34)), thread = wetGrain(vec2(across * 0.53 + 0.3, tau * 0.76));
    float n = 0.55 * (lump.w - 0.5) + 0.38 * (clot.w - 0.5) + 0.55 * strand + 0.35 * thread;
    float white = smoothstep(-0.16, 0.20, n + mix(-0.17, 0.10, loose));
    // Where it comes down it is all froth.
    float foot = 1.0 - smoothstep(0.0, 1.8, over + 2.5 * n);
    white = max(white, foot);
    vec3 glass = mix(vec3(0.055, 0.36, 0.42), vec3(0.24, 0.66, 0.72), clamp(0.5 + 1.6 * n + 0.4 * loose, 0.0, 1.0));
    // Lumps are lit from above, on the side the sun is on.
    float lit = dot(lump.xy, wetSun) * 0.13 + dot(clot.xy, wetSun) * 0.12;
    diffuseColor.rgb = mix(glass, ${FOAM}, white * 0.94) * (0.90 + lit + 0.35 * thread);
    float whole = mix(0.90, 0.80 + 0.18 * white, loose), torn = smoothstep(0.02, 0.24, n + mix(-0.10, 0.06, loose));
    diffuseColor.a = mix(whole, torn * 0.85, veil) * smoothstep(0.0, 0.55, rim + 1.3 * n * loose) * mix(1.0, smoothstep(0.1, 1.2, d), veil);
    diffuseColor.a *= smoothstep(-0.15, 0.35, over);
    // Round a body in the way: a white edge over and beside it, and a gap below that closes again.
    for (int i = 0; i < ${GAPS}; i++) {
      float r = uGaps[i].w;
      if (r < 0.02) continue;
      vec3 o = vWetAt.xyz - uGaps[i].xyz;
      float below = -o.y, side = length(o.xz) / r + 0.5 * n;
      float here = smoothstep(-1.6 * r, -0.5 * r, below) * (1.0 - smoothstep(2.0 * r, 5.0 * r + 2.0, below));
      float gap = (1.0 - smoothstep(0.7, 1.0, side)) * smoothstep(-0.9 * r, 0.0, below) * here;
      diffuseColor.rgb = mix(diffuseColor.rgb, ${FOAM}, (1.0 - smoothstep(1.2, 2.0, side)) * here * 0.9);
      diffuseColor.a = mix(diffuseColor.a, 1.0, (1.0 - smoothstep(1.2, 1.9, side)) * here * 0.6) * (1.0 - 0.92 * gap);
    }
    // Falling water scatters light through itself, so it is never as dark as the rock beside it.
    totalEmissiveRadiance = diffuseColor.rgb * vec3(0.15, 0.21, 0.24);
  } else if (vWet.x < 5.5) {
    // Mist: a soft billow, eaten away at its edges by smaller ones that roll up through it.
    vec2 p = vWetUv.xy;
    vec4 roll = wavesAt(p * 0.13 + vWet.y * vec2(3.1, 7.7) + vec2(0.004, -0.02) * uWaterTime);
    vec4 curl = wavesAt(p * 0.29 + vWet.y * vec2(5.3, 2.9) + vec2(-0.012, -0.05) * uWaterTime);
    float body = 1.0 - length(p) + 0.75 * (roll.w - 0.5) + 0.45 * (curl.w - 0.5);
    diffuseColor.a = 0.74 * smoothstep(0.0, 0.75, body) * (1.0 - smoothstep(0.75, 1.0, length(p))) * vWet.w * smoothstep(-0.2, 0.7, vWet.z);
    diffuseColor.rgb = ${FOAM} * (0.93 + 0.10 * p.y + 0.10 * dot(roll.xy, wetSun) + 0.07 * dot(curl.xy, wetSun));
    totalEmissiveRadiance = diffuseColor.rgb * vec3(0.16, 0.20, 0.22);
  } else {
    // Froth boils up where a stream lands and breaks into rings that run outward. Round a rock there is only the lace.
    bool rock = vWet.x > 6.4;
    float r = rock ? vWetUv.x : length(vWet.yz);
    vec4 cell = wavesAt(vWetAt.xz * (rock ? 0.16 : 0.62) + vWet.w + 0.02 * vec2(sin(uWaterTime * 0.7), cos(uWaterTime * 0.6)));
    vec4 fine = wavesAt(vWetAt.zx * (rock ? 0.43 : 1.3) - vec2(0.03, 0.05) * uWaterTime);
    float g = wetGrain(vWetAt.xz * (rock ? 0.6 : 1.9) + wetTime * vec2(0.08, -0.06));
    float crest = 0.5 + 0.5 * sin(rock ? r * 17.0 - uWaterTime * 2.1 + 5.0 * cell.w : r * 15.0 - uWaterTime * 11.0 + 5.0 * cell.w + vWet.w * 6.3);
    float froth = rock
      ? mix(1.1 * cell.z + 0.6 * fine.z, crest * 1.2 - 0.55, smoothstep(0.62, 0.78, r)) + g - 0.45
      : mix(1.3 - 1.6 * r, crest - 0.30 - 0.6 * r, smoothstep(0.2, 0.5, r)) + 0.8 * g + 0.5 * (fine.z - 0.3);
    diffuseColor.rgb = ${FOAM} * (0.92 + 0.12 * dot(fine.xy, wetSun));
    diffuseColor.a = smoothstep(0.0, 0.30, froth) * (1.0 - smoothstep(0.8, 1.0, r)) * (rock ? 0.72 * smoothstep(0.24, 0.45, r) : 0.92);
    totalEmissiveRadiance = diffuseColor.rgb * wetLight;
    // Where water glows, its rings are what is bright, not all of its froth.
    if (wetLight.b > 0.5) {
      float lit = smoothstep(0.3, 0.95, crest + g);
      diffuseColor.rgb *= 0.25 + 0.5 * lit;
      totalEmissiveRadiance *= 0.22 + 0.78 * lit;
    }
  }
  if (diffuseColor.a < 0.004) discard;`;

/** The light falling water and foam give off: a little that they scatter, or a glow. */
export const LIGHT = [0.16, 0.16, 0.16] as const;
export const GLOW = [0.36, 0.8, 0.95] as const;

/** Teach a material to draw water in the air. What it did before goes. */
export function drawInAir(m: THREE.MeshStandardMaterial, glows: boolean): void {
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  // Both sides at once: they are the same water, and one draw is half the work of two.
  m.forceSinglePass = true;
  // The loader sets this on a model that has no normals, as the far ones have not. Its water has its own by now.
  m.flatShading = false;
  m.roughness = 0.55;
  m.opacity = 1;
  m.emissive.fromArray(glows ? GLOW : LIGHT);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, waterLook, { uWaterTime: waterClock });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${SHARED}\nattribute vec4 aWater;${FALL_GLSL}${GAPS_GLSL}`)
      .replace('#include <morphtarget_vertex>', VERTEX)
      // A puff is in the sun or it is not: a shadow's edge across it would show that it is flat.
      .replace('#include <shadowmap_vertex>', `#ifdef USE_SHADOWMAP
  if (aWater.x > 4.5 && aWater.x < 5.5) worldPosition = wetPlace * vec4(position, 1.0);
#endif
#include <shadowmap_vertex>`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${SHARED}\nuniform vec4 uGaps[${GAPS}];\nuniform sampler2D uGrain;${WAVES_GLSL}${FALL_GLSL}
float wetGrain(vec2 at) { return texture2D(uGrain, at).r - ${GRAIN_MEAN}; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${FRAGMENT}`);
  };
  m.customProgramCacheKey = () => 'water-air-v1';
  m.needsUpdate = true;
}
