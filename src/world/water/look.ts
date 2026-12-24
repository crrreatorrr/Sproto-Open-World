import * as THREE from 'three';
import { SLOPE_RANGE } from './features';
import { GAPS } from './sheet';
import { waveMap } from './waveMap';

/**
 * What every water material shares: the ripple grid's texture, the painted grain the streaks and foam
 * are cut from, and the colours. Materials are compiled once, against a still 1 x 1 texture, and the
 * engine later swaps in the live one, so nothing compiles again.
 */

function still(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 0, 128]), 1, 1);
  t.needsUpdate = true;
  return t;
}
export const STILL = still();

/** Rocks and falls the rivers and pools can draw foam round at once. */
export const STIRS = 8;

export const waterLook = {
  uRipple: { value: STILL as THREE.Texture },
  /** The grid's corner (x, z), 1 / its size, and the height of the water it covers. */
  uRippleBox: { value: new THREE.Vector4(0, 0, 0, -1e6) },
  /** A second, smaller grid, where something thrown has landed out of the first one's reach. */
  uFar: { value: STILL as THREE.Texture },
  uFarBox: { value: new THREE.Vector4(0, 0, 0, -1e6) },
  uGrain: { value: STILL as THREE.Texture },
  /** Waves, cells and lumps in one small tile (`makeWaves`). */
  uWaves: { value: STILL as THREE.Texture },
  /** The haze over the water, as fogColor has it above: under water that is the murk's. */
  uHaze: { value: new THREE.Color(1, 1, 1) },
  /** 1, or 0 on low quality: whether to draw the finest layer of everything. */
  uFine: { value: 1 },
  /** What stands or falls in the water near by (x, y, z), and how wide it is (m): a fall's foot, or, less than 0, a rock. */
  uStirs: { value: Array.from({ length: STIRS }, () => new THREE.Vector4()) },
  /** Bodies in falling water: the place and radius of the gap each leaves (sheet.ts). */
  uGaps: { value: Array.from({ length: GAPS }, () => new THREE.Vector4(0, -1e6, 0, 0)) },
  /** The last thing to drop into a well: where (x, z), how many seconds ago, and how hard (0: nothing yet). */
  uHit: { value: new THREE.Vector4() },
};

/** Make the waves, once, for the first water there is, as fountains and falls show before the engine has loaded. They are never thrown away. */
export function makeWaves(): void {
  if (waterLook.uWaves.value === STILL) waterLook.uWaves.value = waveMap();
}

/** Something drops into the water at a point in the world, `size` 0 to 1. The water engine answers, once it runs. */
export const waterHit: { splash: ((x: number, y: number, z: number, size: number) => void) | null } = { splash: null };

const vec3 = (hex: number): string => {
  const c = new THREE.Color(hex);
  return `vec3(${[c.r, c.g, c.b].map((v) => v.toFixed(4)).join(', ')})`;
};
export const DEEP = vec3(0x1f9ea8);
export const SHALLOW = vec3(0x58d3c4);
export const FOAM = vec3(0xf2fbfb);

/** The grain's average: it is not a half. */
export const GRAIN_MEAN = '0.33';

/** `rippleAt(world position)`: slope along x and z, foam, height (about -1 to 1). Nothing outside the grid. */
export const RIPPLE_GLSL = `
uniform sampler2D uRipple;
uniform vec4 uRippleBox;
uniform sampler2D uFar;
uniform vec4 uFarBox;
uniform sampler2D uGrain;
vec4 rippleIn(sampler2D grid, vec4 box, vec3 w) {
  vec2 uv = (w.xz - box.xy) * box.z;
  vec2 e = min(uv, 1.0 - uv);
  float inside = smoothstep(0.0, 0.06, min(e.x, e.y)) * (1.0 - smoothstep(3.0, 4.0, abs(w.y - box.w)));
  vec4 t = texture2D(grid, uv) * 255.0;
  return vec4((t.xy - 128.0) / 127.0 * ${SLOPE_RANGE.toFixed(2)}, t.z / 255.0, (t.w - 128.0) / 127.0) * inside;
}
vec4 rippleAt(vec3 w) { return rippleIn(uRipple, uRippleBox, w) + rippleIn(uFar, uFarBox, w); }`;

/**
 * `wavesAt(place)`: the slope of some small waves along x and z (-1 to 1), the edges of the cells between them
 * (0 to 1: light through ripples, or the lace that foam makes), and their height (0 to 1). It repeats every 1.
 */
export const WAVES_GLSL = `
uniform sampler2D uWaves;
uniform float uFine;
vec4 wavesAt(vec2 at) {
  vec4 t = texture2D(uWaves, at);
  return vec4((t.xy * 255.0 - 128.0) / 127.0, t.zw);
}`;

/**
 * `skyIn(up, haze)`: what a level pool mirrors where the ray goes up by `up` (0 to 1): the far bank, then the bright
 * sky over it, then the blue overhead. All of it is made from the fog's colour, so storms, dreams and caves follow.
 */
export const SKY_GLSL = `
vec3 skyIn(float up, vec3 haze) {
  vec3 low = mix(haze * vec3(0.20, 0.42, 0.42), haze * vec3(0.84, 0.97, 1.02), smoothstep(0.05, 0.24, up));
  return mix(low, haze * vec3(0.30, 0.60, 0.88), smoothstep(0.24, 0.80, up));
}`;

/** `roundGaps(p)`: how far to move the drop at p so that it flows round the bodies in its way. */
export const GAPS_GLSL = `
uniform vec4 uGaps[${GAPS}];
vec3 roundGaps(vec3 p) {
  vec3 by = vec3(0.0);
  for (int i = 0; i < ${GAPS}; i++) {
    vec3 o = p - uGaps[i].xyz;
    float d = max(length(o), 0.01);
    by += o / d * max(0.0, uGaps[i].w - d);
  }
  return by;
}`;
