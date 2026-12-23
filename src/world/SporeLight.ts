import * as THREE from 'three';
import { waterClock } from './Water';

/** Hand-painted islands in spore_glaze.jpg. Identify each piece by its UV
 * rectangle so only the four floating caps move, without extra draw calls. */
export function patchSporeGlaze(m: THREE.Material): void {
  if (m.userData.sporeGlaze) return;
  m.userData.sporeGlaze = true;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterClock;
    const params = `
uniform float uWaterTime;
varying vec2 vPaint;
varying float vPulse;`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>' + params)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vPaint = vMapUv * vec2(2048.0, 1024.0);
  vPulse = 0.5 + 0.5 * sin(1.5707963 * uWaterTime - 0.45);
  if (vPaint.x > 896.0 && vPaint.x < 1408.0 && vPaint.y > 608.0 && vPaint.y < 816.0) {
    float phase = (position.x < 0.0 ? 0.12 : 0.38) + (position.y < 2.9 ? 0.51 : 0.0);
    vPulse = 0.5 + 0.5 * sin(1.5707963 * uWaterTime - 0.65 - phase);
    transformed.y += 0.055 * sin(1.5707963 * uWaterTime + 6.2831853 * phase);
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>' + params)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  float edge = 1.0 - abs(dot(normalize(vViewPosition), normal));
  float rim = smoothstep(0.58, 0.99, edge);
  float power = 0.54 + 0.37 * vPulse;
  vec3 shine = vec3(0.11, 0.08, 0.19) * rim;
  if (vPaint.y < 416.0) {
    float gleam = sin(vPaint.x * 0.051 + sin(vPaint.y * 0.1) + 1.4 * uWaterTime);
    power += 0.43 * smoothstep(0.70, 1.0, gleam) * diffuseColor.b;
  } else if (vPaint.y < 608.0) {
    power += 0.51 * vPulse + 0.30 * diffuseColor.g;
  } else if (vPaint.x > 896.0) {
    if (vPaint.y > 816.0) {
      power = 0.34 + 0.24 * vPulse;
      shine *= 0.24;
    } else {
      if (vPaint.x > 1792.0) {
        float crystal = 0.5 + 0.5 * sin(1.5707963 * uWaterTime - 1.75);
        power = 0.45 + 1.81 * crystal;
      } else if (vPaint.x > 1408.0) {
        float pearl = 0.5 + 0.5 * sin(1.5707963 * uWaterTime);
        diffuseColor.rgb *= vec3(0.58, 0.80, 1.0);
        power = 0.37 + 0.63 * pearl;
        shine += rim * vec3(0.26, 0.44, 0.59);
      } else {
        power = 0.46 + 0.83 * vPulse;
      }
    }
  }
  totalEmissiveRadiance += diffuseColor.rgb * power + shine;`);
  };
  m.customProgramCacheKey = () => 'spore-glaze';
}

/** One additive pass for all the soft light around the fountain. The quads
 * expand only in the colour pass, leaving no rectangular shadow casters. */
export function sporeHalos(): { geometry: THREE.BufferGeometry; material: THREE.MeshBasicMaterial } {
  const positions: number[] = [], weights: number[] = [], colors: number[] = [], indices: number[] = [];
  const add = (x: number, y: number, z: number, radius: number, delay: number, strength: number, tint: number) => {
    const first = positions.length / 3;
    const c = new THREE.Color(tint);
    for (const [u, v] of [[-1,-1], [1,-1], [1,1], [-1,1]]) {
      positions.push(x, y, z);
      weights.push(u, v, radius, delay);
      colors.push(c.r * strength, c.g * strength, c.b * strength);
    }
    indices.push(first, first+1, first+2, first, first+2, first+3);
  };
  add(0, 4.706, 0, 1.17, 0, 0.30, 0x93deff);
  add(0, 5.06, 0, 1.52, 0.45, 0.18, 0xb58aff);
  add(-1.19, 3.93, -0.44, 0.72, 0.77, 0.32, 0xff98cc);
  add(1.13, 3.22, -0.38, 0.79, 1.03, 0.32, 0xff98cc);
  add(-1.13, 2.55, 0.41, 0.71, 1.28, 0.32, 0xff98cc);
  add(1.63, 1.89, 0.35, 0.53, 1.54, 0.32, 0xff98cc);
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * i / 4;
    add(3.21 * Math.sin(a), 0.42, 3.21 * Math.cos(a), 0.87, 1.75, 0.50, 0xdc63ff);
    add(1.51 * Math.sin(a), 5.38, 1.51 * Math.cos(a), 0.91, 0.53, 0.11, 0x9963ff);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aHalo', new THREE.Float32BufferAttribute(weights, 4));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.AdditiveBlending, fog: false,
  });
  material.name = 'spore_glow_halos';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterClock;
    const params = '\nvarying vec2 vHalo;\nvarying float vLight;\n';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>' + params + 'attribute vec4 aHalo;\nuniform float uWaterTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vHalo = aHalo.xy;
  vLight = 0.5 + 0.5 * sin(uWaterTime * 1.5707963 - aHalo.w);
  mat3 basis = mat3(modelViewMatrix);
  #ifdef USE_INSTANCING
    basis *= mat3(instanceMatrix);
  #endif
  // Rotate the disc to the camera, pushing its centre just outside the surface.
  vec3 offset = vec3(aHalo.xy * (0.87 + 0.18 * vLight), 0.37) * aHalo.z;
  transformed += offset * basis / max(0.0001, length(basis[0]));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>' + params)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float d2 = dot(vHalo, vHalo);
  diffuseColor.a *= (0.20 + 0.80 * vLight) * max(0.0, exp(-4.9 * d2) - 0.008);`);
  };
  material.customProgramCacheKey = () => 'spore-halos';
  return { geometry, material };
}
