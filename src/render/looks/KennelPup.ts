import * as THREE from 'three';
import { PupPath, type Place } from './PupPath';

/** How far behind it keeps (m): on foot, behind someone mounted, and in a fight, where it is out of the way. */
const HEEL = 1.7;
const HEEL_MOUNTED = 3.6;
const HEEL_FIGHT = 6;
/** It sets off once it is this much further back than that (m), and how eagerly it closes up (1/s). */
const SLACK = 0.45;
const EAGER = 2.4;
const TOP_SPEED = 17;
/** It runs a little to the side of the way (m), so it is not under its owner's feet when they turn round. */
const ASIDE = 0.42;
/** Nearer to the camera than this (m) it would fill the view: it is not drawn. */
const LENS = 1.5;
/** Seconds of standing still before it sits, and how long it takes to appear. */
const SIT_AFTER = 1.6;
const APPEAR = 0.28;
/** The ground under it is trusted only this close to where its owner stood (m): under a bridge there is another. */
const GROUND_NEAR = 0.6;
/** Its owner is this far off (m), in the air mostly: it waits out of sight until there is ground to run on. */
const LOST = 14;
/** Water deeper than this carries it (m): its back and its head stay out. */
const SWIM = 0.3;

const COAT = 0xc8843f, CREAM = 0xf4e6c8, EAR = 0x7a4a22, NOSE = 0x1c1512, COLLAR = 0xc93636, TAG = 0xf0c548;

const BONES = ['hips', 'head', 'tail', 'foreL', 'foreR', 'hindL', 'hindR'] as const;
type BoneName = (typeof BONES)[number];
/** Where each bone turns, in metres from the ground under the pup, which looks along +z. */
const JOINT: Record<BoneName, [number, number, number]> = {
  hips: [0, 0.2, -0.13], head: [0, 0.33, 0.15], tail: [0, 0.31, -0.22],
  foreL: [0.065, 0.2, 0.12], foreR: [-0.065, 0.2, 0.12], hindL: [0.07, 0.2, -0.13], hindR: [-0.07, 0.2, -0.13],
};

type Part = [bone: BoneName, geometry: THREE.BufferGeometry, color: number, at: [number, number, number], turn?: [number, number, number], scale?: [number, number, number]];

function parts(): Part[] {
  const ball = (r: number, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
  const legs = (['foreL', 'foreR', 'hindL', 'hindR'] as const).flatMap((b): Part[] => {
    const [x, , z] = JOINT[b];
    return [
      [b, new THREE.CapsuleGeometry(0.031, 0.12, 3, 8), COAT, [x, 0.12, z]],
      [b, ball(0.04, 10, 7), CREAM, [x, 0.033, z + 0.012], undefined, [1, 0.78, 1.2]],
    ];
  });
  return [
    ['hips', new THREE.CapsuleGeometry(0.105, 0.2, 5, 12), COAT, [0, 0.245, -0.005], [Math.PI / 2, 0, 0], [0.95, 1, 1]],
    ['hips', ball(0.088), CREAM, [0, 0.235, 0.128], undefined, [0.86, 1.05, 0.9]],
    ['hips', new THREE.TorusGeometry(0.076, 0.016, 6, 16), COLLAR, [0, 0.315, 0.125], [1.15, 0, 0]],
    ['hips', ball(0.021, 8, 6), TAG, [0, 0.268, 0.212]],
    ['head', ball(0.108), COAT, [0, 0.415, 0.18], undefined, [1.04, 0.96, 0.98]],
    ['head', ball(0.058, 10, 8), CREAM, [0, 0.385, 0.275], undefined, [0.98, 0.78, 1.15]],
    ['head', ball(0.045, 8, 6), CREAM, [0.047, 0.405, 0.245], undefined, [1, 1, 0.7]],
    ['head', ball(0.045, 8, 6), CREAM, [-0.047, 0.405, 0.245], undefined, [1, 1, 0.7]],
    ['head', ball(0.02, 8, 6), NOSE, [0, 0.41, 0.337], undefined, [1.15, 0.8, 0.8]],
    ['head', ball(0.0165, 8, 6), NOSE, [0.044, 0.448, 0.268]],
    ['head', ball(0.0165, 8, 6), NOSE, [-0.044, 0.448, 0.268]],
    ['head', ball(0.0055, 6, 4), 0xffffff, [0.047, 0.455, 0.282]],
    ['head', ball(0.0055, 6, 4), 0xffffff, [-0.041, 0.455, 0.282]],
    ['head', ball(0.055, 9, 7), EAR, [0.108, 0.428, 0.168], [0.15, 0, 0.42], [0.45, 1.4, 0.9]],
    ['head', ball(0.055, 9, 7), EAR, [-0.108, 0.428, 0.168], [0.15, 0, -0.42], [0.45, 1.4, 0.9]],
    ['tail', new THREE.CapsuleGeometry(0.027, 0.11, 3, 8), COAT, [0, 0.348, -0.226], [-0.45, 0, 0]],
    ['tail', ball(0.031, 8, 6), CREAM, [0, 0.422, -0.262]],
    ...legs,
  ];
}

/** All of it as one skinned geometry: one draw, whatever moves. */
function build(): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], color: number[] = [], skin: number[] = [], weight: number[] = [], index: number[] = [];
  const place = new THREE.Matrix4(), p = new THREE.Vector3(), c = new THREE.Color();
  for (const [bone, g, hex, at, turn = [0, 0, 0], scale = [1, 1, 1]] of parts()) {
    g.applyMatrix4(place.compose(p.set(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale)));
    const first = position.length / 3, n = g.getAttribute('position').count, joint = BONES.indexOf(bone);
    c.set(hex);
    for (const i of g.index!.array) index.push(first + i);
    position.push(...g.getAttribute('position').array);
    normal.push(...g.getAttribute('normal').array);
    for (let i = 0; i < n; i++) {
      color.push(c.r, c.g, c.b);
      skin.push(joint, 0, 0, 0);
      weight.push(1, 0, 0, 0);
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skin, 4));
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  out.setIndex(index);
  return out;
}

/** `yaw` turned towards `to`, the short way round. */
function turn(yaw: number, to: number, rate: number, dt: number): number {
  return yaw + Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * (1 - Math.exp(-rate * dt));
}

export interface PupFrame {
  /** Its owner's feet, and which way they face. */
  at: Readonly<Place>;
  yaw: number;
  /** Standing, walking or riding on the ground: only then is there a way to follow. */
  grounded: boolean;
  mounted: boolean;
  fighting: boolean;
  camera: Readonly<Place>;
  /** The ground's height (null: not known here). */
  ground: (x: number, z: number) => number | null;
  /** How deep its owner stands in water (m). */
  water: number;
  dt: number;
}

/**
 * The Kennel Pup: a small dog made of simple shapes that follows its owner. It is only drawn: the
 * simulation has never heard of it, so nothing bumps into it, sees it or hits it. It keeps behind,
 * is lower than anyone's knee, waits further off while a fight is on, and is not drawn in front of
 * the lens.
 */
export class KennelPup {
  readonly root = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly bones: Record<BoneName, THREE.Bone>;
  private readonly path = new PupPath();
  private readonly spot: Place = { x: 0, y: 0, z: 0 };
  private yaw = 0;
  /** The way it follows, as a yaw: what `ASIDE` is measured from. */
  private way = 0;
  /** Along the way (m/s): below 0 it drops back. */
  private speed = 0;
  private stride = 0;
  private still = 0;
  private sit = 0;
  private shown = 0;
  private time = 0;
  private side = 0;
  private coming = false;
  private afloat = 0;

  constructor() {
    const all = {} as Record<BoneName, THREE.Bone>;
    const list = BONES.map((name) => {
      const b = (all[name] = new THREE.Bone());
      b.name = name;
      b.position.set(...JOINT[name]);
      this.root.add(b);
      return b;
    });
    this.bones = all;
    // The head and the tail go with the body.
    for (const bone of [all.head, all.tail]) {
      all.hips.add(bone);
      bone.position.sub(all.hips.position);
    }
    this.mesh = new THREE.SkinnedMesh(build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }));
    this.mesh.name = 'look:kennel-pup';
    this.mesh.castShadow = true;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.25, 0), 0.6);
    this.root.add(this.mesh);
    this.root.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list), this.mesh.matrixWorld);
    this.root.visible = false;
  }

  /** How far it is behind its owner, along the way (m). */
  get behind(): number {
    return this.path.behind;
  }

  update(f: PupFrame): void {
    const { dt } = f;
    const { path, spot, root } = this;
    this.time += dt;
    if (f.grounded && !path.walk(f.at, dt)) {
      // The first time, and wherever its owner is carried off to: it appears beside them.
      this.shown = this.still = this.speed = this.side = 0;
      this.coming = false;
      this.yaw = this.way = f.yaw;
    }
    this.follow(f);
    const x0 = spot.x, z0 = spot.z, asked = path.behind;
    path.at(spot);
    // The way is no longer than that: it stands at its end.
    if (path.behind < asked - 1e-4) this.speed = 0;
    this.still = Math.abs(this.speed) > 0.12 ? 0 : this.still + dt;
    const dx = spot.x - x0, dz = spot.z - z0;
    if (Math.hypot(dx, dz) > 1e-3 && this.still === 0) {
      const heading = Math.atan2(dx, dz);
      this.yaw = turn(this.yaw, heading, 12, dt);
      this.way = turn(this.way, this.speed < 0 ? heading + Math.PI : heading, 6, dt);
    } else if (this.still > 0.4) this.yaw = turn(this.yaw, Math.atan2(f.at.x - root.position.x, f.at.z - root.position.z), 4, dt);
    this.side = THREE.MathUtils.damp(this.side, ASIDE, 4, dt);
    const x = spot.x + Math.cos(this.way) * this.side, z = spot.z - Math.sin(this.way) * this.side;
    const ground = f.ground(x, z);
    this.afloat = THREE.MathUtils.damp(this.afloat, Math.max(0, f.water - SWIM), 5, dt);
    root.position.set(x, (ground !== null && Math.abs(ground - spot.y) < GROUND_NEAR ? ground : spot.y) + this.afloat, z);
    root.rotation.y = this.yaw;
    const { camera } = f;
    const near = Math.hypot(x - camera.x, root.position.y + 0.25 - camera.y, z - camera.z);
    // In a fight it is never between the eye and its owner, nor the ones they fight.
    const away = Math.hypot(f.at.x - x, f.at.y - root.position.y, f.at.z - z) > LOST
      || (f.fighting && near < Math.hypot(f.at.x - camera.x, f.at.y + 1 - camera.y, f.at.z - camera.z) + 0.6);
    this.shown = THREE.MathUtils.clamp(this.shown + (away ? -dt : dt) / APPEAR, 0, 1);
    root.scale.setScalar(Math.max(0.001, this.shown * (2 - this.shown)));
    root.visible = this.shown > 0 && near > LENS;
    if (root.visible) this.pose(dt);
  }

  /** Close up along the way, or drop back on it: in a fight, and from under someone's feet. */
  private follow(f: PupFrame): void {
    const { path } = this;
    const over = path.behind - (f.fighting ? HEEL_FIGHT : f.mounted ? HEEL_MOUNTED : HEEL);
    let want = 0;
    if (over < -SLACK) {
      want = -Math.min(f.fighting ? 3.2 : 1.6, -over * 1.5);
      this.coming = false;
    } else if (over > SLACK) this.coming = true;
    else if (path.pace < 0.3 && over <= 0.05) this.coming = false;
    if (this.coming) want = THREE.MathUtils.clamp(path.pace + over * EAGER, 0, TOP_SPEED);
    this.speed = THREE.MathUtils.damp(this.speed, want, 10, f.dt);
    path.behind = Math.max(0, path.behind - this.speed * f.dt);
  }

  private pose(dt: number): void {
    const { hips, head, tail, foreL, foreR, hindL, hindR } = this.bones;
    const v = Math.abs(this.speed), t = this.time;
    this.stride += dt * Math.min(24, 5 + v * 4.2) * (v > 0.12 ? 1 : 0);
    const run = THREE.MathUtils.smoothstep(v, 3, 6), go = Math.min(1, v / 0.8), swing = go * (0.45 + 0.4 * run);
    const beat = Math.sin(this.stride), late = Math.sin(this.stride - 1.9);
    this.sit = THREE.MathUtils.damp(this.sit, this.still > SIT_AFTER ? 1 : 0, 6, dt);
    const s = this.sit;
    // A trot moves the legs crosswise, a gallop the fore and the hind pair.
    const cross = 1 - run;
    foreL.rotation.x = swing * (beat * cross + beat * run);
    foreR.rotation.x = swing * (-beat * cross + Math.sin(this.stride - 0.5) * run);
    hindL.rotation.x = swing * (-beat * cross + late * run) - 1.25 * s;
    hindR.rotation.x = swing * (beat * cross + Math.sin(this.stride - 2.4) * run) - 1.25 * s;
    const hop = go * (0.012 + 0.05 * run) * Math.abs(Math.sin(this.stride * (run > 0.5 ? 0.5 : 1)));
    const y = JOINT.hips[1] + hop - 0.085 * s;
    hips.position.y = y;
    hips.rotation.x = 0.1 * run * late - 0.52 * s;
    hindL.position.y = hindR.position.y = JOINT.hindL[1] + hop - 0.125 * s;
    hindL.position.z = hindR.position.z = JOINT.hindL[2] + 0.03 * s;
    foreL.position.y = foreR.position.y = JOINT.foreL[1] + hop;
    foreL.position.z = foreR.position.z = JOINT.foreL[2] - 0.02 * s;
    head.rotation.x = 0.42 * s - 0.08 * run * late + 0.03 * Math.sin(t * 2.1);
    head.rotation.y = (1 - go) * 0.35 * Math.sin(t * 0.7) * Math.sin(t * 0.23);
    head.rotation.z = (1 - go) * 0.18 * Math.max(0, Math.sin(t * 0.5) - 0.6);
    tail.rotation.x = -0.35 * run + 0.35 * s;
    tail.rotation.z = Math.sin(t * (v > 0.12 ? 9 : 13)) * (0.5 - 0.3 * run);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.skeleton.dispose();
  }
}
