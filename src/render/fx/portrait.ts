import { type Material, Vector3 } from 'three';
import layout from './portraitLayout.json';

type Role = keyof typeof layout;
function roleOf(key: string): Role | undefined {
  const role = key.slice(key.indexOf('_') + 1) as Role;
  if (!Object.hasOwn(layout, role)) return;
  // Only the final nine paintings belong to crowd batches.
  const crowd = ['villager', 'farmhand', 'shopper', 'child', 'guard', 'monk', 'pilgrim', 'porter', 'traveller'].includes(role);
  if (key === (crowd ? 'crowd_' : 'npc_') + role) return role;
}

export function isPortrait(key: string): boolean {
  return roleOf(key) !== undefined;
}

export function portraitSeed(identity: string): number {
  let h = 2166136261;
  for (let i = 0; i < identity.length; i++) h = Math.imul(h ^ identity.charCodeAt(i), 16777619);
  return h >>> 0;
}

function ease(t: number): number {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

/** Stateless so a walk, a batch reorder or a dropped frame can't reset a blink.
 * x is lid closure, y a smile, z a small, slightly earlier lift of the brows. */
export function posePortrait(out: Vector3, timeSeconds: number, seed: number): void {
  const pace = 0.94 + (seed & 255) * (0.12 / 255);
  const t = timeSeconds * pace + (seed >>> 8) * (53 / 16777216);
  const cycle = t % 16.8;
  const since = cycle - (cycle >= 12.2 ? 12.2 : cycle >= 8.9 ? 8.9 : cycle >= 3.5 ? 3.5 : 0);
  // Quick close, a short rest, then a softer release. Occasionally blink twice.
  const b = since > 0.3 && cycle < 0.7 && (seed & 4) ? since - 0.35 : since;
  const blink = ease(b / 0.083) * ease((0.239 - b) / 0.119);
  const s = (t + (seed % 71) * 0.13) % 9.7;
  const smile = ease(s / 0.66) * ease((2.43 - s) / 1.18);
  const lift = ease(s / 0.41) * ease((1.56 - s) / 0.94)
    + 0.54 * ease((s - 5.3) / 0.37) * ease((6.56 - s) / 0.83);
  out.set(blink, smile, lift);
}

// Coordinates match the 420 x 312 drawing in art/tools/residents/expressions.mjs.
// Keep the existing map and lighting. Only pixels on the portrait island move.
const PAINT = /* glsl */ `
  vec2 scalePx = vec2(116.,114.) / (256. * vec2(420.,312.));
  vec2 p = (vMapUv - vec2(0.,120./256.)) / scalePx;
  vec2 uv = vMapUv;
  float x = abs(p.x - 210.);
  float dx = x - eyeLayout.x;
  float dy = p.y - eyeLayout.y;
  // Wardens have a reserved resting expression and a smaller smile.
  float grin = vPortrait.y * (eyeLayout.w < 0. ? .38 : 1.);
  if (abs(dx) < 65. && abs(dy + 33.) < 85.) {
    float side = 1. - smoothstep(40.,65.,abs(dx));
    float brow = 1. - smoothstep(18.,40.,abs(dy + 61.));
    float raise = vPortrait.z * (8. + 2. * sign(p.x - 210.));
    uv.y += side * (brow * (raise - 2. * vPortrait.x)
      + 5. * grin * (1. - smoothstep(8.,32.,abs(dy - 21.)))) * scalePx.y;
  }
  if (x < 85. && abs(p.y - 228.) < 37.) {
    float w = grin * (1. - smoothstep(55.,85.,x)) * (1. - smoothstep(19.,37.,abs(p.y - 228.)));
    uv += w * vec2((210. - p.x) * .105, smoothstep(5.,50.,x) * 8. - 1.) * scalePx;
  }
  vec4 pigment = texture2D(map, uv);
  float blink = max(vPortrait.x, eyeLayout.w * smoothstep(.75,1.,grin));
  if (blink > 0. && abs(dx) < 48. && abs(dy) < 49.) {
    // Sweep over the iris rather than flattening it. The thin arc follows the moving lid.
    float arch = min(1., dx * dx / 1156.);
    float mid = mix(13. - 8. * arch, -10. + 14. * arch, grin);
    float top = mix((-39. + 30. * arch) * eyeLayout.z, mid, blink);
    float bottom = mix((32. - 16. * arch) * eyeLayout.z, mid, blink);
    float lid = 1. - smoothstep(-2.,2.,min(dy - top, bottom - dy));
    lid = mix(lid, 1., smoothstep(.87,1.,blink));
    float mask = smoothstep(0.,.22,blink) * (1. - smoothstep(37.,48.,abs(dx)))
      * (1. - smoothstep(32.,46.,abs(dy)));
    vec3 skin = textureLod(map,vec2(58.,161.)/256.,1.).rgb;
    float lash = (1. - smoothstep(2.5,6.,abs(dy - top))) * (1. - smoothstep(26.,35.,abs(dx)));
    pigment.rgb = mix(pigment.rgb,skin * vec3(.99,.94,.92),lid * mask);
    pigment.rgb = mix(pigment.rgb,vec3(.065,.018,.022),lash * mask);
  }
  diffuseColor *= pigment;
`;

/** Own the material before binding. One shader variant per material type, including
 * the instanced path which reads a separate pose for each figure in the draw. */
export function bindPortrait(material: Material, key: string): Vector3 {
  const pose = new Vector3();
  const role = roleOf(key);
  if (!role) return pose;
  const [spacing, open, vertical] = layout[role];
  const warden = role === 'rowan' || role === 'alder';
  const joyful = role === 'ice_fisher_b' || role === 'monk';
  const eyes = new Float32Array([spacing, 119 + vertical, open, warden ? -1 : joyful ? 1 : 0]);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.eyeLayout = { value: eyes };
    shader.uniforms.facePose = { value: pose };
    shader.vertexShader = `
      varying vec3 vPortrait;
      #ifdef USE_INSTANCING
        attribute vec3 portraitPose;
      #else
        uniform vec3 facePose;
      #endif
    ` + shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      #ifdef USE_INSTANCING
        vPortrait = portraitPose;
      #else
        vPortrait = facePose;
      #endif
    `);
    shader.fragmentShader = 'varying vec3 vPortrait; uniform vec4 eyeLayout;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', PAINT);
  };
  material.customProgramCacheKey = () => 'sow-portrait';
  material.needsUpdate = true;
  return pose;
}
