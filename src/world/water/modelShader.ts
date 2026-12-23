import * as THREE from 'three';
import { waterClock } from '../Water';
import { stemOf } from './features';
import { FOAM, GAPS_GLSL, GRAIN_MEAN, RIPPLE_GLSL, SHALLOW, waterLook } from './look';
import { GAPS, leanOf } from './sheet';
import { readKitWater, readModelWater, type ModelWater } from './modelWater';

/**
 * Moves the water in models: waterfalls, mill races, fountains. Any material whose name starts with
 * `fx_water` is taken over. The pattern on falling water is drawn against the time since it left the
 * edge, not the distance, so it speeds up and stretches on the way down as real water does.
 *
 * A painted fountain keeps everything about it that is not water (glass, lamps, gold, ink, the aurora
 * in its lens) and the light its own shader paints on its pools. What that shader did to move the water
 * is replaced: `HANDOVER` lists the lines.
 */

const found = new Map<string, ModelWater>();
/** The same by mesh, for a model whose water is in more than one. */
const pieces = new Map<string, Map<string, ModelWater>>();
const falls = new Map<string, ModelFall>();
let loaded = 0;

/** The foot of a model's waterfall: its middle, how wide it is, how far the water has dropped (m), and how the sheet hangs. */
export interface ModelFall {
  x: number;
  z: number;
  width: number;
  drop: number;
  lean: number[];
}

/** The pools and streams of a loaded model, for the ripples and the spray. */
export function waterIn(stem: string): ModelWater | undefined {
  return found.get(stem);
}
export function fallIn(stem: string): ModelFall | undefined {
  return falls.get(stem);
}
/** Goes up as models with water load. */
export function modelsWithWater(): number {
  return loaded;
}

function footOf(position: Float32Array): ModelFall {
  let top = 0;
  for (let i = 1; i < position.length; i += 3) top = Math.max(top, position[i]);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < position.length; i += 3) {
    if (position[i + 1] > top * 0.12) continue;
    x0 = Math.min(x0, position[i]);
    x1 = Math.max(x1, position[i]);
    z0 = Math.min(z0, position[i + 2]);
    z1 = Math.max(z1, position[i + 2]);
  }
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2, width = Math.min(x1 - x0, 9);
  return { x, z, width, drop: top, lean: leanOf(position, top, x, z, width) };
}

const isWater = (m: THREE.Material): boolean => m.name.startsWith('fx_water');

/** Call once for each mesh of a model, after its geometry is in metres. Does nothing if it has no water. */
export function takeOverWater(material: THREE.Material | THREE.Material[], geometry: THREE.BufferGeometry, path: string): void {
  const water = (Array.isArray(material) ? material : [material]).filter(isWater);
  if (water.length === 0) return;
  const stem = stemOf(path), position = flat(geometry, 'position')!, uv = flat(geometry, 'uv');
  let attribute = water[0].name === 'fx_water' ? readKitWater(stem, position, uv) : null;
  if (attribute && stem.startsWith('wf_') && stem !== 'wf_mist' && !falls.has(stem)) {
    falls.set(stem, footOf(position));
    loaded++;
  }
  if (!attribute) {
    // A far model is simpler: the near one knows where the streams are.
    const far = /-lod\d+\.glb$/.test(path), mesh = `${position.length},${position[0]},${position[1]},${position[2]}`;
    // A fountain comes and goes with its cell. Its water is read once.
    let read = far ? undefined : pieces.get(stem)?.get(mesh);
    if (!read) {
      read = readModelWater(position, uv, geometry.index?.array ?? Uint32Array.from({ length: position.length / 3 }, (_, i) => i));
      if (!far) keep(stem, mesh, read);
    }
    attribute = read.attribute;
  }
  geometry.setAttribute('aWater', new THREE.BufferAttribute(attribute, 4));
  for (const m of water) patch(m);
}

/** Add what one mesh of a model holds. */
function keep(stem: string, mesh: string, read: ModelWater): void {
  const all = pieces.get(stem) ?? new Map<string, ModelWater>();
  loaded++;
  pieces.set(stem, all.set(mesh, read));
  const each = [...all.values()];
  found.set(stem, each.length === 1 ? read : { ...read, pools: each.flatMap((w) => w.pools), streams: each.flatMap((w) => w.streams) });
}

/** An attribute as plain numbers, however the file packed it. */
function flat(g: THREE.BufferGeometry, name: string): Float32Array | null {
  const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
  if (!a) return null;
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  return out;
}

/**
 * Where the painted fountains' shaders (Water.ts, rainWater.ts) work out their ripples, and what goes
 * there instead. If one of those lines changes, that pool ripples by itself again, and
 * tests/water/modelShader.test.ts says so.
 */
export const HANDOVER: readonly (readonly [RegExp, string])[] = [
  [/float ripple = sin\([^;]*;/, 'float ripple = wetRipple;'],
  [/float wave = sin\(radius[^;]*;/, 'float wave = wetRipple;'],
  // Light from under the surface bends where the surface tilts.
  [/vec2 p = v(Spring|Rain)(Point|Pos)\.xz;/g, 'vec2 p = v$1$2.xz + wetBend;'],
];

const SHARED = '\nuniform float uWaterTime;\nvarying vec4 vWet;\nvarying vec4 vWetAt;';

/** Before the model's own shader: what the water is doing here. */
const FRAGMENT_START = `
  float wetKind = floor(vWet.x + 0.5), wetScale = vWetAt.w;
  // Whole turns of every pattern below fit in 50 s, so the wrap never shows.
  float wetTime = mod(uWaterTime, 50.0);
  vec3 wetBase = diffuseColor.rgb;
  vec4 wetRip = vec4(0.0);
  float wetRipple = 0.0;
  vec2 wetBend = vec2(0.0);
  if (wetKind == 0.0) {
    float r = length(vWet.yz) * wetScale;
    if (vWet.w > 0.5) wetRip = rippleAt(vWetAt.xyz);
    // The grid ripples the big pool. A bowl has the rings of its stream, a ring of streams sends out waves
    // together, and a well has a drip now and then.
    if (vWet.w < 0.5) wetRipple = sin(r * 17.0 - uWaterTime * 8.0) * exp(-1.6 * r);
    else if (vWet.w > 2.5) {
      float lap = r * 29.0 - uWaterTime * 8.5 + 0.9 * sin(vWetAt.x * 2.1 + uWaterTime * 0.9) + 0.9 * sin(vWetAt.z * 2.4 - uWaterTime * 0.7);
      wetRipple = sin(lap) * exp(-0.03 * r) * (0.88 + 0.12 * sin(r * 3.1 - uWaterTime * 1.9));
    } else if (vWet.w > 1.5) {
      float drip = mod(uWaterTime, 2.7), front = r - 0.62 * drip;
      wetRipple = 1.5 * cos(front * 34.0) * exp(-20.0 * front * front - 0.6 * drip);
    }
    // The slope goes up away from the light where a ripple faces it.
    wetRipple = clamp(wetRipple - 6.0 * dot(wetRip.xy, vec2(0.83, 0.55)), -1.0, 1.0);
    wetBend = wetRip.xy * 0.5;
  }`;

/** After it, once the normal is known: the water itself. */
const FRAGMENT_WATER = `
  if (wetKind == 0.0) {
    float g = wetGrain(vWetAt.xz * 0.31 + wetTime * vec2(0.04, 0.02)) + wetGrain(vWetAt.xz * 0.47 - wetTime * vec2(0.02, 0.06));
    diffuseColor.rgb *= 1.0 + 0.16 * g + 0.14 * wetRipple;
    // The grid's rings, as on the rivers: shaded on one side, light along the crests, and levelling off slowly.
    float wetLit = 7.0 * dot(wetRip.xy, vec2(0.83, 0.55));
    diffuseColor.rgb *= 1.0 + 0.4 * wetLit / (0.5 + abs(wetLit));
    diffuseColor.rgb = mix(diffuseColor.rgb, ${SHALLOW} * 1.4, 0.5 * smoothstep(0.01, 0.3, wetRip.w));
    if (vWet.w < 2.5) diffuseColor.rgb = mix(diffuseColor.rgb, ${FOAM}, 0.45 * smoothstep(0.45, 1.0, wetRipple));
    float froth = smoothstep(0.12, 0.26, wetRip.z * (0.7 + g));
    diffuseColor.rgb = mix(diffuseColor.rgb, ${FOAM}, froth * 0.8);
    normal = normalize(normal + (viewMatrix * vec4(-wetRip.x, 0.0, -wetRip.y, 0.0)).xyz);
    nonPerturbedNormal = normal;
  } else if (wetKind == 1.0) {
    float loose = 1.0 - exp(-1.1 * vWet.z * wetScale);
    float n = wetGrain(vec2(vWet.w * 7.0 + (vWetAt.x + vWetAt.z) * 1.7, (vWet.y * sqrt(wetScale) - wetTime) * 0.6));
    // It tears into beads as it falls.
    if (n < mix(-1.0, -0.09, loose)) discard;
    diffuseColor.rgb = mix(wetBase * (1.0 + 0.6 * n), ${FOAM}, smoothstep(-0.02, 0.10, n + 0.10 * loose) * 0.8);
    totalEmissiveRadiance = emissive + diffuseColor.rgb * 0.16;
  } else if (wetKind == 6.0) {
    // Froth boils up where a stream lands, and breaks into rings that run outward.
    float r = length(vWet.yz), g = wetGrain(vWetAt.xz * 1.9 + wetTime * vec2(0.9, -0.6) + vWet.w);
    float crest = 0.5 + 0.5 * sin(r * 15.0 - uWaterTime * 11.0 + 6.0 * g + vWet.w * 6.3);
    if (r > 1.0 || mix(1.25 - 1.6 * r, crest - 0.25 - 0.75 * r, smoothstep(0.2, 0.5, r)) + 1.2 * g < 0.0) discard;
    diffuseColor.rgb = ${FOAM};
    totalEmissiveRadiance = emissive + diffuseColor.rgb * 0.16;
  } else if (wetKind == 4.0) {
    wetBase = mix(wetBase, ${SHALLOW}, 0.35);
    float d = vWet.y * wetScale, across = vWet.z * wetScale, tau = fallSeconds(d) - wetTime, loose = 1.0 - exp(-d / 9.0);
    float n = 0.6 * wetGrain(vec2(across * 0.16, tau * 0.30)) + 0.4 * wetGrain(vec2(across * 0.41 + 0.3, tau * 0.62));
    float white = smoothstep(-0.04, 0.05, n - mix(0.10, -0.08, loose));
    white = max(white, 1.0 - smoothstep(0.0, 1.6, vWet.w * wetScale + 2.0 * n));
    diffuseColor.rgb = mix(wetBase * (1.0 + 0.5 * n), ${FOAM}, white * 0.85);
    diffuseColor.a *= mix(1.0, 0.5 + 0.5 * smoothstep(-0.16, 0.0, n), loose);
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
    totalEmissiveRadiance += diffuseColor.rgb * vec3(0.13, 0.19, 0.22);
  } else if (wetKind == 5.0) {
    // Mist billows. Foam on the water, round a rock, is torn to lace.
    float mist = smoothstep(0.1, 0.5, vWet.w * wetScale);
    float n = wetGrain(vWetAt.xz * 0.05 + vec2(0.02, -0.04) * wetTime + vWetAt.y * 0.03);
    float lace = wetGrain(vWetAt.xz * 0.36 + vec2(0.06, 0.04) * wetTime) + 0.7 * wetGrain(vWetAt.zx * 0.55 - vec2(0.04, 0.08) * wetTime);
    diffuseColor.a *= mix(smoothstep(-0.02, 0.12, lace), clamp(0.7 + 1.6 * n + 0.5 * lace, 0.15, 1.0), mist);
    totalEmissiveRadiance += diffuseColor.rgb * vec3(0.10, 0.14, 0.16) * mist;
  }`;

function patch(m: THREE.Material): void {
  if (m.userData.waterPhysics) return;
  m.userData.waterPhysics = true;
  // The scenery kits' `fx_water` is all water, so its old shader goes. A painted fountain's stays underneath.
  const painted = m.name === 'fx_water' ? null : m.onBeforeCompile;
  const key = painted ? m.customProgramCacheKey() : '';
  if (!painted) {
    m.transparent = true;
    m.depthWrite = false;
  }
  m.onBeforeCompile = function (shader, renderer) {
    painted?.call(this, shader, renderer);
    Object.assign(shader.uniforms, waterLook, { uWaterTime: waterClock });
    // The painted shader may have declared the clock already.
    const shared = (source: string) => (source.includes('uniform float uWaterTime;') ? SHARED.replace('uniform float uWaterTime;', '') : SHARED);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${shared(shader.vertexShader)}\nattribute vec4 aWater;${GAPS_GLSL}`)
      // After anything the painted shader did to the vertex.
      .replace('#include <morphtarget_vertex>', `
  vWet = aWater;
  // Droplets: the spray draws those.
  if (aWater.x > 1.5 && aWater.x < 2.5) transformed = vec3(0.0);
  // A splash spreads wider than the model's own ring.
  if (aWater.x > 5.5) transformed = position + (aWater.x - 6.0) * vec3(aWater.y, 0.0, aWater.z);
  // A stream sways more the further it has dropped.
  if (aWater.x > 0.5 && aWater.x < 1.5) {
    transformed = position;
    transformed.xz += 0.018 * min(aWater.z, 1.5) *
      vec2(sin(aWater.y * 9.0 - uWaterTime * 7.0 + aWater.w * 40.0), cos(aWater.y * 8.0 - uWaterTime * 6.0 + aWater.w * 70.0));
  }
  vec4 wetAt = vec4(transformed, 1.0);
  mat4 wetPlace = modelMatrix;
#ifdef USE_BATCHING
  wetPlace = wetPlace * batchingMatrix;
#endif
#ifdef USE_INSTANCING
  wetPlace = wetPlace * instanceMatrix;
#endif
  float wetScale = length(wetPlace[1].xyz);
  wetAt = wetPlace * wetAt;
  // A jet flows round what stands in it.
  if (aWater.x > 0.5 && aWater.x < 1.5) {
    vec3 by = roundGaps(wetAt.xyz);
    wetAt.xyz += by;
    transformed += by * mat3(wetPlace) / (wetScale * wetScale);
  }
  vWetAt = vec4(wetAt.xyz, wetScale);
#include <morphtarget_vertex>`);
    for (const [from, to] of HANDOVER) shader.fragmentShader = shader.fragmentShader.replace(from, to);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${shared(shader.fragmentShader)}\nuniform vec4 uGaps[${GAPS}];${RIPPLE_GLSL}
float wetGrain(vec2 at) { return texture2D(uGrain, at).r - ${GRAIN_MEAN}; }
// Seconds to fall d metres, leaving the edge at 2 m/s and never passing 20.
float fallSeconds(float d) {
  float v = sqrt(1.0 - 0.99 * exp(-0.04905 * d));
  return 1.01937 * log((1.0 + v) * 0.9 / ((1.0 - v) * 1.1));
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${FRAGMENT_START}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${FRAGMENT_WATER}`);
  };
  m.customProgramCacheKey = () => `${key}|model-water-v6`;
  m.needsUpdate = true;
}
