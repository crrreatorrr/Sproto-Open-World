import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cellKey, cellOf } from '../../content/world/format';
import { GeometryBatch } from '../GeometryBatch';
import { waterClock } from '../Water';
import { acrossSpeed, len, smooth } from './hydraulics';
import { DEEP, FOAM, GRAIN_MEAN, RIPPLE_GLSL, SHALLOW, SKY_GLSL, STIRS, WAVES_GLSL, waterLook } from './look';
import { DRY, depthAcross, type Pond, type River, type RiverRow } from './rivers';

/**
 * The surface of every river and pool, in one draw. The mesh holds what the water does there (how fast it
 * runs, how deep it is, how white), and the shader draws it: waves and streaks carried by the current, the sky and
 * the banks mirrored in them, clear shallows with light playing on the bed, foam that laps at the shore and trails
 * behind rocks, standing waves in the rapids, and the ripples of the grid round the player.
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
  const joined = rivers.filter((r) => r.rows.some((row) => row.fade < 1 && len(row.x - p.x, row.z - p.z) < radius))
    .map((r) => ({ r, rows: r.rows.filter((row) => len(row.x - p.x, row.z - p.z) < radius + 2 * (r.half + r.bank)) }));
  const beside = ponds.filter((o) => o !== p && Math.abs(o.y - p.y) < 1 && len(o.x - p.x, o.z - p.z) < radius + o.r + o.bank);
  return discPiece(p.x, p.y, p.z, radius, Math.max(4, Math.round(radius / 2.2)), Math.max(18, Math.round(radius * 2)), (x, z, d) => {
    let depth = depthAcross(p, d), white = 0, shown = 1;
    // A river has cut its own bed through the bank: no line of foam across its mouth.
    for (const { r, rows } of joined) for (const row of rows) {
      const near = len(row.x - x, row.z - z);
      // Where a river runs off downhill the ground drops away, and the pool's rim would hang in the air.
      if (d > p.r + p.bank * 0.5 && row.y < p.y - 0.1 && near < 2 * (r.half + r.bank)) shown = 0;
      if (Math.abs(row.y - p.y) > 1) continue;
      if (near < r.half + r.bank) depth = Math.max(depth, depthAcross(r, near));
    }
    // Nor where another pool runs into this one: the first of the two fades out at its rim, over the second.
    const own = depth;
    for (const o of beside) {
      const other = depthAcross(o, len(o.x - x, o.z - z));
      if (other > own && ponds.indexOf(p) < ponds.indexOf(o)) shown = Math.min(shown, smooth(0, 0.3, own));
      else if (ponds.indexOf(p) > ponds.indexOf(o)) shown = Math.min(shown, 1 - smooth(0.3, 0.6, other));
      depth = Math.max(depth, other);
    }
    for (const i of p.inflows) {
      const near = len(i.x - x, i.z - z);
      white = Math.max(white, i.drop > 0 ? 1 - smooth(i.r * 0.5, i.r * 2.4, near) : 0.5 * (1 - smooth(0, i.r * 1.8, near)));
    }
    return { depth, white, shown };
  });
}

/**
 * What the shader does, in its order. (The notes stand here: comments inside it would be downloaded too.)
 * - wA, wB: the streaks ride the current. Each set runs for a while and starts afresh while the other shows.
 * - wFlow, wWind, wFine: small waves carried by the current, a slower bed the wind pushes, and the finest chop. wSlope is
 *   all of them together: what the light and the mirrored sky go by.
 * - wGust: broad patches where the wind darkens the water.
 * - wCast: light gathered by the waves, on a bed that lies shallow enough to see.
 * - wLit: the ripples round the player, light on one side and dark on the other, brighter towards the crest. Both
 *   level off slowly, so a big wave keeps its shape and does not turn into a flat pale patch, and a wader's low wake
 *   still shows.
 * - wHold: standing waves, for as long as they are wider than a pixel or two. Noise bends them and breaks them up, or
 *   they would lie across the river like stripes.
 * - the loop: a fall sends froth and rings outward from its foot. A rock has a collar of foam, two lines trailing off
 *   from its sides, and an eddy's froth between them, all as strong as the current there.
 * - wOff: how far out from the shore, by the slope of the bed: a line of foam is as wide along a steep bank as on a beach.
 * - wFoam: froth in two tones, thin and see-through round the thick. At the shore a line of it stays, and others lap in.
 * - gl_FrontFacing: from below only deep pools have a surface. A low camera in a ford looks along it, and would see
 *   nothing else.
 */
const FRAGMENT_WATER = `
  float wDist = length(vViewPosition);
  float wNear = 1.0 - smoothstep(0.5, 1.6, max(length(dFdx(vFlow.xy)), length(dFdy(vFlow.xy))));
  vec4 wRip = rippleAt(vWater);
  vec2 wAtA = vec2(vFlow.x - vFlow.z * uPhase[0].x, vFlow.y), wAtB = vec2(vFlow.x - vFlow.z * uPhase[1].x, vFlow.y);
  float wEven = inversesqrt(uPhase[0].y * uPhase[0].y + uPhase[1].y * uPhase[1].y);
  float wN = ((streaks(wAtA + uPhase[0].zw) - ${GRAIN_MEAN}) * uPhase[0].y + (streaks(wAtB + uPhase[1].zw) - ${GRAIN_MEAN}) * uPhase[1].y) * wEven;
  vec4 wFlow = wavesAt(wAtA * vec2(0.085, 0.14) + uPhase[0].zw * 0.31) * uPhase[0].y + wavesAt(wAtB * vec2(0.085, 0.14) + uPhase[1].zw * 0.31) * uPhase[1].y;
  vec4 wWind = wavesAt(vWater.xz * 0.061 + uWaterTime * vec2(0.012, 0.007));
  vec4 wFine = uFine > 0.5 ? wavesAt(vWater.zx * 0.27 - uWaterTime * vec2(0.021, 0.034)) : vec4(0.0, 0.0, 0.3, 0.5);
  float wRun = smoothstep(0.25, 2.4, vFlow.z), wShoal = smoothstep(0.02, 0.45, vShore.x);
  vec2 wAcross = vec2(vWave.y, -vWave.x);
  vec2 wSlope = (vWave.xy * wFlow.x + wAcross * wFlow.y) * wEven * mix(0.05, 0.17, wRun) + wWind.xy * 0.055 + wFine.yx * mix(0.055, 0.04, wRun);
  wSlope *= wShoal;
  float wDepth = vShore.x + 0.03 * sin(uWaterTime * 1.1 + 5.0 * wWind.w) + 0.10 * (wFlow.w - 0.5);
  float wDeep = 1.0 - exp(-1.5 * max(0.0, vShore.x));
  vec3 wColor = mix(${SHALLOW} * 0.92, ${DEEP} * 0.80, wDeep * wDeep);
  wColor = mix(wColor, vec3(0.004, 0.115, 0.165), 0.55 * smoothstep(1.2, 4.0, vShore.x));
  float wGust = wavesAt(vWater.xz * 0.0135 - uWaterTime * vec2(0.0041, 0.0023)).w;
  wColor *= 0.86 + 0.32 * wGust;
  wColor *= 1.0 + 0.55 * wNear * min(wN, 0.0) * mix(0.4, 1.0, wRun);
  wColor = mix(wColor, ${SHALLOW} * 1.2, wNear * mix(0.18, 0.42, wRun) * smoothstep(0.05, 0.30, wN));
  wColor *= 1.0 - 1.7 * dot(wSlope, vec2(0.83, 0.55));
  float wCast = uFine * wNear * (1.0 - smoothstep(0.25, 1.1, vShore.x)) * smoothstep(0.02, 0.2, vShore.x);
  wCast *= smoothstep(0.35, 1.0, 0.8 * wFine.z + 0.5 * wavesAt(vWater.xz * 0.19 + uWaterTime * vec2(0.016, 0.025)).z);
  vec3 wFacet = normalize(cross(dFdx(vWater), dFdy(vWater)));
  wFacet *= sign(wFacet.y);
  wColor *= 1.0 + 0.12 * clamp(dot(wFacet.xz, vec2(0.83, 0.55)) * 14.0, -1.0, 1.0) * (1.0 - smoothstep(60.0, 200.0, wDist));
  float wLit = -7.0 * dot(wRip.xy, vec2(0.83, 0.55));
  wColor *= 1.0 + 0.42 * wLit / (0.2 + abs(wLit));
  wColor = mix(wColor, ${SHALLOW} * 1.3, 0.25 * smoothstep(0.003, 0.025, wRip.w) + 0.25 * smoothstep(0.025, 0.3, wRip.w));
  float wBend = vWave.z + 2.6 * (wWind.w - 0.5) + 1.5 * (wFine.w - 0.5);
  float wHold = vWave.w * (1.0 - smoothstep(0.8, 2.5, fwidth(vWave.z))) * smoothstep(0.30, 0.62, wavesAt(vWater.xz * 0.037 + 0.3).w);
  float wCrest = wHold * max(0.0, cos(wBend));
  float wStir = 0.0;
  for (int i = 0; i < ${STIRS}; i++) {
    vec4 s = uStirs[i];
    float r = abs(s.w);
    if (r < 0.01 || abs(vWater.y - s.y) > 2.0) continue;
    vec2 o = vWater.xz - s.xz;
    float d = length(o) + 0.6 * (wFlow.w - 0.5) + 0.5 * wN;
    if (s.w > 0.0) {
      float out_ = max(0.0, d - r), ring = 0.5 + 0.5 * sin(out_ * 1.9 - uWaterTime * 2.6 + 3.0 * wWind.w);
      wStir = max(wStir, exp(-out_ / (0.55 * r)) + 0.62 * ring * ring * exp(-out_ / (1.7 * r)) * smoothstep(0.0, 0.6 * r, out_));
      wSlope += o / max(d, 0.1) * 0.10 * cos(out_ * 1.9 - uWaterTime * 2.6 + 3.0 * wWind.w) * exp(-out_ / (2.2 * r)) * wNear;
    } else if (d < 9.0 * r) {
      float push = smoothstep(0.1, 1.2, vFlow.z), a = dot(o, vWave.xy), b = abs(dot(o, wAcross)) + 0.5 * wN, down = max(0.0, a);
      float collar = 1.0 - smoothstep(r * 1.02, r * 1.26 + 0.12, d);
      float at = (b - 0.92 * r - 0.27 * down) / (0.16 + 0.05 * down), mid = b / (0.62 * r);
      float arm = exp(-at * at) * smoothstep(-0.7 * r, 0.3 * r, a) * exp(-down / (3.6 * r));
      float eddy = exp(-mid * mid) * smoothstep(0.3 * r, 1.1 * r, a) * exp(-down / (2.2 * r));
      wStir = max(wStir, max(collar * mix(0.42, 0.95, push), push * max(arm, 0.75 * eddy)));
    }
  }
  float wCover = clamp(vFlow.w * (0.55 + 0.9 * wWind.w) + 1.15 * wRip.z + 0.45 * wCrest + wStir, 0.0, 1.0);
  float wLace = (wFlow.z - 0.32) * 0.30 + (wFine.z - 0.32) * 0.12;
  float wT = mix(0.46, -0.10, wCover), wE = max(0.045, 0.8 * fwidth(wN)), wF = wN + wLace;
  float wThick = smoothstep(wT, wT + 2.2 * wE, wF), wThin = smoothstep(wT - 0.20, wT + 0.05, wF);
  float wFoam = mix(wCover * 0.5, max(wThick, 0.42 * wThin) * smoothstep(0.02, 0.16, wCover), wNear);
  vec2 wPx = dFdx(vWater.xz), wPy = dFdy(vWater.xz), wPd = vec2(dFdx(vShore.x), dFdy(vShore.x));
  float wDet = wPx.x * wPy.y - wPx.y * wPy.x;
  float wSteep = length(wPd.x * vec2(wPy.y, -wPy.x) + wPd.y * vec2(-wPx.y, wPx.x)) / max(abs(wDet), 1e-9);
  float wOff = wDepth / clamp(wSteep, 0.12, 1.6) * 0.30;
  float wLap = fract(uWaterTime * 0.16 + 0.9 * wWind.w), wLine = abs(wOff + 0.10 * wN - mix(0.46, 0.09, wLap));
  float wEdge = max(1.0 - smoothstep(0.03, 0.10, wOff - 0.22 * wF), 0.75 * (1.0 - smoothstep(0.012, 0.050, wLine)) * sin(3.14159 * wLap) * smoothstep(-0.10, 0.10, wF));
  wFoam = max(wFoam, wEdge * mix(0.35, 0.92, wNear));
  wColor = mix(wColor, ${FOAM} * (0.90 + 0.9 * dot(wSlope, vec2(-0.83, -0.55))), wFoam);
  diffuseColor.rgb = wColor + wCast * vec3(0.30, 0.36, 0.22) * (1.0 - wFoam);
  diffuseColor.a = mix(mix(0.30, 0.94, 1.0 - exp(-2.3 * max(0.0, vShore.x))), 0.97, max(wFoam, 0.5 * wCast)) * vShore.y * smoothstep(-0.03, 0.03, wDepth);
  if (!gl_FrontFacing) diffuseColor.a *= smoothstep(0.9, 1.6, vShore.x);`;

/** The sky and the banks in the water, made from the fog's colour: they follow the storm, the dream and the caves by themselves. */
const FRAGMENT_SKY = `#ifdef USE_FOG
  vec3 wTo = normalize(vViewPosition), wUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float wSkim = 0.02 + 0.98 * pow(1.0 - clamp(dot(wTo, normal), 0.0, 1.0), 4.0);
  // From below there is no bank to mirror: the light of the sky comes through.
  float wSky = (gl_FrontFacing ? min(wSkim, 0.62) : 0.3) * (1.0 - wFoam);
  vec3 wSeen = gl_FrontFacing ? skyIn(clamp(dot(reflect(-wTo, normal), wUp), 0.0, 1.0), fogColor) : uHaze * vec3(0.62, 0.86, 0.98);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, wSeen, wSky);
  if (gl_FrontFacing) gl_FragColor.a = mix(gl_FragColor.a, vShore.y, 0.8 * wSky * step(0.02, wDepth));
#endif
#include <fog_fragment>`;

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
      .replace('#include <common>', `#include <common>${shared}\nuniform vec4 uPhase[2];\nuniform vec4 uStirs[${STIRS}];\nuniform vec3 uHaze;${RIPPLE_GLSL}${WAVES_GLSL}${SKY_GLSL}
float streaks(vec2 at) { return texture2D(uGrain, at * vec2(0.07, 0.22)).r; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>${FRAGMENT_WATER}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(mix(0.24, 0.55, smoothstep(25.0, 160.0, wDist)), 0.95, wFoam);`)
      // Seen from below, the light comes through the surface from above.
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  vec3 wTilt = vec3(-wRip.x, 0.0, -wRip.y) * 1.4;
  wTilt.xz += vWave.xy * 0.24 * wHold * sin(wBend) - wSlope;
  normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.75 * smoothstep(40.0, 220.0, wDist)) + (viewMatrix * vec4(wTilt, 0.0)).xyz);
  if (!gl_FrontFacing) normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  nonPerturbedNormal = normal;`)
      .replace('#include <fog_fragment>', FRAGMENT_SKY);
  };
  m.customProgramCacheKey = () => 'water-surface-v8';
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

/** The corners of the mesh that lie in one cell of the ground, and a place in each other cell that their shore takes in. */
interface Shore {
  readonly x: number;
  readonly z: number;
  readonly ids: number[];
  readonly beside: Map<string, readonly [number, number]>;
  /** Measured, but without all of the cells beside it. */
  half: boolean;
}
type Ground = (x: number, z: number) => number | null;

/** Places looked at between two corners, for where the ground comes up through the water. */
const LOOKS = 8;
/** A corner is made no drier than this to bring the shore to its place (m): it has other neighbours too. */
const DRIEST = -4;

interface Tile {
  readonly instance: number;
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

const cellAt = (at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number): string => cellKey(...cellOf(at.getX(i), at.getZ(i)));

/** For each corner, the nearest of its neighbours that was cut deeper: the way to the middle of the water. */
function inwardOf(at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, cut: Float32Array, index: THREE.BufferAttribute, corners: number): Int32Array {
  const inward = new Int32Array(corners).fill(-1), best = new Float32Array(corners).fill(Infinity);
  for (let t = 0; t < index.count; t++) {
    const i = index.getX(t);
    for (const o of [1, 2]) {
      const j = index.getX(t - (t % 3) + ((t + o) % 3)), d = len(at.getX(j) - at.getX(i), at.getZ(j) - at.getZ(i));
      if (cut[j] <= cut[i] + 0.05 || d >= best[i] || d === 0) continue;
      best[i] = d;
      inward[i] = j;
    }
  }
  return inward;
}

export class WaterSurface {
  readonly root = new THREE.Group();
  readonly material = surfaceMaterial();
  readonly mesh: GeometryBatch;
  private readonly tiles: readonly Tile[];
  /** The cells whose ground has not been measured yet. */
  private unsounded: Shore[] = [];
  /** How deep each corner was cut, and its nearest neighbour towards the middle of the water, or -1. */
  private readonly cut: Float32Array;
  private readonly inward: Int32Array;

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
    const total = (count: (g: THREE.BufferGeometry) => number) => all.reduce((n, g) => n + count(g), 0), corners = total((g) => g.getAttribute('position').count);
    this.mesh = new GeometryBatch(this.material, Math.max(1, byTile.size), Math.max(3, corners), Math.max(3, total((g) => g.index!.count)));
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
    const at = this.mesh.geometry.getAttribute('position'), shore = this.mesh.geometry.getAttribute('aShore'), cells = new Map<string, Shore>();
    this.cut = Float32Array.from({ length: corners }, (_, i) => shore.getX(i));
    this.inward = inwardOf(at, this.cut, this.mesh.geometry.index!, corners);
    for (let i = 0; i < corners; i++) {
      const key = cellAt(at, i), cell: Shore = cells.get(key) ?? { x: at.getX(i), z: at.getZ(i), ids: [], beside: new Map(), half: false }, j = this.inward[i];
      cells.set(key, cell);
      cell.ids.push(i);
      if (j >= 0 && cellAt(at, j) !== key) cell.beside.set(cellAt(at, j), [at.getX(j), at.getZ(j)]);
    }
    this.unsounded = [...cells.values()];
  }

  /**
   * How deep the water is comes from the shape its bed was cut to, but a high bank rises out of it sooner than a low
   * one. So once a cell's ground is there, the depth over it is measured: that puts the shore where it is seen. One
   * cell a call, and each only once, or twice if a cell beside it comes later. True if there may be more to do.
   */
  sound(ground: Ground): boolean {
    const whole = (c: Shore): boolean => [...c.beside.values()].every(([x, z]) => ground(x, z) !== null);
    const k = this.unsounded.findIndex((c) => ground(c.x, c.z) !== null && (!c.half || whole(c)));
    if (k < 0) return false;
    const cell = this.unsounded[k], { ids } = cell, shore = this.mesh.geometry.getAttribute('aShore') as THREE.BufferAttribute;
    cell.half = !whole(cell);
    if (!cell.half) this.unsounded.splice(k, 1);
    let from = Infinity, to = 0;
    for (const i of ids) {
      const depth = this.depthAt(i, ground);
      shore.setX(i, depth > 0 ? depth : this.rimAt(i, depth, ground));
      from = Math.min(from, i);
      to = Math.max(to, i + 1);
    }
    shore.addUpdateRange(from * 2, (to - from) * 2);
    shore.needsUpdate = true;
    return true;
  }

  /** How deep the water is at a corner, by its ground. */
  private depthAt(i: number, ground: Ground): number {
    const at = this.mesh.geometry.getAttribute('position'), cut = this.cut[i], deep = at.getY(i) - (ground(at.getX(i), at.getZ(i)) ?? at.getY(i) - cut);
    // Where a river leaves its bed for a drop, the ground far below is not its depth: it looks deep in the middle, and
    // ends where it was cut to. Elsewhere what was cut dry stays dry, as the mesh ends there.
    if (deep > Math.max(0, cut) + 1) return cut + smooth(0.3, 0.6, cut);
    return cut > 0 ? deep : Math.min(deep, cut);
  }

  /**
   * What to give a dry corner. The depth runs straight from corner to corner and the ground does not, so its own height
   * would put the shore out under the bank, or short of a cliff. This puts it where the ground meets the water.
   */
  private rimAt(i: number, dry: number, ground: Ground): number {
    const a = this.inward[i], wet = a < 0 ? 0 : this.depthAt(a, ground);
    if (wet <= 0) return Math.max(DRY, dry);
    const at = this.mesh.geometry.getAttribute('position'), to = (k: number, t: number) => at.getComponent(a, k) + (at.getComponent(i, k) - at.getComponent(a, k)) * t;
    let last = wet;
    for (let n = 1; n <= LOOKS; n++) {
      const t = n / LOOKS, y = ground(to(0, t), to(2, t));
      if (y === null) continue;
      const deep = to(1, t) - y;
      if (deep > 0) {
        last = deep;
        continue;
      }
      const shore = (n - 1 + last / (last - deep)) / LOOKS;
      return Math.max(DRIEST, (-wet * (1 - shore)) / shore);
    }
    return Math.max(DRY, dry);
  }

  /** Show only what reaches within `range` of the focus: the rest is lost in the fog. */
  update(x: number, z: number): void {
    for (const t of this.tiles) this.mesh.setVisibleAt(t.instance, len(t.x - x, t.z - z) - t.r <= this.range);
  }

  dispose(): void {
    this.mesh.dispose();
    this.material.dispose();
    this.root.clear();
  }
}
