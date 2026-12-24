import * as THREE from 'three';
import { waterClock } from '../Water';
import { stemOf } from './features';
import { GLOW, LIGHT, PLACE_GLSL, drawInAir } from './airShader';
import { FOAM, GAPS_GLSL, GRAIN_MEAN, RIPPLE_GLSL, SHALLOW, SKY_GLSL, WAVES_GLSL, makeWaves, waterLook } from './look';
import { kitWater, layerOf, type KitWater } from './kitWater';
import { DRIP_HANGS, KIND, readModelWater, type Landing, type ModelWater } from './modelWater';
import { leanOf } from './sheet';

/**
 * Moves the water in models: waterfalls, mist, fountains. Any material whose name starts with `fx_water` is taken
 * over. What falls through the air is drawn by airShader.ts; the pools, and water that winds down a thread, here.
 *
 * A painted fountain keeps everything about it that is not water (glass, lamps, gold, ink, the aurora
 * in its lens) and the light its own shader paints on its pools. What that shader did to move the water
 * is replaced, and so are a spring's sparkle and the light on its floor: `HANDOVER` lists the lines.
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
  drawn: number[];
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

function footOf(position: Float32Array, kit: KitWater): ModelFall {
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
  const lean = leanOf(position, top, x, z, width), [sheet, veil] = [0, 1].map((k) => layerOf(kit, k)).map((p) => (p.length > 0 ? leanOf(p, top, x, z, width, true) : lean));
  return { x, z, width, drop: top, lean, drawn: sheet.map((ahead, k) => (ahead + veil[k]) / 2) };
}

/** What was laid for a kit's model: its cells come and go. */
const kits = new Map<string, KitWater>();

const isWater = (m: THREE.Material): boolean => m.name.startsWith('fx_water');

/** A part of a model that is drawn by itself. */
export interface WaterPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/**
 * Call once for each mesh of a model, after its geometry is in metres. Does nothing if it has no water. The falling
 * water of a fountain is see-through and the rest of it is not, so it comes back as a part of its own.
 */
export function takeOverWater(material: THREE.Material | THREE.Material[], geometry: THREE.BufferGeometry, path: string): WaterPart | null {
  const water = (Array.isArray(material) ? material : [material]).filter(isWater);
  if (water.length === 0) return null;
  makeWaves();
  const stem = stemOf(path), position = flat(geometry, 'position')!, uv = flat(geometry, 'uv'), far = /-lod\d+\.glb$/.test(path);
  const index = geometry.index?.array ?? Uint32Array.from({ length: position.length / 3 }, (_, i) => i);
  const kit = water[0].name === 'fx_water' ? kits.get(path) ?? kitWater(stem, position, uv, index, far) : null;
  if (kit) {
    if (stem.startsWith('wf_') && stem !== 'wf_mist' && !falls.has(stem)) {
      falls.set(stem, footOf(position, kit));
      loaded++;
    }
    kits.set(path, kit);
    lay(geometry, kit);
    for (const m of water) {
      (m as THREE.MeshStandardMaterial).vertexColors = false;
      drawInAir(m as THREE.MeshStandardMaterial, false);
    }
    return null;
  }
  const glows = water.some((m) => m.customProgramCacheKey().includes(GLOWS)), mesh = `${position.length},${position[0]},${position[1]},${position[2]}`;
  // A fountain comes and goes with its cell, and its water is read once. A far model is simpler: the near one knows where the streams are.
  let read = far ? undefined : pieces.get(stem)?.get(mesh);
  if (!read) {
    read = readModelWater(position, uv, index);
    if (!far) keep(stem, mesh, read);
  }
  if (glows) for (const s of read.streams) s.glows = true;
  rounded(geometry, position, read.attribute);
  geometry.setAttribute('aWater', new THREE.BufferAttribute(read.attribute, 4));
  for (const m of water) patch(m, glows, glows ? read.rings : []);
  return splitAir(geometry, index, read.attribute, glows);
}

/** Put new water in the place of a model's own. */
function lay(g: THREE.BufferGeometry, kit: KitWater): void {
  for (const name of Object.keys(g.attributes)) g.deleteAttribute(name);
  g.setAttribute('position', new THREE.Float32BufferAttribute(kit.position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(kit.normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(kit.uv, 2));
  g.setAttribute('aWater', new THREE.Float32BufferAttribute(kit.water, 4));
  g.setIndex(kit.index);
}

/** Take the streams and splashes out of a fountain's mesh, and leave out its droplets: the spray draws those. */
function splitAir(g: THREE.BufferGeometry, index: ArrayLike<number>, attribute: Float32Array, glows: boolean): WaterPart | null {
  const stay: number[] = [], fly: number[] = [];
  for (let t = 0; t + 2 < index.length; t += 3) {
    const kind = Math.floor(attribute[index[t] * 4]);
    if (kind !== KIND.hidden) (kind === KIND.stream || kind === KIND.splash ? fly : stay).push(index[t], index[t + 1], index[t + 2]);
  }
  g.setIndex(stay);
  if (fly.length === 0) return null;
  const place = new Map<number, number>(), geometry = new THREE.BufferGeometry();
  for (const i of fly) if (!place.has(i)) place.set(i, place.size);
  for (const [name, a] of Object.entries(g.attributes)) {
    const out = new Float32Array(place.size * a.itemSize);
    for (const [from, to] of place) for (let k = 0; k < a.itemSize; k++) out[to * a.itemSize + k] = a.getComponent(from, k);
    geometry.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  geometry.setIndex(fly.map((i) => place.get(i)!));
  const material = new THREE.MeshStandardMaterial({ vertexColors: g.getAttribute('color') !== undefined });
  // As the kits call theirs: it is drawn over the pool behind it.
  material.name = 'fx_water';
  drawInAir(material, glows);
  return { geometry, material };
}

/** Add what one mesh of a model holds. */
function keep(stem: string, mesh: string, read: ModelWater): void {
  const all = pieces.get(stem) ?? new Map<string, ModelWater>();
  loaded++;
  pieces.set(stem, all.set(mesh, read));
  const each = [...all.values()];
  found.set(stem, each.length === 1 ? read : { ...read, pools: each.flatMap((w) => w.pools), streams: each.flatMap((w) => w.streams), drips: each.flatMap((w) => w.drips), rings: each.flatMap((w) => w.rings) });
}

/**
 * A thread of water is round, but a low model gives it flat sides, each a plank that lights up by itself. So
 * every corner of a run or a stream gets one normal, the mean of its faces. It can then swell without coming apart.
 */
function rounded(g: THREE.BufferGeometry, position: Float32Array, attribute: Float32Array): void {
  const normal = g.getAttribute('normal') as THREE.BufferAttribute | undefined, corners = new Map<string, number[]>();
  if (!normal) return;
  for (let i = 0; i < normal.count; i++) {
    if (attribute[i * 4] !== KIND.run && attribute[i * 4] !== KIND.stream) continue;
    const at = position.subarray(i * 3, i * 3 + 3).join(), same = corners.get(at);
    if (same) same.push(i);
    else corners.set(at, [i]);
  }
  if (corners.size === 0) return;
  const mean = new THREE.Vector3(), one = new THREE.Vector3();
  for (const ids of corners.values()) {
    mean.set(0, 0, 0);
    for (const i of ids) mean.add(one.fromBufferAttribute(normal, i));
    // Two sides of a sheet cancel out: those keep what they have.
    if (mean.length() < 0.01) continue;
    mean.normalize();
    for (const i of ids) normal.setXYZ(i, mean.x, mean.y, mean.z);
  }
  normal.needsUpdate = true;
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
  // The threads round the Rootdeep mushroom: their light runs as fast as the water does.
  [/float flow = vSpringUv\.y \* 48\.0 - 13\.0 \* t;/, 'float flow = 13.0 * (vWet.y - uWaterTime);'],
  // The sparkle comes from the sky now, and the light on the floor from the waves over it.
  [/glint = 0\.32 \* smoothstep\(1\.18[^;]*;/, 'glint = 0.0;'],
  [/float light = 1\.0 - smoothstep\(0\.01, 0\.146, line\);/, 'float light = wetWeb;'],
  // Light from under the surface bends where the surface tilts.
  [/vec2 p = v(Spring|Rain)(Point|Pos)\.xz;/g, 'vec2 p = v$1$2.xz + wetBend;'],
];

/** In the program key of a painted fountain whose water shines by itself (Water.ts, `spores`). */
const GLOWS = 'spores';

const SHARED = '\nuniform float uWaterTime;\nvarying vec4 vWet;\nvarying vec4 vWetAt;';

/** Before the model's own shader: what the water is doing here. */
const FRAGMENT_START = `
  float wetKind = floor(vWet.x + 0.5), wetScale = vWetAt.w;
  // Whole turns of every pattern below fit in 50 s, so the wrap never shows.
  float wetTime = mod(uWaterTime, 50.0);
  vec4 wetRip = vec4(0.0);
  float wetRipple = 0.0;
  vec2 wetBend = vec2(0.0), wetSlope = vec2(0.0), wetChop = vec2(0.0);
  float wetWeb = 0.0, wetFroth = 0.0;
  if (wetKind == 0.0) {
    // Two beds of small waves cross each other. Their slopes catch the sky, and the light they gather runs over the floor.
    vec4 a = wavesAt(vWetAt.xz * 0.23 + uWaterTime * vec2(0.017, 0.011)), b = wavesAt(vWetAt.zx * 0.34 - uWaterTime * vec2(0.013, 0.022));
    wetChop = a.xy + 0.8 * b.yx;
    wetWeb = smoothstep(0.42, 1.05, 0.75 * a.z + 0.55 * b.z);
    float r = length(vWet.yz) * wetScale;
    if (vWet.w > 0.5) wetRip = rippleAt(vWetAt.xyz);
    // The grid ripples the big pool. A bowl has the rings of its stream, a ring of streams sends out waves
    // together, and a well has a drip now and then.
    if (wetRings && vWet.w > 0.5) wetRipple = ringsAt(vWet.yz);
    else if (vWet.w < 0.5) wetRipple = sin(r * 17.0 - uWaterTime * 8.0) * exp(-1.6 * r);
    else if (vWet.w > 2.5) {
      float lap = r * 29.0 - uWaterTime * 8.5 + 0.9 * sin(vWetAt.x * 2.1 + uWaterTime * 0.9) + 0.9 * sin(vWetAt.z * 2.4 - uWaterTime * 0.7);
      wetRipple = sin(lap) * exp(-0.03 * r) * (0.88 + 0.12 * sin(r * 3.1 - uWaterTime * 1.9));
    } else if (vWet.w > 1.5) {
      float drip = mod(uWaterTime, 2.7), front = r - 0.62 * drip;
      wetRipple = 1.5 * cos(front * 34.0) * exp(-20.0 * front * front - 0.6 * drip);
      // The bucket sends out a few higher, longer rings when it goes in, and nothing drips until it is back.
      if (uHit.w > 0.0) {
        vec2 out_ = vWetAt.xz - uHit.xy;
        float run = length(out_) - 0.25 - 0.8 * uHit.z, lift = 2.4 * uHit.w * exp(-7.0 * run * run - 0.8 * uHit.z);
        wetRipple = wetRipple * smoothstep(8.0, 9.0, uHit.z) + lift * cos(run * 21.0);
        wetSlope = -normalize(out_ + 1e-4) * 0.16 * lift * sin(run * 21.0);
      }
    }
    // The slope goes up away from the light where a ripple faces it.
    wetRipple = clamp(wetRipple - 6.0 * dot(wetRip.xy, vec2(0.83, 0.55)), -1.0, 1.0);
    wetRip.xy += wetSlope;
    wetBend = wetRip.xy * 0.5 + 0.02 * wetChop;
  }`;

/** At the very end: the sky in the pools, brighter the more the view skims them. */
const FRAGMENT_SKY = `#ifdef USE_FOG
  if (wetKind == 0.0) {
    vec3 wetTo = normalize(vViewPosition), wetUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float wetSee = clamp(dot(wetTo, normal), 0.0, 1.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, skyIn(dot(reflect(-wetTo, normal), wetUp), fogColor), min(0.55, 0.03 + 0.97 * pow(1.0 - wetSee, 4.0)) * (1.0 - wetFroth));
  }
#endif
#include <fog_fragment>`;

/** After it, once the normal is known: the water itself. */
const FRAGMENT_WATER = `
  if (wetKind == 0.0) {
    float g = wetGrain(vWetAt.xz * 0.31 + wetTime * vec2(0.04, 0.02)) + wetGrain(vWetAt.xz * 0.47 - wetTime * vec2(0.02, 0.06));
    diffuseColor.rgb *= 1.0 + 0.16 * g + 0.14 * wetRipple - 0.10 * dot(wetChop, vec2(0.83, 0.55));
    // The grid's rings, as on the rivers: shaded on one side, light along the crests, and levelling off slowly.
    float wetLit = -7.0 * dot(wetRip.xy, vec2(0.83, 0.55));
    diffuseColor.rgb *= 1.0 + 0.4 * wetLit / (0.5 + abs(wetLit));
    diffuseColor.rgb = mix(diffuseColor.rgb, ${SHALLOW} * 1.4, 0.5 * smoothstep(0.01, 0.3, wetRip.w));
    if (vWet.w < 2.5 && !wetRings) diffuseColor.rgb = mix(diffuseColor.rgb, ${FOAM}, 0.45 * smoothstep(0.45, 1.0, wetRipple));
    // Froth is thick in the middle, and tears into lace where it thins out.
    float lace = wavesAt(vWetAt.xz * 0.55 + 0.03 * wetChop).z;
    wetFroth = smoothstep(0.10, 0.42, wetRip.z * (0.55 + g + 0.75 * lace));
    diffuseColor.rgb = mix(diffuseColor.rgb, ${FOAM}, wetFroth * 0.85);
    if (wetRings) totalEmissiveRadiance += wetLight * wetFroth * 0.15;
    normal = normalize(normal + (viewMatrix * vec4(-wetRip.x - 0.075 * wetChop.x, 0.0, -wetRip.y - 0.075 * wetChop.y, 0.0)).xyz);
    nonPerturbedNormal = normal;
  } else if (wetKind == 7.0) {
    // Water winding down a thread, over whatever its own shader paints. Strands of white run along it, and
    // now and then a lump of brighter water.
    float tau = vWet.y - wetTime;
    float n = 0.6 * wetGrain(vec2(vWet.z * 0.45 + vWet.w * 7.0, tau * 0.4)) + 0.4 * wetGrain(vec2(vWet.z * 0.9 + vWet.w * 3.0, tau * 0.9));
    float lump = 0.5 + 0.5 * sin(tau * 5.026548 + 2.2 * sin(tau * 1.256637) + vWet.w * 6.3);
    lump *= lump * lump;
    float strand = smoothstep(0.02, 0.13, n);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 2.0 * n), ${FOAM}, 0.5 * strand);
    totalEmissiveRadiance = totalEmissiveRadiance * clamp(0.6 + 4.0 * n, 0.3, 1.2) + wetLight * (0.25 * strand + 0.6 * lump);
  }`;

/**
 * GLSL: the ripples in a pool a few streams fall into. Each sends out rings of its own; where two meet, the
 * nearer one's win. For the fountains whose painted light is drawn by the ripples: it lies along the crests
 * above 0.8, so a ring thins as its crest sinks. The grid's cells are too coarse for lines so fine.
 */
function ringsAt(rings: readonly Landing[]): string {
  const f = (v: number) => v.toFixed(3);
  return `float ringsAt(vec2 at) {
  float d, weight, crest = 0.0, all = 0.0;
${rings.map((r, i) => `  d = length(at - vec2(${f(r.x)}, ${f(r.z)}));
  weight = ${f(r.power ** 3)} * exp(-6.0 * d);
  crest += weight * (sin(d * 19.0 - uWaterTime * 7.0 + ${f((i * 2.4) % 6.283)}) - 0.035 * d);
  all += weight;`).join('\n')}
  return crest / all;
}`;
}

function patch(m: THREE.Material, glows = false, rings: readonly Landing[] = []): void {
  if (m.userData.waterPhysics) return;
  m.userData.waterPhysics = true;
  // A painted fountain's own shader stays underneath. Plain `fx_water` had only streaks that scroll, and those go.
  const painted = m.name === 'fx_water' ? null : m.onBeforeCompile;
  // Before anything else is taught: a plain material's key is the text of its onBeforeCompile, which is about to change.
  const key = painted ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = function (shader, renderer) {
    painted?.call(this, shader, renderer);
    Object.assign(shader.uniforms, waterLook, { uWaterTime: waterClock });
    // The painted shader may declare the clock too, but further down than it is first needed here.
    const own = (source: string) => source.replace('uniform float uWaterTime;', '');
    shader.vertexShader = own(shader.vertexShader)
      .replace('#include <common>', `#include <common>${SHARED}\nattribute vec4 aWater;${GAPS_GLSL}`)
      // After anything the painted shader did to the vertex.
      .replace('#include <morphtarget_vertex>', `
  vWet = aWater;
  // A thread that winds down wavers and swells, and both go down it with the water.
  if (aWater.x > 6.5 && aWater.x < 7.5) {
    float tau = aWater.y - mod(uWaterTime, 50.0);
    transformed = position + smoothstep(0.0, 0.6, aWater.y) * (0.015 * sin(tau * 12.566371 + sin(tau * 2.513274)) * normal + 0.022 *
      vec3(sin(aWater.y * 5.3 - uWaterTime * 5.3 + aWater.w * 40.0), sin(aWater.y * 6.7 - uWaterTime * 6.7), cos(aWater.y * 4.9 - uWaterTime * 4.9 + aWater.w * 70.0)));
  }
  // A drip comes out of the thread, hangs under it, lets go, and is in the pool when the next one starts.
  if (aWater.x > 7.5) {
    float t = fract(uWaterTime / aWater.w + aWater.z) * aWater.w, hang = aWater.w - sqrt(aWater.y / 4.905), fell = max(0.0, t - hang);
    transformed = position;
    transformed.y += aWater.x - 8.0 - min(aWater.x - 8.0, ${DRIP_HANGS}) * smoothstep(0.0, hang, t) - 4.905 * fell * fell;
  }${PLACE_GLSL}
  vec4 wetAt = wetPlace * vec4(transformed, 1.0);
  // It flows round what stands in it.
  if (aWater.x > 6.5 && aWater.x < 7.5) {
    vec3 by = roundGaps(wetAt.xyz);
    wetAt.xyz += by;
    transformed += by * mat3(wetPlace) / (wetScale * wetScale);
  }
  vWetAt = vec4(wetAt.xyz, wetScale);
#include <morphtarget_vertex>`);
    for (const [from, to] of HANDOVER) shader.fragmentShader = shader.fragmentShader.replace(from, to);
    shader.fragmentShader = own(shader.fragmentShader)
      .replace('#include <common>', `#include <common>${SHARED}${RIPPLE_GLSL}${WAVES_GLSL}${SKY_GLSL}
uniform vec4 uHit;
const vec3 wetLight = vec3(${(glows ? GLOW : LIGHT).join(', ')});
const bool wetRings = ${rings.length > 0};
${ringsAt(rings)}
float wetGrain(vec2 at) { return texture2D(uGrain, at).r - ${GRAIN_MEAN}; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>${FRAGMENT_START}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${FRAGMENT_WATER}`)
      .replace('#include <fog_fragment>', FRAGMENT_SKY);
  };
  // The rings are written into the shader, so a fountain that has them has a program of its own.
  const rung = rings.length > 0 ? `|${ringsAt(rings)}` : '';
  m.customProgramCacheKey = () => `${key}|model-water-v12${rung}`;
  m.needsUpdate = true;
}
