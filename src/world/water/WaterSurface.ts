import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBatch } from '../GeometryBatch';
import { waterClock } from '../Water';
import { acrossSpeed, smooth } from './hydraulics';
import { DEEP, FOAM, GRAIN_MEAN, RIPPLE_GLSL, SHALLOW, waterLook } from './look';
import { depthAcross, type Pond, type River, type RiverRow } from './rivers';

/**
 * The surface of every river and pool, in one draw. The mesh holds what the water does there (how fast it
 * runs, how deep it is, how white), and the shader draws it: streaks carried by the current, foam where it
 * is thin or fast, standing waves in the rapids, and the ripples of the grid round the player.
 */

/** Vertices across a river. */
const ACROSS = [-1, -0.84, -0.62, -0.32, 0, 0.32, 0.62, 0.84, 1];
const TILE = 256;
const PIECE_ROWS = 26;
/** Seconds the streaks run before they start afresh. Two sets take turns, so it never shows. */
const PERIOD = 2.4;
/** The slow swell: height (m), waves along x and z (rad/m), and rad/s. */
const SWELL = [[0.035, 0.42, 0.23, 1.1], [0.03, -0.31, 0.55, 1.45]] as const;

/** Its height at (x, z) in water `depth` metres deep, for what floats there: the shader's own sum. */
export function swellAt(x: number, z: number, depth: number, seconds: number): number {
  let y = 0;
  for (const [h, kx, kz, w] of SWELL) y += h * Math.sin(x * kx + z * kz - seconds * w);
  return y * smooth(0.1, 0.8, depth);
}
const SIZES = { position: 3, aFlow: 4, aShore: 2, aWave: 4 } as const;

/** One vertex: metres along and across, speed, white; depth, how much of this water shows; downstream, standing wave. */
class Mesh {
  readonly data: Record<keyof typeof SIZES, number[]> = { position: [], aFlow: [], aShore: [], aWave: [] };
  readonly index: number[] = [];

  add(position: number[], flow: number[], shore: number[], wave: number[]): number {
    this.data.position.push(...position);
    this.data.aFlow.push(...flow);
    this.data.aShore.push(...shore);
    this.data.aWave.push(...wave);
    return this.data.position.length / 3 - 1;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of Object.entries(SIZES)) g.setAttribute(name, new THREE.Float32BufferAttribute(this.data[name as keyof typeof SIZES], size));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

function riverPieces(r: River): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], length = r.rows[r.rows.length - 1].s;
  // The bed's bank covers the edge, except at an end that hangs over a drop: there it is only as wide as the water.
  const width = (row: RiverRow): number => r.half + r.bank * (0.35 + 0.65 * smooth(0, 8, row.fade < 1 ? 8 : Math.min(row.s, length - row.s)));
  for (let i = 0; i < r.rows.length - 1; i += PIECE_ROWS) {
    const m = new Mesh(), rows = r.rows.slice(i, i + PIECE_ROWS + 1);
    for (const row of rows) {
      const w = width(row);
      for (const a of ACROSS) {
        const depth = depthAcross(r, Math.abs(a) * w);
        const still = acrossSpeed((Math.abs(a) * w) / (r.half + r.bank));
        m.add([row.x + row.nx * a * w, row.y, row.z + row.nz * a * w], [row.s, a * w, row.v * still, row.white], [depth, row.fade], [-row.nz, row.nx, row.phase, row.hump]);
      }
    }
    const n = ACROSS.length;
    for (let j = 0; j < rows.length - 1; j++) {
      if (rows[j].fade === 0 && rows[j + 1].fade === 0) continue;
      for (let k = 0; k < n - 1; k++) {
        const a = j * n + k;
        m.index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
    }
    if (m.index.length > 0) out.push(m.build());
  }
  return out;
}

function discPiece(x0: number, y: number, z0: number, radius: number, rings: number, seg: number, at: (x: number, z: number, d: number) => { depth: number; white: number; shown: number }): THREE.BufferGeometry {
  const m = new Mesh();
  const add = (x: number, z: number, d: number) => {
    const { depth, white, shown } = at(x, z, d);
    // It hardly drifts, and turns about its middle.
    m.add([x, y, z], [x, z, 0.12, white], [depth, shown], [1, 0, 0, 0]);
  };
  add(x0, z0, 0);
  for (let r = 1; r <= rings; r++) for (let k = 0; k < seg; k++) {
    const a = (k / seg) * Math.PI * 2, d = (radius * r) / rings;
    add(x0 + Math.cos(a) * d, z0 + Math.sin(a) * d, d);
  }
  for (let k = 0; k < seg; k++) m.index.push(0, 1 + ((k + 1) % seg), 1 + k);
  for (let r = 1; r < rings; r++) for (let k = 0; k < seg; k++) {
    const a = 1 + (r - 1) * seg, b = 1 + r * seg, k1 = (k + 1) % seg;
    m.index.push(a + k, a + k1, b + k, a + k1, b + k1, b + k);
  }
  return m.build();
}

function pondPiece(p: Pond, rivers: readonly River[], ponds: readonly Pond[]): THREE.BufferGeometry {
  const radius = p.r + p.bank;
  const joined = rivers.filter((r) => r.rows.some((row) => row.fade < 1 && Math.hypot(row.x - p.x, row.z - p.z) < radius))
    .map((r) => ({ r, rows: r.rows.filter((row) => Math.hypot(row.x - p.x, row.z - p.z) < radius + 2 * (r.half + r.bank)) }));
  const beside = ponds.filter((o) => o !== p && Math.abs(o.y - p.y) < 1 && Math.hypot(o.x - p.x, o.z - p.z) < radius + o.r + o.bank);
  return discPiece(p.x, p.y, p.z, radius, Math.max(4, Math.round(radius / 2.2)), Math.max(18, Math.round(radius * 2)), (x, z, d) => {
    let depth = depthAcross(p, d), white = 0, shown = 1;
    // A river has cut its own bed through the bank: no line of foam across its mouth.
    for (const { r, rows } of joined) for (const row of rows) {
      const near = Math.hypot(row.x - x, row.z - z);
      // Where a river runs off downhill the ground drops away, and the pool's rim would hang in the air.
      if (d > p.r + p.bank * 0.5 && row.y < p.y - 0.1 && near < 2 * (r.half + r.bank)) shown = 0;
      if (Math.abs(row.y - p.y) > 1) continue;
      if (near < r.half + r.bank) depth = Math.max(depth, depthAcross(r, near));
    }
    // Nor where another pool runs into this one: the first of the two fades out at its rim, over the second.
    const own = depth;
    for (const o of beside) {
      const other = depthAcross(o, Math.hypot(o.x - x, o.z - z));
      if (other > own && ponds.indexOf(p) < ponds.indexOf(o)) shown = Math.min(shown, smooth(0, 0.3, own));
      else if (ponds.indexOf(p) > ponds.indexOf(o)) shown = Math.min(shown, 1 - smooth(0.3, 0.6, other));
      depth = Math.max(depth, other);
    }
    for (const i of p.inflows) {
      const near = Math.hypot(i.x - x, i.z - z);
      white = Math.max(white, i.drop > 0 ? 1 - smooth(i.r * 0.5, i.r * 2.4, near) : 0.5 * (1 - smooth(0, i.r * 1.8, near)));
    }
    return { depth, white, shown };
  });
}

function surfaceMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.26, metalness: 0, flatShading: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.name = 'world_water_physics';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, waterLook, { uWaterTime: waterClock, uPhase: phase });
    const shared = `
uniform float uWaterTime;
varying vec4 vFlow;
varying vec2 vShore;
varying vec4 vWave;
varying vec3 vWater;`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${shared}\nattribute vec4 aFlow;\nattribute vec2 aShore;\nattribute vec4 aWave;`)
      // A slow swell tilts the facets. Nothing here multiplies time by a number that varies along the river: that shears.
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vFlow = aFlow;
  vShore = aShore;
  vWave = aWave;
  transformed.y += smoothstep(0.1, 0.8, aShore.x) * (${SWELL.map(([h, x, z, w]) => `${h.toFixed(3)} * sin(position.x * ${x.toFixed(2)} + position.z * ${z.toFixed(2)} - uWaterTime * ${w.toFixed(2)})`).join(' + ')});
  vWater = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${shared}\nuniform vec4 uPhase[2];${RIPPLE_GLSL}
float streaks(vec2 at) { return texture2D(uGrain, at * vec2(0.07, 0.22)).r; }`)
      // The notes on the shader stand here, because comments inside it would be downloaded too. In its order:
      // - wA, wB: the streaks ride the current. Each set runs for a while and starts afresh while the other shows.
      // - wRun: brush strokes, light on the crests, darker between, longer and stronger where it runs fast.
      // - wChop, wGlint: two layers of grain drifting apart. Their slopes make the chop, and where both peak the sun sparkles.
      // - wFacet: facets and ripples catch the light from one side, as in the painted art.
      // - wLit: the ripples round the player, light on one side and dark on the other, brighter towards the crest. Both
      //   level off slowly, so a big wave keeps its shape and does not turn into a flat pale patch, and a wader's low wake
      //   still shows.
      // - wHold: standing waves, for as long as they are wider than a pixel or two.
      // - wFoam, the second time: a lace of foam where it runs out on the bank.
      // - gl_FrontFacing: from below only deep pools have a surface. A low camera in a ford looks along it, and would see
      //   nothing else.
      .replace('#include <color_fragment>', `#include <color_fragment>
  float wDist = length(vViewPosition);
  float wNear = 1.0 - smoothstep(0.5, 1.6, max(length(dFdx(vFlow.xy)), length(dFdy(vFlow.xy))));
  vec4 wRip = rippleAt(vWater);
  float wA = streaks(vec2(vFlow.x - vFlow.z * uPhase[0].x, vFlow.y) + uPhase[0].zw) - ${GRAIN_MEAN};
  float wB = streaks(vec2(vFlow.x - vFlow.z * uPhase[1].x, vFlow.y) + uPhase[1].zw) - ${GRAIN_MEAN};
  float wN = (wA * uPhase[0].y + wB * uPhase[1].y) * inversesqrt(uPhase[0].y * uPhase[0].y + uPhase[1].y * uPhase[1].y);
  float wDepth = vShore.x + 0.025 * sin(uWaterTime * 1.3 + vFlow.x * 0.5 + vFlow.y * 0.3);
  float wDeep = 1.0 - exp(-1.7 * max(0.0, vShore.x));
  vec3 wColor = mix(${SHALLOW}, ${DEEP} * 0.82, wDeep * wDeep);
  float wRun = 0.45 + 0.55 * smoothstep(0.3, 2.0, vFlow.z);
  wColor *= 1.0 + wNear * wRun * 0.45 * min(wN, 0.0);
  wColor = mix(wColor, ${SHALLOW} * 1.25, wNear * wRun * 0.55 * smoothstep(0.06, 0.24, wN));
  vec2 wChop = vec2(texture2D(uGrain, vWater.xz * 0.37 + uWaterTime * vec2(0.021, 0.013)).r, texture2D(uGrain, vWater.zx * 0.43 - uWaterTime * vec2(0.017, 0.024)).r);
  float wGlint = smoothstep(0.30, 0.42, wChop.x * wChop.y) * wNear * smoothstep(0.08, 0.3, vShore.x);
  vec3 wFacet = normalize(cross(dFdx(vWater), dFdy(vWater)));
  wFacet *= sign(wFacet.y);
  wColor *= 1.0 + 0.2 * clamp(dot(wFacet.xz, vec2(0.83, 0.55)) * 14.0, -1.0, 1.0) * (1.0 - smoothstep(60.0, 200.0, wDist));
  float wLit = -7.0 * dot(wRip.xy, vec2(0.83, 0.55));
  wColor *= 1.0 + 0.42 * wLit / (0.2 + abs(wLit));
  wColor = mix(wColor, ${SHALLOW} * 1.3, 0.25 * smoothstep(0.003, 0.025, wRip.w) + 0.25 * smoothstep(0.025, 0.3, wRip.w));
  float wHold = vWave.w * (1.0 - smoothstep(0.8, 2.5, fwidth(vWave.z)));
  float wCrest = wHold * max(0.0, cos(vWave.z));
  float wCover = clamp(vFlow.w + 1.15 * wRip.z + 0.4 * wCrest, 0.0, 1.0);
  float wT = mix(0.40, -0.06, wCover), wE = max(0.035, 0.7 * fwidth(wN));
  float wFoam = mix(wCover * 0.45, smoothstep(wT - wE, wT + wE, wN) * step(0.02, wCover), wNear);
  wFoam = max(wFoam, (1.0 - smoothstep(0.05, 0.13, wDepth - 0.3 * wN)) * mix(0.45, 0.95, wNear));
  diffuseColor.rgb = mix(wColor, ${FOAM}, max(wFoam, 0.75 * wGlint));
  diffuseColor.a = mix(mix(0.6, 0.9, wDeep), 0.97, wFoam) * vShore.y * smoothstep(-0.03, 0.03, wDepth);
  if (!gl_FrontFacing) diffuseColor.a *= smoothstep(0.9, 1.6, vShore.x);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(mix(0.26, 0.55, smoothstep(25.0, 160.0, wDist)), 0.95, wFoam);`)
      // Seen from below, the light comes through the surface from above.
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  vec3 wTilt = vec3(-wRip.x, 0.0, -wRip.y) * 1.4;
  wTilt.xz += vWave.xy * 0.28 * wHold * sin(vWave.z);
  wTilt.xz += wNear * smoothstep(0.05, 0.4, vShore.x) * 0.22 * (wChop - ${GRAIN_MEAN});
  normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.75 * smoothstep(40.0, 220.0, wDist)) + (viewMatrix * vec4(wTilt, 0.0)).xyz);
  if (!gl_FrontFacing) normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  nonPerturbedNormal = normal;`)
      // The sky in the water, taken from the fog: it follows the storm, the dream and the caves by itself.
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
  float wSky = min(0.02 + 0.98 * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 5.0), 0.3) * (1.0 - wFoam);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * vec3(0.62, 0.86, 0.98), wSky);
#endif
#include <fog_fragment>`);
  };
  m.customProgramCacheKey = () => 'water-surface-v7';
  return m;
}

/** The two sets of streaks: seconds run, weight, and where in the grain each starts. */
const phase = { value: [new THREE.Vector4(), new THREE.Vector4()] };

export function setStreakClock(seconds: number): void {
  for (let i = 0; i < 2; i++) {
    const t = seconds / PERIOD + i / 2, run = t - Math.floor(t), turn = Math.floor(t) % 16;
    phase.value[i].set((run - 0.5) * PERIOD, 1 - Math.abs(2 * run - 1) + 1e-3, turn * 3.1 + i * 11, turn * 7.7 + i * 5);
  }
}

interface Tile {
  readonly instance: number;
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

export class WaterSurface {
  readonly root = new THREE.Group();
  readonly material = surfaceMaterial();
  readonly mesh: GeometryBatch;
  private readonly tiles: readonly Tile[];

  constructor(rivers: readonly River[], ponds: readonly Pond[], private readonly range = Infinity) {
    this.root.name = 'water';
    const byTile = new Map<string, THREE.BufferGeometry[]>();
    for (const g of [...rivers.flatMap(riverPieces), ...ponds.map((p) => pondPiece(p, rivers, ponds))]) {
      const c = g.boundingSphere!.center, key = `${Math.floor(c.x / TILE)},${Math.floor(c.z / TILE)}`;
      const list = byTile.get(key);
      if (list) list.push(g);
      else byTile.set(key, [g]);
    }
    const all = [...byTile.values()].flat();
    const total = (count: (g: THREE.BufferGeometry) => number) => Math.max(3, all.reduce((n, g) => n + count(g), 0));
    this.mesh = new GeometryBatch(this.material, Math.max(1, byTile.size), total((g) => g.getAttribute('position').count), total((g) => g.index!.count));
    this.mesh.name = 'water';
    // Under the ground telegraphs, which are drawn at 2.
    this.mesh.renderOrder = 1.5;
    this.root.add(this.mesh);
    this.tiles = [...byTile.values()].map((list) => {
      const g = list.length === 1 ? list[0] : mergeGeometries(list);
      if (list.length > 1) for (const piece of list) piece.dispose();
      g.computeBoundingSphere();
      const { center, radius } = g.boundingSphere!;
      const tile = { instance: this.mesh.addInstance(this.mesh.put(g)), x: center.x, z: center.z, r: radius };
      g.dispose();
      return tile;
    });
  }

  /** Show only what reaches within `range` of the focus: the rest is lost in the fog. */
  update(x: number, z: number): void {
    for (const t of this.tiles) this.mesh.setVisibleAt(t.instance, Math.hypot(t.x - x, t.z - z) - t.r <= this.range);
  }

  dispose(): void {
    this.mesh.dispose();
    this.material.dispose();
    this.root.clear();
  }
}
