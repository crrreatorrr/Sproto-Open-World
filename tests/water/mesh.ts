import * as THREE from 'three';
import { G } from '../../src/world/water/hydraulics';
import { readModelWater } from '../../src/world/water/modelWater';

/** A small mesh put together part by part, the way a kit's water mesh is. */
export class Mesh {
  position: number[] = [];
  uv: number[] = [];
  index: number[] = [];

  private vertex(x: number, y: number, z: number, u: number, v: number): number {
    this.position.push(x, y, z);
    this.uv.push(u, v);
    return this.position.length / 3 - 1;
  }

  /** A flat disc facing up. Returns its first vertex. */
  disc(x: number, y: number, z: number, r: number, u: number): number {
    const first = this.vertex(x, y, z, u, 0.5), n = 32;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.vertex(x + Math.cos(a) * r, y, z + Math.sin(a) * r, u, i / n);
    }
    for (let i = 0; i < n; i++) this.index.push(first, first + 1 + ((i + 1) % n), first + 1 + i);
    return first;
  }

  /** Water thrown from (x, y, z) at (0, vy, vz) for `time` seconds, as a strip of `rows` steps. */
  strip(x: number, y: number, z: number, vy: number, vz: number, time: number, u: number, rows = 16): number {
    const first = this.position.length / 3;
    for (let i = 0; i <= rows; i++) {
      const t = (i / rows) * time;
      for (const side of [-0.1, 0.1]) this.vertex(x + side, y + vy * t - (G * t * t) / 2, z + vz * t, u, i / rows);
    }
    for (let i = 0; i < rows; i++) {
      const a = first + i * 2;
      this.index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    return first;
  }

  read(uvs = true) {
    return readModelWater(this.position, uvs ? this.uv : null, this.index);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    return g;
  }
}
