import * as THREE from 'three';
import { waterClock } from './Water';

/** Suspended Rain. The metal cube is axis-aligned, centred on the local Y axis.
 * Reflect its actual bounds analytically in the pool without a second render.
 * The falling threads have real gaps. The splash particles reuse the water draw.
 */
export function patchRainWater(m: THREE.Material): void {
  if (m.userData.rainWater) return;
  m.userData.rainWater = true;
  if (m instanceof THREE.MeshStandardMaterial) m.roughness = 0.24;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRainTime = waterClock;
    const common = `
uniform float uRainTime;
varying vec3 vRainPos;
varying vec2 vRainUV;`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>' + common)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vRainUV = uv;
  vRainPos = position;
  if (uv.x > 0.75) {
    float seed = (uv.x - 0.81) / 0.18;
    float duration = 0.19 + uv.y * 0.34;
    float t = fract(uRainTime / duration + seed * 23.0);
    float angle = seed * 6.2831853;
    transformed.xz += vec2(cos(angle),sin(angle)) * t * duration;
    transformed.y += 4.905 * duration * duration * t * (1.0 - t) - 0.012;
  } else if (uv.x > 0.25) {
    transformed.xz += 0.009 * uv.y * sin(position.zx * 56.0 + uv.y * 7.0 - uRainTime * 15.0);
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>' + common)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float time = uRainTime;
  if (vRainUV.x < 0.25) {
    vec2 p = vRainPos.xz;
    float radius = length(p);
    float wave = sin(radius * 33.0 - time * 6.0 + sin(p.y * 7.0 - time) + 0.49*cos(p.x*16.0+time) + 0.3*sin(27.0*p.y - 1.72*time));
    float glimmer = sin(p.x * 11.3 + time + sin(p.y * 8.0 + time));
    vec2 slope = vec2(glimmer + wave, sin(p.y * 20.0 - time * 1.4 + glimmer) - wave);
    vec3 eye = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
    vec3 ray = reflect(-eye, normalize(vec3(slope.x * 0.024, 1.0, slope.y * 0.024)));
    // Slab intersection, with small direction components kept finite.
    vec3 invRay = mix(vec3(-1.0),vec3(1.0),step(vec3(0.0),ray)) / max(abs(ray),vec3(0.0001));
    vec3 a = (vec3(-1.34,1.72,-1.34) - vRainPos) * invRay;
    vec3 b = (vec3( 1.34,4.40, 1.34) - vRainPos) * invRay;
    vec3 lo = min(a,b), hi = max(a,b);
    float enter = max(max(lo.x,lo.z),lo.y);
    float leave = min(min(hi.x,hi.z),hi.y);
    float shadow = smoothstep(-0.06,0.06,leave - max(enter,0.0));
    vec2 canopy = p + slope * 0.15;
    float light = sin(canopy.x * 2.3 + 1.5 * sin(canopy.y * 2.9)) +
                  sin(canopy.y * 3.6 + canopy.x * 2.3);
    vec3 pond = mix(vec3(0.021,0.054,0.047), vec3(0.082,0.154,0.115),0.5+0.24*light);
    pond += vec3(0.72,0.315,0.041) * smoothstep(0.48,1.91,light + 0.29*wave) *
            (0.43 + 0.29 * wave + 0.28 * glimmer);
    pond += vec3(0.17,0.19,0.21)*smoothstep(1.31,2.0,glimmer+wave);
    pond = mix(pond,vec3(0.037,0.029,0.026)+0.015*light,0.84*shadow);
    pond += (0.036+0.059*shadow) * smoothstep(0.78,1.0,wave) * (0.55+0.45*glimmer);
    // The impact traces the square perimeter of the inset nozzle plate, then disperses.
    vec2 q = abs(p) - vec2(0.90);
    float d = length(max(q,0.0)) + min(max(q.x,q.y),0.0);
    float foam = 1.0 - smoothstep(0.02,0.21,abs(d + 0.08*wave + 0.06*glimmer));
    foam += 0.31*exp(-2.5*abs(d)) * smoothstep(0.68,1.0,sin(abs(d)*30.0-7.0*time + glimmer));
    vec3 surface = mix(pond,vec3(0.84,0.96,0.91),clamp(foam,0.0,1.0));
    diffuseColor.rgb = surface * 0.67;
    totalEmissiveRadiance += surface * 0.40;
  } else {
    float phase = vRainUV.x * 461.0;
    float moving = vRainUV.y * 19.0 - time * 31.0;
    float sparkle = smoothstep(0.48,1.0,sin(moving+phase) + 0.38*sin(2.2*moving-phase));
    float foot = smoothstep(0.67,1.0,vRainUV.y);
    float white = vRainUV.x > 0.75 ? 1.0 : 0.11 + 0.68*sparkle + 0.20*foot;
    diffuseColor.rgb = mix(diffuseColor.rgb*0.57,vec3(1.0,0.97,0.88),white);
    totalEmissiveRadiance += diffuseColor.rgb * (0.31 + 0.54*white);
  }`);
  };
  m.customProgramCacheKey = () => 'maple-suspended-rain-v1';
  m.needsUpdate = true;
}
