import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WaterBody } from '../content/world/format';
import { GeometryBatch } from './GeometryBatch';

/**
 * The world's water, drawn from the manifest's `water` list (tools/bake-world.ts carves the beds).
 * Visual only: the player wades on the terrain under it.
 *
 * Rivers are ribbons along their sampled line, cut into ~64 m pieces; pools are discs. The pieces
 * are merged into one part per 256 m tile, a tile past the fog's far edge is hidden, and all the
 * tiles are one draw. The look follows the concept art: faceted turquoise, lighter toward the banks, white
 * foam at the edges and wherever the surface falls steeply (the ribbon turns into a falling
 * sheet there). The vertex shader rolls slow waves along the flow, and flat shading turns the
 * moving vertices into shifting facets.
 *
 * Prop parts made with the kits' `fx_water` material (waterfall sheets, mist, foam rings) share
 * one clock: `patchFlowingWater` scrolls bright streaks down their UVs.
 */

/** Seconds, shared by every water material. WorldSession advances it each frame. */
export const waterClock = { value: 0 };

const DEEP = new THREE.Color(0x1f9ea8);
const SHALLOW = new THREE.Color(0x58d3c4);
const FOAM = new THREE.Color(0xf2fbfb);
/** Vertices across a river ribbon (edge, bank, centre…, bank, edge). */
const ACROSS = [-1, -0.82, -0.45, 0, 0.45, 0.82, 1];
/** Metres between ribbon rows. */
const ROW = 2.5;
/** Metres of river per piece. */
const PIECE = 64;
/** Metres per side of a water tile (culled on its own). */
const TILE = 256;
/** Surface sits a hair above the river's surface height so the banks' 0.4 m rise covers its edge. */
const LIFT = 0.02;

function waterMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.86,
    roughness: 0.22,
    metalness: 0,
    flatShading: true,
    depthWrite: false,
  });
  m.name = 'world_water';
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterClock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWaterTime;\nattribute vec3 waterFlow;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  // waterFlow: x = metres along the flow, y = flow speed (m/s), z = how still the vertex is (1 at a bank).
  float wt = uWaterTime;
  float along = waterFlow.x - wt * waterFlow.y;
  vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
  float wave = sin(along * 0.9 + wp.z * 0.35) * 0.06 + sin(wp.x * 0.7 - wt * 1.3 + along * 0.4) * 0.05;
  transformed.y += wave * (1.0 - waterFlow.z);`,
      );
  };
  m.customProgramCacheKey = () => 'world-water-v1';
  return m;
}

function pushColor(out: number[], c: THREE.Color): void {
  out.push(c.r, c.g, c.b);
}

/** One ribbon piece: rows [from, to] of the river's resampled line. */
function riverPiece(rows: { x: number; z: number; y: number; nx: number; nz: number; s: number; fall: number }[], halfWidth: number, flow: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], flowAttr: number[] = [], idx: number[] = [];
  const n = ACROSS.length;
  const c = new THREE.Color();
  for (const r of rows) {
    for (const a of ACROSS) {
      const edge = Math.abs(a);
      pos.push(r.x + r.nx * a * halfWidth, r.y + LIFT, r.z + r.nz * a * halfWidth);
      c.copy(DEEP).lerp(SHALLOW, edge * 0.85);
      if (edge >= 0.99) c.lerp(FOAM, 0.75);
      c.lerp(FOAM, r.fall * (0.6 + 0.4 * edge));
      pushColor(col, c);
      flowAttr.push(r.s, flow * (1 + r.fall * 6), edge >= 0.99 ? 1 : 0);
    }
  }
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, cc = a + n, d = cc + 1;
      idx.push(a, cc, b, b, cc, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('waterFlow', new THREE.Float32BufferAttribute(flowAttr, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** A river's line resampled every ROW metres, with a sideways normal and how steeply it falls. */
function resample(points: [number, number, number][]): { x: number; z: number; y: number; nx: number; nz: number; s: number; fall: number }[] {
  const out: { x: number; z: number; y: number; nx: number; nz: number; s: number; fall: number }[] = [];
  let s = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0, y0] = points[i];
    const [x1, z1, y1] = points[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1e-6) continue;
    const steps = Math.max(1, Math.ceil(len / ROW));
    const fall = Math.min(1, Math.max(0, (y0 - y1) / len - 0.15) * 1.5);
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, y: y0 + (y1 - y0) * t, nx: (z1 - z0) / len, nz: -(x1 - x0) / len, s: s + len * t, fall });
    }
    s += len;
  }
  const last = points[points.length - 1];
  const prev = out[out.length - 1];
  if (prev) out.push({ x: last[0], z: last[1], y: last[2], nx: prev.nx, nz: prev.nz, s, fall: prev.fall });
  // Smooth the sideways normals so bends don't pinch.
  for (let i = 1; i < out.length - 1; i++) {
    const nx = out[i - 1].nx + out[i].nx + out[i + 1].nx, nz = out[i - 1].nz + out[i].nz + out[i + 1].nz;
    const l = Math.hypot(nx, nz) || 1;
    out[i].nx = nx / l;
    out[i].nz = nz / l;
  }
  return out;
}

function poolGeometry(center: [number, number], radius: number, y: number): THREE.BufferGeometry {
  const rings = Math.max(3, Math.round(radius / 3));
  const seg = Math.max(12, Math.round(radius * 1.6));
  const pos: number[] = [0 + center[0], y + LIFT, center[1]], col: number[] = [], flowAttr: number[] = [0, 0, 0], idx: number[] = [];
  pushColor(col, DEEP);
  const c = new THREE.Color();
  for (let r = 1; r <= rings; r++) {
    const f = r / rings;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      pos.push(center[0] + Math.cos(a) * radius * f, y + LIFT, center[1] + Math.sin(a) * radius * f);
      c.copy(DEEP).lerp(SHALLOW, f * f);
      if (r === rings) c.lerp(FOAM, 0.7);
      pushColor(col, c);
      flowAttr.push(a * radius * 0.3, 0.25, r === rings ? 1 : 0);
    }
  }
  for (let k = 0; k < seg; k++) idx.push(0, 1 + ((k + 1) % seg), 1 + k);
  for (let r = 1; r < rings; r++) {
    const a0 = 1 + (r - 1) * seg, a1 = 1 + r * seg;
    for (let k = 0; k < seg; k++) {
      const k1 = (k + 1) % seg;
      idx.push(a0 + k, a0 + k1, a1 + k, a0 + k1, a1 + k1, a1 + k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('waterFlow', new THREE.Float32BufferAttribute(flowAttr, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** One named piece of water: a pool's disc, or ~64 m of a river's ribbon. */
export interface WaterPiece {
  name: string;
  geometry: THREE.BufferGeometry;
}

/** Every water body cut into pieces (`<id>` for a pool, `<id>_<row>` for a river piece). */
export function waterPieces(bodies: readonly WaterBody[]): WaterPiece[] {
  const out: WaterPiece[] = [];
  for (const b of bodies) {
    if (b.kind === 'pool') {
      out.push({ name: b.id, geometry: poolGeometry(b.center, b.radius, b.y) });
      continue;
    }
    const rows = resample(b.points);
    const perPiece = Math.max(2, Math.round(PIECE / ROW));
    for (let i = 0; i < rows.length - 1; i += perPiece) out.push({ name: `${b.id}_${i}`, geometry: riverPiece(rows.slice(i, Math.min(rows.length, i + perPiece + 1)), b.halfWidth, b.flow) });
  }
  return out;
}

/** One 256 m square of water: its instance in the batch, and a circle round it. */
interface WaterTile {
  readonly name: string;
  readonly instance: number;
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

/** Every water body in the world in one draw: a part per tile, each culled by view on its own, hidden past `range` metres. */
export class WaterLayer {
  readonly root = new THREE.Group();
  readonly material = waterMaterial();
  readonly mesh: GeometryBatch;
  readonly tiles: readonly WaterTile[];

  constructor(bodies: readonly WaterBody[], private readonly range = Infinity) {
    this.root.name = 'water';
    const byTile = new Map<string, THREE.BufferGeometry[]>();
    for (const { geometry } of waterPieces(bodies)) {
      const c = geometry.boundingSphere!.center;
      const key = `${Math.floor(c.x / TILE)},${Math.floor(c.z / TILE)}`;
      const list = byTile.get(key);
      if (list) list.push(geometry);
      else byTile.set(key, [geometry]);
    }
    const all = [...byTile.values()].flat();
    const total = (count: (g: THREE.BufferGeometry) => number) => Math.max(3, all.reduce((n, g) => n + count(g), 0));
    this.mesh = new GeometryBatch(this.material, Math.max(1, byTile.size), total((g) => g.getAttribute('position').count), total((g) => g.index!.count));
    this.mesh.name = 'water';
    this.mesh.renderOrder = 2;
    this.mesh.receiveShadow = false;
    this.mesh.castShadow = false;
    this.root.add(this.mesh);
    this.tiles = [...byTile].map(([key, list]) => {
      const g = list.length === 1 ? list[0] : mergeGeometries(list);
      if (list.length > 1) for (const piece of list) piece.dispose();
      g.computeBoundingSphere();
      const { center, radius } = g.boundingSphere!;
      const tile = { name: `water_${key.replace(',', '_')}`, instance: this.mesh.addInstance(this.mesh.put(g)), x: center.x, z: center.z, r: radius };
      g.dispose();
      return tile;
    });
  }

  /** Show only the tiles that reach within `range` of the focus (the rest are lost in the fog). */
  update(x: number, z: number): void {
    for (const t of this.tiles) this.mesh.setVisibleAt(t.instance, Math.hypot(t.x - x, t.z - z) - t.r <= this.range);
  }

  dispose(): void {
    this.mesh.dispose();
    this.material.dispose();
    this.root.clear();
  }
}

/**
 * A kit's `fx_water` material (waterfall sheets, mist, foam): keep its vertex colours and add bright
 * streaks that run down the sheet's V coordinate, plus a soft flicker. Idempotent.
 */
export function patchFlowingWater(m: THREE.Material): void {
  if (m.userData.flowingWater) return;
  m.userData.flowingWater = true;
  m.transparent = true;
  (m as THREE.MeshStandardMaterial).depthWrite = false;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterClock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFlowUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlowUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWaterTime;\nvarying vec2 vFlowUv;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  float streak = fract(vFlowUv.y * 3.0 - uWaterTime * 1.6 + sin(vFlowUv.x * 23.0) * 0.35);
  float band = smoothstep(0.0, 0.18, streak) * (1.0 - smoothstep(0.35, 0.6, streak));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.99, 1.0), band * 0.55);`,
      );
  };
  m.customProgramCacheKey = () => 'flowing-water-v1';
  m.needsUpdate = true;
}

/**
 * A kit's `fx_glow` material (crystals, lanterns, the Veilfalls rainbow). Blender lights these
 * with their own vertex colours, but glTF can only export one emissive colour, so they arrive as
 * flat white ×2 and wash every band out to white. Tint the emission by the vertex colour so each
 * part glows in its own colour. Idempotent.
 */
export function patchVertexColorGlow(m: THREE.Material): void {
  if (m.userData.vertexColorGlow) return;
  m.userData.vertexColorGlow = true;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
  totalEmissiveRadiance *= vColor.rgb;
  // Candlelit panes keep a honey-coloured core in direct sun. Leave
  // crystals and other cool sources at their painted hue.
  float candle = smoothstep(0.04, 0.38, vColor.r - vColor.b);
  totalEmissiveRadiance *= mix(vec3(1.0), vec3(1.85, 1.17, 0.48), candle);
  #endif`,
    );
  };
  m.customProgramCacheKey = () => 'vertex-color-glow-v2';
  m.needsUpdate = true;
}

/**
 * The Veilfalls rainbow (`fx_glow`): light in the spray, not a painted arch. Its colours run into each other, its
 * edges and its feet fade out, and it brightens and dims as the mist drifts through it. Idempotent.
 */
export function patchRainbow(m: THREE.Material, g: THREE.BufferGeometry): void {
  // The model lays seven bands over each other. One smooth arch does, 8 m wide, 10.6 m high and 0.6 m into the ground.
  const position: number[] = [], index: number[] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (Math.PI * i) / 48;
    for (const r of [0.8, 1.01]) position.push(8.08 * r * Math.cos(a), 10.6 * r * Math.sin(a) - 0.6, 0);
    if (i < 48) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
  }
  for (const name of Object.keys(g.attributes)) g.deleteAttribute(name);
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setIndex(index);
  if (m.userData.rainbow) return;
  Object.assign(m, { transparent: true, depthWrite: false, forceSinglePass: true, vertexColors: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  m.userData.rainbow = true;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterClock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBow = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWaterTime;\nvarying vec3 vBow;')
      // How far in from the outer edge of the arch: 0 to 1.
      .replace('#include <opaque_fragment>', `
  float inward = (1.0 - length(vec2(vBow.x / 8.08, (vBow.y + 0.6) / 10.6))) / 0.19;
  vec3 hue = clamp(vec3(1.5) - abs(4.0 * (vec3(0.22, 0.48, 0.80) - inward)), 0.0, 1.0);
  hue.r += 0.45 * smoothstep(0.82, 1.0, inward);
  float mist = 0.75 + 0.25 * sin(uWaterTime * 0.5 + vBow.x * 0.45 + 1.3 * sin(vBow.y * 0.5 - uWaterTime * 0.31));
  outgoingLight = hue * mix(0.12, 0.34, smoothstep(6.0, 40.0, length(vViewPosition)));
  diffuseColor.a = mist * smoothstep(0.0, 0.28, inward) * (1.0 - smoothstep(0.72, 1.0, inward)) * smoothstep(0.0, 4.5, vBow.y);
#include <opaque_fragment>`)
      // It is added to what is behind it: fog, or the murk under water, takes from it and adds nothing.
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
  gl_FragColor.a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
#endif`);
  };
  m.customProgramCacheKey = () => 'rainbow-v1';
  m.needsUpdate = true;
}

/**
 * Animated water in the village basins. The fountain generators pack pools, jets, splash
 * patches, ornaments and drops into UV bands of one opaque primitive. Jet V is normalized
 * flight time. The existing world clock drives every instance without particle updates.
 */
export function patchSpringWater(m: THREE.Material, spores = false): void {
  if (m.userData.springWater) return;
  m.userData.springWater = true;
  if (m instanceof THREE.MeshStandardMaterial) m.roughness = 0.31;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterClock;
    const parameters = `
uniform float uWaterTime;
const bool spores = ${spores};
varying vec2 vSpringUv;
varying vec3 vSpringPoint;`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>' + parameters)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vSpringUv = uv;
  vSpringPoint = position;
  if (uv.x > 0.80) {
    float seed = (uv.x - 0.81) / 0.18;
    float angle = seed * 6.2831853;
    float duration = 0.28 + 0.32 * uv.y;
    float t = fract(uWaterTime / duration + seed * 17.0);
    transformed.xz += vec2(cos(angle), sin(angle)) * (0.12 + uv.y * 0.18) * t;
    transformed.y += 4.905 * duration * duration * t * (1.0 - t) - 0.028;
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>' + parameters)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  float t = uWaterTime;
  float glint = 0.0;
  vec2 p = vSpringPoint.xz;
  if (vSpringUv.x < 0.25) {
    // Fine interlocking light on the surface and a quiet ripple below the bucket.
    float radius = length(p);
    float ripple = sin(28.0 * radius - 4.7 * t + sin(p.x * 7.0 + t));
    float wave = sin(p.x * 8.7 + 1.2 * t + sin(5.0 * p.y - t)) +
                 cos(p.y * 11.2 - 1.4 * t + cos(p.x * 6.2 + t));
    glint = 0.32 * smoothstep(1.18, 2.0, wave + 0.35 * ripple);
    diffuseColor.rgb *= 0.97 + 0.085 * ripple + 0.075 * wave;
    glint += 0.32 * smoothstep(0.90, 1.0, ripple) * (1.0 - smoothstep(0.22, 0.98, radius));
    if (vSpringUv.x > 0.235) {
      // Two moving interference patterns paint the golden caustics.
      vec2 q = p * 6.0 + 0.45 * vec2(sin(2.0*p.y + t), cos(3.0*p.x - t));
      float line = abs(sin(q.x + wave * 0.72) + cos(q.y + ripple * 0.17));
      float light = 1.0 - smoothstep(0.01, 0.146, line);
      diffuseColor.rgb *= vec3(0.7, 0.82, 0.88);
      diffuseColor.rgb += light * vec3(0.24, 0.37, 0.14);
      glint *= 0.54;
      if (spores) {
        float halo = 1.0 - smoothstep(0.5, 2.4, radius);
        float trace = smoothstep(0.81, 1.0, ripple) * max(0.0, 0.55 + 0.45 * wave);
        float pulse = 0.5 + 0.5 * sin(1.5707963 * t - 1.5 - radius * 0.34);
        float reflection = halo * (0.65 + 0.35 * wave) + trace;
        totalEmissiveRadiance += vec3(0.19, 0.12, 0.54) * reflection * pulse;
        diffuseColor.rgb = vec3(0.018, 0.052, 0.17) + vec3(0.17, 0.048, 0.21) * halo;
        totalEmissiveRadiance += diffuseColor.rgb * 0.6
          + vec3(0.19, 0.44, 0.86) * (0.55 * light + 0.61 * trace + glint);
      }
    }
  } else if (vSpringUv.x < 0.285) {
    // Canopy and parchment spillways. Across the ribbon, break the falling
    // highlights into narrow streaks with different speeds and phases.
    float x = (vSpringUv.x - 0.255) / 0.024;
    float v = vSpringUv.y;
    float stripe = x * 31.0 + sin(x * 16.0 + v * 4.0 - t * 3.0);
    float stream = sin(stripe) + sin(1.71 * stripe + v * 3.0);
    float flash = sin(24.0 * v - 33.0 * t + 2.3 * stream + dot(p, vec2(6.2, 5.8)));
    glint = 0.01 + 0.35 * smoothstep(0.68, 1.86, stream)
          + 0.21 * smoothstep(0.73, 1.0, flash)
          + 0.46 * smoothstep(0.41, 0.50, abs(x - 0.5))
          + 0.32 * smoothstep(0.79, 1.0, v)
          + 0.46 * smoothstep(0.94, 1.0, sin(flash * 3.0 + 62.0 * v - 51.0 * t));
  } else if (spores && vSpringUv.x > 0.465 && vSpringUv.x < 0.5) {
    // A bright thread of reflected light follows the spiral into the basin.
    float arc = (vSpringUv.x - 0.47) * 261.8;
    float flow = vSpringUv.y * 48.0 - 13.0 * t;
    float crest = sin(arc * 2.0 + flow + 1.5 * sin(flow * 0.45 + arc));
    float streak = sin(arc * 3.0 + 0.38 * sin(flow) + vSpringUv.y * 9.0);
    glint = 0.35 * smoothstep(0.66, 1.0, crest) + 0.61 * smoothstep(0.72, 1.0, streak);
    diffuseColor.rgb *= 0.42 + 0.31 * streak;
    totalEmissiveRadiance += vec3(0.23, 0.69, 0.95) * (0.25 + glint)
      + vec3(0.72, 0.94, 1.0) * smoothstep(0.89, 1.0, crest);
  } else if (vSpringUv.x < 0.5) {
    float along = vSpringUv.y;
    float thread = vSpringUv.x * 74.0 + vSpringPoint.y;
    float flow = 21.0 * along - 25.0 * t + sin(thread);
    glint = 0.09 + 0.55 * smoothstep(0.48, 1.0, sin(flow)) + 0.28 * smoothstep(0.78,1.0,along);
  } else if (vSpringUv.x < 0.525) {
    // Pacha's orbiting ink. V measures distance along the helix.
    float phase = 17.0 * vSpringUv.y - 2.7 * t;
    float pulse = smoothstep(-0.8, 1.0, cos(phase));
    totalEmissiveRadiance += vec3(1.0, 0.58, 0.24) * (0.34 + 1.8 * pulse);
    glint = 0.37 * pulse;
  } else if (vSpringUv.x < 0.75) {
    vec2 hit = (vSpringUv - vec2(0.63, 0.5)) * vec2(10.0, 2.0);
    float r = length(hit);
    if (spores) {
      float swell = r + 0.036 * sin(19.0 * hit.x + 4.0 * t) * sin(14.0 * hit.y);
      float ring = smoothstep(0.68, 1.0, sin(16.0 * swell - 5.6 * t));
      glint = (1.0 - smoothstep(0.66, 1.0, r)) * ring + 1.0 - smoothstep(0.1, 0.47, swell);
      diffuseColor.rgb = vec3(0.03, 0.09, 0.28);
      totalEmissiveRadiance += vec3(0.39, 0.91, 1.0) * glint;
    } else {
      float crest = sin(19.0 * r - 14.0 * t + 0.5 * sin(10.0 * hit.y + t * 4.0));
      glint = (1.0 - smoothstep(0.65, 1.0, r)) * (0.9 - 0.49 * r + 0.34 * crest);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.056, 0.48, 0.55), smoothstep(0.45, 1.0, r));
    }
  } else if (vSpringUv.x < 0.7565) {
    // Frosted roof glass reflects the sky as the camera circles the pavilion.
    vec3 sky = reflect(-normalize(vViewPosition), normal);
    float cloud = sin(5.0 * sky.x + 3.0 * sky.y + p.x) + cos(6.0 * sky.y - 2.0 * sky.z + p.y);
    glint = 0.035 + 0.24 * smoothstep(0.67, 1.9, cloud);
    diffuseColor.rgb *= 0.88 + 0.12 * sin(14.0 * sky.x + p.y * 5.0 + 3.0 * cloud);
    totalEmissiveRadiance += vec3(0.025, 0.089, 0.082);
  } else if (vSpringUv.x >= 0.761 && vSpringUv.x < 0.769) {
    // A warm core under the canopy and in the lantern windows.
    totalEmissiveRadiance += diffuseColor.rgb * (0.71 + 0.05 * sin(t * 1.93) + 0.18 * cos(6.0 * vSpringPoint.y));
  } else if (vSpringUv.x < 0.782) {
    // The stationary cut crystal catches a travelling glint on each facet.
    float facet = dot(normalize(vViewPosition), normal);
    float spark = sin(4.0 * t + 13.0 * facet + 7.0 * vSpringUv.y);
    glint = 0.52 * smoothstep(0.92, 1.0, spark) + 0.32 * pow(max(0.0, 1.0 - abs(facet)), 3.0);
    totalEmissiveRadiance += diffuseColor.rgb * 0.56;
    // The star on Folded Pages (U = 0.758) sits between glass and lamp light.
    if (!spores && vSpringUv.x < 0.761) {
      totalEmissiveRadiance += vec3(1.0, 0.52, 0.05) * (0.69 + 0.35 * spark);
    }
  } else if (vSpringUv.x < 0.80) {
    // Warm reflected light on bevels and the folded leaves below the finial.
    vec3 reflected = reflect(-normalize(vViewPosition), normal);
    float shine = smoothstep(0.68, 0.99, cos(9.0 * reflected.y + 2.0 * reflected.x));
    totalEmissiveRadiance += diffuseColor.rgb * (0.12 + 0.29 * shine)
                           + vec3(0.3, 0.142, 0.019) * shine;
  } else {
    glint = 0.74;
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 1.0, 0.98), clamp(glint, 0.0, 1.0));
  totalEmissiveRadiance += diffuseColor.rgb * (0.23 + 0.28 * glint);`);
  };
  m.customProgramCacheKey = () => spores ? 'spring-water-spores-v2' : 'spring-water-v4';
  m.needsUpdate = true;
}
