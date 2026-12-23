import * as THREE from 'three';
import { STARWELL } from '../content/world/starwell';

const AXLE = 2.035;
export const ROPE_Z = 0.144, FLOOR = 1.238;
// Seven wraps on the drum. At Sproutvale's 1.3 scale this pays out 8.8 m.
const DRUM = 0.154;
const DOWN = 7 * 2 * Math.PI * DRUM;
export const END = STARWELL.seconds;
export const ease = (t: number, start: number, stop: number) => THREE.MathUtils.smoothstep(t, start, stop);

/** One travel curve drives the windlass, rope paid out, bucket twist and stone. */
export function wellPose(t: number) {
  const down = THREE.MathUtils.smootherstep(t, 0, 3.6), up = THREE.MathUtils.smootherstep(t, 4.25, 8.55);
  const settle = Math.max(0, t - 8.55);
  const bounce = t >= END ? 0 : Math.sin(13 * settle) * Math.exp(-6 * settle);
  const drop = DOWN * (down - up) + 0.019 * bounce;
  return {
    drop, crank: drop / DRUM,
    spin: 2 * Math.PI * (ease(drop, 0, 0.83) + 3 * drop / DOWN) + 0.24 * bounce,
    reveal: ease(t, 3.63, 4.13),
  };
}

/**
 * Spring.pulley (art/tools/env/enchanted/springs.py) is packed into a single
 * painted primitive. Bind whole triangles in model metres after dequantizing.
 * The axle crosses the posts and the rope enters the drum, so individual
 * vertex tests would snag the timber. No dependency on meshopt index order.
 */
export class WellRig {
  private readonly bucket = new Set<number>();
  private readonly rope = new Set<number>();
  private readonly axle = new Set<number>();
  private readonly pos: THREE.BufferAttribute;
  private readonly norm: THREE.BufferAttribute;
  private readonly rest: THREE.BufferAttribute;
  private readonly normals: THREE.BufferAttribute;

  constructor(geometry: THREE.BufferGeometry) {
    this.pos = geometry.getAttribute('position') as THREE.BufferAttribute;
    this.norm = geometry.getAttribute('normal') as THREE.BufferAttribute;

    const indices = geometry.index;
    const box = new THREE.Box3(), v = new THREE.Vector3();
    const ids = [0, 0, 0];
    for (let i = 0; i < (indices?.count ?? this.pos.count); i += 3) {
      box.makeEmpty();
      for (let j = 0; j < 3; j++) {
        ids[j] = indices ? indices.getX(i + j) : i + j;
        box.expandByPoint(v.fromBufferAttribute(this.pos, ids[j]));
      }
      const { min, max } = box;
      const x = Math.max(-min.x, max.x), z = Math.max(-min.z, max.z);
      if (x < 0.035 && min.y > 1.68 && min.z > 0.108 && max.z < 0.18 && max.y < 2.06) {
        for (const id of ids) this.rope.add(id);
      } else if (x < 0.27 && min.y > 1.06 && max.y < 1.73 && z < 0.415) {
        for (const id of ids) this.bucket.add(id);
      } else if ((min.y > 1.83 && max.y < 2.234 && z < 0.201 && (x < 0.3 || x > 1.30)) ||
                 (min.x > 1.36 && min.y > 1.59 && max.y < 2.11 && z < 0.26)) {
        for (const id of ids) this.axle.add(id);
      }
    }
    // Sink the shallow wooden insert and extend its existing inner walls.
    // Moving both sides of the shared seam keeps the bottom closed.
    for (const i of this.bucket) {
      if (Math.abs(this.pos.getY(i) - 1.397) > 0.001) continue;
      const x = this.pos.getX(i), z = this.pos.getZ(i) - ROPE_Z;
      this.pos.setXYZ(i, 0.86 * x, FLOOR, ROPE_Z + 0.86 * z);
      if (Math.abs(this.norm.getY(i)) < 0.1) {
        v.fromBufferAttribute(this.norm, i);
        v.y = 0.15;
        v.normalize();
        this.norm.setXYZ(i, v.x, v.y, v.z);
      }
    }
    this.rest = this.pos.clone();
    this.normals = this.norm.clone();
  }

  pose({ drop, crank, spin }: ReturnType<typeof wellPose>): void {
    const p = this.rest, n = this.normals;
    const c = Math.cos(crank), s = Math.sin(crank), a = Math.cos(spin), b = Math.sin(spin);
    for (const i of this.axle) {
      const y = p.getY(i) - AXLE, z = p.getZ(i);
      this.pos.setXYZ(i, p.getX(i), AXLE + c*y - s*z, c*z + s*y);
      this.norm.setXYZ(i, n.getX(i), c*n.getY(i) - s*n.getZ(i), c*n.getZ(i) + s*n.getY(i));
    }
    for (const i of this.rope) this.pos.setY(i, p.getY(i) - (p.getY(i) < 1.85 ? drop : 0));
    for (const i of this.bucket) {
      const x = p.getX(i), z = p.getZ(i) - ROPE_Z;
      this.pos.setXYZ(i, a*x + b*z, p.getY(i) - drop, ROPE_Z + a*z - b*x);
      this.norm.setXYZ(i, a*n.getX(i) + b*n.getZ(i), n.getY(i), a*n.getZ(i) - b*n.getX(i));
    }
    this.pos.needsUpdate = this.norm.needsUpdate = true;
  }
}
