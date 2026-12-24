import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CROWD_SPOTS, type CrowdSpot, type CrowdType } from '../content/world/crowds';
import { dressBatch, type PopulationLoader } from './populationMesh';
import { bindPortrait, isPortrait, portraitSeed, posePortrait } from '../render/fx/portrait';
import type { QualityLevel } from '../render/quality';

/** Most figures drawn at once, per graphics quality (spec §5.6). */
export const CROWD_CAP: Readonly<Record<QualityLevel, number>> = { low: 6, medium: 12, high: 20 };
/** A figure is only drawn this close to the player, and only where the ground is loaded. */
export const CROWD_REACH: Readonly<Record<QualityLevel, number>> = { low: 40, medium: 55, high: 70 };
/** A figure gives way when the player is closer than this (m). */
export const STEP_ASIDE_M = 1.5;
const WALK_SPEED = 0.9;
const byDistance = (a: { d2: number }, b: { d2: number }): number => a.d2 - b.d2;
const STEP_RATE = 8;
/**
 * Where a frame has no room for other players and the crowd, the crowd gives way, a whole type at a time: that is
 * what a draw call buys. A single heavy frame sends nobody away, and they are back only once there has been
 * room for a good while, so turning round makes nobody blink (s).
 */
const GIVE_AFTER = 0.4;
const BACK_AFTER = 6;
/** Coming and going (s). */
const FADE = 0.4;
/** A type that is drawn counts as this much nearer, so that two at the same distance do not take turns (m). */
const STAY = 8;

type Ground = (x: number, z: number) => number | null;
export interface CrowdOptions {
  load?: PopulationLoader;
  /** The spots to draw (the sample spots in `content/world/crowds.ts` by default). */
  spots?: readonly CrowdSpot[];
  /** False for a point whose cell is not loaded: nothing is drawn there. Everything is loaded by default. */
  isLoaded?: (x: number, z: number) => boolean;
  /** Terrain height; a null answer means the ground there is not loaded. Without it, figures stand at the player's height. */
  ground?: Ground;
}

interface Look {
  height: number;
  body: number;
  head: number;
  prop: number;
  /** The small primitive held by the figure. */
  kind: 'basket' | 'hoe' | 'bag' | 'broom' | 'spear' | 'staff' | 'pack' | 'none' | 'glow';
}
const SKIN = 0xe6c39b;
/** Greybox capsules in each region's tints, each with a prop in hand (spec §9, §10.8). */
const LOOKS: Readonly<Record<CrowdType, Look>> = {
  villager: { height: 1.55, body: 0x6f9f58, head: SKIN, prop: 0xb98a4e, kind: 'basket' },
  farmhand: { height: 1.65, body: 0x9a7b4f, head: SKIN, prop: 0x6b5233, kind: 'hoe' },
  shopper: { height: 1.55, body: 0xc2685a, head: SKIN, prop: 0xe7d8a8, kind: 'bag' },
  child: { height: 1.05, body: 0xe2c64a, head: SKIN, prop: 0x8c6a3d, kind: 'none' },
  guard: { height: 1.8, body: 0x5a6f93, head: SKIN, prop: 0x9aa3ad, kind: 'spear' },
  monk: { height: 1.6, body: 0x7a7a7a, head: SKIN, prop: 0x8c6a3d, kind: 'broom' },
  pilgrim: { height: 1.6, body: 0xe9e4d6, head: SKIN, prop: 0x6b5233, kind: 'staff' },
  porter: { height: 1.5, body: 0x7b5a3a, head: SKIN, prop: 0xa07840, kind: 'pack' },
  traveller: { height: 1.55, body: 0x4f6f7a, head: SKIN, prop: 0xcda24c, kind: 'bag' },
  lanternSpirit: { height: 0.7, body: 0xffd98a, head: 0xfff1c9, prop: 0xfff1c9, kind: 'glow' },
};

function paint(geo: THREE.BufferGeometry, color: number, at: THREE.Vector3, rot?: THREE.Euler): THREE.BufferGeometry {
  if (rot) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(rot));
  geo.translate(at.x, at.y, at.z);
  const c = new THREE.Color(color);
  const n = geo.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** One merged, vertex-coloured greybox figure of a type: a capsule, a head and a prop. Faces +z. */
export function crowdGeometry(type: CrowdType): THREE.BufferGeometry {
  const look = LOOKS[type], h = look.height;
  const r = Math.min(0.24, h * 0.15);
  const parts: THREE.BufferGeometry[] = [];
  if (look.kind === 'glow') {
    parts.push(paint(new THREE.SphereGeometry(0.22, 10, 8), look.body, new THREE.Vector3(0, 0.45, 0)));
    parts.push(paint(new THREE.SphereGeometry(0.08, 8, 6), look.prop, new THREE.Vector3(0, 0.45, 0.2)));
    return mergeGeometries(parts)!;
  }
  parts.push(paint(new THREE.CapsuleGeometry(r, h - 0.3 - 2 * r + 0.1, 3, 8), look.body, new THREE.Vector3(0, (h - 0.3) / 2, 0)));
  parts.push(paint(new THREE.SphereGeometry(r * 0.8, 8, 6), look.head, new THREE.Vector3(0, h - 0.15, 0)));
  const hand = new THREE.Vector3(r + 0.1, 0.5 * h, 0.05);
  switch (look.kind) {
    case 'basket': parts.push(paint(new THREE.CylinderGeometry(0.14, 0.11, 0.16, 8), look.prop, new THREE.Vector3(r + 0.12, 0.55 * h, 0.1))); break;
    case 'bag': parts.push(paint(new THREE.BoxGeometry(0.2, 0.24, 0.1), look.prop, new THREE.Vector3(r + 0.12, 0.5 * h, 0.05))); break;
    case 'pack': parts.push(paint(new THREE.BoxGeometry(0.5, 0.6, 0.35), look.prop, new THREE.Vector3(0, 0.62 * h, -r - 0.15))); break;
    case 'hoe': parts.push(paint(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 4), look.prop, hand.clone().setY(0.75), new THREE.Euler(0.25, 0, 0)));
      parts.push(paint(new THREE.BoxGeometry(0.2, 0.04, 0.12), 0x9aa3ad, hand.clone().setY(1.4).setZ(0.25))); break;
    case 'broom': parts.push(paint(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 4), look.prop, hand.clone().setY(0.65), new THREE.Euler(0.3, 0, 0)));
      parts.push(paint(new THREE.BoxGeometry(0.28, 0.14, 0.1), 0xc9a24c, hand.clone().setY(0.08).setZ(-0.1))); break;
    case 'spear': parts.push(paint(new THREE.CylinderGeometry(0.02, 0.02, 2.1, 4), look.prop, hand.clone().setY(1.05))); break;
    case 'staff': parts.push(paint(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 4), look.prop, hand.clone().setY(0.85))); break;
    default: break;
  }
  return mergeGeometries(parts)!;
}

interface Extent {
  /** Path length: round the loop if walking, else end to end. Measured once. */
  length: number;
  closed: boolean;
  cx: number;
  cz: number;
  /** The farthest a figure can be from (cx, cz), including a step aside. */
  radius: number;
}
interface Figure {
  spot: CrowdSpot;
  extent: Extent;
  /** Expression timing follows the figure when distance sorting changes its instance slot. */
  seed: number;
  /** This figure's share of the way round or along the path, 0 to 1. */
  phase: number;
  /** Where the figure is drawn now, and the offset it took to step aside. */
  x: number; y: number; z: number; heading: number;
  /** Where its path puts it now, before it steps aside. */
  bx: number; bz: number;
  ox: number; oz: number;
  d2: number;
}
interface Batch {
  mesh: THREE.InstancedMesh;
  count: number;
  poses?: THREE.InstancedBufferAttribute;
  /** 0 is gone and 1 is whole. */
  shown: { value: number };
}

/** Let a painted type through dot by dot while it comes or goes. The stand-ins, which share a material, go at once. */
function letThrough(material: THREE.Material, shown: { value: number }): void {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.uShown = shown;
    shader.fragmentShader = `uniform float uShown;\n${shader.fragmentShader}`.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (uShown < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uShown) discard;`);
  };
  material.customProgramCacheKey = () => `${key}|crowd-fade`;
}

const lengthOf = (path: readonly [number, number][], closed: boolean): number => {
  let l = 0;
  for (let i = 0; i < path.length - (closed ? 0 : 1); i++) {
    const a = path[i], b = path[(i + 1) % path.length];
    l += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return l;
};
/** The point `dist` metres along a path (wrapping when closed), and the direction there. */
function along(path: readonly [number, number][], total: number, dist: number, closed: boolean, out: { x: number; z: number; heading: number }): void {
  if (total <= 0) { out.x = path[0][0]; out.z = path[0][1]; out.heading = 0; return; }
  let d = closed ? ((dist % total) + total) % total : Math.min(total, Math.max(0, dist));
  const n = path.length - (closed ? 0 : 1);
  for (let i = 0; i < n; i++) {
    const a = path[i], b = path[(i + 1) % path.length];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d <= seg || i === n - 1) {
      const t = seg > 0 ? Math.min(1, d / seg) : 0;
      out.x = a[0] + (b[0] - a[0]) * t;
      out.z = a[1] + (b[1] - a[1]) * t;
      out.heading = Math.atan2(b[0] - a[0], b[1] - a[1]);
      return;
    }
    d -= seg;
  }
}

/**
 * Render-only crowds: instanced figures that walk a path or loop a task, one `InstancedMesh` (so one
 * draw) per figure type, capped per graphics quality, and stepping aside when the player comes
 * within 1.5 m. They have no sim, no collision and no talk.
 */
export class AmbientCrowd {
  private readonly figures: Figure[] = [];
  private readonly near: Figure[] = [];
  private readonly batches = new Map<CrowdType, Batch>();
  private readonly root = new THREE.Group();
  private readonly scratch = new THREE.Object3D();
  private readonly pose = new THREE.Vector3();
  private readonly pos = { x: 0, z: 0, heading: 0 };
  private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly isLoaded: (x: number, z: number) => boolean;
  private readonly ground: Ground | undefined;
  private clock = 0;
  private shown = 0;
  private drawCalls = 0;
  /** The most types drawn now, and how long that has been too many or fewer than there is room for (s). */
  private most = Infinity;
  private waited = 0;
  private less = false;
  private level = 0;

  private readonly load?: PopulationLoader;

  constructor(scene: THREE.Object3D, options: CrowdOptions = {}) {
    this.load = options.load;
    this.isLoaded = options.isLoaded ?? (() => true);
    this.ground = options.ground;
    this.root.name = 'Ambient crowd';
    for (const spot of options.spots ?? CROWD_SPOTS) {
      if (spot.path.length === 0) continue;
      const closed = spot.task === 'walk' && spot.path.length > 2;
      let cx = 0, cz = 0;
      for (const [px, pz] of spot.path) { cx += px; cz += pz; }
      cx /= spot.path.length; cz /= spot.path.length;
      let radius = 0;
      for (const [px, pz] of spot.path) radius = Math.max(radius, Math.hypot(px - cx, pz - cz));
      const extent: Extent = { length: lengthOf(spot.path, closed), closed, cx, cz, radius: radius + STEP_ASIDE_M + 1 };
      for (let k = 0; k < spot.count; k++) {
        const seed = portraitSeed(`${spot.id}:${k}`);
        this.figures.push({ spot, extent, seed, phase: k / spot.count, x: 0, y: 0, z: 0, heading: 0, bx: 0, bz: 0, ox: 0, oz: 0, d2: 0 });
      }
    }
    scene.add(this.root);
  }

  /** `room`: the draw calls the other players leave to the crowd (src/net/presence/others.ts). */
  update(dt: number, player: { x: number; z: number; y?: number }, quality: QualityLevel, hidden = false, room = Infinity): void {
    this.root.visible = !hidden;
    if (hidden) {
      this.shown = this.drawCalls = 0;
      for (const b of this.batches.values()) { b.count = b.mesh.count = 0; b.mesh.visible = false; }
      return;
    }
    this.clock += Math.max(0, dt);
    const reach = CROWD_REACH[quality], reach2 = reach * reach;
    const near = this.near;
    near.length = 0;
    for (const f of this.figures) {
      // Skip a spot wholly out of reach before any path maths.
      const e = f.extent, r = reach + e.radius;
      if ((e.cx - player.x) ** 2 + (e.cz - player.z) ** 2 > r * r) continue;
      this.place(f);
      f.d2 = (f.bx - player.x) ** 2 + (f.bz - player.z) ** 2;
      if (f.d2 > reach2 || !this.isLoaded(f.bx, f.bz)) continue;
      const gy = this.ground ? this.ground(f.bx, f.bz) : (player.y ?? 0);
      if (gy === null) continue;
      f.y = gy;
      near.push(f);
    }
    near.sort(byDistance);
    near.length = Math.min(near.length, CROWD_CAP[quality]);
    this.giveWay(dt, room);

    for (const b of this.batches.values()) b.count = 0;
    const k = 1 - Math.exp(-STEP_RATE * Math.max(0, dt));
    this.shown = 0;
    for (const f of near) {
      const batch = this.batches.get(f.spot.type);
      if (!batch || batch.shown.value <= 0) continue;
      this.shown++;
      this.stepAside(f, player, k);
      const o = this.scratch;
      const walking = f.spot.task === 'walk';
      const bob = walking ? Math.abs(Math.sin(this.clock * 5 + f.phase * 20)) * 0.04 : 0;
      const lean = walking ? 0 : Math.sin(this.clock * 1.6 + f.phase * 9) * 0.12;
      const float = f.spot.type === 'lanternSpirit' ? 0.5 + Math.sin(this.clock * 1.4 + f.phase * 7) * 0.12 : 0;
      o.position.set(f.x, f.y + bob + float, f.z);
      o.rotation.set(lean, f.heading, 0, 'YXZ');
      o.updateMatrix();
      if (batch.poses) {
        posePortrait(this.pose, this.clock, f.seed);
        batch.poses.setXYZ(batch.count, this.pose.x, this.pose.y, this.pose.z);
      }
      batch.mesh.setMatrixAt(batch.count++, o.matrix);
    }
    this.drawCalls = 0;
    for (const b of this.batches.values()) {
      b.mesh.count = b.count;
      b.mesh.visible = b.count > 0;
      if (b.count > 0) {
        b.mesh.instanceMatrix.needsUpdate = true;
        if (b.poses) b.poses.needsUpdate = true;
        this.drawCalls++;
      }
    }
  }

  /** Figures drawn and instanced draws used by the last update. */
  stats(): { figures: number; draws: number } {
    return { figures: this.shown, draws: this.drawCalls };
  }

  dispose(): void {
    for (const b of this.batches.values()) { b.mesh.geometry.dispose(); b.mesh.dispose(); }
    this.batches.clear();
    this.material.dispose();
    this.root.clear();
    this.root.removeFromParent();
  }

  /** Which types are drawn: all of them, or as many as there is `room` for, those with somebody near first. */
  private giveWay(dt: number, room: number): void {
    if (room === this.most) this.waited = 0;
    else {
      const less = room < this.most;
      if (!this.waited || less !== this.less) {
        this.waited = 0;
        this.level = room;
      }
      this.less = less;
      // What the whole wait had room for, not its last frame.
      this.level = less ? Math.max(this.level, room) : Math.min(this.level, room);
      if ((this.waited += Math.max(0, dt)) >= (less ? GIVE_AFTER : BACK_AFTER)) {
        this.most = this.level;
        this.waited = 0;
      }
    }
    const types = new Map<CrowdType, number>();
    for (const { spot: { type }, d2 } of this.near) {
      if (!types.has(type)) types.set(type, Math.sqrt(d2) - ((this.batches.get(type)?.shown.value ?? 0) > 0 ? STAY : 0));
    }
    [...types].sort((a, b) => a[1] - b[1]).forEach(([type], i) => {
      const batch = this.batches.get(type), stays = i < this.most;
      if (!batch) {
        if (stays) this.batch(type);
      } else if (!stays && !batch.mesh.count) batch.shown.value = 0;
      else batch.shown.value = THREE.MathUtils.clamp(batch.shown.value + (stays ? dt : -dt) / FADE, 0, 1);
    });
  }

  /** The figure's spot on its path now, before any stepping aside. */
  private place(f: Figure): void {
    const { path, task } = f.spot;
    const { length: total, closed } = f.extent;
    const p = this.pos;
    if (task === 'walk') {
      along(path, total, (f.phase * total) + this.clock * WALK_SPEED, closed, p);
    } else {
      const u = 0.5 + 0.5 * Math.sin(this.clock * 0.25 + f.phase * 6.283);
      along(path, total, (f.phase * 0.6 + u * 0.4) * total, false, p);
      if (task !== 'sit' && task !== 'fish') p.heading += Math.sin(this.clock * 0.25 + f.phase * 6.283) > 0 ? 0 : Math.PI;
    }
    f.x = p.x + f.ox;
    f.z = p.z + f.oz;
    f.heading = p.heading;
    f.bx = p.x;
    f.bz = p.z;
  }

  /** Slide the figure out of the player's way: smoothly, never closer than 1.5 m once drawn. */
  private stepAside(f: Figure, player: { x: number; z: number }, k: number): void {
    let dx = f.bx - player.x, dz = f.bz - player.z;
    let d = Math.hypot(dx, dz);
    let tx = 0, tz = 0;
    if (d < STEP_ASIDE_M) {
      if (d < 1e-4) { dx = Math.cos(f.heading); dz = -Math.sin(f.heading); d = 1; }
      const push = (STEP_ASIDE_M + 0.15 - Math.hypot(f.bx - player.x, f.bz - player.z));
      tx = (dx / (d || 1)) * push;
      tz = (dz / (d || 1)) * push;
    }
    f.ox += (tx - f.ox) * k;
    f.oz += (tz - f.oz) * k;
    f.x = f.bx + f.ox;
    f.z = f.bz + f.oz;
    // Never draw one inside the circle, however far the smoothing has got.
    const ex = f.x - player.x, ez = f.z - player.z, e = Math.hypot(ex, ez);
    if (e < STEP_ASIDE_M) {
      const edge = STEP_ASIDE_M + 0.01;
      f.x = e > 1e-4 ? player.x + (ex / e) * edge : player.x + edge;
      f.z = e > 1e-4 ? player.z + (ez / e) * edge : player.z;
      f.ox = f.x - f.bx;
      f.oz = f.z - f.bz;
    }
  }

  /** The first figure of a type: from now on it has a mesh. */
  private batch(type: CrowdType): void {
    const mesh = new THREE.InstancedMesh(crowdGeometry(type), this.material, CROWD_CAP.high);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.name = `crowd:${type}`;
    mesh.count = 0;
    this.root.add(mesh);
    const batch: Batch = { mesh, count: 0, shown: { value: 1 } };
    if (this.load) {
      const key = `crowd_${type}`;
      void dressBatch(mesh, key, this.load).then(() => {
        if (!mesh.parent || !mesh.material.map) return;
        if (isPortrait(key)) {
          batch.poses = new THREE.InstancedBufferAttribute(new Float32Array(CROWD_CAP.high * 3), 3);
          batch.poses.setUsage(THREE.DynamicDrawUsage);
          mesh.geometry.setAttribute('portraitPose', batch.poses);
          bindPortrait(mesh.material, key);
        }
        letThrough(mesh.material, batch.shown);
      });
    }
    this.batches.set(type, batch);
  }
}
