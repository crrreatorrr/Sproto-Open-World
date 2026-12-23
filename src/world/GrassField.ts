import * as THREE from 'three';
import { decodeCellBin } from '../content/world/codec';
import { CELL_SIZE, cellOf, type CellData, type PropKind } from '../content/world/format';
import { GRASS_CANDIDATES, GRASS_FAR, GRASS_NEAR, GRASS_STEP, GRASS_STRIDE, type GrassTufts, gatherGrass, scatterGrass } from './grassScatter';
import { distanceToCell, type ViewQuality } from './rings';

/** The player's 3 × 3 cells: the most the grass radius can touch at once. */
const SLOTS = 9;
const SEGMENTS = 5;
/** A cell keeps its grass this far past the draw distance, so walking along an edge doesn't rebuild it. */
const KEEP_MARGIN = 8;
/** Share of the grass's distances (`GRASS_NEAR`, `GRASS_FAR`) per graphics quality. The tufts drawn go with its square. */
export const GRASS_REACH: Readonly<Record<ViewQuality, number>> = { low: 0.6, medium: 1, high: 1 };

/** Where the grass reads a cell from: its raw payload, once its terrain is showing. */
export interface GrassSource {
  grassSource(cx: number, cz: number): { bin: ArrayBuffer; json: CellData } | null;
}

interface Slot extends GrassTufts {
  active: boolean;
  cx: number;
  cz: number;
}

/** Long arched blades at the centre, shorter broad leaves around them and a pair of optional oat stalks. */
function tuftGeometry(near: boolean): THREE.InstancedBufferGeometry {
  const positions: number[] = [], blade: number[] = [], index: number[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = i * 2.4, s = Math.sin(angle), c = Math.cos(angle);
    const stem = i >= 8;
    const height = stem ? 1.31 : 1.05 - 0.061 * i;
    const lean = stem ? 0.32 : 0.35 + 0.044 * i;
    const width = 0.029 + 0.006 * (i % 3);
    // Each row twists a little on the way to the tip. A brighter edge suggests a folded leaf.
    const row = (t: number, w: number, grain = 0) => {
      const r = 0.05 + lean * t * (0.6 + 0.4 * t);
      const v = positions.length / 3;
      for (const side of w ? [-1, 1] : [0]) {
        const u = side * w + 0.13 * Math.sin(angle * 3) * t * t;
        const f = r + side * w * (t - 0.35);
        positions.push(s * f + c * u, height * t + side * w * t, c * f - s * u);
        blade.push(t, side, i, grain);
      }
      if (t > 0) {
        index.push(v - 2, v - 1, v);
        if (w) index.push(v, v - 1, v + 1);
      }
    };
    const steps = near ? SEGMENTS : 2;
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      if (stem) row(t, 0.009);
      else row(t, width * (0.86 + 0.34 * t - t * t));
    }
    if (stem) {
      // Paired grains along the arched tip collapse to one tapered head at distance.
      if (near) {
        for (let j = 0; j < 3; j++) {
          row(0.83 + j * 0.06, 0.04 - j * 0.005, 1);
          row(0.86 + j * 0.06, 0.015, 0.62);
        }
      } else row(0.91, 0.034, 1);
    }
    row(1, 0, stem ? 1 : 0);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('aBlade', new THREE.Float32BufferAttribute(blade, 4));
  // Upward lighting keeps the two sides of a blade consistent and avoids flat shading.
  const up = new Float32Array(positions.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  g.setIndex(index);
  return g;
}

const GRASS_VERTEX_PARS = /* glsl */ `
attribute vec4 aPlace;
attribute vec4 aShape;
attribute vec4 aBlade;
uniform vec2 uFocus;
uniform vec2 uRange;
uniform float uTime;
varying vec3 vGrassColor;
`;

/**
 * Density by distance is the same smoothstep as grassDensity(): a tuft shows while the density is
 * above its rank, and grows in over the last stretch, so it never pops.
 */
const GRASS_BEGIN_VERTEX = /* glsl */ `
float gTip = aBlade.x;
vec2 gAway = aPlace.xz - uFocus;
float gDist = length(gAway);
float gKeep = 1.0 - smoothstep(uRange.x, uRange.y, gDist);
float gFade = clamp((gKeep - aPlace.w) * 10.0, 0.0, 1.0);
float gWarm = clamp(aShape.z, 0.0, 1.0);
float gHabit = aShape.w;
float gRand = fract(gHabit * (aBlade.z + 1.7) + aBlade.z * 0.47);
float gHeight = aShape.y * (0.8 + 0.32 * gRand);
float gSpread = (0.6 + 0.53 * aShape.y) * (1.14 - 0.28 * gHabit);
float gArch = 1.4 + 0.77 * gRand - 0.62 * aShape.y;
if (aBlade.z >= 8.0) {
  if (gWarm + gHabit * 0.46 < 1.03) gFade = 0.0;
  gArch = 1.21;
}
float gC = cos(aShape.x), gS = sin(aShape.x);
vec2 gFan = mat2(gC, -gS, gS, gC) * position.xz * gSpread;
float gPhase = uTime * 1.7 + aPlace.x * 0.33 + aPlace.z * 0.27;
vec2 gWind = vec2(sin(gPhase) + 0.27 * sin(2.3 * gPhase + gRand * 3.0), cos(gPhase * 0.8 + 1.3)) * 0.14;
vec2 gPush = gAway / max(gDist, 0.001) * (1.0 - smoothstep(0.35, 1.5, gDist)) * 0.62;
vec3 transformed = vec3(gFan.x, position.y * gHeight * (1.0 + gArch * (0.83 - gTip)), gFan.y);
transformed.xz += (gWind + gPush + vec2(0.45, 0.16)) * gTip * gTip * gHeight;
transformed = aPlace.xyz + transformed * gFade;

vec3 gRoot = mix(vec3(0.018, 0.08, 0.045), vec3(0.079, 0.12, 0.027), gWarm);
vec3 gLight = mix(vec3(0.15, 0.52, 0.22), vec3(0.52, 0.68, 0.085), smoothstep(0.0, 0.62, gWarm));
gLight = mix(gLight, vec3(0.91, 0.56, 0.081), smoothstep(0.66, 1.0, gWarm));
gLight = mix(gLight, vec3(0.075, 0.32, 0.14), smoothstep(0.52, 0.85, aShape.y) * (1.0 - smoothstep(0.5, 0.74, gWarm)));
vGrassColor = mix(gRoot, gLight, gTip) * (0.63 + 0.63 * gRand + 0.19 * aBlade.y);
vGrassColor = mix(vGrassColor, vec3(0.97, 0.46, 0.06) * (0.9 + 0.18 * aBlade.y), aBlade.w);
`;

function grassMaterial(uniforms: Record<string, THREE.IUniform>): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  mat.name = 'grass';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${GRASS_VERTEX_PARS}`)
      .replace('#include <begin_vertex>', GRASS_BEGIN_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrassColor;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vGrassColor;')
      // Double-sided faces would flip the normal on their backs and go dark.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
  };
  mat.customProgramCacheKey = () => 'grass-v2';
  return mat;
}

/** One batch for smooth foreground ribbons and one for the simpler distant tufts. */
export class GrassField {
  readonly root = new THREE.Group();
  private readonly uniforms = {
    uFocus: { value: new THREE.Vector2() },
    uRange: { value: new THREE.Vector2(GRASS_NEAR, GRASS_FAR) },
    uTime: { value: 0 },
  };
  private readonly material = grassMaterial(this.uniforms);
  private readonly depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  private readonly batches = [this.batch(true), this.batch(false)];
  private readonly slots: Slot[] = [];
  private readonly centre = new THREE.Vector2(Infinity, Infinity);
  private reach = 1;

  constructor(
    private readonly channel: number,
    private readonly kinds: Readonly<Record<string, PropKind>>,
    private readonly range: { min: number; max: number },
  ) {
    this.root.name = 'grass';
    this.depth.onBeforeCompile = this.material.onBeforeCompile;
    for (let i = 0; i < SLOTS; i++) {
      this.slots.push({ tufts: new Float32Array(GRASS_CANDIDATES * GRASS_STRIDE), active: false, cx: 0, cz: 0, count: 0 });
    }
  }

  private batch(near: boolean) {
    // The foreground disc is narrower than a cell, so it can overlap at most four.
    const tufts = new Float32Array((near ? 4 : SLOTS) * GRASS_CANDIDATES * GRASS_STRIDE);
    const buffer = new THREE.InstancedInterleavedBuffer(tufts, GRASS_STRIDE);
    buffer.setUsage(THREE.DynamicDrawUsage);
    const geometry = tuftGeometry(near);
    geometry.setAttribute('aPlace', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
    geometry.setAttribute('aShape', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
    geometry.instanceCount = 0;
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.frustumCulled = false; // Centred on the player. The base geometry has no world positions.
    mesh.receiveShadow = true;
    if (near) {
      // Only two long blades cast shadows. Their wind and player bend match the colour pass.
      mesh.castShadow = true;
      mesh.customDepthMaterial = this.depth;
      mesh.onBeforeShadow = () => geometry.setDrawRange(0, 2 * (2 * SEGMENTS - 1) * 3);
      mesh.onAfterShadow = () => geometry.setDrawRange(0, Infinity);
    }
    this.root.add(mesh);
    return { geometry, tufts, buffer, count: 0 };
  }

  get enabled(): boolean {
    return this.root.visible;
  }

  set enabled(on: boolean) {
    this.root.visible = on;
  }

  /** How far the grass grows, by graphics quality: the same meadow, its edge closer to the player. */
  setQuality(quality: ViewQuality): void {
    this.reach = GRASS_REACH[quality];
    this.uniforms.uRange.value.set(GRASS_NEAR, GRASS_FAR).multiplyScalar(this.reach);
    // Gathered again on the next frame.
    this.centre.set(Infinity, Infinity);
  }

  /** One frame around (x, z): let go of far cells, scatter the nearest missing one, set the counts. */
  update(x: number, z: number, seconds: number, source: GrassSource): void {
    if (!this.enabled) return;
    this.uniforms.uFocus.value.set(x, z);
    this.uniforms.uTime.value = seconds % 3600;
    const [px, pz] = cellOf(x, z);
    for (const s of this.slots) {
      if (!s.active) continue;
      const far = Math.max(Math.abs(s.cx - px), Math.abs(s.cz - pz)) > 1 || distanceToCell(x, z, s.cx, s.cz, CELL_SIZE) > GRASS_FAR + KEEP_MARGIN;
      if (far) s.active = false;
    }
    this.scatterNearest(x, z, px, pz, source);
    if (this.centre.distanceToSquared(this.uniforms.uFocus.value) < GRASS_STEP ** 2) return;
    this.centre.set(x, z);
    for (const b of this.batches) b.count = 0;
    for (const s of this.slots) if (s.active) gatherGrass(this.batches, s, x, z, this.reach);
    for (const b of this.batches) {
      b.geometry.instanceCount = b.count;
      if (b.count) {
        b.buffer.clearUpdateRanges();
        b.buffer.addUpdateRange(0, b.count * GRASS_STRIDE);
        b.buffer.needsUpdate = true;
      }
    }
  }

  private scatterNearest(x: number, z: number, px: number, pz: number, source: GrassSource): void {
    let best: { cx: number; cz: number; data: { bin: ArrayBuffer; json: CellData } } | null = null;
    let bestDist: number = GRASS_FAR;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = px + dx, cz = pz + dz;
        const d = distanceToCell(x, z, cx, cz, CELL_SIZE);
        if (d >= bestDist || this.slots.some((s) => s.active && s.cx === cx && s.cz === cz)) continue;
        const data = source.grassSource(cx, cz);
        if (!data) continue;
        best = { cx, cz, data };
        bestDist = d;
      }
    }
    const slot = this.slots.find((s) => !s.active);
    if (best && slot) this.fill(slot, best.cx, best.cz, best.data);
  }

  private fill(s: Slot, cx: number, cz: number, data: { bin: ArrayBuffer; json: CellData }): void {
    const { heights, splat } = decodeCellBin(data.bin, this.range);
    s.count = scatterGrass(s.tufts, heights, splat, this.channel, data.json, this.kinds, cx, cz);
    s.active = true;
    s.cx = cx;
    s.cz = cz;
    this.centre.set(Infinity, Infinity);
  }

  dispose(): void {
    for (const b of this.batches) b.geometry.dispose();
    this.material.dispose();
    this.depth.dispose();
    this.root.clear();
  }
}
