import * as THREE from 'three';
import { SLOPE_RANGE } from './features';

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

export const waterLook = {
  uRipple: { value: STILL as THREE.Texture },
  /** The grid's corner (x, z), 1 / its size, and the height of the water it covers. */
  uRippleBox: { value: new THREE.Vector4(0, 0, 0, -1e6) },
  uGrain: { value: STILL as THREE.Texture },
};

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
uniform sampler2D uGrain;
vec4 rippleAt(vec3 w) {
  vec2 uv = (w.xz - uRippleBox.xy) * uRippleBox.z;
  vec2 e = min(uv, 1.0 - uv);
  float inside = smoothstep(0.0, 0.06, min(e.x, e.y)) * (1.0 - smoothstep(3.0, 4.0, abs(w.y - uRippleBox.w)));
  vec4 t = texture2D(uRipple, uv) * 255.0;
  return vec4((t.xy - 128.0) / 127.0 * ${SLOPE_RANGE.toFixed(2)}, t.z / 255.0, (t.w - 128.0) / 127.0) * inside;
}`;
