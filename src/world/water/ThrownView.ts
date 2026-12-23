import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PaintedMaterial, paintedGeometry, type PaintedPart } from '../../render/painted';
import { GeometryBatch } from '../GeometryBatch';
import { THROWABLES, type Throwable } from './throwables';
import { MOST, SHRINKS, type Item } from './thrown';

/**
 * Draws the thrown things, all in one draw call whatever is out (`GeometryBatch`), and the dots that show where
 * a throw will go. The models are built here from a few painted shapes: nothing to download.
 */

const DOTS = 40;
/** Dots in the ring round the place it comes down. */
const RING = 16;

const at = (x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0): THREE.Matrix4 =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

/** Every part without an index, so that they merge. */
const loose = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  const out = g.index ? g.toNonIndexed() : g;
  if (!out.getAttribute('uv')) out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.getAttribute('position').count * 2), 2));
  return out;
};
const ball = (w = 14, h = 10): THREE.BufferGeometry => loose(new THREE.SphereGeometry(1, w, h));

/** A lump of stone: a ball of flat faces, each corner pushed in or out. The same corner moves the same way on every face. */
function lump(detail: number, rough: number, seed: number): THREE.BufferGeometry {
  const g = loose(new THREE.IcosahedronGeometry(1, detail)), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(Math.round(x * 50) * 12.9 + Math.round(y * 50) * 78.2 + Math.round(z * 50) * 37.7 + seed) * 43758.5;
    const k = 1 - rough * (n - Math.floor(n));
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}

function triangles(points: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  return loose(g);
}

/** A folded paper boat: a hull pinched at both ends, with the point of the hat standing up in the middle. Bow at +z. */
function paperBoat(): PaintedPart[] {
  const bow = [0, 0.75, 1.25], stern = [0, 0.75, -1.25], left = [0.62, 0.5, 0], right = [-0.62, 0.5, 0], keelF = [0, -0.45, 0.55], keelB = [0, -0.45, -0.55];
  const top = [0, 1.35, 0], inF = [0, 0.12, 0.62], inB = [0, 0.12, -0.62];
  const both = (a: number[], b: number[], c: number[]) => [...a, ...b, ...c, ...a, ...c, ...b];
  const hull = [
    ...both(bow, left, keelF), ...both(left, keelB, keelF), ...both(left, stern, keelB),
    ...both(bow, keelF, right), ...both(right, keelF, keelB), ...both(right, keelB, stern),
  ];
  const hat = [...both(top, inF, [0.3, 0.2, 0]), ...both(top, [0.3, 0.2, 0], inB), ...both(top, [-0.3, 0.2, 0], inF), ...both(top, inB, [-0.3, 0.2, 0])];
  return [{ geometry: triangles(hull), color: 0xf4f1e6, roughness: 0.9 }, { geometry: triangles(hat), color: 0xff8f6b, roughness: 0.9 }];
}

function parts(kind: Throwable): PaintedPart[] {
  switch (kind.id) {
    case 'stone':
      return [{ geometry: lump(1, 0.14, 3), at: at(0, 0, 0, 1.15, 0.4, 0.95), color: 0x8ea3b4, roughness: 0.7 }];
    case 'rock':
      return [
        { geometry: lump(1, 0.24, 8), color: 0x8b8a86, roughness: 0.95 },
        { geometry: lump(1, 0.3, 21), at: at(0.08, 0.38, 0.05, 0.78, 0.6, 0.74), color: 0x7fae4e, roughness: 1 },
      ];
    case 'duck':
      return [
        { geometry: ball(), at: at(0, -0.12, -0.06, 0.8, 0.66, 1), color: 0xffd23a, roughness: 0.35 },
        { geometry: loose(new THREE.ConeGeometry(0.34, 0.6, 8)), at: at(0, 0.26, -0.92, 1, 1, 0.8, -0.95), color: 0xffd23a, roughness: 0.35 },
        { geometry: ball(), at: at(0, 0.68, 0.4, 0.52), color: 0xffd23a, roughness: 0.35 },
        { geometry: ball(8, 6), at: at(0, 0.58, 0.95, 0.26, 0.1, 0.24), color: 0xff7a1f, roughness: 0.4 },
        { geometry: ball(8, 6), at: at(0.27, 0.84, 0.77, 0.09), color: 0x1b1b22, roughness: 0.2 },
        { geometry: ball(8, 6), at: at(-0.27, 0.84, 0.77, 0.09), color: 0x1b1b22, roughness: 0.2 },
        { geometry: ball(8, 6), at: at(0.74, -0.02, -0.12, 0.16, 0.32, 0.52), color: 0xffc01f, roughness: 0.35 },
        { geometry: ball(8, 6), at: at(-0.74, -0.02, -0.12, 0.16, 0.32, 0.52), color: 0xffc01f, roughness: 0.35 },
      ];
    case 'ball':
      return [
        ...[0xff5a4f, 0xffffff, 0x3aa7f0, 0xffffff, 0xffcf33, 0xffffff].map((color, i) => ({
          geometry: loose(new THREE.SphereGeometry(1, 4, 14, (i * Math.PI) / 3, Math.PI / 3)), color, roughness: 0.3,
        })),
        { geometry: ball(10, 5), at: at(0, 0.97, 0, 0.2, 0.06, 0.2), color: 0x3aa7f0, roughness: 0.3 },
        { geometry: ball(10, 5), at: at(0, -0.97, 0, 0.2, 0.06, 0.2), color: 0x3aa7f0, roughness: 0.3 },
      ];
    case 'boat':
      return paperBoat();
    default:
      return [
        { geometry: ball(), color: 0x1f8fd6, roughness: 0.25 },
        { geometry: loose(new THREE.TorusGeometry(0.98, 0.09, 6, 20)), at: at(0, 0, 0, 1, 1, 1, Math.PI / 2), color: 0xbff4ff, roughness: 0.3, emissive: 0x7fe9ff },
        { geometry: loose(new THREE.CylinderGeometry(0.3, 0.34, 0.3, 10)), at: at(0, 1.02, 0), color: 0xe9d3a6, roughness: 0.9 },
        { geometry: loose(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 5)), at: at(0.06, 1.32, 0, 1, 1, 1, 0, 0, -0.35), color: 0xf7f3e8, roughness: 1 },
        { geometry: ball(6, 5), at: at(0.14, 1.53, 0, 0.12), color: 0xffc14a, roughness: 0.5, emissive: 0xff9d2e },
      ];
  }
}

export class ThrownView {
  readonly root = new THREE.Group();
  private readonly material = new PaintedMaterial();
  /** One place for each thing out, and one for the thing in the hand. */
  private readonly things: GeometryBatch;
  private readonly shapes = new Map<Throwable, number>();
  private shown = 0;
  private readonly dots: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();

  constructor() {
    this.root.name = 'thrown';
    this.material.glow.set(0.7, 0.7);
    const models = THROWABLES.map((k) => paintedGeometry(parts(k)).scale(k.r, k.r, k.r));
    const things = new GeometryBatch(this.material, MOST + 1, models.reduce((n, g) => n + g.getAttribute('position').count, 0), 0);
    models.forEach((g, i) => {
      this.shapes.set(THROWABLES[i], things.put(g));
      g.dispose();
    });
    for (let i = 0; i <= MOST; i++) things.setVisibleAt(things.addInstance(this.shapes.get(THROWABLES[0])!), false);
    things.name = 'thrown_things';
    things.castShadow = things.receiveShadow = true;
    // A dozen at most: sorting and culling them would cost more than it saves.
    things.sortObjects = things.perObjectFrustumCulled = false;
    this.things = things;
    const dot = mergeGeometries([new THREE.SphereGeometry(1, 8, 6)])!;
    this.dots = new THREE.InstancedMesh(dot, new THREE.MeshBasicMaterial({ color: 0xffe9a3, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false }), DOTS + RING);
    this.dots.name = 'thrown_aim';
    // Over the water, which is drawn at 1.5, and over the thrower. The path ends at the first thing in its way.
    this.dots.renderOrder = 1.8;
    this.dots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dots.count = 0;
    for (const mesh of [things, this.dots]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.root.add(mesh);
    }
  }

  /**
   * The things in the air and the water, and the one in the hand (`held`, at `hand`). `lead`: seconds since
   * the physics last stepped, so that nothing stutters between steps.
   */
  update(items: readonly Item[], lead: number, held: Throwable | null, hand: { x: number; y: number; z: number }, yaw: number): void {
    this.shown = 0;
    for (const it of items) {
      if (!it.live) continue;
      const still = it.calm > 0.6 ? 0 : lead, size = Math.min(1, it.left / SHRINKS);
      this.q.set(it.qx, it.qy, it.qz, it.qw);
      this.put(it.kind, it.x + it.vx * still, it.y + it.vy * still, it.z + it.vz * still, size);
    }
    if (held) {
      this.q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
      this.put(held, hand.x, hand.y, hand.z, 1);
    }
    this.things.visible = this.shown > 0;
    for (let i = this.shown; i <= MOST && this.things.getVisibleAt(i); i++) this.things.setVisibleAt(i, false);
  }

  private put(kind: Throwable, x: number, y: number, z: number, size: number): void {
    const shape = this.shapes.get(kind);
    if (shape === undefined || this.shown > MOST) return;
    const i = this.shown++;
    this.things.setGeometryIdAt(i, shape);
    this.things.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q, this.s.setScalar(size)));
    this.things.setVisibleAt(i, true);
  }

  /** The path of a throw as `n` points: dots as large on the screen far off as near, and a ring of them where it comes down. */
  aim(points: Float32Array, n: number): void {
    this.dots.count = 0;
    this.dots.visible = n > 0;
    if (n === 0) return;
    this.q.identity();
    const end = (n - 1) * 3, far = Math.hypot(points[end] - points[0], points[end + 2] - points[2]);
    // The first ones would sit in the thrower's face.
    for (let i = 2; i < n; i++) this.dot(points[i * 3], points[i * 3 + 1], points[i * 3 + 2], 0.03 + 0.006 * Math.hypot(points[i * 3] - points[0], points[i * 3 + 2] - points[2]));
    const wide = 0.45 + 0.018 * far;
    for (let i = 0; i < RING; i++) {
      const a = (i / RING) * Math.PI * 2;
      this.dot(points[end] + Math.cos(a) * wide, points[end + 1] + 0.05, points[end + 2] + Math.sin(a) * wide, 0.035 + 0.004 * far);
    }
    this.dots.instanceMatrix.needsUpdate = true;
  }

  private dot(x: number, y: number, z: number, r: number): void {
    this.dots.setMatrixAt(this.dots.count++, this.m.compose(this.p.set(x, y, z), this.q, this.s.setScalar(r)));
  }

  static readonly DOTS = DOTS;

  dispose(): void {
    this.root.removeFromParent();
    this.things.dispose();
    this.dots.geometry.dispose();
    this.dots.dispose();
    this.material.dispose();
    (this.dots.material as THREE.Material).dispose();
  }
}
